import { buildReportHtml, buildCashFlowHtml, openPrintWindow } from '../utils/printUtils';

// filteredData: البيانات المفلترة اللي شايفها على الشاشة
// لو مش موجودة يرجع للبيانات الكاملة (backward compat)
function PrintPdfBtn({
  title, branch, reportType, periodLabel = '',
  calc, items, recipes, balances, branches, suppliers, branchFilter,
  loans, employees, payroll, otherIncome, supplierPayments,
  departments, deptTransfers,
  // البيانات المفلترة (الأولوية) vs الكاملة (fallback)
  purchases,    filteredPurchases,
  sales,        filteredSales,
  waste,        filteredWaste,
  transfers,    filteredTransfers,
  cashSales,    filteredCashSales,
  expenses,     filteredExpenses,
}) {
  const handlePdf = () => {
    // استخدم المفلترة لو موجودة، وإلا الكاملة
    const fp = filteredPurchases ?? purchases ?? [];
    const fs = filteredSales     ?? sales     ?? [];
    const fw = filteredWaste     ?? waste     ?? [];
    const ft = filteredTransfers ?? transfers ?? [];
    const fc = filteredCashSales ?? cashSales ?? [];
    const fe = filteredExpenses  ?? expenses  ?? [];

    let bodyHtml;
    if (reportType === 'cashflow') {
      bodyHtml = buildCashFlowHtml(
        fc, otherIncome || [], fe,
        supplierPayments || [], payroll || [], loans || [],
        branches || [], branchFilter || 'ALL'
      );
    } else {
      bodyHtml = buildReportHtml(
        reportType || 'items',
        calc || { reportRows: [], recipeCosts: {} },
        items || [], recipes || [], fp, fs,
        fw, ft, balances || {},
        branches || [], suppliers || [], branchFilter || 'ALL',
        fc, fe,
        employees || [], loans || [], payroll || [],
        otherIncome || [], supplierPayments || [],
        departments || [], deptTransfers || []
      );
    }
    openPrintWindow(title, branch || '', bodyHtml, reportType, periodLabel);
  };

  return (
    <button
      className="btn"
      style={{ background:'rgba(220,38,38,0.1)', color:'#e53e3e', border:'1px solid rgba(220,38,38,0.25)', display:'flex', alignItems:'center', gap:6 }}
      onClick={handlePdf}
      title="حفظ PDF — البيانات المعروضة حالياً"
    >
      📄 حفظ PDF
    </button>
  );
}

export default PrintPdfBtn;
