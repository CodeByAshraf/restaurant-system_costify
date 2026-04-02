// src/hooks/useStoreSelectors.js
// ══════════════════════════════════════════════════════════════════════════
//  Optimized Store Selectors — Costify POS
//
//  المشكلة الحالية:
//  const { items, recipes, suppliers } = useCatalogStore()
//  → Zustand بيعمل re-render لما أي حاجة في الـ store تتغير
//  → حتى لو الـ component بيستخدم items فقط
//
//  الحل:
//  useShallow selector → re-render فقط لما القيم المطلوبة تتغير فعلاً
//
//  الاستخدام:
//  const { items, setItems } = useCatalogSelectors.items();
//  → re-render فقط لما items تتغير — مش لما recipes تتغير
// ══════════════════════════════════════════════════════════════════════════

import { useShallow } from 'zustand/react/shallow';
import { getActiveData } from '../stores/dataLifecycle.js';
import { useBranchStore }     from '../stores/useBranchStore';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useOperationsStore } from '../stores/useOperationsStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';

// ══════════════════════════════════════════════════════════════════════════
//  Branch Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useBranchSelectors = {
  all: () => useBranchStore(useShallow(s => ({
    branches:       s.branches,
    branchFilter:   s.branchFilter,
    setBranches:    s.setBranches,
    setBranchFilter:s.setBranchFilter,
  }))),
  branches:    () => useBranchStore(s => s.branches),
  branchFilter:() => useBranchStore(s => s.branchFilter),
};

// ══════════════════════════════════════════════════════════════════════════
//  Catalog Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useCatalogSelectors = {
  items: () => useCatalogStore(useShallow(s => ({
    items:    s.items,
    setItems: s.setItems,
  }))),
  recipes: () => useCatalogStore(useShallow(s => ({
    recipes:    s.recipes,
    setRecipes: s.setRecipes,
  }))),
  suppliers: () => useCatalogStore(useShallow(s => ({
    suppliers:    s.suppliers,
    setSuppliers: s.setSuppliers,
  }))),
  categories: () => useCatalogStore(useShallow(s => ({
    itemCategories:    s.itemCategories,
    setItemCategories: s.setItemCategories,
  }))),
  // للـ modules اللي محتاجة items + recipes معاً
  itemsAndRecipes: () => useCatalogStore(useShallow(s => ({
    items:      s.items,
    recipes:    s.recipes,
    setItems:   s.setItems,
    setRecipes: s.setRecipes,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Operations Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useOperationsSelectors = {
  sales: () => useOperationsStore(useShallow(s => ({
    sales:          getActiveData(s.sales),      // Step 6: active only → calcEngine safe
    salesEntries:   s.salesEntries,
    setSales:       s.setSales,
    setSalesEntries:s.setSalesEntries,
    postSales:      s.postSales,
    _salesStore:    s.sales,                     // raw partitioned (for archive access)
  }))),
  purchases: () => useOperationsStore(useShallow(s => ({
    purchases:    getActiveData(s.purchases),    // Step 6: active only
    setPurchases: s.setPurchases,
    _purchasesStore: s.purchases,
  }))),
  waste: () => useOperationsStore(useShallow(s => ({
    waste:    getActiveData(s.waste),            // Step 6: active only
    setWaste: s.setWaste,
    addWaste: s.addWaste,
    _wasteStore: s.waste,
  }))),
  transfers: () => useOperationsStore(useShallow(s => ({
    transfers:    getActiveData(s.transfers),    // Step 6: active only
    setTransfers: s.setTransfers,
    addTransfer:  s.addTransfer,
    _transfersStore: s.transfers,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Finance Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useFinanceSelectors = {
  expenses: () => useFinanceStore(useShallow(s => ({
    expenses:    getActiveData(s.expenses),      // Step 6: active only
    setExpenses: s.setExpenses,
    addExpense:  s.addExpense,
    _expensesStore: s.expenses,
  }))),
  cashSales: () => useFinanceStore(useShallow(s => ({
    cashSales:    s.cashSales,
    setCashSales: s.setCashSales,
  }))),
  vault: () => useFinanceStore(useShallow(s => ({
    vaultTx:             s.vaultTx,
    mainVaultTx:         s.mainVaultTx,
    setVaultTx:          s.setVaultTx,
    setMainVaultTx:      s.setMainVaultTx,
    addBranchVaultTx:    s.addBranchVaultTx,
    addMainVaultTx:      s.addMainVaultTx,
    getBranchVaultBalances: s.getBranchVaultBalances,
    getMainVaultBalance:    s.getMainVaultBalance,
  }))),
  supplierPayments: () => useFinanceStore(useShallow(s => ({
    supplierPayments:    s.supplierPayments,
    setSupplierPayments: s.setSupplierPayments,
    addSupplierPayment:  s.addSupplierPayment,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  HR Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useHRSelectors = {
  employees: () => useHRStore(useShallow(s => ({
    employees:      s.employees,
    setEmployees:   s.setEmployees,
    addEmployee:    s.addEmployee,
    updateEmployee: s.updateEmployee,
    deleteEmployee: s.deleteEmployee,
  }))),
  loans: () => useHRStore(useShallow(s => ({
    loans:      s.loans,
    setLoans:   s.setLoans,
    addLoan:    s.addLoan,
    updateLoan: s.updateLoan,
  }))),
  payroll: () => useHRStore(useShallow(s => ({
    payroll:            s.payroll,
    setPayroll:         s.setPayroll,
    addPayrollEntry:    s.addPayrollEntry,
    updatePayrollEntry: s.updatePayrollEntry,
  }))),
  // للـ payroll closing — محتاج الثلاثة
  all: () => useHRStore(useShallow(s => ({
    employees:          s.employees,
    loans:              s.loans,
    payroll:            s.payroll,
    setLoans:           s.setLoans,
    addPayrollEntry:    s.addPayrollEntry,
    updatePayrollEntry: s.updatePayrollEntry,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Warehouse Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useWarehouseSelectors = {
  inbound: () => useWarehouseStore(useShallow(s => ({
    inbound:      getActiveData(s.inbound),      // Step 6: active only
    setInbound:   s.setInbound,
    addInbound:   s.addInbound,
    deleteInbound:s.deleteInbound,
    _inboundStore: s.inbound,
  }))),
  outbound: () => useWarehouseStore(useShallow(s => ({
    outbound:      getActiveData(s.outbound),    // Step 6: active only
    setOutbound:   s.setOutbound,
    addOutbound:   s.addOutbound,
    _outboundStore: s.outbound,
  }))),
  balances: () => useWarehouseStore(useShallow(s => ({
    balances:             s.balances,
    setBalances:          s.setBalances,
    updateBranchBalances: s.updateBranchBalances,
  }))),
  stock: () => useWarehouseStore(useShallow(s => ({
    inbound:     s.inbound,
    outbound:    s.outbound,
    balances:    s.balances,
    getItemStock:s.getItemStock,
  }))),
};
