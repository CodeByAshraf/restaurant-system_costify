// src/modules/manufacturing/manufacturingEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  Manufacturing Engine — Costify POS  (REFACTORED)
//  Pure functions — zero React, zero Zustand, fully testable
//
//  ✅ مخزن واحد رئيسي (لا فروع)
//  ✅ حساب الرصيد من الحركات المرحّلة فقط
//  ✅ نفس منطق useCalcEngine بالضبط
// ══════════════════════════════════════════════════════════════════════════

const safeN = v => isFinite(+v) && +v >= 0 ? +v : 0;
const asArr = v => Array.isArray(v) ? v : [];

// ══════════════════════════════════════════════════════════════════════════
//  MAIN WAREHOUSE — المخزن الرئيسي الوحيد
//  النظام يعمل على مخزن واحد — لا فروع في التصنيع
// ══════════════════════════════════════════════════════════════════════════
export const MAIN_WAREHOUSE = "MAIN";

// ── helpers ──────────────────────────────────────────────────────────────
function getBalanceRows(branchData) {
  if (!branchData) return [];
  if (Array.isArray(branchData)) return branchData;
  if (Array.isArray(branchData.rows)) return branchData.rows;
  return [];
}

// ══════════════════════════════════════════════════════════════════════════
//  getAvailableQty — يحسب الرصيد المتاح لصنف
//
//  يعتمد على نفس منطق useCalcEngine بالضبط:
//    رصيد = أول المدة + مشتريات موردين + استلامات فروع
//            + تحويلات واردة − تحويلات صادرة
//            − مصروفيات (outbound) − هدر مرحّل
//
//  ⚠️  purchases = من useOperationsStore (مشتريات الموردين) — المصدر الرئيسي
//  ⚠️  inbound   = من useWarehouseStore  (استلامات الفروع)
//  ⚠️  لا فلترة بالفرع — كل المخزون في مخزن واحد
// ══════════════════════════════════════════════════════════════════════════
export function getAvailableQty(itemId, { balances, purchases, inbound, outbound, waste, transfers }) {
  let qty = 0;

  // 1. أول المدة — من كل الفروع (نجمع كلها لأنه مخزن واحد فعلياً)
  Object.values(balances || {}).forEach(bd => {
    const row = getBalanceRows(bd).find(r => r?.itemId === itemId);
    if (row) qty += safeN(row.openQty);
  });

  // 2. مشتريات الموردين (purchases من useOperationsStore)
  //    هذا هو المصدر الرئيسي للمخزون
  asArr(purchases)
    .filter(p => p?.itemId === itemId && !p.isDeleted)
    .forEach(p => { qty += safeN(p.qty); });

  // 3. استلامات الفروع (inbound من useWarehouseStore)
  asArr(inbound)
    .filter(i => i?.itemId === itemId && !i.isDeleted)
    .forEach(i => { qty += safeN(i.qty); });

  // 4. تحويلات واردة (فقط المرحّلة)
  asArr(transfers)
    .filter(t => t?.itemId === itemId &&
      (t.status === "final_posted" || t.status === "temp_posted" || t.confirmed || t.transferred))
    .forEach(t => { qty += safeN(t.qty); });

  // 5. تحويلات صادرة (فقط المرحّلة)
  asArr(transfers)
    .filter(t => t?.itemId === itemId &&
      (t.status === "final_posted" || t.status === "temp_posted" || t.confirmed || t.transferred) &&
      t.fromItem === itemId)
    .forEach(t => { qty -= safeN(t.qty); });

  // 6. مصروفيات (outbound — تشمل خصم تصنيعات سابقة)
  asArr(outbound)
    .filter(o => o?.itemId === itemId && !o.isDeleted)
    .forEach(o => { qty -= safeN(o.qty); });

  // 7. هدر مرحّل (temp أو final)
  asArr(waste)
    .filter(w => w?.itemId === itemId &&
      (w.status === "final_posted" || w.status === "temp_posted" || w.transferred))
    .forEach(w => { qty -= safeN(w.qty); });

  return Math.max(0, qty);
}

// ══════════════════════════════════════════════════════════════════════════
//  validateBatch — يتحقق من توفر المواد الخام
//  ✅ لا فرع — مخزن واحد فقط
//  ✅ رسائل خطأ واضحة: المطلوب | المتاح | العجز
// ══════════════════════════════════════════════════════════════════════════
export function validateBatch({ materials, items, inventoryState }) {
  const errors   = [];
  const warnings = [];
  const stockMap = {};

  asArr(materials).forEach(mat => {
    const required  = safeN(mat.qty);
    const item      = asArr(items).find(i => i.id === mat.itemId);
    const available = item ? getAvailableQty(mat.itemId, inventoryState) : 0;

    stockMap[mat.itemId] = { available, required, item, sufficient: available >= required };

    if (!item) {
      errors.push({ itemId: mat.itemId, msg: `الصنف "${mat.itemId}" غير موجود في دليل الأصناف` });
    } else if (required <= 0) {
      errors.push({ itemId: mat.itemId, msg: `الكمية المطلوبة من "${item.name}" يجب أن تكون أكبر من صفر` });
    } else if (available < required) {
      errors.push({
        itemId:    mat.itemId,
        itemName:  item.name,
        required,
        available,
        shortage:  required - available,
        msg:       `${item.name}: المطلوب ${required} ${item.uom||""} | المتاح ${available.toFixed(3)} ${item.uom||""} | العجز ${(required-available).toFixed(3)} ${item.uom||""}`,
      });
    } else if (available - required < required * 0.1) {
      warnings.push({
        itemId:   mat.itemId,
        itemName: item.name,
        msg:      `⚠️ بعد التصنيع سيتبقى مخزون منخفض من "${item.name}"`,
      });
    }
  });

  return { valid: errors.length === 0, errors, warnings, stockMap };
}

// ══════════════════════════════════════════════════════════════════════════
//  calcBatchCost — تكلفة الدفعة
// ══════════════════════════════════════════════════════════════════════════
export function calcBatchCost({ materials, items }) {
  let totalCost = 0;
  const breakdown = asArr(materials).map(mat => {
    const item     = asArr(items).find(i => i.id === mat.itemId);
    const unitCost = safeN(item?.cost || item?.unitCost || 0);
    const qty      = safeN(mat.qty);
    const lineCost = unitCost * qty;
    totalCost += lineCost;
    return { itemId:mat.itemId, itemName:item?.name||mat.itemId, uom:item?.uom||"", qty, unitCost, lineCost };
  });
  return { totalCost, breakdown };
}

export function calcOutputCost({ totalInputCost, actualQty, wasteQty = 0 }) {
  const qty = safeN(actualQty);
  const costPerUnit = qty > 0 ? totalInputCost / qty : 0;
  const wasteVal    = costPerUnit * safeN(wasteQty);
  return { costPerUnit, wasteVal, netCost: totalInputCost - wasteVal, totalInputCost };
}

// ══════════════════════════════════════════════════════════════════════════
//  calcWasteAnalysis — تحليل الهدر والانحراف
// ══════════════════════════════════════════════════════════════════════════
export function calcWasteAnalysis({ plannedOutput, actualOutput, totalInputCost }) {
  const planned  = safeN(plannedOutput);
  const actual   = safeN(actualOutput);
  const diff     = actual - planned;
  const wastePct = planned > 0 ? ((planned - actual) / planned) * 100 : 0;
  const wasteVal = totalInputCost > 0 && planned > 0
    ? (Math.abs(diff) / planned) * totalInputCost : 0;
  return {
    plannedOutput: planned, actualOutput: actual,
    variance: diff, variancePct: wastePct, wasteValue: wasteVal,
    isOver:  diff > 0,
    isUnder: diff < 0,
    isExact: Math.abs(diff) < 0.01,
    status:  Math.abs(diff) < 0.01 ? "مطابق" : diff > 0 ? "زيادة إنتاج" : "نقص إنتاج",
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  buildDeductionTransactions — خصم المواد الخام (ISSUE)
//  يُضاف لـ outbound — بدون branchId
// ══════════════════════════════════════════════════════════════════════════
export function buildDeductionTransactions({ batchId, materials, date, performedBy, items }) {
  return asArr(materials).map(mat => {
    const item = asArr(items).find(i => i.id === mat.itemId);
    return {
      id:          `OUT-${batchId}-${mat.itemId}-${Date.now()}`,
      batchId,
      itemId:      mat.itemId,
      itemName:    item?.name || mat.itemId,
      uom:         item?.uom  || "",
      unitCost:    safeN(item?.cost || 0),
      qty:         safeN(mat.qty),
      total:       safeN(mat.qty) * safeN(item?.cost || 0),
      warehouseId: MAIN_WAREHOUSE,
      date,
      type:        "manufacturing_issue",     // ISSUE = صرف من المخزن
      ref:         batchId,
      description: `صرف تصنيع — ${batchId}`,
      performedBy,
      createdAt:   new Date().toISOString(),
      isPosted:    true,
    };
  });
}

// ══════════════════════════════════════════════════════════════════════════
//  buildProductionInbound — إضافة المنتج النهائي (RECEIVE)
//  يُضاف لـ inbound — بدون branchId
// ══════════════════════════════════════════════════════════════════════════
export function buildProductionInbound({ batchId, outputItem, actualQty, unitCost, date, performedBy }) {
  return {
    id:          `IN-${batchId}-OUT-${Date.now()}`,
    batchId,
    itemId:      outputItem.itemId,
    itemName:    outputItem.itemName,
    uom:         outputItem.uom || "",
    unitCost:    safeN(unitCost),
    qty:         safeN(actualQty),
    total:       safeN(actualQty) * safeN(unitCost),
    warehouseId: MAIN_WAREHOUSE,
    date,
    type:        "manufacturing_receipt",     // RECEIVE = استلام في المخزن
    ref:         batchId,
    description: `إنتاج — ${batchId} — ${outputItem.itemName}`,
    performedBy,
    createdAt:   new Date().toISOString(),
    isPosted:    true,
    fromProduction: true,
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  buildBatchReport — تقرير الدفعة
// ══════════════════════════════════════════════════════════════════════════
export function buildBatchReport(batch, { items }) {
  if (!batch) return null;
  const costing      = calcBatchCost({ materials: batch.materials || [], items });
  const wasteReport  = batch.actualOutput != null
    ? calcWasteAnalysis({ plannedOutput:batch.plannedQty, actualOutput:batch.actualOutput, totalInputCost:costing.totalCost })
    : null;
  const outCostPerUnit = batch.actualOutput
    ? calcOutputCost({ totalInputCost:costing.totalCost, actualQty:batch.actualOutput })
    : null;
  return { ...batch, costing, wasteReport, outCostPerUnit, materialCount: asArr(batch.materials).length };
}

// ══════════════════════════════════════════════════════════════════════════
//  generateBatchPDF — طباعة تقرير الدفعة
// ══════════════════════════════════════════════════════════════════════════
export function generateBatchPDF(report) {
  if (!report) return;
  const fc = n => safeN(n).toLocaleString("ar-EG", { minimumFractionDigits:2 }) + " ج.م";
  const fn = n => safeN(n).toLocaleString("ar-EG", { minimumFractionDigits:3 });
  const w  = report.wasteReport;

  const matRows = (report.costing?.breakdown || []).map((m, i) => `
    <tr style="background:${i%2===0?"#fff":"#fafafa"}">
      <td style="padding:8px 10px;font-weight:700">${m.itemName}</td>
      <td style="padding:8px 10px;text-align:center;font-family:'Cairo',sans-serif">${fn(m.qty)} ${m.uom}</td>
      <td style="padding:8px 10px;text-align:left;font-family:'Cairo',sans-serif">${fc(m.unitCost)}</td>
      <td style="padding:8px 10px;text-align:left;font-family:'Cairo',sans-serif;font-weight:800;color:#1d4ed8">${fc(m.lineCost)}</td>
    </tr>`).join("");

  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>دفعة تصنيع — ${report.batchId}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Cairo",Arial,sans-serif;direction:rtl;padding:28px 32px;color:#111;font-size:12px}
.hdr{display:flex;justify-content:space-between;padding-bottom:14px;border-bottom:3px solid #1e3a8a;margin-bottom:20px}
.logo{font-size:24px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.stamp{padding:4px 14px;border-radius:6px;font-size:12px;font-weight:700;color:#fff}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
.kpi{border:1.5px solid #e5e7eb;border-radius:8px;padding:11px;text-align:center}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:3px}
.kv{font-size:14px;font-weight:900;font-family:'Cairo',sans-serif}
.sec{font-size:13px;font-weight:800;padding:8px 12px;background:#f8fafc;border-right:4px solid #1e3a8a;border-radius:4px;margin:16px 0 8px}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:14px}
th{background:#1e3a8a;color:#fff;padding:8px 10px;text-align:right;font-weight:700}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#f0f4f8;font-weight:800}
.waste-box{padding:14px;border-radius:9px;margin-bottom:14px;border:1.5px solid}
.footer{border-top:1px solid #e0e0e0;padding-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:14px}
.pbtn{text-align:center;padding:16px 0}
.btn{padding:9px 26px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:"Cairo",sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:10mm 14mm;size:A4}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div style="font-size:18px;font-weight:900;margin:5px 0">⚙️ تقرير دفعة التصنيع</div>
    <div style="font-size:12px;color:#6b7280">${report.batchId} — ${report.batchName} | 📅 ${report.date}</div>
  </div>
  <div style="text-align:left">
    <div class="stamp" style="background:${report.status==="completed"?"#16a34a":report.status==="confirmed"?"#2563eb":"#6b7280"}">
      ${report.status==="completed"?"✅ مكتمل":report.status==="confirmed"?"⚙️ جارٍ":"✏️ مسودة"}
    </div>
    <div style="font-size:10px;color:#9ca3af;margin-top:6px">بواسطة: ${report.createdBy||"—"}</div>
  </div>
</div>
<div class="kpis">
  <div class="kpi" style="border-top:3px solid #1e3a8a"><div class="kl">الكمية المخططة</div><div class="kv">${fn(report.plannedQty)} ${report.outputUom||""}</div></div>
  <div class="kpi" style="border-top:3px solid ${report.actualOutput!=null?"#16a34a":"#6b7280"}"><div class="kl">الكمية الفعلية</div><div class="kv" style="color:${report.actualOutput!=null?"#16a34a":"#6b7280"}">${report.actualOutput!=null?fn(report.actualOutput)+" "+(report.outputUom||""):"—"}</div></div>
  <div class="kpi" style="border-top:3px solid #dc2626"><div class="kl">تكلفة المواد</div><div class="kv" style="color:#dc2626">${fc(report.costing?.totalCost||0)}</div></div>
  <div class="kpi" style="border-top:3px solid #7c3aed"><div class="kl">تكلفة الوحدة</div><div class="kv" style="color:#7c3aed">${report.outCostPerUnit?fc(report.outCostPerUnit.costPerUnit):"—"}</div></div>
</div>
<div class="sec">📦 المواد الخام (${report.costing?.breakdown?.length||0} صنف)</div>
<table><thead><tr><th>المادة الخام</th><th style="text-align:center">الكمية</th><th style="text-align:left">سعر الوحدة</th><th style="text-align:left">الإجمالي</th></tr></thead>
<tbody>${matRows}</tbody>
<tfoot><tr><td colspan="3" style="padding:9px 10px">الإجمالي</td><td style="padding:9px 10px;text-align:left;font-family:'Cairo',sans-serif;color:#1e3a8a">${fc(report.costing?.totalCost||0)}</td></tr></tfoot></table>
${w?`<div class="sec" style="border-color:${w.isUnder?"#dc2626":"#16a34a"}">📊 تحليل الإنتاج والهدر</div>
<div class="waste-box" style="background:${w.isUnder?"rgba(220,38,38,0.05)":"rgba(22,163,74,0.05)"};border-color:${w.isUnder?"rgba(220,38,38,0.3)":"rgba(22,163,74,0.3)"}">
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;text-align:center">
  <div><div style="font-size:9px;color:#6b7280;font-weight:700">مخطط</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif">${fn(w.plannedOutput)} ${report.outputUom||""}</div></div>
  <div><div style="font-size:9px;color:#6b7280;font-weight:700">فعلي</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif;color:#16a34a">${fn(w.actualOutput)} ${report.outputUom||""}</div></div>
  <div><div style="font-size:9px;color:#6b7280;font-weight:700">انحراف</div><div style="font-size:16px;font-weight:900;font-family:'Cairo',sans-serif;color:${w.isUnder?"#dc2626":"#16a34a"}">${w.variance>0?"+":""}${fn(w.variance)} (${w.variancePct.toFixed(1)}%)</div></div>
  <div><div style="font-size:9px;color:#6b7280;font-weight:700">قيمة الهدر</div><div style="font-size:14px;font-weight:900;font-family:'Cairo',sans-serif;color:#dc2626">${fc(w.wasteValue)}</div></div>
</div>
<div style="text-align:center;margin-top:12px;padding:8px;background:rgba(255,255,255,0.5);border-radius:6px;font-weight:800;color:${w.isUnder?"#dc2626":"#16a34a"}">${w.status}</div>
</div>`:""}
${report.notes?`<div style="padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;margin-bottom:14px;font-size:11px">📝 ${report.notes}</div>`:""}
<div class="footer"><span>Costify POS — نظام إدارة التصنيع</span><span>${report.batchId}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / PDF</button></div>
</body></html>`;
}
