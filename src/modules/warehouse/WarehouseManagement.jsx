/**
 * WarehouseManagement.jsx
 * ══════════════════════════════════════════════════════════════════
 * إدارة المخازن — Warehouse Management
 *
 * Full CRUD for warehouse entities:
 *   - Create warehouses (main / sub / cold / dry)
 *   - Edit name, type, branch assignment, notes
 *   - Delete (blocked if has movements)
 *   - Live stock summary per warehouse
 * ══════════════════════════════════════════════════════════════════
 */

import { useState, useMemo } from 'react';
import { useShallow }        from 'zustand/react/shallow';
import {
  useStockStore,
  WAREHOUSE_MAIN_ID,
  WAREHOUSE_TYPES,
  computeWarehouseStock,
} from '../../stores/useStockStore';
import { useWarehouseStore } from '../../stores/useWarehouseStore';
import { useCatalogStore }   from '../../stores';
import { useBranchStore }    from '../../stores';
import { useModal }          from '../../components/GlobalModal';
import { useToastNotify }    from '../../hooks/useToastNotify';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useErrorHandler } from '../../errors';
import { fmtC, fmt }         from '../../utils/helpers';

const sn = v => (isFinite(+v) ? +v : 0);

// ── Field wrapper ─────────────────────────────────────────────────
function F({ label, required, error, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      {label && (
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', marginBottom: 4 }}>
          {label}{required && <span style={{ color: 'var(--red)', marginRight: 3 }}>*</span>}
        </div>
      )}
      {children}
      {error && <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 3 }}>{error}</div>}
    </div>
  );
}

const emptyForm = () => ({
  name:     '',
  type:     'sub',
  branchId: '',
  notes:    '',
});

// ── Warehouse type icon ───────────────────────────────────────────
const whIcon = (type) =>
  WAREHOUSE_TYPES.find(t => t.value === type)?.icon || '📦';

const whLabel = (type) =>
  WAREHOUSE_TYPES.find(t => t.value === type)?.label || type;

// ════════════════════════════════════════════════════════════════════
function WarehouseManagement({ addLog, currentUser }) {
  const modal  = useModal();
  const notify = useToastNotify();
  const { handleError } = useErrorHandler();

  const { warehouses, addWarehouse, updateWarehouse, deleteWarehouse } = useStockStore(
    useShallow(s => ({
      warehouses:       s.warehouses,
      addWarehouse:     s.addWarehouse,
      updateWarehouse:  s.updateWarehouse,
      deleteWarehouse:  s.deleteWarehouse,
    }))
  );

  const { inbound, outbound, balances } = useWarehouseStore(
    useShallow(s => ({ inbound: s.inbound, outbound: s.outbound, balances: s.balances }))
  );
  const { items } = useCatalogStore(useShallow(s => ({ items: s.items })));
  const { branches } = useBranchStore(useShallow(s => ({ branches: s.branches })));

  const [panelOpen,  setPanelOpen]  = useState(false);
  const [editId,     setEditId]     = useState(null);
  const [form,       setForm]       = useState(emptyForm());
  const [errors,     setErrors]     = useState({});

  const setF = (k, v) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => ({ ...e, [k]: '' }));
  };

  // ── Stock summary per warehouse ──────────────────────────────────
  const stockSummary = useMemo(() => {
    const summary = {};
    (warehouses || []).forEach(wh => {
      let totalQty = 0, totalValue = 0;
      (items || []).forEach(item => {
        const qty = computeWarehouseStock(wh.id, item.id, inbound, outbound, balances);
        if (qty !== 0) {
          totalQty   += qty;
          totalValue += qty * sn(item.cost);
        }
      });
      summary[wh.id] = { totalQty, totalValue };
    });
    return summary;
  }, [warehouses, items, inbound, outbound, balances]);

  // ── Check if warehouse has movements ────────────────────────────
  const hasMovements = (warehouseId) => {
    const inb = (inbound  || []).some(r => r.warehouseId === warehouseId);
    const out = (outbound || []).some(r => r.warehouseId === warehouseId);
    return inb || out;
  };

  // ── Validate ─────────────────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'اسم المخزن مطلوب';
    if ((warehouses || []).some(w => w.id !== editId && w.name.trim() === form.name.trim()))
      e.name = 'يوجد مخزن بنفس الاسم';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── Open add form ────────────────────────────────────────────────
  const openAdd = () => {
    setForm(emptyForm());
    setEditId(null);
    setErrors({});
    setPanelOpen(true);
  };

  // ── Open edit form ───────────────────────────────────────────────
  const openEdit = (wh) => {
    setForm({ name: wh.name, type: wh.type, branchId: wh.branchId || '', notes: wh.notes || '' });
    setEditId(wh.id);
    setErrors({});
    setPanelOpen(true);
  };

  // ── Save ─────────────────────────────────────────────────────────
  const handleSave = () => {
    if (!validate()) return;
    try {
      if (editId) {
        updateWarehouse(editId, form);
        addLog?.({ userName: currentUser, action: 'update', module: 'warehouse_mgmt',
          recordId: editId, description: `تعديل مخزن: ${form.name}` });
        notify.saved('المخزن', 'تعديل');
      } else {
        const wh = addWarehouse(form);
        addLog?.({ userName: currentUser, action: 'create', module: 'warehouse_mgmt',
          recordId: wh.id, description: `إضافة مخزن جديد: ${form.name}` });
        notify.saved('المخزن', 'إضافة');
      }
      setPanelOpen(false);
      setEditId(null);
    } catch (err) {
      handleError(err, { context: 'WarehouseManagement.save' });
    }
  };

  // ── Delete ───────────────────────────────────────────────────────
  const handleDelete = (wh) => {
    if (wh.isDefault) {
      modal.error('لا يمكن حذف المخزن الافتراضي', { title: 'محظور' });
      return;
    }
    if (hasMovements(wh.id)) {
      modal.error(
        `المخزن "${wh.name}" يحتوي على حركات مخزنية. نقل الحركات إلى مخزن آخر أولاً قبل الحذف.`,
        { title: 'لا يمكن الحذف' }
      );
      return;
    }
    modal.confirmDelete({
      title:   `حذف "${wh.name}"؟`,
      message: 'سيتم حذف المخزن نهائياً.',
      onConfirm: () => {
        try {
          deleteWarehouse(wh.id);
          addLog?.({ userName: currentUser, action: 'delete', module: 'warehouse_mgmt',
            recordId: wh.id, description: `حذف مخزن: ${wh.name}` });
          notify.error('تم الحذف');
        } catch (err) {
          handleError(err, { context: 'WarehouseManagement.delete' });
        }
      },
    });
  };

  return (
    <div style={{ padding: '24px 28px', fontFamily: "'Cairo', sans-serif" }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div className="page-title">🏭 إدارة المخازن</div>
          <div className="page-sub">// إنشاء وتعديل المخازن وعرض رصيدها</div>
        </div>
        <button onClick={openAdd} className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          ＋ مخزن جديد
        </button>
      </div>

      {/* Warehouse cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {(warehouses || []).map(wh => {
          const summary = stockSummary[wh.id] || { totalQty: 0, totalValue: 0 };
          const branch  = (branches || []).find(b => b.id === wh.branchId);
          const icon    = whIcon(wh.type);
          const label   = whLabel(wh.type);
          const isMain  = wh.id === WAREHOUSE_MAIN_ID;
          const moves   = hasMovements(wh.id);

          return (
            <div key={wh.id} style={{
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 12, padding: 0, overflow: 'hidden',
              borderTop: `3px solid ${isMain ? '#1e3a5f' : 'var(--accent)'}`,
            }}>
              {/* Card header */}
              <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 900, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 20 }}>{icon}</span>
                    {wh.name}
                    {isMain && (
                      <span style={{ fontSize: 10, background: '#1e3a5f', color: '#fff',
                        padding: '1px 7px', borderRadius: 10, fontWeight: 700 }}>افتراضي</span>
                    )}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 3, display: 'flex', gap: 8 }}>
                    <span style={{ background: 'var(--surface2)', padding: '1px 7px',
                      borderRadius: 6, fontWeight: 700 }}>{label}</span>
                    {branch && <span>🏪 {branch.name}</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => openEdit(wh)}
                    style={{ padding: '4px 10px', borderRadius: 7, border: '1px solid var(--border)',
                      background: 'var(--surface2)', cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                    تعديل
                  </button>
                  {!isMain && (
                    <button onClick={() => handleDelete(wh)}
                      style={{ padding: '4px 10px', borderRadius: 7, border: '1px solid rgba(220,38,38,0.3)',
                        background: 'rgba(220,38,38,0.06)', color: 'var(--red)',
                        cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>
                      حذف
                    </button>
                  )}
                </div>
              </div>

              {/* Stock summary */}
              <div style={{ padding: '12px 16px',
                display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div style={{ textAlign: 'center', padding: '8px', background: 'var(--surface2)',
                  borderRadius: 8 }}>
                  <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 3 }}>
                    إجمالي الحركات
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)',
                    fontFamily: "'Cairo',sans-serif" }}>
                    {fmt(summary.totalQty)}
                  </div>
                </div>
                <div style={{ textAlign: 'center', padding: '8px', background: 'var(--surface2)',
                  borderRadius: 8 }}>
                  <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 3 }}>
                    قيمة المخزون
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--green)',
                    fontFamily: "'Cairo',sans-serif" }}>
                    {fmtC(summary.totalValue)}
                  </div>
                </div>
              </div>

              {/* Notes + status */}
              <div style={{ padding: '8px 16px 14px',
                borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between',
                alignItems: 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--text3)', flex: 1 }}>
                  {wh.notes || '—'}
                </div>
                {moves && (
                  <span style={{ fontSize: 10, background: 'rgba(22,163,74,0.07)',
                    color: 'var(--green)', padding: '2px 8px', borderRadius: 6,
                    fontWeight: 700, border: '1px solid rgba(22,163,74,0.2)' }}>
                    ✓ فعّال
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Slide Panel */}
      {panelOpen && (
        <div onClick={e => e.target === e.currentTarget && setPanelOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
            zIndex: 9000, display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: 400, background: 'var(--surface)', height: '100%',
            overflowY: 'auto', boxShadow: '-4px 0 24px rgba(0,0,0,0.2)' }}>

            {/* Panel header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: 'var(--surface2)', position: 'sticky', top: 0, zIndex: 1 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 900 }}>
                  {editId ? '✏️ تعديل المخزن' : '＋ مخزن جديد'}
                </div>
              </div>
              <button onClick={() => setPanelOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 18, color: 'var(--text3)' }}>✕</button>
            </div>

            <div style={{ padding: '20px' }}>
              <F label="اسم المخزن" required error={errors.name}>
                <input className="form-input" placeholder="مثال: مخزن التبريد الرئيسي"
                  value={form.name} onChange={e => setF('name', e.target.value)}
                  style={{ border: errors.name ? '1.5px solid var(--red)' : undefined }}
                  autoFocus
                />
              </F>

              <F label="نوع المخزن" required>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6 }}>
                  {WAREHOUSE_TYPES.map(t => (
                    <button key={t.value} type="button"
                      onClick={() => setF('type', t.value)}
                      style={{
                        padding: '8px 4px', borderRadius: 8, cursor: 'pointer',
                        fontSize: 11, fontWeight: 800, textAlign: 'center',
                        border: form.type === t.value
                          ? '2px solid var(--accent)'
                          : '1px solid var(--border)',
                        background: form.type === t.value
                          ? 'rgba(124,58,237,0.08)' : 'var(--surface2)',
                        color: form.type === t.value ? 'var(--accent)' : 'var(--text2)',
                      }}>
                      <div style={{ fontSize: 18, marginBottom: 3 }}>{t.icon}</div>
                      {t.label}
                    </button>
                  ))}
                </div>
              </F>

              <F label="الفرع المرتبط (اختياري)">
                <select className="form-select" value={form.branchId}
                  onChange={e => setF('branchId', e.target.value)}>
                  <option value="">— غير مرتبط بفرع —</option>
                  {(branches || []).map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </F>

              <F label="ملاحظات">
                <textarea className="form-input" rows={3}
                  placeholder="موقع المخزن، تفاصيل إضافية..."
                  value={form.notes} onChange={e => setF('notes', e.target.value)}
                  style={{ resize: 'none' }} />
              </F>

              <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
                <button onClick={handleSave} className="btn btn-primary" style={{ flex: 1 }}>
                  {editId ? '💾 حفظ التعديلات' : '＋ إضافة المخزن'}
                </button>
                <button onClick={() => setPanelOpen(false)} className="btn btn-ghost">
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(WarehouseManagement, 'WarehouseManagement');
