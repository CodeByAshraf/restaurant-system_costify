// src/modules/closing/PeriodClosing.jsx
import { useState, useMemo, useCallback } from 'react';
import { useModal } from '../../components/GlobalModal';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import {
  validatePreClose, buildPeriodSnapshot, generateClosingPDF,
  ymToLabel, nextYM, ymToDateRange, todayYM,
} from './closingEngine';

const fmtC = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
const safeN = v => isFinite(+v) ? +v : 0;

// ── Validation Result Card ────────────────────────────────────────────────
function ValidationCard({ result }) {
  if (!result) return null;
  return (
    <div style={{ border:`2px solid ${result.valid?'rgba(22,163,74,0.3)':'rgba(220,38,38,0.3)'}`, borderRadius:12, overflow:'hidden', marginBottom:16 }}>
      <div style={{ padding:'12px 16px', display:'flex', alignItems:'center', gap:10, background:result.valid?'rgba(22,163,74,0.07)':'rgba(220,38,38,0.07)' }}>
        <span style={{ fontSize:22 }}>{result.valid?'✅':'🚫'}</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:14, fontWeight:900, color:result.valid?'var(--green)':'var(--red)' }}>
            {result.valid?'الفترة جاهزة للإغلاق':'لا يمكن إغلاق الفترة — يوجد موانع'}
          </div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
            {result.valid ? 'جميع العمليات مرحّلة' : `${result.blockers.filter(b=>b.severity==='error').length} مانع يجب حله أولاً`}
          </div>
        </div>
        <div style={{ display:'flex', gap:14 }}>
          {[['📊','مبيعات',result.summary?.salesOk],['🗑️','هدر',result.summary?.wasteOk],
            ['↔️','تحويلات',result.summary?.transfersOk],['🛒','استلامات',result.summary?.inboundOk]
          ].map(([icon,label,ok]) => (
            <div key={label} style={{ textAlign:'center' }}>
              <div style={{ fontSize:13 }}>{ok?'✅':'❌'}</div>
              <div style={{ fontSize:9, color:'var(--text3)', marginTop:1 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      {result.blockers.length > 0 && (
        <div style={{ padding:'12px 16px', display:'flex', flexDirection:'column', gap:8 }}>
          {result.blockers.map(b => (
            <div key={b.type} style={{ display:'flex', gap:10, alignItems:'flex-start', padding:'10px 13px', borderRadius:9,
              background:b.severity==='error'?'rgba(220,38,38,0.05)':'rgba(245,158,11,0.05)',
              border:`1px solid ${b.severity==='error'?'rgba(220,38,38,0.2)':'rgba(245,158,11,0.2)'}` }}>
              <span style={{ fontSize:18, flexShrink:0 }}>{b.icon}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:12, fontWeight:800, marginBottom:2, color:b.severity==='error'?'var(--red)':'var(--orange)' }}>
                  {b.label}
                  <span style={{ marginRight:8, padding:'1px 7px', borderRadius:5, fontSize:10,
                    background:b.severity==='error'?'rgba(220,38,38,0.1)':'rgba(245,158,11,0.1)' }}>
                    {b.count} عنصر
                  </span>
                </div>
                <div style={{ fontSize:11, color:'var(--text2)', lineHeight:1.5 }}>{b.message}</div>
              </div>
              <span style={{ fontSize:10, fontWeight:800, padding:'2px 8px', borderRadius:6, flexShrink:0,
                background:b.severity==='error'?'rgba(220,38,38,0.1)':'rgba(245,158,11,0.1)',
                color:b.severity==='error'?'var(--red)':'var(--orange)' }}>
                {b.severity==='error'?'🚫 مانع':'⚠️ تحذير'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
function PeriodClosing({ balances, setBalances, items=[], branches=[], sales=[], waste=[], transfers=[], inbound=[], calc, addLog, currentUser }) {
  const [selBranch,  setSelBranch]  = useState(branches[0]?.id || '');
  const [validation, setValidation] = useState(null);
  const modal = useModal();
  const [isClosing,  setIsClosing]  = useState(false);
  const [lastUndo,   setLastUndo]   = useState(null);
  const [viewSnap,   setViewSnap]   = useState(null);

  const branch = branches.find(b => b.id === selBranch);

  const branchData = useMemo(() => {
    const raw = balances?.[selBranch];
    if (!raw) return { currentPeriod:todayYM(), rows:[], closedPeriods:[] };
    if (Array.isArray(raw)) return { currentPeriod:todayYM(), rows:raw, closedPeriods:[] };
    return { currentPeriod:raw.currentPeriod||todayYM(), rows:raw.rows||[], closedPeriods:raw.closedPeriods||[] };
  }, [balances, selBranch]);

  const { currentPeriod, rows, closedPeriods } = branchData;
  const closedList = useMemo(() => [...closedPeriods].reverse(), [closedPeriods]);

  const currentTotals = useMemo(() => ({
    openVal:  rows.reduce((s,r) => s + safeN(r.openValue), 0),
    closeVal: rows.reduce((s,r) => {
      const cq = r.closeQty===''?0:safeN(r.closeQty);
      const item = items.find(i=>i.id===r.itemId);
      return s + cq * safeN(item?.cost||0);
    }, 0),
  }), [rows, items]);

  const handleCheck = useCallback(() => {
    setValidation(validatePreClose({ branchId:selBranch, periodYM:currentPeriod, sales, waste, transfers, inbound }));
  }, [selBranch, currentPeriod, sales, waste, transfers, inbound]);

  const _doClose = useCallback(async () => {
    if (isClosing) return;
    setIsClosing(true);
    try {
      const closingRows = items.map(item => {
        const ex = rows.find(r=>r.itemId===item.id) || { itemId:item.id, openQty:0, openValue:0, closeQty:'', closeValue:0 };
        const cq = ex.closeQty===''?0:safeN(ex.closeQty);
        return { itemId:item.id, openQty:safeN(ex.openQty), openValue:safeN(ex.openValue), closeQty:cq, closeValue:cq*safeN(item.cost) };
      });

      const snapshot = buildPeriodSnapshot({ branchId:selBranch, branchName:branch?.name||selBranch, periodYM:currentPeriod, items, closingRows, calcReportRows:calc?.reportRows||[], closedBy:currentUser });
      const nextPeriod = nextYM(currentPeriod);
      const newRows = closingRows.map(r => ({ itemId:r.itemId, openQty:r.closeQty, openValue:r.closeValue, closeQty:'', closeValue:0 }));

      setLastUndo({ prevBalances: JSON.parse(JSON.stringify(balances)), snapshot });
      setBalances(prev => ({
        ...prev,
        [selBranch]: {
          currentPeriod: nextPeriod, status:'open', rows:newRows,
          history: [...(prev[selBranch]?.history||[]), { period:currentPeriod, periodLabel:ymToLabel(currentPeriod), closedAt:snapshot.closedAt, closedBy:currentUser, rows:closingRows, isAudit:false }],
          closedPeriods: [...(prev[selBranch]?.closedPeriods||[]), snapshot],
        },
      }));
      setValidation(null);
      addLog?.({ userName:currentUser, action:'finance', module:'period_closing', recordId:snapshot.id,
        description:`🔒 إغلاق: ${ymToLabel(currentPeriod)} — ${branch?.name} — قصور: ${fmtC(snapshot.totalShortVal)} زيادة: ${fmtC(snapshot.totalOverVal)}` });
    } finally { setIsClosing(false); }
  }, [isClosing, items, rows, selBranch, branch, currentPeriod, calc, currentUser, addLog, setBalances, balances]);

  const handleClose = useCallback(async () => {
    if (isClosing || !validation?.valid) return;

    // ── تحقق: هل جميع أرصدة الخامات = صفر؟ ──────────────────────
    const allZero = rows.length === 0 || rows.every(r => {
      const openQty  = safeN(r.openQty);
      const closeQty = r.closeQty === '' ? 0 : safeN(r.closeQty);
      return openQty === 0 && closeQty === 0;
    });

    if (allZero) {
      modal.confirm({
        type:         'warning',
        title:        '⚠️ جميع أرصدة الخامات = 0',
        message:      'قد يشير ذلك إلى:',
        content:      '• عدم وجود حركة مسجّلة في هذه الفترة\n• أو خطأ في الترحيل\n\nتأكد من صحة البيانات قبل إغلاق الفترة.',
        confirmLabel: 'استمرار في الإغلاق',
        cancelLabel:  'مراجعة البيانات',
        onConfirm:    () => _doClose(),
      });
      return;
    }

    _doClose();
  }, [isClosing, validation, rows, items, selBranch, branch, currentPeriod, calc, currentUser, addLog, setBalances, balances, modal]);

  const handleUndo = useCallback(() => {
    if (!lastUndo) return;
    modal.confirm({
      title: 'تراجع عن الإغلاق',
      message: `تراجع عن إغلاق "${lastUndo.snapshot.periodLabel}"؟`,
      type: 'warning',
      confirmLabel: 'تراجع',
      onConfirm: () => {
        setBalances(lastUndo.prevBalances);
        addLog?.({ userName:currentUser, action:'finance', module:'period_closing', recordId:lastUndo.snapshot.id, description:`↩ تراجع: ${lastUndo.snapshot.periodLabel} — ${branch?.name}` });
        setLastUndo(null);
      },
    });
  }, [lastUndo, setBalances, addLog, currentUser, branch]);

  const handlePrint = useCallback((snap) => {
    const w = window.open('','_blank','width=1100,height=800,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(generateClosingPDF(snap)); w.document.close();
  }, []);

  const handleDelete = useCallback((snapId) => {
    modal.confirmDelete({
      title: 'حذف السجل',
      message: 'هل تريد حذف هذا السجل المؤرشف؟',
      onConfirm: () => setBalances(prev => ({ ...prev, [selBranch]: { ...prev[selBranch], closedPeriods:(prev[selBranch]?.closedPeriods||[]).filter(s=>s.id!==snapId) } })),
    });
  }, [selBranch, setBalances]);

  const rBtn = (color, bg, border) => ({ padding:'5px 10px', borderRadius:7, cursor:'pointer', background:bg, border:`1px solid ${border}`, color, fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700 });

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
      <div className="page-header" style={{ marginBottom:16 }}>
        <div><div className="page-title">🔒 إغلاق الفترات</div><div className="page-sub">// Period Closing — الشورت والأوفر</div></div>
        {lastUndo && <button onClick={handleUndo} style={{ padding:'8px 16px', borderRadius:8, cursor:'pointer', border:'1px solid rgba(245,158,11,0.35)', background:'rgba(245,158,11,0.08)', color:'var(--orange)', fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:12 }}>↩ تراجع عن الإغلاق الأخير</button>}
      </div>

      {/* Branch + Info */}
      <div className="card" style={{ marginBottom:16 }}>
        <div style={{ display:'flex', gap:16, alignItems:'flex-end', flexWrap:'wrap' }}>
          <div>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:5 }}>الفرع</div>
            <select value={selBranch} onChange={e=>{setSelBranch(e.target.value);setValidation(null);}}
              style={{ padding:'8px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, color:'var(--text)', fontSize:13, fontFamily:"'Cairo',sans-serif", fontWeight:700, outline:'none', minWidth:180 }}>
              {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:5 }}>الفترة الحالية</div>
            <div style={{ fontSize:17, fontWeight:900 }}>{ymToLabel(currentPeriod)}</div>
            <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>{ymToDateRange(currentPeriod).from} → {ymToDateRange(currentPeriod).to}</div>
          </div>
          <div style={{ display:'flex', gap:16 }}>
            {[['رصيد أول المدة',currentTotals.openVal,'var(--green)'],['رصيد آخر المدة',currentTotals.closeVal,'var(--blue)']].map(([l,v,c])=>(
              <div key={l}><div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>{l}</div><div style={{ fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:c }}>{fmtC(v)}</div></div>
            ))}
          </div>
          <div style={{ marginRight:'auto' }}>
            <button onClick={handleCheck} style={{ padding:'10px 22px', borderRadius:9, border:'none', cursor:'pointer', background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff', fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13, boxShadow:'0 2px 10px rgba(30,58,138,0.3)' }}>
              🔍 فحص الجاهزية للإغلاق
            </button>
          </div>
        </div>
      </div>

      {/* Validation */}
      {validation && (
        <div className="card" style={{ marginBottom:16 }}>
          <ValidationCard result={validation} />
          {validation.valid && (
            <button onClick={handleClose} disabled={isClosing}
              style={{ width:'100%', padding:'13px', borderRadius:10, border:'none', cursor:isClosing?'not-allowed':'pointer',
                background:isClosing?'var(--surface2)':'linear-gradient(135deg,#15803d,#16a34a)', color:isClosing?'var(--text3)':'#fff',
                fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:15, boxShadow:isClosing?'none':'0 3px 14px rgba(21,128,61,0.35)' }}>
              {isClosing?'⏳ جارٍ الإغلاق...':`🔒 إغلاق فترة ${ymToLabel(currentPeriod)} نهائياً`}
            </button>
          )}
        </div>
      )}

      {/* Closed Periods Grid */}
      <div className="card">
        <div style={{ fontSize:14, fontWeight:800, marginBottom:14, display:'flex', justifyContent:'space-between' }}>
          <span>📁 الفترات المغلقة <span style={{ fontSize:11, color:'var(--text3)', fontWeight:600 }}>({closedList.length} — {branch?.name})</span></span>
        </div>
        {closedList.length === 0 ? (
          <div style={{ textAlign:'center', padding:'44px 0', color:'var(--text3)' }}>
            <div style={{ fontSize:44, marginBottom:10 }}>📂</div>
            <div style={{ fontSize:13, fontWeight:700, color:'var(--text2)' }}>لا توجد فترات مغلقة بعد</div>
            <div style={{ fontSize:11, marginTop:4 }}>اضغط "فحص الجاهزية" ثم أغلق الفترة</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table style={{ minWidth:900 }}>
              <thead>
                <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                  {['الفترة','من / إلى','رصيد أول المدة','رصيد آخر المدة','القصور','الزيادة','تاريخ الإغلاق','العمليات'].map(h=>(
                    <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {closedList.map((snap,i)=>(
                  <tr key={snap.id} style={{ borderBottom:'1px solid var(--border)', background:i%2===0?'transparent':'var(--surface2)' }}
                    onMouseEnter={e=>e.currentTarget.style.background='var(--surface2)'}
                    onMouseLeave={e=>e.currentTarget.style.background=i%2===0?'transparent':'var(--surface2)'}>
                    <td style={{ padding:'10px 12px', fontWeight:900, fontSize:13 }}>{snap.periodLabel}<div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>🔒 مغلقة</div></td>
                    <td style={{ padding:'10px 12px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>{snap.periodFrom}<br/>{snap.periodTo}</td>
                    <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", color:'var(--green)', fontWeight:700 }}>{fmtC(snap.totalOpenVal)}</td>
                    <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", color:'var(--blue)', fontWeight:700 }}>{fmtC(snap.totalCloseVal)}</td>
                    <td style={{ padding:'10px 12px' }}>
                      {snap.totalShortVal>0?<div><div style={{ fontFamily:"'Cairo',sans-serif", color:'var(--red)', fontWeight:800 }}>🔴 {fmtC(snap.totalShortVal)}</div><div style={{ fontSize:10, color:'var(--text3)' }}>{snap.totalShortCount} صنف</div></div>:<span style={{ color:'var(--text3)', fontSize:11 }}>—</span>}
                    </td>
                    <td style={{ padding:'10px 12px' }}>
                      {snap.totalOverVal>0?<div><div style={{ fontFamily:"'Cairo',sans-serif", color:'var(--green)', fontWeight:800 }}>🟢 {fmtC(snap.totalOverVal)}</div><div style={{ fontSize:10, color:'var(--text3)' }}>{snap.totalOverCount} صنف</div></div>:<span style={{ color:'var(--text3)', fontSize:11 }}>—</span>}
                    </td>
                    <td style={{ padding:'10px 12px', fontSize:11, color:'var(--text3)' }}><div>{snap.closedBy}</div><div style={{ fontSize:10, fontFamily:"'Cairo',sans-serif", marginTop:2 }}>{snap.closedAt?.slice(0,10)}</div></td>
                    <td style={{ padding:'10px 12px' }}>
                      <div style={{ display:'flex', gap:5 }}>
                        <button onClick={()=>setViewSnap(snap)} style={rBtn('var(--blue)','rgba(37,99,235,0.08)','rgba(37,99,235,0.25)')}>👁️ عرض</button>
                        <button onClick={()=>handlePrint(snap)} style={rBtn('#1e3a8a','rgba(30,58,138,0.07)','rgba(30,58,138,0.25)')}>🖨️ PDF</button>
                        <button onClick={()=>handleDelete(snap.id)} style={rBtn('var(--red)','rgba(220,38,38,0.07)','rgba(220,38,38,0.25)')}>🗑️</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              {closedList.length>1&&(
                <tfoot>
                  <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                    <td colSpan={4} style={{ padding:'9px 12px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>الإجمالي ({closedList.length} فترة)</td>
                    <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, color:'var(--red)' }}>{fmtC(closedList.reduce((s,sn)=>s+sn.totalShortVal,0))}</td>
                    <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, color:'var(--green)' }}>{fmtC(closedList.reduce((s,sn)=>s+sn.totalOverVal,0))}</td>
                    <td colSpan={2}/>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* View Snapshot Modal */}
      {viewSnap&&(
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.65)', zIndex:9900, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={e=>e.target===e.currentTarget&&setViewSnap(null)}>
          <div style={{ width:'100%', maxWidth:820, maxHeight:'88vh', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:14, overflow:'hidden', display:'flex', flexDirection:'column', boxShadow:'0 20px 60px rgba(0,0,0,0.4)' }}>
            <div style={{ padding:'14px 18px', background:'var(--surface2)', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
              <div><div style={{ fontSize:15, fontWeight:900 }}>🔒 {viewSnap.periodLabel} — {viewSnap.branchName}</div><div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{viewSnap.periodFrom} → {viewSnap.periodTo} | أُغلقت: {viewSnap.closedAt?.slice(0,10)}</div></div>
              <div style={{ display:'flex', gap:8 }}>
                <button onClick={()=>handlePrint(viewSnap)} style={{ padding:'7px 14px', borderRadius:8, border:'none', cursor:'pointer', background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff', fontFamily:"'Cairo',sans-serif", fontWeight:700, fontSize:12 }}>🖨️ PDF</button>
                <button onClick={()=>setViewSnap(null)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text3)', fontSize:22 }}>✕</button>
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', borderBottom:'1px solid var(--border)', flexShrink:0 }}>
              {[['أول المدة',fmtC(viewSnap.totalOpenVal),'var(--green)'],['آخر المدة',fmtC(viewSnap.totalCloseVal),'var(--blue)'],['القصور',fmtC(viewSnap.totalShortVal),'var(--red)'],['الزيادة',fmtC(viewSnap.totalOverVal),'var(--green)']].map(([l,v,c])=>(
                <div key={l} style={{ padding:'12px 16px', textAlign:'center', borderLeft:'1px solid var(--border)' }}>
                  <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{l}</div>
                  <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:15, fontWeight:900, color:c }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ overflowY:'auto', flex:1 }}>
              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead style={{ position:'sticky', top:0, zIndex:1 }}>
                  <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                    {['الصنف','أول المدة','مشتريات','استهلاك','هدر','ختامي متوقع','ختامي فعلي','الفرق','الحالة'].map(h=>(
                      <th key={h} style={{ padding:'8px 10px', textAlign:'right', fontSize:10, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {viewSnap.calcSnapshot.map((r,i)=>(
                    <tr key={r.itemId} style={{ borderBottom:'1px solid var(--border)', background:i%2===0?'transparent':'var(--surface2)' }}>
                      <td style={{ padding:'8px 10px', fontSize:12, fontWeight:700 }}>{r.itemName}</td>
                      {[r.openQty,r.purchQty,r.theoConsumption,r.wasteQty,r.expectedEnding,r.actualEnding].map((v,j)=>(
                        <td key={j} style={{ padding:'8px 10px', fontFamily:"'Cairo',sans-serif", fontSize:11, textAlign:'center' }}>{(v||0).toLocaleString('ar-EG',{minimumFractionDigits:0})}</td>
                      ))}
                      <td style={{ padding:'8px 10px', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:800, textAlign:'center', color:r.status==='قصور'?'var(--red)':r.status==='زيادة'?'var(--green)':'var(--text)' }}>{(r.varianceQty||0).toLocaleString('ar-EG',{minimumFractionDigits:0})}</td>
                      <td style={{ padding:'8px 10px', textAlign:'center' }}>
                        <span style={{ padding:'2px 8px', borderRadius:8, fontSize:10, fontWeight:800,
                          background:r.status==='قصور'?'rgba(220,38,38,0.1)':r.status==='زيادة'?'rgba(22,163,74,0.1)':'var(--surface3)',
                          color:r.status==='قصور'?'var(--red)':r.status==='زيادة'?'var(--green)':'var(--text3)' }}>{r.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding:'10px 16px', borderTop:'1px solid var(--border)', display:'flex', justifyContent:'flex-end', flexShrink:0 }}>
              <button onClick={()=>setViewSnap(null)} style={{ padding:'8px 22px', borderRadius:8, cursor:'pointer', border:'1px solid var(--border)', background:'var(--surface2)', color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700 }}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(PeriodClosing, 'PeriodClosing');
