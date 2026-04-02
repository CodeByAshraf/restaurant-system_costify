-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 3: Finance, HR, and Logging Tables
-- ============================================================

USE OCashDB;
GO

-- ── 15. Supplier Receipts (فواتير الموردين) ───────────────────
IF OBJECT_ID('dbo.SupplierReceipts', 'U') IS NULL
CREATE TABLE dbo.SupplierReceipts (
    ReceiptID    NVARCHAR(20)  NOT NULL,
    SupplierID   NVARCHAR(20)  NOT NULL,
    ReceiptDate  DATE          NOT NULL,
    InvoiceNo    NVARCHAR(50)  NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    PaymentType  NVARCHAR(10)  NOT NULL DEFAULT N'cash'
                 CHECK (PaymentType IN (N'cash', N'credit')),
    PaidStatus   NVARCHAR(10)  NOT NULL DEFAULT N'unpaid'
                 CHECK (PaidStatus IN (N'paid', N'unpaid', N'partial')),
    Source       NVARCHAR(20)  NOT NULL DEFAULT N'manual'
                 CHECK (Source IN (N'manual', N'inbound')),
    InboundID    NVARCHAR(20)  NULL,   -- FK to WarehouseInbound when source='inbound'
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_SupplierReceipts PRIMARY KEY (ReceiptID),
    CONSTRAINT FK_SR_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.Suppliers(SupplierID),
    CONSTRAINT CHK_SR_Amount  CHECK (Amount > 0)
);
GO

-- ── 16. Supplier Payments (مدفوعات للموردين) ─────────────────
IF OBJECT_ID('dbo.SupplierPayments', 'U') IS NULL
CREATE TABLE dbo.SupplierPayments (
    PaymentID    NVARCHAR(20)  NOT NULL,
    SupplierID   NVARCHAR(20)  NOT NULL,
    BranchID     NVARCHAR(20)  NULL,
    PaymentDate  DATE          NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    Method       NVARCHAR(30)  NOT NULL DEFAULT N'نقدي'
                 CHECK (Method IN (N'نقدي', N'تحويل بنكي', N'محافظ إلكترونية')),
    WalletName   NVARCHAR(50)  NULL,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_SupplierPayments PRIMARY KEY (PaymentID),
    CONSTRAINT FK_SP_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.Suppliers(SupplierID),
    CONSTRAINT FK_SP_Branch   FOREIGN KEY (BranchID)   REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_SP_Amount  CHECK (Amount > 0)
);
GO

-- ── 17. Cash Sales (المبيعات النقدية) ────────────────────────
IF OBJECT_ID('dbo.CashSales', 'U') IS NULL
CREATE TABLE dbo.CashSales (
    CashSaleID   NVARCHAR(20)  NOT NULL,
    SaleDate     DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    Method       NVARCHAR(30)  NOT NULL DEFAULT N'نقدي'
                 CHECK (Method IN (N'نقدي', N'تحويل بنكي', N'محافظ إلكترونية')),
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_CashSales PRIMARY KEY (CashSaleID),
    CONSTRAINT FK_CS_Branch  FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_CS_Amount CHECK (Amount > 0)
);
GO

-- ── 18. Other Income (الإيرادات الأخرى) ──────────────────────
IF OBJECT_ID('dbo.OtherIncome', 'U') IS NULL
CREATE TABLE dbo.OtherIncome (
    IncomeID     NVARCHAR(20)  NOT NULL,
    IncomeDate   DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    Category     NVARCHAR(50)  NULL,
    Description  NVARCHAR(250) NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    Method       NVARCHAR(30)  NOT NULL DEFAULT N'نقدي',
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_OtherIncome PRIMARY KEY (IncomeID),
    CONSTRAINT FK_OI_Branch  FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_OI_Amount CHECK (Amount > 0)
);
GO

-- ── 19. Expenses (المصروفات) ──────────────────────────────────
IF OBJECT_ID('dbo.Expenses', 'U') IS NULL
CREATE TABLE dbo.Expenses (
    ExpenseID    NVARCHAR(20)  NOT NULL,
    ExpenseDate  DATE          NOT NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    Category     NVARCHAR(50)  NOT NULL,
    Description  NVARCHAR(250) NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    Method       NVARCHAR(30)  NOT NULL DEFAULT N'نقدي'
                 CHECK (Method IN (N'نقدي', N'تحويل بنكي', N'محافظ إلكترونية')),
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_Expenses PRIMARY KEY (ExpenseID),
    CONSTRAINT FK_EX_Branch  FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_EX_Amount CHECK (Amount > 0)
);
GO

-- ── 20. Vault Transactions (حركات الخزنة) ────────────────────
IF OBJECT_ID('dbo.VaultTransactions', 'U') IS NULL
CREATE TABLE dbo.VaultTransactions (
    TxID         NVARCHAR(20)  NOT NULL,
    BranchID     NVARCHAR(20)  NULL,   -- NULL = main vault
    IsMainVault  BIT           NOT NULL DEFAULT 0,
    Direction    NVARCHAR(5)   NOT NULL CHECK (Direction IN (N'in', N'out')),
    TxDate       DATE          NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    Category     NVARCHAR(50)  NULL,
    Description  NVARCHAR(250) NULL,
    RefType      NVARCHAR(30)  NULL,   -- 'sales','expense','transfer' etc.
    RefID        NVARCHAR(30)  NULL,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CreatedBy    NVARCHAR(50)  NULL,
    CONSTRAINT PK_VaultTransactions PRIMARY KEY (TxID),
    CONSTRAINT FK_VT_Branch  FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_VT_Amount CHECK (Amount > 0)
);
GO

-- ── 21. Employees (الموظفون) ──────────────────────────────────
IF OBJECT_ID('dbo.Employees', 'U') IS NULL
CREATE TABLE dbo.Employees (
    EmployeeID   NVARCHAR(20)  NOT NULL,
    Name         NVARCHAR(100) NOT NULL,
    JobTitle     NVARCHAR(50)  NULL,
    BranchID     NVARCHAR(20)  NOT NULL,
    Phone        NVARCHAR(20)  NULL,
    NationalID   NVARCHAR(30)  NULL,
    BaseSalary   DECIMAL(18,2) NOT NULL DEFAULT 0,
    HireDate     DATE          NOT NULL,
    Status       NVARCHAR(20)  NOT NULL DEFAULT N'نشط'
                 CHECK (Status IN (N'نشط', N'موقوف', N'مستقيل', N'متقاعد')),
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Employees PRIMARY KEY (EmployeeID),
    CONSTRAINT FK_EMP_Branch FOREIGN KEY (BranchID) REFERENCES dbo.Branches(BranchID),
    CONSTRAINT CHK_EMP_Salary CHECK (BaseSalary >= 0)
);
GO

-- ── 22. Employee Loans (سلف الموظفين) ────────────────────────
IF OBJECT_ID('dbo.EmployeeLoans', 'U') IS NULL
CREATE TABLE dbo.EmployeeLoans (
    LoanID       NVARCHAR(20)  NOT NULL,
    EmployeeID   NVARCHAR(20)  NOT NULL,
    LoanDate     DATE          NOT NULL,
    Amount       DECIMAL(18,2) NOT NULL,
    PaidAmount   DECIMAL(18,2) NOT NULL DEFAULT 0,
    Reason       NVARCHAR(250) NULL,
    Status       NVARCHAR(15)  NOT NULL DEFAULT N'قائم'
                 CHECK (Status IN (N'قائم', N'جزئي', N'مسدد')),
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_EmployeeLoans PRIMARY KEY (LoanID),
    CONSTRAINT FK_LN_Employee FOREIGN KEY (EmployeeID) REFERENCES dbo.Employees(EmployeeID),
    CONSTRAINT CHK_LN_Amount  CHECK (Amount > 0),
    CONSTRAINT CHK_LN_Paid    CHECK (PaidAmount >= 0 AND PaidAmount <= Amount)
);
GO

-- ── 23. Payroll (كشوف المرتبات) ───────────────────────────────
IF OBJECT_ID('dbo.Payroll', 'U') IS NULL
CREATE TABLE dbo.Payroll (
    PayrollID    NVARCHAR(20)  NOT NULL,
    EmployeeID   NVARCHAR(20)  NOT NULL,
    PayMonth     CHAR(7)       NOT NULL,   -- format: YYYY-MM
    BaseSalary   DECIMAL(18,2) NOT NULL,
    Bonus        DECIMAL(18,2) NOT NULL DEFAULT 0,
    Deductions   DECIMAL(18,2) NOT NULL DEFAULT 0,
    LoanDeduct   DECIMAL(18,2) NOT NULL DEFAULT 0,
    NetSalary    AS (BaseSalary + Bonus - Deductions - LoanDeduct) PERSISTED,
    IsPaid       BIT           NOT NULL DEFAULT 0,
    PaidDate     DATE          NULL,
    PaidBy       NVARCHAR(50)  NULL,
    Notes        NVARCHAR(500) NULL,
    CreatedAt    DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_Payroll PRIMARY KEY (PayrollID),
    CONSTRAINT UQ_Payroll UNIQUE (EmployeeID, PayMonth),
    CONSTRAINT FK_PR_Employee FOREIGN KEY (EmployeeID) REFERENCES dbo.Employees(EmployeeID),
    CONSTRAINT CHK_PR_Month   CHECK (PayMonth LIKE '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
    CONSTRAINT CHK_PR_Salary  CHECK (BaseSalary >= 0),
    CONSTRAINT CHK_PR_Deduct  CHECK (Deductions >= 0 AND LoanDeduct >= 0)
);
GO

-- ── 24. System Users (مستخدمو النظام) ────────────────────────
IF OBJECT_ID('dbo.SystemUsers', 'U') IS NULL
CREATE TABLE dbo.SystemUsers (
    UserID               NVARCHAR(50)  NOT NULL,
    PasswordHash         NVARCHAR(255) NOT NULL,   -- SHA-256 hashed
    DisplayName          NVARCHAR(100) NOT NULL,
    Role                 NVARCHAR(50)  NOT NULL,
    Color                NVARCHAR(10)  NULL DEFAULT N'#5ba4f5',
    IsAdmin              BIT           NOT NULL DEFAULT 0,
    IsActive             BIT           NOT NULL DEFAULT 1,
    Permissions          NVARCHAR(MAX) NULL,        -- JSON array of page IDs
    ForcePasswordChange  BIT           NOT NULL DEFAULT 1,
    LastLogin            DATETIME2     NULL,
    FailedAttempts       TINYINT       NOT NULL DEFAULT 0,
    LockedUntil          DATETIME2     NULL,
    CreatedAt            DATETIME2     NOT NULL DEFAULT GETDATE(),
    UpdatedAt            DATETIME2     NOT NULL DEFAULT GETDATE(),
    CONSTRAINT PK_SystemUsers PRIMARY KEY (UserID),
    CONSTRAINT CHK_SU_Color CHECK (Color LIKE '#[0-9A-Fa-f]%')
);
GO

-- ── 25. Activity Log (سجل النشاط) ────────────────────────────
IF OBJECT_ID('dbo.ActivityLog', 'U') IS NULL
CREATE TABLE dbo.ActivityLog (
    LogID        BIGINT        NOT NULL IDENTITY(1,1),
    LogDate      DATE          NOT NULL DEFAULT CAST(GETDATE() AS DATE),
    LogTime      TIME          NOT NULL DEFAULT CAST(GETDATE() AS TIME),
    LogDateTime  DATETIME2     NOT NULL DEFAULT GETDATE(),
    UserID       NVARCHAR(50)  NULL,
    Action       NVARCHAR(20)  NOT NULL
                 CHECK (Action IN (N'create', N'update', N'delete', N'finance', N'login', N'logout', N'export')),
    Module       NVARCHAR(50)  NOT NULL,
    RecordID     NVARCHAR(50)  NULL,
    Description  NVARCHAR(500) NULL,
    IPAddress    NVARCHAR(45)  NULL,
    UserAgent    NVARCHAR(250) NULL,
    CONSTRAINT PK_ActivityLog PRIMARY KEY (LogID)
);
GO
