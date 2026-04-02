# O-Cash v5.0 — SQL Server Database

## Quick Start

```bash
# Option 1: SQL Server Management Studio (SSMS)
# Open 00_RUN_ALL.sql → Execute (F5)

# Option 2: sqlcmd
sqlcmd -S localhost -U sa -P YourPassword -i 00_RUN_ALL.sql
```

## Files

| File | Description |
|------|-------------|
| `00_RUN_ALL.sql` | Master script — runs all files in order |
| `01_CREATE_DATABASE.sql` | Database + core tables (Branches, Items, Suppliers, Recipes) |
| `02_OPERATIONS_TABLES.sql` | Operations (Sales, Waste, Transfers, Warehouse) |
| `03_FINANCE_HR_TABLES.sql` | Finance, HR, Vault, Users, Activity Log |
| `04_INDEXES.sql` | Performance indexes (40+ indexes) |
| `05_VIEWS.sql` | Reporting views |
| `06_STORED_PROCEDURES.sql` | Business logic stored procedures |
| `07_SEED_DATA.sql` | Initial data (branches, items, recipes, employees...) |

## Tables (25 total)

### Core
| Table | Arabic | Description |
|-------|--------|-------------|
| `Branches` | الفروع | Restaurant branches |
| `ItemCategories` | أقسام الأصناف | Raw material categories |
| `UOM` | وحدات القياس | Units of measure |
| `Items` | الأصناف | Raw materials |
| `Suppliers` | الموردون | Suppliers |
| `SupplierItems` | أصناف المورد | Supplier–item links |
| `Recipes` | الوصفات | Menu items |
| `RecipeIngredients` | مكونات الوصفة | Recipe–item links |

### Operations
| Table | Arabic | Description |
|-------|--------|-------------|
| `InventoryBalances` | أرصدة المخزون | Opening/closing stock per period |
| `Sales` | المبيعات | Recipe sales (postable) |
| `Waste` | الهدر | Waste & adjustments |
| `Transfers` | التحويلات | Inter-branch transfers |
| `WarehouseInbound` | وارد المخازن | Warehouse purchases |
| `WarehouseOutbound` | صادر المخازن | Outbound to branches |

### Finance
| Table | Arabic | Description |
|-------|--------|-------------|
| `SupplierReceipts` | فواتير الموردين | Supplier invoices |
| `SupplierPayments` | مدفوعات الموردين | Payments to suppliers |
| `CashSales` | المبيعات النقدية | Cash receipts |
| `OtherIncome` | الإيرادات الأخرى | Other income |
| `Expenses` | المصروفات | Branch expenses |
| `VaultTransactions` | حركات الخزنة | Vault in/out |

### HR
| Table | Arabic | Description |
|-------|--------|-------------|
| `Employees` | الموظفون | Employee master |
| `EmployeeLoans` | السلف | Employee loans |
| `Payroll` | المرتبات | Monthly payroll |

### System
| Table | Arabic | Description |
|-------|--------|-------------|
| `SystemUsers` | المستخدمون | App users + permissions |
| `ActivityLog` | سجل النشاط | Full audit trail |

## Views (6 reporting views)

| View | Description |
|------|-------------|
| `vw_RecipeCosts` | Recipe cost + food cost % |
| `vw_SupplierLedger` | Supplier balance ledger |
| `vw_SalesRevenue` | Sales revenue with cost breakdown |
| `vw_ShortOverReport` | Theoretical vs actual stock (core report) |
| `vw_CashFlow` | Unified cash flow statement |
| `vw_HRSummary` | Employee HR summary |

## Stored Procedures (8 SPs)

| SP | Description |
|----|-------------|
| `sp_PostSales` | Post all unposted sales for a branch |
| `sp_TransferInventory` | Atomic inter-branch transfer |
| `sp_ProcessPayroll` | Create payroll + update loan balances |
| `sp_GetBranchCashFlow` | Cash flow by branch and date range |
| `sp_GetShortOverReport` | Short & over report query |
| `sp_LogActivity` | Insert activity log entry |
| `sp_AuthenticateUser` | Fetch user for login (no password) |
| `sp_UpdateLoginStatus` | Update login attempts + lock account |

## Key Design Decisions

### Performance
- **40+ covering indexes** on all frequently-queried columns
- `PERSISTED` computed columns for `TotalCost`, `TotalValue`, `NetSalary`
- `READ_COMMITTED_SNAPSHOT` isolation to prevent lock contention
- Separate indexes for date ranges, branch filters, and status filters

### Security
- Passwords stored as **hash only** — never plain text
- `FailedAttempts` + `LockedUntil` for brute force protection
- `ActivityLog` captures every user action with IP address
- All FK constraints enforce referential integrity

### Scalability
- `InventoryBalances` supports multiple periods (year + month)
- `VaultTransactions` supports both branch vaults and main vault
- `ActivityLog` uses `BIGINT IDENTITY` for high-volume inserts
- Arabic collation (`Arabic_CI_AS`) on the entire database
