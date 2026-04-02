// src/modules/manufacturing/ManufacturingModule.jsx
// ══════════════════════════════════════════════════════════════════════════
//  Manufacturing Module — Costify POS
//  إدارة دفعات التصنيع — Batch Production Management
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback, useRef } from 'react';
import { useShallow }               from 'zustand/react/shallow';
import { useManufacturingStore, BATCH_STATUS } from '../../stores/useManufacturingStore';
import { useWarehouseStore }         from '../../stores/useWarehouseStore';
import { useModal } from '../../components/GlobalModal';
import { useOperationsStore }        from '../../stores/useOperationsStore';
import { useCatalogStore }           from '../../stores/useCatalogStore';
import { withErrorBoundary }         from '../../components/ErrorBoundary';
import {
  validateBatch, calcBatchCost, calcWasteAnalysis,
  buildDeductionTransactions, buildProductionInbound,
  buildBatchReport, generateBatchPDF,
} from './manufacturingEngine';

const safeN  = v => isFinite(+v) && +v >= 0 ? +v : 0;
const fmtC   = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 2 }) + ' ج.م';
const fmtN   = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 3 });
const todayISO = () => new Date().toISOString().slice(0, 10);

// ── Status Badge ──────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const s = BATCH_STATUS[status] || BATCH_STATUS.draft;
  return (
    <span style={{ background:s.bg, color:s.color, padding:'3px 10px',
      borderRadius:8, fontSize:11, fontWeight:800, whiteSpace:'nowrap' }}>
      {s.icon} {s.label}
    </span>
  );
}

// ── Stock Indicator ───────────────────────────────────────────────────────
function StockBar({ available, required }) {
  const pct = required > 0 ? Math.min((available / required) * 100, 100) : 100;
  const ok  = available >= required;
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`,
          background: ok ? 'var(--green)' : 'var(--red)', transition: 'width 0.3s' }} />
      </div>
      <div style={{ fontSize: 10, color: ok ? 'var(--green)' : 'var(--red)', marginTop: 2, fontWeight: 700 }}>
        {ok ? `✅ متاح: ${fmtN(available)}` : `❌ عجز: ${fmtN(required - available)}`}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  BATCH FORM — نموذج إنشاء دفعة تصنيع جديدة
// ══════════════════════════════════════════════════════════════════════════
function BatchForm({ onSubmit, onCancel, items, currentUser }) {
  const [form, setForm] = useState({
    batchName:    '',
    batchType:    '',
    date:         todayISO(),
    notes:        '',
    outputItemId: '',
    outputName:   '',
    outputUom:    'كيلو',
    plannedQty:   '',
    materials:    [{ itemId:'', qty:'', _key: Date.now() }],
  });

  // ── رصيد المخزن الرئيسي — بدون فلترة بالفرع ─────────────────────────
  const { inbound, outbound, balances } = useWarehouseStore(
    useShallow(s => ({ inbound:s.inbound, outbound:s.outbound, balances:s.balances }))
  );
  const { purchases, waste, transfers } = useOperationsStore(
    useShallow(s => ({ purchases:s.purchases, waste:s.waste, transfers:s.transfers }))
  );
  const inventoryState = { balances, purchases, inbound, outbound, waste, transfers };

  const validation = useMemo(() => {
    if (form.materials.every(m => !m.itemId)) return null;
    const filled = form.materials.filter(m => m.itemId && safeN(m.qty) > 0);
    if (!filled.length) return null;
    return validateBatch({
      materials: filled,
      items,
      inventoryState,
    });
  }, [form.materials, items, balances, purchases, inbound, outbound, waste, transfers]);

  const costing = useMemo(() => {
    const filled = form.materials.filter(m => m.itemId && safeN(m.qty) > 0);
    return calcBatchCost({ materials: filled, items });
  }, [form.materials, items]);

  const setField = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const addMaterial = () => setForm(p => ({
    ...p,
    materials: [...p.materials, { itemId:'', qty:'', _key: Date.now() }],
  }));

  const removeMaterial = (idx) => setForm(p => ({
    ...p,
    materials: p.materials.filter((_, i) => i !== idx),
  }));

  const updateMaterial = (idx, key, val) => setForm(p => ({
    ...p,
    materials: p.materials.map((m, i) => i === idx ? { ...m, [key]: val } : m),
  }));

  const handleSubmit = () => {
    if (!form.batchName.trim()) return modal.warning('يرجى إدخال اسم الدفعة', { title:'حقل مطلوب' });

    if (!form.outputItemId && !form.outputName) return modal.warning('يرجى تحديد المنتج النهائي', { title:'حقل مطلوب' });
    if (!safeN(form.plannedQty)) return modal.warning('يرجى إدخال الكمية المخططة للإنتاج', { title:'حقل مطلوب' });
    const filled = form.materials.filter(m => m.itemId && safeN(m.qty) > 0);
    if (!filled.length) return modal.warning('يرجى إضافة مادة خام واحدة على الأقل', { title:'حقل مطلوب' });
    if (validation && !validation.valid) {
      const msg = validation.errors.map(e => e.msg).join('\n');
      return modal.error('نقص في المخزون:\n' + msg, { title:'❌ لا يمكن إنشاء الدفعة' });
    }
    onSubmit({ ...form, materials: filled, costing });
  };

  const inputStyle = { padding:'8px 12px', borderRadius:8, border:'1px solid var(--border)',
    background:'var(--surface)', color:'var(--text)', fontFamily:"'Cairo',sans-serif",
    fontSize:13, width:'100%', outline:'none' };

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
      {/* ── Basic Info ─────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
        <div>
          <label style={lbl}>اسم / مسمى الدفعة *</label>
          <input style={inputStyle} placeholder="مثال: تصنيع 50 كيلو كفتة"
            value={form.batchName} onChange={e=>setField('batchName',e.target.value)} />
        </div>
        <div>
          <label style={lbl}>نوع التصنيع</label>
          <input style={inputStyle} placeholder="كفتة، طعمية، عصائر…"
            value={form.batchType} onChange={e=>setField('batchType',e.target.value)} />
        </div>
        <div>
          <label style={lbl}>تاريخ الإنتاج *</label>
          <input type="date" style={inputStyle}
            value={form.date} onChange={e=>setField('date',e.target.value)} />
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 14px',
          background:'rgba(22,163,74,0.06)', border:'1px solid rgba(22,163,74,0.2)', borderRadius:8 }}>
          <span style={{ fontSize:16 }}>🏭</span>
          <div>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>المخزن</div>
            <div style={{ fontSize:13, fontWeight:800, color:'var(--green)' }}>المخزن الرئيسي</div>
          </div>
        </div>
      </div>

      {/* ── Output Product ─────────────────────────────────────────── */}
      <div style={{ padding:'12px 14px', borderRadius:10, background:'rgba(124,58,237,0.05)',
        border:'1px solid rgba(124,58,237,0.2)' }}>
        <div style={{ fontSize:12, fontWeight:800, color:'var(--accent)', marginBottom:10 }}>
          🎯 المنتج النهائي
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr', gap:10 }}>
          <div>
            <label style={lbl}>اسم المنتج النهائي *</label>
            {items.length > 0 ? (
              <select style={inputStyle}
                value={form.outputItemId}
                onChange={e => {
                  const item = items.find(i=>i.id===e.target.value);
                  setField('outputItemId', e.target.value);
                  if (item) { setField('outputName', item.name); setField('outputUom', item.uom||'كيلو'); }
                }}>
                <option value="">-- اختر من دليل الأصناف --</option>
                {items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            ) : (
              <input style={inputStyle} placeholder="اسم المنتج المصنّع"
                value={form.outputName} onChange={e=>setField('outputName',e.target.value)} />
            )}
          </div>
          <div>
            <label style={lbl}>الوحدة</label>
            <input style={inputStyle} placeholder="كيلو، علبة، لتر…"
              value={form.outputUom} onChange={e=>setField('outputUom',e.target.value)} />
          </div>
          <div>
            <label style={lbl}>الكمية المخططة *</label>
            <input type="number" min="0" step="0.001" style={inputStyle}
              placeholder="0.000" value={form.plannedQty}
              onChange={e=>setField('plannedQty',e.target.value)} />
          </div>
        </div>
      </div>

      {/* ── Raw Materials ──────────────────────────────────────────── */}
      <div>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)' }}>
            📦 المواد الخام
          </div>
          <button onClick={addMaterial} style={{
            padding:'5px 14px', borderRadius:7, border:'1px solid var(--accent)',
            background:'rgba(124,58,237,0.06)', color:'var(--accent)',
            fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, cursor:'pointer',
          }}>+ إضافة مادة</button>
        </div>

        {form.materials.map((mat, idx) => {
          const item      = items.find(i=>i.id===mat.itemId);
          const available = mat.itemId
            ? (validateBatch({
                materials: [{itemId:mat.itemId, qty:safeN(mat.qty)||1}],
                items, inventoryState,
              }).stockMap[mat.itemId]?.available ?? 0)
            : 0;
          const required = safeN(mat.qty);

          return (
            <div key={mat._key} style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr auto',
              gap:8, marginBottom:8, alignItems:'start' }}>
              <div>
                <select style={{...inputStyle, width:'100%'}}
                  value={mat.itemId}
                  onChange={e => {
                    const it = items.find(i=>i.id===e.target.value);
                    updateMaterial(idx,'itemId',e.target.value);
                    if(it) updateMaterial(idx,'_uom',it.uom);
                  }}>
                  <option value="">-- اختر المادة الخام --</option>
                  {items.map(i => <option key={i.id} value={i.id}>{i.name} ({i.uom||'وحدة'})</option>)}
                </select>
                {mat.itemId && required > 0 && (
                  <StockBar available={available} required={required} />
                )}
              </div>
              <div>
                <input type="number" min="0" step="0.001"
                  placeholder={`الكمية (${item?.uom||'وحدة'})`}
                  style={{...inputStyle}}
                  value={mat.qty}
                  onChange={e=>updateMaterial(idx,'qty',e.target.value)} />
                {mat.itemId && item && (
                  <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>
                    سعر الوحدة: {fmtC(item.cost||0)}
                  </div>
                )}
              </div>
              <div style={{ fontSize:12, fontWeight:700, color:'var(--blue)',
                paddingTop:10, fontFamily:"'Cairo',sans-serif" }}>
                {mat.itemId && safeN(mat.qty) > 0
                  ? fmtC(safeN(mat.qty) * safeN(item?.cost||0))
                  : '—'}
              </div>
              <button onClick={()=>removeMaterial(idx)}
                style={{ padding:'8px 12px', borderRadius:7, border:'1px solid rgba(220,38,38,0.3)',
                  background:'rgba(220,38,38,0.06)', color:'var(--red)',
                  cursor:'pointer', fontSize:14, marginTop:2 }}>✕</button>
            </div>
          );
        })}

        {/* Validation Errors */}
        {validation && !validation.valid && (
          <div style={{ padding:'10px 14px', borderRadius:9, marginTop:8,
            background:'rgba(220,38,38,0.06)', border:'1px solid rgba(220,38,38,0.25)' }}>
            <div style={{ fontSize:12, fontWeight:800, color:'var(--red)', marginBottom:6 }}>
              🚫 لا يمكن البدء — نقص في المخزون:
            </div>
            {validation.errors.map((e,i) => (
              <div key={i} style={{ fontSize:11, color:'var(--red)', marginBottom:3 }}>• {e.msg}</div>
            ))}
          </div>
        )}
        {validation?.warnings?.length > 0 && (
          <div style={{ padding:'8px 14px', borderRadius:9, marginTop:6,
            background:'rgba(245,158,11,0.06)', border:'1px solid rgba(245,158,11,0.25)' }}>
            {validation.warnings.map((w,i) => (
              <div key={i} style={{ fontSize:11, color:'var(--orange)' }}>• {w.msg}</div>
            ))}
          </div>
        )}

        {/* Cost Summary */}
        {costing.totalCost > 0 && (
          <div style={{ marginTop:10, padding:'10px 14px', borderRadius:9,
            background:'rgba(37,99,235,0.05)', border:'1px solid rgba(37,99,235,0.2)',
            display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text2)' }}>
              💰 إجمالي تكلفة المواد الخام
            </span>
            <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900, color:'var(--blue)' }}>
              {fmtC(costing.totalCost)}
            </span>
          </div>
        )}
      </div>

      {/* Notes */}
      <div>
        <label style={lbl}>ملاحظات</label>
        <textarea style={{...inputStyle, minHeight:60, resize:'vertical'}}
          placeholder="أي ملاحظات على الدفعة…"
          value={form.notes} onChange={e=>setField('notes',e.target.value)} />
      </div>

      {/* Actions */}
      <div style={{ display:'flex', gap:10, justifyContent:'flex-end', paddingTop:8, borderTop:'1px solid var(--border)' }}>
        <button onClick={onCancel} style={{ padding:'10px 20px', borderRadius:9,
          border:'1px solid var(--border)', background:'var(--surface2)',
          color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:13, cursor:'pointer' }}>
          إلغاء
        </button>
        <button onClick={handleSubmit}
          disabled={validation && !validation.valid}
          style={{ padding:'10px 28px', borderRadius:9, border:'none', cursor:'pointer',
            background: validation && !validation.valid ? 'var(--surface2)' : 'linear-gradient(135deg,#7c3aed,#6d28d9)',
            color: validation && !validation.valid ? 'var(--text3)' : '#fff',
            fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800,
            boxShadow: validation && !validation.valid ? 'none' : '0 3px 12px rgba(124,58,237,0.4)',
          }}>
          ⚙️ إنشاء الدفعة
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  COMPLETE OUTPUT DIALOG — إدخال الإنتاج الفعلي
// ══════════════════════════════════════════════════════════════════════════
function CompleteDialog({ batch, items, onComplete, onClose }) {
  const [actualQty,  setActualQty]  = useState(batch.plannedQty || '');
  const [wasteNotes, setWasteNotes] = useState('');
  const costing = useMemo(() => calcBatchCost({ materials:batch.materials, items }), [batch, items]);

  const wasteAnalysis = useMemo(() => calcWasteAnalysis({
    plannedOutput:  safeN(batch.plannedQty),
    actualOutput:   safeN(actualQty),
    totalInputCost: costing.totalCost,
  }), [actualQty, batch.plannedQty, costing.totalCost]);

  const inputStyle = { padding:'10px 14px', borderRadius:8, border:'1px solid var(--border)',
    background:'var(--surface)', color:'var(--text)', fontFamily:"'Cairo',sans-serif",
    fontSize:14, width:'100%', outline:'none' };

  return (
    <div>
      <div style={{ fontSize:14, fontWeight:800, color:'var(--text)', marginBottom:16 }}>
        ✅ إدخال الإنتاج الفعلي — {batch.batchName}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:14 }}>
        <div style={{ padding:'12px', borderRadius:9, background:'var(--surface2)', textAlign:'center' }}>
          <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>الكمية المخططة</div>
          <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:18, fontWeight:900 }}>
            {fmtN(safeN(batch.plannedQty))} {batch.outputUom}
          </div>
        </div>
        <div>
          <label style={lbl}>الكمية الفعلية المنتجة *</label>
          <input type="number" min="0" step="0.001" style={inputStyle}
            value={actualQty} onChange={e=>setActualQty(e.target.value)}
            autoFocus />
          <div style={{ fontSize:10, color:'var(--text3)', marginTop:4 }}>{batch.outputUom}</div>
        </div>
      </div>

      {/* Waste Analysis */}
      {safeN(actualQty) > 0 && (
        <div style={{ padding:'12px 14px', borderRadius:9, marginBottom:12,
          background: wasteAnalysis.isUnder ? 'rgba(220,38,38,0.06)' :
                      wasteAnalysis.isOver  ? 'rgba(22,163,74,0.06)' : 'rgba(22,163,74,0.06)',
          border:`1px solid ${wasteAnalysis.isUnder?'rgba(220,38,38,0.25)':'rgba(22,163,74,0.25)'}` }}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, textAlign:'center' }}>
            {[
              { label:'الانحراف', value: `${wasteAnalysis.variance>0?'+':''}${fmtN(wasteAnalysis.variance)} ${batch.outputUom}`,
                color: wasteAnalysis.isUnder?'var(--red)':wasteAnalysis.isOver?'var(--green)':'var(--text3)' },
              { label:'نسبة الانحراف', value: `${wasteAnalysis.variancePct.toFixed(1)}%`,
                color: wasteAnalysis.isUnder?'var(--red)':'var(--green)' },
              { label:'قيمة الهدر', value: fmtC(wasteAnalysis.wasteValue), color:'var(--orange)' },
              { label:'الحالة', value: wasteAnalysis.status,
                color: wasteAnalysis.isUnder?'var(--red)':wasteAnalysis.isOver?'var(--green)':'var(--green)' },
            ].map(k => (
              <div key={k.label}>
                <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>{k.label}</div>
                <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:900, color:k.color }}>{k.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <label style={lbl}>ملاحظات الهدر / الفرق</label>
        <textarea style={{ ...inputStyle, minHeight:50, resize:'vertical' }}
          placeholder="سبب الفرق إن وجد…"
          value={wasteNotes} onChange={e=>setWasteNotes(e.target.value)} />
      </div>

      <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:14,
        paddingTop:12, borderTop:'1px solid var(--border)' }}>
        <button onClick={onClose} style={{ padding:'10px 18px', borderRadius:8,
          border:'1px solid var(--border)', background:'var(--surface2)',
          color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:13, cursor:'pointer' }}>
          إلغاء
        </button>
        <button onClick={() => onComplete(safeN(actualQty), wasteNotes)}
          disabled={!safeN(actualQty)}
          style={{ padding:'10px 24px', borderRadius:8, border:'none', cursor:'pointer',
            background: !safeN(actualQty) ? 'var(--surface2)' : 'linear-gradient(135deg,#16a34a,#15803d)',
            color: !safeN(actualQty) ? 'var(--text3)' : '#fff',
            fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800 }}>
          ✅ تأكيد الإنتاج
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════
function ManufacturingModule({ addLog, currentUser }) {
  // ── Stores ────────────────────────────────────────────────────────────
  const { batches, addBatch, confirmBatch, completeBatch, reverseBatch, nextBatchId } =
    useManufacturingStore(useShallow(s => ({
      batches:       s.batches,
      addBatch:      s.addBatch,
      confirmBatch:  s.confirmBatch,
      completeBatch: s.completeBatch,
      reverseBatch:  s.reverseBatch,
      nextBatchId:   s.nextBatchId,
    })));

  const { items } = useCatalogStore(useShallow(s => ({ items:s.items })));
  const { addOutbound, addInbound } = useWarehouseStore(useShallow(s => ({
    addOutbound: s.addOutbound, addInbound: s.addInbound,
  })));
  const modal = useModal();
  // purchases + waste + transfers لحساب الرصيد الصحيح في List view
  const { purchases: allPurchases } = useOperationsStore(
    useShallow(s => ({ purchases: s.purchases }))
  );

  // ── Local State ───────────────────────────────────────────────────────
  const [view,        setView]        = useState('list');    // 'list'|'new'|'detail'
  const [selectedId,  setSelectedId]  = useState(null);
  const [completeId,  setCompleteId]  = useState(null);
  const [filterStatus,setFilterStatus]= useState('');
  const [search,      setSearch]      = useState('');
  const [successMsg,  setSuccessMsg]  = useState('');
  const msgTimer = useRef(null);

  const showMsg = useCallback(msg => {
    clearTimeout(msgTimer.current);
    setSuccessMsg(msg);
    msgTimer.current = setTimeout(() => setSuccessMsg(''), 4000);
  }, []);

  // ── Filtered batches ──────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = [...batches].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
    if (filterStatus) list = list.filter(b=>b.status===filterStatus);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(b =>
        b.batchId?.toLowerCase().includes(q) ||
        b.batchName?.toLowerCase().includes(q) ||
        b.batchType?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [batches, filterStatus, search]);

  // ── Selected batch detail ─────────────────────────────────────────────
  const selectedBatch = useMemo(() =>
    batches.find(b=>b.id===selectedId), [batches, selectedId]);

  const selectedReport = useMemo(() =>
    selectedBatch ? buildBatchReport(selectedBatch, { items }) : null,
    [selectedBatch, items]);

  // ── Stats ─────────────────────────────────────────────────────────────
  const stats = useMemo(() => ({
    total:     batches.length,
    draft:     batches.filter(b=>b.status==='draft').length,
    confirmed: batches.filter(b=>b.status==='confirmed').length,
    completed: batches.filter(b=>b.status==='completed').length,
  }), [batches]);

  // ── Handlers ──────────────────────────────────────────────────────────
  const handleCreateBatch = useCallback((form) => {
    const batchId  = nextBatchId();
    const now      = new Date().toISOString();
    const batch = {
      id:           batchId,
      batchId,
      batchName:    form.batchName,
      batchType:    form.batchType,
      date:         form.date,
      warehouseId:  'MAIN',           // مخزن رئيسي واحد دائماً
      outputItemId: form.outputItemId,
      outputName:   form.outputName,
      outputUom:    form.outputUom,
      plannedQty:   safeN(form.plannedQty),
      materials:    form.materials,
      notes:        form.notes,
      status:       'draft',
      createdBy:    currentUser,
      createdAt:    now,
    };
    addBatch(batch);
    addLog?.({ userName:currentUser, action:'warehouse', module:'manufacturing',
      recordId:batchId, description:`إنشاء دفعة تصنيع: ${form.batchName} — ${batchId}` });
    setView('list');
    showMsg(`✅ تم إنشاء الدفعة ${batchId} — ${form.batchName}`);
  }, [addBatch, addLog, currentUser, nextBatchId, showMsg]);

  const handleConfirmBatch = useCallback((batchId) => {
    const batch = batches.find(b=>b.id===batchId);
    if (!batch) return;
    modal.confirm({
      title: `⚙️ بدء التصنيع — ${batch.batchName}`,
      message: `سيتم خصم المواد الخام (${batch.materials?.length || 0} صنف) من المخزن الرئيسي.`,
      content: 'هذه العملية لا يمكن التراجع عنها إلا بالإلغاء.',
      confirmLabel: 'بدء التصنيع',
      onConfirm: () => {
        const now = new Date().toISOString();
        const deductions = buildDeductionTransactions({
          batchId, materials: batch.materials,
          date: batch.date, performedBy: currentUser, items,
        });
        deductions.forEach(d => addOutbound(d));
        confirmBatch(batchId, currentUser, now);
        addLog?.({ userName:currentUser, action:'warehouse', module:'manufacturing',
          recordId:batchId, description:`تأكيد تصنيع + صرف خامات: ${batch.batchName} (${deductions.length} صنف)` });
        showMsg(`✅ تم تأكيد ${batchId} — صرف ${deductions.length} خامة من المخزن الرئيسي`);
      },
    });
  }, [batches, confirmBatch, addOutbound, addLog, currentUser, items, showMsg]);

  const handleCompleteBatch = useCallback((batchId, actualQty, wasteNotes) => {
    const batch = batches.find(b=>b.id===batchId);
    if (!batch) return;
    const now = new Date().toISOString();
    const costing = calcBatchCost({ materials:batch.materials, items });
    const costPerUnit = actualQty > 0 ? costing.totalCost / actualQty : 0;

    // Add finished product to inventory
    const outputItem = {
      itemId:   batch.outputItemId || `MFG-OUT-${batchId}`,
      itemName: batch.outputName,
      uom:      batch.outputUom,
    };
    const inboundRec = buildProductionInbound({
      batchId, outputItem, actualQty, unitCost:costPerUnit,
      date:batch.date, performedBy:currentUser,
    });
    addInbound(inboundRec);

    completeBatch(batchId, actualQty, currentUser, now);
    setCompleteId(null);
    addLog?.({ userName:currentUser, action:'warehouse', module:'manufacturing',
      recordId:batchId,
      description:`اكتمال دفعة تصنيع: ${batch.batchName} — إنتاج فعلي: ${actualQty} ${batch.outputUom}` });
    showMsg(`✅ تم اكتمال ${batchId} — إضافة ${actualQty} ${batch.outputUom} للمخزون`);
  }, [batches, completeBatch, addInbound, addLog, currentUser, items, showMsg]);

  const handleReverse = useCallback((batchId) => {
    const batch = batches.find(b=>b.id===batchId);
    if (!batch) return;
    const reason = window.prompt('سبب الإلغاء / العكس:');
    if (!reason) return;
    reverseBatch(batchId, reason, currentUser);
    addLog?.({ userName:currentUser, action:'warehouse', module:'manufacturing',
      recordId:batchId, description:`إلغاء دفعة تصنيع: ${batch.batchName} — ${reason}` });
    showMsg(`↩ تم إلغاء الدفعة ${batchId}`);
  }, [batches, reverseBatch, addLog, currentUser, showMsg]);

  const handlePrint = useCallback((batchId) => {
    const batch = batches.find(b=>b.id===batchId);
    if (!batch) return;
    const report = buildBatchReport(batch, { items });
    const html   = generateBatchPDF(report);
    if (!html) return;
    const w = window.open('','_blank','width=1000,height=800,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html); w.document.close();
  }, [batches, items]);

  // ══════════════════════════════════════════════════════════════════════
  //  RENDER
  // ══════════════════════════════════════════════════════════════════════

  // ── New Batch Form ────────────────────────────────────────────────────
  if (view === 'new') {
    return (
      <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
        <div className="page-header">
          <div>
            <div className="page-title">⚙️ دفعة تصنيع جديدة</div>
            <div className="page-sub">// Batch Production — New Manufacturing Order</div>
          </div>
          <button onClick={()=>setView('list')} style={{ padding:'8px 16px', borderRadius:8,
            border:'1px solid var(--border)', background:'var(--surface2)',
            color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:12, cursor:'pointer' }}>
            ← العودة للقائمة
          </button>
        </div>
        <div className="card">
          <BatchForm
            items={items} currentUser={currentUser}
            onSubmit={handleCreateBatch} onCancel={()=>setView('list')}
          />
        </div>
      </div>
    );
  }

  // ── Batch Detail View ─────────────────────────────────────────────────
  if (view === 'detail' && selectedReport) {
    const batch = selectedReport;
    const canConfirm  = batch.status === 'draft';
    const canComplete = batch.status === 'confirmed';
    const canReverse  = batch.status === 'confirmed';

    return (
      <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
        <div className="page-header">
          <div>
            <div className="page-title">⚙️ {batch.batchId} — {batch.batchName}</div>
            <div className="page-sub">// Manufacturing Batch Detail</div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={()=>handlePrint(batch.id)} style={actionBtn('#1e3a8a','rgba(30,58,138,0.08)','rgba(30,58,138,0.25)')}>
              🖨️ طباعة
            </button>
            {canConfirm && (
              <button onClick={()=>handleConfirmBatch(batch.id)} style={actionBtn('#7c3aed','rgba(124,58,237,0.08)','rgba(124,58,237,0.25)')}>
                ⚙️ بدء التصنيع
              </button>
            )}
            {canComplete && (
              <button onClick={()=>setCompleteId(batch.id)} style={actionBtn('#16a34a','rgba(22,163,74,0.08)','rgba(22,163,74,0.25)')}>
                ✅ إدخال الإنتاج
              </button>
            )}
            {canReverse && (
              <button onClick={()=>handleReverse(batch.id)} style={actionBtn('#d97706','rgba(217,119,6,0.08)','rgba(217,119,6,0.25)')}>
                ↩ إلغاء
              </button>
            )}
            <button onClick={()=>{setView('list');setSelectedId(null);}} style={{ padding:'8px 16px',
              borderRadius:8, border:'1px solid var(--border)', background:'var(--surface2)',
              color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:12, cursor:'pointer' }}>
              ← رجوع
            </button>
          </div>
        </div>

        {/* Status + Info */}
        <div className="card" style={{ marginBottom:12 }}>
          <div style={{ display:'flex', gap:16, flexWrap:'wrap', alignItems:'center' }}>
            <StatusBadge status={batch.status} />
            <span style={{ fontSize:12, color:'var(--text3)' }}>📅 {batch.date}</span>
            <span style={{ fontSize:12, color:'var(--text3)' }}>🏭 {batch.branchName}</span>
            <span style={{ fontSize:12, color:'var(--text3)' }}>👤 {batch.createdBy}</span>
            {batch.batchType && <span style={{ fontSize:12, color:'var(--accent)', fontWeight:700 }}>🏷️ {batch.batchType}</span>}
          </div>
        </div>

        {/* KPIs */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
          {[
            { label:'الكمية المخططة', value:`${fmtN(safeN(batch.plannedQty))} ${batch.outputUom||''}`, accent:'#1e3a8a' },
            { label:'الكمية الفعلية', value: batch.actualOutput!=null?`${fmtN(batch.actualOutput)} ${batch.outputUom||''}`:'—',
              accent: batch.actualOutput!=null?'#16a34a':'#6b7280' },
            { label:'إجمالي تكلفة المواد', value: fmtC(batch.costing?.totalCost||0), accent:'#dc2626' },
            { label:'تكلفة الوحدة', value: batch.outCostPerUnit?fmtC(batch.outCostPerUnit.costPerUnit):'—', accent:'#7c3aed' },
          ].map(k => (
            <div key={k.label} style={{ background:'var(--surface)', borderRadius:10,
              padding:'14px 16px', border:'1px solid var(--border)', borderTop:`3px solid ${k.accent}` }}>
              <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{k.label}</div>
              <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:15, fontWeight:900, color:k.accent }}>{k.value}</div>
            </div>
          ))}
        </div>

        {/* Materials Table */}
        <div className="card" style={{ padding:0, overflow:'hidden', marginBottom:12 }}>
          <div style={{ padding:'12px 16px', fontWeight:800, fontSize:13, borderBottom:'1px solid var(--border)' }}>
            📦 المواد الخام المستخدمة
          </div>
          <div className="table-wrap">
            <table style={{ minWidth:600 }}>
              <thead>
                <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                  {['المادة الخام','الكمية المستخدمة','تكلفة الوحدة','إجمالي التكلفة'].map(h=>(
                    <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(batch.costing?.breakdown||[]).map((m,i) => (
                  <tr key={m.itemId} style={{ borderBottom:'1px solid var(--border)',
                    background:i%2===0?'transparent':'var(--surface2)' }}>
                    <td style={{ padding:'9px 12px', fontWeight:700 }}>{m.itemName}</td>
                    <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif" }}>{fmtN(m.qty)} {m.uom}</td>
                    <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif" }}>{fmtC(m.unitCost)}</td>
                    <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:800, color:'var(--blue)' }}>{fmtC(m.lineCost)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop:'2px solid var(--border)', background:'var(--surface2)' }}>
                  <td colSpan={3} style={{ padding:'10px 12px', fontWeight:800 }}>الإجمالي</td>
                  <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:15, color:'var(--blue)' }}>
                    {fmtC(batch.costing?.totalCost||0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Waste Report */}
        {batch.wasteReport && (
          <div className="card" style={{ background: batch.wasteReport.isUnder?'rgba(220,38,38,0.04)':'rgba(22,163,74,0.04)',
            border:`1px solid ${batch.wasteReport.isUnder?'rgba(220,38,38,0.2)':'rgba(22,163,74,0.2)'}` }}>
            <div style={{ fontSize:13, fontWeight:800, marginBottom:12 }}>📊 تحليل الإنتاج والانحراف</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, textAlign:'center' }}>
              {[
                {label:'الإنتاج المخطط', value:`${fmtN(batch.wasteReport.plannedOutput)} ${batch.outputUom||''}`, color:'var(--text)'},
                {label:'الإنتاج الفعلي', value:`${fmtN(batch.wasteReport.actualOutput)} ${batch.outputUom||''}`, color:'var(--green)'},
                {label:'الانحراف', value:`${batch.wasteReport.variance>0?'+':''}${fmtN(batch.wasteReport.variance)} (${batch.wasteReport.variancePct.toFixed(1)}%)`,
                  color:batch.wasteReport.isUnder?'var(--red)':'var(--green)'},
                {label:'قيمة الهدر', value:fmtC(batch.wasteReport.wasteValue), color:'var(--orange)'},
              ].map(k => (
                <div key={k.label} style={{ padding:'10px', background:'rgba(255,255,255,0.5)', borderRadius:8 }}>
                  <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{k.label}</div>
                  <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900, color:k.color }}>{k.value}</div>
                </div>
              ))}
            </div>
            <div style={{ textAlign:'center', marginTop:12, padding:'8px', background:'rgba(255,255,255,0.5)',
              borderRadius:8, fontWeight:800, fontSize:13,
              color:batch.wasteReport.isUnder?'var(--red)':batch.wasteReport.isOver?'var(--green)':'var(--green)' }}>
              {batch.wasteReport.status}
            </div>
          </div>
        )}

        {/* Complete Dialog */}
        {completeId === batch.id && (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000,
            display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
            onClick={e=>e.target===e.currentTarget&&setCompleteId(null)}>
            <div style={{ background:'var(--surface)', borderRadius:16, padding:24,
              maxWidth:500, width:'95%', border:'1px solid rgba(22,163,74,0.3)',
              boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
              <CompleteDialog batch={batch} items={items}
                onComplete={(qty,notes)=>handleCompleteBatch(batch.id,qty,notes)}
                onClose={()=>setCompleteId(null)} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── LIST VIEW ─────────────────────────────────────────────────────────
  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom:16 }}>
        <div>
          <div className="page-title">⚙️ إدارة التصنيع</div>
          <div className="page-sub">// Batch Production Management</div>
        </div>
        <button onClick={()=>setView('new')} style={{
          padding:'10px 22px', borderRadius:9, border:'none', cursor:'pointer',
          background:'linear-gradient(135deg,#7c3aed,#6d28d9)', color:'#fff',
          fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
          boxShadow:'0 3px 12px rgba(124,58,237,0.4)', display:'flex', alignItems:'center', gap:6,
        }}>
          + دفعة تصنيع جديدة
        </button>
      </div>

      {/* Success Banner */}
      {successMsg && (
        <div style={{ padding:'11px 16px', borderRadius:9, marginBottom:14,
          background:'rgba(22,163,74,0.08)', border:'1px solid rgba(22,163,74,0.25)',
          fontSize:13, fontWeight:700, color:'var(--green)' }}>
          {successMsg}
        </div>
      )}

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'إجمالي الدفعات', value:stats.total,     accent:'#6b7280' },
          { label:'مسودة',          value:stats.draft,      accent:'#9ca3af' },
          { label:'جارٍ التصنيع',   value:stats.confirmed,  accent:'#2563eb' },
          { label:'مكتملة',         value:stats.completed,  accent:'#16a34a' },
        ].map(k => (
          <div key={k.label} style={{ background:'var(--surface)', borderRadius:10,
            padding:'14px 16px', border:'1px solid var(--border)', borderTop:`3px solid ${k.accent}`,
            textAlign:'center', cursor:'pointer' }}
            onClick={()=>setFilterStatus(k.label==='إجمالي الدفعات'?'':k.label==='مسودة'?'draft':k.label==='جارٍ التصنيع'?'confirmed':'completed')}>
            <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:24, fontWeight:900, color:k.accent }}>{k.value}</div>
            <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginTop:4 }}>{k.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap' }}>
        <select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}
          style={{ padding:'8px 12px', borderRadius:8, border:'1px solid var(--border)',
            background:'var(--surface)', color:'var(--text)', fontFamily:"'Cairo',sans-serif", fontSize:13 }}>
          <option value="">جميع الحالات</option>
          {Object.entries(BATCH_STATUS).map(([k,v])=>(
            <option key={k} value={k}>{v.icon} {v.label}</option>
          ))}
        </select>
        <input value={search} onChange={e=>setSearch(e.target.value)}
          placeholder="بحث بالاسم أو الكود…" style={{ flex:1, padding:'8px 12px',
            borderRadius:8, border:'1px solid var(--border)', background:'var(--surface)',
            color:'var(--text)', fontFamily:"'Cairo',sans-serif", fontSize:13 }} />
      </div>

      {/* Table */}
      <div className="card" style={{ padding:0, overflow:'hidden' }}>
        <div className="table-wrap">
          <table style={{ minWidth:800 }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {['الكود','اسم الدفعة','النوع','الفرع','التاريخ','الكمية المخططة','الحالة','التكلفة','العمليات'].map(h=>(
                  <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
                  <div style={{ fontSize:36, marginBottom:10 }}>⚙️</div>
                  <div style={{ fontWeight:700 }}>لا توجد دفعات تصنيع</div>
                  <div style={{ fontSize:12, marginTop:6 }}>اضغط "+ دفعة تصنيع جديدة" للبدء</div>
                </td></tr>
              ) : filtered.map((b, i) => {
                const costing = calcBatchCost({ materials:b.materials||[], items });
                return (
                  <tr key={b.id} style={{ borderBottom:'1px solid var(--border)',
                    background:i%2===0?'transparent':'var(--surface2)', cursor:'pointer' }}
                    onMouseEnter={e=>e.currentTarget.style.background='rgba(124,58,237,0.03)'}
                    onMouseLeave={e=>e.currentTarget.style.background=i%2===0?'transparent':'var(--surface2)'}
                    onClick={()=>{setSelectedId(b.id);setView('detail');}}>
                    <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontSize:11, color:'var(--text3)' }}>{b.batchId}</td>
                    <td style={{ padding:'10px 12px', fontWeight:800 }}>{b.batchName}</td>
                    <td style={{ padding:'10px 12px', fontSize:12, color:'var(--text2)' }}>{b.batchType||'—'}</td>
                    <td style={{ padding:'10px 12px', fontSize:12, color:'var(--text3)' }}>
                      🏭 رئيسي
                    </td>
                    <td style={{ padding:'10px 12px', fontSize:12, fontFamily:"'Cairo',sans-serif", color:'var(--text3)' }}>{b.date}</td>
                    <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:700 }}>
                      {fmtN(safeN(b.plannedQty))} {b.outputUom||''}
                    </td>
                    <td style={{ padding:'10px 12px' }}><StatusBadge status={b.status} /></td>
                    <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", color:'var(--blue)', fontWeight:700 }}>
                      {fmtC(costing.totalCost)}
                    </td>
                    <td style={{ padding:'10px 12px' }} onClick={e=>e.stopPropagation()}>
                      <div style={{ display:'flex', gap:5 }}>
                        {b.status==='draft' && (
                          <button onClick={()=>handleConfirmBatch(b.id)}
                            style={{ padding:'4px 10px', borderRadius:6, border:'1px solid rgba(124,58,237,0.3)',
                              background:'rgba(124,58,237,0.07)', color:'var(--accent)',
                              fontFamily:"'Cairo',sans-serif", fontSize:10, fontWeight:700, cursor:'pointer' }}>
                            ⚙️ بدء
                          </button>
                        )}
                        {b.status==='confirmed' && (
                          <button onClick={()=>setCompleteId(b.id)}
                            style={{ padding:'4px 10px', borderRadius:6, border:'1px solid rgba(22,163,74,0.3)',
                              background:'rgba(22,163,74,0.07)', color:'var(--green)',
                              fontFamily:"'Cairo',sans-serif", fontSize:10, fontWeight:700, cursor:'pointer' }}>
                            ✅ إتمام
                          </button>
                        )}
                        <button onClick={()=>handlePrint(b.id)}
                          style={{ padding:'4px 10px', borderRadius:6, border:'1px solid rgba(30,58,138,0.25)',
                            background:'rgba(30,58,138,0.06)', color:'var(--blue)',
                            fontFamily:"'Cairo',sans-serif", fontSize:10, fontWeight:700, cursor:'pointer' }}>
                          🖨️
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Complete Dialog (from list) */}
      {completeId && completeId !== selectedId && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000,
          display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={e=>e.target===e.currentTarget&&setCompleteId(null)}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:24,
            maxWidth:500, width:'95%', border:'1px solid rgba(22,163,74,0.3)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <CompleteDialog
              batch={batches.find(b=>b.id===completeId)} items={items}
              onComplete={(qty,notes)=>handleCompleteBatch(completeId,qty,notes)}
              onClose={()=>setCompleteId(null)} />
          </div>
        </div>
      )}
    </div>
  );
}

const lbl = { fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:5, display:'block' };
const actionBtn = (color, bg, border) => ({
  padding:'8px 16px', borderRadius:8, border:`1px solid ${border}`,
  background:bg, color, fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, cursor:'pointer',
});

export default withErrorBoundary(ManufacturingModule, 'Manufacturing');
