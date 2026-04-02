// src/modules/sales/SalesLogPDF.jsx
// ══════════════════════════════════════════════════════════════════════════
//  SalesLogPDF — يفتح نافذة HTML منفصلة للطباعة
//  الحل الصحيح: window.open() + HTML كامل
//  window.print() على نفس الصفحة لا يعمل لأن React في #root وليس في body
// ══════════════════════════════════════════════════════════════════════════

import { useMemo, useEffect } from 'react';
import { useModal } from '../../components/GlobalModal';

const fc = n => (isFinite(+n) ? +n : 0).toLocaleString('ar-EG', { minimumFractionDigits:2 }) + ' ج.م';

function formatDateAr(isoDate) {
  if (!isoDate) return '—';
  try { return new Date(isoDate).toLocaleDateString('ar-EG', { weekday:'long', year:'numeric', month:'long', day:'numeric' }); }
  catch { return isoDate; }
}

function buildHTML({ group, rows, grandTotal, totalQty }) {
  const printedAt = new Date().toLocaleString('ar-EG');
  const tableRows = rows.map((row, idx) => `
    <tr style="background:${idx%2===0?'#fff':'#f9f9f9'}">
      <td style="padding:8px 10px;color:#888;font-size:11px">${row.no}</td>
      <td style="padding:8px 10px;font-weight:700">${row.name}</td>
      <td style="padding:8px 10px;color:#555;font-size:11px">${row.category}</td>
      <td style="padding:8px 10px;color:#555">${row.saleType}</td>
      <td style="padding:8px 10px;font-weight:800;text-align:center">${row.qty}</td>
      <td style="padding:8px 10px;font-family:'Cairo',sans-serif;color:#555">${fc(row.unitPrice)}</td>
      <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:900;color:#1a7a4a">${fc(row.total)}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير المبيعات المرحّلة — Costify POS</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#fff;color:#111;padding:28px 32px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;border-bottom:2px solid #111;margin-bottom:22px}
.logo{font-size:26px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.title{font-size:18px;font-weight:900;margin:4px 0}
.stamp{background:#111;color:#fff;padding:6px 16px;border-radius:6px;font-size:12px;font-weight:700}
.meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:22px;padding:14px;background:#f8f8f8;border-radius:8px;border:1px solid #eee}
.ml{font-size:10px;color:#888;font-weight:700;margin-bottom:3px}
.mv{font-size:14px;font-weight:800}
.sums{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:22px}
.sb{padding:12px 14px;border-radius:8px;text-align:center}
table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:20px}
th{background:#111;color:#fff;padding:9px 10px;text-align:right;font-weight:700;font-size:11px}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#111;color:#fff}
.footer{border-top:1px solid #e0e0e0;padding-top:12px;display:flex;justify-content:space-between;font-size:10px;color:#999}
.pbtn{text-align:center;padding:20px 0;border-top:1px solid #e0e0e0;margin-top:16px}
.btn{padding:10px 32px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:12mm 15mm;size:A4}}
</style></head><body>
<div class="hdr">
  <div><div class="logo">Costify POS</div><div class="title">📊 تقرير المبيعات المرحّلة</div><div style="font-size:11px;color:#666">Costify POS</div></div>
  <div style="text-align:left"><div class="stamp">مكتمل ✅</div><div style="font-size:10px;color:#999;margin-top:6px;text-align:right">طُبع: ${printedAt}</div></div>
</div>
<div class="meta">
  <div><div class="ml">تاريخ الترحيل</div><div class="mv">${formatDateAr(group.date)}</div></div>
  <div><div class="ml">الفرع</div><div class="mv">${group.branchName || '—'}</div></div>
  <div><div class="ml">عدد الأصناف</div><div class="mv">${rows.length} صنف</div></div>
</div>
<div class="sums">
  <div class="sb" style="background:#111;border:1px solid #111"><div style="font-size:10px;color:#aaa;margin-bottom:4px">إجمالي الإيراد</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif;color:#4ade80">${fc(grandTotal)}</div></div>
  <div class="sb" style="background:#f4f4f4;border:1px solid #e0e0e0"><div style="font-size:10px;color:#888;margin-bottom:4px">إجمالي الكمية</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif">${totalQty} وحدة</div></div>
  <div class="sb" style="background:#f4f4f4;border:1px solid #e0e0e0"><div style="font-size:10px;color:#888;margin-bottom:4px">عدد الأصناف</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif">${rows.length} صنف</div></div>
</div>
<table>
  <thead><tr><th>#</th><th>اسم الصنف</th><th>التصنيف</th><th>النوع</th><th style="text-align:center">الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
  <tbody>${tableRows}</tbody>
  <tfoot><tr>
    <td colspan="3" style="padding:11px 10px;font-weight:800;font-size:13px">الإجمالي الكلي</td>
    <td></td>
    <td style="padding:11px 10px;font-weight:900;text-align:center;font-size:14px">${totalQty}</td>
    <td></td>
    <td style="padding:11px 10px;font-family:'Cairo',sans-serif;font-weight:900;font-size:15px">${fc(grandTotal)}</td>
  </tr></tfoot>
</table>
<div class="footer"><span>Costify POS — تقرير المبيعات المرحّلة</span><span>${group.date || ''} | ${group.branchName || ''}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
}

export default function SalesLogPDF({ group, recipes = [], onClose }) {
  const modal = useModal();
  if (!group) return null;

  const rows = useMemo(() => {
    return (group.entries || [])
      .filter(e => e.qty > 0)
      .map((e, i) => {
        const recipe = recipes.find(r => r.id === e.recipeId);
        return {
          no:        i + 1,
          name:      recipe?.name || e.itemName || e.recipeId,
          category:  recipe?.category || '—',
          qty:       e.qty,
          unitPrice: e.unitPrice || recipe?.sellingPrice || 0,
          total:     e.total || e.qty * (e.unitPrice || recipe?.sellingPrice || 0),
          saleType:  e.saleType || 'صالة',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [group.entries, recipes]);

  const grandTotal = rows.reduce((s, r) => s + r.total, 0);
  const totalQty   = rows.reduce((s, r) => s + r.qty,   0);

  useEffect(() => {
    const html = buildHTML({ group, rows, grandTotal, totalQty });
    const w = window.open('', '_blank', 'width=900,height=700,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html);
    w.document.close();
    onClose?.();
  }, []); // eslint-disable-line

  return null;
}
