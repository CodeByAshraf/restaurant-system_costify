import { create } from 'zustand';
import { withPersist, PERSIST_VERSIONS, migratePartitionedFields } from './persistence';
import { isPartitioned } from './dataLifecycle.js';
import {
  INITIAL_OUTBOUND, INITIAL_ITEMS, INITIAL_BRANCHES,
  INITIAL_PERIODS, INITIAL_INBOUND_DATA, INITIAL_BALANCES,
} from '../data/initialData';

const asArr = (v) => Array.isArray(v) ? v : [];
const asObj = (v) => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};

const safeNum = (v) => isFinite(+v) ? +v : 0;

function enrichOutbound(records) {
  return asArr(records).map(o => ({
    ...o,
    itemName:   INITIAL_ITEMS.find(i => i.id === o.itemId)?.name   || o.itemId,
    uom:        INITIAL_ITEMS.find(i => i.id === o.itemId)?.uom    || '',
    branchName: INITIAL_BRANCHES.find(b => b.id === o.branchId)?.name || o.branchId,
    total:      o.qty * o.unitCost,
  }));
}

export const useWarehouseStore = create(
  withPersist(
    'ocash-warehouse',
    (set, get) => ({
      inbound:   INITIAL_INBOUND_DATA,
      outbound:  enrichOutbound(INITIAL_OUTBOUND),
      inventory: [],
      balances:  INITIAL_BALANCES,
      periods:   INITIAL_PERIODS,
      inventoryArchive: [],  // أرشيف جردات المخزن
      departments:      [],  // أقسام الصرف
      deptTransfers:    [],  // تحويلات بين الأقسام

      // ── Inbound ──────────────────────────────────────────
      setInbound: (v) =>
        typeof v === 'function'
          ? set(s => ({ inbound: asArr(v(asArr(s.inbound))) }))
          : set({ inbound: asArr(v) }),
      addInbound:    (r)      => set(s => ({ inbound: [...asArr(s.inbound), r] })),
      updateInbound: (id, u)  => set(s => ({ inbound: asArr(s.inbound).map(r => r.id === id ? { ...r, ...u } : r) })),
      deleteInbound: (id)     => set(s => ({ inbound: asArr(s.inbound).filter(r => r.id !== id) })),

      // ── Outbound ─────────────────────────────────────────
      setOutbound: (v) =>
        typeof v === 'function'
          ? set(s => ({ outbound: asArr(v(asArr(s.outbound))) }))
          : set({ outbound: asArr(v) }),
      addOutbound:    (r)      => set(s => ({ outbound: [...asArr(s.outbound), r] })),
      updateOutbound: (id, u)  => set(s => ({ outbound: asArr(s.outbound).map(r => r.id === id ? { ...r, ...u } : r) })),
      deleteOutbound: (id)     => set(s => ({ outbound: asArr(s.outbound).filter(r => r.id !== id) })),

      // ── Inventory ────────────────────────────────────────
      setInventory: (v) =>
        typeof v === 'function'
          ? set(s => ({ inventory: asArr(v(asArr(s.inventory))) }))
          : set({ inventory: asArr(v) }),

      // ── Balances ─────────────────────────────────────────
      setBalances: (v) =>
        typeof v === 'function'
          ? set(s => ({ balances: v(asObj(s.balances)) }))
          : set({ balances: asObj(v) }),
      updateBranchBalances: (bId, rows) => set(s => ({
        balances: { ...asObj(s.balances), [bId]: asArr(rows) },
      })),

      // ── Periods ──────────────────────────────────────────
      setPeriods: (v) =>
        typeof v === 'function'
          ? set(s => ({ periods: asArr(v(asArr(s.periods))) }))
          : set({ periods: asArr(v) }),
      addPeriod:    (p)      => set(s => ({ periods: [...asArr(s.periods), p] })),
      updatePeriod: (key, u) => set(s => ({
        periods: asArr(s.periods).map(p => p.monthKey === key ? { ...p, ...u } : p),
      })),

      // ── أرشيف الجرد ─────────────────────────────────────────────
      addInventoryRecord:    (r) => set(s => ({ inventoryArchive: [...asArr(s.inventoryArchive), r] })),
      updateInventoryRecord: (id, u) => set(s => ({
        inventoryArchive: asArr(s.inventoryArchive).map(r => r.id === id ? { ...r, ...u } : r),
      })),
      removeInventoryRecord: (id) => set(s => ({
        inventoryArchive: asArr(s.inventoryArchive).filter(r => r.id !== id),
      })),
      setInventoryArchive:   (v) => set({ inventoryArchive: asArr(v) }),

      // ── أقسام الصرف (Departments) ───────────────────────────────
      addDepartment:    (d) => set(s => ({ departments: [...asArr(s.departments), d] })),

      // ── تحويلات الأقسام ──────────────────────────────────────────
      setDeptTransfers: (v) =>
        typeof v === 'function'
          ? set(s => ({ deptTransfers: asArr(v(asArr(s.deptTransfers))) }))
          : set({ deptTransfers: asArr(v) }),
      updateDepartment: (id, u) => set(s => ({
        departments: asArr(s.departments).map(d => d.id === id ? { ...d, ...u } : d),
      })),
      removeDepartment: (id) => set(s => ({
        departments: asArr(s.departments).filter(d => d.id !== id),
      })),


      // ── NEW: getStockByBranch ─────────────────────────────────────
      // رصيد صنف واحد في كل فرع من قائمة الفروع
      getStockByBranch: (itemId, branches) => {
        const s = get();
        const result = {};
        (branches || []).forEach(b => {
          let openQty = 0;
          const bData = (s.balances || {})[b.id];
          const rows  = Array.isArray(bData) ? bData
            : Array.isArray(bData?.rows)     ? bData.rows : [];
          const row = rows.find(r => r?.itemId === itemId);
          if (row) openQty += safeNum(row.openQty);

          const inQty  = asArr(s.inbound)
            .filter(r => r.itemId === itemId && r.branchId === b.id)
            .reduce((acc, r) => acc + safeNum(r.qty), 0);
          const outQty = asArr(s.outbound)
            .filter(r => r.itemId === itemId && r.branchId === b.id)
            .reduce((acc, r) => acc + safeNum(r.qty), 0);
          result[b.id] = openQty + inQty - outQty;
        });
        return result;
      },

      // ── NEW: computeInventory ─────────────────────────────────────
      // Snapshot كامل للمخزون: qty + value لكل صنف
      // يستثني الأصناف ذات الرصيد الصفري
      computeInventory: (items, branchId = null) => {
        const s = get();
        return (items || []).map(item => {
          let openQty = 0;
          Object.entries(s.balances || {}).forEach(([bId, brData]) => {
            if (branchId && bId !== branchId) return;
            const rows = Array.isArray(brData) ? brData
              : Array.isArray(brData?.rows)    ? brData.rows : [];
            const row = rows.find(r => r?.itemId === item.id);
            if (row) openQty += safeNum(row.openQty);
          });
          const inQty  = asArr(s.inbound)
            .filter(r => r.itemId === item.id && (!branchId || r.branchId === branchId))
            .reduce((acc, r) => acc + safeNum(r.qty), 0);
          const outQty = asArr(s.outbound)
            .filter(r => r.itemId === item.id && (!branchId || r.branchId === branchId))
            .reduce((acc, r) => acc + safeNum(r.qty), 0);
          const qty   = openQty + inQty - outQty;
          const value = qty * safeNum(item.cost);
          return { itemId: item.id, name: item.name, uom: item.uom, qty, cost: item.cost, value };
        }).filter(r => r.qty !== 0);
      },

      // ── NEW: getTotalInboundValue ─────────────────────────────────
      // إجمالي قيمة الوارد لفرع (أو الكل)
      getTotalInboundValue: (branchId) =>
        asArr(get().inbound)
          .filter(r => !branchId || r.branchId === branchId)
          .reduce((acc, r) => acc + safeNum(r.qty) * safeNum(r.unitCost), 0),

      // ── NEW: getInboundBySupplier ─────────────────────────────────
      // كل الوارد من مورد معين
      getInboundBySupplier: (supplierId) =>
        asArr(get().inbound).filter(r => r.supplierId === supplierId),

      // ── NEW: adjustStock ──────────────────────────────────────────
      // تسوية مخزنية يدوية:
      //   qty > 0 → يُضاف للوارد (inbound)
      //   qty < 0 → يُضاف للصادر (outbound)
      adjustStock: ({ itemId, branchId, qty, unitCost, reason, userId, date }) => {
        const absQty = Math.abs(safeNum(qty));
        if (absQty === 0) return;
        const record = {
          id:           `ADJ-${Date.now()}-${Math.random().toString(36).slice(2,5)}`,
          itemId,
          branchId,
          qty:          absQty,
          unitCost:     safeNum(unitCost),
          total:        absQty * safeNum(unitCost),
          date:         date || new Date().toISOString().split('T')[0],
          notes:        reason || 'تسوية مخزنية',
          adjustedBy:   userId || 'system',
          isAdjustment: true,
        };
        if (safeNum(qty) >= 0) {
          set(s => ({ inbound: [...asArr(s.inbound), record] }));
        } else {
          set(s => ({ outbound: [...asArr(s.outbound), record] }));
        }
      },
      // ── Selector — warehouse-aware ────────────────────────────
      // warehouseId: null = sum across ALL warehouses (legacy behavior)
      getItemStock: (itemId, warehouseId = null) => {
        const { inbound, outbound, balances } = get();
        let openQty = 0;
        Object.values(asObj(balances)).forEach(brData => {
          const rows = Array.isArray(brData) ? brData
            : Array.isArray(brData?.rows)   ? brData.rows : [];
          rows.forEach(r => {
            if (r?.itemId !== itemId) return;
            if (warehouseId) {
              // Filter by warehouseId (or treat null/missing as MAIN)
              const rowWH = r.warehouseId || 'WH-MAIN';
              if (rowWH !== warehouseId) return;
            }
            openQty += safeNum(r.openQty || 0);
          });
        });
        const inFilter  = r => r.itemId === itemId &&
          (!warehouseId || (r.warehouseId || 'WH-MAIN') === warehouseId);
        const outFilter = r => r.itemId === itemId &&
          (!warehouseId || (r.warehouseId || 'WH-MAIN') === warehouseId);
        const inQty  = asArr(inbound).filter(inFilter).reduce((s, r) => s + safeNum(r.qty), 0);
        const outQty = asArr(outbound).filter(outFilter).reduce((s, r) => s + safeNum(r.qty), 0);
        return openQty + inQty - outQty;
      },
    }),
    (state) => ({
      inbound:   isPartitioned(state.inbound)  ? state.inbound  : asArr(state.inbound),
      outbound:  isPartitioned(state.outbound) ? state.outbound : asArr(state.outbound),
      inventory: asArr(state.inventory),
      balances:  asObj(state.balances),
      periods:   asArr(state.periods),
      inventoryArchive: asArr(state.inventoryArchive),
      departments:      asArr(state.departments),
      deptTransfers:    asArr(state.deptTransfers),
    }),
    PERSIST_VERSIONS.warehouse,
    (persistedState) => {
      migratePartitionedFields(persistedState, ['inbound','outbound']);
      return persistedState;
    }
  )
);
