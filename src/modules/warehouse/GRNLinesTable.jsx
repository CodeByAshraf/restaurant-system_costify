/**
 * warehouse/GRNLinesTable.jsx
 * Multi-item line table for Goods Received Notes.
 * Validates that supplier is selected before allowing item selection.
 */
import { useState, useMemo, useRef } from 'react';
import SearchableSelect from '../../components/SearchableSelect';
import { fmt, fmtC } from '../../utils/helpers';

function GRNLinesTable({ lines, items, linkedItems, supplierId, onChange, onDelete, onAddRow, lineErrs }) {
  const inputS = {
    padding:'6px 8px', borderRadius:7, border:'1px solid var(--border)',
    background:'var(--surface)', color:'var(--text)',
    fontFamily:"'Cairo',sans-serif", fontSize:12, width:'100%', outline:'none',
  };

  return (
    <div style={{ border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
      <table style={{ width:'100%', borderCollapse:'collapse' }}>
        <thead>
          <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
            {['#','الصنف','الوحدة','الكمية','سعر الوحدة','الإجمالي',''].map((h,i)=>(
              <th key={i} style={{ padding:'8px 10px', textAlign:'right', fontSize:11,
                fontWeight:800, color:'var(--text2)',
                width:i===0?36:i===1?'auto':i===2?60:i===3?90:i===4?100:i===5?110:40 }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, idx) => {
            const item     = items.find(i=>i.id===line.itemId);
            const qty      = parseFloat(line.qty)     || 0;
            const cost     = parseFloat(line.unitCost) || 0;
            const lineTotal = qty * cost;
            const err       = lineErrs?.[line._key] || {};

            const handleChange = (field, val) => {
              const updated = [...lines];
              updated[idx]  = { ...updated[idx], [field]: val };
              if (field === 'itemId') {
                const it = items.find(i=>i.id===val);
                updated[idx].uom      = it?.uom || '';
                updated[idx].unitCost = it?.cost ? String(it.cost) : updated[idx].unitCost;
              }
              onChange(updated);
            };

            return (
              <tr key={line._key} style={{
                borderBottom:'1px solid var(--border)',
                background: idx%2===0?'transparent':'var(--surface2)',
              }}>
                {/* # */}
                <td style={{ padding:'6px 8px', textAlign:'center', color:'var(--text3)',
                  fontSize:11, fontWeight:700 }}>{idx+1}</td>

                {/* الصنف */}
                <td style={{ padding:'4px 8px', minWidth:220, position:'relative', zIndex:10 }}>
                  {!supplierId ? (
                    /* ── لازم تختار المورد الأول ── */
                    <div style={{ display:'flex', alignItems:'center', gap:6,
                      padding:'7px 10px', borderRadius:8, cursor:'not-allowed',
                      border:`1.5px solid ${err.itemId?'var(--red)':'var(--border)'}`,
                      background:'var(--surface2)', color:'var(--text3)', fontSize:12 }}>
                      <span style={{ fontSize:14 }}>🔒</span>
                      <span>اختر المورد أولاً</span>
                    </div>
                  ) : (
                    <SearchableSelect
                      value={line.itemId}
                      onChange={val => handleChange('itemId', val)}
                      options={linkedItems.map(it => ({
                        value:    it.id,
                        label:    it.name,
                        sub:      `${it.uom || '—'}  ${it.cost ? '| تكلفة: ' + (+it.cost).toFixed(2) : ''}`.trim(),
                        icon:     '📦',
                        disabled: lines.some((l,li) => li !== idx && l.itemId === it.id),
                      }))}
                      placeholder="🔍 ابحث أو اختر صنف..."
                      error={err.itemId}
                      maxHeight={320}
                      clearable
                    />
                  )}
                  {err.itemId && !supplierId && (
                    <div style={{fontSize:10,color:'var(--red)',marginTop:2}}>{err.itemId}</div>
                  )}
                </td>

                {/* الوحدة */}
                <td style={{ padding:'6px 8px', fontSize:11, color:'var(--text3)',
                  textAlign:'center', fontWeight:600 }}>
                  {item?.uom || '—'}
                </td>

                {/* الكمية */}
                <td style={{ padding:'4px 6px' }}>
                  <input type="number" min="0.001" step="any" placeholder="0.000"
                    value={line.qty}
                    onChange={e=>handleChange('qty',e.target.value)}
                    onKeyDown={e=>{
                      if(e.key==='Tab'&&!e.shiftKey&&idx===lines.length-1){
                        e.preventDefault(); onAddRow();
                      }
                    }}
                    style={{ ...inputS, textAlign:'center', fontWeight:700,
                      border:`1.5px solid ${err.qty?'var(--red)':'var(--border)'}` }}
                  />
                  {err.qty && <div style={{fontSize:10,color:'var(--red)',marginTop:2}}>{err.qty}</div>}
                </td>

                {/* سعر الوحدة */}
                <td style={{ padding:'4px 6px' }}>
                  <input type="number" min="0" step="any" placeholder="0.00"
                    value={line.unitCost}
                    onChange={e=>handleChange('unitCost',e.target.value)}
                    style={{ ...inputS, textAlign:'left', fontFamily:"'Cairo',sans-serif",
                      border:`1.5px solid ${err.unitCost?'var(--red)':'var(--border)'}` }}
                  />
                  {err.unitCost && <div style={{fontSize:10,color:'var(--red)',marginTop:2}}>{err.unitCost}</div>}
                </td>

                {/* الإجمالي */}
                <td style={{ padding:'6px 10px', textAlign:'left',
                  fontFamily:"'Cairo',sans-serif", fontWeight:800,
                  color: lineTotal>0?'var(--green)':'var(--text3)', fontSize:13 }}>
                  {lineTotal>0 ? fmtC(lineTotal) : '—'}
                </td>

                {/* حذف */}
                <td style={{ padding:'4px 6px', textAlign:'center' }}>
                  <button onClick={()=>onDelete(idx)}
                    disabled={lines.length<=1}
                    style={{ padding:'4px 8px', borderRadius:6,
                      border:'1px solid rgba(220,38,38,0.3)',
                      background:'rgba(220,38,38,0.06)', color:'var(--red)',
                      cursor:lines.length<=1?'not-allowed':'pointer',
                      opacity:lines.length<=1?0.4:1, fontSize:13 }}>
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ borderTop:'2px solid var(--border)', background:'var(--surface2)' }}>
            <td colSpan={5} style={{ padding:'8px 10px' }}>
              <button onClick={onAddRow}
                style={{ padding:'5px 16px', borderRadius:7,
                  border:'1px solid rgba(124,58,237,0.35)',
                  background:'rgba(124,58,237,0.07)', color:'var(--accent)',
                  fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                  cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
                ＋ إضافة صنف
              </button>
            </td>
            <td style={{ padding:'8px 10px', textAlign:'left',
              fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:15,
              color:'var(--green)' }}>
              {fmtC(lines.reduce((s,l)=>{
                const q=parseFloat(l.qty)||0, c=parseFloat(l.unitCost)||0;
                return s+q*c;
              },0))}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}


export default GRNLinesTable;
