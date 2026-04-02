// src/hooks/useSystemAlerts.js
// ══════════════════════════════════════════════════════════════════════════
//  System Alerts — Costify POS
//  مراقبة مستمرة لاتساق البيانات المالية والمخزنية
//  يُشغَّل تلقائياً كل 5 دقائق + عند تغيير أي store رئيسي
// ══════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useCallback, useMemo } from 'react';
import { SystemHealthCheck, InventoryRules }         from '../engine/ValidationEngine';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useBranchStore }     from '../stores/useBranchStore';
import { safeArr, safeNum }   from '../utils/helpers';

const ALERT_REFRESH_MS = 5 * 60 * 1000; // 5 دقائق
const VARIANCE_THRESHOLD = 0.15;          // 15% فارق يولّد تحذير

export function useSystemAlerts({ calc } = {}) {
  const [alerts,       setAlerts]       = useState([]);
  const [lastChecked,  setLastChecked]  = useState(null);
  const [isChecking,   setIsChecking]   = useState(false);
  const [dismissed,    setDismissed]    = useState(new Set());

  // ── قراءة من الـ stores ─────────────────────────────────────────────
  const { branches }                 = useBranchStore();
  const { items, recipes }           = useCatalogStore();
  const { getBranchVaultBalances }   = useFinanceStore();
  const { payroll }                  = useHRStore();
  const { balances }                 = useWarehouseStore();

  // ── تشغيل فحص شامل ────────────────────────────────────────────────
  const runCheck = useCallback(() => {
    setIsChecking(true);
    try {
      const newAlerts = [];

      // 1. System health (orphans, storage, negative vaults)
      const healthAlerts = SystemHealthCheck.run();
      newAlerts.push(...healthAlerts.map(a => ({ ...a, category: 'system' })));

      // 2. Variance alerts من الـ calc engine
      if (calc?.reportRows) {
        calc.reportRows.forEach(row => {
          if (!row || row.status === 'مطابق') return;
          const check = InventoryRules.checkVarianceAlert(
            row.id,
            safeNum(row.actualEnding),
            safeNum(row.expectedEnding),
            VARIANCE_THRESHOLD
          );
          if (!check.ok) {
            newAlerts.push({
              type:     'INVENTORY_VARIANCE',
              severity: check.severity,
              category: 'inventory',
              message:  check.message,
              itemId:   row.id,
              itemName: row.name,
              meta:     check.meta,
            });
          }
        });
      }

      // 3. Financial consistency — تحقق من الخزائن
      const vaultBals = getBranchVaultBalances(safeArr(branches));
      let totalVaultBalance = 0;
      Object.entries(vaultBals).forEach(([bId, bal]) => {
        totalVaultBalance += bal.balance;
        if (bal.balance < -100) {
          const branch = safeArr(branches).find(b => b.id === bId);
          newAlerts.push({
            type:     'NEGATIVE_VAULT',
            severity: 'error',
            category: 'financial',
            branchId: bId,
            message:  `خزنة "${branch?.name || bId}" بها رصيد سالب: ${bal.balance.toFixed(2)} ج.م`,
          });
        }
      });

      // 4. Payroll not paid this month
      const thisMonth = new Date().toISOString().slice(0, 7);
      const paidEmpIds = new Set(
        safeArr(payroll)
          .filter(p => p.month === thisMonth)
          .map(p => p.empId || p.employeeId)
      );
      // (اختياري — يمكن إضافة تحذير للموظفين غير المصروف مرتباتهم)

      // فلتر الـ alerts المخفية
      const visible = newAlerts.filter(a => {
        const key = `${a.type}-${a.branchId || a.itemId || a.loanId || ''}`;
        return !dismissed.has(key);
      });

      setAlerts(visible);
      setLastChecked(new Date());
    } finally {
      setIsChecking(false);
    }
  }, [calc, branches, getBranchVaultBalances, payroll, dismissed]);

  // ── تشغيل عند mount + كل 5 دقائق ──────────────────────────────────
  useEffect(() => {
    runCheck();
    const interval = setInterval(runCheck, ALERT_REFRESH_MS);
    return () => clearInterval(interval);
  }, [runCheck]);

  // ── إخفاء تحذير ───────────────────────────────────────────────────
  const dismiss = useCallback((alert) => {
    const key = `${alert.type}-${alert.branchId || alert.itemId || alert.loanId || ''}`;
    setDismissed(prev => new Set([...prev, key]));
    setAlerts(prev => prev.filter(a => {
      const k = `${a.type}-${a.branchId || a.itemId || a.loanId || ''}`;
      return k !== key;
    }));
  }, []);

  // ── تصنيف الـ alerts ──────────────────────────────────────────────
  const criticalAlerts  = useMemo(() => alerts.filter(a => a.severity === 'error'),   [alerts]);
  const warningAlerts   = useMemo(() => alerts.filter(a => a.severity === 'warning'), [alerts]);
  const financialAlerts = useMemo(() => alerts.filter(a => a.category === 'financial'), [alerts]);
  const inventoryAlerts = useMemo(() => alerts.filter(a => a.category === 'inventory'), [alerts]);


  // ── WAL Recovery Notification ─────────────────────────────────
  useEffect(() => {
    const onRecovered = (e) => {
      const { grnId } = e.detail || {};
      setTimeout(runCheck, 200);
      window.dispatchEvent(new CustomEvent('ocash:toast-warning', { detail: {
        msg: `⚠️ تم استرداد فاتورة وارد (${grnId||''}) بعد إغلاق مفاجئ — راجع آخر فاتورة استلام`,
      }}));
    };
    window.addEventListener('ocash:wal-recovered', onRecovered);
    return () => window.removeEventListener('ocash:wal-recovered', onRecovered);
  }, [runCheck]);
  return {
    alerts,
    criticalAlerts,
    warningAlerts,
    financialAlerts,
    inventoryAlerts,
    totalCount:    alerts.length,
    criticalCount: criticalAlerts.length,
    warningCount:  warningAlerts.length,
    lastChecked,
    isChecking,
    runCheck,
    dismiss,
  };
}