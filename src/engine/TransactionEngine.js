// src/engine/TransactionEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  Transaction Engine — Costify POS
//  Atomic + Logged + Reversible — زي أنظمة البنوك
//
//  كل عملية:
//  1. Validate       → منع العملية الخاطئة قبل ما تحصل
//  2. Snapshot       → نسخة كاملة من الـ state قبل التنفيذ
//  3. Execute        → تنفيذ كل الخطوات دفعة واحدة
//  4. Audit Record   → تسجيل before/after في الـ AuditLog
//  5. Commit         → اعتمد أو Rollback كامل لو حصل خطأ
// ══════════════════════════════════════════════════════════════════════════

import { useCatalogStore }    from '../stores/useCatalogStore';
import { useOperationsStore } from '../stores/useOperationsStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';
import { FinancialRules, InventoryRules, HRRules, runValidations } from './ValidationEngine';
import { AuditLog, TxLog, AuditAction, AuditModule, AuditSeverity } from './AuditLog';
import { safeArr, safeNum } from '../utils/helpers';

// ══════════════════════════════════════════════════════════════════════════
//  Snapshot — نسخة دقيقة من الـ state المتأثرة فقط
// ══════════════════════════════════════════════════════════════════════════
function snapshot() {
  const s = useWarehouseStore.getState();
  const f = useFinanceStore.getState();
  const h = useHRStore.getState();
  const o = useOperationsStore.getState();
  const c = useCatalogStore.getState();
  return {
    // نأخذ reference فقط — JSON.parse/stringify عند الـ rollback
    items:            c.items,
    recipes:          c.recipes,
    purchases:        o.purchases,
    sales:            o.sales,
    waste:            o.waste,
    transfers:        o.transfers,
    salesEntries:     o.salesEntries,
    inbound:          s.inbound,
    outbound:         s.outbound,
    balances:         s.balances,
    cashSales:        f.cashSales,
    expenses:         f.expenses,
    vaultTx:          f.vaultTx,
    mainVaultTx:      f.mainVaultTx,
    supplierPayments: f.supplierPayments,
    employees:        h.employees,
    loans:            h.loans,
    payroll:          h.payroll,
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  Rollback — استعادة الـ state كاملاً
// ══════════════════════════════════════════════════════════════════════════
function rollback(snap) {
  try {
    useCatalogStore.setState({
      items:   snap.items,
      recipes: snap.recipes,
    });
    useOperationsStore.setState({
      purchases:    snap.purchases,
      sales:        snap.sales,
      waste:        snap.waste,
      transfers:    snap.transfers,
      salesEntries: snap.salesEntries,
    });
    useWarehouseStore.setState({
      inbound:  snap.inbound,
      outbound: snap.outbound,
      balances: snap.balances,
    });
    useFinanceStore.setState({
      cashSales:        snap.cashSales,
      expenses:         snap.expenses,
      vaultTx:          snap.vaultTx,
      mainVaultTx:      snap.mainVaultTx,
      supplierPayments: snap.supplierPayments,
    });
    useHRStore.setState({
      employees: snap.employees,
      loans:     snap.loans,
      payroll:   snap.payroll,
    });
    return true;
  } catch (err) {
    console.error('[TxEngine] CRITICAL: Rollback failed!', err);
    return false;
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  Transaction Runner — القلب
// ══════════════════════════════════════════════════════════════════════════
async function runTransaction({
  type,           // نوع العملية
  label,          // وصف للعرض
  module,         // AuditModule.*
  action,         // AuditAction.*
  severity,       // AuditSeverity.*
  userId,         // المستخدم
  userName,
  branchId,
  branchName,
  entityId,
  entityName,
  amount,
  metadata = {},
  validate,       // () => [ValidationResult]
  execute,        // () => result — الخطوات الـ atomic
}) {
  const txStart = Date.now();

  // ── 1. Validate ──────────────────────────────────────────────────────
  const validation = runValidations(safeArr(validate?.()));
  if (!validation.isValid) {
    TxLog.append({
      type, label, status: 'rejected',
      reason: validation.firstError,
      userId, ts: new Date().toISOString(),
    });
    return {
      ok:      false,
      message: validation.firstError,
      errors:  validation.errors,
    };
  }

  // ── 2. Snapshot ──────────────────────────────────────────────────────
  const snap = snapshot(); // للـ rollback فقط

  // ── 3. Execute ───────────────────────────────────────────────────────
  let result;
  try {
    result = await execute();
  } catch (execErr) {
    // ── Rollback ────────────────────────────────────────────────────
    const rbOk = rollback(snap);
    const txId = TxLog.append({
      type, label, status: 'failed',
      error:       execErr.message,
      rolled_back: rbOk,
      userId,
      duration_ms: Date.now() - txStart,
    });

    AuditLog.record({
      action:      action || AuditAction.CREATE,
      module:      module || AuditModule.SYSTEM,
      entityId, entityName, userId, userName, branchId, branchName,
      amount, severity: AuditSeverity.CRITICAL,
      description: `❌ فشل: ${label} — ${execErr.message}`,
      metadata:    { ...metadata, error: execErr.message, rolled_back: rbOk },
      txId,
    });

    return {
      ok:          false,
      message:     execErr.message || 'فشل تنفيذ العملية',
      rolled_back: rbOk,
    };
  }

  // ── 4. Audit Record (entity-level before → after) ───────────────────
  // نستخدم entityBefore/entityAfter من الـ transaction نفسه
  // بدل مقارنة الـ store snapshots (reference equality مكسورة)
  const entityDiff = _diff(result?._entityBefore, result?._entityAfter);

  const txId = TxLog.append({
    type, label, status: 'success',
    userId, entityId,
    duration_ms:  Date.now() - txStart,
    warnings:     validation.warnings.map(w => w.message),
  });

  AuditLog.record({
    action:      action || AuditAction.CREATE,
    module:      module || AuditModule.SYSTEM,
    entityId, entityName, userId, userName, branchId, branchName,
    amount, severity: severity || AuditSeverity.MEDIUM,
    description: label,
    beforeState: entityDiff.before,
    afterState:  entityDiff.after,
    metadata: {
      ...metadata,
      changedFields: entityDiff.changedFields,
      warnings:      validation.warnings.map(w=>w.message),
      // نحذف _entityBefore/_entityAfter من الـ metadata
      ...(({ _entityBefore, _entityAfter, ...rest }) => rest)(result || {}),
    },
    txId,
  });

  return {
    ok:       true,
    result,
    txId,
    warnings: validation.warnings,
  };
}

// ── مقارنة entity قبل وبعد (accurate diff) ─────────────────────────────
// بدل مقارنة snapshot الـ store كله (reference equality problem)،
// كل transaction تمرر entityBefore/entityAfter بشكل صريح
function _diff(entityBefore, entityAfter) {
  if (!entityBefore && !entityAfter) return { before: null, after: null };
  if (!entityBefore) return { before: null, after: _slim(entityAfter) };
  if (!entityAfter)  return { before: _slim(entityBefore), after: null };

  const before = _slim(entityBefore);
  const after  = _slim(entityAfter);
  const changed = {};

  // نُظهر فقط الحقول اللي اتغيرت (value comparison بعد serialization)
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of allKeys) {
    const bVal = JSON.stringify(before[k]);
    const aVal = JSON.stringify(after[k]);
    if (bVal !== aVal) changed[k] = { before: before[k], after: after[k] };
  }

  return {
    before:      Object.keys(changed).length > 0 ? before : null,
    after:       Object.keys(changed).length > 0 ? after  : null,
    changedFields: Object.keys(changed),
    diff:        changed,
  };
}

function _slim(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const skip = ['ingredients', 'rows', 'history', 'deductionItems'];
  const out  = {};
  for (const [k, v] of Object.entries(obj)) {
    if (skip.includes(k)) { out[k] = `[${Array.isArray(v)?v.length:0} items]`; continue; }
    if (Array.isArray(v))          { out[k] = `[${v.length} items]`; continue; }
    if (typeof v === 'object' && v) { out[k] = _slim(v); continue; }
    out[k] = v;
  }
  return out;
}

// ══════════════════════════════════════════════════════════════════════════
//  Transactions Library — كل العمليات الـ atomic الجاهزة
// ══════════════════════════════════════════════════════════════════════════
export const Transactions = {

  // ── إغلاق مرتب ──────────────────────────────────────────────────────
  async closePayroll({ employee, month, netSalary, branchId, branchName, payMethod,
                       entry, addPayrollEntry, updatePayrollEntry, setLoans,
                       existingPayroll, deferredDeduct, userId, userName }) {
    return runTransaction({
      type:      'PAYROLL_CLOSE',
      label:     `صرف مرتب ${employee.name} — ${month}`,
      action:    AuditAction.PAYROLL_CLOSE,
      module:    AuditModule.PAYROLL,
      severity:  AuditSeverity.HIGH,
      entityId:  entry.id,
      entityName:employee.name,
      branchId, branchName, userId, userName,
      amount:    netSalary,
      metadata:  { month, payMethod, empId: employee.id },

      validate: () => [
        HRRules.canClosePayroll(employee.id, month),
        FinancialRules.canClosePayroll(branchId, netSalary, payMethod),
      ],

      execute: () => {
        // خصم السلف المؤجلة
        const dd = safeNum(deferredDeduct);
        if (dd > 0) {
          let rem = dd;
          setLoans(prev => safeArr(prev).map(l => {
            if (l.empId !== employee.id || l.type !== 'deferred' || l.status === 'مسدد' || rem <= 0) return l;
            const can  = Math.min((l.totalAmount||l.amount)-(l.paidSoFar||0), rem);
            rem       -= can;
            const ps   = (l.paidSoFar||0) + can;
            return { ...l, paidSoFar:ps, paid:(l.paid||0)+can,
              status: ps >= (l.totalAmount||l.amount) ? 'مسدد':'جزئي' };
          }));
        }

        // سجل المرتب
        if (existingPayroll) updatePayrollEntry(existingPayroll.id, entry);
        else addPayrollEntry(entry);

        // خصم الخزنة
        if (branchId && netSalary > 0) {
          const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
          const [y,m] = month.split('-');
          useFinanceStore.getState().addBranchVaultTx(branchId, {
            id:          'PAY-' + entry.id,
            dir:         'out',
            amount:      netSalary,
            method:      payMethod || 'نقدي',
            date:        new Date().toISOString().split('T')[0],
            description: `مرتب ${employee.name} — ${MONTHS[+m-1]||''} ${y}`,
            ref:         entry.id,
            type:        'payroll',
          });
        }
        return {
          entryId:        entry.id,
          _entityBefore:  existingPayroll || null,
          _entityAfter:   entry,
        };
      },
    });
  },

  // ── إضافة مصروف ─────────────────────────────────────────────────────
  async addExpense({ expense, branchId, branchName, amount, method, addExpenseFn, userId, userName }) {
    return runTransaction({
      type:      'EXPENSE_ADD',
      label:     `مصروف: ${expense.description || expense.category} — ${amount} ج.م`,
      action:    AuditAction.EXPENSE_ADD,
      module:    AuditModule.EXPENSES,
      severity:  AuditSeverity.MEDIUM,
      entityId:  expense.id,
      entityName:expense.description || expense.category,
      branchId, branchName, userId, userName,
      amount,
      metadata:  { category: expense.category, method },

      validate: () => [
        FinancialRules.canAddExpense(branchId, amount, method),
      ],

      execute: () => {
        addExpenseFn(expense);
        return { expenseId: expense.id, _entityBefore: null, _entityAfter: expense };
      },
    });
  },

  // ── استلام وارد مخزن ────────────────────────────────────────────────
  async addInbound({ record, isCash, vaultBranchId, vaultBranchName, addInboundFn, addBranchVaultTx, userId, userName }) {
    return runTransaction({
      type:      'INBOUND_ADD',
      label:     `استلام: ${record.itemName||record.itemId} × ${record.qty}`,
      action:    AuditAction.INBOUND,
      module:    AuditModule.WAREHOUSE,
      severity:  AuditSeverity.MEDIUM,
      entityId:  record.id,
      entityName:record.itemName || record.itemId,
      branchId:  vaultBranchId, branchName: vaultBranchName,
      userId, userName,
      amount:    safeNum(record.total),
      metadata:  { qty: record.qty, unitCost: record.unitCost, isCash, supplierId: record.supplierId },

      validate: () => [
        FinancialRules.validateAmount(record.qty, 'الكمية'),
        isCash
          ? FinancialRules.canDebitVault(vaultBranchId, safeNum(record.total), 'نقدي')
          : { ok: true },
      ],

      execute: () => {
        const beforeRecord = null; // new record
        addInboundFn(record);
        if (isCash && vaultBranchId) {
          addBranchVaultTx(vaultBranchId, {
            id:          'INB-' + record.id,
            dir:         'out',
            amount:      safeNum(record.total),
            method:      'نقدي',
            date:        record.date,
            description: `مشتريات: ${record.itemName||record.itemId}`,
            ref:         record.id,
            type:        'inbound',
          });
        }
        return { recordId: record.id, _entityBefore: null, _entityAfter: record };
      },
    });
  },

  // ── تحويل بين الفروع ─────────────────────────────────────────────────
  async addTransfer({ transfer, addTransferFn, userId, userName }) {
    const fromBranchId = transfer.fromBranchId || transfer.fromBranch;
    return runTransaction({
      type:      'TRANSFER_ADD',
      label:     `تحويل: ${transfer.itemName||transfer.itemId} × ${transfer.qty}`,
      action:    AuditAction.TRANSFER,
      module:    AuditModule.TRANSFERS,
      severity:  AuditSeverity.MEDIUM,
      entityId:  transfer.id,
      entityName:transfer.itemName || transfer.itemId,
      branchId:  fromBranchId,
      userId, userName,
      metadata:  { qty: transfer.qty, fromBranchId, toBranchId: transfer.toBranchId||transfer.toBranch },

      validate: () => [
        InventoryRules.canTransfer(transfer.itemId, transfer.qty, fromBranchId),
        FinancialRules.validateAmount(transfer.qty, 'الكمية'),
      ],

      execute: () => {
        addTransferFn(transfer);
        return { transferId: transfer.id };
      },
    });
  },

  // ── تسجيل سلفة ──────────────────────────────────────────────────────
  async addLoan({ loan, addLoanFn, employeeName, userId, userName }) {
    return runTransaction({
      type:      'LOAN_ADD',
      label:     `سلفة: ${employeeName} — ${loan.amount} ج.م`,
      action:    AuditAction.LOAN_ADD,
      module:    AuditModule.LOANS,
      severity:  AuditSeverity.HIGH,
      entityId:  loan.id,
      entityName:employeeName,
      userId, userName,
      amount:    safeNum(loan.amount),
      metadata:  { empId: loan.empId, type: loan.type, reason: loan.reason },

      validate: () => [
        FinancialRules.validateAmount(loan.amount, 'مبلغ السلفة'),
      ],

      execute: () => {
        addLoanFn(loan);
        return { loanId: loan.id };
      },
    });
  },

  // ── تسجيل مبيعات نقدية ──────────────────────────────────────────────
  async addCashSales({ entries, branchId, branchName, totalAmount, addCashSalesFn, userId, userName }) {
    return runTransaction({
      type:      'CASH_SALES_ADD',
      label:     `مبيعات نقدية: ${branchName||branchId} — ${totalAmount} ج.م`,
      action:    AuditAction.VAULT_CREDIT,
      module:    AuditModule.CASH_SALES,
      severity:  AuditSeverity.MEDIUM,
      entityId:  `CS-${Date.now()}`,
      entityName:`مبيعات ${branchName||branchId}`,
      branchId, branchName, userId, userName,
      amount:    totalAmount,
      metadata:  { count: safeArr(entries).length },

      validate: () => [
        FinancialRules.validateAmount(totalAmount, 'إجمالي المبيعات'),
      ],

      execute: () => {
        addCashSalesFn(safeArr(entries));
        return { count: safeArr(entries).length };
      },
    });
  },

  // ── حذف كيان (generic) ──────────────────────────────────────────────
  async deleteEntity({ entityId, entityName, module, deleteFn, userId, userName, validateFn }) {
    return runTransaction({
      type:      'ENTITY_DELETE',
      label:     `حذف: ${entityName}`,
      action:    AuditAction.DELETE,
      module,
      severity:  AuditSeverity.HIGH,
      entityId, entityName, userId, userName,

      validate: () => validateFn ? validateFn() : [{ ok: true }],

      execute: () => {
        deleteFn();
        return { deleted: entityId };
      },
    });
  },

  // ── تغيير إعداد ─────────────────────────────────────────────────────
  async changeSetting({ key, oldValue, newValue, label, userId, userName }) {
    return runTransaction({
      type:      'SETTING_CHANGE',
      label:     `تغيير إعداد: ${label} — ${oldValue} → ${newValue}`,
      action:    AuditAction.SETTING_CHANGE,
      module:    AuditModule.SYSTEM,
      severity:  AuditSeverity.CRITICAL,
      entityId:  key, entityName: label,
      userId, userName,
      metadata:  { key, oldValue, newValue },

      validate: () => [{ ok: true }],

      execute: () => ({ key, oldValue, newValue }),
    });
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  React Hook — للاستخدام داخل الـ components
// ══════════════════════════════════════════════════════════════════════════
import { useCallback } from 'react';
import { useToast }    from '../components/Toast';
import { useAuth }     from '../context/AuthContext';

export function useTransactionEngine() {
  const toast = useToast();
  const { currentUser: userId, role: userName } = useAuth?.() || {};

  // wrapper يضيف userId/userName تلقائياً + يعرض toast
  const run = useCallback(async (txFn, params) => {
    const result = await txFn({ ...params, userId, userName });

    if (!result.ok) {
      toast(result.message || 'فشل تنفيذ العملية', 'error', 6000);
      return result;
    }
    if (result.warnings?.length > 0) {
      result.warnings.forEach(w => toast(w.message, 'warning', 5000));
    }
    return result;
  }, [toast, userId, userName]);

  return { run, Transactions, AuditLog, TxLog };
}

// re-export للسهولة
export { AuditLog, TxLog, AuditAction, AuditModule, AuditSeverity };
