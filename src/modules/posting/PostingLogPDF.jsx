// src/modules/posting/PostingLogPDF.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PostingLogPDF — يفتح نافذة HTML منفصلة للطباعة
//  الحل الصحيح: window.open() + HTML كامل
// ══════════════════════════════════════════════════════════════════════════

import { useEffect } from 'react';
import { useModal } from '../../components/GlobalModal';
import { POSTING_TYPES, formatDateFull } from './postingHelpers';

const fc = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
const fcs = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:0})+' ج.م';

function buildWasteRows(entries) {
  return entries.map((e,i) => `
    <tr style="background:${i%2===0?'#fff':'#f9f9f9'}">
      <td style="padding:7px 10px;color:#888;font-size:11px">${i+1}</td>
      <td style="padding:7px 10px;font-weight:700">${e.itemName}</td>
      <td style="padding:7px 10px;color:#555;font-size:11px">${e.category}</td>
      <td style="padding:7px 10px;font-weight:800;text-align:center;color:#dc2626">${e.qty}</td>
      <td style="padding:7px 10px">${e.reason}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;color:#888;font-size:11px">${e.date}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;font-weight:700;color:#dc2626">${fc(e.value)}</td>
    </tr>`).join('');
}

function buildAdjRows(entries) {
  return entries.map((e,i) => {
    const isIn = e.direction==='in';
    return `
    <tr style="background:${i%2===0?'#fff':'#f9f9f9'}">
      <td style="padding:7px 10px;color:#888;font-size:11px">${i+1}</td>
      <td style="padding:7px 10px;font-weight:700">${e.itemName}</td>
      <td style="padding:7px 10px;color:#555;font-size:11px">${e.category}</td>
      <td style="padding:7px 10px;font-weight:700;color:${isIn?'#16a34a':'#dc2626'}">${isIn?'▲ إضافة':'▼ خصم'}</td>
      <td style="padding:7px 10px;font-weight:900;font-family:'Cairo',sans-serif;color:${isIn?'#16a34a':'#dc2626'}">${isIn?'+':'-'}${e.qty}</td>
      <td style="padding:7px 10px">${e.reason}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;font-weight:700;color:#1e3a8a">${fc(e.value)}</td>
    </tr>`;
  }).join('');
}

function buildTransferRows(entries) {
  return entries.map((e,i) => `
    <tr style="background:${i%2===0?'#fff':'#f9f9f9'}">
      <td style="padding:7px 10px;color:#888;font-size:11px">${i+1}</td>
      <td style="padding:7px 10px;font-weight:700">${e.itemName}</td>
      <td style="padding:7px 10px;color:#555;font-size:11px">${e.category}</td>
      <td style="padding:7px 10px;color:#dc2626;font-weight:700">${e.fromBranchName||e.fromBranch||'—'}</td>
      <td style="padding:7px 10px;color:#16a34a;font-weight:700">${e.toBranchName||e.toBranch||'—'}</td>
      <td style="padding:7px 10px;font-weight:900;text-align:center;color:#7c3aed">${e.qty}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;font-weight:700;color:#7c3aed">${fc(e.value)}</td>
    </tr>`).join('');
}

function buildHTML(group) {
  const typeCfg    = POSTING_TYPES[group.type] || POSTING_TYPES.waste;
  const entries    = group.entries || [];
  const totalValue = entries.reduce((s,e)=>s+(e.value||0),0);
  const totalQty   = entries.reduce((s,e)=>s+(e.qty||0),0);
  const printedAt  = new Date().toLocaleString('ar-EG');
  const isWaste    = group.type==='waste';
  const isTransfer = group.type==='transfer';

  const tableHead = isWaste
    ? '<th>#</th><th>الصنف</th><th>التصنيف</th><th style="text-align:center">الكمية</th><th>سبب الهدر</th><th>التاريخ</th><th>القيمة</th>'
    : isTransfer
    ? '<th>#</th><th>الصنف</th><th>التصنيف</th><th>من فرع</th><th>إلى فرع</th><th style="text-align:center">الكمية</th><th>القيمة</th>'
    : '<th>#</th><th>الصنف</th><th>التصنيف</th><th>الاتجاه</th><th style="text-align:center">الكمية</th><th>سبب التسوية</th><th>القيمة</th>';

  const tableBody = isWaste ? buildWasteRows(entries)
    : isTransfer ? buildTransferRows(entries)
    : buildAdjRows(entries);

  const inCount  = !isWaste ? entries.filter(e=>e.direction==='in').length : 0;
  const outCount = !isWaste ? entries.filter(e=>e.direction==='out').length : 0;
  const totalLabel = isWaste ? `الإجمالي (${entries.length} بند)`
    : isTransfer ? `الإجمالي (${entries.length} بند)`
    : `الإجمالي (${entries.length} بند · ${inCount} إضافة · ${outCount} خصم)`;

  const fromToInfo = isTransfer
    ? `<div><div class="ml">من فرع</div><div class="mv" style="color:#dc2626">${group.fromBranchName||group.branchName||'—'}</div></div>
       <div><div class="ml">إلى فرع</div><div class="mv" style="color:#16a34a">${group.toBranchName||'—'}</div></div>`
    : `<div><div class="ml">الفرع</div><div class="mv">${group.branchName||'—'}</div></div>`;

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير ${typeCfg.labelFull} — Costify POS</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#fff;color:#111;padding:28px 32px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;border-bottom:2px solid #111;margin-bottom:20px}
.logo{font-size:26px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.title{font-size:18px;font-weight:900;margin:4px 0}
.stamp{padding:6px 16px;border-radius:6px;font-size:12px;font-weight:700;color:#fff;background:${typeCfg.color}}
.meta{display:grid;grid-template-columns:${isTransfer?'1fr 1fr 1fr 1fr':'1fr 1fr 1fr'};gap:14px;margin-bottom:20px;padding:14px;background:#f8f8f8;border-radius:8px;border:1px solid #eee}
.ml{font-size:10px;color:#888;font-weight:700;margin-bottom:3px}
.mv{font-size:13px;font-weight:800}
.kpis{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:20px}
.kc{padding:12px 14px;border-radius:8px;text-align:center}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:20px}
th{background:#111;color:#fff;padding:8px 10px;text-align:right;font-weight:700}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#111;color:#fff}
.footer{border-top:1px solid #e0e0e0;padding-top:12px;display:flex;justify-content:space-between;font-size:10px;color:#999}
.pbtn{text-align:center;padding:20px 0;border-top:1px solid #e0e0e0;margin-top:16px}
.btn{padding:10px 32px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:12mm 15mm;size:A4}}
</style></head><body>
<div class="hdr">
  <div><div class="logo">Costify POS</div><div class="title">${typeCfg.icon} تقرير ${typeCfg.labelFull}</div><div style="font-size:11px;color:#666">Costify POS — Control Your Costs. Grow Your Profit.</div></div>
  <div style="text-align:left"><div class="stamp">${typeCfg.icon} ${typeCfg.label}</div><div style="font-size:10px;color:#999;margin-top:6px;text-align:right">طُبع: ${printedAt}</div></div>
</div>
<div class="meta">
  <div><div class="ml">التاريخ</div><div class="mv">${formatDateFull(group.date)}</div></div>
  ${fromToInfo}
  <div><div class="ml">عدد البنود</div><div class="mv">${entries.length} بند</div></div>
</div>
<div class="kpis">
  <div class="kc" style="background:#111;border:1px solid #111"><div style="font-size:10px;color:#aaa;margin-bottom:4px">إجمالي القيمة</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif;color:${typeCfg.color==='#E24B4A'?'#fca5a5':'#93c5fd'}">${fc(totalValue)}</div></div>
  <div class="kc" style="background:#f4f4f4;border:1px solid #e0e0e0"><div style="font-size:10px;color:#888;margin-bottom:4px">إجمالي الكمية</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif">${totalQty} وحدة</div></div>
  <div class="kc" style="background:#f4f4f4;border:1px solid #e0e0e0"><div style="font-size:10px;color:#888;margin-bottom:4px">عدد البنود</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif">${entries.length} بند</div></div>
</div>
<table>
  <thead><tr>${tableHead}</tr></thead>
  <tbody>${tableBody}</tbody>
  <tfoot><tr>
    <td colspan="${isTransfer?5:4}" style="padding:10px;font-weight:800;font-size:12px">${totalLabel}</td>
    <td style="padding:10px;font-weight:900;text-align:center;font-size:13px">${totalQty}</td>
    <td style="padding:10px;font-family:'Cairo',sans-serif;font-weight:900;font-size:14px">${fc(totalValue)}</td>
  </tr></tfoot>
</table>
<div class="footer"><span>Costify POS — تقرير ${typeCfg.labelFull}</span><span>${group.date||''} | ${group.branchName||''}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
}

export default function PostingLogPDF({ group, onClose }) {
  const modal = useModal();
  if (!group) return null;

  useEffect(() => {
    const html = buildHTML(group);
    const w = window.open('', '_blank', 'width=900,height=700,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html);
    w.document.close();
    onClose?.();
  }, []); // eslint-disable-line

  return null;
}
