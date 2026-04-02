/**
 * src/modules/DatabaseSettings.jsx
 * Database Connection Manager — Costify POS
 *
 * Allows configuring SQL Server connection from the UI.
 * No code changes or server restarts needed.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useModal } from '../components/GlobalModal';
import { withErrorBoundary } from '../components/ErrorBoundary';

// ── API base URL (Vite proxy or direct) ───────────────────────────────────────
const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json().catch(() => ({ ok: false, message: 'Invalid server response' }));
  return { status: res.status, ...json };
}

// ── Field component ───────────────────────────────────────────────────────────
function Field({ label, hint, required, error, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{
        display: 'block', fontSize: 12, fontWeight: 700,
        color: 'var(--text2)', marginBottom: 6,
      }}>
        {label}
        {required && <span style={{ color: 'var(--red)', marginRight: 3 }}>*</span>}
        {hint && (
          <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text3)', marginRight: 6 }}>
            ({hint})
          </span>
        )}
      </label>
      {children}
      {error && (
        <div style={{ fontSize: 11, color: 'var(--red)', marginTop: 4, display: 'flex', gap: 4 }}>
          <span>⚠</span><span>{error}</span>
        </div>
      )}
    </div>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    connected:      { color: 'var(--green)',  bg: 'rgba(31,212,160,0.1)',  icon: '●', label: 'متصل' },
    connecting:     { color: 'var(--blue)',   bg: 'rgba(91,164,245,0.1)',  icon: '◌', label: 'جاري الاتصال...' },
    error:          { color: 'var(--red)',    bg: 'rgba(240,82,82,0.1)',   icon: '✕', label: 'خطأ في الاتصال' },
    not_configured: { color: 'var(--text3)',  bg: 'var(--surface2)',       icon: '○', label: 'غير مهيأ' },
  };
  const s = map[status] || map.not_configured;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '3px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700,
      background: s.bg, color: s.color,
    }}>
      <span style={{ fontSize: 10, animation: status === 'connecting' ? 'spin 1s linear infinite' : 'none' }}>
        {s.icon}
      </span>
      {s.label}
    </span>
  );
}

// ── Toast component ───────────────────────────────────────────────────────────
function Toast({ toasts, dismiss }) {
  const colors = {
    success: { bg: 'rgba(31,212,160,0.12)',  border: 'rgba(31,212,160,0.4)',  text: 'var(--green)' },
    error:   { bg: 'rgba(240,82,82,0.12)',   border: 'rgba(240,82,82,0.4)',   text: 'var(--red)'   },
    info:    { bg: 'rgba(91,164,245,0.12)',  border: 'rgba(91,164,245,0.4)',  text: 'var(--blue)'  },
  };
  return (
    <div style={{
      position: 'fixed', bottom: 24, left: 24, zIndex: 9999,
      display: 'flex', flexDirection: 'column-reverse', gap: 10,
      pointerEvents: 'none', maxWidth: 400,
    }}>
      {toasts.map(t => {
        const c = colors[t.type] || colors.info;
        return (
          <div key={t.id} style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            padding: '12px 14px', background: 'var(--surface)',
            border: `1px solid ${c.border}`, borderRight: `4px solid ${c.text}`,
            borderRadius: 12, boxShadow: '0 8px 28px rgba(0,0,0,0.3)',
            pointerEvents: 'all', animation: 'toastIn 0.25s ease',
            fontFamily: 'Cairo, sans-serif', direction: 'rtl',
          }}>
            <span style={{ fontSize: 18, flexShrink: 0, lineHeight: 1.3 }}>
              {t.type === 'success' ? '✅' : t.type === 'error' ? '❌' : 'ℹ️'}
            </span>
            <div style={{ flex: 1, fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>
              {t.message}
            </div>
            <button onClick={() => dismiss(t.id)} style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text3)', fontSize: 16, flexShrink: 0,
            }}>✕</button>
          </div>
        );
      })}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
function DatabaseSettings() {
  const [form, setForm] = useState({
    server:                 '',
    instance:               '',
    port:                   '1433',
    database:               '',
    user:                   '',
    password:               '',
    trustServerCertificate: true,
    encrypt:                true,
  });
  const modal = useModal();

  const [errors,       setErrors]       = useState({});
  const [dbStatus,     setDbStatus]     = useState(null);      // from server
  const [testing,      setTesting]      = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [toasts,       setToasts]       = useState([]);
  const [loadingCfg,   setLoadingCfg]   = useState(true);
  const [testResult,   setTestResult]   = useState(null);      // { ok, message }

  const toastTimers = useRef({});
  useEffect(() => {
    const timers = toastTimers.current;
    return () => Object.values(timers).forEach(clearTimeout);
  }, []);

  let _toastId = 0;

  const toast = useCallback((message, type = 'info', duration = 5000) => {
    const id = ++_toastId;
    setToasts(prev => [...prev.slice(-3), { id, message, type }]);
    if (duration > 0) {
      toastTimers.current[id] = setTimeout(() => {
        setToasts(p => p.filter(t => t.id !== id));
        delete toastTimers.current[id];
      }, duration);
    }
  }, []);

  const dismissToast = (id) => setToasts(p => p.filter(t => t.id !== id));

  // ── Load existing config & status on mount ────────────────────────────────
  const loadStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/settings/db-status');
      setDbStatus(res);
    } catch {
      setDbStatus({ status: 'error', configured: false });
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoadingCfg(true);
    try {
      const res = await apiFetch('/api/settings/db-config');
      if (res.ok && res.config) {
        setForm(f => ({
          ...f,
          server:                 res.config.server   || '',
          instance:               res.config.instance || '',
          port:                   String(res.config.port || 1433),
          database:               res.config.database || '',
          user:                   res.config.user     || '',
          trustServerCertificate: !!res.config.trustServerCertificate,
          encrypt:                res.config.encrypt  !== false,
          password:               '', // never returned from server
        }));
      }
    } catch { /* no config yet */ }
    setLoadingCfg(false);
  }, []);

  useEffect(() => {
    loadStatus();
    loadConfig();
    // Poll status every 10 seconds
    const interval = setInterval(loadStatus, 10_000);
    return () => clearInterval(interval);
  }, [loadStatus, loadConfig]);

  // ── Form helpers ──────────────────────────────────────────────────────────
  const set = (field, value) => {
    setForm(f => ({ ...f, [field]: value }));
    setErrors(e => ({ ...e, [field]: '' }));
    setTestResult(null);
  };

  const validate = () => {
    const e = {};
    if (!form.server.trim())   e.server   = 'Server/Host مطلوب';
    if (!form.database.trim()) e.database = 'Database Name مطلوب';
    if (!form.user.trim())     e.user     = 'Username مطلوب';
    if (!form.password && dbStatus?.status !== 'connected')
      e.password = 'Password مطلوب';
    if (form.port && (isNaN(form.port) || +form.port < 1 || +form.port > 65535))
      e.port = 'Port يجب أن يكون بين 1 و 65535';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── Test connection ───────────────────────────────────────────────────────
  const handleTest = async () => {
    if (!validate()) return;
    setTesting(true);
    setTestResult(null);

    try {
      const res = await apiFetch('/api/settings/test-db-config', {
        method: 'POST',
        body:   JSON.stringify(form),
      });

      if (res.ok) {
        setTestResult({ ok: true,  message: res.message });
        toast(res.message, 'success');
      } else {
        setTestResult({ ok: false, message: res.message });
        toast(res.message, 'error', 8000);
      }
    } catch (err) {
      const msg = 'Cannot reach API server — is the backend running?';
      setTestResult({ ok: false, message: msg });
      toast(msg, 'error', 8000);
    } finally {
      setTesting(false);
    }
  };

  // ── Save & apply ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    setTestResult(null);

    try {
      const res = await apiFetch('/api/settings/save-db-config', {
        method: 'POST',
        body:   JSON.stringify(form),
      });

      if (res.ok) {
        toast(`✅ ${res.message}`, 'success', 7000);
        await loadStatus();
        // Clear password field after save
        setForm(f => ({ ...f, password: '' }));
      } else if (res.status === 400 && res.code === 'CONNECTION_FAILED') {
        toast(`❌ ${res.message}`, 'error', 10000);
        setTestResult({ ok: false, message: res.message });
      } else {
        toast(res.message || 'حدث خطأ غير متوقع', 'error', 8000);
      }
    } catch (err) {
      toast('Cannot reach API server — is the backend running?', 'error', 8000);
    } finally {
      setSaving(false);
    }
  };

  // ── Reset config ──────────────────────────────────────────────────────────
  const handleReset = async () => {
    modal.confirm({
      title: 'حذف الإعدادات',
      message: 'سيتم حذف إعدادات قاعدة البيانات الحالية.',
      type: 'warning',
      confirmLabel: 'حذف',
      onConfirm: async () => {
        try {
          const res = await apiFetch('/api/settings/db-config', { method: 'DELETE' });
          if (res.ok) {
            toast('تم حذف الإعدادات — التطبيق في وضع الإعداد', 'info');
            setDbStatus({ status: 'not_configured', configured: false });
            setForm({ server:'', instance:'', port:'1433', database:'', user:'', password:'', trustServerCertificate:true, encrypt:true });
          }
        } catch {
          toast('فشل حذف الإعدادات', 'error');
        }
      },
    });
  };

  // ── Input style ───────────────────────────────────────────────────────────
  const inputStyle = (field) => ({
    width: '100%', padding: '10px 12px', borderRadius: 9, fontSize: 13,
    fontFamily: 'Cairo,sans-serif', boxSizing: 'border-box',
    background: 'var(--surface2)', color: 'var(--text)',
    border: `1px solid ${errors[field] ? 'var(--red)' : 'var(--border2)'}`,
    outline: 'none', transition: 'border-color 0.15s',
  });

  const btnStyle = (primary, disabled) => ({
    padding: '10px 20px', borderRadius: 9, border: 'none',
    fontFamily: 'Cairo, sans-serif', fontWeight: 800, fontSize: 13,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1, transition: 'all 0.15s',
    display: 'flex', alignItems: 'center', gap: 7,
    background: primary
      ? 'linear-gradient(135deg, var(--accent), var(--accent2))'
      : 'var(--surface2)',
    color: primary ? 'var(--surface)' : 'var(--text2)',
    boxShadow: primary && !disabled ? '0 2px 12px rgba(245,166,35,0.25)' : 'none',
  });

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @keyframes spin { to { transform:rotate(360deg); } }
        @keyframes toastIn { from{opacity:0;transform:translateX(-16px)} to{opacity:1;transform:translateX(0)} }
        .db-input:focus { border-color: var(--accent) !important; box-shadow: 0 0 0 3px rgba(245,166,35,0.12); }
        .db-toggle { position:relative; display:inline-block; width:44px; height:24px; }
        .db-toggle input { opacity:0; width:0; height:0; }
        .db-slider { position:absolute; cursor:pointer; inset:0; background:var(--surface3); border-radius:24px; transition:.25s; }
        .db-slider:before { content:''; position:absolute; height:18px; width:18px; left:3px; bottom:3px; background:#fff; border-radius:50%; transition:.25s; }
        .db-toggle input:checked + .db-slider { background:var(--accent); }
        .db-toggle input:checked + .db-slider:before { transform:translateX(20px); }
      `}</style>

      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="page-header" style={{ marginBottom: 24 }}>
          <div>
            <div className="page-title">🗄️ إعداد قاعدة البيانات</div>
            <div className="page-sub">// SQL Server Connection Manager — Costify POS</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {dbStatus && <StatusBadge status={dbStatus.status} />}
            <button onClick={loadStatus} style={{
              padding: '6px 12px', borderRadius: 7,
              border: '1px solid var(--border)', background: 'var(--surface2)',
              color: 'var(--text3)', cursor: 'pointer', fontSize: 12,
              fontFamily: 'Cairo,sans-serif',
            }}>🔄 تحديث</button>
          </div>
        </div>

        {/* ── DB Error banner ─────────────────────────────────────────────── */}
        {dbStatus?.lastError && dbStatus.status !== 'connected' && (
          <div style={{
            padding: '12px 16px', borderRadius: 10, marginBottom: 20,
            background: 'rgba(240,82,82,0.08)', border: '1px solid rgba(240,82,82,0.25)',
            display: 'flex', gap: 10, alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: 18, flexShrink: 0 }}>⚠️</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--red)', marginBottom: 2 }}>
                خطأ في الاتصال بقاعدة البيانات
              </div>
              <div style={{ fontSize: 12, color: 'var(--text2)', fontFamily: 'Cairo,sans-serif', lineHeight: 1.5 }}>
                {dbStatus.lastError}
              </div>
            </div>
          </div>
        )}

        {/* ── Setup notice when not configured ──────────────────────────── */}
        {dbStatus && !dbStatus.configured && (
          <div style={{
            padding: '16px 20px', borderRadius: 12, marginBottom: 24,
            background: 'rgba(91,164,245,0.08)', border: '1px solid rgba(91,164,245,0.25)',
            display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: 24, flexShrink: 0 }}>🛠️</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--blue)', marginBottom: 4 }}>
                الإعداد الأولي مطلوب
              </div>
              <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.6 }}>
                أدخل بيانات اتصال SQL Server الخاص بك أدناه.
                سيتم اختبار الاتصال قبل الحفظ، ويتم تطبيق الإعدادات فوراً بدون إعادة تشغيل الخادم.
              </div>
            </div>
          </div>
        )}

        {/* ── Form card ──────────────────────────────────────────────────── */}
        <div className="card">
          {loadingCfg ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text3)' }}>
              <div style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
              <div style={{ fontSize: 13 }}>جاري تحميل الإعدادات...</div>
            </div>
          ) : (
            <>
              {/* ── Section: Server ─────────────────────────────────────── */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                  🖥️ معلومات الخادم
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <Field label="Server / Host" required error={errors.server}
                    hint="اسم الخادم أو IP">
                    <input className="db-input" style={inputStyle('server')}
                      value={form.server} placeholder="localhost  أو  192.168.1.10"
                      onChange={e => set('server', e.target.value)} />
                  </Field>

                  <Field label="Instance Name" hint="اختياري — مثال: SQLEXPRESS">
                    <input className="db-input" style={inputStyle('instance')}
                      value={form.instance} placeholder="SQLEXPRESS"
                      onChange={e => set('instance', e.target.value)} />
                  </Field>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 16 }}>
                  <Field label="Port" hint="افتراضي: 1433" error={errors.port}>
                    <input className="db-input" style={inputStyle('port')} type="number"
                      min="1" max="65535" value={form.port}
                      onChange={e => set('port', e.target.value)} />
                  </Field>

                  <Field label="Database Name" required error={errors.database}
                    hint="اسم قاعدة البيانات">
                    <input className="db-input" style={inputStyle('database')}
                      value={form.database} placeholder="CostifyDB"
                      onChange={e => set('database', e.target.value)} />
                  </Field>
                </div>
              </div>

              {/* ── Section: Credentials ───────────────────────────────── */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                  🔐 بيانات الدخول (SQL Server Authentication)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <Field label="Username" required error={errors.user}>
                    <input className="db-input" style={inputStyle('user')}
                      value={form.user} placeholder="sa"
                      onChange={e => set('user', e.target.value)}
                      autoComplete="username" />
                  </Field>

                  <Field label="Password" required={!dbStatus?.configured} error={errors.password}
                    hint={dbStatus?.configured ? 'اتركه فارغاً للإبقاء على كلمة المرور الحالية' : ''}>
                    <div style={{ position: 'relative' }}>
                      <input className="db-input"
                        style={{ ...inputStyle('password'), paddingLeft: 42 }}
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        placeholder={dbStatus?.configured ? '••••••••' : 'كلمة المرور'}
                        onChange={e => set('password', e.target.value)}
                        autoComplete="current-password" />
                      <button type="button" onClick={() => setShowPassword(v => !v)}
                        style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 15, color: 'var(--text3)' }}>
                        {showPassword ? '🙈' : '👁️'}
                      </button>
                    </div>
                  </Field>
                </div>
              </div>

              {/* ── Section: Options ───────────────────────────────────── */}
              <div style={{ marginBottom: 28 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text3)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 16, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                  ⚙️ خيارات متقدمة
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {[
                    {
                      field: 'trustServerCertificate',
                      label: 'Trust Server Certificate',
                      desc:  'شائع في بيئات التطوير أو عند استخدام SQL Server Express بدون شهادة SSL موقعة.',
                    },
                    {
                      field: 'encrypt',
                      label: 'Encrypt Connection',
                      desc:  'تشفير الاتصال بـ TLS — يُنصح به في بيئات الإنتاج.',
                    },
                  ].map(({ field, label, desc }) => (
                    <div key={field} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '12px 14px', borderRadius: 10,
                      background: 'var(--surface2)', border: '1px solid var(--border)',
                    }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)', marginBottom: 2 }}>
                          {label}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text3)', lineHeight: 1.5, maxWidth: 480 }}>
                          {desc}
                        </div>
                      </div>
                      <label className="db-toggle" style={{ flexShrink: 0, marginRight: 8 }}>
                        <input type="checkbox" checked={form[field]}
                          onChange={e => set(field, e.target.checked)} />
                        <span className="db-slider" />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* ── Test result inline ─────────────────────────────────── */}
              {testResult && (
                <div style={{
                  padding: '12px 16px', borderRadius: 10, marginBottom: 20,
                  background: testResult.ok ? 'rgba(31,212,160,0.08)' : 'rgba(240,82,82,0.08)',
                  border: `1px solid ${testResult.ok ? 'rgba(31,212,160,0.3)' : 'rgba(240,82,82,0.3)'}`,
                  display: 'flex', gap: 10, alignItems: 'center',
                }}>
                  <span style={{ fontSize: 20 }}>{testResult.ok ? '✅' : '❌'}</span>
                  <span style={{
                    fontSize: 13, fontWeight: 700, lineHeight: 1.5,
                    color: testResult.ok ? 'var(--green)' : 'var(--red)',
                    fontFamily: 'Cairo,sans-serif',
                  }}>
                    {testResult.message}
                  </span>
                </div>
              )}

              {/* ── Actions ─────────────────────────────────────────────── */}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <button onClick={handleTest} disabled={testing || saving}
                  style={btnStyle(false, testing || saving)}>
                  {testing
                    ? <><span style={{ animation: 'spin 0.8s linear infinite', display:'inline-block' }}>⟳</span> جاري الاختبار...</>
                    : <><span>🔌</span> اختبار الاتصال</>}
                </button>

                <button onClick={handleSave} disabled={saving || testing}
                  style={btnStyle(true, saving || testing)}>
                  {saving
                    ? <><span style={{ animation: 'spin 0.8s linear infinite', display:'inline-block' }}>⟳</span> جاري الحفظ...</>
                    : <><span>💾</span> حفظ وتطبيق</>}
                </button>

                {dbStatus?.configured && (
                  <button onClick={handleReset} style={{
                    ...btnStyle(false, false),
                    marginRight: 'auto', color: 'var(--red)',
                    border: '1px solid rgba(240,82,82,0.3)',
                    background: 'rgba(240,82,82,0.06)',
                  }}>
                    🗑️ إعادة الضبط
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Info card ──────────────────────────────────────────────────── */}
        <div style={{ marginTop: 16, padding: '14px 18px', borderRadius: 12,
          background: 'var(--surface2)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text3)', lineHeight: 1.8 }}>
          <div style={{ fontWeight: 800, color: 'var(--text2)', marginBottom: 6 }}>📋 ملاحظات مهمة</div>
          <ul style={{ margin: 0, paddingRight: 20 }}>
            <li>كلمة المرور مخزّنة بتشفير <strong>AES-256-CBC</strong> في ملف <code>server/config/database.json</code>.</li>
            <li>يتم اختبار الاتصال تلقائياً قبل الحفظ — لن تُحفظ الإعدادات إذا فشل الاتصال.</li>
            <li>بعد الحفظ، يُعاد تهيئة الـ connection pool فوراً <strong>بدون إعادة تشغيل الخادم</strong>.</li>
            <li>إذا كنت تستخدم SQL Server Express، جرّب <code>localhost\SQLEXPRESS</code> كـ instance name.</li>
            <li>تأكد من تفعيل <strong>TCP/IP</strong> في SQL Server Configuration Manager.</li>
          </ul>
        </div>
      </div>

      <Toast toasts={toasts} dismiss={dismissToast} />
    </>
  );
}

const DatabaseSettingsSafe = withErrorBoundary(DatabaseSettings, 'DatabaseSettings');
export default DatabaseSettingsSafe;
