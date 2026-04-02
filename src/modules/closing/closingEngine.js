// src/modules/closing/closingEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  Period Closing Engine — Pure Functions — Zero React dependency
// ══════════════════════════════════════════════════════════════════════════

const safeN = v => isFinite(+v) ? +v : 0;
const asArr = v => Array.isArray(v) ? v : [];

// ── Date helpers ──────────────────────────────────────────────────────────
export const MONTH_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

export const ymToLabel = (ym) => {
  if (!ym) return '—';
  const [y,m] = ym.split('-');
  return `${MONTH_AR[+m-1]} ${y}`;
};

export const nextYM = (ym) => {
  const [y,m] = ym.split('-').map(Number);
  return m===12 ? `${y+1}-01` : `${y}-${String(m+1).padStart(2,'0')}`;
};

export const ymToDateRange = (ym) => {
  const [y,m] = ym.split('-').map(Number);
  const last  = new Date(y, m, 0).getDate();
  return { from:`${ym}-01`, to:`${ym}-${String(last).padStart(2,'0')}` };
};

export const todayYM = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
};

// ── Status resolvers — يفهم كل أشكال الـ status في النظام ────────────────
function isSalePosted(s) {
  // المبيعات: posted:true = مرحّل (أي شكل)
  if (s?.status === 'final_posted' || s?.status === 'temp_posted') return true;
  if (s?.posted === true && s?.status !== 'draft') return true;
  return false;
}

function getWasteStatus(w) {
  if (w?.status) return w.status;
  return w?.transferred ? 'final_posted' : 'draft';
}

function getTransferStatus(t) {
  if (t?.status === 'final_posted') return 'final_posted';
  if (t?.status === 'temp_posted')  return 'temp_posted';
  if (t?.confirmed || t?.transferred) return 'final_posted';
  return 'draft';
}

// ══════════════════════════════════════════════════════════════════════════
//  validatePreClose — الدالة الرئيسية للتحقق قبل الإغلاق
//  @param branchId   — الفرع
//  @param periodYM   — 'YYYY-MM'
//  @param sales      — من useOperationsStore
//  @param waste      — من useOperationsStore
//  @param transfers  — من useOperationsStore
//  @param inbound    — من useWarehouseStore (الاستلامات)
// ══════════════════════════════════════════════════════════════════════════
export function validatePreClose({ branchId, periodYM, sales, waste, transfers, inbound }) {
  const { from, to } = ymToDateRange(periodYM);
  const blockers = [];

  // helper: هل الحركة تخص هذا الفرع في هذه الفترة؟
  const inScope = (item) =>
    item?.branchId === branchId &&
    (item?.date || '') >= from &&
    (item?.date || '') <= to;

  const inScopeTransfer = (t) =>
    (t?.fromBranch === branchId || t?.toBranch === branchId) &&
    (t?.date || '') >= from && (t?.date || '') <= to;

  // ── 1. مبيعات غير مرحّلة ─────────────────────────────────────────────
  const unpostedSales = asArr(sales).filter(s =>
    inScope(s) && !isSalePosted(s) && safeN(s?.qty) > 0
  );
  if (unpostedSales.length > 0) {
    blockers.push({
      type:'sales', icon:'📊', severity:'error',
      label:'مبيعات غير مرحّلة',
      count: unpostedSales.length,
      message:`يوجد ${unpostedSales.length} صنف مبيعات لم يُرحَّل — اذهب لشاشة المبيعات وارحّل أولاً`,
    });
  }

  // ── 2. هدر غير مرحّل نهائياً ─────────────────────────────────────────
  const unpostedWaste = asArr(waste).filter(w => {
    if (!inScope(w)) return false;
    const st = getWasteStatus(w);
    return st === 'draft' || st === 'temp_posted';
  });
  if (unpostedWaste.length > 0) {
    const drafts = unpostedWaste.filter(w => getWasteStatus(w)==='draft').length;
    const temps  = unpostedWaste.filter(w => getWasteStatus(w)==='temp_posted').length;
    blockers.push({
      type:'waste', icon:'🗑️', severity:'error',
      label:'هدر غير مرحّل نهائياً',
      count: unpostedWaste.length,
      message:`${drafts} مسودة + ${temps} مؤقت — يجب الترحيل النهائي من شاشة الهدر`,
    });
  }

  // ── 3. تحويلات غير مرحّلة نهائياً ───────────────────────────────────
  const unpostedTransfers = asArr(transfers).filter(t =>
    inScopeTransfer(t) && getTransferStatus(t) !== 'final_posted'
  );
  if (unpostedTransfers.length > 0) {
    blockers.push({
      type:'transfers', icon:'↔️', severity:'error',
      label:'تحويلات غير مرحّلة نهائياً',
      count: unpostedTransfers.length,
      message:`يوجد ${unpostedTransfers.length} تحويل معلّق — يجب الترحيل النهائي من شاشة التحويلات`,
    });
  }

  // ── 4. استلامات بدون تكلفة (تحذير فقط — لا يمنع الإغلاق) ────────────
  const zeroCostInbound = asArr(inbound).filter(p =>
    inScope(p) && !(safeN(p?.unitCost)>0) && !(safeN(p?.cost)>0)
  );
  if (zeroCostInbound.length > 0) {
    blockers.push({
      type:'inbound', icon:'🛒', severity:'warning',
      label:'استلامات بدون تكلفة',
      count: zeroCostInbound.length,
      message:`${zeroCostInbound.length} استلام تكلفته صفر — ستؤثر على دقة COGS`,
    });
  }

  const hasErrors   = blockers.some(b => b.severity === 'error');
  const hasWarnings = blockers.some(b => b.severity === 'warning');

  return {
    valid:       !hasErrors,
    canOverride: !hasErrors,
    blockers,
    hasErrors,
    hasWarnings,
    summary: {
      salesOk:     unpostedSales.length     === 0,
      wasteOk:     unpostedWaste.length     === 0,
      transfersOk: unpostedTransfers.length === 0,
      inboundOk:   zeroCostInbound.length   === 0,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  buildPeriodSnapshot — يبني الـ archive الكامل للفترة
// ══════════════════════════════════════════════════════════════════════════
export function buildPeriodSnapshot({ branchId, branchName, periodYM, items, closingRows, calcReportRows, closedBy }) {
  const { from, to } = ymToDateRange(periodYM);
  const totalOpenVal  = closingRows.reduce((s,r)=>s+safeN(r.openValue), 0);
  const totalCloseVal = closingRows.reduce((s,r)=>s+safeN(r.closeValue),0);

  const allRows    = asArr(calcReportRows);
  const shortItems = allRows.filter(r=>r?.status==='قصور').map(r=>({
    itemId:r.id||r.itemId, itemName:r.name||r.itemName||'—', category:r.category||'—',
    varianceQty:safeN(r.varianceQty), varianceVal:safeN(r.varianceVal), unitCost:safeN(r.unitCost),
  }));
  const overItems  = allRows.filter(r=>r?.status==='زيادة').map(r=>({
    itemId:r.id||r.itemId, itemName:r.name||r.itemName||'—', category:r.category||'—',
    varianceQty:safeN(r.varianceQty), varianceVal:safeN(r.varianceVal), unitCost:safeN(r.unitCost),
  }));

  const totalShortVal = shortItems.reduce((s,r)=>s+Math.abs(safeN(r.varianceVal)),0);
  const totalOverVal  = overItems.reduce((s,r) =>s+safeN(r.varianceVal),0);

  const calcSnapshot = allRows.map(r=>({
    itemId:r.id||r.itemId, itemName:r.name||r.itemName||'—', category:r.category||'—',
    openQty:safeN(r.openQty), purchQty:safeN(r.purchQty),
    transInQty:safeN(r.transInQty), transOutQty:safeN(r.transOutQty),
    theoConsumption:safeN(r.theoConsumption), wasteQty:safeN(r.wasteQty),
    expectedEnding:safeN(r.expectedEnding), actualEnding:safeN(r.actualEnding),
    varianceQty:safeN(r.varianceQty), varianceVal:safeN(r.varianceVal),
    unitCost:safeN(r.unitCost), status:r.status||'—',
  }));

  return {
    id:           `CLOSE-${branchId}-${periodYM}-${Date.now()}`,
    branchId, branchName,
    periodYM, periodLabel:ymToLabel(periodYM),
    periodFrom:from, periodTo:to,
    closedAt:new Date().toISOString(), closedBy,
    status:'closed',
    rows:closingRows, totalOpenVal, totalCloseVal,
    shortItems, overItems, totalShortVal, totalOverVal,
    totalShortCount:shortItems.length, totalOverCount:overItems.length,
    calcSnapshot,
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  generateClosingPDF
// ══════════════════════════════════════════════════════════════════════════
export function generateClosingPDF(snapshot) {
  const fc  = n => safeN(n).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
  const fn  = n => safeN(n).toLocaleString('ar-EG',{minimumFractionDigits:0});

  const shortRows = snapshot.shortItems.map((r,i)=>`
    <tr style="background:${i%2===0?'#fff':'#fafafa'}">
      <td style="padding:7px 10px">${r.itemName}</td>
      <td style="padding:7px 10px;text-align:center;color:#dc2626;font-weight:800">${fn(Math.abs(r.varianceQty))}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;color:#dc2626">${fc(Math.abs(r.varianceVal))}</td>
    </tr>`).join('');

  const overRows = snapshot.overItems.map((r,i)=>`
    <tr style="background:${i%2===0?'#fff':'#fafafa'}">
      <td style="padding:7px 10px">${r.itemName}</td>
      <td style="padding:7px 10px;text-align:center;color:#16a34a;font-weight:800">${fn(r.varianceQty)}</td>
      <td style="padding:7px 10px;font-family:'Cairo',sans-serif;color:#16a34a">${fc(r.varianceVal)}</td>
    </tr>`).join('');

  const detailRows = snapshot.calcSnapshot.map((r,i)=>`
    <tr style="background:${i%2===0?'#fff':'#f9f9f9'}">
      <td style="padding:5px 8px;font-size:10px">${r.itemName}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.openQty)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.purchQty)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.theoConsumption)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.wasteQty)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.expectedEnding)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.actualEnding)}</td>
      <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-weight:800;color:${r.status==='قصور'?'#dc2626':r.status==='زيادة'?'#16a34a':'#555'}">${fn(r.varianceQty)}</td>
      <td style="padding:5px 8px;text-align:center;font-size:10px;font-weight:700;color:${r.status==='قصور'?'#dc2626':r.status==='زيادة'?'#16a34a':'#555'}">${r.status}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>إغلاق ${snapshot.periodLabel} — ${snapshot.branchName}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#fff;color:#111;padding:22px 26px;font-size:12px}
.hdr{display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:3px solid #1e3a8a;margin-bottom:16px}
.logo{font-size:22px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.stamp{background:#111;color:#fff;padding:4px 12px;border-radius:5px;font-size:11px;font-weight:700}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:16px}
.kpi{border:1.5px solid #e5e7eb;border-radius:8px;padding:10px;text-align:center}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:3px}
.kv{font-size:13px;font-weight:900;font-family:'Cairo',sans-serif}
.sec{font-size:12px;font-weight:800;padding:7px 11px;background:#f8f8f8;border-right:4px solid;border-radius:3px;margin:14px 0 7px;display:flex;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px}
th{background:#1e3a8a;color:#fff;padding:7px 8px;text-align:right;font-weight:700;font-size:10px}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#1e3a8a;color:#fff}
.footer{border-top:1px solid #e0e0e0;padding-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:12px}
.pbtn{text-align:center;padding:16px 0}
.btn{padding:9px 26px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:8mm 10mm;size:A4 landscape}}
</style></head><body>

<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div style="font-size:16px;font-weight:900;margin:3px 0">🔒 إغلاق فترة — ${snapshot.periodLabel}</div>
    <div style="font-size:11px;color:#666">${snapshot.branchName} | ${snapshot.periodFrom} → ${snapshot.periodTo} | بواسطة: ${snapshot.closedBy}</div>
  </div>
  <div style="text-align:left">
    <div class="stamp">🔒 مغلقة نهائياً</div>
    <div style="font-size:10px;color:#999;margin-top:4px">${new Date(snapshot.closedAt).toLocaleString('ar-EG')}</div>
  </div>
</div>

<div class="kpis">
  <div class="kpi" style="border-top:3px solid #16a34a"><div class="kl">رصيد أول المدة</div><div class="kv" style="color:#16a34a">${fc(snapshot.totalOpenVal)}</div></div>
  <div class="kpi" style="border-top:3px solid #2563eb"><div class="kl">رصيد آخر المدة</div><div class="kv" style="color:#2563eb">${fc(snapshot.totalCloseVal)}</div></div>
  <div class="kpi" style="border-top:3px solid #dc2626"><div class="kl">إجمالي القصور</div><div class="kv" style="color:#dc2626">${fc(snapshot.totalShortVal)}</div></div>
  <div class="kpi" style="border-top:3px solid #16a34a"><div class="kl">إجمالي الزيادة</div><div class="kv" style="color:#16a34a">${fc(snapshot.totalOverVal)}</div></div>
  <div class="kpi" style="border-top:3px solid #6b7280"><div class="kl">الأصناف</div><div class="kv">${snapshot.calcSnapshot.length}</div></div>
</div>

${snapshot.shortItems.length>0?`
<div class="sec" style="border-color:#dc2626"><span>🔴 القصور (${snapshot.shortItems.length} صنف)</span><span style="font-family:'Cairo',sans-serif;color:#dc2626">${fc(snapshot.totalShortVal)}</span></div>
<table><thead><tr><th>الصنف</th><th style="text-align:center">الكمية</th><th>القيمة</th></tr></thead>
<tbody>${shortRows}</tbody>
<tfoot><tr><td style="padding:7px 9px;font-weight:800">الإجمالي</td><td></td><td style="padding:7px 9px;font-family:'Cairo',sans-serif;font-weight:900">${fc(snapshot.totalShortVal)}</td></tr></tfoot>
</table>`:''}

${snapshot.overItems.length>0?`
<div class="sec" style="border-color:#16a34a"><span>🟢 الزيادة (${snapshot.overItems.length} صنف)</span><span style="font-family:'Cairo',sans-serif;color:#16a34a">${fc(snapshot.totalOverVal)}</span></div>
<table><thead><tr><th>الصنف</th><th style="text-align:center">الكمية</th><th>القيمة</th></tr></thead>
<tbody>${overRows}</tbody></table>`:''}

<div class="sec" style="border-color:#1e3a8a"><span>📋 تفاصيل جميع الأصناف</span></div>
<table><thead><tr>
  <th>الصنف</th><th style="text-align:center">أول المدة</th><th style="text-align:center">مشتريات</th>
  <th style="text-align:center">استهلاك متوقع</th><th style="text-align:center">هدر</th>
  <th style="text-align:center">ختامي متوقع</th><th style="text-align:center">ختامي فعلي</th>
  <th style="text-align:center">الفرق</th><th style="text-align:center">الحالة</th>
</tr></thead>
<tbody>${detailRows}</tbody></table>

<div class="footer"><span>Costify POS — إغلاق الفترات</span><span>${snapshot.periodLabel} | ${snapshot.branchName}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
}
