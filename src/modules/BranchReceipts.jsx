import { useState, useMemo, useRef, useEffect } from 'react';
import { fmt, fmtC } from '../utils/helpers';
import SlidePanel from '../components/SlidePanel';
import { withErrorBoundary } from '../components/ErrorBoundary';

const todayStr = () => new Date().toISOString().slice(0,10);
const firstOfM = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

// ── نفس منطق Waste تماماً ────────────────────────────────────
const getStatus = (r) => {
  if (r.status === 'final_posted')  return 'final_posted';
  if (r.status === 'temp_posted')   return 'temp_posted';
  if (r.transferred)                return 'final_posted'; // legacy
  if (r.status === 'pending_receipt') return 'pending_receipt';
  return 'draft';
};

const STATUS_META = {
  pending_receipt: { label:'في انتظار التأكيد', icon:'🔔', color:'var(--orange)', bg:'rgba(245,166,35,0.12)' },
  draft:           { label:'مؤكد — جاهز للترحيل', icon:'📋', color:'var(--blue)',  bg:'rgba(37,99,235,0.1)'  },
  temp_posted:     { label:'ترحيل مؤقت',        icon:'🔍', color:'var(--blue)',   bg:'rgba(91,164,245,0.12)' },
  final_posted:    { label:'ترحيل نهائي',       icon:'✅', color:'var(--green)',  bg:'rgba(31,212,160,0.12)' },
};

function StatusBadge({ r }) {
  const st   = getStatus(r);
  const meta = STATUS_META[st];
  return (
    <span style={{ background:meta.bg, color:meta.color,
      padding:'2px 10px', borderRadius:10, fontSize:11, fontWeight:800, whiteSpace:'nowrap' }}>
      {meta.icon} {meta.label}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════
function BranchReceipts({ outbound, setOutbound, purchases, setPurchases, branches, branchFilter, setBranchFilter, items, departments = [], addLog, currentUser }) {
  // أقسام الصرف من المخزن (shared store)
  const [deptFilter,   setDeptFilter]   = useState('');
  const [dateFrom,     setDateFrom]     = useState(firstOfM());
  const [dateTo,       setDateTo]       = useState(todayStr());
  const [filterStatus, setFilterStatus] = useState('all');
  const [detailId,     setDetailId]     = useState(null);
  const [postDlg,      setPostDlg]      = useState(null); // 'temp' | 'final'
  const [postDone,     setPostDone]     = useState(null);
  const postDoneTimer = useRef(null);
  useEffect(() => () => clearTimeout(postDoneTimer.current), []);

  // ── فلترة ────────────────────────────────────────────────────
  const allBranchRows = useMemo(() =>
    outbound.filter(r => branchFilter === 'ALL' || r.branchId === branchFilter),
    [outbound, branchFilter]
  );

  const inRange = useMemo(() =>
    allBranchRows.filter(r => (!dateFrom || r.date >= dateFrom) && (!dateTo || r.date <= dateTo)),
    [allBranchRows, dateFrom, dateTo]
  );

  const branchRows = useMemo(() =>
    inRange.filter(r => {
      if (deptFilter && r.departmentId !== deptFilter) return false;
      const st = getStatus(r);
      if (filterStatus === 'draft')        return st === 'draft';
      if (filterStatus === 'temp_posted')  return st === 'temp_posted';
      if (filterStatus === 'final_posted') return st === 'final_posted';
      return true;
    }),
    [inRange, filterStatus]
  );

  // بنود قابلة للترحيل المؤقت (draft فقط)
  const canTempPost  = useMemo(() => inRange.filter(r => getStatus(r) === 'draft'),      [inRange]);
  // بنود قابلة للترحيل النهائي (draft + temp_posted)
  const canFinalPost = useMemo(() => inRange.filter(r => ['draft','temp_posted'].includes(getStatus(r))), [inRange]);

  const calcVal = (list) => list.reduce((s,r) => s+(r.total||0), 0);

  const counts = useMemo(() => ({
    pending_receipt: allBranchRows.filter(r => getStatus(r) === 'pending_receipt').length,
    draft:           allBranchRows.filter(r => getStatus(r) === 'draft').length,
    temp_posted:     allBranchRows.filter(r => getStatus(r) === 'temp_posted').length,
    final_posted:    allBranchRows.filter(r => getStatus(r) === 'final_posted').length,
  }), [allBranchRows]);

  const detailRow = outbound.find(r => r.id === detailId);

  // ── ترحيل ────────────────────────────────────────────────────
  const handlePost = (type) => {
    const now  = new Date().toISOString();
    const list = type === 'temp' ? canTempPost : canFinalPost;
    if (!list.length) return;
    const ids = new Set(list.map(r => r.id));

    // ── Pre-compute purchase entries before any mutation ────────
    const targetList = type === 'temp'
      ? list.filter(r => getStatus(r) === 'draft')
      : list.filter(r => ['draft','temp_posted'].includes(getStatus(r)));
    const outboundIds  = new Set(targetList.map(r => `PO-TR-${r.id}`));
    const newPurchases = targetList.map(r => ({
      id:           `PO-TR-${r.id}`,
      invoiceNo:    `ترحيل-${r.id}`,
      supplier:     'صرف من المخازن',
      date:         r.date,
      itemId:       r.itemId,
      qty:          r.qty,
      unitCost:     r.unitCost,
      branchId:     r.branchId,
      fromOutbound: r.id,
      status:       type === 'final' ? 'final_posted' : 'temp_posted',
      transferred:  type === 'final',
    }));

    // ── ATOMIC: outbound status + purchases in one commit ────────
    commitBranchReceiptsPost({
      outboundUpdater: prev => prev.map(r => {
        if (!ids.has(r.id)) return r;
        const cur = getStatus(r);
        if (type === 'temp' && cur === 'draft')
          return { ...r, status:'temp_posted', confirmedAt:now, confirmedBy:currentUser };
        if (type === 'final' && (cur === 'draft' || cur === 'temp_posted'))
          return { ...r, status:'final_posted', confirmedAt:r.confirmedAt||now, transferredAt:now, transferred:true };
        return r;
      }),
      purchasesUpdater: prev => [
        ...prev.filter(p => !outboundIds.has(p.id)),
        ...newPurchases,
      ],
    });

    addLog?.({ userName:currentUser, action:'finance', module:'branch_receipts',
      recordId:`RCPT-${type.toUpperCase()}-${Date.now()}`,
      description:`${type==='temp'?'ترحيل مؤقت':'ترحيل نهائي'} استلامات: ${list.length} بند — ${fmtC(calcVal(list))}` });

    setPostDlg(null);
    setPostDone(type);
    clearTimeout(postDoneTimer.current);
    postDoneTimer.current = setTimeout(() => setPostDone(null), 4000);
  };

  // ── revert temp → draft ───────────────────────────────────────
  const handleRevert = (id) => {
    setOutbound(prev => prev.map(r =>
      r.id === id && getStatus(r) === 'temp_posted'
        ? { ...r, status:'draft', confirmedAt:null }
        : r
    ));
  };

  const dlgList = postDlg === 'temp' ? canTempPost : canFinalPost;
  const dlgVal  = calcVal(dlgList);

  return (
    <div style={{ padding:'24px 28px' }}>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">📦 استلامات الفرع</div>
          <div className="page-sub">// الصرفيات الواردة من المخازن المركزية</div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
          {/* ترحيل مؤقت */}
          <button onClick={() => setPostDlg('temp')} disabled={canTempPost.length === 0}
            style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 16px', borderRadius:9, border:'none',
              background:canTempPost.length>0?'linear-gradient(135deg,#2563eb,#1d4ed8)':'var(--surface2)',
              color:canTempPost.length>0?'#fff':'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
              cursor:canTempPost.length>0?'pointer':'not-allowed',
              boxShadow:canTempPost.length>0?'0 2px 10px rgba(37,99,235,0.3)':'none' }}>
            🔍 ترحيل مؤقت
            {canTempPost.length>0 && <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 7px', fontSize:11 }}>{canTempPost.length}</span>}
          </button>
          {/* ترحيل نهائي */}
          <button onClick={() => setPostDlg('final')} disabled={canFinalPost.length === 0}
            style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 16px', borderRadius:9, border:'none',
              background:canFinalPost.length>0?'linear-gradient(135deg,#16a34a,#15803d)':'var(--surface2)',
              color:canFinalPost.length>0?'#fff':'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
              cursor:canFinalPost.length>0?'pointer':'not-allowed',
              boxShadow:canFinalPost.length>0?'0 2px 10px rgba(22,163,74,0.3)':'none' }}>
            ✅ ترحيل نهائي
            {canFinalPost.length>0 && <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 7px', fontSize:11 }}>{canFinalPost.length}</span>}
          </button>
        </div>
      </div>

      {/* ── رسالة نجاح ── */}
      {postDone && (
        <div style={{ padding:'11px 16px', borderRadius:10, marginBottom:14,
          background:postDone==='temp'?'rgba(37,99,235,0.1)':'rgba(22,163,74,0.1)',
          border:`1px solid ${postDone==='temp'?'rgba(37,99,235,0.3)':'rgba(22,163,74,0.3)'}`,
          display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:18 }}>{postDone==='temp'?'🔍':'✅'}</span>
          <div>
            <div style={{ fontWeight:800, fontSize:13, color:postDone==='temp'?'var(--blue)':'var(--green)' }}>
              {postDone==='temp' ? 'تم الترحيل المؤقت!' : 'تم الترحيل النهائي وإضافة الكميات للاستهلاك!'}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {postDone==='temp'
                ? 'يمكن مراجعة البيانات وإعادتها أو ترحيلها نهائياً لاحقاً'
                : 'ظهرت الكميات الآن في تقرير القصور والزيادة'}
            </div>
          </div>
        </div>
      )}

      {/* ── فلتر الفرع ── */}
      <div style={{ display:'flex', gap:8, marginBottom:14, alignItems:'center', flexWrap:'wrap' }}>
        <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>الفرع:</span>
        {[{ id:'ALL', name:'كل الفروع' }, ...branches].map(b => {
          const cnt = outbound.filter(r => getStatus(r)==='draft' && (b.id==='ALL'||r.branchId===b.id)).length;
          return (
            <button key={b.id} onClick={() => setBranchFilter(b.id)}
              style={{ padding:'6px 14px', borderRadius:8, position:'relative',
                border:`1.5px solid ${branchFilter===b.id?'var(--accent)':'var(--border2)'}`,
                background:branchFilter===b.id?'rgba(245,166,35,0.1)':'var(--surface2)',
                color:branchFilter===b.id?'var(--accent)':'var(--text2)',
                fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12, cursor:'pointer' }}>
              {b.name}
              {cnt>0 && <span style={{ position:'absolute', top:-6, left:-6, background:'var(--red)', color:'#fff', borderRadius:'50%', width:16, height:16, fontSize:9, fontWeight:900, display:'flex', alignItems:'center', justifyContent:'center' }}>{cnt}</span>}
            </button>
          );
        })}
      </div>

      {/* ── فلتر التاريخ ── */}
      <div style={{ display:'flex', gap:10, marginBottom:14, alignItems:'center', flexWrap:'wrap' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'7px 14px', borderRadius:10, background:'var(--surface2)', border:'1px solid var(--border)' }}>
          <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>📅 من</span>
          <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)}
            style={{ background:'transparent', border:'none', outline:'none', fontFamily:'Cairo,sans-serif', fontSize:13, color:'var(--text)', cursor:'pointer' }}/>
          <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>إلى</span>
          <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)}
            style={{ background:'transparent', border:'none', outline:'none', fontFamily:'Cairo,sans-serif', fontSize:13, color:'var(--text)', cursor:'pointer' }}/>
        </div>
        <button onClick={()=>{setDateFrom(firstOfM());setDateTo(todayStr());}}
          style={{ padding:'6px 12px', borderRadius:8, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text3)', fontFamily:'Cairo,sans-serif', fontSize:12, cursor:'pointer' }}>
          ↺ الشهر
        </button>
      </div>

      {/* ── بنر تنبيه لو فيه بنود في انتظار التأكيد ── */}
      {counts.pending_receipt > 0 && (
        <div style={{ padding:'12px 16px', borderRadius:10, marginBottom:14,
          background:'rgba(245,166,35,0.1)', border:'2px solid rgba(245,166,35,0.4)',
          display:'flex', alignItems:'center', gap:12 }}>
          <span style={{ fontSize:26 }}>🔔</span>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:900, fontSize:14, color:'var(--accent)' }}>
              {counts.pending_receipt} صرفية من المخازن في انتظار تأكيد الاستلام
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
              راجع البضاعة الواصلة — اضغط «✅ تأكيد الاستلام» لكل بند لتفعيل الترحيل
            </div>
          </div>
          <button onClick={()=>setFilterStatus('pending_receipt')}
            style={{ padding:'7px 14px', borderRadius:8, border:'1px solid rgba(245,166,35,0.4)',
              background:'rgba(245,166,35,0.15)', color:'var(--accent)',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12, cursor:'pointer' }}>
            عرض المعلق
          </button>
        </div>
      )}

      {/* ── KPI cards (قابلة للضغط للفلترة) ── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, marginBottom:14 }}>
        {[
          ['pending_receipt','🔔 انتظار تأكيد', counts.pending_receipt, 'var(--orange)'],
          ['draft',          '📋 مؤكد',          counts.draft,           'var(--blue)'  ],
          ['temp_posted',    '🔍 مؤقت',          counts.temp_posted,     'var(--blue)'  ],
          ['final_posted',   '✅ نهائي',         counts.final_posted,    'var(--green)' ],
        ].map(([st,label,count,color])=>(
          <div key={st} className="kpi-card"
            style={{ borderTop:`3px solid ${color}`, cursor:'pointer',
              outline:filterStatus===st?`2px solid ${color}`:'none', outlineOffset:2 }}
            onClick={()=>setFilterStatus(filterStatus===st?'all':st)}>
            <div className="kpi-label">{label}</div>
            <div className="kpi-value" style={{ color, fontSize:22 }}>{count}</div>
            <div className="kpi-sub">{filterStatus===st?'انقر للإلغاء':'انقر للفلترة'}</div>
          </div>
        ))}
      </div>

      {/* ── الجدول ── */}
      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
              {[['all','الكل'],['pending_receipt','🔔 انتظار'],['draft','📋 مؤكد'],['temp_posted','🔍 مؤقت'],['final_posted','✅ نهائي']].map(([v,l])=>(
                <button key={v} onClick={()=>setFilterStatus(v)}
                  style={{ padding:'5px 12px', borderRadius:7, border:'none', cursor:'pointer', fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12,
                    background:filterStatus===v?'var(--accent)':'var(--surface2)',
                    color:filterStatus===v?'#fff':'var(--text2)' }}>
                  {l}
                </button>
              ))}
            </div>
            {departments.length > 0 && (
              <select className="form-select" style={{ minWidth:140, fontSize:12 }}
                value={deptFilter} onChange={e=>setDeptFilter(e.target.value)}>
                <option value="">🏪 كل الأقسام</option>
                {departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            )}
            {deptFilter && (
              <button className="btn btn-ghost btn-sm" onClick={()=>setDeptFilter('')}>✕ مسح القسم</button>
            )}
          </div>
          <div className="list-toolbar-left">
            <span style={{ fontSize:12, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>
              {branchRows.length} سجل — {fmtC(branchRows.reduce((s,r)=>s+(r.total||0),0))}
            </span>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{ minWidth:1060 }}>
            <thead><tr>
              <th>التاريخ</th><th>الفرع</th>
              <th style={{ color:'var(--accent)' }}>القسم</th>
              <th>الخامة</th><th>الوحدة</th>
              <th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th>
              <th>ملاحظات</th><th>الحالة</th><th></th>
            </tr></thead>
            <tbody>
              {branchRows.length===0 && (
                <tr><td colSpan={11}>
                  <div className="empty-state">
                    <div className="empty-state-icon">📦</div>
                    <div className="empty-state-title">لا توجد سجلات</div>
                    <div className="empty-state-sub">{dateFrom} — {dateTo}</div>
                  </div>
                </td></tr>
              )}
              {branchRows.map(r => {
                const st = getStatus(r);
                return (
                  <tr key={r.id} style={{
                    background: st==='pending_receipt'?'rgba(245,166,35,0.04)'
                      : st==='final_posted'?'rgba(31,212,160,0.02)'
                      : st==='temp_posted'?'rgba(91,164,245,0.02)':'transparent',
                    opacity:st==='final_posted'?0.85:1,
                  }}>
                    <td className="td-mono">{r.date}</td>
                    <td className="td-main">{r.branchName}</td>
                    <td style={{ padding:'8px 10px' }}>
                      {r.departmentName ? (
                        <span style={{ display:'inline-flex', alignItems:'center', gap:5,
                          padding:'3px 9px', borderRadius:6, fontSize:11, fontWeight:800,
                          background:'rgba(124,58,237,0.08)', color:'var(--accent)',
                          border:'1px solid rgba(124,58,237,0.2)', whiteSpace:'nowrap' }}>
                          🏪 {r.departmentName}
                        </span>
                      ) : (
                        <span style={{ fontSize:11, color:'var(--text3)' }}>—</span>
                      )}
                    </td>
                    <td className="td-main">{r.itemName}</td>
                    <td style={{ fontSize:11, color:'var(--text3)' }}>{r.uom}</td>
                    <td className="td-mono" style={{ fontWeight:900 }}>{fmt(r.qty,3)}</td>
                    <td className="td-mono">{fmtC(r.unitCost)}</td>
                    <td className="td-mono" style={{ color:'var(--green)', fontWeight:700 }}>{fmtC(r.total)}</td>
                    <td style={{ fontSize:11, color:'var(--text3)', maxWidth:100, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{r.notes||'—'}</td>
                    <td><StatusBadge r={r} /></td>
                    <td>
                      <div className="row-actions">
                        {/* pending_receipt: زر تأكيد الاستلام فقط */}
                        {st === 'pending_receipt' && (
                          <button
                            onClick={() => setOutbound(prev => prev.map(x =>
                              x.id === r.id
                                ? { ...x, status:'draft', confirmedAt:new Date().toISOString(), confirmedBy:currentUser }
                                : x
                            ))}
                            style={{ padding:'5px 12px', borderRadius:8, border:'none', cursor:'pointer',
                              background:'linear-gradient(135deg,#16a34a,#15803d)', color:'#fff',
                              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
                              boxShadow:'0 2px 8px rgba(22,163,74,0.3)', whiteSpace:'nowrap' }}>
                            ✅ تأكيد الاستلام
                          </button>
                        )}
                        {/* draft (مؤكد): زر تفاصيل */}
                        {st === 'draft' && (
                          <button onClick={()=>setDetailId(r.id)}
                            style={{ padding:'4px 10px', borderRadius:6, border:'1px solid var(--border2)',
                              background:'var(--surface2)', color:'var(--text2)',
                              fontFamily:'Cairo,sans-serif', fontSize:11, fontWeight:700, cursor:'pointer' }}>
                            تفاصيل
                          </button>
                        )}
                        {/* temp_posted: رجوع */}
                        {st === 'temp_posted' && (
                          <button className="btn btn-ghost btn-sm" onClick={()=>handleRevert(r.id)}>↩ رجوع</button>
                        )}
                        {/* final_posted: للقراءة فقط */}
                        {st === 'final_posted' && (
                          <button onClick={()=>setDetailId(r.id)}
                            style={{ padding:'4px 10px', borderRadius:6, border:'1px solid var(--border2)',
                              background:'var(--surface2)', color:'var(--text3)',
                              fontFamily:'Cairo,sans-serif', fontSize:11, cursor:'pointer' }}>
                            تفاصيل
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {branchRows.length>0 && (
                <tr className="totals-row">
                  <td colSpan={6} className="td-main">الإجمالي</td>
                  <td className="td-mono" style={{ color:'var(--green)' }}>{fmtC(branchRows.reduce((s,r)=>s+(r.total||0),0))}</td>
                  <td colSpan={3}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══ SlidePanel التفاصيل ══ */}
      <SlidePanel open={!!detailId} onClose={()=>setDetailId(null)}
        title="تفاصيل الاستلام" subtitle="// بيانات الصرف الوارد من المخازن" icon="📦" width={440}>
        {detailRow && (() => {
          const st   = getStatus(detailRow);
          const meta = STATUS_META[st];
          return (
            <div>
              <div style={{ background:meta.bg, border:`1px solid ${meta.color}40`, borderRadius:10, padding:'12px 16px', marginBottom:16, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontSize:11, color:'var(--text3)', marginBottom:4 }}>رقم العملية</div>
                  <div style={{ fontFamily:'Cairo,sans-serif', fontWeight:900, fontSize:14, color:'var(--accent)' }}>{detailRow.id}</div>
                </div>
                <StatusBadge r={detailRow} />
              </div>
              {[
                ['📅 التاريخ',     detailRow.date,             ''],
                ['🏢 الفرع',       detailRow.branchName,       'td-main'],
                ['📦 الخامة',      detailRow.itemName,         'td-main'],
                ['⚖️ الوحدة',      detailRow.uom,              ''],
                ['🔢 الكمية',      fmt(detailRow.qty,3),       'td-mono'],
                ['💵 سعر الوحدة', fmtC(detailRow.unitCost),   'td-mono'],
                ['💰 الإجمالي',    fmtC(detailRow.total),      'td-mono'],
                ['📝 ملاحظات',     detailRow.notes||'—',       ''],
              ].map(([label,value,cls])=>(
                <div key={label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom:'1px solid var(--border)' }}>
                  <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>{label}</span>
                  <span className={cls} style={{ fontSize:13 }}>{value}</span>
                </div>
              ))}
              {st==='temp_posted' && (
                <div style={{ marginTop:14, padding:'10px 14px', borderRadius:9, background:'rgba(91,164,245,0.08)', border:'1px solid rgba(91,164,245,0.2)' }}>
                  <div style={{ fontSize:11, color:'var(--blue)', fontWeight:800 }}>🔍 تم الترحيل المؤقت</div>
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>يمكن إعادته لمعلق أو ترحيله نهائياً</div>
                </div>
              )}
              {st==='final_posted' && (
                <div style={{ marginTop:14, padding:'10px 14px', borderRadius:9, background:'rgba(31,212,160,0.08)', border:'1px solid rgba(31,212,160,0.2)' }}>
                  <div style={{ fontSize:11, color:'var(--green)', fontWeight:800 }}>✅ تم الترحيل النهائي</div>
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
                    {detailRow.transferredAt ? new Date(detailRow.transferredAt).toLocaleString('ar-EG') : ''}
                  </div>
                </div>
              )}
              <button className="btn btn-ghost" style={{ width:'100%', marginTop:16 }} onClick={()=>setDetailId(null)}>إغلاق</button>
            </div>
          );
        })()}
      </SlidePanel>

      {/* ══ حوار الترحيل ══ */}
      {postDlg && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:9999 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px', maxWidth:500, width:'92%',
            border:`1px solid ${postDlg==='temp'?'rgba(37,99,235,0.3)':'rgba(22,163,74,0.3)'}`,
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <div style={{ fontSize:44, marginBottom:8 }}>{postDlg==='temp'?'🔍':'✅'}</div>
              <div style={{ fontWeight:900, fontSize:16, marginBottom:5 }}>
                {postDlg==='temp' ? 'ترحيل مؤقت — مراجعة' : 'ترحيل نهائي — إغلاق الفترة'}
              </div>
              <div style={{ fontSize:12, color:'var(--text3)', lineHeight:1.6 }}>
                {postDlg==='temp'
                  ? 'يمكن مراجعة البيانات وإعادة الترحيل أو تأكيده نهائياً'
                  : 'ستُضاف الكميات لتقرير القصور والزيادة ولا يمكن التراجع'}
              </div>
            </div>
            <div style={{ padding:'12px 16px', borderRadius:10, background:'var(--surface2)',
              border:`1px solid ${postDlg==='temp'?'rgba(37,99,235,0.2)':'rgba(22,163,74,0.2)'}`, marginBottom:14 }}>
              {[['📅 الفترة',`${dateFrom} → ${dateTo}`],['📦 عدد البنود',`${dlgList.length} بند`],['💰 الإجمالي',fmtC(dlgVal)]].map(([l,v])=>(
                <div key={l} style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                  <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>{l}</span>
                  <span style={{ fontFamily:'Cairo,sans-serif', fontSize:13, fontWeight:800 }}>{v}</span>
                </div>
              ))}
            </div>
            {postDlg==='final' && (
              <div style={{ fontSize:11, color:'var(--green)', padding:'8px 12px', borderRadius:8,
                background:'rgba(22,163,74,0.07)', marginBottom:14, border:'1px solid rgba(22,163,74,0.2)' }}>
                💡 الترحيل النهائي سيُضيف الكميات تلقائياً لتقرير القصور والزيادة
              </div>
            )}
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={()=>handlePost(postDlg)}
                style={{ padding:'11px 30px', borderRadius:9, border:'none', cursor:'pointer',
                  background:postDlg==='temp'?'linear-gradient(135deg,#2563eb,#1d4ed8)':'linear-gradient(135deg,#16a34a,#15803d)',
                  color:'#fff', fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14 }}>
                {postDlg==='temp' ? '🔍 ترحيل مؤقت الآن' : '✅ ترحيل نهائي الآن'}
              </button>
              <button onClick={()=>setPostDlg(null)}
                style={{ padding:'11px 22px', borderRadius:9, border:'1px solid var(--border2)',
                  background:'var(--surface2)', color:'var(--text2)', fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const BranchReceiptsSafe = withErrorBoundary(BranchReceipts, 'BranchReceipts');
export default BranchReceiptsSafe;
import { commitBranchReceiptsPost } from '../stores/useAtomicStore';
