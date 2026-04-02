/**
 * useInventoryStore.js — Professional Inventory Management
 * 3 separated accounting layers. NEVER mixes simulation with stock ledger.
 */
import { create }      from 'zustand';
import { withPersist } from './persistence';

const asArr = v => (Array.isArray(v) ? v : []);
const sn    = v => (isFinite(+v) ? +v : 0);

const genId = (prefix) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,4).toUpperCase()}`;

const MONTH_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو',
                  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

export function getMonthLabel(dateFrom) {
  if (!dateFrom) return '—';
  const d = new Date(dateFrom);
  return `${MONTH_AR[d.getMonth()]} ${d.getFullYear()}`;
}

export function isFullCalendarMonth(dateFrom, dateTo) {
  if (!dateFrom || !dateTo) return false;
  const from = new Date(dateFrom);
  const to   = new Date(dateTo);
  if (isNaN(from) || isNaN(to) || from.getDate() !== 1) return false;
  const last = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  return to.getFullYear()===from.getFullYear() && to.getMonth()===from.getMonth() && to.getDate()===last;
}

// ── Pure selectors (use in useMemo) ──────────────────────────────
export function selectSimulatedStock(ledgerQty, warehouseId, itemId, draftAdjs) {
  const adj = asArr(draftAdjs)
    .filter(a => a.warehouseId === warehouseId && a.itemId === itemId)
    .reduce((s, a) => s + sn(a.varianceQty), 0);
  return sn(ledgerQty) + adj;
}

export function selectInventoryRows(items, warehouseId, getLedgerQty, countItems, draftAdjs) {
  return asArr(items).map(item => {
    const systemQty = sn(getLedgerQty(item.id));
    const actualQty = countItems[item.id] !== undefined ? sn(countItems[item.id]) : null;
    const variance  = actualQty !== null ? actualQty - systemQty : null;
    const simQty    = selectSimulatedStock(systemQty, warehouseId, item.id, draftAdjs);
    return { itemId: item.id, itemName: item.name, uom: item.uom||'', cost: item.cost||0,
             systemQty, actualQty, variance, simQty };
  });
}

// ── Store ─────────────────────────────────────────────────────────
export const useInventoryStore = create(
  withPersist(
    'ocash-inventory-v2',
    (set, get) => ({

      inventoryCounts:  [],   // Layer 1: counting sessions
      draftAdjustments: [],   // Layer 2: simulation (never in ledger)
      inventoryArchive: [],   // Layer 3: finalized + archived

      // ── CRUD ────────────────────────────────────────────────────
      createInventoryCount: ({ warehouseId, dateFrom, dateTo }) => {
        if (!warehouseId || !dateFrom || !dateTo) throw new Error('warehouseId, dateFrom, dateTo required');
        const count = {
          id: genId('INV'), warehouseId, dateFrom, dateTo,
          status: 'draft', items: [],
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), finalizedAt: null,
        };
        set(s => ({ inventoryCounts: [...asArr(s.inventoryCounts), count] }));
        return count;
      },

      updateCountItems: (countId, items) =>
        set(s => ({
          inventoryCounts: asArr(s.inventoryCounts).map(c =>
            c.id !== countId ? c : { ...c, items, updatedAt: new Date().toISOString() }
          ),
        })),

      deleteInventoryCount: (countId) => {
        const c = get().inventoryCounts.find(x => x.id === countId);
        if (!c) throw new Error('Count not found');
        if (c.status === 'final') throw new Error('لا يمكن حذف جرد نهائي');
        set(s => ({
          inventoryCounts:  asArr(s.inventoryCounts).filter(x => x.id !== countId),
          draftAdjustments: asArr(s.draftAdjustments).filter(a => a.inventoryId !== countId),
        }));
      },

      // ── SIMULATION (Temp Posting) ───────────────────────────────
      // ⚠️  Does NOT touch stock ledger — simulation only
      postSimulation: (countId) => {
        const count = get().inventoryCounts.find(c => c.id === countId);
        if (!count)                   throw new Error('Count not found');
        if (count.status === 'final') throw new Error('الجرد معتمد نهائياً');

        const otherAdjs = asArr(get().draftAdjustments).filter(a => a.inventoryId !== countId);
        const newAdjs = (count.items || [])
          .filter(i => i.variance !== null && Math.abs(sn(i.variance)) > 0.0001)
          .map(i => ({
            id: genId('ADJ'), inventoryId: countId,
            itemId: i.itemId, warehouseId: count.warehouseId,
            varianceQty: sn(i.variance),
          }));

        set(s => ({
          draftAdjustments: [...otherAdjs, ...newAdjs],
          inventoryCounts:  asArr(s.inventoryCounts).map(c =>
            c.id !== countId ? c : { ...c, status: 'simulated', updatedAt: new Date().toISOString() }
          ),
        }));
        return { adjustmentsCreated: newAdjs.length };
      },

      revertSimulation: (countId) =>
        set(s => ({
          draftAdjustments: asArr(s.draftAdjustments).filter(a => a.inventoryId !== countId),
          inventoryCounts:  asArr(s.inventoryCounts).map(c =>
            c.id !== countId ? c : { ...c, status: 'draft', updatedAt: new Date().toISOString() }
          ),
        })),

      // ── FINAL POSTING ───────────────────────────────────────────
      validateFinalPost: (countId) => {
        const count = get().inventoryCounts.find(c => c.id === countId);
        if (!count) return { ok: false, reason: 'الجرد غير موجود' };
        if (count.status === 'final') return { ok: false, reason: 'الجرد مرحّل نهائياً بالفعل' };

        const hasItems = (count.items || []).some(i => i.actualQty !== null);
        if (!hasItems) return { ok: false, reason: 'لم يتم إدخال أي كميات فعلية' };

        if (!isFullCalendarMonth(count.dateFrom, count.dateTo)) {
          const label = getMonthLabel(count.dateFrom);
          const d     = new Date(count.dateFrom);
          const last  = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
          return {
            ok: false,
            reason: `الترحيل النهائي يتطلب شهراً كاملاً\nيجب أن تكون الفترة من 1 ${label} حتى ${last} ${label}\nالفترة المحددة: ${count.dateFrom} ← ${count.dateTo}`,
          };
        }
        return { ok: true };
      },

      /**
       * finalPost — commits inventory count.
       * Returns { ok, archiveRecord, ledgerDeltas } for caller to apply.
       * The caller MUST apply ledgerDeltas via commitInventoryClose().
       */
      finalPost: (countId, currentUser = 'system') => {
        const v = get().validateFinalPost(countId);
        if (!v.ok) return v;

        const count = get().inventoryCounts.find(c => c.id === countId);
        const now   = new Date().toISOString();
        const label = getMonthLabel(count.dateFrom);

        const ledgerDeltas = (count.items || [])
          .filter(i => i.variance !== null && Math.abs(sn(i.variance)) > 0.0001)
          .map(i => ({ itemId: i.itemId, warehouseId: count.warehouseId, delta: sn(i.variance) }));

        const shortItems = (count.items||[]).filter(i => sn(i.variance) < -0.0001);
        const surpItems  = (count.items||[]).filter(i => sn(i.variance) >  0.0001);

        const archiveRecord = {
          id:                  `ARCH-${countId}`,
          originalInventoryId: countId,
          warehouseId:         count.warehouseId,
          dateFrom:            count.dateFrom,
          dateTo:              count.dateTo,
          monthLabel:          label,
          snapshotData: {
            items: (count.items||[]).map(i => ({
              itemId: i.itemId, itemName: i.itemName||'', uom: i.uom||'',
              cost: sn(i.cost), systemQty: sn(i.systemQty),
              actualQty: sn(i.actualQty), variance: sn(i.variance),
            })),
            totals: {
              totalItems:          (count.items||[]).length,
              shortageCount:       shortItems.length,
              surplusCount:        surpItems.length,
              totalShortageValue:  shortItems.reduce((s,i) => s + Math.abs(sn(i.variance)) * sn(i.cost||0), 0),
              totalSurplusValue:   surpItems.reduce((s,i)  => s + sn(i.variance) * sn(i.cost||0), 0),
            },
          },
          finalizedAt: now,
          createdBy:   currentUser,
        };

        set(s => ({
          draftAdjustments: asArr(s.draftAdjustments).filter(a => a.inventoryId !== countId),
          inventoryCounts:  asArr(s.inventoryCounts).map(c =>
            c.id !== countId ? c : { ...c, status: 'final', finalizedAt: now, updatedAt: now }
          ),
          inventoryArchive: [...asArr(s.inventoryArchive), archiveRecord],
        }));

        return { ok: true, archiveRecord, ledgerDeltas };
      },

      // ── Getters ─────────────────────────────────────────────────
      getCountById:                (id) => get().inventoryCounts.find(c => c.id === id) || null,
      getCountsByWarehouse:        (wid) => asArr(get().inventoryCounts).filter(c => c.warehouseId === wid),
      getActiveCount:              (wid) => asArr(get().inventoryCounts).find(c => c.warehouseId === wid && c.status !== 'final') || null,
      getDraftAdjsForWarehouse:    (wid) => asArr(get().draftAdjustments).filter(a => a.warehouseId === wid),
      getArchiveByWarehouse:       (wid) => asArr(get().inventoryArchive).filter(r => r.warehouseId === wid).sort((a,b) => b.finalizedAt?.localeCompare(a.finalizedAt||'')||0),
    }),

    (state) => ({
      inventoryCounts:  asArr(state.inventoryCounts),
      draftAdjustments: asArr(state.draftAdjustments),
      inventoryArchive: asArr(state.inventoryArchive),
    }),
    1,
  )
);
