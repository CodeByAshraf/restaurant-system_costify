/**
 * wal.js — Unified Write-Ahead Log (WAL) Engine  v2
 * ══════════════════════════════════════════════════════════════════
 *
 * ROOT CAUSE OF v1 BUG
 * ════════════════════
 * Two conflicting WAL writers on the same localStorage key:
 *
 *   useAtomicStore.js  walWrite(entry)      → single object  { id, type, status }
 *   wal.js             walTransaction(...)  → array          [{ v, opType, opId, status }]
 *
 * Sequence that loses data:
 *   1. commitGRN       → writes  object  { id:'GRN-1', status:'pending' }
 *   2. commitWT        → writes  array   [{ opId:'WT-1', status:'pending' }]
 *      ↑ OVERWRITES the GRN object completely
 *   3. App crashes during GRN mutation
 *   4. Restart: reads array, old recovery expects object → clears WAL → GRN LOST
 *
 * V2 FIX
 * ══════
 * Single format, single key, array-always.
 * Legacy object entries are migrated to array on first read.
 * commitGRN uses walTransaction (same as every other commit).
 * One recoverFromWAL handles ALL op types.
 *
 * SAFETY GUARANTEES (unchanged from v1 intent, now actually working)
 * ═══════════════════════════════════════════════════════════════════
 *   Crash BEFORE walBegin:           No mutation. Clean state.         ✅
 *   Crash AFTER walBegin (pending):  Replay on next startup.           ✅
 *   Crash DURING replay:             WAL still pending. Retries.       ✅
 *   Crash AFTER walCommit:           Entry marked committed. No replay.✅
 *   WAL write fails (storage full):  Throws BEFORE mutation. Safe.     ✅
 *   Same opId submitted twice:       Idempotency guard skips.          ✅
 *   GRN + WT concurrent:             Both entries in same array. Safe. ✅
 *   Old object-format entry on boot: migrateLegacyWAL() converts it.  ✅
 */

// ── Constants ─────────────────────────────────────────────────────
const WAL_KEY     = 'ocash-wal';
const WAL_VERSION = 2;            // bumped from v1 to signal new format

// ── Status machine ────────────────────────────────────────────────
export const WAL_STATUS = Object.freeze({
  PENDING:   'pending',   // written before mutation — needs replay if app restarts
  COMMITTED: 'committed', // all mutations succeeded
  REPLAYED:  'replayed',  // recovered after crash
  FAILED:    'failed',    // recovery itself failed — needs manual review
});

// ── Operation type registry ───────────────────────────────────────
// Add new op types here ONLY — never remove (backward compat)
export const OP = Object.freeze({
  COMMIT_GRN:                'COMMIT_GRN',
  COMMIT_BRANCH_RECEIPTS:    'COMMIT_BRANCH_RECEIPTS',
  COMMIT_WAREHOUSE_TRANSFER: 'COMMIT_WAREHOUSE_TRANSFER',
  COMMIT_SALES_POST:         'COMMIT_SALES_POST',
  COMMIT_TREASURY_PAYMENT:   'COMMIT_TREASURY_PAYMENT',
  COMMIT_INVENTORY_CLOSE:    'COMMIT_INVENTORY_CLOSE',
  COMMIT_HR_SAVE:            'COMMIT_HR_SAVE',
});

// ── Safe helpers ──────────────────────────────────────────────────
const asArr = v => (Array.isArray(v) ? v : []);
const asObj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

// ══════════════════════════════════════════════════════════════════
// SECTION 1 — LOW-LEVEL I/O
// Pure localStorage read/write — no business logic here
// ══════════════════════════════════════════════════════════════════

/**
 * _readRaw — reads localStorage and returns the raw parsed value.
 * Returns null if missing or JSON-corrupt.
 * Does NOT migrate — callers that need migration use readWAL().
 */
function _readRaw() {
  try {
    const raw = localStorage.getItem(WAL_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;   // corrupt JSON — treat as empty
  }
}

/**
 * _writeArray — writes the canonical array format to localStorage.
 * @throws {Error} if localStorage quota exceeded
 */
function _writeArray(entries) {
  // Validate before write — never persist garbage
  if (!Array.isArray(entries)) throw new Error('[WAL] _writeArray: entries must be an array');
  localStorage.setItem(WAL_KEY, JSON.stringify(entries));
}

// ══════════════════════════════════════════════════════════════════
// SECTION 2 — LEGACY MIGRATION
// One-time conversion of v1 object format → v2 array format
// Safe to call on every startup — idempotent
// ══════════════════════════════════════════════════════════════════

/**
 * migrateLegacyWAL
 * Converts v1 single-object format to v2 array format.
 * Called automatically by readWAL() on every app startup.
 *
 * V1 format: { id, type:'GRN', status, createdAt, payload }
 * V2 format: [{ v:2, opType, opId, status, startedAt, payload }]
 *
 * @param {any} raw — the raw parsed value from localStorage
 * @returns {Array} canonical v2 array (may be empty if raw is garbage)
 */
export function migrateLegacyWAL(raw) {
  // Already v2 format
  if (Array.isArray(raw)) return raw;

  // null / undefined / not an object → empty (no data to migrate)
  if (!raw || typeof raw !== 'object') return [];

  // V1 format detection: has 'type' field (not 'opType') and has 'id' (not 'opId')
  const isV1GRN = (
    typeof raw.id     === 'string' &&
    typeof raw.type   === 'string' &&
    typeof raw.status === 'string' &&
    raw.payload !== undefined &&
    !raw.opType   // v2 uses opType, v1 uses type
  );

  if (!isV1GRN) return [];  // unknown format — discard safely

  console.warn('[WAL] Migrating legacy v1 GRN entry to v2 format:', raw.id);

  // Map v1 type string to v2 OP constant
  const opTypeMap = { GRN: OP.COMMIT_GRN };
  const opType    = opTypeMap[raw.type] || OP.COMMIT_GRN;

  // Map v1 status to v2 status
  const statusMap = {
    pending:   WAL_STATUS.PENDING,
    committed: WAL_STATUS.COMMITTED,
    replayed:  WAL_STATUS.REPLAYED,
  };
  const status = statusMap[raw.status] || WAL_STATUS.PENDING;

  const migrated = {
    v:         WAL_VERSION,
    opType,
    opId:      raw.id,
    payload:   raw.payload || {},
    status,
    startedAt: new Date(raw.createdAt || Date.now()).toISOString(),
    endedAt:   status !== WAL_STATUS.PENDING ? new Date().toISOString() : null,
    migratedFromV1: true,
  };

  return [migrated];
}

// ══════════════════════════════════════════════════════════════════
// SECTION 3 — CANONICAL READ / WRITE
// These are the only functions that should touch the WAL key
// ══════════════════════════════════════════════════════════════════

/**
 * readWAL — canonical WAL reader.
 * Always returns a v2 array. Migrates v1 automatically.
 * Never throws.
 */
function readWAL() {
  const raw = _readRaw();
  if (raw === null) return [];
  return migrateLegacyWAL(raw);
}

/**
 * writeWAL — canonical WAL writer.
 * Validates that we're always writing an array.
 * @throws {Error} if quota exceeded (caller must handle)
 */
function writeWAL(entries) {
  if (!Array.isArray(entries)) throw new Error('[WAL] writeWAL: must receive array');
  _writeArray(entries);
}

// ══════════════════════════════════════════════════════════════════
// SECTION 4 — ENTRY LIFECYCLE
// walBegin → [mutations] → walCommit
// ══════════════════════════════════════════════════════════════════

/**
 * walBegin — writes a PENDING entry before any mutation.
 * Idempotent for the same opId (replaces existing entry).
 *
 * This is the FIRST write. If this throws, no mutation runs.
 * If app crashes AFTER this write, recoverFromWAL will replay.
 */
function walBegin(opType, opId, payload) {
  const entry = {
    v:         WAL_VERSION,
    opType,
    opId,
    payload,
    status:    WAL_STATUS.PENDING,
    startedAt: new Date().toISOString(),
    endedAt:   null,
  };

  const current  = readWAL();
  // Replace any existing entry for this opId (handles retry scenarios)
  const filtered = current.filter(e => e.opId !== opId);
  writeWAL([...filtered, entry]);
  return entry;
}

/**
 * walCommit — marks an entry as committed after all mutations succeed.
 * If this crashes, the entry is still PENDING → recovery re-applies.
 * Re-application is idempotent, so this is safe.
 */
function walCommit(opId) {
  const current = readWAL();
  const updated = current.map(e =>
    e.opId === opId
      ? { ...e, status: WAL_STATUS.COMMITTED, endedAt: new Date().toISOString() }
      : e
  );
  writeWAL(updated);
}

/**
 * walMarkReplayed — stamps a recovered entry.
 * Status after crash recovery: PENDING → REPLAYED
 */
function walMarkReplayed(opId) {
  const current = readWAL();
  const updated = current.map(e =>
    e.opId === opId
      ? { ...e, status: WAL_STATUS.REPLAYED, endedAt: new Date().toISOString() }
      : e
  );
  writeWAL(updated);
}

/**
 * walMarkFailed — stamps an entry that failed recovery.
 * Keeps it in WAL for manual inspection. Does NOT re-attempt.
 */
function walMarkFailed(opId, errorMessage) {
  const current = readWAL();
  const updated = current.map(e =>
    e.opId === opId
      ? { ...e, status: WAL_STATUS.FAILED, errorMessage, endedAt: new Date().toISOString() }
      : e
  );
  writeWAL(updated);
}

// ══════════════════════════════════════════════════════════════════
// SECTION 5 — PUBLIC API
// ══════════════════════════════════════════════════════════════════

/**
 * getPendingWALEntries — returns all entries needing replay.
 */
export function getPendingWALEntries() {
  return readWAL().filter(e => e.status === WAL_STATUS.PENDING);
}

/**
 * getWALEntries — returns all entries (for debug/audit UI).
 */
export function getWALEntries() {
  return readWAL();
}

/**
 * pruneWAL — removes old committed/replayed entries.
 * Called after recovery to keep WAL small.
 * Never removes PENDING entries.
 *
 * @param {number} maxAgeMs — default 48 hours
 */
export function pruneWAL(maxAgeMs = 48 * 60 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  const current = readWAL();
  const pruned  = current.filter(e =>
    e.status === WAL_STATUS.PENDING ||  // never prune pending
    e.status === WAL_STATUS.FAILED  ||  // keep for manual review
    new Date(e.endedAt || e.startedAt).getTime() > cutoff
  );
  writeWAL(pruned);
}

/**
 * walTransaction — the ONLY way to perform a WAL-protected operation.
 *
 *   walTransaction(OP.COMMIT_GRN, grnId, payload, mutateFn)
 *
 * Protocol:
 *   1. Idempotency check — already committed? return early.
 *   2. walBegin()  — write PENDING. If this throws: no mutation. Safe.
 *   3. mutateFn()  — apply store mutations. If crash: PENDING stays → replay.
 *   4. walCommit() — mark COMMITTED. If crash: entry still PENDING → idempotent replay.
 *
 * @param {string}   opType   — one of OP constants
 * @param {string}   opId     — unique ID for this operation (grnId, transferId, etc.)
 * @param {Object}   payload  — serializable data for crash recovery
 * @param {Function} mutateFn — synchronous store mutations
 */
export function walTransaction(opType, opId, payload, mutateFn) {
  if (!opType) throw new Error('[WAL] walTransaction: opType is required');
  if (!opId)   throw new Error(`[WAL] walTransaction [${opType}]: opId is required`);

  // ── Idempotency: already committed → skip ───────────────────
  const existing = readWAL().find(e => e.opId === opId);
  if (existing?.status === WAL_STATUS.COMMITTED) {
    console.warn(`[WAL] ${opType}/${opId} already committed — skipping (idempotency)`);
    return;
  }
  if (existing?.status === WAL_STATUS.REPLAYED) {
    console.warn(`[WAL] ${opType}/${opId} already replayed — skipping (idempotency)`);
    return;
  }

  // ── Step 1: Declare intent ───────────────────────────────────
  // Throws if localStorage full → no mutation happens
  walBegin(opType, opId, payload);
  console.info(`[WAL] BEGIN ${opType}/${opId}`);

  // ── Step 2: Mutate ───────────────────────────────────────────
  // If crash here: PENDING entry → replay on restart
  try {
    mutateFn();
  } catch (err) {
    // WAL stays PENDING → recovery will retry
    console.error(`[WAL] MUTATION FAILED ${opType}/${opId}:`, err);
    throw err; // propagate to UI
  }

  // ── Step 3: Commit ───────────────────────────────────────────
  // If crash between step 2 and here: entry is PENDING
  // Next restart: replay runs → idempotent → safe
  walCommit(opId);
  console.info(`[WAL] COMMIT ${opType}/${opId}`);
}

// ══════════════════════════════════════════════════════════════════
// SECTION 6 — REPLAY FUNCTIONS
// One per OP type. Each must be idempotent.
// ══════════════════════════════════════════════════════════════════

function replayCommitGRN(payload, stores) {
  const { runWarehouseTransaction, runCatalogTransaction, runFinanceTransaction } = stores;
  const { grnId, editGrnId, newRecords, updatedItems, recipesSnapshot, srEntry, vaultEntry } = payload;

  // Inbound — dedup by grnId
  runWarehouseTransaction(s => {
    const current     = asArr(s.inbound);
    const withoutThis = current.filter(r => r.grnId !== grnId);
    return {
      inbound: editGrnId
        ? [...withoutThis.filter(r => r.grnId !== editGrnId), ...newRecords]
        : [...withoutThis, ...newRecords],
    };
  });

  // Items + recipes
  if (updatedItems && !editGrnId) {
    runCatalogTransaction(() => {
      const delta = { items: updatedItems };
      if (recipesSnapshot) delta.recipes = recipesSnapshot;
      return delta;
    });
  }

  // Finance — dedup by id
  if (!editGrnId) {
    runFinanceTransaction(s => {
      const delta = {};
      if (srEntry) {
        const others = asArr(s.supplierReceipts).filter(r => r.id !== srEntry.id);
        delta.supplierReceipts = [...others, srEntry];
      }
      if (vaultEntry) {
        const { branchId, tx } = vaultEntry;
        const branchTxs = asArr(asObj(s.vaultTx)[branchId]);
        const others    = branchTxs.filter(t => t.id !== tx.id);
        delta.vaultTx   = { ...asObj(s.vaultTx), [branchId]: [...others, tx] };
      }
      return Object.keys(delta).length ? delta : s;
    });
  }
}

function replayCommitBranchReceipts(payload, stores) {
  const { runWarehouseTransaction, runOperationsTransaction } = stores;
  const { outboundIds, outboundStatus, purchaseEntries } = payload;
  const idsSet = new Set(outboundIds);

  runWarehouseTransaction(s => ({
    outbound: asArr(s.outbound).map(r =>
      idsSet.has(r.id) ? { ...r, ...outboundStatus } : r
    ),
  }));

  runOperationsTransaction(s => {
    const existing    = asArr(s.purchases);
    const existingIds = new Set(existing.map(p => p.id));
    const toAdd       = (purchaseEntries || []).filter(p => !existingIds.has(p.id));
    return toAdd.length ? { purchases: [...existing, ...toAdd] } : s;
  });
}

function replayCommitWarehouseTransfer(payload, stores) {
  const { runWarehouseTransaction, runStockTransaction } = stores;
  const { transferId, outRecord, inRecord, transferRecord } = payload;

  runWarehouseTransaction(s => {
    const currentOut = asArr(s.outbound);
    const currentIn  = asArr(s.inbound);
    const hasOut     = currentOut.some(r => r.id === outRecord.id);
    const hasIn      = currentIn.some(r  => r.id === inRecord.id);
    return {
      outbound: hasOut ? currentOut : [...currentOut, outRecord],
      inbound:  hasIn  ? currentIn  : [...currentIn,  inRecord],
    };
  });

  if (runStockTransaction) {
    runStockTransaction(s => {
      const existing = asArr(s.warehouseTransfers);
      if (existing.some(t => t.id === transferId)) return s;
      return { warehouseTransfers: [...existing, transferRecord] };
    });
  }
}

/**
 * replayCommitSalesPost
 * Idempotent: uses id-based dedup on sales and salesEntries.
 * Payload: { salesSnapshot, salesEntriesSnapshot }
 *   salesSnapshot:       full array of updated sales records (post-status-change)
 *   salesEntriesSnapshot: full array of salesEntries to merge
 */
function replayCommitSalesPost(payload, { runOperationsTransaction }) {
  const { salesSnapshot, salesEntriesSnapshot } = payload;

  runOperationsTransaction(s => {
    // Replace all sales that are in the snapshot (by id)
    const snapshotIds = new Set((salesSnapshot || []).map(r => r.id));
    const others      = asArr(s.sales).filter(r => !snapshotIds.has(r.id));
    const merged      = [...others, ...asArr(salesSnapshot)];

    const delta = { sales: merged };

    if (salesEntriesSnapshot && salesEntriesSnapshot.length > 0) {
      const entryIds = new Set(salesEntriesSnapshot.map(e => e.id));
      const existingOthers = asArr(s.salesEntries).filter(e => !entryIds.has(e.id));
      delta.salesEntries = [...existingOthers, ...salesEntriesSnapshot];
    }

    return delta;
  });
}

/**
 * replayCommitTreasuryPayment
 * Idempotent: dedup by payment.id and vaultTxEntry.id.
 * Payload: { payment, vaultTxEntry }
 */
function replayCommitTreasuryPayment(payload, { runFinanceTransaction }) {
  const { payment, vaultTxEntry } = payload;

  runFinanceTransaction(s => {
    const delta = {};

    if (payment) {
      const others = asArr(s.supplierPayments).filter(p => p.id !== payment.id);
      delta.supplierPayments = [...others, payment];
    }

    if (vaultTxEntry) {
      const others = asArr(s.mainVaultTx).filter(t => t.id !== vaultTxEntry.id);
      delta.mainVaultTx = [...others, vaultTxEntry];
    }

    return Object.keys(delta).length ? delta : s;
  });
}

/**
 * replayCommitInventoryClose
 * Idempotent: replaces balances and periods by key.
 * Payload: { balancesSnapshot, periodsSnapshot }
 *   balancesSnapshot: full balances object (replaces entirely — safe since idempotent)
 *   periodsSnapshot:  array of period records, deduped by monthKey
 */
function replayCommitInventoryClose(payload, { runWarehouseTransaction }) {
  const { balancesSnapshot, periodsSnapshot } = payload;

  runWarehouseTransaction(s => {
    const delta = {};

    if (balancesSnapshot !== undefined) {
      delta.balances = balancesSnapshot;
    }

    if (periodsSnapshot) {
      // Merge: keep existing periods not in snapshot, add/replace snapshot periods
      const snapKeys   = new Set(periodsSnapshot.map(p => p.monthKey));
      const existing   = asArr(s.periods).filter(p => !snapKeys.has(p.monthKey));
      delta.periods    = [...existing, ...periodsSnapshot];
    }

    return Object.keys(delta).length ? delta : s;
  });
}

/**
 * replayCommitHRSave
 * Idempotent: replaces employees and loans by id.
 * Payload: { employeesSnapshot, loansSnapshot }
 */
function replayCommitHRSave(payload, { runHRTransaction }) {
  const { employeesSnapshot, loansSnapshot } = payload;

  runHRTransaction(s => {
    const delta = {};

    if (employeesSnapshot) {
      const snapIds = new Set(employeesSnapshot.map(e => e.id));
      const others  = asArr(s.employees).filter(e => !snapIds.has(e.id));
      delta.employees = [...others, ...employeesSnapshot];
    }

    if (loansSnapshot) {
      const snapIds = new Set(loansSnapshot.map(l => l.id));
      const others  = asArr(s.loans).filter(l => !snapIds.has(l.id));
      delta.loans = [...others, ...loansSnapshot];
    }

    return Object.keys(delta).length ? delta : s;
  });
}

// Registry: add new op types here
const REPLAY_HANDLERS = {
  [OP.COMMIT_GRN]:                replayCommitGRN,
  [OP.COMMIT_BRANCH_RECEIPTS]:    replayCommitBranchReceipts,
  [OP.COMMIT_WAREHOUSE_TRANSFER]: replayCommitWarehouseTransfer,
  [OP.COMMIT_SALES_POST]:         replayCommitSalesPost,
  [OP.COMMIT_TREASURY_PAYMENT]:   replayCommitTreasuryPayment,
  [OP.COMMIT_INVENTORY_CLOSE]:    replayCommitInventoryClose,
  [OP.COMMIT_HR_SAVE]:            replayCommitHRSave,
};

// ══════════════════════════════════════════════════════════════════
// SECTION 7 — CRASH RECOVERY
// ══════════════════════════════════════════════════════════════════

/**
 * recoverFromWAL — THE single recovery function for all op types.
 *
 * Called ONCE at app startup, before any component renders.
 * Reads the WAL, migrates legacy entries, replays pending operations.
 *
 * @param {Object} stores — { runWarehouseTransaction, runCatalogTransaction,
 *                            runFinanceTransaction, runOperationsTransaction,
 *                            runStockTransaction }
 * @returns {{ recovered: number, failed: number, entries: Array }}
 */
export function recoverFromWAL(stores) {
  // Step 1: read + auto-migrate legacy entries
  const all     = readWAL();
  const pending = all.filter(e => e.status === WAL_STATUS.PENDING);

  if (pending.length === 0) {
    pruneWAL();
    return { recovered: 0, failed: 0, entries: [] };
  }

  console.warn(`[WAL] Startup recovery: ${pending.length} pending operation(s) found`);

  const results = [];

  for (const entry of pending) {
    // Stale guard: entries older than 24h are suspicious (restored from backup?)
    const ageHours = (Date.now() - new Date(entry.startedAt).getTime()) / 3_600_000;
    if (ageHours > 24) {
      console.error(`[WAL] STALE entry (${ageHours.toFixed(1)}h) — not replaying:`, entry.opId);
      walMarkFailed(entry.opId, `Stale: ${ageHours.toFixed(1)}h old`);
      results.push({ opId: entry.opId, opType: entry.opType, ok: false, reason: 'stale' });
      continue;
    }

    const handler = REPLAY_HANDLERS[entry.opType];
    if (!handler) {
      console.error(`[WAL] No replay handler for opType: ${entry.opType} — marking failed`);
      walMarkFailed(entry.opId, `Unknown opType: ${entry.opType}`);
      results.push({ opId: entry.opId, opType: entry.opType, ok: false, reason: 'unknown_optype' });
      continue;
    }

    try {
      console.warn(`[WAL] Replaying ${entry.opType} / ${entry.opId}`);
      handler(entry.payload, stores);
      walMarkReplayed(entry.opId);
      results.push({ opId: entry.opId, opType: entry.opType, ok: true });
      console.info(`[WAL] Replayed OK: ${entry.opType} / ${entry.opId}`);
    } catch (err) {
      console.error(`[WAL] Replay FAILED ${entry.opId}:`, err);
      walMarkFailed(entry.opId, err.message);
      results.push({ opId: entry.opId, opType: entry.opType, ok: false, err: err.message });
    }
  }

  pruneWAL();

  const recovered = results.filter(r => r.ok).length;
  const failed    = results.filter(r => !r.ok).length;

  console.info(`[WAL] Recovery complete: ${recovered} recovered, ${failed} failed`);

  return { recovered, failed, entries: results };
}
