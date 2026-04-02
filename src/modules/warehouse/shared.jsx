/**
 * warehouse/shared.jsx
 * ─────────────────────────────────────────────────────────────────
 * Micro-components and constants shared across ALL warehouse tabs.
 * Extracted from WarehouseModule.jsx to break the God-file.
 *
 * SAFE TO IMPORT FROM:
 *   InboundTab, OutboundTab, SuppliersTab, InventoryTab, StockReportTab
 * ─────────────────────────────────────────────────────────────────
 */

// ── Field wrapper ─────────────────────────────────────────────────
export function F({ label, required, error, span, children }) {
  return (
    <div style={{ gridColumn: span ? `span ${span}` : undefined, marginBottom: 12 }}>
      {label && (
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)',
          marginBottom: 4, display: 'flex', gap: 4 }}>
          {label}
          {required && <span style={{ color: 'var(--red)' }}>*</span>}
        </div>
      )}
      {children}
      {error && (
        <div style={{ fontSize: 10, color: 'var(--red)', marginTop: 3, fontWeight: 600 }}>
          {error}
        </div>
      )}
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────
export function Badge({ text, color = 'blue' }) {
  const map = {
    blue:   { bg: 'rgba(37,99,235,0.1)',   color: 'var(--blue)'   },
    green:  { bg: 'rgba(22,163,74,0.1)',   color: 'var(--green)'  },
    red:    { bg: 'rgba(220,38,38,0.1)',   color: 'var(--red)'    },
    orange: { bg: 'rgba(234,88,12,0.1)',   color: 'var(--orange)' },
    purple: { bg: 'rgba(124,58,237,0.1)',  color: 'var(--accent)' },
    gray:   { bg: 'rgba(100,116,139,0.1)', color: 'var(--text3)'  },
  };
  const style = map[color] || map.blue;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '3px 9px', borderRadius: 7, fontSize: 11, fontWeight: 800,
      background: style.bg, color: style.color,
      border: `1px solid ${style.bg}`,
    }}>
      {text}
    </span>
  );
}

// ── KPI summary row ───────────────────────────────────────────────
export function KpiRow({ kpis }) {
  const colorMap = {
    blue:   ['rgba(37,99,235,0.08)',   'rgba(37,99,235,0.2)',   'var(--blue)'   ],
    green:  ['rgba(22,163,74,0.08)',   'rgba(22,163,74,0.2)',   'var(--green)'  ],
    red:    ['rgba(220,38,38,0.08)',   'rgba(220,38,38,0.2)',   'var(--red)'    ],
    orange: ['rgba(234,88,12,0.08)',   'rgba(234,88,12,0.2)',   'var(--orange)' ],
    purple: ['rgba(124,58,237,0.08)',  'rgba(124,58,237,0.2)',  'var(--accent)' ],
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${kpis.length},1fr)`,
      gap: 10, marginBottom: 16 }}>
      {kpis.map(k => {
        const [bg, border, textColor] = colorMap[k.color] || colorMap.blue;
        return (
          <div key={k.label} style={{ padding: '12px 16px', borderRadius: 10,
            background: bg, border: `1px solid ${border}` }}>
            <div style={{ fontSize: 20, marginBottom: 4 }}>{k.icon}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 700,
              marginBottom: 3 }}>{k.label}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: textColor,
              fontFamily: "'Cairo',sans-serif" }}>{k.value}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── Inventory status badge (InventoryTab only, small) ─────────────
export function InvBadge({ status }) {
  const map = {
    open:   { label: '🔓 مفتوح',   color: 'var(--green)'  },
    locked: { label: '🔒 مقفول',   color: 'var(--orange)' },
    draft:  { label: '📝 مسودة',   color: 'var(--text3)'  },
  };
  const s = map[status] || map.draft;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, color: s.color }}>{s.label}</span>
  );
}


// ── Month names (Arabic) ─────────────────────────────────────────
export const MONTH_NAMES_AR = [
  'يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر',
];

// ── Format YYYY-M or YYYY-MM → "شهر سنة" ─────────────────────────
export function fmtYM(ym) {
  if (!ym) return '—';
  const parts = String(ym).split('-');
  const y = parts[0];
  const m = parseInt(parts[1], 10);
  if (!y || isNaN(m) || m < 1 || m > 12) return String(ym);
  return `${MONTH_NAMES_AR[m - 1]} ${y}`;
}

// ── Line key generator (for GRN and Issue line tables) ────────────
export const mkLineKey  = () => `L${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
export const emptyLine  = () => ({ _key: mkLineKey(), itemId: '', qty: '', unitCost: '', uom: '' });
