/**
 * stores.test.mjs — Costify POS
 * Comprehensive store tests using Node.js built-in test runner
 *
 * Run: node --test src/__tests__/stores.test.mjs
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// ══════════════════════════════════════════════════════════════════════════
//  Pure-logic store implementations (no React/Zustand dependency)
//  We test the LOGIC extracted from each store action
// ══════════════════════════════════════════════════════════════════════════

// ── Helpers ────────────────────────────────────────────────────────────────
const asArr = (v) => Array.isArray(v) ? v : [];
const asObj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
const safeNum = (v) => isFinite(+v) ? +v : 0;

function markDeleted(entity, userId, note = '') {
  return { ...entity, isDeleted: true, deletedAt: new Date().toISOString(), deletedBy: userId, deleteNote: note };
}
function markRestored(entity, userId) {
  const { isDeleted, deletedAt, deletedBy, deleteNote, ...rest } = entity;
  return { ...rest, restoredAt: new Date().toISOString(), restoredBy: userId };
}
function activeOnly(arr) { return asArr(arr).filter(e => !e?.isDeleted); }
function softDeleteById(arr, id, userId, note) {
  return asArr(arr).map(e => e?.id === id ? markDeleted(e, userId, note) : e);
}
function restoreById(arr, id, userId) {
  return asArr(arr).map(e => e?.id === id ? markRestored(e, userId) : e);
}


// ══════════════════════════════════════════════════════════════════════════
//  useFinanceStore Logic
// ══════════════════════════════════════════════════════════════════════════

function makeFinanceState(overrides = {}) {
  return {
    cashSales:        [],
    otherIncome:      [],
    expenses:         [],
    supplierReceipts: [],
    supplierPayments: [],
    vaultTx:          {},
    mainVaultTx:      [],
    ...overrides,
  };
}

// Extracted action logic (mirrors store implementation)
const FinanceActions = {
  addExpense:          (s, e)        => ({ ...s, expenses: [...asArr(s.expenses), e] }),
  updateExpense:       (s, id, u)    => ({ ...s, expenses: asArr(s.expenses).map(e => e.id===id ? {...e,...u} : e) }),
  deleteExpense:       (s, id)       => ({ ...s, expenses: asArr(s.expenses).filter(e => e.id !== id) }),
  softDeleteExpense:   (s, id, uid)  => ({ ...s, expenses: softDeleteById(asArr(s.expenses), id, uid) }),
  restoreExpense:      (s, id, uid)  => ({ ...s, expenses: restoreById(asArr(s.expenses), id, uid) }),
  addBranchVaultTx:    (s, bId, tx)  => ({ ...s, vaultTx: { ...asObj(s.vaultTx), [bId]: [...asArr(asObj(s.vaultTx)[bId]), tx] } }),
  addMainVaultTx:      (s, tx)       => ({ ...s, mainVaultTx: [...asArr(s.mainVaultTx), tx] }),
  deleteMainVaultTx:   (s, id)       => ({ ...s, mainVaultTx: asArr(s.mainVaultTx).filter(t => t.id !== id) }),
  addCashSales:        (s, arr)      => ({ ...s, cashSales: [...asArr(s.cashSales), ...asArr(arr)] }),
  addOtherIncome:      (s, e)        => ({ ...s, otherIncome: [...asArr(s.otherIncome), e] }),
  addSupplierPayment:  (s, p)        => ({ ...s, supplierPayments: [...asArr(s.supplierPayments), p] }),
  addSupplierReceipt:  (s, r)        => ({ ...s, supplierReceipts: [...asArr(s.supplierReceipts), r] }),

  getBranchVaultBalances: (s, branches) => {
    const METHODS = ['نقدي', 'تحويل بنكي', 'محافظ إلكترونية', 'محفظة إلكترونية'];
    const cs = activeOnly(s.cashSales);
    const oi = activeOnly(s.otherIncome);
    const ex = activeOnly(s.expenses);
    const sp = activeOnly(s.supplierPayments);
    const vt = asObj(s.vaultTx);
    const map = {};
    asArr(branches).forEach(b => {
      const bId = b.id;
      const byMethod = {};
      METHODS.forEach(m => {
        const inCS  = cs.filter(r=>r.branchId===bId&&r.method===m).reduce((acc,r)=>acc+safeNum(r.amount),0);
        const inOI  = oi.filter(r=>r.branchId===bId&&r.method===m).reduce((acc,r)=>acc+safeNum(r.amount),0);
        const outEX = ex.filter(r=>r.branchId===bId&&r.method===m).reduce((acc,r)=>acc+safeNum(r.amount),0);
        const outSP = sp.filter(r=>r.branchId===bId&&r.method===m).reduce((acc,r)=>acc+safeNum(r.amount),0);
        const mx    = asArr(vt[bId]).filter(t=>t.method===m||!t.method);
        const mIn   = mx.filter(t=>t.dir==='in').reduce((acc,t)=>acc+safeNum(t.amount),0);
        const mOut  = mx.filter(t=>t.dir==='out').reduce((acc,t)=>acc+safeNum(t.amount),0);
        byMethod[m] = { in:inCS+inOI+mIn, out:outEX+outSP+mOut, balance:inCS+inOI+mIn-outEX-outSP-mOut };
      });
      const totalIn  = cs.filter(r=>r.branchId===bId).reduce((acc,r)=>acc+safeNum(r.amount),0)
                     + oi.filter(r=>r.branchId===bId).reduce((acc,r)=>acc+safeNum(r.amount),0)
                     + asArr(vt[bId]).filter(t=>t.dir==='in').reduce((acc,t)=>acc+safeNum(t.amount),0);
      const totalOut = ex.filter(r=>r.branchId===bId).reduce((acc,r)=>acc+safeNum(r.amount),0)
                     + sp.filter(r=>r.branchId===bId).reduce((acc,r)=>acc+safeNum(r.amount),0)
                     + asArr(vt[bId]).filter(t=>t.dir==='out').reduce((acc,t)=>acc+safeNum(t.amount),0);
      map[bId] = { totalIn, totalOut, balance: totalIn - totalOut, byMethod };
    });
    return map;
  },

  getMainVaultBalance: (s, branchVaultBalances) => {
    const branchTotal = Object.values(branchVaultBalances).reduce((acc,v)=>acc+(v.balance||0),0);
    const mainIn  = asArr(s.mainVaultTx).filter(t=>t.dir==='in').reduce((acc,t)=>acc+safeNum(t.amount),0);
    const mainOut = asArr(s.mainVaultTx).filter(t=>t.dir==='out').reduce((acc,t)=>acc+safeNum(t.amount),0);
    return { branchTotal, mainIn, mainOut, balance: branchTotal+mainIn-mainOut };
  },

  // ── NEW: getExpensesByBranch ─────────────────────────────────────────
  // Returns expenses for a branch (active only), optionally filtered by date range
  getExpensesByBranch: (s, branchId, { dateFrom, dateTo, category } = {}) => {
    return activeOnly(s.expenses).filter(e => {
      if (e.branchId !== branchId) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo   && e.date > dateTo)   return false;
      if (category && e.category !== category) return false;
      return true;
    });
  },

  // ── NEW: getExpenseSummary ───────────────────────────────────────────
  // Returns totals grouped by category for a branch
  getExpenseSummary: (s, branchId) => {
    const items = activeOnly(s.expenses).filter(e => e.branchId === branchId);
    const byCategory = {};
    let total = 0;
    items.forEach(e => {
      const cat = e.category || 'أخرى';
      byCategory[cat] = (byCategory[cat] || 0) + safeNum(e.amount);
      total += safeNum(e.amount);
    });
    return { total, byCategory, count: items.length };
  },

  // ── NEW: getSupplierBalance ──────────────────────────────────────────
  // Returns total receipts - total payments for a supplier (net balance)
  getSupplierBalance: (s, supplierId) => {
    const totalReceipts = asArr(s.supplierReceipts)
      .filter(r => r.supplierId === supplierId)
      .reduce((acc, r) => acc + safeNum(r.amount), 0);
    const totalPaid = asArr(s.supplierPayments)
      .filter(p => p.supplierId === supplierId)
      .reduce((acc, p) => acc + safeNum(p.amount), 0);
    return {
      totalReceipts,
      totalPaid,
      balance: totalReceipts - totalPaid,  // positive = owe supplier
    };
  },

  // ── NEW: getVaultTransactions ────────────────────────────────────────
  // Returns all vault transactions for a branch, sorted newest first
  getVaultTransactions: (s, branchId) => {
    return asArr(asObj(s.vaultTx)[branchId])
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  },
};


// ══════════════════════════════════════════════════════════════════════════
//  useOperationsStore Logic
// ══════════════════════════════════════════════════════════════════════════

function makeOpsState(overrides = {}) {
  return {
    purchases:    [],
    sales:        [],
    waste:        [],
    transfers:    [],
    salesEntries: [],
    ...overrides,
  };
}

const OpsActions = {
  addPurchase:    (s, p)      => ({ ...s, purchases: [...asArr(s.purchases), p] }),
  updatePurchase: (s, id, u)  => ({ ...s, purchases: asArr(s.purchases).map(p => p.id===id ? {...p,...u} : p) }),
  deletePurchase: (s, id)     => ({ ...s, purchases: asArr(s.purchases).filter(p => p.id !== id) }),
  addWaste:       (s, w)      => ({ ...s, waste: [...asArr(s.waste), w] }),
  deleteWaste:    (s, id)     => ({ ...s, waste: asArr(s.waste).filter(w => w.id !== id) }),
  addTransfer:    (s, t)      => ({ ...s, transfers: [...asArr(s.transfers), t] }),
  updateTransfer: (s, id, u)  => ({ ...s, transfers: asArr(s.transfers).map(t => t.id===id ? {...t,...u} : t) }),
  deleteTransfer: (s, id)     => ({ ...s, transfers: asArr(s.transfers).filter(t => t.id !== id) }),
  addSalesEntry:  (s, e)      => ({ ...s, salesEntries: [...asArr(s.salesEntries), e] }),
  setSales:       (s, sales)  => ({ ...s, sales: asArr(sales) }),

  postSales: (s, saleIds, recipes) => {
    const ids = new Set(saleIds);
    const updatedSales = asArr(s.sales).map(sale =>
      ids.has(sale.id) ? { ...sale, posted: true } : sale);
    const newEntries = asArr(s.sales)
      .filter(sale => ids.has(sale.id) && safeNum(sale.qty) > 0)
      .map(sale => {
        const recipe    = asArr(recipes).find(r => r.id === sale.recipeId);
        const unitPrice = recipe?.sellingPrice || 0;
        return {
          id: 'SA-' + sale.id, date: sale.date, branchId: sale.branchId,
          recipeId: sale.recipeId, itemName: recipe?.name || sale.recipeId,
          qty: sale.qty, unitPrice, total: sale.qty * unitPrice,
          saleType: sale.saleType || 'صالة', notes: 'مرحّل من المبيعات', _fromSales: true,
        };
      });
    const newIds = new Set(newEntries.map(e => e.id));
    return {
      ...s,
      sales: updatedSales,
      salesEntries: [...asArr(s.salesEntries).filter(e => !newIds.has(e.id)), ...newEntries],
    };
  },

  // ── NEW: updateWaste ────────────────────────────────────────────────
  // Updates a waste record by id — needed when changing status (temp→final)
  updateWaste: (s, id, updates) => ({
    ...s,
    waste: asArr(s.waste).map(w => w.id === id ? { ...w, ...updates } : w),
  }),

  // ── NEW: deleteSale ─────────────────────────────────────────────────
  // Removes a sale record (only unposted sales should be deletable)
  deleteSale: (s, id) => ({
    ...s,
    sales: asArr(s.sales).filter(sale => sale.id !== id),
  }),

  // ── NEW: updateSalesEntry ───────────────────────────────────────────
  updateSalesEntry: (s, id, updates) => ({
    ...s,
    salesEntries: asArr(s.salesEntries).map(e => e.id === id ? { ...e, ...updates } : e),
  }),

  // ── NEW: deleteSalesEntry ───────────────────────────────────────────
  deleteSalesEntry: (s, id) => ({
    ...s,
    salesEntries: asArr(s.salesEntries).filter(e => e.id !== id),
  }),

  // ── NEW: getPurchasesBySupplier ─────────────────────────────────────
  getPurchasesBySupplier: (s, supplierId) =>
    asArr(s.purchases).filter(p => p.supplierId === supplierId),

  // ── NEW: getPurchaseTotal ───────────────────────────────────────────
  getPurchaseTotal: (s, { branchId, supplierId, dateFrom, dateTo } = {}) => {
    return asArr(s.purchases)
      .filter(p => {
        if (branchId   && p.branchId   !== branchId)   return false;
        if (supplierId && p.supplierId !== supplierId) return false;
        if (dateFrom   && p.date < dateFrom)            return false;
        if (dateTo     && p.date > dateTo)              return false;
        return true;
      })
      .reduce((acc, p) => acc + safeNum(p.qty) * safeNum(p.unitCost), 0);
  },

  // ── NEW: getWasteTotal ──────────────────────────────────────────────
  getWasteTotal: (s, branchId) => {
    return asArr(s.waste)
      .filter(w => !branchId || w.branchId === branchId)
      .reduce((acc, w) => acc + safeNum(w.qty) * safeNum(w.unitCost || 0), 0);
  },

  // ── NEW: commitTransfer ─────────────────────────────────────────────
  // Changes transfer status from draft → temp_posted or final_posted
  commitTransfer: (s, id, status = 'temp_posted') => ({
    ...s,
    transfers: asArr(s.transfers).map(t =>
      t.id === id ? { ...t, status, postedAt: new Date().toISOString() } : t
    ),
  }),

  // ── NEW: rejectTransfer ─────────────────────────────────────────────
  rejectTransfer: (s, id, reason = '') => ({
    ...s,
    transfers: asArr(s.transfers).map(t =>
      t.id === id ? { ...t, status: 'rejected', rejectedAt: new Date().toISOString(), rejectReason: reason } : t
    ),
  }),
};


// ══════════════════════════════════════════════════════════════════════════
//  useWarehouseStore Logic
// ══════════════════════════════════════════════════════════════════════════

function makeWarehouseState(overrides = {}) {
  return {
    inbound:   [],
    outbound:  [],
    inventory: [],
    balances:  {},
    periods:   [],
    ...overrides,
  };
}

const WarehouseActions = {
  addInbound:           (s, r)       => ({ ...s, inbound: [...asArr(s.inbound), r] }),
  updateInbound:        (s, id, u)   => ({ ...s, inbound: asArr(s.inbound).map(r => r.id===id ? {...r,...u} : r) }),
  deleteInbound:        (s, id)      => ({ ...s, inbound: asArr(s.inbound).filter(r => r.id !== id) }),
  addOutbound:          (s, r)       => ({ ...s, outbound: [...asArr(s.outbound), r] }),
  updateOutbound:       (s, id, u)   => ({ ...s, outbound: asArr(s.outbound).map(r => r.id===id ? {...r,...u} : r) }),
  deleteOutbound:       (s, id)      => ({ ...s, outbound: asArr(s.outbound).filter(r => r.id !== id) }),
  setInventory:         (s, inv)     => ({ ...s, inventory: asArr(inv) }),
  updateBranchBalances: (s, bId, rows) => ({ ...s, balances: { ...asObj(s.balances), [bId]: asArr(rows) } }),
  addPeriod:            (s, p)       => ({ ...s, periods: [...asArr(s.periods), p] }),
  updatePeriod:         (s, key, u)  => ({ ...s, periods: asArr(s.periods).map(p => p.monthKey===key ? {...p,...u} : p) }),

  getItemStock: (s, itemId, branchId = null) => {
    let openQty = 0;
    Object.entries(asObj(s.balances)).forEach(([bId, brData]) => {
      if (branchId && bId !== branchId) return;
      const rows = Array.isArray(brData) ? brData
        : Array.isArray(brData?.rows)    ? brData.rows : [];
      const row = rows.find(r => r?.itemId === itemId);
      if (row) openQty += safeNum(row.openQty);
    });
    const inQty  = asArr(s.inbound)
      .filter(r => r.itemId === itemId && (!branchId || r.branchId === branchId))
      .reduce((acc, r) => acc + safeNum(r.qty), 0);
    const outQty = asArr(s.outbound)
      .filter(r => r.itemId === itemId && (!branchId || r.branchId === branchId))
      .reduce((acc, r) => acc + safeNum(r.qty), 0);
    return openQty + inQty - outQty;
  },

  // ── NEW: getStockByBranch ───────────────────────────────────────────
  // Returns stock levels per branch for a given item
  getStockByBranch: (s, itemId, branches) => {
    const result = {};
    asArr(branches).forEach(b => {
      result[b.id] = WarehouseActions.getItemStock(s, itemId, b.id);
    });
    return result;
  },

  // ── NEW: computeInventory ───────────────────────────────────────────
  // Computes full inventory snapshot: openQty + inbound - outbound per item/branch
  computeInventory: (s, items, branchId = null) => {
    return asArr(items).map(item => {
      const stock = WarehouseActions.getItemStock(s, item.id, branchId);
      const value = stock * safeNum(item.cost);
      return { itemId: item.id, name: item.name, uom: item.uom, qty: stock, cost: item.cost, value };
    }).filter(r => r.qty !== 0); // exclude zero-stock items
  },

  // ── NEW: getInboundBySupplier ───────────────────────────────────────
  getInboundBySupplier: (s, supplierId) =>
    asArr(s.inbound).filter(r => r.supplierId === supplierId),

  // ── NEW: getTotalInboundValue ───────────────────────────────────────
  // Returns total value of inbound records for a branch
  getTotalInboundValue: (s, branchId) =>
    asArr(s.inbound)
      .filter(r => !branchId || r.branchId === branchId)
      .reduce((acc, r) => acc + safeNum(r.qty) * safeNum(r.unitCost), 0),

  // ── NEW: adjustStock ───────────────────────────────────────────────
  // Manual stock adjustment: adds a correction record to inbound or outbound
  adjustStock: (s, { itemId, branchId, qty, unitCost, reason, userId, date }) => {
    const absQty = Math.abs(safeNum(qty));
    const record = {
      id:         `ADJ-${Date.now()}`,
      itemId, branchId,
      qty:        absQty,
      unitCost:   safeNum(unitCost),
      total:      absQty * safeNum(unitCost),
      date:       date || new Date().toISOString().split('T')[0],
      notes:      reason || 'تسوية مخزنية',
      adjustedBy: userId,
      isAdjustment: true,
    };
    if (safeNum(qty) >= 0) {
      // Positive: add to inbound
      return { ...s, inbound: [...asArr(s.inbound), record] };
    } else {
      // Negative: add to outbound
      return { ...s, outbound: [...asArr(s.outbound), record] };
    }
  },
};


// ══════════════════════════════════════════════════════════════════════════
//  TEST SUITE
// ══════════════════════════════════════════════════════════════════════════

describe('useFinanceStore', () => {

  describe('Expense CRUD', () => {
    test('addExpense adds to expenses array', () => {
      let s = makeFinanceState();
      s = FinanceActions.addExpense(s, { id:'EX1', amount:500, branchId:'B1', category:'مرافق', method:'نقدي' });
      assert.equal(s.expenses.length, 1);
      assert.equal(s.expenses[0].id, 'EX1');
    });

    test('updateExpense updates correct record', () => {
      let s = makeFinanceState({ expenses: [
        { id:'EX1', amount:500, description:'قبل' },
        { id:'EX2', amount:300, description:'ثابت' },
      ]});
      s = FinanceActions.updateExpense(s, 'EX1', { amount:600, description:'بعد' });
      assert.equal(s.expenses.find(e=>e.id==='EX1').amount, 600);
      assert.equal(s.expenses.find(e=>e.id==='EX2').amount, 300); // unchanged
    });

    test('deleteExpense removes record permanently', () => {
      let s = makeFinanceState({ expenses: [{ id:'EX1', amount:500 }, { id:'EX2', amount:300 }] });
      s = FinanceActions.deleteExpense(s, 'EX1');
      assert.equal(s.expenses.length, 1);
      assert.equal(s.expenses[0].id, 'EX2');
    });
  });

  describe('Soft Delete — Expenses', () => {
    test('softDeleteExpense marks record as deleted without removing', () => {
      let s = makeFinanceState({ expenses: [{ id:'EX1', amount:500 }] });
      s = FinanceActions.softDeleteExpense(s, 'EX1', 'admin');
      assert.equal(s.expenses.length, 1);           // still in array
      assert.equal(s.expenses[0].isDeleted, true);  // marked deleted
      assert.equal(s.expenses[0].deletedBy, 'admin');
      assert.ok(s.expenses[0].deletedAt);
    });

    test('softDeleteExpense preserves other records', () => {
      let s = makeFinanceState({ expenses: [{ id:'EX1', amount:500 }, { id:'EX2', amount:300 }] });
      s = FinanceActions.softDeleteExpense(s, 'EX1', 'admin');
      assert.equal(s.expenses.find(e=>e.id==='EX2').isDeleted, undefined);
    });

    test('restoreExpense removes isDeleted flag', () => {
      let s = makeFinanceState({ expenses: [{ id:'EX1', amount:500, isDeleted:true, deletedBy:'admin' }] });
      s = FinanceActions.restoreExpense(s, 'EX1', 'manager');
      const restored = s.expenses.find(e => e.id === 'EX1');
      assert.equal(restored.isDeleted, undefined);
      assert.equal(restored.deletedBy, undefined);
      assert.equal(restored.restoredBy, 'manager');
    });

    test('soft-deleted expenses excluded from vault balance', () => {
      let s = makeFinanceState({
        cashSales: [{ id:'CS1', branchId:'B1', amount:1000, method:'نقدي' }],
        expenses:  [
          { id:'EX1', branchId:'B1', amount:200, method:'نقدي' },                               // active
          { id:'EX2', branchId:'B1', amount:300, method:'نقدي', isDeleted:true },               // deleted
        ],
      });
      const balances = FinanceActions.getBranchVaultBalances(s, [{ id:'B1' }]);
      // 1000 cashSales - 200 active expense = 800 (NOT 500)
      assert.equal(balances['B1'].balance, 800);
    });
  });

  describe('getBranchVaultBalances — Financial Correctness', () => {
    test('balance = cashSales + otherIncome + vaultIn - expenses - supplierPayments - vaultOut', () => {
      const s = makeFinanceState({
        cashSales:        [{ id:'CS1', branchId:'B1', amount:1000, method:'نقدي' }],
        otherIncome:      [{ id:'OI1', branchId:'B1', amount:200,  method:'نقدي' }],
        expenses:         [{ id:'EX1', branchId:'B1', amount:300,  method:'نقدي' }],
        supplierPayments: [{ id:'SP1', branchId:'B1', amount:100,  method:'نقدي' }],
        vaultTx:          { B1: [
          { dir:'in',  amount:50,  method:'نقدي' },
          { dir:'out', amount:150, method:'نقدي' },
        ]},
      });
      const bal = FinanceActions.getBranchVaultBalances(s, [{ id:'B1' }]);
      // 1000 + 200 + 50 - 300 - 100 - 150 = 700
      assert.equal(bal['B1'].balance, 700);
      assert.equal(bal['B1'].totalIn, 1250);
      assert.equal(bal['B1'].totalOut, 550);
    });

    test('multiple branches are independent', () => {
      const s = makeFinanceState({
        cashSales: [
          { id:'CS1', branchId:'B1', amount:500, method:'نقدي' },
          { id:'CS2', branchId:'B2', amount:800, method:'نقدي' },
        ],
        expenses: [
          { id:'EX1', branchId:'B1', amount:100, method:'نقدي' },
          { id:'EX2', branchId:'B2', amount:200, method:'نقدي' },
        ],
      });
      const bal = FinanceActions.getBranchVaultBalances(s, [{ id:'B1' }, { id:'B2' }]);
      assert.equal(bal['B1'].balance, 400);
      assert.equal(bal['B2'].balance, 600);
    });

    test('handles empty state gracefully', () => {
      const s = makeFinanceState();
      const bal = FinanceActions.getBranchVaultBalances(s, [{ id:'B1' }]);
      assert.equal(bal['B1'].balance, 0);
      assert.equal(bal['B1'].totalIn, 0);
      assert.equal(bal['B1'].totalOut, 0);
    });

    test('payroll vaultTx (dir=out) reduces balance', () => {
      const s = makeFinanceState({
        cashSales: [{ id:'CS1', branchId:'B1', amount:5000, method:'نقدي' }],
        vaultTx: { B1: [{ id:'PAY-001', dir:'out', amount:2000, method:'نقدي', type:'payroll' }] },
      });
      const bal = FinanceActions.getBranchVaultBalances(s, [{ id:'B1' }]);
      assert.equal(bal['B1'].balance, 3000);
    });
  });

  describe('getMainVaultBalance', () => {
    test('main vault = sum of branches + mainVaultTx', () => {
      const s = makeFinanceState({
        mainVaultTx: [
          { id:'MV1', dir:'in',  amount:5000 },
          { id:'MV2', dir:'out', amount:1000 },
        ],
      });
      const branchBals = { B1: { balance: 3000 }, B2: { balance: 2000 } };
      const main = FinanceActions.getMainVaultBalance(s, branchBals);
      // branchTotal=5000 + mainIn=5000 - mainOut=1000 = 9000
      assert.equal(main.branchTotal, 5000);
      assert.equal(main.mainIn,      5000);
      assert.equal(main.mainOut,     1000);
      assert.equal(main.balance,     9000);
    });
  });

  describe('getExpensesByBranch (new)', () => {
    test('returns only active expenses for specified branch', () => {
      const s = makeFinanceState({
        expenses: [
          { id:'E1', branchId:'B1', amount:100, category:'مرافق',   date:'2026-01-10' },
          { id:'E2', branchId:'B1', amount:200, category:'نظافة',    date:'2026-02-10' },
          { id:'E3', branchId:'B2', amount:300, category:'مرافق',   date:'2026-01-15' },
          { id:'E4', branchId:'B1', amount:400, category:'مرافق',   date:'2026-01-20', isDeleted:true },
        ],
      });
      const result = FinanceActions.getExpensesByBranch(s, 'B1');
      assert.equal(result.length, 2);           // E1, E2 (E3=wrong branch, E4=deleted)
    });

    test('filters by date range', () => {
      const s = makeFinanceState({
        expenses: [
          { id:'E1', branchId:'B1', amount:100, date:'2026-01-05' },
          { id:'E2', branchId:'B1', amount:200, date:'2026-01-15' },
          { id:'E3', branchId:'B1', amount:300, date:'2026-01-25' },
        ],
      });
      const result = FinanceActions.getExpensesByBranch(s, 'B1', { dateFrom:'2026-01-10', dateTo:'2026-01-20' });
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 'E2');
    });

    test('filters by category', () => {
      const s = makeFinanceState({
        expenses: [
          { id:'E1', branchId:'B1', amount:100, category:'مرافق', date:'2026-01-05' },
          { id:'E2', branchId:'B1', amount:200, category:'نظافة',  date:'2026-01-10' },
        ],
      });
      const result = FinanceActions.getExpensesByBranch(s, 'B1', { category:'مرافق' });
      assert.equal(result.length, 1);
      assert.equal(result[0].id, 'E1');
    });
  });

  describe('getExpenseSummary (new)', () => {
    test('returns total and breakdown by category', () => {
      const s = makeFinanceState({
        expenses: [
          { id:'E1', branchId:'B1', amount:100, category:'مرافق' },
          { id:'E2', branchId:'B1', amount:200, category:'مرافق' },
          { id:'E3', branchId:'B1', amount:150, category:'نظافة'  },
          { id:'E4', branchId:'B2', amount:999, category:'مرافق' }, // different branch
          { id:'E5', branchId:'B1', amount:500, category:'نظافة',  isDeleted:true }, // deleted
        ],
      });
      const summary = FinanceActions.getExpenseSummary(s, 'B1');
      assert.equal(summary.total, 450);
      assert.equal(summary.count, 3);
      assert.equal(summary.byCategory['مرافق'], 300);
      assert.equal(summary.byCategory['نظافة'],  150);
    });
  });

  describe('getSupplierBalance (new)', () => {
    test('returns correct balance: receipts - payments', () => {
      const s = makeFinanceState({
        supplierReceipts: [
          { id:'R1', supplierId:'S1', amount:1000 },
          { id:'R2', supplierId:'S1', amount:500  },
          { id:'R3', supplierId:'S2', amount:2000 }, // different supplier
        ],
        supplierPayments: [
          { id:'P1', supplierId:'S1', amount:800 },
        ],
      });
      const balance = FinanceActions.getSupplierBalance(s, 'S1');
      assert.equal(balance.totalReceipts, 1500);
      assert.equal(balance.totalPaid,     800);
      assert.equal(balance.balance,       700); // still owe 700
    });

    test('returns zero balance for unknown supplier', () => {
      const s = makeFinanceState();
      const balance = FinanceActions.getSupplierBalance(s, 'UNKNOWN');
      assert.equal(balance.balance, 0);
    });
  });

  describe('Vault Transactions', () => {
    test('addBranchVaultTx appends to correct branch', () => {
      let s = makeFinanceState({ vaultTx: { B1: [{ id:'T1', dir:'in', amount:100 }] } });
      s = FinanceActions.addBranchVaultTx(s, 'B1', { id:'T2', dir:'out', amount:50 });
      assert.equal(s.vaultTx['B1'].length, 2);
      assert.equal(s.vaultTx['B1'][1].id, 'T2');
    });

    test('addBranchVaultTx creates branch array if missing', () => {
      let s = makeFinanceState();
      s = FinanceActions.addBranchVaultTx(s, 'B_NEW', { id:'T1', dir:'in', amount:100 });
      assert.equal(s.vaultTx['B_NEW'].length, 1);
    });

    test('getVaultTransactions returns branch transactions sorted newest first', () => {
      const s = makeFinanceState({
        vaultTx: { B1: [
          { id:'T1', date:'2026-01-10', dir:'in',  amount:100 },
          { id:'T2', date:'2026-01-20', dir:'out', amount:50  },
          { id:'T3', date:'2026-01-15', dir:'in',  amount:200 },
        ]},
      });
      const txs = FinanceActions.getVaultTransactions(s, 'B1');
      assert.equal(txs[0].id, 'T2'); // newest
      assert.equal(txs[2].id, 'T1'); // oldest
    });
  });
});


// ══════════════════════════════════════════════════════════════════════════

describe('useOperationsStore', () => {

  describe('Purchases', () => {
    test('addPurchase adds record', () => {
      let s = makeOpsState();
      s = OpsActions.addPurchase(s, { id:'P1', itemId:'I1', qty:10, unitCost:50 });
      assert.equal(s.purchases.length, 1);
    });

    test('updatePurchase updates only target', () => {
      let s = makeOpsState({ purchases: [{ id:'P1', qty:10 }, { id:'P2', qty:5 }] });
      s = OpsActions.updatePurchase(s, 'P1', { qty:15 });
      assert.equal(s.purchases.find(p=>p.id==='P1').qty, 15);
      assert.equal(s.purchases.find(p=>p.id==='P2').qty, 5);
    });

    test('deletePurchase removes record', () => {
      let s = makeOpsState({ purchases: [{ id:'P1' }, { id:'P2' }] });
      s = OpsActions.deletePurchase(s, 'P1');
      assert.equal(s.purchases.length, 1);
      assert.equal(s.purchases[0].id, 'P2');
    });

    test('getPurchaseTotal calculates correctly', () => {
      const s = makeOpsState({ purchases: [
        { id:'P1', branchId:'B1', qty:10, unitCost:50,  date:'2026-01-10' },
        { id:'P2', branchId:'B1', qty:5,  unitCost:100, date:'2026-01-20' },
        { id:'P3', branchId:'B2', qty:8,  unitCost:30,  date:'2026-01-15' },
      ]});
      assert.equal(OpsActions.getPurchaseTotal(s, { branchId:'B1' }), 1000); // 500+500
      assert.equal(OpsActions.getPurchaseTotal(s, { branchId:'B2' }), 240);
      assert.equal(OpsActions.getPurchaseTotal(s),                    1240); // all branches
    });
  });

  describe('Sales & postSales', () => {
    test('postSales marks sales as posted and creates salesEntries', () => {
      let s = makeOpsState({
        sales: [
          { id:'S1', recipeId:'R1', qty:3, date:'2026-01-10', branchId:'B1', posted:false },
          { id:'S2', recipeId:'R2', qty:2, date:'2026-01-10', branchId:'B1', posted:false },
        ],
      });
      const recipes = [
        { id:'R1', name:'برجر',     sellingPrice:50 },
        { id:'R2', name:'كريب',     sellingPrice:30 },
      ];
      s = OpsActions.postSales(s, ['S1'], recipes);
      assert.equal(s.sales.find(x=>x.id==='S1').posted, true);
      assert.equal(s.sales.find(x=>x.id==='S2').posted, false); // not in list
      assert.equal(s.salesEntries.length, 1);
      assert.equal(s.salesEntries[0].total, 150); // 3 × 50
    });

    test('deleteSale removes unposted sale', () => {
      let s = makeOpsState({ sales: [{ id:'S1', posted:false }, { id:'S2', posted:true }] });
      s = OpsActions.deleteSale(s, 'S1');
      assert.equal(s.sales.length, 1);
      assert.equal(s.sales[0].id, 'S2');
    });

    test('updateSalesEntry updates correctly', () => {
      let s = makeOpsState({ salesEntries: [{ id:'SE1', qty:5 }, { id:'SE2', qty:3 }] });
      s = OpsActions.updateSalesEntry(s, 'SE1', { qty:10 });
      assert.equal(s.salesEntries.find(e=>e.id==='SE1').qty, 10);
      assert.equal(s.salesEntries.find(e=>e.id==='SE2').qty, 3);
    });

    test('deleteSalesEntry removes entry', () => {
      let s = makeOpsState({ salesEntries: [{ id:'SE1' }, { id:'SE2' }] });
      s = OpsActions.deleteSalesEntry(s, 'SE1');
      assert.equal(s.salesEntries.length, 1);
    });
  });

  describe('Waste', () => {
    test('addWaste adds record', () => {
      let s = makeOpsState();
      s = OpsActions.addWaste(s, { id:'W1', itemId:'I1', qty:2, status:'draft' });
      assert.equal(s.waste.length, 1);
    });

    test('updateWaste changes status (new)', () => {
      let s = makeOpsState({ waste: [{ id:'W1', status:'draft' }, { id:'W2', status:'draft' }] });
      s = OpsActions.updateWaste(s, 'W1', { status:'temp_posted' });
      assert.equal(s.waste.find(w=>w.id==='W1').status, 'temp_posted');
      assert.equal(s.waste.find(w=>w.id==='W2').status, 'draft'); // unchanged
    });

    test('getWasteTotal calculates correctly', () => {
      const s = makeOpsState({ waste: [
        { id:'W1', branchId:'B1', qty:2, unitCost:25 },
        { id:'W2', branchId:'B1', qty:1, unitCost:40 },
        { id:'W3', branchId:'B2', qty:3, unitCost:10 },
      ]});
      assert.equal(OpsActions.getWasteTotal(s, 'B1'), 90); // 50+40
      assert.equal(OpsActions.getWasteTotal(s),       120); // all
    });
  });

  describe('Transfers', () => {
    test('addTransfer creates transfer in draft status', () => {
      let s = makeOpsState();
      s = OpsActions.addTransfer(s, { id:'T1', itemId:'I1', qty:5, status:'draft' });
      assert.equal(s.transfers.length, 1);
      assert.equal(s.transfers[0].status, 'draft');
    });

    test('commitTransfer changes status to temp_posted (new)', () => {
      let s = makeOpsState({ transfers: [{ id:'T1', status:'draft' }, { id:'T2', status:'draft' }] });
      s = OpsActions.commitTransfer(s, 'T1', 'temp_posted');
      assert.equal(s.transfers.find(t=>t.id==='T1').status, 'temp_posted');
      assert.ok(s.transfers.find(t=>t.id==='T1').postedAt);
      assert.equal(s.transfers.find(t=>t.id==='T2').status, 'draft'); // unchanged
    });

    test('rejectTransfer marks as rejected with reason (new)', () => {
      let s = makeOpsState({ transfers: [{ id:'T1', status:'draft' }] });
      s = OpsActions.rejectTransfer(s, 'T1', 'مخزون غير كافٍ');
      const t = s.transfers.find(x=>x.id==='T1');
      assert.equal(t.status, 'rejected');
      assert.equal(t.rejectReason, 'مخزون غير كافٍ');
      assert.ok(t.rejectedAt);
    });

    test('getPurchasesBySupplier filters correctly (new)', () => {
      const s = makeOpsState({ purchases: [
        { id:'P1', supplierId:'S1', qty:5 },
        { id:'P2', supplierId:'S2', qty:3 },
        { id:'P3', supplierId:'S1', qty:7 },
      ]});
      const result = OpsActions.getPurchasesBySupplier(s, 'S1');
      assert.equal(result.length, 2);
      assert.ok(result.every(p => p.supplierId === 'S1'));
    });
  });
});


// ══════════════════════════════════════════════════════════════════════════

describe('useWarehouseStore', () => {

  describe('Inbound / Outbound CRUD', () => {
    test('addInbound adds record', () => {
      let s = makeWarehouseState();
      s = WarehouseActions.addInbound(s, { id:'IN1', itemId:'I1', qty:100, unitCost:10 });
      assert.equal(s.inbound.length, 1);
    });

    test('updateInbound updates correct record', () => {
      let s = makeWarehouseState({ inbound: [{ id:'IN1', qty:100 }, { id:'IN2', qty:50 }] });
      s = WarehouseActions.updateInbound(s, 'IN1', { qty:120 });
      assert.equal(s.inbound.find(r=>r.id==='IN1').qty, 120);
      assert.equal(s.inbound.find(r=>r.id==='IN2').qty, 50);
    });

    test('deleteInbound removes record', () => {
      let s = makeWarehouseState({ inbound: [{ id:'IN1' }, { id:'IN2' }] });
      s = WarehouseActions.deleteInbound(s, 'IN1');
      assert.equal(s.inbound.length, 1);
    });
  });

  describe('getItemStock — Core Financial Logic', () => {
    test('stock = openQty + inbound - outbound', () => {
      const s = makeWarehouseState({
        balances: { B1: [{ itemId:'I1', openQty:50 }] },
        inbound:  [{ id:'IN1', itemId:'I1', branchId:'B1', qty:30 }],
        outbound: [{ id:'OT1', itemId:'I1', branchId:'B1', qty:10 }],
      });
      assert.equal(WarehouseActions.getItemStock(s, 'I1'), 70); // 50+30-10
    });

    test('filters by branch when branchId provided', () => {
      const s = makeWarehouseState({
        balances: {
          B1: [{ itemId:'I1', openQty:20 }],
          B2: [{ itemId:'I1', openQty:30 }],
        },
        inbound: [
          { id:'IN1', itemId:'I1', branchId:'B1', qty:10 },
          { id:'IN2', itemId:'I1', branchId:'B2', qty:15 },
        ],
      });
      assert.equal(WarehouseActions.getItemStock(s, 'I1', 'B1'), 30); // 20+10
      assert.equal(WarehouseActions.getItemStock(s, 'I1', 'B2'), 45); // 30+15
      assert.equal(WarehouseActions.getItemStock(s, 'I1'),        75); // all branches
    });

    test('returns 0 for unknown item', () => {
      const s = makeWarehouseState();
      assert.equal(WarehouseActions.getItemStock(s, 'UNKNOWN'), 0);
    });

    test('handles new-format balances with rows array', () => {
      const s = makeWarehouseState({
        balances: { B1: { rows: [{ itemId:'I1', openQty:100 }] } },
      });
      assert.equal(WarehouseActions.getItemStock(s, 'I1'), 100);
    });
  });

  describe('getStockByBranch (new)', () => {
    test('returns stock per branch for item', () => {
      const s = makeWarehouseState({
        balances: {
          B1: [{ itemId:'I1', openQty:20 }],
          B2: [{ itemId:'I1', openQty:30 }],
        },
      });
      const stock = WarehouseActions.getStockByBranch(s, 'I1', [{ id:'B1' }, { id:'B2' }]);
      assert.equal(stock['B1'], 20);
      assert.equal(stock['B2'], 30);
    });
  });

  describe('computeInventory (new)', () => {
    test('returns stock and value per item', () => {
      const s = makeWarehouseState({
        balances: { B1: [
          { itemId:'I1', openQty:10 },
          { itemId:'I2', openQty:5  },
        ]},
      });
      const items = [
        { id:'I1', name:'بهارات', uom:'كجم', cost:100 },
        { id:'I2', name:'زيت',    uom:'لتر', cost:50  },
      ];
      const inv = WarehouseActions.computeInventory(s, items);
      const i1  = inv.find(r => r.itemId === 'I1');
      assert.equal(i1.qty,   10);
      assert.equal(i1.value, 1000);
      const i2 = inv.find(r => r.itemId === 'I2');
      assert.equal(i2.qty,   5);
      assert.equal(i2.value, 250);
    });

    test('excludes zero-stock items', () => {
      const s = makeWarehouseState();
      const items = [
        { id:'I1', name:'بهارات', cost:100 },
      ];
      const inv = WarehouseActions.computeInventory(s, items);
      assert.equal(inv.length, 0); // no stock, excluded
    });
  });

  describe('adjustStock (new)', () => {
    test('positive adjustment adds to inbound', () => {
      let s = makeWarehouseState();
      s = WarehouseActions.adjustStock(s, { itemId:'I1', branchId:'B1', qty:10, unitCost:50, reason:'جرد إضافي', userId:'admin' });
      assert.equal(s.inbound.length, 1);
      assert.equal(s.inbound[0].isAdjustment, true);
      assert.equal(s.inbound[0].qty, 10);
      assert.equal(s.outbound.length, 0);
    });

    test('negative adjustment adds to outbound', () => {
      let s = makeWarehouseState();
      s = WarehouseActions.adjustStock(s, { itemId:'I1', branchId:'B1', qty:-5, unitCost:50, reason:'عجز جرد', userId:'admin' });
      assert.equal(s.outbound.length, 1);
      assert.equal(s.outbound[0].qty, 5); // absolute value
      assert.equal(s.inbound.length, 0);
    });

    test('adjustment affects getItemStock', () => {
      let s = makeWarehouseState({
        balances: { B1: [{ itemId:'I1', openQty:100 }] },
      });
      s = WarehouseActions.adjustStock(s, { itemId:'I1', branchId:'B1', qty:-20, unitCost:30, userId:'admin' });
      assert.equal(WarehouseActions.getItemStock(s, 'I1', 'B1'), 80); // 100-20
    });
  });

  describe('getTotalInboundValue (new)', () => {
    test('calculates total value of inbound per branch', () => {
      const s = makeWarehouseState({
        inbound: [
          { id:'IN1', branchId:'B1', qty:10, unitCost:50 },
          { id:'IN2', branchId:'B1', qty:5,  unitCost:100 },
          { id:'IN3', branchId:'B2', qty:8,  unitCost:30 },
        ],
      });
      assert.equal(WarehouseActions.getTotalInboundValue(s, 'B1'), 1000); // 500+500
      assert.equal(WarehouseActions.getTotalInboundValue(s, 'B2'), 240);
      assert.equal(WarehouseActions.getTotalInboundValue(s),       1240); // all
    });
  });

  describe('Period Management', () => {
    test('addPeriod appends period', () => {
      let s = makeWarehouseState();
      s = WarehouseActions.addPeriod(s, { monthKey:'2026-01', status:'open' });
      assert.equal(s.periods.length, 1);
    });

    test('updatePeriod updates correct month', () => {
      let s = makeWarehouseState({ periods: [
        { monthKey:'2026-01', status:'open' },
        { monthKey:'2026-02', status:'open' },
      ]});
      s = WarehouseActions.updatePeriod(s, '2026-01', { status:'closed' });
      assert.equal(s.periods.find(p=>p.monthKey==='2026-01').status, 'closed');
      assert.equal(s.periods.find(p=>p.monthKey==='2026-02').status, 'open');
    });
  });
});


// ══════════════════════════════════════════════════════════════════════════
//  Cross-Store Integration Tests
// ══════════════════════════════════════════════════════════════════════════

describe('Cross-Store Integration', () => {

  test('purchase + inbound affect stock correctly', () => {
    let wh = makeWarehouseState({
      balances: { B1: [{ itemId:'I1', openQty:50 }] },
    });
    // Record inbound (warehouse)
    wh = WarehouseActions.addInbound(wh, { id:'IN1', itemId:'I1', branchId:'B1', qty:20, unitCost:100 });
    assert.equal(WarehouseActions.getItemStock(wh, 'I1', 'B1'), 70);
  });

  test('expense + vault deduction reduce branch balance', () => {
    let fin = makeFinanceState({
      cashSales: [{ id:'CS1', branchId:'B1', amount:1000, method:'نقدي' }],
    });
    // Add expense
    fin = FinanceActions.addExpense(fin, { id:'EX1', branchId:'B1', amount:200, method:'نقدي' });
    // Add vault deduction (payroll)
    fin = FinanceActions.addBranchVaultTx(fin, 'B1', { id:'PAY1', dir:'out', amount:300, method:'نقدي', type:'payroll' });

    const bal = FinanceActions.getBranchVaultBalances(fin, [{ id:'B1' }]);
    assert.equal(bal['B1'].balance, 500); // 1000 - 200 - 300
  });

  test('soft-deleted expense does not affect balance but is restorable', () => {
    let fin = makeFinanceState({
      cashSales: [{ id:'CS1', branchId:'B1', amount:1000, method:'نقدي' }],
      expenses:  [{ id:'EX1', branchId:'B1', amount:300, method:'نقدي' }],
    });

    // Before soft delete
    let bal = FinanceActions.getBranchVaultBalances(fin, [{ id:'B1' }]);
    assert.equal(bal['B1'].balance, 700);

    // Soft delete the expense
    fin = FinanceActions.softDeleteExpense(fin, 'EX1', 'admin');
    bal = FinanceActions.getBranchVaultBalances(fin, [{ id:'B1' }]);
    assert.equal(bal['B1'].balance, 1000); // expense excluded

    // Restore
    fin = FinanceActions.restoreExpense(fin, 'EX1', 'admin');
    bal = FinanceActions.getBranchVaultBalances(fin, [{ id:'B1' }]);
    assert.equal(bal['B1'].balance, 700); // back to original
  });

  test('transfer commit changes status for inventory calc', () => {
    let ops = makeOpsState({
      transfers: [{ id:'T1', itemId:'I1', fromBranch:'B1', toBranch:'B2', qty:10, status:'draft' }],
    });
    // Draft transfer should NOT affect inventory in calc engine
    assert.equal(ops.transfers[0].status, 'draft');

    // Commit transfer
    ops = OpsActions.commitTransfer(ops, 'T1', 'temp_posted');
    assert.equal(ops.transfers[0].status, 'temp_posted');
    // Now calc engine will pick it up
  });

  test('postSales produces correct salesEntries total', () => {
    let ops = makeOpsState({
      sales: [
        { id:'S1', recipeId:'R1', qty:2, date:'2026-01-10', branchId:'B1' },
        { id:'S2', recipeId:'R2', qty:5, date:'2026-01-10', branchId:'B1' },
      ],
    });
    const recipes = [
      { id:'R1', name:'برجر', sellingPrice:60 },
      { id:'R2', name:'كريب', sellingPrice:30 },
    ];
    ops = OpsActions.postSales(ops, ['S1','S2'], recipes);
    const total = ops.salesEntries.reduce((acc,e) => acc + e.total, 0);
    assert.equal(total, 270); // 2×60 + 5×30 = 120+150
  });
});
