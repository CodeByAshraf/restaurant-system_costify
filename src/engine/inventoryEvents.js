/**
 * engine/inventoryEvents.js — Inventory Event Bus
 * ══════════════════════════════════════════════════════════════════
 *
 * EVENT-DRIVEN ARCHITECTURE FOR INVENTORY
 * ────────────────────────────────────────
 * Every inventory mutation fires an Event instead of calling
 * stores directly. The Event Bus routes it to:
 *   1. Inventory Update   (useWarehouseStore)
 *   2. Accounting Engine  (generates journal entries)
 *   3. Audit Logger       (immutable trail)
 *
 * WHY THIS LAYER EXISTS
 * ─────────────────────
 * Before: commitGRN → directly updates 3 stores → accounting is an
 *         afterthought bolted onto the ledger module
 *
 * After:  UI → emit(INVENTORY_RECEIVED, payload)
 *              → WAL-protected transaction
 *              → Accounting entry generated automatically
 *              → Audit log appended
 *              → All consumers guaranteed atomic delivery
 *
 * CONTRACTS
 * ─────────
 * • Events are immutable once emitted — no mutation after dispatch
 * • Each event has a unique transactionId
 * • Accounting entries are generated synchronously (no async gaps)
 * • The bus is synchronous — same-tick delivery (localStorage safe)
 * • Consumers must be registered before any emit()
 *
 * PURE JS — zero React, zero Zustand, fully testable in Node
 * ══════════════════════════════════════════════════════════════════
 */

// ── Event Types ───────────────────────────────────────────────────
export const INVENTORY_EVENTS = Object.freeze({
  RECEIVED:    'INVENTORY_RECEIVED',    // استلام بضاعة (وارد)
  ISSUED:      'INVENTORY_ISSUED',      // صرف بضاعة (منصرف)
  TRANSFERRED: 'INVENTORY_TRANSFERRED', // تحويل بين مخازن
  ADJUSTED:    'INVENTORY_ADJUSTED',    // تسوية / جرد
});

// ── Payload Schema ────────────────────────────────────────────────
/**
 * Standard inventory event payload.
 * All fields are required unless marked optional.
 *
 * @typedef {Object} InventoryEventPayload
 * @property {string}   transactionId         unique operation ID
 * @property {string}   type                  INVENTORY_EVENTS.*
 * @property {Array}    items                 [{ itemId, itemName, quantity, cost, warehouseId }]
 * @property {string}   [sourceWarehouseId]   for TRANSFERRED
 * @property {string}   [destinationWarehouseId] for TRANSFERRED
 * @property {string}   [supplierId]          for RECEIVED
 * @property {'cash'|'credit'} [paymentType]  for RECEIVED
 * @property {number}   totalAmount
 * @property {string}   createdBy
 * @property {string}   createdAt             ISO datetime
 * @property {string}   [branchId]
 * @property {string}   [invoiceNo]
 * @property {string}   [notes]
 */

// ── Validation ────────────────────────────────────────────────────

/**
 * validateInventoryPayload
 * Checks payload is structurally correct before any mutation.
 * Returns { ok, errors[] }
 */
export function validateInventoryPayload(payload) {
  const errors = [];

  if (!payload)                                  errors.push('payload is required');
  if (!payload?.transactionId?.trim())           errors.push('transactionId is required');
  if (!Object.values(INVENTORY_EVENTS).includes(payload?.type))
    errors.push(`type must be one of: ${Object.values(INVENTORY_EVENTS).join(', ')}`);
  if (!Array.isArray(payload?.items) || payload.items.length === 0)
    errors.push('items array must have at least one entry');

  (payload?.items || []).forEach((item, i) => {
    if (!item.itemId)               errors.push(`items[${i}].itemId is required`);
    // ADJUSTED allows negative quantity (shortage), others must be > 0
    const allowNeg = payload?.type === INVENTORY_EVENTS.ADJUSTED;
    if (!allowNeg && !(item.quantity > 0)) errors.push(`items[${i}].quantity must be > 0`);
    if (allowNeg && item.quantity === 0)   errors.push(`items[${i}].quantity must be != 0`);
    if (item.cost === undefined || item.cost < 0)
      errors.push(`items[${i}].cost must be >= 0`);
  });

  if (!payload?.createdBy?.trim()) errors.push('createdBy is required');
  if (!payload?.createdAt)         errors.push('createdAt is required');

  // TRANSFERRED requires both warehouse IDs
  if (payload?.type === INVENTORY_EVENTS.TRANSFERRED) {
    if (!payload.sourceWarehouseId)      errors.push('sourceWarehouseId required for TRANSFERRED');
    if (!payload.destinationWarehouseId) errors.push('destinationWarehouseId required for TRANSFERRED');
    if (payload.sourceWarehouseId === payload.destinationWarehouseId)
      errors.push('sourceWarehouseId must differ from destinationWarehouseId');
  }

  return { ok: errors.length === 0, errors };
}

// ── Event Factory ─────────────────────────────────────────────────

/**
 * createInventoryEvent
 * Builds a validated, immutable event payload.
 * Throws if validation fails.
 *
 * @param {Partial<InventoryEventPayload>} params
 * @returns {InventoryEventPayload}
 */
export function createInventoryEvent(params) {
  const payload = {
    transactionId:           params.transactionId || `INV-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
    type:                    params.type,
    items:                   (params.items || []).map(item => ({
      itemId:      item.itemId,
      itemName:    item.itemName || item.itemId,
      quantity:    +item.quantity,
      cost:        +item.cost,
      warehouseId: item.warehouseId || params.destinationWarehouseId || params.sourceWarehouseId || 'WH-MAIN',
    })),
    sourceWarehouseId:       params.sourceWarehouseId      || null,
    destinationWarehouseId:  params.destinationWarehouseId || null,
    supplierId:              params.supplierId  || null,
    paymentType:             params.paymentType || null,
    totalAmount:             params.totalAmount != null
      ? +params.totalAmount
      : (params.items || []).reduce((s, i) => s + (+i.quantity * +i.cost), 0),
    createdBy:               params.createdBy  || 'system',
    createdAt:               params.createdAt  || new Date().toISOString(),
    branchId:                params.branchId   || null,
    invoiceNo:               params.invoiceNo  || null,
    notes:                   params.notes      || null,
    status:                  'pending',  // pending → posted
  };

  const validation = validateInventoryPayload(payload);
  if (!validation.ok) {
    throw Object.assign(
      new Error(`[InventoryEvent] Invalid payload: ${validation.errors.join('; ')}`),
      { validationErrors: validation.errors }
    );
  }

  // Freeze for immutability — consumers cannot mutate the event
  return Object.freeze(payload);
}

// ── Event Bus ─────────────────────────────────────────────────────

/**
 * InventoryEventBus
 * Synchronous pub/sub bus for inventory events.
 *
 * USAGE:
 *   InventoryEventBus.subscribe('INVENTORY_RECEIVED', handler);
 *   InventoryEventBus.emit(event);
 *
 * Each subscriber receives (event) synchronously.
 * If any subscriber throws, emission is halted and error is re-thrown.
 */
export const InventoryEventBus = (() => {
  const _listeners = {};  // { eventType: [handler, ...] }
  const _history   = [];  // [ { event, results, emittedAt }, ... ]

  return {
    /**
     * subscribe — register a handler for an event type.
     * Returns an unsubscribe function.
     */
    subscribe(eventType, handler) {
      if (!_listeners[eventType]) _listeners[eventType] = [];
      _listeners[eventType].push(handler);
      return () => {
        _listeners[eventType] = _listeners[eventType].filter(h => h !== handler);
      };
    },

    /**
     * emit — dispatch a validated InventoryEvent to all subscribers.
     * Synchronous: all handlers run in registration order.
     * @param {InventoryEventPayload} event
     * @returns {{ results: Array }} handler results
     */
    emit(event) {
      if (!event || !event.type) throw new Error('[InventoryEventBus] event.type is required');

      const handlers = [
        ...(_listeners[event.type]     || []),
        ...(_listeners['*']            || []),  // wildcard subscribers
      ];

      const results = [];
      for (const handler of handlers) {
        try {
          const result = handler(event);
          results.push({ ok: true, result });
        } catch (err) {
          results.push({ ok: false, error: err.message });
          console.error(`[InventoryEventBus] Handler failed for ${event.type}:`, err);
          throw err;  // halt — don't commit if any handler fails
        }
      }

      _history.push({
        event,
        results,
        emittedAt: new Date().toISOString(),
      });

      // Keep history bounded (last 500 events)
      if (_history.length > 500) _history.shift();

      return { results };
    },

    /** Get recent event history (for debug / audit) */
    getHistory(limit = 50) {
      return _history.slice(-limit);
    },

    /** Get all registered event types */
    getSubscribedTypes() {
      return Object.keys(_listeners);
    },

    /** Reset for testing */
    _reset() {
      Object.keys(_listeners).forEach(k => { _listeners[k] = []; });
      _history.length = 0;
    },
  };
})();
