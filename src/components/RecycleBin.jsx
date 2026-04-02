// src/components/RecycleBin.jsx
// ══════════════════════════════════════════════════════════════════════════
//  Recycle Bin — Costify POS
//  عرض كل الكيانات المحذوفة soft وإمكانية استعادتها
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo } from 'react';
import { useModal } from './GlobalModal';
import { useCatalogStore }   from '../stores/useCatalogStore';
import { useHRStore }        from '../stores/useHRStore';
import { useFinanceStore }   from '../stores/useFinanceStore';
import { deletedOnly }       from '../utils/softDelete';

const TYPE_CONFIG = {
  items:     { label:'أصناف',    icon:'📦', color:'var(--blue)'   },
  recipes:   { label:'وصفات',    icon:'🍽️', color:'var(--orange)' },
  suppliers: { label:'موردون',   icon:'🏭', color:'var(--purple)' },
  employees: { label:'موظفون',   icon:'👤', color:'var(--green)'  },
  loans:     { label:'سلف',      icon:'💸', color:'var(--red)'    },
  expenses:  { label:'مصروفات',  icon:'📊', color:'var(--orange)' },
};

export default function RecycleBin({ currentUser, onClose }) {
  const [activeType, setActiveType] = useState('all');
  const [search,     setSearch]     = useState('');

  // ── قراءة البيانات المحذوفة من كل الـ stores ─────────────────────────
  const { items, recipes, suppliers,
          restoreItem, restoreRecipe, restoreSupplier } = useCatalogStore(s => ({
    items:           s.items,
    recipes:         s.recipes,
    suppliers:       s.suppliers,
    restoreItem:     s.restoreItem,
    restoreRecipe:   s.restoreRecipe,
    restoreSupplier: s.restoreSupplier,
  }));

  const { employees, loans,
          restoreEmployee, restoreLoan } = useHRStore(s => ({
    employees:       s.employees,
    loans:           s.loans,
    restoreEmployee: s.restoreEmployee,
    restoreLoan:     s.restoreLoan,
  }));

  const { expenses, restoreExpense } = useFinanceStore(s => ({
    expenses:       s.expenses,
    restoreExpense: s.restoreExpense,
  }));
  const modal = useModal();

  // ── بناء قائمة موحدة لكل المحذوفات ──────────────────────────────────
  const allDeleted = useMemo(() => {
    const merged = [
      ...deletedOnly(items).map(e     => ({ ...e, _type:'items' })),
      ...deletedOnly(recipes).map(e   => ({ ...e, _type:'recipes' })),
      ...deletedOnly(suppliers).map(e => ({ ...e, _type:'suppliers' })),
      ...deletedOnly(employees).map(e => ({ ...e, _type:'employees' })),
      ...deletedOnly(loans).map(e     => ({ ...e, _type:'loans' })),
      ...deletedOnly(expenses).map(e  => ({ ...e, _type:'expenses' })),
    ];
    // ترتيب من الأحدث للأقدم
    return merged.sort((a,b) => (b.deletedAt||'').localeCompare(a.deletedAt||''));
  }, [items, recipes, suppliers, employees, loans, expenses]);

  // ── فلترة ────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let res = allDeleted;
    if (activeType !== 'all') res = res.filter(e => e._type === activeType);
    if (search) {
      const q = search.toLowerCase();
      res = res.filter(e =>
        (e.name||'').toLowerCase().includes(q) ||
        (e.description||'').toLowerCase().includes(q) ||
        (e.id||'').toLowerCase().includes(q)
      );
    }
    return res;
  }, [allDeleted, activeType, search]);

  // ── استعادة كيان ─────────────────────────────────────────────────────
  const handleRestore = (entity) => {
    const restoreFns = {
      items:     () => restoreItem(entity.id, currentUser),
      recipes:   () => restoreRecipe(entity.id, currentUser),
      suppliers: () => restoreSupplier(entity.id, currentUser),
      employees: () => restoreEmployee(entity.id, currentUser),
      loans:     () => restoreLoan(entity.id, currentUser),
      expenses:  () => restoreExpense(entity.id, currentUser),
    };
    modal.confirm({
      title: 'استعادة العنصر',
      message: `استعادة "${entity.name || entity.description || entity.id}"؟`,
      confirmLabel: 'استعادة',
      onConfirm: () => restoreFns[entity._type]?.(),
    });
  };

  const cfg = t => TYPE_CONFIG[t] || { label:t, icon:'📄', color:'var(--text2)' };

  // ── count per type ────────────────────────────────────────────────────
  const counts = useMemo(() => {
    const c = { all: allDeleted.length };
    allDeleted.forEach(e => { c[e._type] = (c[e._type]||0) + 1; });
    return c;
  }, [allDeleted]);

  return (
    <div style={{
      position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
      zIndex:9990, display:'flex', alignItems:'center', justifyContent:'center',
      padding:20,
    }} onClick={e => e.target===e.currentTarget && onClose?.()}>

      <div style={{
        width:'100%', maxWidth:780, maxHeight:'85vh',
        background:'var(--surface)', border:'1px solid var(--border)',
        borderRadius:16, overflow:'hidden', display:'flex', flexDirection:'column',
        direction:'rtl', fontFamily:"'Cairo',sans-serif",
      }}>

        {/* Header */}
        <div style={{
          display:'flex', justifyContent:'space-between', alignItems:'center',
          padding:'14px 20px', background:'var(--surface2)',
          borderBottom:'1px solid var(--border)', flexShrink:0,
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <span style={{ fontSize:20 }}>🗑️</span>
            <div>
              <div style={{ fontSize:15, fontWeight:900, color:'var(--text)' }}>سلة المحذوفات</div>
              <div style={{ fontSize:11, color:'var(--text3)' }}>{allDeleted.length} كيان محذوف — قابل للاستعادة</div>
            </div>
          </div>
          <button onClick={onClose} style={{
            background:'none', border:'none', cursor:'pointer',
            color:'var(--text3)', fontSize:20, lineHeight:1,
          }}>✕</button>
        </div>

        {/* Filters Row */}
        <div style={{ padding:'10px 20px', borderBottom:'1px solid var(--border)', flexShrink:0 }}>
          <div style={{ display:'flex', gap:8, marginBottom:8, flexWrap:'wrap' }}>
            {/* Type filters */}
            {[['all','الكل'], ...Object.entries(TYPE_CONFIG).map(([k,v]) => [k, v.label])].map(([type, label]) => (
              <button key={type} onClick={() => setActiveType(type)} style={{
                padding:'4px 12px', borderRadius:20, fontSize:11, fontWeight:700,
                cursor:'pointer', fontFamily:"'Cairo',sans-serif",
                background:  activeType===type ? 'var(--accent)' : 'var(--surface2)',
                border:      `1px solid ${activeType===type ? 'var(--accent)' : 'var(--border)'}`,
                color:       activeType===type ? '#fff' : 'var(--text2)',
              }}>
                {label}
                {counts[type] > 0 && (
                  <span style={{
                    marginRight:5, background:'rgba(255,255,255,0.3)',
                    padding:'0 5px', borderRadius:10, fontSize:10,
                  }}>{counts[type]||0}</span>
                )}
              </button>
            ))}
          </div>
          <input
            placeholder="🔍 بحث بالاسم أو الـ ID..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{
              width:'100%', padding:'7px 12px', borderRadius:8,
              border:'1px solid var(--border)', background:'var(--surface2)',
              color:'var(--text)', fontSize:12, fontFamily:"'Cairo',sans-serif",
              outline:'none', direction:'rtl',
            }}
          />
        </div>

        {/* List */}
        <div style={{ overflowY:'auto', flex:1, padding:'10px 20px' }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
              <div style={{ fontSize:48, marginBottom:12 }}>✅</div>
              <div style={{ fontSize:14, fontWeight:700, color:'var(--text2)' }}>لا توجد عناصر محذوفة</div>
              <div style={{ fontSize:12, marginTop:4 }}>
                {search || activeType !== 'all' ? 'جرّب تغيير الفلتر' : 'كل البيانات الحساسة سليمة'}
              </div>
            </div>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {filtered.map(entity => {
                const c   = cfg(entity._type);
                const name = entity.name || entity.description || entity.id;
                const deletedDate = entity.deletedAt
                  ? new Date(entity.deletedAt).toLocaleDateString('ar-EG', { year:'numeric', month:'short', day:'numeric' })
                  : '—';
                const deletedTime = entity.deletedAt
                  ? new Date(entity.deletedAt).toLocaleTimeString('ar-EG', { hour:'2-digit', minute:'2-digit' })
                  : '';

                return (
                  <div key={entity.id + entity._type} style={{
                    display:'flex', alignItems:'center', gap:12,
                    padding:'12px 14px',
                    background:'var(--surface)',
                    border:'1px solid var(--border)',
                    borderRadius:10,
                  }}>
                    {/* Icon */}
                    <div style={{
                      width:38, height:38, borderRadius:10, flexShrink:0,
                      background:`${c.color}15`,
                      display:'flex', alignItems:'center', justifyContent:'center', fontSize:18,
                    }}>
                      {c.icon}
                    </div>

                    {/* Info */}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                        <span style={{ fontSize:13, fontWeight:800, color:'var(--text)' }}>
                          {name}
                        </span>
                        <span style={{
                          padding:'1px 7px', borderRadius:10, fontSize:10, fontWeight:700,
                          background:`${c.color}15`, color:c.color,
                        }}>
                          {c.label}
                        </span>
                      </div>
                      <div style={{ fontSize:11, color:'var(--text3)', marginTop:2, display:'flex', gap:12 }}>
                        <span>🆔 {entity.id}</span>
                        <span>🗑️ {deletedDate} {deletedTime}</span>
                        {entity.deletedBy && <span>👤 {entity.deletedBy}</span>}
                        {entity.deleteNote && <span>📝 {entity.deleteNote}</span>}
                        {entity.amount && <span>💰 {(+entity.amount).toLocaleString('ar-EG')} ج.م</span>}
                      </div>
                    </div>

                    {/* Restore Button */}
                    <button
                      onClick={() => handleRestore(entity)}
                      style={{
                        padding:'7px 16px', borderRadius:8, border:'1px solid var(--green)',
                        background:'rgba(31,212,160,0.08)', color:'var(--green)',
                        fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:800,
                        cursor:'pointer', flexShrink:0, whiteSpace:'nowrap',
                      }}
                    >
                      ↩️ استعادة
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding:'10px 20px', borderTop:'1px solid var(--border)',
          fontSize:11, color:'var(--text3)', flexShrink:0,
          display:'flex', justifyContent:'space-between', alignItems:'center',
        }}>
          <span>البيانات محفوظة — يمكن استعادتها في أي وقت</span>
          <span>{filtered.length} نتيجة</span>
        </div>
      </div>
    </div>
  );
}
