/**
 * stores/useJournalStore.js — Journal Entry Store
 * ══════════════════════════════════════════════════════════════════
 * Persists all inventory journal entries.
 * Provides draft/post/reverse/void lifecycle.
 *
 * STRUCTURE:
 *   journalEntries: JournalEntry[]   — all entries (draft + posted)
 *   _lock: boolean                   — prevents concurrent writes
 *
 * KEY: 'ocash-journal'
 * ══════════════════════════════════════════════════════════════════
 */

import { create } from 'zustand';
import { withPersist } from './persistence.js';
import { JOURNAL_STATUS } from '../engine/inventoryAccountingEngine.js';

const asArr = v => Array.isArray(v) ? v : [];

export const useJournalStore = create(
  withPersist(
    'ocash-journal',
    (set, get) => ({
      journalEntries: [],

      // ── Add a new draft entry ─────────────────────────────────
      addJournalEntry: (entry) => set(s => {
        // Idempotency: skip if journalId already exists
        if (asArr(s.journalEntries).some(e => e.journalId === entry.journalId)) {
          console.warn(`[JournalStore] Duplicate journalId: ${entry.journalId} — skipped`);
          return s;
        }
        return { journalEntries: [...asArr(s.journalEntries), entry] };
      }),

      // ── Post a draft entry → affects ledger ──────────────────
      postJournalEntry: (journalId) => set(s => ({
        journalEntries: asArr(s.journalEntries).map(e =>
          e.journalId === journalId && e.status === JOURNAL_STATUS.DRAFT
            ? { ...e, status: JOURNAL_STATUS.POSTED, postedAt: new Date().toISOString() }
            : e
        ),
      })),

      // ── Post all pending drafts ───────────────────────────────
      postAllDrafts: () => set(s => ({
        journalEntries: asArr(s.journalEntries).map(e =>
          e.status === JOURNAL_STATUS.DRAFT
            ? { ...e, status: JOURNAL_STATUS.POSTED, postedAt: new Date().toISOString() }
            : e
        ),
      })),

      // ── Mark an entry as reversed ─────────────────────────────
      markReversed: (journalId) => set(s => ({
        journalEntries: asArr(s.journalEntries).map(e =>
          e.journalId === journalId
            ? { ...e, status: JOURNAL_STATUS.REVERSED, reversedAt: new Date().toISOString() }
            : e
        ),
      })),

      // ── Void an entry (rare — audit trail kept) ───────────────
      voidEntry: (journalId, reason) => set(s => ({
        journalEntries: asArr(s.journalEntries).map(e =>
          e.journalId === journalId
            ? { ...e, status: JOURNAL_STATUS.VOID, voidReason: reason, voidedAt: new Date().toISOString() }
            : e
        ),
      })),

      // ── Selectors ─────────────────────────────────────────────

      /** All posted entries — what affects the ledger */
      getPostedEntries: () =>
        asArr(get().journalEntries).filter(e => e.status === JOURNAL_STATUS.POSTED),

      /** All draft entries — awaiting posting */
      getDraftEntries: () =>
        asArr(get().journalEntries).filter(e => e.status === JOURNAL_STATUS.DRAFT),

      /** Entries for a specific transaction */
      getByTransactionId: (transactionId) =>
        asArr(get().journalEntries).filter(e => e.transactionId === transactionId),

      /** Entries for a date range */
      getByDateRange: (dateFrom, dateTo) =>
        asArr(get().journalEntries).filter(e =>
          (!dateFrom || e.date >= dateFrom) && (!dateTo || e.date <= dateTo)
        ),

      /** Entries by event type */
      getByEventType: (eventType) =>
        asArr(get().journalEntries).filter(e => e.eventType === eventType),
    }),

    // ── Partialize — what to persist ─────────────────────────────
    (state) => ({
      journalEntries: asArr(state.journalEntries),
    }),

    1  // version
  )
);
