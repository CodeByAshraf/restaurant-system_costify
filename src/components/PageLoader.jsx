/**
 * PageLoader — reusable loading states
 *
 * WHY EXTRACTED FROM AppLayout:
 * The old PageLoader was an inline function inside AppLayout with hardcoded
 * inline styles. It was only used in one place.
 *
 * By extracting it:
 * - Any module can show a consistent spinner while fetching data
 * - The design is centrally controlled (one change updates all uses)
 * - Three variants cover the actual use cases in the system
 *
 * VARIANTS:
 *   page    — Full height centered (used by Suspense fallback in AppLayout)
 *   card    — Inside a card/section (used by modules doing async work)
 *   inline  — Small inline spinner (used inside buttons and table cells)
 *
 * USAGE:
 *   <PageLoader />                    // page variant (default)
 *   <PageLoader variant="card" />     // inside a card
 *   <PageLoader variant="inline" />   // inside a button
 *   <PageLoader label="جاري الحفظ..." />
 */

export default function PageLoader({
  variant = 'page',
  label,
  size,
}) {
  // ── Inline variant — just the spinner ───────────────────
  if (variant === 'inline') {
    const s = size || 16;
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        color: 'var(--text3)', fontSize: 12, fontWeight: 600,
      }}>
        <span style={{
          display: 'inline-block',
          width: s, height: s,
          border: `2px solid var(--border2)`,
          borderTopColor: 'var(--accent)',
          borderRadius: '50%',
          animation: 'spin 0.7s linear infinite',
          flexShrink: 0,
        }} />
        {label && <span>{label}</span>}
      </span>
    );
  }

  // ── Card variant — centered within a container ───────────
  if (variant === 'card') {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: 12,
        padding: '48px 24px',
        color: 'var(--text3)',
      }}>
        <div style={{
          width: 28, height: 28,
          border: '2.5px solid var(--border)',
          borderTopColor: 'var(--accent)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <div style={{ fontSize: 12, fontWeight: 700 }}>
          {label || 'جاري التحميل...'}
        </div>
      </div>
    );
  }

  // ── Page variant (default) — full height centered ────────
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: 16,
      minHeight: 320, color: 'var(--text3)',
    }}>
      {/* Spinner */}
      <div style={{ position: 'relative', width: 48, height: 48 }}>
        {/* Outer ring */}
        <div style={{
          position: 'absolute', inset: 0,
          border: '3px solid var(--border)',
          borderRadius: '50%',
        }} />
        {/* Spinning arc */}
        <div style={{
          position: 'absolute', inset: 0,
          border: '3px solid transparent',
          borderTopColor: 'var(--accent)',
          borderRadius: '50%',
          animation: 'spin 0.9s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite',
        }} />
        {/* Inner dot */}
        <div style={{
          position: 'absolute',
          top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 6, height: 6,
          background: 'var(--accent)',
          borderRadius: '50%',
          opacity: 0.6,
        }} />
      </div>

      {/* Label */}
      <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.02em' }}>
        {label || 'جاري التحميل...'}
      </div>
    </div>
  );
}

/**
 * SkeletonRow — placeholder for table rows while loading
 *
 * WHY: A content-shaped placeholder reduces perceived load time.
 * The user sees the table structure before data arrives, which
 * feels faster than a spinner replacing the whole table.
 *
 * USAGE:
 *   <tbody>
 *     {isLoading
 *       ? Array.from({length: 5}, (_, i) => <SkeletonRow key={i} cols={6} />)
 *       : rows.map(r => <tr>...</tr>)
 *     }
 *   </tbody>
 */
export function SkeletonRow({ cols = 4 }) {
  return (
    <tr>
      {Array.from({ length: cols }, (_, i) => (
        <td key={i} style={{ padding: '12px 14px' }}>
          <div style={{
            height: 14,
            background: 'linear-gradient(90deg, var(--surface2) 25%, var(--surface3) 50%, var(--surface2) 75%)',
            backgroundSize: '200% 100%',
            borderRadius: 6,
            animation: 'shimmer 1.4s infinite',
            width: i === 0 ? '70%' : i === cols - 1 ? '40%' : '90%',
          }} />
        </td>
      ))}
    </tr>
  );
}

/**
 * SkeletonCard — placeholder for KPI/summary cards
 */
export function SkeletonCard() {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 14,
      padding: '17px 20px',
    }}>
      <div style={{
        height: 12, width: '60%', marginBottom: 10,
        background: 'linear-gradient(90deg, var(--surface2) 25%, var(--surface3) 50%, var(--surface2) 75%)',
        backgroundSize: '200% 100%',
        borderRadius: 6, animation: 'shimmer 1.4s infinite',
      }} />
      <div style={{
        height: 24, width: '80%',
        background: 'linear-gradient(90deg, var(--surface2) 25%, var(--surface3) 50%, var(--surface2) 75%)',
        backgroundSize: '200% 100%',
        borderRadius: 6, animation: 'shimmer 1.4s infinite 0.1s',
      }} />
    </div>
  );
}
