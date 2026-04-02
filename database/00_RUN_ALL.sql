-- ============================================================
-- O-Cash v5.0 — Master Deployment Script
-- Run this file in SQL Server Management Studio (SSMS)
-- Or: sqlcmd -S SERVER -U sa -P PASSWORD -i 00_RUN_ALL.sql
-- ============================================================
-- 
-- EXECUTION ORDER:
--   01 → Create database & core tables
--   02 → Operations tables
--   03 → Finance, HR & logging tables
--   04 → Performance indexes
--   05 → Reporting views
--   06 → Stored procedures
--   07 → Seed / initial data
--
-- ⚠️  REQUIREMENTS:
--   • SQL Server 2016+ or Azure SQL Database
--   • Collation: Arabic_CI_AS (set during database creation)
--   • Minimum permissions: dbcreator (for initial run)
-- ============================================================

PRINT '================================================';
PRINT 'O-Cash v5.0 — Database Deployment Started';
PRINT 'Time: ' + CONVERT(NVARCHAR, GETDATE(), 120);
PRINT '================================================';
GO

:r 01_CREATE_DATABASE.sql
:r 02_OPERATIONS_TABLES.sql
:r 03_FINANCE_HR_TABLES.sql
:r 04_INDEXES.sql
:r 05_VIEWS.sql
:r 06_STORED_PROCEDURES.sql
:r 07_SEED_DATA.sql

GO

PRINT '================================================';
PRINT 'Deployment completed successfully!';
PRINT '================================================';
PRINT '';
PRINT 'Tables created:';
SELECT
    t.name          AS TableName,
    p.rows          AS RowCount,
    CAST(SUM(a.total_pages) * 8 / 1024.0 AS DECIMAL(10,2)) AS SizeMB
FROM sys.tables t
    INNER JOIN sys.indexes     i ON t.object_id = i.object_id
    INNER JOIN sys.partitions  p ON i.object_id = p.object_id AND i.index_id = p.index_id
    INNER JOIN sys.allocation_units a ON p.partition_id = a.container_id
WHERE t.schema_id = SCHEMA_ID('dbo')
  AND i.type IN (0, 1)  -- heap or clustered
GROUP BY t.name, p.rows
ORDER BY t.name;
GO
