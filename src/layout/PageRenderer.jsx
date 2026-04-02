/**
 * PageRenderer
 *
 * WHY: The renderPage() switch in App.jsx had two serious problems:
 *
 * 1. COUPLING: It lived inside App.jsx, so adding a new page meant
 *    editing the same file that holds all 32 state declarations.
 *    High risk of accidentally breaking state.
 *
 * 2. PROPS EXPLOSION: Every page got ALL props passed manually.
 *    Some modules received 15+ props; most used 3-4.
 *
 * WHAT THIS DOES:
 * - Owns ONLY the routing logic (which component to render)
 * - Reads `page` from NavigationContext — no prop needed
 * - Still receives all business data as props (Step 3 moves this to stores)
 * - Each case is explicit about what it passes — no spread `{...props}`
 *
 * STEP 3 MIGRATION PATH:
 * Each `case` block will be replaced by a module that reads its own
 * store slices directly. PageRenderer will shrink to a simple switch
 * with no props at all.
 */

import { lazy } from 'react';
import { useNavigation } from '../context/NavigationContext';
import { useAuth }       from '../context/AuthContext';
import { getCurrentPeriod } from '../stores/dataLifecycle.js';

// WHY lazy: code-splitting — each module loads only when navigated to.
// This was already in App.jsx; we preserve it here.
const Dashboard         = lazy(() => import('../modules/Dashboard'));
const ItemMaster        = lazy(() => import('../modules/ItemMaster'));
const RecipeManagement  = lazy(() => import('../modules/RecipeManagement'));
const Sales             = lazy(() => import('../modules/Sales'));
const Waste             = lazy(() => import('../modules/Waste'));
const SupplierManagement= lazy(() => import('../modules/SupplierManagement'));
const BranchManagement  = lazy(() => import('../modules/BranchManagement'));
const Transfers         = lazy(() => import('../modules/Transfers'));
const BalanceManagement = lazy(() => import('../modules/BalanceManagement'));
const ShortOverReport   = lazy(() => import('../modules/ShortOverReport'));
const CashSalesModule   = lazy(() => import('../modules/CashSalesModule'));
const ExpensesModule    = lazy(() => import('../modules/ExpensesModule'));
const HRModule          = lazy(() => import('../modules/HRModule'));
const TreasuryModule    = lazy(() => import('../modules/TreasuryModule'));
const CashFlowReport    = lazy(() => import('../modules/CashFlowReport'));
const ActivityLog       = lazy(() => import('../modules/ActivityLog'));
const UserManagement    = lazy(() => import('../modules/UserManagement'));
const WarehouseModule   = lazy(() => import('../modules/WarehouseModule'));
const BranchReceipts    = lazy(() => import('../modules/BranchReceipts'));
const DeptTransfers     = lazy(() => import('../modules/DeptTransfers'));
const OperationsSetup   = lazy(() => import('../modules/OperationsSetup'));
const SettingsModule    = lazy(() => import('../modules/SettingsModule'));
const DatabaseSettings  = lazy(() => import('../modules/DatabaseSettings'));
const SalesAnalytics    = lazy(() => import('../modules/SalesAnalytics'));
const PayrollClosing    = lazy(() => import('../modules/PayrollClosing'));
const AuditLogViewer   = lazy(() => import('../modules/AuditLogViewer'));
const PostingLog       = lazy(() => import('../modules/posting/PostingLog'));
const ProfitLoss       = lazy(() => import('../modules/pl/ProfitLoss'));
const PeriodClosing    = lazy(() => import('../modules/closing/PeriodClosing'));
const JournalViewer   = lazy(() => import('../modules/warehouse/JournalViewer'));
const CashLedger       = lazy(() => import('../modules/ledger/CashLedger'));
const SupplierLedger   = lazy(() => import('../modules/ledger/SupplierLedger'));
const ManufacturingModule    = lazy(() => import('../modules/manufacturing/ManufacturingModule'));
const WarehouseTransferModule  = lazy(() => import('../modules/warehouse/WarehouseTransferModule'));
const WarehouseManagementPage  = lazy(() => import('../modules/warehouse/WarehouseManagement'));

export default function PageRenderer(props) {
  const { page, navigateTo } = useNavigation();
  const { canAccess, currentUser, isAdmin } = useAuth();

  // Guard — pages that require explicit admin access
  if ((page === 'activitylog' || page === 'usermgmt') && !canAccess(page)) {
    return null;
  }

  // Destructure only what PageRenderer distributes — clearer than spread
  const {
    items, setItems, recipes, setRecipes,
    purchases, setPurchases, sales, setSales,
    waste, setWaste, transfers, setTransfers,
    balances, setBalances, branches, setBranches,
    branchFilter, setBranchFilter,
    calc, onPrint, addLog,
    salesEntries, setSalesEntries,
    suppliers, setSuppliers,
    supplierReceipts, setSupplierReceipts,
    supplierPayments, setSupplierPayments,
    cashSales, setCashSales,
    otherIncome, setOtherIncome,
    expenses, setExpenses,
    employees, setEmployees,
    loans, setLoans,
    payroll, setPayroll,
    branchVaultBalances, mainVaultBalance,
    vaultTx, setVaultTx,
    mainVaultTx, setMainVaultTx,
    inbound, setInbound,
    outbound, setOutbound,
    inventory, setInventory,
    inventoryArchive, addInventoryRecord, updateInventoryRecord, removeInventoryRecord,
    departments, addDepartment,
    deptTransfers, setDeptTransfers,
    periods, setPeriods,
    itemCategories, setItemCategories,
    costingMethod, setCostingMethod,
    theme, setTheme,
    getAppState, onRestore,
    logs,
    users, addUser, updateUser, deleteUser, toggleActive, setPermissions,
  } = props;

  switch (page) {
    case 'dashboard':
      return (
        <Dashboard
          items={items} recipes={recipes} purchases={purchases} sales={sales}
          waste={waste} transfers={transfers} balances={balances}
          branches={branches} setBranches={setBranches}
          branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          calc={calc} onPrint={onPrint} addLog={addLog} currentUser={currentUser}
          salesEntries={salesEntries} setSalesEntries={setSalesEntries}
          setItems={setItems} setRecipes={setRecipes}
          setPurchases={setPurchases} setSales={setSales}
          setWaste={setWaste} setTransfers={setTransfers} setBalances={setBalances}
          cashSales={cashSales}
          branchVaultBalances={branchVaultBalances}
        />
      );

    case 'operations_setup':
      return (
        <OperationsSetup
          suppliers={suppliers} setSuppliers={setSuppliers}
        />
      );

    case 'items':
      return (
        <ItemMaster
          items={items} setItems={setItems}
          suppliers={suppliers} setSuppliers={setSuppliers} onPrint={onPrint}
          addLog={addLog} currentUser={currentUser}
          itemCategories={itemCategories} setItemCategories={setItemCategories}
          recipes={recipes} purchases={purchases} transfers={transfers}
        />
      );

    case 'recipes':
      return (
        <RecipeManagement
          recipes={recipes} setRecipes={setRecipes}
          items={items} setItems={setItems}
          calc={calc} onPrint={onPrint}
          itemCategories={itemCategories}
        />
      );

    case 'sales':
      return (
        <Sales
          items={items} recipes={recipes} purchases={purchases} setPurchases={setPurchases}
          sales={sales} setSales={setSales} waste={waste} setWaste={setWaste}
          transfers={transfers} setTransfers={setTransfers}
          balances={balances} setBalances={setBalances}
          branches={branches} setBranches={setBranches}
          branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          calc={calc} onPrint={onPrint} addLog={addLog} currentUser={currentUser}
          salesEntries={salesEntries} setSalesEntries={setSalesEntries}
        />
      );

    case 'waste':
      return (
        <Waste
          waste={waste} setWaste={setWaste}
          items={items} branches={branches} setBranches={setBranches}
          branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          addLog={addLog} currentUser={currentUser} onPrint={onPrint}
          purchases={purchases} setPurchases={setPurchases}
          sales={sales} setSales={setSales}
          transfers={transfers} setTransfers={setTransfers}
          balances={balances} setBalances={setBalances}
          recipes={recipes} calc={calc} salesEntries={salesEntries} setSalesEntries={setSalesEntries}
        />
      );

    case 'suppliers':
      return (
        <SupplierManagement
          suppliers={suppliers} setSuppliers={setSuppliers}
          supplierReceipts={supplierReceipts} setSupplierReceipts={setSupplierReceipts}
          supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
          purchases={purchases} branches={branches}
          branchVaultBalances={branchVaultBalances}
          onPrint={onPrint} addLog={addLog} currentUser={currentUser}
        />
      );

    case 'branches_mgmt':
      return (
        <BranchManagement
          branches={branches} setBranches={setBranches} onPrint={onPrint}
        />
      );

    case 'transfers':
      return (
        <Transfers
          transfers={transfers} setTransfers={setTransfers}
          items={items} branches={branches}
          inbound={inbound} outbound={outbound}
          onPrint={onPrint} addLog={addLog} currentUser={currentUser}
        />
      );

    case 'balances':
      return (
        <BalanceManagement
          balances={balances} setBalances={setBalances}
          items={items} branches={branches}
          sales={sales} waste={waste} transfers={transfers} inbound={inbound}
          onPrint={onPrint} addLog={addLog} currentUser={currentUser} calc={calc}
        />
      );

    case 'period_closing':
      return (
        <PeriodClosing
          balances={balances} setBalances={setBalances}
          items={items} branches={branches}
          sales={sales} waste={waste} transfers={transfers} inbound={inbound}
          calc={calc}
          addLog={addLog} currentUser={currentUser}
        />
      );

    case 'report':
      return (
        <ShortOverReport
          calc={calc} costingMethod={costingMethod} setCostingMethod={setCostingMethod}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          balances={balances} setBalances={setBalances}
          items={items} purchases={purchases} sales={sales}
          waste={waste} transfers={transfers} inbound={inbound} recipes={recipes}
          deptTransfers={deptTransfers}
          onPrint={onPrint} onBack={() => navigateTo('dashboard')}
          addLog={addLog} currentUser={currentUser}
        />
      );

    case 'cashsales':
      return (
        <CashSalesModule
          cashSales={cashSales} setCashSales={setCashSales}
          otherIncome={otherIncome} setOtherIncome={setOtherIncome}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          onPrint={onPrint}
        />
      );

    case 'expenses':
      return (
        <ExpensesModule
          expenses={expenses} setExpenses={setExpenses}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          onPrint={onPrint} addLog={addLog} currentUser={currentUser}
          branchVaultBalances={branchVaultBalances}
        />
      );

    case 'hr':
      return (
        <HRModule
          employees={employees} setEmployees={setEmployees}
          loans={loans} setLoans={setLoans}
          payroll={payroll} setPayroll={setPayroll}
          branches={branches} setBranches={setBranches}
          onPrint={onPrint} addLog={addLog} currentUser={currentUser}
        />
      );

    case 'treasury':
      return (
        <TreasuryModule
          cashSales={cashSales} otherIncome={otherIncome}
          expenses={expenses}
          supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
          suppliers={suppliers} supplierReceipts={supplierReceipts}
          payroll={payroll} loans={loans}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          branchVaultBalances={branchVaultBalances} mainVaultBalance={mainVaultBalance}
          vaultTx={vaultTx} setVaultTx={setVaultTx}
          mainVaultTx={mainVaultTx} setMainVaultTx={setMainVaultTx}
          isAdmin={isAdmin}
        />
      );

    case 'cashflow':
      return (
        <CashFlowReport
          cashSales={cashSales} otherIncome={otherIncome}
          expenses={expenses} supplierPayments={supplierPayments}
          payroll={payroll} loans={loans}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          onBack={() => navigateTo('dashboard')}
        />
      );

    case 'audit_trail':
      return <AuditLogViewer currentUser={currentUser} />;

    case 'manufacturing':
      return (
        <ManufacturingModule addLog={addLog} currentUser={currentUser} />
      );

    case 'cash_ledger':
      return (
        <CashLedger branches={branches} />
      );

    case 'supplier_ledger':
      return (
        <SupplierLedger branches={branches} />
      );

    case 'pl_report':
      return (
        <ProfitLoss
          branches={branches}
        />
      );

    case 'posting_log':
      return (
        <PostingLog
          waste={waste}
          transfers={transfers}
          inbound={inbound}
          outbound={outbound}
          branches={branches}
          items={items}
        />
      );

    case 'activitylog':
      return (
        <ActivityLog logs={logs} currentUser={currentUser} branches={branches} />
      );

    case 'warehouse_mgmt':
      return (
        <WarehouseManagementPage
          addLog={addLog} currentUser={currentUser}
        />
      );

    case 'warehouse_transfer':
      return (
        <WarehouseTransferModule
          addLog={addLog} currentUser={currentUser}
        />
      );

    case 'warehouse':
      return (
        <WarehouseModule
          items={items} setItems={setItems}
          recipes={recipes} setRecipes={setRecipes}
          suppliers={suppliers} setSuppliers={setSuppliers}
          inbound={inbound} setInbound={setInbound}
          outbound={outbound} setOutbound={setOutbound}
          inventory={inventory} setInventory={setInventory}
          balances={balances} setBalances={setBalances}
          periods={periods} setPeriods={setPeriods}
          branches={branches} addLog={addLog} currentUser={currentUser}
          supplierReceipts={supplierReceipts} setSupplierReceipts={setSupplierReceipts}
          branchVaultBalances={branchVaultBalances}
          vaultTx={vaultTx} setVaultTx={setVaultTx}
          inventoryArchive={inventoryArchive}
          addInventoryRecord={addInventoryRecord}
          updateInventoryRecord={updateInventoryRecord}
          removeInventoryRecord={removeInventoryRecord}
          departments={departments}
          addDepartment={addDepartment}
        />
      );

    case 'inventory_journal':
      return (
        <JournalViewer
          currentUser={currentUser}
        />
      );

    case 'branch_receipts':
      return (
        <BranchReceipts
          outbound={outbound} setOutbound={setOutbound}
          purchases={purchases} setPurchases={setPurchases}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter}
          items={items} departments={departments} addLog={addLog} currentUser={currentUser}
        />
      );

    case 'dept_transfers':
      return (
        <DeptTransfers
          deptTransfers={deptTransfers} setDeptTransfers={setDeptTransfers}
          items={items} setItems={setItems} departments={departments}
          addLog={addLog} currentUser={currentUser}
        />
      );

    case 'settings':
      return (
        <SettingsModule
          appState={getAppState()} onRestore={onRestore}
          currentUser={currentUser} theme={theme} setTheme={setTheme}
        />
      );

    case 'database':
      return <DatabaseSettings />;

    case 'salesanalytics':
      return (
        <SalesAnalytics
          salesEntries={salesEntries} setSalesEntries={setSalesEntries}
          recipes={recipes} branches={branches}
          branchFilter={branchFilter} setBranchFilter={setBranchFilter}
        />
      );

    case 'payroll_closing':
      return <PayrollClosing />;

    case 'usermgmt':
      return (
        <UserManagement
          users={users} addUser={addUser} updateUser={updateUser}
          deleteUser={deleteUser} toggleActive={toggleActive}
          setPermissions={setPermissions} currentUserId={currentUser}
        />
      );

    default:
      return null;
  }
}
