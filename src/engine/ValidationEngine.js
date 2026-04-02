// src/engine/ValidationEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  Validation Engine — Costify POS
//  Layer مستقلة تفصل بين business rules والـ UI
//
//  الفلسفة:
//  - كل rule ترجع { ok: true } أو { ok: false, code, message, severity }
//  - الـ Engine لا يعرف عن React — pure JS
//  - الـ stores تُقرأ مباشرة من getState() (بدون hooks)
//  - ممكن تستخدمها في أي مكان: modules, stores, background checks
// ══════════════════════════════════════════════════════════════════════════

import { useCatalogStore }    from '../stores/useCatalogStore';
import { useOperationsStore } from '../stores/useOperationsStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';
import { useBranchStore }     from '../stores/useBranchStore';
import { safeArr, safeNum }   from '../utils/helpers';

// ── نتيجة الـ validation ─────────────────────────────────────────────────
export const OK   = () => ({ ok: true });
export const FAIL = (code, message, severity = 'error', meta = {}) =>
  ({ ok: false, code, message, severity, meta });
// severity: 'error' = منع التنفيذ | 'warning' = تحذير | 'info' = معلومة

// ══════════════════════════════════════════════════════════════════════════
//  1. FINANCIAL RULES
// ══════════════════════════════════════════════════════════════════════════
export const FinancialRules = {

  canDebitVault(branchId, amount, method) {
    if (!branchId) return FAIL('VAULT_NO_BRANCH', 'يجب تحديد الفرع', 'error');
    const { getBranchVaultBalances } = useFinanceStore.getState();
    const { branches }               = useBranchStore.getState();
    const balances = getBranchVaultBalances(safeArr(branches));
    const branchBal = balances[branchId];
    if (!branchBal) return FAIL('VAULT_NOT_FOUND', 'لا توجد بيانات خزنة لهذا الفرع', 'error');

    const available = method && branchBal.byMethod?.[method] !== undefined
      ? branchBal.byMethod[method].balance
      : branchBal.balance;
    const required  = safeNum(amount);

    if (available < required) return FAIL(
      'INSUFFICIENT_VAULT_BALANCE',
      `الرصيد غير كافٍ — المتاح: ${available.toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م، المطلوب: ${required.toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م`,
      'error',
      { available, required, branchId, method }
    );
    if (available > 0 && (available - required) / available < 0.1) return FAIL(
      'LOW_VAULT_BALANCE',
      `تحذير: الرصيد المتبقي بعد هذه العملية سيكون أقل من 10% (${(available - required).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م)`,
      'warning',
      { available, required, remaining: available - required }
    );
    return OK();
  },

  validateAmount(amount, label = 'المبلغ') {
    const n = safeNum(amount);
    if (n <= 0)         return FAIL('INVALID_AMOUNT',   `${label} يجب أن يكون أكبر من صفر`, 'error');
    if (n > 10_000_000) return FAIL('AMOUNT_TOO_LARGE', `${label} يبدو كبيراً جداً — تأكد من الرقم`, 'warning');
    return OK();
  },

  canClosePayroll(branchId, netSalary, payMethod) {
    if (!branchId)  return FAIL('PAYROLL_NO_BRANCH',  'يجب تحديد فرع الصرف', 'error');
    if (!payMethod) return FAIL('PAYROLL_NO_METHOD',  'يجب تحديد طريقة الدفع', 'error');
    const amtCheck = FinancialRules.validateAmount(netSalary, 'صافي المرتب');
    if (!amtCheck.ok) return amtCheck;
    return FinancialRules.canDebitVault(branchId, netSalary, payMethod);
  },

  canAddExpense(branchId, amount, method) {
    const amtCheck = FinancialRules.validateAmount(amount, 'المصروف');
    if (!amtCheck.ok) return amtCheck;
    if (method === 'نقدي' || method === 'محافظ إلكترونية') {
      return FinancialRules.canDebitVault(branchId, amount, method);
    }
    return OK();
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  2. INVENTORY RULES
// ══════════════════════════════════════════════════════════════════════════
export const InventoryRules = {

  getAvailableStock(itemId, branchId = null) {
    const { inbound, balances } = useWarehouseStore.getState();
    const { outbound }          = useWarehouseStore.getState();

    let openQty = 0;
    Object.entries(balances || {}).forEach(([bId, brData]) => {
      if (branchId && bId !== branchId) return;
      const rows = Array.isArray(brData) ? brData
        : Array.isArray(brData?.rows) ? brData.rows : [];
      const row = rows.find(r => r?.itemId === itemId);
      if (row) openQty += safeNum(row.openQty);
    });

    const inQty = safeArr(inbound)
      .filter(r => r?.itemId === itemId && (!branchId || r?.branchId === branchId))
      .reduce((s, r) => s + safeNum(r.qty), 0);

    const outQty = safeArr(outbound)
      .filter(r => r?.itemId === itemId && (!branchId || r?.branchId === branchId))
      .reduce((s, r) => s + safeNum(r.qty), 0);

    return openQty + inQty - outQty;
  },

  canSell(recipeId, qty, branchId = null) {
    const { recipes } = useCatalogStore.getState();
    const recipe = safeArr(recipes).find(r => r.id === recipeId);
    if (!recipe) return FAIL('RECIPE_NOT_FOUND', 'الوصفة غير موجودة', 'error');
    if (safeNum(qty) <= 0) return FAIL('INVALID_QTY', 'الكمية يجب أن تكون أكبر من صفر', 'error');

    const shortages = [];
    safeArr(recipe.ingredients).forEach(ing => {
      if (!ing?.itemId) return;
      const required  = safeNum(ing.qty) * safeNum(qty);
      const available = InventoryRules.getAvailableStock(ing.itemId, branchId);
      if (available < required) {
        const { items } = useCatalogStore.getState();
        const item = safeArr(items).find(i => i.id === ing.itemId);
        shortages.push({ itemId: ing.itemId, itemName: item?.name || ing.itemId, required, available, deficit: required - available });
      }
    });

    if (shortages.length > 0) {
      const names = shortages.map(s => `${s.itemName} (ناقص ${s.deficit.toFixed(2)})`).join('، ');
      return FAIL('INSUFFICIENT_STOCK', `مخزون غير كافٍ: ${names}`, 'warning', { shortages });
    }
    return OK();
  },

  canTransfer(itemId, qty, fromBranchId) {
    if (safeNum(qty) <= 0) return FAIL('INVALID_QTY', 'الكمية يجب أن تكون أكبر من صفر', 'error');
    const available = InventoryRules.getAvailableStock(itemId, fromBranchId);
    if (available < safeNum(qty)) return FAIL(
      'INSUFFICIENT_STOCK_FOR_TRANSFER',
      `المخزون المتاح في الفرع (${available.toFixed(2)}) أقل من كمية التحويل (${safeNum(qty).toFixed(2)})`,
      'error', { available, requested: safeNum(qty) }
    );
    return OK();
  },

  checkVarianceAlert(itemId, actualQty, theoreticalQty, threshold = 0.15) {
    const diff = Math.abs(actualQty - theoreticalQty);
    const pct  = theoreticalQty > 0 ? diff / theoreticalQty : 0;
    if (pct > threshold && diff > 0.5) {
      return FAIL(
        'HIGH_VARIANCE',
        `فارق كبير في المخزون: نظري=${theoreticalQty.toFixed(2)} / فعلي=${actualQty.toFixed(2)} (${(pct*100).toFixed(1)}%)`,
        pct > 0.25 ? 'error' : 'warning',
        { itemId, actualQty, theoreticalQty, variancePct: pct * 100 }
      );
    }
    return OK();
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  3. HR RULES
// ══════════════════════════════════════════════════════════════════════════
export const HRRules = {

  canDeleteEmployee(empId) {
    const { loans, payroll } = useHRStore.getState();
    const activeLoans = safeArr(loans).filter(l => l.empId === empId && l.status !== 'مسدد');
    if (activeLoans.length > 0) return FAIL(
      'EMP_HAS_ACTIVE_LOANS',
      `لا يمكن حذف الموظف — يوجد ${activeLoans.length} سلفة غير مسددة`,
      'error', { count: activeLoans.length }
    );
    const hasPayroll = safeArr(payroll).some(p => p.empId === empId || p.employeeId === empId);
    if (hasPayroll) return FAIL('EMP_HAS_PAYROLL', 'لا يمكن حذف الموظف — يوجد سجل مرتبات مرتبط', 'error');
    return OK();
  },

  canClosePayroll(empId, month) {
    const { payroll } = useHRStore.getState();
    const duplicate = safeArr(payroll).find(p =>
      (p.empId === empId || p.employeeId === empId) && p.month === month
    );
    if (duplicate) return FAIL(
      'PAYROLL_DUPLICATE',
      `يوجد إغلاق مرتب مسجل لهذا الموظف في ${month}`,
      'error', { existingId: duplicate.id }
    );
    return OK();
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  4. CATALOG RULES
// ══════════════════════════════════════════════════════════════════════════
export const CatalogRules = {

  canDeleteItem(itemId) {
    const { recipes }                    = useCatalogStore.getState();
    const { purchases }                  = useOperationsStore.getState();
    const { inbound }                    = useWarehouseStore.getState();

    const usedInRecipes = safeArr(recipes).filter(r => r.ingredients?.some(ing => ing.itemId === itemId));
    if (usedInRecipes.length > 0) return FAIL(
      'ITEM_USED_IN_RECIPES',
      `الصنف مستخدم في ${usedInRecipes.length} وصفة: ${usedInRecipes.map(r=>r.name).slice(0,3).join('، ')}`,
      'error', { recipes: usedInRecipes.map(r => ({ id: r.id, name: r.name })) }
    );

    if (safeArr(purchases).some(p => p.itemId === itemId))
      return FAIL('ITEM_HAS_PURCHASES', 'الصنف له مشتريات مسجلة — لا يمكن حذفه', 'error');

    if (safeArr(inbound).some(r => r.itemId === itemId))
      return FAIL('ITEM_HAS_INBOUND', 'الصنف له وارد مخزني مسجل — لا يمكن حذفه', 'error');

    const stock = InventoryRules.getAvailableStock(itemId);
    if (stock > 0.01) return FAIL(
      'ITEM_HAS_STOCK',
      `الصنف له رصيد في المخزون (${stock.toFixed(2)}) — يجب تصفية المخزون أولاً`,
      'warning', { stock }
    );
    return OK();
  },

  canDeleteSupplier(supplierId) {
    const { purchases }        = useOperationsStore.getState();
    const { supplierReceipts } = useFinanceStore.getState();
    if (safeArr(purchases).some(p => p.supplierId === supplierId))
      return FAIL('SUPPLIER_HAS_PURCHASES', 'المورد له مشتريات مسجلة — لا يمكن حذفه', 'error');
    if (safeArr(supplierReceipts).some(r => r.supplierId === supplierId))
      return FAIL('SUPPLIER_HAS_RECEIPTS', 'المورد له إيصالات مسجلة — لا يمكن حذفه', 'error');
    return OK();
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  5. SYSTEM HEALTH CHECK
// ══════════════════════════════════════════════════════════════════════════
export const SystemHealthCheck = {

  run() {
    const alerts = [];

    try {
      // خزائن سالبة
      const { getBranchVaultBalances } = useFinanceStore.getState();
      const { branches }               = useBranchStore.getState();
      const vaultBals = getBranchVaultBalances(safeArr(branches));
      Object.entries(vaultBals).forEach(([bId, bal]) => {
        if (bal.balance < 0) {
          const branch = safeArr(branches).find(b => b.id === bId);
          alerts.push({ type:'NEGATIVE_VAULT', severity:'error', branchId:bId,
            message:`خزنة "${branch?.name || bId}" بها رصيد سالب: ${bal.balance.toFixed(2)} ج.م` });
        }
      });

      // سلف بدون موظفين
      const { loans, employees } = useHRStore.getState();
      const empIds = new Set(safeArr(employees).map(e => e.id));
      safeArr(loans).forEach(l => {
        if (l.empId && !empIds.has(l.empId) && l.status !== 'مسدد') {
          alerts.push({ type:'ORPHAN_LOAN', severity:'warning', loanId:l.id,
            message:`سلفة بدون موظف (ID: ${l.empId}) — بيانات يتيمة` });
        }
      });

      // وصفات بمكونات محذوفة
      const { recipes, items } = useCatalogStore.getState();
      const itemIds = new Set(safeArr(items).map(i => i.id));
      safeArr(recipes).forEach(r => {
        safeArr(r.ingredients).forEach(ing => {
          if (ing?.itemId && !itemIds.has(ing.itemId)) {
            alerts.push({ type:'ORPHAN_INGREDIENT', severity:'warning', recipeId:r.id,
              message:`وصفة "${r.name}" تحتوي مكوّن محذوف (ID: ${ing.itemId})` });
          }
        });
      });

      // حجم localStorage
      const totalBytes = Object.keys(localStorage).reduce(
        (s, k) => s + (localStorage.getItem(k)?.length || 0) * 2, 0
      );
      const mb = totalBytes / (1024 * 1024);
      if (mb > 3.5) alerts.push({
        type: 'STORAGE_HIGH', severity: mb > 4.5 ? 'error' : 'warning', usageMB: +mb.toFixed(1),
        message: `حجم البيانات المحفوظة ${mb.toFixed(1)}MB — يُنصح بتصدير نسخة احتياطية`,
      });

    } catch (err) {
      console.error('[SystemHealthCheck]', err);
    }

    return alerts;
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  6. VALIDATION RUNNER
// ══════════════════════════════════════════════════════════════════════════
export function runValidations(rules) {
  const errors = [], warnings = [];
  for (const result of rules) {
    if (!result || result.ok) continue;
    if (result.severity === 'error')   errors.push(result);
    if (result.severity === 'warning') warnings.push(result);
  }
  return {
    isValid:      errors.length === 0,
    hasWarnings:  warnings.length > 0,
    errors, warnings,
    all:          [...errors, ...warnings],
    firstError:   errors[0]?.message   || null,
    firstWarning: warnings[0]?.message || null,
  };
}
