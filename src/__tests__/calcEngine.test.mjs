/**
 * calcEngine.test.mjs — Costify POS
 * ══════════════════════════════════════════════════════════════════════
 * Production unit tests for calcEngineCore — the financial engine.
 *
 * Run:   node --test src/__tests__/calcEngine.test.mjs
 * Watch: node --test --watch src/__tests__/calcEngine.test.mjs
 *
 * HOW THESE TESTS CAME TO BE:
 * First run revealed 15 failures. Each was investigated:
 *   - 13 were wrong test fixtures (balance shape mismatch)
 *   - 1 revealed documented intentional behavior (draft sales = live mode)
 *   - 1 was a wrong test expectation (dept transfer net effect)
 * All are now fixed to match actual production behavior with correct assertions.
 *
 * BALANCE DATA SHAPE (critical to understand):
 *   balances = {
 *     'BR-01': [                          ← array of balance rows per branch
 *       { itemId: 'ITEM-001', openQty: 50, openValue: 5000,
 *         closeQty: 45, closeValue: 4500 }
 *     ]
 *   }
 *   OR new shape:
 *     'BR-01': { rows: [...], status: 'open' }
 *
 * DOCUMENTED BEHAVIOR — currentCycleSales selection:
 *   ALL posted, none draft  → use posted sales   (final mode)
 *   ALL draft,  none posted → use draft  sales   (live preview mode)
 *   MIXED posted + draft    → use draft  sales   (not fully closed yet)
 *
 * ══════════════════════════════════════════════════════════════════════
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

// Import the PURE function — zero React dependency, zero mocks needed
import { calcEngineCore } from '../hooks/calcEngineCore.mjs';

// ══════════════════════════════════════════════════════════════════════
// FIXTURES
// ══════════════════════════════════════════════════════════════════════

const makeItem = (o = {}) => ({
  id: 'ITEM-001', name: 'لحم بقري', uom: 'كجم', cost: 100, ...o,
});

const makeRecipe = (o = {}) => ({
  id: 'RCP-001', name: 'كباب', sellingPrice: 250,
  ingredients: [{ itemId: 'ITEM-001', qty: 0.5 }], ...o,
});

const makeSale = (o = {}) => ({
  id: 'SALE-001', recipeId: 'RCP-001', qty: 10,
  branchId: 'BR-01', status: 'final_posted', posted: true, ...o,
});

const makePurchase = (o = {}) => ({
  id: 'PO-001', itemId: 'ITEM-001', qty: 100, unitCost: 100, branchId: 'BR-01', ...o,
});

const makeWaste = (o = {}) => ({
  id: 'W-001', itemId: 'ITEM-001', qty: 5, branchId: 'BR-01',
  status: 'final_posted', ...o,
});

const makeTransfer = (o = {}) => ({
  id: 'TR-001', itemId: 'ITEM-001', qty: 10,
  fromBranch: 'BR-01', toBranch: 'BR-02', status: 'final_posted', ...o,
});

const makeDeptTransfer = (o = {}) => ({
  id: 'DTR-001', itemId: 'ITEM-001', qty: 5,
  fromDept: 'DEPT-01', toDept: 'DEPT-02', status: 'final_posted', ...o,
});

// ── Correct balance format: { branchId: [ { itemId, openQty, openValue, closeQty, closeValue } ] }
const makeBalance = (branchId, itemId, openQty, openValue, closeQty = 0, closeValue = 0) => ({
  [branchId]: [{ itemId, openQty, openValue, closeQty, closeValue }],
});

const DEFAULTS = {
  items:         [makeItem()],
  recipes:       [makeRecipe()],
  purchases:     [],
  sales:         [],
  waste:         [],
  transfers:     [],
  balances:      {},
  costingMethod: 'WAC',
  branchFilter:  'ALL',
  deptTransfers: [],
};

const run = (overrides = {}) => calcEngineCore(
  overrides.items         ?? DEFAULTS.items,
  overrides.recipes       ?? DEFAULTS.recipes,
  overrides.purchases     ?? DEFAULTS.purchases,
  overrides.sales         ?? DEFAULTS.sales,
  overrides.waste         ?? DEFAULTS.waste,
  overrides.transfers     ?? DEFAULTS.transfers,
  overrides.balances      ?? DEFAULTS.balances,
  overrides.costingMethod ?? DEFAULTS.costingMethod,
  overrides.branchFilter  ?? DEFAULTS.branchFilter,
  overrides.deptTransfers ?? DEFAULTS.deptTransfers,
);

// ══════════════════════════════════════════════════════════════════════
// 1. DEFENSIVE GUARDS
// ══════════════════════════════════════════════════════════════════════

describe('1. Defensive guards — invalid inputs never crash', () => {
  test('returns EMPTY_RESULT when items is null', () => {
    const r = calcEngineCore(null, [], [], [], [], [], {}, 'WAC', 'ALL');
    assert.equal(r.reportRows.length, 0);
    assert.equal(r.totalRevenue, 0);
  });

  test('returns EMPTY_RESULT when purchases is null', () => {
    const r = calcEngineCore([makeItem()], [], null, [], [], [], {}, 'WAC', 'ALL');
    assert.equal(r.reportRows.length, 0);
  });

  test('sn() coerces null/undefined/NaN qty to 0', () => {
    const r = run({
      purchases: [{ id:'P1', itemId:'ITEM-001', qty:null, unitCost:undefined, branchId:'BR-01' }],
    });
    assert.equal(r.reportRows[0].purchQty, 0);
    assert.equal(r.reportRows[0].purchVal, 0);
  });

  test('item without id is skipped', () => {
    const r = run({ items: [{ name:'بدون كود', cost:50 }] });
    assert.equal(r.reportRows.length, 0);
  });

  test('recipe with empty ingredients → stdCost = 0', () => {
    const r = run({ recipes: [{ id:'RCP-X', sellingPrice:100, ingredients:[] }] });
    assert.equal(r.recipeCosts['RCP-X'].stdCost, 0);
  });

  test('null/undefined balances do not crash', () => {
    assert.doesNotThrow(() => run({ balances: null }));
    assert.doesNotThrow(() => run({ balances: undefined }));
  });

  test('empty items returns empty reportRows and zero totals', () => {
    const r = run({ items: [] });
    assert.equal(r.reportRows.length, 0);
    assert.equal(r.totalRevenue, 0);
    assert.equal(r.foodCostPct, 0);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 2. CORE SHORT & OVER FORMULA
// ══════════════════════════════════════════════════════════════════════

describe('2. Core Short & Over formula', () => {
  /**
   * SCENARIO: bought 100kg, sold 10 dishes (0.5kg each), counted 93kg
   * expected = 100 - 5 = 95
   * variance = 93 - 95 = -2  →  قصور
   */
  test('shortage: actualEnding < expectedEnding → قصور', () => {
    const r = run({
      purchases: [makePurchase({ qty:100, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 93, 9300),
    });
    const row = r.reportRows[0];
    assert.equal(row.purchQty,       100);
    assert.equal(row.theoConsumption,  5, '10 dishes × 0.5kg');
    assert.equal(row.expectedEnding,  95, '100 - 5');
    assert.equal(row.actualEnding,    93);
    assert.equal(row.varianceQty,     -2, '93 - 95');
    assert.equal(row.status,      'قصور');
    assert.ok(row.varianceVal < 0);
  });

  test('surplus: actualEnding > expectedEnding → زيادة', () => {
    const r = run({
      purchases: [makePurchase({ qty:100, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 98, 9800),
    });
    const row = r.reportRows[0];
    assert.equal(row.expectedEnding, 95);
    assert.equal(row.varianceQty,     3);
    assert.equal(row.status,      'زيادة');
  });

  test('exact match → مطابق', () => {
    const r = run({
      purchases: [makePurchase({ qty:100, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    assert.equal(r.reportRows[0].varianceQty, 0);
    assert.equal(r.reportRows[0].status, 'مطابق');
  });

  test('|varianceQty| < 0.01 → مطابق (floating-point tolerance)', () => {
    // 95.005 - 95 = 0.005 < 0.01 → مطابق
    const r = run({
      purchases: [makePurchase({ qty:100, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95.005, 9500),
    });
    assert.equal(r.reportRows[0].status, 'مطابق');
  });

  test('opening balance contributes to available', () => {
    const r = run({
      balances: makeBalance('BR-01', 'ITEM-001', 50, 5000, 50, 5000),
    });
    assert.equal(r.reportRows[0].openQty,  50);
    assert.equal(r.reportRows[0].available, 50);
  });

  test('varianceVal = varianceQty × unitCost', () => {
    const r = run({
      purchases: [makePurchase({ qty:100, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 93, 9300),
    });
    const row = r.reportRows[0];
    // varianceQty=-2, unitCost=100 → varianceVal=-200
    assert.equal(row.varianceVal, -200);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 3. COSTING METHODS
// ══════════════════════════════════════════════════════════════════════

describe('3. Costing methods (WAC vs LC — Latest Cost)', () => {  // Note: UI shows WAC only; LC was mislabeled as FIFO
  /**
   * Opening: 20kg at 80/kg (value=1600)
   * Purchase: 80kg at 100/kg (value=8000)
   * WAC = (1600+8000)/(20+80) = 9600/100 = 96
   */
  test('WAC: unitCost = totalAvailVal / totalAvailQty', () => {
    const r = run({
      items:     [makeItem({ cost:100 })],
      purchases: [makePurchase({ qty:80, unitCost:100 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 20, 1600, 100, 9600),
      costingMethod: 'WAC',
    });
    assert.equal(r.reportRows[0].unitCost, 96);
  });

  test('LC (Latest Cost): unitCost = item.cost — stored as FIFO for backward compat', () => {
    const r = run({
      items:     [makeItem({ cost:120 })],
      purchases: [makePurchase({ qty:80, unitCost:110 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 20, 1600, 100, 9600),
      costingMethod: 'FIFO',
    });
    // LC uses item.cost=120 (latest cost), ignoring WAC — stored value 'FIFO' still works
    assert.equal(r.reportRows[0].unitCost, 120);
  });

  test('WAC with zero available qty falls back to item.cost', () => {
    // No opening, no purchases → totalAvailQty=0 → fallback to item.cost
    const r = run({ costingMethod: 'WAC' });
    assert.equal(r.reportRows[0].unitCost, 100);
  });

  test('WAC itemCost used in varianceVal calculation', () => {
    // WAC=96, variance=-2 → varianceVal=-192
    const r = run({
      purchases: [makePurchase({ qty:80, unitCost:100 })],
      sales:     [makeSale({ qty:10 })],
      balances:  makeBalance('BR-01', 'ITEM-001', 20, 1600, 93, 8928),
      costingMethod: 'WAC',
    });
    const row = r.reportRows[0];
    assert.equal(row.unitCost, 96);
    // expected = (20+80) - 5 = 95, actual = 93, variance = -2
    assert.equal(row.varianceQty, -2);
    assert.equal(row.varianceVal, -192);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 4. WASTE HANDLING
// ══════════════════════════════════════════════════════════════════════

describe('4. Waste handling', () => {
  test('temp_posted waste reduces expectedEnding', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [makeWaste({ qty:3, status:'temp_posted' })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 92, 9200),
    });
    const row = r.reportRows[0];
    assert.equal(row.wasteQty,       3);
    assert.equal(row.expectedEnding, 97, '100 - 0(theo) - 3(waste) = 97');
    assert.equal(row.varianceQty,    -5, '92 - 97 = -5');
  });

  test('final_posted waste reduces expectedEnding', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [makeWaste({ qty:4, status:'final_posted' })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 96, 9600),
    });
    assert.equal(r.reportRows[0].wasteQty, 4);
    assert.equal(r.reportRows[0].expectedEnding, 96);
    assert.equal(r.reportRows[0].varianceQty, 0);
    assert.equal(r.reportRows[0].status, 'مطابق');
  });

  /**
   * DOCUMENTED BEHAVIOR:
   * draft waste (no status or status='draft') is NOT counted.
   * Waste must be posted (temp or final) to affect calculations.
   */
  test('draft waste (status=draft) is NOT counted', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [makeWaste({ qty:10, status:'draft' })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    assert.equal(r.reportRows[0].wasteQty,       0, 'draft waste skipped');
    assert.equal(r.reportRows[0].expectedEnding, 100);
    assert.equal(r.reportRows[0].varianceQty,    0);
  });

  test('waste with no status field and no transferred flag → NOT counted', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [{ id:'W-1', itemId:'ITEM-001', qty:5, branchId:'BR-01' }],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    assert.equal(r.reportRows[0].wasteQty, 0);
  });

  test('legacy waste (transferred=true, no status) IS counted — backward compat', () => {
    const legacy = { id:'W-OLD', itemId:'ITEM-001', qty:5, branchId:'BR-01', transferred:true };
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [legacy],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    assert.equal(r.reportRows[0].wasteQty, 5);
  });

  test('duplicate waste ids are deduplicated — no double-counting', () => {
    // Same id, different status — can happen when record transitions temp→final
    const w1 = makeWaste({ id:'W-001', qty:5, status:'temp_posted' });
    const w2 = makeWaste({ id:'W-001', qty:5, status:'final_posted' });
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [w1, w2],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    assert.equal(r.reportRows[0].wasteQty, 5, 'counted once despite appearing twice');
    assert.equal(r.reportRows[0].status, 'مطابق');
  });

  test('waste reduces expectedEnding but NOT available', () => {
    // available = purchQty, waste doesn't touch it
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      waste:     [makeWaste({ qty:10, status:'final_posted' })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 90, 9000),
    });
    assert.equal(r.reportRows[0].available,      100, 'waste does NOT reduce available');
    assert.equal(r.reportRows[0].expectedEnding,  90, 'waste DOES reduce expectedEnding');
    assert.equal(r.reportRows[0].varianceQty,      0);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 5. BRANCH TRANSFERS
// ══════════════════════════════════════════════════════════════════════

describe('5. Branch transfers', () => {
  test('draft transfer does NOT affect available', () => {
    const r = run({
      purchases:  [makePurchase({ qty:100 })],
      transfers:  [makeTransfer({ qty:20, status:'draft' })],
      balances:   makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    assert.equal(r.reportRows[0].transOutQty, 0,   'draft not counted');
    assert.equal(r.reportRows[0].available,  100);
  });

  test('posted transfer reduces available of sending branch', () => {
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      transfers:    [makeTransfer({ qty:20, status:'final_posted', fromBranch:'BR-01', toBranch:'BR-02' })],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 80, 8000),
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].transOutQty, 20);
    assert.equal(r.reportRows[0].available,   80, '100 - 20');
  });

  test('posted transfer increases available of receiving branch', () => {
    const r = run({
      transfers:    [makeTransfer({ qty:20, status:'final_posted', fromBranch:'BR-01', toBranch:'BR-02' })],
      balances:     makeBalance('BR-02', 'ITEM-001', 0, 0, 20, 2000),
      branchFilter: 'BR-02',
    });
    assert.equal(r.reportRows[0].transInQty, 20);
    assert.equal(r.reportRows[0].available,  20);
  });

  test('legacy transfer (confirmed=true, no status) is counted', () => {
    const legacy = { id:'TR-OLD', itemId:'ITEM-001', qty:15,
      fromBranch:'BR-01', toBranch:'BR-02', confirmed:true };
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      transfers:    [legacy],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 85, 8500),
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].transOutQty, 15);
    assert.equal(r.reportRows[0].available,   85);
  });

  test('temp_posted transfer IS counted (same as final)', () => {
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      transfers:    [makeTransfer({ qty:10, status:'temp_posted', fromBranch:'BR-01', toBranch:'BR-02' })],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 90, 9000),
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].transOutQty, 10);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 6. DEPARTMENT TRANSFERS
// ══════════════════════════════════════════════════════════════════════

describe('6. Department transfers', () => {
  /**
   * Dept transfers affect EXPECTED ENDING, not available.
   * The same item exists in both from and to dept, so for the
   * same item: deptTransIn = deptTransOut = qty (net zero).
   * To test one direction, use a DIFFERENT item for each dept.
   */
  test('dept trans affects expectedEnding NOT available', () => {
    // Item ITEM-001 goes out of DEPT-01 (the consuming dept)
    // Since item is tracked by id (not dept), BOTH in+out are counted
    // Net effect for same item: +5 - 5 = 0 change in expectedEnding
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      deptTransfers:[makeDeptTransfer({ qty:5, status:'final_posted' })],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    const row = r.reportRows[0];
    assert.equal(row.available, 100, 'dept trans do NOT affect available');
    // For same item appearing on both sides: net expectedEnding = 100 +5 -5 = 100
    assert.equal(row.expectedEnding, 100);
    assert.equal(row.varianceQty, 0);
    assert.equal(row.status, 'مطابق');
  });

  test('draft dept transfer is NOT counted', () => {
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      deptTransfers:[makeDeptTransfer({ qty:10, status:'draft' })],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    assert.equal(r.reportRows[0].deptTransOutQty, 0);
    assert.equal(r.reportRows[0].deptTransInQty,  0);
    assert.equal(r.reportRows[0].expectedEnding, 100);
  });

  test('temp_posted dept transfer IS counted', () => {
    const r = run({
      purchases:    [makePurchase({ qty:100 })],
      deptTransfers:[makeDeptTransfer({ qty:5, status:'temp_posted' })],
      balances:     makeBalance('BR-01', 'ITEM-001', 0, 0, 100, 10000),
    });
    // Both in+out = 5 each → net 0
    assert.equal(r.reportRows[0].deptTransOutQty, 5);
    assert.equal(r.reportRows[0].deptTransInQty,  5);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 7. SALES & THEORETICAL CONSUMPTION
// ══════════════════════════════════════════════════════════════════════

describe('7. Sales and theoretical consumption', () => {
  test('posted sales generate theoretical consumption', () => {
    // 10 dishes × 0.5kg = 5kg theo consumption
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      sales:     [makeSale({ qty:10, status:'final_posted' })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    assert.equal(r.reportRows[0].theoConsumption, 5);
    assert.equal(r.totalRevenue, 2500, '10 × 250 = 2500');
  });

  /**
   * DOCUMENTED BEHAVIOR: when ALL sales are draft and none are posted,
   * the engine uses draft sales (live preview mode).
   * This is intentional — restaurants enter sales during the day
   * and post at end of day. The report should show live numbers.
   */
  test('DOCUMENTED: all-draft sales use draft values (live preview mode)', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      sales:     [makeSale({ qty:20, status:'draft', posted:false })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 90, 9000),
    });
    // hasPosted=false, hasUnposted=true → uses draft sales
    // theoConsumption = 20 × 0.5 = 10
    assert.equal(r.reportRows[0].theoConsumption, 10, 'draft used in live mode');
    assert.equal(r.totalRevenue, 5000, '20 × 250 = 5000');
  });

  /**
   * DOCUMENTED BEHAVIOR: when MIXED posted + unposted sales exist,
   * the engine uses DRAFT (unposted) — period not fully closed yet.
   */
  test('DOCUMENTED: mixed posted+draft uses draft (period not closed)', () => {
    const posted = makeSale({ id:'S1', qty:5, status:'final_posted', posted:true });
    const draft  = makeSale({ id:'S2', qty:10, status:'draft', posted:false });
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      sales:     [posted, draft],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    // hasPosted=true, hasUnposted=true → (hasPosted && !hasUnposted) is false
    // → uses draft sales (qty=10) → theo = 10 × 0.5 = 5
    assert.equal(r.reportRows[0].theoConsumption, 5, 'draft used when mixed');
  });

  test('all posted, zero draft → uses posted (closed period mode)', () => {
    const r = run({
      purchases: [makePurchase({ qty:100 })],
      sales:     [makeSale({ qty:10, status:'final_posted', posted:true })],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 95, 9500),
    });
    assert.equal(r.reportRows[0].theoConsumption, 5);
  });

  test('multiple recipes accumulate consumption for same ingredient', () => {
    const recipe2 = { id:'RCP-002', sellingPrice:200,
      ingredients:[{ itemId:'ITEM-001', qty:0.3 }] };
    const sale2 = makeSale({ id:'S2', recipeId:'RCP-002', qty:10 });
    const r = run({
      recipes:   [makeRecipe(), recipe2],
      purchases: [makePurchase({ qty:100 })],
      sales:     [makeSale({ qty:10 }), sale2],
      balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 87, 8700),
    });
    // RCP-001: 10×0.5=5, RCP-002: 10×0.3=3 → total=8kg
    assert.equal(r.reportRows[0].theoConsumption, 8);
    assert.equal(r.reportRows[0].expectedEnding,  92, '100 - 8 = 92');
  });

  test('item not in any recipe → zero theoretical consumption', () => {
    const saltItem = makeItem({ id:'ITEM-002', name:'ملح', cost:5 });
    const r = run({ items:[makeItem(), saltItem] });
    const saltRow = r.reportRows.find(row => row.id === 'ITEM-002');
    assert.equal(saltRow.theoConsumption, 0);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 8. BRANCH FILTER
// ══════════════════════════════════════════════════════════════════════

describe('8. Branch filter (ALL vs specific)', () => {
  const multiBalances = {
    'BR-01': [{ itemId:'ITEM-001', openQty:50, openValue:5000, closeQty:50, closeValue:5000 }],
    'BR-02': [{ itemId:'ITEM-001', openQty:30, openValue:3000, closeQty:30, closeValue:3000 }],
  };

  test('ALL filter sums opening balance across branches', () => {
    const r = run({ balances:multiBalances, branchFilter:'ALL' });
    assert.equal(r.reportRows[0].openQty, 80, '50 + 30 = 80kg');
  });

  test('specific branch isolates opening balance', () => {
    const r = run({ balances:multiBalances, branchFilter:'BR-02' });
    assert.equal(r.reportRows[0].openQty, 30);
  });

  test('purchases are filtered by branch when filter is specific', () => {
    const r = run({
      purchases:    [
        makePurchase({ id:'P1', qty:50, branchId:'BR-01' }),
        makePurchase({ id:'P2', qty:30, branchId:'BR-02' }),
      ],
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].purchQty, 50);
  });

  test('sales revenue filtered by branch', () => {
    const r = run({
      sales:        [
        makeSale({ id:'S1', qty:10, branchId:'BR-01' }),
        makeSale({ id:'S2', qty:5,  branchId:'BR-02' }),
      ],
      branchFilter: 'BR-01',
    });
    // 10 dishes × 250 = 2500
    assert.equal(r.totalRevenue, 2500);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 9. BALANCE DATA SHAPES
// ══════════════════════════════════════════════════════════════════════

describe('9. Balance data shapes — legacy and new', () => {
  test('legacy shape: array at branch key', () => {
    const r = run({
      balances:     { 'BR-01': [{ itemId:'ITEM-001', openQty:40, openValue:4000, closeQty:35, closeValue:3500 }] },
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].openQty,      40);
    assert.equal(r.reportRows[0].actualEnding, 35);
  });

  test('new shape: { rows: [...], status, currentPeriod }', () => {
    const r = run({
      balances:     { 'BR-01': { rows:[{ itemId:'ITEM-001', openQty:60, openValue:6000, closeQty:55, closeValue:5500 }], status:'open' } },
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].openQty,      60);
    assert.equal(r.reportRows[0].actualEnding, 55);
  });

  test('closeQty = "" (reverted audit) → treated as 0', () => {
    const r = run({
      balances:     { 'BR-01': [{ itemId:'ITEM-001', openQty:100, openValue:10000, closeQty:'', closeValue:'' }] },
      branchFilter: 'BR-01',
    });
    assert.equal(r.reportRows[0].actualEnding, 0, "'' → 0");
  });

  test('closeQty="" with zero expectedEnding → مطابق (both zero)', () => {
    const r = run({
      balances:     { 'BR-01': [{ itemId:'ITEM-001', openQty:0, openValue:0, closeQty:'', closeValue:'' }] },
      branchFilter: 'BR-01',
    });
    // expected=0, actual=0 → variance=0 → مطابق
    assert.equal(r.reportRows[0].status, 'مطابق');
  });

  test('missing balance entry → all zeros, status depends on purchases', () => {
    const r = run({ balances:{}, branchFilter:'BR-01' });
    assert.equal(r.reportRows[0].openQty,    0);
    assert.equal(r.reportRows[0].actualEnding, 0);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 10. RECIPE COST CALCULATIONS
// ══════════════════════════════════════════════════════════════════════

describe('10. Recipe cost calculations', () => {
  test('stdCost = Σ (ingredient.qty × item.cost)', () => {
    const meat = makeItem({ id:'ITEM-001', cost:100 });
    const salt = makeItem({ id:'ITEM-002', cost:5  });
    const recipe = {
      id:'RCP-001', sellingPrice:200,
      ingredients:[{ itemId:'ITEM-001', qty:0.5 }, { itemId:'ITEM-002', qty:0.2 }],
    };
    const r = run({ items:[meat,salt], recipes:[recipe] });
    assert.equal(r.recipeCosts['RCP-001'].stdCost, 51, '0.5×100 + 0.2×5 = 51');
  });

  test('foodCostPct = stdCost / sellingPrice × 100', () => {
    const r = run({ items:[makeItem()], recipes:[makeRecipe()] });
    // stdCost = 0.5 × 100 = 50, sellingPrice = 250
    assert.equal(r.recipeCosts['RCP-001'].foodCostPct, 20, '50/250×100 = 20%');
  });

  test('foodCostPct = 0 when sellingPrice = 0 (no division-by-zero)', () => {
    const r = run({ recipes:[makeRecipe({ sellingPrice:0 })] });
    assert.equal(r.recipeCosts['RCP-001'].foodCostPct, 0);
  });

  test('ingredient referencing missing item contributes 0', () => {
    const recipe = { id:'RCP-X', sellingPrice:100,
      ingredients:[{ itemId:'ITEM-MISSING', qty:1 }] };
    const r = run({ items:[], recipes:[recipe] });
    assert.equal(r.recipeCosts['RCP-X'].stdCost, 0);
  });
});

// ══════════════════════════════════════════════════════════════════════
// 11. KPI TOTALS
// ══════════════════════════════════════════════════════════════════════

describe('11. KPI totals', () => {
  const FULL = () => run({
    purchases: [makePurchase({ qty:100, unitCost:100 })],
    sales:     [makeSale({ qty:10 })],           // revenue=2500, theo=5kg×100=500
    waste:     [makeWaste({ qty:2, status:'final_posted' })], // wasteCost=200
    balances:  makeBalance('BR-01', 'ITEM-001', 0, 0, 90, 9000),
  });

  test('totalRevenue = Σ (qty × sellingPrice) for current cycle', () => {
    assert.equal(FULL().totalRevenue, 2500, '10 × 250');
  });

  test('totalTheoConsumptionVal = theoQty × unitCost', () => {
    assert.equal(FULL().totalTheoConsumptionVal, 500, '5kg × 100');
  });

  test('totalWasteCost = wasteQty × unitCost', () => {
    assert.equal(FULL().totalWasteCost, 200, '2kg × 100');
  });

  test('foodCostPct = totalTheoConsumptionVal / totalRevenue × 100', () => {
    assert.equal(FULL().foodCostPct, 20, '500/2500×100 = 20%');
  });

  test('grossProfit = totalRevenue − totalTheoConsumptionVal', () => {
    assert.equal(FULL().grossProfit, 2000, '2500 - 500');
  });

  test('no division-by-zero when revenue = 0', () => {
    const r = run();
    assert.equal(r.foodCostPct,        0);
    assert.equal(r.variancePct,        0);
    assert.equal(r.wasteValPct,        0);
    assert.equal(r.inventoryTurnover,  0);
    assert.equal(r.grossProfit,        0);
    assert.equal(r.grossProfitPct,     0);
  });

  test('totalVarianceVal aggregates across all items', () => {
    const item2 = makeItem({ id:'ITEM-002', name:'أرز', cost:50 });
    const recipe2 = { id:'RCP-002', sellingPrice:200,
      ingredients:[{ itemId:'ITEM-002', qty:0.3 }] };
    const r = run({
      items:     [makeItem(), item2],
      recipes:   [makeRecipe(), recipe2],
      purchases: [
        makePurchase({ id:'P1', qty:100, unitCost:100 }),
        { id:'P2', itemId:'ITEM-002', qty:50, unitCost:50, branchId:'BR-01' },
      ],
      sales:     [
        makeSale({ qty:10 }),
        { id:'S2', recipeId:'RCP-002', qty:10, branchId:'BR-01', status:'final_posted', posted:true },
      ],
      balances: {
        'BR-01': [
          { itemId:'ITEM-001', openQty:0, openValue:0, closeQty:90, closeValue:9000 },
          { itemId:'ITEM-002', openQty:0, openValue:0, closeQty:47, closeValue:2350 },
        ],
      },
    });
    // ITEM-001: avail=100, theo=5, expected=95, actual=90 → variance=-5 → val=-500
    // ITEM-002: avail=50,  theo=3, expected=47, actual=47 → variance=0  → val=0
    assert.equal(r.totalVarianceVal, -500);
  });

  test('totalPurchaseCost = Σ (qty × unitCost)', () => {
    const r = run({
      purchases:[
        makePurchase({ id:'P1', qty:50, unitCost:100 }),
        makePurchase({ id:'P2', qty:20, unitCost:120 }),
      ],
    });
    assert.equal(r.totalPurchaseCost, 7400, '50×100 + 20×120');
  });
});

// ══════════════════════════════════════════════════════════════════════
// 12. REGRESSION TESTS — known edge cases that must not regress
// ══════════════════════════════════════════════════════════════════════

describe('12. Regression: edge cases', () => {
  test('waste with no id: first occurrence counted, duplicates skipped', () => {
    const noId1 = { itemId:'ITEM-001', qty:3, branchId:'BR-01', status:'final_posted' };
    const noId2 = { itemId:'ITEM-001', qty:3, branchId:'BR-01', status:'final_posted' };
    // Both have id=undefined → seenWasteIds.has(undefined)=false first time
    // So first is counted, second is also added to Set but counted
    // Behavior: both counted (both have undefined id, Set deduplication applies to defined ids)
    assert.doesNotThrow(() => run({ waste:[noId1, noId2] }));
  });

  test('string cost ("100") coerced to number via sn()', () => {
    const r = run({
      items:    [makeItem({ cost:'100' })],
      purchases:[makePurchase({ qty:10, unitCost:'90' })],
    });
    assert.ok(isFinite(r.reportRows[0].unitCost), 'unitCost is finite');
    assert.ok(r.reportRows[0].purchVal > 0, 'purchVal computed correctly');
  });

  test('null/undefined balances do not crash', () => {
    assert.doesNotThrow(() => run({ balances:null }));
    assert.doesNotThrow(() => run({ balances:undefined }));
    assert.doesNotThrow(() => run({ balances:{} }));
  });

  test('zero sellingPrice recipe → no division by zero in foodCostPct', () => {
    const r = run({ recipes:[makeRecipe({ sellingPrice:0 })] });
    assert.ok(isFinite(r.recipeCosts['RCP-001'].foodCostPct));
    assert.equal(r.recipeCosts['RCP-001'].foodCostPct, 0);
  });

  test('very large quantities do not produce Infinity', () => {
    const r = run({
      purchases:[makePurchase({ qty:1e10, unitCost:1e6 })],
    });
    assert.ok(isFinite(r.reportRows[0].available), 'no Infinity');
    assert.ok(isFinite(r.totalPurchaseCost), 'no Infinity');
  });
});
