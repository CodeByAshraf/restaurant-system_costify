-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 2: Operations Tables
-- (Inventory, Sales, Waste, Transfers, Warehouse)
-- ============================================================

USE OCashDB;
GO

-- ── 9. Inventory Balances (أرصدة المخزون) ────────────────────
-- Stores opening/closing balances per branch per period
IF OBJECT_ID('dbo.InventoryBalances', 'U') IS NULL
CREATE TABLE dbo.InventoryBalances (
    BalanceID    INT           NOT NULL IDENTITY(1,1),
    BranchID     NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    PeriodYear   SMALLINT      NOT NULL,
    PeriodMonth  TINYINT       NOT NULL,  -- 1-12; 0 = custom period
    OpenQty      DECIMAL(18,4) NOT NULL DEFAULT 0,
    OpenValue    DECIMAL(18,2) NOT NULL DEFAULT 0,
    CloseQty     DECIMAL(18,4) NOT NULL DEFAULT 0,
    CloseValue   DECIMAL(18,2) NOT NULL DEFAULT 0,
    UpdatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_InventoryBalances PRIMARY KEY (BalanceID),
    CONSTRAINT UQ_InventoryBalances UNIQUE (BranchID, ItemID, PeriodYear, PeriodMonth),
    CONSTRAINT FK_IB_Branch FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_IB_Item   FOREIGN KEY (ItemID)   REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_IB_Month CHECK (PeriodMonth BETWEEN 0 AND 12),
    CONSTRAINT CHK_IB_Year  CHECK (PeriodYear  BETWEEN 2000 AND 2100)
);
GO

-- ── 10. Sales (المبيعات) ──────────────────────────────────────
IF OBJECT_ID('dbo.Sales', 'U') IS NULL
CREATE TABLE dbo.Sales (
    SaleID       NVARCHAR(30)  NOT NULL,
    SaleDate     DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    RecipeID     NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,2) NOT NULL DEFAULT 0,
    IsPosted     BIT           NOT NULL DEFAULT 0,
    PostedAt     DATETIME2     NULL,
    PostedBy     NVARCHAR(50)  NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_Sales PRIMARY KEY (SaleID),
    CONSTRAINT FK_Sales_Branch FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_Sales_Recipe FOREIGN KEY (RecipeID) REFERENCES dbo.Recipes(RecipeID),
    CONSTRAINT CHK_Sales_Qty   CHECK (Qty >= 0),
    CONSTRAINT CHK_Sales_Posted CHECK (IsPosted = 0 OR (IsPosted = 1 AND PostedAt IS NOT NULL))
);
GO

-- ── 11. Waste / Adjustments (الهدر والتسويات) ────────────────
IF OBJECT_ID('dbo.Waste', 'U') IS NULL
CREATE TABLE dbo.Waste (
    WasteID      NVARCHAR(20)  NOT NULL,
    WasteDate    DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,4) NOT NULL,
    Reason       NVARCHAR(100) NULL,
    IsTransferred BIT          NOT NULL DEFAULT 0,
    TransferredAt DATETIME2    NULL,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_Waste PRIMARY KEY (WasteID),
    CONSTRAINT FK_Waste_Branch FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_Waste_Item   FOREIGN KEY (ItemID)   REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_Waste_Qty   CHECK (Qty > 0)
);
GO

-- ── 12. Transfers (التحويلات بين الفروع) ──────────────────────
IF OBJECT_ID('dbo.Transfers', 'U') IS NULL
CREATE TABLE dbo.Transfers (
    TransferID   NVARCHAR(20)  NOT NULL,
    TransferDate DATE          NOT NULL,
    FromBranchID NVARCHAR(20)  NOT NULL,
    ToBranchID   NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,4) NOT NULL,
    UnitCost     DECIMAL(18,4) NOT NULL DEFAULT 0,
    TotalValue   AS (Qty * UnitCost) PERSISTED,
    Notes        NVARCHAR(500) NULL,
    Status       NVARCHAR(20)  NOT NULL DEFAULT N'confirmed'
                 CHECK (Status IN (N'pending', N'confirmed', N'cancelled')),
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_Transfers PRIMARY KEY (TransferID),
    CONSTRAINT FK_TR_FromBranch FOREIGN KEY (FromBranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_TR_ToBranch   FOREIGN KEY (ToBranchID)   REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_TR_Item       FOREIGN KEY (ItemID)        REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_TR_Qty       CHECK (Qty > 0),
    CONSTRAINT CHK_TR_Branches  CHECK (FromBranchID <> ToBranchID)
);
GO

-- ── 13. Warehouse Inbound / Purchases (وارد المخازن) ──────────
IF OBJECT_ID('dbo.WarehouseInbound', 'U') IS NULL
CREATE TABLE dbo.WarehouseInbound (
    InboundID    NVARCHAR(20)  NOT NULL,
    InboundDate  DATE          NOT NULL,
    SupplierID   NVARCHAR(20)  NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,4) NOT NULL,
    UnitCost     DECIMAL(18,4) NOT NULL,
    TotalCost    AS (Qty * UnitCost) PERSISTED,
    InvoiceNo    NVARCHAR(50)  NULL,
    PaymentType  NVARCHAR(10)  NOT NULL DEFAULT N'cash'
                 CHECK (PaymentType IN (N'cash', N'credit')),
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_WarehouseInbound PRIMARY KEY (InboundID),
    CONSTRAINT FK_WI_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.Suppliers(SupplierID),
    CONSTRAINT FK_WI_Branch   FOREIGN KEY (BranchID)   REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_WI_Item     FOREIGN KEY (ItemID)      REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_WI_Qty     CHECK (Qty > 0),
    CONSTRAINT CHK_WI_Cost    CHECK (UnitCost >= 0)
);
GO

-- ── 14. Warehouse Outbound (صادر المخازن للفروع) ─────────────
IF OBJECT_ID('dbo.WarehouseOutbound', 'U') IS NULL
CREATE TABLE dbo.WarehouseOutbound (
    OutboundID   NVARCHAR(20)  NOT NULL,
    OutboundDate DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,4) NOT NULL,
    UnitCost     DECIMAL(18,4) NOT NULL DEFAULT 0,
    TotalCost    AS (Qty * UnitCost) PERSISTED,
    Notes        NVARCHAR(500) NULL,
    Status       NVARCHAR(20)  NOT NULL DEFAULT N'pending'
                 CHECK (Status IN (N'pending', N'confirmed', N'cancelled')),
    ConfirmedAt  DATETIME2     NULL,
    ConfirmedBy  NVARCHAR(50)  NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_WarehouseOutbound PRIMARY KEY (OutboundID),
    CONSTRAINT FK_WO_Branch FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT FK_WO_Item   FOREIGN KEY (ItemID)   REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_WO_Qty   CHECK (Qty > 0)
);
GO
