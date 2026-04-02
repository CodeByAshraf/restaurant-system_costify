/**
 * warehouse/InventoryTab.jsx — Professional Inventory Count
 *
 * Architecture:
 *   Layer 1: inventoryCounts   (counting sessions)
 *   Layer 2: draftAdjustments  (simulation — never touches ledger)
 *   Layer 3: inventoryArchive  (finalized records)
 *
 * Modes:
 *   actual:     stock = ledger qty
 *   simulation: stock = ledger qty + draft adjustments
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useModal }       from '../../components/GlobalModal';
import { useToastNotify } from '../../hooks/useToastNotify';
import { fmt, fmtC, genId, getBalanceRows, safeId } from '../../utils/helpers';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useErrorHandler } from '../../errors';
import { commitInventoryClose } from '../../stores/useAtomicStore';
import { useWarehouseStore }    from '../../stores';
import { useShallow }           from 'zustand/react/shallow';
import { useStockStore, WAREHOUSE_MAIN_ID } from '../../stores/useStockStore';
import {
  useInventoryStore,
  selectInventoryRows,
  selectSimulatedStock,
  isFullCalendarMonth,
  getMonthLabel,
} from '../../stores/useInventoryStore';
import { fmtYM, MONTH_NAMES_AR } from './shared';

const sn = v => (isFinite(+v) ? +v : 0);

// ── Field wrapper ─────────────────────────────────────────────────
function F({ label, required, error, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      {label && <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', marginBottom: 3 }}>
        {label}{required && <span style={{ color: 'var(--red)', marginRight: 3 }}>*</span>}
      </div>}
      {children}
      {error && <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 2 }}>{error}</div>}
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    draft:      { label: '📝 مسودة',         bg: 'rgba(100,116,139,0.1)', color: 'var(--text3)' },
    simulated:  { label: '🔄 مرحّل مؤقتاً',  bg: 'rgba(37,99,235,0.1)',   color: 'var(--blue)'  },
    final:      { label: '✅ نهائي',           bg: 'rgba(22,163,74,0.1)',   color: 'var(--green)' },
  };
  const s = map[status] || map.draft;
  return (
    <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 9px',
      borderRadius: 6, background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

// ── Variance badge ────────────────────────────────────────────────
function VarBadge({ val }) {
  if (val === null || val === undefined) return <span style={{ color: 'var(--text3)' }}>—</span>;
  const color = Math.abs(val) < 0.001 ? 'var(--text3)' : val < 0 ? 'var(--red)' : 'var(--green)';
  return (
    <span style={{ fontFamily: "'Cairo',sans-serif", fontWeight: 800, color, fontSize: 12 }}>
      {val > 0 ? '+' : ''}{fmt(val)}
    </span>
  );
}

// ════════════════════════════════════════════════════════════════
function InventoryTab({ items, inbound, outbound, balances, periods, setPeriods,
                        addLog, currentUser, onSaved }) {
  const modal  = useModal();
  const notify = useToastNotify();
  const { handleError, handleResult } = useErrorHandler();

  // ── Stores ────────────────────────────────────────────────────
  const { warehouses }    = useStockStore(useShallow(s => ({ warehouses: s.warehouses })));
  const {
    inventoryCounts, draftAdjustments, inventoryArchive,
    createInventoryCount, updateCountItems, deleteInventoryCount,
    postSimulation, revertSimulation, validateFinalPost, finalPost,
  } = useInventoryStore(useShallow(s => ({
    inventoryCounts:  s.inventoryCounts,
    draftAdjustments: s.draftAdjustments,
    inventoryArchive: s.inventoryArchive,
    createInventoryCount:  s.createInventoryCount,
    updateCountItems:      s.updateCountItems,
    deleteInventoryCount:  s.deleteInventoryCount,
    postSimulation:        s.postSimulation,
    revertSimulation:      s.revertSimulation,
    validateFinalPost:     s.validateFinalPost,
    finalPost:             s.finalPost,
  })));

  // ── UI state ──────────────────────────────────────────────────
  const [view,           setView]         = useState('list');   // 'list' | 'count' | 'archive'
  const [activeCountId,  setActiveCountId]= useState(null);
  const [selWarehouseId, setSelWH]        = useState(WAREHOUSE_MAIN_ID);
  const [editMap,        setEditMap]      = useState({});       // { [itemId]: string qty }
  const [simMode,        setSimMode]      = useState(false);    // show simulation column
  const [newCountForm,   setNewCountForm] = useState({ dateFrom: '', dateTo: '' });
  const [formErrors,     setFormErrors]   = useState({});

  // ── Get ledger qty for item in selected warehouse ─────────────
  const getLedgerQty = useCallback((itemId) => {
    let qty = 0;
    Object.values(balances || {}).forEach(brData => {
      getBalanceRows(brData).forEach(r => {
        if (r?.itemId === itemId && (r.warehouseId || WAREHOUSE_MAIN_ID) === selWarehouseId)
          qty += sn(r.openQty);
      });
    });
    const inQty  = (inbound  || []).filter(r => r.itemId === itemId && (r.warehouseId || WAREHOUSE_MAIN_ID) === selWarehouseId).reduce((s,r)=>s+sn(r.qty),0);
    const outQty = (outbound || []).filter(r => r.itemId === itemId && (r.warehouseId || WAREHOUSE_MAIN_ID) === selWarehouseId).reduce((s,r)=>s+sn(r.qty),0);
    return qty + inQty - outQty;
  }, [balances, inbound, outbound, selWarehouseId]);

  // ── Active count ──────────────────────────────────────────────
  const activeCount = useMemo(
    () => inventoryCounts.find(c => c.id === activeCountId) || null,
    [inventoryCounts, activeCountId]
  );

  // ── Inventory rows (memoized) ─────────────────────────────────
  const inventoryRows = useMemo(() => {
    if (!activeCount) return [];
    const countItemsMap = {};
    (activeCount.items || []).forEach(i => {
      if (i.actualQty !== null) countItemsMap[i.itemId] = i.actualQty;
    });
    // Merge with editMap
    Object.entries(editMap).forEach(([id, v]) => {
      if (v !== '') countItemsMap[id] = sn(v);
    });
    return selectInventoryRows(items, selWarehouseId, getLedgerQty, countItemsMap, draftAdjustments);
  }, [items, selWarehouseId, getLedgerQty, activeCount, editMap, draftAdjustments]);

  // ── Stats ─────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const filled   = inventoryRows.filter(r => r.actualQty !== null).length;
    const short    = inventoryRows.filter(r => r.variance !== null && r.variance < -0.001);
    const surplus  = inventoryRows.filter(r => r.variance !== null && r.variance >  0.001);
    const shortVal = short.reduce((s,r)  => s + Math.abs(r.variance) * sn(r.cost), 0);
    const surVal   = surplus.reduce((s,r) => s + r.variance * sn(r.cost), 0);
    return { filled, total: inventoryRows.length, short: short.length, surplus: surplus.length, shortVal, surVal };
  }, [inventoryRows]);

  // ── Warehouse counts list ─────────────────────────────────────
  const warehouseCounts = useMemo(
    () => inventoryCounts.filter(c => c.warehouseId === selWarehouseId)
           .sort((a,b) => b.createdAt.localeCompare(a.createdAt)),
    [inventoryCounts, selWarehouseId]
  );

  // ── Create new count ──────────────────────────────────────────
  const handleCreateCount = () => {
    const e = {};
    if (!newCountForm.dateFrom) e.dateFrom = 'مطلوب';
    if (!newCountForm.dateTo)   e.dateTo   = 'مطلوب';
    if (Object.keys(e).length) { setFormErrors(e); return; }

    try {
      const count = createInventoryCount({
        warehouseId: selWarehouseId,
        dateFrom:    newCountForm.dateFrom,
        dateTo:      newCountForm.dateTo,
      });
      setActiveCountId(count.id);
      setEditMap({});
      setView('count');
      setNewCountForm({ dateFrom: '', dateTo: '' });
      setFormErrors({});
    } catch (err) {
      modal.error(err.message);
    }
  };

  // ── Save count items ──────────────────────────────────────────
  const handleSaveItems = useCallback(() => {
    if (!activeCount) return;
    const updatedItems = inventoryRows.map(r => ({
      itemId:    r.itemId,
      itemName:  r.itemName,
      uom:       r.uom,
      cost:      r.cost,
      systemQty: r.systemQty,
      actualQty: r.actualQty,
      variance:  r.variance,
    }));
    updateCountItems(activeCount.id, updatedItems);
    notify.saved('بيانات الجرد', 'حفظ');
  }, [activeCount, inventoryRows, updateCountItems]);

  // ── Post simulation ───────────────────────────────────────────
  const handlePostSim = () => {
    if (!activeCount) return;
    handleSaveItems();
    try {
      const result = postSimulation(activeCount.id);
      setSimMode(true);
      notify.info(`✅ ترحيل مؤقت — ${result.adjustmentsCreated} صنف بفرق`);
      addLog?.({ userName: currentUser, action: 'update', module: 'inventory',
        recordId: activeCount.id, description: `ترحيل مؤقت جرد — ${activeCount.dateFrom} → ${activeCount.dateTo}` });
    } catch (err) {
      handleError(err, { context: 'InventoryTab.postSimulation' });
    }
  };

  // ── Revert simulation ─────────────────────────────────────────
  const handleRevertSim = () => {
    if (!activeCount) return;
    modal.confirm({
      title:        '↩ التراجع عن الترحيل المؤقت',
      message:      'سيتم إزالة جميع تعديلات المحاكاة. التقارير ستعود للأرقام الحقيقية.',
      confirmLabel: 'تأكيد التراجع',
      onConfirm:    () => {
        revertSimulation(activeCount.id);
        setSimMode(false);
        notify.info('تم التراجع عن الترحيل المؤقت');
      },
    });
  };

  // ── Final post ────────────────────────────────────────────────
  const handleFinalPost = () => {
    if (!activeCount) return;
    // Save first
    handleSaveItems();

    // Validate
    const validation = validateFinalPost(activeCount.id);
    if (!validation.ok) {
      handleError(validation, { context: 'InventoryTab.handleFinalPost' });
      return;
    }

    const label = getMonthLabel(activeCount.dateFrom);
    modal.confirm({
      type:         'warning',
      title:        `🔒 ترحيل نهائي — ${label}`,
      message:      'هذا الإجراء لا يمكن التراجع عنه.',
      content:      `• سيتم تعديل المخزون الفعلي بالفروقات\n• يتطلب شهراً كاملاً: ✅ مستوفى\n• سيتم أرشفة الجرد نهائياً`,
      confirmLabel: '🔒 ترحيل نهائي',
      onConfirm:    () => _doFinalPost(),
    });
  };

  const _doFinalPost = () => {
    const result = finalPost(activeCount.id, currentUser);
    if (!handleResult(result, { context: 'InventoryTab.finalPost' })) return;

    // Apply ledger deltas via commitInventoryClose
    const { archiveRecord, ledgerDeltas } = result;

    // Build closing rows for periods
    const closingRows = (activeCount.items || []).map(r => ({
      itemId:     r.itemId,
      itemName:   r.itemName || '',
      uom:        r.uom || '',
      openQty:    sn(r.systemQty),
      actualQty:  sn(r.actualQty),
      diff:       sn(r.variance),
      unitCost:   sn(r.cost),
      closingQty: sn(r.actualQty),
      warehouseId: selWarehouseId,
    }));

    const periodKey = `AUDIT-${activeCount.id}`;
    commitInventoryClose({
      balancesUpdater: prev => {
        // Apply variance deltas to closing balances
        // We store as a new snapshot keyed by warehouse
        const updated = { ...prev };
        const whKey   = selWarehouseId;
        const existing = getBalanceRows(updated[whKey] || []);

        // Update or add balance rows
        const updatedRows = [...existing];
        ledgerDeltas.forEach(delta => {
          const idx = updatedRows.findIndex(r => r.itemId === delta.itemId);
          if (idx >= 0) {
            updatedRows[idx] = { ...updatedRows[idx], openQty: sn(updatedRows[idx].openQty) + delta.delta };
          } else {
            updatedRows.push({ itemId: delta.itemId, openQty: delta.delta, openValue: 0, warehouseId: whKey });
          }
        });
        updated[whKey] = updatedRows;
        return updated;
      },
      periodsUpdater: prev => {
        const entry = {
          monthKey:  periodKey,
          monthName: `جرد ${getMonthLabel(activeCount.dateFrom)} — ${activeCount.id}`,
          postedAt:  new Date().toISOString(),
          postedBy:  currentUser,
          isAudit:   true,
          warehouseId: selWarehouseId,
          rows:      (activeCount.items||[]).map(r => ({ itemId: r.itemId, actualQty: sn(r.actualQty), warehouseId: selWarehouseId })),
          closingRows,
        };
        return [...(prev||[]).filter(p => p.monthKey !== periodKey), entry];
      },
    });

    addLog?.({ userName: currentUser, action: 'finance', module: 'inventory',
      recordId: activeCount.id,
      description: `ترحيل نهائي جرد — ${getMonthLabel(activeCount.dateFrom)} — مخزن: ${selWarehouseId}` });

    notify.saved('الجرد', 'ترحيل نهائي');
    setView('archive');
    onSaved?.();
  };

  // ── Print archive record ──────────────────────────────────────
  const handlePrint = (rec) => {
    const wh      = (warehouses||[]).find(w => w.id === rec.warehouseId);
    const totals  = rec.snapshotData?.totals || {};
    const rows    = (rec.snapshotData?.items||[]).map((r,i) => `
      <tr style="background:${i%2===0?'#fff':'#f8fafc'}">
        <td style="padding:8px 12px">${r.itemName}</td>
        <td style="padding:8px 12px;text-align:center">${r.uom}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif">${fmt(r.systemQty)}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif">${r.actualQty !== null ? fmt(r.actualQty) : '—'}</td>
        <td style="padding:8px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:800;color:${sn(r.variance)<-0.001?'#dc2626':sn(r.variance)>0.001?'#16a34a':'#64748b'}">
          ${sn(r.variance) > 0.001 ? '+' : ''}${r.actualQty!==null?fmt(r.variance):'—'}
        </td>
        <td style="padding:8px 12px;text-align:left;font-family:'Cairo',sans-serif">${fmtC(Math.abs(sn(r.variance))*sn(r.cost))}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>جرد أخر المدة — ${rec.monthLabel}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',sans-serif;direction:rtl;background:#fff;padding:24px;color:#1e293b}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding:16px 20px;
     border-bottom:3px solid #1e3a5f;margin-bottom:18px}
.title{font-size:22px;font-weight:900;color:#1e3a5f}
.sub{font-size:12px;color:#64748b;margin-top:4px}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
.kc{border:1px solid #e2e8f0;border-radius:8px;padding:12px;text-align:center}
.kl{font-size:10px;color:#64748b;font-weight:700;margin-bottom:3px}
.kv{font-size:16px;font-weight:900;font-family:'Cairo',sans-serif}
table{width:100%;border-collapse:collapse;font-size:12px}
th{background:#1e3a5f;color:#fff;padding:9px 12px;text-align:right;font-size:11px}
td{border-bottom:1px solid #f1f5f9}
.foot{display:flex;justify-content:space-between;margin-top:16px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:10px;color:#94a3b8}
@media print{@page{margin:1cm;size:A4} body{padding:10px}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="title">📦 جرد أخر المدة — ${rec.monthLabel}</div>
    <div class="sub">المخزن: ${wh?.name||rec.warehouseId} | الفترة: ${rec.dateFrom} ← ${rec.dateTo}</div>
  </div>
  <div style="text-align:left;font-size:11px;color:#94a3b8">
    <div>Costify POS</div>
    <div>اعتمد بتاريخ: ${new Date(rec.finalizedAt).toLocaleDateString('ar-EG')}</div>
    <div>بواسطة: ${rec.createdBy||'—'}</div>
  </div>
</div>
<div class="kpi">
  <div class="kc" style="border-top:3px solid #1e3a5f">
    <div class="kl">إجمالي الأصناف</div>
    <div class="kv" style="color:#1e3a5f">${totals.totalItems||0}</div>
  </div>
  <div class="kc" style="border-top:3px solid #dc2626">
    <div class="kl">أصناف بعجز</div>
    <div class="kv" style="color:#dc2626">${totals.shortageCount||0}</div>
  </div>
  <div class="kc" style="border-top:3px solid #16a34a">
    <div class="kl">أصناف بزيادة</div>
    <div class="kv" style="color:#16a34a">${totals.surplusCount||0}</div>
  </div>
  <div class="kc" style="border-top:3px solid #d97706">
    <div class="kl">قيمة الفروقات</div>
    <div class="kv" style="color:#d97706;font-size:13px">${fmtC((totals.totalShortageValue||0)+(totals.totalSurplusValue||0))}</div>
  </div>
</div>
<table>
  <thead><tr>
    <th>الصنف</th><th style="text-align:center">الوحدة</th>
    <th style="text-align:center">الكمية الدفترية</th>
    <th style="text-align:center">الكمية الفعلية</th>
    <th style="text-align:center">الفرق</th>
    <th style="text-align:right">قيمة الفرق</th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
<div class="foot">
  <span>Costify POS — ${rec.id}</span>
  <span>${rec.monthLabel} | ${wh?.name||rec.warehouseId}</span>
  <span>${new Date(rec.finalizedAt).toLocaleDateString('ar-EG')}</span>
</div>
<div style="text-align:center;padding:20px 0;print:none">
  <button onclick="window.print()" style="padding:10px 32px;background:#1e3a5f;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;font-weight:800;cursor:pointer">🖨️ طباعة / حفظ PDF</button>
</div>
</body></html>`;
    const w = window.open('','_blank','width=900,height=700,scrollbars=yes');
    if (w) { w.document.write(html); w.document.close(); }
  };

  // ════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════

  const warehouse = (warehouses||[]).find(w => w.id === selWarehouseId);

  // ── Warehouse + view switcher header ─────────────────────────
  const Header = (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
      marginBottom:14, flexWrap:'wrap', gap:10 }}>
      <div style={{ display:'flex', gap:10, alignItems:'center' }}>
        {/* Warehouse selector */}
        <select className="form-select" value={selWarehouseId}
          onChange={e => { setSelWH(e.target.value); setView('list'); setActiveCountId(null); setEditMap({}); }}
          style={{ minWidth:180, fontWeight:700 }}>
          {(warehouses||[]).map(w => (
            <option key={w.id} value={w.id}>{w.type==='main'?'🏭':'🏪'} {w.name}</option>
          ))}
        </select>
        <div style={{ display:'flex', gap:4 }}>
          {[['list','📋 جلسات الجرد'],['archive','🗄️ الأرشيف']].map(([v,l])=>(
            <button key={v} onClick={() => setView(v)}
              style={{ padding:'6px 14px', borderRadius:7, border:'none', cursor:'pointer',
                fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                background: view===v ? 'var(--accent)' : 'var(--surface2)',
                color: view===v ? '#fff' : 'var(--text2)' }}>
              {l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // ── LIST VIEW ─────────────────────────────────────────────────
  if (view === 'list') {
    return (
      <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif", padding:'4px 0' }}>
        {Header}

        {/* New count form */}
        <div style={{ background:'var(--surface2)', border:'1px solid var(--border)',
          borderRadius:10, padding:'14px 16px', marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:800, marginBottom:10 }}>
            ＋ جلسة جرد جديدة — {warehouse?.name}
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr auto', gap:10, alignItems:'flex-end' }}>
            <F label="من تاريخ" required error={formErrors.dateFrom}>
              <input className="form-input" type="date" value={newCountForm.dateFrom}
                onChange={e => setNewCountForm(f=>({...f,dateFrom:e.target.value}))} />
            </F>
            <F label="إلى تاريخ" required error={formErrors.dateTo}>
              <input className="form-input" type="date" value={newCountForm.dateTo}
                onChange={e => setNewCountForm(f=>({...f,dateTo:e.target.value}))} />
            </F>
            <button onClick={handleCreateCount} className="btn btn-primary"
              style={{ marginBottom:12 }}>
              بدء الجرد
            </button>
          </div>
          {/* Full-month hint */}
          {newCountForm.dateFrom && newCountForm.dateTo && !isFullCalendarMonth(newCountForm.dateFrom, newCountForm.dateTo) && (
            <div style={{ fontSize:11, color:'var(--orange)', marginTop:4, fontWeight:700 }}>
              ⚠️ للترحيل النهائي يجب أن تكون الفترة شهراً كاملاً (من أول الشهر إلى آخره)
            </div>
          )}
          {newCountForm.dateFrom && newCountForm.dateTo && isFullCalendarMonth(newCountForm.dateFrom, newCountForm.dateTo) && (
            <div style={{ fontSize:11, color:'var(--green)', marginTop:4, fontWeight:700 }}>
              ✅ {getMonthLabel(newCountForm.dateFrom)} — فترة مؤهلة للترحيل النهائي
            </div>
          )}
        </div>

        {/* Counts list */}
        <div className="card" style={{ padding:0, overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {['الفترة','الحالة','الأصناف','إنشاء','الإجراءات'].map(h=>(
                  <th key={h} style={{ padding:'9px 14px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {warehouseCounts.length === 0 ? (
                <tr><td colSpan={5} style={{ padding:'40px', textAlign:'center', color:'var(--text3)' }}>
                  لا توجد جلسات جرد لهذا المخزن
                </td></tr>
              ) : warehouseCounts.map((count,i) => (
                <tr key={count.id} style={{ borderBottom:'1px solid var(--border)',
                  background: i%2===0?'transparent':'var(--surface2)' }}>
                  <td style={{ padding:'10px 14px' }}>
                    <div style={{ fontWeight:700 }}>{count.dateFrom} ← {count.dateTo}</div>
                    <div style={{ fontSize:10, color:'var(--text3)' }}>{count.id}</div>
                  </td>
                  <td style={{ padding:'10px 14px' }}>
                    <StatusBadge status={count.status} />
                  </td>
                  <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>
                    {(count.items||[]).filter(i=>i.actualQty!==null).length} / {items?.length||0}
                  </td>
                  <td style={{ padding:'10px 14px', fontSize:11, color:'var(--text3)' }}>
                    {new Date(count.createdAt).toLocaleDateString('ar-EG')}
                  </td>
                  <td style={{ padding:'10px 14px' }}>
                    <div style={{ display:'flex', gap:6 }}>
                      {count.status !== 'final' && (
                        <button onClick={() => { setActiveCountId(count.id); setEditMap({}); setView('count'); }}
                          className="btn btn-ghost btn-sm">فتح</button>
                      )}
                      {count.status !== 'final' && (
                        <button onClick={() => deleteInventoryCount(count.id)}
                          className="btn btn-danger btn-sm">حذف</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ── ARCHIVE VIEW ──────────────────────────────────────────────
  if (view === 'archive') {
    const archiveList = inventoryArchive.filter(r => r.warehouseId === selWarehouseId)
      .sort((a,b) => b.finalizedAt?.localeCompare(a.finalizedAt||'')||0);
    return (
      <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
        {Header}
        <div className="card" style={{ padding:0, overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {['الشهر','الفترة','أصناف بعجز','أصناف بزيادة','قيمة الفروقات','PDF'].map(h=>(
                  <th key={h} style={{ padding:'9px 14px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {archiveList.length === 0 ? (
                <tr><td colSpan={6} style={{ padding:'40px', textAlign:'center', color:'var(--text3)' }}>
                  لا توجد جردات نهائية مؤرشفة
                </td></tr>
              ) : archiveList.map((rec,i) => {
                const t = rec.snapshotData?.totals||{};
                return (
                  <tr key={rec.id} style={{ borderBottom:'1px solid var(--border)',
                    background:i%2===0?'transparent':'var(--surface2)' }}>
                    <td style={{ padding:'10px 14px', fontWeight:900, color:'var(--accent)' }}>
                      {rec.monthLabel}
                    </td>
                    <td style={{ padding:'10px 14px', fontSize:11, color:'var(--text3)' }}>
                      {rec.dateFrom} ← {rec.dateTo}
                    </td>
                    <td style={{ padding:'10px 14px', fontWeight:800, color:'var(--red)' }}>
                      {t.shortageCount||0}
                    </td>
                    <td style={{ padding:'10px 14px', fontWeight:800, color:'var(--green)' }}>
                      {t.surplusCount||0}
                    </td>
                    <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:800 }}>
                      {fmtC((t.totalShortageValue||0)+(t.totalSurplusValue||0))}
                    </td>
                    <td style={{ padding:'10px 14px' }}>
                      <button onClick={() => handlePrint(rec)} className="btn btn-ghost btn-sm">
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
    );
  }

  // ── COUNT VIEW ────────────────────────────────────────────────
  if (!activeCount) { setView('list'); return null; }

  const isEditable = activeCount.status !== 'final';
  const isSimulated = activeCount.status === 'simulated';

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
      {/* Count header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start',
        marginBottom:12, flexWrap:'wrap', gap:10 }}>
        <div>
          <button onClick={() => setView('list')}
            style={{ background:'none', border:'none', cursor:'pointer', color:'var(--accent)',
              fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:12, padding:0,
              display:'flex', alignItems:'center', gap:4, marginBottom:6 }}>
            ← العودة للقائمة
          </button>
          <div style={{ fontSize:15, fontWeight:900 }}>
            📦 {warehouse?.name} — {activeCount.dateFrom} ← {activeCount.dateTo}
          </div>
          <div style={{ display:'flex', gap:8, marginTop:4, alignItems:'center' }}>
            <StatusBadge status={activeCount.status} />
            {isFullCalendarMonth(activeCount.dateFrom, activeCount.dateTo) ? (
              <span style={{ fontSize:10, color:'var(--green)', fontWeight:700 }}>✅ مؤهل للترحيل النهائي</span>
            ) : (
              <span style={{ fontSize:10, color:'var(--orange)', fontWeight:700 }}>⚠️ فترة غير مكتملة — الترحيل النهائي غير متاح</span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' }}>
          {/* Sim mode toggle */}
          {isSimulated && (
            <button onClick={() => setSimMode(v => !v)}
              style={{ padding:'7px 14px', borderRadius:8, border:'1px solid var(--blue)',
                background: simMode ? 'rgba(37,99,235,0.12)' : 'transparent',
                color:'var(--blue)', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                cursor:'pointer' }}>
              {simMode ? '🔄 إخفاء المحاكاة' : '🔄 عرض المحاكاة'}
            </button>
          )}

          {isEditable && (
            <button onClick={handleSaveItems} className="btn btn-ghost">
              💾 حفظ
            </button>
          )}
          {isEditable && !isSimulated && (
            <button onClick={handlePostSim}
              style={{ padding:'8px 18px', borderRadius:8, border:'1px solid var(--blue)',
                background:'rgba(37,99,235,0.08)', color:'var(--blue)',
                fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, cursor:'pointer' }}>
              🔄 ترحيل مؤقت
            </button>
          )}
          {isSimulated && (
            <button onClick={handleRevertSim}
              style={{ padding:'8px 18px', borderRadius:8, border:'1px solid var(--orange)',
                background:'rgba(234,88,12,0.08)', color:'var(--orange)',
                fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, cursor:'pointer' }}>
              ↩ إلغاء المؤقت
            </button>
          )}
          {isEditable && (
            <button onClick={handleFinalPost}
              style={{ padding:'8px 18px', borderRadius:8, border:'none',
                background: isFullCalendarMonth(activeCount.dateFrom, activeCount.dateTo)
                  ? 'linear-gradient(135deg,#1e3a5f,#2563eb)' : 'var(--surface2)',
                color: isFullCalendarMonth(activeCount.dateFrom, activeCount.dateTo) ? '#fff' : 'var(--text3)',
                fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, cursor:'pointer' }}>
              🔒 ترحيل نهائي
            </button>
          )}
        </div>
      </div>

      {/* Stats strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:8, marginBottom:12 }}>
        {[
          { label:'إجمالي الأصناف', value:`${stats.filled}/${stats.total}`, color:'var(--text)' },
          { label:'أصناف بعجز',     value:stats.short,   color:'var(--red)'   },
          { label:'أصناف بزيادة',   value:stats.surplus, color:'var(--green)' },
          { label:'قيمة العجز',     value:fmtC(stats.shortVal), color:'var(--red)'   },
          { label:'قيمة الزيادة',   value:fmtC(stats.surVal),   color:'var(--green)' },
        ].map(k=>(
          <div key={k.label} style={{ padding:'10px', background:'var(--surface2)',
            borderRadius:8, border:'1px solid var(--border)', textAlign:'center' }}>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>{k.label}</div>
            <div style={{ fontSize:14, fontWeight:900, fontFamily:"'Cairo',sans-serif", color:k.color }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div style={{ background:'var(--surface)', border:'1px solid var(--border)',
        borderRadius:10, overflow:'hidden' }}>
        <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead>
            <tr style={{ background:'#1e3a5f' }}>
              {['الصنف','الوحدة','الكمية الدفترية','الكمية الفعلية','الفرق',
                ...(simMode?['بعد المحاكاة']:['']),''].map((h,i)=>(
                <th key={i} style={{ padding:'9px 12px', textAlign:'right', fontSize:11,
                  fontWeight:800, color:'#fff', borderLeft:'1px solid rgba(255,255,255,0.1)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {inventoryRows.map((row,i) => {
              const isShort   = row.variance !== null && row.variance < -0.001;
              const isSurplus = row.variance !== null && row.variance >  0.001;
              const inputVal  = editMap[row.itemId] !== undefined
                ? editMap[row.itemId]
                : row.actualQty !== null ? String(row.actualQty) : '';

              return (
                <tr key={row.itemId} style={{
                  borderBottom:'1px solid var(--border)',
                  background: isShort ? 'rgba(220,38,38,0.03)' : isSurplus ? 'rgba(22,163,74,0.03)'
                    : i%2===0?'transparent':'var(--surface2)',
                }}>
                  <td style={{ padding:'8px 12px', fontWeight:700 }}>{row.itemName}</td>
                  <td style={{ padding:'8px 12px', fontSize:11, color:'var(--text3)', textAlign:'center' }}>{row.uom}</td>
                  <td style={{ padding:'8px 12px', textAlign:'center', fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>
                    {fmt(row.systemQty)}
                  </td>
                  <td style={{ padding:'6px 10px', minWidth:100 }}>
                    {isEditable ? (
                      <input
                        type="number" min="0" step="any"
                        value={inputVal}
                        onChange={e => setEditMap(m => ({ ...m, [row.itemId]: e.target.value }))}
                        placeholder="0.000"
                        style={{ width:'100%', padding:'5px 8px', borderRadius:6, textAlign:'center',
                          border: isShort ? '1.5px solid var(--red)' : isSurplus ? '1.5px solid var(--green)' : '1px solid var(--border)',
                          background:'var(--surface)', color:'var(--text)',
                          fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:12 }}
                      />
                    ) : (
                      <span style={{ fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>{row.actualQty !== null ? fmt(row.actualQty) : '—'}</span>
                    )}
                  </td>
                  <td style={{ padding:'8px 12px', textAlign:'center' }}>
                    <VarBadge val={row.variance} />
                  </td>
                  {simMode && (
                    <td style={{ padding:'8px 12px', textAlign:'center',
                      fontFamily:"'Cairo',sans-serif", fontWeight:800,
                      color: row.simQty !== row.systemQty ? 'var(--blue)' : 'var(--text3)' }}>
                      {fmt(row.simQty)}
                      {row.simQty !== row.systemQty && (
                        <span style={{ fontSize:9, marginRight:4, opacity:0.7 }}>← محاكاة</span>
                      )}
                    </td>
                  )}
                  <td style={{ padding:'8px 12px', fontSize:11, color:'var(--text3)', textAlign:'left' }}>
                    {fmtC(Math.abs(sn(row.variance)) * sn(row.cost))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// genInvId helper
function genInvId(archive) {
  const max = (archive||[]).reduce((mx,r) => {
    const n = parseInt((r.id||'').replace(/[^0-9]/g,''),10);
    return isNaN(n) ? mx : Math.max(mx, n);
  }, 0);
  return `INV-${String(max+1).padStart(4,'0')}`;
}

export default withErrorBoundary(InventoryTab, 'InventoryTab');
