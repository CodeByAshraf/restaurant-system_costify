-- ============================================================
-- O-Cash v5.0 — SQL Server Database Schema
-- Part 6: Stored Procedures
-- ============================================================

USE OCashDB;
GO

-- ── SP 1: Post Sales (ترحيل المبيعات) ────────────────────────
-- Marks all unposted sales for a branch as posted
CREATE OR ALTER PROCEDURE dbo.sp_PostSales
    @BranchID   NVARCHAR(20),
    @PostedBy   NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @PostedAt DATETIME2 = GETDATE();
    DECLARE @Count    INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.Sales
        SET    IsPosted = 1,
               PostedAt = @PostedAt,
               PostedBy = @PostedBy
        WHERE  BranchID = @BranchID
          AND  IsPosted  = 0
          AND  Qty       > 0;

        SET @Count = @@ROWCOUNT;

        -- Log the action
        INSERT INTO dbo.ActivityLog (UserID, Action, Module, RecordID, Description)
        VALUES (@PostedBy, N'finance', N'sales',
                N'POST-' + @BranchID + N'-' + CONVERT(NVARCHAR, @PostedAt, 112),
                N'ترحيل ' + CAST(@Count AS NVARCHAR) + N' سجل مبيعات للفرع: ' + @BranchID);

        COMMIT TRANSACTION;
        SELECT @Count AS PostedCount, N'success' AS Status;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

-- ── SP 2: Transfer Inventory (تحويل مخزون بين فروع) ───────────
CREATE OR ALTER PROCEDURE dbo.sp_TransferInventory
    @TransferID   NVARCHAR(20),
    @TransferDate DATE,
    @FromBranchID NVARCHAR(20),
    @ToBranchID   NVARCHAR(20),
    @ItemID       NVARCHAR(20),
    @Qty          DECIMAL(18,4),
    @UnitCost     DECIMAL(18,4),
    @Notes        NVARCHAR(500) = NULL,
    @CreatedBy    NVARCHAR(50)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        -- Validate branches are different
        IF @FromBranchID = @ToBranchID
            THROW 50001, N'لا يمكن التحويل من فرع لنفسه', 1;

        -- Validate qty
        IF @Qty <= 0
            THROW 50002, N'الكمية يجب أن تكون أكبر من صفر', 1;

        INSERT INTO dbo.Transfers
            (TransferID, TransferDate, FromBranchID, ToBranchID, ItemID, Qty, UnitCost, Notes, Status, CreatedBy)
        VALUES
            (@TransferID, @TransferDate, @FromBranchID, @ToBranchID, @ItemID, @Qty, @UnitCost, @Notes, N'confirmed', @CreatedBy);

        INSERT INTO dbo.ActivityLog (UserID, Action, Module, RecordID, Description)
        VALUES (@CreatedBy, N'create', N'transfers', @TransferID,
                N'تحويل ' + CAST(@Qty AS NVARCHAR) + N' من ' + @FromBranchID + N' إلى ' + @ToBranchID);

        COMMIT TRANSACTION;
        SELECT @TransferID AS TransferID, N'success' AS Status;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

-- ── SP 3: Process Payroll (معالجة الراتب) ─────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_ProcessPayroll
    @PayrollID  NVARCHAR(20),
    @EmployeeID NVARCHAR(20),
    @PayMonth   CHAR(7),
    @BaseSalary DECIMAL(18,2),
    @Bonus      DECIMAL(18,2) = 0,
    @Deductions DECIMAL(18,2) = 0,
    @LoanDeduct DECIMAL(18,2) = 0,
    @ProcessedBy NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        -- Check duplicate
        IF EXISTS (SELECT 1 FROM dbo.Payroll WHERE EmployeeID = @EmployeeID AND PayMonth = @PayMonth)
            THROW 50010, N'راتب هذا الشهر تم تسجيله مسبقاً', 1;

        INSERT INTO dbo.Payroll
            (PayrollID, EmployeeID, PayMonth, BaseSalary, Bonus, Deductions, LoanDeduct, IsPaid)
        VALUES
            (@PayrollID, @EmployeeID, @PayMonth, @BaseSalary, @Bonus, @Deductions, @LoanDeduct, 0);

        -- Update loan paid amounts
        IF @LoanDeduct > 0
        BEGIN
            UPDATE dbo.EmployeeLoans
            SET PaidAmount = CASE
                WHEN PaidAmount + @LoanDeduct >= Amount THEN Amount
                ELSE PaidAmount + @LoanDeduct
            END,
            Status = CASE
                WHEN PaidAmount + @LoanDeduct >= Amount THEN N'مسدد'
                WHEN PaidAmount + @LoanDeduct > 0       THEN N'جزئي'
                ELSE Status
            END
            WHERE EmployeeID = @EmployeeID
              AND Status IN (N'قائم', N'جزئي');
        END;

        INSERT INTO dbo.ActivityLog (UserID, Action, Module, RecordID, Description)
        VALUES (@ProcessedBy, N'create', N'hr', @PayrollID,
                N'تسجيل راتب ' + @PayMonth + N' للموظف: ' + @EmployeeID);

        COMMIT TRANSACTION;
        SELECT @PayrollID AS PayrollID, (@BaseSalary + @Bonus - @Deductions - @LoanDeduct) AS NetSalary;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

-- ── SP 4: Get Branch Cash Flow (تدفق نقدي للفرع) ──────────────
CREATE OR ALTER PROCEDURE dbo.sp_GetBranchCashFlow
    @BranchID  NVARCHAR(20) = NULL,   -- NULL = all branches
    @DateFrom  DATE         = NULL,
    @DateTo    DATE         = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @DateFrom = ISNULL(@DateFrom, DATEADD(MONTH, -1, GETDATE()));
    SET @DateTo   = ISNULL(@DateTo,   GETDATE());

    SELECT
        cf.TxDate,
        cf.BranchID,
        cf.BranchName,
        cf.Category,
        cf.Direction,
        cf.Amount,
        cf.Method
    FROM dbo.vw_CashFlow cf
    WHERE (@BranchID IS NULL OR cf.BranchID = @BranchID)
      AND cf.TxDate BETWEEN @DateFrom AND @DateTo
    ORDER BY cf.TxDate DESC, cf.Direction;
END;
GO

-- ── SP 5: Get Short & Over Report (تقرير القصور والزيادة) ──────
CREATE OR ALTER PROCEDURE dbo.sp_GetShortOverReport
    @BranchID   NVARCHAR(20) = NULL,
    @PeriodYear SMALLINT     = NULL,
    @PeriodMonth TINYINT     = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @PeriodYear  = ISNULL(@PeriodYear,  YEAR(GETDATE()));
    SET @PeriodMonth = ISNULL(@PeriodMonth, MONTH(GETDATE()));

    SELECT *
    FROM dbo.vw_ShortOverReport sor
    WHERE (@BranchID IS NULL OR sor.BranchID = @BranchID)
    ORDER BY sor.BranchID, ABS(sor.VarianceValue) DESC;
END;
GO

-- ── SP 6: Log User Activity ───────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_LogActivity
    @UserID      NVARCHAR(50),
    @Action      NVARCHAR(20),
    @Module      NVARCHAR(50),
    @RecordID    NVARCHAR(50) = NULL,
    @Description NVARCHAR(500) = NULL,
    @IPAddress   NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO dbo.ActivityLog
        (UserID, Action, Module, RecordID, Description, IPAddress)
    VALUES
        (@UserID, @Action, @Module, @RecordID, @Description, @IPAddress);
END;
GO

-- ── SP 7: Authenticate User (تسجيل الدخول) ───────────────────
CREATE OR ALTER PROCEDURE dbo.sp_AuthenticateUser
    @UserID   NVARCHAR(50),
    @IPAddress NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    -- Return user data (without password hash) for the given UserID
    -- Actual password verification is done in the application layer (Node.js)
    SELECT
        UserID,
        DisplayName,
        Role,
        Color,
        IsAdmin,
        IsActive,
        Permissions,
        ForcePasswordChange,
        LastLogin,
        FailedAttempts,
        LockedUntil
    FROM dbo.SystemUsers
    WHERE UserID = @UserID
      AND IsActive = 1;
END;
GO

-- ── SP 8: Update Login Status ─────────────────────────────────
CREATE OR ALTER PROCEDURE dbo.sp_UpdateLoginStatus
    @UserID        NVARCHAR(50),
    @Success       BIT,
    @IPAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @Success = 1
    BEGIN
        UPDATE dbo.SystemUsers
        SET LastLogin      = GETDATE(),
            FailedAttempts = 0,
            LockedUntil    = NULL,
            UpdatedAt      = GETDATE()
        WHERE UserID = @UserID;

        INSERT INTO dbo.ActivityLog (UserID, Action, Module, Description, IPAddress)
        VALUES (@UserID, N'login', N'auth', N'تسجيل دخول ناجح', @IPAddress);
    END
    ELSE
    BEGIN
        UPDATE dbo.SystemUsers
        SET FailedAttempts = FailedAttempts + 1,
            LockedUntil    = CASE
                WHEN FailedAttempts + 1 >= 5
                THEN DATEADD(MINUTE, 15, GETDATE())
                ELSE NULL
            END,
            UpdatedAt = GETDATE()
        WHERE UserID = @UserID;

        INSERT INTO dbo.ActivityLog (UserID, Action, Module, Description, IPAddress)
        VALUES (@UserID, N'login', N'auth', N'محاولة دخول فاشلة', @IPAddress);
    END;
END;
GO

PRINT 'All stored procedures created successfully.';
