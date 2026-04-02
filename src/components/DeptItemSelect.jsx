/**
 * DeptItemSelect — حقل القسم + الصنف الموحد
 *
 * Props:
 *   departments    — قائمة الأقسام من useWarehouseStore
 *   items          — قائمة كل الأصناف
 *   deptId         — القسم المختار (controlled)
 *   itemId         — الصنف المختار (controlled)
 *   onDeptChange   — (deptId) => void
 *   onItemChange   — (itemId, item) => void
 *   deptError      — string
 *   itemError      — string
 *   deptLabel      — label override (default 'القسم')
 *   itemLabel      — label override (default 'الصنف')
 *   required       — bool
 *   layout         — 'stacked' | 'grid' (default 'stacked')
 *   showStock      — bool — show stock qty next to item
 *   getItemStock   — (itemId) => number
 */
import { useState, useMemo, useRef, useEffect } from 'react';

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">
        {label}
        {required && <span className="req"> *</span>}
      </label>
      {children}
      {error && <div className="sp-error">{error}</div>}
    </div>
  );
}

export default function DeptItemSelect({
  departments = [],
  items = [],
  deptId = '',
  itemId = '',
  onDeptChange,
  onItemChange,
  deptError,
  itemError,
  deptLabel = 'القسم',
  itemLabel  = 'الصنف',
  required   = true,
  layout     = 'stacked',
  showStock  = false,
  getItemStock,
}) {
  const [search,     setSearch]     = useState('');
  const [dropOpen,   setDropOpen]   = useState(false);
  const inputRef = useRef(null);
  const dropRef  = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const h = e => {
      if (dropRef.current && !dropRef.current.contains(e.target) &&
          inputRef.current && !inputRef.current.contains(e.target)) {
        setDropOpen(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Sync search with selected item name
  const selectedItem = items.find(i => i.id === itemId);
  useEffect(() => {
    if (itemId && selectedItem) setSearch(selectedItem.name);
    else if (!itemId) setSearch('');
  }, [itemId, selectedItem]);

  // Items filtered by dept
  const deptItems = useMemo(() => {
    if (!deptId) return [];
    return items.filter(i => i.consumptionDeptId === deptId);
  }, [items, deptId]);

  // Items filtered by search
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return deptItems;
    return deptItems.filter(i =>
      i.name.toLowerCase().includes(q) ||
      i.id.toLowerCase().includes(q)
    );
  }, [deptItems, search]);

  // ── handlers ──────────────────────────────────────────────────
  const handleDeptChange = (id) => {
    onDeptChange?.(id);
    onItemChange?.('', null);   // reset item on dept change
    setSearch('');
    setDropOpen(false);
  };

  const handleItemSelect = (item) => {
    onItemChange?.(item.id, item);
    setSearch(item.name);
    setDropOpen(false);
  };

  const handleSearchChange = (e) => {
    setSearch(e.target.value);
    onItemChange?.('', null);  // clear selected item when typing
    setDropOpen(true);
  };

  const handleClearItem = () => {
    onItemChange?.('', null);
    setSearch('');
    inputRef.current?.focus();
  };

  // ── auto-detect dept from item (if user types and selects) ────
  const handleItemFocus = () => {
    if (deptId) setDropOpen(true);
  };

  // ── styles ────────────────────────────────────────────────────
  const iS = {
    padding:'8px 12px', borderRadius:8, width:'100%', outline:'none',
    border:`1.5px solid ${itemError?'var(--red)':'var(--border)'}`,
    background:'var(--surface)', color:'var(--text)',
    fontFamily:"'Cairo',sans-serif", fontSize:13,
    boxSizing:'border-box',
  };

  const wrapStyle = layout === 'grid'
    ? { display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }
    : {};

  return (
    <div style={wrapStyle}>
      {/* ── القسم ─────────────────────────────────────────────── */}
      <Field label={deptLabel} required={required} error={deptError}>
        <select
          value={deptId}
          className={`form-select${deptError?' error':''}`}
          onChange={e => handleDeptChange(e.target.value)}>
          <option value="">-- اختر القسم --</option>
          {departments.map(d => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        {departments.length === 0 && (
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:4 }}>
            لا توجد أقسام — أضفها من «إعداد العمليات»
          </div>
        )}
      </Field>

      {/* ── الصنف ─────────────────────────────────────────────── */}
      <Field label={itemLabel} required={required} error={itemError}>
        <div style={{ position:'relative' }}>
          {/* Search input */}
          <div style={{ position:'relative' }}>
            <input
              ref={inputRef}
              value={search}
              disabled={!deptId}
              placeholder={deptId
                ? `🔍 ابحث في أصناف ${departments.find(d=>d.id===deptId)?.name||''}...`
                : 'اختر القسم أولاً'}
              onChange={handleSearchChange}
              onFocus={handleItemFocus}
              onKeyDown={e => {
                if (e.key === 'Escape') setDropOpen(false);
                if (e.key === 'Enter' && filtered.length === 1) {
                  handleItemSelect(filtered[0]);
                }
              }}
              style={{
                ...iS,
                opacity: deptId ? 1 : 0.6,
                cursor:  deptId ? 'text' : 'not-allowed',
                paddingLeft: itemId ? 30 : 12,
              }}
              autoComplete="off"
            />
            {/* selected indicator */}
            {itemId && !dropOpen && (
              <span style={{ position:'absolute', top:'50%', left:10,
                transform:'translateY(-50%)', fontSize:13 }}>✅</span>
            )}
            {/* clear button */}
            {itemId && (
              <button
                type="button"
                onClick={handleClearItem}
                style={{ position:'absolute', top:'50%', right:8,
                  transform:'translateY(-50%)', background:'none',
                  border:'none', cursor:'pointer', color:'var(--text3)',
                  fontSize:16, padding:'0 2px', lineHeight:1 }}>
                ×
              </button>
            )}
          </div>

          {/* Dropdown */}
          {dropOpen && deptId && (
            <div
              ref={dropRef}
              style={{ position:'absolute', top:'calc(100% + 2px)', right:0, left:0,
                zIndex:500, background:'var(--surface)',
                border:'1px solid var(--border)', borderRadius:9,
                boxShadow:'0 8px 24px rgba(0,0,0,0.25)',
                maxHeight:220, overflowY:'auto' }}>
              {filtered.length === 0 ? (
                <div style={{ padding:'12px 14px', fontSize:12,
                  color:'var(--text3)', textAlign:'center' }}>
                  {deptItems.length === 0
                    ? 'لا توجد أصناف مرتبطة بهذا القسم — اربطها من دليل الأصناف'
                    : 'لا توجد نتائج مطابقة'}
                </div>
              ) : filtered.map(item => {
                const stock = showStock && getItemStock ? getItemStock(item.id) : null;
                return (
                  <div key={item.id}
                    onMouseDown={() => handleItemSelect(item)}
                    style={{ padding:'9px 14px', cursor:'pointer',
                      borderBottom:'1px solid var(--border)',
                      display:'flex', justifyContent:'space-between',
                      alignItems:'center',
                      background: item.id===itemId ? 'var(--surface2)' : 'transparent' }}
                    onMouseEnter={e => e.currentTarget.style.background='var(--surface2)'}
                    onMouseLeave={e => e.currentTarget.style.background =
                      item.id===itemId ? 'var(--surface2)' : 'transparent'}>
                    <div>
                      <span style={{ fontWeight:700, fontSize:13 }}>{item.name}</span>
                    </div>
                    <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                      {stock !== null && (
                        <span style={{ fontSize:10, fontFamily:"'Cairo',sans-serif",
                          fontWeight:700,
                          color: stock > 0 ? 'var(--green)' : 'var(--red)' }}>
                          {stock > 0 ? stock.toFixed(2) : 'لا يوجد'}
                        </span>
                      )}
                      <span style={{ fontSize:11, color:'var(--text3)',
                        background:'var(--surface2)', padding:'2px 6px',
                        borderRadius:4 }}>{item.uom}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected item chip */}
        {itemId && selectedItem && !dropOpen && (
          <div style={{ marginTop:5, display:'flex', alignItems:'center',
            justifyContent:'space-between', padding:'5px 10px', borderRadius:7,
            background:'rgba(22,163,74,0.06)', border:'1px solid rgba(22,163,74,0.2)' }}>
            <span style={{ fontSize:12, fontWeight:700, color:'var(--green)' }}>
              ✅ {selectedItem.name}
              <span style={{ color:'var(--text3)', fontWeight:400,
                marginRight:6 }}> — {selectedItem.uom}</span>
            </span>
            {showStock && getItemStock && (() => {
              const s = getItemStock(itemId);
              return (
                <span style={{ fontSize:11, fontFamily:"'Cairo',sans-serif",
                  fontWeight:700, color: s>0?'var(--green)':'var(--red)' }}>
                  رصيد: {s.toFixed(2)}
                </span>
              );
            })()}
          </div>
        )}

        {/* Dept has no linked items hint */}
        {deptId && deptItems.length === 0 && !dropOpen && !itemId && (
          <div style={{ fontSize:11, color:'var(--orange)', marginTop:5,
            padding:'6px 10px', borderRadius:7,
            background:'rgba(217,119,6,0.06)', border:'1px solid rgba(217,119,6,0.2)' }}>
            ⚠️ لا توجد أصناف مرتبطة بهذا القسم — اربطها من «دليل الأصناف»
          </div>
        )}
      </Field>
    </div>
  );
}
