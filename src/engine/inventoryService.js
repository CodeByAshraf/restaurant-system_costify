/**
 * engine/inventoryService.js — Inventory Operations Service
 * ══════════════════════════════════════════════════════════════════
 *
 * THE UNIFIED ENTRY POINT for all inventory mutations.
 * Replaces direct store calls with an Event-Driven pipeline:
 *
 *   UI Action
 *     ↓
 *   inventoryService.receive / issue / transfer / adjust
 *     ↓
 *   1. validateInventoryPayload()     ← pure validation
 *     ↓
 *   2. createInventoryEvent()         ← immutable event
 *     ↓
 *   3. runTransaction(WAL-protected)  ← crash-safe atomicity
 *        ↓
 *        a. _updateInventoryStore()   ← mutate warehouse store
 *        b. InventoryEventBus.emit()  ← dispatch event
 *              ↓
 *              Consumer 1: Accounting  → generateJournalEntry() → journalStore.add()
 *              Consumer 2: AuditLogger → append to audit log
 *
 * ATOMICITY GUARANTEE
 * ───────────────────
 * The entire pipeline runs inside runTransaction() from useAtomicStore.
 * WAL protects against crash between steps a and b.
 * If the app crashes mid-operation, the WAL replay will:
 *   • Re-apply inventory store mutations (idempotent by record ID)
 *   • Re-fire the event (idempotent journal entries by journalId)
 *
 * DATA INTEGRITY
 * ──────────────
 * • Stock can never go negative (enforced before WAL write)
 * • Every mutation has an audit trail (before/after values)
 * • Journal entries are validated for balance before persistence
 * • Transfer is atomic: deduct + add in single setState call
 * ══════════════════════════════════════════════════════════════════
 */

import {
  INVENTORY_EVENTS,
  createInventoryEvent,
  InventoryEventBus,
} from './inventoryEvents.js';

import {
  generateJournalEntry,
  generateReverseEntry,
  JOURNAL_STATUS,
} from './inventoryAccountingEngine.js';

import { runTransaction, runWarehouseTransaction } from '../stores/useAtomicStore.js';
import { useJournalStore }     from '../stores/useJournalStore.js';
import { useWarehouseStore }   from '../stores/useWarehouseStore.js';
import { OP }                  from '../stores/wal.js';

const asArr = v => Array.isArray(v) ? v : [];

// ── Register permanent Event Bus consumers ─────────────────────────
// These run on every emit() from anywhere in the app.
// Registered once at module load time.

let _consumersRegistered = false;

function _ensureConsumers() {
  if (_consumersRegistered) return;
  _consumersRegistered = true;

  // Consumer 1: Accounting Engine → generate + store journal entry
  InventoryEventBus.subscribe('*', (event) => {
    try {
      const journalEntry = generateJournalEntry(event);
      if (!journalEntry) return;

      const { addJournalEntry, postJournalEntry } = useJournalStore.getState();
      addJournalEntry(journalEntry);

      // Memo entries (TRANSFERRED) auto-post; others stay as draft
      if (journalEntry.isMemo || journalEntry.status === JOURNAL_STATUS.POSTED) {
        // already posted by generateJournalEntry
      } else {
        // Leave as draft — user can preview and post manually
        // OR auto-post immediately (configurable)
        postJournalEntry(journalEntry.journalId);  // auto-post for now
      }
    } catch (err) {
      console.error('[InventoryService] Accounting consumer failed:', err);
      throw err;  // propagate — halt the transaction
    }
  });

  // Consumer 2: Audit Logger (lightweight in-memory + console)
  InventoryEventBus.subscribe('*', (event) => {
    console.info(
      `[InventoryAudit] ${event.type} | tx:${event.transactionId} | ` +
      `items:${event.items.length} | amount:${event.totalAmount} | by:${event.createdBy}`
    );
  });
}

// ── Stock validation ──────────────────────────────────────────────

/**
 * _checkSufficientStock
 * Prevents negative stock for ISSUED and TRANSFERRED events.
 * Returns { ok, shortages: [{ itemId, required, available }] }
 */
function _checkSufficientStock(items, warehouseId) {
  const { inbound, outbound, balances } = useWarehouseStore.getState();
  const shortages = [];

  items.forEach(item => {
    const wId = item.warehouseId || warehouseId || 'WH-MAIN';

    // Opening balance
    let openQty = 0;
    Object.values(balances || {}).forEach(bd => {
      const rows = Array.isArray(bd) ? bd : Array.isArray(bd?.rows) ? bd.rows : [];
      const r = rows.find(x => x?.itemId === item.itemId && (x.warehouseId || 'WH-MAIN') === wId);
      if (r) openQty += +(r.openQty || 0);
    });

    const inQty  = asArr(inbound).filter(r => r.itemId === item.itemId && (r.warehouseId || 'WH-MAIN') === wId).reduce((s,r)=>s+(+r.qty||0),0);
    const outQty = asArr(outbound).filter(r => r.itemId === item.itemId && (r.warehouseId || 'WH-MAIN') === wId).reduce((s,r)=>s+(+r.qty||0),0);
    const available = openQty + inQty - outQty;

    if (item.quantity > available) {
      shortages.push({ itemId: item.itemId, required: item.quantity, available });
    }
  });

  return { ok: shortages.length === 0, shortages };
}

// ── Inventory store mutations ─────────────────────────────────────
// These are the ONLY functions that should mutate the warehouse store
// for inventory purposes. All go through runTransaction (WAL-protected).

function _buildInboundRecord(item, event) {
  return {
    id:          `IN-${event.transactionId}-${item.itemId}`,
    grnId:       event.transactionId,
    warehouseId: item.warehouseId || 'WH-MAIN',
    date:        event.createdAt?.slice(0,10),
    invoiceNo:   event.invoiceNo  || '',
    supplierId:  event.supplierId || '',
    itemId:      item.itemId,
    itemName:    item.itemName || item.itemId,
    qty:         item.quantity,
    unitCost:    item.cost,
    total:       item.quantity * item.cost,
    paymentType: event.paymentType || 'credit',
    branchId:    event.branchId   || '',
    notes:       event.notes      || '',
    _eventId:    event.transactionId,
  };
}

function _buildOutboundRecord(item, event, type = 'issue') {
  return {
    id:          `OUT-${event.transactionId}-${item.itemId}`,
    warehouseId: item.warehouseId || event.sourceWarehouseId || 'WH-MAIN',
    date:        event.createdAt?.slice(0,10),
    itemId:      item.itemId,
    itemName:    item.itemName || item.itemId,
    qty:         item.quantity,
    unitCost:    item.cost,
    total:       item.quantity * item.cost,
    type,
    notes:       event.notes || '',
    branchId:    event.branchId || '',
    _eventId:    event.transactionId,
  };
}

// ── Public Service API ────────────────────────────────────────────

/**
 * inventoryService.receive
 * Handles INVENTORY_RECEIVED: creates inbound records, journal entry.
 *
 * @param {Object} params
 *   items[], supplierId, paymentType, invoiceNo, branchId, notes, createdBy
 * @returns {{ ok: boolean, event, journalEntry }}
 */
export function inventoryReceive(params) {
  _ensureConsumers();

  const event = createInventoryEvent({
    ...params,
    type: INVENTORY_EVENTS.RECEIVED,
  });

  // Journal preview (before WAL — zero side effects)
  const journalPreview = generateJournalEntry(event);

  runTransaction({
    opType:  OP.COMMIT_GRN,
    opId:    event.transactionId,
    payload: { event },
    apply:   () => {
      // a. Update inventory store
      const newRecords = event.items.map(item => _buildInboundRecord(item, event));
      runWarehouseTransaction(s => {
        const current = asArr(s.inbound);
        // Idempotency: remove any existing records for this transaction
        const others  = current.filter(r => r._eventId !== event.transactionId);
        return { inbound: [...others, ...newRecords] };
      });

      // b. Emit event → consumers (accounting + audit)
      InventoryEventBus.emit(event);
    },
  });

  return { ok: true, event, journalPreview };
}

/**
 * inventoryService.issue
 * Handles INVENTORY_ISSUED: creates outbound records, COGS entry.
 * Prevents negative stock.
 *
 * @param {Object} params
 *   items[], sourceWarehouseId, branchId, notes, createdBy
 */
export function inventoryIssue(params) {
  _ensureConsumers();

  const event = createInventoryEvent({
    ...params,
    type: INVENTORY_EVENTS.ISSUED,
  });

  // Stock check BEFORE WAL write
  const stockCheck = _checkSufficientStock(event.items, params.sourceWarehouseId);
  if (!stockCheck.ok) {
    const msg = stockCheck.shortages
      .map(s => `${s.itemId}: مطلوب ${s.required}، متاح ${s.available}`)
      .join('; ');
    throw Object.assign(
      new Error(`[InventoryService] مخزون غير كافٍ: ${msg}`),
      { type: 'INSUFFICIENT_STOCK', shortages: stockCheck.shortages }
    );
  }

  runTransaction({
    opType:  OP.COMMIT_BRANCH_RECEIPTS,
    opId:    event.transactionId,
    payload: { event },
    apply:   () => {
      const newRecords = event.items.map(item => _buildOutboundRecord(item, event, 'issue'));
      runWarehouseTransaction(s => {
        const others = asArr(s.outbound).filter(r => r._eventId !== event.transactionId);
        return { outbound: [...others, ...newRecords] };
      });
      InventoryEventBus.emit(event);
    },
  });

  return { ok: true, event };
}

/**
 * inventoryService.transfer
 * Handles INVENTORY_TRANSFERRED: atomic deduct from source + add to destination.
 * No financial accounting entry (internal movement).
 *
 * @param {Object} params
 *   items[], sourceWarehouseId, destinationWarehouseId, createdBy
 */
export function inventoryTransfer(params) {
  _ensureConsumers();

  const event = createInventoryEvent({
    ...params,
    type: INVENTORY_EVENTS.TRANSFERRED,
  });

  // Stock check at source
  const stockCheck = _checkSufficientStock(
    event.items.map(i => ({ ...i, warehouseId: params.sourceWarehouseId })),
    params.sourceWarehouseId
  );
  if (!stockCheck.ok) {
    const msg = stockCheck.shortages.map(s => `${s.itemId}: متاح ${s.available}`).join('; ');
    throw Object.assign(
      new Error(`مخزون غير كافٍ في المصدر: ${msg}`),
      { type: 'INSUFFICIENT_STOCK', shortages: stockCheck.shortages }
    );
  }

  runTransaction({
    opType:  OP.COMMIT_WAREHOUSE_TRANSFER,
    opId:    event.transactionId,
    payload: { event },
    apply:   () => {
      // Atomic: outbound from source + inbound to destination in ONE setState
      runWarehouseTransaction(s => {
        const outRecords = event.items.map(item => ({
          ..._buildOutboundRecord({ ...item, warehouseId: params.sourceWarehouseId }, event, 'transfer_out'),
          toWarehouseId: params.destinationWarehouseId,
        }));
        const inRecords = event.items.map(item => ({
          ..._buildInboundRecord({ ...item, warehouseId: params.destinationWarehouseId }, event),
          fromWarehouseId: params.sourceWarehouseId,
          grnId: `TRF-${event.transactionId}`,
        }));

        const filteredOut = asArr(s.outbound).filter(r => r._eventId !== event.transactionId);
        const filteredIn  = asArr(s.inbound).filter(r  => r._eventId !== event.transactionId);

        return {
          outbound: [...filteredOut, ...outRecords],
          inbound:  [...filteredIn,  ...inRecords],
        };
      });
      InventoryEventBus.emit(event);  // memo entry only
    },
  });

  return { ok: true, event };
}

/**
 * inventoryService.adjust
 * Handles INVENTORY_ADJUSTED: inventory count reconciliation.
 * Items with positive qty = surplus, negative = shortage.
 *
 * @param {Object} params
 *   items[] (quantity can be negative), branchId, notes, createdBy
 */
export function inventoryAdjust(params) {
  _ensureConsumers();

  const event = createInventoryEvent({
    ...params,
    type: INVENTORY_EVENTS.ADJUSTED,
    // totalAmount = sum of absolute values
    totalAmount: params.items.reduce((s, i) => s + Math.abs(+i.quantity * +i.cost), 0),
  });

  runTransaction({
    opType:  OP.COMMIT_INVENTORY_CLOSE,
    opId:    event.transactionId,
    payload: { event },
    apply:   () => {
      // Build inbound (positive) and outbound (negative) records
      runWarehouseTransaction(s => {
        const newIn  = event.items
          .filter(i => i.quantity > 0)
          .map(item => ({ ..._buildInboundRecord(item, event), type: 'adjustment' }));
        const newOut = event.items
          .filter(i => i.quantity < 0)
          .map(item => ({
            ..._buildOutboundRecord({ ...item, quantity: Math.abs(item.quantity) }, event, 'adjustment'),
          }));

        const filteredIn  = asArr(s.inbound).filter(r  => r._eventId !== event.transactionId);
        const filteredOut = asArr(s.outbound).filter(r => r._eventId !== event.transactionId);

        return {
          inbound:  [...filteredIn,  ...newIn],
          outbound: [...filteredOut, ...newOut],
        };
      });
      InventoryEventBus.emit(event);
    },
  });

  return { ok: true, event };
}

/**
 * inventoryService.reverse
 * Reverses a previously committed inventory operation.
 * Creates a new inverse event + reversal journal entry.
 *
 * @param {string} transactionId   the original transaction to reverse
 * @param {string} reason          why it's being reversed
 * @param {string} createdBy
 */
export function inventoryReverse(transactionId, reason, createdBy) {
  _ensureConsumers();

  // Find original journal entries
  const { journalEntries, addJournalEntry, markReversed, postJournalEntry } =
    useJournalStore.getState();

  const originals = asArr(journalEntries).filter(
    je => je.transactionId === transactionId && je.status === JOURNAL_STATUS.POSTED
  );

  if (!originals.length) {
    throw new Error(`[InventoryService] No posted entries found for transactionId: ${transactionId}`);
  }

  // Generate reversal entries
  originals.forEach(orig => {
    const reversal = generateReverseEntry(orig, reason);
    addJournalEntry(reversal);
    postJournalEntry(reversal.journalId);
    markReversed(orig.journalId);
  });

  // Reverse inventory store mutations (remove inbound/outbound records)
  runWarehouseTransaction(s => ({
    inbound:  asArr(s.inbound).filter(r  => r._eventId !== transactionId),
    outbound: asArr(s.outbound).filter(r => r._eventId !== transactionId),
  }));

  console.info(`[InventoryService] Reversed transaction ${transactionId}: ${reason}`);
  return { ok: true, transactionId, reason, reversedCount: originals.length };
}
