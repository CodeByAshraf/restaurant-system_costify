/**
 * inventoryEvents.test.mjs — Event-Driven Inventory Tests
 * Run: node --test src/__tests__/inventoryEvents.test.mjs
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// localStorage mock
const _store = {};
global.localStorage = {
  getItem:    k    => _store[k] ?? null,
  setItem:    (k,v)=> { _store[k]=v; },
  removeItem: k    => { delete _store[k]; },
};

import {
  INVENTORY_EVENTS,
  createInventoryEvent,
  validateInventoryPayload,
  InventoryEventBus,
} from '../engine/inventoryEvents.js';

import {
  generateJournalEntry,
  generateReverseEntry,
  buildInventoryValuationReport,
  buildStockMovementReport,
  JOURNAL_STATUS,
  INVENTORY_ACCOUNTS,
} from '../engine/inventoryAccountingEngine.js';

// ── Fixtures ──────────────────────────────────────────────────────
const basePayload = () => ({
  type:        INVENTORY_EVENTS.RECEIVED,
  items:       [{ itemId:'ITM-1', itemName:'برجر', quantity:10, cost:50, warehouseId:'WH-1' }],
  paymentType: 'credit',
  supplierId:  'SUP-1',
  invoiceNo:   'INV-001',
  totalAmount: 500,
  createdBy:   'admin',
  createdAt:   '2026-03-15T10:00:00.000Z',
  branchId:    'BR-1',
});

// ════════════════════════════════════════════════════════════════
// 1. validateInventoryPayload
// ════════════════════════════════════════════════════════════════
describe('1. validateInventoryPayload', () => {
  test('valid RECEIVED payload → ok:true', () => {
    const r = validateInventoryPayload({ ...basePayload(), transactionId:'TX-1' });
    assert.equal(r.ok, true);
    assert.equal(r.errors.length, 0);
  });

  test('missing transactionId → error', () => {
    const p = { ...basePayload(), transactionId:'' };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('transactionId')));
  });

  test('invalid type → error', () => {
    const p = { ...basePayload(), transactionId:'TX-1', type:'UNKNOWN' };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('type')));
  });

  test('empty items → error', () => {
    const p = { ...basePayload(), transactionId:'TX-1', items:[] };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('items')));
  });

  test('item quantity <= 0 → error', () => {
    const p = { ...basePayload(), transactionId:'TX-1', items:[{itemId:'I',quantity:-5,cost:10}] };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('quantity')));
  });

  test('TRANSFERRED without sourceWarehouseId → error', () => {
    const p = {
      ...basePayload(), transactionId:'TX-1',
      type: INVENTORY_EVENTS.TRANSFERRED,
      destinationWarehouseId:'WH-2',
    };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('sourceWarehouseId')));
  });

  test('TRANSFERRED same source + destination → error', () => {
    const p = {
      ...basePayload(), transactionId:'TX-1',
      type: INVENTORY_EVENTS.TRANSFERRED,
      sourceWarehouseId:'WH-1', destinationWarehouseId:'WH-1',
    };
    const r = validateInventoryPayload(p);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some(e=>e.includes('must differ')));
  });
});

// ════════════════════════════════════════════════════════════════
// 2. createInventoryEvent
// ════════════════════════════════════════════════════════════════
describe('2. createInventoryEvent', () => {
  test('creates valid frozen event', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-CREATE-1' });
    assert.equal(event.type, INVENTORY_EVENTS.RECEIVED);
    assert.equal(Object.isFrozen(event), true, 'event must be immutable');
    assert.equal(event.transactionId, 'TX-CREATE-1');
  });

  test('auto-generates transactionId if missing', () => {
    const event = createInventoryEvent(basePayload());
    assert.ok(event.transactionId.startsWith('INV-'), 'auto-generated ID');
  });

  test('throws on invalid payload', () => {
    assert.throws(
      () => createInventoryEvent({ type:'BAD', items:[], createdBy:'', createdAt:'' }),
      /Invalid payload/
    );
  });

  test('items are normalized (quantity/cost as numbers)', () => {
    const event = createInventoryEvent({
      ...basePayload(),
      transactionId: 'TX-NORM',
      items: [{ itemId:'I-1', quantity:'5', cost:'10.5', warehouseId:'WH-1' }],
    });
    assert.equal(typeof event.items[0].quantity, 'number');
    assert.equal(typeof event.items[0].cost, 'number');
    assert.equal(event.items[0].quantity, 5);
    assert.equal(event.items[0].cost, 10.5);
  });

  test('event is frozen — mutation throws', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-FREEZE' });
    assert.throws(() => { event.type = 'HACKED'; });
  });
});

// ════════════════════════════════════════════════════════════════
// 3. InventoryEventBus
// ════════════════════════════════════════════════════════════════
describe('3. InventoryEventBus', () => {
  beforeEach(() => InventoryEventBus._reset());

  test('subscriber receives emitted event', () => {
    let received = null;
    InventoryEventBus.subscribe(INVENTORY_EVENTS.RECEIVED, e => { received = e; });

    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-BUS-1' });
    InventoryEventBus.emit(event);

    assert.ok(received !== null, 'handler was called');
    assert.equal(received.transactionId, 'TX-BUS-1');
  });

  test('wildcard subscriber receives all event types', () => {
    const types = [];
    InventoryEventBus.subscribe('*', e => types.push(e.type));

    const ev1 = createInventoryEvent({ ...basePayload(), transactionId:'TX-W1' });
    const ev2 = createInventoryEvent({
      ...basePayload(), transactionId:'TX-W2',
      type: INVENTORY_EVENTS.ISSUED,
    });
    InventoryEventBus.emit(ev1);
    InventoryEventBus.emit(ev2);

    assert.ok(types.includes(INVENTORY_EVENTS.RECEIVED));
    assert.ok(types.includes(INVENTORY_EVENTS.ISSUED));
  });

  test('unsubscribe stops receiving events', () => {
    let count = 0;
    const unsub = InventoryEventBus.subscribe(INVENTORY_EVENTS.RECEIVED, () => count++);
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-UNSUB' });
    InventoryEventBus.emit(event);
    assert.equal(count, 1);
    unsub();
    InventoryEventBus.emit(event);
    assert.equal(count, 1, 'no call after unsubscribe');
  });

  test('failing handler halts emission and re-throws', () => {
    InventoryEventBus.subscribe(INVENTORY_EVENTS.RECEIVED, () => { throw new Error('handler error'); });
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-FAIL' });
    assert.throws(() => InventoryEventBus.emit(event), /handler error/);
  });

  test('history records emitted events', () => {
    InventoryEventBus.subscribe(INVENTORY_EVENTS.RECEIVED, () => {});
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-HIST' });
    InventoryEventBus.emit(event);
    const hist = InventoryEventBus.getHistory(10);
    assert.ok(hist.some(h => h.event.transactionId === 'TX-HIST'));
  });
});

// ════════════════════════════════════════════════════════════════
// 4. generateJournalEntry — double-entry mapping
// ════════════════════════════════════════════════════════════════
describe('4. generateJournalEntry — accounting entries', () => {

  test('RECEIVED (credit) → DR Inventory / CR Supplier Payable', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-ACC-1', paymentType:'credit' });
    const je = generateJournalEntry(event);
    assert.ok(je, 'entry generated');
    assert.equal(je.status, JOURNAL_STATUS.DRAFT);
    assert.equal(je._balanced, true, 'entry must be balanced');
    const dr = je.entries.find(e=>e.debit>0);
    const cr = je.entries.find(e=>e.credit>0);
    assert.equal(dr.accountId, INVENTORY_ACCOUNTS.INVENTORY.code,        'DR = Inventory');
    assert.equal(cr.accountId, INVENTORY_ACCOUNTS.SUPPLIER_PAYABLE.code, 'CR = Supplier Payable');
    assert.equal(dr.debit, 500);
    assert.equal(cr.credit, 500);
  });

  test('RECEIVED (cash) → DR Inventory / CR Cash Vault', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-ACC-2', paymentType:'cash' });
    const je = generateJournalEntry(event);
    const cr = je.entries.find(e=>e.credit>0);
    assert.equal(cr.accountId, INVENTORY_ACCOUNTS.CASH_VAULT.code, 'CR = Cash Vault for cash payment');
    assert.equal(je._balanced, true);
  });

  test('ISSUED → DR COGS / CR Inventory', () => {
    const event = createInventoryEvent({
      ...basePayload(), transactionId:'TX-ACC-3',
      type: INVENTORY_EVENTS.ISSUED,
    });
    const je = generateJournalEntry(event);
    const dr = je.entries.find(e=>e.debit>0);
    const cr = je.entries.find(e=>e.credit>0);
    assert.equal(dr.accountId, INVENTORY_ACCOUNTS.COGS.code,      'DR = COGS');
    assert.equal(cr.accountId, INVENTORY_ACCOUNTS.INVENTORY.code, 'CR = Inventory');
    assert.equal(je._balanced, true);
  });

  test('TRANSFERRED → memo entry only (no financial impact)', () => {
    const event = createInventoryEvent({
      ...basePayload(), transactionId:'TX-ACC-4',
      type: INVENTORY_EVENTS.TRANSFERRED,
      sourceWarehouseId:'WH-1', destinationWarehouseId:'WH-2',
    });
    const je = generateJournalEntry(event);
    assert.equal(je.isMemo, true, 'TRANSFERRED is memo-only');
    assert.equal(je.entries.length, 0, 'no debit/credit lines');
    assert.equal(je.status, JOURNAL_STATUS.POSTED, 'auto-posted');
  });

  test('ADJUSTED (positive) → DR Inventory / CR Inventory Gain', () => {
    const event = createInventoryEvent({
      ...basePayload(), transactionId:'TX-ACC-5',
      type: INVENTORY_EVENTS.ADJUSTED,
      totalAmount: 200,
    });
    const je = generateJournalEntry(event);
    assert.equal(je._balanced, true);
    const dr = je.entries.find(e=>e.debit>0);
    assert.equal(dr.accountId, INVENTORY_ACCOUNTS.INVENTORY.code, 'DR = Inventory (positive adj)');
  });

  test('ADJUSTED (negative) → DR Inventory Loss / CR Inventory', () => {
    const event = createInventoryEvent({
      type: INVENTORY_EVENTS.ADJUSTED,
      transactionId: 'TX-ACC-6',
      items: [{ itemId:'I-1', itemName:'Test', quantity:-5, cost:20, warehouseId:'WH-1' }],
      totalAmount: 100,
      createdBy: 'admin',
      createdAt: new Date().toISOString(),
    });
    const je = generateJournalEntry(event);
    assert.equal(je._balanced, true);
    const dr = je.entries.find(e=>e.debit>0);
    assert.equal(dr.accountId, INVENTORY_ACCOUNTS.INVENTORY_LOSS.code, 'DR = Inventory Loss');
  });

  test('all entries are balanced (DR = CR)', () => {
    const events = [
      createInventoryEvent({ ...basePayload(), transactionId:'BAL-1', paymentType:'credit' }),
      createInventoryEvent({ ...basePayload(), transactionId:'BAL-2', type:INVENTORY_EVENTS.ISSUED }),
    ];
    events.forEach(event => {
      const je = generateJournalEntry(event);
      if (!je.isMemo) {
        assert.equal(je._balanced, true, `Entry ${je.journalId} must be balanced`);
        assert.ok(Math.abs(je._totalDr - je._totalCr) < 0.01, 'DR - CR < 0.01');
      }
    });
  });
});

// ════════════════════════════════════════════════════════════════
// 5. generateReverseEntry
// ════════════════════════════════════════════════════════════════
describe('5. generateReverseEntry', () => {
  test('reversal swaps debit ↔ credit', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-REV-1' });
    const original = generateJournalEntry(event);
    original.status = JOURNAL_STATUS.POSTED;
    const reversal = generateReverseEntry(original, 'خطأ في الإدخال');

    original.entries.forEach((orig, i) => {
      const rev = reversal.entries[i];
      assert.equal(rev.debit,  orig.credit, `Line ${i}: debit = orig.credit`);
      assert.equal(rev.credit, orig.debit,  `Line ${i}: credit = orig.debit`);
    });
    assert.equal(reversal._balanced, true);
  });

  test('reversal is also balanced', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-REV-2' });
    const je = generateJournalEntry(event);
    const rev = generateReverseEntry(je, 'test');
    assert.equal(rev._balanced, true);
    assert.ok(Math.abs(rev._totalDr - rev._totalCr) < 0.01);
  });

  test('reversal references original journalId', () => {
    const event = createInventoryEvent({ ...basePayload(), transactionId:'TX-REV-3' });
    const je = generateJournalEntry(event);
    const rev = generateReverseEntry(je, 'correction');
    assert.equal(rev.originalJournalId, je.journalId);
  });
});

// ════════════════════════════════════════════════════════════════
// 6. buildInventoryValuationReport
// ════════════════════════════════════════════════════════════════
describe('6. buildInventoryValuationReport', () => {
  test('correctly values inventory from posted entries', () => {
    const recv = createInventoryEvent({
      transactionId:'VAL-1', type:INVENTORY_EVENTS.RECEIVED,
      items:[{itemId:'I-1',itemName:'صنف A',quantity:100,cost:10,warehouseId:'WH-1'}],
      paymentType:'credit', totalAmount:1000, createdBy:'admin', createdAt:new Date().toISOString(),
    });
    const issue = createInventoryEvent({
      transactionId:'VAL-2', type:INVENTORY_EVENTS.ISSUED,
      items:[{itemId:'I-1',itemName:'صنف A',quantity:30,cost:10,warehouseId:'WH-1'}],
      totalAmount:300, createdBy:'admin', createdAt:new Date().toISOString(),
    });

    const je1 = { ...generateJournalEntry(recv), status:JOURNAL_STATUS.POSTED };
    const je2 = { ...generateJournalEntry(issue), status:JOURNAL_STATUS.POSTED };

    const report = buildInventoryValuationReport([je1, je2]);
    const item = report.items.find(i=>i.itemId==='I-1');
    assert.ok(item, 'item found in valuation');
    assert.equal(item.totalQty, 70, 'qty: 100 received - 30 issued = 70');
    assert.ok(item.stockValue > 0, 'stock value > 0');
    assert.ok(report.totalValue > 0);
  });

  test('draft entries excluded from valuation', () => {
    const recv = createInventoryEvent({
      transactionId:'VAL-DRAFT', type:INVENTORY_EVENTS.RECEIVED,
      items:[{itemId:'I-D',quantity:50,cost:20,warehouseId:'WH-1'}],
      paymentType:'credit', totalAmount:1000, createdBy:'admin', createdAt:new Date().toISOString(),
    });
    const je = generateJournalEntry(recv); // status = DRAFT
    const report = buildInventoryValuationReport([je]);
    const item = report.items.find(i=>i.itemId==='I-D');
    assert.ok(!item || item.totalQty === 0, 'draft entries excluded');
  });
});

// ════════════════════════════════════════════════════════════════
// 7. buildStockMovementReport
// ════════════════════════════════════════════════════════════════
describe('7. buildStockMovementReport', () => {
  test('tracks in/out movements for specific item', () => {
    const recv = createInventoryEvent({
      transactionId:'MOV-1', type:INVENTORY_EVENTS.RECEIVED,
      items:[{itemId:'ITEM-X',quantity:50,cost:10,warehouseId:'WH-1'}],
      paymentType:'credit', totalAmount:500, createdBy:'admin', createdAt:'2026-03-01T00:00:00Z',
    });
    const issue = createInventoryEvent({
      transactionId:'MOV-2', type:INVENTORY_EVENTS.ISSUED,
      items:[{itemId:'ITEM-X',quantity:20,cost:10,warehouseId:'WH-1'}],
      totalAmount:200, createdBy:'admin', createdAt:'2026-03-05T00:00:00Z',
    });
    const entries = [
      { ...generateJournalEntry(recv),  status:JOURNAL_STATUS.POSTED },
      { ...generateJournalEntry(issue), status:JOURNAL_STATUS.POSTED },
    ];

    const report = buildStockMovementReport(entries, 'ITEM-X');
    assert.equal(report.totalIn,  50, 'totalIn = 50');
    assert.equal(report.totalOut, 20, 'totalOut = 20');
    assert.equal(report.netQty,   30, 'netQty = 30');
    assert.equal(report.rows.length, 2);
  });

  test('returns empty for unknown item', () => {
    const report = buildStockMovementReport([], 'NON-EXISTENT');
    assert.equal(report.totalIn, 0);
    assert.equal(report.totalOut, 0);
    assert.equal(report.rows.length, 0);
  });
});
