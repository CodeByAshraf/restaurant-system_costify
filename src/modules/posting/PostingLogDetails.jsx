// src/modules/posting/PostingLogDetails.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PostingLogDetails — Modal تفاصيل ترحيلة (هدر أو تسوية)
//  يُفتح عند الضغط على "عرض" — Lazy Loading
//  يعرض تفاصيل مختلفة حسب type (waste | adjustment)
// ══════════════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { fmtC }   from '../../utils/helpers';
import { POSTING_TYPES, POSTING_STATUS, formatDateFull } from './postingHelpers';

// ══════════════════════════════════════════════════════════════════════════
export default function PostingLogDetails({ group, onClose, onPDF }) {
  if (!group) return null;

  const typeCfg   = POSTING_TYPES[group.type]   || POSTING_TYPES.waste;
  const statusCfg = POSTING_STATUS[group.status] || POSTING_STATUS.completed;

  const PDFIcon = () => (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/>
    </svg>
  );

  return (
    <div
      style={{
        position:'fixed', inset:0, background:'rgba(0,0,0,0.65)',
        zIndex:9900, display:'flex', alignItems:'center', justifyContent:'center', padding:20,
      }}
      onClick={e => e.target === e.currentTarget && onClose?.()}
    >
      <div style={{
        width:'100%', maxWidth:800, maxHeight:'90vh',
        background:'var(--surface)', border:'1px solid var(--border)',
        borderRadius:16, overflow:'hidden', display:'flex', flexDirection:'column',
        direction:'rtl', fontFamily:"'Cairo',sans-serif",
        boxShadow:'0 20px 60px rgba(0,0,0,0.4)',
      }}>

        {/* ── Header ──────────────────────────────────────────────────── */}
        <div style={{
          padding:'16px 20px', background:'var(--surface2)',
          borderBottom:'1px solid var(--border)', flexShrink:0,
        }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
                <span style={{ fontSize:22 }}>{typeCfg.icon}</span>
                <h2 style={{ fontSize:16, fontWeight:900, color:'var(--text)', margin:0 }}>
                  تفاصيل {typeCfg.labelFull}
                </h2>
                <span style={{
                  padding:'2px 10px', borderRadius:20, fontSize:11, fontWeight:800,
                  background:statusCfg.bg, color:statusCfg.color,
                }}>
                  {statusCfg.icon} {statusCfg.label}
                </span>
              </div>
              <div style={{ display:'flex', gap:20, flexWrap:'wrap' }}>
                <Meta icon="📅" label="التاريخ"      value={formatDateFull(group.date)} />
                <Meta icon="🏢" label="الفرع"        value={group.branchName} />
                <Meta icon="📦" label="عدد البنود"   value={`${group.entries?.length || 0} بند`} />
              </div>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              {onPDF && (
                <button onClick={() => onPDF?.(group)} style={{
                  display:'flex', alignItems:'center', gap:6,
                  padding:'8px 16px', borderRadius:8, cursor:'pointer',
                  background:'rgba(240,82,82,0.08)', border:'1px solid rgba(240,82,82,0.25)',
                  color:'var(--red)', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                }}>
                  <PDFIcon /> حفظ PDF
                </button>
              )}
              <button onClick={onClose} style={{
                background:'none', border:'none', cursor:'pointer',
                color:'var(--text3)', fontSize:22, lineHeight:1,
              }}>✕</button>
            </div>
          </div>
        </div>

        {/* ── KPI Strip ───────────────────────────────────────────────── */}
        <KPIStrip group={group} typeCfg={typeCfg} />

        {/* ── Details Table ────────────────────────────────────────────── */}
        <div style={{ overflowY:'auto', flex:1 }}>
          {group.type === 'waste'      && <WasteTable      entries={group.entries || []} typeCfg={typeCfg} />}
          {group.type === 'adjustment' && <AdjustmentTable entries={group.entries || []} typeCfg={typeCfg} />}
          {group.type === 'transfer'   && <TransferTable   entries={group.entries || []} typeCfg={typeCfg} group={group} />}
        </div>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <div style={{
          padding:'12px 20px', borderTop:'1px solid var(--border)',
          display:'flex', justifyContent:'flex-end', flexShrink:0,
        }}>
          <button onClick={onClose} style={{
            padding:'8px 24px', borderRadius:8, border:'1px solid var(--border)',
            background:'var(--surface2)', color:'var(--text2)',
            fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700, cursor:'pointer',
          }}>
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

// ── KPI Strip ──────────────────────────────────────────────────────────────
function KPIStrip({ group, typeCfg }) {
  const totalQty   = group.entries?.reduce((s, e) => s + (e.qty || 0), 0) || 0;
  const totalValue = group.totalValue || 0;
  const cols       = group.type === 'transfer' ? 4 : 3;
  return (
    <div style={{
      display:'grid', gridTemplateColumns:`repeat(${cols},1fr)`,
      borderBottom:'1px solid var(--border)', flexShrink:0,
    }}>
      <KPICard label="إجمالي القيمة"  value={fmtC(totalValue)} color={typeCfg.color} />
      <KPICard label="إجمالي الكمية"  value={`${totalQty} وحدة`}             color="var(--blue)"  />
      <KPICard label="عدد البنود"      value={`${group.entries?.length || 0}`} color="var(--text)"  />
      {group.type === 'transfer' && (
        <KPICard
          label="المسار"
          value={`${group.fromBranchName || '—'} → ${group.toBranchName || '—'}`}
          color="var(--purple)"
        />
      )}
    </div>
  );
}

// ── Waste Table ────────────────────────────────────────────────────────────
function WasteTable({ entries, typeCfg }) {
  const totalQty   = entries.reduce((s, e) => s + (e.qty || 0), 0);
  const totalValue = entries.reduce((s, e) => s + (e.value || 0), 0);

  if (!entries.length) return <EmptyState label="لا توجد بنود هدر" />;

  return (
    <table style={{ width:'100%', borderCollapse:'collapse' }}>
      <thead style={{ position:'sticky', top:0, zIndex:1 }}>
        <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
          {['#','الصنف','التصنيف','الكمية','سبب الهدر','التاريخ','القيمة'].map(h => (
            <th key={h} style={{
              padding:'9px 14px', textAlign:'right', fontSize:11,
              fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap',
            }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e, idx) => (
          <tr key={e.id} style={{
            borderBottom:'1px solid var(--border)',
            background: idx % 2 === 0 ? 'transparent' : 'var(--surface2)',
          }}>
            <td style={{ padding:'10px 14px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
              {idx + 1}
            </td>
            <td style={{ padding:'10px 14px' }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{e.itemName}</div>
              {e.uom && <div style={{ fontSize:10, color:'var(--text3)' }}>{e.uom}</div>}
            </td>
            <td style={{ padding:'10px 14px', fontSize:12, color:'var(--text2)' }}>{e.category}</td>
            <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:14, color: typeCfg.color }}>
              {e.qty}
            </td>
            <td style={{ padding:'10px 14px' }}>
              <ReasonTag reason={e.reason} />
            </td>
            <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:11, color:'var(--text3)' }}>
              {e.date}
            </td>
            <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, color: typeCfg.color }}>
              {fmtC(e.value)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
          <td colSpan={3} style={{ padding:'10px 14px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
            الإجمالي ({entries.length} بند)
          </td>
          <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color: typeCfg.color }}>
            {totalQty}
          </td>
          <td colSpan={2} />
          <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color: typeCfg.color }}>
            {fmtC(totalValue)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

// ── Adjustment Table ───────────────────────────────────────────────────────
function AdjustmentTable({ entries, typeCfg }) {
  const inEntries  = entries.filter(e => e.direction === 'in');
  const outEntries = entries.filter(e => e.direction === 'out');
  const totalValue = entries.reduce((s, e) => s + (e.value || 0), 0);

  if (!entries.length) return <EmptyState label="لا توجد بنود تسوية" />;

  return (
    <div style={{ padding:'0' }}>
      <table style={{ width:'100%', borderCollapse:'collapse' }}>
        <thead style={{ position:'sticky', top:0, zIndex:1 }}>
          <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
            {['#','الصنف','التصنيف','الاتجاه','الكمية','سبب التسوية','القيمة'].map(h => (
              <th key={h} style={{
                padding:'9px 14px', textAlign:'right', fontSize:11,
                fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((e, idx) => {
            const isIn = e.direction === 'in';
            return (
              <tr key={e.id} style={{
                borderBottom:'1px solid var(--border)',
                background: idx % 2 === 0 ? 'transparent' : 'var(--surface2)',
              }}>
                <td style={{ padding:'10px 14px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
                  {idx + 1}
                </td>
                <td style={{ padding:'10px 14px' }}>
                  <div style={{ fontSize:13, fontWeight:700 }}>{e.itemName}</div>
                  {e.uom && <div style={{ fontSize:10, color:'var(--text3)' }}>{e.uom}</div>}
                </td>
                <td style={{ padding:'10px 14px', fontSize:12, color:'var(--text2)' }}>{e.category}</td>
                <td style={{ padding:'10px 14px' }}>
                  <span style={{
                    display:'inline-flex', alignItems:'center', gap:4,
                    padding:'3px 10px', borderRadius:12, fontSize:11, fontWeight:800,
                    background: isIn ? 'rgba(31,212,160,0.10)' : 'rgba(240,82,82,0.10)',
                    color:      isIn ? 'var(--green)'          : 'var(--red)',
                  }}>
                    {isIn ? '▲ إضافة' : '▼ خصم'}
                  </span>
                </td>
                <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14,
                  color: isIn ? 'var(--green)' : 'var(--red)' }}>
                  {isIn ? '+' : '-'}{e.qty}
                </td>
                <td style={{ padding:'10px 14px' }}>
                  <ReasonTag reason={e.reason} />
                </td>
                <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                  color: typeCfg.color }}>
                  {fmtC(e.value)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
            <td colSpan={3} style={{ padding:'10px 14px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
              الإجمالي ({entries.length} بند · {inEntries.length} إضافة · {outEntries.length} خصم)
            </td>
            <td colSpan={2} />
            <td style={{ padding:'10px 14px' }} />
            <td style={{ padding:'10px 14px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color: typeCfg.color }}>
              {fmtC(totalValue)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ── Transfer Table ────────────────────────────────────────────────────────
function TransferTable({ entries, typeCfg, group }) {
  const totalQty   = entries.reduce((s, e) => s + (e.qty  || 0), 0);
  const totalValue = entries.reduce((s, e) => s + (e.value|| 0), 0);
  if (!entries.length) return <EmptyState label="لا توجد بنود تحويل" />;

  return (
    <table style={{ width:'100%', borderCollapse:'collapse' }}>
      <thead style={{ position:'sticky', top:0, zIndex:1 }}>
        <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
          {['#','الصنف','التصنيف','من فرع','إلى فرع','الكمية','التكلفة','القيمة','الحالة'].map(h => (
            <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11,
              fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e, idx) => (
          <tr key={e.id} style={{
            borderBottom:'1px solid var(--border)',
            background: idx % 2 === 0 ? 'transparent' : 'var(--surface2)',
          }}>
            <td style={{ padding:'10px 12px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
              {idx + 1}
            </td>
            <td style={{ padding:'10px 12px' }}>
              <div style={{ fontSize:13, fontWeight:700 }}>{e.itemName}</div>
              {e.uom && <div style={{ fontSize:10, color:'var(--text3)' }}>{e.uom}</div>}
            </td>
            <td style={{ padding:'10px 12px', fontSize:11, color:'var(--text2)' }}>{e.category}</td>
            <td style={{ padding:'10px 12px' }}>
              <span style={{ padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:700,
                background:'rgba(240,82,82,0.08)', color:'var(--red)', border:'1px solid rgba(240,82,82,0.2)' }}>
                {e.fromBranchName}
              </span>
            </td>
            <td style={{ padding:'10px 12px' }}>
              <span style={{ padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:700,
                background:'rgba(31,212,160,0.08)', color:'var(--green)', border:'1px solid rgba(31,212,160,0.2)' }}>
                {e.toBranchName}
              </span>
            </td>
            <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:typeCfg.color }}>
              {e.qty}
            </td>
            <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontSize:11, color:'var(--text2)' }}>
              {fmtC(e.unitCost)}
            </td>
            <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, color:typeCfg.color }}>
              {fmtC(e.value)}
            </td>
            <td style={{ padding:'10px 12px' }}>
              <span style={{
                padding:'2px 8px', borderRadius:10, fontSize:10, fontWeight:800,
                background: e.status === 'final_posted' ? 'rgba(31,212,160,0.1)' : 'rgba(91,164,245,0.1)',
                color:      e.status === 'final_posted' ? 'var(--green)' : 'var(--blue)',
              }}>
                {e.status === 'final_posted' ? '✅ نهائي' : '🔍 مؤقت'}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
          <td colSpan={5} style={{ padding:'10px 12px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
            الإجمالي ({entries.length} بند)
          </td>
          <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:typeCfg.color }}>
            {totalQty}
          </td>
          <td />
          <td style={{ padding:'10px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:typeCfg.color }}>
            {fmtC(totalValue)}
          </td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────
function Meta({ icon, label, value }) {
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
    <div style={{ padding:'14px 20px', borderLeft:'1px solid var(--border)', textAlign:'center' }}>
      <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:18, fontWeight:900, color, fontFamily:"'Cairo',sans-serif" }}>{value}</div>
    </div>
  );
}

function ReasonTag({ reason }) {
  return (
    <span style={{
      padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:700,
      background:'var(--surface3)', color:'var(--text2)',
      border:'1px solid var(--border)',
    }}>
      {reason}
    </span>
  );
}

function EmptyState({ label }) {
  return (
    <div style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
      <div style={{ fontSize:36, marginBottom:10 }}>📭</div>
      <div style={{ fontSize:13 }}>{label}</div>
    </div>
  );
}
