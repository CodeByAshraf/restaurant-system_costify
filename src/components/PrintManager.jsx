import { fmt, fmtPct, fmtC, today , getBalanceRows } from '../utils/helpers';
import PrintModal from './PrintModal';

function PrintManager({ type, calc, items, recipes, purchases, sales, waste, transfers, balances, branches, suppliers, branchFilter, cashSales, otherIncome = [], expenses, supplierPayments = [], employees, loans, payroll, onClose }) {
  const branchName = branchFilter === "ALL" ? "جميع الفروع" : branches.find(b => b.id === branchFilter)?.name || "";
  const filteredPurchases = branchFilter === "ALL" ? purchases : purchases.filter(p => p.branchId === branchFilter);
  const filteredSales = branchFilter === "ALL" ? sales : sales.filter(s => s.branchId === branchFilter);
  const filteredWaste = branchFilter === "ALL" ? waste : waste.filter(w => w.branchId === branchFilter);
  const filteredTransfers = branchFilter === "ALL" ? transfers : transfers.filter(t => t.fromBranch === branchFilter || t.toBranch === branchFilter);

  const totals = calc.reportRows.reduce((acc, r) => ({
    openVal: acc.openVal + r.openVal, purchVal: acc.purchVal + r.purchVal,
    availableVal: acc.availableVal + r.availableVal, theoConsumptionVal: acc.theoConsumptionVal + r.theoConsumptionVal,
    wasteVal: acc.wasteVal + r.wasteVal, expectedEndingVal: acc.expectedEndingVal + r.expectedEndingVal,
    actualEndingVal: acc.actualEndingVal + r.actualEndingVal, varianceVal: acc.varianceVal + r.varianceVal,
    transInVal: acc.transInVal + r.transInVal, transOutVal: acc.transOutVal + r.transOutVal,
  }), { openVal: 0, purchVal: 0, availableVal: 0, theoConsumptionVal: 0, wasteVal: 0, expectedEndingVal: 0, actualEndingVal: 0, varianceVal: 0, transInVal: 0, transOutVal: 0 });

  const renderContent = () => {
    if (type === "dashboard" || type === "shortover") return (
      <>
        <div className="print-kpi-grid">
          <div className="print-kpi"><div className="print-kpi-label">% تكلفة الطعام</div><div className="print-kpi-value" style={{ color: calc.foodCostPct > 35 ? "#dc2626" : "#d97706" }}>{fmtPct(calc.foodCostPct)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">إجمالي الإيرادات</div><div className="print-kpi-value">{fmtC(calc.totalRevenue)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">إجمالي الربح</div><div className="print-kpi-value" style={{ color: "#16a34a" }}>{fmtC(calc.grossProfit)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">% الربح</div><div className="print-kpi-value" style={{ color: "#16a34a" }}>{fmtPct(calc.grossProfitPct)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">قيمة الانحراف</div><div className="print-kpi-value" style={{ color: "#dc2626" }}>{fmtC(Math.abs(calc.totalVarianceVal))}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">% الانحراف</div><div className="print-kpi-value" style={{ color: "#dc2626" }}>{fmtPct(calc.variancePct)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">تكلفة الهدر</div><div className="print-kpi-value" style={{ color: "#dc2626" }}>{fmtC(calc.totalWasteCost)}</div></div>
          <div className="print-kpi"><div className="print-kpi-label">دوران المخزون</div><div className="print-kpi-value">{fmt(calc.inventoryTurnover, 1)}x</div></div>
        </div>
        <div className="print-table">
          <table>
            <thead><tr><th>الصنف</th><th>الفئة</th><th>رصيد أول المدة</th><th>المشتريات</th><th>تحويلات واردة</th><th>تحويلات صادرة</th><th>المتاح الصافي</th><th>الاستهلاك النظري</th><th>الهدر</th><th>الرصيد المتوقع</th><th>رصيد آخر المدة</th><th>الانحراف (ج.م)</th><th>الحالة</th></tr></thead>
            <tbody>
              {calc.reportRows.map(r => <tr key={r.id}>
                <td style={{ fontWeight: 700 }}>{r.name}</td><td>{r.category}</td>
                <td>{fmt(r.openQty)}</td><td>{fmt(r.purchQty)}</td>
                <td style={{ color: "#ea580c" }}>{r.transInQty > 0 ? `+${fmt(r.transInQty)}` : "—"}</td>
                <td style={{ color: "#dc2626" }}>{r.transOutQty > 0 ? `-${fmt(r.transOutQty)}` : "—"}</td>
                <td style={{ fontWeight: 700 }}>{fmt(r.available)}</td>
                <td>{fmt(r.theoConsumption, 3)}</td><td>{fmt(r.wasteQty)}</td>
                <td>{fmt(r.expectedEnding, 3)}</td><td>{fmt(r.actualEnding, 2)}</td>
                <td className={r.varianceVal < 0 ? "short-neg" : "short-pos"}>{fmtC(r.varianceVal)}</td>
                <td style={{ fontWeight: 700, color: r.status === "قصور" ? "#dc2626" : r.status === "زيادة" ? "#16a34a" : "#888" }}>{r.status}</td>
              </tr>)}
              <tr className="td-total">
                <td colSpan={2} style={{ fontWeight: 800 }}>الإجماليات</td>
                <td>{fmtC(totals.openVal)}</td><td>{fmtC(totals.purchVal)}</td>
                <td>{fmtC(totals.transInVal)}</td><td>{fmtC(totals.transOutVal)}</td>
                <td>{fmtC(totals.availableVal)}</td><td>{fmtC(totals.theoConsumptionVal)}</td>
                <td>{fmtC(totals.wasteVal)}</td><td>{fmtC(totals.expectedEndingVal)}</td>
                <td>{fmtC(totals.actualEndingVal)}</td>
                <td className={totals.varianceVal < 0 ? "short-neg" : "short-pos"}>{fmtC(totals.varianceVal)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    );

    if (type === "transfers") return (
      <div className="print-table">
        <table>
          <thead><tr><th>رقم التحويل</th><th>التاريخ</th><th>من الفرع</th><th>إلى الفرع</th><th>الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>القيمة</th><th>ملاحظات</th></tr></thead>
          <tbody>
            {filteredTransfers.map(t => { const item = items.find(i => i.id === t.itemId); return <tr key={t.id}>
              <td>{t.id}</td><td>{t.date}</td>
              <td>{branches.find(b => b.id === t.fromBranch)?.name}</td>
              <td>{branches.find(b => b.id === t.toBranch)?.name}</td>
              <td style={{ fontWeight: 700 }}>{item?.name}</td>
              <td>{fmt(t.qty)} {item?.uom}</td>
              <td>{fmtC(t.unitCost)}</td>
              <td style={{ fontWeight: 700 }}>{fmtC(t.qty * t.unitCost)}</td>
              <td>{t.notes}</td>
            </tr>; })}
            <tr className="td-total"><td colSpan={7} style={{ fontWeight: 800 }}>الإجمالي</td><td style={{ fontWeight: 800 }}>{fmtC(filteredTransfers.reduce((s, t) => s + t.qty * t.unitCost, 0))}</td><td></td></tr>
          </tbody>
        </table>
      </div>
    );

    if (type === "balances") return (
      <div className="print-table">
        <table>
          <thead><tr><th>الصنف</th><th>الفئة</th><th>الوحدة</th><th>التكلفة المعيارية</th><th>كمية أول المدة</th><th>قيمة أول المدة</th><th>كمية آخر المدة</th><th>قيمة آخر المدة</th><th>الفرع</th></tr></thead>
          <tbody>
            {branches.map(br => items.map(item => {
              const row = getBalanceRows(balances[br.id]).find(b => b?.itemId === item.id);
              if (!row) return null;
              return <tr key={`${br.id}-${item.id}`}>
                <td style={{ fontWeight: 700 }}>{item.name}</td><td>{item.category}</td><td>{item.uom}</td><td>{fmtC(item.cost)}</td>
                <td>{fmt(row.openQty)}</td><td>{fmtC(row.openValue)}</td>
                <td>{fmt(row.closeQty)}</td><td>{fmtC(row.closeValue)}</td>
                <td>{br.name}</td>
              </tr>;
            }))}
          </tbody>
        </table>
      </div>
    );

    if (type === "purchases") return (
      <div className="print-table">
        <table>
          <thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>الفرع</th><th>الصنف</th><th>المورد</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
          <tbody>
            {filteredPurchases.map(p => { const item = items.find(i => i.id === p.itemId); const br = branches.find(b => b.id === p.branchId); return <tr key={p.id}>
              <td>{p.invoiceNo}</td><td>{p.date}</td><td>{br?.name}</td>
              <td style={{ fontWeight: 700 }}>{item?.name}</td><td>{p.supplier}</td>
              <td>{fmt(p.qty)} {item?.uom}</td><td>{fmtC(p.unitCost)}</td>
              <td style={{ fontWeight: 700 }}>{fmtC(p.qty * p.unitCost)}</td>
            </tr>; })}
            <tr className="td-total"><td colSpan={7} style={{ fontWeight: 800 }}>الإجمالي</td><td style={{ fontWeight: 800 }}>{fmtC(filteredPurchases.reduce((s, p) => s + p.qty * p.unitCost, 0))}</td></tr>
          </tbody>
        </table>
      </div>
    );

    if (type === "sales") return (
      <div className="print-table">
        <table>
          <thead><tr><th>التاريخ</th><th>الفرع</th><th>الصنف</th><th>الكمية</th><th>سعر البيع</th><th>إجمالي الإيراد</th><th>تكلفة الطعام</th></tr></thead>
          <tbody>
            {filteredSales.map(s => { const r = recipes.find(rc => rc.id === s.recipeId); const rc = r ? calc.recipeCosts[r.id] : null; const br = branches.find(b => b.id === s.branchId); return <tr key={s.id}>
              <td>{s.date}</td><td>{br?.name}</td><td style={{ fontWeight: 700 }}>{r?.name}</td>
              <td>{s.qty}</td><td>{r ? fmtC(r.sellingPrice) : "—"}</td>
              <td style={{ fontWeight: 700, color: "#16a34a" }}>{fmtC(r ? r.sellingPrice * s.qty : 0)}</td>
              <td style={{ color: "#d97706" }}>{fmtC(rc ? rc.stdCost * s.qty : 0)}</td>
            </tr>; })}
            <tr className="td-total">
              <td colSpan={5} style={{ fontWeight: 800 }}>الإجمالي</td>
              <td style={{ fontWeight: 800 }}>{fmtC(filteredSales.reduce((s, sale) => { const r = recipes.find(r => r.id === sale.recipeId); return s + (r ? r.sellingPrice * sale.qty : 0); }, 0))}</td>
              <td style={{ fontWeight: 800 }}>{fmtC(filteredSales.reduce((s, sale) => { const r = recipes.find(r => r.id === sale.recipeId); const rc = r ? calc.recipeCosts[r.id] : null; return s + (rc ? rc.stdCost * sale.qty : 0); }, 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );

    if (type === "waste") return (
      <div className="print-table">
        <table>
          <thead><tr><th>التاريخ</th><th>الفرع</th><th>الصنف</th><th>الفئة</th><th>الكمية</th><th>سعر الوحدة</th><th>التكلفة</th><th>السبب</th></tr></thead>
          <tbody>
            {filteredWaste.map(w => { const item = items.find(i => i.id === w.itemId); const br = branches.find(b => b.id === w.branchId); return <tr key={w.id}>
              <td>{w.date}</td><td>{br?.name}</td><td style={{ fontWeight: 700 }}>{item?.name}</td><td>{item?.category}</td>
              <td>{fmt(w.qty)} {item?.uom}</td><td>{item ? fmtC(item.cost) : "—"}</td>
              <td style={{ fontWeight: 700, color: "#dc2626" }}>{fmtC(item ? item.cost * w.qty : 0)}</td><td>{w.reason}</td>
            </tr>; })}
            <tr className="td-total"><td colSpan={6} style={{ fontWeight: 800 }}>إجمالي تكلفة الهدر</td><td style={{ fontWeight: 800, color: "#dc2626" }}>{fmtC(filteredWaste.reduce((s, w) => { const item = items.find(i => i.id === w.itemId); return s + (item ? item.cost * w.qty : 0); }, 0))}</td><td></td></tr>
          </tbody>
        </table>
      </div>
    );

    if (type === "suppliers") return (
      <div className="print-table">
        <table>
          <thead><tr><th>الكود</th><th>اسم المورد</th><th>المسؤول</th><th>الهاتف</th><th>التخصص</th><th>البريد</th><th>العنوان</th></tr></thead>
          <tbody>
            {(suppliers||[]).map(s => <tr key={s.id}>
              <td style={{ fontFamily: "'Cairo',sans-serif" }}>{s.id}</td>
              <td style={{ fontWeight: 700 }}>{s.name}</td>
              <td>{s.contact}</td><td>{s.phone}</td><td>{s.category}</td><td>{s.email}</td><td>{s.address}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    );

    if (type === "branches") return (
      <div className="print-table">
        <table>
          <thead><tr><th>الكود</th><th>اسم الفرع</th><th>المدينة</th><th>المدير</th><th>الهاتف</th><th>العنوان</th></tr></thead>
          <tbody>
            {branches.map(b => <tr key={b.id}>
              <td style={{ fontFamily: "'Cairo',sans-serif" }}>{b.id}</td>
              <td style={{ fontWeight: 700 }}>{b.name}</td>
              <td>{b.city}</td><td>{b.manager}</td><td>{b.phone||"—"}</td><td>{b.address||"—"}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    );

    if (type === "items") return (
      <div className="print-table">
        <table>
          <thead><tr><th>الكود</th><th>الاسم</th><th>الفئة</th><th>وحدة القياس</th><th>التكلفة المعيارية</th><th>المورد</th></tr></thead>
          <tbody>
            {items.map(item => <tr key={item.id}>
              <td style={{ fontFamily: "'Cairo',sans-serif" }}>{item.id}</td>
              <td style={{ fontWeight: 700 }}>{item.name}</td>
              <td>{item.category}</td><td>{item.uom}</td>
              <td>{fmtC(item.cost)}</td><td>{item.supplier}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    );

    if (type === "recipes") return (
      <div className="print-table">
        <table>
          <thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>التكلفة المعيارية</th><th>% تكلفة الطعام</th><th>المكونات</th></tr></thead>
          <tbody>
            {recipes.map(r => { const rc = calc.recipeCosts[r.id]; return <tr key={r.id}>
              <td style={{ fontFamily: "'Cairo',sans-serif" }}>{r.id}</td>
              <td style={{ fontWeight: 700 }}>{r.name}</td>
              <td>{fmtC(r.sellingPrice)}</td><td>{fmtC(rc?.stdCost || 0)}</td>
              <td style={{ fontWeight: 700, color: (rc?.foodCostPct || 0) > 35 ? "#dc2626" : "#16a34a" }}>{fmtPct(rc?.foodCostPct || 0)}</td>
              <td style={{ fontSize: 10 }}>{r.ingredients.map(ing => { const item = items.find(i => i.id === ing.itemId); return `${item?.name || ing.itemId} (${ing.qty} ${item?.uom})`; }).join(" | ")}</td>
            </tr>; })}
          </tbody>
        </table>
      </div>
    );
    return null;
  };

  const titles = {
    dashboard: "لوحة التحكم والملخص المالي", shortover: "تقرير القصور والزيادة",
    suppliers: "قائمة الموردين المعتمدين", branches: "قائمة الفروع",
    transfers: "سجل التحويلات بين الفروع", balances: "أرصدة أول وآخر المدة",
    purchases: "سجل المشتريات", sales: "سجل المبيعات", waste: "سجل الهدر والتسويات",
    items: "دليل الأصناف والمواد الخام", recipes: "وصفات قائمة الطعام",
    cashsales: "سجل المبيعات النقدية", expenses: "سجل المصروفات",
    hr: "تقرير الموارد البشرية", all: "التقرير الشامل — كل العمليات",
  };

  return (
    <PrintModal title={titles[type] || "تقرير"} subtitle={`${branchName} — ${today()}`} branch={branchName} onClose={onClose}>
      {renderContent()}
    </PrintModal>
  );
}

export default PrintManager;
