import { useState, useMemo, useEffect } from 'react';
import { useModal } from '../components/GlobalModal';
import { useTransactionEngine } from '../engine/TransactionEngine';
import { useHRStore }           from '../stores/useHRStore';
import { runHRTransaction } from '../stores/useAtomicStore';
import { useShallow }           from 'zustand/react/shallow';
import { fmtC, genId, safeId } from '../utils/helpers';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { JOB_TITLES } from '../data/initialData';
import PrintPdfBtn from '../components/PrintPdfBtn';
import SlidePanel from '../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';
import SearchableSelect from '../components/SearchableSelect';
import { useFinanceStore } from '../stores/useFinanceStore';
import { useToastNotify }  from '../hooks/useToastNotify';

function F({ label, required, error, span, children }) {
  return (
    <div className="sp-form-group" style={span ? { gridColumn: `span ${span}` } : {}}>
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

const ARABIC_MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

// ── مساعد: معيار الـ field بالاسمين القديم والجديد ─────────────
const pEmpId    = (p) => p.empId      || p.employeeId || "";
const pBasic    = (p) => p.baseSalary || p.basic      || 0;
const pBonus    = (p) => p.bonus      || p.incentives + (p.rewards||0) || 0;
const pDeduct   = (p) => p.deductions || p.cashDeduction || 0;
const pLoan     = (p) => p.loanDeduct    || p.loanDeduction  || 0;
const pDeferred = (p) => p.deferredDeduct || 0;

// ── نافذة طباعة مفردة المرتب الكاملة ────────────────────────────
const AM = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

function PayslipPrintModal({ p, emp, branches, onClose }) {
  const monthLabel = (() => {
    if (p.salaryMonthName) return p.salaryMonthName + " " + (p.month||"").split("-")[0];
    const [y,m] = (p.month||"").split("-");
    return (AM[+m-1]||"") + " " + (y||"");
  })();
  const branchName  = branches?.find(b => b.id === (p.branchId || emp?.branchId))?.name || "—";
  const basic       = pBasic(p);
  const incentives  = p.incentives  || 0;
  const rewards     = p.rewards     || 0;
  const bonus       = p.bonus != null ? p.bonus : (incentives + rewards);
  const totalAdd    = p.totalAdditions != null ? p.totalAdditions : bonus;
  const cashDed     = p.cashDeduction  || 0;
  const loanDed     = pLoan(p);
  const deferredDed = pDeferred(p);
  const extraItems  = Array.isArray(p.deductionItems) ? p.deductionItems : [];
  const extraTotal  = extraItems.reduce((s,d) => s + (+d.amount||0), 0);
  const totalDed    = p.totalDeductions != null ? p.totalDeductions : (cashDed + loanDed + deferredDed + extraTotal);
  const hasWorkDays = p.workDays != null;

  // ── HTML للطباعة ────────────────────────────────────────────
  const printHTML = () => `
<!DOCTYPE html><html dir="rtl"><head>
<meta charset="UTF-8">
<title>مفردة مرتب — ${emp?.name||""} — ${monthLabel}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Cairo',sans-serif;color:#0f172a;padding:24px 28px;direction:rtl;font-size:13px;background:#fff}
  .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #1e40af;padding-bottom:14px;margin-bottom:18px}
  .logo{font-size:22px;font-weight:900;color:#1e40af}.logo-sub{font-size:10px;color:#6b7280;margin-top:3px;font-family:'Cairo',sans-serif}
  .doc-title{text-align:left}.doc-name{font-size:15px;font-weight:900;color:#0f172a}.doc-date{font-size:11px;color:#9ca3af;margin-top:3px}
  .section{margin-bottom:16px}
  .sec-title{font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;padding:6px 12px;border-radius:6px;margin-bottom:8px;display:flex;align-items:center;gap:6px}
  .sec-blue{background:#eff6ff;color:#1e40af}.sec-amber{background:#fffbeb;color:#92400e}
  .sec-green{background:#f0fdf4;color:#14532d}.sec-red{background:#fef2f2;color:#991b1b}
  .info-grid{display:grid;grid-template-columns:1fr 1fr;gap:0}
  .info-row{display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid #f1f5f9;font-size:12px}
  .info-row:nth-child(even){background:#f8faff}
  .lbl{color:#6b7280;font-weight:600}.val{font-weight:700;color:#0f172a}
  .days-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:4px}
  .day-box{background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:10px;text-align:center}
  .day-num{font-size:22px;font-weight:900;color:#0369a1}.day-lbl{font-size:10px;color:#6b7280;margin-top:2px}
  .day-box.net{background:#ecfdf5;border-color:#6ee7b7}.day-box.net .day-num{color:#065f46}
  .day-box.absent{background:#fef2f2;border-color:#fca5a5}.day-box.absent .day-num{color:#991b1b}
  .pay-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .pay-box{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px}
  .pay-lbl{font-size:10px;color:#92400e;font-weight:700;margin-bottom:4px}
  .pay-val{font-size:18px;font-weight:900;color:#78350f;font-family:'Cairo',sans-serif}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th{padding:8px 12px;text-align:right;font-weight:800;font-size:11px;border-bottom:2px solid}
  td{padding:7px 12px;border-bottom:1px solid #f1f5f9}
  tr:last-child td{border-bottom:none}
  .th-green{background:#f0fdf4;color:#14532d;border-color:#86efac}
  .th-red{background:#fef2f2;color:#991b1b;border-color:#fca5a5}
  .val-green{color:#16a34a;font-weight:800;font-family:'Cairo',sans-serif}
  .val-red{color:#dc2626;font-weight:800;font-family:'Cairo',sans-serif}
  .val-orange{color:#d97706;font-weight:800;font-family:'Cairo',sans-serif}
  .val-purple{color:#7c3aed;font-weight:800;font-family:'Cairo',sans-serif}
  .tot-row td{background:#f8faff;font-weight:900;border-top:2px solid #e5e7eb}
  .sub-table{margin-top:10px;border:1px solid #fecaca;border-radius:6px;overflow:hidden}
  .sub-table table th{padding:6px 10px;font-size:10px}
  .sub-table table td{padding:6px 10px;font-size:11px}
  .net-box{background:linear-gradient(135deg,#eff6ff,#dbeafe);border:2px solid #2563eb;border-radius:12px;padding:18px 24px;display:flex;justify-content:space-between;align-items:center;margin-top:16px}
  .net-label{font-size:18px;font-weight:900;color:#1e40af}.net-amount{font-size:36px;font-weight:900;color:#16a34a;font-family:'Cairo',sans-serif}
  .footer{margin-top:20px;padding-top:12px;border-top:1px solid #e5e7eb;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af}
  .sig-box{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:20px}
  .sig{border-top:1px dashed #9ca3af;padding-top:6px;text-align:center;font-size:10px;color:#6b7280}
  @media print{body{padding:12px}@page{margin:1cm}}
</style></head><body>

<div class="header">
  <div>
    <div class="logo">💼 Costify POS</div>
    <div class="logo-sub">Control Your Costs. Grow Your Profit.</div>
  </div>
  <div class="doc-title">
    <div class="doc-name">مفردة تقفيل مرتب</div>
    <div class="doc-date">تاريخ الطباعة: ${new Date().toLocaleDateString("ar-EG")}</div>
  </div>
</div>

<!-- بيانات الموظف -->
<div class="section">
  <div class="sec-title sec-blue">👤 بيانات الموظف</div>
  <div class="info-grid">
    <div class="info-row"><span class="lbl">اسم الموظف</span><span class="val">${emp?.name||"—"}</span></div>
    <div class="info-row"><span class="lbl">الوظيفة</span><span class="val">${emp?.job||"—"}</span></div>
    <div class="info-row"><span class="lbl">كود الموظف</span><span class="val">${emp?.id||"—"}</span></div>
    <div class="info-row"><span class="lbl">تاريخ التعيين</span><span class="val">${emp?.hireDate||"—"}</span></div>
    <div class="info-row"><span class="lbl">شهر الراتب</span><span class="val">${monthLabel}</span></div>
    <div class="info-row"><span class="lbl">تاريخ الصرف</span><span class="val">${p.paidDate||"—"}</span></div>
    <div class="info-row"><span class="lbl">فرع الصرف</span><span class="val">${branchName}</span></div>
    <div class="info-row"><span class="lbl">طريقة الدفع</span><span class="val">${p.payMethod||"—"}</span></div>
  </div>
</div>

${hasWorkDays ? `
<!-- بيانات الأيام -->
<div class="section">
  <div class="sec-title sec-blue">📅 بيانات الأيام</div>
  <div class="days-grid">
    <div class="day-box"><div class="day-num">${p.workDays}</div><div class="day-lbl">أيام العمل</div></div>
    <div class="day-box"><div class="day-num" style="color:#059669">${p.overDays||0}</div><div class="day-lbl">أيام الأوفر</div></div>
    <div class="day-box absent"><div class="day-num">${p.absenceDays||0}</div><div class="day-lbl">أيام الغياب</div></div>
    <div class="day-box net"><div class="day-num">${p.netDays||0}</div><div class="day-lbl">صافي الأيام</div></div>
  </div>
  <div class="pay-grid" style="margin-top:10px">
    <div class="pay-box"><div class="pay-lbl">الأجر اليومي</div><div class="pay-val">${fmtC(p.dailyRate||0)}</div></div>
    <div class="pay-box"><div class="pay-lbl">مرتب الأيام</div><div class="pay-val">${fmtC(p.salaryForDays||0)}</div></div>
  </div>
</div>` : ""}

<!-- بيانات المرتب والإضافات -->
<div class="section" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
  <!-- الإضافات -->
  <div>
    <div class="sec-title sec-green">➕ الإضافات</div>
    <table>
      <thead><tr><th class="th-green">البيان</th><th class="th-green">القيمة</th></tr></thead>
      <tbody>
        <tr><td>الراتب الأساسي</td><td style="font-family:'Cairo',sans-serif;font-weight:700">${fmtC(basic)}</td></tr>
        ${hasWorkDays ? `<tr><td>مرتب الأيام</td><td style="font-family:'Cairo',sans-serif;font-weight:700">${fmtC(p.salaryForDays||0)}</td></tr>` : ""}
        <tr><td>حوافز</td><td class="val-green">+ ${fmtC(incentives)}</td></tr>
        <tr><td>مكافآت</td><td class="val-green">+ ${fmtC(rewards)}</td></tr>
        <tr class="tot-row"><td>إجمالي الإضافات</td><td class="val-green">+ ${fmtC(totalAdd)}</td></tr>
      </tbody>
    </table>
  </div>
  <!-- الخصومات -->
  <div>
    <div class="sec-title sec-red">➖ الخصومات</div>
    <table>
      <thead><tr><th class="th-red">البيان</th><th class="th-red">القيمة</th></tr></thead>
      <tbody>
        <tr><td>خصم نقدي</td><td class="val-red">− ${fmtC(cashDed)}</td></tr>
        <tr><td>خصم سلفة عادية</td><td class="val-orange">− ${fmtC(loanDed)}</td></tr>
        <tr><td>قسط سلفة مؤجلة</td><td class="val-purple">− ${fmtC(deferredDed)}</td></tr>
        ${extraTotal > 0 ? `<tr><td>خصومات إضافية</td><td class="val-red">− ${fmtC(extraTotal)}</td></tr>` : ""}
        <tr class="tot-row"><td>إجمالي الخصومات</td><td class="val-red">− ${fmtC(totalDed)}</td></tr>
      </tbody>
    </table>
  </div>
</div>

${extraItems.length > 0 ? `
<!-- تفاصيل بنود الخصم -->
<div class="section">
  <div class="sec-title sec-red">📋 تفاصيل بنود الخصم</div>
  <div class="sub-table">
    <table>
      <thead><tr><th class="th-red">التاريخ</th><th class="th-red">نوع الخصم</th><th class="th-red">القيمة</th><th class="th-red">السبب</th></tr></thead>
      <tbody>
        ${extraItems.map(d => `<tr><td>${d.date||"—"}</td><td>${d.type||"—"}</td><td class="val-red">− ${fmtC(+d.amount||0)}</td><td style="color:#6b7280">${d.reason||"—"}</td></tr>`).join("")}
        <tr class="tot-row"><td colspan="2">الإجمالي</td><td class="val-red">− ${fmtC(extraTotal)}</td><td></td></tr>
      </tbody>
    </table>
  </div>
</div>` : ""}

<!-- المعادلة والصافي -->
<div class="net-box">
  <div>
    <div class="net-label">💰 صافي المرتب</div>
    <div style="font-size:11px;color:#3b82f6;margin-top:4px">
      ${hasWorkDays ? fmtC(p.salaryForDays||0) : fmtC(basic)} + ${fmtC(totalAdd)} − ${fmtC(totalDed)}
    </div>
  </div>
  <div class="net-amount">${fmtC(p.net)}</div>
</div>

<!-- توقيعات -->
<div class="sig-box">
  <div class="sig">توقيع الموظف</div>
  <div class="sig">توقيع المدير المسئول</div>
</div>

<div class="footer">
  <span>تاريخ الصرف: ${p.paidDate||"—"}</span>
  <span>Costify POS — Control Your Costs. Grow Your Profit.</span>
  <span>طُبع: ${new Date().toLocaleDateString("ar-EG")}</span>
</div>
</body></html>`;

  const handlePrint = () => {
    const win = window.open("","_blank");
    win.document.write(printHTML());
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  };

  // ── معاينة داخل الـ modal ────────────────────────────────────
  const SRow = ({label, value, color}) => (
    <div style={{display:"flex",justifyContent:"space-between",padding:"7px 0",borderBottom:"1px solid var(--border)",fontSize:12}}>
      <span style={{color:"var(--text3)"}}>{label}</span>
      <span style={{fontWeight:800,color:color||"var(--text)",fontFamily:"'Cairo',sans-serif"}}>{value}</span>
    </div>
  );

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}
      onClick={e => e.target===e.currentTarget && onClose()}>
      <div style={{background:"var(--surface)",border:"1px solid var(--border)",borderRadius:16,width:"100%",maxWidth:640,maxHeight:"90vh",overflowY:"auto",direction:"rtl",fontFamily:"'Cairo',sans-serif"}}>

        {/* ── Header ── */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",padding:"16px 20px",borderBottom:"1px solid var(--border)",background:"var(--surface2)",borderRadius:"16px 16px 0 0",position:"sticky",top:0,zIndex:1}}>
          <div>
            <div style={{fontSize:16,fontWeight:900,color:"var(--text)"}}>🖨️ مفردة تقفيل المرتب</div>
            <div style={{fontSize:11,color:"var(--text3)",marginTop:3,fontFamily:"'Cairo',sans-serif"}}>{emp?.name||"—"} · {monthLabel} · {branchName}</div>
          </div>
          <div style={{display:"flex",gap:8}}>
            <button onClick={handlePrint} style={{padding:"8px 18px",background:"var(--accent)",border:"none",borderRadius:8,color:"#fff",fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:800,cursor:"pointer"}}>
              🖨️ طباعة / PDF
            </button>
            <button onClick={onClose} style={{padding:"6px 12px",background:"transparent",border:"1px solid var(--border)",borderRadius:8,color:"var(--text3)",cursor:"pointer",fontSize:16}}>✕</button>
          </div>
        </div>

        <div style={{padding:"16px 20px",display:"flex",flexDirection:"column",gap:14}}>

          {/* بيانات الموظف */}
          <div style={{background:"rgba(91,164,245,0.05)",border:"1px solid rgba(91,164,245,0.15)",borderRadius:10,overflow:"hidden"}}>
            <div style={{padding:"8px 14px",background:"rgba(91,164,245,0.1)",fontSize:11,fontWeight:800,color:"var(--blue)"}}>👤 بيانات الموظف</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",padding:"8px 14px",gap:"0 20px"}}>
              {[["الاسم",emp?.name||"—"],["الوظيفة",emp?.job||"—"],["الكود",emp?.id||"—"],["الشهر",monthLabel],["فرع الصرف",branchName],["طريقة الدفع",p.payMethod||"—"],["تاريخ الصرف",p.paidDate||"—"],["تاريخ التعيين",emp?.hireDate||"—"]].map(([l,v])=>(
                <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:"1px solid var(--border)",fontSize:12}}>
                  <span style={{color:"var(--text3)"}}>{l}</span>
                  <span style={{fontWeight:700}}>{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* بيانات الأيام */}
          {hasWorkDays && (
            <div style={{background:"rgba(91,164,245,0.03)",border:"1px solid var(--border)",borderRadius:10,overflow:"hidden"}}>
              <div style={{padding:"8px 14px",background:"var(--surface2)",fontSize:11,fontWeight:800,color:"var(--blue)"}}>📅 بيانات الأيام</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:0}}>
                {[["أيام العمل",p.workDays,"var(--blue)"],["أيام الأوفر",p.overDays||0,"var(--green)"],["أيام الغياب",p.absenceDays||0,"var(--red)"],["صافي الأيام",p.netDays||0,"var(--accent)"]].map(([l,v,c])=>(
                  <div key={l} style={{textAlign:"center",padding:"12px 8px",borderLeft:"1px solid var(--border)"}}>
                    <div style={{fontSize:22,fontWeight:900,color:c,fontFamily:"'Cairo',sans-serif"}}>{v}</div>
                    <div style={{fontSize:10,color:"var(--text3)",marginTop:3}}>{l}</div>
                  </div>
                ))}
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",padding:"8px 14px",gap:"0 20px",borderTop:"1px solid var(--border)"}}>
                <SRow label="الأجر اليومي"    value={fmtC(p.dailyRate||0)}      color="var(--accent)" />
                <SRow label="مرتب الأيام"     value={fmtC(p.salaryForDays||0)}  color="var(--accent)" />
              </div>
            </div>
          )}

          {/* الإضافات والخصومات */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            {/* إضافات */}
            <div style={{background:"rgba(31,212,160,0.04)",border:"1px solid rgba(31,212,160,0.2)",borderRadius:10,overflow:"hidden"}}>
              <div style={{padding:"8px 14px",background:"rgba(31,212,160,0.1)",fontSize:11,fontWeight:800,color:"var(--green)"}}>➕ الإضافات</div>
              <div style={{padding:"8px 14px"}}>
                <SRow label="المرتب الأساسي"   value={fmtC(basic)}       color="var(--accent)" />
                <SRow label="حوافز"             value={`+ ${fmtC(incentives)}`} color="var(--green)" />
                <SRow label="مكافآت"            value={`+ ${fmtC(rewards)}`}    color="var(--green)" />
                <div style={{display:"flex",justifyContent:"space-between",padding:"8px 0",fontSize:12,fontWeight:900,borderTop:"2px solid rgba(31,212,160,0.3)",marginTop:4}}>
                  <span style={{color:"var(--green)"}}>إجمالي الإضافات</span>
                  <span style={{color:"var(--green)",fontFamily:"'Cairo',sans-serif"}}>{fmtC(totalAdd)}</span>
                </div>
              </div>
            </div>
            {/* خصومات */}
            <div style={{background:"rgba(240,82,82,0.04)",border:"1px solid rgba(240,82,82,0.2)",borderRadius:10,overflow:"hidden"}}>
              <div style={{padding:"8px 14px",background:"rgba(240,82,82,0.08)",fontSize:11,fontWeight:800,color:"var(--red)"}}>➖ الخصومات</div>
              <div style={{padding:"8px 14px"}}>
                <SRow label="خصم نقدي"          value={`− ${fmtC(cashDed)}`}    color="var(--red)"    />
                <SRow label="خصم سلفة"           value={`− ${fmtC(loanDed)}`}    color="var(--orange)" />
                <SRow label="قسط مؤجل"           value={`− ${fmtC(deferredDed)}`}color="var(--purple)" />
                {extraTotal > 0 && <SRow label="خصومات إضافية" value={`− ${fmtC(extraTotal)}`} color="var(--red)" />}
                <div style={{display:"flex",justifyContent:"space-between",padding:"8px 0",fontSize:12,fontWeight:900,borderTop:"2px solid rgba(240,82,82,0.3)",marginTop:4}}>
                  <span style={{color:"var(--red)"}}>إجمالي الخصومات</span>
                  <span style={{color:"var(--red)",fontFamily:"'Cairo',sans-serif"}}>{fmtC(totalDed)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* بيان الخصومات التفصيلي */}
          {extraItems.length > 0 && (
            <div style={{border:"1px solid rgba(240,82,82,0.2)",borderRadius:10,overflow:"hidden"}}>
              <div style={{padding:"8px 14px",background:"rgba(240,82,82,0.08)",fontSize:11,fontWeight:800,color:"var(--red)"}}>
                📋 بيان تفاصيل الخصومات ({extraItems.length} بند)
              </div>
              <div style={{overflowX:"auto"}}>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:12,minWidth:420}}>
                  <thead>
                    <tr style={{background:"var(--surface3)"}}>
                      {["التاريخ","نوع الخصم","القيمة","السبب"].map(h=>(
                        <th key={h} style={{padding:"8px 12px",textAlign:"right",fontWeight:800,fontSize:11,color:"var(--text2)",borderBottom:"1px solid var(--border)"}}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {extraItems.map((d,i)=>(
                      <tr key={i} style={{borderBottom:"1px solid var(--border)"}}>
                        <td style={{padding:"7px 12px",fontSize:12}}>{d.date||"—"}</td>
                        <td style={{padding:"7px 12px"}}>
                          <span style={{padding:"2px 8px",background:"rgba(240,82,82,0.1)",border:"1px solid rgba(240,82,82,0.2)",borderRadius:10,fontSize:11,color:"var(--red)",fontWeight:700}}>{d.type||"—"}</span>
                        </td>
                        <td style={{padding:"7px 12px",color:"var(--red)",fontWeight:800,fontFamily:"'Cairo',sans-serif"}}>{`− ${fmtC(+d.amount||0)}`}</td>
                        <td style={{padding:"7px 12px",color:"var(--text3)",fontSize:11}}>{d.reason||"—"}</td>
                      </tr>
                    ))}
                    <tr style={{background:"var(--surface3)",borderTop:"2px solid var(--border2)"}}>
                      <td colSpan={2} style={{padding:"8px 12px",fontWeight:900,fontSize:12}}>الإجمالي</td>
                      <td style={{padding:"8px 12px",color:"var(--red)",fontWeight:900,fontFamily:"'Cairo',sans-serif"}}>{`− ${fmtC(extraTotal)}`}</td>
                      <td/>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* صافي المرتب */}
          <div style={{background:"linear-gradient(135deg,rgba(31,212,160,0.08),rgba(31,212,160,0.03))",border:"2px solid var(--accent)",borderRadius:12,padding:"18px 20px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div>
              <div style={{fontSize:17,fontWeight:900,color:"var(--text)"}}>💰 صافي المرتب</div>
              <div style={{fontSize:11,color:"var(--text3)",marginTop:4,fontFamily:"'Cairo',sans-serif"}}>
                {hasWorkDays ? fmtC(p.salaryForDays||0) : fmtC(basic)} + {fmtC(totalAdd)} − {fmtC(totalDed)}
              </div>
            </div>
            <div style={{fontSize:32,fontWeight:900,color:"var(--green)",fontFamily:"'Cairo',sans-serif",letterSpacing:"-1px"}}>{fmtC(p.net)}</div>
          </div>

        </div>

        {/* Footer */}
        <div style={{padding:"12px 20px",borderTop:"1px solid var(--border)",display:"flex",justifyContent:"space-between",alignItems:"center",background:"var(--surface2)",borderRadius:"0 0 16px 16px"}}>
          <span style={{fontSize:11,color:"var(--text3)"}}>تاريخ الصرف: {p.paidDate||"—"}</span>
          <button onClick={handlePrint} style={{padding:"8px 24px",background:"var(--accent)",border:"none",borderRadius:8,color:"#fff",fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:800,cursor:"pointer"}}>
            🖨️ طباعة / تصدير PDF
          </button>
        </div>
      </div>
    </div>
  );
}

// ── سجل المرتبات ──────────────────────────────────────────────
function PayrollSearch({ payroll, employees, branches }) {
  const [searchYear,  setSearchYear]  = useState(new Date().getFullYear());
  const [searchMonth, setSearchMonth] = useState("");
  const [printEntry,  setPrintEntry]  = useState(null);

  const filtered = payroll.filter(p => {
    const [yr, mo] = (p.month || "").split("-");
    return String(searchYear) === yr && (!searchMonth || mo === searchMonth);
  });
  const sorted = [...filtered].sort((a,b) => b.month.localeCompare(a.month));

  return (
    <>
      <div style={{ display:"flex", gap:10, marginBottom:14, flexDirection:"row-reverse", alignItems:"center", flexWrap:"wrap" }}>
        <select className="form-select" style={{ flex:"0 0 100px" }} value={searchYear}
          onChange={e => setSearchYear(+e.target.value)}>
          {[2023,2024,2025,2026].map(y => <option key={y}>{y}</option>)}
        </select>
        <select className="form-select" style={{ flex:"0 0 150px" }} value={searchMonth}
          onChange={e => setSearchMonth(e.target.value)}>
          <option value="">كل الشهور</option>
          {ARABIC_MONTHS.map((name,i) => (
            <option key={i} value={String(i+1).padStart(2,"0")}>{name}</option>
          ))}
        </select>
        {searchMonth && <button className="btn btn-ghost btn-sm" onClick={() => setSearchMonth("")}>✕ مسح</button>}
        <span style={{ fontSize:11, color:"var(--text3)" }}>{filtered.length} سجل</span>
      </div>
      <div className="table-wrap">
        <table style={{minWidth:1100}}>
          <thead><tr>
            <th>الموظف</th><th>الشهر</th><th>الراتب الأساسي</th>
            <th>الحوافز</th><th>الخصومات</th>
            <th>خصم سلفة</th><th>خصم مؤجل</th>
            <th>الصافي</th><th>تاريخ الصرف</th><th>الحالة</th>
            <th>طباعة</th>
          </tr></thead>
          <tbody>
            {sorted.length === 0 && (
              <tr><td colSpan={11}>
                <div className="empty-state">
                  <div className="empty-state-icon">💰</div>
                  <div className="empty-state-title">لا توجد نتائج</div>
                </div>
              </td></tr>
            )}
            {sorted.map(p => {
              const empId = pEmpId(p);
              const emp   = employees.find(e => e.id === empId);
              const bonus    = pBonus(p);
              const deduct   = pDeduct(p);
              const loan     = pLoan(p);
              const deferred = pDeferred(p);
              return (
                <tr key={p.id}>
                  <td className="td-main">
                    <div style={{ fontWeight:700 }}>{emp?.name || empId || "—"}</div>
                    {emp?.job && <div style={{ fontSize:10, color:"var(--text3)" }}>{emp.job}</div>}
                  </td>
                  <td className="td-mono">
                    <span style={{ fontWeight:700, color:"var(--blue)" }}>
                      {p.salaryMonthName || p.month}
                    </span>
                  </td>
                  <td className="td-mono">{fmtC(pBasic(p))}</td>
                  <td className="td-mono" style={{ color:"var(--green)" }}>{bonus>0?`+${fmtC(bonus)}`:"—"}</td>
                  <td className="td-mono" style={{ color:"var(--red)" }}>{deduct>0?`−${fmtC(deduct)}`:"—"}</td>
                  <td className="td-mono" style={{ color:"var(--orange)" }}>{loan>0?`−${fmtC(loan)}`:"—"}</td>
                  <td className="td-mono" style={{ color:"var(--purple)" }}>{deferred>0?`−${fmtC(deferred)}`:"—"}</td>
                  <td className="td-mono" style={{ color:"var(--accent)", fontWeight:800 }}>{fmtC(p.net)}</td>
                  <td className="td-mono" style={{ fontSize:11 }}>{p.paidDate || "—"}</td>
                  <td><span className="badge badge-over">✓ مصروف</span></td>
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ color:"var(--blue)", borderColor:"var(--blue)", whiteSpace:"nowrap" }}
                      onClick={() => setPrintEntry(p)}
                    >
                      🖨️ مفردة
                    </button>
                  </td>
                </tr>
              );
            })}
            {sorted.length > 0 && (
              <tr className="totals-row">
                <td colSpan={7} className="td-main">الإجمالي ({filtered.length} موظف)</td>
                <td className="td-mono" style={{ color:"var(--accent)" }}>
                  {fmtC(filtered.reduce((s,p) => s + (p.net||0), 0))}
                </td>
                <td colSpan={3}></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* نافذة الطباعة */}
      {printEntry && (
        <PayslipPrintModal
          p={printEntry}
          emp={employees.find(e => e.id === pEmpId(printEntry))}
          branches={branches}
          onClose={() => setPrintEntry(null)}
        />
      )}
    </>
  );
}

// ══════════════════════════════════════════════════════════════
function HRModule({ employees, setEmployees, loans, setLoans, payroll, setPayroll, branches, setBranches, onPrint, addLog, currentUser }) {
  const { run, Transactions } = useTransactionEngine();
  const { softDeleteEmployee, softDeleteLoan } = useHRStore(
    useShallow(s => ({
      softDeleteEmployee: s.softDeleteEmployee,
      softDeleteLoan:     s.softDeleteLoan,
    }))
  );
  const modal  = useModal();
  const notify = useToastNotify();

  // ── Finance store — vault transactions ────────────────────────
  const { addBranchVaultTx, getBranchVaultBalances,
          cashSales, otherIncome, expenses, supplierPayments, vaultTx
  } = useFinanceStore(useShallow(s => ({
    addBranchVaultTx:      s.addBranchVaultTx,
    getBranchVaultBalances:s.getBranchVaultBalances,
    cashSales:s.cashSales, otherIncome:s.otherIncome,
    expenses:s.expenses,   supplierPayments:s.supplierPayments,
    vaultTx:s.vaultTx,
  })));
  const branchVaultBalances = useMemo(
    () => getBranchVaultBalances(branches || []),
    [branches, cashSales, otherIncome, expenses, supplierPayments, vaultTx]
  );

  const [activeTab,     setActiveTab]     = useState("employees");
  const [searchEmp,     setSearchEmp]     = useState("");
  const [loanTypeFilter,setLoanTypeFilter]= useState("all");

  // panels
  const [empPanel,       setEmpPanel]       = useState(false);
  const [loanPanel,      setLoanPanel]      = useState(false);
  const [deferredPanel,  setDeferredPanel]  = useState(false);
  const [editEmpId,      setEditEmpId]      = useState(null);
  const [quickAddBranch, setQuickAddBranch] = useState(false);

  const ARABIC_MONTHS_LOCAL = ARABIC_MONTHS;
  const currentYear     = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth();

  // ── نماذج ─────────────────────────────────────────────────────
  const emptyEmp = (list) => ({
    id: genId(list, "EMP"), name: "", job: JOB_TITLES[0],
    branchId: "", phone: "", salary: "", hireDate: "", status: "نشط"
  });

  // سلفة عادية
  const emptyLoan = () => ({
    empId: "", amount: "", date: new Date().toISOString().split("T")[0],
    reason: "", paid: 0, type: "regular",
    paymentMethod: "cash",
    branchId: "",
  });

  // سلفة مؤجلة
  const emptyDeferred = () => ({
    empId: "", totalAmount: "", monthlyInstallment: "",
    date: new Date().toISOString().split("T")[0],
    reason: "", paidSoFar: 0
  });


  const [empForm,      setEmpForm]      = useState(() => emptyEmp([]));
  const [loanForm,     setLoanForm]     = useState(emptyLoan);
  const [deferredForm, setDeferredForm] = useState(emptyDeferred);
  const [empErrors,    setEmpErrors]    = useState({});

  // ── open handlers ─────────────────────────────────────────────
  const openAddEmp  = () => { setEmpForm(emptyEmp(employees)); setEditEmpId(null); setEmpErrors({}); setEmpPanel(true); };
  const openEditEmp = (emp) => { setEmpForm({...emp, salary:String(emp.salary)}); setEditEmpId(emp.id); setEmpErrors({}); setEmpPanel(true); };
  const openAddLoan = (prefillEmp="") => { setLoanForm({...emptyLoan(), empId:prefillEmp}); setLoanPanel(true); };
  const openAddDeferred = (prefillEmp="") => { setDeferredForm({...emptyDeferred(), empId:prefillEmp}); setDeferredPanel(true); };

  // ── حسابات السلف ─────────────────────────────────────────────
  // سلف عادية قائمة للموظف
  const getRegularPending = (empId) =>
    loans.filter(l => l.empId===empId && l.type!=="deferred" && l.status!=="مسدد")
      .reduce((s,l) => s+(l.amount-l.paid), 0);

  // سلف مؤجلة: الرصيد المتبقي
  const getDeferredBalance = (empId) =>
    loans.filter(l => l.empId===empId && l.type==="deferred" && l.status!=="مسدد")
      .reduce((s,l) => s+((l.totalAmount||l.amount)-(l.paidSoFar||l.paid)), 0);

  // سلف مؤجلة: القسط الشهري الإجمالي
  const getDeferredMonthly = (empId) =>
    loans.filter(l => l.empId===empId && l.type==="deferred" && l.status!=="مسدد")
      .reduce((s,l) => s+(+l.monthlyInstallment||0), 0);

  const filteredEmps = useMemo(() =>
    employees.filter(e =>
      !searchEmp || e.name.includes(searchEmp) || e.id.includes(searchEmp) ||
      e.job.includes(searchEmp) || (branches.find(b=>b.id===e.branchId)?.name||"").includes(searchEmp)
    ), [employees, searchEmp, branches]);



  // ── validation ────────────────────────────────────────────────
  const validateEmp = () => {
    const e = {};
    if (!empForm.name.trim())              e.name     = "الاسم مطلوب";
    if (!empForm.branchId)                 e.branchId = "اختر الفرع";
    if (!empForm.salary||+empForm.salary<=0) e.salary = "أدخل الراتب";
    setEmpErrors(e); return !Object.keys(e).length;
  };

  // ── save handlers ─────────────────────────────────────────────
  const handleSaveEmp = () => {
    if (!validateEmp()) return;
    const record = { ...empForm, salary: +empForm.salary };
    // ── ATOMIC: employee update ─────────────────────────────
    runHRTransaction(s => ({
      employees: editEmpId
        ? s.employees.map(em => em.id === editEmpId ? record : em)
        : [...s.employees, record],
    }));
    addLog?.({
      userName:    currentUser,
      action:      editEmpId ? 'update' : 'create',
      module:      'hr',
      recordId:    editEmpId || record.id,
      description: editEmpId ? `تعديل موظف: ${record.name}` : `إضافة موظف: ${record.name}`,
    });
    setEmpPanel(false); setEditEmpId(null);
  };

  const handleSaveLoan = async () => {
    if (!loanForm.empId || !loanForm.amount) return;
    if (loanForm.paymentMethod === 'cash' && !loanForm.branchId) {
      notify.validation('اختر الفرع / الخزنة لصرف السلفة نقداً');
      return;
    }
    const emp     = employees.find(e => e.id === loanForm.empId);
    const newLoan = {
      ...loanForm,
      id:     safeId(loans, 'LN'),
      amount: +loanForm.amount,
      paid:   0,
      status: 'قائم',
      type:   'regular',
    };

    const result = await run(Transactions.addLoan, {
      loan:         newLoan,
      addLoanFn:    () => setLoans(prev => [...prev, newLoan]),
      employeeName: emp?.name || loanForm.empId,
    });

    if (result.ok) {
      // Write vault debit if cash payment
      if (loanForm.paymentMethod === 'cash' && loanForm.branchId) {
        const branchName = branches?.find(b => b.id === loanForm.branchId)?.name || loanForm.branchId;
        addBranchVaultTx(loanForm.branchId, {
          id:          `VTX-${newLoan.id}`,
          dir:         'out',
          amount:      +loanForm.amount,
          date:        loanForm.date,
          category:    'سلفة موظف',
          description: `سلفة — ${emp?.name || loanForm.empId}${loanForm.reason ? ' — ' + loanForm.reason : ''}`,
          ref:         newLoan.id,
          refType:     'loan',
          method:      'cash',
        });
        addLog?.({ userName: currentUser, action: 'create', module: 'hr',
          recordId: newLoan.id,
          description: `سلفة نقدية — ${emp?.name} — ${fmtC(+loanForm.amount)} — خزنة ${branchName}` });
      }
      setLoanPanel(false);
    }
  };

  const handleSaveDeferred = () => {
    if (!deferredForm.empId || !deferredForm.totalAmount || !deferredForm.monthlyInstallment) return;
    const newLoan = {
      id:                  safeId(loans, "LN"),
      empId:               deferredForm.empId,
      type:                "deferred",
      amount:              +deferredForm.totalAmount,
      totalAmount:         +deferredForm.totalAmount,
      monthlyInstallment:  +deferredForm.monthlyInstallment,
      paidSoFar:           0,
      paid:                0,
      date:                deferredForm.date,
      reason:              deferredForm.reason,
      status:              "قائم",
    };
    // ── ATOMIC: add deferred loan ───────────────────────────────────
    runHRTransaction(s => ({ loans: [...s.loans, newLoan] }));
    setDeferredPanel(false);
  };

  const handlePayLoan = (loanId, payAmount) => {
    // ── ATOMIC: update loan payment ───────────────────────────────
    runHRTransaction(s => ({
      loans: s.loans.map(l => {
        if (l.id !== loanId) return l;
        const newPaid = Math.min(l.paid + +payAmount, l.amount);
        return { ...l, paid: newPaid, status: newPaid >= l.amount ? "مسدد" : "جزئي" };
      }),
    }));
  };


  // قوائم السلف المفلترة
  const displayLoans = useMemo(() => {
    if (loanTypeFilter==="regular")  return loans.filter(l => l.type!=="deferred");
    if (loanTypeFilter==="deferred") return loans.filter(l => l.type==="deferred");
    return loans;
  }, [loans, loanTypeFilter]);

  // ══════════════════════════════════════════════════════════════
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">إدارة الموارد البشرية</div>
          <div className="page-sub">// الموظفون — السلف — السلف المؤجلة — المرتبات</div>
        </div>
        <PrintPdfBtn title="تقرير الموارد البشرية" reportType="hr"
          calc={{reportRows:[],recipeCosts:{}}} items={[]} recipes={[]} purchases={[]} sales={[]}
          waste={[]} transfers={[]} balances={{}} branches={branches} suppliers={[]} branchFilter="ALL"
          employees={filteredEmps} loans={loans} payroll={payroll} />
      </div>

      {/* KPI */}
      <div className="kpi-grid" style={{ gridTemplateColumns:"repeat(4,1fr)" }}>
        <div className="kpi-card blue">
          <div className="kpi-label">👥 الموظفين النشطين</div>
          <div className="kpi-value">{employees.filter(e=>e.status==="نشط").length}</div>
          <div className="kpi-sub">موظف نشط</div>
        </div>
        <div className="kpi-card accent">
          <div className="kpi-label">💼 إجمالي الرواتب</div>
          <div className="kpi-value" style={{fontSize:18}}>{fmtC(employees.reduce((s,e)=>s+e.salary,0))}</div>
          <div className="kpi-sub">شهرياً</div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-label">💳 سلف عادية قائمة</div>
          <div className="kpi-value" style={{fontSize:18}}>
            {fmtC(loans.filter(l=>l.status!=="مسدد"&&l.type!=="deferred").reduce((s,l)=>s+(l.amount-l.paid),0))}
          </div>
          <div className="kpi-sub">غير مسددة</div>
        </div>
        <div className="kpi-card" style={{borderTop:"3px solid var(--purple)"}}>
          <div className="kpi-label">🔄 سلف مؤجلة متبقية</div>
          <div className="kpi-value" style={{fontSize:18,color:"var(--purple)"}}>
            {fmtC(loans.filter(l=>l.type==="deferred"&&l.status!=="مسدد").reduce((s,l)=>s+((l.totalAmount||l.amount)-(l.paidSoFar||l.paid)),0))}
          </div>
          <div className="kpi-sub">على دفعات</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        {[["employees","👥 الموظفين"],["loans","💳 السلف"],["payroll","💰 المرتبات"]].map(([id,label]) => (
          <div key={id} className={`tab${activeTab===id?" active":""}`} onClick={() => setActiveTab(id)}>{label}</div>
        ))}
      </div>

      {/* ══ تبويب الموظفين ══ */}
      {activeTab === "employees" && (
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <div className="list-search">
                <span className="list-search-icon">🔍</span>
                <input className="form-input" placeholder="بحث بالاسم أو الكود أو الوظيفة..." value={searchEmp}
                  onChange={e => setSearchEmp(e.target.value)} />
              </div>
              {searchEmp && <button className="btn btn-ghost btn-sm" onClick={() => setSearchEmp("")}>✕</button>}
            </div>
            <div className="list-toolbar-left">
              <button className="btn-add" onClick={openAddEmp}>+ إضافة موظف</button>
            </div>
          </div>
          <div className="table-wrap">
            <table style={{minWidth:1080}}>
              <colgroup>
                <col style={{width:90}}/><col style={{width:140}}/><col style={{width:110}}/>
                <col style={{width:140}}/><col style={{width:120}}/><col style={{width:110}}/>
                <col style={{width:110}}/><col style={{width:110}}/><col style={{width:80}}/>
                <col style={{width:120}}/>
              </colgroup>
              <thead><tr>
                <th>الكود</th><th>الاسم</th><th>الوظيفة</th><th>الفرع</th>
                <th>الهاتف</th><th>الراتب</th>
                <th>سلف عادية</th><th>سلف مؤجلة</th>
                <th>الحالة</th><th></th>
              </tr></thead>
              <tbody>
                {filteredEmps.length===0 && (
                  <tr><td colSpan={10}>
                    <div className="empty-state">
                      <div className="empty-state-icon">👥</div>
                      <div className="empty-state-title">{searchEmp?"لا نتائج":"لا يوجد موظفون"}</div>
                    </div>
                  </td></tr>
                )}
                {filteredEmps.map(emp => {
                  const br = branches.find(b => b.id===emp.branchId);
                  const pl = getRegularPending(emp.id);
                  const dl = getDeferredBalance(emp.id);
                  return (
                    <tr key={emp.id}>
                      <td><span className="td-code">{emp.id}</span></td>
                      <td className="td-main">{emp.name}</td>
                      <td style={{fontSize:12,color:"var(--text2)"}}>{emp.job}</td>
                      <td><span className="badge badge-branch">{br?.name||"—"}</span></td>
                      <td className="td-mono" style={{fontSize:11,color:"var(--blue)"}}>{emp.phone||"—"}</td>
                      <td className="td-mono" style={{color:"var(--accent)",fontWeight:700}}>{fmtC(emp.salary)}</td>
                      <td className="td-mono" style={{color:pl>0?"var(--red)":"var(--green)"}}>
                        {pl>0?fmtC(pl):"لا يوجد"}
                      </td>
                      <td className="td-mono" style={{color:dl>0?"var(--purple)":"var(--text3)"}}>
                        {dl>0?fmtC(dl):"—"}
                      </td>
                      <td><span className={`badge ${emp.status==="نشط"?"badge-over":emp.status==="إجازة"?"badge-دواجن":"badge-short"}`}>{emp.status}</span></td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-ghost btn-sm" onClick={() => openEditEmp(emp)}>تعديل</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => { openAddLoan(emp.id); setActiveTab("loans"); }}>سلفة</button>
                          <button className="btn btn-ghost btn-sm"
                            style={{color:"var(--purple)",borderColor:"var(--purple)"}}
                            onClick={() => { openAddDeferred(emp.id); setActiveTab("loans"); }}>
                            🔄 مؤجلة
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => {
                            const hasActiveLoans = loans.some(l => l.empId === emp.id && l.status !== 'مسدد');
                            if (hasActiveLoans) { modal.error('يوجد سلف غير مسددة', { title:`لا يمكن حذف "${emp.name}"` }); return; }
                            const hasPayroll = payroll.some(p => (p.empId === emp.id || p.employeeId === emp.id));
                            if (hasPayroll) { modal.error('يوجد سجل مرتبات مرتبط', { title:`لا يمكن حذف "${emp.name}"` }); return; }
                            modal.confirmDelete({ itemName: emp.name, message:'سيتم إخفاؤه مع إمكانية الاستعادة لاحقاً.', onConfirm: () => doDeleteEmp(emp) }); return;
                            softDeleteEmployee(emp.id, currentUser, 'حذف يدوي');
                            addLog?.({ userName:currentUser, action:'delete', module:'hr', recordId:emp.id, description:`حذف (soft) موظف: ${emp.name}` });
                          }}>حذف</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ تبويب السلف ══ */}
      {activeTab === "loans" && (
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              {/* فلتر النوع */}
              <div style={{display:"flex",gap:4}}>
                {[["all","الكل"],["regular","💳 عادية"],["deferred","🔄 مؤجلة"]].map(([v,l])=>(
                  <button key={v} onClick={()=>setLoanTypeFilter(v)}
                    style={{padding:"5px 12px",borderRadius:7,border:"none",cursor:"pointer",
                      fontFamily:"Cairo,sans-serif",fontWeight:700,fontSize:12,
                      background:loanTypeFilter===v?"var(--accent)":"var(--surface2)",
                      color:loanTypeFilter===v?"#000":"var(--text2)"}}>
                    {l}
                  </button>
                ))}
              </div>
              <span style={{fontSize:12,color:"var(--text3)",marginRight:8}}>{displayLoans.length} سجل</span>
            </div>
            <div className="list-toolbar-left">
              <button className="btn btn-ghost btn-sm"
                style={{color:"var(--purple)",border:"1px solid var(--purple)"}}
                onClick={() => openAddDeferred()}>
                + سلفة مؤجلة
              </button>
              <button className="btn-add" onClick={() => openAddLoan()}>+ سلفة عادية</button>
            </div>
          </div>
          <div className="table-wrap">
            <table style={{minWidth:920}}>
              <thead><tr>
                <th>رقم السلفة</th><th>الموظف</th><th>النوع</th><th>التاريخ</th>
                <th>الإجمالي</th><th>المسدد</th><th>المتبقي</th>
                <th>القسط الشهري</th><th>السبب</th><th>الحالة</th><th></th>
              </tr></thead>
              <tbody>
                {displayLoans.length===0 && (
                  <tr><td colSpan={11}>
                    <div className="empty-state">
                      <div className="empty-state-icon">💳</div>
                      <div className="empty-state-title">لا توجد سلف</div>
                    </div>
                  </td></tr>
                )}
                {displayLoans.map(l => {
                  const emp       = employees.find(e => e.id===l.empId);
                  const isDefer   = l.type==="deferred";
                  const total     = isDefer ? (l.totalAmount||l.amount) : l.amount;
                  const paidSoFar = isDefer ? (l.paidSoFar||0) : l.paid;
                  const remaining = total - paidSoFar;
                  return (
                    <tr key={l.id}>
                      <td><span className="td-code">{l.id}</span></td>
                      <td className="td-main">{emp?.name||"—"}</td>
                      <td>
                        {isDefer
                          ? <span style={{color:"var(--purple)",fontWeight:700,fontSize:11}}>🔄 مؤجلة</span>
                          : <span style={{color:"var(--orange)",fontWeight:700,fontSize:11}}>💳 عادية</span>}
                      </td>
                      <td className="td-mono">{l.date}</td>
                      <td className="td-mono">{fmtC(total)}</td>
                      <td className="td-mono" style={{color:"var(--green)"}}>{fmtC(paidSoFar)}</td>
                      <td className="td-mono" style={{color:remaining>0?"var(--red)":"var(--green)",fontWeight:700}}>
                        {remaining>0?fmtC(remaining):"✓ مسدد"}
                      </td>
                      <td className="td-mono" style={{color:"var(--purple)"}}>
                        {isDefer ? fmtC(l.monthlyInstallment||0) : "—"}
                      </td>
                      <td style={{fontSize:12}}>{l.reason||"—"}</td>
                      <td><span className={`badge ${l.status==="مسدد"?"badge-over":"badge-short"}`}>{l.status||"قائم"}</span></td>
                      <td>
                        <div className="row-actions">
                          {remaining>0 && !isDefer && (
                            <button className="btn btn-ghost btn-sm" onClick={() => {
                              const amount = prompt("أدخل مبلغ السداد:", remaining);
                              if (amount) handlePayLoan(l.id, amount);
                            }}>💰 سداد</button>
                          )}
                          <button className="btn btn-danger btn-sm" onClick={() => {
                            modal.confirmDelete({ title:'حذف السلفة', message:'هل تريد حذف هذه السلفة؟', onConfirm: () => doDeleteLoan() }); return;
                            softDeleteLoan(l.id, currentUser);
                          }}>حذف</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ تبويب المرتبات ══ */}
      {activeTab === "payroll" && (
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <span style={{fontSize:13,color:"var(--text2)",fontWeight:700}}>{payroll.length} سجل مرتب</span>
            </div>
            <div className="list-toolbar-left">
            </div>
          </div>
          <div className="card-title" style={{marginTop:0,marginBottom:14}}>سجل المرتبات المصروفة</div>
          <PayrollSearch payroll={payroll} employees={employees} branches={branches} />
        </div>
      )}

      {/* ══ SlidePanel: موظف ══ */}
      <SlidePanel open={empPanel} onClose={() => { setEmpPanel(false); setEditEmpId(null); }}
        title={editEmpId?"تعديل موظف":"إضافة موظف جديد"} subtitle="إدارة الموارد البشرية" icon="👤">
        <div className="sp-section-title">البيانات الأساسية</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
          <F label="كود الموظف">
            <input className="form-input" value={empForm.id} readOnly
              style={{background:"var(--surface3)",color:"var(--accent)",fontFamily:"'Cairo',sans-serif",fontWeight:700,cursor:"default"}} />
          </F>
          <F label="الاسم الكامل" required error={empErrors.name}>
            <input className={`form-input${empErrors.name?" error":""}`} value={empForm.name}
              onChange={e=>{setEmpForm(f=>({...f,name:e.target.value}));setEmpErrors(v=>({...v,name:""}));}}
              placeholder="الاسم الرباعي" autoFocus />
          </F>
          <F label="الوظيفة">
            <select className="form-select" value={empForm.job} onChange={e=>setEmpForm(f=>({...f,job:e.target.value}))}>
              {JOB_TITLES.map(j=><option key={j}>{j}</option>)}
            </select>
          </F>
          <F label="الفرع" required error={empErrors.branchId}>
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <SearchableSelect
                value={empForm.branchId}
                onChange={id => { setEmpForm(f=>({...f,branchId:id})); setEmpErrors(v=>({...v,branchId:""})); }}
                options={branches.map(b => ({ value:b.id, label:b.name, icon:"🏪" }))}
                placeholder="-- اختر الفرع --"
                error={empErrors.branchId}
                clearable
              />
              <QuickAddBtn onClick={() => setQuickAddBranch(true)} label="فرع" />
            </div>
          </F>
          <F label="رقم الهاتف">
            <input className="form-input" value={empForm.phone} onChange={e=>setEmpForm(f=>({...f,phone:e.target.value}))} placeholder="01X..." />
          </F>
          <F label="الراتب الأساسي (ج.م)" required error={empErrors.salary}>
            <input className={`form-input${empErrors.salary?" error":""}`} type="number" min="0"
              value={empForm.salary} placeholder="0.00"
              onChange={e=>{setEmpForm(f=>({...f,salary:e.target.value}));setEmpErrors(v=>({...v,salary:""}));}} />
          </F>
          <F label="تاريخ التعيين">
            <input className="form-input" type="date" value={empForm.hireDate} onChange={e=>setEmpForm(f=>({...f,hireDate:e.target.value}))} />
          </F>
          <F label="الحالة">
            <select className="form-select" value={empForm.status} onChange={e=>setEmpForm(f=>({...f,status:e.target.value}))}>
              <option>نشط</option><option>إجازة</option><option>منتهي الخدمة</option>
            </select>
          </F>
        </div>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1}} onClick={handleSaveEmp}>{editEmpId?"💾 تحديث":"+ إضافة موظف"}</button>
          <button className="btn btn-ghost" onClick={()=>{setEmpPanel(false);setEditEmpId(null);}}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ SlidePanel: سلفة عادية ══ */}
      <SlidePanel open={loanPanel} onClose={() => setLoanPanel(false)}
        title="تسجيل سلفة عادية" subtitle="تُسدَّد دفعة أو أقساط يدوية" icon="💳">
        <div className="sp-section-title">بيانات السلفة</div>
        <F label="الموظف" required>
          <SearchableSelect
                value={loanForm.empId}
                onChange={id => setLoanForm(f=>({...f,empId:id}))}
                options={employees.map(e2 => ({ value:e2.id, label:e2.name, sub:e2.job||"", icon:"👤" }))}
                placeholder="-- اختر الموظف --"
                clearable
              />
        </F>
        {loanForm.empId && (
          <div style={{padding:"9px 14px",background:"rgba(240,82,82,0.07)",border:"1px solid rgba(240,82,82,0.2)",borderRadius:8,marginBottom:14,fontSize:12}}>
            💳 السلف القائمة: <strong style={{color:"var(--red)"}}>{fmtC(getRegularPending(loanForm.empId))}</strong>
          </div>
        )}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
          <F label="مبلغ السلفة (ج.م)" required>
            <input className="form-input" type="number" min="0" value={loanForm.amount}
              onChange={e=>setLoanForm(f=>({...f,amount:e.target.value}))} placeholder="0.00" />
          </F>
          <F label="التاريخ">
            <input className="form-input" type="date" value={loanForm.date} onChange={e=>setLoanForm(f=>({...f,date:e.target.value}))} />
          </F>
          <F label="طريقة الصرف" required>
            <select className="form-select" value={loanForm.paymentMethod||'cash'}
              onChange={e=>setLoanForm(f=>({...f,paymentMethod:e.target.value,branchId:''}))}>
              <option value="cash">💵 نقدي (خصم من الخزنة)</option>
              <option value="bank">🏦 تحويل بنكي</option>
            </select>
          </F>
          {(loanForm.paymentMethod||'cash')==='cash' && (
            <F label="الفرع / الخزنة" required>
              <select className="form-select" value={loanForm.branchId||''}
                onChange={e=>setLoanForm(f=>({...f,branchId:e.target.value}))}>
                <option value="">-- اختر الخزنة --</option>
                {(branches||[]).map(b=>(
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              {loanForm.branchId && (()=>{
                const bal = branchVaultBalances[loanForm.branchId]?.balance ?? 0;
                const amt = +(loanForm.amount)||0;
                return (
                  <div style={{fontSize:11,marginTop:5,fontWeight:700,padding:"4px 8px",borderRadius:5,
                    background: bal>=amt ? "rgba(22,163,74,0.08)" : "rgba(220,38,38,0.08)",
                    color: bal>=amt ? "var(--green)" : "var(--red)"}}>
                    💰 رصيد الخزنة: {fmtC(bal)}
                    {bal < amt && amt > 0 && " — ⚠️ رصيد غير كافٍ"}
                  </div>
                );
              })()}
            </F>
          )}
          <F label="السبب" span={2}>
            <input className="form-input" value={loanForm.reason} onChange={e=>setLoanForm(f=>({...f,reason:e.target.value}))} placeholder="مثال: ظروف خاصة" />
          </F>
        </div>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1}} onClick={handleSaveLoan}>+ تسجيل السلفة</button>
          <button className="btn btn-ghost" onClick={()=>setLoanPanel(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ SlidePanel: سلفة مؤجلة ══ */}
      <SlidePanel open={deferredPanel} onClose={() => setDeferredPanel(false)}
        title="تسجيل سلفة مؤجلة" subtitle="تُخصم تلقائياً من المرتب شهرياً" icon="🔄">
        <div style={{padding:"9px 14px",background:"rgba(167,139,250,0.07)",border:"1px solid rgba(167,139,250,0.2)",borderRadius:8,marginBottom:14,fontSize:12,color:"var(--purple)"}}>
          🔄 السلفة المؤجلة تُخصم تلقائياً بقسط شهري ثابت حتى السداد الكامل
        </div>
        <div className="sp-section-title">بيانات السلفة المؤجلة</div>
        <F label="الموظف" required>
          <SearchableSelect
                value={deferredForm.empId}
                onChange={id => setDeferredForm(f=>({...f,empId:id}))}
                options={employees.map(e2 => ({ value:e2.id, label:e2.name, sub:e2.job||"", icon:"👤" }))}
                placeholder="-- اختر الموظف --"
                clearable
              />
        </F>
        {deferredForm.empId && getDeferredBalance(deferredForm.empId) > 0 && (
          <div style={{padding:"9px 14px",background:"rgba(167,139,250,0.07)",border:"1px solid rgba(167,139,250,0.2)",borderRadius:8,marginBottom:14,fontSize:12}}>
            🔄 سلف مؤجلة قائمة: <strong style={{color:"var(--purple)"}}>{fmtC(getDeferredBalance(deferredForm.empId))}</strong>
            &nbsp;|&nbsp; قسط شهري: <strong style={{color:"var(--purple)"}}>{fmtC(getDeferredMonthly(deferredForm.empId))}</strong>
          </div>
        )}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
          <F label="إجمالي مبلغ السلفة (ج.م)" required>
            <input className="form-input" type="number" min="0" value={deferredForm.totalAmount}
              onChange={e=>setDeferredForm(f=>({...f,totalAmount:e.target.value}))} placeholder="مثال: 5000" />
          </F>
          <F label="القسط الشهري (ج.م)" required>
            <input className="form-input" type="number" min="0" value={deferredForm.monthlyInstallment}
              onChange={e=>setDeferredForm(f=>({...f,monthlyInstallment:e.target.value}))} placeholder="مثال: 500" />
            {deferredForm.totalAmount && deferredForm.monthlyInstallment && +deferredForm.monthlyInstallment > 0 && (
              <div style={{fontSize:10,color:"var(--purple)",marginTop:3}}>
                ≈ {Math.ceil(+deferredForm.totalAmount / +deferredForm.monthlyInstallment)} شهر للسداد
              </div>
            )}
          </F>
          <F label="تاريخ السلفة">
            <input className="form-input" type="date" value={deferredForm.date} onChange={e=>setDeferredForm(f=>({...f,date:e.target.value}))} />
          </F>
          <F label="السبب / الظرف الطارئ">
            <input className="form-input" value={deferredForm.reason} onChange={e=>setDeferredForm(f=>({...f,reason:e.target.value}))} placeholder="حادث، زفاف، علاج..." />
          </F>
        </div>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1,background:"var(--purple)",border:"none"}} onClick={handleSaveDeferred}>
            🔄 تسجيل السلفة المؤجلة
          </button>
          <button className="btn btn-ghost" onClick={()=>setDeferredPanel(false)}>إلغاء</button>
        </div>
      </SlidePanel>


      {/* ══ Quick Add: فرع جديد ══ */}
      <QuickAddModal
        open={quickAddBranch}
        onClose={() => setQuickAddBranch(false)}
        title="إضافة فرع جديد"
        icon="🏢"
        hint="سيتم اختيار الفرع الجديد تلقائياً بعد الحفظ"
        fields={[
          { key:'name',    label:'اسم الفرع',   required:true, autoFocus:true, placeholder:'مثال: فرع المعادي' },
          { key:'city',    label:'المدينة',      placeholder:'مثال: القاهرة' },
          { key:'manager', label:'مدير الفرع',  placeholder:'اختياري' },
          { key:'phone',   label:'رقم الهاتف',  placeholder:'01X...' },
        ]}
        onSave={({ name, city, manager, phone }) => {
          const n = name.trim();
          if (!n) return false;
          const newBranch = {
            id:      'BR' + Date.now(),
            name:    n,
            city:    city    || '',
            manager: manager || '',
            phone:   phone   || '',
            address: '',
          };
          setBranches(prev => [...prev, newBranch]);
          setEmpForm(f => ({ ...f, branchId: newBranch.id }));
          setEmpErrors(v => ({ ...v, branchId: '' }));
        }}
      />
    </div>
  );
}
const HRModuleSafe = withErrorBoundary(HRModule, 'HRModule');
export default HRModuleSafe;