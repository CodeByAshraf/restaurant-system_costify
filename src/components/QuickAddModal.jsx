/**
 * QuickAddModal — نافذة إضافة سريعة عامة
 * بتسمح للمستخدم يضيف أي بيانات مرتبطة (قسم، فرع، مورد، موظف...)
 * من غير ما يغادر الشاشة الحالية.
 *
 * الاستخدام:
 * <QuickAddModal
 *   open={bool}
 *   onClose={() => setOpen(false)}
 *   title="إضافة قسم جديد"
 *   icon="🏷️"
 *   fields={[
 *     { key:'name', label:'اسم القسم', required:true },
 *     { key:'desc', label:'وصف', type:'textarea' },
 *   ]}
 *   onSave={(values) => { ... return true/false }}
 * />
 */

import { useState, useEffect } from 'react';

export default function QuickAddModal({ open, onClose, title, icon = '➕', fields = [], onSave, hint }) {
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // reset عند كل فتح
  useEffect(() => {
    if (open) {
      const init = {};
      fields.forEach(f => { init[f.key] = f.default ?? ''; });
      setValues(init);
      setErrors({});
      setSaving(false);
    }
  }, [open]);

  if (!open) return null;

  const validate = () => {
    const e = {};
    fields.forEach(f => {
      if (f.required && !String(values[f.key] ?? '').trim()) {
        e[f.key] = `${f.label} مطلوب`;
      }
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    const ok = await onSave(values);
    setSaving(false);
    if (ok !== false) onClose();
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) handleSave();
    if (e.key === 'Escape') onClose();
  };

  return (
    <div
      onKeyDown={handleKey}
      style={{
        position: 'fixed', inset: 0, zIndex: 9000,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20, animation: 'fadeIn 0.15s ease',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>

      <div style={{
        background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 420,
        boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
        border: '1px solid var(--border)',
        animation: 'slideUp 0.18s ease',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 20 }}>{icon}</span>
            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)' }}>{title}</div>
          </div>
          <button onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text3)', lineHeight: 1 }}>
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {hint && (
            <div style={{
              fontSize: 11, color: 'var(--text3)', padding: '7px 11px',
              background: 'var(--surface2)', borderRadius: 7,
              border: '1px solid var(--border)',
            }}>
              💡 {hint}
            </div>
          )}

          {fields.map(f => (
            <div key={f.key}>
              <label style={{
                display: 'block', fontSize: 12, fontWeight: 700,
                color: 'var(--text2)', marginBottom: 5,
              }}>
                {f.label}
                {f.required && <span style={{ color: 'var(--red)', marginRight: 3 }}>*</span>}
              </label>

              {f.type === 'textarea' ? (
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder={f.placeholder || ''}
                  value={values[f.key] ?? ''}
                  onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                  style={{ resize: 'vertical', minHeight: 72 }}
                />
              ) : f.type === 'select' ? (
                <select
                  className="form-select"
                  value={values[f.key] ?? ''}
                  onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}>
                  <option value="">-- اختر --</option>
                  {(f.options || []).map(o => (
                    <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
                  ))}
                </select>
              ) : (
                <input
                  className={`form-input${errors[f.key] ? ' error' : ''}`}
                  type={f.type || 'text'}
                  placeholder={f.placeholder || ''}
                  value={values[f.key] ?? ''}
                  autoFocus={f.autoFocus}
                  onChange={e => {
                    setValues(v => ({ ...v, [f.key]: e.target.value }));
                    if (errors[f.key]) setErrors(er => ({ ...er, [f.key]: '' }));
                  }}
                />
              )}

              {errors[f.key] && (
                <div style={{ fontSize: 11, color: 'var(--red)', marginTop: 4 }}>
                  ⚠ {errors[f.key]}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 20px', borderTop: '1px solid var(--border)',
          display: 'flex', gap: 8, justifyContent: 'flex-end',
        }}>
          <button onClick={onClose}
            className="btn btn-ghost" style={{ padding: '8px 18px' }}>
            إلغاء
          </button>
          <button onClick={handleSave} disabled={saving}
            style={{
              padding: '8px 22px', borderRadius: 8, border: 'none',
              background: 'linear-gradient(135deg,var(--accent),var(--accent2))',
              color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800,
              fontSize: 13, cursor: saving ? 'wait' : 'pointer',
              opacity: saving ? 0.7 : 1,
            }}>
            {saving ? '...' : '✓ حفظ'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * زر الإضافة السريعة — يُوضع بجانب أي Dropdown
 */
export function QuickAddBtn({ onClick, label = 'إضافة' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      style={{
        flexShrink: 0,
        padding: '0 10px', height: 36, borderRadius: 7,
        border: '1px dashed var(--accent)',
        background: 'rgba(245,166,35,0.07)',
        color: 'var(--accent)', cursor: 'pointer',
        fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 12,
        display: 'flex', alignItems: 'center', gap: 4,
        transition: 'all 0.15s',
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => e.currentTarget.style.background = 'rgba(245,166,35,0.15)'}
      onMouseLeave={e => e.currentTarget.style.background = 'rgba(245,166,35,0.07)'}>
      ➕ {label}
    </button>
  );
}
