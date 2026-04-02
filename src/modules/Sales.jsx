import { useState, useMemo, useRef, useEffect } from 'react';
import { useCatalogStore } from '../stores/useCatalogStore';
import { commitSalesPost } from '../stores/useAtomicStore';
import { useShallow }      from 'zustand/react/shallow';
import React from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmt, fmtC } from '../utils/helpers';
import SalesLog      from './sales/SalesLog';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';

// ══════════════════════════════════════════════════════════════════
// وحدة المبيعات — جدول ثابت بكل الأصناف، إدخال مباشر + ترحيل
// ══════════════════════════════════════════════════════════════════

// ── حالات الترحيل ─────────────────────────────────────────────
const getStatus = (s) => {
  if (s?.status === 'final_posted') return 'final_posted';
  if (s?.status === 'temp_posted')  return 'temp_posted';
  if (s?.posted === true)           return 'temp_posted'; // legacy
  return 'draft';
};

const STATUS_META = {
  draft:        { label:'مسودة',         icon:'✏️',  color:'var(--accent)', bg:'rgba(245,166,35,0.12)' },
  temp_posted:  { label:'ترحيل مؤقت',  icon:'🔍', color:'var(--blue)',   bg:'rgba(91,164,245,0.12)' },
  final_posted: { label:'ترحيل نهائي', icon:'✅', color:'var(--green)',  bg:'rgba(31,212,160,0.12)' },
};

function StatusBadge({ s }) {
  const meta = STATUS_META[getStatus(s)] || STATUS_META.draft;
  return (
    <span style={{ background:meta.bg, color:meta.color,
      padding:'2px 9px', borderRadius:10, fontSize:11, fontWeight:800, whiteSpace:'nowrap' }}>
      {meta.icon} {meta.label}
    </span>
  );
}

function Sales({ sales, setSales, recipes, calc, branches, branchFilter, setBranchFilter, onPrint, items = [], addLog, currentUser, salesEntries = [], setSalesEntries = () => {} }) {

  const today = new Date().toISOString().slice(0, 10);

  // ── State ─────────────────────────────────────────────────────
  const [saleBranch,  setSaleBranch]  = useState(() => {
    if (branchFilter && branchFilter !== 'ALL') return branchFilter;
    return branches[0]?.id || '';
  });
  const [searchText,    setSearchText]    = useState('');
  const [salesDeptFilter, setSalesDeptFilter] = useState(''); // فلتر قسم البيع

  // أقسام البيع من الكتالوج (نفس ما يُعرَّف في الوصفات)
  const { salesDepartments } = useCatalogStore(
    useShallow(s => ({ salesDepartments: s.salesDepartments || [] }))
  );
  const [postDlg,  setPostDlg]  = useState(null);   // null | 'temp' | 'final'
  const [postDone, setPostDone] = useState(null);   // null | 'temp' | 'final'
  const postDoneTimer = React.useRef(null);
  // السجل المرحّل — فلتر من/إلى
  const [histFrom,    setHistFrom]    = useState('');
  const [histTo,      setHistTo]      = useState('');
  const [histTab,     setHistTab]     = useState('grid'); // 'grid' | 'history'
  // الفترة الزمنية لإدخال المبيعات (من/إلى)
  const [saleDateFrom, setSaleDateFrom] = useState(today);
  const [saleDateTo,   setSaleDateTo]   = useState(today);
  useEffect(() => () => clearTimeout(postDoneTimer.current), []);

  // ── الكميات الحالية في الجريد (recipeId → qty) ────────────────
  // يُبنى من آخر دورة غير مرحّلة للتاريخ والفرع المختار
  const currentSession = useMemo(() => {
    // آخر جلسة غير مرحّلة لنفس التاريخ والفرع
    const sessionMap = {};
    sales
      .filter(s => !s.posted && s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch)
      .forEach(s => {
        sessionMap[s.recipeId] = (sessionMap[s.recipeId] || 0) + s.qty;
      });
    return sessionMap;
  }, [sales, saleDateFrom, saleDateTo, saleBranch]);

  // ── الأصناف المعروضة (بحث) ───────────────────────────────────
  const displayedRecipes = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return recipes.filter(r => {
      const matchSearch = !q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q);
      const matchDept   = !salesDeptFilter || r.salesDeptId === salesDeptFilter;
      return matchSearch && matchDept;
    });
  }, [recipes, searchText, salesDeptFilter]);

  // ── تحديث كمية صنف في الجريد ─────────────────────────────────
  const updateQty = (recipeId, newQty) => {
    const qty = Math.max(0, +newQty || 0);
    setSales(prev => {
      // شيل الـ records الغير مرحّلة لنفس الصنف/التاريخ/الفرع
      const filtered = prev.filter(s =>
        !(s.recipeId === recipeId && !s.posted && s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch)
      );
      if (qty === 0) return filtered;
      // أضف record واحد بالكمية الجديدة
      const newId = 'S' + recipeId + saleDateFrom.replace(/-/g,'') + saleBranch;
      return [...filtered, {
        id:       newId,
        date:     saleDateFrom,
        branchId: saleBranch,
        recipeId,
        qty,
        posted:   false,
      }];
    });
  };

  // ── المبيعات غير المرحّلة للفرع والتاريخ الحالي ──────────────
  const unpostedAll = useMemo(() =>
    sales.filter(s => !s.posted && s.branchId === saleBranch && s.date >= saleDateFrom && s.date <= saleDateTo),
    [sales, saleBranch, saleDateFrom, saleDateTo]
  );

  const totalRevenue = useMemo(() =>
    Object.entries(currentSession).reduce((sum, [rId, qty]) => {
      const r = recipes.find(rc => rc.id === rId);
      return sum + (r ? r.sellingPrice * qty : 0);
    }, 0),
    [currentSession, recipes]
  );

  const totalItems = Object.values(currentSession).reduce((s, v) => s + (v > 0 ? 1 : 0), 0);

  // ── استهلاك المواد للترحيل ────────────────────────────────────
  const postingConsumption = useMemo(() => {
    const consumption = {};
    unpostedAll.forEach(s => {
      const recipe = recipes.find(r => r.id === s.recipeId);
      if (!recipe || s.qty === 0) return;
      recipe.ingredients?.forEach(ing => {
        consumption[ing.itemId] = (consumption[ing.itemId] || 0) + ing.qty * s.qty;
      });
    });
    return Object.entries(consumption).map(([itemId, qty]) => {
      const item = items.find(i => i.id === itemId);
      return { itemId, itemName: item?.name || itemId, uom: item?.uom || '', qty };
    }).sort((a, b) => b.qty - a.qty);
  }, [unpostedAll, recipes, items]);

  const postingRecipeSummary = useMemo(() => {
    const map = {};
    unpostedAll.forEach(s => {
      if (s.qty > 0) map[s.recipeId] = (map[s.recipeId] || 0) + s.qty;
    });
    return Object.entries(map).map(([rId, qty]) => ({
      rId, qty, name: recipes.find(r => r.id === rId)?.name || rId,
    })).sort((a, b) => b.qty - a.qty);
  }, [unpostedAll, recipes]);

  // بنود قابلة للترحيل المؤقت: draft فقط
  const canTempPost  = useMemo(() =>
    unpostedAll.filter(s => getStatus(s) === 'draft' && s.qty > 0),
    [unpostedAll]
  );
  // بنود قابلة للترحيل النهائي: draft + temp_posted
  const canFinalPost = useMemo(() =>
    sales.filter(s =>
      s.branchId === saleBranch &&
      s.date >= saleDateFrom && s.date <= saleDateTo &&
      (getStatus(s) === 'draft' || getStatus(s) === 'temp_posted') &&
      s.qty > 0
    ),
    [sales, saleBranch, saleDateFrom, saleDateTo]
  );

  const unpostedCount = canTempPost.length;
  const calcVal = (list) => list.reduce((sum, s) => {
    const r = recipes.find(rc => rc.id === s.recipeId);
    return sum + (r ? r.sellingPrice * s.qty : 0);
  }, 0);

  // ── ترحيل مؤقت أو نهائي ─────────────────────────────────────
  const handlePost = (type) => {
    if (!saleBranch) return;
    const now  = new Date().toISOString();
    const list = type === 'temp' ? canTempPost : canFinalPost;
    if (!list.length) return;
    const ids  = new Set(list.map(s => s.id));

    // ── Build salesEntries update ────────────────────────────────
    const toSync = list.filter(s => s.qty > 0);
    const newEntries = toSync.map(s => {
      const recipe = recipes.find(r => r.id === s.recipeId);
      const unitPrice = recipe?.sellingPrice || 0;
      return {
        id: 'SA-' + s.id, date: s.date, branchId: s.branchId,
        recipeId: s.recipeId, itemName: recipe?.name || s.recipeId,
        qty: s.qty, unitPrice, total: s.qty * unitPrice,
        saleType: s.saleType || 'صالة',
        notes: type === 'temp' ? 'ترحيل مؤقت' : 'ترحيل نهائي',
        _fromSales: true, _postType: type,
      };
    });
    const newIds = new Set(newEntries.map(e => e.id));

    // ── ATOMIC: sales status + salesEntries in one transaction ───
    commitSalesPost({
      salesUpdater: prev => prev.map(s => {
        if (!ids.has(s.id)) return s;
        const cur = getStatus(s);
        if (type === 'temp' && cur === 'draft')
          return { ...s, posted: true, status: 'temp_posted', postedAt: now, finalizedAt: null };
        if (type === 'final' && (cur === 'draft' || cur === 'temp_posted'))
          return { ...s, posted: true, status: 'final_posted', postedAt: s.postedAt || now, finalizedAt: now };
        return s;
      }),
      salesEntriesUpdater: newEntries.length > 0
        ? prev => [...prev.filter(e => !newIds.has(e.id)), ...newEntries]
        : null,
    });

    addLog?.({ userName: currentUser, action: 'finance', module: 'sales',
      recordId: `SALES-${type.toUpperCase()}-${Date.now()}`,
      description: `${type === 'temp' ? 'ترحيل مؤقت' : 'ترحيل نهائي'} مبيعات: ${list.length} صنف — ${fmtC(calcVal(list))} — ${saleDateFrom} → ${saleDateTo}` });

    setPostDlg(null);
    setPostDone(type);
    clearTimeout(postDoneTimer.current);
    postDoneTimer.current = setTimeout(() => setPostDone(null), 4000);
  };

  // ── رجوع ترحيل مؤقت ← مسودة ────────────────────────────────
  // يقبل (date, branchId) — يرجّع كل records الـ temp_posted في هذا الـ batch
  const handleRevert = (batchDate, batchBranch) => {
    // ── ATOMIC: revert sales status + remove entries together ───
    commitSalesPost({
      salesUpdater: prev => prev.map(s =>
        s.branchId === batchBranch && s.date === batchDate && getStatus(s) === 'temp_posted'
          ? { ...s, posted: false, status: 'draft', postedAt: null, finalizedAt: null }
          : s
      ),
      salesEntriesUpdater: prev => prev.filter(e =>
        !(e._fromSales && e.branchId === batchBranch && e.date === batchDate)
      ),
    });
    addLog?.({ userName: currentUser, action: 'finance', module: 'sales',
      recordId: `REVERT-${batchDate}-${batchBranch}`,
      description: `رجوع ترحيل مبيعات مؤقت: ${batchDate} — ${batchBranch}` });
  };

  // ── سجل المبيعات المرحّلة ─────────────────────────────────────
  const history = useMemo(() => {
    const rows = sales.filter(s =>
      s.posted && s.qty > 0 &&
      (branchFilter === 'ALL' || s.branchId === branchFilter) &&
      (!histFrom || s.date >= histFrom) &&
      (!histTo   || s.date <= histTo)
    );
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, branchFilter, histFrom, histTo]);

  const histTotal = useMemo(() =>
    history.reduce((sum, s) => {
      const r = recipes.find(rc => rc.id === s.recipeId);
      return sum + (r ? r.sellingPrice * s.qty : 0);
    }, 0), [history, recipes]
  );

  // ── إجمالي الإيراد في نافذة الترحيل ─────────────────────────
  const postTotal = useMemo(() =>
    unpostedAll.reduce((sum, s) => {
      const r = recipes.find(rc => rc.id === s.recipeId);
      return sum + (r ? r.sellingPrice * s.qty : 0);
    }, 0), [unpostedAll, recipes]
  );

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">وحدة المبيعات</div>
          <div className="page-sub">// أدخل كميات البيع ثم اضغط ترحيل</div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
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
          <PrintPdfBtn title="سجل المبيعات" reportType="sales"
          calc={calc} items={items} recipes={recipes} purchases={[]}
          sales={sales} filteredSales={history}
          waste={[]} transfers={[]} balances={{}} branches={branches} suppliers={[]} branchFilter={branchFilter} />
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* ── تبويبان ── */}
      <div className="tabs">
        <div className={`tab${histTab === 'grid' ? ' active' : ''}`} onClick={() => setHistTab('grid')}>
          📝 إدخال المبيعات
        </div>
        <div className={`tab${histTab === 'history' ? ' active' : ''}`} onClick={() => setHistTab('history')}>
          📋 السجل المرحّل
        </div>
      </div>

      {/* ════════ تبويب الإدخال ════════ */}
      {histTab === 'grid' && (
        <div className="card">
          {/* شريط التاريخ والفرع */}
          <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:16, flexWrap:'wrap' }}>
            {/* من */}
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700, whiteSpace:'nowrap' }}>📅 من</span>
              <input type="date" value={saleDateFrom}
                onChange={e => { setSaleDateFrom(e.target.value); if(e.target.value > saleDateTo) setSaleDateTo(e.target.value); }}
                className="form-input" style={{ width:155 }} />
            </div>
            {/* إلى */}
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700, whiteSpace:'nowrap' }}>إلى</span>
              <input type="date" value={saleDateTo}
                onChange={e => { setSaleDateTo(e.target.value); if(e.target.value < saleDateFrom) setSaleDateFrom(e.target.value); }}
                className="form-input" style={{ width:155 }} />
            </div>
            {/* الفرع */}
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>🏢 الفرع</span>
              <select value={saleBranch} onChange={e => setSaleBranch(e.target.value)}
                className="form-select" style={{ width:180 }}>
                <option value="">-- اختر الفرع --</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            {/* فلتر قسم البيع */}
            {salesDepartments.length > 0 && (
              <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700, whiteSpace:'nowrap' }}>🏪 القسم</span>
                <select value={salesDeptFilter} onChange={e => setSalesDeptFilter(e.target.value)}
                  className="form-select" style={{ minWidth:140 }}>
                  <option value="">كل الأقسام</option>
                  {salesDepartments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                {salesDeptFilter && (
                  <button onClick={() => setSalesDeptFilter('')}
                    style={{ padding:'4px 8px', borderRadius:6, border:'1px solid var(--border)',
                      background:'var(--surface2)', color:'var(--text3)',
                      fontSize:11, cursor:'pointer', fontFamily:"'Cairo',sans-serif" }}>
                    ✕
                  </button>
                )}
              </div>
            )}

            {/* مؤشر الفترة */}
            {saleDateFrom !== saleDateTo && (
              <span style={{ fontSize:11, color:'var(--accent)', fontWeight:700, background:'rgba(124,58,237,0.08)', padding:'3px 10px', borderRadius:8, border:'1px solid rgba(124,58,237,0.2)', whiteSpace:'nowrap' }}>
                📅 {saleDateFrom} ← {saleDateTo}
              </span>
            )}

            {/* ملخص سريع */}
            <div style={{ marginRight:'auto', display:'flex', gap:16, alignItems:'center' }}>
              {totalItems > 0 && (
                <span style={{ fontSize:12, color:'var(--text3)' }}>
                  <strong style={{ color:'var(--accent)', fontFamily:'Cairo,sans-serif' }}>{totalItems}</strong> صنف مُدخل
                </span>
              )}
              {totalRevenue > 0 && (
                <span style={{ fontSize:14, fontWeight:900, color:'var(--green)', fontFamily:'Cairo,sans-serif' }}>
                  {fmtC(totalRevenue)}
                </span>
              )}
              {totalItems > 0 && (
                <button
                  onClick={() => {
                    // صفّر كل الكميات للتاريخ والفرع الحالي (غير مرحّلة)
                    setSales(prev => prev.filter(s =>
                      !(s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch && !s.posted)
                    ));
                  }}
                  style={{ fontSize:11, padding:'4px 10px', borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text3)', cursor:'pointer', fontFamily:'Cairo,sans-serif', fontWeight:700 }}>
                  ↺ مسح الكميات
                </button>
              )}
            </div>

            {/* بحث */}
            <div className="list-search" style={{ maxWidth:220 }}>
              <span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالاسم أو الكود..."
                value={searchText} onChange={e => setSearchText(e.target.value)} />
            </div>
          </div>

          {/* الجدول الثابت */}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الكود</th>
                  <th>اسم الصنف</th>
                  <th>سعر البيع</th>
                  <th>تكلفة الطعام</th>
                  <th style={{ width:110, textAlign:'center' }}>كمية البيع</th>
                  <th>الإيراد</th>
                  <th>التكلفة</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {displayedRecipes.length === 0 && (
                  <tr><td colSpan={8}>
                    <div className="empty-state">
                      <div className="empty-state-icon">🍽️</div>
                      <div className="empty-state-title">لا توجد أصناف</div>
                      <div className="empty-state-sub">أضف وصفات من صفحة الوصفات أولاً</div>
                    </div>
                  </td></tr>
                )}
                {displayedRecipes.map(r => {
                  const qty     = currentSession[r.id] || 0;
                  const rc      = calc?.recipeCosts?.[r.id];
                  const revenue = r.sellingPrice * qty;
                  const cost    = (rc?.stdCost || 0) * qty;
                  const hasQty  = qty > 0;

                  return (
                    <tr key={r.id} style={{
                      background: hasQty ? 'rgba(31,212,160,0.04)' : 'transparent',
                      outline: hasQty ? '1px solid rgba(31,212,160,0.15)' : 'none',
                    }}>
                      <td><span className="td-code">{r.id}</span></td>
                      <td className="td-main">
                        {r.name}
                        {hasQty && <span style={{ fontSize:10, marginRight:6, color:'var(--green)', fontWeight:800 }}>●</span>}
                      </td>
                      <td style={{ padding:'8px 10px' }}>
                        {r.salesDeptName ? (
                          <span
                            onClick={() => setSalesDeptFilter(salesDeptFilter===r.salesDeptId?'':r.salesDeptId)}
                            style={{ display:'inline-flex', alignItems:'center', gap:4,
                              padding:'2px 9px', borderRadius:5, fontSize:11, fontWeight:700,
                              background: salesDeptFilter===r.salesDeptId ? 'rgba(234,88,12,0.18)' : 'rgba(234,88,12,0.08)',
                              color:'var(--orange)', border:'1px solid rgba(234,88,12,0.2)',
                              whiteSpace:'nowrap', cursor:'pointer',
                              outline: salesDeptFilter===r.salesDeptId ? '2px solid var(--orange)' : 'none' }}>
                            🏷️ {r.salesDeptName}
                          </span>
                        ) : (
                          <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>
                        )}
                      </td>
                      <td className="td-mono" style={{ color:'var(--text2)' }}>{fmtC(r.sellingPrice)}</td>
                      <td className="td-mono" style={{ color:'var(--accent)', fontSize:11 }}>
                        {rc ? fmtC(rc.stdCost) : '—'}
                      </td>
                      <td style={{ textAlign:'center', padding:'6px 8px' }}>
                        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:4 }}>
                          <button
                            onClick={() => updateQty(r.id, qty - 1)}
                            style={{ width:26, height:26, borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text2)', cursor:'pointer', fontSize:15, lineHeight:1, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>−</button>
                          <input
                            type="number" min="0" step="1" value={qty || ''}
                            placeholder="0"
                            onChange={e => updateQty(r.id, e.target.value)}
                            style={{
                              width:54, padding:'5px 4px', textAlign:'center',
                              background: hasQty ? 'rgba(31,212,160,0.08)' : 'var(--surface2)',
                              border: hasQty ? '1.5px solid rgba(31,212,160,0.5)' : '1px solid var(--border2)',
                              borderRadius:6, color: hasQty ? 'var(--green)' : 'var(--text)',
                              fontFamily:'Cairo,sans-serif', fontWeight:900, fontSize:14,
                            }} />
                          <button
                            onClick={() => updateQty(r.id, qty + 1)}
                            style={{ width:26, height:26, borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text2)', cursor:'pointer', fontSize:15, lineHeight:1, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>+</button>
                        </div>
                      </td>
                      <td className="td-mono" style={{ color: hasQty ? 'var(--green)' : 'var(--text3)', fontWeight: hasQty ? 800 : 400 }}>
                        {hasQty ? fmtC(revenue) : '—'}
                      </td>
                      <td className="td-mono" style={{ color: hasQty ? 'var(--accent)' : 'var(--text3)', fontSize:11 }}>
                        {hasQty ? fmtC(cost) : '—'}
                      </td>
                      <td style={{ padding:'6px 10px' }}>
                        {(() => {
                          // اعرض حالة آخر record لهذا الصنف في هذا التاريخ والفرع
                          const rec = sales
                            .filter(s => s.recipeId === r.id && s.branchId === saleBranch && s.date >= saleDateFrom && s.date <= saleDateTo)
                            .sort((a,b) => (b.postedAt||'').localeCompare(a.postedAt||''))[0];
                          if (!rec || !rec.qty) return null;
                          const st = getStatus(rec);
                          const meta = STATUS_META[st];
                          return (
                            <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
                              <span style={{ background:meta.bg, color:meta.color,
                                padding:'2px 8px', borderRadius:8, fontSize:10, fontWeight:800,
                                whiteSpace:'nowrap', display:'inline-block' }}>
                                {meta.icon} {meta.label}
                              </span>
                              {st === 'temp_posted' && (
                                <button
                                  onClick={() => handleRevert(rec.date, rec.branchId)}
                                  style={{ padding:'2px 8px', borderRadius:6, border:'1px solid rgba(245,158,11,0.4)',
                                    background:'rgba(245,158,11,0.08)', color:'var(--orange)',
                                    fontFamily:'Cairo,sans-serif', fontSize:10, fontWeight:700,
                                    cursor:'pointer', whiteSpace:'nowrap' }}>
                                  ↩ رجوع
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })}

                {/* صف الإجماليات */}
                {totalItems > 0 && (
                  <tr className="totals-row">
                    <td colSpan={5} className="td-main">
                      الإجمالي — {totalItems} صنف
                    </td>
                    <td style={{ textAlign:'center' }}>
                      <span style={{ fontFamily:'Cairo,sans-serif', fontWeight:900, color:'var(--accent)' }}>
                        {Object.values(currentSession).reduce((s, v) => s + v, 0)} وحدة
                      </span>
                    </td>
                    <td className="td-mono" style={{ color:'var(--green)', fontWeight:900 }}>{fmtC(totalRevenue)}</td>
                    <td></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* شريط الترحيل السفلي */}
          {totalItems > 0 && (
            <div style={{
              marginTop:14, padding:'12px 16px', borderRadius:10,
              background:'rgba(124,58,237,0.07)', border:'1px solid rgba(124,58,237,0.2)',
              display:'flex', justifyContent:'space-between', alignItems:'center',
            }}>
              <div style={{ fontSize:13, color:'var(--text2)' }}>
                <strong style={{ color:'#7c3aed' }}>{totalItems} صنف</strong> جاهز للترحيل —
                إجمالي <strong style={{ color:'var(--green)', fontFamily:'Cairo,sans-serif' }}>{fmtC(totalRevenue)}</strong>
              </div>
              <div style={{ display:'flex', gap:8 }}>
                <button onClick={() => setPostDlg('temp')} style={{
                  padding:'9px 18px', borderRadius:8, border:'none', cursor:'pointer',
                  background:'linear-gradient(135deg,#2563eb,#1d4ed8)',
                  color:'#fff', fontFamily:'Cairo,sans-serif', fontSize:12, fontWeight:800,
                  boxShadow:'0 2px 8px rgba(37,99,235,0.3)',
                }}>
                  🔍 مؤقت
                </button>
                <button onClick={() => setPostDlg('final')} disabled={canFinalPost.length === 0}
                  style={{
                    padding:'9px 18px', borderRadius:8, border:'none', cursor:'pointer',
                    background: canFinalPost.length > 0 ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'var(--surface2)',
                    color: canFinalPost.length > 0 ? '#fff' : 'var(--text3)',
                    fontFamily:'Cairo,sans-serif', fontSize:12, fontWeight:800,
                    boxShadow: canFinalPost.length > 0 ? '0 2px 8px rgba(22,163,74,0.3)' : 'none',
                    cursor: canFinalPost.length > 0 ? 'pointer' : 'not-allowed',
                  }}>
                  ✅ نهائي
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════ تبويب السجل ════════ */}
      {histTab === 'history' && (
        <div className="card">
          <SalesLog
            salesEntries={salesEntries}
            sales={sales}
            branches={branches}
            recipes={recipes}
            onRevert={handleRevert}
          />
        </div>
      )}

      {/* ── postDone Banner ── */}
      {postDone && (
        <div style={{ padding:'11px 16px', borderRadius:10, marginBottom:14,
          background: postDone==='temp' ? 'rgba(37,99,235,0.1)' : 'rgba(22,163,74,0.1)',
          border: `1px solid ${postDone==='temp' ? 'rgba(37,99,235,0.3)' : 'rgba(22,163,74,0.3)'}`,
          display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:18 }}>{postDone==='temp' ? '🔍' : '✅'}</span>
          <div>
            <div style={{ fontWeight:800, fontSize:13,
              color: postDone==='temp' ? 'var(--blue)' : 'var(--green)' }}>
              {postDone==='temp' ? 'تم الترحيل المؤقت!' : 'تم الترحيل النهائي!'}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {postDone==='temp'
                ? 'البيانات ظاهرة في التقارير — يمكن الرجوع أو الترحيل النهائي'
                : 'البيانات مؤكدة نهائياً — لا يمكن الرجوع'}
            </div>
          </div>
        </div>
      )}

      {/* ════════ حوار الترحيل (مؤقت / نهائي) ════════ */}
      {postDlg && (() => {
        const isTemp = postDlg === 'temp';
        const list   = isTemp ? canTempPost : canFinalPost;
        const total  = list.reduce((sum, s) => {
          const r = recipes.find(rc => rc.id === s.recipeId);
          return sum + (r ? r.sellingPrice * s.qty : 0);
        }, 0);
        const summaryByRecipe = list.reduce((acc, s) => {
          const r = recipes.find(rc => rc.id === s.recipeId);
          const key = s.recipeId;
          if (!acc[key]) acc[key] = { name: r?.name || s.recipeId, qty: 0 };
          acc[key].qty += s.qty;
          return acc;
        }, {});

        return (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000,
            display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
            onClick={e => e.target === e.currentTarget && setPostDlg(null)}>
            <div style={{ background:'var(--surface)', borderRadius:16, width:'100%', maxWidth:500,
              maxHeight:'88vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(0,0,0,0.5)',
              border:`1px solid ${isTemp ? 'rgba(37,99,235,0.3)' : 'rgba(22,163,74,0.3)'}` }}>

              {/* Header */}
              <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border)',
                display:'flex', justifyContent:'space-between', alignItems:'center',
                background: isTemp ? 'rgba(37,99,235,0.05)' : 'rgba(22,163,74,0.05)' }}>
                <div>
                  <div style={{ fontSize:16, fontWeight:900, color:'var(--text)' }}>
                    {isTemp ? '🔍 ترحيل مؤقت' : '✅ ترحيل نهائي'}
                  </div>
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
                    {isTemp
                      ? 'يُرحَّل مؤقتاً للتقارير — يمكن الرجوع لاحقاً'
                      : 'ترحيل نهائي — لا يمكن الرجوع'}
                  </div>
                </div>
                <button onClick={() => setPostDlg(null)}
                  style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'var(--text3)' }}>✕</button>
              </div>

              <div style={{ padding:'16px 20px' }}>
                {/* ── حالة فارغة ── */}
                {list.length === 0 ? (
                  <div style={{ textAlign:'center', padding:'32px 16px', color:'var(--text3)' }}>
                    <div style={{ fontSize:36, marginBottom:10 }}>
                      {isTemp ? '✅' : '📭'}
                    </div>
                    <div style={{ fontSize:14, fontWeight:700, marginBottom:6, color:'var(--text2)' }}>
                      {isTemp ? 'لا توجد مبيعات غير مرحّلة' : 'لا توجد مبيعات للترحيل النهائي'}
                    </div>
                    <div style={{ fontSize:11, lineHeight:1.7 }}>
                      {isTemp
                        ? 'أدخل كميات البيع في الجدول أولاً، ثم ارجع هنا'
                        : 'لا توجد مبيعات بحالة مسودة أو مؤقتة'}
                    </div>
                    <div style={{ fontSize:10, color:'var(--text3)', marginTop:8, padding:'6px 12px',
                      background:'var(--surface2)', borderRadius:6, display:'inline-block' }}>
                      الفرع: {branches.find(b=>b.id===saleBranch)?.name || '—'} &nbsp;|&nbsp;
                      {saleDateFrom} → {saleDateTo}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* KPIs */}
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:14 }}>
                      <div style={{ textAlign:'center', padding:'10px', background:'var(--surface2)', borderRadius:9, border:'1px solid var(--border)' }}>
                        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>عدد الأصناف</div>
                        <div style={{ fontSize:18, fontWeight:900, color:'var(--blue)', fontFamily:'Cairo,sans-serif' }}>
                          {Object.keys(summaryByRecipe).length}
                        </div>
                      </div>
                      <div style={{ textAlign:'center', padding:'10px', background:'var(--surface2)', borderRadius:9, border:'1px solid var(--border)' }}>
                        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>إجمالي الإيراد</div>
                        <div style={{ fontSize:16, fontWeight:900, color:'var(--green)', fontFamily:'Cairo,sans-serif' }}>
                          {fmtC(total)}
                        </div>
                      </div>
                    </div>

                    {/* قائمة الأصناف */}
                    <div style={{ fontWeight:800, fontSize:12, color:'var(--text2)', marginBottom:6,
                      borderRight:`3px solid ${isTemp ? 'var(--blue)' : 'var(--green)'}`, paddingRight:8 }}>
                      {isTemp ? 'مبيعات جديدة للترحيل' : 'مبيعات للترحيل النهائي'} ({Object.keys(summaryByRecipe).length} صنف)
                    </div>
                    <div style={{ background:'var(--surface2)', borderRadius:8, padding:'8px 12px',
                      border:'1px solid var(--border)', marginBottom:14, maxHeight:180, overflowY:'auto' }}>
                      {Object.values(summaryByRecipe).map((rs, i) => (
                        <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
                          padding:'6px 0', borderBottom:'1px solid var(--border)', fontSize:12 }}>
                          <span style={{ fontWeight:700 }}>{rs.name}</span>
                          <span style={{ fontFamily:'Cairo,sans-serif', fontWeight:800,
                            color: isTemp ? 'var(--blue)' : 'var(--green)' }}>× {rs.qty}</span>
                        </div>
                      ))}
                    </div>

                    {/* تحذير نهائي */}
                    {!isTemp && (
                      <div style={{ padding:'10px 14px', borderRadius:8, marginBottom:14,
                        background:'rgba(22,163,74,0.06)', border:'1px solid rgba(22,163,74,0.2)',
                        fontSize:11, color:'var(--text2)' }}>
                        ⚠️ الترحيل النهائي يشمل المسودات + المؤقتة معاً ({list.length} صنف)
                      </div>
                    )}

                    {/* زر التنفيذ */}
                    <div style={{ display:'flex', gap:10 }}>
                      <button
                        onClick={() => handlePost(postDlg)}
                        style={{ flex:1, padding:'12px 0', borderRadius:9, border:'none', cursor:'pointer',
                          background: isTemp
                            ? 'linear-gradient(135deg,#2563eb,#1d4ed8)'
                            : 'linear-gradient(135deg,#16a34a,#15803d)',
                          color:'#fff', fontFamily:'Cairo,sans-serif', fontSize:14, fontWeight:900,
                          boxShadow: isTemp
                            ? '0 3px 14px rgba(37,99,235,0.35)'
                            : '0 3px 14px rgba(22,163,74,0.35)' }}>
                        {isTemp ? `🔍 ترحيل مؤقت — ${list.length} صنف` : `✅ ترحيل نهائي — ${list.length} صنف`}
                      </button>
                      <button onClick={() => setPostDlg(null)}
                        style={{ padding:'12px 20px', borderRadius:9, border:'1px solid var(--border)',
                          background:'var(--surface2)', color:'var(--text2)',
                          fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                        إلغاء
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const SalesSafe = withErrorBoundary(Sales, 'Sales');
export default SalesSafe;
