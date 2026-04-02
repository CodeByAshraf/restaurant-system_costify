// src/modules/AuditLogViewer.jsx
// ══════════════════════════════════════════════════════════════════════════
//  Audit Log Viewer — Costify POS
//  عرض كامل لسجل العمليات مع before/after + تصدير CSV
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useEffect } from 'react';
import { withErrorBoundary }            from '../components/ErrorBoundary';
import { AuditLog, AuditSeverity }      from '../engine/AuditLog';
import { TxLog }                        from '../engine/AuditLog';
import { fmtC }                         from '../utils/helpers';

// ── config ────────────────────────────────────────────────────────────────
const SEV_CONFIG = {
  critical: { label:'حرجة',  bg:'rgba(240,82,82,0.1)',   color:'var(--red)',    icon:'🔴' },
  high:     { label:'عالية', bg:'rgba(251,146,60,0.1)',  color:'var(--orange)', icon:'🟠' },
  medium:   { label:'متوسطة',bg:'rgba(91,164,245,0.08)', color:'var(--blue)',   icon:'🔵' },
  low:      { label:'منخفضة',bg:'rgba(31,212,160,0.08)', color:'var(--green)',  icon:'🟢' },
};

const ACTION_AR = {
  create:'إنشاء', update:'تعديل', delete:'حذف',
  vault_debit:'خصم خزنة', vault_credit:'إيداع خزنة',
  payroll_close:'صرف مرتب', expense_add:'مصروف',
  inbound:'وارد مخزن', outbound:'صادر مخزن',
  transfer:'تحويل', loan_add:'سلفة', loan_paid:'سداد سلفة',
  backup:'نسخ احتياطي', restore:'استعادة',
  setting_change:'تغيير إعداد', login:'دخول', logout:'خروج',
  payment_add:'دفعة مورد', inventory_adj:'تسوية مخزون',
};

const MODULE_AR = {
  items:'أصناف', recipes:'وصفات', suppliers:'موردون',
  purchases:'مشتريات', sales:'مبيعات', waste:'هدر',
  transfers:'تحويلات', warehouse:'مخازن', expenses:'مصروفات',
  cash_sales:'مبيعات نقدية', vault:'خزنة', payroll:'مرتبات',
  loans:'سلف', employees:'موظفون', branches:'فروع',
  system:'نظام', auth:'مصادقة',
};

// ══════════════════════════════════════════════════════════════════════════
function AuditLogViewer({ currentUser }) {
  const [entries,      setEntries]      = useState([]);
  const [stats,        setStats]        = useState({});
  const [selected,     setSelected]     = useState(null);
  const [activeTab,    setActiveTab]    = useState('audit'); // audit | tx | stats
  const [txEntries,    setTxEntries]    = useState([]);

  // فلاتر
  const [search,       setSearch]       = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [filterSev,    setFilterSev]    = useState('');
  const [filterModule, setFilterModule] = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');

  const [integrity, setIntegrity] = useState(null);

  const [idbStats, setIdbStats] = useState(null);

  // تحميل البيانات (async — يستخدم IDB لو متاح)
  const load = async () => {
    const [allEntries, idb] = await Promise.all([
      AuditLog.getAllAsync(500),
      AuditLog.getIDBStats(),
    ]);
    setEntries(allEntries);
    setStats(AuditLog.stats());
    setTxEntries(TxLog.getRecent(100));
    setIntegrity(AuditLog.verifyIntegrity());
    setIdbStats(idb);
  };

  useEffect(() => { load(); }, []); // eslint-disable-line

  // فلترة
  const filtered = useMemo(() => {
    let res = entries;
    if (search)       res = res.filter(e =>
      e.description?.includes(search) || e.entityName?.includes(search) ||
      e.userName?.includes(search)    || e.entityId?.includes(search));
    if (filterAction) res = res.filter(e => e.action   === filterAction);
    if (filterSev)    res = res.filter(e => e.severity === filterSev);
    if (filterModule) res = res.filter(e => e.module   === filterModule);
    if (dateFrom)     res = res.filter(e => e.ts >= dateFrom);
    if (dateTo)       res = res.filter(e => e.ts <= dateTo + 'T23:59:59Z');
    return res;
  }, [entries, search, filterAction, filterSev, filterModule, dateFrom, dateTo]);

  const uniqueModules = useMemo(() => [...new Set(entries.map(e=>e.module))].sort(), [entries]);
  const uniqueActions = useMemo(() => [...new Set(entries.map(e=>e.action))].sort(), [entries]);

  const clearFilters = () => {
    setSearch(''); setFilterAction(''); setFilterSev('');
    setFilterModule(''); setDateFrom(''); setDateTo('');
  };

  // ══════════════════════════════════════════════════════════════════════
  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif", padding:20, maxWidth:1200, margin:'0 auto' }}>

      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
            <span style={{ fontSize:24 }}>🔍</span>
            <h1 style={{ fontSize:20, fontWeight:900, color:'var(--text)', margin:0 }}>سجل المراجعة</h1>
          </div>
          <p style={{ fontSize:11, color:'var(--text3)', margin:0, fontFamily:"'Cairo',sans-serif" }}>
            Audit Log — كل العمليات محفوظة بـ before/after
          </p>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button onClick={load} style={btnStyle('var(--surface2)', 'var(--border2)', 'var(--text2)')}>
            🔄 تحديث
          </button>
          <button onClick={() => AuditLog.exportCSV()} style={btnStyle('var(--blue)', 'none', '#fff')}>
            ⬇️ تصدير CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap:10, marginBottom:20 }}>
        {[
          ['إجمالي السجلات', stats.total||0,   'var(--text)'],
          ['اليوم',          stats.today||0,   'var(--blue)'],
          ['حرجة',           stats.critical||0,'var(--red)'],
          ['عالية',          stats.high||0,    'var(--orange)'],
          ['الحجم',          `${stats.sizeKB||0} KB`, 'var(--text3)'],
        ['IndexedDB', idbStats?.available ? `${idbStats.count||0} entry` : 'localStorage', idbStats?.available ? 'var(--green)' : 'var(--text3)'],
        ].map(([l,v,c]) => (
          <div key={l} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'12px 14px', textAlign:'center' }}>
            <div style={{ fontSize:9, color:'var(--text3)', fontWeight:800, marginBottom:4, textTransform:'uppercase' }}>{l}</div>
            <div style={{ fontSize:20, fontWeight:900, color:c, fontFamily:"'Cairo',sans-serif" }}>{v}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div style={{ display:'flex', gap:0, marginBottom:16, borderBottom:'1px solid var(--border)' }}>
        {[['audit','سجل المراجعة 📋'],['tx','سجل العمليات 🔄'],['stats','إحصائيات 📊']].map(([id,lbl]) => (
          <button key={id} onClick={() => setActiveTab(id)} style={{
            padding:'9px 18px', border:'none', borderBottom: activeTab===id?'2px solid var(--accent)':'2px solid transparent',
            background:'transparent', color: activeTab===id?'var(--accent)':'var(--text3)',
            fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight: activeTab===id?800:600,
            cursor:'pointer', marginBottom:-1,
          }}>{lbl}</button>
        ))}
      </div>

      {/* ══ Tab: Audit Log ══ */}
      {/* Integrity Badge */}
      {integrity && (
        <div style={{
          display:'flex', alignItems:'center', gap:10, marginBottom:14,
          padding:'10px 14px',
          background: integrity.valid ? 'rgba(31,212,160,0.06)' : 'rgba(240,82,82,0.06)',
          border: `1px solid ${integrity.valid ? 'rgba(31,212,160,0.25)' : 'rgba(240,82,82,0.25)'}`,
          borderRadius:10, fontFamily:"'Cairo',sans-serif",
        }}>
          <span style={{ fontSize:16 }}>{integrity.valid ? '🔒' : '⚠️'}</span>
          <div style={{ flex:1 }}>
            <span style={{
              fontSize:12, fontWeight:800,
              color: integrity.valid ? 'var(--green)' : 'var(--red)',
            }}>
              {integrity.message}
            </span>
            <span style={{ fontSize:11, color:'var(--text3)', marginRight:10 }}>
              · {integrity.signed} موقعة / {integrity.unsigned} بدون توقيع
            </span>
          </div>
          {!integrity.valid && (
            <div style={{ fontSize:11, color:'var(--red)' }}>
              entries مشكوك فيها: {integrity.tampered.map(t => t.id).join(', ')}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <>
          {/* Filters */}
          <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr 1fr 1fr 1fr auto', gap:8, marginBottom:14, alignItems:'end' }}>
            <input placeholder="🔍 بحث في الوصف أو الاسم..." value={search}
              onChange={e=>setSearch(e.target.value)} style={inputStyle()} />
            <select value={filterAction} onChange={e=>setFilterAction(e.target.value)} style={inputStyle()}>
              <option value="">كل العمليات</option>
              {uniqueActions.map(a => <option key={a} value={a}>{ACTION_AR[a]||a}</option>)}
            </select>
            <select value={filterSev} onChange={e=>setFilterSev(e.target.value)} style={inputStyle()}>
              <option value="">كل المستويات</option>
              {Object.entries(SEV_CONFIG).map(([k,v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
            </select>
            <select value={filterModule} onChange={e=>setFilterModule(e.target.value)} style={inputStyle()}>
              <option value="">كل الوحدات</option>
              {uniqueModules.map(m => <option key={m} value={m}>{MODULE_AR[m]||m}</option>)}
            </select>
            <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} style={inputStyle()} />
            <input type="date" value={dateTo}   onChange={e=>setDateTo(e.target.value)}   style={inputStyle()} />
            <button onClick={clearFilters} style={btnStyle('var(--surface2)','var(--border)','var(--text3)')}>✕</button>
          </div>

          <div style={{ fontSize:11, color:'var(--text3)', marginBottom:8 }}>
            {filtered.length} / {entries.length} سجل
          </div>

          {/* Table */}
          <div className="table-wrap">
            <table style={{ minWidth:1000, borderCollapse:'collapse', width:'100%' }}>
              <thead>
                <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                  {['الخطورة','الوقت','المستخدم','العملية','الوحدة','الكيان','المبلغ','الوصف','تفاصيل'].map(h => (
                    <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={9} style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>
                    لا توجد سجلات مطابقة
                  </td></tr>
                )}
                {filtered.map(e => {
                  const sev = SEV_CONFIG[e.severity] || SEV_CONFIG.low;
                  return (
                    <tr key={e.id} style={{ borderBottom:'1px solid var(--border)', background: selected?.id===e.id?'var(--surface2)':'transparent' }}>
                      <td style={{ padding:'8px 12px' }}>
                        <span style={{ padding:'2px 8px', borderRadius:10, fontSize:10, fontWeight:800, background:sev.bg, color:sev.color }}>
                          {sev.icon} {sev.label}
                        </span>
                      </td>
                      <td style={{ padding:'8px 12px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif", whiteSpace:'nowrap' }}>
                        <div>{e.date}</div>
                        <div>{e.time}</div>
                      </td>
                      <td style={{ padding:'8px 12px', fontSize:12, fontWeight:700 }}>{e.userName||'—'}</td>
                      <td style={{ padding:'8px 12px' }}>
                        <span style={{ padding:'2px 8px', borderRadius:6, fontSize:10, fontWeight:700, background:'var(--surface3)', color:'var(--text2)' }}>
                          {ACTION_AR[e.action]||e.action}
                        </span>
                      </td>
                      <td style={{ padding:'8px 12px', fontSize:11, color:'var(--blue)' }}>{MODULE_AR[e.module]||e.module}</td>
                      <td style={{ padding:'8px 12px', fontSize:12, maxWidth:140, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={e.entityName}>
                        <div style={{ fontWeight:700 }}>{e.entityName||'—'}</div>
                        <div style={{ fontSize:10, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>{e.entityId}</div>
                      </td>
                      <td style={{ padding:'8px 12px', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, color: e.action?.includes('debit')||e.action?.includes('expense')||e.action?.includes('payroll')?'var(--red)':'var(--green)', whiteSpace:'nowrap' }}>
                        {e.amount != null ? fmtC(e.amount) : '—'}
                      </td>
                      <td style={{ padding:'8px 12px', fontSize:12, color:'var(--text2)', maxWidth:220, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={e.description}>
                        {e.description}
                      </td>
                      <td style={{ padding:'8px 12px' }}>
                        {(e.before || e.after || e.metadata) && (
                          <button onClick={() => setSelected(selected?.id===e.id?null:e)}
                            style={{ padding:'3px 10px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:6, fontSize:11, cursor:'pointer', fontFamily:"'Cairo',sans-serif", color:'var(--text2)', fontWeight:700 }}>
                            {selected?.id===e.id ? 'إخفاء' : 'عرض'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Detail Panel */}
          {selected && (
            <div style={{ marginTop:16, background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, overflow:'hidden' }}>
              <div style={{ padding:'12px 16px', background:'var(--surface2)', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div style={{ fontSize:13, fontWeight:800, color:'var(--text)' }}>
                  🔍 تفاصيل العملية — {selected.id}
                </div>
                <button onClick={() => setSelected(null)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text3)', fontSize:16 }}>✕</button>
              </div>
              <div style={{ padding:16, display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
                {/* Before */}
                {selected.before && (
                  <div>
                    <div style={{ fontSize:11, fontWeight:800, color:'var(--red)', marginBottom:8, textTransform:'uppercase' }}>قبل التنفيذ</div>
                    <pre style={{ background:'rgba(240,82,82,0.05)', border:'1px solid rgba(240,82,82,0.2)', borderRadius:8, padding:12, fontSize:11, fontFamily:"'Cairo',sans-serif", color:'var(--text)', overflow:'auto', maxHeight:200, margin:0 }}>
                      {JSON.stringify(selected.before, null, 2)}
                    </pre>
                  </div>
                )}
                {/* After */}
                {selected.after && (
                  <div>
                    <div style={{ fontSize:11, fontWeight:800, color:'var(--green)', marginBottom:8, textTransform:'uppercase' }}>بعد التنفيذ</div>
                    <pre style={{ background:'rgba(31,212,160,0.05)', border:'1px solid rgba(31,212,160,0.2)', borderRadius:8, padding:12, fontSize:11, fontFamily:"'Cairo',sans-serif", color:'var(--text)', overflow:'auto', maxHeight:200, margin:0 }}>
                      {JSON.stringify(selected.after, null, 2)}
                    </pre>
                  </div>
                )}
                {/* Metadata */}
                {selected.metadata && Object.keys(selected.metadata).length > 0 && (
                  <div style={{ gridColumn:'span 2' }}>
                    <div style={{ fontSize:11, fontWeight:800, color:'var(--blue)', marginBottom:8, textTransform:'uppercase' }}>بيانات إضافية</div>
                    <pre style={{ background:'rgba(91,164,245,0.05)', border:'1px solid rgba(91,164,245,0.2)', borderRadius:8, padding:12, fontSize:11, fontFamily:"'Cairo',sans-serif", color:'var(--text)', overflow:'auto', maxHeight:150, margin:0 }}>
                      {JSON.stringify(selected.metadata, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ══ Tab: Transaction Log ══ */}
      {activeTab === 'tx' && (
        <div className="table-wrap">
          <table style={{ minWidth:800, borderCollapse:'collapse', width:'100%' }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {['ID','الوقت','العملية','الوصف','الحالة','المستخدم','المدة'].map(h => (
                  <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {txEntries.map(tx => (
                <tr key={tx.id} style={{ borderBottom:'1px solid var(--border)' }}>
                  <td style={{ padding:'8px 12px', fontSize:10, fontFamily:"'Cairo',sans-serif", color:'var(--text3)' }}>{tx.id}</td>
                  <td style={{ padding:'8px 12px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>{tx.ts?.slice(11,19)}</td>
                  <td style={{ padding:'8px 12px', fontSize:11 }}>{tx.type}</td>
                  <td style={{ padding:'8px 12px', fontSize:12, color:'var(--text2)' }}>{tx.label}</td>
                  <td style={{ padding:'8px 12px' }}>
                    <span style={{
                      padding:'2px 8px', borderRadius:10, fontSize:11, fontWeight:800,
                      background: tx.status==='success'?'rgba(31,212,160,0.1)':tx.status==='failed'?'rgba(240,82,82,0.1)':'rgba(251,146,60,0.1)',
                      color:      tx.status==='success'?'var(--green)':tx.status==='failed'?'var(--red)':'var(--orange)',
                    }}>
                      {tx.status==='success'?'✅ نجح':tx.status==='failed'?'❌ فشل':tx.status==='rejected'?'⛔ مرفوض':'⏳'}
                    </span>
                    {tx.rolled_back && <span style={{ marginRight:6, fontSize:10, color:'var(--orange)' }}>↩️ رولباك</span>}
                  </td>
                  <td style={{ padding:'8px 12px', fontSize:12 }}>{tx.userId||'—'}</td>
                  <td style={{ padding:'8px 12px', fontSize:11, fontFamily:"'Cairo',sans-serif", color:'var(--text3)' }}>
                    {tx.duration_ms ? `${tx.duration_ms}ms` : '—'}
                  </td>
                </tr>
              ))}
              {txEntries.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>لا توجد عمليات مسجلة</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ══ Tab: Statistics ══ */}
      {activeTab === 'stats' && (
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
          <StatCard title="📋 حسب العملية" data={stats.byAction} labelMap={ACTION_AR} />
          <StatCard title="📦 حسب الوحدة"  data={stats.byModule} labelMap={MODULE_AR} />
          <StatCard title="⚠️ حسب الخطورة" data={stats.bySeverity} labelMap={
            { critical:'حرجة', high:'عالية', medium:'متوسطة', low:'منخفضة' }
          } colorMap={{ critical:'var(--red)', high:'var(--orange)', medium:'var(--blue)', low:'var(--green)' }} />
        </div>
      )}
    </div>
  );
}

function StatCard({ title, data = {}, labelMap = {}, colorMap = {} }) {
  const sorted = Object.entries(data).sort((a,b) => b[1]-a[1]);
  const max    = Math.max(...sorted.map(([,v])=>v), 1);
  return (
    <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, overflow:'hidden' }}>
      <div style={{ padding:'12px 16px', background:'var(--surface2)', borderBottom:'1px solid var(--border)', fontSize:13, fontWeight:800, color:'var(--text)' }}>{title}</div>
      <div style={{ padding:'12px 16px', display:'flex', flexDirection:'column', gap:8 }}>
        {sorted.slice(0,10).map(([k,v]) => (
          <div key={k}>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:3 }}>
              <span style={{ color: colorMap[k]||'var(--text2)', fontWeight:700 }}>{labelMap[k]||k}</span>
              <span style={{ fontFamily:"'Cairo',sans-serif", color:'var(--text3)' }}>{v}</span>
            </div>
            <div style={{ height:4, background:'var(--border)', borderRadius:2, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${(v/max)*100}%`, background: colorMap[k]||'var(--accent)', borderRadius:2, transition:'width 0.3s' }} />
            </div>
          </div>
        ))}
        {sorted.length === 0 && <div style={{ fontSize:12, color:'var(--text3)', textAlign:'center', padding:'16px 0' }}>لا توجد بيانات</div>}
      </div>
    </div>
  );
}

function btnStyle(bg, border, color) {
  return {
    padding:'7px 14px', background:bg, border:`1px solid ${border}`, borderRadius:8,
    color, fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, cursor:'pointer', whiteSpace:'nowrap',
  };
}
function inputStyle() {
  return {
    padding:'7px 12px', background:'var(--surface2)', border:'1px solid var(--border)',
    borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
    outline:'none', width:'100%', direction:'rtl',
  };
}

const AuditLogViewerSafe = withErrorBoundary(AuditLogViewer, 'AuditLogViewer');
export default AuditLogViewerSafe;
