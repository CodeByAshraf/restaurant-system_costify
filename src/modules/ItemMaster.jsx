import { useState, useEffect } from 'react';
import { useModal } from '../components/GlobalModal';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useShallow }         from 'zustand/react/shallow';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC, genId } from '../utils/helpers';
import { UOM_OPTIONS } from '../data/initialData';
import PrintPdfBtn from '../components/PrintPdfBtn';
import CatBadge from '../components/CatBadge';
import SlidePanel          from '../components/SlidePanel';
import SearchableSelect    from '../components/SearchableSelect';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';

function Field({ label, required, error, span, children }) {
  return (
    <div className="sp-form-group" style={span ? { gridColumn:`span ${span}` } : {}}>
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

function SupplierDropdown({ value, onChange, suppliers }) {
  const [open,  setOpen]  = useState(false);
  const [query, setQuery] = useState(value || '');
  useEffect(() => { setQuery(value || ''); }, [value]);
  const filtered = suppliers.filter(s =>
    s.name.includes(query) || s.id.toLowerCase().includes(query.toLowerCase())
  );
  const select = (name) => { onChange(name); setQuery(name); setOpen(false); };
  return (
    <div style={{ position:'relative' }}>
      <div style={{ position:'relative' }}>
        <input className="form-input" value={query} placeholder="اختر أو ابحث..."
          onChange={e => { setQuery(e.target.value); onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)} autoComplete="off" />
        {query && <button type="button" onClick={() => { onChange(''); setQuery(''); }}
          style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text3)', fontSize:14 }}>✕</button>}
      </div>
      {open && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', right:0, left:0, zIndex:9999,
          background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:10,
          boxShadow:'0 8px 24px rgba(0,0,0,0.3)', maxHeight:200, overflowY:'auto' }}>
          {filtered.length === 0
            ? <div style={{ padding:'12px 14px', fontSize:12, color:'var(--text3)', textAlign:'center' }}>لا يوجد موردون</div>
            : filtered.map(s => (
              <div key={s.id} onMouseDown={() => select(s.name)}
                style={{ padding:'9px 14px', cursor:'pointer', display:'flex', justifyContent:'space-between', borderBottom:'1px solid var(--border)' }}
                onMouseEnter={e => e.currentTarget.style.background='var(--surface3)'}
                onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                <span style={{ fontSize:13, fontWeight:700 }}>{s.name}</span>
                <span style={{ fontSize:10, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>{s.id}</span>
              </div>
            ))
          }
          <div onMouseDown={() => select('')}
            style={{ padding:'8px 14px', cursor:'pointer', fontSize:12, color:'var(--text3)', borderTop:'1px solid var(--border)', textAlign:'center' }}
            onMouseEnter={e => e.currentTarget.style.background='var(--surface3)'}
            onMouseLeave={e => e.currentTarget.style.background='transparent'}>
            — بدون مورد —
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
function ItemMaster({ items, setItems, onPrint, suppliers = [], setSuppliers, addLog, currentUser,
  branches = [], branchFilter = 'ALL',
  itemCategories = [], setItemCategories = () => {},
  recipes = [], purchases = [], transfers = [] }) {
  const { softDeleteItem } = useCatalogStore(
    s => ({ softDeleteItem: s.softDeleteItem })
  );
  const modal = useModal();

  // أقسام الصرف من مخزن المستودع (shared مع أمر الصرف)
  const { departments } = useWarehouseStore(
    useShallow(s => ({ departments: s.departments }))
  );
  const addDepartment = useWarehouseStore(s => s.addDepartment);

  const [deptModal,   setDeptModal]   = useState(false);
  const [quickAddSup,  setQuickAddSup]  = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [deptSearch,  setDeptSearch]  = useState('');

  const makeEmpty = (list) => ({ id: genId(list, 'RM'), name:'', category: itemCategories[0]||'لحوم', uom:'كجم', cost:'', supplier:'', consumptionDeptId:'', consumptionDeptName:'' });

  const [panelOpen,   setPanelOpen]   = useState(false);
  const [catsPanel,   setCatsPanel]   = useState(false); // إدارة الأقسام
  const [quickAddCat, setQuickAddCat] = useState(false); // إضافة قسم سريعة
  const [editId,      setEditId]      = useState(null);
  const [form,        setForm]        = useState(() => makeEmpty([]));
  const [errors,      setErrors]      = useState({});
  const [search,      setSearch]      = useState('');
  const [catFilter,   setCatFilter]   = useState('الكل');
  // إدارة الأقسام
  const [newCatInput, setNewCatInput] = useState('');
  const [catErr,      setCatErr]      = useState('');

  const openAdd  = () => { setForm(makeEmpty(items)); setEditId(null); setErrors({}); setPanelOpen(true); };
  const openEdit = (item) => { setForm({...item, cost:String(item.cost)}); setEditId(item.id); setErrors({}); setPanelOpen(true); };
  const closePanel = () => { setPanelOpen(false); setEditId(null); };

  const validate = () => {
    const e = {};
    if (!form.name.trim())           e.name = 'الاسم مطلوب';
    if (!form.cost || +form.cost < 0) e.cost = 'أدخل تكلفة صحيحة';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleAddDept = () => {
    const name = newDeptName.trim();
    if (!name) return;
    const newDept = { id: 'DEPT-' + Date.now(), name };
    addDepartment(newDept);
    setForm(f => ({ ...f, consumptionDeptId: newDept.id, consumptionDeptName: name }));
    setNewDeptName('');
    setDeptSearch('');
    setDeptModal(false);
  };

  const handleSave = () => {
    if (!validate()) return;
    // Resolve dept name from store (in case store updated)
    const deptEntry = (departments||[]).find(d=>d.id===form.consumptionDeptId);
    if (deptEntry) setForm(f=>({...f, consumptionDeptName:deptEntry.name}));

    if (editId) {
      setItems(items.map(i => i.id === editId ? {...form, cost:+form.cost} : i));
      addLog?.({ userName:currentUser, action:'update', module:'items', recordId:editId, description:`تعديل صنف: ${form.name}` });
    } else {
      const newItem = {...form, cost:+form.cost};
      setItems(prev => [...prev, newItem]);
      addLog?.({ userName:currentUser, action:'create', module:'items', recordId:newItem.id, description:`إضافة صنف: ${newItem.name}` });
    }
    closePanel();
  };

  const handleDelete = (item) => {
    // ── التحقق من الاستخدام قبل الحذف ──────────────────────
    const usedInRecipes = recipes.filter(r =>
      r.ingredients?.some(ing => ing.itemId === item.id)
    );
    if (usedInRecipes.length > 0) {
      modal.error(`مستخدم في ${usedInRecipes.length} وصفة: ${usedInRecipes.map(r => r.name).slice(0,5).join('، ')}`, { title:`لا يمكن حذف "${item.name}"` });
      return;
    }
    const inPurchases = purchases?.some(p => p.itemId === item.id);
    if (inPurchases) {
      modal.error('يوجد مشتريات مرتبطة به', { title:`لا يمكن حذف "${item.name}"` });
      return;
    }
    const inTransfers = transfers?.some(t => t.itemId === item.id);
    if (inTransfers) {
      modal.error('يوجد تحويلات مرتبطة به', { title:`لا يمكن حذف "${item.name}"` });
      return;
    }
    modal.confirmDelete({ itemName: item.name, message:'سيتم إخفاؤه مع إمكانية الاستعادة لاحقاً.', onConfirm: () => doDeleteItem(item) }); return;
    // ── Soft Delete — الصنف يُخفى ولا يُمسح ──────────────────
    softDeleteItem(item.id, currentUser, 'حذف يدوي من شاشة الأصناف');
    addLog?.({ userName:currentUser, action:'delete', module:'items', recordId:item.id, description:`حذف (soft) صنف: ${item.name}` });
  };

  // ── إدارة الأقسام ──────────────────────────────────────────
  const handleAddCat = () => {
    const name = newCatInput.trim();
    if (!name)                        { setCatErr('أدخل اسم القسم'); return; }
    if (itemCategories.includes(name)){ setCatErr('هذا القسم موجود بالفعل'); return; }
    setItemCategories(prev => [...prev, name]);
    setNewCatInput('');
    setCatErr('');
  };

  const handleDeleteCat = (cat) => {
    const inUse = items.some(i => i.category === cat);
    if (inUse) { modal.error('يوجد أصناف مرتبطة بهذا القسم', { title:`لا يمكن حذف "${cat}"` }); return; }
    setItemCategories(itemCategories.filter(c => c !== cat));
    if (catFilter === cat) setCatFilter('الكل');
  };

  const handleRenameCat = (oldName, newName) => {
    if (!newName.trim() || newName === oldName) return;
    if (itemCategories.includes(newName)) { modal.warning('هذا الاسم موجود بالفعل', { title:'تكرار' }); return; }
    setItemCategories(itemCategories.map(c => c === oldName ? newName : c));
    // تحديث كل الأصناف
    setItems(items.map(i => i.category === oldName ? {...i, category:newName} : i));
  };

  const allCats = ['الكل', ...itemCategories];
  const filtered = items.filter(i => {
    const matchSearch = !search ||
      i.name.includes(search) ||
      i.id.toLowerCase().includes(search.toLowerCase()) ||
      i.category.includes(search) ||
      (i.supplier||'').includes(search);
    const matchCat = catFilter === 'الكل' || i.category === catFilter;
    return matchSearch && matchCat;
  });

  // إحصاء عدد الأصناف لكل قسم
  const catCounts = itemCategories.reduce((acc, c) => {
    acc[c] = items.filter(i => i.category === c).length;
    return acc;
  }, {});

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">دليل الأصناف</div>
          <div className="page-sub">// ترميز وإدارة المواد الخام</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button onClick={() => setCatsPanel(true)}
            style={{ padding:'8px 16px', borderRadius:8, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text2)', fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:13, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
            🗂️ إدارة الأقسام
            <span style={{ background:'var(--accent)', color:'#000', borderRadius:10, padding:'1px 7px', fontSize:11, fontWeight:900 }}>
              {itemCategories.length}
            </span>
          </button>
          <PrintPdfBtn title="دليل الأصناف والمواد الخام" reportType="items"
            calc={{reportRows:[],recipeCosts:{}}}
            items={filtered} recipes={[]} purchases={[]} sales={[]}
            waste={[]} transfers={[]} balances={{}} branches={branches}
            suppliers={suppliers} branchFilter={branchFilter} />
        </div>
      </div>

      {/* ── KPI + أزرار الأقسام ── */}
      <div style={{ display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center' }}>
        {/* زر الكل */}
        <button onClick={() => setCatFilter('الكل')}
          style={{ padding:'6px 14px', borderRadius:20, border:'none', cursor:'pointer', fontFamily:'Cairo,sans-serif', fontSize:12, fontWeight:800,
            background: catFilter==='الكل' ? 'var(--accent)' : 'var(--surface2)',
            color: catFilter==='الكل' ? '#000' : 'var(--text2)' }}>
          الكل ({items.length})
        </button>
        {itemCategories.map(cat => {
          const active = catFilter === cat;
          const count  = catCounts[cat] || 0;
          return (
            <button key={cat} onClick={() => setCatFilter(cat)}
              style={{ padding:'6px 14px', borderRadius:20, border:'none', cursor:'pointer', fontFamily:'Cairo,sans-serif', fontSize:12, fontWeight:800, transition:'all 0.15s',
                background: active ? 'var(--accent)' : 'var(--surface2)',
                color: active ? '#000' : 'var(--text2)',
                outline: active ? '2px solid var(--accent)' : 'none', outlineOffset:2 }}>
              {cat} ({count})
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search">
              <span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالاسم أو الكود أو المورد..." value={search}
                onChange={e => setSearch(e.target.value)} />
            </div>
            {search && <button className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>✕ مسح</button>}
          </div>
          <div className="list-toolbar-left">
            <span style={{ fontSize:12, color:'var(--text3)' }}>{filtered.length} صنف</span>
            <button className="btn-add" onClick={openAdd}>+ إضافة صنف</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:750}}>
            <thead>
              <tr><th>الكود</th><th>الاسم</th><th>القسم</th><th>مصدر الاستهلاك</th><th>الوحدة</th><th>التكلفة المعيارية</th><th>المورد</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={8}><div className="empty-state">
                  <div className="empty-state-icon">📦</div>
                  <div className="empty-state-title">{search || catFilter !== 'الكل' ? 'لا توجد نتائج' : 'لا توجد أصناف'}</div>
                  {!search && catFilter === 'الكل' && <div className="empty-state-sub">اضغط "+ إضافة صنف" للبدء</div>}
                </div></td></tr>
              )}
              {filtered.map(item => (
                <tr key={item.id}>
                  <td><span className="td-code">{item.id}</span></td>
                  <td className="td-main">{item.name}</td>
                  <td><CatBadge cat={item.category} /></td>
                  <td>
                    {item.consumptionDeptName ? (
                      <span style={{ display:'inline-flex', alignItems:'center', gap:4,
                        padding:'2px 8px', borderRadius:5, fontSize:11, fontWeight:700,
                        background:'rgba(124,58,237,0.08)', color:'var(--accent)',
                        border:'1px solid rgba(124,58,237,0.18)', whiteSpace:'nowrap' }}>
                        🏪 {item.consumptionDeptName}
                      </span>
                    ) : (
                      <span style={{ color:'var(--text3)', fontSize:12 }}>—</span>
                    )}
                  </td>
                  <td className="td-mono">{item.uom}</td>
                  <td className="td-mono" style={{ color:'var(--accent)', fontWeight:700 }}>{fmtC(item.cost)}</td>
                  <td style={{ fontSize:13 }}>
                    {item.supplier
                      ? <span style={{ display:'flex', alignItems:'center', gap:5 }}>
                          <span style={{ width:6, height:6, borderRadius:'50%', background:'var(--green)', display:'inline-block' }}/>
                          {item.supplier}
                        </span>
                      : <span style={{ color:'var(--text3)', fontSize:12 }}>—</span>}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => openEdit(item)}>تعديل</button>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(item)}>حذف</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══ SlidePanel — إضافة/تعديل صنف ══ */}
      <SlidePanel open={panelOpen} onClose={closePanel}
        title={editId ? 'تعديل صنف' : 'إضافة صنف جديد'}
        subtitle="// دليل المواد الخام" icon="📦" width={460}>

        <div className="sp-section-title">بيانات الصنف</div>

        <Field label="كود الصنف">
          <input className="form-input" value={form.id} readOnly
            style={{ background:'var(--surface3)', color:'var(--accent)', fontFamily:'Cairo,sans-serif', fontWeight:700, cursor:'default' }} />
        </Field>

        <Field label="اسم الصنف" required error={errors.name}>
          <input className={`form-input${errors.name?' error':''}`} value={form.name}
            placeholder="مثال: لحم بقري طازج" autoFocus
            onChange={e => { setForm(f=>({...f,name:e.target.value})); setErrors(v=>({...v,name:''})); }} />
        </Field>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 16px' }}>
          <Field label="القسم">
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <select className="form-select" style={{ flex:1 }} value={form.category} onChange={e => setForm(f=>({...f,category:e.target.value}))}>
                {itemCategories.map(c => <option key={c}>{c}</option>)}
              </select>
              <QuickAddBtn onClick={() => setQuickAddCat(true)} label="قسم" />
            </div>
          </Field>
          <Field label="وحدة القياس">
            <select className="form-select" value={form.uom} onChange={e => setForm(f=>({...f,uom:e.target.value}))}>
              {UOM_OPTIONS.map(u => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>

        <Field label="التكلفة المعيارية (ج.م)" required error={errors.cost}>
          <input className={`form-input${errors.cost?' error':''}`} type="number" min="0" step="0.01"
            value={form.cost} placeholder="0.00"
            onChange={e => { setForm(f=>({...f,cost:e.target.value})); setErrors(v=>({...v,cost:''})); }} />
        </Field>

        <Field label={`المورد${suppliers.length > 0 ? ` (${suppliers.length} متاح)` : ''}`}>
          <div style={{ display:'flex', gap:6, alignItems:'center' }}>
            <div style={{ flex:1 }}>
              {suppliers.length > 0
                ? <SupplierDropdown value={form.supplier} onChange={val=>setForm(f=>({...f,supplier:val}))} suppliers={suppliers} />
                : <input className="form-input" value={form.supplier} placeholder="اسم المورد (يدوي)"
                    onChange={e=>setForm(f=>({...f,supplier:e.target.value}))} />}
            </div>
            {setSuppliers && (
              <QuickAddBtn onClick={() => setQuickAddSup(true)} label="مورد" />
            )}
          </div>
        </Field>

        {/* ── مصدر الاستهلاك ─────────────────────────────────────── */}
        <Field label="مصدر الاستهلاك (القسم)">
          <div style={{ display:"flex", gap:6, alignItems:"center" }}>
            <SearchableSelect
              value={form.consumptionDeptId}
              onChange={id => {
                const d = (departments||[]).find(d => d.id === id);
                setForm(f => ({ ...f,
                  consumptionDeptId:   id,
                  consumptionDeptName: d?.name || "",
                }));
              }}
              options={(departments||[]).map(d => ({
                value: d.id,
                label: d.name,
                icon:  "🏪",
              }))}
              placeholder="اختر مصدر الاستهلاك..."
              clearable
              style={{ flex: 1 }}
            />
            {/* زر إضافة قسم جديد */}
            <button type="button"
              onClick={() => { setNewDeptName(""); setDeptSearch(""); setDeptModal(true); }}
              style={{ padding:"8px 12px", borderRadius:8,
                border:"1px solid rgba(124,58,237,0.35)",
                background:"rgba(124,58,237,0.08)", color:"var(--accent)",
                fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700,
                cursor:"pointer", whiteSpace:"nowrap", flexShrink:0 }}>
              ＋
            </button>
          </div>
          {(departments||[]).length === 0 && (
            <div style={{ fontSize:11, color:"var(--text3)", marginTop:4 }}>
              لا توجد أقسام — اضغط ＋ لإضافة أول قسم
            </div>
          )}
        </Field>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex:1 }} onClick={handleSave}>
            {editId ? '💾 تحديث' : '+ إضافة'}
          </button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ Quick Add: مورد جديد ══ */}
      {setSuppliers && (
        <QuickAddModal
          open={quickAddSup}
          onClose={() => setQuickAddSup(false)}
          title="إضافة مورد جديد"
          icon="🏭"
          hint="سيتم اختيار المورد الجديد تلقائياً في الحقل"
          fields={[
            { key:'name',    label:'اسم المورد',   required:true, autoFocus:true, placeholder:'مثال: شركة الأمل للتوريدات' },
            { key:'contact', label:'اسم المسؤول',  placeholder:'اختياري' },
            { key:'phone',   label:'رقم الهاتف',   placeholder:'01X...' },
          ]}
          onSave={({ name, contact, phone }) => {
            const n = name.trim();
            if (!n) return false;
            const newSup = {
              id:          'SUP-' + Date.now(),
              name:        n,
              contact:     contact || '',
              phone:       phone   || '',
              category:    'متنوع',
              email:       '',
              address:     '',
              linkedItems: [],
            };
            setSuppliers(prev => [...prev, newSup]);
            setForm(f => ({ ...f, supplier: n }));
          }}
        />
      )}

      {/* ══ Quick Add: قسم جديد ══ */}
      <QuickAddModal
        open={quickAddCat}
        onClose={() => setQuickAddCat(false)}
        title="إضافة قسم جديد"
        icon="🏷️"
        hint="سيتم اختيار القسم الجديد تلقائياً بعد الحفظ"
        fields={[
          { key:'name', label:'اسم القسم', required:true, autoFocus:true, placeholder:'مثال: منتجات بحرية' },
          { key:'desc', label:'وصف (اختياري)', type:'textarea', placeholder:'وصف مختصر للقسم...' },
        ]}
        onSave={({ name }) => {
          const n = name.trim();
          if (!n) return false;
          if (itemCategories.includes(n)) return false;
          setItemCategories(prev => [...prev, n]);
          setForm(f => ({ ...f, category: n }));
        }}
      />
      {/* ══ قسم استهلاك جديد ══ */}
      {deptModal && (
        <div onClick={e=>e.target===e.currentTarget&&setDeptModal(false)}
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:10001,
            display:'flex', alignItems:'center', justifyContent:'center', padding:20,
            backdropFilter:'blur(3px)', direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
          <div style={{ background:'var(--surface)', borderRadius:14, padding:24,
            maxWidth:360, width:'100%',
            border:'1px solid rgba(124,58,237,0.3)', borderTop:'4px solid var(--accent)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ fontSize:15, fontWeight:900, color:'var(--text)', marginBottom:4 }}>
              ＋ إضافة قسم استهلاك جديد
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginBottom:16 }}>
              سيظهر في أوامر الصرف من المخازن أيضاً
            </div>
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>
                اسم القسم <span style={{ color:'var(--red)' }}>*</span>
              </div>
              <input autoFocus className="form-input"
                placeholder="مثال: مطبخ ساخن، بار، تجهيز..."
                value={newDeptName}
                onChange={e => setNewDeptName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAddDept();
                  if (e.key === 'Escape') setDeptModal(false);
                }}
              />
            </div>
            {(departments||[]).length > 0 && (
              <div style={{ marginBottom:14 }}>
                <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>
                  الأقسام الموجودة:
                </div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:5 }}>
                  {(departments||[]).map(d=>(
                    <span key={d.id} style={{ fontSize:11, padding:'2px 8px',
                      borderRadius:5, background:'var(--surface2)',
                      border:'1px solid var(--border)', color:'var(--text2)' }}>
                      {d.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={() => setDeptModal(false)}
                style={{ flex:1, padding:'10px', borderRadius:8,
                  border:'1px solid var(--border)', background:'var(--surface2)',
                  color:'var(--text2)', fontFamily:"'Cairo',sans-serif",
                  fontSize:13, fontWeight:700, cursor:'pointer' }}>
                إلغاء
              </button>
              <button onClick={handleAddDept} disabled={!newDeptName.trim()}
                style={{ flex:2, padding:'10px', borderRadius:8, border:'none', cursor:'pointer',
                  background: newDeptName.trim()
                    ? 'linear-gradient(135deg,var(--accent),#6d28d9)' : 'var(--surface2)',
                  color: newDeptName.trim() ? '#fff' : 'var(--text3)',
                  fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:800 }}>
                ＋ إضافة القسم
              </button>
            </div>
          </div>
        </div>
      )}

      {catsPanel && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000,
          display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
          onClick={e => { if (e.target===e.currentTarget) setCatsPanel(false); }}>
          <div style={{ background:'var(--surface)', borderRadius:16, width:'100%', maxWidth:480,
            maxHeight:'85vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(0,0,0,0.5)',
            border:'1px solid var(--border)' }}>
            {/* header */}
            <div style={{ padding:'18px 22px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <div style={{ fontSize:17, fontWeight:900, color:'var(--text)' }}>🗂️ إدارة أقسام الأصناف</div>
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{itemCategories.length} قسم · يمكن الإضافة والحذف وإعادة التسمية</div>
              </div>
              <button onClick={() => setCatsPanel(false)}
                style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'var(--text3)' }}>✕</button>
            </div>

            <div style={{ padding:'18px 22px' }}>
              {/* إضافة قسم جديد */}
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:12, fontWeight:800, color:'var(--text2)', marginBottom:8, borderRight:'3px solid var(--accent)', paddingRight:8 }}>
                  إضافة قسم جديد
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <input className="form-input" style={{ flex:1 }} value={newCatInput}
                    placeholder="مثال: مجمدات، صلصات، بهارات..."
                    onChange={e => { setNewCatInput(e.target.value); setCatErr(''); }}
                    onKeyDown={e => e.key === 'Enter' && handleAddCat()} />
                  <button onClick={handleAddCat}
                    style={{ padding:'0 18px', borderRadius:8, border:'none', background:'var(--accent)', color:'#000', fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13, cursor:'pointer', whiteSpace:'nowrap' }}>
                    + إضافة
                  </button>
                </div>
                {catErr && <div style={{ fontSize:12, color:'var(--red)', marginTop:5 }}>⚠ {catErr}</div>}
              </div>

              {/* قائمة الأقسام */}
              <div style={{ fontSize:12, fontWeight:800, color:'var(--text2)', marginBottom:10, borderRight:'3px solid var(--border2)', paddingRight:8 }}>
                الأقسام الحالية ({itemCategories.length})
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {itemCategories.map(cat => {
                  const count = catCounts[cat] || 0;
                  return (
                    <CatRow key={cat} cat={cat} count={count}
                      onDelete={() => handleDeleteCat(cat)}
                      onRename={(newName) => handleRenameCat(cat, newName)} />
                  );
                })}
              </div>

              {itemCategories.length === 0 && (
                <div style={{ textAlign:'center', padding:'30px 0', color:'var(--text3)', fontSize:13 }}>
                  لا توجد أقسام — أضف قسماً جديداً من الأعلى
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// مكوّن صف القسم مع inline rename
function CatRow({ cat, count, onDelete, onRename }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal]         = useState(cat);

  const save = () => {
    onRename(val);
    setEditing(false);
  };

  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 12px', background:'var(--surface2)', borderRadius:9, border:'1px solid var(--border)' }}>
      <span style={{ fontSize:14 }}>🗂️</span>
      {editing ? (
        <input value={val} autoFocus onChange={e=>setVal(e.target.value)}
          onKeyDown={e => { if(e.key==='Enter') save(); if(e.key==='Escape') setEditing(false); }}
          style={{ flex:1, padding:'3px 8px', borderRadius:6, border:'1px solid var(--accent)', background:'var(--surface)', color:'var(--text)', fontFamily:'Cairo,sans-serif', fontSize:13 }} />
      ) : (
        <span style={{ flex:1, fontSize:13, fontWeight:700, color:'var(--text)' }}>{cat}</span>
      )}
      <span style={{ fontSize:11, color:'var(--text3)', background:'var(--surface3)', padding:'2px 8px', borderRadius:10 }}>
        {count} صنف
      </span>
      {editing ? (
        <>
          <button onClick={save}
            style={{ padding:'3px 10px', borderRadius:6, border:'none', background:'var(--green)', color:'#fff', fontSize:11, fontWeight:800, cursor:'pointer', fontFamily:'Cairo,sans-serif' }}>✓</button>
          <button onClick={() => { setEditing(false); setVal(cat); }}
            style={{ padding:'3px 10px', borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface)', color:'var(--text2)', fontSize:11, cursor:'pointer', fontFamily:'Cairo,sans-serif' }}>إلغاء</button>
        </>
      ) : (
        <>
          <button onClick={() => setEditing(true)}
            style={{ padding:'3px 10px', borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface)', color:'var(--text2)', fontSize:11, cursor:'pointer', fontFamily:'Cairo,sans-serif' }}>تعديل</button>
          <button onClick={onDelete} disabled={count > 0}
            style={{ padding:'3px 10px', borderRadius:6, border:'none', background: count>0?'var(--surface3)':'rgba(240,82,82,0.1)', color:count>0?'var(--text3)':'var(--red)', fontSize:11, cursor:count>0?'not-allowed':'pointer', fontFamily:'Cairo,sans-serif', fontWeight:700 }}>
            {count > 0 ? `مستخدم` : 'حذف'}
          </button>
        </>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const ItemMasterSafe = withErrorBoundary(ItemMaster, 'ItemMaster');
export default ItemMasterSafe;