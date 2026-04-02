/**
 * warehouseMigration.js — Legacy Data Migration
 * ══════════════════════════════════════════════════════════════════
 *
 * WHAT THIS DOES:
 * Migrates all existing data (inbound, outbound, balances) from
 * single-warehouse implicit format to multi-warehouse explicit format.
 *
 * STRATEGY: Non-destructive field addition
 *   - All existing records keep their data exactly as-is
 *   - We ADD warehouseId = WAREHOUSE_MAIN_ID to any record missing it
 *   - This runs once on app startup; subsequent runs are no-ops
 *
 * GUARANTEE: Running this migration 100 times produces the same result
 * as running it once. It is safe to call on every startup.
 *
 * WHAT IS MIGRATED:
 *   inbound records    → add warehouseId if missing
 *   outbound records   → add warehouseId if missing
 *   balance rows       → add warehouseId to each row if missing
 *   periods            → add warehouseId if missing
 *
 * WHAT IS NOT MIGRATED:
 *   sales              → not warehouse-linked (branch-based only)
 *   waste              → already branch-based, stays as-is
 *   transfers          → branch transfers, separate from warehouse
 *
 * ══════════════════════════════════════════════════════════════════
 */

import { WAREHOUSE_MAIN_ID, WAREHOUSE_MAIN } from '../stores/useStockStore';

const asArr = v => (Array.isArray(v) ? v : []);
const asObj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

// ── Migration version key ─────────────────────────────────────────
const MIGRATION_KEY = 'ocash-wh-migration-v1';

/**
 * isMigrationDone
 * Returns true if this migration has already been applied.
 * Prevents re-running on every startup after first execution.
 */
function isMigrationDone() {
  try {
    return localStorage.getItem(MIGRATION_KEY) === 'done';
  } catch {
    return false;
  }
}

function markMigrationDone() {
  try {
    localStorage.setItem(MIGRATION_KEY, 'done');
  } catch {
    // Non-critical — will re-run next startup but is idempotent
  }
}

/**
 * migrateInbound
 * Adds warehouseId = WAREHOUSE_MAIN_ID to all inbound records
 * that don't already have one.
 */
function migrateInbound(records) {
  let changed = false;
  const migrated = asArr(records).map(r => {
    if (r.warehouseId) return r; // already migrated
    changed = true;
    return { ...r, warehouseId: WAREHOUSE_MAIN_ID };
  });
  return { migrated, changed };
}

/**
 * migrateOutbound
 * Same as migrateInbound — adds warehouseId to outbound records.
 */
function migrateOutbound(records) {
  let changed = false;
  const migrated = asArr(records).map(r => {
    if (r.warehouseId) return r;
    changed = true;
    return { ...r, warehouseId: WAREHOUSE_MAIN_ID };
  });
  return { migrated, changed };
}

/**
 * migrateBalances
 * Balance structure: { [branchId]: Array<row> | { rows, ...metadata } }
 * Each row may or may not have warehouseId.
 */
function migrateBalances(balances) {
  let changed = false;
  const migrated = {};

  Object.entries(asObj(balances)).forEach(([branchId, branchData]) => {
    if (Array.isArray(branchData)) {
      // Legacy shape: plain array of rows
      const migratedRows = branchData.map(row => {
        if (row.warehouseId) return row;
        changed = true;
        return { ...row, warehouseId: WAREHOUSE_MAIN_ID };
      });
      migrated[branchId] = migratedRows;
    } else if (branchData && Array.isArray(branchData.rows)) {
      // New shape: { rows, status, ... }
      const migratedRows = branchData.rows.map(row => {
        if (row.warehouseId) return row;
        changed = true;
        return { ...row, warehouseId: WAREHOUSE_MAIN_ID };
      });
      migrated[branchId] = { ...branchData, rows: migratedRows };
    } else {
      migrated[branchId] = branchData; // unknown shape — leave as-is
    }
  });

  return { migrated, changed };
}

/**
 * migratePeriods
 * Adds warehouseId to period snapshots.
 */
function migratePeriods(periods) {
  let changed = false;
  const migrated = asArr(periods).map(p => {
    if (p.warehouseId) return p;
    changed = true;
    const migratedRows = asArr(p.rows).map(r =>
      r.warehouseId ? r : { ...r, warehouseId: WAREHOUSE_MAIN_ID }
    );
    const migratedClosingRows = asArr(p.closingRows).map(r =>
      r.warehouseId ? r : { ...r, warehouseId: WAREHOUSE_MAIN_ID }
    );
    return {
      ...p,
      warehouseId: WAREHOUSE_MAIN_ID,
      rows:        migratedRows,
      closingRows: migratedClosingRows,
    };
  });
  return { migrated, changed };
}

/**
 * ensureDefaultWarehouse
 * Makes sure WAREHOUSE_MAIN exists in the warehouses list.
 * If the list is empty or missing the default, adds it.
 */
function ensureDefaultWarehouse(warehouses) {
  const list = asArr(warehouses);
  const hasMain = list.some(w => w.id === WAREHOUSE_MAIN_ID);
  if (hasMain) return { migrated: list, changed: false };
  return {
    migrated: [WAREHOUSE_MAIN, ...list],
    changed: true,
  };
}

/**
 * runWarehouseMigration
 * ──────────────────────────────────────────────────────────────────
 * Main migration entry point. Called once from App.jsx on startup.
 *
 * @param {Object} stores — Zustand store references
 *   stores.warehouseStore — { getState, setState }
 *   stores.stockStore     — { getState, setState }
 *
 * @returns {{ ran: boolean, changes: Object }}
 */
export function runWarehouseMigration(stores) {
  if (isMigrationDone()) {
    return { ran: false, changes: {} };
  }

  const { warehouseStore, stockStore } = stores;
  const warehouseState = warehouseStore.getState();
  const stockState     = stockStore.getState();
  const changes        = {};

  // ── 1. Ensure default warehouse exists ─────────────────────────
  const { migrated: warehouses, changed: whChanged } =
    ensureDefaultWarehouse(stockState.warehouses);
  if (whChanged) {
    stockStore.setState(s => ({ ...s, warehouses }));
    changes.warehouses = `Added default warehouse ${WAREHOUSE_MAIN_ID}`;
  }

  // ── 2. Migrate inbound records ─────────────────────────────────
  const { migrated: inbound, changed: inChanged } =
    migrateInbound(warehouseState.inbound);
  if (inChanged) {
    warehouseStore.setState(s => ({ ...s, inbound }));
    changes.inbound = `${inbound.filter(r => r.warehouseId === WAREHOUSE_MAIN_ID).length} records tagged`;
  }

  // ── 3. Migrate outbound records ────────────────────────────────
  const { migrated: outbound, changed: outChanged } =
    migrateOutbound(warehouseState.outbound);
  if (outChanged) {
    warehouseStore.setState(s => ({ ...s, outbound }));
    changes.outbound = `${outbound.filter(r => r.warehouseId === WAREHOUSE_MAIN_ID).length} records tagged`;
  }

  // ── 4. Migrate balances ────────────────────────────────────────
  const { migrated: balances, changed: balChanged } =
    migrateBalances(warehouseState.balances);
  if (balChanged) {
    warehouseStore.setState(s => ({ ...s, balances }));
    changes.balances = 'Balance rows tagged with warehouseId';
  }

  // ── 5. Migrate periods ─────────────────────────────────────────
  const { migrated: periods, changed: perChanged } =
    migratePeriods(warehouseState.periods);
  if (perChanged) {
    warehouseStore.setState(s => ({ ...s, periods }));
    changes.periods = `${periods.length} periods tagged`;
  }

  const anyChange = whChanged || inChanged || outChanged || balChanged || perChanged;

  if (anyChange) {
    console.info('[Costify POS Migration] Multi-warehouse migration complete:', changes);
  }

  markMigrationDone();

  return { ran: true, changes };
}

/**
 * resetMigration
 * DEV/ADMIN ONLY — resets the migration flag so it will run again.
 * Useful for testing or if a re-migration is needed after schema change.
 */
export function resetMigration() {
  try {
    localStorage.removeItem(MIGRATION_KEY);
  } catch {}
}
