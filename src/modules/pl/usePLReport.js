// src/modules/pl/usePLReport.js
// ══════════════════════════════════════════════════════════════════════════
//  usePLReport — Custom Hook
//  يقرأ البيانات من كل الـ stores ويطبق Calculation Engine
//  Memoized — لا يعيد الحساب إلا عند تغيير الـ dependencies
// ══════════════════════════════════════════════════════════════════════════

import { useMemo, useState, useCallback } from 'react';
import { useShallow }          from 'zustand/react/shallow';
import { useFinanceStore }     from '../../stores/useFinanceStore';
import { useOperationsStore }  from '../../stores/useOperationsStore';
import { useWarehouseStore }   from '../../stores/useWarehouseStore';
import { useHRStore }          from '../../stores/useHRStore';
import {
  calculatePL,
  calculateMonthlyTrend,
  calculateComparison,
  getCurrentMonth,
  getLast12Months,
} from './plEngine';

// ══════════════════════════════════════════════════════════════════════════
export function usePLReport() {

  // ── State ──────────────────────────────────────────────────────────────
  const [monthKey,    setMonthKey]    = useState(getCurrentMonth);
  const [compareMonth,setCompareMonth]= useState('');           // مقارنة اختيارية
  const [branchId,    setBranchId]    = useState('ALL');
  const [overrides,   setOverrides]   = useState({});           // inclusion overrides

  // ── Store selectors (granular — لا re-render غير ضروري) ───────────────
  const { cashSales, otherIncome, expenses } = useFinanceStore(
    useShallow(s => ({
      cashSales:   s.cashSales,
      otherIncome: s.otherIncome,
      expenses:    s.expenses,
    }))
  );

  const { purchases } = useOperationsStore(
    useShallow(s => ({ purchases: s.purchases }))
  );

  const { inbound, balances } = useWarehouseStore(
    useShallow(s => ({ inbound: s.inbound, balances: s.balances }))
  );

  const { payroll, employees } = useHRStore(
    useShallow(s => ({ payroll: s.payroll, employees: s.employees }))
  );

  // ── بيانات موحدة للـ engine ────────────────────────────────────────────
  const storeData = useMemo(() => ({
    cashSales,
    otherIncome,
    expenses,
    purchases,
    inbound,
    balances,
    payroll,
    employees,
  }), [cashSales, otherIncome, expenses, purchases, inbound, balances, payroll, employees]);

  // ── P&L الحالي ────────────────────────────────────────────────────────
  const plReport = useMemo(
    () => calculatePL(storeData, { monthKey, branchId }, overrides),
    [storeData, monthKey, branchId, overrides]
  );

  // ── Trend (آخر 12 شهر) ────────────────────────────────────────────────
  const months12 = useMemo(() => getLast12Months(), []);
  const trend    = useMemo(
    () => calculateMonthlyTrend(storeData, months12, branchId, overrides),
    [storeData, months12, branchId, overrides]
  );

  // ── مقارنة بين شهرين ──────────────────────────────────────────────────
  const comparison = useMemo(() => {
    if (!compareMonth || compareMonth === monthKey) return null;
    return calculateComparison(storeData, monthKey, compareMonth, branchId, overrides);
  }, [storeData, monthKey, compareMonth, branchId, overrides]);

  // ── Toggle inclusion لفئة مصروف ───────────────────────────────────────
  // toggleExpenseCategory — key = plSection key (e.g. 'Salaries & Wages')
  const toggleExpenseCategory = useCallback((sectionKey) => {
    setOverrides(prev => {
      const current = prev[sectionKey]?.includeInPL;
      const defaultIncluded = plReport.expenses.categories
        .find(c => (c.section || c.category) === sectionKey)?.includeInPL ?? true;
      const newValue = current !== undefined ? !current : !defaultIncluded;
      return { ...prev, [sectionKey]: { includeInPL: newValue } };
    });
  }, [plReport.expenses.categories]);

  // ── Reset overrides ────────────────────────────────────────────────────
  const resetOverrides = useCallback(() => setOverrides({}), []);

  return {
    // Filter state
    monthKey,       setMonthKey,
    compareMonth,   setCompareMonth,
    branchId,       setBranchId,
    overrides,

    // Results
    plReport,
    trend,
    comparison,

    // Actions
    toggleExpenseCategory,
    resetOverrides,

    // Helpers
    months12,
    hasComparison: !!comparison,
  };
}
