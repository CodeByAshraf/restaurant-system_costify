// src/hooks/useComputedSelectors.js
// ══════════════════════════════════════════════════════════════════════════
//  Computed Selectors — Costify POS
//  Derived data مع caching — بيُحسب مرة واحدة ويتشارك بين كل الـ modules
//
//  المشكلة الحالية:
//  كل module بيعمل:
//    const filtered = cashSales.filter(s => s.branchId === branchId)
//    const total    = filtered.reduce((s,r) => s + r.amount, 0)
//  → نفس الحساب بيتعمل في كل module على حدة كل render
//
//  الحل:
//  useComputedSelectors.branchFinancials(branchId)
//  → يُحسب مرة واحدة ويتشارك
// ══════════════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useOperationsStore } from '../stores/useOperationsStore';
import { useBranchStore }     from '../stores/useBranchStore';
import { useShallow }         from 'zustand/react/shallow';
import { safeArr, safeNum }   from '../utils/helpers';

// ══════════════════════════════════════════════════════════════════════════
//  1. Branch Vault Balances — الأكثر استخداماً
// ══════════════════════════════════════════════════════════════════════════
export function useBranchVaultBalances() {
  const { branches } = useBranchStore(useShallow(s => ({ branches: s.branches })));
  const {
    cashSales, otherIncome, expenses,
    supplierPayments, vaultTx,
    getBranchVaultBalances,
  } = useFinanceStore(useShallow(s => ({
    cashSales:        s.cashSales,
    otherIncome:      s.otherIncome,
    expenses:         s.expenses,
    supplierPayments: s.supplierPayments,
    vaultTx:          s.vaultTx,
    getBranchVaultBalances: s.getBranchVaultBalances,
  })));

  return useMemo(
    () => getBranchVaultBalances(branches),
    [branches, cashSales, otherIncome, expenses, supplierPayments, vaultTx]
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  2. Item Lookup Map — O(1) بدل O(n) كل مرة
// ══════════════════════════════════════════════════════════════════════════
export function useItemMap() {
  const items = useCatalogStore(s => s.items);
  return useMemo(() => {
    const map = {};
    safeArr(items).forEach(i => { if (i?.id) map[i.id] = i; });
    return map;
  }, [items]);
}

// ══════════════════════════════════════════════════════════════════════════
//  3. Recipe Lookup Map
// ══════════════════════════════════════════════════════════════════════════
export function useRecipeMap() {
  const recipes = useCatalogStore(s => s.recipes);
  return useMemo(() => {
    const map = {};
    safeArr(recipes).forEach(r => { if (r?.id) map[r.id] = r; });
    return map;
  }, [recipes]);
}

// ══════════════════════════════════════════════════════════════════════════
//  4. Branch Financial Summary — للـ Treasury + Dashboard
// ══════════════════════════════════════════════════════════════════════════
export function useBranchFinancials(branchId) {
  const { cashSales, otherIncome, expenses, supplierPayments } = useFinanceStore(
    useShallow(s => ({
      cashSales:        s.cashSales,
      otherIncome:      s.otherIncome,
      expenses:         s.expenses,
      supplierPayments: s.supplierPayments,
    }))
  );

  return useMemo(() => {
    const filter = branchId === 'ALL'
      ? () => true
      : r => r?.branchId === branchId;

    const totalCashSales = safeArr(cashSales).filter(filter)
      .reduce((s, r) => s + safeNum(r.amount), 0);
    const totalOtherIncome = safeArr(otherIncome).filter(filter)
      .reduce((s, r) => s + safeNum(r.amount), 0);
    const totalExpenses = safeArr(expenses).filter(filter)
      .reduce((s, r) => s + safeNum(r.amount), 0);
    const totalSupplierPayments = safeArr(supplierPayments).filter(filter)
      .reduce((s, r) => s + safeNum(r.amount), 0);

    const totalIn  = totalCashSales + totalOtherIncome;
    const totalOut = totalExpenses + totalSupplierPayments;

    return { totalCashSales, totalOtherIncome, totalExpenses, totalSupplierPayments, totalIn, totalOut, netBalance: totalIn - totalOut };
  }, [branchId, cashSales, otherIncome, expenses, supplierPayments]);
}

// ══════════════════════════════════════════════════════════════════════════
//  5. Payroll Summary — للـ HR + Treasury
// ══════════════════════════════════════════════════════════════════════════
export function usePayrollSummary(month = null) {
  const { payroll, employees } = useHRStore(
    useShallow(s => ({ payroll: s.payroll, employees: s.employees }))
  );

  return useMemo(() => {
    const filtered = month
      ? safeArr(payroll).filter(p => p.month === month)
      : safeArr(payroll);

    const totalNet   = filtered.reduce((s, p) => s + safeNum(p.net), 0);
    const totalBasic = filtered.reduce((s, p) => s + safeNum(p.baseSalary || p.basic), 0);
    const totalBonus = filtered.reduce((s, p) => s + safeNum(p.bonus), 0);
    const totalDeductions = filtered.reduce((s, p) => s + safeNum(p.deductions || p.totalDeductions), 0);
    const paidCount  = filtered.filter(p => p.paid).length;
    const empCount   = safeArr(employees).filter(e => e.status === 'نشط').length;

    return { filtered, totalNet, totalBasic, totalBonus, totalDeductions, paidCount, empCount, pendingCount: empCount - paidCount };
  }, [payroll, employees, month]);
}

// ══════════════════════════════════════════════════════════════════════════
//  6. Pending Loans Summary — للـ HR
// ══════════════════════════════════════════════════════════════════════════
export function usePendingLoans(empId = null) {
  const loans = useHRStore(s => s.loans);

  return useMemo(() => {
    const all = safeArr(loans).filter(l => l.status !== 'مسدد');
    const filtered = empId ? all.filter(l => l.empId === empId) : all;

    const regular  = filtered.filter(l => l.type !== 'deferred');
    const deferred = filtered.filter(l => l.type === 'deferred');

    const regularTotal  = regular.reduce((s, l) => s + safeNum(l.amount) - safeNum(l.paid), 0);
    const deferredTotal = deferred.reduce((s, l) =>
      s + (safeNum(l.totalAmount || l.amount) - safeNum(l.paidSoFar || l.paid)), 0);
    const monthlyInstallment = deferred.reduce((s, l) => s + safeNum(l.monthlyInstallment), 0);

    return { regular, deferred, regularTotal, deferredTotal, monthlyInstallment, totalPending: regularTotal + deferredTotal };
  }, [loans, empId]);
}

// ══════════════════════════════════════════════════════════════════════════
//  7. Filtered Sales by Branch — للـ Reports
// ══════════════════════════════════════════════════════════════════════════
export function useFilteredOperations(branchFilter) {
  const { purchases, sales, waste, transfers } = useOperationsStore(
    useShallow(s => ({
      purchases: s.purchases,
      sales:     s.sales,
      waste:     s.waste,
      transfers: s.transfers,
    }))
  );

  return useMemo(() => {
    const bf = branchFilter;
    const filter = bf === 'ALL' ? () => true : r => r?.branchId === bf;
    const filterFrom = r => r?.fromBranchId === bf || r?.fromBranch === bf;

    return {
      filteredPurchases: bf === 'ALL' ? safeArr(purchases) : safeArr(purchases).filter(filter),
      filteredSales:     bf === 'ALL' ? safeArr(sales)     : safeArr(sales).filter(filter),
      filteredWaste:     bf === 'ALL' ? safeArr(waste)     : safeArr(waste).filter(filter),
      filteredTransfers: bf === 'ALL' ? safeArr(transfers) : safeArr(transfers).filter(t =>
        filter(t) || filterFrom(t)
      ),
    };
  }, [branchFilter, purchases, sales, waste, transfers]);
}

// ══════════════════════════════════════════════════════════════════════════
//  8. Supplier Stats — للـ SupplierManagement
// ══════════════════════════════════════════════════════════════════════════
export function useSupplierStats() {
  const { purchases }        = useOperationsStore(useShallow(s => ({ purchases: s.purchases })));
  const { supplierReceipts, supplierPayments } = useFinanceStore(
    useShallow(s => ({
      supplierReceipts: s.supplierReceipts,
      supplierPayments: s.supplierPayments,
    }))
  );

  return useMemo(() => {
    const statsMap = {};

    safeArr(supplierReceipts).forEach(r => {
      if (!r?.supplierId) return;
      if (!statsMap[r.supplierId]) statsMap[r.supplierId] = { totalReceipts:0, totalPaid:0 };
      statsMap[r.supplierId].totalReceipts += safeNum(r.amount);
    });

    safeArr(supplierPayments).forEach(p => {
      if (!p?.supplierId) return;
      if (!statsMap[p.supplierId]) statsMap[p.supplierId] = { totalReceipts:0, totalPaid:0 };
      statsMap[p.supplierId].totalPaid += safeNum(p.amount);
    });

    return statsMap;
  }, [supplierReceipts, supplierPayments]);
}
