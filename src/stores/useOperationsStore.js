import { create } from 'zustand';
import { withPersist, PERSIST_VERSIONS, migratePartitionedFields } from './persistence';
import { getActiveData, isPartitioned } from './dataLifecycle.js';
import {
  INITIAL_PURCHASES, INITIAL_SALES,
  INITIAL_WASTE, INITIAL_TRANSFERS,
} from '../data/initialData';

const safeNum = (v) => isFinite(+v) ? +v : 0;

const asArr = (v) => Array.isArray(v) ? v : [];

export const useOperationsStore = create(
  withPersist(
    'ocash-operations',
    (set, get) => ({
      purchases:    INITIAL_PURCHASES,
      sales:        INITIAL_SALES,
      waste:        INITIAL_WASTE,
      transfers:    INITIAL_TRANSFERS,
      salesEntries: [],

      // ── Purchases ────────────────────────────────────────
      setPurchases: (v) =>
        typeof v === 'function'
          ? set(s => ({ purchases: asArr(v(asArr(s.purchases))) }))
          : set({ purchases: asArr(v) }),
      addPurchase:    (p)      => set(s => ({ purchases: [...asArr(s.purchases), p] })),
      updatePurchase: (id, u)  => set(s => ({ purchases: asArr(s.purchases).map(p => p.id === id ? { ...p, ...u } : p) })),
      deletePurchase: (id)     => set(s => ({ purchases: asArr(s.purchases).filter(p => p.id !== id) })),

      // ── Sales ────────────────────────────────────────────
      setSales: (v) =>
        typeof v === 'function'
          ? set(s => ({ sales: asArr(v(asArr(s.sales))) }))
          : set({ sales: asArr(v) }),

      postSales: (saleIds, recipes) => {
        const ids = new Set(saleIds);
        set(s => {
          const updatedSales = asArr(s.sales).map(sale =>
            ids.has(sale.id) ? { ...sale, posted: true } : sale);
          const newEntries = asArr(s.sales)
            .filter(sale => ids.has(sale.id) && sale.qty > 0)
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
            sales: updatedSales,
            salesEntries: [...asArr(s.salesEntries).filter(e => !newIds.has(e.id)), ...newEntries],
          };
        });
      },

      // ── Waste ────────────────────────────────────────────
      setWaste: (v) =>
        typeof v === 'function'
          ? set(s => ({ waste: asArr(v(asArr(s.waste))) }))
          : set({ waste: asArr(v) }),
      addWaste:    (w)  => set(s => ({ waste: [...asArr(s.waste), w] })),
      deleteWaste: (id) => set(s => ({ waste: asArr(s.waste).filter(w => w.id !== id) })),

      // ── Transfers ────────────────────────────────────────
      setTransfers: (v) =>
        typeof v === 'function'
          ? set(s => ({ transfers: asArr(v(asArr(s.transfers))) }))
          : set({ transfers: asArr(v) }),
      addTransfer:    (t)      => set(s => ({ transfers: [...asArr(s.transfers), t] })),
      updateTransfer: (id, u)  => set(s => ({ transfers: asArr(s.transfers).map(t => t.id === id ? { ...t, ...u } : t) })),
      deleteTransfer: (id)     => set(s => ({ transfers: asArr(s.transfers).filter(t => t.id !== id) })),


      // ── NEW: updateWaste ──────────────────────────────────────────
      // تعديل سجل هدر (تغيير status: draft → temp_posted → final_posted)
      updateWaste: (id, updates) => set(s => ({
        waste: asArr(s.waste).map(w => w.id === id ? { ...w, ...updates } : w),
      })),

      // ── NEW: deleteSale ───────────────────────────────────────────
      // حذف مبيعة — يجب أن تكون غير مرحّلة
      deleteSale: (id) => set(s => ({
        sales: asArr(s.sales).filter(sale => sale.id !== id),
      })),

      // ── NEW: updateSalesEntry ─────────────────────────────────────
      updateSalesEntry: (id, updates) => set(s => ({
        salesEntries: asArr(s.salesEntries).map(e => e.id === id ? { ...e, ...updates } : e),
      })),

      // ── NEW: deleteSalesEntry ─────────────────────────────────────
      deleteSalesEntry: (id) => set(s => ({
        salesEntries: asArr(s.salesEntries).filter(e => e.id !== id),
      })),

      // ── NEW: getPurchasesBySupplier ───────────────────────────────
      // كل المشتريات لمورد معين
      getPurchasesBySupplier: (supplierId) =>
        asArr(get().purchases).filter(p => p.supplierId === supplierId),

      // ── NEW: getPurchaseTotal ─────────────────────────────────────
      // إجمالي قيمة المشتريات مع فلاتر اختيارية
      getPurchaseTotal: ({ branchId, supplierId, dateFrom, dateTo } = {}) => {
        return asArr(get().purchases)
          .filter(p => {
            if (branchId   && p.branchId   !== branchId)   return false;
            if (supplierId && p.supplierId !== supplierId)  return false;
            if (dateFrom   && p.date < dateFrom)            return false;
            if (dateTo     && p.date > dateTo)              return false;
            return true;
          })
          .reduce((acc, p) => acc + safeNum(p.qty) * safeNum(p.unitCost), 0);
      },

      // ── NEW: getWasteTotal ────────────────────────────────────────
      // إجمالي قيمة الهدر لفرع (أو الكل)
      getWasteTotal: (branchId) => {
        return asArr(get().waste)
          .filter(w => !branchId || w.branchId === branchId)
          .reduce((acc, w) => acc + safeNum(w.qty) * safeNum(w.unitCost || 0), 0);
      },

      // ── NEW: commitTransfer ───────────────────────────────────────
      // ترحيل تحويل: draft → temp_posted أو final_posted
      commitTransfer: (id, status = 'temp_posted') => set(s => ({
        transfers: asArr(s.transfers).map(t =>
          t.id === id
            ? { ...t, status, postedAt: new Date().toISOString() }
            : t
        ),
      })),

      // ── NEW: rejectTransfer ───────────────────────────────────────
      // رفض تحويل مع سبب
      rejectTransfer: (id, reason = '') => set(s => ({
        transfers: asArr(s.transfers).map(t =>
          t.id === id
            ? { ...t, status: 'rejected', rejectedAt: new Date().toISOString(), rejectReason: reason }
            : t
        ),
      })),
      // ── SalesEntries ─────────────────────────────────────
      setSalesEntries: (v) =>
        typeof v === 'function'
          ? set(s => ({ salesEntries: asArr(v(asArr(s.salesEntries))) }))
          : set({ salesEntries: asArr(v) }),
      addSalesEntry: (e) => set(s => ({ salesEntries: [...asArr(s.salesEntries), e] })),
    }),
    (state) => ({
      // Persist full partitioned structure (active + archive + lastPeriod)
      // so archive survives page refresh. asArr fallback for legacy flat data.
      purchases:    isPartitioned(state.purchases)    ? state.purchases    : asArr(state.purchases),
      sales:        isPartitioned(state.sales)        ? state.sales        : asArr(state.sales),
      waste:        isPartitioned(state.waste)        ? state.waste        : asArr(state.waste),
      transfers:    isPartitioned(state.transfers)    ? state.transfers    : asArr(state.transfers),
      salesEntries: asArr(state.salesEntries),
    }),
    PERSIST_VERSIONS.operations,
    // Step 5: Migrate flat arrays → partitioned on rehydration
    (persistedState) => {
      migratePartitionedFields(persistedState, ['purchases','sales','waste','transfers']);
      return persistedState;
    }
  )
);
