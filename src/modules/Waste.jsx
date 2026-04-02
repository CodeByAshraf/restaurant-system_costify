import { useState, useMemo, useRef, useEffect } from 'react';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { runOperationsTransaction } from '../stores/useAtomicStore';
import DeptItemSelect         from '../components/DeptItemSelect';
import { useShallow }         from 'zustand/react/shallow';
import PostingLog from './posting/PostingLog';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmt, fmtC, safeId } from '../utils/helpers';
import BranchSelector from '../components/BranchSelector';
import { WASTE_REASONS } from '../data/initialData';
import PrintPdfBtn from '../components/PrintPdfBtn';
import CatBadge from '../components/CatBadge';
import SlidePanel from '../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';

const todayStr = () => new Date().toISOString().slice(0,10);
const firstOfM = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

// ── helpers ───────────────────────────────────────────────────
// normalise legacy records (transferred:true → temp_posted)
const getStatus = (w) => {
  if (w.status) return w.status;
  return w.transferred ? 'temp_posted' : 'draft';
};

const STATUS_META = {
  draft:        { label:'مسودة',          icon:'✏️',  color:'var(--accent)',  bg:'rgba(245,166,35,0.12)'  },
  temp_posted:  { label:'ترحيل مؤقت',     icon:'🔍',  color:'var(--blue)',    bg:'rgba(91,164,245,0.12)'  },
  final_posted: { label:'ترحيل نهائي',    icon:'✅',  color:'var(--green)',   bg:'rgba(31,212,160,0.12)'  },
};

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

function StatusBadge({ w }) {
  const st   = getStatus(w);
  const meta = STATUS_META[st] || STATUS_META.draft;
  return (
    <span style={{ background:meta.bg, color:meta.color,
      padding:'2px 9px', borderRadius:10, fontSize:11, fontWeight:800,
      whiteSpace:'nowrap' }}>
      {meta.icon} {meta.label}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════
function Waste({ waste, setWaste, items, branches, setBranches, branchFilter, setBranchFilter, addLog, currentUser, onPrint }) {

  const makeEmpty = () => ({
    date: todayStr(), itemId:'', qty:'', reason:'تلف',
    branchId:          branchFilter !== 'ALL' ? branchFilter : '',
    consumptionDeptId: '',
  });

  // أقسام الاستهلاك من المخزن (shared)
  const { departments } = useWarehouseStore(
    useShallow(s => ({ departments: s.departments || [] }))
  );

  const [panelOpen,      setPanelOpen]      = useState(false);
  const [form,           setForm]           = useState(makeEmpty);
  const [errors,         setErrors]         = useState({});
  const [dateFrom,       setDateFrom]       = useState(firstOfM());
  const [dateTo,         setDateTo]         = useState(todayStr());
  const [quickAddBranch, setQuickAddBranch] = useState(false);
  const [searchItem,   setSearchItem]   = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  // نوع حوار الترحيل: null | 'temp' | 'final'
  const [postDlg,      setPostDlg]      = useState(null);
  const [postDone,     setPostDone]     = useState(null); // 'temp' | 'final'
  const postDoneTimer = useRef(null);
  useEffect(() => () => clearTimeout(postDoneTimer.current), []);

  const [histTab, setHistTab] = useState('grid');
  const openAdd    = () => { setForm(makeEmpty()); setErrors({}); setPanelOpen(true); };
  const closePanel = () => setPanelOpen(false);

  // ── فلترة ────────────────────────────────────────────────────
  const branchRows = useMemo(() =>
    branchFilter === 'ALL' ? waste : waste.filter(w => w.branchId === branchFilter),
    [waste, branchFilter]
  );

  const filtered = useMemo(() =>
    branchRows.filter(w => {
      const item = items.find(i => i.id === w.itemId);
      const st   = getStatus(w);
      const inRange  = (!dateFrom || w.date >= dateFrom) && (!dateTo || w.date <= dateTo);
      const inSearch = !searchItem || (item?.name||'').includes(searchItem);
      const inStatus =
        filterStatus === 'draft'        ? st === 'draft'
      : filterStatus === 'temp_posted'  ? st === 'temp_posted'
      : filterStatus === 'final_posted' ? st === 'final_posted'
      : true;
      return inRange && inSearch && inStatus;
    }),
    [branchRows, dateFrom, dateTo, searchItem, filterStatus, items]
  );

  // بنود قابلة للترحيل المؤقت (draft فقط)
  const canTempPost = useMemo(() =>
    branchRows.filter(w => getStatus(w) === 'draft' &&
      (!dateFrom || w.date >= dateFrom) && (!dateTo || w.date <= dateTo)),
    [branchRows, dateFrom, dateTo]
  );

  // بنود قابلة للترحيل النهائي (draft أو temp_posted)
  const canFinalPost = useMemo(() =>
    branchRows.filter(w => {
      const st = getStatus(w);
      return (st === 'draft' || st === 'temp_posted') &&
        (!dateFrom || w.date >= dateFrom) && (!dateTo || w.date <= dateTo);
    }),
    [branchRows, dateFrom, dateTo]
  );

  const calcVal = (list) => list.reduce((s, w) => {
    const item = items.find(i => i.id === w.itemId);
    return s + (item ? item.cost * w.qty : 0);
  }, 0);

  const totalWasteCost = filtered.reduce((s, w) => {
    const item = items.find(i => i.id === w.itemId);
    return s + (item ? item.cost * w.qty : 0);
  }, 0);

  const counts = useMemo(() => ({
    draft:        branchRows.filter(w => getStatus(w) === 'draft').length,
    temp_posted:  branchRows.filter(w => getStatus(w) === 'temp_posted').length,
    final_posted: branchRows.filter(w => getStatus(w) === 'final_posted').length,
  }), [branchRows]);

  const selectedItem = items.find(i => i.id === form.itemId);
  const previewCost  = selectedItem && form.qty ? selectedItem.cost * +form.qty : 0;

  // ── validate & save ──────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!form.date)     e.date     = 'التاريخ مطلوب';
    if (!form.branchId)          e.branchId          = 'اختر الفرع';
    if (!form.consumptionDeptId) e.consumptionDeptId = 'اختر القسم أولاً';
    if (!form.itemId)            e.itemId            = 'اختر الصنف';
    if (!form.qty || +form.qty <= 0) e.qty = 'الكمية يجب أن تكون أكبر من صفر';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const item     = items.find(i => i.id === form.itemId);
    const newWaste = { ...form, id: safeId(waste,'W'), qty:+form.qty, status:'draft', postedAt:null, finalizedAt:null };
    runOperationsTransaction(s => ({ waste: [...s.waste, newWaste] }));
    addLog?.({ userName:currentUser, action:'create', module:'waste', recordId:newWaste.id,
      description:`تسجيل هدر: ${item?.name||form.itemId} × ${form.qty} — ${form.reason}` });
    closePanel();
  };

  // ── ترحيل ────────────────────────────────────────────────────
  const handlePost = (type) => {
    const now  = new Date().toISOString();
    const list = type === 'temp' ? canTempPost : canFinalPost;
    if (!list.length) return;
    const ids  = new Set(list.map(w => w.id));

    runOperationsTransaction(s => ({
      waste: s.waste.map(w => {
        if (!ids.has(w.id)) return w;
        const cur = getStatus(w);
        if (type === 'temp' && cur === 'draft')
          return { ...w, status:'temp_posted', postedAt:now, finalizedAt:null };
        if (type === 'final' && (cur === 'draft' || cur === 'temp_posted'))
          return { ...w, status:'final_posted', postedAt: w.postedAt||now, finalizedAt:now };
        return w;
      }),
    }));

    addLog?.({ userName:currentUser, action:'finance', module:'waste',
      recordId:`WASTE-${type.toUpperCase()}-${Date.now()}`,
      description:`${type==='temp'?'ترحيل مؤقت':'ترحيل نهائي'}: ${list.length} بند — ${fmtC(calcVal(list))} — ${dateFrom} → ${dateTo}` });

    setPostDlg(null);
    setPostDone(type);
    clearTimeout(postDoneTimer.current);
    postDoneTimer.current = setTimeout(() => setPostDone(null), 4000);
  };

  // ── revert temp → draft (للمراجعة) ──────────────────────────
   const handleRevert = (id) => {
    runOperationsTransaction(s => ({
      waste: s.waste.map(w =>
        w.id === id && getStatus(w) === 'temp_posted'
          ? { ...w, status:'draft', postedAt:null }
          : w
      ),
    }));
  };

  // بيانات حوار الترحيل
  const dlgList = postDlg === 'temp' ? canTempPost : canFinalPost;
  const dlgVal  = calcVal(dlgList);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">الهدر والتسويات</div>
          <div className="page-sub">// التلف ووجبات الموظفين والتسويات</div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
          {/* ترحيل مؤقت */}
          <button onClick={() => setPostDlg('temp')} disabled={canTempPost.length === 0}
            style={{ display:'flex', alignItems:'center', gap:7, padding:'9px 16px', borderRadius:9, border:'none',
              background: canTempPost.length > 0 ? 'linear-gradient(135deg,#2563eb,#1d4ed8)' : 'var(--surface2)',
              color: canTempPost.length > 0 ? '#fff' : 'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
              cursor: canTempPost.length > 0 ? 'pointer' : 'not-allowed',
              boxShadow: canTempPost.length > 0 ? '0 2px 10px rgba(37,99,235,0.3)' : 'none' }}>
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
              background: canFinalPost.length > 0 ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'var(--surface2)',
              color: canFinalPost.length > 0 ? '#fff' : 'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
              cursor: canFinalPost.length > 0 ? 'pointer' : 'not-allowed',
              boxShadow: canFinalPost.length > 0 ? '0 2px 10px rgba(22,163,74,0.3)' : 'none' }}>
            ✅ ترحيل نهائي
            {canFinalPost.length > 0 && (
              <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 7px', fontSize:11 }}>
                {canFinalPost.length}
              </span>
            )}
          </button>
          <button className="btn-add" onClick={openAdd}>+ تسجيل هدر</button>
          <PrintPdfBtn title="سجل الهدر والتسويات" reportType="waste"
            items={items} recipes={[]} purchases={[]} sales={[]}
            waste={waste} filteredWaste={filtered}
            transfers={[]} balances={{}} branches={branches} suppliers={[]} branchFilter={branchFilter} />
        </div>
      </div>

      {/* رسائل النجاح */}
      {postDone && (
        <div style={{ padding:'11px 16px', borderRadius:10, marginBottom:14,
          background: postDone==='temp' ? 'rgba(37,99,235,0.1)' : 'rgba(22,163,74,0.1)',
          border: `1px solid ${postDone==='temp' ? 'rgba(37,99,235,0.3)' : 'rgba(22,163,74,0.3)'}`,
          display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:18 }}>{postDone==='temp'?'🔍':'✅'}</span>
          <div>
            <div style={{ fontWeight:800, fontSize:13,
              color: postDone==='temp' ? 'var(--blue)' : 'var(--green)' }}>
              {postDone==='temp' ? 'تم الترحيل المؤقت!' : 'تم الترحيل النهائي!'}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {postDone==='temp'
                ? 'البيانات ظاهرة في التقارير — يمكن إعادة استخدامها في جرد لاحق أو ترحيل نهائي'
                : 'البيانات مؤكدة نهائياً — لا يمكن تعديلها'}
            </div>
          </div>
        </div>
      )}

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />


      {/* ── Tabs ── */}
      <div className="tabs" style={{ marginBottom:14 }}>
        <div className={`tab${histTab === 'grid' ? ' active' : ''}`} onClick={() => setHistTab('grid')}>
          🗑️ بيانات الهدر
        </div>
        <div className={`tab${histTab === 'log' ? ' active' : ''}`} onClick={() => setHistTab('log')}>
          📋 سجل الترحيلات
        </div>
      </div>

      {/* ── سجل الترحيلات (Lazy) ── */}
      {histTab === 'log' && (
        <div className="card">
          <PostingLog
            waste={waste}
            branches={branches}
            items={items}
            typeFilter="waste"
          />
        </div>
      )}

      {histTab === 'grid' && <>

      {/* KPI الحالات */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:14 }}>
        {[
          ['draft',        `✏️ مسودة`,         counts.draft,        'var(--accent)'],
          ['temp_posted',  `🔍 ترحيل مؤقت`,    counts.temp_posted,  'var(--blue)'  ],
          ['final_posted', `✅ ترحيل نهائي`,   counts.final_posted, 'var(--green)' ],
        ].map(([st, label, count, color]) => (
          <div key={st} className="kpi-card"
            style={{ borderTop:`3px solid ${color}`, cursor:'pointer',
              outline: filterStatus===st ? `2px solid ${color}` : 'none', outlineOffset:2 }}
            onClick={() => setFilterStatus(filterStatus===st?'all':st)}>
            <div className="kpi-label">{label}</div>
            <div className="kpi-value" style={{ color, fontSize:22 }}>{count}</div>
            <div className="kpi-sub">{filterStatus===st ? 'انقر للإلغاء' : 'انقر للفلترة'}</div>
          </div>
        ))}
      </div>

      <div className="card">
        {/* شريط الفلاتر */}
        <div style={{ display:'flex', gap:10, marginBottom:14, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, padding:'7px 14px',
            borderRadius:10, background:'var(--surface2)', border:'1px solid var(--border)' }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>📅 من</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              style={{ background:'transparent', border:'none', outline:'none',
                fontFamily:'Cairo,sans-serif', fontSize:13, color:'var(--text)', cursor:'pointer' }} />
            <span style={{ fontSize:12, fontWeight:700, color:'var(--text3)' }}>إلى</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              style={{ background:'transparent', border:'none', outline:'none',
                fontFamily:'Cairo,sans-serif', fontSize:13, color:'var(--text)', cursor:'pointer' }} />
          </div>
          <button onClick={() => { setDateFrom(firstOfM()); setDateTo(todayStr()); }}
            style={{ padding:'6px 12px', borderRadius:8, border:'1px solid var(--border2)',
              background:'var(--surface2)', color:'var(--text3)',
              fontFamily:'Cairo,sans-serif', fontSize:12, cursor:'pointer' }}>
            ↺ الشهر
          </button>
          <div className="list-search" style={{ flex:1, maxWidth:240 }}>
            <span className="list-search-icon">🔍</span>
            <input className="form-input" placeholder="بحث بالصنف..." value={searchItem}
              onChange={e => setSearchItem(e.target.value)} />
          </div>
          {filterStatus !== 'all' && (
            <button className="btn btn-ghost btn-sm" onClick={() => setFilterStatus('all')}>✕ إلغاء الفلتر</button>
          )}
          <div style={{ marginRight:'auto', display:'flex', gap:10, alignItems:'center' }}>
            <span style={{ fontSize:12, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>{filtered.length} سجل</span>
            <span style={{ fontWeight:800, color:'var(--red)', fontFamily:'Cairo,sans-serif', fontSize:13 }}>{fmtC(totalWasteCost)}</span>
          </div>
        </div>

        {/* جدول */}
        <div className="table-wrap">
          <table style={{ minWidth:900 }}>
            <thead>
              <tr>
                <th>التاريخ</th><th>الفرع</th><th style={{color:'var(--accent)'}}>القسم</th><th>الصنف</th><th>الفئة</th>
                <th>الكمية</th><th>سعر الوحدة</th><th>التكلفة</th>
                <th>السبب</th><th>الحالة</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={11}>
                  <div className="empty-state">
                    <div className="empty-state-icon">🗑</div>
                    <div className="empty-state-title">لا توجد سجلات في هذه الفترة</div>
                    <div className="empty-state-sub">{dateFrom} — {dateTo}</div>
                  </div>
                </td></tr>
              )}
              {filtered.map(w => {
                const item = items.find(i => i.id === w.itemId);
                const br   = branches.find(b => b.id === w.branchId);
                const cost = item ? item.cost * w.qty : 0;
                const st   = getStatus(w);
                return (
                  <tr key={w.id} style={{
                    background: st==='final_posted' ? 'rgba(31,212,160,0.02)'
                               : st==='temp_posted'  ? 'rgba(91,164,245,0.02)'
                               : 'transparent',
                    opacity: st==='final_posted' ? 0.85 : 1,
                  }}>
                    <td className="td-mono">{w.date}</td>
                    <td><span className="badge badge-branch">{br?.name}</span></td>
                    <td style={{padding:'8px 10px'}}>
                      {w.consumptionDeptId ? (
                        <span style={{display:'inline-flex',alignItems:'center',gap:4,
                          padding:'2px 8px',borderRadius:5,fontSize:11,fontWeight:700,
                          background:'rgba(124,58,237,0.08)',color:'var(--accent)',
                          border:'1px solid rgba(124,58,237,0.18)',whiteSpace:'nowrap'}}>
                          🏪 {w.consumptionDeptName || w.consumptionDeptId}
                        </span>
                      ) : <span style={{color:'var(--text3)',fontSize:11}}>—</span>}
                    </td>
                    <td className="td-main">{item?.name}</td>
                    <td><CatBadge cat={item?.category} /></td>
                    <td className="td-mono">{fmt(w.qty)} {item?.uom}</td>
                    <td className="td-mono">{item ? fmtC(item.cost) : '—'}</td>
                    <td className="td-mono" style={{ color:'var(--red)' }}>{fmtC(cost)}</td>
                    <td><span className="badge badge-default">{w.reason}</span></td>
                    <td><StatusBadge w={w} /></td>
                    <td>
                      <div className="row-actions">
                        {/* revert: مؤقت → مسودة */}
                        {st === 'temp_posted' && (
                          <button className="btn btn-ghost btn-sm"
                            onClick={() => handleRevert(w.id)}
                            title="إعادة لمسودة">
                            ↩ رجوع
                          </button>
                        )}
                        {/* حذف: draft فقط */}
                        {st === 'draft' && (
                          <button className="btn btn-danger btn-sm"
                            onClick={() => setWaste(prev => prev.filter(x => x.id !== w.id))}>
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
                  <td colSpan={7} className="td-main">إجمالي تكلفة الهدر</td>
                  <td className="td-mono" style={{ color:'var(--red)' }}>{fmtC(totalWasteCost)}</td>
                  <td colSpan={3}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══ SlidePanel: إضافة هدر ══ */}
      <SlidePanel open={panelOpen} onClose={closePanel}
        title="تسجيل هدر / تسوية" subtitle="// ضبط المخزون والتالف" icon="🗑" width={440}>
        <div className="sp-section-title">بيانات الهدر</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
          <Field label="التاريخ" required error={errors.date}>
            <input className={`form-input${errors.date?' error':''}`} type="date" value={form.date}
              onChange={e => { setForm(f=>({...f,date:e.target.value})); setErrors(v=>({...v,date:''})); }} />
          </Field>
          <Field label="الفرع" required error={errors.branchId}>
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <select className={`form-select${errors.branchId?' error':''}`} style={{ flex:1 }} value={form.branchId}
                onChange={e => { setForm(f=>({...f,branchId:e.target.value})); setErrors(v=>({...v,branchId:''})); }}>
                <option value="">-- اختر الفرع --</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <QuickAddBtn onClick={() => setQuickAddBranch(true)} label="فرع" />
            </div>
          </Field>
        </div>
        <DeptItemSelect
          departments={departments}
          items={items}
          deptId={form.consumptionDeptId}
          itemId={form.itemId}
          deptLabel="القسم (مصدر الاستهلاك)"
          deptError={errors.consumptionDeptId}
          itemError={errors.itemId}
          onDeptChange={id => {
            const deptName = (departments||[]).find(d=>d.id===id)?.name || '';
            setForm(f=>({...f, consumptionDeptId:id, consumptionDeptName:deptName, itemId:''}));
            setErrors(v=>({...v, consumptionDeptId:'', itemId:''}));
          }}
          onItemChange={(id,item) => {
            setForm(f=>({...f, itemId:id}));
            setErrors(v=>({...v, itemId:''}));
          }}
        />
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
          <Field label="الكمية" required error={errors.qty}>
            <input className={`form-input${errors.qty?' error':''}`} type="number" min="0" step="0.001"
              value={form.qty}
              onChange={e => { setForm(f=>({...f,qty:e.target.value})); setErrors(v=>({...v,qty:''})); }} />
          </Field>
          <Field label="السبب">
            <select className="form-select" value={form.reason}
              onChange={e => setForm(f=>({...f,reason:e.target.value}))}>
              {WASTE_REASONS.map(r => <option key={r}>{r}</option>)}
            </select>
          </Field>
        </div>

        {previewCost > 0 && (
          <div className="sp-calc-display" style={{ background:'rgba(240,82,82,0.07)', borderColor:'rgba(240,82,82,0.2)', marginBottom:16 }}>
            <span className="sp-calc-label">⚡ تكلفة الهدر المتوقعة</span>
            <span className="sp-calc-value" style={{ color:'var(--red)' }}>{fmtC(previewCost)}</span>
          </div>
        )}

        {/* شرح نظام الترحيل */}
        <div style={{ padding:'10px 14px', borderRadius:9, background:'var(--surface2)',
          border:'1px solid var(--border)', marginBottom:14, fontSize:12 }}>
          <div style={{ fontWeight:800, color:'var(--text2)', marginBottom:6 }}>🔄 نظام الترحيل المزدوج</div>
          <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
            <div style={{ display:'flex', gap:8, alignItems:'flex-start' }}>
              <span style={{ color:'var(--blue)', fontWeight:700, minWidth:90 }}>🔍 مؤقت:</span>
              <span style={{ color:'var(--text3)' }}>جرد رقابي — يظهر في التقارير ويمكن تعديله لاحقاً</span>
            </div>
            <div style={{ display:'flex', gap:8, alignItems:'flex-start' }}>
              <span style={{ color:'var(--green)', fontWeight:700, minWidth:90 }}>✅ نهائي:</span>
              <span style={{ color:'var(--text3)' }}>إغلاق الفترة — لا يمكن تعديله</span>
            </div>
          </div>
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex:1 }} onClick={handleSave}>+ تسجيل الهدر</button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ حوار الترحيل (مؤقت / نهائي) ══ */}
      {postDlg && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)',
          display:'flex', alignItems:'center', justifyContent:'center', zIndex:9999 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:500, width:'92%',
            border: `1px solid ${postDlg==='temp'?'rgba(37,99,235,0.3)':'rgba(22,163,74,0.3)'}`,
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>

            {/* header */}
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:44, marginBottom:8 }}>{postDlg==='temp'?'🔍':'✅'}</div>
              <div style={{ fontWeight:900, fontSize:17, marginBottom:6 }}>
                {postDlg==='temp' ? 'ترحيل مؤقت — جرد رقابي' : 'ترحيل نهائي — إغلاق الفترة'}
              </div>
              <div style={{ fontSize:12, color:'var(--text3)', lineHeight:1.6 }}>
                {postDlg==='temp'
                  ? 'البيانات ستظهر في التقارير لكنها ستبقى قابلة للتعديل والترحيل النهائي لاحقاً'
                  : 'سيتم تأكيد البيانات نهائياً ولن يمكن تعديلها أو حذفها بعد ذلك'}
              </div>
            </div>

            {/* ملخص */}
            <div style={{ padding:'13px 16px', borderRadius:10, background:'var(--surface2)',
              border:`1px solid ${postDlg==='temp'?'rgba(37,99,235,0.2)':'rgba(22,163,74,0.2)'}`,
              marginBottom:14 }}>
              {[
                ['📅 الفترة',         `${dateFrom} → ${dateTo}`],
                ['🗑 عدد البنود',      `${dlgList.length} بند`],
                ['💰 إجمالي التكلفة', fmtC(dlgVal)],
                postDlg==='final' && canTempPost.length > 0
                  ? ['🔍 يشمل مؤقت سابق', `${dlgList.filter(w=>getStatus(w)==='temp_posted').length} بند`]
                  : null,
              ].filter(Boolean).map(([label, val]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', marginBottom:7 }}>
                  <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>{label}</span>
                  <span style={{ fontFamily:'Cairo,sans-serif', fontSize:13, fontWeight:800 }}>{val}</span>
                </div>
              ))}
            </div>

            {/* قائمة البنود */}
            <div style={{ maxHeight:180, overflowY:'auto', marginBottom:14,
              border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
                <thead>
                  <tr style={{ background:'var(--surface2)' }}>
                    {['الصنف','الكمية','التكلفة','السبب','الحالة الحالية'].map(h=>(
                      <th key={h} style={{ padding:'6px 10px', textAlign:'right',
                        color:'var(--text3)', fontWeight:700, borderBottom:'1px solid var(--border)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dlgList.map((w,i) => {
                    const item = items.find(x => x.id === w.itemId);
                    const st   = getStatus(w);
                    const meta = STATUS_META[st];
                    return (
                      <tr key={w.id} style={{ background:i%2===0?'transparent':'var(--surface2)' }}>
                        <td style={{ padding:'5px 10px', fontWeight:700 }}>{item?.name||w.itemId}</td>
                        <td style={{ padding:'5px 10px', fontFamily:'Cairo,sans-serif', fontSize:11 }}>{fmt(w.qty)} {item?.uom}</td>
                        <td style={{ padding:'5px 10px', fontFamily:'Cairo,sans-serif', fontSize:11, color:'var(--red)' }}>
                          {fmtC(item ? item.cost * w.qty : 0)}
                        </td>
                        <td style={{ padding:'5px 10px', fontSize:11, color:'var(--text3)' }}>{w.reason}</td>
                        <td style={{ padding:'5px 10px' }}>
                          <span style={{ fontSize:10, fontWeight:700, color:meta?.color, background:meta?.bg,
                            padding:'1px 6px', borderRadius:8 }}>{meta?.icon} {meta?.label}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* تحذير نهائي */}
            {postDlg==='final' && (
              <div style={{ fontSize:11, color:'var(--red)', padding:'8px 12px', borderRadius:8,
                background:'rgba(240,82,82,0.08)', marginBottom:16,
                border:'1px solid rgba(240,82,82,0.2)' }}>
                ⚠️ بعد الترحيل النهائي لا يمكن التراجع — تأكد من مراجعة البيانات أعلاه
              </div>
            )}

            {postDlg==='temp' && (
              <div style={{ fontSize:11, color:'var(--blue)', padding:'8px 12px', borderRadius:8,
                background:'rgba(37,99,235,0.07)', marginBottom:16,
                border:'1px solid rgba(37,99,235,0.2)' }}>
                💡 ترحيل مؤقت: يمكنك العودة بزر "↩ رجوع" على أي بند، أو ترحيله نهائياً لاحقاً
              </div>
            )}

            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={() => handlePost(postDlg)}
                style={{ padding:'11px 32px', borderRadius:9, border:'none',
                  background: postDlg==='temp'
                    ? 'linear-gradient(135deg,#2563eb,#1d4ed8)'
                    : 'linear-gradient(135deg,#16a34a,#15803d)',
                  color:'#fff', fontFamily:'Cairo,sans-serif',
                  fontWeight:800, fontSize:14, cursor:'pointer',
                  boxShadow: postDlg==='temp'
                    ? '0 3px 14px rgba(37,99,235,0.35)'
                    : '0 3px 14px rgba(22,163,74,0.35)' }}>
                {postDlg==='temp' ? '🔍 ترحيل مؤقت الآن' : '✅ ترحيل نهائي الآن'}
              </button>
              <button onClick={() => setPostDlg(null)}
                style={{ padding:'11px 24px', borderRadius:9, border:'1px solid var(--border2)',
                  background:'var(--surface2)', color:'var(--text2)',
                  fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ Quick Add: فرع جديد ══ */}
      <QuickAddModal
        open={quickAddBranch}
        onClose={() => setQuickAddBranch(false)}
        title="إضافة فرع جديد"
        icon="🏢"
        hint="سيتم اختيار الفرع الجديد تلقائياً بعد الحفظ"
        fields={[
          { key:'name',    label:'اسم الفرع',  required:true, autoFocus:true, placeholder:'مثال: فرع المعادي' },
          { key:'city',    label:'المدينة',     placeholder:'مثال: القاهرة' },
          { key:'manager', label:'مدير الفرع', placeholder:'اختياري' },
        ]}
        onSave={({ name, city, manager }) => {
          const n = name.trim();
          if (!n) return false;
          const newBranch = { id:'BR'+Date.now(), name:n, city:city||'', manager:manager||'', phone:'', address:'' };
          setBranches(prev => [...prev, newBranch]);
          setForm(f => ({ ...f, branchId: newBranch.id }));
          setErrors(v => ({ ...v, branchId: '' }));
        }}
      />
    </> /* end grid tab */}
    </div>
  );
}
const WasteSafe = withErrorBoundary(Waste, 'Waste');
export default WasteSafe;