/**
 * WarehouseModule.jsx — Orchestrator (slim)
 *
 * BEFORE: 4,164 lines, 17 functions, 45 useState — God-file
 * AFTER:  ~90 lines, 1 component, pure tab router
 *
 * Business logic lives in warehouse/ subdirectory:
 *   InboundTab.jsx      GRN receiving, WAL-protected
 *   OutboundTab.jsx     Issue orders, waste adjustments
 *   SuppliersTab.jsx    Supplier management
 *   InventoryTab.jsx    Monthly audit and closing
 *   StockReportTab.jsx  Stock movement reports
 *   GRNLinesTable.jsx   Line-item table for GRN
 *   IssueLinesTable.jsx Line-item table for Issue Orders
 *   shared.jsx          F, Badge, KpiRow, InvBadge, mkLineKey
 */

import { useState, lazy, Suspense } from 'react';
import { withErrorBoundary }        from '../components/ErrorBoundary';
import PageLoader                   from '../components/PageLoader';

const InboundTab    = lazy(() => import('./warehouse/InboundTab'));
const OutboundTab   = lazy(() => import('./warehouse/OutboundTab'));
const SuppliersTab  = lazy(() => import('./warehouse/SuppliersTab'));
const InventoryTab  = lazy(() => import('./warehouse/InventoryTab'));
const StockReportTab        = lazy(() => import('./warehouse/StockReportTab'));
const WarehouseManagement   = lazy(() => import('./warehouse/WarehouseManagement'));
const WarehouseTransferModule = lazy(() => import('./warehouse/WarehouseTransferModule'));

const TABS = [
  { id: 'inbound',    label: 'الوارد',           icon: '📥' },
  { id: 'outbound',   label: 'المنصرف',           icon: '📤' },
  { id: 'wh_transfer',label: 'تحويل مخازن',      icon: '🔄' },
  { id: 'warehouses', label: 'المخازن',           icon: '🏭' },
  { id: 'suppliers',  label: 'الموردين',          icon: '🏗️' },
  { id: 'report',     label: 'تقرير المخزون',    icon: '📊' },
  { id: 'inventory',  label: 'الجرد',             icon: '🔢' },
];

function WarehouseModule({
  items, setItems, suppliers, setSuppliers,
  recipes, setRecipes,
  inbound, setInbound,
  outbound, setOutbound,
  inventory, setInventory,
  balances, setBalances,
  inventoryArchive, addInventoryRecord, updateInventoryRecord, removeInventoryRecord,
  departments, addDepartment,
  periods, setPeriods,
  branches, addLog, currentUser,
  supplierReceipts, setSupplierReceipts,
  branchVaultBalances, vaultTx, setVaultTx,
}) {
  const [tab, setTab] = useState('inbound');

  return (
    <div style={{ padding: '24px 28px' }}>
      <div className="page-header">
        <div>
          <div className="page-title">🏪 إدارة المخازن</div>
          <div className="page-sub">// الوارد · المنصرف · الموردين · تقارير المخزون · الجرد</div>
        </div>
      </div>

      <div style={{ display:'flex', gap:4, marginBottom:22,
        borderBottom:'2px solid var(--border)', paddingBottom:0 }}>
        {TABS.map(t => {
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{
                padding:'9px 20px', borderRadius:'8px 8px 0 0', border:'none',
                background: active ? 'var(--surface2)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text3)',
                fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13, cursor:'pointer',
                borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
                marginBottom:-2, display:'flex', alignItems:'center', gap:6,
                transition:'all 0.15s',
              }}>
              <span>{t.icon}</span>{t.label}
            </button>
          );
        })}
      </div>

      <Suspense fallback={<PageLoader />}>
        {tab === 'inbound' && (
          <InboundTab
            inbound={inbound}             setInbound={setInbound}
            items={items}                 setItems={setItems}
            setRecipes={setRecipes}
            suppliers={suppliers}         setSuppliers={setSuppliers}
            supplierReceipts={supplierReceipts}
            setSupplierReceipts={setSupplierReceipts}
            branches={branches}
            branchVaultBalances={branchVaultBalances}
            vaultTx={vaultTx}             setVaultTx={setVaultTx}
            addLog={addLog}               currentUser={currentUser}
          />
        )}
        {tab === 'outbound' && (
          <OutboundTab
            outbound={outbound}           setOutbound={setOutbound}
            items={items}                 branches={branches}
            inbound={inbound}             balances={balances}
            departments={departments}     addDepartment={addDepartment}
            addLog={addLog}               currentUser={currentUser}
          />
        )}
        {tab === 'wh_transfer' && (
          <WarehouseTransferModule
            addLog={addLog} currentUser={currentUser}
          />
        )}
        {tab === 'warehouses' && (
          <WarehouseManagement
            addLog={addLog} currentUser={currentUser}
          />
        )}
        {tab === 'suppliers' && (
          <SuppliersTab
            suppliers={suppliers}         setSuppliers={setSuppliers}
            items={items}
            addLog={addLog}               currentUser={currentUser}
          />
        )}
        {tab === 'report' && (
          <StockReportTab
            items={items}                 inbound={inbound}
            outbound={outbound}           inventory={inventory}
            setInventory={setInventory}   balances={balances}
            setBalances={setBalances}     periods={periods}
            setPeriods={setPeriods}       addLog={addLog}
            currentUser={currentUser}
          />
        )}
        {tab === 'inventory' && (
          <InventoryTab
            items={items}                 inbound={inbound}
            outbound={outbound}           inventory={inventory}
            setInventory={setInventory}   balances={balances}
            periods={periods}             setPeriods={setPeriods}
            inventoryArchive={inventoryArchive}
            addInventoryRecord={addInventoryRecord}
            updateInventoryRecord={updateInventoryRecord}
            removeInventoryRecord={removeInventoryRecord}
            addLog={addLog}               currentUser={currentUser}
            onSaved={() => setTab('report')}
          />
        )}
      </Suspense>
    </div>
  );
}

const WarehouseModuleSafe = withErrorBoundary(WarehouseModule, 'WarehouseModule');
export default WarehouseModuleSafe;
