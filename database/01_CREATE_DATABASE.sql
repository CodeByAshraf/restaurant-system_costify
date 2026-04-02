-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 1: Database + Core Configuration Tables
-- Compatible: SQL Server 2016+ / Azure SQL
-- Collation: Arabic_CI_AS (supports Arabic text)
-- ============================================================

USE master;
GO

-- ── Create Database ──────────────────────────────────────────
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'OCashDB')
BEGIN
    CREATE DATABASE OCashDB
    COLLATE Arabic_CI_AS;
    PRINT 'Database OCashDB created.';
END
ELSE
    PRINT 'Database OCashDB already exists.';
GO

USE OCashDB;
GO

-- ── Enable snapshot isolation (prevents dirty reads) ─────────
ALTER DATABASE OCashDB SET READ_COMMITTED_SNAPSHOT ON;
ALTER DATABASE OCashDB SET ALLOW_SNAPSHOT_ISOLATION ON;
GO

-- ============================================================
-- SCHEMA: dbo (default)
-- ============================================================

-- ── 1. Branches (الفروع) ─────────────────────────────────────
IF OBJECT_ID('dbo.Branches', 'U') IS NULL
CREATE TABLE dbo.Branches (
    BranchID    NVARCHAR(20)  NOT NULL,
    Name        NVARCHAR(100) NOT NULL,
    City        NVARCHAR(100) NULL,
    Manager     NVARCHAR(100) NULL,
    Phone       NVARCHAR(20)  NULL,
    Address     NVARCHAR(250) NULL,
    IsActive    BIT           NOT NULL DEFAULT 1,
    CreatedAt   DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt   DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Branches PRIMARY KEY (BranchID),
    CONSTRAINT CHK_BranchID CHECK (BranchID NOT LIKE '%[^A-Z0-9-]%')
);
GO

-- ── 2. Item Categories (أقسام الأصناف) ───────────────────────
IF OBJECT_ID('dbo.ItemCategories', 'U') IS NULL
CREATE TABLE dbo.ItemCategories (
    CategoryID   INT           NOT NULL IDENTITY(1,1),
    Name         NVARCHAR(50)  NOT NULL,
    SortOrder    INT           NOT NULL DEFAULT 0,
    IsActive     BIT           NOT NULL DEFAULT 1,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_ItemCategories PRIMARY KEY (CategoryID),
    CONSTRAINT UQ_ItemCategories_Name UNIQUE (Name)
);
GO

-- ── 3. Units of Measure (وحدات القياس) ───────────────────────
IF OBJECT_ID('dbo.UOM', 'U') IS NULL
CREATE TABLE dbo.UOM (
    UOMID        INT           NOT NULL IDENTITY(1,1),
    Code         NVARCHAR(20)  NOT NULL,
    Name         NVARCHAR(50)  NOT NULL,
    CONSTRAINT PK_UOM PRIMARY KEY (UOMID),
    CONSTRAINT UQ_UOM_Code UNIQUE (Code)
);
GO

-- ── 4. Items / Raw Materials (الأصناف والمواد الخام) ──────────
IF OBJECT_ID('dbo.Items', 'U') IS NULL
CREATE TABLE dbo.Items (
    ItemID       NVARCHAR(20)  NOT NULL,
    Name         NVARCHAR(150) NOT NULL,
    CategoryID   INT           NULL,
    UOM          NVARCHAR(20)  NOT NULL DEFAULT N'كجم',
    StandardCost DECIMAL(18,4) NOT NULL DEFAULT 0,
    IsActive     BIT           NOT NULL DEFAULT 1,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Items    PRIMARY KEY (ItemID),
    CONSTRAINT FK_Items_Category FOREIGN KEY (CategoryID)
        REFERENCES dbo.ItemCategories(CategoryID) ON DELETE SET NULL,
    CONSTRAINT CHK_Items_Cost CHECK (StandardCost >= 0)
);
GO

-- ── 5. Suppliers (الموردون) ───────────────────────────────────
IF OBJECT_ID('dbo.Suppliers', 'U') IS NULL
CREATE TABLE dbo.Suppliers (
    SupplierID   NVARCHAR(20)  NOT NULL,
    Name         NVARCHAR(150) NOT NULL,
    ContactName  NVARCHAR(100) NULL,
    Phone        NVARCHAR(30)  NULL,
    Email        NVARCHAR(150) NULL,
    Address      NVARCHAR(250) NULL,
    Category     NVARCHAR(50)  NULL,
    IsActive     BIT           NOT NULL DEFAULT 1,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Suppliers PRIMARY KEY (SupplierID),
    CONSTRAINT CHK_Suppliers_Email CHECK (Email IS NULL OR Email LIKE '%@%.%')
);
GO

-- ── 6. Supplier ↔ Item link (الأصناف المرتبطة بالمورد) ────────
IF OBJECT_ID('dbo.SupplierItems', 'U') IS NULL
CREATE TABLE dbo.SupplierItems (
    SupplierID   NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    IsPreferred  BIT           NOT NULL DEFAULT 0,
    CONSTRAINT PK_SupplierItems  PRIMARY KEY (SupplierID, ItemID),
    CONSTRAINT FK_SI_Supplier FOREIGN KEY (SupplierID)
        REFERENCES dbo.Suppliers(SupplierID) ON DELETE CASCADE,
    CONSTRAINT FK_SI_Item     FOREIGN KEY (ItemID)
        REFERENCES dbo.Items(ItemID) ON DELETE CASCADE
);
GO

-- ── 7. Recipes / Menu Items (الوصفات والقائمة) ───────────────
IF OBJECT_ID('dbo.Recipes', 'U') IS NULL
CREATE TABLE dbo.Recipes (
    RecipeID      NVARCHAR(20)  NOT NULL,
    Name          NVARCHAR(150) NOT NULL,
    SellingPrice  DECIMAL(18,2) NOT NULL DEFAULT 0,
    Category      NVARCHAR(50)  NULL,
    IsActive      BIT           NOT NULL DEFAULT 1,
    Notes         NVARCHAR(500) NULL,
    CreatedAt     DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt     DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Recipes PRIMARY KEY (RecipeID),
    CONSTRAINT CHK_Recipes_Price CHECK (SellingPrice >= 0)
);
GO

-- ── 8. Recipe Ingredients (مكونات الوصفة) ───────────────────
IF OBJECT_ID('dbo.RecipeIngredients', 'U') IS NULL
CREATE TABLE dbo.RecipeIngredients (
    RecipeID     NVARCHAR(20)  NOT NULL,
    ItemID       NVARCHAR(20)  NOT NULL,
    Qty          DECIMAL(18,4) NOT NULL,
    SortOrder    INT           NOT NULL DEFAULT 0,
    CONSTRAINT PK_RecipeIngredients PRIMARY KEY (RecipeID, ItemID),
    CONSTRAINT FK_RI_Recipe FOREIGN KEY (RecipeID)
        REFERENCES dbo.Recipes(RecipeID) ON DELETE CASCADE,
    CONSTRAINT FK_RI_Item   FOREIGN KEY (ItemID)
        REFERENCES dbo.Items(ItemID),
    CONSTRAINT CHK_RI_Qty   CHECK (Qty > 0)
);
GO
