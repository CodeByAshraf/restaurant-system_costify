import { useState } from 'react';
import { useModal }       from '../components/GlobalModal';
import { useToastNotify } from '../hooks/useToastNotify';
import { useCatalogStore }from '../stores/useCatalogStore';
import { useShallow }     from 'zustand/react/shallow';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { useErrorHandler } from '../errors';
import { fmt, fmtPct, fmtC, genId } from '../utils/helpers';
import SlidePanel from '../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';
import SearchableSelect from '../components/SearchableSelect';

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}


// ── ExcelJS-based Excel export with full styling ─────────────────────────────
async function exportRecipesExcel(recipes, items) {
  try {
  // Load ExcelJS dynamically
  if (!window.ExcelJS) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js';
      s.onload = res;
      s.onerror = () => { console.warn('[Costify POS] ExcelJS load failed'); res(); };
      document.head.appendChild(s);
    });
  }
  if (!window.ExcelJS) { modal.error('فشل تحميل مكتبة Excel — تحقق من اتصال الإنترنت', { title:'خطأ في التحميل' }); return; }

  const today = new Date().toLocaleDateString('ar-EG');

  const recipeCost = (r) =>
    (r.ingredients || []).reduce((s, ing) => {
      const it = items.find(i => i.id === ing.itemId);
      return s + (it ? it.cost * +ing.qty : 0);
    }, 0);

  // ── Colors ──────────────────────────────────────────────────────────
  const NAVY   = { argb: 'FF1B2B45' };
  const GOLD   = { argb: 'FFC9A84C' };
  const WHITE  = { argb: 'FFFFFFFF' };
  const DARK   = { argb: 'FF111827' };
  const GREEN  = { argb: 'FF166534' };
  const RED    = { argb: 'FF991B1B' };
  const ORANGE = { argb: 'FF92400E' };
  const LGRAY  = { argb: 'FFF8FAFC' };
  const DGRAY  = { argb: 'FFE2E8F0' };
  const LGREEN = { argb: 'FFDCFCE7' };
  const LRED   = { argb: 'FFFEE2E2' };
  const LORANGE= { argb: 'FFFEF3C7' };
  const LBLUE  = { argb: 'FFDBEAFE' };
  const NAVY2  = { argb: 'FF2C3E6A' };
  const PURP   = { argb: 'FF4A235A' };
  const TEAL   = { argb: 'FF1A5276' };

  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const font = (opts = {}) => ({
    name: 'Arial', size: opts.size || 10, bold: !!opts.bold,
    color: { argb: (opts.color?.argb || 'FF111827') }, italic: !!opts.italic
  });
  const align = (h = 'right', v = 'middle', wrap = false) => ({
    horizontal: h, vertical: v, wrapText: wrap, readingOrder: 2
  });
  const thinBorder = (color = 'FFD1D5DB') => {
    const s = { style: 'thin', color: { argb: color } };
    return { top: s, left: s, bottom: s, right: s };
  };

  const wb = new window.ExcelJS.Workbook();
  wb.creator = 'Costify POS';
  wb.created = new Date();

  // ════════════════════════════════════════════════════════════════════
  // SHEET 1 — ملخص الوصفات
  // ════════════════════════════════════════════════════════════════════
  const ws1 = wb.addWorksheet('ملخص الوصفات', { views: [{ rightToLeft: true }] });
  ws1.properties.tabColor = { argb: '1B2B45' };

  ws1.columns = [
    { width: 10 }, { width: 28 }, { width: 15 }, { width: 15 },
    { width: 15 }, { width: 13 }, { width: 13 }, { width: 11 },
    { width: 14 }, { width: 34 },
  ];

  // Row 1 — شريط العنوان
  ws1.mergeCells('A1:J1');
  const title1 = ws1.getCell('A1');
  title1.value = '🍽  دليل تكاليف وهوامش الوصفات  —  Costify POS';
  title1.font = font({ bold: true, size: 18, color: WHITE });
  title1.fill = fill('FF1B2B45');
  title1.alignment = align('center');
  ws1.getRow(1).height = 40;

  // Row 2 — تاريخ
  ws1.mergeCells('A2:J2');
  const sub1 = ws1.getCell('A2');
  sub1.value = `تاريخ الإصدار: ${today}    |    Control Your Costs. Grow Your Profit.`;
  sub1.font = font({ size: 10, color: GOLD });
  sub1.fill = fill('FF1B2B45');
  sub1.alignment = align('center');
  ws1.getRow(2).height = 18;

  // Row 3 — فراغ كحلي
  ws1.mergeCells('A3:J3');
  ws1.getCell('A3').fill = fill('FF1B2B45');
  ws1.getRow(3).height = 6;

  // Rows 4-6 — KPI cards
  const totP  = recipes.reduce((s, r) => s + +r.sellingPrice, 0);
  const totC  = recipes.reduce((s, r) => s + recipeCost(r), 0);
  const avgGP = totP > 0 ? (totP - totC) / totP * 100 : 0;
  const best  = [...recipes].sort((a, b) => {
    const gA = (+a.sellingPrice - recipeCost(a)) / +a.sellingPrice;
    const gB = (+b.sellingPrice - recipeCost(b)) / +b.sellingPrice;
    return gB - gA;
  })[0];

  const kpis = [
    ['A', 'B', `📋 عدد الوصفات`, `${recipes.length} وصفة`, 'FFE8EFF9', 'FF1E3A5F'],
    ['C', 'E', `📊 متوسط % تكلفة`, `${(100 - avgGP).toFixed(1)}%`, 'FFFEF3C7', 'FF92400E'],
    ['F', 'H', `🏆 أعلى هامش`, best?.name || '—', 'FFDCFCE7', 'FF166534'],
    ['I', 'J', `⚠️ إجمالي الأصناف`, `${recipes.length}`, 'FFFEE2E2', 'FF991B1B'],
  ];
  [4, 5, 6].forEach(r => { ws1.getRow(r).height = r === 5 ? 28 : 14; });

  kpis.forEach(([c1, c2, label, val, bg, fg]) => {
    ws1.mergeCells(`${c1}4:${c2}4`);
    ws1.mergeCells(`${c1}5:${c2}5`);
    ws1.mergeCells(`${c1}6:${c2}6`);
    const lCell = ws1.getCell(`${c1}4`);
    lCell.value = label; lCell.fill = fill(bg);
    lCell.font = font({ size: 9, color: { argb: fg } });
    lCell.alignment = align('center');
    const vCell = ws1.getCell(`${c1}5`);
    vCell.value = val; vCell.fill = fill(bg);
    vCell.font = font({ bold: true, size: 14, color: { argb: fg } });
    vCell.alignment = align('center');
    ws1.getCell(`${c1}6`).fill = fill(bg);
  });

  // Row 7 — فراغ
  ws1.getRow(7).height = 6;

  // Row 8 — رؤوس الأعمدة
  const hdrs = ['الكود','اسم الوصفة','سعر البيع','تكلفة المواد','هامش الربح','% هامش','% تكلفة','المكونات','تصنيف','توصية'];
  const hRow = ws1.getRow(8);
  hRow.height = 22;
  hdrs.forEach((h, i) => {
    const cell = hRow.getCell(i + 1);
    cell.value = h;
    cell.font = font({ bold: true, size: 10, color: WHITE });
    cell.fill = fill('FF1B2B45');
    cell.alignment = align('center');
    cell.border = thinBorder('FF2C3E50');
  });

  // Data rows
  recipes.forEach((r, ri) => {
    const cost    = recipeCost(r);
    const price   = +r.sellingPrice;
    const gp      = price - cost;
    const gp_pct  = price > 0 ? gp / price : 0;
    const fc_pct  = price > 0 ? cost / price : 0;

    let cls, rowBg, fgColor;
    if (gp_pct >= 0.60)      { cls = '⭐ ممتاز';  rowBg = 'FFDCFCE7'; fgColor = 'FF166534'; }
    else if (gp_pct >= 0.45) { cls = '✅ جيد';    rowBg = 'FFDCFCE7'; fgColor = 'FF166534'; }
    else if (gp_pct >= 0.30) { cls = '⚠️ مقبول'; rowBg = 'FFFEF3C7'; fgColor = 'FF92400E'; }
    else                      { cls = '🔴 ضعيف';  rowBg = 'FFFEE2E2'; fgColor = 'FF991B1B'; }

    const note = gp_pct >= 0.60 ? 'هامش ممتاز — روّج له' :
                 gp_pct >= 0.45 ? 'هامش جيد — حافظ عليه' :
                 gp_pct >= 0.30 ? 'راجع التسعير' : '⚠️ يحتاج مراجعة عاجلة';

    const altBg = ri % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    const row = ws1.getRow(9 + ri);
    row.height = 20;

    const setCellStyle = (colIdx, val, opts = {}) => {
      const cell = row.getCell(colIdx);
      cell.value = val;
      cell.font = font({ bold: !!opts.bold, size: opts.size || 10, color: { argb: opts.fg || 'FF111827' } });
      cell.fill = fill(opts.bg || altBg);
      cell.alignment = align(opts.h || 'right');
      cell.border = thinBorder();
      if (opts.fmt) cell.numFmt = opts.fmt;
    };

    // code col
    const codeCell = row.getCell(1);
    codeCell.value = r.id;
    codeCell.font = { name: 'Courier New', size: 9, bold: true, color: { argb: 'FF1B2B45' } };
    codeCell.fill = fill(altBg);
    codeCell.alignment = align('center');
    codeCell.border = thinBorder();

    setCellStyle(2, r.name,          { bold: true });
    setCellStyle(3, price,           { bold: true, fg: 'FF1B2B45', h: 'center', fmt: '#,##0.00" ج.م"' });
    setCellStyle(4, +cost.toFixed(3),{ h: 'center', fmt: '#,##0.000" ج.م"' });
    setCellStyle(5, +gp.toFixed(3),  { bold: true, fg: fgColor, h: 'center', fmt: '#,##0.000" ج.م"' });

    const gpCell = row.getCell(6);
    gpCell.value = +gp_pct.toFixed(4);
    gpCell.font = font({ bold: true, size: 11, color: { argb: fgColor } });
    gpCell.fill = fill(rowBg);
    gpCell.alignment = align('center');
    gpCell.border = thinBorder();
    gpCell.numFmt = '0.0%';

    const fcFg = fc_pct > 0.35 ? 'FF991B1B' : fc_pct > 0.30 ? 'FF92400E' : 'FF166534';
    setCellStyle(7, +fc_pct.toFixed(4), { bold: true, fg: fcFg, h: 'center', fmt: '0.0%' });
    setCellStyle(8, r.ingredients.length, { h: 'center' });

    const clsCell = row.getCell(9);
    clsCell.value = cls;
    clsCell.font = font({ bold: true, color: { argb: fgColor } });
    clsCell.fill = fill(rowBg);
    clsCell.alignment = align('center');
    clsCell.border = thinBorder();

    const noteCell = row.getCell(10);
    noteCell.value = note;
    noteCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF555555' } };
    noteCell.fill = fill(altBg);
    noteCell.alignment = align('right');
    noteCell.border = thinBorder();
  });

  // Totals row
  const totRow = ws1.getRow(9 + recipes.length);
  totRow.height = 22;
  ws1.mergeCells(`A${9 + recipes.length}:B${9 + recipes.length}`);
  const totLabel = totRow.getCell(1);
  totLabel.value = 'الإجماليات';
  totLabel.font = font({ bold: true, size: 11, color: WHITE });
  totLabel.fill = fill('FF1B2B45');
  totLabel.alignment = align('center');

  const r1 = 9, r2 = 9 + recipes.length - 1;
  [
    [3, totP,            '#,##0.00'],
    [4, totC,            '#,##0.000'],
    [5, totP - totC,     '#,##0.000'],
    [6, avgGP / 100,     '0.0%'],
    [7, (100 - avgGP)/100,'0.0%'],
  ].forEach(([col, val, fmt]) => {
    const cell = totRow.getCell(col);
    cell.value = +val.toFixed(col <= 5 ? 3 : 4);
    cell.font = font({ bold: true, color: WHITE });
    cell.fill = fill('FF1B2B45');
    cell.alignment = align('center');
    cell.border = thinBorder('FFC9A84C');
    cell.numFmt = fmt;
  });
  [8, 9, 10].forEach(col => {
    const cell = totRow.getCell(col);
    cell.fill = fill('FF1B2B45');
    cell.border = thinBorder('FFC9A84C');
  });

  ws1.views = [{ state: 'frozen', ySplit: 8, rightToLeft: true }];

  // ════════════════════════════════════════════════════════════════════
  // SHEET 2 — تفاصيل المكونات
  // ════════════════════════════════════════════════════════════════════
  const ws2 = wb.addWorksheet('تفاصيل المكونات', { views: [{ rightToLeft: true }] });
  ws2.properties.tabColor = { argb: '2C3E6A' };
  ws2.columns = [{ width:6 },{ width:26 },{ width:14 },{ width:10 },{ width:10 },{ width:14 },{ width:16 },{ width:18 }];

  ws2.mergeCells('A1:H1');
  const t2 = ws2.getCell('A1');
  t2.value = 'تفاصيل مكونات كل وصفة — تكلفة تفصيلية | Costify POS';
  t2.font = font({ bold: true, size: 16, color: WHITE });
  t2.fill = fill('FF2C3E6A');
  t2.alignment = align('center');
  ws2.getRow(1).height = 36;

  ws2.mergeCells('A2:H2');
  const s2 = ws2.getCell('A2');
  s2.value = `تاريخ الإصدار: ${today}   |   Costify POS`;
  s2.font = font({ size: 10, color: GOLD });
  s2.fill = fill('FF2C3E6A');
  s2.alignment = align('center');
  ws2.getRow(2).height = 16;

  let curRow2 = 4;
  recipes.forEach(r => {
    const cost  = recipeCost(r);
    const price = +r.sellingPrice;
    const gp    = price - cost;

    // recipe header
    ws2.mergeCells(`A${curRow2}:F${curRow2}`);
    const rHdr = ws2.getCell(`A${curRow2}`);
    rHdr.value = `  ${r.id}    ${r.name}`;
    rHdr.font = font({ bold: true, size: 13, color: WHITE });
    rHdr.fill = fill('FF2C3E6A');
    rHdr.alignment = align('right');
    ws2.getRow(curRow2).height = 26;

    ws2.getCell(`G${curRow2}`).value = 'سعر البيع';
    ws2.getCell(`G${curRow2}`).font = font({ size: 9, color: GOLD });
    ws2.getCell(`G${curRow2}`).fill = fill('FF2C3E6A');
    ws2.getCell(`G${curRow2}`).alignment = align('center');

    const pvCell = ws2.getCell(`H${curRow2}`);
    pvCell.value = price;
    pvCell.font = font({ bold: true, size: 13, color: GOLD });
    pvCell.fill = fill('FF2C3E6A');
    pvCell.alignment = align('center');
    pvCell.numFmt = '#,##0.00" ج.م"';
    curRow2++;

    // col headers
    const ingHdrs = ['#','المادة الخام','الفئة','الوحدة','الكمية','سعر الوحدة','تكلفة المكوّن','% من التكلفة'];
    const hRow2 = ws2.getRow(curRow2);
    hRow2.height = 18;
    ingHdrs.forEach((h, i) => {
      const c = hRow2.getCell(i + 1);
      c.value = h; c.font = font({ bold: true, size: 9, color: WHITE });
      c.fill = fill('FF3B4F7A'); c.alignment = align('center');
      c.border = thinBorder('FF2C3E50');
    });
    curRow2++;

    const ingStart = curRow2;
    r.ingredients.forEach((ing, ii) => {
      const it   = items.find(i => i.id === ing.itemId);
      const comp = it ? it.cost * +ing.qty : 0;
      const pct  = cost > 0 ? comp / cost : 0;
      const bg2  = ii % 2 === 0 ? 'FFEEF2FA' : 'FFFFFFFF';
      const iRow = ws2.getRow(curRow2);
      iRow.height = 17;

      const setI = (col, val, opts = {}) => {
        const c = iRow.getCell(col);
        c.value = val;
        c.font = font({ bold: !!opts.bold, color: { argb: opts.fg || '111827' } });
        c.fill = fill(bg2);
        c.alignment = align(opts.h || 'right');
        c.border = thinBorder();
        if (opts.fmt) c.numFmt = opts.fmt;
      };

      setI(1, ii + 1, { h: 'center' });
      setI(2, it?.name || ing.itemId, { bold: true });
      setI(3, it?.category || '', { h: 'center' });
      setI(4, it?.uom || '', { h: 'center' });
      setI(5, +ing.qty, { h: 'center', fmt: '#,##0.000' });
      setI(6, it?.cost || 0, { h: 'center', fmt: '#,##0.00" ج.م"' });

      const compCell = iRow.getCell(7);
      compCell.value = +comp.toFixed(3);
      compCell.font = font({ bold: true, color: { argb: 'FF1B2B45' } });
      compCell.fill = fill(bg2);
      compCell.alignment = align('center');
      compCell.border = thinBorder();
      compCell.numFmt = '#,##0.00" ج.م"';

      setI(8, +pct.toFixed(4), { h: 'center', fmt: '0.0%' });
      curRow2++;
    });

    // totals for recipe
    const tRow2 = ws2.getRow(curRow2);
    tRow2.height = 20;
    ws2.mergeCells(`A${curRow2}:F${curRow2}`);
    const totLbl = tRow2.getCell(1);
    totLbl.value = 'إجمالي تكلفة الوصفة';
    totLbl.font = font({ bold: true, size: 11, color: { argb: 'FF1B2B45' } });
    totLbl.fill = fill('FFD6E4F0');
    totLbl.alignment = align('center');

    const totCostCell = tRow2.getCell(7);
    totCostCell.value = +cost.toFixed(3);
    totCostCell.font = font({ bold: true, size: 12, color: { argb: 'FF1B2B45' } });
    totCostCell.fill = fill('FFD6E4F0');
    totCostCell.alignment = align('center');
    totCostCell.border = { top: { style: 'medium', color: { argb: 'FF2980B9' } }, bottom: { style: 'medium', color: { argb: 'FF2980B9' } }, left: { style: 'thin', color: { argb: 'FFD1D5DB' } }, right: { style: 'thin', color: { argb: 'FFD1D5DB' } } };
    totCostCell.numFmt = '#,##0.00" ج.م"';

    tRow2.getCell(8).value = '100.0%';
    tRow2.getCell(8).font = font({ bold: true, color: { argb: 'FF555555' } });
    tRow2.getCell(8).fill = fill('FFD6E4F0');
    tRow2.getCell(8).alignment = align('center');
    curRow2++;

    // GP row
    const gpRow = ws2.getRow(curRow2);
    gpRow.height = 17;
    ws2.mergeCells(`A${curRow2}:F${curRow2}`);
    const gpLbl = gpRow.getCell(1);
    gpLbl.value = 'هامش الربح الإجمالي';
    gpLbl.font = font({ bold: true, size: 10, color: { argb: 'FF166534' } });
    gpLbl.fill = fill('FFDCFCE7');
    gpLbl.alignment = align('center');

    const gpValCell = gpRow.getCell(7);
    gpValCell.value = +gp.toFixed(3);
    gpValCell.font = font({ bold: true, color: { argb: 'FF166534' } });
    gpValCell.fill = fill('FFDCFCE7');
    gpValCell.alignment = align('center');
    gpValCell.numFmt = '#,##0.00" ج.م"';

    gpRow.getCell(8).value = price > 0 ? +(gp / price).toFixed(4) : 0;
    gpRow.getCell(8).font = font({ bold: true, color: { argb: 'FF166534' } });
    gpRow.getCell(8).fill = fill('FFDCFCE7');
    gpRow.getCell(8).alignment = align('center');
    gpRow.getCell(8).numFmt = '0.0%';
    curRow2 += 2;
  });

  // ════════════════════════════════════════════════════════════════════
  // SHEET 3 — تحليل الهوامش
  // ════════════════════════════════════════════════════════════════════
  const ws3 = wb.addWorksheet('تحليل الهوامش', { views: [{ rightToLeft: true }] });
  ws3.properties.tabColor = { argb: '4A235A' };
  ws3.columns = [{ width:7 },{ width:28 },{ width:14 },{ width:14 },{ width:14 },{ width:14 },{ width:14 },{ width:18 },{ width:40 }];

  ws3.mergeCells('A1:I1');
  const t3 = ws3.getCell('A1');
  t3.value = 'تحليل هوامش الربح — مرتبة من الأعلى للأدنى';
  t3.font = font({ bold: true, size: 16, color: WHITE });
  t3.fill = fill('FF4A235A');
  t3.alignment = align('center');
  ws3.getRow(1).height = 36;

  ws3.mergeCells('A2:I2');
  const s3leg = ws3.getCell('A2');
  s3leg.value = '⭐ Star ≥60%   ✅ جيد ≥45%   ⚠️ مقبول ≥30%   🔴 ضعيف <30%';
  s3leg.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FFCCCCCC' } };
  s3leg.fill = fill('FF4A235A');
  s3leg.alignment = align('center');
  ws3.getRow(2).height = 16;

  ws3.getRow(3).height = 6;
  ['A3', 'B3', 'C3', 'D3', 'E3', 'F3', 'G3', 'H3', 'I3'].forEach(c => { ws3.getCell(c).fill = fill('FF4A235A'); });

  const h3s = ['ترتيب','اسم الوصفة','سعر البيع','التكلفة','هامش الربح','% هامش','% تكلفة','تصنيف','توصية'];
  const hRow3 = ws3.getRow(4);
  hRow3.height = 22;
  h3s.forEach((h, i) => {
    const c = hRow3.getCell(i + 1);
    c.value = h; c.font = font({ bold: true, size: 10, color: WHITE });
    c.fill = fill('FF4A235A'); c.alignment = align('center'); c.border = thinBorder('FF6A3580');
  });

  const sorted3 = [...recipes].sort((a, b) => {
    const gA = (+a.sellingPrice - recipeCost(a)) / +a.sellingPrice;
    const gB = (+b.sellingPrice - recipeCost(b)) / +b.sellingPrice;
    return gB - gA;
  });

  sorted3.forEach((r, ri) => {
    const cost    = recipeCost(r);
    const price   = +r.sellingPrice;
    const gp      = price - cost;
    const gp_pct  = price > 0 ? gp / price : 0;
    const fc_pct  = price > 0 ? cost / price : 0;

    let cls3, bg3, fg3, tip3;
    if (gp_pct >= 0.60)      { cls3 = '⭐ Star';        bg3 = 'FFDCFCE7'; fg3 = 'FF166534'; tip3 = 'هامش ممتاز — قدّمه بارزاً'; }
    else if (gp_pct >= 0.45) { cls3 = '✅ Plow Horse'; bg3 = 'FFDCFCE7'; fg3 = 'FF166534'; tip3 = 'جيد — حافظ على الجودة'; }
    else if (gp_pct >= 0.30) { cls3 = '⚠️ Puzzle';    bg3 = 'FFFEF3C7'; fg3 = 'FF92400E'; tip3 = 'راجع التسعير أو الوصفة'; }
    else                      { cls3 = '🔴 Dog';        bg3 = 'FFFEE2E2'; fg3 = 'FF991B1B'; tip3 = 'ضعيف — يحتاج مراجعة عاجلة'; }

    const medal = ri === 0 ? '🥇' : ri === 1 ? '🥈' : ri === 2 ? '🥉' : String(ri + 1);
    const dRow = ws3.getRow(5 + ri);
    dRow.height = 20;

    const set3 = (col, val, opts = {}) => {
      const c = dRow.getCell(col);
      c.value = val;
      c.font = font({ bold: !!opts.bold, size: opts.size || 10, color: { argb: opts.fg || fg3 } });
      c.fill = fill(opts.bg || bg3);
      c.alignment = align(opts.h || 'right');
      c.border = thinBorder();
      if (opts.fmt) c.numFmt = opts.fmt;
    };

    set3(1, medal, { h: 'center', bg: bg3 });
    set3(2, r.name, { bold: true, fg: 'FF111827' });
    set3(3, price,  { bold: true, fg: 'FF1B2B45', h: 'center', fmt: '#,##0.00" ج.م"' });
    set3(4, +cost.toFixed(3), { fg: '555555', h: 'center', fmt: '#,##0.000" ج.م"' });
    set3(5, +gp.toFixed(3),   { bold: true, h: 'center', fmt: '#,##0.000" ج.م"' });

    const gp3 = dRow.getCell(6);
    gp3.value = +gp_pct.toFixed(4);
    gp3.font = font({ bold: true, size: 12, color: { argb: fg3 } });
    gp3.fill = fill(bg3); gp3.alignment = align('center'); gp3.border = thinBorder(); gp3.numFmt = '0.0%';

    const fc3fg = fc_pct > 0.35 ? 'FF991B1B' : fc_pct > 0.30 ? 'FF92400E' : 'FF166534';
    set3(7, +fc_pct.toFixed(4), { fg: fc3fg, h: 'center', fmt: '0.0%' });
    set3(8, cls3, { bold: true, h: 'center' });

    const tipCell = dRow.getCell(9);
    tipCell.value = tip3;
    tipCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: '444444' } };
    tipCell.fill = fill(bg3); tipCell.alignment = align('right'); tipCell.border = thinBorder();
  });

  // avg row
  const avgRow3 = ws3.getRow(5 + sorted3.length);
  avgRow3.height = 20;
  ws3.mergeCells(`A${5 + sorted3.length}:B${5 + sorted3.length}`);
  const avgLbl = avgRow3.getCell(1);
  avgLbl.value = 'المتوسطات'; avgLbl.font = font({ bold: true, color: WHITE });
  avgLbl.fill = fill('FF4A235A'); avgLbl.alignment = align('center');

  const avgP  = totP / recipes.length;
  const avgC  = totC / recipes.length;
  const avgGp = (totP - totC) / recipes.length;
  [
    [3, avgP,                '#,##0.00" ج.م"'],
    [4, avgC,                '#,##0.000" ج.م"'],
    [5, avgGp,               '#,##0.000" ج.م"'],
    [6, avgGP / 100,         '0.0%'],
    [7, (100 - avgGP) / 100, '0.0%'],
  ].forEach(([col, val, fmt]) => {
    const c = avgRow3.getCell(col);
    c.value = +val.toFixed(4); c.font = font({ bold: true, color: WHITE });
    c.fill = fill('FF4A235A'); c.alignment = align('center');
    c.border = thinBorder('FFC9A84C'); c.numFmt = fmt;
  });
  [8, 9].forEach(col => { avgRow3.getCell(col).fill = fill('FF4A235A'); });

  ws3.views = [{ state: 'frozen', ySplit: 4, rightToLeft: true }];

  // ════════════════════════════════════════════════════════════════════
  // SHEET 4 — مصفوفة التسعير
  // ════════════════════════════════════════════════════════════════════
  const ws4 = wb.addWorksheet('مصفوفة التسعير', { views: [{ rightToLeft: true }] });
  ws4.properties.tabColor = { argb: '1A5276' };
  ws4.columns = [{ width: 18 }, ...recipes.map(() => ({ width: 22 }))];

  ws4.mergeCells(`A1:${String.fromCharCode(65 + recipes.length)}1`);
  const t4 = ws4.getCell('A1');
  t4.value = 'مصفوفة التسعير — تأثير تغيير السعر على هامش الربح';
  t4.font = font({ bold: true, size: 14, color: WHITE });
  t4.fill = fill('FF1A5276'); t4.alignment = align('center');
  ws4.getRow(1).height = 32;

  ws4.mergeCells(`A2:${String.fromCharCode(65 + recipes.length)}2`);
  const leg4 = ws4.getCell('A2');
  leg4.value = '🔴 أقل من 25%   🟡 25-40%   🟢 أكثر من 40%';
  leg4.font = font({ size: 10, color: GOLD }); leg4.fill = fill('FF1A5276'); leg4.alignment = align('center');
  ws4.getRow(2).height = 16;

  const hRow4 = ws4.getRow(4);
  hRow4.height = 20;
  hRow4.getCell(1).value = 'تغيير السعر';
  hRow4.getCell(1).font = font({ bold: true, color: WHITE });
  hRow4.getCell(1).fill = fill('FF1A5276');
  hRow4.getCell(1).alignment = align('center');
  hRow4.getCell(1).border = thinBorder('FF2980B9');

  recipes.forEach((r, i) => {
    const c = hRow4.getCell(i + 2);
    c.value = r.name; c.font = font({ bold: true, size: 10, color: WHITE });
    c.fill = fill('FF1A5276'); c.alignment = align('center'); c.border = thinBorder('FF2980B9');
  });

  const changes = [-20, -15, -10, -5, 0, 5, 10, 15, 20, 25];
  changes.forEach((chg, ri) => {
    const dRow4 = ws4.getRow(5 + ri);
    dRow4.height = 17;

    const chgBg = chg < 0 ? 'FFFEE2E2' : chg > 0 ? 'FFDCFCE7' : 'FFF8FAFC';
    const chgFg = chg < 0 ? 'FF991B1B' : chg > 0 ? 'FF166534' : '555555';
    const lbl = dRow4.getCell(1);
    lbl.value = `${chg >= 0 ? '+' : ''}${chg}% تغيير`;
    lbl.font = font({ bold: true, size: 10, color: { argb: chgFg } });
    lbl.fill = fill(chgBg); lbl.alignment = align('center'); lbl.border = thinBorder();

    recipes.forEach((r, ci) => {
      const cost4 = recipeCost(r);
      const newP  = +r.sellingPrice * (1 + chg / 100);
      const gp4   = newP > 0 ? (newP - cost4) / newP : 0;

      const bg4 = gp4 < 0.25 ? 'FFFEE2E2' : gp4 < 0.40 ? 'FFFEF3C7' : 'FFDCFCE7';
      const fg4 = gp4 < 0.25 ? 'FF991B1B' : gp4 < 0.40 ? 'FF92400E' : 'FF166534';

      const cell4 = dRow4.getCell(ci + 2);
      cell4.value = +gp4.toFixed(4);
      cell4.font = font({ bold: chg === 0, size: 10, color: { argb: fg4 } });
      cell4.fill = fill(bg4); cell4.alignment = align('center');
      cell4.border = thinBorder(); cell4.numFmt = '0.0%';
    });
  });

  ws4.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, rightToLeft: true }];

  // ── Download ─────────────────────────────────────────────────────────
  const buf  = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `وصفات-قائمة-الطعام-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
  } catch (err) {
    handleError(err, { context: 'RecipeManagement.exportExcel', fallbackMessage: 'فشل تصدير Excel' });
  }
}


// ── Print / PDF report ───────────────────────────────────────────────────────
function printRecipesPDF(recipes, items, calc) {
  const fmt2 = n => (n||0).toLocaleString('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fc   = n => fmt2(n) + ' ج.م';
  const fpc  = n => (n||0).toFixed(1) + '%';
  const today = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});

  const recipeCost = r =>
    (r.ingredients||[]).reduce((s,ing) => {
      const it = items.find(i=>i.id===ing.itemId);
      return s + (it ? it.cost * +ing.qty : 0);
    }, 0);

  const tableRows = recipes.map((r,i) => {
    const rc   = calc?.recipeCosts?.[r.id];
    const cost = rc?.stdCost ?? recipeCost(r);
    const pct  = rc?.foodCostPct ?? (+r.sellingPrice>0 ? cost/+r.sellingPrice*100 : 0);
    const gp   = +r.sellingPrice - cost;
    const pctColor = pct>35?'#dc2626':pct>30?'#d97706':'#16a34a';
    return `<tr style="background:${i%2===0?'#fff':'#fafafa'}">
      <td><code style="font-family:'Cairo',sans-serif;font-size:11px;color:#6366f1;background:#eef2ff;padding:2px 6px;border-radius:4px">${r.id}</code></td>
      <td style="font-weight:800">${r.name}</td>
      <td style="font-family:'Cairo',sans-serif;font-weight:700;color:#16a34a;text-align:center">${fc(r.sellingPrice)}</td>
      <td style="font-family:'Cairo',sans-serif;text-align:center">${fc(cost)}</td>
      <td style="font-family:'Cairo',sans-serif;font-weight:800;color:${pctColor};text-align:center">${fpc(pct)}</td>
      <td style="font-family:'Cairo',sans-serif;font-weight:700;color:${gp>=0?'#16a34a':'#dc2626'};text-align:center">${fc(gp)}</td>
      <td style="text-align:center;color:#6b7280">${r.ingredients.length}</td>
    </tr>`;
  }).join('');

  const totRevenue = recipes.reduce((s,r)=>s+(+r.sellingPrice),0);
  const totCost    = recipes.reduce((s,r)=>s+recipeCost(r),0);
  const avgPct     = totRevenue>0?(totCost/totRevenue*100):0;

  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير الوصفات</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Tajawal,sans-serif;direction:rtl;background:#fff;color:#111;padding:24px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding:16px 20px;border-bottom:2px solid #e5e7eb;margin-bottom:18px}
.htitle{font-size:20px;font-weight:900;margin-bottom:4px}
.hsub{font-size:12px;color:#6b7280}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}
.kpi-card{border:1px solid #e5e7eb;border-radius:10px;padding:12px;text-align:center}
.kpi-lbl{font-size:11px;color:#6b7280;font-weight:700;margin-bottom:4px}
.kpi-val{font-size:18px;font-weight:900}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:#f9fafb;padding:10px 12px;text-align:right;font-weight:800;color:#374151;border-bottom:2px solid #e5e7eb;white-space:nowrap}
td{padding:9px 12px;border-bottom:1px solid #f3f4f6;text-align:right}
.tr-total td{background:#f0fdf4!important;font-weight:900;border-top:2px solid #16a34a}
.actions{text-align:center;padding:16px 0 4px;border-top:1px solid #f3f4f6;margin-top:10px}
.btn-p{padding:10px 32px;background:#111827;color:#fff;border:none;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;font-weight:700;cursor:pointer;margin-left:8px}
.btn-c{padding:10px 22px;background:#f9fafb;color:#374151;border:1px solid #e5e7eb;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;cursor:pointer}
@media print{.actions{display:none!important} body{padding:10px} @page{margin:1cm;size:A4 portrait}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="htitle">🍽️ تقرير الوصفات وتكاليف الطعام</div>
    <div class="hsub">إجمالي: ${recipes.length} وصفة</div>
  </div>
  <div style="text-align:left">
    <div style="font-weight:700;color:#374151;font-size:13px">Costify POS</div>
    <div style="font-size:12px;color:#9ca3af;margin-top:2px">📅 ${today}</div>
  </div>
</div>
<div class="kpi">
  <div class="kpi-card" style="border-top:3px solid #6366f1">
    <div class="kpi-lbl">📋 عدد الوصفات</div>
    <div class="kpi-val" style="color:#6366f1">${recipes.length}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid #16a34a">
    <div class="kpi-lbl">💰 إجمالي أسعار البيع</div>
    <div class="kpi-val" style="color:#16a34a;font-size:15px">${fc(totRevenue)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid #dc2626">
    <div class="kpi-lbl">💸 إجمالي التكاليف</div>
    <div class="kpi-val" style="color:#dc2626;font-size:15px">${fc(totCost)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid ${avgPct>35?'#dc2626':avgPct>30?'#d97706':'#16a34a'}">
    <div class="kpi-lbl">📊 متوسط % تكلفة الطعام</div>
    <div class="kpi-val" style="color:${avgPct>35?'#dc2626':avgPct>30?'#d97706':'#16a34a'}">${fpc(avgPct)}</div>
  </div>
</div>
<table>
  <thead><tr>
    <th>الكود</th><th>اسم الوصفة</th>
    <th style="text-align:center">سعر البيع</th>
    <th style="text-align:center">تكلفة الطعام</th>
    <th style="text-align:center">% التكلفة</th>
    <th style="text-align:center;color:#16a34a">هامش الربح</th>
    <th style="text-align:center">المكونات</th>
  </tr></thead>
  <tbody>
    ${tableRows}
    <tr class="tr-total">
      <td colspan="2">الإجمالي (${recipes.length} وصفة)</td>
      <td style="font-family:'Cairo',sans-serif;text-align:center;color:#16a34a">${fc(totRevenue)}</td>
      <td style="font-family:'Cairo',sans-serif;text-align:center;color:#dc2626">${fc(totCost)}</td>
      <td style="font-family:'Cairo',sans-serif;text-align:center;color:${avgPct>35?'#dc2626':avgPct>30?'#d97706':'#16a34a'}">${fpc(avgPct)}</td>
      <td style="font-family:'Cairo',sans-serif;text-align:center;color:#16a34a">${fc(totRevenue-totCost)}</td>
      <td></td>
    </tr>
  </tbody>
</table>
<div style="text-align:center;font-size:11px;color:#9ca3af;padding-top:8px;border-top:1px solid #f3f4f6;margin-top:8px">
  Costify POS — Control Your Costs. Grow Your Profit.
</div>
<div class="actions">
  <button class="btn-p" onclick="window.print()">🖨️ طباعة / حفظ PDF</button>
  <button class="btn-c" onclick="window.close()">✕ إغلاق</button>
</div>
</body></html>`;

  const w = window.open('','_blank','width=1000,height=820,scrollbars=yes');
  if (!w) { modal.popupBlocked(); return; }
  w.document.write(html);
  w.document.close();
}

// ── Searchable ingredient row ──────────────────────────────────
function IngredientRow({ ing, index, items, onUpdate, onRemove }) {
  const [open,    setOpen]    = useState(false);
  const [search,  setSearch]  = useState('');

  const selected = items.find(it => it.id === ing.itemId);
  const cost     = selected && ing.qty ? (selected.cost * +ing.qty) : 0;

  const filtered = search.trim()
    ? items.filter(it => it.name.includes(search) || it.id.toLowerCase().includes(search.toLowerCase()) || it.category.includes(search))
    : items;

  const selectItem = (it) => {
    onUpdate('itemId', it.id);
    setSearch('');
    setOpen(false);
  };

  return (
    <div style={{ display:'flex', gap:6, marginBottom:8, alignItems:'center' }}>
      {/* searchable item picker */}
      <div style={{ flex:2, position:'relative' }}>
        {open ? (
          <div>
            <input autoFocus className="form-input"
              value={search} placeholder="🔍 ابحث باسم المادة أو الكود..."
              onChange={e => setSearch(e.target.value)}
              onBlur={() => setTimeout(() => setOpen(false), 180)} />
            {open && (
              <div style={{ position:'absolute', top:'100%', right:0, left:0, zIndex:9999,
                background:'var(--surface)', border:'1px solid var(--border2)', borderRadius:'0 0 10px 10px',
                boxShadow:'0 8px 24px rgba(0,0,0,0.3)', maxHeight:220, overflowY:'auto' }}>
                {filtered.length === 0
                  ? <div style={{ padding:'12px 14px', fontSize:12, color:'var(--text3)', textAlign:'center' }}>لا توجد نتائج</div>
                  : filtered.map(it => (
                    <div key={it.id} onMouseDown={() => selectItem(it)}
                      style={{ padding:'9px 14px', cursor:'pointer', borderBottom:'1px solid var(--border)',
                        display:'flex', justifyContent:'space-between', alignItems:'center' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--surface2)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <div>
                        <span style={{ fontSize:13, fontWeight:700 }}>{it.name}</span>
                        <span style={{ fontSize:10, color:'var(--text3)', marginRight:6 }}>({it.uom})</span>
                      </div>
                      <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                        <span style={{ fontSize:10, color:'var(--text3)', background:'var(--surface2)', padding:'1px 6px', borderRadius:8 }}>{it.category}</span>
                        <span style={{ fontSize:11, color:'var(--accent)', fontFamily:'Cairo,sans-serif', fontWeight:700 }}>{it.cost} ج.م</span>
                      </div>
                    </div>
                  ))
                }
              </div>
            )}
          </div>
        ) : (
          <button onClick={() => setOpen(true)}
            style={{ width:'100%', padding:'8px 12px', borderRadius:8, border:'1px solid var(--border2)',
              background:'var(--surface2)', color: selected?'var(--text)':'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontSize:12, fontWeight: selected?700:400,
              cursor:'pointer', textAlign:'right', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span>{selected ? selected.name : '-- اختر المادة --'}</span>
            {selected && <span style={{ fontSize:10, color:'var(--text3)' }}>({selected.uom}) {selected.category}</span>}
            {!selected && <span style={{ fontSize:12 }}>🔍</span>}
          </button>
        )}
      </div>
      {/* qty */}
      <input className="form-input" type="number" min="0" step="0.001"
        placeholder="الكمية" value={ing.qty}
        onChange={e => onUpdate('qty', e.target.value)} style={{ width:80 }} />
      {/* cost preview */}
      <span style={{ fontSize:11, color: cost>0?'var(--green)':'var(--text3)', minWidth:72,
        fontFamily:'Cairo,sans-serif', textAlign:'center', fontWeight: cost>0?700:400 }}>
        {cost > 0 ? cost.toFixed(2)+' ج.م' : '—'}
      </span>
      <button className="btn btn-danger btn-sm" onClick={onRemove} style={{ flexShrink:0 }}>✕</button>
    </div>
  );
}


function RecipeManagement({ recipes, setRecipes, items, setItems, calc, onPrint, itemCategories = [] }) {
  const makeEmpty = (list) => ({
    id: genId(list, 'RCP'), name: '', sellingPrice: '',
    salesDeptId: '',
    ingredients: [{ itemId: '', qty: '' }],
  });

  const { salesDepartments } = useCatalogStore(
    useShallow(s => ({ salesDepartments: s.salesDepartments }))
  );
  const addSalesDept = useCatalogStore(s => s.addSalesDept);
  const notify       = useToastNotify();

  const [panelOpen,    setPanelOpen]    = useState(false);
  const [editId,       setEditId]       = useState(null);
  const [form,         setForm]         = useState(() => makeEmpty([]));
  const [errors,       setErrors]       = useState({});
  const [search,       setSearch]       = useState('');
  const [deptFilter,   setDeptFilter]   = useState('');
  const [quickAddItem, setQuickAddItem] = useState(false);
  const [deptModal,    setDeptModal]    = useState(false);
  const [newDeptName,  setNewDeptName]  = useState('');
  const modal = useModal();
  const { handleError } = useErrorHandler();
  const [pendingIngIdx,setPendingIngIdx] = useState(null); // index المكوّن الجديد
  const [viewRecipe,   setViewRecipe]   = useState(null); // وصفة مفردة للعرض/الطباعة

  const openAdd  = () => { setForm(makeEmpty(recipes)); setEditId(null); setErrors({}); setPanelOpen(true); };
  const openEdit = (r) => { setForm({ ...r, sellingPrice: String(r.sellingPrice) }); setEditId(r.id); setErrors({}); setPanelOpen(true); };
  const closePanel = () => { setPanelOpen(false); setEditId(null); };

  const addIng    = () => setForm(f => ({ ...f, ingredients: [...f.ingredients, { itemId: '', qty: '' }] }));
  const removeIng = i  => setForm(f => ({ ...f, ingredients: f.ingredients.filter((_, idx) => idx !== i) }));
  const updateIng = (i, key, val) => setForm(f => {
    const ings = [...f.ingredients]; ings[i] = { ...ings[i], [key]: val }; return { ...f, ingredients: ings };
  });

  const formCost = form.ingredients.reduce((s, ing) => {
    const item = items.find(i => i.id === ing.itemId);
    return s + (item ? item.cost * (+ing.qty || 0) : 0);
  }, 0);
  const fcPct = +form.sellingPrice > 0 ? (formCost / +form.sellingPrice) * 100 : 0;

  const filteredRecipes = recipes.filter(r => {
    const matchSearch = !search.trim() ||
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.id.toLowerCase().includes(search.toLowerCase()) ||
      (r.salesDeptName||'').includes(search);
    const matchDept = !deptFilter || r.salesDeptId === deptFilter;
    return matchSearch && matchDept;
  });

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'اسم الوصفة مطلوب';
    if (!form.sellingPrice || +form.sellingPrice <= 0) e.price = 'أدخل سعر بيع صحيح';
    setErrors(e); return !Object.keys(e).length;
  };

  // ── إضافة قسم بيع جديد ───────────────────────────────────────────
  const handleAddDept = () => {
    const name = newDeptName.trim();
    if (!name) return;
    const newDept = { id: 'SDEPT-' + Date.now(), name };
    addSalesDept(newDept);
    setForm(f => ({ ...f, salesDeptId: newDept.id }));
    setNewDeptName('');
    setDeptModal(false);
  };

  const handleSave = () => {
    if (!validate()) return;
    const dept = (salesDepartments||[]).find(d => d.id === form.salesDeptId);
    const r = { ...form, sellingPrice: +form.sellingPrice,
      salesDeptId:   form.salesDeptId || '',
      salesDeptName: dept?.name || '',
      ingredients: form.ingredients.filter(i => i.itemId && i.qty).map(i => ({ ...i, qty: +i.qty })) };
    if (editId) setRecipes(recipes.map(x => x.id === editId ? r : x));
    else        setRecipes(prev => [...prev, r]);
    closePanel();
  };

  return (
    <div>
      <div className="page-header">
        <div><div className="page-title">إدارة الوصفات</div><div className="page-sub">// هندسة القائمة والتكلفة النظرية</div></div>
        <div style={{ display:'flex', gap:8 }}>
          {/* زر PDF */}
          <button onClick={() => printRecipesPDF(filteredRecipes, items, calc)}
            style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 18px', borderRadius:9, border:'none',
              background:'linear-gradient(135deg,#111827,#374151)', color:'#fff',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13, cursor:'pointer',
              boxShadow:'0 2px 10px rgba(0,0,0,0.2)' }}>
            <span>🖨️</span> حفظ PDF
          </button>
          {/* زر Excel */}
          <button onClick={() => exportRecipesExcel(recipes, items, calc)}
            style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 18px', borderRadius:9, border:'none',
              background:'linear-gradient(135deg,#1B6B35,#27AE60)', color:'#fff',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13, cursor:'pointer',
              boxShadow:'0 2px 10px rgba(39,174,96,0.3)' }}>
            <span>📊</span> تصدير Excel
          </button>
        </div>
      </div>

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search">
              <span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث باسم الوصفة أو الكود أو القسم..."
                value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="form-select" style={{ minWidth:140 }}
              value={deptFilter} onChange={e => setDeptFilter(e.target.value)}>
              <option value="">كل الأقسام</option>
              {(salesDepartments||[]).map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            {(search || deptFilter) && (
              <button className="btn btn-ghost btn-sm"
                onClick={() => { setSearch(''); setDeptFilter(''); }}>✕ مسح</button>
            )}
            <span style={{ fontSize:12, color:'var(--text3)' }}>
              {filteredRecipes.length !== recipes.length
                ? `${filteredRecipes.length} من ${recipes.length} وصفة`
                : `${recipes.length} وصفة`}
            </span>
          </div>
          <div className="list-toolbar-left">
            <button className="btn-add" onClick={openAdd}>+ إنشاء وصفة</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:780}}>
            <thead><tr><th>الكود</th><th>الصنف</th><th>القسم</th><th>سعر البيع</th><th>التكلفة المعيارية</th><th>% تكلفة الطعام</th><th>عدد المكونات</th><th></th></tr></thead>
            <tbody>
              {filteredRecipes.length === 0 && (
                <tr><td colSpan={8}><div className="empty-state">
                  <div className="empty-state-icon">📋</div>
                  <div className="empty-state-title">{search ? 'لا توجد نتائج مطابقة' : 'لا توجد وصفات'}</div>
                  <div className="empty-state-sub">{!search && 'اضغط "+ إنشاء وصفة" للبدء'}</div>
                </div></td></tr>
              )}
              {filteredRecipes.map(r => {
                const rc  = calc.recipeCosts[r.id];
                const pct = rc?.foodCostPct || 0;
                return (
                  <tr key={r.id}>
                    <td><span className="td-code">{r.id}</span></td>
                    <td className="td-main">{r.name}</td>
                    <td style={{ padding:'8px 10px' }}>
                      {r.salesDeptName ? (
                        <button
                          onClick={() => setDeptFilter(r.salesDeptId === deptFilter ? '' : r.salesDeptId)}
                          style={{ padding:'3px 9px', borderRadius:6, border:'none', cursor:'pointer',
                            background: r.salesDeptId === deptFilter
                              ? 'rgba(124,58,237,0.2)' : 'rgba(124,58,237,0.08)',
                            color:'var(--accent)', fontSize:11, fontWeight:700,
                            outline: r.salesDeptId === deptFilter ? '2px solid var(--accent)' : 'none',
                            transition:'all 0.15s' }}>
                          🏪 {r.salesDeptName}
                        </button>
                      ) : (
                        <span style={{ fontSize:11, color:'var(--text3)' }}>—</span>
                      )}
                    </td>
                    <td className="td-mono">{fmtC(r.sellingPrice)}</td>
                    <td className="td-mono">{fmtC(rc?.stdCost || 0)}</td>
                    <td><span style={{ color: pct > 35 ? 'var(--red)' : pct > 30 ? 'var(--accent)' : 'var(--green)', fontWeight: 800 }}>{fmtPct(pct)}</span></td>
                    <td><span style={{ color: 'var(--text2)' }}>{r.ingredients.length} مكوّن</span></td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-sm" style={{color:'var(--accent)',fontWeight:800}}
                          onClick={() => setViewRecipe(r)}>📄 عرض</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => openEdit(r)}>تعديل</button>
                        <button className="btn btn-danger btn-sm" onClick={() => setRecipes(recipes.filter(x => x.id !== r.id))}>حذف</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <SlidePanel open={panelOpen} onClose={closePanel}
        title={editId ? 'تعديل الوصفة' : 'إنشاء وصفة جديدة'}
        subtitle="// هندسة القائمة" icon="📋" width={520}>

        <div className="sp-section-title">بيانات الوصفة</div>
        <Field label="كود الوصفة">
          <input className="form-input" value={form.id} readOnly
            style={{ background: 'var(--surface3)', color: 'var(--accent)', fontFamily: 'Cairo,sans-serif', fontWeight: 700, cursor: 'default' }} />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <Field label="اسم الصنف في القائمة" required error={errors.name}>
            <input className={`form-input${errors.name ? ' error' : ''}`} value={form.name}
              placeholder="مثال: فيليه مشوي"
              onChange={e => { setForm(f => ({...f, name: e.target.value})); setErrors(v => ({...v, name: ''})); }} />
          </Field>
          <Field label="سعر البيع (ج.م)" required error={errors.price}>
            <input className={`form-input${errors.price ? ' error' : ''}`} type="number" min="0" step="0.5"
              value={form.sellingPrice} placeholder="0.00"
              onChange={e => { setForm(f => ({...f, sellingPrice: e.target.value})); setErrors(v => ({...v, price: ''})); }} />
          </Field>
        </div>

        {/* ── قسم البيع ─────────────────────────────────────────────── */}
        <Field label="قسم البيع">
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <div style={{ position:'relative', flex:1 }}>
              <SearchableSelect
                value={form.salesDeptId}
                onChange={id => {
                  const d = (salesDepartments||[]).find(d=>d.id===id);
                  setForm(f=>({...f,salesDeptId:id,salesDeptName:d?.name||""}));
                }}
                options={(salesDepartments||[]).map(d => ({ value:d.id, label:d.name, icon:"🏪" }))}
                placeholder="-- اختر قسم البيع --"
                clearable
              />
              {form.salesDeptId && (
                <div style={{ position:'absolute', top:'50%', left:36, transform:'translateY(-50%)',
                  fontSize:10, color:'var(--text3)', pointerEvents:'none' }} />
              )}
            </div>
            <button type="button"
              onClick={() => { setNewDeptName(''); setDeptModal(true); }}
              style={{ padding:'8px 14px', borderRadius:8, border:'1px solid rgba(124,58,237,0.35)',
                background:'rgba(124,58,237,0.08)', color:'var(--accent)',
                fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700,
                cursor:'pointer', whiteSpace:'nowrap', flexShrink:0,
                display:'flex', alignItems:'center', gap:5 }}>
              ＋ قسم جديد
            </button>
          </div>
          {form.salesDeptId && (() => {
            const d = (salesDepartments||[]).find(x=>x.id===form.salesDeptId);
            return d ? (
              <div style={{ fontSize:11, color:'var(--accent)', fontWeight:700, marginTop:5,
                display:'flex', alignItems:'center', gap:5 }}>
                🏪 {d.name}
              </div>
            ) : null;
          })()}
        </Field>

        {/* FC Preview */}
        {formCost > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
            <div className="sp-calc-display">
              <span className="sp-calc-label">التكلفة</span>
              <span className="sp-calc-value">{fmtC(formCost)}</span>
            </div>
            <div className="sp-calc-display" style={{
              background: fcPct > 35 ? 'rgba(240,82,82,0.08)' : fcPct > 30 ? 'rgba(245,166,35,0.08)' : 'rgba(31,212,160,0.08)',
              borderColor: fcPct > 35 ? 'rgba(240,82,82,0.2)' : fcPct > 30 ? 'rgba(245,166,35,0.2)' : 'rgba(31,212,160,0.2)',
            }}>
              <span className="sp-calc-label">% تكلفة الطعام</span>
              <span className="sp-calc-value" style={{ color: fcPct > 35 ? 'var(--red)' : fcPct > 30 ? 'var(--accent)' : 'var(--green)' }}>{fmtPct(fcPct)}</span>
            </div>
          </div>
        )}

        <div className="sp-section-title">مكونات الوصفة</div>
        {form.ingredients.map((ing, i) => (
          <IngredientRow key={`ing-${i}`} ing={ing} index={i} items={items}
            onUpdate={(field, val) => updateIng(i, field, val)}
            onRemove={() => removeIng(i)} />
        ))}
        <div style={{ display:'flex', gap:8, marginBottom:8 }}>
          <button className="btn btn-ghost btn-sm" onClick={addIng}>+ مكوّن</button>
          <QuickAddBtn onClick={() => { setPendingIngIdx(form.ingredients.length); setQuickAddItem(true); }} label="خامة جديدة" />
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
            {editId ? '💾 تحديث' : '+ حفظ الوصفة'}
          </button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ Quick Add: خامة جديدة ══ */}
      {/* ══ Quick Add Sales Department ══ */}
      {deptModal && (
        <div onClick={e=>e.target===e.currentTarget&&setDeptModal(false)}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:10001,
            display:'flex', alignItems:'center', justifyContent:'center', padding:20,
            backdropFilter:'blur(3px)', direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
          <div style={{ background:'var(--surface)', borderRadius:14, padding:24,
            maxWidth:360, width:'100%',
            border:'1px solid rgba(124,58,237,0.3)', borderTop:'4px solid var(--accent)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ fontSize:15, fontWeight:900, color:'var(--text)', marginBottom:16 }}>
              ＋ إضافة قسم بيع جديد
            </div>
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>
                اسم القسم <span style={{ color:'var(--red)' }}>*</span>
              </div>
              <input autoFocus className="form-input"
                placeholder="مثال: بار، شيشة، شرقي، غربي..."
                value={newDeptName}
                onChange={e => setNewDeptName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAddDept();
                  if (e.key === 'Escape') setDeptModal(false);
                }}
              />
            </div>
            {/* Preview list */}
            {(salesDepartments||[]).length > 0 && (
              <div style={{ marginBottom:14 }}>
                <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>
                  الأقسام الموجودة:
                </div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                  {(salesDepartments||[]).map(d=>(
                    <span key={d.id} style={{ fontSize:11, padding:'2px 9px',
                      borderRadius:6, background:'var(--surface2)',
                      border:'1px solid var(--border)', color:'var(--text2)' }}>
                      {d.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setDeptModal(false)}
                style={{ flex:1, padding:'10px', borderRadius:8,
                  border:'1px solid var(--border)', background:'var(--surface2)',
                  color:'var(--text2)', fontFamily:"'Cairo',sans-serif",
                  fontSize:13, fontWeight:700, cursor:'pointer' }}>
                إلغاء
              </button>
              <button onClick={handleAddDept} disabled={!newDeptName.trim()}
                style={{ flex:2, padding:'10px', borderRadius:8, border:'none', cursor:'pointer',
                  background: newDeptName.trim()
                    ? 'linear-gradient(135deg,var(--accent),#6d28d9)'
                    : 'var(--surface2)',
                  color: newDeptName.trim() ? '#fff' : 'var(--text3)',
                  fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800 }}>
                ＋ إضافة القسم
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickAddModal
        open={quickAddItem}
        onClose={() => setQuickAddItem(false)}
        title="إضافة خامة جديدة"
        icon="🧪"
        hint="ستُضاف الخامة لدليل الأصناف وتُختار تلقائياً في الوصفة"
        fields={[
          { key:'name',  label:'اسم الخامة',        required:true, autoFocus:true, placeholder:'مثال: زيت زيتون' },
          { key:'uom',   label:'وحدة القياس',        placeholder:'كجم / لتر / قطعة...' },
          { key:'cost',  label:'التكلفة (ج.م)',       placeholder:'0.00' },
          { key:'category', label:'القسم',           placeholder:'مثال: زيوت' },
        ]}
        onSave={({ name, uom, cost, category }) => {
          const n = name.trim();
          if (!n) return false;
          const newItem = {
            id:       'RM' + Date.now(),
            name:     n,
            uom:      uom      || 'كجم',
            cost:     +cost    || 0,
            category: category || 'متنوع',
            supplier: '',
          };
          setItems(prev => [...prev, newItem]);
          // أضف كمكوّن جديد في الوصفة
          setForm(f => ({
            ...f,
            ingredients: [...f.ingredients, { itemId: newItem.id, qty: '' }],
          }));
        }}
      />

      {/* ── Recipe Viewer Modal ── */}
      {viewRecipe && (
        <RecipeViewerModal
          recipe={viewRecipe}
          items={items}
          calc={calc}
          onClose={() => setViewRecipe(null)}
        />
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام

// ══════════════════════════════════════════════════════════════════
// RecipeViewerModal — عرض وصفة مفردة + طباعة PDF احترافي
// ══════════════════════════════════════════════════════════════════
function RecipeViewerModal({ recipe, items, calc, onClose }) {
  if (!recipe) return null;

  const fc  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
  const f2  = (n,d=2) => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:d,maximumFractionDigits:d});
  const f3  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:3,maximumFractionDigits:3});

  // Compute costs
  const ingredients = (recipe.ingredients||[]).map(ing => {
    const item = items.find(i=>i.id===ing.itemId);
    const qty  = +ing.qty||0;
    const cost = item ? item.cost * qty : 0;
    return { ...ing, item, qty, unitCost: item?.cost||0, cost, uom: item?.uom||'' };
  });
  const totalCost  = ingredients.reduce((s,i)=>s+i.cost, 0);
  const sellPrice  = +recipe.sellingPrice||0;
  const grossProfit= sellPrice - totalCost;
  const foodCostPct= sellPrice > 0 ? (totalCost/sellPrice*100) : 0;
  const pctColor   = foodCostPct > 35 ? '#dc2626' : foodCostPct > 30 ? '#d97706' : '#16a34a';

  const handlePDF = () => {
    const P = {
      navy:'#1e3a5f', blue:'#2563eb', green:'#16a34a',
      red:'#dc2626',  amber:'#d97706', slate:'#475569',
      border:'#e2e8f0', stripe:'#f8fafc', purple:'#6d28d9',
    };
    const pctC  = foodCostPct>35?P.red:foodCostPct>30?P.amber:P.green;
    const today = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});

    // Ingredient rows
    const ingRows = ingredients.map((ing,i) => `
      <tr style="background:${i%2===1?P.stripe:'#fff'}">
        <td style="padding:9px 12px;font-weight:700;color:${P.navy}">${ing.item?.name||ing.itemId||'—'}</td>
        <td style="padding:9px 12px;text-align:center;color:${P.slate}">${ing.uom||'—'}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:700">${f3(ing.qty)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif">${fc(ing.unitCost)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:800;color:${P.red}">${fc(ing.cost)}</td>
        <td style="padding:9px 12px;text-align:center">
          <span style="font-size:10px;font-weight:700;
            background:rgba(220,38,38,0.08);color:${P.red};
            border-radius:4px;padding:2px 6px">
            ${sellPrice>0?(ing.cost/sellPrice*100).toFixed(1)+'%':'—'}
          </span>
        </td>
      </tr>`).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8">
<title>وصفة — ${recipe.name}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Cairo',system-ui,sans-serif;direction:rtl;background:#f8fafc;color:#1e293b;font-size:12px}
  .page{background:#fff;max-width:800px;margin:24px auto;padding:36px 40px;
        border-radius:12px;box-shadow:0 2px 16px rgba(0,0,0,.1)}

  /* Header */
  .hdr{display:flex;justify-content:space-between;align-items:flex-start;
       margin-bottom:24px;padding-bottom:18px;border-bottom:3px solid ${P.navy}}
  .logo{font-size:10px;font-weight:900;color:${P.navy};letter-spacing:1px;
        font-family:'Cairo',sans-serif;opacity:.6;margin-bottom:4px}
  .recipe-title{font-size:28px;font-weight:900;color:${P.navy};margin:4px 0}
  .recipe-id{font-size:13px;font-family:'Cairo',sans-serif;color:${P.purple};font-weight:700}
  .dept-badge{display:inline-flex;align-items:center;gap:5px;margin-top:6px;
              padding:4px 12px;border-radius:20px;font-size:12px;font-weight:800;
              background:rgba(109,40,217,0.08);color:${P.purple};
              border:1px solid rgba(109,40,217,0.2)}

  /* KPI strip */
  .kpi-strip{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:24px}
  .kpi{border-radius:10px;padding:14px 12px;text-align:center;border:1px solid ${P.border}}
  .kpi-lbl{font-size:10px;font-weight:700;color:${P.slate};margin-bottom:5px;letter-spacing:.5px}
  .kpi-val{font-size:18px;font-weight:900;font-family:'Cairo',sans-serif}

  /* Table */
  table{width:100%;border-collapse:collapse;margin-bottom:20px}
  thead tr{background:${P.navy}}
  th{padding:10px 12px;text-align:right;color:#fff;font-size:11px;font-weight:800}
  td{border-bottom:1px solid ${P.border}}
  .totals-row td{background:#f1f5f9!important;font-weight:900;border-top:2px solid ${P.border}!important}

  /* Cost bar */
  .cost-bar-wrap{margin-bottom:20px}
  .cost-bar-label{display:flex;justify-content:space-between;font-size:11px;
                  font-weight:700;margin-bottom:5px}
  .cost-bar-track{height:14px;background:#f1f5f9;border-radius:7px;overflow:hidden}
  .cost-bar-fill{height:100%;border-radius:7px;background:${pctC};
                 width:${Math.min(foodCostPct,100).toFixed(1)}%;
                 transition:width .3s}

  /* Stamps */
  .footer-stamps{display:flex;justify-content:space-between;padding-top:16px;
                 border-top:1px solid ${P.border}}
  .stamp-box{border:1px dashed #cbd5e1;border-radius:8px;padding:18px 24px;
             font-size:11px;color:${P.slate};text-align:center;flex:1;margin:0 6px}

  @media print{
    body{background:#fff}.page{box-shadow:none;margin:0;padding:20px 24px;border-radius:0}
    .no-print{display:none}
    @page{margin:8mm 10mm;size:A4 portrait}
  }
</style></head><body><div class="page">

  <!-- Header -->
  <div class="hdr">
    <div>
      <div class="logo">O-CASH ERP v5.0 — بطاقة وصفة</div>
      <div class="recipe-title">🍽️ ${recipe.name}</div>
      <div class="recipe-id"># ${recipe.id}</div>
      ${recipe.salesDeptName?`<div class="dept-badge">🏪 ${recipe.salesDeptName}</div>`:''}
    </div>
    <div style="text-align:left">
      <div style="font-size:11px;color:${P.slate};text-align:center">
        <div style="font-size:40px;margin-bottom:4px">📋</div>
        <div style="font-size:10px;color:#9ca3af">${today}</div>
      </div>
    </div>
  </div>

  <!-- KPI Strip -->
  <div class="kpi-strip">
    <div class="kpi" style="background:#f0fdf4;border-color:#86efac">
      <div class="kpi-lbl">سعر البيع</div>
      <div class="kpi-val" style="color:${P.green};font-size:16px">${fc(sellPrice)}</div>
    </div>
    <div class="kpi" style="background:#fef2f2;border-color:#fca5a5">
      <div class="kpi-lbl">تكلفة الطعام</div>
      <div class="kpi-val" style="color:${P.red};font-size:16px">${fc(totalCost)}</div>
    </div>
    <div class="kpi" style="background:${foodCostPct>35?'#fef2f2':foodCostPct>30?'#fffbeb':'#f0fdf4'};border-color:${pctC}66">
      <div class="kpi-lbl">% تكلفة الطعام</div>
      <div class="kpi-val" style="color:${pctC}">${foodCostPct.toFixed(1)}%</div>
    </div>
    <div class="kpi" style="background:${grossProfit>=0?'#f0fdf4':'#fef2f2'};border-color:${grossProfit>=0?'#86efac':'#fca5a5'}">
      <div class="kpi-lbl">هامش الربح</div>
      <div class="kpi-val" style="color:${grossProfit>=0?P.green:P.red};font-size:16px">${fc(grossProfit)}</div>
    </div>
  </div>

  <!-- Cost bar -->
  <div class="cost-bar-wrap">
    <div class="cost-bar-label">
      <span>نسبة تكلفة الطعام</span>
      <span style="color:${pctC};font-family:'Cairo',sans-serif">${foodCostPct.toFixed(1)}% من سعر البيع</span>
    </div>
    <div class="cost-bar-track"><div class="cost-bar-fill"></div></div>
    <div style="display:flex;justify-content:space-between;font-size:10px;color:${P.slate};margin-top:3px">
      <span>0%</span>
      <span style="color:${P.green};font-weight:700">مقبول ≤30%</span>
      <span style="color:${P.amber};font-weight:700">تحذير ≤35%</span>
      <span style="color:${P.red};font-weight:700">مرتفع &gt;35%</span>
      <span>100%</span>
    </div>
  </div>

  <!-- Ingredients Table -->
  <div style="font-size:13px;font-weight:800;color:${P.navy};margin-bottom:10px">
    📦 المكونات (${ingredients.length})
  </div>
  <table>
    <thead>
      <tr>
        <th>المادة الخام</th>
        <th style="text-align:center">الوحدة</th>
        <th style="text-align:center">الكمية</th>
        <th style="text-align:center">سعر الوحدة</th>
        <th style="text-align:center">التكلفة</th>
        <th style="text-align:center">% من البيع</th>
      </tr>
    </thead>
    <tbody>
      ${ingRows}
      <tr class="totals-row">
        <td colspan="4" style="padding:10px 12px;font-size:13px;font-weight:900">
          الإجمالي (${ingredients.length} مكون)
        </td>
        <td style="padding:10px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:14px;color:${P.red}">${fc(totalCost)}</td>
        <td style="padding:10px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px;color:${pctC};font-weight:900">${foodCostPct.toFixed(1)}%</td>
      </tr>
    </tbody>
  </table>

  <!-- Summary box -->
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px">
    <div style="background:${P.navy};color:#fff;border-radius:10px;padding:14px 18px">
      <div style="font-size:11px;opacity:.8;margin-bottom:4px">تسعيرة الوصفة</div>
      <div style="font-size:11px;margin:4px 0">سعر البيع: <strong>${fc(sellPrice)}</strong></div>
      <div style="font-size:11px;margin:4px 0">تكلفة الطعام: <strong>${fc(totalCost)}</strong></div>
      <div style="font-size:11px;margin:4px 0">هامش الربح: <strong style="color:${grossProfit>=0?'#86efac':'#fca5a5'}">${fc(grossProfit)}</strong></div>
    </div>
    <div style="background:#f1f5f9;border-radius:10px;padding:14px 18px;
                border:1px solid ${P.border}">
      <div style="font-size:11px;color:${P.slate};margin-bottom:6px;font-weight:700">ملاحظات</div>
      <div style="height:60px;border-bottom:1px dashed #cbd5e1"></div>
    </div>
  </div>

  <!-- Stamps -->
  <div class="footer-stamps">
    <div class="stamp-box">إعداد / الشيف<br><br><br></div>
    <div class="stamp-box">مراجعة / المدير<br><br><br></div>
    <div class="stamp-box">اعتماد / الإدارة<br><br><br></div>
  </div>

  <div style="display:flex;justify-content:space-between;padding-top:12px;
              font-size:10px;color:#9ca3af;margin-top:12px">
    <span>Costify POS</span>
    <span>${recipe.id} — ${recipe.name}</span>
    <span>${today}</span>
  </div>

  <div class="no-print" style="text-align:center;padding:20px 0">
    <button onclick="window.print()" style="padding:10px 32px;background:${P.navy};color:#fff;
      border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;
      font-weight:800;cursor:pointer">🖨️ طباعة / حفظ PDF</button>
  </div>

</div></body></html>`;

    const w = window.open('','_blank','width=900,height=780,scrollbars=yes');
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };

  return (
    <div onClick={e=>e.target===e.currentTarget&&onClose()}
      style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',zIndex:10010,
        display:'flex',alignItems:'center',justifyContent:'center',padding:20,
        backdropFilter:'blur(4px)',direction:'rtl',fontFamily:"'Cairo',sans-serif"}}>
      <div style={{background:'var(--surface)',borderRadius:16,width:'100%',maxWidth:700,
        maxHeight:'90vh',overflowY:'auto',
        boxShadow:'0 24px 64px rgba(0,0,0,0.4)',
        border:'1px solid var(--border)',borderTop:'4px solid #1e3a5f'}}>

        {/* ── Header ── */}
        <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border)',
          display:'flex',justifyContent:'space-between',alignItems:'center',
          background:'var(--surface2)'}}>
          <div>
            <div style={{fontSize:17,fontWeight:900,color:'var(--text)'}}>
              🍽️ {recipe.name}
            </div>
            <div style={{fontSize:11,color:'var(--text3)',marginTop:3,
              fontFamily:"'Cairo',sans-serif",display:'flex',gap:12}}>
              <span>#{recipe.id}</span>
              {recipe.salesDeptName && (
                <span style={{color:'var(--accent)',fontWeight:700}}>
                  🏪 {recipe.salesDeptName}
                </span>
              )}
            </div>
          </div>
          <div style={{display:'flex',gap:8}}>
            <button onClick={handlePDF}
              style={{padding:'8px 18px',borderRadius:8,border:'none',cursor:'pointer',
                background:'linear-gradient(135deg,#1e3a5f,#2563eb)',color:'#fff',
                fontFamily:"'Cairo',sans-serif",fontWeight:800,fontSize:13,
                display:'flex',alignItems:'center',gap:6}}>
              📄 PDF
            </button>
            <button onClick={onClose}
              style={{padding:'8px 14px',borderRadius:8,border:'1px solid var(--border)',
                background:'var(--surface2)',color:'var(--text2)',cursor:'pointer',
                fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:700}}>
              ✕
            </button>
          </div>
        </div>

        {/* ── KPI Row ── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8,padding:'14px 20px',
          borderBottom:'1px solid var(--border)'}}>
          {[
            {lbl:'سعر البيع',      val:fc(sellPrice),         color:'var(--green)',  bg:'rgba(22,163,74,0.07)'},
            {lbl:'تكلفة الطعام',   val:fc(totalCost),         color:'var(--red)',    bg:'rgba(220,38,38,0.07)'},
            {lbl:'% التكلفة',      val:foodCostPct.toFixed(1)+'%',
                                                               color:pctColor,        bg:'rgba(0,0,0,0.03)'},
            {lbl:'هامش الربح',     val:fc(grossProfit),       color:grossProfit>=0?'var(--green)':'var(--red)',
                                                                                      bg:'rgba(0,0,0,0.03)'},
          ].map(k=>(
            <div key={k.lbl} style={{background:k.bg,borderRadius:8,padding:'10px',textAlign:'center',
              border:'1px solid var(--border)'}}>
              <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>{k.lbl}</div>
              <div style={{fontSize:14,fontWeight:900,fontFamily:"'Cairo',sans-serif",color:k.color}}>{k.val}</div>
            </div>
          ))}
        </div>

        {/* ── Cost bar ── */}
        <div style={{padding:'12px 20px',borderBottom:'1px solid var(--border)'}}>
          <div style={{display:'flex',justifyContent:'space-between',
            fontSize:11,color:'var(--text3)',marginBottom:5,fontWeight:700}}>
            <span>نسبة تكلفة الطعام</span>
            <span style={{color:pctColor,fontFamily:"'Cairo',sans-serif"}}>
              {foodCostPct.toFixed(1)}%
            </span>
          </div>
          <div style={{height:8,background:'var(--surface2)',borderRadius:4,overflow:'hidden'}}>
            <div style={{height:'100%',borderRadius:4,
              background:pctColor,
              width:`${Math.min(foodCostPct,100).toFixed(1)}%`,
              transition:'width .4s'}} />
          </div>
        </div>

        {/* ── Ingredients Table ── */}
        <div style={{padding:'16px 20px'}}>
          <div style={{fontSize:13,fontWeight:800,color:'var(--text)',marginBottom:10}}>
            📦 المكونات ({ingredients.length})
          </div>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
            <thead>
              <tr style={{background:'#1e3a5f'}}>
                {['المادة الخام','الوحدة','الكمية','سعر الوحدة','التكلفة','% من البيع'].map(h=>(
                  <th key={h} style={{padding:'8px 10px',textAlign:'right',color:'#fff',
                    fontSize:10,fontWeight:800,borderLeft:'1px solid rgba(255,255,255,0.15)'}}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ingredients.map((ing,i)=>(
                <tr key={ing.itemId||i}
                  style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                  <td style={{padding:'8px 10px',fontWeight:700,color:'var(--text)'}}>
                    {ing.item?.name||ing.itemId||'—'}
                  </td>
                  <td style={{padding:'8px 10px',textAlign:'center',
                    color:'var(--text3)',fontSize:11}}>{ing.uom||'—'}</td>
                  <td style={{padding:'8px 10px',textAlign:'center',
                    fontFamily:"'Cairo',sans-serif",fontWeight:700}}>
                    {f3(ing.qty)}
                  </td>
                  <td style={{padding:'8px 10px',textAlign:'center',
                    fontFamily:"'Cairo',sans-serif",color:'var(--text2)'}}>
                    {fc(ing.unitCost)}
                  </td>
                  <td style={{padding:'8px 10px',textAlign:'center',
                    fontFamily:"'Cairo',sans-serif",fontWeight:900,color:'var(--red)'}}>
                    {fc(ing.cost)}
                  </td>
                  <td style={{padding:'8px 10px',textAlign:'center'}}>
                    {sellPrice>0 && (
                      <span style={{fontSize:10,fontWeight:800,
                        background:'rgba(220,38,38,0.07)',color:'var(--red)',
                        borderRadius:4,padding:'1px 6px',fontFamily:"'Cairo',sans-serif"}}>
                        {(ing.cost/sellPrice*100).toFixed(1)}%
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              <tr style={{background:'var(--surface2)',borderTop:'2px solid var(--border)'}}>
                <td colSpan={4} style={{padding:'9px 10px',fontWeight:900,fontSize:13}}>
                  الإجمالي
                </td>
                <td style={{padding:'9px 10px',textAlign:'center',
                  fontFamily:"'Cairo',sans-serif",fontWeight:900,fontSize:14,
                  color:'var(--red)'}}>
                  {fc(totalCost)}
                </td>
                <td style={{padding:'9px 10px',textAlign:'center',
                  fontFamily:"'Cairo',sans-serif",fontWeight:900,color:pctColor}}>
                  {foodCostPct.toFixed(1)}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ── Total bar ── */}
        <div style={{margin:'0 20px 20px',padding:'14px 20px',borderRadius:10,
          background:'linear-gradient(135deg,#1e3a5f,#2563eb)',color:'#fff',
          display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div>
            <div style={{fontSize:11,opacity:.8,marginBottom:2}}>هامش الربح الصافي</div>
            <div style={{fontSize:11,opacity:.7}}>
              {fc(sellPrice)} − {fc(totalCost)}
            </div>
          </div>
          <div style={{fontSize:22,fontWeight:900,fontFamily:"'Cairo',sans-serif",
            color:grossProfit>=0?'#86efac':'#fca5a5'}}>
            {grossProfit>=0?'+':''}{fc(grossProfit)}
          </div>
        </div>

      </div>
    </div>
  );
}


const RecipeManagementSafe = withErrorBoundary(RecipeManagement, 'RecipeManagement');
export default RecipeManagementSafe;