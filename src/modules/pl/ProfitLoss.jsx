// src/modules/pl/ProfitLoss.jsx
// ══════════════════════════════════════════════════════════════════════════
//  ProfitLoss — الوحدة الرئيسية للأرباح والخسائر
//  يجمع: Dashboard + PLReport + Filters + PDF Export
// ══════════════════════════════════════════════════════════════════════════

import { useState } from 'react';
import { useModal } from '../../components/GlobalModal';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { usePLReport }       from './usePLReport';
import PLDashboard           from './PLDashboard';
import PLReport              from './PLReport';
import { formatMonthAr, getLast12Months } from './plEngine';

const fmtC = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
const fmtP = n => `${(isFinite(+n)?+n:0).toFixed(1)}%`;

// ── Month Picker ──────────────────────────────────────────────────────────
function MonthPicker({ value, onChange, label, months }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
      {label && <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>{label}</span>}
      <select value={value} onChange={e => onChange(e.target.value)}
        style={{
          padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
          borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
          outline:'none', direction:'rtl', minWidth:160,
        }}>
        {!label && <option value="">— اختر شهراً —</option>}
        {(months || getLast12Months()).map(m => (
          <option key={m} value={m}>{formatMonthAr(m)}</option>
        ))}
      </select>
    </div>
  );
}

// ── PDF Generator ─────────────────────────────────────────────────────────
function generatePDF(plReport, branchName, monthKey) {
  const { revenue, cogs, grossProfit, expenses, netProfit, netMargin } = plReport;

  const expRows = expenses.included.map((c, i) => `
    <tr style="background:${i%2===0?'#fff':'#fafafa'}">
      <td style="padding:7px 12px">${c.category}</td>
      <td style="padding:7px 12px;color:#666;font-size:11px">${c.group}</td>
      <td style="padding:7px 12px;font-family:'Cairo',sans-serif;color:#dc2626;text-align:left">
        ${fmtC(c.total)}
      </td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>قائمة الأرباح والخسائر — Costify POS</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#fff;color:#111;padding:28px 32px;font-size:12px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;border-bottom:3px solid #1e3a8a;margin-bottom:22px}
.logo{font-size:26px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.title{font-size:18px;font-weight:900;margin:4px 0}
.kpi-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:22px}
.kpi{border:1.5px solid #e5e7eb;border-radius:10px;padding:12px;text-align:center}
.kpi-label{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:4px;text-transform:uppercase}
.kpi-value{font-size:14px;font-weight:900;font-family:'Cairo',sans-serif}
.section{margin-bottom:18px}
.sec-title{font-size:13px;font-weight:800;padding:8px 12px;background:#f8f8f8;border-right:4px solid;border-radius:4px;margin-bottom:8px;display:flex;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px}
th{background:#1e3a8a;color:#fff;padding:8px 12px;text-align:right;font-weight:700}
td{padding:7px 12px;border-bottom:1px solid #f0f0f0;text-align:right}
.total-row{background:#f8f8f8;font-weight:900;border-top:2px solid #e5e7eb}
.net-box{padding:18px 22px;border-radius:10px;display:flex;justify-content:space-between;align-items:center;margin-bottom:18px}
.footer{border-top:1px solid #e0e0e0;padding-top:12px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af}
.pbtn{text-align:center;padding:20px 0}
.btn{padding:10px 32px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:12mm 15mm;size:A4}}
</style></head><body>

<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div class="title">📊 قائمة الأرباح والخسائر</div>
    <div style="font-size:11px;color:#6b7280">
      ${formatMonthAr(monthKey)} &nbsp;·&nbsp; ${branchName}
    </div>
  </div>
  <div style="text-align:left">
    <div style="font-size:10px;color:#999">طُبع: ${new Date().toLocaleString('ar-EG')}</div>
  </div>
</div>

<!-- KPIs -->
<div class="kpi-grid">
  <div class="kpi" style="border-top:3px solid #16a34a">
    <div class="kpi-label">إجمالي الإيرادات</div>
    <div class="kpi-value" style="color:#16a34a">${fmtC(revenue.total)}</div>
  </div>
  <div class="kpi" style="border-top:3px solid #f59e0b">
    <div class="kpi-label">تكلفة البضاعة</div>
    <div class="kpi-value" style="color:#d97706">${fmtC(cogs.cogs)}</div>
  </div>
  <div class="kpi" style="border-top:3px solid #2563eb">
    <div class="kpi-label">مجمل الربح</div>
    <div class="kpi-value" style="color:${grossProfit.grossProfit>=0?'#16a34a':'#dc2626'}">${fmtC(grossProfit.grossProfit)}</div>
  </div>
  <div class="kpi" style="border-top:3px solid #dc2626">
    <div class="kpi-label">إجمالي المصروفات</div>
    <div class="kpi-value" style="color:#dc2626">${fmtC(expenses.totalIncluded)}</div>
  </div>
  <div class="kpi" style="border-top:3px solid ${netProfit>=0?'#16a34a':'#dc2626'}">
    <div class="kpi-label">صافي الربح</div>
    <div class="kpi-value" style="color:${netProfit>=0?'#16a34a':'#dc2626'}">${fmtC(netProfit)}</div>
  </div>
</div>

<!-- Revenue -->
<div class="section">
  <div class="sec-title" style="border-color:#16a34a">
    <span>الإيرادات (Revenue)</span><span style="color:#16a34a;font-family:'Cairo',sans-serif">${fmtC(revenue.total)}</span>
  </div>
  <table>
    <thead><tr><th>البند</th><th>الوسيلة</th><th style="text-align:left">المبلغ</th></tr></thead>
    <tbody>
      ${revenue.breakdown.map((b,i) => `
      <tr style="background:${i%2===0?'#fff':'#fafafa'}">
        <td>${b.icon} ${b.label}</td><td style="color:#666">${b.method}</td>
        <td style="font-family:'Cairo',sans-serif;color:#16a34a;text-align:left">${fmtC(b.amount)}</td>
      </tr>`).join('')}
    </tbody>
    <tfoot><tr class="total-row">
      <td colspan="2">إجمالي الإيرادات</td>
      <td style="font-family:'Cairo',sans-serif;color:#16a34a;text-align:left;font-size:13px">${fmtC(revenue.total)}</td>
    </tr></tfoot>
  </table>
</div>

<!-- COGS -->
<div class="section">
  <div class="sec-title" style="border-color:#f59e0b">
    <span>تكلفة البضاعة المباعة (COGS)</span><span style="color:#d97706;font-family:'Cairo',sans-serif">${fmtC(cogs.cogs)}</span>
  </div>
  <table>
    <thead><tr><th>البند</th><th>الإشارة</th><th style="text-align:left">المبلغ</th></tr></thead>
    <tbody>
      ${cogs.breakdown.map((b,i) => `
      <tr style="background:${i%2===0?'#fff':'#fafafa'}">
        <td>${b.label}</td><td style="font-weight:700;color:${b.sign==='+'?'#16a34a':'#dc2626'}">${b.sign}</td>
        <td style="font-family:'Cairo',sans-serif;text-align:left">${fmtC(b.amount)}</td>
      </tr>`).join('')}
    </tbody>
    <tfoot><tr class="total-row">
      <td colspan="2">تكلفة البضاعة المباعة</td>
      <td style="font-family:'Cairo',sans-serif;color:#d97706;text-align:left;font-size:13px">${fmtC(cogs.cogs)}</td>
    </tr></tfoot>
  </table>
</div>

<!-- Gross Profit -->
<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;margin-bottom:18px;background:${grossProfit.grossMargin>=30?'#f0fdf4':'#fffbeb'};border:2px solid ${grossProfit.grossMargin>=30?'#86efac':'#fcd34d'};border-radius:8px">
  <div>
    <strong>مجمل الربح (Gross Profit)</strong>
    <div style="font-size:10px;color:#6b7280;margin-top:2px">= الإيرادات − تكلفة البضاعة المباعة</div>
  </div>
  <div style="text-align:left">
    <div style="font-family:'Cairo',sans-serif;font-size:18px;font-weight:900;color:${grossProfit.grossProfit>=0?'#16a34a':'#dc2626'}">${fmtC(grossProfit.grossProfit)}</div>
    <div style="font-size:11px;color:#6b7280">هامش: ${fmtP(grossProfit.grossMargin)}</div>
  </div>
</div>

<!-- Expenses -->
<div class="section">
  <div class="sec-title" style="border-color:#dc2626">
    <span>المصروفات التشغيلية</span><span style="color:#dc2626;font-family:'Cairo',sans-serif">${fmtC(expenses.totalIncluded)}</span>
  </div>
  <table>
    <thead><tr><th>الفئة</th><th>المجموعة</th><th style="text-align:left">المبلغ</th></tr></thead>
    <tbody>${expRows}</tbody>
    <tfoot><tr class="total-row">
      <td colspan="2">إجمالي المصروفات</td>
      <td style="font-family:'Cairo',sans-serif;color:#dc2626;text-align:left;font-size:13px">${fmtC(expenses.totalIncluded)}</td>
    </tr></tfoot>
  </table>
</div>

<!-- Net Profit -->
<div class="net-box" style="background:${netProfit>=0?'#f0fdf4':'#fef2f2'};border:2px solid ${netProfit>=0?'#86efac':'#fca5a5'}">
  <div>
    <div style="font-size:16px;font-weight:900">${netProfit>=0?'🟢':'🔴'} صافي الربح (Net Profit)</div>
    <div style="font-size:11px;color:#6b7280;margin-top:4px">= مجمل الربح − إجمالي المصروفات</div>
    <div style="margin-top:8px;font-size:12px">
      هامش صافي: <strong style="color:${netProfit>=0?'#16a34a':'#dc2626'}">${fmtP(netMargin)}</strong>
      &nbsp;·&nbsp;
      الوضع: <strong style="color:${netProfit>=0?'#16a34a':'#dc2626'}">${netProfit>=0?'ربح':'خسارة'}</strong>
    </div>
  </div>
  <div style="font-family:'Cairo',sans-serif;font-size:26px;font-weight:900;color:${netProfit>=0?'#16a34a':'#dc2626'}">
    ${fmtC(netProfit)}
  </div>
</div>

<div class="footer">
  <span>Costify POS — قائمة الأرباح والخسائر</span>
  <span>powered by Ashraf Magdy</span>
</div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;

  const w = window.open('', '_blank', 'width=960,height=800,scrollbars=yes');
  if (!w) { modal.popupBlocked(); return; }
  w.document.write(html);
  w.document.close();
}

// ══════════════════════════════════════════════════════════════════════════
function ProfitLoss({ branches = [] }) {
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'report'

  const {
    monthKey,       setMonthKey,
    compareMonth,   setCompareMonth,
    branchId,       setBranchId,
    plReport,       trend,
    comparison,
    toggleExpenseCategory,
    resetOverrides,
    months12,
  } = usePLReport();
  const modal = useModal();

  const branchName = branchId === 'ALL'
    ? 'جميع الفروع'
    : branches.find(b => b.id === branchId)?.name || branchId;

  const handlePDF = () => {
    if (plReport) generatePDF(plReport, branchName, monthKey);
  };

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── Page Header ───────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom:16 }}>
        <div>
          <div className="page-title">📊 الأرباح والخسائر</div>
          <div className="page-sub">// P&L Report — {branchName} — {formatMonthAr(monthKey)}</div>
        </div>
        <button onClick={handlePDF} style={{
          padding:'9px 20px', borderRadius:9, border:'none', cursor:'pointer',
          background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff',
          fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
          display:'flex', alignItems:'center', gap:6,
          boxShadow:'0 2px 10px rgba(30,58,138,0.35)',
        }}>
          🖨️ طباعة PDF
        </button>
      </div>

      {/* ── Filters ───────────────────────────────────────────────────── */}
      <div style={{
        background:'var(--surface2)', borderRadius:12, border:'1px solid var(--border)',
        padding:'12px 16px', marginBottom:16,
        display:'flex', flexWrap:'wrap', gap:12, alignItems:'flex-end',
      }}>
        {/* Month */}
        <MonthPicker
          value={monthKey}
          onChange={setMonthKey}
          label="الشهر"
          months={months12}
        />

        {/* Compare Month */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>مقارنة بـ (اختياري)</span>
          <select value={compareMonth} onChange={e => setCompareMonth(e.target.value)}
            style={{
              padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
              borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
              outline:'none', direction:'rtl', minWidth:160,
            }}>
            <option value="">— بدون مقارنة —</option>
            {months12.filter(m => m !== monthKey).map(m => (
              <option key={m} value={m}>{formatMonthAr(m)}</option>
            ))}
          </select>
        </div>

        {/* Branch */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>الفرع</span>
          <select value={branchId} onChange={e => setBranchId(e.target.value)}
            style={{
              padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
              borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
              outline:'none', direction:'rtl', minWidth:160,
            }}>
            <option value="ALL">🏢 جميع الفروع</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>

        <div style={{ flex:1 }} />

        {/* Reset overrides */}
        <button onClick={resetOverrides} style={{
          padding:'7px 14px', borderRadius:8, border:'1px solid var(--border)',
          background:'var(--surface3)', color:'var(--text3)', cursor:'pointer',
          fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700,
        }}>
          ↺ إعادة تعيين
        </button>
      </div>

      {/* ── Tabs ──────────────────────────────────────────────────────── */}
      <div className="tabs" style={{ marginBottom:16 }}>
        <div className={`tab${activeTab==='dashboard'?' active':''}`}
          onClick={() => setActiveTab('dashboard')}>
          📈 لوحة التحكم
        </div>
        <div className={`tab${activeTab==='report'?' active':''}`}
          onClick={() => setActiveTab('report')}>
          📊 التقرير التفصيلي
        </div>
      </div>

      {/* ── Dashboard ─────────────────────────────────────────────────── */}
      {activeTab === 'dashboard' && (
        <PLDashboard plReport={plReport} trend={trend} />
      )}

      {/* ── Detailed Report ───────────────────────────────────────────── */}
      {activeTab === 'report' && (
        <PLReport
          plReport={plReport}
          comparison={comparison}
          monthKey={monthKey}
          compareMonth={compareMonth}
          branchId={branchId}
          branches={branches}
          toggleExpenseCategory={toggleExpenseCategory}
          onPDF={handlePDF}
        />
      )}
    </div>
  );
}

const ProfitLossSafe = withErrorBoundary(ProfitLoss, 'ProfitLoss');
export default ProfitLossSafe;
