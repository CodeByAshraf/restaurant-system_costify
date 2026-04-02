/**
 * useBackupStore
 *
 * WHY A SEPARATE STORE:
 * getAppState() in App.jsx had to reference ALL 32 state variables,
 * which meant it re-created a new object reference on EVERY render
 * (because useCallback dependencies included everything).
 *
 * This store provides:
 * - getSnapshot() — collects current state from all stores
 * - restore(data) — pushes backup data back into each store
 *
 * By importing store getters directly (not via React hooks), this
 * avoids any subscription overhead — it just reads state when called.
 *
 * USAGE:
 *   const { getSnapshot, restore } = useBackupStore();
 *   // In SettingsModule:
 *   const snapshot = getSnapshot();       // download backup
 *   restore(savedData);                   // upload backup
 */

import { create } from 'zustand';
import { useBranchStore }     from './useBranchStore';
import { useCatalogStore }    from './useCatalogStore';
import { useOperationsStore } from './useOperationsStore';
import { useWarehouseStore }  from './useWarehouseStore';
import { useFinanceStore }    from './useFinanceStore';
import { useHRStore }         from './useHRStore';

export const useBackupStore = create(() => ({

  /**
   * getSnapshot — collects current state from all stores.
   * Called imperatively (not as a hook) so it always reads fresh state.
   */
  getSnapshot: () => ({
    // Branch
    branches: useBranchStore.getState().branches,

    // Catalog
    items:          useCatalogStore.getState().items,
    recipes:        useCatalogStore.getState().recipes,
    suppliers:      useCatalogStore.getState().suppliers,
    itemCategories: useCatalogStore.getState().itemCategories,

    // Operations
    purchases:    useOperationsStore.getState().purchases,
    sales:        useOperationsStore.getState().sales,
    waste:        useOperationsStore.getState().waste,
    transfers:    useOperationsStore.getState().transfers,
    salesEntries: useOperationsStore.getState().salesEntries,

    // Warehouse
    inbound:   useWarehouseStore.getState().inbound,
    outbound:  useWarehouseStore.getState().outbound,
    inventory: useWarehouseStore.getState().inventory,
    balances:  useWarehouseStore.getState().balances,
    periods:   useWarehouseStore.getState().periods,

    // Finance
    cashSales:        useFinanceStore.getState().cashSales,
    otherIncome:      useFinanceStore.getState().otherIncome,
    expenses:         useFinanceStore.getState().expenses,
    supplierReceipts: useFinanceStore.getState().supplierReceipts,
    supplierPayments: useFinanceStore.getState().supplierPayments,
    vaultTx:          useFinanceStore.getState().vaultTx,
    mainVaultTx:      useFinanceStore.getState().mainVaultTx,

    // HR
    employees: useHRStore.getState().employees,
    loans:     useHRStore.getState().loans,
    payroll:   useHRStore.getState().payroll,

    // Meta
    _backupVersion: '5.0',
    _savedAt:       new Date().toISOString(),
    _appVersion:    'Costify POS',
  }),

  /**
   * restore — pushes backup data back into each store.
   * Only sets fields that exist in the backup (safe for partial restores).
   */
  restore: (data) => {
    if (!data) return;
    try {
      // ── Validate arrays before restore ──────────────────────
      const arrayFields = ['branches','items','recipes','suppliers','purchases','sales',
        'waste','transfers','salesEntries','inbound','outbound','inventory','periods',
        'cashSales','otherIncome','expenses','supplierReceipts','supplierPayments',
        'mainVaultTx','employees','loans','payroll'];
      for (const key of arrayFields) {
        if (data[key] !== undefined && !Array.isArray(data[key])) {
          console.error(`[Costify POS] Restore aborted: "${key}" is not an array`);
          throw new Error(`حقل "${key}" تالف في ملف الـ Backup`);
        }
      }
      // Branch
      if (data.branches)  useBranchStore.setState({ branches: data.branches });

      // Catalog
      if (data.items)          useCatalogStore.setState({ items: data.items });
      if (data.recipes)        useCatalogStore.setState({ recipes: data.recipes });
      if (data.suppliers)      useCatalogStore.setState({ suppliers: data.suppliers });
      if (data.itemCategories) useCatalogStore.setState({ itemCategories: data.itemCategories });

      // Operations
      if (data.purchases)    useOperationsStore.setState({ purchases: data.purchases });
      if (data.sales)        useOperationsStore.setState({ sales: data.sales });
      if (data.waste)        useOperationsStore.setState({ waste: data.waste });
      if (data.transfers)    useOperationsStore.setState({ transfers: data.transfers });
      if (data.salesEntries) useOperationsStore.setState({ salesEntries: data.salesEntries });

      // Warehouse
      if (data.inbound)   useWarehouseStore.setState({ inbound: data.inbound });
      if (data.outbound)  useWarehouseStore.setState({ outbound: data.outbound });
      if (data.inventory) useWarehouseStore.setState({ inventory: data.inventory });
      if (data.balances)  useWarehouseStore.setState({ balances: data.balances });
      if (data.periods)   useWarehouseStore.setState({ periods: data.periods });

      // Finance
      if (data.cashSales)        useFinanceStore.setState({ cashSales: data.cashSales });
      if (data.otherIncome)      useFinanceStore.setState({ otherIncome: data.otherIncome });
      if (data.expenses)         useFinanceStore.setState({ expenses: data.expenses });
      if (data.supplierReceipts) useFinanceStore.setState({ supplierReceipts: data.supplierReceipts });
      if (data.supplierPayments) useFinanceStore.setState({ supplierPayments: data.supplierPayments });
      if (data.vaultTx)          useFinanceStore.setState({ vaultTx: data.vaultTx });
      if (data.mainVaultTx)      useFinanceStore.setState({ mainVaultTx: data.mainVaultTx });

      // HR
      if (data.employees) useHRStore.setState({ employees: data.employees });
      if (data.loans)     useHRStore.setState({ loans: data.loans });
      if (data.payroll)   useHRStore.setState({ payroll: data.payroll });

    } catch (e) {
      console.error('[Costify POS] Restore failed:', e);
      throw e;
    }
  },
}));
