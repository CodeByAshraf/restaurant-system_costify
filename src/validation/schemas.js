/**
 * validation/schemas.js — Financial Transaction Schemas
 * ══════════════════════════════════════════════════════════════════
 *
 * Zod schemas for every data type that flows into the WAL.
 * These run BEFORE any mutation — validation failure = zero side effects.
 *
 * DESIGN RULES:
 *   1. Schemas match the exact runtime shape, not idealised types
 *   2. Every error message is Arabic + human-readable for UI display
 *   3. No schema imports WAL or store code (zero coupling)
 *   4. All numbers accept string-coercible input (HTML form reality)
 *
 * COERCION STRATEGY:
 *   z.coerce.number()  — accepts "100", 100, "100.5"
 *   .positive()        — rejects 0, negatives, NaN
 *   This matches what HTML <input type="number"> gives us.
 * ══════════════════════════════════════════════════════════════════
 */

import { z } from 'zod';

// ── Shared primitives ────────────────────────────────────────────

// ID: non-empty string, trimmed
const zId = z.string().trim().min(1, 'الحقل مطلوب');

// Positive quantity: accepts strings from form inputs
const zQty = z.coerce
  .number({ invalid_type_error: 'الكمية يجب أن تكون رقماً' })
  .positive('الكمية يجب أن تكون أكبر من صفر');

// Non-negative cost (0 is allowed — free goods)
const zCost = z.coerce
  .number({ invalid_type_error: 'السعر يجب أن تكون رقماً' })
  .min(0, 'السعر لا يمكن أن يكون سالباً');

// Date: YYYY-MM-DD
const zDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'التاريخ يجب أن يكون بصيغة YYYY-MM-DD')
  .refine(d => !isNaN(Date.parse(d)), 'التاريخ غير صحيح');

// Optional non-empty string
const zOptStr = z.string().optional().or(z.literal(''));

// ════════════════════════════════════════════════════════════════
// 1. GRN — Goods Receipt Note
//    Covers: InboundTab → commitGRN
// ════════════════════════════════════════════════════════════════

/**
 * A single line item inside a GRN.
 * Each line = one item received.
 */
export const GRNLineSchema = z.object({
  id:           zId.describe('معرّف السطر'),
  grnId:        zId.describe('معرّف الفاتورة'),
  warehouseId:  zId.describe('معرّف المخزن'),
  itemId:       zId.describe('معرّف الصنف'),
  itemName:     z.string().optional(),
  uom:          z.string().optional(),
  qty:          zQty.describe('الكمية المستلمة'),
  unitCost:     zCost.describe('سعر الوحدة'),
  total:        zCost.describe('الإجمالي'),
  date:         zDate.describe('تاريخ الاستلام'),
  invoiceNo:    z.string().optional().or(z.literal('')),  // optional — not all GRNs have invoice numbers
  supplierId:   zId.describe('معرّف المورد'),
  supplierName: z.string().optional(),
  // Fields present in inbound records (not in strict schema before — caused .strict() rejection)
  paymentType:   z.string().optional(),
  vaultBranchId: z.string().optional(),
  notes:         z.string().optional(),
}).passthrough();  // passthrough instead of strict — extra fields from legacy data are allowed

/**
 * Supplier Receipt entry (accounts payable record).
 */
const SREntrySchema = z.object({
  id:          zId,
  supplierId:  zId,
  date:        zDate,
  invoiceNo:   z.string().optional().or(z.literal('')),
  amount:      zCost,
  paymentType: z.string().optional(),
  paidStatus:  z.enum(['paid', 'unpaid']).optional(),
  notes:       zOptStr,
  source:      z.string().optional(),
  grnId:       z.string().optional(),
}).passthrough();

/**
 * Vault (cash register) transaction entry.
 */
const VaultEntrySchema = z.object({
  branchId: zId,
  tx: z.object({
    id:     zId,
    dir:    z.enum(['in', 'out'], { errorMap: () => ({ message: 'اتجاه الحركة يجب أن يكون in أو out' }) }),
    amount: zCost,
    date:   zDate,
    notes:  zOptStr,
    ref:    z.string().optional(),  // back-reference to grnId
  }).passthrough(),  // allow extra tx fields from other sources
}).passthrough();

/**
 * Full GRN payload — what commitGRN receives.
 */
export const GRNPayloadSchema = z.object({
  grnId:      zId.describe('معرّف الفاتورة الرئيسي'),
  editGrnId:  z.string().nullable().optional(),
  newRecords: z
    .array(GRNLineSchema)
    .min(1, 'يجب أن تحتوي الفاتورة على صنف واحد على الأقل')
    .refine(
      records => records.every(r => r.qty > 0),
      'جميع الكميات يجب أن تكون موجبة'
    )
    .refine(
      records => records.every(r => r.unitCost >= 0),
      'أسعار الوحدات يجب أن تكون غير سالبة'
    ),
  updatedItems:    z.array(z.object({ id: zId }).passthrough()).nullable().optional(),
  recipesSnapshot: z.array(z.object({ id: zId }).passthrough()).nullable().optional(),
  srEntry:         SREntrySchema.nullable().optional(),
  vaultEntry:      VaultEntrySchema.nullable().optional(),
}).passthrough();  // allow extra fields like recipesUpdater that get stripped before WAL

// ════════════════════════════════════════════════════════════════
// 2. SALES TRANSACTION
//    Covers: Sales.jsx → commitSalesPost
// ════════════════════════════════════════════════════════════════

/**
 * Individual sale record (one recipe × qty in one day/branch).
 */
export const SaleRecordSchema = z.object({
  id:       zId,
  date:     zDate,
  branchId: zId.describe('معرّف الفرع'),
  recipeId: zId.describe('معرّف الوصفة'),
  qty:      zQty.describe('الكمية المباعة'),
  posted:   z.boolean().optional().default(false),
  status:   z.enum(['draft', 'temp_posted', 'final_posted']).optional(),
  postedAt:    z.string().nullable().optional(),
  finalizedAt: z.string().nullable().optional(),
  salesDeptId: zOptStr,
}).passthrough();   // allow extra fields from legacy data

/**
 * Payload for commitSalesPost (handles both posting + unposting).
 * updaters are functions — validated separately at call site.
 */
export const SalesPostPayloadSchema = z.object({
  ids:  z.array(zId).min(1, 'يجب تحديد سجل مبيعات واحد على الأقل'),
  type: z.enum(['temp', 'final', 'unpost'], {
    errorMap: () => ({ message: 'نوع الترحيل يجب أن يكون temp أو final أو unpost' }),
  }),
}).strict();

// ════════════════════════════════════════════════════════════════
// 3. BRANCH TRANSFER
//    Covers: Transfers.jsx → runWarehouseTransaction
// ════════════════════════════════════════════════════════════════

export const BranchTransferSchema = z.object({
  id:         zId,
  date:       zDate,
  itemId:     zId.describe('معرّف الصنف'),
  fromBranch: zId.describe('الفرع المُصدِر'),
  toBranch:   zId.describe('الفرع المستلم'),
  qty:        zQty,
  unitCost:   zCost,
  status:     z.enum(['draft', 'temp_posted', 'final_posted']).optional(),
  notes:      zOptStr,
  consumptionDeptId:   zOptStr,
  consumptionDeptName: zOptStr,
}).strict()
  .refine(
    t => t.fromBranch !== t.toBranch,
    { message: 'لا يمكن التحويل من الفرع إلى نفسه', path: ['toBranch'] }
  );

// ════════════════════════════════════════════════════════════════
// 4. DEPARTMENT TRANSFER
//    Covers: DeptTransfers.jsx
// ════════════════════════════════════════════════════════════════

export const DeptTransferSchema = z.object({
  id:         zId,
  date:       zDate,
  itemId:     zId.describe('معرّف الصنف'),
  fromDeptId: zId.describe('القسم المُصدِر'),
  toDeptId:   zId.describe('القسم المستلم'),
  qty:        zQty,
  unitCost:   zCost,
  status:     z.enum(['draft', 'temp_posted', 'final_posted']).optional(),
  notes:      zOptStr,
}).strict()
  .refine(
    t => t.fromDeptId !== t.toDeptId,
    { message: 'لا يمكن التحويل من القسم إلى نفسه', path: ['toDeptId'] }
  );

// ════════════════════════════════════════════════════════════════
// 5. WAREHOUSE TRANSFER
//    Covers: commitWarehouseTransfer
// ════════════════════════════════════════════════════════════════

export const WarehouseTransferSchema = z.object({
  transferId:      zId.describe('معرّف التحويل'),
  fromWarehouseId: zId.describe('المخزن المصدر'),
  toWarehouseId:   zId.describe('المخزن الوجهة'),
  itemId:          zId.describe('معرّف الصنف'),
  qty:             zQty,
  unitCost:        zCost,
  date:            zDate,
  notes:           zOptStr,
  currentUser:     z.string().optional(),
}).strict()
  .refine(
    t => t.fromWarehouseId !== t.toWarehouseId,
    { message: 'لا يمكن التحويل من المخزن إلى نفسه', path: ['toWarehouseId'] }
  );

// ════════════════════════════════════════════════════════════════
// 6. EXPENSE RECORD
// ════════════════════════════════════════════════════════════════

export const ExpenseSchema = z.object({
  id:       zId,
  date:     zDate,
  category: z.string().min(1, 'الفئة مطلوبة'),
  amount:   zCost.refine(v => v > 0, 'مبلغ المصروف يجب أن يكون موجباً'),
  branchId: zId.optional().or(z.literal('')),
  notes:    zOptStr,
}).passthrough();

// ════════════════════════════════════════════════════════════════
// 7. INVENTORY COUNT ITEM
// ════════════════════════════════════════════════════════════════

export const InventoryCountItemSchema = z.object({
  itemId:    zId,
  itemName:  z.string().optional(),
  uom:       z.string().optional(),
  cost:      zCost.optional(),
  systemQty: z.coerce.number().min(0).optional(),
  actualQty: z.coerce.number().min(0, 'الكمية الفعلية لا يمكن أن تكون سالبة').nullable(),
  variance:  z.coerce.number().nullable().optional(),
}).passthrough();


// ════════════════════════════════════════════════════════════════
// 8. TREASURY PAYMENT
// ════════════════════════════════════════════════════════════════

export const TreasuryPaymentSchema = z.object({
  id:         zId,
  date:       zDate,
  amount:     zCost.refine(v => v > 0, 'مبلغ الدفعة يجب أن يكون موجباً'),
  supplierId: zId,
  method:     z.string().min(1, 'طريقة الدفع مطلوبة'),
  branchId:   zId.optional().or(z.literal('')),
  notes:      zOptStr,
}).passthrough();

// ════════════════════════════════════════════════════════════════
// 9. EMPLOYEE RECORD
// ════════════════════════════════════════════════════════════════

export const EmployeeSchema = z.object({
  id:         zId,
  name:       z.string().min(2, 'الاسم يجب أن يحتوي على حرفين على الأقل'),
  jobTitle:   z.string().optional(),
  branchId:   zId.optional().or(z.literal('')),
  salary:     zCost.refine(v => v >= 0, 'الراتب لا يمكن أن يكون سالباً'),
  hireDate:   zDate.optional().or(z.literal('')),
  status:     z.enum(['active','inactive']).optional(),
}).passthrough();

// ════════════════════════════════════════════════════════════════
// 10. LOAN RECORD
// ════════════════════════════════════════════════════════════════

export const LoanSchema = z.object({
  id:         zId,
  employeeId: zId,
  amount:     zCost.refine(v => v > 0, 'مبلغ السلفة يجب أن يكون موجباً'),
  date:       zDate,
  reason:     z.string().optional(),
  branchId:   zId.optional().or(z.literal('')),
  status:     z.enum(['pending','deducted','paid']).optional(),
}).passthrough();

// ════════════════════════════════════════════════════════════════
// 11. VAULT TRANSACTION ENTRY
// ════════════════════════════════════════════════════════════════

export const VaultTxEntrySchema = z.object({
  id:          zId,
  date:        zDate,
  amount:      zCost.refine(v => v > 0, 'المبلغ يجب أن يكون موجباً'),
  dir:         z.enum(['in','out']),
  category:    z.string().min(1, 'الفئة مطلوبة'),
  method:      z.string().optional(),
  branchId:    zId.optional().or(z.literal('')),
  description: z.string().optional(),
}).passthrough();

// ════════════════════════════════════════════════════════════════
// 12. INVENTORY CLOSE PERIOD
// ════════════════════════════════════════════════════════════════

export const InventoryClosePeriodSchema = z.object({
  monthKey:    z.string().regex(/^\d{4}-\d{2}$/, 'monthKey يجب أن يكون بصيغة YYYY-MM'),
  closedAt:    z.string().datetime().optional(),
  closedBy:    z.string().optional(),
  closingRows: z.array(z.object({
    itemId:     zId,
    closingQty: z.coerce.number(),
    unitCost:   zCost.optional(),
  })).optional(),
}).passthrough();
