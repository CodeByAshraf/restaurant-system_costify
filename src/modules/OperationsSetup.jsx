/**
 * OperationsSetup — صفحة إعداد العمليات
 * أقسام الاستهلاك | تصنيف المنيو | الفروع | الموردين
 */
import { useState } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useBranchStore }     from '../stores/useBranchStore';
import { useShallow }         from 'zustand/react/shallow';
import { genId }              from '../utils/helpers';

// ── shared helpers ────────────────────────────────────────────────
function SectionCard({ icon, title, sub, children }) {
  return (
    <div style={{ background:'var(--surface)', borderRadius:14,
      border:'1px solid var(--border)', overflow:'hidden', marginBottom:20 }}>
      <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border)',
        background:'var(--surface2)', display:'flex', alignItems:'center', gap:10 }}>
        <span style={{ fontSize:22 }}>{icon}</span>
        <div>
          <div style={{ fontSize:15, fontWeight:900, color:'var(--text)' }}>{title}</div>
          {sub && <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{sub}</div>}
        </div>
      </div>
      <div style={{ padding:20 }}>{children}</div>
    </div>
  );
}

function TagList({ items, onDelete, emptyText }) {
  if (!items.length) return (
    <div style={{ fontSize:12, color:'var(--text3)', fontStyle:'italic', padding:'8px 0' }}>
      {emptyText}
    </div>
  );
  return (
    <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:12 }}>
      {items.map(item => (
        <div key={item.id||item} style={{ display:'inline-flex', alignItems:'center', gap:6,
          padding:'5px 12px', borderRadius:8,
          background:'var(--surface2)', border:'1px solid var(--border)',
          fontSize:13, fontWeight:700, color:'var(--text)' }}>
          {item.name || item}
          <button onClick={() => onDelete(item.id||item)}
            style={{ background:'none', border:'none', cursor:'pointer',
              color:'var(--text3)', fontSize:14, padding:'0 2px', lineHeight:1,
              display:'flex', alignItems:'center' }}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function AddRow({ placeholder, onAdd, accent = 'var(--accent)' }) {
  const [val, setVal] = useState('');
  const submit = () => {
    const v = val.trim();
    if (!v) return;
    onAdd(v);
    setVal('');
  };
  return (
    <div style={{ display:'flex', gap:8 }}>
      <input className="form-input" style={{ flex:1 }}
        placeholder={placeholder} value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && submit()} />
      <button onClick={submit} disabled={!val.trim()}
        style={{ padding:'8px 18px', borderRadius:8, border:'none',
          background: val.trim() ? accent : 'var(--surface2)',
          color: val.trim() ? '#fff' : 'var(--text3)',
          fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
          cursor: val.trim() ? 'pointer' : 'not-allowed', whiteSpace:'nowrap' }}>
        ＋ إضافة
      </button>
    </div>
  );
}

// ── Branch mini-form ──────────────────────────────────────────────
function BranchesSection({ branches, setBranches }) {
  const [form, setForm] = useState({ name:'', region:'' });
  const [err,  setErr]  = useState('');

  const handleAdd = () => {
    const name = form.name.trim();
    if (!name) { setErr('اسم الفرع مطلوب'); return; }
    if (branches.some(b => b.name === name)) { setErr('هذا الاسم موجود بالفعل'); return; }
    const newBranch = {
      id:     'BR-' + Date.now(),
      name,
      region: form.region.trim() || '',
      active: true,
    };
    setBranches(prev => [...prev, newBranch]);
    setForm({ name:'', region:'' });
    setErr('');
  };

  const handleDelete = (id) => {
    setBranches(prev => prev.filter(b => b.id !== id));
  };

  return (
    <SectionCard icon="🏪" title="الفروع" sub="// تُستخدم في المبيعات والصرف والتحويلات">
      {/* List */}
      {branches.length === 0 ? (
        <div style={{ fontSize:12, color:'var(--text3)', fontStyle:'italic', marginBottom:12 }}>
          لا توجد فروع — أضف أول فرع
        </div>
      ) : (
        <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:16 }}>
          {branches.map(b => (
            <div key={b.id} style={{ display:'inline-flex', alignItems:'center', gap:6,
              padding:'6px 14px', borderRadius:9,
              background:'rgba(37,99,235,0.07)', border:'1px solid rgba(37,99,235,0.2)',
              fontSize:13, fontWeight:700, color:'var(--blue)' }}>
              🏪 {b.name}
              {b.region && <span style={{ fontSize:11, color:'var(--text3)', fontWeight:400 }}>— {b.region}</span>}
              <button onClick={() => handleDelete(b.id)}
                style={{ background:'none', border:'none', cursor:'pointer',
                  color:'var(--text3)', fontSize:14, padding:'0 2px' }}>×</button>
            </div>
          ))}
        </div>
      )}
      {/* Add form */}
      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr auto', gap:8 }}>
        <div>
          <input className="form-input" placeholder="اسم الفرع *"
            value={form.name}
            onChange={e => { setForm(f=>({...f, name:e.target.value})); setErr(''); }}
            onKeyDown={e => e.key==='Enter' && handleAdd()} />
          {err && <div style={{ fontSize:11, color:'var(--red)', marginTop:3 }}>{err}</div>}
        </div>
        <input className="form-input" placeholder="المنطقة (اختياري)"
          value={form.region}
          onChange={e => setForm(f=>({...f, region:e.target.value}))}
          onKeyDown={e => e.key==='Enter' && handleAdd()} />
        <button onClick={handleAdd} disabled={!form.name.trim()}
          style={{ padding:'8px 18px', borderRadius:8, border:'none',
            background: form.name.trim() ? 'linear-gradient(135deg,#2563eb,#1d4ed8)' : 'var(--surface2)',
            color: form.name.trim() ? '#fff' : 'var(--text3)',
            fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
            cursor: form.name.trim() ? 'pointer' : 'not-allowed', whiteSpace:'nowrap' }}>
          ＋ إضافة فرع
        </button>
      </div>
    </SectionCard>
  );
}

// ── Supplier mini-form ────────────────────────────────────────────
function SuppliersSection({ suppliers, setSuppliers }) {
  const [form, setForm] = useState({ name:'', phone:'', contact:'' });
  const [err,  setErr]  = useState('');

  const handleAdd = () => {
    const name = form.name.trim();
    if (!name) { setErr('اسم المورد مطلوب'); return; }
    if (suppliers.some(s => s.name === name)) { setErr('هذا المورد موجود بالفعل'); return; }
    const newSup = {
      id:          genId(suppliers, 'SUP'),
      name,
      phone:       form.phone.trim(),
      contact:     form.contact.trim(),
      category:    'متنوع',
      email:       '',
      address:     '',
      linkedItems: [],
    };
    setSuppliers(prev => [...prev, newSup]);
    setForm({ name:'', phone:'', contact:'' });
    setErr('');
  };

  const handleDelete = (id) => {
    setSuppliers(prev => prev.filter(s => s.id !== id));
  };

  return (
    <SectionCard icon="🏭" title="الموردون" sub="// يُستخدم في فواتير الاستلام وربط الأصناف">
      {/* List */}
      {suppliers.length === 0 ? (
        <div style={{ fontSize:12, color:'var(--text3)', fontStyle:'italic', marginBottom:12 }}>
          لا يوجد موردون — أضف أول مورد
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:16 }}>
          {suppliers.map(s => (
            <div key={s.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between',
              padding:'8px 14px', borderRadius:9,
              background:'rgba(22,163,74,0.05)', border:'1px solid rgba(22,163,74,0.15)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ width:8, height:8, borderRadius:'50%',
                  background:'var(--green)', display:'inline-block', flexShrink:0 }} />
                <span style={{ fontWeight:700, fontSize:13 }}>{s.name}</span>
                {s.phone && <span style={{ fontSize:11, color:'var(--text3)',
                  fontFamily:"'Cairo',sans-serif" }}>{s.phone}</span>}
                {s.contact && <span style={{ fontSize:11, color:'var(--text3)' }}>| {s.contact}</span>}
              </div>
              <button onClick={() => handleDelete(s.id)}
                style={{ background:'none', border:'none', cursor:'pointer',
                  color:'var(--text3)', fontSize:16, padding:'0 4px' }}>×</button>
            </div>
          ))}
        </div>
      )}
      {/* Add form */}
      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr auto', gap:8 }}>
        <div>
          <input className="form-input" placeholder="اسم المورد *"
            value={form.name}
            onChange={e => { setForm(f=>({...f, name:e.target.value})); setErr(''); }}
            onKeyDown={e => e.key==='Enter' && handleAdd()} />
          {err && <div style={{ fontSize:11, color:'var(--red)', marginTop:3 }}>{err}</div>}
        </div>
        <input className="form-input" placeholder="رقم الهاتف"
          value={form.phone}
          onChange={e => setForm(f=>({...f, phone:e.target.value}))} />
        <input className="form-input" placeholder="المسؤول"
          value={form.contact}
          onChange={e => setForm(f=>({...f, contact:e.target.value}))}
          onKeyDown={e => e.key==='Enter' && handleAdd()} />
        <button onClick={handleAdd} disabled={!form.name.trim()}
          style={{ padding:'8px 18px', borderRadius:8, border:'none',
            background: form.name.trim() ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'var(--surface2)',
            color: form.name.trim() ? '#fff' : 'var(--text3)',
            fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
            cursor: form.name.trim() ? 'pointer' : 'not-allowed', whiteSpace:'nowrap' }}>
          ＋ إضافة مورد
        </button>
      </div>
    </SectionCard>
  );
}

// ══════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════
function OperationsSetup({ suppliers, setSuppliers }) {
  // ── Consumption depts (warehouse store) ──────────────────────
  const { departments } = useWarehouseStore(
    useShallow(s => ({ departments: s.departments || [] }))
  );
  const addDepartment    = useWarehouseStore(s => s.addDepartment);
  const removeDepartment = useWarehouseStore(s => s.removeDepartment);

  // ── Sales depts / menu categories (catalog store) ────────────
  const { salesDepartments } = useCatalogStore(
    useShallow(s => ({ salesDepartments: s.salesDepartments || [] }))
  );
  const addSalesDept    = useCatalogStore(s => s.addSalesDept);
  const removeSalesDept = useCatalogStore(s => s.removeSalesDept);

  // ── Branches ─────────────────────────────────────────────────
  const { branches } = useBranchStore(
    useShallow(s => ({ branches: s.branches || [] }))
  );
  const setBranches = useBranchStore(s => s.setBranches);

  // ── handlers ─────────────────────────────────────────────────
  const handleAddConsumptionDept = (name) => {
    if (departments.some(d => d.name === name)) return;
    addDepartment({ id: 'DEPT-' + Date.now(), name });
  };

  const handleAddSalesDept = (name) => {
    if (salesDepartments.some(d => d.name === name)) return;
    addSalesDept({ id: 'SDEPT-' + Date.now(), name });
  };

  return (
    <div style={{ maxWidth: 860, margin:'0 auto' }}>
      <div className="page-header">
        <div>
          <div className="page-title">إعداد العمليات</div>
          <div className="page-sub">// البيانات الأساسية التي تُبنى عليها باقي الشاشات</div>
        </div>
      </div>

      {/* ── 1. أقسام الاستهلاك ─────────────────────────────────── */}
      <SectionCard
        icon="🏪"
        title="أقسام الاستهلاك"
        sub="// مصدر الصرف من المخزن — تظهر في: إضافة صنف → مصدر الاستهلاك | أوامر الصرف">
        <TagList
          items={departments}
          onDelete={id => removeDepartment(id)}
          emptyText="لا توجد أقسام — أضف أول قسم (مثال: مطبخ ساخن، بار، تجهيز)"
        />
        <AddRow
          placeholder="مثال: مطبخ ساخن، بار، تجهيز، بسطة..."
          onAdd={handleAddConsumptionDept}
          accent="linear-gradient(135deg,var(--accent),#6d28d9)"
        />
        {departments.length > 0 && (
          <div style={{ marginTop:10, padding:'8px 12px', borderRadius:8,
            background:'rgba(124,58,237,0.06)', border:'1px solid rgba(124,58,237,0.15)',
            fontSize:11, color:'var(--text3)' }}>
            ✅ {departments.length} قسم — تظهر تلقائياً في دروب داون «مصدر الاستهلاك» عند إضافة صنف
          </div>
        )}
      </SectionCard>

      {/* ── 2. تصنيف المنيو ────────────────────────────────────── */}
      <SectionCard
        icon="📋"
        title="تصنيف المنيو (أقسام البيع)"
        sub="// تظهر في: الوصفات → قسم البيع | فلتر المبيعات">
        <TagList
          items={salesDepartments}
          onDelete={id => removeSalesDept(id)}
          emptyText="لا توجد تصنيفات — أضف أول تصنيف (مثال: بار، شيشة، ديزرت)"
        />
        <AddRow
          placeholder="مثال: بار، شيشة، شرقي، ديزرت، مشويات..."
          onAdd={handleAddSalesDept}
          accent="linear-gradient(135deg,#ea580c,#c2410c)"
        />
        {salesDepartments.length > 0 && (
          <div style={{ marginTop:10, padding:'8px 12px', borderRadius:8,
            background:'rgba(234,88,12,0.06)', border:'1px solid rgba(234,88,12,0.15)',
            fontSize:11, color:'var(--text3)' }}>
            ✅ {salesDepartments.length} تصنيف — تظهر تلقائياً في دروب داون «قسم البيع» عند إنشاء وصفة
          </div>
        )}
      </SectionCard>

      {/* ── 3. الفروع ─────────────────────────────────────────── */}
      <BranchesSection branches={branches} setBranches={setBranches} />

      {/* ── 4. الموردون ───────────────────────────────────────── */}
      <SuppliersSection suppliers={suppliers} setSuppliers={setSuppliers} />
    </div>
  );
}

export default withErrorBoundary(OperationsSetup, 'OperationsSetup');
