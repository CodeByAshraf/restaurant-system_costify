import { useEffect, useRef } from 'react';

/**
 * SlidePanel — لوحة منزلقة من اليسار (RTL = يفتح من اليمين بصرياً)
 * Props:
 *   open       — boolean
 *   onClose    — fn
 *   title      — string
 *   subtitle   — string (optional)
 *   icon       — string emoji (optional)
 *   width      — number px (default 480)
 *   children
 */
export default function SlidePanel({ open, onClose, title, subtitle, icon = "✦", width = 480, children }) {
  const panelRef = useRef(null);

  // ESC يغلق
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && open) onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // lock body scroll
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <>
      {/* ── Backdrop ── */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(0,0,0,0.45)',
          backdropFilter: open ? 'blur(3px)' : 'none',
          WebkitBackdropFilter: open ? 'blur(3px)' : 'none',
          opacity: open ? 1 : 0,
          pointerEvents: open ? 'auto' : 'none',
          transition: 'opacity 0.28s ease, backdrop-filter 0.28s ease',
        }}
      />

      {/* ── Panel ── */}
      <div
        ref={panelRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: Math.min(width, window.innerWidth),
          height: '100vh',
          zIndex: 1001,
          background: 'var(--surface)',
          borderRight: '1px solid var(--border2)',
          boxShadow: open ? '-8px 0 48px rgba(0,0,0,0.5)' : 'none',
          display: 'flex',
          flexDirection: 'column',
          transform: open ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.32s cubic-bezier(0.32, 0.72, 0, 1), box-shadow 0.28s ease',
          willChange: 'transform',
          overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '20px 24px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexShrink: 0,
          background: 'var(--surface)',
          position: 'sticky', top: 0, zIndex: 2,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40, height: 40,
              borderRadius: 10,
              background: 'linear-gradient(135deg, rgba(245,166,35,0.2), rgba(245,166,35,0.05))',
              border: '1px solid rgba(245,166,35,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, flexShrink: 0,
            }}>{icon}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)', lineHeight: 1.2 }}>{title}</div>
              {subtitle && <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2, fontFamily: 'Cairo,sans-serif' }}>{subtitle}</div>}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 30, height: 30, borderRadius: 8,
              background: 'var(--surface2)', border: '1px solid var(--border)',
              color: 'var(--text2)', cursor: 'pointer', fontSize: 16,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.15s', flexShrink: 0,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface3)'; e.currentTarget.style.color = 'var(--text)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--surface2)'; e.currentTarget.style.color = 'var(--text2)'; }}
          >✕</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, padding: '20px 24px 32px', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </>
  );
}
