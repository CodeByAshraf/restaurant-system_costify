// src/components/Toast.jsx
// نظام الإشعارات العالمي — success / error / warning / info
import { useState, useEffect, useCallback, createContext, useContext, useRef } from 'react';

const ToastContext = createContext(null);

const ICONS = { success:'✅', error:'❌', warning:'⚠️', info:'ℹ️' };
const COLORS = {
  success: { bg:'rgba(31,212,160,0.12)',  border:'rgba(31,212,160,0.35)', text:'var(--green)' },
  error:   { bg:'rgba(240,82,82,0.12)',   border:'rgba(240,82,82,0.35)',  text:'var(--red)'   },
  warning: { bg:'rgba(245,166,35,0.12)',  border:'rgba(245,166,35,0.35)', text:'var(--orange)'},
  info:    { bg:'rgba(91,164,245,0.12)',  border:'rgba(91,164,245,0.35)', text:'var(--blue)'  },
};

let _toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current[id]);
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = useCallback((message, type = 'info', duration = 4000) => {
    const id = ++_toastId;
    setToasts(prev => [...prev.slice(-4), { id, message, type, visible: true }]);
    if (duration > 0) {
      timers.current[id] = setTimeout(() => dismiss(id), duration);
    }
    return id;
  }, [dismiss]);

  // helpers
  toast.success = (msg, d) => toast(msg, 'success', d);
  toast.error   = (msg, d) => toast(msg, 'error',   d ?? 6000);
  toast.warning = (msg, d) => toast(msg, 'warning', d);
  toast.info    = (msg, d) => toast(msg, 'info',    d);

  useEffect(() => {
    const curr = timers.current;
    return () => Object.values(curr).forEach(clearTimeout);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Container */}
      <div style={{
        position: 'fixed', bottom: 24, left: 24, zIndex: 9999,
        display: 'flex', flexDirection: 'column-reverse', gap: 10,
        pointerEvents: 'none',
        maxWidth: 380,
      }}>
        {toasts.map(t => {
          const c = COLORS[t.type] || COLORS.info;
          return (
            <div key={t.id} style={{
              display: 'flex', alignItems: 'flex-start', gap: 10,
              padding: '12px 14px',
              background: 'var(--surface)',
              border: `1px solid ${c.border}`,
              borderRight: `4px solid ${c.text}`,
              borderRadius: 12,
              boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
              pointerEvents: 'all',
              animation: 'toastIn 0.25s ease',
              fontFamily: 'Cairo, sans-serif',
              direction: 'rtl',
              maxWidth: 380,
            }}>
              <span style={{ fontSize: 18, flexShrink: 0, lineHeight: 1.3 }}>{ICONS[t.type]}</span>
              <div style={{ flex: 1, fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>
                {t.message}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text3)',
                  fontSize:16, lineHeight:1, flexShrink:0, padding:'0 2px', marginTop:1 }}>
                ✕
              </button>
            </div>
          );
        })}
      </div>
      <style>{`
        @keyframes toastIn {
          from { opacity:0; transform:translateX(-20px); }
          to   { opacity:1; transform:translateX(0); }
        }
      `}</style>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
