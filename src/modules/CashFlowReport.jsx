import { useState, useMemo, useCallback, useEffect } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC } from '../utils/helpers';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';

// ══════════════════════════════════════════════════════════════
//  تقرير الحركة النقدية الكامل
//  الوارد: مبيعات نقدية + إيرادات أخرى
//  الصادر: مصروفات تشغيلية + مدفوعات موردين + رواتب + سلف
// ══════════════════════════════════════════════════════════════

const METHOD_COLOR = { "نقدي":"var(--green)", "تحويل بنكي":"var(--blue)", "محافظ إلكترونية":"var(--purple)" };
const METHOD_ICON  = { "نقدي":"💵", "تحويل بنكي":"🏦", "محافظ إلكترونية":"📱" };

function CashFlowReport({
  cashSales = [], otherIncome = [],
  expenses = [], supplierPayments = [], payroll = [], loans = [],
  branches = [], branchFilter = "ALL", setBranchFilter,
  onBack,
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [activeTab, setActiveTab] = useState("summary");

  // ESC للرجوع
  const handleEsc = useCallback(e => { if (e.key === "Escape" && onBack) onBack(); }, [onBack]);
  useEffect(() => { window.addEventListener("keydown", handleEsc); return () => window.removeEventListener("keydown", handleEsc); }, [handleEsc]);

  // ─── بناء جميع الحركات الواردة والصادرة ───────────────────
  const allMovements = useMemo(() => {
    const rows = [];

    // ++ مبيعات نقدية
    cashSales.forEach(s => rows.push({
      id: s.id, date: s.date, dir: "in",
      section: "مبيعات نقدية", category: "مبيعات نقدية",
      description: s.notes || "إيراد مبيعات يومي",
      amount: +s.amount, method: s.method || "نقدي",
      branchId: s.branchId, icon: "💰",
    }));

    // ++ إيرادات أخرى
    otherIncome.forEach(o => rows.push({
      id: o.id, date: o.date, dir: "in",
      section: "إيرادات أخرى", category: o.type || "إيراد آخر",
      description: o.description,
      amount: +o.amount, method: o.method || "نقدي",
      branchId: o.branchId, icon: "💎",
    }));

    // −− مصروفات تشغيلية
    expenses.forEach(e => rows.push({
      id: e.id, date: e.date, dir: "out",
      section: "مصروفات", category: e.category || "مصروفات",
      description: e.description,
      amount: +e.amount, method: e.method || "نقدي",
      branchId: e.branchId, icon: "📊",
    }));

    // −− مدفوعات موردين
    supplierPayments.forEach(p => rows.push({
      id: p.id, date: p.date, dir: "out",
      section: "مدفوعات موردين", category: "مدفوعات موردين",
      description: p.notes || "دفعة مورد",
      amount: +p.amount, method: p.method || "نقدي",
      branchId: p.branchId || "", icon: "🏭",
    }));

    // −− رواتب
    payroll.forEach(p => rows.push({
      id: p.id, date: p.paidDate || (p.month + "-01"), dir: "out",
      section: "رواتب وأجور", category: "رواتب وأجور",
      description: `مرتبات ${p.month}`,
      amount: +(p.net || p.netSalary || 0), method: "نقدي",
      branchId: "", icon: "👥",
    }));

    // −− سلف موظفين
    loans.forEach(l => {
      if (+l.amount > 0) rows.push({
        id: "L-" + l.id, date: l.date, dir: "out",
        section: "سلف موظفين", category: "سلف موظفين",
        description: l.reason || "سلفة موظف",
        amount: +l.amount, method: "نقدي",
        branchId: "", icon: "💳",
      });
    });

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [cashSales, otherIncome, expenses, supplierPayments, payroll, loans]);

  // ─── فلترة ──────────────────────────────────────────────────
  const filtered = useMemo(() => allMovements.filter(m => {
    const matchBranch = branchFilter === "ALL" || m.branchId === branchFilter || m.branchId === "";
    const matchFrom   = !dateFrom || m.date >= dateFrom;
    const matchTo     = !dateTo   || m.date <= dateTo;
    return matchBranch && matchFrom && matchTo;
  }), [allMovements, branchFilter, dateFrom, dateTo]);

  // ─── إجماليات ───────────────────────────────────────────────
  const totalIn  = filtered.filter(m => m.dir === "in").reduce((s, m) => s + m.amount, 0);
  const totalOut = filtered.filter(m => m.dir === "out").reduce((s, m) => s + m.amount, 0);
  const netBalance = totalIn - totalOut;

  // ملخص بالقسم
  const sections = [
    { key: "مبيعات نقدية",    dir: "in",  icon: "💰", color: "var(--green)"  },
    { key: "إيرادات أخرى",    dir: "in",  icon: "💎", color: "var(--accent)" },
    { key: "مصروفات",         dir: "out", icon: "📊", color: "var(--red)"    },
    { key: "مدفوعات موردين",  dir: "out", icon: "🏭", color: "var(--orange)" },
    { key: "رواتب وأجور",     dir: "out", icon: "👥", color: "var(--purple)" },
    { key: "سلف موظفين",      dir: "out", icon: "💳", color: "var(--blue)"   },
  ].map(s => ({
    ...s,
    total: filtered.filter(m => m.section === s.key).reduce((a, m) => a + m.amount, 0),
    count: filtered.filter(m => m.section === s.key).length,
  }));

  // تفاصيل المصروفات بالفئة
  const expenseByCategory = useMemo(() => {
    const cats = {};
    filtered.filter(m => m.section === "مصروفات").forEach(m => {
      if (!cats[m.category]) cats[m.category] = 0;
      cats[m.category] += m.amount;
    });
    return Object.entries(cats).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  // رصيد متراكم
  const withRunning = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => a.date.localeCompare(b.date));
    let run = 0;
    return sorted.map(m => {
      run += m.dir === "in" ? m.amount : -m.amount;
      return { ...m, running: run };
    }).reverse();
  }, [filtered]);

  const balColor = b => b >= 0 ? "var(--green)" : "var(--red)";
  const hasFilters = dateFrom || dateTo;

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="page-title">💹 تقرير الحركة النقدية</div>
          <div className="page-sub">// مبيعات + إيرادات أخرى − مصروفات − رواتب − سلف — {onBack ? <span style={{ color:"var(--text3)" }}>ESC للرجوع</span> : null}</div>
        </div>
        <div className="flex-gap">
          {onBack && <button className="btn btn-ghost" onClick={onBack}>← رجوع</button>}
          <PrintPdfBtn title="تقرير الحركة النقدية" onPrint={() => {}}
            reportType="cashflow"
            calc={{reportRows:[],recipeCosts:{}}} items={[]} recipes={[]} purchases={[]}
            sales={[]} waste={[]} transfers={[]} balances={{}} branches={branches} suppliers={[]}
            branchFilter={branchFilter}
            cashSales={cashSales.filter(s => (!dateFrom||s.date>=dateFrom)&&(!dateTo||s.date<=dateTo))}
            otherIncome={otherIncome.filter(o => (!dateFrom||o.date>=dateFrom)&&(!dateTo||o.date<=dateTo))}
            expenses={expenses.filter(e => (!dateFrom||e.date>=dateFrom)&&(!dateTo||e.date<=dateTo))}
            supplierPayments={supplierPayments.filter(p => (!dateFrom||p.date>=dateFrom)&&(!dateTo||p.date<=dateTo))}
            employees={[]} loans={loans} payroll={payroll} />
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* فلاتر */}
      <div className="card" style={{ padding:"12px 18px", marginBottom:14 }}>
        <div style={{ display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
          <span style={{ fontSize:12, fontWeight:700, color:"var(--text3)", marginLeft:6 }}>📅 الفترة:</span>
          <input className="form-input" type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} style={{ flex:"0 0 165px" }} placeholder="من" />
          <span style={{ color:"var(--text3)" }}>—</span>
          <input className="form-input" type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} style={{ flex:"0 0 165px" }} placeholder="إلى" />
          {hasFilters && <button className="btn btn-ghost btn-sm" onClick={()=>{ setDateFrom(""); setDateTo(""); }}>✕ مسح</button>}
          <span style={{ fontSize:11, color:"var(--text3)", marginRight:"auto", fontFamily:"'Cairo',sans-serif" }}>{filtered.length} حركة</span>
        </div>
      </div>

      {/* KPI الرئيسية */}
      <div className="kpi-grid" style={{ gridTemplateColumns:"repeat(4,1fr)", marginBottom:18 }}>
        <div className="kpi-card" style={{ borderTop:`3px solid ${balColor(netBalance)}`, gridColumn:"span 1" }}>
          <div className="kpi-label">🏦 صافي الرصيد</div>
          <div className="kpi-value" style={{ color:balColor(netBalance), fontSize:22 }}>{fmtC(netBalance)}</div>
          <div className="kpi-sub" style={{ color: netBalance >= 0 ? "var(--green)" : "var(--red)" }}>{netBalance >= 0 ? "▲ رصيد موجب" : "▼ عجز"}</div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">💰 إجمالي الوارد</div>
          <div className="kpi-value" style={{ fontSize:20 }}>{fmtC(totalIn)}</div>
          <div className="kpi-sub">مبيعات + إيرادات أخرى</div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-label">📤 إجمالي الصادر</div>
          <div className="kpi-value" style={{ fontSize:20 }}>{fmtC(totalOut)}</div>
          <div className="kpi-sub">مصروفات + رواتب + سلف</div>
        </div>
        <div className="kpi-card" style={{ borderTop:"3px solid var(--accent)" }}>
          <div className="kpi-label">📊 نسبة المصروفات</div>
          <div className="kpi-value" style={{ fontSize:20, color: totalIn > 0 && totalOut/totalIn > 0.8 ? "var(--red)" : "var(--accent)" }}>
            {totalIn > 0 ? (totalOut/totalIn*100).toFixed(1) + "%" : "—"}
          </div>
          <div className="kpi-sub">من إجمالي الوارد</div>
        </div>
      </div>

      {/* ملخص الأقسام */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:18 }}>
        {/* الوارد */}
        <div className="card" style={{ borderTop:"2px solid var(--green)", marginBottom:0 }}>
          <div className="card-title" style={{ color:"var(--green)" }}>📥 الوارد — {fmtC(totalIn)}</div>
          {sections.filter(s => s.dir === "in").map(s => (
            <div key={s.key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--border)" }}>
              <span style={{ fontSize:13, fontWeight:700 }}>{s.icon} {s.key}</span>
              <div style={{ textAlign:"left" }}>
                <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800, color:s.color }}>{fmtC(s.total)}</div>
                <div style={{ fontSize:10, color:"var(--text3)", textAlign:"right" }}>{s.count} بند • {totalIn > 0 ? (s.total/totalIn*100).toFixed(1) : 0}%</div>
              </div>
            </div>
          ))}
          <div style={{ display:"flex", justifyContent:"space-between", padding:"10px 0 0", fontWeight:900, fontSize:14 }}>
            <span style={{ color:"var(--green)" }}>الإجمالي</span>
            <span style={{ color:"var(--green)", fontFamily:"'Cairo',sans-serif" }}>{fmtC(totalIn)}</span>
          </div>
        </div>

        {/* الصادر */}
        <div className="card" style={{ borderTop:"2px solid var(--red)", marginBottom:0 }}>
          <div className="card-title" style={{ color:"var(--red)" }}>📤 الصادر — {fmtC(totalOut)}</div>
          {sections.filter(s => s.dir === "out").map(s => (
            <div key={s.key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--border)" }}>
              <span style={{ fontSize:13, fontWeight:700 }}>{s.icon} {s.key}</span>
              <div style={{ textAlign:"left" }}>
                <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800, color:s.color }}>{fmtC(s.total)}</div>
                <div style={{ fontSize:10, color:"var(--text3)", textAlign:"right" }}>{s.count} بند • {totalOut > 0 ? (s.total/totalOut*100).toFixed(1) : 0}%</div>
              </div>
            </div>
          ))}
          <div style={{ display:"flex", justifyContent:"space-between", padding:"10px 0 0", fontWeight:900, fontSize:14 }}>
            <span style={{ color:"var(--red)" }}>الإجمالي</span>
            <span style={{ color:"var(--red)", fontFamily:"'Cairo',sans-serif" }}>{fmtC(totalOut)}</span>
          </div>
        </div>
      </div>

      {/* صافي الرصيد شريط */}
      <div style={{
        background: netBalance >= 0 ? "rgba(31,212,160,0.08)" : "rgba(240,82,82,0.08)",
        border: `1px solid ${netBalance >= 0 ? "rgba(31,212,160,0.3)" : "rgba(240,82,82,0.3)"}`,
        borderRadius:12, padding:"16px 24px", marginBottom:18,
        display:"flex", justifyContent:"space-between", alignItems:"center"
      }}>
        <div>
          <div style={{ fontSize:12, fontWeight:800, color:"var(--text3)", marginBottom:4 }}>💹 صافي الرصيد النقدي</div>
          <div style={{ fontSize:11, color:"var(--text3)" }}>إجمالي الوارد {fmtC(totalIn)} − إجمالي الصادر {fmtC(totalOut)}</div>
        </div>
        <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:28, fontWeight:900, color:balColor(netBalance) }}>{fmtC(netBalance)}</div>
      </div>

      {/* تفاصيل المصروفات بالفئة */}
      {expenseByCategory.length > 0 && (
        <div className="card">
          <div className="card-title">📊 تفاصيل المصروفات بالفئة</div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(200px, 1fr))", gap:10 }}>
            {expenseByCategory.map(([cat, total]) => (
              <div key={cat} style={{ background:"var(--surface2)", borderRadius:8, padding:"10px 14px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <span style={{ fontSize:13, fontWeight:700 }}>{cat}</span>
                <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, color:"var(--red)" }}>{fmtC(total)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* تبويبات التفاصيل */}
      <div className="tabs">
        <div className={`tab${activeTab==="summary"?"active":""}`} onClick={()=>setActiveTab("summary")}>📊 ملخص الأقسام</div>
        <div className={`tab${activeTab==="movements"?"active":""}`} onClick={()=>setActiveTab("movements")}>📋 الحركات التفصيلية</div>
      </div>

      {/* جدول ملخص الأقسام */}
      {activeTab === "summary" && (
        <div className="card">
          <div className="card-title">ملخص الحركة النقدية بالأقسام</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>القسم</th><th>الاتجاه</th><th>عدد البنود</th><th>المبلغ</th><th>% من الإجمالي</th></tr>
              </thead>
              <tbody>
                {sections.map(s => s.total > 0 && (
                  <tr key={s.key}>
                    <td className="td-main">{s.icon} {s.key}</td>
                    <td><span style={{ fontSize:12, fontWeight:700, color: s.dir==="in"?"var(--green)":"var(--red)" }}>{s.dir==="in"?"▲ وارد":"▼ صادر"}</span></td>
                    <td className="td-mono">{s.count}</td>
                    <td className="td-mono" style={{ color:s.color, fontWeight:800 }}>{fmtC(s.total)}</td>
                    <td className="td-mono" style={{ color:"var(--text3)" }}>
                      {(s.dir==="in" && totalIn>0) ? (s.total/totalIn*100).toFixed(1)+"% من الوارد"
                       : (s.dir==="out" && totalOut>0) ? (s.total/totalOut*100).toFixed(1)+"% من الصادر" : "—"}
                    </td>
                  </tr>
                ))}
                <tr className="totals-row">
                  <td className="td-main" colSpan={2}>صافي الرصيد</td>
                  <td className="td-mono">{filtered.length}</td>
                  <td className="td-mono" style={{ color:balColor(netBalance), fontWeight:900, fontSize:15 }}>{fmtC(netBalance)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* جدول الحركات التفصيلية مع رصيد متراكم */}
      {activeTab === "movements" && (
        <div className="card">
          <div className="flex-between" style={{ marginBottom:12 }}>
            <span className="card-title" style={{ marginBottom:0 }}>الحركات التفصيلية ({withRunning.length})</span>
            <span style={{ fontWeight:800, color:balColor(netBalance) }}>الرصيد: {fmtC(netBalance)}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>التاريخ</th><th>القسم</th><th>البيان</th><th>طريقة الدفع</th><th style={{ color:"var(--green)" }}>وارد ▲</th><th style={{ color:"var(--red)" }}>صادر ▼</th><th>الرصيد المتراكم</th></tr>
              </thead>
              <tbody>
                {withRunning.length === 0 && <tr><td colSpan={7} style={{ textAlign:"center", padding:30, color:"var(--text3)" }}>لا توجد حركات بالفلاتر المحددة</td></tr>}
                {withRunning.map(m => {
                  const br = branches.find(b => b.id === m.branchId);
                  return (
                    <tr key={m.id} style={{ background: m.dir==="in" ? "rgba(31,212,160,0.02)" : "rgba(240,82,82,0.02)" }}>
                      <td className="td-mono">{m.date}</td>
                      <td><span style={{ fontSize:12, fontWeight:700, color: m.dir==="in"?"var(--green)":"var(--red)" }}>{m.icon} {m.section}</span></td>
                      <td className="td-main" style={{ fontSize:13 }}>
                        {m.description}
                        {br && <span style={{ marginRight:6, fontSize:10, color:"var(--blue)", background:"rgba(37,99,235,.08)", padding:"1px 6px", borderRadius:8 }}>{br.name}</span>}
                      </td>
                      <td><span style={{ color:METHOD_COLOR[m.method], fontWeight:700, fontSize:12 }}>{METHOD_ICON[m.method]} {m.method}</span></td>
                      <td className="td-mono" style={{ color:"var(--green)", fontWeight:700 }}>{m.dir==="in" ? fmtC(m.amount) : "—"}</td>
                      <td className="td-mono" style={{ color:"var(--red)", fontWeight:700 }}>{m.dir==="out" ? fmtC(m.amount) : "—"}</td>
                      <td className="td-mono" style={{ color:balColor(m.running), fontWeight:800 }}>{fmtC(m.running)}</td>
                    </tr>
                  );
                })}
                {withRunning.length > 0 && (
                  <tr className="totals-row">
                    <td colSpan={4} className="td-main">الإجماليات</td>
                    <td className="td-mono" style={{ color:"var(--green)" }}>{fmtC(totalIn)}</td>
                    <td className="td-mono" style={{ color:"var(--red)" }}>{fmtC(totalOut)}</td>
                    <td className="td-mono" style={{ color:balColor(netBalance), fontWeight:900 }}>{fmtC(netBalance)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const CashFlowReportSafe = withErrorBoundary(CashFlowReport, 'CashFlowReport');
export default CashFlowReportSafe;
