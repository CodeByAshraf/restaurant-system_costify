// src/stores/useManufacturingStore.js
// ══════════════════════════════════════════════════════════════════════════
//  Manufacturing Store — Costify POS
//  Batch Production Management — يدير دفعات التصنيع كاملاً
// ══════════════════════════════════════════════════════════════════════════

import { create }                from 'zustand';
import { withPersist }           from './persistence';

const asArr = v => Array.isArray(v) ? v : [];
const safeN = v => isFinite(+v) && +v >= 0 ? +v : 0;

// ── Batch Status Machine ──────────────────────────────────────────────────
export const BATCH_STATUS = {
  draft:      { label:'مسودة',         icon:'✏️',  color:'var(--text3)',   bg:'var(--surface2)'        },
  confirmed:  { label:'مؤكد — جارٍ',  icon:'⚙️',  color:'var(--blue)',    bg:'rgba(37,99,235,0.1)'   },
  completed:  { label:'مكتمل',         icon:'✅',  color:'var(--green)',   bg:'rgba(22,163,74,0.1)'   },
  reversed:   { label:'ملغي (عكسي)',   icon:'↩️',  color:'var(--orange)',  bg:'rgba(245,158,11,0.1)'  },
  cancelled:  { label:'ملغي',          icon:'🚫',  color:'var(--red)',     bg:'rgba(220,38,38,0.1)'   },
};

// ── Initial state ─────────────────────────────────────────────────────────
const INITIAL_STATE = {
  batches:        [],  // كل دفعات التصنيع
  batchCounter:   1,   // counter for auto IDs
};

export const useManufacturingStore = create(
  withPersist(
    'ocash-manufacturing',
    (set, get) => ({
      ...INITIAL_STATE,

      // ── Add new batch (draft) ──────────────────────────────────────────
      addBatch: (batch) => set(s => ({
        batches:      [...asArr(s.batches), batch],
        batchCounter: s.batchCounter + 1,
      })),

      // ── Update batch (any field) ───────────────────────────────────────
      updateBatch: (id, updates) => set(s => ({
        batches: asArr(s.batches).map(b => b.id === id ? { ...b, ...updates } : b),
      })),

      // ── Confirm batch — locks raw material deduction ───────────────────
      confirmBatch: (id, confirmedBy, timestamp) => set(s => ({
        batches: asArr(s.batches).map(b =>
          b.id === id ? {
            ...b,
            status:       'confirmed',
            confirmedBy,
            confirmedAt:  timestamp || new Date().toISOString(),
          } : b
        ),
      })),

      // ── Complete batch — record actual output ──────────────────────────
      completeBatch: (id, actualOutput, completedBy, timestamp) => set(s => ({
        batches: asArr(s.batches).map(b =>
          b.id === id ? {
            ...b,
            status:       'completed',
            actualOutput,
            completedBy,
            completedAt:  timestamp || new Date().toISOString(),
          } : b
        ),
      })),

      // ── Reverse batch (undo confirmed) ─────────────────────────────────
      reverseBatch: (id, reason, reversedBy) => set(s => ({
        batches: asArr(s.batches).map(b =>
          b.id === id ? {
            ...b,
            status:      'reversed',
            reversalReason: reason,
            reversedBy,
            reversedAt:  new Date().toISOString(),
          } : b
        ),
      })),

      // ── Cancel draft batch ─────────────────────────────────────────────
      cancelBatch: (id, reason) => set(s => ({
        batches: asArr(s.batches).map(b =>
          b.id === id && b.status === 'draft'
            ? { ...b, status:'cancelled', cancelReason: reason, cancelledAt: new Date().toISOString() }
            : b
        ),
      })),

      // ── Get next batch ID ──────────────────────────────────────────────
      nextBatchId: () => {
        const s = get();
        const pad = String(s.batchCounter).padStart(4, '0');
        return `MFG-${pad}`;
      },

      // ── Selectors ──────────────────────────────────────────────────────
      getBatch:    (id)    => asArr(get().batches).find(b => b.id === id),
      getActive:   ()      => asArr(get().batches).filter(b => !['cancelled','reversed'].includes(b.status)),
      getByStatus: (st)    => asArr(get().batches).filter(b => b.status === st),
    }),

    // partialize — only persist data, not functions
    state => ({
      batches:      state.batches,
      batchCounter: state.batchCounter,
    }),
    1  // version
  )
);
