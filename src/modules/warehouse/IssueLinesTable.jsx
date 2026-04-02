/**
 * warehouse/IssueLinesTable.jsx
 * Multi-item line table for Issue Orders (Outbound).
 * Filters items by department when deptId is provided.
 */
import { useEffect, useMemo, useRef, useState } from 'react';;
import SearchableSelect from '../../components/SearchableSelect';
import { fmt, fmtC } from '../../utils/helpers';

// SearchableItemSelect is used internally
function SearchableItemSelect({ value, items, usedIds = [], onChange, error, placeholder, getItemStock }) {
  const [search, setSearch] = useState('');
  const [open,   setOpen]   = useState(false);
  const ref = useRef(null);

  const selected = items.find(i => i.id === value);

  // Close on outside click
  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items.slice(0, 50);
    return items.filter(it =>
      it.name?.toLowerCase().includes(q) ||
      it.id?.toLowerCase().includes(q)
    ).slice(0, 30);
  }, [items, search]);

  const handleSelect = (item) => {
    onChange(item.id);
    setSearch(item.name);
    setOpen(false);
  };

  const handleFocus = () => {
    if (selected) setSearch(selected.name);
    setOpen(true);
  };

  const handleChange = (e) => {
    setSearch(e.target.value);
    if (!e.target.value) onChange('');
    setOpen(true);
  };

  const iS = {
    padding:'7px 10px', borderRadius:8, width:'100%', outline:'none',
    border:`1.5px solid ${error?'var(--red)':'var(--border)'}`,
    background:'var(--surface)', color:'var(--text)',
    fontFamily:"'Cairo',sans-serif", fontSize:13,
  };

  return (
    <div ref={ref} style={{ position:'relative' }}>
      <input
        value={open ? search : (selected?.name || '')}
        onFocus={handleFocus}
        onChange={handleChange}
        placeholder={placeholder || 'ابحث أو اختر صنف...'}
        style={iS}
        autoComplete="off"
      />
      {open && (
        <div style={{
          position:'absolute', top:'100%', right:0, left:0, zIndex:200,
          background:'var(--surface)', border:'1px solid var(--border)',
          borderRadius:9, boxShadow:'0 8px 28px rgba(0,0,0,0.3)',
          maxHeight:240, overflowY:'auto', marginTop:2,
        }}>
          {filtered.length === 0 ? (
            <div style={{ padding:'12px 14px', fontSize:12, color:'var(--text3)', textAlign:'center' }}>
              لا توجد نتائج
            </div>
          ) : filtered.map(it => {
            const stock   = getItemStock?.(it.id) ?? null;
            const isUsed  = usedIds.includes(it.id) && it.id !== value;
            return (
              <div key={it.id}
                onClick={() => !isUsed && handleSelect(it)}
                style={{
                  padding:'9px 14px', cursor: isUsed?'not-allowed':'pointer',
                  borderBottom:'1px solid var(--border)',
                  opacity: isUsed ? 0.4 : 1,
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                  background: it.id===value?'var(--surface2)':'transparent',
                }}
                onMouseEnter={e=>{ if(!isUsed) e.currentTarget.style.background='var(--surface2)'; }}
                onMouseLeave={e=>{ e.currentTarget.style.background=it.id===value?'var(--surface2)':'transparent'; }}
              >
                <div>
                  <span style={{ fontWeight:700, fontSize:13 }}>{it.name}</span>
                  {isUsed && <span style={{ fontSize:10, color:'var(--text3)', marginRight:6 }}>✓ مضاف</span>}
                </div>
                <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                  <span style={{ fontSize:10, color:'var(--text3)',
                    background:'var(--surface2)', padding:'2px 6px', borderRadius:5 }}>
                    {it.uom||'وحدة'}
                  </span>
                  {stock !== null && (
                    <span style={{ fontSize:10, fontFamily:"'Cairo',sans-serif",
                      color:stock>0?'var(--green)':'var(--red)', fontWeight:700 }}>
                      {fmt(stock,2)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── IssueLines Table — multi-item صرف ──────────────────────────────

function IssueLinesTable({ lines, items, deptId = '', onChange, onDelete, onAddRow, lineErrs, getItemStock }) {
  const iS = {
    padding:'6px 8px', borderRadius:7, border:'1px solid var(--border)',
    background:'var(--surface)', color:'var(--text)',
    fontFamily:"'Cairo',sans-serif", fontSize:12, width:'100%', outline:'none',
  };

  const usedIds    = lines.map(l => l.itemId).filter(Boolean);
  // فلترة الأصناف حسب القسم المحدد
  const deptItems  = deptId
    ? items.filter(i => i.consumptionDeptId === deptId)
    : items;
  const noDeptItems = deptId && deptItems.length === 0;

  return (
    <div style={{ border:'1px solid var(--border)', borderRadius:10, overflow:'visible' }}>
      {noDeptItems && (
        <div style={{ padding:'10px 14px', background:'rgba(217,119,6,0.07)',
          borderBottom:'1px solid rgba(217,119,6,0.2)', fontSize:12,
          color:'var(--orange)', fontWeight:700, display:'flex', alignItems:'center', gap:6 }}>
          ⚠️ لا توجد أصناف مرتبطة بهذا القسم — اربطها من «دليل الأصناف»
        </div>
      )}
      <table style={{ width:'100%', borderCollapse:'collapse' }}>
        <thead>
          <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
            {['#','الصنف','الوحدة','الكمية','سعر الوحدة','الإجمالي',''].map((h,i)=>(
              <th key={i} style={{ padding:'8px 10px', textAlign:'right', fontSize:11,
                fontWeight:800, color:'var(--text2)',
                width: i===0?36 : i===1?'auto' : i===2?60 : i===3?90 : i===4?100 : i===5?110 : 40,
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, idx) => {
            const item      = items.find(i => i.id === line.itemId);
            const qty       = parseFloat(line.qty)      || 0;
            const cost      = parseFloat(line.unitCost)  || 0;
            const lineTotal = qty * cost;
            const stock     = line.itemId ? (getItemStock?.(line.itemId) ?? 0) : null;
            const err       = lineErrs?.[line._key] || {};

            const handleChange = (field, val) => {
              const updated = [...lines];
              updated[idx]  = { ...updated[idx], [field]: val };
              if (field === 'itemId') {
                const it = items.find(i => i.id === val);
                updated[idx].uom      = it?.uom    || '';
                updated[idx].unitCost = it?.cost ? String(it.cost) : updated[idx].unitCost;
              }
              onChange(updated);
            };

            return (
              <tr key={line._key} style={{
                borderBottom:'1px solid var(--border)',
                background: idx%2===0?'transparent':'var(--surface2)',
                overflow:'visible',
              }}>
                <td style={{ padding:'6px 8px', textAlign:'center', color:'var(--text3)',
                  fontSize:11, fontWeight:700 }}>{idx+1}</td>

                {/* الصنف — searchable */}
                <td style={{ padding:'4px 8px', overflow:'visible', position:'relative' }}>
                  <SearchableItemSelect
                    value={line.itemId}
                    items={deptItems}
                    usedIds={usedIds}
                    onChange={val => handleChange('itemId', val)}
                    error={err.itemId}
                    placeholder={deptId ? (deptItems.length>0 ? 'ابحث أو اختر صنف...' : 'لا توجد أصناف لهذا القسم') : 'اختر القسم أولاً'}
                    getItemStock={getItemStock}
                  />
                  {/* رصيد الخامة */}
                  {line.itemId && stock !== null && (
                    <div style={{ fontSize:10, marginTop:2, fontWeight:700,
                      color: stock > 0 ? 'var(--green)' : 'var(--red)' }}>
                      {stock<=0 ? '🚫 لا يوجد رصيد' : `رصيد: ${fmt(stock,3)} ${item?.uom||''}`}
                    </div>
                  )}
                  {err.itemId && <div style={{fontSize:10,color:'var(--red)',marginTop:2}}>{err.itemId}</div>}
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
                    onChange={e => handleChange('qty', e.target.value)}
                    onKeyDown={e=>{
                      if(e.key==='Tab'&&!e.shiftKey&&idx===lines.length-1){
                        e.preventDefault(); onAddRow();
                      }
                    }}
                    style={{ ...iS, textAlign:'center', fontWeight:700,
                      border:`1.5px solid ${err.qty?'var(--red)':'var(--border)'}` }}
                  />
                  {err.qty && <div style={{fontSize:10,color:'var(--red)',marginTop:2}}>{err.qty}</div>}
                </td>

                {/* سعر الوحدة */}
                <td style={{ padding:'4px 6px' }}>
                  <input type="number" min="0" step="any" placeholder="0.00"
                    value={line.unitCost}
                    onChange={e => handleChange('unitCost', e.target.value)}
                    style={{ ...iS, textAlign:'left', fontFamily:"'Cairo',sans-serif" }}
                  />
                </td>

                {/* الإجمالي */}
                <td style={{ padding:'6px 10px', textAlign:'left',
                  fontFamily:"'Cairo',sans-serif", fontWeight:800,
                  color: lineTotal>0?'var(--red)':'var(--text3)', fontSize:13 }}>
                  {lineTotal>0 ? fmtC(lineTotal) : '—'}
                </td>

                {/* حذف */}
                <td style={{ padding:'4px 6px', textAlign:'center' }}>
                  <button onClick={() => onDelete(idx)}
                    disabled={lines.length <= 1}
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
                  border:'1px solid rgba(37,99,235,0.35)',
                  background:'rgba(37,99,235,0.07)', color:'var(--blue)',
                  fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
                  cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
                ＋ إضافة صنف
              </button>
            </td>
            <td style={{ padding:'8px 10px', textAlign:'left',
              fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:15, color:'var(--red)' }}>
              {fmtC(lines.reduce((s,l) => {
                const q=parseFloat(l.qty)||0, c=parseFloat(l.unitCost)||0;
                return s+q*c;
              }, 0))}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ── Main OutboundTab ────────────────────────────────────────────────

export default IssueLinesTable;
