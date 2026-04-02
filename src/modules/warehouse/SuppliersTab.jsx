/**
 * warehouse/SuppliersTab.jsx
 * Supplier management — create, edit, link items to suppliers.
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useModal }       from '../../components/GlobalModal';
import { useToastNotify } from '../../hooks/useToastNotify';
import { fmt, fmtC, genId, safeId } from '../../utils/helpers';
import SlidePanel          from '../../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../../components/QuickAddModal';
import { F, Badge, KpiRow, mkLineKey, emptyLine } from './shared';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useCatalogStore } from '../../stores';
import { useShallow } from 'zustand/react/shallow';

function SuppliersTab({ suppliers, setSuppliers, items, addLog, currentUser }) {
  const CATS = ['لحوم','دواجن','ألبان','بقالة','خضروات','مخبوزات','مشروبات','مأكولات بحرية','متنوع'];
  const CAT_CLR = { 'لحوم':'red','دواجن':'orange','ألبان':'blue','بقالة':'purple','خضروات':'green','مخبوزات':'orange','مشروبات':'blue','مأكولات بحرية':'blue','متنوع':'gray' };

  const empty = (list) => ({ id: genId(list, 'SUP'), name: '', contact: '', phone: '', category: 'لحوم', email: '', address: '', linkedItems: [] });

  const [open,       setOpen]       = useState(false);
  const [editId,     setEditId]     = useState(null);
  const [form,       setForm]       = useState(() => empty([]));
  const [errs,       setErrs]       = useState({});
  const [srch,       setSrch]       = useState('');
  const [confirmDel, setConfirmDel] = useState(null);

  const openAdd  = () => { setForm(empty(suppliers)); setEditId(null); setErrs({}); setOpen(true); };
  const openEdit = (s) => { setForm({ ...s, linkedItems: s.linkedItems || [] }); setEditId(s.id); setErrs({}); setOpen(true); };
  const setF     = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const toggleItem = (itemId) => setForm(f => ({
    ...f, linkedItems: f.linkedItems.includes(itemId)
      ? f.linkedItems.filter(x => x !== itemId)
      : [...f.linkedItems, itemId],
  }));

  const validate = () => {
    const e = {};
    if (!form.name.trim())  e.name  = 'اسم المورد مطلوب';
    if (!form.phone.trim()) e.phone = 'رقم الهاتف مطلوب';
    setErrs(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const entry = { ...form, linkedItems: form.linkedItems || [] };
    if (editId) {
      setSuppliers(prev => prev.map(s => s.id === editId ? entry : s));
      addLog?.({ userName: currentUser, action: 'update', module: 'warehouse', recordId: form.id, description: `تعديل مورد: ${form.name}` });
    } else {
      setSuppliers(prev => [...prev, entry]);
      addLog?.({ userName: currentUser, action: 'create', module: 'warehouse', recordId: form.id, description: `إضافة مورد: ${form.name}` });
    }
    setOpen(false);
  };

  const filtered = suppliers.filter(s => !srch || s.name.includes(srch) || s.category.includes(srch) || s.phone.includes(srch));

  return (
    <div>
      <KpiRow kpis={[
        { icon: '🏭', label: 'عدد الموردين',      value: suppliers.length,                                                    color: 'blue'   },
        { icon: '🔗', label: 'موردون مربوطون',    value: suppliers.filter(s => (s.linkedItems||[]).length > 0).length,        color: 'green'  },
        { icon: '📦', label: 'خامات مشمولة',      value: [...new Set(suppliers.flatMap(s => s.linkedItems||[]))].length,      color: 'orange' },
      ]} />

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث باسم المورد أو الفئة..." value={srch} onChange={e => setSrch(e.target.value)} />
            </div>
          </div>
          <div className="list-toolbar-left">
            <button className="btn-add" onClick={openAdd}>+ مورد جديد</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:780}}>
            <thead><tr>
              <th>المورد</th><th>الفئة</th><th>جهة التواصل</th><th>الهاتف</th><th>البريد</th><th>الخامات المرتبطة</th><th></th>
            </tr></thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={7}>
                <div className="empty-state"><div className="empty-state-icon">🏭</div>
                  <div className="empty-state-title">لا يوجد موردون</div></div>
              </td></tr>}
              {filtered.map(s => (
                <tr key={s.id}>
                  <td className="td-main">{s.name}</td>
                  <td><Badge text={s.category} color={CAT_CLR[s.category] || 'blue'} /></td>
                  <td style={{ fontSize: 12, color: 'var(--text2)' }}>{s.contact || '—'}</td>
                  <td className="td-mono">{s.phone}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)' }}>{s.email || '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {(s.linkedItems||[]).length === 0
                        ? <span style={{ fontSize: 11, color: 'var(--text3)' }}>كل الخامات</span>
                        : (s.linkedItems||[]).map(iid => {
                            const item = items.find(i => i.id === iid);
                            return item ? <Badge key={iid} text={item.name} color="blue" /> : null;
                          })}
                    </div>
                  </td>
                  <td><div className="row-actions">
                    <button className="btn btn-sm" style={{ color: 'var(--blue)' }} onClick={() => openEdit(s)}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={() => setConfirmDel(s.id)}>حذف</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SlidePanel مورد */}
      <SlidePanel open={open} onClose={() => setOpen(false)}
        title={editId ? 'تعديل مورد' : 'مورد جديد'}
        subtitle="// بيانات المورد + الخامات المرتبطة" icon="🏭" width={540}>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <F label="اسم المورد" required error={errs.name} span={2}>
            <input className={`form-input${errs.name ? ' error' : ''}`} placeholder="اسم الشركة / المورد"
              value={form.name} onChange={e => { setF('name', e.target.value); setErrs(v => ({ ...v, name: '' })); }} />
          </F>
          <F label="الفئة">
            <select className="form-select" value={form.category} onChange={e => setF('category', e.target.value)}>
              {CATS.map(c => <option key={c}>{c}</option>)}
            </select>
          </F>
          <F label="رقم الهاتف" required error={errs.phone}>
            <input className={`form-input${errs.phone ? ' error' : ''}`} placeholder="01XXXXXXXXX"
              value={form.phone} onChange={e => { setF('phone', e.target.value); setErrs(v => ({ ...v, phone: '' })); }}
              style={{ direction: 'ltr', textAlign: 'left' }} />
          </F>
          <F label="جهة التواصل">
            <input className="form-input" placeholder="اسم المسؤول" value={form.contact}
              onChange={e => setF('contact', e.target.value)} />
          </F>
          <F label="البريد الإلكتروني">
            <input className="form-input" type="email" placeholder="example@mail.com"
              value={form.email} onChange={e => setF('email', e.target.value)}
              style={{ direction: 'ltr', textAlign: 'left' }} />
          </F>
          <F label="العنوان" span={2}>
            <input className="form-input" placeholder="العنوان التفصيلي" value={form.address}
              onChange={e => setF('address', e.target.value)} />
          </F>
        </div>

        <div className="sp-section-title" style={{ marginTop: 8 }}>🔗 الخامات المرتبطة بهذا المورد</div>
        <p style={{ fontSize: 11, color: 'var(--text3)', margin: '0 0 10px' }}>
          الخامات المحددة تظهر تلقائياً عند اختيار هذا المورد في الوارد.
          إذا لم تحدد أي خامة تظهر كل الخامات.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, maxHeight: 220, overflowY: 'auto', padding: '4px 2px' }}>
          {items.map(item => {
            const checked = (form.linkedItems||[]).includes(item.id);
            return (
              <div key={item.id} onClick={() => toggleItem(item.id)} style={{
                display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
                padding: '8px 10px', borderRadius: 8,
                background: checked ? 'rgba(91,164,245,0.1)' : 'var(--surface2)',
                border: `1px solid ${checked ? 'rgba(91,164,245,0.4)' : 'var(--border)'}`,
                transition: 'all 0.14s',
              }}>
                <div style={{
                  width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                  border: `2px solid ${checked ? 'var(--blue)' : 'var(--border2)'}`,
                  background: checked ? 'var(--blue)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {checked && <span style={{ color: '#fff', fontSize: 10, fontWeight: 900, lineHeight: 1 }}>✓</span>}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: checked ? 700 : 400, color: checked ? 'var(--text)' : 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text3)' }}>{item.uom} · {fmtC(item.cost)}</div>
                </div>
              </div>
            );
          })}
        </div>
        {(form.linkedItems||[]).length > 0 && (
          <div style={{ marginTop: 8, padding: '5px 12px', borderRadius: 8, background: 'rgba(91,164,245,0.08)', fontSize: 11, color: 'var(--blue)', fontWeight: 700 }}>
            ✓ {form.linkedItems.length} خامة محددة
          </div>
        )}

        <div className="sp-actions" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
            {editId ? '💾 حفظ التعديل' : '✅ إضافة المورد'}
          </button>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* حوار تأكيد الحذف */}
      {confirmDel && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: 'var(--surface)', borderRadius: 14, padding: '28px 32px', maxWidth: 360, width: '90%', textAlign: 'center', border: '1px solid rgba(240,82,82,0.3)' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
            <div style={{ fontWeight: 900, fontSize: 15, marginBottom: 6 }}>حذف المورد؟</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 20 }}>لا يمكن التراجع عن هذا الإجراء</div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => { setSuppliers(prev => prev.filter(s => s.id !== confirmDel)); addLog?.({ userName: currentUser, action: 'delete', module: 'warehouse', recordId: confirmDel, description: 'حذف مورد' }); setConfirmDel(null); }}
                style={{ padding: '8px 24px', borderRadius: 8, border: 'none', background: 'var(--red)', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>حذف</button>
              <button onClick={() => setConfirmDel(null)}
                style={{ padding: '8px 22px', borderRadius: 8, border: '1px solid var(--border2)', background: 'var(--surface2)', color: 'var(--text2)', fontFamily: 'Cairo,sans-serif', fontSize: 13, cursor: 'pointer' }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ══════════════════════════════════════════════════════════════════
// TAB 5: الجرد — نظام احترافي بفترات + أرشيف + ترحيل
// ══════════════════════════════════════════════════════════════════
const MONTHS_AR_INV = ['يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

const fmtYM = (ym) => {
  if (!ym) return '—';
  const [y,m] = ym.split('-');
  return `${MONTHS_AR_INV[+m-1]} ${y}`;
};

let _invCounter = 1;
const genInvId = (archive) => {
  const maxNum = (archive||[]).reduce((mx,r) => {
    const n = parseInt((r.id||'').replace('INV-',''),10);
    return isNaN(n) ? mx : Math.max(mx, n);
  }, 0);
  const next = maxNum + 1;
  _invCounter = next + 1;
  return `INV-${String(next).padStart(4,'0')}`;
};

// ── Status Badge ───────────────────────────────────────────────────

export default withErrorBoundary(SuppliersTab, 'SuppliersTab');