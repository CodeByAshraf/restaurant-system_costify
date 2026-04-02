/**
 * useStockStore.js — Multi-Warehouse Stock Management
 * ══════════════════════════════════════════════════════════════════
 *
 * WHAT THIS ADDS:
 * The system previously had a single implicit warehouse.
 * This store introduces named warehouse entities and a
 * warehouseId field on all stock movements.
 *
 * BACKWARD COMPATIBILITY:
 * All existing inbound/outbound/balance records without a
 * warehouseId are treated as belonging to WAREHOUSE_MAIN_ID.
 * The migration is automatic and non-destructive.
 *
 * ARCHITECTURE:
 *   useWarehouseStore  — stock movements (inbound, outbound, balances)
 *   useStockStore      — warehouse entity definitions + stock levels
 *
 * WAREHOUSE TYPES:
 *   'main'  — central warehouse (المخزن الرئيسي)
 *   'sub'   — satellite warehouse (مخزن فرعي / نقطة بيع)
 *   'cold'  — cold storage (مخزن تبريد)
 *   'dry'   — dry goods (مخزن جاف)
 * ══════════════════════════════════════════════════════════════════
 */

import { create } from 'zustand';
import { withPersist, PERSIST_VERSIONS } from './persistence';

// ── Default warehouse ID (used for all legacy data) ───────────────
export const WAREHOUSE_MAIN_ID = 'WH-MAIN';

// ── Default warehouse object ──────────────────────────────────────
export const WAREHOUSE_MAIN = {
  id:       WAREHOUSE_MAIN_ID,
  name:     'المخزن الرئيسي',
  type:     'main',
  branchId: null,   // not tied to one branch
  notes:    'المخزن الافتراضي — جميع البيانات القديمة مرتبطة به',
  isDefault: true,
  createdAt: '2024-01-01T00:00:00.000Z',
};

// ── Safe helpers ──────────────────────────────────────────────────
const asArr = v => (Array.isArray(v) ? v : []);
const asObj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
const sn    = v => (isFinite(+v) ? +v : 0);

// ── ID generator ──────────────────────────────────────────────────
const genWHId = () =>
  `WH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

// ── Warehouse type labels ─────────────────────────────────────────
export const WAREHOUSE_TYPES = [
  { value: 'main',  label: 'رئيسي',    icon: '🏭' },
  { value: 'sub',   label: 'فرعي',     icon: '🏪' },
  { value: 'cold',  label: 'تبريد',    icon: '❄️' },
  { value: 'dry',   label: 'جاف',      icon: '📦' },
  { value: 'other', label: 'أخرى',     icon: '🗄️' },
];

// ── Stock level computation (pure — no store dep) ─────────────────
/**
 * computeWarehouseStock
 * Calculate current stock level for one item in one warehouse.
 *
 * @param {string} warehouseId
 * @param {string} itemId
 * @param {Array}  inbound    — all inbound records
 * @param {Array}  outbound   — all outbound records
 * @param {Object} balances   — opening balances { branchId: [...rows] }
 * @returns {number} current stock qty
 */
export function computeWarehouseStock(warehouseId, itemId, inbound, outbound, balances) {
  const wid = warehouseId || WAREHOUSE_MAIN_ID;

  // Opening balance — stored under branchId or warehouseId key
  let openQty = 0;
  const bal = asObj(balances);
  Object.values(bal).forEach(brData => {
    const rows = Array.isArray(brData) ? brData
      : Array.isArray(brData?.rows)   ? brData.rows : [];
    rows.forEach(r => {
      if (r?.itemId === itemId) {
        // Match by warehouseId if present, else treat as MAIN
        const rowWH = r.warehouseId || WAREHOUSE_MAIN_ID;
        if (rowWH === wid) openQty += sn(r.openQty);
      }
    });
  });

  // Inbound
  const inQty = asArr(inbound)
    .filter(r => r.itemId === itemId && (r.warehouseId || WAREHOUSE_MAIN_ID) === wid)
    .reduce((s, r) => s + sn(r.qty), 0);

  // Outbound (only committed)
  const outQty = asArr(outbound)
    .filter(r => r.itemId === itemId && (r.warehouseId || WAREHOUSE_MAIN_ID) === wid)
    .reduce((s, r) => s + sn(r.qty), 0);

  return openQty + inQty - outQty;
}

/**
 * computeAllWarehouseStocks
 * Snapshot of all items across all warehouses.
 * Returns: { [warehouseId]: { [itemId]: qty } }
 */
export function computeAllWarehouseStocks(warehouses, items, inbound, outbound, balances) {
  const result = {};
  asArr(warehouses).forEach(wh => {
    result[wh.id] = {};
    asArr(items).forEach(item => {
      const qty = computeWarehouseStock(wh.id, item.id, inbound, outbound, balances);
      if (qty !== 0) result[wh.id][item.id] = qty;
    });
  });
  return result;
}

// ── Store ─────────────────────────────────────────────────────────
export const useStockStore = create(
  withPersist(
    'ocash-stock',
    (set, get) => ({
      // Warehouse definitions
      warehouses: [WAREHOUSE_MAIN],

      // Inter-warehouse transfers (different from branch transfers)
      warehouseTransfers: [],

      // ── Warehouse CRUD ──────────────────────────────────────────

      addWarehouse: (data) => {
        const wh = {
          id:        genWHId(),
          name:      (data.name || '').trim(),
          type:      data.type      || 'sub',
          branchId:  data.branchId  || null,
          notes:     data.notes     || '',
          isDefault: false,
          createdAt: new Date().toISOString(),
        };
        if (!wh.name) throw new Error('اسم المخزن مطلوب');
        set(s => ({ warehouses: [...asArr(s.warehouses), wh] }));
        return wh;
      },

      updateWarehouse: (id, updates) => set(s => ({
        warehouses: asArr(s.warehouses).map(wh =>
          wh.id === id
            ? { ...wh, ...updates, id, isDefault: wh.isDefault } // protect id & isDefault
            : wh
        ),
      })),

      deleteWarehouse: (id) => {
        const { warehouses } = get();
        const wh = warehouses.find(w => w.id === id);
        if (!wh) throw new Error('المخزن غير موجود');
        if (wh.isDefault) throw new Error('لا يمكن حذف المخزن الافتراضي');
        set(s => ({ warehouses: asArr(s.warehouses).filter(w => w.id !== id) }));
      },

      getWarehouse: (id) => {
        return get().warehouses.find(w => w.id === id) || null;
      },

      // ── Warehouse Transfers ─────────────────────────────────────
      // Cross-warehouse movement records (managed by commitWarehouseTransfer)

      addWarehouseTransfer: (transfer) => set(s => ({
        warehouseTransfers: [...asArr(s.warehouseTransfers), transfer],
      })),

      setWarehouseTransfers: (v) => set(s => ({
        warehouseTransfers: typeof v === 'function'
          ? asArr(v(asArr(s.warehouseTransfers)))
          : asArr(v),
      })),

      // ── Computed getters ────────────────────────────────────────

      getWarehouseStock: (warehouseId, itemId) => {
        // Delegates to pure function — needs store context injected externally
        // UI should use computeWarehouseStock() directly with store data
        return computeWarehouseStock(
          warehouseId, itemId,
          [], [], {} // caller must provide data
        );
      },
    }),
    (state) => ({
      warehouses:          asArr(state.warehouses),
      warehouseTransfers:  asArr(state.warehouseTransfers),
    }),
    1, // version — increment if shape changes
  )
);
