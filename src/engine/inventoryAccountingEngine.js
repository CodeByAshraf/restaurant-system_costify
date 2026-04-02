/**
 * engine/inventoryAccountingEngine.js — Inventory Accounting Service
 * ══════════════════════════════════════════════════════════════════
 *
 * Pure service — zero React, zero Zustand, fully testable.
 *
 * DOUBLE-ENTRY MAPPING
 * ────────────────────
 * INVENTORY_RECEIVED (credit):
 *   DR  1310 المخزون                 ← asset increases
 *   CR  2110 دائنو الموردين (آجل)    ← liability increases
 *   CR  1110 الخزنة النقدية (كاش)   ← cash decreases
 *
 * INVENTORY_ISSUED (issue to production/consumption):
 *   DR  5110 تكلفة البضاعة المباعة   ← COGS increases
 *   CR  1310 المخزون                 ← asset decreases
 *
 * INVENTORY_TRANSFERRED:
 *   No financial entry (internal movement)
 *   Audit log only
 *
 * INVENTORY_ADJUSTED (positive variance):
 *   DR  1310 المخزون                 ← inventory gain
 *   CR  5410 مصروفات الهدر (reversed) / 3110 أرباح
 *
 * INVENTORY_ADJUSTED (negative variance):
 *   DR  5410 مصروفات الهدر           ← loss/shrinkage
 *   CR  1310 المخزون                 ← inventory decreases
 * ══════════════════════════════════════════════════════════════════
 */

import { INVENTORY_EVENTS } from './inventoryEvents.js';
import { ACCOUNTS, validateEntry } from '../modules/ledger/accountingEngine.js';

const safeN = v => isFinite(+v) && +v > 0 ? +v : 0;

// ── Additional accounts needed for inventory ──────────────────────
export const INVENTORY_ACCOUNTS = {
  ...ACCOUNTS,
  INVENTORY_GAIN: { code: '4130', name: 'أرباح مخزون (تسوية موجبة)', type: 'revenue',  normal: 'credit' },
  INVENTORY_LOSS: { code: '5420', name: 'خسائر مخزون (تسوية سالبة)', type: 'expense',  normal: 'debit'  },
};

// ── Journal Entry Status ──────────────────────────────────────────
export const JOURNAL_STATUS = Object.freeze({
  DRAFT:    'draft',    // generated, not yet committed to ledger
  POSTED:   'posted',   // committed — affects running balance
  REVERSED: 'reversed', // reversed by a REVERSAL entry
  VOID:     'void',     // manually voided (rare)
});

// ── Core Accounting Engine ────────────────────────────────────────

/**
 * InventoryAccountingEngine.generateEntry
 * Converts an InventoryEvent into a double-entry Journal Entry.
 *
 * @param {InventoryEventPayload} event
 * @returns {JournalEntry|null}  null for TRANSFERRED (no financial impact)
 */
export function generateJournalEntry(event) {
  const totalAmount = safeN(event.totalAmount);
  if (totalAmount === 0) return null;

  const baseEntry = {
    journalId:     `JNL-${event.type.slice(4,6)}-${event.transactionId}`,
    transactionId: event.transactionId,
    date:          event.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    eventType:     event.type,
    supplierId:    event.supplierId  || null,
    branchId:      event.branchId   || null,
    invoiceNo:     event.invoiceNo  || null,
    createdBy:     event.createdBy,
    createdAt:     new Date().toISOString(),
    status:        JOURNAL_STATUS.DRAFT,
    notes:         event.notes || '',
    items:         event.items,
    entries:       [],
  };

  switch (event.type) {

    // ── INVENTORY_RECEIVED ────────────────────────────────────────
    case INVENTORY_EVENTS.RECEIVED: {
      const isCash   = event.paymentType === 'cash';
      const isCredit = !isCash;
      const creditAccount = isCredit
        ? INVENTORY_ACCOUNTS.SUPPLIER_PAYABLE
        : INVENTORY_ACCOUNTS.CASH_VAULT;

      baseEntry.description = isCash
        ? `استلام بضاعة نقدي — ${event.invoiceNo || event.transactionId}`
        : `استلام بضاعة آجل — ${event.invoiceNo || event.transactionId}`;

      baseEntry.entries = [
        {
          accountId:   INVENTORY_ACCOUNTS.INVENTORY.code,
          accountName: INVENTORY_ACCOUNTS.INVENTORY.name,
          debit:       totalAmount,
          credit:      0,
          note:        `مخزون مستلم — ${event.items.length} صنف`,
        },
        {
          accountId:   creditAccount.code,
          accountName: creditAccount.name,
          debit:       0,
          credit:      totalAmount,
          note:        isCash ? 'دفع نقدي فوري' : `دين للمورد — ${event.supplierId || ''}`,
        },
      ];
      break;
    }

    // ── INVENTORY_ISSUED ──────────────────────────────────────────
    case INVENTORY_EVENTS.ISSUED: {
      baseEntry.description = `صرف بضاعة — ${event.transactionId}`;

      baseEntry.entries = [
        {
          accountId:   INVENTORY_ACCOUNTS.COGS.code,
          accountName: INVENTORY_ACCOUNTS.COGS.name,
          debit:       totalAmount,
          credit:      0,
          note:        'تكلفة بضاعة مصروفة',
        },
        {
          accountId:   INVENTORY_ACCOUNTS.INVENTORY.code,
          accountName: INVENTORY_ACCOUNTS.INVENTORY.name,
          debit:       0,
          credit:      totalAmount,
          note:        'خروج مخزون',
        },
      ];
      break;
    }

    // ── INVENTORY_TRANSFERRED — no financial entry ────────────────
    case INVENTORY_EVENTS.TRANSFERRED: {
      // Internal warehouse transfer — no P&L impact, no cash movement
      // Return a memo-only entry (no debit/credit)
      return {
        ...baseEntry,
        journalId:   `JNL-MEM-${event.transactionId}`,
        description: `تحويل داخلي — ${event.sourceWarehouseId} ← ${event.destinationWarehouseId}`,
        entries:     [],
        isMemo:      true,  // signals: no financial impact
        status:      JOURNAL_STATUS.POSTED,  // auto-post memos
      };
    }

    // ── INVENTORY_ADJUSTED ────────────────────────────────────────
    case INVENTORY_EVENTS.ADJUSTED: {
      // Positive adjustment (surplus) → gain
      // Negative adjustment (shortage) → loss
      // Each item may have different sign, so process per-item
      let totalGain = 0, totalLoss = 0;
      event.items.forEach(item => {
        const value = item.quantity * item.cost;
        if (value > 0) totalGain += value;
        else           totalLoss += Math.abs(value);
      });

      baseEntry.description = `تسوية مخزون — ${event.transactionId}`;
      baseEntry.entries = [];

      if (totalGain > 0) {
        baseEntry.entries.push(
          { accountId: INVENTORY_ACCOUNTS.INVENTORY.code,    accountName: INVENTORY_ACCOUNTS.INVENTORY.name,    debit: totalGain, credit: 0,         note: 'زيادة مخزون (تسوية موجبة)' },
          { accountId: INVENTORY_ACCOUNTS.INVENTORY_GAIN.code, accountName: INVENTORY_ACCOUNTS.INVENTORY_GAIN.name, debit: 0,         credit: totalGain, note: 'إيراد تسوية مخزون' }
        );
      }
      if (totalLoss > 0) {
        baseEntry.entries.push(
          { accountId: INVENTORY_ACCOUNTS.INVENTORY_LOSS.code, accountName: INVENTORY_ACCOUNTS.INVENTORY_LOSS.name, debit: totalLoss, credit: 0,         note: 'خسارة مخزون (تسوية سالبة)' },
          { accountId: INVENTORY_ACCOUNTS.INVENTORY.code,      accountName: INVENTORY_ACCOUNTS.INVENTORY.name,      debit: 0,         credit: totalLoss, note: 'نقص مخزون' }
        );
      }
      break;
    }

    default:
      console.warn(`[InventoryAccountingEngine] Unknown event type: ${event.type}`);
      return null;
  }

  // ── Validate balance ──────────────────────────────────────────
  const totalDr = baseEntry.entries.reduce((s, e) => s + (e.debit  || 0), 0);
  const totalCr = baseEntry.entries.reduce((s, e) => s + (e.credit || 0), 0);
  baseEntry._balanced = Math.abs(totalDr - totalCr) < 0.01;
  baseEntry._totalDr  = totalDr;
  baseEntry._totalCr  = totalCr;

  if (!baseEntry._balanced && !baseEntry.isMemo) {
    console.error(
      `[InventoryAccountingEngine] UNBALANCED entry for ${event.transactionId}: ` +
      `DR=${totalDr} CR=${totalCr}`
    );
  }

  return baseEntry;
}

/**
 * generateReverseEntry
 * Creates a reversal journal entry for a previously posted entry.
 *
 * @param {JournalEntry} original
 * @param {string} reason
 * @returns {JournalEntry}
 */
export function generateReverseEntry(original, reason = 'تصحيح') {
  return {
    journalId:     `JNL-REV-${original.transactionId}-${Date.now()}`,
    transactionId: `REV-${original.transactionId}`,
    date:          new Date().toISOString().slice(0, 10),
    eventType:     `REVERSAL_${original.eventType}`,
    description:   `↩ عكس: ${original.description} — ${reason}`,
    branchId:      original.branchId,
    supplierId:    original.supplierId,
    createdBy:     original.createdBy,
    createdAt:     new Date().toISOString(),
    status:        JOURNAL_STATUS.DRAFT,
    originalJournalId: original.journalId,
    reason,
    entries:       original.entries.map(e => ({
      accountId:   e.accountId,
      accountName: e.accountName,
      debit:       e.credit,    // swap debit ↔ credit
      credit:      e.debit,
      note:        `عكس: ${e.note}`,
    })),
    _balanced: original._balanced,
    _totalDr:  original._totalCr,
    _totalCr:  original._totalDr,
  };
}

/**
 * buildInventoryValuationReport
 * Computes current stock value from all RECEIVED and ISSUED events.
 * Uses WAC (Weighted Average Cost) method.
 *
 * @param {JournalEntry[]} journalEntries
 * @returns {{ items: Array, totalValue: number }}
 */
export function buildInventoryValuationReport(journalEntries) {
  const itemMap = {};

  journalEntries
    .filter(je => je.status === JOURNAL_STATUS.POSTED && !je.isMemo)
    .forEach(je => {
      if (!je.items) return;
      je.items.forEach(item => {
        if (!itemMap[item.itemId]) {
          itemMap[item.itemId] = {
            itemId:   item.itemId,
            itemName: item.itemName || item.itemId,
            totalQty: 0,
            totalCost: 0,
          };
        }
        const rec = itemMap[item.itemId];
        if (je.eventType === INVENTORY_EVENTS.RECEIVED) {
          rec.totalQty  += item.quantity;
          rec.totalCost += item.quantity * item.cost;
        } else if (je.eventType === INVENTORY_EVENTS.ISSUED) {
          rec.totalQty  -= item.quantity;
          // COGS at WAC
          const wac = rec.totalQty > 0 ? rec.totalCost / (rec.totalQty + item.quantity) : item.cost;
          rec.totalCost -= item.quantity * wac;
        } else if (je.eventType === INVENTORY_EVENTS.ADJUSTED) {
          rec.totalQty  += item.quantity;
          rec.totalCost += item.quantity * item.cost;
        }
      });
    });

  const items = Object.values(itemMap).map(rec => ({
    ...rec,
    avgCost:     rec.totalQty > 0 ? rec.totalCost / rec.totalQty : 0,
    stockValue:  Math.max(0, rec.totalCost),
  }));

  const totalValue = items.reduce((s, i) => s + i.stockValue, 0);
  return { items, totalValue };
}

/**
 * buildStockMovementReport
 * Lists all movements for a specific item.
 *
 * @param {JournalEntry[]} journalEntries
 * @param {string} itemId
 * @returns {{ rows: Array, totalIn: number, totalOut: number, netQty: number }}
 */
export function buildStockMovementReport(journalEntries, itemId) {
  const rows = [];
  let totalIn = 0, totalOut = 0;

  journalEntries
    .filter(je => je.status === JOURNAL_STATUS.POSTED)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .forEach(je => {
      const itemLine = (je.items || []).find(i => i.itemId === itemId);
      if (!itemLine) return;

      const isIn = [INVENTORY_EVENTS.RECEIVED].includes(je.eventType) ||
                   (je.eventType === INVENTORY_EVENTS.ADJUSTED && itemLine.quantity > 0);
      const isOut = je.eventType === INVENTORY_EVENTS.ISSUED ||
                    (je.eventType === INVENTORY_EVENTS.ADJUSTED && itemLine.quantity < 0);
      const isTransfer = je.eventType === INVENTORY_EVENTS.TRANSFERRED;

      const qty    = Math.abs(itemLine.quantity);
      const amount = qty * itemLine.cost;

      if (isIn)       totalIn  += qty;
      else if (isOut) totalOut += qty;

      rows.push({
        date:        je.date,
        journalId:   je.journalId,
        description: je.description,
        eventType:   je.eventType,
        qtyIn:       isIn  ? qty : (isTransfer && je.destinationWarehouseId ? qty : 0),
        qtyOut:      isOut ? qty : (isTransfer && je.sourceWarehouseId      ? qty : 0),
        cost:        itemLine.cost,
        amount,
        status:      je.status,
      });
    });

  return {
    rows,
    totalIn,
    totalOut,
    netQty: totalIn - totalOut,
  };
}
