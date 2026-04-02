/**
 * InventoryCountModule.jsx
 * ══════════════════════════════════════════════════════════════════
 * نظام الجرد الاحترافي — يدعم:
 *   • الترحيل المؤقت (Simulation) — لا يغير المخزون الفعلي
 *   • الترحيل النهائي — يطبق الفروقات بشكل دائم (شهر كامل فقط)
 *   • الأرشيف المحاسبي مع PDF
 * ══════════════════════════════════════════════════════════════════
 */

import { useState, useMemo, useCallback } from 'react';
import { useShallow }          from 'zustand/react/shallow';
import {
  useInventoryStore,
  useStockLedger,
  useDraftAdjustments,
  useInventoryArchive,
  buildVarianceRows,
  isFullMonth,
  firstDayOfMonth,
  lastDayOfMonth,
  formatMonthLabel,
  computeSimulatedStock,
} from '../../stores/useInventoryStore';
import { useStockStore, WAREHOUSE_MAIN_ID, computeWarehouseStock } from '../../stores/useStockStore';
import { useWarehouseStore }   from '../../stores/useWarehouseStore';
import { useCatalogStore }     from '../../stores';
import { useModal }            from '../../components/GlobalModal';
import { useToastNotify }      from '../../hooks/useToastNotify';
import { withErrorBoundary }   from '../../components/ErrorBoundary';
import { fmtC, fmt }           from '../../utils/helpers';

const sn = v => (isFinite(+v) ? +v : 0);

// ── Status config ─────────────────────────────────────────────────
const STATUS = {
  draft:      { label: 'مسودة',        color: 'var(--text3)',   bg: 'var(--surface2)',           icon: '📝' },
  simulated:  { label: 'محاكاة مؤقتة', color: 'var(--orange)',  bg: 'rgba(234,88,12,0.07)',      icon: '🔄' },
  final:      { label: 'مؤرشف نهائي',  color: 'var(--green)',   bg: 'rgba(22,163,74,0.07)',      icon: '✅' },
};

// ── Field wrapper ─────────────────────────────────────────────────
function F({ label, required, error, children, hint }) {
  return (
    <div style={{ marginBottom: 14 }}>
      {label && (
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', marginBottom: 4 }}>
          {label}{required && <span style={{ color: 'var(--red)', marginRight: 3 }}>*</span>}
        </div>
      )}
      {children}
      {hint  && <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>{hint}</div>}
      {error && <div style={{ fontSize: 10, color: 'var(--red)', fontWeight: 700, marginTop: 3 }}>{error}</div>}
    </div>
  );
}

// ── Variance badge ────────────────────────────────────────────────
function VarBadge({ variance }) {
  if (variance === null || variance === undefined) return <span style={{ color: 'var(--text3)' }}>—</span>;
  const color = variance < -0.001 ? 'var(--red)' : variance > 0.001 ? 'var(--green)' : 'var(--text3)';
  const icon  = variance < -0.001 ? '▼' : variance > 0.001 ? '▲' : '●';
  return (
    <span style={{ color, fontWeight: 800, fontFamily: "'Cairo',sans-serif", fontSize: 12 }}>
      {icon} {variance > 0 ? '+' : ''}{fmt(variance)}
    </span>
  );
}

// ════════════════════════════════════════════════════════════════════
function InventoryCountModule({ addLog, currentUser }) {
  const modal  = useModal();
  const notify = useToastNotify();

  // ── Stores ────────────────────────────────────────────────────
  const { counts, createCount, updateCountItems,
          simulateInventory, revertSimulation,
          finalizeInventory, deleteCount } = useInventoryStore(
    useShallow(s => ({
      counts:           s.counts,
      createCount:      s.createCount,
      updateCountItems: s.updateCountItems,
      simulateInventory:s.simulateInventory,
      revertSimulation: s.revertSimulation,
      finalizeInventory:s.finalizeInventory,
      deleteCount:      s.deleteCount,
    }))
  );

  const { warehouses } = useStockStore(useShallow(s => ({ warehouses: s.warehouses })));
  const { items }      = useCatalogStore(useShallow(s => ({ items: s.items })));
  const { inbound, outbound, balances } = useWarehouseStore(
    useShallow(s => ({ inbound: s.inbound, outbound: s.outbound, balances: s.balances }))
  );
  const archiveRecords = useInventoryArchive(s => s.records);
  const draftAdj       = useDraftAdjustments(s => s.adjustments);
  const ledger         = useStockLedger(s => s.ledger);

  // ── Local UI state ────────────────────────────────────────────
  const now = new Date();
  const [view,           setView]          = useState('list');   // 'list' | 'count' | 'archive'
  const [activeCountId,  setActiveCountId] = useState(null);
  const [editMap,        setEditMap]        = useState({});      // { itemId: string }
  const [simulationMode, setSimulationMode] = useState(false);
  const [newForm,        setNewForm]        = useState({
    warehouseId: WAREHOUSE_MAIN_ID,
    dateFrom:    firstDayOfMonth(now.getFullYear(), now.getMonth() + 1),
    dateTo:      lastDayOfMonth(now.getFullYear(),  now.getMonth() + 1),
  });
  const [newErrors,      setNewErrors]      = useState({});
  const [showNewPanel,   setShowNewPanel]   = useState(false);

  // ── Active count ──────────────────────────────────────────────
  const activeCount = useMemo(
    () => counts.find(c => c.id === activeCountId) || null,
    [counts, activeCountId]
  );

  // ── System qty (ledger + movements) per item for active warehouse ─
  const systemQtyMap = useMemo(() => {
    if (!activeCount) return {};
    const map = {};
    items.forEach(item => {
      // Try ledger first (newer system)
      const ledgerEntry = ledger.find(
        l => l.itemId === item.id && l.warehouseId === activeCount.warehouseId
      );
      if (ledgerEntry) {
        map[item.id] = sn(ledgerEntry.quantity);
      } else {
        // Fallback: compute from movements (backward compat)
        map[item.id] = computeWarehouseStock(
          activeCount.warehouseId, item.id, inbound, outbound, balances
        );
      }
    });
    return map;
  }, [activeCount, items, ledger, inbound, outbound, balances]);

  // ── Live variance rows (updated as user types) ─────────────────
  const liveRows = useMemo(() => {
    if (!activeCount) return [];
    const actualMap = {};
    items.forEach(item => {
      const v = editMap[item.id];
      if (v !== undefined) {
        actualMap[item.id] = v === '' ? undefined : sn(v);
      } else {
        const saved = activeCount.items.find(r => r.itemId === item.id);
        if (saved?.actualQty !== null && saved?.actualQty !== undefined) {
          actualMap[item.id] = sn(saved.actualQty);
        }
      }
    });
    return buildVarianceRows(items, systemQtyMap, actualMap);
  }, [activeCount, items, systemQtyMap, editMap]);

  // ── KPIs ──────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const filled = liveRows.filter(r => r.actualQty !== null);
    const short  = filled.filter(r => sn(r.variance) < -0.001);
    const over   = filled.filter(r => sn(r.variance) > 0.001);
    return {
      total:      items.length,
      filled:     filled.length,
      short:      short.length,
      over:       over.length,
      match:      filled.filter(r => Math.abs(sn(r.variance)) <= 0.001).length,
      shortVal:   short.reduce((s,r)  => s + Math.abs(sn(r.variance)) * r.unitCost, 0),
      overVal:    over.reduce((s,r)   => s + sn(r.variance) * r.unitCost, 0),
    };
  }, [liveRows, items]);

  // ── Create new count ──────────────────────────────────────────
  const handleCreateCount = () => {
    const e = {};
    if (!newForm.warehouseId) e.warehouseId = 'اختر المخزن';
    if (!newForm.dateFrom)    e.dateFrom    = 'التاريخ مطلوب';
    if (!newForm.dateTo)      e.dateTo      = 'التاريخ مطلوب';
    if (newForm.dateFrom > newForm.dateTo) e.dateTo = 'تاريخ النهاية يجب أن يكون بعد البداية';
    setNewErrors(e);
    if (Object.keys(e).length) return;

    // Build initial rows (all actualQty = null)
    const initRows = items.map(item => ({
      itemId:    item.id,
      itemName:  item.name,
      uom:       item.uom || '',
      unitCost:  sn(item.cost),
      systemQty: sn(systemQtyMap[item.id] ?? 0),
      actualQty: null,
      variance:  null,
    }));

    const count = createCount({
      warehouseId: newForm.warehouseId,
      dateFrom:    newForm.dateFrom,
      dateTo:      newForm.dateTo,
      items:       initRows,
      createdBy:   currentUser,
    });

    setActiveCountId(count.id);
    setEditMap({});
    setView('count');
    setShowNewPanel(false);
    addLog?.({ userName: currentUser, action: 'create', module: 'inventory_count',
      recordId: count.id, description: `جرد جديد: ${formatMonthLabel(newForm.dateFrom)}` });
  };

  // ── Save actual quantities ─────────────────────────────────────
  const handleSave = useCallback(() => {
    if (!activeCount) return;
    const updatedItems = liveRows.map(r => ({
      itemId:    r.itemId,
      itemName:  r.itemName,
      uom:       r.uom,
      unitCost:  r.unitCost,
      systemQty: r.systemQty,
      actualQty: r.actualQty,
      variance:  r.variance,
    }));
    updateCountItems(activeCount.id, updatedItems);
    setEditMap({});
    notify.saved('الجرد', 'حفظ');
  }, [activeCount, liveRows, updateCountItems, notify]);

  // ── Simulate ──────────────────────────────────────────────────
  const handleSimulate = () => {
    if (!activeCount) return;
    // Save first
    handleSave();
    try {
      simulateInventory(activeCount.id);
      setSimulationMode(true);
      notify.info?.('تم الترحيل المؤقت — التقارير تعرض الكميات بعد التسوية', '🔄 محاكاة');
      addLog?.({ userName: currentUser, action: 'finance', module: 'inventory_count',
        recordId: activeCount.id, description: `ترحيل مؤقت: ${formatMonthLabel(activeCount.dateFrom)}` });
    } catch (err) {
      modal.error(err.message, { title: 'خطأ في الترحيل المؤقت' });
    }
  };

  // ── Revert simulation ─────────────────────────────────────────
  const handleRevert = () => {
    if (!activeCount) return;
    modal.confirm({
      type:         'warning',
      title:        'التراجع عن الترحيل المؤقت',
      message:      'سيتم حذف تعديلات المحاكاة وعودة التقارير للأرقام الأصلية.',
      confirmLabel: 'تأكيد التراجع',
      onConfirm: () => {
        revertSimulation(activeCount.id);
        setSimulationMode(false);
        notify.info?.('تم التراجع — التقارير عادت للكميات الفعلية');
        addLog?.({ userName: currentUser, action: 'update', module: 'inventory_count',
          recordId: activeCount.id, description: `تراجع عن ترحيل مؤقت: ${formatMonthLabel(activeCount.dateFrom)}` });
      },
    });
  };

  // ── Final post ────────────────────────────────────────────────
  const handleFinalPost = () => {
    if (!activeCount) return;

    // Check full month first
    if (!isFullMonth(activeCount.dateFrom, activeCount.dateTo)) {
      const d = new Date(activeCount.dateFrom);
      const first = firstDayOfMonth(d.getFullYear(), d.getMonth()+1);
      const last  = lastDayOfMonth(d.getFullYear(),  d.getMonth()+1);
      modal.error(
        `الترحيل النهائي يتطلب شهراً كاملاً.\n\nالفترة الصحيحة: ${first} → ${last}\nالفترة المدخلة: ${activeCount.dateFrom} → ${activeCount.dateTo}`,
        { title: '❌ الفترة غير مكتملة' }
      );
      return;
    }

    const wh = warehouses.find(w => w.id === activeCount.warehouseId);
    modal.confirm({
      type:         'warning',
      title:        '🔒 ترحيل نهائي للجرد',
      message:      `سيتم اعتماد جرد "${formatMonthLabel(activeCount.dateFrom)}" للمخزن "${wh?.name}" رسمياً.\n\n• سيتغير المخزون الفعلي بشكل دائم\n• لا يمكن التعديل أو التراجع بعد الترحيل\n• سيتم إنشاء سجل أرشيف محاسبي`,
      confirmLabel: '✅ ترحيل نهائي',
      onConfirm:    () => {
        try {
          // Save latest changes first
          handleSave();
          const archive = finalizeInventory(activeCount.id, wh?.name || '', currentUser);
          setSimulationMode(false);
          setActiveCountId(null);
          setView('archive');
          notify.saved('الجرد', 'ترحيل نهائي');
          addLog?.({ userName: currentUser, action: 'finance', module: 'inventory_count',
            recordId: archive.id,
            description: `ترحيل نهائي جرد: ${archive.monthLabel} — ${wh?.name} — ${archive.snapshotData.totals.itemsCount} صنف` });
        } catch (err) {
          modal.error(err.message, { title: 'خطأ في الترحيل النهائي' });
        }
      },
    });
  };

  // ── Generate PDF ──────────────────────────────────────────────
  const handlePDF = useCallback((archiveRecord) => {
    const { warehouseName, dateFrom, dateTo, monthLabel, snapshotData, finalizedBy, finalizedAt } = archiveRecord;
    const { rows, totals } = snapshotData;
    const P = { navy:'#1e3a5f', green:'#16a34a', red:'#dc2626', amber:'#d97706', border:'#e2e8f0', stripe:'#f8fafc' };

    const rowsHtml = rows.map((r,i) => {
      const varColor = r.variance < -0.001 ? P.red : r.variance > 0.001 ? P.green : '#374151';
      const varStr   = r.variance === null ? '—'
        : (r.variance > 0 ? '+' : '') + r.variance.toFixed(3);
      return `<tr style="background:${i%2===1?P.stripe:'#fff'}">
        <td style="padding:8px 12px">${r.itemName}</td>
        <td style="padding:8px 12px;text-align:center">${r.uom}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif">${r.systemQty.toFixed(3)}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif">${r.actualQty !== null ? r.actualQty.toFixed(3) : '—'}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:800;color:${varColor}">${varStr}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif;color:${varColor}">${r.varianceValue !== null ? fmtC(r.varianceValue) : '—'}</td>
        <td style="padding:8px 12px;text-align:center;font-size:11px;color:${varColor}">
          ${r.variance < -0.001 ? '⬇ عجز' : r.variance > 0.001 ? '⬆ زيادة' : '✓ مطابق'}
        </td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>جرد أخر المدة — ${monthLabel}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',sans-serif;direction:rtl;background:#fff;color:#111;padding:24px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:16px;
  border-bottom:3px solid ${P.navy};margin-bottom:20px}
.title{font-size:22px;font-weight:900;color:${P.navy};margin-bottom:4px}
.sub{font-size:12px;color:#6b7280}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
.kpi-card{border-radius:10px;padding:12px;text-align:center;border:1px solid ${P.border}}
.kpi-lbl{font-size:10px;font-weight:700;color:#6b7280;margin-bottom:4px}
.kpi-val{font-size:18px;font-weight:900;font-family:'Cairo',sans-serif}
table{width:100%;border-collapse:collapse;font-size:12px}
thead tr{background:${P.navy}}
th{padding:10px 12px;color:#fff;font-weight:800;text-align:right}
td{border-bottom:1px solid ${P.border}}
.footer{margin-top:24px;display:flex;justify-content:space-between;
  border-top:1px solid ${P.border};padding-top:12px;font-size:10px;color:#9ca3af}
.stamp{border:1px dashed #cbd5e1;border-radius:8px;padding:16px 24px;text-align:center;flex:1;margin:0 6px;font-size:11px;color:#6b7280}
@media print{body{padding:10px}@page{margin:8mm 10mm;size:A4 portrait}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="title">📋 جرد أخر المدة — ${monthLabel}</div>
    <div class="sub">المخزن: ${warehouseName} | الفترة: ${dateFrom} → ${dateTo}</div>
    <div class="sub">بواسطة: ${finalizedBy} | ${new Date(finalizedAt).toLocaleDateString('ar-EG')}</div>
  </div>
  <div style="text-align:left">
    <div style="font-size:10px;color:#9ca3af">Costify POS</div>
  </div>
</div>
<div class="kpi">
  <div class="kpi-card" style="border-top:3px solid ${P.navy}">
    <div class="kpi-lbl">إجمالي الأصناف</div>
    <div class="kpi-val" style="color:${P.navy}">${totals.itemsCount}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid ${P.green}">
    <div class="kpi-lbl">مطابق</div>
    <div class="kpi-val" style="color:${P.green}">${totals.matchCount}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid ${P.red}">
    <div class="kpi-lbl">عجز | قيمة</div>
    <div class="kpi-val" style="color:${P.red};font-size:14px">${totals.shortCount} | ${fmtC(totals.totalShortVal)}</div>
  </div>
  <div class="kpi-card" style="border-top:3px solid ${P.amber}">
    <div class="kpi-lbl">زيادة | قيمة</div>
    <div class="kpi-val" style="color:${P.amber};font-size:14px">${totals.overCount} | ${fmtC(totals.totalOverVal)}</div>
  </div>
</div>
<table>
  <thead><tr>
    <th>الصنف</th><th style="text-align:center">الوحدة</th>
    <th style="text-align:center">الكمية الدفترية</th>
    <th style="text-align:center">الكمية الفعلية</th>
    <th style="text-align:center">الفرق</th>
    <th style="text-align:center">قيمة الفرق</th>
    <th style="text-align:center">الحالة</th>
  </tr></thead>
  <tbody>${rowsHtml}</tbody>
</table>
<div style="margin-top:16px;display:flex;justify-content:space-between">
  <div class="stamp">المراجع<br><br><br></div>
  <div class="stamp">المدير<br><br><br></div>
  <div class="stamp">المحاسب<br><br><br></div>
</div>
<div class="footer">
  <span>Costify POS — جرد أخر المدة</span>
  <span>${warehouseName} — ${monthLabel}</span>
  <span>${new Date(finalizedAt).toLocaleDateString('ar-EG')}</span>
</div>
<div style="text-align:center;padding:16px 0" class="no-print">
  <button onclick="window.print()" style="padding:10px 32px;background:${P.navy};color:#fff;
    border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:800;cursor:pointer">
    🖨️ طباعة
  </button>
</div>
</body></html>`;

    const w = window.open('','_blank','width=900,height=780,scrollbars=yes');
    if (!w) return;
    w.document.write(html);
    w.document.close();
  }, []);

  // ════════════════════════════════════════════════════════════════
  // RENDERS
  // ════════════════════════════════════════════════════════════════

  // ── Archive view ──────────────────────────────────────────────
  if (view === 'archive') {
    const sorted = [...archiveRecords].sort((a,b) => b.finalizedAt > a.finalizedAt ? 1 : -1);
    return (
      <div style={{ padding:'24px 28px', fontFamily:"'Cairo',sans-serif" }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
          <div>
            <div className="page-title">📁 أرشيف الجرد النهائي</div>
            <div className="page-sub">// سجلات جرد أخر المدة المعتمدة</div>
          </div>
          <button onClick={() => setView('list')} className="btn btn-ghost">← العودة</button>
        </div>
        {sorted.length === 0 ? (
          <div style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>
            لا توجد سجلات جرد نهائي حتى الآن
          </div>
        ) : sorted.map(rec => (
          <div key={rec.id} style={{ background:'var(--surface)', border:'1px solid var(--border)',
            borderRadius:12, marginBottom:12, overflow:'hidden',
            borderRight:`4px solid var(--green)` }}>
            <div style={{ padding:'14px 18px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <div style={{ fontSize:15, fontWeight:900 }}>
                  📋 جرد {rec.monthLabel} — {rec.warehouseName || rec.warehouseId}
                </div>
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:3, display:'flex', gap:14 }}>
                  <span>📅 {rec.dateFrom} → {rec.dateTo}</span>
                  <span>👤 {rec.finalizedBy}</span>
                  <span>⏱ {new Date(rec.finalizedAt).toLocaleDateString('ar-EG')}</span>
                </div>
              </div>
              <div style={{ display:'flex', gap:12, alignItems:'center' }}>
                <div style={{ textAlign:'center' }}>
                  <div style={{ fontSize:10, color:'var(--text3)' }}>عجز</div>
                  <div style={{ fontWeight:900, color:'var(--red)', fontFamily:"'Cairo',sans-serif" }}>
                    {rec.snapshotData.totals.shortCount} | {fmtC(rec.snapshotData.totals.totalShortVal)}
                  </div>
                </div>
                <div style={{ textAlign:'center' }}>
                  <div style={{ fontSize:10, color:'var(--text3)' }}>زيادة</div>
                  <div style={{ fontWeight:900, color:'var(--green)', fontFamily:"'Cairo',sans-serif" }}>
                    {rec.snapshotData.totals.overCount} | {fmtC(rec.snapshotData.totals.totalOverVal)}
                  </div>
                </div>
                <button onClick={() => handlePDF(rec)}
                  style={{ padding:'7px 14px', borderRadius:8,
                    background:'linear-gradient(135deg,#1e3a5f,#2563eb)',
                    color:'#fff', border:'none', cursor:'pointer',
                    fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:12 }}>
                  📄 PDF
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ── Count entry view ──────────────────────────────────────────
  if (view === 'count' && activeCount) {
    const wh  = warehouses.find(w => w.id === activeCount.warehouseId);
    const st  = STATUS[activeCount.status] || STATUS.draft;
    const adj = draftAdj.filter(a => a.inventoryId === activeCount.id);
    const fullMonthOk = isFullMonth(activeCount.dateFrom, activeCount.dateTo);

    return (
      <div style={{ padding:'24px 28px', fontFamily:"'Cairo',sans-serif" }}>
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:900, display:'flex', alignItems:'center', gap:10 }}>
              🔢 جرد {formatMonthLabel(activeCount.dateFrom)}
              <span style={{ fontSize:11, fontWeight:800, padding:'3px 10px', borderRadius:20,
                background: st.bg, color: st.color }}>{st.icon} {st.label}</span>
              {simulationMode && (
                <span style={{ fontSize:11, fontWeight:800, padding:'3px 10px', borderRadius:20,
                  background:'rgba(234,88,12,0.1)', color:'var(--orange)' }}>
                  🔄 وضع المحاكاة نشط
                </span>
              )}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>
              🏭 {wh?.name} | {activeCount.dateFrom} → {activeCount.dateTo}
            </div>
          </div>
          <button onClick={() => { setView('list'); setActiveCountId(null); setEditMap({}); setSimulationMode(false); }}
            className="btn btn-ghost">← قائمة الجردات</button>
        </div>

        {/* Full month warning */}
        {!fullMonthOk && (
          <div style={{ padding:'10px 14px', borderRadius:9, marginBottom:14,
            background:'rgba(220,38,38,0.07)', border:'1px solid rgba(220,38,38,0.2)',
            color:'var(--red)', fontSize:12, fontWeight:700 }}>
            ⚠️ الفترة المحددة ليست شهراً كاملاً — لن يتمكن من الترحيل النهائي حتى يصبح الشهر كاملاً
          </div>
        )}

        {/* KPI strip */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:8, marginBottom:16 }}>
          {[
            { label:'إجمالي',  value: kpis.total,   color:'var(--text)',   icon:'📦' },
            { label:'مُعبَّأ', value: kpis.filled,  color:'var(--accent)', icon:'✍️' },
            { label:'مطابق',   value: kpis.match,   color:'var(--green)',  icon:'✅' },
            { label:'عجز',     value: kpis.short,   color:'var(--red)',    icon:'⬇️' },
            { label:'زيادة',   value: kpis.over,    color:'var(--orange)', icon:'⬆️' },
          ].map(k => (
            <div key={k.label} style={{ background:'var(--surface2)', borderRadius:9,
              padding:'10px', textAlign:'center' }}>
              <div style={{ fontSize:16 }}>{k.icon}</div>
              <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>{k.label}</div>
              <div style={{ fontSize:18, fontWeight:900, color: k.color }}>{k.value}</div>
            </div>
          ))}
        </div>

        {/* Action bar */}
        <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
          <button onClick={handleSave}
            disabled={activeCount.status === 'final'}
            className="btn btn-ghost" style={{ fontWeight:700 }}>
            💾 حفظ
          </button>

          {activeCount.status !== 'final' && (
            <>
              {activeCount.status === 'simulated' ? (
                <button onClick={handleRevert}
                  style={{ padding:'8px 16px', borderRadius:8, border:'1px solid rgba(234,88,12,0.4)',
                    background:'rgba(234,88,12,0.07)', color:'var(--orange)',
                    fontFamily:"'Cairo',sans-serif", fontWeight:800, cursor:'pointer', fontSize:13 }}>
                  ↩️ التراجع عن المحاكاة
                </button>
              ) : (
                <button onClick={handleSimulate}
                  style={{ padding:'8px 16px', borderRadius:8,
                    background:'linear-gradient(135deg,#7c3aed,#6d28d9)',
                    color:'#fff', border:'none', cursor:'pointer',
                    fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13 }}>
                  🔄 ترحيل مؤقت (محاكاة)
                </button>
              )}
              <button onClick={handleFinalPost}
                disabled={!fullMonthOk}
                style={{ padding:'8px 20px', borderRadius:8,
                  background: fullMonthOk ? 'linear-gradient(135deg,#1e3a5f,#2563eb)' : 'var(--surface2)',
                  color: fullMonthOk ? '#fff' : 'var(--text3)',
                  border:'none', cursor: fullMonthOk ? 'pointer' : 'not-allowed',
                  fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13 }}
                title={!fullMonthOk ? 'يتطلب شهراً كاملاً (1 → آخر يوم)' : ''}>
                🔒 ترحيل نهائي
              </button>
            </>
          )}

          <button onClick={() => setSimulationMode(m => !m)}
            style={{ padding:'8px 14px', borderRadius:8,
              border:`1px solid ${simulationMode ? 'var(--orange)' : 'var(--border)'}`,
              background: simulationMode ? 'rgba(234,88,12,0.07)' : 'var(--surface2)',
              color: simulationMode ? 'var(--orange)' : 'var(--text3)',
              fontFamily:"'Cairo',sans-serif", fontWeight:700, cursor:'pointer', fontSize:12 }}>
            👁 {simulationMode ? 'إخفاء المحاكاة' : 'عرض المحاكاة'}
          </button>
        </div>

        {/* Count table */}
        <div className="card" style={{ padding:0, overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'#1e3a5f' }}>
                {['الصنف','الوحدة','الكمية الدفترية','الكمية الفعلية','الفرق','قيمة الفرق',
                  ...(simulationMode && adj.length > 0 ? ['بعد التسوية'] : [])
                ].map(h => (
                  <th key={h} style={{ padding:'9px 12px', textAlign:'right', color:'#fff',
                    fontSize:11, fontWeight:800, borderLeft:'1px solid rgba(255,255,255,0.1)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {liveRows.map((row, i) => {
                const isShort = row.variance !== null && row.variance < -0.001;
                const isOver  = row.variance !== null && row.variance > 0.001;
                const simQty  = simulationMode
                  ? computeSimulatedStock(row.itemId, activeCount.warehouseId, row.systemQty, adj)
                  : null;

                return (
                  <tr key={row.itemId} style={{
                    background: isShort ? 'rgba(220,38,38,0.03)' : isOver ? 'rgba(22,163,74,0.03)'
                      : i%2===0 ? 'transparent' : 'var(--surface2)',
                    borderBottom: '1px solid var(--border)',
                  }}>
                    <td style={{ padding:'8px 12px', fontWeight:700, fontSize:13 }}>
                      {row.itemName}
                    </td>
                    <td style={{ padding:'8px 12px', fontSize:11, color:'var(--text3)', textAlign:'center' }}>
                      {row.uom}
                    </td>
                    <td style={{ padding:'8px 12px', textAlign:'center',
                      fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:12 }}>
                      {fmt(row.systemQty)}
                    </td>
                    <td style={{ padding:'4px 8px' }}>
                      {activeCount.status === 'final' ? (
                        <span style={{ padding:'4px 8px', display:'block', textAlign:'center',
                          fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                          {row.actualQty !== null ? fmt(row.actualQty) : '—'}
                        </span>
                      ) : (
                        <input type="number" min="0" step="0.001"
                          placeholder="0.000"
                          value={editMap[row.itemId] ?? (row.actualQty !== null ? String(row.actualQty) : '')}
                          onChange={e => setEditMap(m => ({ ...m, [row.itemId]: e.target.value }))}
                          style={{ width:'100%', padding:'5px 8px', borderRadius:7,
                            border:`1.5px solid ${isShort ? 'rgba(220,38,38,0.4)' : isOver ? 'rgba(22,163,74,0.4)' : 'var(--border)'}`,
                            background:'var(--surface)', color:'var(--text)', fontFamily:"'Cairo',sans-serif",
                            fontSize:12, fontWeight:700, textAlign:'center', outline:'none' }}
                        />
                      )}
                    </td>
                    <td style={{ padding:'8px 12px', textAlign:'center' }}>
                      <VarBadge variance={row.variance} />
                    </td>
                    <td style={{ padding:'8px 12px', textAlign:'center',
                      fontFamily:"'Cairo',sans-serif", fontSize:12,
                      color: isShort ? 'var(--red)' : isOver ? 'var(--green)' : 'var(--text3)' }}>
                      {row.varianceValue !== null ? fmtC(row.varianceValue) : '—'}
                    </td>
                    {simulationMode && adj.length > 0 && (
                      <td style={{ padding:'8px 12px', textAlign:'center',
                        fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:12,
                        color:'var(--orange)' }}>
                        {fmt(simQty ?? row.systemQty)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                <td colSpan={4} style={{ padding:'10px 12px', fontWeight:900, fontSize:13 }}>
                  الإجمالي ({kpis.total} صنف)
                </td>
                <td style={{ padding:'10px 12px', textAlign:'center' }}>
                  <span style={{ color:'var(--red)', fontWeight:800, marginLeft:12 }}>
                    ⬇ {kpis.short}
                  </span>
                  <span style={{ color:'var(--green)', fontWeight:800 }}>
                    ⬆ {kpis.over}
                  </span>
                </td>
                <td style={{ padding:'10px 12px', textAlign:'center', fontFamily:"'Cairo',sans-serif", fontWeight:900 }}>
                  <span style={{ color:'var(--red)', marginLeft:8 }}>{fmtC(kpis.shortVal)}</span>
                  <span style={{ color:'var(--green)' }}>{fmtC(kpis.overVal)}</span>
                </td>
                {simulationMode && adj.length > 0 && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  }

  // ── List view (default) ───────────────────────────────────────
  const sortedCounts = [...counts].sort((a,b) => b.createdAt > a.createdAt ? 1 : -1);

  return (
    <div style={{ padding:'24px 28px', fontFamily:"'Cairo',sans-serif" }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom:20 }}>
        <div>
          <div className="page-title">📦 الجرد الاحترافي</div>
          <div className="page-sub">// ترحيل مؤقت · ترحيل نهائي · أرشيف جرد أخر المدة</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button onClick={() => setView('archive')} className="btn btn-ghost">
            📁 الأرشيف ({archiveRecords.length})
          </button>
          <button onClick={() => setShowNewPanel(true)} className="btn btn-primary">
            ＋ جرد جديد
          </button>
        </div>
      </div>

      {/* Counts list */}
      {sortedCounts.length === 0 ? (
        <div style={{ textAlign:'center', padding:60, color:'var(--text3)' }}>
          <div style={{ fontSize:40, marginBottom:12 }}>📋</div>
          <div style={{ fontSize:15, fontWeight:700 }}>لا توجد جردات</div>
          <div style={{ fontSize:12, marginTop:6 }}>اضغط "＋ جرد جديد" للبدء</div>
        </div>
      ) : sortedCounts.map(count => {
        const wh = warehouses.find(w => w.id === count.warehouseId);
        const st = STATUS[count.status] || STATUS.draft;
        const hasAdj = draftAdj.some(a => a.inventoryId === count.id);

        return (
          <div key={count.id} style={{
            background:'var(--surface)', border:'1px solid var(--border)',
            borderRadius:12, marginBottom:10, overflow:'hidden',
            borderRight:`4px solid ${st.color}`,
          }}>
            <div style={{ padding:'14px 18px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <div style={{ fontSize:14, fontWeight:900, display:'flex', alignItems:'center', gap:8 }}>
                  {st.icon}
                  جرد {formatMonthLabel(count.dateFrom)} — {wh?.name || count.warehouseId}
                  <span style={{ fontSize:11, padding:'2px 8px', borderRadius:12,
                    background: st.bg, color: st.color, fontWeight:700 }}>{st.label}</span>
                  {hasAdj && (
                    <span style={{ fontSize:10, padding:'2px 8px', borderRadius:12,
                      background:'rgba(234,88,12,0.1)', color:'var(--orange)', fontWeight:700 }}>
                      🔄 محاكاة نشطة
                    </span>
                  )}
                </div>
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
                  {count.dateFrom} → {count.dateTo} | {count.items.filter(r=>r.actualQty!==null).length}/{count.items.length} صنف
                </div>
              </div>
              <div style={{ display:'flex', gap:8 }}>
                {count.status !== 'final' && (
                  <>
                    <button onClick={() => { setActiveCountId(count.id); setEditMap({}); setSimulationMode(hasAdj); setView('count'); }}
                      className="btn btn-ghost" style={{ fontSize:12 }}>
                      ✏️ فتح
                    </button>
                    <button onClick={() => modal.confirmDelete({
                      title: 'حذف الجرد؟',
                      message: 'سيتم حذف الجرد وتعديلات المحاكاة.',
                      onConfirm: () => { try { deleteCount(count.id); } catch(e){ modal.error(e.message); } }
                    })} className="btn btn-danger btn-sm">حذف</button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* New count slide panel */}
      {showNewPanel && (
        <div onClick={e => e.target===e.currentTarget && setShowNewPanel(false)}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:9000,
            display:'flex', justifyContent:'flex-end' }}>
          <div style={{ width:420, background:'var(--surface)', height:'100%',
            overflowY:'auto', boxShadow:'-4px 0 24px rgba(0,0,0,0.2)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border)',
              display:'flex', justifyContent:'space-between', alignItems:'center',
              background:'var(--surface2)', position:'sticky', top:0 }}>
              <div style={{ fontSize:15, fontWeight:900 }}>＋ جرد جديد</div>
              <button onClick={() => setShowNewPanel(false)}
                style={{ background:'none', border:'none', cursor:'pointer', fontSize:18, color:'var(--text3)' }}>✕</button>
            </div>
            <div style={{ padding:20 }}>
              <F label="المخزن" required error={newErrors.warehouseId}>
                <select className="form-select" value={newForm.warehouseId}
                  onChange={e => setNewForm(f => ({ ...f, warehouseId: e.target.value }))}>
                  {(warehouses||[]).map(w => (
                    <option key={w.id} value={w.id}>
                      {w.type==='main'?'🏭':'🏪'} {w.name}
                    </option>
                  ))}
                </select>
              </F>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                <F label="من تاريخ" required error={newErrors.dateFrom}>
                  <input className="form-input" type="date" value={newForm.dateFrom}
                    onChange={e => setNewForm(f => ({ ...f, dateFrom: e.target.value }))} />
                </F>
                <F label="إلى تاريخ" required error={newErrors.dateTo}>
                  <input className="form-input" type="date" value={newForm.dateTo}
                    onChange={e => setNewForm(f => ({ ...f, dateTo: e.target.value }))} />
                </F>
              </div>

              {/* Full month hint */}
              {newForm.dateFrom && newForm.dateTo && (
                <div style={{ padding:'8px 12px', borderRadius:8, marginBottom:12,
                  background: isFullMonth(newForm.dateFrom, newForm.dateTo)
                    ? 'rgba(22,163,74,0.07)' : 'rgba(245,158,11,0.07)',
                  border: `1px solid ${isFullMonth(newForm.dateFrom, newForm.dateTo)
                    ? 'rgba(22,163,74,0.2)' : 'rgba(245,158,11,0.2)'}`,
                  color: isFullMonth(newForm.dateFrom, newForm.dateTo)
                    ? 'var(--green)' : 'var(--orange)',
                  fontSize: 12, fontWeight: 700 }}>
                  {isFullMonth(newForm.dateFrom, newForm.dateTo)
                    ? `✅ شهر كامل — الترحيل النهائي متاح`
                    : `⚠️ ليس شهراً كاملاً — الترحيل النهائي غير متاح حتى تكتمل الفترة`}
                </div>
              )}

              <button onClick={handleCreateCount} className="btn btn-primary" style={{ width:'100%' }}>
                ＋ إنشاء الجرد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(InventoryCountModule, 'InventoryCountModule');
