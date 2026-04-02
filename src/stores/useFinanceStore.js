import { create } from 'zustand';
import { softDeleteById, restoreById } from '../utils/softDelete';
import { withPersist, PERSIST_VERSIONS, migratePartitionedFields } from './persistence';
import { isPartitioned } from './dataLifecycle.js';
import { INITIAL_CASH_SALES, INITIAL_EXPENSES } from '../data/initialData';

const METHODS   = ['نقدي', 'تحويل بنكي', 'محافظ إلكترونية', 'محفظة إلكترونية'];
const safeNum   = (v) => isFinite(+v) ? +v : 0;
const asArr = (v) => Array.isArray(v) ? v : [];
const asObj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

export const useFinanceStore = create(
  withPersist(
    'ocash-finance',
    (set, get) => ({
      cashSales:        INITIAL_CASH_SALES,
      otherIncome:      [],
      expenses:         INITIAL_EXPENSES,
      supplierReceipts: [],
      supplierPayments: [],
      vaultTx:          {},
      mainVaultTx:      [],

      // ── Cash Sales ───────────────────────────────────────
      setCashSales: (v) =>
        typeof v === 'function'
          ? set(s => ({ cashSales: asArr(v(asArr(s.cashSales))) }))
          : set({ cashSales: asArr(v) }),
      addCashSales:          (arr)  => set(s => ({ cashSales: [...asArr(s.cashSales), ...asArr(arr)] })),
      deleteCashSalesByCode: (code) => set(s => ({ cashSales: asArr(s.cashSales).filter(e => e.code !== code) })),

      // ── Other Income ─────────────────────────────────────
      setOtherIncome: (v) =>
        typeof v === 'function'
          ? set(s => ({ otherIncome: asArr(v(asArr(s.otherIncome))) }))
          : set({ otherIncome: asArr(v) }),
      addOtherIncome:    (e)  => set(s => ({ otherIncome: [...asArr(s.otherIncome), e] })),
      deleteOtherIncome: (id) => set(s => ({ otherIncome: asArr(s.otherIncome).filter(e => e.id !== id) })),

      // ── Expenses ─────────────────────────────────────────
      setExpenses: (v) =>
        typeof v === 'function'
          ? set(s => ({ expenses: asArr(v(asArr(s.expenses))) }))
          : set({ expenses: asArr(v) }),
      addExpense:    (e)      => set(s => ({ expenses: [...asArr(s.expenses), e] })),
      updateExpense: (id, u)  => set(s => ({ expenses: asArr(s.expenses).map(e => e.id === id ? { ...e, ...u } : e) })),
      softDeleteExpense: (id, userId, note) => set(s => ({
        expenses: softDeleteById(asArr(s.expenses), id, userId, note),
      })),
      restoreExpense: (id, userId) => set(s => ({
        expenses: restoreById(asArr(s.expenses), id, userId),
      })),
      deleteExpense: (id)     => set(s => ({ expenses: asArr(s.expenses).filter(e => e.id !== id) })),

      // ── Supplier Receipts ────────────────────────────────
      setSupplierReceipts: (v) =>
        typeof v === 'function'
          ? set(s => ({ supplierReceipts: asArr(v(asArr(s.supplierReceipts))) }))
          : set({ supplierReceipts: asArr(v) }),
      addSupplierReceipt: (r) => set(s => ({ supplierReceipts: [...asArr(s.supplierReceipts), r] })),

      // ── Supplier Payments ────────────────────────────────
      setSupplierPayments: (v) =>
        typeof v === 'function'
          ? set(s => ({ supplierPayments: asArr(v(asArr(s.supplierPayments))) }))
          : set({ supplierPayments: asArr(v) }),
      addSupplierPayment: (p) => set(s => ({ supplierPayments: [...asArr(s.supplierPayments), p] })),

      // ── Vault Tx ─────────────────────────────────────────
      setVaultTx: (v) =>
        typeof v === 'function'
          ? set(s => ({ vaultTx: v(asObj(s.vaultTx)) }))
          : set({ vaultTx: asObj(v) }),
      addBranchVaultTx: (bId, tx) => set(s => ({
        vaultTx: { ...asObj(s.vaultTx), [bId]: [...asArr(asObj(s.vaultTx)[bId]), tx] },
      })),
      setMainVaultTx: (v) =>
        typeof v === 'function'
          ? set(s => ({ mainVaultTx: asArr(v(asArr(s.mainVaultTx))) }))
          : set({ mainVaultTx: asArr(v) }),
      addMainVaultTx:    (tx) => set(s => ({ mainVaultTx: [...asArr(s.mainVaultTx), tx] })),
      deleteMainVaultTx: (id) => set(s => ({ mainVaultTx: asArr(s.mainVaultTx).filter(t => t.id !== id) })),

      // ── Computed ─────────────────────────────────────────
      getBranchVaultBalances: (branches) => {
        const { cashSales, otherIncome, expenses, supplierPayments, vaultTx } = get();
        // activeOnly: نستثني المصروفات المحذوفة من الخزنة
        const cs = asArr(cashSales).filter(e => !e.isDeleted);
        const oi = asArr(otherIncome).filter(e => !e.isDeleted);
        const ex = asArr(expenses).filter(e => !e.isDeleted);
        const sp = asArr(supplierPayments).filter(e => !e.isDeleted);
        const vt = asObj(vaultTx);
        const map = {};
        asArr(branches).forEach(b => {
          const bId = b.id;
          const byMethod = {};
          METHODS.forEach(m => {
            const inCS  = cs.filter(s=>s.branchId===bId&&s.method===m).reduce((s,r)=>s+(+r.amount||0),0);
            const inOI  = oi.filter(o=>o.branchId===bId&&o.method===m).reduce((s,r)=>s+(+r.amount||0),0);
            const outEX = ex.filter(e=>e.branchId===bId&&e.method===m).reduce((s,r)=>s+(+r.amount||0),0);
            const outSP = sp.filter(p=>p.branchId===bId&&p.method===m).reduce((s,r)=>s+(+r.amount||0),0);
            const mx = asArr(vt[bId]).filter(t=>t.method===m||!t.method);
            const mIn  = mx.filter(t=>t.dir==='in').reduce((s,t)=>s+(+t.amount||0),0);
            const mOut = mx.filter(t=>t.dir==='out').reduce((s,t)=>s+(+t.amount||0),0);
            byMethod[m] = { in:inCS+inOI+mIn, out:outEX+outSP+mOut, balance:inCS+inOI+mIn-outEX-outSP-mOut };
          });
          const inCS  = cs.filter(s=>s.branchId===bId).reduce((s,r)=>s+(+r.amount||0),0);
          const inOI  = oi.filter(o=>o.branchId===bId).reduce((s,r)=>s+(+r.amount||0),0);
          const outEX = ex.filter(e=>e.branchId===bId).reduce((s,r)=>s+(+r.amount||0),0);
          const outSP = sp.filter(p=>p.branchId===bId).reduce((s,r)=>s+(+r.amount||0),0);
          const mx = asArr(vt[bId]);
          const mIn  = mx.filter(t=>t.dir==='in').reduce((s,t)=>s+(+t.amount||0),0);
          const mOut = mx.filter(t=>t.dir==='out').reduce((s,t)=>s+(+t.amount||0),0);
          map[bId] = { totalIn:inCS+inOI+mIn, totalOut:outEX+outSP+mOut, balance:inCS+inOI+mIn-outEX-outSP-mOut, byMethod };
        });
        return map;
      },


      // ── NEW: getExpensesByBranch ──────────────────────────────────
      // Active expenses for a branch, with optional date/category filter
      getExpensesByBranch: (branchId, { dateFrom, dateTo, category } = {}) => {
        return asArr(get().expenses).filter(e => {
          if (e.isDeleted)                          return false;
          if (e.branchId !== branchId)              return false;
          if (dateFrom && e.date < dateFrom)        return false;
          if (dateTo   && e.date > dateTo)          return false;
          if (category && e.category !== category)  return false;
          return true;
        });
      },

      // ── NEW: getExpenseSummary ────────────────────────────────────
      // Total + breakdown by category for a branch (active only)
      getExpenseSummary: (branchId) => {
        const items = asArr(get().expenses).filter(e => !e.isDeleted && e.branchId === branchId);
        const byCategory = {};
        let total = 0;
        items.forEach(e => {
          const cat = e.category || 'أخرى';
          byCategory[cat] = (byCategory[cat] || 0) + safeNum(e.amount);
          total += safeNum(e.amount);
        });
        return { total, byCategory, count: items.length };
      },

      // ── NEW: getSupplierBalance ───────────────────────────────────
      // Net balance for a supplier: totalReceipts - totalPaid
      getSupplierBalance: (supplierId) => {
        const { supplierReceipts, supplierPayments } = get();
        const totalReceipts = asArr(supplierReceipts)
          .filter(r => r.supplierId === supplierId)
          .reduce((acc, r) => acc + safeNum(r.amount), 0);
        const totalPaid = asArr(supplierPayments)
          .filter(p => p.supplierId === supplierId)
          .reduce((acc, p) => acc + safeNum(p.amount), 0);
        return { totalReceipts, totalPaid, balance: totalReceipts - totalPaid };
      },

      // ── NEW: getVaultTransactions ─────────────────────────────────
      // All vault transactions for a branch, sorted newest first
      getVaultTransactions: (branchId) => {
        return asArr(asObj(get().vaultTx)[branchId])
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      },
      getMainVaultBalance: (branchVaultBalances) => {
        const { mainVaultTx } = get();
        const mv = asArr(mainVaultTx);
        const branchTotal = Object.values(branchVaultBalances || {}).reduce((s,v)=>s+(v.balance||0),0);
        const mainIn  = mv.filter(t=>t.dir==='in').reduce((s,t)=>s+(+t.amount||0),0);
        const mainOut = mv.filter(t=>t.dir==='out').reduce((s,t)=>s+(+t.amount||0),0);
        return { branchTotal, mainIn, mainOut, balance: branchTotal+mainIn-mainOut };
      },
    }),
    (state) => ({
      cashSales:        asArr(state.cashSales),
      otherIncome:      asArr(state.otherIncome),
      expenses: isPartitioned(state.expenses) ? state.expenses : asArr(state.expenses),
      supplierReceipts: asArr(state.supplierReceipts),
      supplierPayments: asArr(state.supplierPayments),
      vaultTx:          asObj(state.vaultTx),
      mainVaultTx:      asArr(state.mainVaultTx),
    }),
    PERSIST_VERSIONS.finance,
    (persistedState) => {
      migratePartitionedFields(persistedState, ['expenses']);
      return persistedState;
    }
  )
);
