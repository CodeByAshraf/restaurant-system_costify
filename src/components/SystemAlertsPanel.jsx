// src/components/SystemAlertsPanel.jsx
// ══════════════════════════════════════════════════════════════════════════
//  System Alerts Panel — عرض تنبيهات النظام للمستخدم
//  يظهر كـ badge في الـ Sidebar وـ panel عند الضغط عليه
// ══════════════════════════════════════════════════════════════════════════

import { useState } from 'react';

const SEVERITY_CONFIG = {
  error:   { bg:'rgba(240,82,82,0.08)',   border:'rgba(240,82,82,0.25)',   color:'var(--red)',    icon:'🔴', label:'حرجة' },
  warning: { bg:'rgba(251,146,60,0.08)',  border:'rgba(251,146,60,0.25)',  color:'var(--orange)', icon:'🟡', label:'تحذير' },
  info:    { bg:'rgba(91,164,245,0.08)',  border:'rgba(91,164,245,0.25)',  color:'var(--blue)',   icon:'🔵', label:'معلومة' },
};

const CATEGORY_LABELS = {
  financial: '💰 مالي',
  inventory: '📦 مخزون',
  system:    '⚙️ نظام',
};

// ── Badge صغير للـ Sidebar ──────────────────────────────────────────────
export function AlertsBadge({ criticalCount, warningCount, onClick }) {
  const total = criticalCount + warningCount;
  if (total === 0) return null;

  return (
    <button
      onClick={onClick}
      style={{
        display:        'flex',
        alignItems:     'center',
        gap:            6,
        padding:        '5px 10px',
        background:     criticalCount > 0 ? 'rgba(240,82,82,0.1)' : 'rgba(251,146,60,0.1)',
        border:         `1px solid ${criticalCount > 0 ? 'rgba(240,82,82,0.3)' : 'rgba(251,146,60,0.3)'}`,
        borderRadius:   8,
        cursor:         'pointer',
        width:          '100%',
        fontFamily:     "'Cairo', sans-serif",
        direction:      'rtl',
      }}
    >
      <span style={{ fontSize: 14 }}>{criticalCount > 0 ? '🔴' : '🟡'}</span>
      <span style={{
        fontSize:   11,
        fontWeight: 800,
        color:      criticalCount > 0 ? 'var(--red)' : 'var(--orange)',
        flex:       1,
        textAlign:  'right',
      }}>
        {criticalCount > 0 ? `${criticalCount} تنبيه حرج` : `${warningCount} تحذير`}
      </span>
      <span style={{
        background:   criticalCount > 0 ? 'var(--red)' : 'var(--orange)',
        color:        '#fff',
        fontSize:     10,
        fontWeight:   900,
        padding:      '1px 6px',
        borderRadius: 10,
      }}>
        {total}
      </span>
    </button>
  );
}

// ── Panel كامل لعرض كل الـ alerts ──────────────────────────────────────
export default function SystemAlertsPanel({ alerts, onDismiss, onClose, lastChecked, onRefresh, isChecking }) {
  const [filterCat, setFilterCat] = useState('all');

  const categories = ['all', ...new Set(alerts.map(a => a.category || 'system'))];
  const filtered   = filterCat === 'all' ? alerts : alerts.filter(a => (a.category || 'system') === filterCat);

  return (
    <div style={{
      position:  'fixed',
      inset:     0,
      background:'rgba(0,0,0,0.75)',
      zIndex:    9998,
      display:   'flex',
      alignItems:'flex-start',
      justifyContent:'flex-end',
      padding:   '0 16px',
    }} onClick={e => e.target === e.currentTarget && onClose?.()}>
      <div style={{
        width:         420,
        maxHeight:     '90vh',
        overflowY:     'auto',
        background:    'var(--surface)',
        border:        '1px solid var(--border)',
        borderRadius:  '0 0 14px 14px',
        fontFamily:    "'Cairo', sans-serif",
        direction:     'rtl',
        boxShadow:     '0 8px 32px rgba(0,0,0,0.35)',
      }}>

        {/* Header */}
        <div style={{
          position:    'sticky', top: 0, zIndex: 1,
          display:     'flex', justifyContent:'space-between', alignItems:'center',
          padding:     '14px 18px',
          background:  'var(--surface2)',
          borderBottom:'1px solid var(--border)',
        }}>
          <div>
            <div style={{ fontSize:14, fontWeight:900, color:'var(--text)' }}>
              🔔 تنبيهات النظام
            </div>
            <div style={{ fontSize:10, color:'var(--text3)', marginTop:2, fontFamily:"'Cairo',sans-serif" }}>
              {lastChecked
                ? `آخر فحص: ${lastChecked.toLocaleTimeString('ar-EG')}`
                : 'لم يتم الفحص بعد'}
            </div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <button
              onClick={onRefresh}
              disabled={isChecking}
              style={{
                padding:'5px 10px', background:'var(--surface3)',
                border:'1px solid var(--border)', borderRadius:7,
                color:'var(--text2)', cursor:'pointer', fontSize:12,
                fontFamily:"'Cairo',sans-serif",
                opacity: isChecking ? 0.5 : 1,
              }}
            >
              {isChecking ? '⏳' : '🔄'} تحديث
            </button>
            <button onClick={onClose} style={{
              padding:'5px 10px', background:'transparent',
              border:'1px solid var(--border)', borderRadius:7,
              color:'var(--text3)', cursor:'pointer', fontSize:16,
            }}>✕</button>
          </div>
        </div>

        {/* Category Filter */}
        {categories.length > 2 && (
          <div style={{ display:'flex', gap:6, padding:'10px 18px', borderBottom:'1px solid var(--border)', flexWrap:'wrap' }}>
            {categories.map(cat => (
              <button key={cat} onClick={() => setFilterCat(cat)} style={{
                padding:'3px 10px', borderRadius:20, fontSize:11, fontWeight:700,
                cursor:'pointer', fontFamily:"'Cairo',sans-serif",
                background:  filterCat === cat ? 'var(--accent)' : 'var(--surface2)',
                border:      `1px solid ${filterCat === cat ? 'var(--accent)' : 'var(--border)'}`,
                color:       filterCat === cat ? '#fff' : 'var(--text2)',
              }}>
                {cat === 'all' ? `الكل (${alerts.length})` : CATEGORY_LABELS[cat] || cat}
              </button>
            ))}
          </div>
        )}

        {/* Alerts List */}
        <div style={{ padding:'10px 14px', display:'flex', flexDirection:'column', gap:8 }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign:'center', padding:'32px 16px', color:'var(--text3)' }}>
              <div style={{ fontSize:36, marginBottom:8 }}>✅</div>
              <div style={{ fontSize:13, fontWeight:700, color:'var(--text2)' }}>لا توجد تنبيهات</div>
              <div style={{ fontSize:11, marginTop:4 }}>كل البيانات متسقة وسليمة</div>
            </div>
          ) : filtered.map((alert, i) => {
            const cfg = SEVERITY_CONFIG[alert.severity] || SEVERITY_CONFIG.info;
            return (
              <div key={i} style={{
                background:   cfg.bg,
                border:       `1px solid ${cfg.border}`,
                borderRadius: 10,
                padding:      '10px 14px',
                display:      'flex',
                gap:          10,
                alignItems:   'flex-start',
              }}>
                <span style={{ fontSize:16, flexShrink:0, marginTop:1 }}>{cfg.icon}</span>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:12, fontWeight:800, color:cfg.color, marginBottom:3 }}>
                    {CATEGORY_LABELS[alert.category] || alert.category || 'نظام'}
                    <span style={{
                      fontSize:9, fontWeight:700, marginRight:6, padding:'1px 5px',
                      background:cfg.border, borderRadius:4, color:cfg.color,
                    }}>
                      {cfg.label}
                    </span>
                  </div>
                  <div style={{ fontSize:12, color:'var(--text)', lineHeight:1.6 }}>
                    {alert.message}
                  </div>
                  {alert.meta?.variancePct && (
                    <div style={{ fontSize:10, color:'var(--text3)', marginTop:4, fontFamily:"'Cairo',sans-serif" }}>
                      فارق: {alert.meta.variancePct.toFixed(1)}% |
                      نظري: {safeNum(alert.meta.theoreticalQty).toFixed(2)} |
                      فعلي: {safeNum(alert.meta.actualQty).toFixed(2)}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => onDismiss?.(alert)}
                  title="إخفاء هذا التنبيه"
                  style={{
                    background:'transparent', border:'none', cursor:'pointer',
                    color:'var(--text3)', fontSize:14, flexShrink:0, padding:'2px 4px',
                  }}
                >✕</button>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        {filtered.length > 0 && (
          <div style={{
            padding:    '10px 18px',
            borderTop:  '1px solid var(--border)',
            display:    'flex',
            justifyContent:'space-between',
            alignItems:'center',
            fontSize:   11,
            color:      'var(--text3)',
          }}>
            <span>{filtered.length} تنبيه</span>
            <button onClick={() => filtered.forEach(a => onDismiss?.(a))} style={{
              background:'transparent', border:'1px solid var(--border)',
              borderRadius:6, padding:'3px 10px', cursor:'pointer', fontSize:11,
              color:'var(--text3)', fontFamily:"'Cairo',sans-serif",
            }}>
              إخفاء الكل
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function safeNum(v) { return isFinite(+v) ? +v : 0; }
