/**
 * stores/dataLifecycle.js — Period-Based Partitioning Engine
 * ══════════════════════════════════════════════════════════════════
 *
 * STEP 1 — Partitioned Structure
 * ──────────────────────────────
 * Every high-volume array is transformed from a flat list into:
 *
 *   {
 *     active:     [],         ← current period only (loaded into memory)
 *     archive:    {           ← past periods (stored, NOT loaded)
 *       "2026-01": [...],
 *       "2026-02": [...],
 *     },
 *     lastPeriod: "2026-03"   ← tracks when to trigger auto-archive
 *   }
 *
 * STEP 2 — Period Helpers
 * ───────────────────────
 *   getPeriodKey(date)   → "YYYY-MM"  from any date string/object
 *   getCurrentPeriod()   → current month as "YYYY-MM"
 *
 * STEP 5 — Backward Compatibility Migration
 * ─────────────────────────────────────────
 *   migrateToPartitioned(flatArray, getDate) → PartitionedStore
 *   Any existing flat array is split by period — zero data loss.
 *
 * CONTRACTS
 * ─────────
 *   • active   = ONLY records whose period === getCurrentPeriod()
 *   • archive  = immutable once written — never modified after archiving
 *   • calcEngine ONLY receives active (enforced by getActiveData)
 *   • archive is accessible via getArchiveData(store, period) — explicit
 *   • migrateIfNeeded() is idempotent — safe to call on every startup
 * ══════════════════════════════════════════════════════════════════
 */

// ── Step 2: Period Helpers ────────────────────────────────────────

/**
 * getPeriodKey
 * Converts any date value to "YYYY-MM" period string.
 * Accepts: ISO string "2026-03-15", Date object, "YYYY-MM-DD"
 *
 * @param {string|Date} date
 * @returns {string} "YYYY-MM"
 */
export function getPeriodKey(date) {
  if (!date) return getCurrentPeriod();
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return getCurrentPeriod();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  } catch {
    return getCurrentPeriod();
  }
}

/**
 * getCurrentPeriod
 * Returns the current month as "YYYY-MM".
 * @returns {string}
 */
export function getCurrentPeriod() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * isPeriodKey
 * Validates that a string is a valid "YYYY-MM" period key.
 */
export function isPeriodKey(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}$/.test(str);
}

// ── Step 1: Partitioned Structure Constructors ────────────────────

/**
 * makePartitioned
 * Creates an empty partitioned store structure.
 * @returns {PartitionedStore}
 */
export function makePartitioned() {
  return {
    active:     [],
    archive:    {},
    lastPeriod: getCurrentPeriod(),
  };
}

/**
 * isPartitioned
 * Returns true if the value already has the partitioned structure.
 * Used to detect whether migration is needed.
 */
export function isPartitioned(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Array.isArray(value.active) &&
    typeof value.archive === 'object' &&
    !Array.isArray(value.archive)
  );
}

// ── Step 5: Migration — flat array → partitioned ─────────────────

/**
 * migrateToPartitioned
 * Converts a flat array into the partitioned structure.
 * Splits records by period using a user-supplied getDate accessor.
 *
 * SAFETY:
 *   • Original array is never mutated
 *   • All records preserved — nothing dropped
 *   • Latest period goes to active; earlier → archive
 *   • idempotent: if already partitioned, returns as-is
 *
 * @param {Array|PartitionedStore} data    — existing data (flat or partitioned)
 * @param {Function} getDate               — (record) => date string field
 * @returns {PartitionedStore}
 */
export function migrateToPartitioned(data, getDate = r => r?.date) {
  // Already partitioned — return as-is (idempotent)
  if (isPartitioned(data)) return data;

  // Null / non-array → empty partitioned
  if (!Array.isArray(data)) return makePartitioned();

  const current = getCurrentPeriod();
  const archive  = {};
  const active   = [];

  for (const record of data) {
    const period = getPeriodKey(getDate(record));
    if (period === current) {
      active.push(record);
    } else {
      if (!archive[period]) archive[period] = [];
      archive[period].push(record);
    }
  }

  return {
    active,
    archive,
    lastPeriod: current,
  };
}

// ── Data Accessors ────────────────────────────────────────────────

/**
 * getActiveData
 * Returns the active array from a partitioned store.
 * Falls back to [] for safety.
 *
 * ⚠️  calcEngine MUST call this — never read raw store field
 *
 * @param {PartitionedStore|Array} store
 * @returns {Array}
 */
export function getActiveData(store) {
  if (isPartitioned(store)) return store.active;
  if (Array.isArray(store)) return store;   // legacy flat — return as-is
  return [];
}

/**
 * getArchiveData
 * Returns records for a specific past period from archive.
 * EXPLICIT access only — never loaded automatically.
 *
 * @param {PartitionedStore} store
 * @param {string} period   — "YYYY-MM"
 * @returns {Array}
 */
export function getArchiveData(store, period) {
  if (!isPartitioned(store)) return [];
  return store.archive?.[period] || [];
}

/**
 * getAllData
 * Returns active + all archive records flattened.
 * USE SPARINGLY — only for reports that need full history.
 * Never feed this to calcEngine.
 *
 * @param {PartitionedStore} store
 * @returns {Array}
 */
export function getAllData(store) {
  if (!isPartitioned(store)) return Array.isArray(store) ? store : [];
  const archiveAll = Object.values(store.archive || {}).flat();
  return [...store.active, ...archiveAll];
}

/**
 * getAvailablePeriods
 * Returns sorted list of archive period keys + current period.
 *
 * @param {PartitionedStore} store
 * @returns {string[]} sorted descending
 */
export function getAvailablePeriods(store) {
  if (!isPartitioned(store)) return [getCurrentPeriod()];
  const keys = Object.keys(store.archive || {});
  keys.push(getCurrentPeriod());
  return keys.sort((a, b) => b.localeCompare(a)); // newest first
}

// ── Step 3: Auto-Archiving ────────────────────────────────────────

/**
 * archiveIfNeeded
 * Moves active → archive[lastPeriod] when the period has changed.
 *
 * BEHAVIOR:
 *   • Checks: getCurrentPeriod() !== store.lastPeriod
 *   • If true: archive the current active, reset to []
 *   • Returns the (possibly updated) partitioned store
 *   • Idempotent: safe to call on every write
 *
 * CRASH SAFETY:
 *   • This runs synchronously inside runTransaction, BEFORE apply()
 *   • If the app crashes between archiveIfNeeded and apply(), the WAL
 *     replay will call archiveIfNeeded again → idempotent → safe
 *   • The archived data is never lost because the partition write
 *     is atomic within a single Zustand setState call
 *
 * @param {PartitionedStore} store
 * @param {string} [period]   override (for testing)
 * @returns {{ updated: PartitionedStore, archived: boolean }}
 */
export function archiveIfNeeded(store, period) {
  const current = period || getCurrentPeriod();

  // If not partitioned yet, migrate first
  if (!isPartitioned(store)) {
    const migrated = migrateToPartitioned(store);
    return archiveIfNeeded(migrated, current);
  }

  // No period change — nothing to archive
  if (store.lastPeriod === current) {
    return { updated: store, archived: false };
  }

  // Period changed: move active → archive[lastPeriod]
  const prevPeriod   = store.lastPeriod;
  const prevActive   = store.active || [];

  // Only archive if there was data
  const newArchive = { ...store.archive };
  if (prevActive.length > 0 || newArchive[prevPeriod]) {
    // Merge: existing archive for prevPeriod + current active
    const existing = newArchive[prevPeriod] || [];
    newArchive[prevPeriod] = [...existing, ...prevActive];
  }

  const updated = {
    active:     [],           // reset for new period
    archive:    newArchive,
    lastPeriod: current,
  };

  console.info(
    `[dataLifecycle] Archived ${prevActive.length} records` +
    ` from period ${prevPeriod} → archive[${prevPeriod}]`
  );

  return { updated, archived: true };
}

/**
 * appendToActive
 * Safely appends a record to the active array.
 * Ensures the structure is partitioned first.
 *
 * @param {PartitionedStore|Array} store
 * @param {Object|Array} record         — single record or array
 * @returns {PartitionedStore}
 */
export function appendToActive(store, record) {
  const partitioned = isPartitioned(store)
    ? store
    : migrateToPartitioned(store);

  const toAdd = Array.isArray(record) ? record : [record];
  return {
    ...partitioned,
    active: [...partitioned.active, ...toAdd],
  };
}

/**
 * updateInActive
 * Applies a transformation function to the active array.
 * Leaves archive untouched.
 *
 * @param {PartitionedStore} store
 * @param {Function} fn   — (active: Array) => Array
 * @returns {PartitionedStore}
 */
export function updateInActive(store, fn) {
  const partitioned = isPartitioned(store)
    ? store
    : migrateToPartitioned(store);

  return {
    ...partitioned,
    active: fn(partitioned.active),
  };
}

// ── Step 8: Archive Size Limit ────────────────────────────────────

/**
 * pruneOldArchive
 * Removes archive entries older than `keepMonths` (default: 12).
 * Pruned data is NOT deleted from localStorage — it was already
 * the previous period's data. This only removes from the in-memory
 * partition index.
 *
 * Call sparingly (e.g., on app startup or manual trigger).
 *
 * @param {PartitionedStore} store
 * @param {number} keepMonths   — default 12
 * @returns {{ updated: PartitionedStore, pruned: string[] }}
 */
export function pruneOldArchive(store, keepMonths = 12) {
  if (!isPartitioned(store)) return { updated: store, pruned: [] };

  const current = getCurrentPeriod();
  const cutoff  = _monthsAgo(current, keepMonths);

  const pruned  = [];
  const newArchive = {};

  for (const [period, data] of Object.entries(store.archive || {})) {
    if (period < cutoff) {
      pruned.push(period);
      // Data is intentionally dropped from memory but WAS persisted
      // in the store's localStorage key before this point
    } else {
      newArchive[period] = data;
    }
  }

  if (pruned.length > 0) {
    console.info(`[dataLifecycle] Pruned ${pruned.length} archive periods:`, pruned);
  }

  return {
    updated: { ...store, archive: newArchive },
    pruned,
  };
}

function _monthsAgo(periodKey, months) {
  const [y, m] = periodKey.split('-').map(Number);
  let targetM  = m - months;
  let targetY  = y;
  while (targetM <= 0) { targetM += 12; targetY -= 1; }
  return `${targetY}-${String(targetM).padStart(2, '0')}`;
}
