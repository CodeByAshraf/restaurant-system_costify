// src/modules/treasury/TreasuryReport.jsx
// ══════════════════════════════════════════════════════════════════════════
//  TreasuryReport — تقرير خزنة احترافي
//  فلتر: تاريخ + فرع + وسيلة الدفع (نقدي / بنك / محافظ)
//  عرض: ملخص + مفصل
//  تصدير: PDF print-friendly باللغة العربية
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo } from 'react';
import { useModal } from '../../components/GlobalModal';
import { fmtC } from '../../utils/helpers';

// ── ثوابت ────────────────────────────────────────────────────────────────
const METHODS = ['نقدي', 'تحويل بنكي', 'محافظ إلكترونية'];

const METHOD_CFG = {
  'نقدي':             { icon:'💵', color:'#16a34a', bg:'rgba(22,163,74,0.08)',  border:'rgba(22,163,74,0.25)',  label:'نقدي',   short:'نقدي' },
  'تحويل بنكي':      { icon:'🏦', color:'#1d4ed8', bg:'rgba(29,78,216,0.08)',  border:'rgba(29,78,216,0.25)',  label:'بنك',    short:'بنك'  },
  'محافظ إلكترونية': { icon:'📱', color:'#7c3aed', bg:'rgba(124,58,237,0.08)', border:'rgba(124,58,237,0.25)', label:'محافظ',  short:'محافظ'},
};

const safeNum = v => isFinite(+v) ? +v : 0;
const fc = n  => safeNum(n).toLocaleString('ar-EG', { minimumFractionDigits:2 }) + ' ج.م';
const fcShort = n => safeNum(n).toLocaleString('ar-EG', { minimumFractionDigits:0 }) + ' ج.م';
const todayISO = () => new Date().toISOString().slice(0, 10);
const dateAr = iso => {
  if (!iso) return '—';
  try { return new Date(iso).toLocaleDateString('ar-EG', { year:'numeric', month:'long', day:'numeric' }); }
  catch { return iso; }
};

// ── بناء حركات موحدة من كل المصادر ───────────────────────────────────────
function buildRows(cashSales, otherIncome, expenses, supplierPayments) {
  const rows = [];
  cashSales.forEach(s => rows.push({
    id:s.id, date:s.date, branchId:s.branchId,
    dir:'in', cat:'مبيعات نقدية', desc:s.notes||'مبيعات يومية',
    amount:safeNum(s.amount), method:s.method||'نقدي',
  }));
  otherIncome.forEach(o => rows.push({
    id:o.id, date:o.date, branchId:o.branchId,
    dir:'in', cat:'إيرادات أخرى', desc:o.description||'—',
    amount:safeNum(o.amount), method:o.method||'نقدي',
  }));
  expenses.forEach(e => rows.push({
    id:e.id, date:e.date, branchId:e.branchId,
    dir:'out', cat:e.category||'مصروفات', desc:e.description||'—',
    amount:safeNum(e.amount), method:e.method||'نقدي',
  }));
  supplierPayments.forEach(p => rows.push({
    id:p.id, date:p.date, branchId:p.branchId,
    dir:'out', cat:'مدفوعات موردين', desc:p.description||'سداد مورد',
    amount:safeNum(p.amount), method:p.method||'نقدي',
  }));
  return rows.sort((a,b) => b.date.localeCompare(a.date));
}

// ══════════════════════════════════════════════════════════════════════════
export default function TreasuryReport({
  branches = [], cashSales = [], otherIncome = [],
  expenses = [], supplierPayments = [],
}) {
  const [viewMode,  setViewMode]  = useState('summary');      // 'summary' | 'detailed'
  const [dateFrom,  setDateFrom]  = useState('');
  const [dateTo,    setDateTo]    = useState('');
  const [selBranch, setSelBranch] = useState('ALL');
  const modal = useModal();
  const [selMethod, setSelMethod] = useState('ALL');          // 'ALL' | 'نقدي' | 'تحويل بنكي' | 'محافظ إلكترونية'

  // ── كل الحركات ────────────────────────────────────────────────────────
  const allRows = useMemo(
    () => buildRows(cashSales, otherIncome, expenses, supplierPayments),
    [cashSales, otherIncome, expenses, supplierPayments]
  );

  // ── تطبيق الفلاتر ────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return allRows.filter(r => {
      if (selBranch !== 'ALL' && r.branchId !== selBranch)         return false;
      if (selMethod !== 'ALL' && r.method   !== selMethod)         return false;
      if (dateFrom  && r.date < dateFrom)                          return false;
      if (dateTo    && r.date > dateTo)                            return false;
      return true;
    });
  }, [allRows, selBranch, selMethod, dateFrom, dateTo]);

  // ── إحصائيات إجمالية ─────────────────────────────────────────────────
  const totals = useMemo(() => {
    const totalIn  = filtered.filter(r=>r.dir==='in').reduce((s,r)=>s+r.amount,0);
    const totalOut = filtered.filter(r=>r.dir==='out').reduce((s,r)=>s+r.amount,0);
    return { totalIn, totalOut, net: totalIn - totalOut, count: filtered.length };
  }, [filtered]);

  // ── ملخص حسب الفرع × الوسيلة ─────────────────────────────────────────
  const summaryData = useMemo(() => {
    const activeBranches = selBranch === 'ALL'
      ? branches
      : branches.filter(b => b.id === selBranch);

    return activeBranches.map(branch => {
      const bRows = filtered.filter(r => r.branchId === branch.id);
      const byMethod = {};

      const activeMethods = selMethod === 'ALL' ? METHODS : [selMethod];
      activeMethods.forEach(m => {
        const mRows = bRows.filter(r => r.method === m);
        const mIn   = mRows.filter(r=>r.dir==='in').reduce((s,r)=>s+r.amount,0);
        const mOut  = mRows.filter(r=>r.dir==='out').reduce((s,r)=>s+r.amount,0);
        byMethod[m] = { in:mIn, out:mOut, net:mIn-mOut, count:mRows.length };
      });

      const branchIn  = bRows.filter(r=>r.dir==='in').reduce((s,r)=>s+r.amount,0);
      const branchOut = bRows.filter(r=>r.dir==='out').reduce((s,r)=>s+r.amount,0);
      return { branch, byMethod, totalIn:branchIn, totalOut:branchOut, net:branchIn-branchOut };
    });
  }, [branches, filtered, selBranch, selMethod]);

  const hasFilters = selBranch!=='ALL' || selMethod!=='ALL' || dateFrom || dateTo;

  // ── PDF ───────────────────────────────────────────────────────────────
  const handlePDF = () => {
    const today       = new Date().toLocaleDateString('ar-EG', { year:'numeric', month:'long', day:'numeric' });
    const printedAt   = new Date().toLocaleString('ar-EG');
    const selBrName   = selBranch==='ALL' ? 'جميع الفروع' : branches.find(b=>b.id===selBranch)?.name||'';
    const selMethName = selMethod==='ALL' ? 'جميع وسائل الدفع' : selMethod;
    const periodLabel = dateFrom||dateTo
      ? `من ${dateAr(dateFrom)||'البداية'} إلى ${dateAr(dateTo)||'الآن'}`
      : 'جميع الفترات';

    const activeMethods = selMethod === 'ALL' ? METHODS : [selMethod];

    // ── Summary HTML ──
    const summaryRows = summaryData.map(d => `
      <tr>
        <td style="font-weight:800;font-size:13px">${d.branch.name}</td>
        ${activeMethods.map(m => {
          const v = d.byMethod[m] || { in:0, out:0, net:0 };
          const cfg = METHOD_CFG[m];
          return `
          <td style="color:#16a34a;font-family:'Cairo',sans-serif;text-align:center">${fc(v.in)}</td>
          <td style="color:#dc2626;font-family:'Cairo',sans-serif;text-align:center">${fc(v.out)}</td>
          <td style="font-family:'Cairo',sans-serif;font-weight:900;text-align:center;color:${v.net>=0?'#16a34a':'#dc2626'}">${fc(v.net)}</td>
          `;
        }).join('')}
        <td style="font-family:'Cairo',sans-serif;font-weight:900;font-size:14px;text-align:center;color:${d.net>=0?'#16a34a':'#dc2626'}">${fc(d.net)}</td>
      </tr>`).join('');

    // Grand total row for summary
    const grandIn  = summaryData.reduce((s,d)=>s+d.totalIn,0);
    const grandOut = summaryData.reduce((s,d)=>s+d.totalOut,0);
    const grandNet = grandIn - grandOut;
    const summaryTotalRow = `
      <tr style="background:#0f172a;color:#fff;font-weight:900">
        <td>الإجمالي الكلي</td>
        ${activeMethods.map(m => {
          const mIn  = summaryData.reduce((s,d)=>s+(d.byMethod[m]?.in||0),0);
          const mOut = summaryData.reduce((s,d)=>s+(d.byMethod[m]?.out||0),0);
          const mNet = mIn - mOut;
          return `
          <td style="font-family:'Cairo',sans-serif;text-align:center;color:#86efac">${fc(mIn)}</td>
          <td style="font-family:'Cairo',sans-serif;text-align:center;color:#fca5a5">${fc(mOut)}</td>
          <td style="font-family:'Cairo',sans-serif;text-align:center;color:${mNet>=0?'#86efac':'#fca5a5'}">${fc(mNet)}</td>
          `;
        }).join('')}
        <td style="font-family:'Cairo',sans-serif;font-size:15px;text-align:center;color:${grandNet>=0?'#86efac':'#fca5a5'}">${fc(grandNet)}</td>
      </tr>`;

    // Summary method headers
    const methodHeaders = activeMethods.map(m => {
      const cfg = METHOD_CFG[m];
      return `<th colspan="3" style="text-align:center;background:${m==='نقدي'?'#064e3b':m==='تحويل بنكي'?'#1e3a8a':'#4c1d95'}">${cfg.icon} ${cfg.label}</th>`;
    }).join('');
    const methodSubHeaders = activeMethods.map(m => {
      const bg = m==='نقدي'?'#065f46':m==='تحويل بنكي'?'#1e40af':'#5b21b6';
      return `<th style="background:${bg}">وارد</th><th style="background:${bg}">صادر</th><th style="background:${bg}">رصيد</th>`;
    }).join('');

    // ── Detailed HTML — Double Entry style with DR/CR columns + Running Balance ──
    let runningBal = 0;
    const detailRows = [...filtered]
      .sort((a,b) => a.date.localeCompare(b.date))
      .map((r,i) => {
        const br  = branches.find(b=>b.id===r.branchId)?.name || r.branchId;
        const cfg = METHOD_CFG[r.method] || METHOD_CFG['نقدي'];
        const dr  = r.dir==='in'  ? r.amount : 0;   // مدين = وارد
        const cr  = r.dir==='out' ? r.amount : 0;   // دائن = صادر
        runningBal += dr - cr;
        return `
      <tr style="background:${i%2===0?'#fff':'#f9fafb'}">
        <td style="font-family:'Cairo',sans-serif;color:#6b7280;font-size:11px;padding:7px 10px">${r.date}</td>
        <td style="font-weight:700;padding:7px 10px">${br}</td>
        <td style="font-size:11px;padding:7px 10px">${r.cat}</td>
        <td style="padding:7px 10px">${r.desc}</td>
        <td style="color:${cfg.color};font-weight:700;text-align:center;padding:7px 10px">${cfg.icon} ${r.method}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;text-align:left;padding:7px 10px;color:#16a34a">
          ${dr > 0 ? fc(dr) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;text-align:left;padding:7px 10px;color:#dc2626">
          ${cr > 0 ? fc(cr) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="font-family:'Cairo',sans-serif;font-weight:900;text-align:left;padding:7px 10px;color:${runningBal>=0?'#2563eb':'#dc2626'}">
          ${fc(runningBal)}
        </td>
      </tr>`;
    }).join('');

    const detailTotalRow = `
      <tr style="background:#f0f4f8;font-weight:900;border-top:2px solid #1e3a8a">
        <td colspan="5" style="padding:9px 10px">الإجمالي (${filtered.length} حركة)</td>
        <td style="font-family:'Cairo',sans-serif;font-size:13px;text-align:left;padding:9px 10px;color:#16a34a">${fc(totals.totalIn)}</td>
        <td style="font-family:'Cairo',sans-serif;font-size:13px;text-align:left;padding:9px 10px;color:#dc2626">${fc(totals.totalOut)}</td>
        <td style="font-family:'Cairo',sans-serif;font-size:14px;text-align:left;padding:9px 10px;color:${totals.net>=0?'#2563eb':'#dc2626'}">${fc(totals.net)}</td>
      </tr>`;

    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<title>تقرير الخزنة — Costify POS</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#fff;color:#111;padding:24px 28px;font-size:12px}
  /* Header */
  .page-header{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;border-bottom:3px solid #1e3a8a;margin-bottom:20px}
  .logo{font-size:28px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif;letter-spacing:-1px}
  .report-title{font-size:18px;font-weight:900;color:#111;margin:4px 0}
  .report-meta{font-size:11px;color:#6b7280;margin-top:2px}
  .stamp{background:#1e3a8a;color:#fff;padding:6px 16px;border-radius:6px;font-size:12px;font-weight:700;text-align:center}
  /* KPI Cards */
  .kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}
  .kpi-card{border:1.5px solid #e5e7eb;border-radius:10px;padding:12px 14px;text-align:center}
  .kpi-label{font-size:10px;color:#6b7280;font-weight:700;margin-bottom:4px;text-transform:uppercase}
  .kpi-value{font-size:16px;font-weight:900;font-family:'Cairo',sans-serif}
  /* Method Cards */
  .method-strip{display:grid;grid-template-columns:repeat(${activeMethods.length},1fr);gap:12px;margin-bottom:20px}
  .method-card{border-radius:10px;padding:14px;border:1.5px solid}
  .method-header{display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:800;font-size:14px}
  .method-stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center}
  .stat-box{background:rgba(255,255,255,0.6);border-radius:6px;padding:6px 4px;border:1px solid rgba(0,0,0,0.08)}
  .stat-label{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:2px}
  .stat-value{font-size:11px;font-weight:900;font-family:'Cairo',sans-serif}
  /* Section Title */
  .sec-title{font-size:14px;font-weight:800;padding:9px 14px;background:#f8fafc;border-right:4px solid #1e3a8a;border-radius:4px;margin:18px 0 10px;display:flex;justify-content:space-between;align-items:center}
  /* Table */
  table{width:100%;border-collapse:collapse;font-size:11px}
  th{background:#1e3a8a;color:#fff;padding:8px 10px;text-align:right;font-weight:700;font-size:11px}
  td{padding:7px 10px;border-bottom:1px solid #f3f4f6;text-align:right}
  .totals-row td{background:#f8fafc;font-weight:900;border-top:2px solid #e5e7eb}
  /* Footer */
  .page-footer{margin-top:20px;padding-top:12px;border-top:1px solid #e5e7eb;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af}
  /* Print */
  .no-print{text-align:center;padding:20px 0;border-top:1px solid #e5e7eb;margin-top:20px}
  .btn-print{padding:10px 32px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:700;cursor:pointer}
  @media print{.no-print{display:none}@page{margin:12mm 15mm;size:A4 ${activeMethods.length>1?'landscape':'portrait'}}}
</style>
</head>
<body>

<!-- ── رأس التقرير ── -->
<div class="page-header">
  <div>
    <div class="logo">Costify POS</div>
    <div class="report-title">🏦 تقرير الخزنة والتدفق النقدي</div>
    <div class="report-meta">
      📅 الفترة: ${periodLabel} &nbsp;|&nbsp;
      🏢 ${selBrName} &nbsp;|&nbsp;
      💳 ${selMethName}
    </div>
  </div>
  <div style="text-align:left">
    <div class="stamp">${viewMode==='summary'?'📊 ملخص':'📋 مفصّل'}</div>
    <div style="font-size:10px;color:#9ca3af;margin-top:6px;text-align:right">طُبع: ${printedAt}</div>
  </div>
</div>

<!-- ── KPI إجمالي ── -->
<div class="kpi-grid">
  <div class="kpi-card" style="border-top:3px solid #16a34a">
    <div class="kpi-label">إجمالي الوارد</div>
    <div class="kpi-value" style="color:#16a34a">${fc(totals.totalIn)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid #dc2626">
    <div class="kpi-label">إجمالي الصادر</div>
    <div class="kpi-value" style="color:#dc2626">${fc(totals.totalOut)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid ${totals.net>=0?'#16a34a':'#dc2626'}">
    <div class="kpi-label">صافي الرصيد</div>
    <div class="kpi-value" style="color:${totals.net>=0?'#16a34a':'#dc2626'}">${fc(totals.net)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid #6b7280">
    <div class="kpi-label">عدد الحركات</div>
    <div class="kpi-value">${totals.count}</div>
  </div>
</div>

<!-- ── شريط وسائل الدفع ── -->
<div class="method-strip">
  ${activeMethods.map(m => {
    const cfg = METHOD_CFG[m];
    const mIn  = filtered.filter(r=>r.method===m&&r.dir==='in').reduce((s,r)=>s+r.amount,0);
    const mOut = filtered.filter(r=>r.method===m&&r.dir==='out').reduce((s,r)=>s+r.amount,0);
    const mNet = mIn - mOut;
    return `
    <div class="method-card" style="border-color:${cfg.border};background:${cfg.bg}">
      <div class="method-header" style="color:${cfg.color}">${cfg.icon} ${cfg.label}</div>
      <div class="method-stats">
        <div class="stat-box">
          <div class="stat-label">وارد</div>
          <div class="stat-value" style="color:#16a34a">${fcShort(mIn)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">صادر</div>
          <div class="stat-value" style="color:#dc2626">${fcShort(mOut)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">رصيد</div>
          <div class="stat-value" style="color:${mNet>=0?'#16a34a':'#dc2626'}">${fcShort(mNet)}</div>
        </div>
      </div>
    </div>`;
  }).join('')}
</div>

${viewMode === 'summary' ? `
<!-- ── ملخص حسب الفرع ── -->
<div class="sec-title">
  <span>📊 ملخص حسب الفرع × وسيلة الدفع</span>
  <span style="font-size:11px;font-weight:600;color:#6b7280">${summaryData.length} فرع</span>
</div>
<table>
  <thead>
    <tr>
      <th rowspan="2" style="background:#0f172a">الفرع</th>
      ${methodHeaders}
      <th rowspan="2" style="background:#0f172a;text-align:center">الإجمالي</th>
    </tr>
    <tr>${methodSubHeaders}</tr>
  </thead>
  <tbody>
    ${summaryRows}
    ${summaryTotalRow}
  </tbody>
</table>
` : `
<!-- ── تفاصيل الحركات ── -->
<div class="sec-title">
  <span>📋 تفاصيل الحركات</span>
  <span style="font-size:11px;font-weight:600;color:#6b7280">${filtered.length} حركة</span>
</div>
<table>
  <thead>
    <tr>
      <th>التاريخ</th>
      <th>الفرع</th>
      <th>الفئة</th>
      <th>البيان</th>
      <th style="text-align:center">وسيلة الدفع</th>
      <th style="text-align:left;color:#86efac">مدين ↑ (وارد)</th>
      <th style="text-align:left;color:#fca5a5">دائن ↓ (صادر)</th>
      <th style="text-align:left">الرصيد المتحرك</th>
    </tr>
  </thead>
  <tbody>
    ${detailRows || '<tr><td colspan="7" style="text-align:center;padding:24px;color:#9ca3af">لا توجد حركات في هذه الفترة</td></tr>'}
    ${filtered.length > 0 ? detailTotalRow : ''}
  </tbody>
</table>
`}

<!-- ── تذييل ── -->
<div class="page-footer">
  <span>Costify POS — Control Your Costs. Grow Your Profit.</span>
  <span>powered by Ashraf Magdy &nbsp;·&nbsp; ${today}</span>
</div>

<div class="no-print">
  <button class="btn-print" onclick="window.print()">🖨️ طباعة / حفظ PDF</button>
</div>

</body></html>`;

    const w = window.open('', '_blank', 'width=1300,height=900,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html);
    w.document.close();
  };

  // ══════════════════════════════════════════════════════════════════════
  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <div style={{
        background:'var(--surface2)', borderRadius:12,
        border:'1px solid var(--border)', padding:'12px 16px',
        marginBottom:16,
      }}>
        <div style={{ display:'flex', flexWrap:'wrap', gap:10, alignItems:'center' }}>

          {/* نوع العرض */}
          <div style={{ display:'flex', gap:0, background:'var(--surface3)', borderRadius:9, padding:3 }}>
            {[['summary','📊 ملخص'],['detailed','📋 مفصّل']].map(([v,l]) => (
              <button key={v} onClick={() => setViewMode(v)} style={{
                padding:'6px 16px', borderRadius:7, border:'none', cursor:'pointer',
                fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:12,
                background: viewMode===v ? 'var(--surface)' : 'transparent',
                color:      viewMode===v ? 'var(--accent)' : 'var(--text3)',
                boxShadow:  viewMode===v ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
                transition:'all 0.15s',
              }}>{l}</button>
            ))}
          </div>

          {/* فلتر الفرع */}
          <select value={selBranch} onChange={e=>setSelBranch(e.target.value)} style={selectStyle()}>
            <option value="ALL">🏢 كل الفروع</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>

          {/* فلتر وسيلة الدفع */}
          <select value={selMethod} onChange={e=>setSelMethod(e.target.value)} style={selectStyle()}>
            <option value="ALL">💳 كل الوسائل</option>
            <option value="نقدي">💵 نقدي</option>
            <option value="تحويل بنكي">🏦 بنك</option>
            <option value="محافظ إلكترونية">📱 محافظ إلكترونية</option>
          </select>

          {/* من */}
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <span style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>من</span>
            <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} style={inputStyle()} />
          </div>

          {/* إلى */}
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <span style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>إلى</span>
            <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} style={inputStyle()} />
          </div>

          {hasFilters && (
            <button onClick={() => { setSelBranch('ALL'); setSelMethod('ALL'); setDateFrom(''); setDateTo(''); }}
              style={{ padding:'6px 12px', borderRadius:8, border:'1px solid var(--border)',
                background:'var(--surface3)', color:'var(--text3)', cursor:'pointer',
                fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700 }}>
              ✕ مسح
            </button>
          )}

          <div style={{ flex:1 }} />

          {/* زر PDF */}
          <button onClick={handlePDF} style={{
            display:'flex', alignItems:'center', gap:8,
            padding:'9px 22px', borderRadius:9, border:'none', cursor:'pointer',
            background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff',
            fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
            boxShadow:'0 2px 12px rgba(30,58,138,0.35)',
          }}>
            🖨️ طباعة PDF
          </button>
        </div>

        {/* شريط الفلاتر النشطة */}
        {hasFilters && (
          <div style={{ marginTop:10, display:'flex', gap:8, flexWrap:'wrap' }}>
            {selMethod !== 'ALL' && (
              <FilterTag
                color={METHOD_CFG[selMethod]?.color}
                bg={METHOD_CFG[selMethod]?.bg}
                label={`${METHOD_CFG[selMethod]?.icon} ${selMethod}`}
              />
            )}
            {selBranch !== 'ALL' && (
              <FilterTag color="var(--text2)" bg="var(--surface3)"
                label={`🏢 ${branches.find(b=>b.id===selBranch)?.name}`} />
            )}
            {(dateFrom||dateTo) && (
              <FilterTag color="var(--blue)" bg="rgba(91,164,245,0.1)"
                label={`📅 ${dateFrom||'—'} → ${dateTo||'—'}`} />
            )}
          </div>
        )}
      </div>

      {/* ── KPI Cards ────────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, marginBottom:16 }}>
        <KPICard label="إجمالي الوارد"  value={fmtC(totals.totalIn)}  color="var(--green)" accent="#16a34a" />
        <KPICard label="إجمالي الصادر"  value={fmtC(totals.totalOut)} color="var(--red)"   accent="#dc2626" />
        <KPICard label="صافي الرصيد"    value={fmtC(totals.net)}
          color={totals.net>=0?'var(--green)':'var(--red)'}
          accent={totals.net>=0?'#16a34a':'#dc2626'} />
        <KPICard label="عدد الحركات"    value={totals.count} color="var(--text)" accent="#6b7280" />
      </div>

      {/* ── شريط وسائل الدفع ─────────────────────────────────────────── */}
      {(() => {
        const activeMethods = selMethod === 'ALL' ? METHODS : [selMethod];
        return (
          <div style={{ display:'grid', gridTemplateColumns:`repeat(${activeMethods.length},1fr)`, gap:10, marginBottom:16 }}>
            {activeMethods.map(m => {
              const cfg  = METHOD_CFG[m];
              const mIn  = filtered.filter(r=>r.method===m&&r.dir==='in').reduce((s,r)=>s+r.amount,0);
              const mOut = filtered.filter(r=>r.method===m&&r.dir==='out').reduce((s,r)=>s+r.amount,0);
              const mNet = mIn - mOut;
              return (
                <div key={m} style={{
                  borderRadius:12, padding:'14px 16px',
                  background:cfg.bg, border:`1.5px solid ${cfg.border}`,
                }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}>
                    <span style={{ fontSize:20 }}>{cfg.icon}</span>
                    <span style={{ fontSize:13, fontWeight:800, color:cfg.color }}>{cfg.label}</span>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8 }}>
                    {[['وارد',mIn,'var(--green)'],['صادر',mOut,'var(--red)'],['رصيد',mNet,mNet>=0?'var(--green)':'var(--red)']].map(([l,v,c]) => (
                      <div key={l} style={{
                        background:'var(--surface)', borderRadius:8, padding:'8px 6px',
                        textAlign:'center', border:'1px solid var(--border)',
                      }}>
                        <div style={{ fontSize:9, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>{l}</div>
                        <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:900, color:c }}>
                          {fmtC(v)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* ── عرض ملخص ────────────────────────────────────────────────── */}
      {viewMode === 'summary' && (
        <div>
          {summaryData.length === 0 ? (
            <EmptyState />
          ) : (
            summaryData.map(d => (
              <div key={d.branch.id} className="card" style={{ marginBottom:12 }}>
                <div style={{
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  marginBottom:14, paddingBottom:12, borderBottom:'1px solid var(--border)',
                }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <span style={{ fontSize:18 }}>🏢</span>
                    <span style={{ fontSize:15, fontWeight:900, color:'var(--text)' }}>{d.branch.name}</span>
                    <span style={{ fontSize:11, color:'var(--text3)' }}>
                      {filtered.filter(r=>r.branchId===d.branch.id).length} حركة
                    </span>
                  </div>
                  <div style={{ display:'flex', gap:16, alignItems:'center' }}>
                    <span style={{ fontSize:12, color:'var(--green)', fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>
                      ▲ {fmtC(d.totalIn)}
                    </span>
                    <span style={{ fontSize:12, color:'var(--red)', fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>
                      ▼ {fmtC(d.totalOut)}
                    </span>
                    <span style={{
                      fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900,
                      color:d.net>=0?'var(--green)':'var(--red)',
                    }}>
                      = {fmtC(d.net)}
                    </span>
                  </div>
                </div>

                {/* وسائل الدفع */}
                {(() => {
                  const activeMethods = selMethod === 'ALL' ? METHODS : [selMethod];
                  return (
                    <div style={{ display:'grid', gridTemplateColumns:`repeat(${activeMethods.length},1fr)`, gap:10 }}>
                      {activeMethods.map(m => {
                        const cfg = METHOD_CFG[m];
                        const mv  = d.byMethod[m] || { in:0, out:0, net:0, count:0 };
                        return (
                          <div key={m} style={{
                            borderRadius:10, padding:'12px 14px',
                            background:cfg.bg, border:`1.5px solid ${cfg.border}`,
                          }}>
                            <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:10 }}>
                              <span style={{ fontSize:16 }}>{cfg.icon}</span>
                              <span style={{ fontSize:12, fontWeight:800, color:cfg.color }}>{m}</span>
                              <span style={{ fontSize:10, color:'var(--text3)', marginRight:'auto' }}>
                                {mv.count} حركة
                              </span>
                            </div>
                            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6 }}>
                              {[['وارد',mv.in,'var(--green)'],['صادر',mv.out,'var(--red)'],['رصيد',mv.net,mv.net>=0?'var(--green)':'var(--red)']].map(([l,v,c]) => (
                                <div key={l} style={{
                                  background:'var(--surface)', borderRadius:7, padding:'7px 5px',
                                  textAlign:'center', border:'1px solid var(--border)',
                                }}>
                                  <div style={{ fontSize:9, color:'var(--text3)', fontWeight:700, marginBottom:2 }}>{l}</div>
                                  <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:800, color:c }}>
                                    {fmtC(v)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ))
          )}

          {/* Grand Total */}
          {summaryData.length > 1 && (
            <div style={{
              background:'var(--surface2)', border:'2px solid var(--border)',
              borderRadius:12, padding:'14px 18px',
              display:'flex', justifyContent:'space-between', alignItems:'center',
            }}>
              <span style={{ fontSize:13, fontWeight:800, color:'var(--text2)' }}>
                💰 الإجمالي الكلي ({summaryData.length} فرع)
              </span>
              <div style={{ display:'flex', gap:20, alignItems:'center' }}>
                <span style={{ fontSize:13, color:'var(--green)', fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                  ▲ {fmtC(totals.totalIn)}
                </span>
                <span style={{ fontSize:13, color:'var(--red)', fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                  ▼ {fmtC(totals.totalOut)}
                </span>
                <span style={{
                  fontFamily:"'Cairo',sans-serif", fontSize:18, fontWeight:900,
                  color:totals.net>=0?'var(--green)':'var(--red)',
                }}>
                  = {fmtC(totals.net)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── عرض مفصّل ───────────────────────────────────────────────── */}
      {viewMode === 'detailed' && (
        <div className="card">
          {filtered.length === 0 ? <EmptyState /> : (
            <div className="table-wrap">
              <table style={{ minWidth:900 }}>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>الفرع</th>
                    <th style={{ textAlign:'center' }}>النوع</th>
                    <th>الفئة</th>
                    <th>البيان</th>
                    <th style={{ textAlign:'center' }}>وسيلة الدفع</th>
                    <th style={{ textAlign:'center' }}>المبلغ</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r,i) => {
                    const br  = branches.find(b=>b.id===r.branchId);
                    const cfg = METHOD_CFG[r.method] || METHOD_CFG['نقدي'];
                    return (
                      <tr key={r.id+i} style={{
                        background: r.dir==='in'
                          ? 'rgba(31,212,160,0.02)'
                          : 'rgba(240,82,82,0.02)',
                      }}>
                        <td className="td-mono">{r.date}</td>
                        <td>
                          <span className="badge badge-branch">{br?.name||r.branchId}</span>
                        </td>
                        <td style={{ textAlign:'center' }}>
                          <span style={{
                            display:'inline-flex', alignItems:'center', gap:4,
                            padding:'3px 10px', borderRadius:12, fontSize:11, fontWeight:800,
                            background: r.dir==='in'?'rgba(31,212,160,0.10)':'rgba(240,82,82,0.10)',
                            color:      r.dir==='in'?'var(--green)':'var(--red)',
                          }}>
                            {r.dir==='in'?'▲ وارد':'▼ صادر'}
                          </span>
                        </td>
                        <td style={{ fontSize:11, color:'var(--text3)' }}>{r.cat}</td>
                        <td className="td-main" style={{ maxWidth:200 }}>{r.desc}</td>
                        <td style={{ textAlign:'center' }}>
                          <span style={{ color:cfg.color, fontWeight:700, fontSize:12 }}>
                            {cfg.icon} {r.method}
                          </span>
                        </td>
                        <td style={{ textAlign:'center' }}>
                          <span style={{
                            fontFamily:"'Cairo',sans-serif", fontWeight:900,
                            color: r.dir==='in'?'var(--green)':'var(--red)',
                          }}>
                            {fmtC(r.amount)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="totals-row">
                    <td colSpan={5} className="td-main">
                      الإجمالي ({filtered.length} حركة)
                    </td>
                    <td style={{ textAlign:'center' }}>
                      <span style={{ color:'var(--green)', fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                        ▲ {fmtC(totals.totalIn)}
                      </span>
                      <span style={{ color:'var(--text3)', margin:'0 6px' }}>|</span>
                      <span style={{ color:'var(--red)', fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                        ▼ {fmtC(totals.totalOut)}
                      </span>
                    </td>
                    <td style={{ textAlign:'center' }}>
                      <span style={{
                        fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14,
                        color:totals.net>=0?'var(--green)':'var(--red)',
                      }}>
                        {fmtC(totals.net)}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────
function KPICard({ label, value, color, accent }) {
  return (
    <div style={{
      background:'var(--surface2)', borderRadius:10, padding:'12px 14px',
      textAlign:'center', border:'1px solid var(--border)',
      borderTop:`3px solid ${accent}`,
    }}>
      <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4, textTransform:'uppercase' }}>
        {label}
      </div>
      <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900, color }}>
        {typeof value === 'number' ? value : value}
      </div>
    </div>
  );
}

function FilterTag({ color, bg, label }) {
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:4,
      padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700,
      background:bg, color,
    }}>
      {label}
    </span>
  );
}

function EmptyState() {
  return (
    <div style={{ textAlign:'center', padding:'52px 0', color:'var(--text3)' }}>
      <div style={{ fontSize:44, marginBottom:12 }}>📊</div>
      <div style={{ fontSize:14, fontWeight:700, color:'var(--text2)' }}>لا توجد حركات</div>
      <div style={{ fontSize:12, marginTop:4 }}>جرّب تغيير الفلاتر أو توسيع نطاق التاريخ</div>
    </div>
  );
}

function selectStyle() {
  return {
    padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
    borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
    outline:'none', direction:'rtl', minWidth:150,
  };
}

function inputStyle() {
  return {
    padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
    borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
    outline:'none', direction:'rtl',
  };
}
