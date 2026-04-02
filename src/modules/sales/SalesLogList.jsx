// src/modules/sales/SalesLogList.jsx
// ══════════════════════════════════════════════════════════════════════════
//  SalesLogList — جريد سريع للترحيلات (Summary View)
//  لا يحمل تفاصيل — التفاصيل تُحمّل عند الضغط على "عرض" فقط
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo } from 'react';
import { useModal } from '../../components/GlobalModal';
import { fmtC }              from '../../utils/helpers';

// ── Badge الحالة ──────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const config = {
    completed: { label:'مكتمل',        bg:'rgba(31,212,160,0.12)', color:'var(--green)',  icon:'✅' },
    cancelled:  { label:'ملغي',         bg:'rgba(240,82,82,0.10)',  color:'var(--red)',    icon:'❌' },
    reviewing:  { label:'تحت المراجعة', bg:'rgba(251,146,60,0.12)', color:'var(--orange)', icon:'🔍' },
  };
  const c = config[status] || config.completed;
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:5,
      padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:800,
      background:c.bg, color:c.color,
    }}>
      {c.icon} {c.label}
    </span>
  );
}

// ── بناء سجلات الترحيل المجمّعة من الـ salesEntries ─────────────────────
function buildPostingGroups(salesEntries, branches, recipes) {
  const groups = {};

  salesEntries.forEach(entry => {
    // كل ترحيل يُجمَّع بـ (date + branchId)
    const key = `${entry.date}__${entry.branchId}`;
    if (!groups[key]) {
      const branch = branches.find(b => b.id === entry.branchId);
      groups[key] = {
        id:         key,
        date:       entry.date,
        branchId:   entry.branchId,
        branchName: branch?.name || entry.branchId,
        label:      `سجل مبيعات مرحّل يوم ${formatDateAr(entry.date)}`,
        status:     'completed',
        total:      0,
        itemCount:  0,
        entries:    [],
      };
    }
    groups[key].total     += (entry.total || 0);
    groups[key].itemCount += 1;
    groups[key].entries.push(entry);
  });

  // ترتيب: الأحدث أولاً
  return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
}

function formatDateAr(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      year:'numeric', month:'long', day:'numeric',
    });
  } catch { return isoDate; }
}

// ══════════════════════════════════════════════════════════════════════════
export default function SalesLogList({
  salesEntries   = [],
  branches       = [],
  recipes        = [],
  onView,
  onPDF,
  onRevert       = null,
  tempPostedKeys = null,
}) {
  const [dateFrom,   setDateFrom]   = useState('');
  const [dateTo,     setDateTo]     = useState('');
  const [searchBranch, setSearchBranch] = useState('');
  const modal = useModal();

  // ── بناء مجموعات الترحيل ─────────────────────────────────────────────
  const allGroups = useMemo(
    () => buildPostingGroups(salesEntries, branches, recipes),
    [salesEntries, branches, recipes]
  );

  // ── فلترة ─────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return allGroups.filter(g => {
      if (dateFrom   && g.date < dateFrom)           return false;
      if (dateTo     && g.date > dateTo)             return false;
      if (searchBranch && g.branchId !== searchBranch) return false;
      return true;
    });
  }, [allGroups, dateFrom, dateTo, searchBranch]);

  const grandTotal = useMemo(
    () => filtered.reduce((s, g) => s + g.total, 0),
    [filtered]
  );

  // ── Icon SVGs ──────────────────────────────────────────────────────────
  const EyeIcon = () => (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
      <path d="M10 12a2 2 0 100-4 2 2 0 000 4z"/>
      <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd"/>
    </svg>
  );

  const PDFIcon = () => (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/>
    </svg>
  );

  const RevertIcon = () => (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M7.707 3.293a1 1 0 010 1.414L5.414 7H11a7 7 0 017 7v2a1 1 0 11-2 0v-2a5 5 0 00-5-5H5.414l2.293 2.293a1 1 0 11-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd"/>
    </svg>
  );

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <div style={{
        display:'flex', flexWrap:'wrap', gap:10, alignItems:'center',
        marginBottom:16, padding:'12px 16px',
        background:'var(--surface2)', borderRadius:10,
        border:'1px solid var(--border)',
      }}>
        {/* فلتر الفرع */}
        <select
          value={searchBranch}
          onChange={e => setSearchBranch(e.target.value)}
          style={inputStyle()}
        >
          <option value="">كل الفروع</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>

        {/* من */}
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>من</span>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={inputStyle()} />
        </div>

        {/* إلى */}
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>إلى</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={inputStyle()} />
        </div>

        {(dateFrom || dateTo || searchBranch) && (
          <button
            onClick={() => { setDateFrom(''); setDateTo(''); setSearchBranch(''); }}
            style={{ ...btnStyle('var(--surface3)', 'var(--border)', 'var(--text3)'), fontSize:11 }}
          >
            ✕ مسح
          </button>
        )}

        <div style={{ marginRight:'auto', display:'flex', alignItems:'center', gap:16 }}>
          <span style={{ fontSize:11, color:'var(--text3)' }}>{filtered.length} ترحيل</span>
          <span style={{ fontSize:13, fontWeight:900, color:'var(--green)' }}>{fmtC(grandTotal)}</span>
        </div>
      </div>

      {/* ── الجريد ──────────────────────────────────────────────────── */}
      <div className="table-wrap">
        <table style={{ width:'100%', borderCollapse:'collapse' }}>
          <thead>
            <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
              {['تاريخ الترحيل','البيان','الفرع','الإجمالي','الحالة','العمليات'].map(h => (
                <th key={h} style={{
                  padding:'10px 14px', textAlign:'right', fontSize:12,
                  fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap',
                }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding:'48px 0', textAlign:'center' }}>
                  <div style={{ fontSize:40, marginBottom:10 }}>📋</div>
                  <div style={{ fontSize:14, fontWeight:700, color:'var(--text2)' }}>
                    لا توجد ترحيلات
                  </div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginTop:4 }}>
                    {dateFrom || dateTo ? 'جرّب تغيير نطاق التاريخ' : 'المبيعات تظهر هنا بعد الترحيل'}
                  </div>
                </td>
              </tr>
            )}

            {filtered.map(group => (
              <tr key={group.id} style={{
                borderBottom:'1px solid var(--border)',
                transition:'background 0.15s',
              }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                {/* التاريخ */}
                <td style={{ padding:'12px 14px' }}>
                  <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:12, color:'var(--text)', fontWeight:700 }}>
                    {group.date}
                  </div>
                  <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>
                    {group.itemCount} صنف
                  </div>
                </td>

                {/* البيان */}
                <td style={{ padding:'12px 14px', maxWidth:260 }}>
                  <div style={{ fontSize:13, fontWeight:700, color:'var(--text)' }}>
                    {group.label}
                  </div>
                </td>

                {/* الفرع */}
                <td style={{ padding:'12px 14px' }}>
                  <span style={{
                    padding:'3px 10px', borderRadius:8, fontSize:11,
                    fontWeight:700, background:'var(--surface3)',
                    color:'var(--text2)', border:'1px solid var(--border)',
                  }}>
                    {group.branchName}
                  </span>
                </td>

                {/* الإجمالي */}
                <td style={{ padding:'12px 14px' }}>
                  <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:900, color:'var(--green)' }}>
                    {fmtC(group.total)}
                  </span>
                </td>

                {/* الحالة */}
                <td style={{ padding:'12px 14px' }}>
                  <StatusBadge status={
                    tempPostedKeys?.has(`${group.date}__${group.branchId}`)
                      ? 'reviewing'   // مؤقت → يظهر كـ "تحت المراجعة"
                      : group.status
                  } />
                </td>

                {/* العمليات */}
                <td style={{ padding:'12px 14px' }}>
                  <div style={{ display:'flex', gap:6 }}>
                    <button
                      onClick={() => onView?.(group)}
                      title="عرض التفاصيل"
                      style={btnStyle('var(--surface2)', 'var(--border)', 'var(--blue)')}
                    >
                      <EyeIcon /> عرض
                    </button>
                    <button
                      onClick={() => onPDF?.(group)}
                      title="حفظ PDF"
                      style={btnStyle('rgba(240,82,82,0.08)', 'rgba(240,82,82,0.25)', 'var(--red)')}
                    >
                      <PDFIcon /> PDF
                    </button>
                    {onRevert && tempPostedKeys?.has(`${group.date}__${group.branchId}`) && (
                      <button
                        onClick={() => {
                          modal.confirm({
                            title: 'رجوع الترحيل المؤقت',
                            message: 'سيتم تصفير الاستهلاك في الشورت والأوفر.',
                            type: 'warning',
                            confirmLabel: 'رجوع',
                            onConfirm: () => onRevert(group),
                          });
                            onRevert(group);
                        }}
                        title="رجوع الترحيل المؤقت"
                        style={btnStyle('rgba(245,158,11,0.08)','rgba(245,158,11,0.35)','var(--orange)')}
                      >
                        <RevertIcon /> رجوع
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>

          {filtered.length > 0 && (
            <tfoot>
              <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                <td colSpan={3} style={{ padding:'10px 14px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
                  الإجمالي ({filtered.length} ترحيل)
                </td>
                <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900, color:'var(--green)' }}>
                  {fmtC(grandTotal)}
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
function inputStyle() {
  return {
    padding:'7px 12px', background:'var(--surface)', border:'1px solid var(--border)',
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
    whiteSpace:'nowrap', transition:'opacity 0.15s',
  };
}
