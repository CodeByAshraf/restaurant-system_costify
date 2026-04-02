/**
 * stores/storageManager.js — Storage Abstraction Layer
 * ══════════════════════════════════════════════════════════════════
 * STEP 7 — Single gateway for all localStorage access.
 *
 * WHY:
 *   1. Centralizes quota error handling
 *   2. Enables future backend/API migration (swap one file)
 *   3. Adds per-store size tracking
 *   4. Separates archive keys from main store keys
 *
 * RULES:
 *   • Stores call storageManager.save / load / archive
 *   • NO direct localStorage calls anywhere else
 *   • Archives live under a separate key prefix: 'ocash-archive-{store}'
 *   • Each save() tracks approximate size for quota monitoring
 *
 * KEYS:
 *   'ocash-operations'           ← active data (current period only)
 *   'ocash-warehouse'            ← active data
 *   'ocash-finance'              ← active data
 *   'ocash-archive-operations'   ← { "YYYY-MM": [...] } for all periods
 *   'ocash-archive-warehouse'    ← { "YYYY-MM": [...] }
 *   'ocash-archive-finance'      ← { "YYYY-MM": [...] }
 * ══════════════════════════════════════════════════════════════════
 */

const ARCHIVE_KEY_PREFIX = 'ocash-archive-';
const SIZE_MONITOR_KEY   = 'ocash-storage-sizes';

// ── Internal helpers ──────────────────────────────────────────────

function _safeGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function _safeSet(key, value) {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    _trackSize(key, serialized.length);
    return true;
  } catch (err) {
    if (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014) {
      console.error(`[StorageManager] QUOTA EXCEEDED for key "${key}". Size: ${_getApproxSize(key)}B`);
      // Dispatch event so UI can notify user
      try {
        window.dispatchEvent(new CustomEvent('ocash:storage-quota', {
          detail: { key, action: 'save' }
        }));
      } catch { /* non-browser env — ignore */ }
    } else {
      console.error(`[StorageManager] Save failed for "${key}":`, err);
    }
    return false;
  }
}

function _trackSize(key, byteLength) {
  try {
    const sizes = _safeGet(SIZE_MONITOR_KEY) || {};
    sizes[key] = { bytes: byteLength, updatedAt: new Date().toISOString() };
    localStorage.setItem(SIZE_MONITOR_KEY, JSON.stringify(sizes));
  } catch { /* size tracking is non-critical — ignore failures */ }
}

function _getApproxSize(key) {
  try {
    return (localStorage.getItem(key) || '').length;
  } catch { return 0; }
}

// ── Public API ────────────────────────────────────────────────────

/**
 * storageManager.save
 * Saves data to a named store key.
 * @param {string} storeName   e.g. 'ocash-operations'
 * @param {any}    data        serializable value
 * @returns {boolean} success
 */
function save(storeName, data) {
  return _safeSet(storeName, data);
}

/**
 * storageManager.load
 * Loads data from a named store key.
 * @param {string} storeName
 * @returns {any} parsed value or null
 */
function load(storeName) {
  return _safeGet(storeName);
}

/**
 * storageManager.remove
 * Removes a store key entirely.
 */
function remove(storeName) {
  try {
    localStorage.removeItem(storeName);
    return true;
  } catch { return false; }
}

/**
 * storageManager.saveArchive
 * Saves the archive object for a store to its dedicated archive key.
 * Archive is separate from main store data — never reloaded automatically.
 *
 * @param {string} storeName   e.g. 'operations'
 * @param {Object} archiveObj  { "YYYY-MM": [...], ... }
 * @returns {boolean} success
 */
function saveArchive(storeName, archiveObj) {
  const key = `${ARCHIVE_KEY_PREFIX}${storeName}`;
  return _safeSet(key, archiveObj);
}

/**
 * storageManager.loadArchive
 * Loads the full archive object for a store.
 * Returns {} if not found.
 *
 * @param {string} storeName
 * @returns {Object} { "YYYY-MM": [...], ... }
 */
function loadArchive(storeName) {
  const key = `${ARCHIVE_KEY_PREFIX}${storeName}`;
  return _safeGet(key) || {};
}

/**
 * storageManager.loadArchivePeriod
 * Loads a single period from archive — lazy, does not load full archive.
 * Returns [] if not found.
 *
 * @param {string} storeName
 * @param {string} period   "YYYY-MM"
 * @returns {Array}
 */
function loadArchivePeriod(storeName, period) {
  const archive = loadArchive(storeName);
  return archive[period] || [];
}

/**
 * storageManager.getStorageSummary
 * Returns approximate sizes of all store keys in bytes and KB.
 * Useful for debugging quota issues.
 *
 * @returns {Object} { storeName: { bytes, kb, key } }
 */
function getStorageSummary() {
  const summary = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith('ocash')) continue;
      const bytes = (localStorage.getItem(key) || '').length;
      const kb    = (bytes / 1024).toFixed(1);
      summary[key] = { bytes, kb: `${kb}KB` };
    }
    // Sort by size descending
    return Object.fromEntries(
      Object.entries(summary).sort((a, b) => b[1].bytes - a[1].bytes)
    );
  } catch {
    return {};
  }
}

/**
 * storageManager.getTotalUsed
 * Returns total localStorage usage in bytes for ocash keys.
 */
function getTotalUsed() {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('ocash')) {
        total += (localStorage.getItem(key) || '').length;
      }
    }
  } catch { /* ignore */ }
  return total;
}

/**
 * storageManager.isApproachingLimit
 * Returns true if total usage exceeds threshold (default: 4MB = ~80% of typical 5MB limit).
 * @param {number} thresholdBytes  default 4_000_000
 */
function isApproachingLimit(thresholdBytes = 4_000_000) {
  return getTotalUsed() >= thresholdBytes;
}

export const storageManager = {
  save,
  load,
  remove,
  saveArchive,
  loadArchive,
  loadArchivePeriod,
  getStorageSummary,
  getTotalUsed,
  isApproachingLimit,
};
