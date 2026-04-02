-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 4: Indexes (Performance Optimization)
-- ============================================================

USE OCashDB;
GO

PRINT 'Creating indexes...';

-- ── Branches ─────────────────────────────────────────────────
CREATE INDEX IX_Branches_IsActive ON dbo.Branches (IsActive) INCLUDE (Name, City);
GO

-- ── Items ────────────────────────────────────────────────────
CREATE INDEX IX_Items_Category   ON dbo.Items (CategoryID) INCLUDE (Name, UOM, StandardCost);
CREATE INDEX IX_Items_Name       ON dbo.Items (Name);   -- Arabic search
CREATE INDEX IX_Items_IsActive   ON dbo.Items (IsActive) INCLUDE (ItemID, Name);
GO

-- ── Recipes ──────────────────────────────────────────────────
CREATE INDEX IX_Recipes_Name     ON dbo.Recipes (Name);
CREATE INDEX IX_Recipes_Active   ON dbo.Recipes (IsActive) INCLUDE (RecipeID, Name, SellingPrice);
GO

-- ── RecipeIngredients ────────────────────────────────────────
CREATE INDEX IX_RI_ItemID        ON dbo.RecipeIngredients (ItemID) INCLUDE (RecipeID, Qty);
GO

-- ── Suppliers ────────────────────────────────────────────────
CREATE INDEX IX_Suppliers_Name   ON dbo.Suppliers (Name);
CREATE INDEX IX_Suppliers_Active ON dbo.Suppliers (IsActive);
GO

-- ── InventoryBalances ────────────────────────────────────────
CREATE INDEX IX_IB_Branch_Period ON dbo.InventoryBalances (BranchID, PeriodYear, PeriodMonth)
    INCLUDE (ItemID, OpenQty, OpenValue, CloseQty, CloseValue);
CREATE INDEX IX_IB_Item          ON dbo.InventoryBalances (ItemID);
GO

-- ── Sales ────────────────────────────────────────────────────
CREATE INDEX IX_Sales_Date       ON dbo.Sales (SaleDate)     INCLUDE (BranchID, RecipeID, Qty, IsPosted);
CREATE INDEX IX_Sales_Branch     ON dbo.Sales (BranchID)     INCLUDE (SaleDate, RecipeID, Qty, IsPosted);
CREATE INDEX IX_Sales_Recipe     ON dbo.Sales (RecipeID)     INCLUDE (SaleDate, Qty, IsPosted);
CREATE INDEX IX_Sales_Posted     ON dbo.Sales (IsPosted)     INCLUDE (SaleDate, BranchID, RecipeID);
-- Composite for the CalcEngine query (branch + posted + date range)
CREATE INDEX IX_Sales_BranchPostedDate ON dbo.Sales (BranchID, IsPosted, SaleDate)
    INCLUDE (RecipeID, Qty);
GO

-- ── Waste ────────────────────────────────────────────────────
CREATE INDEX IX_Waste_Date       ON dbo.Waste (WasteDate)   INCLUDE (BranchID, ItemID, Qty);
CREATE INDEX IX_Waste_Branch     ON dbo.Waste (BranchID)    INCLUDE (WasteDate, ItemID, Qty);
CREATE INDEX IX_Waste_Item       ON dbo.Waste (ItemID)      INCLUDE (WasteDate, Qty);
GO

-- ── Transfers ────────────────────────────────────────────────
CREATE INDEX IX_TR_Date          ON dbo.Transfers (TransferDate) INCLUDE (FromBranchID, ToBranchID, ItemID, Qty);
CREATE INDEX IX_TR_FromBranch    ON dbo.Transfers (FromBranchID) INCLUDE (TransferDate, ItemID, Qty);
CREATE INDEX IX_TR_ToBranch      ON dbo.Transfers (ToBranchID)   INCLUDE (TransferDate, ItemID, Qty);
CREATE INDEX IX_TR_Item          ON dbo.Transfers (ItemID)       INCLUDE (TransferDate, Qty, UnitCost);
GO

-- ── WarehouseInbound ─────────────────────────────────────────
CREATE INDEX IX_WI_Date          ON dbo.WarehouseInbound (InboundDate) INCLUDE (BranchID, SupplierID, ItemID, Qty, UnitCost);
CREATE INDEX IX_WI_Branch        ON dbo.WarehouseInbound (BranchID)    INCLUDE (InboundDate, ItemID, Qty);
CREATE INDEX IX_WI_Supplier      ON dbo.WarehouseInbound (SupplierID)  INCLUDE (InboundDate, Amount);
CREATE INDEX IX_WI_Item          ON dbo.WarehouseInbound (ItemID)      INCLUDE (InboundDate, Qty, UnitCost);
GO

-- ── WarehouseOutbound ────────────────────────────────────────
CREATE INDEX IX_WO_Branch        ON dbo.WarehouseOutbound (BranchID)     INCLUDE (OutboundDate, ItemID, Qty);
CREATE INDEX IX_WO_Status        ON dbo.WarehouseOutbound (Status)       INCLUDE (OutboundDate, BranchID, ItemID);
GO

-- ── SupplierReceipts ─────────────────────────────────────────
CREATE INDEX IX_SR_Supplier      ON dbo.SupplierReceipts (SupplierID) INCLUDE (ReceiptDate, Amount, PaidStatus);
CREATE INDEX IX_SR_Date          ON dbo.SupplierReceipts (ReceiptDate);
CREATE INDEX IX_SR_PaidStatus    ON dbo.SupplierReceipts (PaidStatus) INCLUDE (SupplierID, Amount);
GO

-- ── SupplierPayments ─────────────────────────────────────────
CREATE INDEX IX_SP_Supplier      ON dbo.SupplierPayments (SupplierID) INCLUDE (PaymentDate, Amount);
CREATE INDEX IX_SP_Date          ON dbo.SupplierPayments (PaymentDate);
GO

-- ── CashSales ────────────────────────────────────────────────
CREATE INDEX IX_CSales_Date      ON dbo.CashSales (SaleDate)  INCLUDE (BranchID, Amount, Method);
CREATE INDEX IX_CSales_Branch    ON dbo.CashSales (BranchID)  INCLUDE (SaleDate, Amount);
GO

-- ── Expenses ─────────────────────────────────────────────────
CREATE INDEX IX_EX_Date          ON dbo.Expenses (ExpenseDate) INCLUDE (BranchID, Category, Amount);
CREATE INDEX IX_EX_Branch        ON dbo.Expenses (BranchID)    INCLUDE (ExpenseDate, Category, Amount);
CREATE INDEX IX_EX_Category      ON dbo.Expenses (Category)    INCLUDE (ExpenseDate, Amount);
GO

-- ── VaultTransactions ────────────────────────────────────────
CREATE INDEX IX_VT_Branch        ON dbo.VaultTransactions (BranchID)     INCLUDE (TxDate, Direction, Amount);
CREATE INDEX IX_VT_Date          ON dbo.VaultTransactions (TxDate)       INCLUDE (BranchID, Direction, Amount);
CREATE INDEX IX_VT_MainVault     ON dbo.VaultTransactions (IsMainVault)  INCLUDE (TxDate, Direction, Amount);
GO

-- ── Employees ────────────────────────────────────────────────
CREATE INDEX IX_EMP_Branch       ON dbo.Employees (BranchID) INCLUDE (Name, JobTitle, Status);
CREATE INDEX IX_EMP_Status       ON dbo.Employees (Status);
GO

-- ── Payroll ──────────────────────────────────────────────────
CREATE INDEX IX_PR_Employee      ON dbo.Payroll (EmployeeID) INCLUDE (PayMonth, NetSalary, IsPaid);
CREATE INDEX IX_PR_Month         ON dbo.Payroll (PayMonth)   INCLUDE (EmployeeID, NetSalary, IsPaid);
GO

-- ── ActivityLog ──────────────────────────────────────────────
CREATE INDEX IX_AL_DateTime      ON dbo.ActivityLog (LogDateTime DESC)  INCLUDE (UserID, Action, Module);
CREATE INDEX IX_AL_User          ON dbo.ActivityLog (UserID)            INCLUDE (LogDateTime, Action, Module);
CREATE INDEX IX_AL_Module        ON dbo.ActivityLog (Module)            INCLUDE (LogDateTime, Action);
CREATE INDEX IX_AL_Date          ON dbo.ActivityLog (LogDate DESC);
GO

PRINT 'All indexes created successfully.';
