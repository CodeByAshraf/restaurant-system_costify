// src/modules/sales/SalesLogDetails.jsx
// ══════════════════════════════════════════════════════════════════════════
//  SalesLogDetails — Modal تفاصيل ترحيلة واحدة
//  يُفتح عند الضغط على "عرض" — Lazy: البيانات تُحمّل من group.entries
// ══════════════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { fmtC }   from '../../utils/helpers';

function formatDateAr(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      weekday:'long', year:'numeric', month:'long', day:'numeric',
    });
  } catch { return isoDate; }
}

// ══════════════════════════════════════════════════════════════════════════
export default function SalesLogDetails({ group, recipes = [], onClose, onPDF }) {
  if (!group) return null;

  // ── تجميع التفاصيل مع بيانات الوصفة ─────────────────────────────────
  const rows = useMemo(() => {
    return (group.entries || [])
      .filter(e => e.qty > 0)
      .map(e => {
        const recipe = recipes.find(r => r.id === e.recipeId);
        return {
          id:        e.id,
          name:      recipe?.name || e.itemName || e.recipeId,
          qty:       e.qty,
          unitPrice: e.unitPrice || recipe?.sellingPrice || 0,
          total:     e.total || e.qty * (e.unitPrice || recipe?.sellingPrice || 0),
          saleType:  e.saleType || 'صالة',
          category:  recipe?.category || '—',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [group.entries, recipes]);

  const grandTotal = useMemo(
    () => rows.reduce((s, r) => s + r.total, 0),
    [rows]
  );

  const totalQty = useMemo(
    () => rows.reduce((s, r) => s + r.qty, 0),
    [rows]
  );

  // ── Status badge inline ───────────────────────────────────────────────
  const STATUS = {
    completed: { label:'مكتمل', color:'var(--green)', bg:'rgba(31,212,160,0.12)' },
    cancelled:  { label:'ملغي',  color:'var(--red)',   bg:'rgba(240,82,82,0.10)'  },
    reviewing:  { label:'مراجعة',color:'var(--orange)',bg:'rgba(251,146,60,0.12)' },
  };
  const stCfg = STATUS[group.status] || STATUS.completed;

  const PDFIcon = () => (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/>
    </svg>
  );

  return (
    /* Overlay */
    <div
      style={{
        position:'fixed', inset:0, background:'rgba(0,0,0,0.65)',
        zIndex:9900, display:'flex', alignItems:'center', justifyContent:'center',
        padding:20,
      }}
      onClick={e => e.target === e.currentTarget && onClose?.()}
    >
      <div style={{
        width:'100%', maxWidth:760, maxHeight:'90vh',
        background:'var(--surface)', border:'1px solid var(--border)',
        borderRadius:16, overflow:'hidden', display:'flex', flexDirection:'column',
        direction:'rtl', fontFamily:"'Cairo',sans-serif",
        boxShadow:'0 20px 60px rgba(0,0,0,0.4)',
      }}>

        {/* ── Header ──────────────────────────────────────────────────── */}
        <div style={{
          display:'flex', justifyContent:'space-between', alignItems:'flex-start',
          padding:'16px 20px', background:'var(--surface2)',
          borderBottom:'1px solid var(--border)', flexShrink:0,
        }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6 }}>
              <span style={{ fontSize:20 }}>📋</span>
              <h2 style={{ fontSize:16, fontWeight:900, color:'var(--text)', margin:0 }}>
                تفاصيل الترحيلة
              </h2>
              <span style={{
                padding:'2px 10px', borderRadius:20, fontSize:11, fontWeight:800,
                background:stCfg.bg, color:stCfg.color,
              }}>
                {stCfg.label}
              </span>
            </div>
            <div style={{ display:'flex', gap:20, flexWrap:'wrap' }}>
              <MetaItem icon="📅" label="التاريخ" value={formatDateAr(group.date)} />
              <MetaItem icon="🏢" label="الفرع"   value={group.branchName} />
              <MetaItem icon="📦" label="عدد الأصناف" value={`${rows.length} صنف`} />
            </div>
          </div>
          <div style={{ display:'flex', gap:8, alignItems:'flex-start' }}>
            {onPDF && (
              <button
                onClick={() => onPDF?.(group)}
                style={{
                  display:'flex', alignItems:'center', gap:6,
                  padding:'8px 16px', borderRadius:8, cursor:'pointer',
                  background:'rgba(240,82,82,0.08)', border:'1px solid rgba(240,82,82,0.25)',
                  color:'var(--red)', fontFamily:"'Cairo',sans-serif",
                  fontSize:12, fontWeight:700,
                }}
              >
                <PDFIcon /> حفظ PDF
              </button>
            )}
            <button
              onClick={onClose}
              style={{
                background:'none', border:'none', cursor:'pointer',
                color:'var(--text3)', fontSize:22, lineHeight:1, padding:'4px',
              }}
            >✕</button>
          </div>
        </div>

        {/* ── KPI Strip ───────────────────────────────────────────────── */}
        <div style={{
          display:'grid', gridTemplateColumns:'repeat(3,1fr)',
          gap:0, borderBottom:'1px solid var(--border)', flexShrink:0,
        }}>
          <KPICard label="إجمالي الإيراد" value={fmtC(grandTotal)} color="var(--green)" />
          <KPICard label="إجمالي الكمية"  value={`${totalQty} وحدة`}   color="var(--blue)"  />
          <KPICard label="عدد الأصناف"    value={`${rows.length} صنف`}  color="var(--text)"  />
        </div>

        {/* ── Table ───────────────────────────────────────────────────── */}
        <div style={{ overflowY:'auto', flex:1 }}>
          {rows.length === 0 ? (
            <div style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
              <div style={{ fontSize:36 }}>📭</div>
              <div style={{ marginTop:10, fontSize:13 }}>لا توجد تفاصيل لهذه الترحيلة</div>
            </div>
          ) : (
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead style={{ position:'sticky', top:0, zIndex:1 }}>
                <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                  {['#','اسم الصنف','النوع','الكمية','سعر الوحدة','الإجمالي'].map(h => (
                    <th key={h} style={{
                      padding:'9px 14px', textAlign:'right', fontSize:11,
                      fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={row.id} style={{
                    borderBottom:'1px solid var(--border)',
                    background: idx % 2 === 0 ? 'transparent' : 'var(--surface2)',
                  }}>
                    <td style={{ padding:'10px 14px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding:'10px 14px' }}>
                      <div style={{ fontSize:13, fontWeight:700, color:'var(--text)' }}>{row.name}</div>
                      {row.category !== '—' && (
                        <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>{row.category}</div>
                      )}
                    </td>
                    <td style={{ padding:'10px 14px' }}>
                      <span style={{
                        padding:'2px 8px', borderRadius:6, fontSize:10, fontWeight:700,
                        background:'var(--surface3)', color:'var(--text2)',
                        border:'1px solid var(--border)',
                      }}>
                        {row.saleType}
                      </span>
                    </td>
                    <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13 }}>
                      {row.qty}
                    </td>
                    <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:12, color:'var(--text2)' }}>
                      {fmtC(row.unitPrice)}
                    </td>
                    <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:900, color:'var(--green)' }}>
                      {fmtC(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                  <td colSpan={3} style={{ padding:'11px 14px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
                    الإجمالي ({rows.length} صنف)
                  </td>
                  <td style={{ padding:'11px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:13 }}>
                    {totalQty}
                  </td>
                  <td />
                  <td style={{ padding:'11px 14px', fontFamily:"'Cairo',sans-serif", fontSize:15, fontWeight:900, color:'var(--green)' }}>
                    {fmtC(grandTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <div style={{
          padding:'12px 20px', borderTop:'1px solid var(--border)',
          display:'flex', justifyContent:'flex-end', flexShrink:0,
        }}>
          <button
            onClick={onClose}
            style={{
              padding:'8px 24px', borderRadius:8, border:'1px solid var(--border)',
              background:'var(--surface2)', color:'var(--text2)',
              fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700, cursor:'pointer',
            }}
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────
function MetaItem({ icon, label, value }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
      <span style={{ fontSize:14 }}>{icon}</span>
      <span style={{ fontSize:11, color:'var(--text3)' }}>{label}:</span>
      <span style={{ fontSize:12, fontWeight:700, color:'var(--text)' }}>{value}</span>
    </div>
  );
}

function KPICard({ label, value, color }) {
  return (
    <div style={{
      padding:'14px 20px', borderLeft:'1px solid var(--border)',
      textAlign:'center',
    }}>
      <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4, textTransform:'uppercase' }}>
        {label}
      </div>
      <div style={{ fontSize:18, fontWeight:900, color, fontFamily:"'Cairo',sans-serif" }}>
        {value}
      </div>
    </div>
  );
}
