/**
 * WarehouseTransferModule.jsx
 * ══════════════════════════════════════════════════════════════════
 * تحويل بين المخازن — Inter-Warehouse Transfer
 *
 * Features:
 *   - Select source and destination warehouse
 *   - Live stock level check (prevent over-transfer)
 *   - WAL-protected atomic commit
 *   - Transfer history with filtering
 *   - Print support
 * ══════════════════════════════════════════════════════════════════
 */

import { useState, useMemo } from 'react';
import { useShallow }          from 'zustand/react/shallow';
import { useStockStore, computeWarehouseStock, WAREHOUSE_MAIN_ID } from '../../stores/useStockStore';
import { useWarehouseStore }   from '../../stores/useWarehouseStore';
import { useCatalogStore }     from '../../stores';
import { commitWarehouseTransfer } from '../../stores/useAtomicStore';
import { useModal }            from '../../components/GlobalModal';
import { useToastNotify }      from '../../hooks/useToastNotify';
import SearchableSelect        from '../../components/SearchableSelect';
import { withErrorBoundary }   from '../../components/ErrorBoundary';
import { useErrorHandler } from '../../errors';
import { fmt, fmtC, genId }    from '../../utils/helpers';

const sn = v => (isFinite(+v) ? +v : 0);
const mkId = () => `WT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2,5).toUpperCase()}`;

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

// ── Stock badge ───────────────────────────────────────────────────
function StockBadge({ qty, uom }) {
  const color = qty > 0 ? 'var(--green)' : qty < 0 ? 'var(--red)' : 'var(--text3)';
  return (
    <span style={{
      fontSize: 11, fontWeight: 800, fontFamily: "'Cairo',sans-serif",
      color, background: qty > 0 ? 'rgba(22,163,74,0.07)' : qty < 0 ? 'rgba(220,38,38,0.07)' : 'var(--surface2)',
      padding: '2px 8px', borderRadius: 6, border: `1px solid ${color}30`,
    }}>
      {qty > 0 ? '+' : ''}{fmt(qty)} {uom}
    </span>
  );
}

// ── Empty form factory ────────────────────────────────────────────
const emptyForm = () => ({
  fromWarehouseId: '',
  toWarehouseId:   '',
  itemId:          '',
  qty:             '',
  unitCost:        '',
  date:            new Date().toISOString().split('T')[0],
  notes:           '',
});

// ════════════════════════════════════════════════════════════════════
// Main component
// ════════════════════════════════════════════════════════════════════
function WarehouseTransferModule({ addLog, currentUser }) {
  const modal  = useModal();
  const notify = useToastNotify();
  const { handleError } = useErrorHandler();

  // ── Stores ────────────────────────────────────────────────────
  const { warehouses, warehouseTransfers } = useStockStore(
    useShallow(s => ({ warehouses: s.warehouses, warehouseTransfers: s.warehouseTransfers }))
  );
  const { inbound, outbound, balances } = useWarehouseStore(
    useShallow(s => ({ inbound: s.inbound, outbound: s.outbound, balances: s.balances }))
  );
  const { items } = useCatalogStore(useShallow(s => ({ items: s.items })));

  // ── UI State ──────────────────────────────────────────────────
  const [form,    setForm]    = useState(emptyForm());
  const [errors,  setErrors]  = useState({});
  const [panelOpen, setPanel] = useState(false);
  const [search,  setSearch]  = useState('');
  const [whFilter, setWhFilter] = useState('');

  const setF = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  // ── Computed: live stock of selected item in from-warehouse ───
  const selectedItem = useMemo(
    () => items.find(i => i.id === form.itemId) || null,
    [items, form.itemId]
  );

  const fromStock = useMemo(() => {
    if (!form.fromWarehouseId || !form.itemId) return null;
    return computeWarehouseStock(form.fromWarehouseId, form.itemId, inbound, outbound, balances);
  }, [form.fromWarehouseId, form.itemId, inbound, outbound, balances]);

  const toStock = useMemo(() => {
    if (!form.toWarehouseId || !form.itemId) return null;
    return computeWarehouseStock(form.toWarehouseId, form.itemId, inbound, outbound, balances);
  }, [form.toWarehouseId, form.itemId, inbound, outbound, balances]);

  // ── Auto-fill unitCost from item ─────────────────────────────
  const autoFillCost = (itemId) => {
    const item = items.find(i => i.id === itemId);
    if (item?.cost) setF('unitCost', String(item.cost));
  };

  // ── Validate ─────────────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!form.fromWarehouseId) e.fromWarehouseId = 'اختر المخزن المصدر';
    if (!form.toWarehouseId)   e.toWarehouseId   = 'اختر المخزن الوجهة';
    if (form.fromWarehouseId === form.toWarehouseId)
      e.toWarehouseId = 'لا يمكن التحويل من مخزن إلى نفسه';
    if (!form.itemId)          e.itemId   = 'اختر الصنف';
    if (!form.qty || sn(form.qty) <= 0) e.qty = 'أدخل كمية موجبة';
    if (!form.date)            e.date     = 'التاريخ مطلوب';
    if (form.unitCost === '' || sn(form.unitCost) < 0) e.unitCost = 'أدخل سعر التكلفة';

    // Stock sufficiency check
    if (fromStock !== null && sn(form.qty) > fromStock) {
      e.qty = `الكمية المطلوبة (${sn(form.qty)}) تتجاوز الرصيد المتاح (${fmt(fromStock)})`;
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── Submit ────────────────────────────────────────────────────
  const handleSave = () => {
    if (!validate()) return;

    const transferId = mkId();
    try {
      commitWarehouseTransfer({
        transferId,
        fromWarehouseId: form.fromWarehouseId,
        toWarehouseId:   form.toWarehouseId,
        itemId:          form.itemId,
        qty:             sn(form.qty),
        unitCost:        sn(form.unitCost),
        date:            form.date,
        notes:           form.notes,
        currentUser,
      });

      const fromWH = warehouses.find(w => w.id === form.fromWarehouseId);
      const toWH   = warehouses.find(w => w.id === form.toWarehouseId);
      addLog?.({
        userName:    currentUser,
        action:      'create',
        module:      'warehouse_transfer',
        recordId:    transferId,
        description: `تحويل مخزني: ${selectedItem?.name} × ${sn(form.qty)} من "${fromWH?.name}" إلى "${toWH?.name}"`,
      });

      notify.saved('تحويل مخزني', 'تسجيل');
      setForm(emptyForm());
      setErrors({});
      setPanel(false);
    } catch (err) {
      handleError(err, { context: 'WarehouseTransfer.commit' });
    }
  };

  // ── Filtered history ──────────────────────────────────────────
  const filteredTransfers = useMemo(() => {
    const q  = search.trim().toLowerCase();
    const wts = warehouseTransfers || [];
    return wts
      .filter(t => {
        const item = items.find(i => i.id === t.itemId);
        const matchSearch = !q ||
          (item?.name || '').toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q);
        const matchWH = !whFilter ||
          t.fromWarehouseId === whFilter || t.toWarehouseId === whFilter;
        return matchSearch && matchWH;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [warehouseTransfers, items, search, whFilter]);

  // ── KPIs ─────────────────────────────────────────────────────
  const totalTransfers = warehouseTransfers?.length || 0;
  const totalValue     = (warehouseTransfers || []).reduce((s, t) => s + sn(t.total), 0);

  // ── Warehouse options ─────────────────────────────────────────
  const whOptions = (warehouses || []).map(w => ({
    value: w.id,
    label: w.name,
    sub:   w.type === 'main' ? 'رئيسي' : w.type,
    icon:  w.type === 'main' ? '🏭' : w.type === 'cold' ? '❄️' : '🏪',
  }));

  const itemOptions = items.map(item => ({
    value: item.id,
    label: item.name,
    sub:   item.uom || '',
    icon:  '📦',
  }));

  return (
    <div style={{ padding: '24px 28px', fontFamily: "'Cairo', sans-serif" }}>
      {/* ── Header ── */}
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div className="page-title">🔄 تحويل بين المخازن</div>
          <div className="page-sub">// نقل المخزون بين المخازن بشكل آمن وموثق</div>
        </div>
        <button
          onClick={() => { setForm(emptyForm()); setErrors({}); setPanel(true); }}
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          ＋ تحويل جديد
        </button>
      </div>

      {/* ── KPI strip ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 20 }}>
        {[
          { icon: '🔄', label: 'إجمالي التحويلات', value: totalTransfers, color: 'var(--accent)' },
          { icon: '💰', label: 'إجمالي القيمة المحوّلة', value: fmtC(totalValue), color: 'var(--green)' },
          { icon: '🏭', label: 'عدد المخازن', value: warehouses?.length || 0, color: 'var(--blue)' },
        ].map(k => (
          <div key={k.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 10, padding: '14px 16px', borderTop: `3px solid ${k.color}` }}>
            <div style={{ fontSize: 20, marginBottom: 4 }}>{k.icon}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 700 }}>{k.label}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: k.color, fontFamily: "'Cairo',sans-serif" }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Filters ── */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <input
          className="form-input" placeholder="🔍 بحث بالصنف / رقم التحويل..."
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ flex: 2 }}
        />
        <select className="form-select" value={whFilter} onChange={e => setWhFilter(e.target.value)}
          style={{ flex: 1 }}>
          <option value="">كل المخازن</option>
          {(warehouses || []).map(w => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </div>

      {/* ── History table ── */}
      <div className="card">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--surface2)', borderBottom: '2px solid var(--border)' }}>
              {['التاريخ','الصنف','من مخزن','إلى مخزن','الكمية','القيمة','ملاحظات'].map(h => (
                <th key={h} style={{ padding: '9px 12px', textAlign: 'right', fontSize: 11,
                  fontWeight: 800, color: 'var(--text2)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredTransfers.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: 'var(--text3)' }}>
                لا توجد تحويلات مسجلة
              </td></tr>
            ) : filteredTransfers.map((t, i) => {
              const item  = items.find(ii => ii.id === t.itemId);
              const fromW = warehouses.find(w => w.id === t.fromWarehouseId);
              const toW   = warehouses.find(w => w.id === t.toWarehouseId);
              return (
                <tr key={t.id} style={{ borderBottom: '1px solid var(--border)',
                  background: i % 2 === 0 ? 'transparent' : 'var(--surface2)' }}>
                  <td style={{ padding: '8px 12px', fontSize: 12 }}>{t.date}</td>
                  <td style={{ padding: '8px 12px', fontWeight: 700, fontSize: 13 }}>
                    📦 {item?.name || t.itemId}
                    <div style={{ fontSize: 10, color: 'var(--text3)' }}>{item?.uom}</div>
                  </td>
                  <td style={{ padding: '8px 12px', fontSize: 12, color: 'var(--red)' }}>
                    🏭 {fromW?.name || t.fromWarehouseId}
                  </td>
                  <td style={{ padding: '8px 12px', fontSize: 12, color: 'var(--green)' }}>
                    🏪 {toW?.name || t.toWarehouseId}
                  </td>
                  <td style={{ padding: '8px 12px', fontFamily: "'Cairo',sans-serif", fontWeight: 800 }}>
                    {fmt(t.qty)} {item?.uom}
                  </td>
                  <td style={{ padding: '8px 12px', fontFamily: "'Cairo',sans-serif", color: 'var(--text2)' }}>
                    {fmtC(t.total)}
                  </td>
                  <td style={{ padding: '8px 12px', fontSize: 11, color: 'var(--text3)' }}>
                    {t.notes || '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Slide Panel ── */}
      {panelOpen && (
        <div onClick={e => e.target === e.currentTarget && setPanel(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9000,
            display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: 460, background: 'var(--surface)', height: '100%',
            overflowY: 'auto', boxShadow: '-4px 0 24px rgba(0,0,0,0.2)' }}>

            {/* Panel header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: 'var(--surface2)', position: 'sticky', top: 0, zIndex: 1 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 900 }}>🔄 تحويل مخزني جديد</div>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>
                  // النقل يتم بشكل atomic — لا يوجد فشل جزئي
                </div>
              </div>
              <button onClick={() => setPanel(false)} style={{ background: 'none', border: 'none',
                cursor: 'pointer', fontSize: 18, color: 'var(--text3)' }}>✕</button>
            </div>

            <div style={{ padding: '20px' }}>
              {/* From warehouse */}
              <F label="المخزن المصدر (من)" required error={errors.fromWarehouseId}>
                <SearchableSelect
                  value={form.fromWarehouseId}
                  onChange={id => setF('fromWarehouseId', id)}
                  options={whOptions.filter(w => w.value !== form.toWarehouseId)}
                  placeholder="اختر مخزن المصدر..."
                  icon="🏭"
                  error={errors.fromWarehouseId}
                  clearable
                />
              </F>

              {/* To warehouse */}
              <F label="المخزن الوجهة (إلى)" required error={errors.toWarehouseId}>
                <SearchableSelect
                  value={form.toWarehouseId}
                  onChange={id => setF('toWarehouseId', id)}
                  options={whOptions.filter(w => w.value !== form.fromWarehouseId)}
                  placeholder="اختر مخزن الوجهة..."
                  icon="🏪"
                  error={errors.toWarehouseId}
                  clearable
                />
              </F>

              {/* Same warehouse warning */}
              {form.fromWarehouseId && form.fromWarehouseId === form.toWarehouseId && (
                <div style={{ padding: '8px 12px', borderRadius: 8, marginBottom: 12,
                  background: 'rgba(220,38,38,0.07)', border: '1px solid rgba(220,38,38,0.2)',
                  color: 'var(--red)', fontSize: 12, fontWeight: 700 }}>
                  ⚠️ لا يمكن التحويل من مخزن إلى نفسه
                </div>
              )}

              {/* Item */}
              <F label="الصنف" required error={errors.itemId}>
                <SearchableSelect
                  value={form.itemId}
                  onChange={id => {
                    setF('itemId', id);
                    if (id) autoFillCost(id);
                  }}
                  options={itemOptions}
                  placeholder="🔍 ابحث أو اختر الصنف..."
                  error={errors.itemId}
                  clearable
                />
              </F>

              {/* Stock levels */}
              {form.itemId && (form.fromWarehouseId || form.toWarehouseId) && (
                <div style={{ padding: '10px 14px', borderRadius: 9, marginBottom: 14,
                  background: 'var(--surface2)', border: '1px solid var(--border)',
                  display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {form.fromWarehouseId && (
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 3 }}>
                        رصيد المصدر الحالي
                      </div>
                      <StockBadge qty={fromStock ?? 0} uom={selectedItem?.uom || ''} />
                    </div>
                  )}
                  {form.toWarehouseId && (
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 700, marginBottom: 3 }}>
                        رصيد الوجهة الحالي
                      </div>
                      <StockBadge qty={toStock ?? 0} uom={selectedItem?.uom || ''} />
                    </div>
                  )}
                </div>
              )}

              {/* Qty + Cost */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <F label="الكمية" required error={errors.qty}>
                  <input className="form-input" type="number" min="0.001" step="any"
                    placeholder="0.000" value={form.qty}
                    onChange={e => setF('qty', e.target.value)}
                    style={{ textAlign: 'center', fontWeight: 800,
                      border: errors.qty ? '1.5px solid var(--red)' : undefined }}
                  />
                  {fromStock !== null && sn(form.qty) > 0 && (
                    <div style={{ fontSize: 10, color: sn(form.qty) > fromStock ? 'var(--red)' : 'var(--green)',
                      marginTop: 2, fontWeight: 700 }}>
                      {sn(form.qty) > fromStock
                        ? `⚠️ يتجاوز الرصيد (${fmt(fromStock)})`
                        : `✓ متبقي بعد التحويل: ${fmt(fromStock - sn(form.qty))}`}
                    </div>
                  )}
                </F>
                <F label="سعر التكلفة" required error={errors.unitCost}>
                  <input className="form-input" type="number" min="0" step="any"
                    placeholder="0.00" value={form.unitCost}
                    onChange={e => setF('unitCost', e.target.value)}
                    style={{ textAlign: 'left', fontFamily: "'Cairo',sans-serif" }}
                  />
                </F>
              </div>

              {/* Total preview */}
              {sn(form.qty) > 0 && sn(form.unitCost) > 0 && (
                <div style={{ textAlign: 'left', fontSize: 13, fontWeight: 900,
                  fontFamily: "'Cairo',sans-serif", color: 'var(--accent)', marginBottom: 10 }}>
                  إجمالي: {fmtC(sn(form.qty) * sn(form.unitCost))}
                </div>
              )}

              {/* Date */}
              <F label="التاريخ" required error={errors.date}>
                <input className="form-input" type="date" value={form.date}
                  onChange={e => setF('date', e.target.value)} />
              </F>

              {/* Notes */}
              <F label="ملاحظات">
                <textarea className="form-input" rows={2} placeholder="سبب التحويل (اختياري)"
                  value={form.notes} onChange={e => setF('notes', e.target.value)}
                  style={{ resize: 'none' }} />
              </F>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button onClick={handleSave} className="btn btn-primary" style={{ flex: 1 }}>
                  ✓ تأكيد التحويل
                </button>
                <button onClick={() => setPanel(false)} className="btn btn-ghost">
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

export default withErrorBoundary(WarehouseTransferModule, 'WarehouseTransferModule');
