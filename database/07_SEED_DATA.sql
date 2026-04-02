-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 7: Seed Data (البيانات الأولية)
-- ============================================================

USE OCashDB;
GO

-- Disable constraints temporarily for seed data
SET IDENTITY_INSERT dbo.ItemCategories ON;

-- ── Item Categories ───────────────────────────────────────────
MERGE dbo.ItemCategories AS target
USING (VALUES
    (1, N'لحوم',           1),
    (2, N'طيور',           2),
    (3, N'دواجن',          3),
    (4, N'ألبان',          4),
    (5, N'بقالة',          5),
    (6, N'خضروات',         6),
    (7, N'مخبوزات',        7),
    (8, N'مشروبات',        8),
    (9, N'مأكولات بحرية',  9)
) AS source (CategoryID, Name, SortOrder)
ON target.CategoryID = source.CategoryID
WHEN NOT MATCHED THEN
    INSERT (CategoryID, Name, SortOrder) VALUES (source.CategoryID, source.Name, source.SortOrder);

SET IDENTITY_INSERT dbo.ItemCategories OFF;
GO

-- ── UOM ───────────────────────────────────────────────────────
MERGE dbo.UOM AS target
USING (VALUES
    (N'كجم',    N'كيلوجرام'),
    (N'جرام',   N'جرام'),
    (N'لتر',    N'لتر'),
    (N'قطعة',   N'قطعة'),
    (N'زجاجة',  N'زجاجة'),
    (N'علبة',   N'علبة'),
    (N'كرتون',  N'كرتون')
) AS source (Code, Name)
ON target.Code = source.Code
WHEN NOT MATCHED THEN
    INSERT (Code, Name) VALUES (source.Code, source.Name);
GO

-- ── Branches ──────────────────────────────────────────────────
MERGE dbo.Branches AS target
USING (VALUES
    (N'BR001', N'الفرع الرئيسي - المعادي', N'القاهرة', N'أحمد محمد',   NULL, NULL, 1),
    (N'BR002', N'فرع المهندسين',            N'الجيزة',  N'سارة أحمد',   NULL, NULL, 1),
    (N'BR003', N'فرع مدينة نصر',            N'القاهرة', N'محمود علي',   NULL, NULL, 1)
) AS source (BranchID, Name, City, Manager, Phone, Address, IsActive)
ON target.BranchID = source.BranchID
WHEN NOT MATCHED THEN
    INSERT (BranchID, Name, City, Manager, Phone, Address, IsActive)
    VALUES (source.BranchID, source.Name, source.City, source.Manager, source.Phone, source.Address, source.IsActive);
GO

-- ── Suppliers ─────────────────────────────────────────────────
MERGE dbo.Suppliers AS target
USING (VALUES
    (N'SUP001', N'شركة اللحوم الممتازة',   N'محمد الصاوي', N'01001234567', N'info@meats.com',     N'القاهرة - مدينة نصر',   N'لحوم',     1),
    (N'SUP002', N'شركة الدواجن الطازجة',   N'أميرة حسن',   N'01112345678', N'sales@poultry.com',  N'الجيزة - العجوزة',     N'دواجن',    1),
    (N'SUP003', N'عالم الألبان',             N'كريم فتحي',   N'01223456789', N'dairy@world.com',   N'القاهرة - المعادي',    N'ألبان',    1),
    (N'SUP004', N'المستوردات المتوسطية',     N'سامي الدالي', N'01334567890', N'med@imports.com',   N'الإسكندرية - سموحة',  N'بقالة',    1),
    (N'SUP005', N'الأغذية الإيطالية',       N'لورا روسي',   N'01445678901', N'italian@foods.com', N'القاهرة - الزمالك',   N'بقالة',    1),
    (N'SUP006', N'المزرعة المحلية',          N'حسن الجزار',  N'01556789012', N'farm@local.com',    N'الجيزة - الهرم',       N'خضروات',   1),
    (N'SUP007', N'مخبز المدينة',             N'إبراهيم بكر', N'01667890123', N'city@bakery.com',   N'القاهرة - حلوان',      N'مخبوزات',  1)
) AS source (SupplierID, Name, ContactName, Phone, Email, Address, Category, IsActive)
ON target.SupplierID = source.SupplierID
WHEN NOT MATCHED THEN
    INSERT (SupplierID, Name, ContactName, Phone, Email, Address, Category, IsActive)
    VALUES (source.SupplierID, source.Name, source.ContactName, source.Phone,
            source.Email, source.Address, source.Category, source.IsActive);
GO

-- ── Items ─────────────────────────────────────────────────────
MERGE dbo.Items AS target
USING (VALUES
    (N'RM001', N'لحم فيليه بقري',  1, N'كجم',   85.00),
    (N'RM002', N'صدر دجاج',         3, N'كجم',   28.00),
    (N'RM003', N'جبن شيدر',          4, N'كجم',   45.00),
    (N'RM004', N'زيت زيتون',         5, N'لتر',   22.00),
    (N'RM005', N'باستا إسباغيتي',   5, N'كجم',    8.00),
    (N'RM006', N'طماطم طازجة',       6, N'كجم',    5.00),
    (N'RM007', N'كريمة طازجة',       4, N'لتر',   18.00),
    (N'RM008', N'خبز برغر',          7, N'قطعة',   1.50)
) AS source (ItemID, Name, CategoryID, UOM, StandardCost)
ON target.ItemID = source.ItemID
WHEN NOT MATCHED THEN
    INSERT (ItemID, Name, CategoryID, UOM, StandardCost)
    VALUES (source.ItemID, source.Name, source.CategoryID, source.UOM, source.StandardCost);
GO

-- ── Supplier Items Links ──────────────────────────────────────
MERGE dbo.SupplierItems AS target
USING (VALUES
    (N'SUP001', N'RM001', 1),
    (N'SUP002', N'RM002', 1),
    (N'SUP003', N'RM003', 1),
    (N'SUP003', N'RM007', 0),
    (N'SUP004', N'RM004', 1),
    (N'SUP005', N'RM005', 1),
    (N'SUP006', N'RM006', 1),
    (N'SUP007', N'RM008', 1)
) AS source (SupplierID, ItemID, IsPreferred)
ON target.SupplierID = source.SupplierID AND target.ItemID = source.ItemID
WHEN NOT MATCHED THEN
    INSERT (SupplierID, ItemID, IsPreferred) VALUES (source.SupplierID, source.ItemID, source.IsPreferred);
GO

-- ── Recipes ───────────────────────────────────────────────────
MERGE dbo.Recipes AS target
USING (VALUES
    (N'RCP001', N'ستيك فيليه بقري',   180.00),
    (N'RCP002', N'باستا دجاج مشوي',    75.00),
    (N'RCP003', N'برغر جبن كلاسيك',    55.00),
    (N'RCP004', N'باستا طماطم',         45.00)
) AS source (RecipeID, Name, SellingPrice)
ON target.RecipeID = source.RecipeID
WHEN NOT MATCHED THEN
    INSERT (RecipeID, Name, SellingPrice) VALUES (source.RecipeID, source.Name, source.SellingPrice);
GO

-- ── Recipe Ingredients ────────────────────────────────────────
MERGE dbo.RecipeIngredients AS target
USING (VALUES
    (N'RCP001', N'RM001', 0.300, 1),
    (N'RCP001', N'RM004', 0.020, 2),
    (N'RCP001', N'RM006', 0.050, 3),
    (N'RCP002', N'RM002', 0.200, 1),
    (N'RCP002', N'RM005', 0.150, 2),
    (N'RCP002', N'RM007', 0.100, 3),
    (N'RCP002', N'RM004', 0.015, 4),
    (N'RCP003', N'RM002', 0.180, 1),
    (N'RCP003', N'RM003', 0.040, 2),
    (N'RCP003', N'RM008', 1.000, 3),
    (N'RCP003', N'RM006', 0.060, 4),
    (N'RCP004', N'RM005', 0.180, 1),
    (N'RCP004', N'RM006', 0.200, 2),
    (N'RCP004', N'RM004', 0.020, 3)
) AS source (RecipeID, ItemID, Qty, SortOrder)
ON target.RecipeID = source.RecipeID AND target.ItemID = source.ItemID
WHEN NOT MATCHED THEN
    INSERT (RecipeID, ItemID, Qty, SortOrder)
    VALUES (source.RecipeID, source.ItemID, source.Qty, source.SortOrder);
GO

-- ── Inventory Balances ────────────────────────────────────────
MERGE dbo.InventoryBalances AS target
USING (VALUES
    (N'BR001', N'RM001', 2024, 1, 20.0, 1700.00, 14.8,  1258.00),
    (N'BR001', N'RM002', 2024, 1, 30.0,  840.00, 19.5,   546.00),
    (N'BR001', N'RM003', 2024, 1, 10.0,  450.00, 16.2,   729.00),
    (N'BR001', N'RM004', 2024, 1, 15.0,  330.00, 14.1,   310.20),
    (N'BR001', N'RM005', 2024, 1, 25.0,  200.00, 34.0,   272.00),
    (N'BR001', N'RM006', 2024, 1, 40.0,  200.00, 40.8,   204.00),
    (N'BR001', N'RM007', 2024, 1,  8.0,  144.00,  4.8,    86.40),
    (N'BR001', N'RM008', 2024, 1,100.0,  150.00,210.0,   315.00),
    (N'BR002', N'RM001', 2024, 1, 10.0,  850.00,  8.5,   722.50),
    (N'BR002', N'RM002', 2024, 1, 20.0,  560.00, 15.0,   420.00),
    (N'BR002', N'RM003', 2024, 1,  5.0,  225.00,  6.0,   270.00),
    (N'BR002', N'RM004', 2024, 1,  8.0,  176.00,  7.2,   158.40),
    (N'BR002', N'RM005', 2024, 1, 15.0,  120.00, 18.0,   144.00),
    (N'BR002', N'RM006', 2024, 1, 25.0,  125.00, 22.0,   110.00),
    (N'BR002', N'RM007', 2024, 1,  4.0,   72.00,  3.0,    54.00),
    (N'BR002', N'RM008', 2024, 1, 60.0,   90.00, 80.0,   120.00),
    (N'BR003', N'RM001', 2024, 1,  8.0,  680.00,  7.0,   595.00),
    (N'BR003', N'RM002', 2024, 1, 15.0,  420.00, 12.0,   336.00),
    (N'BR003', N'RM003', 2024, 1,  4.0,  180.00,  5.5,   247.50),
    (N'BR003', N'RM004', 2024, 1,  6.0,  132.00,  5.8,   127.60),
    (N'BR003', N'RM005', 2024, 1, 12.0,   96.00, 14.0,   112.00),
    (N'BR003', N'RM006', 2024, 1, 20.0,  100.00, 18.5,    92.50),
    (N'BR003', N'RM007', 2024, 1,  3.0,   54.00,  2.5,    45.00),
    (N'BR003', N'RM008', 2024, 1, 50.0,   75.00, 65.0,    97.50)
) AS source (BranchID, ItemID, PeriodYear, PeriodMonth, OpenQty, OpenValue, CloseQty, CloseValue)
ON target.BranchID = source.BranchID AND target.ItemID = source.ItemID
   AND target.PeriodYear = source.PeriodYear AND target.PeriodMonth = source.PeriodMonth
WHEN NOT MATCHED THEN
    INSERT (BranchID, ItemID, PeriodYear, PeriodMonth, OpenQty, OpenValue, CloseQty, CloseValue)
    VALUES (source.BranchID, source.ItemID, source.PeriodYear, source.PeriodMonth,
            source.OpenQty, source.OpenValue, source.CloseQty, source.CloseValue);
GO

-- ── Sales (Posted) ────────────────────────────────────────────
MERGE dbo.Sales AS target
USING (VALUES
    (N'S001', '2024-01-15', N'BR001', N'RCP001', 12, 1),
    (N'S002', '2024-01-15', N'BR001', N'RCP002', 18, 1),
    (N'S003', '2024-01-15', N'BR002', N'RCP003', 25, 1),
    (N'S004', '2024-01-16', N'BR001', N'RCP001', 15, 1),
    (N'S005', '2024-01-16', N'BR002', N'RCP002', 22, 1),
    (N'S006', '2024-01-16', N'BR003', N'RCP004', 20, 1),
    (N'S007', '2024-01-17', N'BR001', N'RCP003', 30, 1),
    (N'S008', '2024-01-17', N'BR003', N'RCP001', 10, 1),
    (N'S009', '2024-01-18', N'BR002', N'RCP002', 28, 1),
    (N'S010', '2024-01-18', N'BR003', N'RCP004', 15, 1)
) AS source (SaleID, SaleDate, BranchID, RecipeID, Qty, IsPosted)
ON target.SaleID = source.SaleID
WHEN NOT MATCHED THEN
    INSERT (SaleID, SaleDate, BranchID, RecipeID, Qty, IsPosted, PostedAt)
    VALUES (source.SaleID, source.SaleDate, source.BranchID, source.RecipeID,
            source.Qty, source.IsPosted, CASE WHEN source.IsPosted = 1 THEN GETDATE() END);
GO

-- ── Waste ─────────────────────────────────────────────────────
MERGE dbo.Waste AS target
USING (VALUES
    (N'W001', '2024-01-15', N'BR001', N'RM006', 2.5, N'تلف',          1),
    (N'W002', '2024-01-16', N'BR001', N'RM002', 1.0, N'وجبة موظفين',  1),
    (N'W003', '2024-01-17', N'BR002', N'RM001', 0.5, N'تجربة',        1),
    (N'W004', '2024-01-18', N'BR003', N'RM005', 1.5, N'تلف',          0)
) AS source (WasteID, WasteDate, BranchID, ItemID, Qty, Reason, IsTransferred)
ON target.WasteID = source.WasteID
WHEN NOT MATCHED THEN
    INSERT (WasteID, WasteDate, BranchID, ItemID, Qty, Reason, IsTransferred)
    VALUES (source.WasteID, source.WasteDate, source.BranchID, source.ItemID,
            source.Qty, source.Reason, source.IsTransferred);
GO

-- ── Transfers ─────────────────────────────────────────────────
MERGE dbo.Transfers AS target
USING (VALUES
    (N'TR001', '2024-01-16', N'BR001', N'BR002', N'RM001', 3.0, 85.0, N'طلب طارئ'),
    (N'TR002', '2024-01-17', N'BR001', N'BR003', N'RM002', 5.0, 28.0, N'تغطية نقص'),
    (N'TR003', '2024-01-18', N'BR002', N'BR003', N'RM005', 4.0,  8.0, N'توازن مخزون')
) AS source (TransferID, TransferDate, FromBranchID, ToBranchID, ItemID, Qty, UnitCost, Notes)
ON target.TransferID = source.TransferID
WHEN NOT MATCHED THEN
    INSERT (TransferID, TransferDate, FromBranchID, ToBranchID, ItemID, Qty, UnitCost, Notes, Status)
    VALUES (source.TransferID, source.TransferDate, source.FromBranchID, source.ToBranchID,
            source.ItemID, source.Qty, source.UnitCost, source.Notes, N'confirmed');
GO

-- ── Employees ─────────────────────────────────────────────────
MERGE dbo.Employees AS target
USING (VALUES
    (N'EMP001', N'أحمد محمد علي',      N'مدير الفرع',  N'BR001', N'01001111111', 8000.00, '2022-01-01', N'نشط'),
    (N'EMP002', N'سارة أحمد حسن',      N'محاسب',        N'BR002', N'01112222222', 5000.00, '2022-03-15', N'نشط'),
    (N'EMP003', N'محمود علي إبراهيم',  N'أمين مخزن',   N'BR003', N'01223333333', 4000.00, '2023-01-10', N'نشط'),
    (N'EMP004', N'فاطمة خالد سيد',     N'كاشير',        N'BR001', N'01334444444', 3500.00, '2023-06-01', N'نشط')
) AS source (EmployeeID, Name, JobTitle, BranchID, Phone, BaseSalary, HireDate, Status)
ON target.EmployeeID = source.EmployeeID
WHEN NOT MATCHED THEN
    INSERT (EmployeeID, Name, JobTitle, BranchID, Phone, BaseSalary, HireDate, Status)
    VALUES (source.EmployeeID, source.Name, source.JobTitle, source.BranchID,
            source.Phone, source.BaseSalary, source.HireDate, source.Status);
GO

-- ── Employee Loans ────────────────────────────────────────────
MERGE dbo.EmployeeLoans AS target
USING (VALUES
    (N'LN001', N'EMP001', '2024-01-05', 2000.00, 1000.00, N'ظروف خاصة',  N'جزئي'),
    (N'LN002', N'EMP002', '2024-01-10', 1500.00, 1500.00, N'تأمين طبي',  N'مسدد')
) AS source (LoanID, EmployeeID, LoanDate, Amount, PaidAmount, Reason, Status)
ON target.LoanID = source.LoanID
WHEN NOT MATCHED THEN
    INSERT (LoanID, EmployeeID, LoanDate, Amount, PaidAmount, Reason, Status)
    VALUES (source.LoanID, source.EmployeeID, source.LoanDate,
            source.Amount, source.PaidAmount, source.Reason, source.Status);
GO

-- ── Payroll ───────────────────────────────────────────────────
MERGE dbo.Payroll AS target
USING (VALUES
    (N'PR001', N'EMP001', '2024-01', 8000.00, 500.00, 200.00, 500.00, 1, '2024-01-31'),
    (N'PR002', N'EMP002', '2024-01', 5000.00,   0.00,   0.00, 500.00, 1, '2024-01-31')
) AS source (PayrollID, EmployeeID, PayMonth, BaseSalary, Bonus, Deductions, LoanDeduct, IsPaid, PaidDate)
ON target.PayrollID = source.PayrollID
WHEN NOT MATCHED THEN
    INSERT (PayrollID, EmployeeID, PayMonth, BaseSalary, Bonus, Deductions, LoanDeduct, IsPaid, PaidDate)
    VALUES (source.PayrollID, source.EmployeeID, source.PayMonth, source.BaseSalary,
            source.Bonus, source.Deductions, source.LoanDeduct, source.IsPaid, source.PaidDate);
GO

-- ── Cash Sales ────────────────────────────────────────────────
MERGE dbo.CashSales AS target
USING (VALUES
    (N'CS001', '2024-01-15', N'BR001', 4500.00, N'نقدي',              N''),
    (N'CS002', '2024-01-15', N'BR001', 2200.00, N'تحويل بنكي',        N'بنك الأهلي'),
    (N'CS003', '2024-01-16', N'BR002', 3100.00, N'محافظ إلكترونية',  N'فودافون كاش'),
    (N'CS004', '2024-01-17', N'BR001', 1800.00, N'نقدي',              N''),
    (N'CS005', '2024-01-18', N'BR003', 2700.00, N'تحويل بنكي',        N'بنك مصر')
) AS source (CashSaleID, SaleDate, BranchID, Amount, Method, Notes)
ON target.CashSaleID = source.CashSaleID
WHEN NOT MATCHED THEN
    INSERT (CashSaleID, SaleDate, BranchID, Amount, Method, Notes)
    VALUES (source.CashSaleID, source.SaleDate, source.BranchID,
            source.Amount, source.Method, source.Notes);
GO

-- ── Expenses ──────────────────────────────────────────────────
MERGE dbo.Expenses AS target
USING (VALUES
    (N'EX001', '2024-01-15', N'BR001', N'مرافق وخدمات', N'فاتورة كهرباء', 1200.00, N'تحويل بنكي'),
    (N'EX002', '2024-01-16', N'BR001', N'نظافة',         N'مواد تنظيف',     350.00, N'نقدي'),
    (N'EX003', '2024-01-17', N'BR002', N'ضيافة',          N'ضيافة اجتماع',  180.00, N'نقدي'),
    (N'EX004', '2024-01-18', N'BR003', N'مرافق وخدمات', N'فاتورة مياه',    450.00, N'نقدي')
) AS source (ExpenseID, ExpenseDate, BranchID, Category, Description, Amount, Method)
ON target.ExpenseID = source.ExpenseID
WHEN NOT MATCHED THEN
    INSERT (ExpenseID, ExpenseDate, BranchID, Category, Description, Amount, Method)
    VALUES (source.ExpenseID, source.ExpenseDate, source.BranchID,
            source.Category, source.Description, source.Amount, source.Method);
GO

-- ── System Users (default — passwords MUST be changed) ────────
-- PasswordHash = hashSync('admin') equivalent in DB context
-- In production: passwords are hashed by Node.js before storing
MERGE dbo.SystemUsers AS target
USING (VALUES
    (N'admin',   N'CHANGE_ME_ADMIN_HASH',   N'مدير النظام', N'مدير النظام', N'#f5a623', 1, 1, NULL,                        1),
    (N'manager', N'CHANGE_ME_MANAGER_HASH', N'مدير الفرع',  N'مدير الفرع',  N'#5ba4f5', 0, 1, NULL,                        1),
    (N'acc',     N'CHANGE_ME_ACC_HASH',     N'المحاسب',      N'محاسب',        N'#1fd4a0', 0, 1,
     N'["dashboard","cashsales","expenses","suppliers","treasury","cashflow","hr","report"]', 1),
    (N'store',   N'CHANGE_ME_STORE_HASH',   N'أمين المخزن', N'أمين المخزن', N'#a78bfa', 0, 1,
     N'["dashboard","items","recipes","sales","waste","transfers","balances","branches_mgmt","report"]', 1)
) AS source (UserID, PasswordHash, DisplayName, Role, Color, IsAdmin, IsActive, Permissions, ForcePasswordChange)
ON target.UserID = source.UserID
WHEN NOT MATCHED THEN
    INSERT (UserID, PasswordHash, DisplayName, Role, Color, IsAdmin, IsActive, Permissions, ForcePasswordChange)
    VALUES (source.UserID, source.PasswordHash, source.DisplayName, source.Role,
            source.Color, source.IsAdmin, source.IsActive, source.Permissions, source.ForcePasswordChange);
GO

-- ── Warehouse Outbound ────────────────────────────────────────
MERGE dbo.WarehouseOutbound AS target
USING (VALUES
    (N'OUT001', '2024-01-16', N'BR001', N'RM002',  5.0, 28.00, N'تشغيل يومي',   N'confirmed', GETDATE()),
    (N'OUT002', '2024-01-17', N'BR001', N'RM006', 10.0,  5.00, N'صرف خضروات',  N'confirmed', GETDATE()),
    (N'OUT003', '2024-01-18', N'BR002', N'RM001',  3.0, 85.00, N'صرف لحوم',     N'confirmed', GETDATE()),
    (N'OUT004', '2024-01-19', N'BR003', N'RM005',  8.0,  8.00, N'صرف مكرونة',  N'confirmed', GETDATE())
) AS source (OutboundID, OutboundDate, BranchID, ItemID, Qty, UnitCost, Notes, Status, ConfirmedAt)
ON target.OutboundID = source.OutboundID
WHEN NOT MATCHED THEN
    INSERT (OutboundID, OutboundDate, BranchID, ItemID, Qty, UnitCost, Notes, Status, ConfirmedAt)
    VALUES (source.OutboundID, source.OutboundDate, source.BranchID, source.ItemID,
            source.Qty, source.UnitCost, source.Notes, source.Status, source.ConfirmedAt);
GO

PRINT 'Seed data inserted successfully.';
PRINT '⚠️  IMPORTANT: Update PasswordHash values in SystemUsers before going live!';
