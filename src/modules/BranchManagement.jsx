import { useState } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { genId } from '../utils/helpers';
import PrintPdfBtn from '../components/PrintPdfBtn';
import SlidePanel from '../components/SlidePanel';

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

function BranchManagement({ branches, setBranches, onPrint }) {
  const makeEmpty = (list) => ({ id: genId(list, 'BR'), name: '', city: '', manager: '', phone: '', address: '' });

  const [panelOpen, setPanelOpen] = useState(false);
  const [editId,    setEditId]    = useState(null);
  const [form,      setForm]      = useState(() => makeEmpty([]));
  const [errors,    setErrors]    = useState({});

  const openAdd = () => {
    setForm(makeEmpty(branches)); setEditId(null); setErrors({}); setPanelOpen(true);
  };
  const openEdit = (b) => {
    setForm({ ...b }); setEditId(b.id); setErrors({}); setPanelOpen(true);
  };
  const closePanel = () => { setPanelOpen(false); setEditId(null); };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'اسم الفرع مطلوب';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    if (editId) setBranches(branches.map(b => b.id === editId ? form : b));
    else        setBranches(prev => [...prev, form]);
    closePanel();
  };

  return (
    <div>
      <div className="page-header">
        <div><div className="page-title">إدارة الفروع</div><div className="page-sub">// إنشاء وتعديل فروع السلسلة</div></div>
        <PrintPdfBtn title="قائمة الفروع" reportType="branches"
        calc={{reportRows:[],recipeCosts:{}}} items={[]} recipes={[]} purchases={[]} sales={[]}
        waste={[]} transfers={[]} balances={{}} branches={branches} suppliers={[]} branchFilter="ALL" />
      </div>

      {/* Grid of Branch Cards */}
      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <span style={{ fontSize: 13, color: 'var(--text2)' }}>{branches.length} فرع مسجل</span>
          </div>
          <div className="list-toolbar-left">
            <button className="btn-add" onClick={openAdd}>+ إضافة فرع</button>
          </div>
        </div>

        {branches.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🏢</div>
            <div className="empty-state-title">لا توجد فروع مسجلة</div>
            <div className="empty-state-sub">اضغط "+ إضافة فرع" لإنشاء أول فرع</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
            {branches.map(b => (
              <div key={b.id} style={{
                background: 'var(--surface2)', border: '1px solid var(--border2)',
                borderRadius: 12, padding: '16px 18px',
                transition: 'border-color 0.15s, box-shadow 0.15s',
              }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border2)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.15)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border2)'; e.currentTarget.style.boxShadow = 'none'; }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>🏢 {b.name}</div>
                    <span className="td-code" style={{ marginTop: 4, display: 'inline-block' }}>{b.id}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(b)}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={() => setBranches(branches.filter(x => x.id !== b.id))}>حذف</button>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
                  {b.city    && <div><span style={{ color: 'var(--text3)' }}>المدينة: </span><span style={{ color: 'var(--text2)' }}>{b.city}</span></div>}
                  {b.manager && <div><span style={{ color: 'var(--text3)' }}>المدير: </span><span style={{ color: 'var(--text2)' }}>{b.manager}</span></div>}
                  {b.phone   && <div><span style={{ color: 'var(--text3)' }}>هاتف: </span><span style={{ color: 'var(--blue)', fontFamily: 'Cairo,sans-serif' }}>{b.phone}</span></div>}
                  {b.address && <div style={{ gridColumn: 'span 2' }}><span style={{ color: 'var(--text3)' }}>العنوان: </span><span style={{ color: 'var(--text2)' }}>{b.address}</span></div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <SlidePanel open={panelOpen} onClose={closePanel}
        title={editId ? 'تعديل فرع' : 'إضافة فرع جديد'}
        subtitle="// بيانات الفرع الأساسية" icon="🏢" width={440}>

        <div className="sp-section-title">بيانات الفرع</div>
        <Field label="كود الفرع">
          <input className="form-input" value={form.id} readOnly
            style={{ background: 'var(--surface3)', color: 'var(--accent)', fontFamily: 'Cairo,sans-serif', fontWeight: 700, cursor: 'default' }} />
        </Field>
        <Field label="اسم الفرع" required error={errors.name}>
          <input className={`form-input${errors.name ? ' error' : ''}`} value={form.name}
            placeholder="مثال: فرع المعادي"
            onChange={e => { setForm(f => ({...f, name: e.target.value})); setErrors(v => ({...v, name: ''})); }} />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <Field label="المدينة">
            <input className="form-input" value={form.city} placeholder="القاهرة"
              onChange={e => setForm(f => ({...f, city: e.target.value}))} />
          </Field>
          <Field label="مدير الفرع">
            <input className="form-input" value={form.manager}
              onChange={e => setForm(f => ({...f, manager: e.target.value}))} />
          </Field>
          <Field label="رقم الهاتف">
            <input className="form-input" value={form.phone} placeholder="01X..."
              onChange={e => setForm(f => ({...f, phone: e.target.value}))} />
          </Field>
          <Field label="العنوان">
            <input className="form-input" value={form.address} placeholder="الشارع - الحي"
              onChange={e => setForm(f => ({...f, address: e.target.value}))} />
          </Field>
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
            {editId ? '💾 تحديث الفرع' : '+ إضافة فرع'}
          </button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const BranchManagementSafe = withErrorBoundary(BranchManagement, 'BranchManagement');
export default BranchManagementSafe;
