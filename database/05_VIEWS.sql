-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 5: Views (Reporting & Dashboard Queries)
-- ============================================================

USE OCashDB;
GO

-- ── View 1: Recipe Cost Summary (تكلفة الوصفات) ──────────────
CREATE OR ALTER VIEW dbo.vw_RecipeCosts AS
SELECT
    r.RecipeID,
    r.Name                  AS RecipeName,
    r.SellingPrice,
    SUM(i.StandardCost * ri.Qty) AS StdCost,
    CASE
        WHEN r.SellingPrice > 0
        THEN ROUND((SUM(i.StandardCost * ri.Qty) / r.SellingPrice) * 100, 2)
        ELSE 0
    END                     AS FoodCostPct,
    CASE
        WHEN r.SellingPrice > 0
        THEN r.SellingPrice - SUM(i.StandardCost * ri.Qty)
        ELSE 0
    END                     AS GrossProfit
FROM dbo.Recipes r
    INNER JOIN dbo.RecipeIngredients ri ON r.RecipeID = ri.RecipeID
    INNER JOIN dbo.Items             i  ON ri.ItemID  = i.ItemID
WHERE r.IsActive = 1
GROUP BY r.RecipeID, r.Name, r.SellingPrice;
GO

-- ── View 2: Supplier Balance Ledger (دفتر أستاذ الموردين) ──────
CREATE OR ALTER VIEW dbo.vw_SupplierLedger AS
SELECT
    s.SupplierID,
    s.Name           AS SupplierName,
    ISNULL(rec.TotalReceived, 0)  AS TotalReceived,
    ISNULL(pay.TotalPaid,     0)  AS TotalPaid,
    ISNULL(rec.TotalReceived, 0) - ISNULL(pay.TotalPaid, 0) AS Balance,
    ISNULL(unpaid.TotalUnpaid, 0) AS OutstandingBalance
FROM dbo.Suppliers s
    LEFT JOIN (
        SELECT SupplierID, SUM(Amount) AS TotalReceived
        FROM dbo.SupplierReceipts
        GROUP BY SupplierID
    ) rec   ON s.SupplierID = rec.SupplierID
    LEFT JOIN (
        SELECT SupplierID, SUM(Amount) AS TotalPaid
        FROM dbo.SupplierPayments
        GROUP BY SupplierID
    ) pay   ON s.SupplierID = pay.SupplierID
    LEFT JOIN (
        SELECT SupplierID, SUM(Amount) AS TotalUnpaid
        FROM dbo.SupplierReceipts
        WHERE PaidStatus IN (N'unpaid', N'partial')
        GROUP BY SupplierID
    ) unpaid ON s.SupplierID = unpaid.SupplierID;
GO

-- ── View 3: Sales Revenue by Branch & Date (إيرادات المبيعات) ─
CREATE OR ALTER VIEW dbo.vw_SalesRevenue AS
SELECT
    s.SaleDate,
    s.BranchID,
    b.Name           AS BranchName,
    s.RecipeID,
    r.Name           AS RecipeName,
    s.Qty,
    r.SellingPrice,
    s.Qty * r.SellingPrice   AS Revenue,
    rc.StdCost * s.Qty       AS FoodCost,
    (r.SellingPrice - rc.StdCost) * s.Qty AS GrossProfit,
    s.IsPosted
FROM dbo.Sales s
    INNER JOIN dbo.Branches  b  ON s.BranchID  = b.BranchID
    INNER JOIN dbo.Recipes   r  ON s.RecipeID  = r.RecipeID
    LEFT  JOIN dbo.vw_RecipeCosts rc ON s.RecipeID = rc.RecipeID;
GO

-- ── View 4: Short & Over Report (تقرير القصور والزيادة) ────────
-- Calculates theoretical consumption vs actual closing stock
CREATE OR ALTER VIEW dbo.vw_ShortOverReport AS
WITH
-- Theoretical consumption from posted sales
TheoreticalConsumption AS (
    SELECT
        s.BranchID,
        ri.ItemID,
        SUM(ri.Qty * s.Qty) AS TheoQty
    FROM dbo.Sales s
        INNER JOIN dbo.RecipeIngredients ri ON s.RecipeID = ri.RecipeID
    WHERE s.IsPosted = 1
    GROUP BY s.BranchID, ri.ItemID
),
-- Actual waste per branch
WasteActual AS (
    SELECT BranchID, ItemID, SUM(Qty) AS WasteQty
    FROM dbo.Waste
    GROUP BY BranchID, ItemID
),
-- Inbound per branch (warehouse inbound treated as purchases)
InboundActual AS (
    SELECT BranchID, ItemID, SUM(Qty) AS InboundQty, SUM(TotalCost) AS InboundValue
    FROM dbo.WarehouseInbound
    GROUP BY BranchID, ItemID
),
-- Transfers out
TransferOut AS (
    SELECT FromBranchID AS BranchID, ItemID, SUM(Qty) AS OutQty
    FROM dbo.Transfers
    WHERE Status = N'confirmed'
    GROUP BY FromBranchID, ItemID
),
-- Transfers in
TransferIn AS (
    SELECT ToBranchID AS BranchID, ItemID, SUM(Qty) AS InQty
    FROM dbo.Transfers
    WHERE Status = N'confirmed'
    GROUP BY ToBranchID, ItemID
)
SELECT
    ib.BranchID,
    b.Name          AS BranchName,
    ib.ItemID,
    i.Name          AS ItemName,
    i.UOM,
    i.StandardCost  AS UnitCost,
    ib.OpenQty,
    ib.OpenValue,
    ISNULL(ia.InboundQty,  0) AS PurchaseQty,
    ISNULL(ia.InboundValue,0) AS PurchaseValue,
    ISNULL(ti.InQty,  0) AS TransferInQty,
    ISNULL(to2.OutQty,0) AS TransferOutQty,
    ib.OpenQty
        + ISNULL(ia.InboundQty,  0)
        + ISNULL(ti.InQty,  0)
        - ISNULL(to2.OutQty, 0) AS AvailableQty,
    ISNULL(tc.TheoQty, 0) AS TheoConsumptionQty,
    ISNULL(tc.TheoQty, 0) * i.StandardCost AS TheoConsumptionValue,
    ISNULL(wa.WasteQty, 0) AS WasteQty,
    ISNULL(wa.WasteQty, 0) * i.StandardCost AS WasteValue,
    ib.OpenQty
        + ISNULL(ia.InboundQty, 0)
        + ISNULL(ti.InQty,  0)
        - ISNULL(to2.OutQty, 0)
        - ISNULL(tc.TheoQty, 0)
        - ISNULL(wa.WasteQty, 0) AS ExpectedClosingQty,
    ib.CloseQty AS ActualClosingQty,
    ib.CloseValue AS ActualClosingValue,
    ib.CloseQty - (
        ib.OpenQty
        + ISNULL(ia.InboundQty, 0)
        + ISNULL(ti.InQty, 0)
        - ISNULL(to2.OutQty, 0)
        - ISNULL(tc.TheoQty, 0)
        - ISNULL(wa.WasteQty, 0)
    ) AS VarianceQty,
    (ib.CloseQty - (
        ib.OpenQty
        + ISNULL(ia.InboundQty, 0)
        + ISNULL(ti.InQty, 0)
        - ISNULL(to2.OutQty, 0)
        - ISNULL(tc.TheoQty, 0)
        - ISNULL(wa.WasteQty, 0)
    )) * i.StandardCost AS VarianceValue,
    CASE
        WHEN ABS(ib.CloseQty - (
            ib.OpenQty + ISNULL(ia.InboundQty,0) + ISNULL(ti.InQty,0)
            - ISNULL(to2.OutQty,0) - ISNULL(tc.TheoQty,0) - ISNULL(wa.WasteQty,0)
        )) < 0.01 THEN N'مطابق'
        WHEN ib.CloseQty > (
            ib.OpenQty + ISNULL(ia.InboundQty,0) + ISNULL(ti.InQty,0)
            - ISNULL(to2.OutQty,0) - ISNULL(tc.TheoQty,0) - ISNULL(wa.WasteQty,0)
        ) THEN N'زيادة'
        ELSE N'قصور'
    END AS Status
FROM dbo.InventoryBalances ib
    INNER JOIN dbo.Branches  b   ON ib.BranchID = b.BranchID
    INNER JOIN dbo.Items     i   ON ib.ItemID   = i.ItemID
    LEFT  JOIN TheoreticalConsumption tc ON ib.BranchID = tc.BranchID AND ib.ItemID = tc.ItemID
    LEFT  JOIN WasteActual            wa ON ib.BranchID = wa.BranchID AND ib.ItemID = wa.ItemID
    LEFT  JOIN InboundActual          ia ON ib.BranchID = ia.BranchID AND ib.ItemID = ia.ItemID
    LEFT  JOIN TransferOut           to2 ON ib.BranchID = to2.BranchID AND ib.ItemID = to2.ItemID
    LEFT  JOIN TransferIn             ti ON ib.BranchID = ti.BranchID  AND ib.ItemID = ti.ItemID;
GO

-- ── View 5: Cash Flow Summary (ملخص التدفق النقدي) ────────────
CREATE OR ALTER VIEW dbo.vw_CashFlow AS
SELECT
    cs.SaleDate           AS TxDate,
    cs.BranchID,
    b.Name                AS BranchName,
    N'مبيعات نقدية'       AS Category,
    N'دخل'                AS Direction,
    cs.Amount,
    cs.Method,
    cs.CashSaleID         AS RefID
FROM dbo.CashSales cs
    INNER JOIN dbo.Branches b ON cs.BranchID = b.BranchID

UNION ALL

SELECT
    ex.ExpenseDate,
    ex.BranchID,
    b.Name,
    ex.Category,
    N'خروج',
    ex.Amount,
    ex.Method,
    ex.ExpenseID
FROM dbo.Expenses ex
    INNER JOIN dbo.Branches b ON ex.BranchID = b.BranchID

UNION ALL

SELECT
    sp.PaymentDate,
    sp.BranchID,
    ISNULL(b.Name, N'الإدارة'),
    N'مدفوعات موردين',
    N'خروج',
    sp.Amount,
    sp.Method,
    sp.PaymentID
FROM dbo.SupplierPayments sp
    LEFT JOIN dbo.Branches b ON sp.BranchID = b.BranchID

UNION ALL

SELECT
    pr.PaidDate,
    emp.BranchID,
    b.Name,
    N'رواتب',
    N'خروج',
    pr.NetSalary,
    N'تحويل بنكي',
    pr.PayrollID
FROM dbo.Payroll pr
    INNER JOIN dbo.Employees emp ON pr.EmployeeID = emp.EmployeeID
    INNER JOIN dbo.Branches  b   ON emp.BranchID  = b.BranchID
WHERE pr.IsPaid = 1 AND pr.PaidDate IS NOT NULL;
GO

-- ── View 6: HR Summary (ملخص الموارد البشرية) ─────────────────
CREATE OR ALTER VIEW dbo.vw_HRSummary AS
SELECT
    e.EmployeeID,
    e.Name,
    e.JobTitle,
    e.BranchID,
    b.Name          AS BranchName,
    e.BaseSalary,
    e.HireDate,
    e.Status,
    ISNULL(l.TotalLoans,    0) AS TotalLoans,
    ISNULL(l.TotalPaid,     0) AS LoansPaid,
    ISNULL(l.TotalLoans, 0) - ISNULL(l.TotalPaid, 0) AS LoansRemaining,
    ISNULL(p.LastPayMonth,  N'-')  AS LastPayMonth,
    ISNULL(p.LastNetSalary, 0)     AS LastNetSalary
FROM dbo.Employees e
    INNER JOIN dbo.Branches b ON e.BranchID = b.BranchID
    LEFT JOIN (
        SELECT EmployeeID,
               SUM(Amount)     AS TotalLoans,
               SUM(PaidAmount) AS TotalPaid
        FROM dbo.EmployeeLoans
        GROUP BY EmployeeID
    ) l ON e.EmployeeID = l.EmployeeID
    LEFT JOIN (
        SELECT EmployeeID,
               MAX(PayMonth)   AS LastPayMonth,
               MAX(NetSalary)  AS LastNetSalary
        FROM dbo.Payroll
        WHERE IsPaid = 1
        GROUP BY EmployeeID
    ) p ON e.EmployeeID = p.EmployeeID;
GO

PRINT 'All views created successfully.';
