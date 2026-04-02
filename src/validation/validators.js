/**
 * validation/validators.js — Validator Functions
 * ══════════════════════════════════════════════════════════════════
 *
 * Each validator:
 *   1. Runs Zod schema against input
 *   2. On failure → returns structured ValidationError (never throws)
 *   3. On success → returns { ok: true, data: parsed }
 *
 * The structured error is ready for direct UI display:
 *   {
 *     ok:     false,
 *     code:   'VALIDATION_ERROR',
 *     summary: 'بيانات الفاتورة غير مكتملة (3 أخطاء)',
 *     fields: {
 *       'newRecords.0.qty': 'الكمية يجب أن تكون أكبر من صفر',
 *       'srEntry.supplierId': 'الحقل مطلوب',
 *     },
 *     first: 'الكمية يجب أن تكون أكبر من صفر',
 *   }
 *
 * HOW TO USE IN UI:
 *   const result = validateGRN(payload);
 *   if (!result.ok) {
 *     modal.error(result.first);          // quick error toast
 *     // OR show result.fields per field  // inline field errors
 *     return;
 *   }
 *   commitGRN(result.data);               // only reaches here if valid
 *
 * INTEGRATION POINT:
 *   validators run BEFORE WAL — a ValidationError means
 *   zero bytes written to localStorage.
 * ══════════════════════════════════════════════════════════════════
 */

import { ZodError } from 'zod';
import {
  GRNPayloadSchema,
  GRNLineSchema,
  SalesPostPayloadSchema,
  SaleRecordSchema,
  BranchTransferSchema,
  DeptTransferSchema,
  WarehouseTransferSchema,
  ExpenseSchema,
  InventoryCountItemSchema,
} from './schemas.js';

// ── Arabic field name map (for human-readable error paths) ────────
const FIELD_LABELS = {
  grnId:           'رقم الفاتورة',
  editGrnId:       'رقم الفاتورة المعدّلة',
  newRecords:      'أصناف الفاتورة',
  'newRecords.0':  'الصنف الأول',
  itemId:          'الصنف',
  warehouseId:     'المخزن',
  qty:             'الكمية',
  unitCost:        'سعر الوحدة',
  total:           'الإجمالي',
  date:            'التاريخ',
  invoiceNo:       'رقم الفاتورة',
  supplierId:      'المورد',
  srEntry:         'قيد المورد',
  'srEntry.amount': 'مبلغ الفاتورة',
  'srEntry.paymentType': 'طريقة الدفع',
  vaultEntry:      'قيد الخزنة',
  fromBranch:      'الفرع المُصدِر',
  toBranch:        'الفرع المستلم',
  fromDeptId:      'القسم المُصدِر',
  toDeptId:        'القسم المستلم',
  fromWarehouseId: 'المخزن المصدر',
  toWarehouseId:   'المخزن الوجهة',
  transferId:      'رقم التحويل',
  recipeId:        'الوصفة',
  branchId:        'الفرع',
  ids:             'السجلات المحددة',
  type:            'نوع الترحيل',
  amount:          'المبلغ',
  category:        'الفئة',
  actualQty:       'الكمية الفعلية',
};

// ── Error builder ─────────────────────────────────────────────────

/**
 * Converts a ZodError into a structured, UI-ready error object.
 */
function buildValidationError(zodError, entityName = 'البيانات') {
  const fields = {};
  const messages = [];

  for (const issue of zodError.issues) {
    // Build human-readable path
    const rawPath  = issue.path.join('.');
    const label    = FIELD_LABELS[rawPath] || FIELD_LABELS[issue.path[issue.path.length - 1]] || rawPath;
    const message  = issue.message;

    // Label the field with Arabic name
    const fieldKey = rawPath || '_root';
    fields[fieldKey] = label ? `${label}: ${message}` : message;
    messages.push(fields[fieldKey]);
  }

  const count   = messages.length;
  const summary = count === 1
    ? messages[0]
    : `${entityName} — ${count} أخطاء في البيانات`;

  return {
    ok:      false,
    code:    'VALIDATION_ERROR',
    summary,
    fields,
    first:   messages[0] || 'بيانات غير صحيحة',
    all:     messages,
  };
}

/**
 * Generic validator factory.
 * @param {ZodSchema} schema
 * @param {string}    entityName  — Arabic name for error summary
 */
function makeValidator(schema, entityName) {
  return function validate(data) {
    try {
      const parsed = schema.parse(data);
      return { ok: true, data: parsed };
    } catch (err) {
      if (err instanceof ZodError) {
        return buildValidationError(err, entityName);
      }
      // Unexpected error — surface it
      return {
        ok:      false,
        code:    'UNEXPECTED_ERROR',
        summary: err.message || 'خطأ غير متوقع',
        fields:  {},
        first:   err.message || 'خطأ غير متوقع',
        all:     [err.message],
      };
    }
  };
}

// ════════════════════════════════════════════════════════════════
// PUBLIC VALIDATOR FUNCTIONS
// ════════════════════════════════════════════════════════════════

/**
 * validateGRN
 * Validates a full GRN payload before commitGRN.
 *
 * @param {Object} payload — the same object passed to commitGRN()
 * @returns {{ ok: true, data } | { ok: false, code, summary, fields, first, all }}
 *
 * @example
 *   const v = validateGRN({ grnId, newRecords, srEntry, ... });
 *   if (!v.ok) throw new Error(v.first);
 *   commitGRN(v.data);
 */
export const validateGRN = makeValidator(GRNPayloadSchema, 'فاتورة الاستلام');

/**
 * validateGRNLine
 * Validate a single GRN line (useful for inline field validation in UI).
 */
export const validateGRNLine = makeValidator(GRNLineSchema, 'صنف الفاتورة');

/**
 * validateSalesPost
 * Validates the IDs + type for a sales posting operation.
 *
 * @param {{ ids: string[], type: 'temp'|'final'|'unpost' }} payload
 */
export const validateSalesPost = makeValidator(SalesPostPayloadSchema, 'ترحيل المبيعات');

/**
 * validateSaleRecord
 * Validates a single sale record (useful for individual entry validation).
 */
export const validateSaleRecord = makeValidator(SaleRecordSchema, 'سجل المبيعات');

/**
 * validateBranchTransfer
 * Validates a branch-to-branch transfer record.
 *
 * @param {Object} transfer — the newTr object from Transfers.jsx
 */
export const validateBranchTransfer = makeValidator(BranchTransferSchema, 'تحويل بين الفروع');

/**
 * validateDeptTransfer
 * Validates a department-to-department transfer.
 */
export const validateDeptTransfer = makeValidator(DeptTransferSchema, 'تحويل بين الأقسام');

/**
 * validateWarehouseTransfer
 * Validates a warehouse-to-warehouse transfer.
 * Called inside commitWarehouseTransfer BEFORE WAL.
 */
export const validateWarehouseTransfer = makeValidator(WarehouseTransferSchema, 'تحويل بين المخازن');

/**
 * validateExpense
 * Validates an expense record.
 */
export const validateExpense = makeValidator(ExpenseSchema, 'قيد المصروف');

/**
 * validateInventoryCountItem
 * Validates a single counted item in the inventory screen.
 */
export const validateInventoryCountItem = makeValidator(InventoryCountItemSchema, 'صنف الجرد');

// ════════════════════════════════════════════════════════════════
// BATCH VALIDATOR
// ════════════════════════════════════════════════════════════════

/**
 * validateAll
 * Run multiple validators at once. Returns combined error if any fail.
 * Useful for validating an entire form before a multi-step commit.
 *
 * @param {Array<{ name: string, fn: Function, data: any }>} checks
 * @returns {{ ok: true } | { ok: false, ... }}
 *
 * @example
 *   const result = validateAll([
 *     { name: 'الفاتورة', fn: validateGRN, data: grnPayload },
 *     { name: 'التحويل', fn: validateWarehouseTransfer, data: wtPayload },
 *   ]);
 */
export function validateAll(checks) {
  const allErrors = [];
  const allFields = {};

  for (const { name, fn, data } of checks) {
    const result = fn(data);
    if (!result.ok) {
      allErrors.push(...result.all.map(e => `[${name}] ${e}`));
      Object.entries(result.fields).forEach(([k, v]) => {
        allFields[`${name}.${k}`] = v;
      });
    }
  }

  if (allErrors.length === 0) return { ok: true };

  return {
    ok:      false,
    code:    'VALIDATION_ERROR',
    summary: `${allErrors.length} أخطاء في البيانات`,
    fields:  allFields,
    first:   allErrors[0],
    all:     allErrors,
  };
}

// ════════════════════════════════════════════════════════════════
// BUSINESS RULE VALIDATORS (beyond schema — store-aware)
// ════════════════════════════════════════════════════════════════

/**
 * validateGRNBusinessRules
 * Runs AFTER schema validation — checks rules that need store data.
 *
 * @param {Object} payload        — validated GRN payload
 * @param {Array}  existingInbound — current inbound records from store
 * @returns {{ ok: true } | { ok: false, ... }}
 */
export function validateGRNBusinessRules(payload, existingInbound = []) {
  const errors = [];

  // Rule 1: Duplicate invoice number guard (same supplier, same invoice)
  if (!payload.editGrnId && payload.srEntry) {
    const { supplierId, invoiceNo } = payload.srEntry;
    const duplicate = existingInbound.some(
      r => r.supplierId === supplierId && r.invoiceNo === invoiceNo
    );
    if (duplicate) {
      errors.push(`رقم الفاتورة "${invoiceNo}" مسجّل مسبقاً لهذا المورد`);
    }
  }

  // Rule 2: Future date guard
  const today  = new Date().toISOString().split('T')[0];
  const dates  = (payload.newRecords || []).map(r => r.date);
  const future = dates.filter(d => d > today);
  if (future.length > 0) {
    errors.push(`تاريخ الفاتورة (${future[0]}) لا يمكن أن يكون في المستقبل`);
  }

  // Rule 3: Line total consistency
  for (const rec of payload.newRecords || []) {
    const expected = parseFloat((rec.qty * rec.unitCost).toFixed(4));
    const actual   = parseFloat(rec.total.toFixed(4));
    const diff     = Math.abs(expected - actual);
    if (diff > 0.1) {
      errors.push(`إجمالي الصنف "${rec.itemName || rec.itemId}" لا يتطابق مع الكمية × السعر`);
    }
  }

  if (errors.length === 0) return { ok: true };

  return {
    ok:      false,
    code:    'BUSINESS_RULE_ERROR',
    summary: errors[0],
    fields:  {},
    first:   errors[0],
    all:     errors,
  };
}

/**
 * validateTransferBusinessRules
 * Checks that the source has enough stock before committing a transfer.
 *
 * @param {Object} transfer       — validated transfer payload
 * @param {Function} getStock     — (warehouseId, itemId) => number
 */
export function validateTransferBusinessRules(transfer, getStock) {
  const available = getStock(transfer.fromWarehouseId || transfer.fromBranch, transfer.itemId);
  if (transfer.qty > available) {
    const shortfall = transfer.qty - available;
    return {
      ok:      false,
      code:    'INSUFFICIENT_STOCK',
      summary: `الرصيد غير كافٍ — المتاح: ${available.toFixed(3)}، المطلوب: ${transfer.qty.toFixed(3)}، العجز: ${shortfall.toFixed(3)}`,
      fields:  { qty: `الكمية المطلوبة تتجاوز الرصيد المتاح (${available.toFixed(3)})` },
      first:   `الرصيد غير كافٍ — المتاح فقط ${available.toFixed(3)}`,
      all:     [`الرصيد غير كافٍ — المتاح: ${available.toFixed(3)}`],
    };
  }
  return { ok: true };
}


// ════════════════════════════════════════════════════════════════
// VALIDATORS FOR COMMIT FUNCTIONS (previously unvalidated)
// ════════════════════════════════════════════════════════════════

import {
  TreasuryPaymentSchema,
  EmployeeSchema,
  LoanSchema,
  VaultTxEntrySchema,
  InventoryClosePeriodSchema,
} from './schemas.js';

/**
 * validateTreasuryPayment
 * Guards commitTreasuryPayment — ensures payment has required fields.
 */
export function validateTreasuryPayment(payment) {
  if (!payment) return { ok: false, code: 'MISSING_PAYMENT', summary: 'بيانات الدفعة مطلوبة', fields: {}, first: 'بيانات الدفعة مطلوبة', all: ['بيانات الدفعة مطلوبة'] };
  const result = TreasuryPaymentSchema.safeParse(payment);
  if (result.success) return { ok: true };
  const fields = {};
  result.error.errors.forEach(e => { fields[e.path.join('.')] = e.message; });
  const first = result.error.errors[0]?.message || 'خطأ في بيانات الدفعة';
  return { ok: false, code: 'SCHEMA_ERROR', summary: first, fields, first, all: result.error.errors.map(e => e.message) };
}

/**
 * validateEmployee
 * Guards commitHRSave — ensures employee records are valid.
 */
export function validateEmployee(employee) {
  if (!employee) return { ok: false, code: 'MISSING_EMPLOYEE', summary: 'بيانات الموظف مطلوبة', fields: {}, first: 'بيانات الموظف مطلوبة', all: ['بيانات الموظف مطلوبة'] };
  const result = EmployeeSchema.safeParse(employee);
  if (result.success) return { ok: true };
  const fields = {};
  result.error.errors.forEach(e => { fields[e.path.join('.')] = e.message; });
  const first = result.error.errors[0]?.message || 'خطأ في بيانات الموظف';
  return { ok: false, code: 'SCHEMA_ERROR', summary: first, fields, first, all: result.error.errors.map(e => e.message) };
}

/**
 * validateLoan
 * Guards commitHRSave — ensures loan records are valid.
 */
export function validateLoan(loan) {
  if (!loan) return { ok: false, code: 'MISSING_LOAN', summary: 'بيانات السلفة مطلوبة', fields: {}, first: 'بيانات السلفة مطلوبة', all: ['بيانات السلفة مطلوبة'] };
  const result = LoanSchema.safeParse(loan);
  if (result.success) return { ok: true };
  const fields = {};
  result.error.errors.forEach(e => { fields[e.path.join('.')] = e.message; });
  const first = result.error.errors[0]?.message || 'خطأ في بيانات السلفة';
  return { ok: false, code: 'SCHEMA_ERROR', summary: first, fields, first, all: result.error.errors.map(e => e.message) };
}

/**
 * validateVaultTxEntry
 * Guards commitTreasuryPayment — ensures vault transaction entries are valid.
 */
export function validateVaultTxEntry(entry) {
  if (!entry) return { ok: true }; // vault entry is optional in some flows
  const result = VaultTxEntrySchema.safeParse(entry);
  if (result.success) return { ok: true };
  const fields = {};
  result.error.errors.forEach(e => { fields[e.path.join('.')] = e.message; });
  const first = result.error.errors[0]?.message || 'خطأ في بيانات الخزنة';
  return { ok: false, code: 'SCHEMA_ERROR', summary: first, fields, first, all: result.error.errors.map(e => e.message) };
}

/**
 * validateInventoryClosePeriod
 * Guards commitInventoryClose — ensures period data is valid before locking.
 */
export function validateInventoryClosePeriod(period) {
  if (!period) return { ok: false, code: 'MISSING_PERIOD', summary: 'بيانات الفترة مطلوبة', fields: {}, first: 'بيانات الفترة مطلوبة', all: ['بيانات الفترة مطلوبة'] };
  const result = InventoryClosePeriodSchema.safeParse(period);
  if (result.success) return { ok: true };
  const fields = {};
  result.error.errors.forEach(e => { fields[e.path.join('.')] = e.message; });
  const first = result.error.errors[0]?.message || 'خطأ في بيانات الفترة';
  return { ok: false, code: 'SCHEMA_ERROR', summary: first, fields, first, all: result.error.errors.map(e => e.message) };
}
