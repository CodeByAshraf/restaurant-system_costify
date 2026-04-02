/**
 * warehouse/StockReportTab.jsx
 * Stock movement reporting — per-item inbound/outbound analysis.
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useModal }       from '../../components/GlobalModal';
import { useToastNotify } from '../../hooks/useToastNotify';
import { fmt, fmtC, genId, getBalanceRows, safeId } from '../../utils/helpers';
import SlidePanel          from '../../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../../components/QuickAddModal';
import { F, Badge, KpiRow, mkLineKey, emptyLine, MONTH_NAMES_AR } from './shared';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useWarehouseStore } from '../../stores';
import { useStockStore, WAREHOUSE_MAIN_ID } from '../../stores/useStockStore';
import { useShallow } from 'zustand/react/shallow';

function StockReportTab({ items, inbound, outbound, inventory, setInventory, balances, setBalances, periods, setPeriods, addLog, currentUser }) {
  const now   = new Date();
  const { warehouses } = useStockStore(useShallow(s => ({ warehouses: s.warehouses })));
  const [selWarehouseId, setSelWarehouseId] = useState(WAREHOUSE_MAIN_ID);
  const [selYear,  setSelYear]  = useState(now.getFullYear());
  const [selMonth, setSelMonth] = useState(now.getMonth() + 1);
  const [confirmPost, setConfirmPost] = useState(false);
  const [successMsg,  setSuccessMsg]  = useState('');
  const msgTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(msgTimerRef.current), []);

  const showMsg = useCallback((msg) => {
    setSuccessMsg(msg);
    clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setSuccessMsg(''), 3500);
  }, []);

  // توليد قائمة السنوات (±2 من الحالية)
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  // مفتاح الشهر المحدد
  const monthKey = `${selYear}-${String(selMonth).padStart(2,'0')}`;
  const monthName = `${MONTH_NAMES_AR[selMonth-1]} ${selYear}`;

  // ── هل الشهر مقفول (snapshot محفوظ)؟ ──────────────────────────
  const snapshot = useMemo(() =>
    (periods || []).find(p => p.monthKey === monthKey),
    [periods, monthKey]
  );
  const isLocked = !!snapshot;

  // ── رصيد أول المدة للشهر المحدد ───────────────────────────────
  // يأتي من snapshot الشهر السابق أو من balances
  const openingMap = useMemo(() => {
    const prevKey = (() => {
      let y = selYear, m = selMonth - 1;
      if (m < 1) { m = 12; y--; }
      return `${y}-${String(m).padStart(2,'0')}`;
    })();
    const prevSnap = (periods || []).find(p => p.monthKey === prevKey);
    if (prevSnap) {
      // رصيد إغلاق الشهر السابق = رصيد أول المدة للشهر الحالي
      const m = {};
      (prevSnap.closingRows || []).forEach(r => { m[r.itemId] = r.closingQty; });
      return m;
    }
    // fallback: balances
    const m = {};
    Object.values(balances || {}).forEach(brData => {
      getBalanceRows(brData).forEach(b => {
        if (b?.itemId) m[b.itemId] = (m[b.itemId] || 0) + (b.openQty || 0);
      });
    });
    return m;
  }, [periods, selYear, selMonth, balances]);

  // ── حساب الوارد والمنصرف خلال الشهر ──────────────────────────
  const monthStart = `${monthKey}-01`;
  const monthEnd   = `${monthKey}-${String(new Date(selYear, selMonth, 0).getDate()).padStart(2,'0')}`;

  const monthRows = useMemo(() => {
    return items.map(item => {
      const iid = item.id;
      const wh  = selWarehouseId;
      const openQty = openingMap[iid] || 0;

      // ── Inbound filter for this warehouse + period ────────────
      const inboundWH = inbound.filter(r =>
        r.itemId === iid &&
        r.date >= monthStart && r.date <= monthEnd &&
        (r.warehouseId || WAREHOUSE_MAIN_ID) === wh
      );

      // Purchase IN: transactionType === 'PURCHASE' OR no type AND no transferId (legacy GRN)
      const purchaseQty = inboundWH
        .filter(r => r.transactionType === 'PURCHASE' || (!r.transactionType && !r.transferId))
        .reduce((s, r) => s + (r.qty || 0), 0);
      const purchaseVal = inboundWH
        .filter(r => r.transactionType === 'PURCHASE' || (!r.transactionType && !r.transferId))
        .reduce((s, r) => s + (r.total || 0), 0);

      // Transfer IN: transactionType === 'TRANSFER_IN' OR type === 'warehouse_transfer_in'
      const transferInQty = inboundWH
        .filter(r => r.transactionType === 'TRANSFER_IN' || r.type === 'warehouse_transfer_in')
        .reduce((s, r) => s + (r.qty || 0), 0);

      // ── Outbound filter for this warehouse + period ───────────
      const outboundWH = outbound.filter(r =>
        r.itemId === iid &&
        r.date >= monthStart && r.date <= monthEnd &&
        (r.warehouseId || WAREHOUSE_MAIN_ID) === wh
      );

      // Issue OUT: transactionType === 'ISSUE' OR outboundType === 'BRANCH_USAGE' (legacy)
      // Excludes transfer-out records
      const issueQty = outboundWH
        .filter(r =>
          r.transactionType === 'ISSUE' ||
          (r.outboundType === 'BRANCH_USAGE' && r.transactionType !== 'TRANSFER_OUT' && r.type !== 'warehouse_transfer_out')
        )
        .reduce((s, r) => s + (r.qty || 0), 0);

      // Transfer OUT: transactionType === 'TRANSFER_OUT' OR type === 'warehouse_transfer_out'
      const transferOutQty = outboundWH
        .filter(r => r.transactionType === 'TRANSFER_OUT' || r.type === 'warehouse_transfer_out')
        .reduce((s, r) => s + (r.qty || 0), 0);

      // ── Closing Balance = Opening + Purchases + TransferIn - Issues - TransferOut ──
      const closingQty = openQty + purchaseQty + transferInQty - issueQty - transferOutQty;

      // ── Actual qty (from inventory count or snapshot) ─────────
      let actualQty = null;
      if (isLocked) {
        const snapRow = (snapshot?.rows || []).find(r => r.itemId === iid);
        actualQty = snapRow?.actualQty ?? null;
      } else {
        const invRec = (inventory || []).find(x => x.itemId === iid && (x.warehouseId || WAREHOUSE_MAIN_ID) === wh);
        if (invRec?.actualQty !== undefined) actualQty = invRec.actualQty;
      }

      const diff     = actualQty !== null ? actualQty - closingQty : null;
      const unitCost = item.cost || 0;

      return {
        itemId: iid,
        itemName: item.name,
        uom:      item.uom || '',
        unitCost,
        openQty,
        purchaseQty,    // وارد (مشتريات)
        purchaseVal,
        transferInQty,  // تحويل وارد
        issueQty,       // منصرف
        transferOutQty, // تحويل صادر
        closingQty,     // رصيد آخر المدة
        actualQty,
        diff,
        // legacy aliases for backward-compat with print/snapshot code
        inQty:  purchaseQty + transferInQty,
        outQty: issueQty + transferOutQty,
        bookQty: closingQty,
      };
    });
  }, [items, openingMap, inbound, outbound, monthStart, monthEnd, isLocked, snapshot, inventory, selWarehouseId]);

  // ── إجماليات ──────────────────────────────────────────────────
  const T = useMemo(() => monthRows.reduce((acc, r) => ({
    openQty:       acc.openQty       + r.openQty,
    purchaseQty:   acc.purchaseQty   + (r.purchaseQty  || 0),
    purchaseVal:   acc.purchaseVal   + (r.purchaseVal   || 0),
    transferInQty: acc.transferInQty + (r.transferInQty || 0),
    issueQty:      acc.issueQty      + (r.issueQty      || 0),
    transferOutQty:acc.transferOutQty+ (r.transferOutQty|| 0),
    closingQty:    acc.closingQty    + r.closingQty,
    actualQty:     acc.actualQty     + (r.actualQty ?? 0),
    shortVal:      acc.shortVal      + (r.diff!==null && r.diff<-0.001 ? Math.abs(r.diff)*(r.unitCost||0) : 0),
    inQty:   acc.inQty   + (r.purchaseQty||0) + (r.transferInQty||0),
    outQty:  acc.outQty  + (r.issueQty||0)    + (r.transferOutQty||0),
    bookQty: acc.bookQty + r.closingQty,
    inVal:   acc.inVal   + (r.purchaseVal||0),
  }), {
    openQty:0, purchaseQty:0, purchaseVal:0, transferInQty:0,
    issueQty:0, transferOutQty:0, closingQty:0, actualQty:0, shortVal:0,
    inQty:0, outQty:0, bookQty:0, inVal:0,
  }),
  [monthRows]);

  const shortCount = monthRows.filter(r => r.diff !== null && r.diff < -0.001).length;
  const overCount  = monthRows.filter(r => r.diff !== null && r.diff > 0.001).length;
  const missingActual = monthRows.filter(r => r.actualQty === null).length;

  // ── الترحيل النهائي ───────────────────────────────────────────
  const handleFinalPost = () => {
    if (missingActual > 0) {
      showMsg(`❌ يوجد ${missingActual} صنف بدون رصيد فعلي — أدخل جميع الكميات أولاً`);
      setConfirmPost(false);
      return;
    }

    const closingRows = monthRows.map(r => ({
      itemId:     r.id,
      itemName:   r.name,
      uom:        r.uom,
      openQty:    r.openQty,
      inQty:      r.inQty,
      outQty:     r.outQty,
      bookQty:    r.bookQty,
      actualQty:  r.actualQty,
      diff:       r.diff,
      unitCost:   r.unitCost,
      closingQty: r.actualQty,
    }));

    const newSnapshot = {
      monthKey,
      monthName,
      postedAt: new Date().toISOString(),
      postedBy: currentUser,
      rows: monthRows.map(r => ({ itemId: r.id, actualQty: r.actualQty })),
      closingRows,
    };

    // ── Build next-month opening balances ───────────────────────
    const nextOpeningRows = closingRows.map(r => ({
      itemId:    r.itemId,
      openQty:   r.closingQty,
      openValue: r.closingQty * r.unitCost,
    }));

    // ── ATOMIC: periods snapshot + balances in one commit ────────
    commitInventoryClose({
      periodsUpdater:  prev => [...(prev || []).filter(p => p.monthKey !== monthKey), newSnapshot],
      balancesUpdater: prev => ({ ...prev, _monthly: nextOpeningRows }),
    });

    addLog?.({ userName: currentUser, action: 'finance', module: 'warehouse',
      recordId: `SNAP-${monthKey}`,
      description: `ترحيل نهائي مخزون: ${monthName} — ${monthRows.length} صنف — عجز: ${shortCount} / زيادة: ${overCount}` });

    setConfirmPost(false);

    // ── انتقل تلقائياً للشهر التالي ──────────────────────────────
    let nextMonth = selMonth + 1, nextYear = selYear;
    if (nextMonth > 12) { nextMonth = 1; nextYear++; }
    setSelMonth(nextMonth);
    setSelYear(nextYear);

    showMsg(`✅ تم الترحيل النهائي لشهر ${monthName} — تم الانتقال لشهر ${MONTH_NAMES_AR[nextMonth-1]} ${nextYear}`);
  };

  // ── توليد PDF لشهر محدد ──────────────────────────────────────
  const printMonthPdf = (p) => {
    const rows = p.closingRows || [];
    const totIn    = rows.reduce((s,r) => s + r.inQty, 0);
    const totOut   = rows.reduce((s,r) => s + r.outQty, 0);
    const totOpen  = rows.reduce((s,r) => s + r.openQty, 0);
    const totBook  = rows.reduce((s,r) => s + r.bookQty, 0);
    const totAct   = rows.reduce((s,r) => s + (r.actualQty||0), 0);
    const totDiff  = rows.reduce((s,r) => s + (r.diff||0), 0);
    const shortVal = rows.filter(r=>r.diff<-0.001).reduce((s,r)=>s+Math.abs(r.diff)*r.unitCost,0);
    const shortCnt = rows.filter(r=>r.diff<-0.001).length;
    const overCnt  = rows.filter(r=>r.diff>0.001).length;

    const fmtN = (v, d=3) => v !== null && v !== undefined ? (+v).toFixed(d) : '—';
    const fmtMoney = (v) => v !== null && v !== undefined ? (+v).toLocaleString('ar-EG', {minimumFractionDigits:2}) : '—';
    const diffColor = (d) => d === null ? '#6b7280' : d < -0.001 ? '#dc2626' : d > 0.001 ? '#059669' : '#374151';

    const css = [
      "@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');",
      "* { box-sizing:border-box; margin:0; padding:0; }",
      "body { font-family:'Cairo',sans-serif; background:#fff; color:#0f172a; direction:rtl; font-size:12px; }",
      ".page { padding:28px 32px; max-width:1100px; margin:0 auto; }",
      ".hdr { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:20px; padding-bottom:16px; border-bottom:2px solid #e5e7eb; }",
      ".brand { font-family:'Cairo',sans-serif; font-size:28px; font-weight:700; color:#2563eb; letter-spacing:-1px; }",
      ".brand-sub { font-size:10px; color:#6b7280; letter-spacing:0.15em; text-transform:uppercase; margin-top:2px; }",
      ".report-title { text-align:left; }",
      ".report-title h1 { font-size:18px; font-weight:900; color:#0f172a; margin-bottom:4px; }",
      ".report-title .meta { font-size:11px; color:#6b7280; }",
      ".report-title .locked { display:inline-flex; align-items:center; gap:5px; background:#f3f4f6; border:1px solid #d1d5db; border-radius:20px; padding:3px 10px; font-size:10px; color:#374151; font-weight:700; margin-top:6px; }",
      ".kpis { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:20px; }",
      ".kpi { background:#f8fafc; border:1px solid #e5e7eb; border-radius:10px; padding:10px 12px; text-align:center; }",
      ".kpi-val { font-family:'Cairo',sans-serif; font-size:15px; font-weight:700; margin-bottom:3px; }",
      ".kpi-lbl { font-size:10px; color:#6b7280; font-weight:700; }",
      ".kpi.green .kpi-val { color:#059669; }",
      ".kpi.red .kpi-val { color:#dc2626; }",
      ".kpi.blue .kpi-val { color:#2563eb; }",
      ".kpi.purple .kpi-val { color:#7c3aed; }",
      ".kpi.orange .kpi-val { color:#d97706; }",
      "table { width:100%; border-collapse:collapse; font-size:11px; }",
      "thead tr { background:#1e3a8a; color:#fff; }",
      "thead th { padding:9px 8px; text-align:center; font-weight:700; font-size:10.5px; }",
      "thead th:first-child { text-align:right; padding-right:12px; }",
      "tbody tr:nth-child(even) { background:#f8fafc; }",
      "tbody tr:hover { background:#eff6ff; }",
      "td { padding:8px 8px; border-bottom:1px solid #e5e7eb; }",
      "td.name { font-weight:700; color:#0f172a; }",
      "td.mono { font-family:'Cairo',sans-serif; font-weight:700; text-align:center; }",
      "td.green { color:#059669; } td.red { color:#dc2626; } td.blue { color:#2563eb; } td.gray { color:#9ca3af; }",
      ".tfoot-row { background:#1e3a8a !important; color:#fff; font-weight:900; }",
      ".tfoot-row td { border:none; color:#fff !important; }",
      ".badge { display:inline-block; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:800; }",
      ".badge.red { background:#fee2e2; color:#dc2626; }",
      ".badge.green { background:#d1fae5; color:#059669; }",
      ".badge.gray { background:#f3f4f6; color:#6b7280; }",
      ".footer { margin-top:20px; padding-top:14px; border-top:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:center; }",
      ".footer-left { font-size:10px; color:#9ca3af; }",
      ".footer-right { font-family:'Cairo',sans-serif; font-size:10px; color:#6b7280; }",
      ".powered { font-size:9px; color:#d1d5db; margin-top:2px; }",
      "@media print { body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } .page { padding:15px 18px; } .no-print { display:none; } }",
    ].join('\n');

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8"/>
<title>تقرير مخزون — ${p.monthName}</title>
<style>${css}</style>
</head>
<body>
<div class="page">


  <!-- زر طباعة -->
  <div class="no-print" style="text-align:left;margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 20px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer;">🖨️ طباعة / حفظ PDF</button>
  </div>

  <!-- Header -->
  <div class="hdr">
    <div>
      <div class="brand">Costify POS</div>
      <div class="brand-sub">Master the Menu · Control the Cash</div>
      <div style="margin-top:6px;font-size:10px;color:#9ca3af;">Control Your Costs. Grow Your Profit.</div>
    </div>
    <div class="report-title">
      <h1>📊 تقرير المخزون الشهري</h1>
      <div class="meta">شهر: <strong>${p.monthName}</strong></div>
      <div class="locked">🔒 مرحَّل بتاريخ ${new Date(p.postedAt).toLocaleDateString('ar-EG')} بواسطة ${p.postedBy}</div>
    </div>
  </div>

  <!-- KPIs -->
  <div class="kpis">
    <div class="kpi blue"><div class="kpi-val">${fmtN(totOpen,2)}</div><div class="kpi-lbl">📦 رصيد أول المدة</div></div>
    <div class="kpi green"><div class="kpi-val">${fmtN(totIn,2)}</div><div class="kpi-lbl">📥 إجمالي الوارد</div></div>
    <div class="kpi orange"><div class="kpi-val">${fmtN(totOut,2)}</div><div class="kpi-lbl">📤 إجمالي المنصرف</div></div>
    <div class="kpi blue"><div class="kpi-val">${fmtN(totBook,2)}</div><div class="kpi-lbl">📋 الرصيد الدفتري</div></div>
    <div class="kpi purple"><div class="kpi-val">${fmtN(totAct,2)}</div><div class="kpi-lbl">✅ الرصيد الفعلي</div></div>
  </div>
  ${shortCnt > 0 || overCnt > 0 ? `
  <div style="display:flex;gap:12px;margin-bottom:16px;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;align-items:center;">
    <span style="font-size:18px;">⚠️</span>
    <div>
      ${shortCnt > 0 ? `<span style="font-weight:800;color:#dc2626;margin-left:16px;">عجز: ${shortCnt} صنف — قيمة: ${fmtMoney(shortVal)} ج.م</span>` : ''}
      ${overCnt  > 0 ? `<span style="font-weight:800;color:#d97706;">زيادة: ${overCnt} صنف</span>` : ''}
    </div>
  </div>` : `
  <div style="margin-bottom:16px;padding:10px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;font-weight:800;color:#059669;font-size:12px;">
    ✅ لا يوجد عجز أو زيادة في هذا الشهر
  </div>`}

  <!-- الجدول -->
  <table>
    <thead>
      <tr>
        <th style="text-align:right;min-width:130px;">الخامة</th>
        <th>الوحدة</th>
        <th>أول المدة</th>
        <th>وارد (مشتريات)</th>
        <th>تحويل وارد</th>
        <th>منصرف</th>
        <th>تحويل صادر</th>
        <th>رصيد آخر المدة</th>
        <th>الفعلي</th>
        <th>الفرق</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r,i) => {
        const isShort = r.diff !== null && r.diff < -0.001;
        const isOver  = r.diff !== null && r.diff > 0.001;
        const diffVal = r.diff !== null ? Math.abs(r.diff) * r.unitCost : null;
        return `
        <tr>
          <td class="name">${r.itemName}</td>
          <td class="mono gray">${r.uom}</td>
          <td class="mono blue">${fmtN(r.openQty)}</td>
          <td class="mono green">${fmtN(r.purchaseQty)}</td>
          <td class="mono green">${fmtN(r.transferInQty)}</td>
          <td class="mono red">${fmtN(r.issueQty)}</td>
          <td class="mono red">${fmtN(r.transferOutQty)}</td>
          <td class="mono" style="font-weight:900;">${fmtN(r.closingQty)}</td>
          <td class="mono" style="color:#7c3aed;font-weight:900;">${fmtN(r.actualQty)}</td>
          <td class="mono" style="color:${diffColor(r.diff)};font-weight:900;">${r.diff !== null ? (r.diff > 0 ? '+' : '') + fmtN(r.diff) : '—'}</td>
          <td class="mono" style="color:${isShort ? '#dc2626' : isOver ? '#059669' : '#9ca3af'};font-size:10px;">
            ${diffVal !== null && Math.abs(r.diff) > 0.001 ? fmtMoney(diffVal) + ' ج.م' : '—'}
          </td>
          <td style="text-align:center;">
            ${r.actualQty === null
              ? '<span class="badge gray">لم يُدخل</span>'
              : isShort
              ? '<span class="badge red">عجز</span>'
              : isOver
              ? '<span class="badge green">زيادة</span>'
              : '<span class="badge green">✓ مطابق</span>'}
          </td>
        </tr>`;
      }).join('')}
      <!-- صف الإجمالي -->
      <tr class="tfoot-row">
        <td class="name" colspan="2">الإجمالي</td>
        <td class="mono" style="text-align:center;">${fmtN(totOpen,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totIn,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totOut,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totBook,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totAct,2)}</td>
        <td class="mono" style="text-align:center;color:${totDiff < -0.001 ? '#fca5a5' : totDiff > 0.001 ? '#6ee7b7' : '#fff'};">${(totDiff > 0 ? '+' : '') + fmtN(totDiff,2)}</td>
        <td class="mono" style="text-align:center;color:#fca5a5;">${shortVal > 0 ? fmtMoney(shortVal) + ' ج.م' : '—'}</td>
        <td></td>
      </tr>
    </tbody>
  </table>

  <!-- Footer -->
  <div class="footer">
    <div class="footer-left">
      <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')} — ${new Date().toLocaleTimeString('ar-EG')}</div>
      <div class="powered">powered by Ashraf Magdy</div>
    </div>
    <div class="footer-right">Costify POS · تقرير مخزون ${p.monthName}</div>
  </div>

</div>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=1200,height=900,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 800);
  };

  return (
    <div>
      {/* رسالة نجاح */}
      {successMsg && (
        <div style={{ padding:'10px 16px', borderRadius:9, marginBottom:14,
          background:'rgba(31,212,160,0.1)', border:'1px solid rgba(31,212,160,0.3)',
          color:'var(--green)', fontWeight:700, fontSize:13 }}>
          {successMsg}
        </div>
      )}

      {/* ── شريط اختيار الشهر ── */}
      <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:18, flexWrap:'wrap' }}>
        <span style={{ fontSize:13, fontWeight:800, color:'var(--text2)' }}>📅 الشهر:</span>
                  {/* فلتر المخزن */}
          <select className="form-select" value={selWarehouseId}
            onChange={e => setSelWarehouseId(e.target.value)}
            style={{ minWidth:160, fontWeight:700 }}>
            {(warehouses||[]).map(w=>(
              <option key={w.id} value={w.id}>
                {w.type==='main'?'🏭':'🏪'} {w.name}
              </option>
            ))}
          </select>

          <select className="form-select" style={{ width:130 }} value={selMonth}
          onChange={e => { setSelMonth(+e.target.value); setConfirmPost(false); }}>
          {MONTH_NAMES_AR.map((n, i) => <option key={i+1} value={i+1}>{n}</option>)}
        </select>
        <select className="form-select" style={{ width:100 }} value={selYear}
          onChange={e => { setSelYear(+e.target.value); setConfirmPost(false); }}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>

        {/* badge حالة الشهر */}
        {isLocked ? (
          <span style={{ padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:800,
            background:'rgba(124,58,237,0.12)', color:'var(--purple)',
            border:'1px solid rgba(124,58,237,0.3)' }}>
            🔒 مرحَّل — {new Date(snapshot.postedAt).toLocaleDateString('ar-EG')} بواسطة {snapshot.postedBy}
          </span>
        ) : (
          <span style={{ padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:800,
            background:'rgba(31,212,160,0.1)', color:'var(--green)',
            border:'1px solid rgba(31,212,160,0.3)' }}>
            🟢 مفتوح
          </span>
        )}

        <div style={{ flex:1 }} />

        {/* زر الترحيل النهائي */}
        {!isLocked && (
          <button onClick={() => setConfirmPost(true)}
            style={{ padding:'9px 22px', borderRadius:9, border:'none', cursor:'pointer',
              background: missingActual > 0
                ? 'var(--surface2)'
                : 'linear-gradient(135deg,#7c3aed,#5b21b6)',
              color: missingActual > 0 ? 'var(--text3)' : '#fff',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13,
              boxShadow: missingActual > 0 ? 'none' : '0 2px 12px rgba(124,58,237,0.35)',
              transition:'all 0.2s' }}>
            🔒 ترحيل نهائي
            {missingActual > 0 && <span style={{ fontSize:10, marginRight:6 }}>({missingActual} ناقص)</span>}
          </button>
        )}
      </div>

      {/* ── KPIs ── */}
      <KpiRow kpis={[
        { icon:'📦', label:'رصيد أول المدة',  value: fmt(T.openQty, 2),   color:'blue'   },
        { icon:'📥', label:'الوارد',           value: fmtC(T.inVal),       color:'green'  },
        { icon:'📤', label:'المنصرف',          value: fmt(T.outQty, 2),    color:'orange' },
        { icon:'📊', label:'الرصيد الدفتري',  value: fmt(T.bookQty, 2),   color:'blue'   },
        { icon:'⚠️', label:'عجز / زيادة',     value: `${shortCount} / ${overCount}`, color: shortCount > 0 ? 'red' : 'green' },
      ]} />

      {/* ── الجدول ── */}
      <div className="card">
        {!isLocked && (
          <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14, padding:'8px 12px',
            background:'var(--surface2)', borderRadius:8 }}>
            💡 الرصيد الفعلي يُحدَّث تلقائياً من تبويب <strong>الجرد</strong> — أدخل الكميات هناك واضغط "حفظ الجرد" وسيظهر هنا فوراً
          </div>
        )}
        <div className="table-wrap" style={{ overflowX:'auto' }}>
          <table style={{ minWidth:1050 }}>
            <thead>
              <tr>
                <th style={{ minWidth:140 }}>الخامة</th>
                <th style={{ textAlign:'center' }}>الوحدة</th>
                <th style={{ textAlign:'center', background:'rgba(91,164,245,0.08)', color:'var(--blue)', fontWeight:800 }}>أول المدة</th>
                <th style={{ textAlign:'center', background:'rgba(31,212,160,0.08)', color:'var(--green)', fontWeight:800 }}>وارد (مشتريات)</th>
                <th style={{ textAlign:'center', background:'rgba(31,212,160,0.06)', color:'#0891b2', fontWeight:800 }}>تحويل وارد</th>
                <th style={{ textAlign:'center', background:'rgba(240,82,82,0.08)', color:'var(--red)', fontWeight:800 }}>منصرف</th>
                <th style={{ textAlign:'center', background:'rgba(240,82,82,0.06)', color:'#e11d48', fontWeight:800 }}>تحويل صادر</th>
                <th style={{ textAlign:'center', background:'rgba(245,166,35,0.10)', color:'var(--accent)', fontWeight:900, minWidth:110 }}>رصيد آخر المدة</th>
                <th style={{ textAlign:'center', background:'rgba(167,139,250,0.08)', minWidth:100 }}>
                  الفعلي (من الجرد)
                </th>
                <th style={{ textAlign:'center' }}>الشورت/الأوفر</th>
                <th style={{ textAlign:'center' }}>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {monthRows.map(r => {
                const isShort = r.diff !== null && r.diff < -0.001;
                const isOver  = r.diff !== null && r.diff > 0.001;
                return (
                  <tr key={r.id} style={{ background: isShort ? 'rgba(240,82,82,0.04)' : isOver ? 'rgba(31,212,160,0.04)' : 'transparent' }}>
                    <td className="td-main">{r.itemName}</td>
                    <td style={{ textAlign:'center', fontSize:11, color:'var(--text3)' }}>{r.uom}</td>
                    {/* أول المدة */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(91,164,245,0.05)', color:'var(--blue)', fontWeight:700 }}>
                      {fmt(r.openQty, 3)}
                    </td>
                    {/* وارد (مشتريات) */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(31,212,160,0.05)', color:'var(--green)', fontWeight:700 }}>
                      {r.purchaseQty > 0 ? fmt(r.purchaseQty, 3) : <span style={{color:'var(--text3)'}}>—</span>}
                    </td>
                    {/* تحويل وارد */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(31,212,160,0.03)', color:'#0891b2', fontWeight:700 }}>
                      {(r.transferInQty||0) > 0 ? fmt(r.transferInQty, 3) : <span style={{color:'var(--text3)'}}>—</span>}
                    </td>
                    {/* منصرف */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(240,82,82,0.05)', color:'var(--red)', fontWeight:700 }}>
                      {(r.issueQty||0) > 0 ? fmt(r.issueQty, 3) : <span style={{color:'var(--text3)'}}>—</span>}
                    </td>
                    {/* تحويل صادر */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(240,82,82,0.03)', color:'#e11d48', fontWeight:700 }}>
                      {(r.transferOutQty||0) > 0 ? fmt(r.transferOutQty, 3) : <span style={{color:'var(--text3)'}}>—</span>}
                    </td>
                    {/* رصيد آخر المدة */}
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(245,166,35,0.08)', fontWeight:900, fontSize:14,
                      color: (r.closingQty||0) < 0 ? 'var(--red)' : 'var(--accent)' }}>
                      {fmt(r.closingQty, 3)}
                    </td>
                    {/* الفعلي */}
                    <td style={{ background:'rgba(167,139,250,0.04)', textAlign:'center' }}>
                      <span className="td-mono" style={{ display:'block', fontWeight:900,
                        color: r.actualQty !== null ? 'var(--purple)' : 'var(--text3)' }}>
                        {r.actualQty !== null ? fmt(r.actualQty, 3) : '—'}
                      </span>
                    </td>
                    {/* الشورت/الأوفر */}
                    <td className="td-mono" style={{ textAlign:'center', fontWeight:900,
                      color: isShort?'var(--red)':isOver?'var(--green)':'var(--text3)' }}>
                      {r.diff !== null ? (r.diff > 0 ? '+' : '') + fmt(r.diff,3) : '—'}
                    </td>
                    {/* الحالة */}
                    <td style={{ textAlign:'center' }}>
                      {r.actualQty === null
                        ? <Badge text="لم يُدخل" color="gray" />
                        : isShort ? <Badge text={`عجز`}   color="red"   />
                        : isOver  ? <Badge text={`زيادة`} color="green" />
                        : <Badge text="✓ مطابق" color="blue" />}
                    </td>
                  </tr>
                );
              })}
              {/* صف الإجمالي */}
                <tr className="totals-row">
                  <td colSpan={2} className="td-main">الإجمالي</td>
                  <td className="td-mono" style={{ textAlign:'center', color:'var(--blue)' }}>{fmt(T.openQty, 2)}</td>
                  <td className="td-mono" style={{ textAlign:'center', color:'var(--green)', fontWeight:900 }}>
                    {fmt(monthRows.reduce((s,r)=>s+r.purchaseQty,0), 2)}
                  </td>
                  <td className="td-mono" style={{ textAlign:'center', color:'#0891b2', fontWeight:900 }}>
                    {fmt(monthRows.reduce((s,r)=>s+r.transferInQty,0), 2)}
                  </td>
                  <td className="td-mono" style={{ textAlign:'center', color:'var(--red)', fontWeight:900 }}>
                    {fmt(monthRows.reduce((s,r)=>s+r.issueQty,0), 2)}
                  </td>
                  <td className="td-mono" style={{ textAlign:'center', color:'#e11d48', fontWeight:900 }}>
                    {fmt(monthRows.reduce((s,r)=>s+r.transferOutQty,0), 2)}
                  </td>
                  <td className="td-mono" style={{ textAlign:'center', color:'var(--accent)', fontWeight:900, fontSize:14 }}>
                    {fmt(monthRows.reduce((s,r)=>s+r.closingQty,0), 2)}
                  </td>
                  <td className="td-mono" style={{ textAlign:'center', color:'var(--purple)', fontWeight:900 }}>
                    {fmt(monthRows.filter(r=>r.actualQty!==null).reduce((s,r)=>s+r.actualQty,0), 2)}
                  </td>
                  <td colSpan={2} className="td-mono" style={{ textAlign:'center', color:'var(--red)', fontWeight:900 }}>
                    {T.shortVal > 0 ? `خسارة عجز: ${fmtC(T.shortVal)}` : '✅ لا خسائر'}
                  </td>
                </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ── أرشيف الأشهر المقفولة ── */}
      {(periods||[]).filter(p=>p.monthKey).length > 0 && (
        <div className="card" style={{ marginTop:16 }}>
          <div style={{ fontSize:14, fontWeight:800, marginBottom:12 }}>📁 أرشيف الأشهر المرحَّلة</div>
          <div className="table-wrap">
            <table style={{ minWidth:600 }}>
              <thead><tr>
                <th>الشهر</th>
                <th style={{ textAlign:'center' }}>الوارد</th>
                <th style={{ textAlign:'center' }}>المنصرف</th>
                <th style={{ textAlign:'center' }}>رصيد الإغلاق</th>
                <th style={{ textAlign:'center' }}>عجز</th>
                <th>تاريخ الترحيل</th>
                <th>بواسطة</th>
                <th style={{ textAlign:'center' }}>تقرير</th>
              </tr></thead>
              <tbody>
                {[...(periods||[])].filter(p=>p.monthKey)
                  .sort((a,b)=>b.monthKey.localeCompare(a.monthKey))
                  .map((p,i) => {
                    const totIn    = (p.closingRows||[]).reduce((s,r)=>s+r.inQty,0);
                    const totOut   = (p.closingRows||[]).reduce((s,r)=>s+r.outQty,0);
                    const totClose = (p.closingRows||[]).reduce((s,r)=>s+r.closingQty,0);
                    const totShort = (p.closingRows||[]).filter(r=>r.diff<-0.001).length;
                    const isActive = p.monthKey === monthKey;
                    return (
                      <tr key={p.monthKey} style={{
                        background: isActive ? 'rgba(124,58,237,0.06)' : i%2===0 ? 'transparent' : 'var(--surface2)',
                        cursor:'pointer',
                      }} onClick={() => {
                        const [y,m] = p.monthKey.split('-');
                        setSelYear(+y); setSelMonth(+m);
                      }}>
                        <td className="td-main">
                          {p.monthName}
                          {isActive && <span style={{ marginRight:6, fontSize:10, color:'var(--purple)', fontWeight:700 }}>← الحالي</span>}
                        </td>
                        <td className="td-mono" style={{ textAlign:'center', color:'var(--green)' }}>{fmt(totIn,2)}</td>
                        <td className="td-mono" style={{ textAlign:'center', color:'var(--red)' }}>{fmt(totOut,2)}</td>
                        <td className="td-mono" style={{ textAlign:'center', fontWeight:900 }}>{fmt(totClose,2)}</td>
                        <td style={{ textAlign:'center' }}>
                          {totShort > 0
                            ? <Badge text={`${totShort} بند`} color="red" />
                            : <Badge text="لا عجز" color="green" />}
                        </td>
                        <td style={{ fontSize:11, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>
                          {new Date(p.postedAt).toLocaleDateString('ar-EG')}
                        </td>
                        <td style={{ fontSize:12 }}>{p.postedBy}</td>
                        <td onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => printMonthPdf(p)}
                            style={{
                              padding:'4px 12px', borderRadius:7, border:'none',
                              background:'linear-gradient(135deg,#dc2626,#b91c1c)',
                              color:'#fff', fontFamily:'Cairo,sans-serif',
                              fontWeight:800, fontSize:11, cursor:'pointer',
                              display:'flex', alignItems:'center', gap:4,
                              boxShadow:'0 2px 8px rgba(220,38,38,0.3)',
                              whiteSpace:'nowrap',
                            }}>
                            🖨️ PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ تأكيد الترحيل النهائي ══ */}
      {confirmPost && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex',
          alignItems:'center', justifyContent:'center', zIndex:9999, padding:20 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:460, width:'92%', border:'2px solid rgba(124,58,237,0.4)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:44, marginBottom:10 }}>🔒</div>
              <div style={{ fontSize:18, fontWeight:900, marginBottom:6 }}>ترحيل نهائي</div>
              <div style={{ fontSize:14, color:'var(--purple)', fontWeight:800 }}>{monthName}</div>
            </div>
            <div style={{ padding:'12px 16px', borderRadius:10,
              background:'rgba(240,82,82,0.07)', border:'1px solid rgba(240,82,82,0.25)',
              fontSize:13, color:'var(--text2)', marginBottom:16, lineHeight:1.8 }}>
              ⚠️ <strong>هل أنت متأكد؟</strong><br/>
              بعد الترحيل النهائي:
              <ul style={{ margin:'6px 0 0 0', paddingRight:18, fontSize:12 }}>
                <li>يتم قفل شهر {monthName} ولا يمكن تعديله</li>
                <li>يتم ترحيل رصيد الإغلاق تلقائياً كرصيد أول المدة للشهر التالي</li>
                <li>يُحفظ تقرير الجرد كـ snapshot ثابت</li>
              </ul>
            </div>
            {missingActual > 0 && (
              <div style={{ padding:'10px 14px', borderRadius:9,
                background:'rgba(240,82,82,0.1)', color:'var(--red)',
                fontWeight:800, fontSize:13, marginBottom:14 }}>
                🚫 يوجد {missingActual} صنف بدون رصيد فعلي — أكمل الإدخال أولاً
              </div>
            )}
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={handleFinalPost} disabled={missingActual > 0}
                style={{ padding:'11px 32px', borderRadius:9, border:'none', cursor: missingActual>0?'not-allowed':'pointer',
                  background: missingActual>0 ? 'var(--surface2)' : 'linear-gradient(135deg,#7c3aed,#5b21b6)',
                  color: missingActual>0 ? 'var(--text3)' : '#fff',
                  fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14,
                  boxShadow: missingActual>0 ? 'none' : '0 3px 14px rgba(124,58,237,0.4)' }}>
                ✅ نعم، رحّل الآن
              </button>
              <button onClick={() => setConfirmPost(false)}
                style={{ padding:'11px 24px', borderRadius:9, border:'1px solid var(--border2)',
                  background:'var(--surface2)', color:'var(--text2)',
                  fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// المكوّن الرئيسي
// ══════════════════════════════════════════════════════════════════

export default withErrorBoundary(StockReportTab, 'StockReportTab');