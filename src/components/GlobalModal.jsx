// src/components/GlobalModal.jsx
// ══════════════════════════════════════════════════════════════════════════
//  GlobalModal — نظام المودال الموحد لـ Costify POS
//  يستبدل window.alert + window.confirm بالكامل
//  يدعم: alert | confirm | success | error | warning | popup-blocker
// ══════════════════════════════════════════════════════════════════════════

import {
  useState, useCallback, useEffect, useRef,
  createContext, useContext,
} from 'react';

// ── Context ───────────────────────────────────────────────────────────────
const ModalContext = createContext(null);

// ── Config ────────────────────────────────────────────────────────────────
const TYPES = {
  success: {
    icon:        '✅',
    accent:      '#16a34a',
    bg:          'rgba(22,163,74,0.08)',
    border:      'rgba(22,163,74,0.25)',
    btnColor:    '#16a34a',
    btnHover:    '#15803d',
    label:       'نجاح',
  },
  error: {
    icon:        '❌',
    accent:      '#dc2626',
    bg:          'rgba(220,38,38,0.07)',
    border:      'rgba(220,38,38,0.25)',
    btnColor:    '#dc2626',
    btnHover:    '#b91c1c',
    label:       'خطأ',
  },
  warning: {
    icon:        '⚠️',
    accent:      '#d97706',
    bg:          'rgba(217,119,6,0.07)',
    border:      'rgba(217,119,6,0.25)',
    btnColor:    '#d97706',
    btnHover:    '#b45309',
    label:       'تحذير',
  },
  info: {
    icon:        'ℹ️',
    accent:      '#2563eb',
    bg:          'rgba(37,99,235,0.07)',
    border:      'rgba(37,99,235,0.25)',
    btnColor:    '#2563eb',
    btnHover:    '#1d4ed8',
    label:       'معلومة',
  },
  confirm: {
    icon:        '❓',
    accent:      '#7c3aed',
    bg:          'rgba(124,58,237,0.07)',
    border:      'rgba(124,58,237,0.25)',
    btnColor:    '#7c3aed',
    btnHover:    '#6d28d9',
    label:       'تأكيد',
  },
  delete: {
    icon:        '🗑️',
    accent:      '#dc2626',
    bg:          'rgba(220,38,38,0.07)',
    border:      'rgba(220,38,38,0.25)',
    btnColor:    '#dc2626',
    btnHover:    '#b91c1c',
    label:       'حذف',
  },
  popup: {
    icon:        '🪟',
    accent:      '#0891b2',
    bg:          'rgba(8,145,178,0.07)',
    border:      'rgba(8,145,178,0.25)',
    btnColor:    '#0891b2',
    btnHover:    '#0e7490',
    label:       'نوافذ منبثقة',
  },
};

// ── Single Modal Component ────────────────────────────────────────────────
function ModalDialog({ modal, onClose }) {
  const [loading,  setLoading]  = useState(false);
  const [visible,  setVisible]  = useState(false);
  const confirmRef = useRef(null);

  const cfg = TYPES[modal.type] || TYPES.info;

  // Animate in
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // ESC to close
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') handleCancel();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []); // eslint-disable-line

  // Focus confirm button
  useEffect(() => {
    if (confirmRef.current) confirmRef.current.focus();
  }, []);

  const handleConfirm = async () => {
    if (loading) return;
    if (modal.onConfirm) {
      const result = modal.onConfirm();
      if (result instanceof Promise) {
        setLoading(true);
        try { await result; } finally { setLoading(false); }
      }
    }
    onClose();
  };

  const handleCancel = () => {
    if (loading) return;
    modal.onCancel?.();
    onClose();
  };

  const isConfirm = ['confirm', 'delete'].includes(modal.type);

  return (
    <div
      onClick={e => e.target === e.currentTarget && handleCancel()}
      style={{
        position:       'fixed',
        inset:          0,
        background:     visible ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0)',
        backdropFilter: visible ? 'blur(3px)' : 'none',
        zIndex:         10000,
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        padding:        20,
        transition:     'background 0.2s, backdrop-filter 0.2s',
        fontFamily:     "'Cairo', sans-serif",
        direction:      'rtl',
      }}
    >
      <div style={{
        background:   'var(--surface, #1e1e2e)',
        borderRadius: 16,
        padding:      '28px 28px 24px',
        maxWidth:     modal.wide ? 520 : 420,
        width:        '100%',
        border:       `1px solid ${cfg.border}`,
        borderTop:    `4px solid ${cfg.accent}`,
        boxShadow:    '0 24px 64px rgba(0,0,0,0.5)',
        transform:    visible ? 'scale(1) translateY(0)' : 'scale(0.92) translateY(16px)',
        opacity:      visible ? 1 : 0,
        transition:   'transform 0.22s cubic-bezier(.34,1.56,.64,1), opacity 0.18s ease',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 18 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0,
            background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, border: `1px solid ${cfg.border}`,
          }}>
            {cfg.icon}
          </div>
          <div style={{ flex: 1 }}>
            {modal.title && (
              <div style={{
                fontSize: 16, fontWeight: 900, color: 'var(--text, #e2e8f0)',
                marginBottom: 6, lineHeight: 1.3,
              }}>
                {modal.title}
              </div>
            )}
            <div style={{
              fontSize:   13,
              color:      modal.title ? 'var(--text2, #94a3b8)' : 'var(--text, #e2e8f0)',
              fontWeight: modal.title ? 500 : 700,
              lineHeight: 1.7,
              whiteSpace: 'pre-wrap',
            }}>
              {modal.message}
            </div>
          </div>
          {/* Close X */}
          <button
            onClick={handleCancel}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text3, #475569)', fontSize: 18, lineHeight: 1,
              padding: '2px 4px', borderRadius: 6, flexShrink: 0,
            }}
          >✕</button>
        </div>

        {/* Extra content slot */}
        {modal.content && (
          <div style={{
            padding:    '10px 14px',
            borderRadius: 9,
            background: 'var(--surface2, #252537)',
            border:     '1px solid var(--border, #2d2d45)',
            marginBottom: 16,
            fontSize:   12,
            color:      'var(--text2, #94a3b8)',
            lineHeight: 1.7,
          }}>
            {modal.content}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          {isConfirm && (
            <button
              onClick={handleCancel}
              disabled={loading}
              style={{
                padding:    '9px 20px',
                borderRadius: 9,
                border:     '1px solid var(--border2, #3d3d55)',
                background: 'var(--surface2, #252537)',
                color:      'var(--text2, #94a3b8)',
                fontFamily: "'Cairo', sans-serif",
                fontSize:   13,
                fontWeight: 700,
                cursor:     'pointer',
              }}
            >
              {modal.cancelLabel || 'إلغاء'}
            </button>
          )}

          <button
            ref={confirmRef}
            onClick={handleConfirm}
            disabled={loading}
            style={{
              padding:    '9px 24px',
              borderRadius: 9,
              border:     'none',
              background: loading
                ? 'var(--surface2, #252537)'
                : `linear-gradient(135deg, ${cfg.btnColor}, ${cfg.btnHover})`,
              color:      loading ? 'var(--text3, #475569)' : '#fff',
              fontFamily: "'Cairo', sans-serif",
              fontSize:   13,
              fontWeight: 800,
              cursor:     loading ? 'not-allowed' : 'pointer',
              boxShadow:  loading ? 'none' : `0 2px 12px ${cfg.accent}55`,
              minWidth:   88,
              display:    'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap:        6,
              transition: 'opacity 0.15s',
            }}
          >
            {loading ? (
              <>
                <span style={{ animation: 'spin 0.8s linear infinite', display: 'inline-block' }}>⏳</span>
                جارٍ...
              </>
            ) : (
              modal.confirmLabel || (isConfirm ? 'تأكيد' : 'حسناً')
            )}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  PROVIDER
// ══════════════════════════════════════════════════════════════════════════
let _modalId = 0;

export function ModalProvider({ children }) {
  const [stack, setStack] = useState([]);

  const open = useCallback((config) => {
    const id = ++_modalId;
    setStack(prev => [...prev, { id, ...config }]);
    return id;
  }, []);

  const close = useCallback((id) => {
    setStack(prev => prev.filter(m => m.id !== id));
  }, []);

  // ── Public API ──────────────────────────────────────────────────────────
  const modal = {
    // Simple alert — just message + OK
    alert: (message, opts = {}) => open({
      type:    opts.type || 'info',
      title:   opts.title,
      message,
      content: opts.content,
      wide:    opts.wide,
      confirmLabel: opts.confirmLabel || 'حسناً',
    }),

    // Confirmation — two buttons
    confirm: ({ title, message, onConfirm, onCancel, confirmLabel, cancelLabel, type, content, wide } = {}) => open({
      type:         type || 'confirm',
      title,
      message,
      content,
      wide,
      onConfirm,
      onCancel,
      confirmLabel: confirmLabel || 'تأكيد',
      cancelLabel:  cancelLabel  || 'إلغاء',
    }),

    // Shortcuts
    success: (message, opts = {}) => open({ type:'success', title: opts.title || 'تم بنجاح', message, ...opts }),
    error:   (message, opts = {}) => open({ type:'error',   title: opts.title || 'حدث خطأ',  message, ...opts }),
    warning: (message, opts = {}) => open({ type:'warning', title: opts.title || 'تحذير',    message, ...opts }),

    // Delete confirmation with red styling
    confirmDelete: ({ title, message, onConfirm, itemName, cancelLabel } = {}) => open({
      type:         'delete',
      title:        title || 'تأكيد الحذف',
      message:      message || (itemName ? `هل تريد حذف "${itemName}"؟` : 'هل تريد حذف هذا العنصر؟'),
      onConfirm,
      confirmLabel: 'حذف',
      cancelLabel:  cancelLabel || 'إلغاء',
    }),

    // Popup blocker notice
    popupBlocked: () => open({
      type:    'popup',
      title:   'النوافذ المنبثقة محظورة',
      message: 'يرجى السماح بالنوافذ المنبثقة في إعدادات المتصفح لهذا الموقع، ثم المحاولة مرة أخرى.',
      content: 'Chrome: عنوان الصفحة ← أيقونة الحظر ← السماح بالنوافذ المنبثقة',
      confirmLabel: 'حسناً',
    }),
  };

  return (
    <ModalContext.Provider value={modal}>
      {children}
      {stack.map(m => (
        <ModalDialog key={m.id} modal={m} onClose={() => close(m.id)} />
      ))}
    </ModalContext.Provider>
  );
}

// ══════════════════════════════════════════════════════════════════════════
//  HOOK
// ══════════════════════════════════════════════════════════════════════════
export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModal must be used inside <ModalProvider>');
  return ctx;
}
