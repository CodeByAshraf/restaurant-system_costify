/**
 * useAtomicStore — Atomic Cross-Store Transactions with Write-Ahead Log
 *
 * THE PROBLEM:
 * commitGRN writes to 3 separate localStorage keys sequentially.
 * A crash between any two writes = permanent financial inconsistency.
 *
 * THE FIX: Write-Ahead Log (WAL)
 * Before any mutation, write the full intent to localStorage['ocash-wal'].
 * On startup, detect and replay any incomplete operation.
 *
 * WAL Timeline:
 *   [1] walTransaction() writes PENDING entry   ← single atomic write
 *   [2] runWarehouseTransaction(...)             ← store write 1
 *   [3] runCatalogTransaction(...)               ← store write 2
 *   [4] runFinanceTransaction(...)               ← store write 3
 *   [5] walTransaction() marks COMMITTED         ← single atomic write
 *
 * Crash between [1]-[5] → startup finds 'pending' → replay from payload
 * Crash between [5]-[6] → startup finds 'committed' → just clear
 *
 * IDEMPOTENCY: Every replay is safe because:
 *   - inbound:          grnId dedup (filter-then-add)
 *   - supplierReceipts: srEntry.id dedup
 *   - vaultTx:          tx.id dedup
 *   - items:            full array replacement
 */

import { useWarehouseStore }  from './useWarehouseStore';
import { useCatalogStore }    from './useCatalogStore';
import { useOperationsStore } from './useOperationsStore';
import { useFinanceStore }    from './useFinanceStore';
import { useHRStore }         from './useHRStore';
import { useStockStore }      from './useStockStore';
import { walTransaction, recoverFromWAL as walRecover, OP } from './wal';
export { recoverFromWAL } from './wal';  // re-export for App.jsx backward compat
import { WAREHOUSE_MAIN_ID }  from './useStockStore';
import {
  validateGRN,
  validateGRNBusinessRules,
  validateWarehouseTransfer,
  validateTransferBusinessRules,
  validateTreasuryPayment,
  validateVaultTxEntry,
  validateEmployee,
  validateLoan,
  validateInventoryClosePeriod,
} from '../validation/validators.js';
import {
  getCurrentPeriod,
  archiveIfNeeded,
  isPartitioned,
} from './dataLifecycle.js';

const asArr = v => (Array.isArray(v) ? v : []);
const asObj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

// ════════════════════════════════════════════════════════════════════
// WAL engine delegated entirely to wal.js (see imports above)

// WITHIN-STORE TRANSACTIONS (genuinely atomic — single setState)
// ════════════════════════════════════════════════════════════════════

export function runWarehouseTransaction(fn) {
  useWarehouseStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runWarehouseTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

export function runCatalogTransaction(fn) {
  useCatalogStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runCatalogTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

export function runOperationsTransaction(fn) {
  useOperationsStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runOperationsTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

export function runFinanceTransaction(fn) {
  useFinanceStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runFinanceTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

export function runStockTransaction(fn) {
  useStockStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runStockTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

export function runHRTransaction(fn) {
  useHRStore.setState(state => {
    try {
      const delta = fn(state);
      if (!delta || typeof delta !== 'object') return state;
      return { ...state, ...delta };
    } catch (err) {
      console.error('[runHRTransaction] ROLLBACK:', err);
      return state;
    }
  });
}

// ════════════════════════════════════════════════════════════════════
// runTransaction — UNIFIED WAL-PROTECTED TRANSACTION ENTRY POINT
// ════════════════════════════════════════════════════════════════════
/**
 * runTransaction
 * ─────────────────────────────────────────────────────────────────
 * The single entry point for ALL financial mutations.
 * Combines:
 *   • WAL crash protection  (from walTransaction)
 *   • Snapshot + rollback   (guards multi-store atomicity at runtime)
 *   • Zod schema validation (optional, runs before WAL write)
 *   • Structured error      (normalizeError-compatible throw)
 *
 * API:
 *   runTransaction({
 *     opType:   OP.COMMIT_SALES_POST,          // WAL operation type
 *     opId:     'SP-2026-001',                  // unique idempotency key
 *     payload:  { ... },                        // WAL replay payload (serializable)
 *     validate: () => { ok, first, ... },       // optional pre-flight check
 *     apply:    (stores) => void,               // the actual mutations
 *   })
 *
 * Protocol:
 *   1. validate() — if fails: throw validation error, NO WAL write
 *   2. snapshot() — capture pre-mutation state for rollback
 *   3. walBegin   — write PENDING to WAL (via walTransaction)
 *   4. apply()    — execute store mutations
 *      ↳ if throws: rollback snapshot, WAL stays PENDING (crash-recoverable)
 *   5. walCommit  — WAL entry marked COMMITTED
 *
 * On restart after crash between 3-4:
 *   → recoverFromWAL replays payload via REPLAY_HANDLERS (idempotent)
 *
 * @param {Object} opts
 *   @param {string}    opType   — OP.* constant
 *   @param {string}    opId     — unique ID (idempotency key)
 *   @param {Object}    payload  — serializable replay data
 *   @param {Function}  [validate] — () => { ok, first, ... }
 *   @param {Function}  apply    — (stores) => void
 */
export function runTransaction({ opType, opId, payload, validate, apply }) {
  if (!opType) throw new Error('[runTransaction] opType is required');
  if (!opId)   throw new Error('[runTransaction] opId is required');
  if (typeof apply !== 'function')
    throw new Error('[runTransaction] apply must be a function');

  // ── Step 1: Validation (before any I/O) ──────────────────────────
  if (validate) {
    const result = validate();
    if (result && result.ok === false) {
      throw Object.assign(
        new Error(result.first || result.reason || 'Validation failed'),
        { validationError: result }
      );
    }
  }

  // ── Step 4: Auto-archive if period changed ───────────────────────
  // Runs AFTER validation, BEFORE snapshot+apply.
  // Moves active → archive[lastPeriod] for partitioned stores.
  // Idempotent: safe if WAL replays this transaction on next startup.
  _archiveStoresIfNeeded();

  // ── Step 2: Snapshot for in-process rollback ──────────────────────
  // (WAL handles crash recovery; snapshot handles runtime apply() throws)
  // Taken AFTER archive so snapshot reflects the clean new-period state.
  const snap = _snapshot();

  // ── Step 3+4+5: WAL-protected execution ──────────────────────────
  const stores = {
    runWarehouseTransaction,
    runCatalogTransaction,
    runFinanceTransaction,
    runOperationsTransaction,
    runStockTransaction,
    runHRTransaction,
  };

  walTransaction(opType, opId, payload, () => {
    try {
      apply(stores);
    } catch (err) {
      // Rollback: restore pre-mutation state
      _rollback(snap);
      console.error(`[runTransaction] ROLLBACK after apply() failure in ${opType}/${opId}:`, err);
      throw err; // WAL stays PENDING → crash-recoverable on restart
    }
  });
}

// ── Internal snapshot/rollback (NOT exported — internal use only) ─

/**
 * _archiveStoresIfNeeded
 * Checks each partitioned store and moves active → archive if period changed.
 * Called inside runTransaction, after validation, before snapshot.
 *
 * WHICH STORES ARE PARTITIONED:
 *   Operations: sales, purchases, waste, transfers (high-volume calcEngine inputs)
 *   Warehouse:  inbound, outbound                 (high-volume ledger)
 *   Finance:    expenses, vaultTx per-branch       (moderate volume)
 *
 * Single-entity stores (employees, items, recipes) do NOT need partitioning —
 * they are reference data, not transaction logs.
 *
 * CRASH SAFETY:
 *   Each store.setState is a single atomic Zustand operation.
 *   If the app crashes between two setState calls here, the WAL replay
 *   will call this function again — idempotent per store.
 */
function _archiveStoresIfNeeded() {
  const current = getCurrentPeriod();

  // ── Operations store: sales, purchases, waste, transfers ────────
  const opsState = useOperationsStore.getState();
  const opsFields = ['sales', 'purchases', 'waste', 'transfers'];
  const opsUpdates = {};

  for (const field of opsFields) {
    const val = opsState[field];
    if (isPartitioned(val)) {
      const { updated, archived } = archiveIfNeeded(val, current);
      if (archived) opsUpdates[field] = updated;
    }
  }
  if (Object.keys(opsUpdates).length > 0) {
    useOperationsStore.setState(s => ({ ...s, ...opsUpdates }));
  }

  // ── Warehouse store: inbound, outbound ───────────────────────────
  const whState  = useWarehouseStore.getState();
  const whFields = ['inbound', 'outbound'];
  const whUpdates = {};

  for (const field of whFields) {
    const val = whState[field];
    if (isPartitioned(val)) {
      const { updated, archived } = archiveIfNeeded(val, current);
      if (archived) whUpdates[field] = updated;
    }
  }
  if (Object.keys(whUpdates).length > 0) {
    useWarehouseStore.setState(s => ({ ...s, ...whUpdates }));
  }

  // ── Finance store: expenses ──────────────────────────────────────
  const finState = useFinanceStore.getState();
  if (isPartitioned(finState.expenses)) {
    const { updated, archived } = archiveIfNeeded(finState.expenses, current);
    if (archived) useFinanceStore.setState(s => ({ ...s, expenses: updated }));
  }
}

function _snapshot() {
  return {
    warehouse:  useWarehouseStore.getState(),
    catalog:    useCatalogStore.getState(),
    operations: useOperationsStore.getState(),
    finance:    useFinanceStore.getState(),
    hr:         useHRStore.getState(),
    stock:      useStockStore.getState(),
  };
}

function _rollback(snap) {
  try {
    useWarehouseStore.setState(snap.warehouse);
    useCatalogStore.setState(snap.catalog);
    useOperationsStore.setState(snap.operations);
    useFinanceStore.setState(snap.finance);
    useHRStore.setState(snap.hr);
    useStockStore.setState(snap.stock);
    console.info('[runTransaction] Rollback complete');
  } catch (rbErr) {
    console.error('[runTransaction] CRITICAL: Rollback failed!', rbErr);
  }
}

// ════════════════════════════════════════════════════════════════════
// applyGRNPayload — idempotent core (used by commitGRN + recovery)
// ════════════════════════════════════════════════════════════════════

function applyGRNPayload(payload) {
  const {
    grnId, editGrnId,
    newRecords, updatedItems, recipesSnapshot,
    srEntry, vaultEntry,
  } = payload;

  // 1. inbound — dedup by grnId (idempotent)
  runWarehouseTransaction(s => {
    const keepKey = editGrnId || grnId;
    const others  = asArr(s.inbound).filter(r => r.grnId !== keepKey);
    return { inbound: [...others, ...newRecords] };
  });

  // 2. items + recipes — replacement (idempotent)
  if (updatedItems) {
    runCatalogTransaction(() => {
      const delta = { items: updatedItems };
      if (recipesSnapshot) delta.recipes = recipesSnapshot;
      return delta;
    });
  }

  // 3. finance — dedup by entry id (idempotent)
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
        delta.vaultTx   = {
          ...asObj(s.vaultTx),
          [branchId]: [...others, tx],
        };
      }

      return Object.keys(delta).length ? delta : s;
    });
  }
}

// ════════════════════════════════════════════════════════════════════
// commitGRN — WAL-protected, crash-safe
// ════════════════════════════════════════════════════════════════════

export function commitGRN({
  grnId, editGrnId,
  newRecords, updatedItems, recipesUpdater,
  srEntry, vaultEntry,
}) {
  // ── STEP 0: Schema + Business Rule Validation — NO WAL if invalid ─
  // Zod schema: validates types, required fields, positive numbers
  const schemaResult = validateGRN({
    grnId, editGrnId, newRecords, updatedItems,
    recipesSnapshot: null,  // pre-computed below
    srEntry:    srEntry    || null,
    vaultEntry: vaultEntry || null,
  });
  if (!schemaResult.ok) {
    throw Object.assign(
      new Error(schemaResult.first),
      { validationError: schemaResult }
    );
  }

  // Business rules: duplicate invoice, future dates, total consistency
  const existingInbound = useWarehouseStore.getState().inbound || [];
  const businessResult  = validateGRNBusinessRules(
    { grnId, editGrnId, newRecords, srEntry, vaultEntry },
    existingInbound
  );
  if (!businessResult.ok) {
    throw Object.assign(
      new Error(businessResult.first),
      { validationError: businessResult }
    );
  }

  // ── STEP 1: Pre-compute recipes snapshot (functions can't be WAL'd)
  let recipesSnapshot = null;
  if (recipesUpdater) {
    try {
      recipesSnapshot = recipesUpdater(asArr(useCatalogStore.getState().recipes));
    } catch (err) {
      console.error('[commitGRN] recipesUpdater failed (non-fatal):', err);
    }
  }

  const payload = {
    grnId,
    editGrnId:       editGrnId       || null,
    newRecords,
    updatedItems:    updatedItems    || null,
    recipesSnapshot,
    srEntry:         srEntry         || null,
    vaultEntry:      vaultEntry      || null,
  };

  // ── STEP 2: WAL-protected via walTransaction (see above) ──

  walTransaction(OP.COMMIT_GRN, grnId, payload, () => applyGRNPayload(payload));

}


// ════════════════════════════════════════════════════════════════════
// recoverFromWAL exported once at top of file (line 36)


// ════════════════════════════════════════════════════════════════════
// ALL COMMITS — WAL-protected via runTransaction()
// ════════════════════════════════════════════════════════════════════

/**
 * commitSalesPost
 * WAL payload: snapshot of affected sales + new salesEntries
 * Idempotency: id-based replacement in replayCommitSalesPost
 */
export function commitSalesPost({ salesUpdater, salesEntriesUpdater, opId }) {
  // Pre-compute snapshot (functions can't be WAL'd)
  const currentSales   = asArr(useOperationsStore.getState().sales);
  const currentEntries = asArr(useOperationsStore.getState().salesEntries);
  const updatedSales   = salesUpdater(currentSales);
  const updatedEntries = salesEntriesUpdater ? salesEntriesUpdater(currentEntries) : currentEntries;

  // Find affected records for minimal replay payload
  const changedIds      = new Set(
    updatedSales.filter((s,i) => JSON.stringify(s) !== JSON.stringify(currentSales[i])).map(s => s.id)
  );
  const salesSnapshot   = updatedSales.filter(s => changedIds.has(s.id));
  const entryIds        = new Set(currentEntries.map(e => e.id));
  const newEntries      = updatedEntries.filter(e => !entryIds.has(e.id));

  const txOpId = opId || `SP-${Date.now()}`;

  runTransaction({
    opType:  OP.COMMIT_SALES_POST,
    opId:    txOpId,
    payload: { salesSnapshot, salesEntriesSnapshot: newEntries },
    apply:   () => {
      runOperationsTransaction(() => ({
        sales:        updatedSales,
        salesEntries: updatedEntries,
      }));
    },
  });
}

/**
 * commitBranchReceiptsPost
 * CROSS-STORE: warehouse (outbound) + operations (purchases)
 * WAL payload: full snapshots for idempotent replay
 */
export function commitBranchReceiptsPost({ outboundUpdater, purchasesUpdater, opId }) {
  const currentOutbound  = asArr(useWarehouseStore.getState().outbound);
  const currentPurchases = asArr(useOperationsStore.getState().purchases);
  const updatedOutbound  = outboundUpdater(currentOutbound);
  const updatedPurchases = purchasesUpdater(currentPurchases);

  // Replay payload: what changed (minimal but sufficient for idempotency)
  const changedOutboundIds = new Set(
    updatedOutbound.filter((r,i) => JSON.stringify(r) !== JSON.stringify(currentOutbound[i])).map(r => r.id)
  );
  const outboundIds     = [...changedOutboundIds];
  // For status-change ops, capture the target status from the first changed record
  const firstChanged    = updatedOutbound.find(r => changedOutboundIds.has(r.id));
  const outboundStatus  = firstChanged ? { status: firstChanged.status, confirmedAt: firstChanged.confirmedAt, confirmedBy: firstChanged.confirmedBy, finalizedAt: firstChanged.finalizedAt } : {};

  const existingPurchaseIds = new Set(currentPurchases.map(p => p.id));
  const purchaseEntries     = updatedPurchases.filter(p => !existingPurchaseIds.has(p.id));

  const txOpId = opId || `BR-${Date.now()}`;

  runTransaction({
    opType:  OP.COMMIT_BRANCH_RECEIPTS,
    opId:    txOpId,
    payload: { outboundIds, outboundStatus, purchaseEntries },
    apply:   () => {
      runWarehouseTransaction(()  => ({ outbound:  updatedOutbound  }));
      runOperationsTransaction(() => ({ purchases: updatedPurchases }));
    },
  });
}

/**
 * commitTreasuryPayment
 * Single finance store — WAL adds crash-recovery guarantee.
 * Payload: { payment, vaultTxEntry } — both have unique ids for dedup.
 */
export function commitTreasuryPayment({ payment, vaultTxEntry, opId }) {
  // ── Validation ─────────────────────────────────────────────────
  if (payment) {
    const pv = validateTreasuryPayment(payment);
    if (!pv.ok) throw Object.assign(new Error(`[commitTreasuryPayment] ${pv.summary}`), { validationResult: pv });
  }
  if (vaultTxEntry) {
    const vv = validateVaultTxEntry(vaultTxEntry);
    if (!vv.ok) throw Object.assign(new Error(`[commitTreasuryPayment] ${vv.summary}`), { validationResult: vv });
  }

  const txOpId = opId || `TP-${payment?.id || Date.now()}`;

  runTransaction({
    opType:  OP.COMMIT_TREASURY_PAYMENT,
    opId:    txOpId,
    payload: { payment: payment || null, vaultTxEntry: vaultTxEntry || null },
    apply:   () => {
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
    },
  });
}

/**
 * commitHRSave
 * Single HR store — WAL adds crash-recovery guarantee.
 * Payload: snapshots of affected employees + loans for idempotent replay.
 */
export function commitHRSave({ employeesUpdater, loansUpdater, opId }) {
  // ── Validation — spot-check changed records ────────────────────
  if (employeesUpdater) {
    const preview = employeesUpdater(asArr(useHRStore.getState().employees));
    const newRecs = preview.filter(e => !asArr(useHRStore.getState().employees).find(x => x.id === e.id));
    newRecs.forEach(emp => {
      const ev = validateEmployee(emp);
      if (!ev.ok) throw Object.assign(new Error(`[commitHRSave] موظف: ${ev.summary}`), { validationResult: ev });
    });
  }
  if (loansUpdater) {
    const preview = loansUpdater(asArr(useHRStore.getState().loans));
    const newLoans = preview.filter(l => !asArr(useHRStore.getState().loans).find(x => x.id === l.id));
    newLoans.forEach(loan => {
      const lv = validateLoan(loan);
      if (!lv.ok) throw Object.assign(new Error(`[commitHRSave] سلفة: ${lv.summary}`), { validationResult: lv });
    });
  }

  const currentEmployees = asArr(useHRStore.getState().employees);
  const currentLoans     = asArr(useHRStore.getState().loans);
  const updatedEmployees = employeesUpdater ? employeesUpdater(currentEmployees) : currentEmployees;
  const updatedLoans     = loansUpdater     ? loansUpdater(currentLoans)         : currentLoans;

  // Payload: only changed/new records (for minimal WAL size)
  const empIds      = new Set(currentEmployees.map(e => e.id));
  const loanIds     = new Set(currentLoans.map(l => l.id));
  const changedEmps = updatedEmployees.filter(e =>
    !empIds.has(e.id) || JSON.stringify(e) !== JSON.stringify(currentEmployees.find(x => x.id === e.id))
  );
  const changedLoans = updatedLoans.filter(l =>
    !loanIds.has(l.id) || JSON.stringify(l) !== JSON.stringify(currentLoans.find(x => x.id === l.id))
  );

  const txOpId = opId || `HR-${Date.now()}`;

  runTransaction({
    opType:  OP.COMMIT_HR_SAVE,
    opId:    txOpId,
    payload: {
      employeesSnapshot: changedEmps.length  > 0 ? changedEmps  : null,
      loansSnapshot:     changedLoans.length > 0 ? changedLoans : null,
    },
    apply:   () => {
      runHRTransaction(() => ({
        employees: updatedEmployees,
        loans:     updatedLoans,
      }));
    },
  });
}

/**
 * commitInventoryClose
 * Single warehouse store — WAL makes the closing permanent and crash-safe.
 * Payload: balances + periods snapshots for deterministic replay.
 */
export function commitInventoryClose({ balancesUpdater, periodsUpdater, opId }) {
  // ── Validation — check new periods being added ─────────────────
  if (periodsUpdater) {
    const currentPeriods = asArr(useWarehouseStore.getState().periods);
    const previewPeriods = periodsUpdater(currentPeriods);
    const existingKeys   = new Set(currentPeriods.map(p => p.monthKey));
    previewPeriods.filter(p => !existingKeys.has(p.monthKey)).forEach(period => {
      const pv = validateInventoryClosePeriod(period);
      if (!pv.ok) throw Object.assign(new Error(`[commitInventoryClose] ${pv.summary}`), { validationResult: pv });
    });
  }

  const currentBalances = asObj(useWarehouseStore.getState().balances);
  const currentPeriods  = asArr(useWarehouseStore.getState().periods);
  const updatedBalances = balancesUpdater(currentBalances);
  const updatedPeriods  = periodsUpdater ? periodsUpdater(currentPeriods) : currentPeriods;

  // Find new/changed periods for minimal replay payload
  const existingKeys   = new Set(currentPeriods.map(p => p.monthKey));
  const changedPeriods = updatedPeriods.filter(p =>
    !existingKeys.has(p.monthKey) ||
    JSON.stringify(p) !== JSON.stringify(currentPeriods.find(x => x.monthKey === p.monthKey))
  );

  const txOpId = opId || `IC-${Date.now()}`;

  runTransaction({
    opType:  OP.COMMIT_INVENTORY_CLOSE,
    opId:    txOpId,
    payload: {
      balancesSnapshot: updatedBalances,
      periodsSnapshot:  changedPeriods.length > 0 ? changedPeriods : null,
    },
    apply:   () => {
      runWarehouseTransaction(() => ({
        balances: updatedBalances,
        periods:  updatedPeriods,
      }));
    },
  });
}

/**
 * commitWarehouseTransfer — WAL-protected warehouse-to-warehouse transfer
 *
 * Moves stock from one internal warehouse to another.
 * Generates:
 *   - outbound record on fromWarehouse (deduction)
 *   - inbound  record on toWarehouse  (addition)
 *   - warehouseTransfer audit record
 *
 * Protected by WAL: crash-safe, idempotent, fully recoverable.
 *
 * @param {Object} params
 *   @param {string}   transferId       — unique ID for this operation
 *   @param {string}   fromWarehouseId  — source warehouse
 *   @param {string}   toWarehouseId    — destination warehouse
 *   @param {string}   itemId           — item being transferred
 *   @param {number}   qty              — quantity to transfer
 *   @param {number}   unitCost         — cost per unit (WAC)
 *   @param {string}   date             — YYYY-MM-DD
 *   @param {string}   notes            — optional memo
 *   @param {string}   currentUser      — who initiated
 */
export function commitWarehouseTransfer({
  transferId,
  fromWarehouseId,
  toWarehouseId,
  itemId,
  qty,
  unitCost,
  date,
  notes = '',
  currentUser = 'system',
}) {
  // ── Validate — Schema + Business Rules ───────────────────────────
  const wtValidation = validateWarehouseTransfer({
    transferId, fromWarehouseId, toWarehouseId,
    itemId, qty, unitCost, date,
    notes: notes || '',
    currentUser,
  });
  if (!wtValidation.ok) {
    throw Object.assign(
      new Error(wtValidation.first),
      { validationError: wtValidation }
    );
  }

  // Business rule: sufficient stock in source warehouse
  const { inbound, outbound, balances } = useWarehouseStore.getState();
  const stockResult = validateTransferBusinessRules(
    { fromWarehouseId, itemId, qty: +qty },
    (whId, iId) => {
      let open = 0;
      Object.values(balances || {}).forEach(bd => {
        const rows = Array.isArray(bd) ? bd : Array.isArray(bd?.rows) ? bd.rows : [];
        const r = rows.find(x => x?.itemId === iId && (x.warehouseId || 'WH-MAIN') === whId);
        if (r) open += +(r.openQty || 0);
      });
      const inQ  = (inbound  || []).filter(r => r.itemId===iId && (r.warehouseId||'WH-MAIN')===whId).reduce((s,r)=>s+(+r.qty||0),0);
      const outQ = (outbound || []).filter(r => r.itemId===iId && (r.warehouseId||'WH-MAIN')===whId).reduce((s,r)=>s+(+r.qty||0),0);
      return open + inQ - outQ;
    }
  );
  if (!stockResult.ok) {
    throw Object.assign(
      new Error(stockResult.first),
      { validationError: stockResult }
    );
  }

  const safeQty  = +qty;
  const safeCost = isFinite(+unitCost) ? +unitCost : 0;
  const today    = date || new Date().toISOString().split('T')[0];
  const ts       = new Date().toISOString();

  // ── Build records ─────────────────────────────────────────────
  const outRecord = {
    id:              `OUT-WT-${transferId}`,
    warehouseId:     fromWarehouseId,
    itemId,
    qty:             safeQty,
    unitCost:        safeCost,
    total:           safeQty * safeCost,
    date:            today,
    notes:           `تحويل بين مخازن → ${toWarehouseId} | ${notes}`.trim(),
    type:            'warehouse_transfer_out',
    transactionType: 'TRANSFER_OUT',
    toWarehouseId,
    transferId,
    createdAt:       ts,
    createdBy:       currentUser,
  };

  const inRecord = {
    id:              `IN-WT-${transferId}`,
    warehouseId:     toWarehouseId,
    itemId,
    qty:             safeQty,
    unitCost:        safeCost,
    total:           safeQty * safeCost,
    date:            today,
    notes:           `تحويل بين مخازن ← ${fromWarehouseId} | ${notes}`.trim(),
    type:            'warehouse_transfer_in',
    transactionType: 'TRANSFER_IN',            // ← unified type for stock report
    fromWarehouseId,                            // ← source reference
    transferId,
    grnId:           `WT-${transferId}`,
    createdAt:       ts,
    createdBy:       currentUser,
  };

  const transferRecord = {
    id:              transferId,
    fromWarehouseId,
    toWarehouseId,
    itemId,
    qty:             safeQty,
    unitCost:        safeCost,
    total:           safeQty * safeCost,
    date:            today,
    notes,
    status:          'committed',
    outboundRecordId: outRecord.id,
    inboundRecordId:  inRecord.id,
    createdAt:       ts,
    createdBy:       currentUser,
  };

  const payload = { transferId, outRecord, inRecord, transferRecord };

  // ── WAL-protected execution ───────────────────────────────────
  walTransaction(
    OP.COMMIT_WAREHOUSE_TRANSFER,
    transferId,
    payload,
    () => {
      // Both mutations in one logical transaction
      // outbound (deduction from source)
      runWarehouseTransaction(s => ({
        outbound: [...asArr(s.outbound), outRecord],
        inbound:  [...asArr(s.inbound),  inRecord],
      }));

      // Audit trail in stock store
      runStockTransaction(s => ({
        warehouseTransfers: [...asArr(s.warehouseTransfers), transferRecord],
      }));
    }
  );
}

// Debug utilities
export const getWALState = () => { try { return JSON.parse(localStorage.getItem('ocash-wal') || '[]'); } catch { return []; } };
export const clearWAL    = () => { try { localStorage.removeItem('ocash-wal'); } catch {} };
// recoverFromWAL: exported from top of file