import { useState, useMemo, useRef, useEffect } from 'react';
import DeptItemSelect    from '../components/DeptItemSelect';
import { useWarehouseStore } from '../stores/useWarehouseStore';
import { runWarehouseTransaction } from '../stores/useAtomicStore';
import { useShallow }        from 'zustand/react/shallow';
import { useTransactionEngine } from '../engine/TransactionEngine';
import PostingLog              from './posting/PostingLog';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { useErrorHandler } from '../errors';
import { validateBranchTransfer } from '../validation/validators.js';
import { fmt, fmtC, safeId } from '../utils/helpers';
import PrintPdfBtn from '../components/PrintPdfBtn';
import SlidePanel from '../components/SlidePanel';
import CatBadge from '../components/CatBadge';

const todayStr = () => new Date().toISOString().slice(0,10);
const firstOfM = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

// ── نفس منطق Waste / BranchReceipts ─────────────────────────
const getStatus = (t) => {
  if (t.status === 'final_posted') return 'final_posted';
  if (t.status === 'temp_posted')  return 'temp_posted';
  if (t.status === 'confirmed')    return 'temp_posted';  // legacy
  if (t.confirmed || t.transferred) return 'final_posted'; // legacy
  return 'draft';
};

const STATUS_META = {
  draft:        { label:'معلق',         icon:'⏳', color:'var(--accent)', bg:'rgba(245,166,35,0.12)' },
  temp_posted:  { label:'ترحيل مؤقت',  icon:'🔍', color:'var(--blue)',   bg:'rgba(91,164,245,0.12)' },
  final_posted: { label:'ترحيل نهائي', icon:'✅', color:'var(--green)',  bg:'rgba(31,212,160,0.12)' },
};

function StatusBadge({ t }) {
  const meta = STATUS_META[getStatus(t)];
  return (
    <span style={{ background:meta.bg, color:meta.color,
      padding:'2px 10px', borderRadius:10, fontSize:11, fontWeight:800, whiteSpace:'nowrap' }}>
      {meta.icon} {meta.label}
    </span>
  );
}

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
function Transfers({ transfers, setTransfers, items, branches, addLog, currentUser, onPrint,
  inbound = [], outbound = [] }) {
  const { run, Transactions } = useTransactionEngine();
  const makeEmpty = () => ({
    date: todayStr(), fromBranch:'', toBranch:'',
    itemId:'', consumptionDeptId:'', qty:'', unitCost:'', notes:'',
  });

  const { departments } = useWarehouseStore(
    useShallow(s => ({ departments: s.departments || [] }))
  );

  const [panelOpen,    setPanelOpen]    = useState(false);
  const [form,         setForm]         = useState(makeEmpty);
  const [errors,       setErrors]       = useState({});
  const [filterBranch, setFilterBranch] = useState('ALL');
  const [dateFrom,     setDateFrom]     = useState(firstOfM());
  const [dateTo,       setDateTo]       = useState(todayStr());
  const [searchItem,   setSearchItem]   = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [postDlg,      setPostDlg]      = useState(null); // 'temp' | 'final'
  const [postDone,     setPostDone]     = useState(null);
  const postDoneTimer = useRef(null);
  useEffect(() => () => clearTimeout(postDoneTimer.current), []);
  const [histTab, setHistTab] = useState('grid'); // 'grid' | 'log'

  const openAdd   = () => { setForm(makeEmpty()); setErrors({}); setPanelOpen(true); };
  const closePanel = () => setPanelOpen(false);

  // ── فلترة ────────────────────────────────────────────────────
  const allBranchRows = useMemo(() =>
    filterBranch === 'ALL' ? transfers
      : transfers.filter(t => t.fromBranch === filterBranch || t.toBranch === filterBranch),
    [transfers, filterBranch]
  );

  const inRange = useMemo(() =>
    allBranchRows.filter(t => (!dateFrom || t.date >= dateFrom) && (!dateTo || t.date <= dateTo)),
    [allBranchRows, dateFrom, dateTo]
  );

  const filtered = useMemo(() =>
    inRange.filter(t => {
      const item = items.find(i => i.id === t.itemId);
      const st = getStatus(t);
      const matchItem   = !searchItem || (item?.name||'').includes(searchItem);
      const matchStatus = filterStatus === 'draft'        ? st === 'draft'
                        : filterStatus === 'temp_posted'  ? st === 'temp_posted'
                        : filterStatus === 'final_posted' ? st === 'final_posted'
                        : true;
      return matchItem && matchStatus;
    }),
    [inRange, searchItem, filterStatus, items]
  );

  // قابل للترحيل المؤقت (draft فقط)
  const canTempPost  = useMemo(() => inRange.filter(t => getStatus(t) === 'draft'), [inRange]);
  // قابل للترحيل النهائي (draft + temp_posted)
  const canFinalPost = useMemo(() => inRange.filter(t => ['draft','temp_posted'].includes(getStatus(t))), [inRange]);

  const calcVal = (list) => list.reduce((s,t) => s+(t.qty*(t.unitCost||0)), 0);

  const counts = useMemo(() => ({
    draft:        allBranchRows.filter(t => getStatus(t) === 'draft').length,
    temp_posted:  allBranchRows.filter(t => getStatus(t) === 'temp_posted').length,
    final_posted: allBranchRows.filter(t => getStatus(t) === 'final_posted').length,
  }), [allBranchRows]);

  const totalValue = filtered.reduce((s,t) => s+(t.qty*(t.unitCost||0)), 0);

  // ── validate & save ──────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!form.date)       e.date       = 'التاريخ مطلوب';
    if (!form.consumptionDeptId) e.consumptionDeptId = 'اختر القسم';
    if (!form.itemId)     e.itemId     = 'اختر الصنف';
    if (!form.fromBranch) e.fromBranch = 'اختر الفرع المُصدِر';
    if (!form.toBranch)   e.toBranch   = 'اختر الفرع المُستقبِل';
    if (form.fromBranch && form.toBranch && form.fromBranch === form.toBranch)
      e.toBranch = 'لا يمكن التحويل من فرع إلى نفسه';
    if (!form.qty || +form.qty <= 0) e.qty = 'أدخل كمية صحيحة';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const item = items.find(i => i.id === form.itemId);
    const deptObj = departments.find(d => d.id === form.consumptionDeptId);
    const newTr = {
      ...form, id: safeId(transfers, 'TR'),
      qty:               +form.qty,
      unitCost:          +(form.unitCost || item?.cost || 0),
      consumptionDeptName: deptObj?.name || '',
      status:   'draft',
      postedAt: null, finalizedAt: null,
    };
    // Validate before commit
    const trValidation = validateBranchTransfer(newTr);
    if (!trValidation.ok) {
      handleError(trValidation, { context: 'Transfers.save' });
      return;
    }
    runWarehouseTransaction(s => ({ transfers: [...s.transfers, newTr] }));
    addLog?.({ userName:currentUser, action:'create', module:'transfers', recordId:newTr.id,
      description:`تحويل ${item?.name||''} × ${newTr.qty} من ${branches.find(b=>b.id===newTr.fromBranch)?.name||''} إلى ${branches.find(b=>b.id===newTr.toBranch)?.name||''}` });
    closePanel();
  };

  // ── ترحيل ────────────────────────────────────────────────────
  const handlePost = (type) => {
    const now  = new Date().toISOString();
    const list = type === 'temp' ? canTempPost : canFinalPost;
    if (!list.length) return;
    const ids = new Set(list.map(t => t.id));

    setTransfers(prev => prev.map(t => {
      if (!ids.has(t.id)) return t;
      const cur = getStatus(t);
      if (type === 'temp' && cur === 'draft')
        return { ...t, status:'temp_posted', postedAt:now, postedBy:currentUser };
      if (type === 'final' && (cur === 'draft' || cur === 'temp_posted'))
        return { ...t, status:'final_posted', postedAt:t.postedAt||now, finalizedAt:now, finalizedBy:currentUser, confirmed:true, transferred:true };
      return t;
    }));

    addLog?.({ userName:currentUser, action:'finance', module:'transfers',
      recordId:`TRF-${type.toUpperCase()}-${Date.now()}`,
      description:`${type==='temp'?'ترحيل مؤقت':'ترحيل نهائي'} تحويلات: ${list.length} بند — ${fmtC(calcVal(list))}` });

    setPostDlg(null);
    setPostDone(type);
    clearTimeout(postDoneTimer.current);
    postDoneTimer.current = setTimeout(() => setPostDone(null), 4000);
  };

  // ── revert temp → draft ───────────────────────────────────────
  const handleRevert = (id) => {
    runWarehouseTransaction(s => ({
      transfers: s.transfers.map(t =>
        t.id === id && getStatus(t) === 'temp_posted'
          ? { ...t, status:'draft', postedAt:null }
          : t
      ),
    }));
  };

  const dlgList = postDlg === 'temp' ? canTempPost : canFinalPost;
  const dlgVal  = calcVal(dlgList);

  // panel preview
  const fromBranchName = branches.find(b => b.id === form.fromBranch)?.name;
  const toBranchName   = branches.find(b => b.id === form.toBranch)?.name;
  const selectedItem   = items.find(i => i.id === form.itemId);

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">التحويلات بين الفروع</div>
          <div className="page-sub">// إدارة حركة المخزون بين الفروع</div>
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
            {canTempPost.length > 0 && (
              <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 7px', fontSize:11 }}>
                {canTempPost.length}
              </span>
            )}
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
            {canFinalPost.length > 0 && (
              <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 7px', fontSize:11 }}>
                {canFinalPost.length}
              </span>
            )}
          </button>
          <button className="btn-add" onClick={openAdd}>+ أمر تحويل</button>
          <PrintPdfBtn title="سجل التحويلات" reportType="transfers"
            calc={{reportRows:[],recipeCosts:{}}} items={items} recipes={[]} purchases={[]} sales={[]} waste={[]}
            transfers={transfers} filteredTransfers={filtered}
            balances={{}} branches={branches} suppliers={[]} branchFilter={filterBranch} />
        </div>
      </div>

      {/* ── رسالة النجاح ── */}
      {postDone && (
        <div style={{ padding:'11px 16px', borderRadius:10, marginBottom:14,
          background:postDone==='temp'?'rgba(37,99,235,0.1)':'rgba(22,163,74,0.1)',
          border:`1px solid ${postDone==='temp'?'rgba(37,99,235,0.3)':'rgba(22,163,74,0.3)'}`,
          display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:18 }}>{postDone==='temp'?'🔍':'✅'}</span>
          <div>
            <div style={{ fontWeight:800, fontSize:13, color:postDone==='temp'?'var(--blue)':'var(--green)' }}>
              {postDone==='temp'?'تم الترحيل المؤقت!':'تم الترحيل النهائي!'}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {postDone==='temp'
                ?'التحويلات محجوزة — يمكن الرجوع بزر ↩ أو ترحيلها نهائياً'
                :'التحويلات مؤكدة نهائياً — محسوبة في أرصدة المخزون'}
            </div>
          </div>
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="tabs" style={{ marginBottom:14 }}>
        <div className={`tab${histTab === 'grid' ? ' active' : ''}`} onClick={() => setHistTab('grid')}>
          ↔️ أوامر التحويل
        </div>
        <div className={`tab${histTab === 'log' ? ' active' : ''}`} onClick={() => setHistTab('log')}>
          📋 سجل الترحيلات
        </div>
      </div>

      {/* ── سجل الترحيلات ── */}
      {histTab === 'log' && (
        <div className="card">
          <PostingLog
            transfers={transfers}
            branches={branches}
            items={items}
            typeFilter="transfer"
          />
        </div>
      )}

      {histTab === 'grid' && <>

      {/* ── KPI cards ── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:14 }}>
        {[
          ['draft',        '⏳ معلق',        counts.draft,        'var(--accent)'],
          ['temp_posted',  '🔍 ترحيل مؤقت', counts.temp_posted,  'var(--blue)'  ],
          ['final_posted', '✅ ترحيل نهائي', counts.final_posted, 'var(--green)' ],
        ].map(([st, label, count, color]) => (
          <div key={st} className="kpi-card"
            style={{ borderTop:`3px solid ${color}`, cursor:'pointer',
              outline:filterStatus===st?`2px solid ${color}`:'none', outlineOffset:2 }}
            onClick={() => setFilterStatus(filterStatus===st?'all':st)}>
            <div className="kpi-label">{label}</div>
            <div className="kpi-value" style={{ color, fontSize:22 }}>{count}</div>
            <div className="kpi-sub">{filterStatus===st?'انقر للإلغاء':'انقر للفلترة'}</div>
          </div>
        ))}
      </div>

      {/* ── Main card ── */}
      <div className="card">
        {/* شريط الفلاتر */}
        <div style={{ display:'flex', gap:10, marginBottom:14, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>من</span>
            <input type="date" className="form-input" value={dateFrom}
              onChange={e=>setDateFrom(e.target.value)} style={{ width:148, fontSize:12 }}/>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>إلى</span>
            <input type="date" className="form-input" value={dateTo}
              onChange={e=>setDateTo(e.target.value)} style={{ width:148, fontSize:12 }}/>
          </div>
          <button onClick={()=>{ setDateFrom(firstOfM()); setDateTo(todayStr()); }}
            style={{ padding:'6px 10px', borderRadius:7, border:'1px solid var(--border2)',
              background:'var(--surface2)', color:'var(--text3)', fontSize:11, cursor:'pointer' }}>
            ↺ الشهر
          </button>
          <select className="form-select" value={filterBranch} onChange={e=>setFilterBranch(e.target.value)} style={{ minWidth:150, fontSize:12 }}>
            <option value="ALL">كل الفروع</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <div className="list-search" style={{ flex:1, maxWidth:220 }}>
            <span className="list-search-icon">🔍</span>
            <input className="form-input" placeholder="بحث بالصنف..." value={searchItem}
              onChange={e=>setSearchItem(e.target.value)} style={{ fontSize:12 }}/>
          </div>
          {filterStatus !== 'all' && (
            <button className="btn btn-ghost btn-sm" onClick={() => setFilterStatus('all')}>✕ إلغاء الفلتر</button>
          )}
          <div style={{ marginRight:'auto', display:'flex', gap:10, alignItems:'center' }}>
            <span style={{ fontSize:11, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>{filtered.length} بند</span>
            <span style={{ fontWeight:800, color:'var(--orange)', fontFamily:'Cairo,sans-serif', fontSize:13 }}>{fmtC(totalValue)}</span>
          </div>
        </div>

        {/* الجدول */}
        <div className="table-wrap">
          <table style={{minWidth:1000}}>
            <thead>
              <tr>
                <th>رقم التحويل</th><th>التاريخ</th><th>من الفرع</th><th>إلى الفرع</th>
                <th>الصنف</th><th style={{color:'var(--accent)'}}>القسم</th><th>الكمية</th><th>القيمة</th>
                <th>الحالة</th><th>ملاحظات</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={11}>
                  <div className="empty-state">
                    <div className="empty-state-icon">↔️</div>
                    <div className="empty-state-title">لا توجد تحويلات</div>
                    <div className="empty-state-sub">اضغط "+ أمر تحويل" للبدء</div>
                  </div>
                </td></tr>
              )}
              {filtered.map(t => {
                const item   = items.find(i => i.id === t.itemId);
                const fromBr = branches.find(b => b.id === t.fromBranch);
                const toBr   = branches.find(b => b.id === t.toBranch);
                const st     = getStatus(t);
                return (
                  <tr key={t.id} style={{
                    background: st==='final_posted'?'rgba(31,212,160,0.02)':st==='temp_posted'?'rgba(91,164,245,0.02)':'transparent',
                    opacity: st==='final_posted'?0.85:1,
                  }}>
                    <td><span className="td-code">{t.id}</span></td>
                    <td className="td-mono">{t.date}</td>
                    <td><span className="badge badge-transfer-out">↑ {fromBr?.name||'—'}</span></td>
                    <td><span className="badge badge-transfer-in">↓ {toBr?.name||'—'}</span></td>
                    <td className="td-main">{item?.name||'—'}</td>
                    <td style={{padding:'8px 10px'}}>
                      {t.consumptionDeptId ? (
                        <span style={{display:'inline-flex',alignItems:'center',gap:4,
                          padding:'2px 8px',borderRadius:5,fontSize:11,fontWeight:700,
                          background:'rgba(124,58,237,0.08)',color:'var(--accent)',
                          border:'1px solid rgba(124,58,237,0.18)',whiteSpace:'nowrap'}}>
                          🏪 {t.consumptionDeptName || t.consumptionDeptId}
                        </span>
                      ) : <span style={{color:'var(--text3)',fontSize:11}}>—</span>}
                    </td>
                    <td className="td-mono">{fmt(t.qty)} {item?.uom}</td>
                    <td className="td-mono" style={{ color:'var(--orange)', fontWeight:700 }}>{fmtC(t.qty*(t.unitCost||0))}</td>
                    <td><StatusBadge t={t}/></td>
                    <td style={{ fontSize:11, color:'var(--text3)', maxWidth:120, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                      {t.notes||'—'}
                    </td>
                    <td>
                      <div className="row-actions">
                        {st === 'temp_posted' && (
                          <button className="btn btn-ghost btn-sm"
                            onClick={() => handleRevert(t.id)} title="إعادة لمعلق">
                            ↩ رجوع
                          </button>
                        )}
                        {st === 'draft' && (
                          <button className="btn btn-danger btn-sm"
                            onClick={() => setTransfers(transfers.filter(x => x.id !== t.id))}>
                            حذف
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length > 0 && (
                <tr className="totals-row">
                  <td colSpan={7} className="td-main">الإجمالي ({filtered.length} بند)</td>
                  <td className="td-mono" style={{ color:'var(--orange)' }}>{fmtC(totalValue)}</td>
                  <td colSpan={3}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      </> /* end histTab === 'grid' */}

      {/* ══ SlidePanel: أمر تحويل ══ */}
      <SlidePanel open={panelOpen} onClose={closePanel}
        title="أمر تحويل جديد" subtitle="// نقل مخزون بين الفروع" icon="↔️" width={500}>
        <div className="sp-section-title">تفاصيل التحويل</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
          <Field label="التاريخ" required error={errors.date}>
            <input className={`form-input${errors.date?' error':''}`} type="date" value={form.date}
              onChange={e=>{ setForm(f=>({...f,date:e.target.value})); setErrors(v=>({...v,date:''})); }}/>
          </Field>
          <div style={{ gridColumn:'span 2' }}>
            <DeptItemSelect
              departments={departments}
              items={items}
              deptId={form.consumptionDeptId}
              itemId={form.itemId}
              deptError={errors.consumptionDeptId}
              itemError={errors.itemId}
              layout="grid"
              onDeptChange={id => {
                const deptName = (departments||[]).find(d=>d.id===id)?.name || '';
                setForm(f=>({...f,consumptionDeptId:id,consumptionDeptName:deptName,itemId:'',unitCost:''}));
                setErrors(v=>({...v,consumptionDeptId:'',itemId:''}));
              }}
              onItemChange={(id,item) => {
                setForm(f=>({...f,itemId:id,unitCost:item?.cost||f.unitCost}));
                setErrors(v=>({...v,itemId:''}));
              }}
            />
          </div>
          <Field label="الكمية" required error={errors.qty}>
            <input className={`form-input${errors.qty?' error':''}`} type="number" min="0" step="0.001" value={form.qty}
              onChange={e=>{ setForm(f=>({...f,qty:e.target.value})); setErrors(v=>({...v,qty:''})); }}/>
          </Field>
          <Field label="سعر الوحدة (ج.م)">
            <input className="form-input" type="number" min="0" step="0.01" value={form.unitCost}
              onChange={e=>setForm(f=>({...f,unitCost:e.target.value}))}/>
          </Field>
        </div>
        <div className="sp-section-title">مسار التحويل</div>
        <Field label="من الفرع (المُصدِر)" required error={errors.fromBranch}>
          <select className={`form-select${errors.fromBranch?' error':''}`} value={form.fromBranch}
            onChange={e=>{ setForm(f=>({...f,fromBranch:e.target.value})); setErrors(v=>({...v,fromBranch:'',toBranch:''})); }}>
            <option value="">-- اختر الفرع المُصدِر --</option>
            {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="إلى الفرع (المُستقبِل)" required error={errors.toBranch}>
          <select className={`form-select${errors.toBranch?' error':''}`} value={form.toBranch}
            onChange={e=>{ setForm(f=>({...f,toBranch:e.target.value})); setErrors(v=>({...v,toBranch:''})); }}>
            <option value="">-- اختر الفرع المُستقبِل --</option>
            {branches.filter(b=>b.id!==form.fromBranch).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>

        {/* Preview */}
        {fromBranchName && toBranchName && selectedItem && (
          <div className="sp-preview">
            <span style={{ color:'var(--text2)', fontSize:12 }}>معاينة:</span>
            <span className="badge badge-transfer-out">↑ {fromBranchName}</span>
            <span style={{ color:'var(--orange)', fontWeight:800 }}>←</span>
            <span className="badge" style={{ background:'rgba(251,146,60,0.12)', color:'var(--orange)' }}>
              {selectedItem.name} ({form.qty||'?'} {selectedItem.uom})
            </span>
            <span style={{ color:'var(--orange)', fontWeight:800 }}>←</span>
            <span className="badge badge-transfer-in">↓ {toBranchName}</span>
          </div>
        )}

        {/* إشعار الحالة الأولية */}
        <div style={{ padding:'9px 13px', borderRadius:8, background:'rgba(245,166,35,0.06)',
          border:'1px solid rgba(245,166,35,0.2)', marginBottom:12, fontSize:12, color:'var(--text2)' }}>
          <div style={{ fontWeight:800, marginBottom:4 }}>🔄 نظام الترحيل المزدوج</div>
          <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
            <div style={{ display:'flex', gap:8 }}>
              <span style={{ color:'var(--blue)', fontWeight:700, minWidth:90 }}>🔍 مؤقت:</span>
              <span style={{ color:'var(--text3)', fontSize:11 }}>حجز التحويل — يمكن التراجع أو التأكيد لاحقاً</span>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <span style={{ color:'var(--green)', fontWeight:700, minWidth:90 }}>✅ نهائي:</span>
              <span style={{ color:'var(--text3)', fontSize:11 }}>تأكيد نقل المخزون — يدخل في حسابات الأرصدة</span>
            </div>
          </div>
        </div>

        <Field label="ملاحظات / سبب التحويل">
          <textarea className="form-textarea" value={form.notes}
            onChange={e=>setForm(f=>({...f,notes:e.target.value}))}
            placeholder="مثال: تغطية نقص طارئ، توازن مخزون..." rows={3}/>
        </Field>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex:1 }} onClick={handleSave}>↔ تسجيل التحويل</button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ حوار الترحيل ══ */}
      {postDlg && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex',
          alignItems:'center', justifyContent:'center', zIndex:9999 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:480, width:'92%',
            border:`1px solid ${postDlg==='temp'?'rgba(37,99,235,0.3)':'rgba(22,163,74,0.3)'}`,
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <div style={{ fontSize:44, marginBottom:8 }}>{postDlg==='temp'?'🔍':'✅'}</div>
              <div style={{ fontWeight:900, fontSize:16, marginBottom:5 }}>
                {postDlg==='temp'?'ترحيل مؤقت — حجز التحويلات':'ترحيل نهائي — تأكيد نقل المخزون'}
              </div>
              <div style={{ fontSize:12, color:'var(--text3)', lineHeight:1.6 }}>
                {postDlg==='temp'
                  ?'ستُحجز التحويلات مؤقتاً ويمكن مراجعتها أو التراجع عنها'
                  :'سيُنقل المخزون نهائياً بين الفروع وتُحدَّث الأرصدة'}
              </div>
            </div>
            {/* ملخص */}
            <div style={{ padding:'12px 16px', borderRadius:10, background:'var(--surface2)',
              border:`1px solid ${postDlg==='temp'?'rgba(37,99,235,0.2)':'rgba(22,163,74,0.2)'}`, marginBottom:14 }}>
              {[
                ['📅 الفترة',         `${dateFrom} → ${dateTo}`],
                ['↔️ عدد التحويلات',  `${dlgList.length} بند`],
                ['💰 القيمة الإجمالية', fmtC(dlgVal)],
              ].map(([l,v])=>(
                <div key={l} style={{ display:'flex', justifyContent:'space-between', marginBottom:7 }}>
                  <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>{l}</span>
                  <span style={{ fontFamily:'Cairo,sans-serif', fontSize:13, fontWeight:800 }}>{v}</span>
                </div>
              ))}
            </div>
            {/* قائمة التحويلات */}
            <div style={{ maxHeight:160, overflowY:'auto', marginBottom:14,
              border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
                <thead>
                  <tr style={{ background:'var(--surface2)' }}>
                    {['الصنف','من','إلى','الكمية','القيمة'].map(h=>(
                      <th key={h} style={{ padding:'6px 10px', textAlign:'right', color:'var(--text3)', fontWeight:700,
                        borderBottom:'1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dlgList.map((t,i)=>{
                    const item   = items.find(x=>x.id===t.itemId);
                    const fromBr = branches.find(b=>b.id===t.fromBranch);
                    const toBr   = branches.find(b=>b.id===t.toBranch);
                    const meta   = STATUS_META[getStatus(t)];
                    return (
                      <tr key={t.id} style={{ background:i%2===0?'transparent':'var(--surface2)' }}>
                        <td style={{ padding:'5px 10px', fontWeight:700 }}>{item?.name||t.itemId}</td>
                        <td style={{ padding:'5px 10px', fontSize:11 }}>{fromBr?.name}</td>
                        <td style={{ padding:'5px 10px', fontSize:11 }}>{toBr?.name}</td>
                        <td style={{ padding:'5px 10px', fontFamily:'Cairo,sans-serif', fontSize:11 }}>{fmt(t.qty)} {item?.uom}</td>
                        <td style={{ padding:'5px 10px', fontFamily:'Cairo,sans-serif', fontSize:11, color:'var(--orange)' }}>{fmtC(t.qty*(t.unitCost||0))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {postDlg==='final' && (
              <div style={{ fontSize:11, color:'var(--red)', padding:'7px 12px', borderRadius:8,
                background:'rgba(240,82,82,0.07)', marginBottom:14, border:'1px solid rgba(240,82,82,0.2)' }}>
                ⚠️ الترحيل النهائي يُثبّت نقل المخزون ولا يمكن التراجع عنه
              </div>
            )}
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={()=>handlePost(postDlg)}
                style={{ padding:'11px 30px', borderRadius:9, border:'none', cursor:'pointer',
                  background:postDlg==='temp'?'linear-gradient(135deg,#2563eb,#1d4ed8)':'linear-gradient(135deg,#16a34a,#15803d)',
                  color:'#fff', fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14 }}>
                {postDlg==='temp'?'🔍 ترحيل مؤقت':'✅ ترحيل نهائي'}
              </button>
              <button onClick={()=>setPostDlg(null)}
                style={{ padding:'11px 22px', borderRadius:9, border:'1px solid var(--border2)',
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

const TransfersSafe = withErrorBoundary(Transfers, 'Transfers');
export default TransfersSafe;
