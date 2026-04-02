/**
 * stores/index.js — barrel export
 *
 * WHY: Single import point for all stores.
 * Instead of: import { useBranchStore } from '../stores/useBranchStore'
 * Modules use: import { useBranchStore } from '../stores'
 *
 * This makes future store renames/moves a one-line change here.
 */

export { useBranchStore }     from './useBranchStore';
export { useCatalogStore }    from './useCatalogStore';
export { useOperationsStore } from './useOperationsStore';
export { useWarehouseStore }  from './useWarehouseStore';
export { useFinanceStore }    from './useFinanceStore';
export { useHRStore }         from './useHRStore';
export { useUIStore }         from './useUIStore';
export { useBackupStore }     from './useBackupStore';
export { withPersist, PERSIST_VERSIONS } from './persistence';
export { useManufacturingStore } from './useManufacturingStore';

export { useStockStore, WAREHOUSE_MAIN_ID, WAREHOUSE_MAIN, computeWarehouseStock } from './useStockStore';

export { useInventoryStore, selectSimulatedStock, selectInventoryRows, isFullCalendarMonth, getMonthLabel } from './useInventoryStore';
