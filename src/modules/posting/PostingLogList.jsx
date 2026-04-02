// src/modules/posting/PostingLogList.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PostingLogList — جريد مختصر للترحيلات (هدر + تسويات)
//  Summary View فقط — لا تفاصيل داخل الجريد
//  قابل للتوسع: أضف type جديد في postingHelpers.js
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo } from 'react';
import { fmtC }              from '../../utils/helpers';
import { POSTING_TYPES, POSTING_STATUS } from './postingHelpers';

// ── Icons ─────────────────────────────────────────────────────────────────
const EyeIcon = () => (
  <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
    <path d="M10 12a2 2 0 100-4 2 2 0 000 4z"/>
    <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd"/>
  </svg>
);
const PDFIcon = () => (
  <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/>
  </svg>
);

// ── Type Badge ────────────────────────────────────────────────────────────
function TypeBadge({ type }) {
  const cfg = POSTING_TYPES[type];
  if (!cfg) return null;
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:5,
      padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:800,
      background: cfg.colorBg, color: cfg.color,
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

// ── Status Badge ──────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const cfg = POSTING_STATUS[status] || POSTING_STATUS.completed;
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:5,
      padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:800,
      background: cfg.bg, color: cfg.color,
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════════════════
export default function PostingLogList({
  groups   = [],    // كل مجموعات الترحيل (waste + adjustments مدموجة)
  branches = [],
  onView,           // (group) => void
  onPDF,            // (group) => void
}) {
  const [filterType,   setFilterType]   = useState('all');
  const [filterBranch, setFilterBranch] = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');

  // ── فلترة ─────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return groups.filter(g => {
      if (filterType   && filterType !== 'all' && g.type !== filterType) return false;
      if (filterBranch && g.branchId !== filterBranch)                   return false;
      if (dateFrom     && g.date < dateFrom)                             return false;
      if (dateTo       && g.date > dateTo)                               return false;
      return true;
    });
  }, [groups, filterType, filterBranch, dateFrom, dateTo]);

  const totalValue = useMemo(
    () => filtered.reduce((s, g) => s + (g.totalValue || 0), 0),
    [filtered]
  );

  const hasFilters = filterType !== 'all' || filterBranch || dateFrom || dateTo;

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <div style={{
        display:'flex', flexWrap:'wrap', gap:10, alignItems:'center',
        marginBottom:16, padding:'12px 16px',
        background:'var(--surface2)', borderRadius:10,
        border:'1px solid var(--border)',
      }}>

        {/* نوع العملية */}
        <div style={{ display:'flex', gap:6 }}>
          {[
            { key:'all',        label:'الكل' },
            { key:'waste',      label:`${POSTING_TYPES.waste.icon} هدر` },
            { key:'adjustment', label:`${POSTING_TYPES.adjustment.icon} تسويات` },
            { key:'transfer',   label:`${POSTING_TYPES.transfer.icon} تحويلات` },
          ].map(({ key, label }) => (
            <button key={key} onClick={() => setFilterType(key)} style={{
              padding:'5px 14px', borderRadius:20, fontSize:11, fontWeight:700,
              cursor:'pointer', fontFamily:"'Cairo',sans-serif",
              background:  filterType === key ? 'var(--accent)' : 'var(--surface)',
              border:      `1px solid ${filterType === key ? 'var(--accent)' : 'var(--border)'}`,
              color:       filterType === key ? '#fff' : 'var(--text2)',
            }}>
              {label}
            </button>
          ))}
        </div>

        {/* الفرع */}
        <select value={filterBranch} onChange={e => setFilterBranch(e.target.value)}
          style={iStyle()}>
          <option value="">كل الفروع</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>

        {/* التاريخ */}
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>من</span>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={iStyle()} />
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>إلى</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={iStyle()} />
        </div>

        {hasFilters && (
          <button onClick={() => { setFilterType('all'); setFilterBranch(''); setDateFrom(''); setDateTo(''); }}
            style={{ padding:'5px 12px', borderRadius:8, fontSize:11, fontWeight:700, cursor:'pointer',
              background:'var(--surface3)', border:'1px solid var(--border)', color:'var(--text3)',
              fontFamily:"'Cairo',sans-serif" }}>
            ✕ مسح
          </button>
        )}

        {/* إجماليات */}
        <div style={{ marginRight:'auto', display:'flex', gap:16, alignItems:'center' }}>
          <span style={{ fontSize:11, color:'var(--text3)' }}>{filtered.length} ترحيل</span>
          <span style={{ fontSize:13, fontWeight:900, color:'var(--red)', fontFamily:"'Cairo',sans-serif" }}>
            {fmtC(totalValue)}
          </span>
        </div>
      </div>

      {/* ── الجريد ──────────────────────────────────────────────────── */}
      <div className="table-wrap">
        <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead>
            <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
              {['تاريخ الترحيل','البيان','نوع العملية','الفرع','القيمة','الحالة','العمليات'].map(h => (
                <th key={h} style={{ padding:'10px 14px', textAlign:'right',
                  fontSize:11, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding:'52px 0', textAlign:'center' }}>
                  <div style={{ fontSize:42, marginBottom:10 }}>📂</div>
                  <div style={{ fontSize:14, fontWeight:700, color:'var(--text2)' }}>
                    لا توجد ترحيلات
                  </div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginTop:4 }}>
                    {hasFilters ? 'جرّب تغيير الفلتر' : 'ستظهر الترحيلات هنا بعد إجراء عمليات الترحيل'}
                  </div>
                </td>
              </tr>
            )}

            {filtered.map(group => {
              const typeCfg = POSTING_TYPES[group.type] || POSTING_TYPES.waste;
              return (
                <tr key={group.id}
                  style={{ borderBottom:'1px solid var(--border)', transition:'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  {/* التاريخ */}
                  <td style={{ padding:'12px 14px' }}>
                    <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, color:'var(--text)' }}>
                      {group.date}
                    </div>
                    <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>
                      {group.entries?.length || 0} بند
                    </div>
                  </td>

                  {/* البيان */}
                  <td style={{ padding:'12px 14px', maxWidth:240 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:'var(--text)', lineHeight:1.4 }}>
                      {group.label}
                    </div>
                  </td>

                  {/* نوع العملية */}
                  <td style={{ padding:'12px 14px' }}>
                    <TypeBadge type={group.type} />
                  </td>

                  {/* الفرع */}
                  <td style={{ padding:'12px 14px' }}>
                    <span style={{
                      padding:'3px 10px', borderRadius:8, fontSize:11, fontWeight:700,
                      background:'var(--surface3)', color:'var(--text2)',
                      border:'1px solid var(--border)',
                    }}>
                      {group.branchName}
                    </span>
                  </td>

                  {/* القيمة */}
                  <td style={{ padding:'12px 14px' }}>
                    <span style={{
                      fontFamily:"'Cairo',sans-serif", fontSize:13,
                      fontWeight:900, color: typeCfg.color,
                    }}>
                      {fmtC(group.totalValue)}
                    </span>
                  </td>

                  {/* الحالة */}
                  <td style={{ padding:'12px 14px' }}>
                    <StatusBadge status={group.status} />
                  </td>

                  {/* العمليات */}
                  <td style={{ padding:'12px 14px' }}>
                    <div style={{ display:'flex', gap:6 }}>
                      <button onClick={() => onView?.(group)}
                        title="عرض التفاصيل"
                        style={btnStyle('var(--surface2)', 'var(--border)', 'var(--blue)')}>
                        <EyeIcon /> عرض
                      </button>
                      <button onClick={() => onPDF?.(group)}
                        title="حفظ PDF"
                        style={btnStyle('rgba(240,82,82,0.08)', 'rgba(240,82,82,0.25)', 'var(--red)')}>
                        <PDFIcon /> PDF
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* Footer */}
          {filtered.length > 0 && (
            <tfoot>
              <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                <td colSpan={4} style={{ padding:'10px 14px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
                  الإجمالي ({filtered.length} ترحيل)
                </td>
                <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900, color:'var(--red)' }}>
                  {fmtC(totalValue)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
function iStyle() {
  return {
    padding:'6px 12px', background:'var(--surface)', border:'1px solid var(--border)',
    borderRadius:8, color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
    outline:'none', direction:'rtl',
  };
}
function btnStyle(bg, border, color) {
  return {
    display:'inline-flex', alignItems:'center', gap:5,
    padding:'6px 12px', borderRadius:8, cursor:'pointer',
    background:bg, border:`1px solid ${border}`, color,
    fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700,
    whiteSpace:'nowrap',
  };
}
