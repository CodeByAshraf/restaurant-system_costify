// src/modules/SettingsModule.jsx
// الإعدادات — البكب والاستعادة + معلومات النظام
import { useState, useEffect, useRef } from 'react';
import { useModal } from '../components/GlobalModal';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC } from '../utils/helpers';
import { useToast } from '../components/Toast';
import { storage, useErrorHandler } from '../hooks/useErrorHandler';


// ── مفتاح localStorage ────────────────────────────────────────

// ── التحقق من صحة ملف الـ Backup قبل الاستعادة ─────────────────────
function validateBackup(data) {
  if (!data || typeof data !== 'object') throw new Error('ملف غير صالح أو تالف');
  const arrayFields = ['branches','items','recipes','suppliers','purchases','sales',
    'waste','transfers','salesEntries','inbound','outbound','inventory','periods',
    'cashSales','otherIncome','expenses','supplierReceipts','supplierPayments',
    'mainVaultTx','employees','loans','payroll'];
  for (const key of arrayFields) {
    if (data[key] !== undefined && !Array.isArray(data[key]))
      throw new Error(`حقل "${key}" تالف — يجب أن يكون قائمة`);
  }
  if (data.balances !== undefined && (typeof data.balances !== 'object' || Array.isArray(data.balances)))
    throw new Error('حقل "balances" تالف');
  if (data.vaultTx !== undefined && (typeof data.vaultTx !== 'object' || Array.isArray(data.vaultTx)))
    throw new Error('حقل "vaultTx" تالف');
  const totalArrayItems = arrayFields.reduce((s,k) => s + (Array.isArray(data[k]) ? data[k].length : 0), 0);
  if (totalArrayItems === 0 && Object.keys(data).length < 5)
    throw new Error('ملف الـ Backup فارغ أو غير صالح');
  return true;
}

const BACKUP_KEY   = 'ocash_backup_v5';
const AUTO_KEY     = 'ocash_autobackup_v5';
const SETTINGS_KEY = 'ocash_settings_v5';

// ── حجم البيانات بـ KB ────────────────────────────────────────
const sizeOf = (obj) => {
  try { return (new Blob([JSON.stringify(obj)]).size / 1024).toFixed(1); }
  catch { return '?'; }
};

function Badge({ text, color = 'blue' }) {
  const C = {
    green:  ['rgba(31,212,160,0.12)',  'var(--green)'],
    red:    ['rgba(240,82,82,0.12)',   'var(--red)'],
    blue:   ['rgba(91,164,245,0.12)',  'var(--blue)'],
    orange: ['rgba(245,166,35,0.12)',  'var(--orange)'],
    gray:   ['var(--surface2)',        'var(--text3)'],
  };
  const [bg, fg] = C[color] || C.blue;
  return (
    <span style={{ background: bg, color: fg, padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 800 }}>
      {text}
    </span>
  );
}

// ── تعريف الثيمات المتاحة ────────────────────────────────────
const THEMES = [
  {
    id: 'dark', label: 'Dark', labelAr: 'داكن',
    desc: 'ذهبي على كحلي — الثيم الافتراضي',
    preview: { bg:'#0d1117', surface:'#161b22', accent:'#f5a623', text:'#e6eaf4', green:'#1fd4a0' },
  },
  {
    id: 'light', label: 'Light', labelAr: 'فاتح',
    desc: 'أزرق سماوي ناعم — مريح للنهار',
    preview: { bg:'#f0f4fb', surface:'#ffffff', accent:'#2563eb', text:'#0f172a', green:'#059669' },
  },
  {
    id: 'midnight', label: 'Midnight', labelAr: 'منتصف الليل',
    desc: 'بنفسجي عميق — غامق وأنيق',
    preview: { bg:'#0a0a1a', surface:'#12122a', accent:'#a78bfa', text:'#ede9fe', green:'#34d399' },
  },
  {
    id: 'emerald', label: 'Emerald', labelAr: 'زمردي',
    desc: 'أخضر زمردي — طبيعي ومنعش',
    preview: { bg:'#021a12', surface:'#062a1c', accent:'#10b981', text:'#d1fae5', green:'#34d399' },
  },
  {
    id: 'rose', label: 'Rose', labelAr: 'وردي',
    desc: 'وردي أنيق — دافئ ومميز',
    preview: { bg:'#1a0a0f', surface:'#2a0f18', accent:'#fb7185', text:'#ffe4e6', green:'#34d399' },
  },
  {
    id: 'slate', label: 'Slate', labelAr: 'رمادي',
    desc: 'رمادي احترافي — نظيف وكلاسيكي',
    preview: { bg:'#f8fafc', surface:'#ffffff', accent:'#0f172a', text:'#0f172a', green:'#16a34a' },
  },
  {
    id: 'teal', label: 'Teal', labelAr: 'تيل',
    desc: 'أخضر مائي فاتح — هادئ ومنعش',
    preview: { bg:'#f0f2f7', surface:'#ffffff', accent:'#0d9488', text:'#1a2340', green:'#0d9488' },
  },
];

function SettingsModule({ appState, onRestore, currentUser, theme, setTheme }) {
  const toast = useToast();
  const { run, loading: saving } = useErrorHandler(toast);
  const [tab,        setTab]        = useState('themes');
  const [msg,        setMsg]        = useState(null);   // { text, type }
  const [backups,    setBackups]    = useState([]);
  const [autoStatus, setAutoStatus] = useState(null);
  const modal = useModal();
  const fileRef  = useRef(null);
  const msgTimer = useRef(null);
  useEffect(() => () => clearTimeout(msgTimer.current), []);

  // ── قراءة البكبات المحفوظة ────────────────────────────────
  useEffect(() => {
    loadBackups();
    loadAutoBackup();
  }, []);

  const loadBackups = () => {
    const data = storage.get(BACKUP_KEY, []);
    setBackups(Array.isArray(data) ? data : []);
  };

  const loadAutoBackup = () => {
    const parsed = storage.get(AUTO_KEY);
    if (parsed?.savedAt) setAutoStatus({ savedAt: parsed.savedAt, size: sizeOf(parsed) });
    else setAutoStatus(null);
  };

  const flash = (text, type = 'success') => {
    setMsg({ text, type });
    clearTimeout(msgTimer.current);
    msgTimer.current = setTimeout(() => setMsg(null), 4000);
    if (type === 'error')        toast.error(text);
    else if (type === 'success') toast.success(text);
    else                         toast.info(text);
  };

  // ── حفظ بكب يدوي ─────────────────────────────────────────
  const handleManualBackup = () => {
    const entry = {
      savedAt: new Date().toISOString(),
      savedBy: currentUser || 'admin',
      label:   `نسخة يدوية — ${new Date().toLocaleString('ar-EG')}`,
      size:    sizeOf(appState),
      data:    appState,
    };
    const list = [...backups, entry].slice(-10);
    const ok = storage.set(BACKUP_KEY, list);
    if (ok) { setBackups(list); flash('✅ تم حفظ نسخة احتياطية بنجاح'); }
    else    flash('❌ فشل الحفظ — المساحة التخزينية ممتلئة', 'error');
  };

  // ── تصدير JSON ────────────────────────────────────────────
  const handleExportJSON = () => {
    try {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: appState }, null, 2)], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `ocash-backup-${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('✅ تم تصدير ملف البكب');
    } catch (e) {
      flash('❌ فشل التصدير: ' + e.message, 'error');
    }
  };

  // ── استيراد JSON ──────────────────────────────────────────
  const handleImportJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        const data   = parsed.data || parsed;
        validateBackup(data);
        const keys = Object.keys(data).length;
        modal.confirm({
          title: '⚠️ استيراد البيانات',
          message: `سيتم استبدال كل البيانات الحالية بالبيانات المستوردة (${keys} مجموعة بيانات).`,
          content: 'تأكد أن الملف من نفس إصدار النظام قبل المتابعة.',
          type: 'warning',
          confirmLabel: 'استيراد',
          onConfirm: () => { onRestore(data); flash('✅ تم استعادة البيانات من الملف بنجاح'); },
        });
      } catch (err) {
        flash('❌ خطأ في قراءة الملف: ' + (err?.message || 'ملف غير صالح'), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ── استعادة من قائمة ─────────────────────────────────────
  const handleRestoreFromList = (entry) => {
    modal.confirm({
      title: 'استعادة نسخة احتياطية',
      message: `"${entry.label}"`,
      content: 'سيتم استبدال كل البيانات الحالية.',
      type: 'warning',
      confirmLabel: 'استعادة',
      onConfirm: () => {
        try {
          validateBackup(entry.data);
          onRestore(entry.data);
          flash('✅ تم استعادة النسخة بنجاح');
        } catch (e) {
          flash('❌ فشلت الاستعادة: ' + e.message, 'error');
        }
      },
    });
  };

  // ── حذف نسخة ─────────────────────────────────────────────
  const handleDeleteBackup = (idx) => {
    const list = backups.filter((_, i) => i !== idx);
    storage.set(BACKUP_KEY, list);
    setBackups(list);
    flash('تم حذف النسخة', 'info');
  };

  // ── استعادة Auto Backup ───────────────────────────────────
  const handleRestoreAuto = () => {
    const parsed = storage.get(AUTO_KEY);
    if (!parsed?.data) { flash('لا توجد نسخة تلقائية', 'info'); return; }
    modal.confirm({
      title: 'استعادة النسخة التلقائية',
      message: `محفوظة في: ${new Date(parsed.savedAt).toLocaleString('ar-EG')}`,
      type: 'warning',
      confirmLabel: 'استعادة',
      onConfirm: () => {
        try {
          validateBackup(parsed.data);
          onRestore(parsed.data);
          flash('✅ تم استعادة النسخة التلقائية');
        } catch (e) {
          flash('❌ فشل الاستعادة: ' + (e?.message || e), 'error');
        }
      },
    });
  };

  const totalRecords = Object.values(appState || {}).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0);

  return (
    <div style={{ padding: '24px 28px' }}>
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="page-title">⚙️ الإعدادات والنسخ الاحتياطية</div>
          <div className="page-sub">// حماية البيانات · استعادة النظام · معلومات عامة</div>
        </div>
        <button className="btn-add" onClick={handleManualBackup}>
          💾 حفظ نسخة الآن
        </button>
      </div>

      {/* رسالة Flash */}
      {msg && (
        <div style={{
          padding: '12px 16px', borderRadius: 10, marginBottom: 18,
          background: msg.type === 'error' ? 'rgba(220,38,38,0.1)' : msg.type === 'info' ? 'rgba(91,164,245,0.1)' : 'rgba(31,212,160,0.1)',
          border: `1px solid ${msg.type === 'error' ? 'rgba(220,38,38,0.3)' : msg.type === 'info' ? 'rgba(91,164,245,0.3)' : 'rgba(31,212,160,0.3)'}`,
          color: msg.type === 'error' ? 'var(--red)' : msg.type === 'info' ? 'var(--blue)' : 'var(--green)',
          fontWeight: 800, fontSize: 14,
        }}>
          {msg.text}
        </div>
      )}

      {/* KPIs */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4,1fr)', marginBottom: 18 }}>
        <div className="kpi-card blue">
          <div className="kpi-label">📦 إجمالي السجلات</div>
          <div className="kpi-value">{totalRecords.toLocaleString('ar-EG')}</div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">💾 حجم البيانات</div>
          <div className="kpi-value" style={{ fontSize: 16 }}>{sizeOf(appState)} KB</div>
        </div>
        <div className="kpi-card orange">
          <div className="kpi-label">🗂️ نسخ محفوظة</div>
          <div className="kpi-value">{backups.length} / 10</div>
        </div>
        <div className={`kpi-card ${autoStatus ? 'green' : 'red'}`}>
          <div className="kpi-label">🔄 آخر حفظ تلقائي</div>
          <div className="kpi-value" style={{ fontSize: 12, fontWeight: 700 }}>
            {autoStatus
              ? new Date(autoStatus.savedAt).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })
              : 'لم يتم بعد'}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        {[['themes','🎨 المظهر والثيم'], ['backup','💾 النسخ الاحتياطية'], ['restore','♻️ الاستعادة'], ['info','ℹ️ معلومات النظام']].map(([id, label]) => (
          <div key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{label}</div>
        ))}
      </div>

      {/* ══ تبويب الثيمات ══ */}
      {tab === 'themes' && (
        <div className="card">
          <div style={{ marginBottom:20 }}>
            <div style={{ fontWeight:800, fontSize:15, color:'var(--text)', marginBottom:4 }}>🎨 اختر المظهر المناسب</div>
            <div style={{ fontSize:12, color:'var(--text3)' }}>
              الثيم الحالي: <strong style={{ color:'var(--accent)' }}>{THEMES.find(t => t.id === theme)?.labelAr || theme}</strong>
            </div>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:16 }}>
            {THEMES.map(t => {
              const isActive = theme === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  style={{
                    border: isActive ? `2px solid ${t.preview.accent}` : '2px solid var(--border)',
                    borderRadius: 16,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    transform: isActive ? 'scale(1.02)' : 'scale(1)',
                    boxShadow: isActive ? `0 0 0 4px ${t.preview.accent}22` : 'none',
                  }}
                >
                  {/* Preview Box */}
                  <div style={{ background: t.preview.bg, padding:14, height:110, position:'relative' }}>
                    {/* mini sidebar */}
                    <div style={{
                      position:'absolute', right:0, top:0, bottom:0, width:36,
                      background: t.preview.surface,
                      borderLeft: `1px solid ${t.preview.accent}33`,
                      display:'flex', flexDirection:'column', alignItems:'center',
                      paddingTop:10, gap:8,
                    }}>
                      {[t.preview.accent, t.preview.text+'88', t.preview.text+'88', t.preview.green+'88'].map((c,i) => (
                        <div key={`item-${i}`} style={{ width:18, height:4, borderRadius:2, background:c }} />
                      ))}
                    </div>
                    {/* mini content */}
                    <div style={{ marginRight:44 }}>
                      {/* header bar */}
                      <div style={{ background:t.preview.surface, borderRadius:6, padding:'5px 8px', marginBottom:8, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                        <div style={{ width:40, height:5, borderRadius:2, background:t.preview.text+'66' }} />
                        <div style={{ width:16, height:5, borderRadius:2, background:t.preview.accent }} />
                      </div>
                      {/* kpi cards */}
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:5 }}>
                        {[t.preview.accent, t.preview.green, t.preview.accent+'88', t.preview.green+'88'].map((c,i) => (
                          <div key={`item-${i}`} style={{ background:t.preview.surface, borderRadius:5, padding:'5px 6px', borderTop:`2px solid ${c}` }}>
                            <div style={{ width:'60%', height:3, borderRadius:2, background:t.preview.text+'44', marginBottom:4 }} />
                            <div style={{ width:'80%', height:5, borderRadius:2, background:c }} />
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* active badge */}
                    {isActive && (
                      <div style={{
                        position:'absolute', top:6, left:6,
                        background: t.preview.accent, color: t.preview.bg,
                        borderRadius:8, padding:'2px 8px', fontSize:10, fontWeight:900,
                      }}>✓ مفعّل</div>
                    )}
                  </div>

                  {/* Info */}
                  <div style={{ padding:'10px 14px', background:'var(--surface2)' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:3 }}>
                      <span style={{ fontWeight:800, fontSize:13, color:'var(--text)' }}>{t.labelAr}</span>
                      <span style={{ fontSize:10, color:'var(--text3)', fontFamily:'Cairo,sans-serif' }}>{t.label}</span>
                    </div>
                    <div style={{ fontSize:11, color:'var(--text3)' }}>{t.desc}</div>

                    {/* color dots */}
                    <div style={{ display:'flex', gap:5, marginTop:8 }}>
                      {Object.values(t.preview).map((c,i) => (
                        <div key={`item-${i}`} style={{ width:14, height:14, borderRadius:'50%', background:c, border:'1px solid var(--border)' }} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop:20, padding:'12px 16px', background:'var(--surface2)', borderRadius:10, border:'1px solid var(--border)', fontSize:12, color:'var(--text3)' }}>
            💡 يتم تطبيق الثيم فوراً على كل التطبيق — يمكنك تغييره في أي وقت
          </div>
        </div>
      )}

      {/* ══ تبويب البكب ══ */}
      {tab === 'backup' && (
        <div className="card">
          {/* بطاقة الحفظ التلقائي */}
          <div style={{ padding: '16px 18px', background: 'var(--surface2)', borderRadius: 12, marginBottom: 20, border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 3 }}>🔄 الحفظ التلقائي عند الفتح</div>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>يحفظ النظام نسخة تلقائية في المتصفح في كل مرة تفتح فيها التطبيق</div>
              </div>
              {autoStatus
                ? <Badge text={`آخر حفظ: ${new Date(autoStatus.savedAt).toLocaleTimeString('ar-EG')}`} color="green" />
                : <Badge text="لم يتم بعد" color="gray" />}
            </div>
            {autoStatus && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                  الحجم: {autoStatus.size} KB · التاريخ: {new Date(autoStatus.savedAt).toLocaleDateString('ar-EG')}
                </div>
                <button onClick={handleRestoreAuto}
                  style={{ padding: '5px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text2)', fontFamily: 'Cairo,sans-serif', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                  ♻️ استعادة هذه النسخة
                </button>
              </div>
            )}
          </div>

          {/* أزرار النسخ */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 22, flexWrap: 'wrap' }}>
            <button onClick={handleManualBackup}
              style={{ padding: '11px 22px', borderRadius: 10, border: 'none', cursor: 'pointer', background: 'var(--accent)', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 14 }}>
              💾 حفظ نسخة يدوية
            </button>
            <button onClick={handleExportJSON}
              style={{ padding: '11px 22px', borderRadius: 10, border: '1px solid var(--border)', cursor: 'pointer', background: 'var(--surface2)', color: 'var(--text2)', fontFamily: 'Cairo,sans-serif', fontWeight: 700, fontSize: 14 }}>
              📤 تصدير ملف JSON
            </button>
          </div>

          {/* قائمة النسخ المحفوظة */}
          <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--text2)', marginBottom: 10, borderRight: '3px solid var(--accent)', paddingRight: 10 }}>
            النسخ المحفوظة ({backups.length} / 10)
          </div>

          {backups.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">💾</div>
              <div className="empty-state-title">لا توجد نسخ محفوظة</div>
              <div className="empty-state-sub">اضغط "حفظ نسخة يدوية" لإنشاء أول نسخة</div>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>التاريخ</th><th>اسم النسخة</th><th>الحجم</th><th>حفظها</th><th></th></tr>
                </thead>
                <tbody>
                  {[...backups].reverse().map((b, i) => {
                    const realIdx = backups.length - 1 - i;
                    return (
                      <tr key={`item-${i}`}>
                        <td className="td-mono" style={{ fontSize: 12 }}>{new Date(b.savedAt).toLocaleString('ar-EG')}</td>
                        <td className="td-main">{b.label}</td>
                        <td><Badge text={b.size + ' KB'} color="blue" /></td>
                        <td style={{ fontSize: 12, color: 'var(--text3)' }}>{b.savedBy}</td>
                        <td>
                          <div className="row-actions">
                            <button className="btn btn-ghost btn-sm" onClick={() => handleRestoreFromList(b)}>♻️ استعادة</button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDeleteBackup(realIdx)}>حذف</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══ تبويب الاستعادة ══ */}
      {tab === 'restore' && (
        <div className="card">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
            {/* استيراد من ملف */}
            <div style={{ padding: '20px 18px', border: '2px dashed var(--border)', borderRadius: 12, textAlign: 'center' }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>📂</div>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 6 }}>استيراد من ملف JSON</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 14 }}>
                رفع ملف بكب سبق تصديره من النظام
              </div>
              <button onClick={() => fileRef.current?.click()}
                style={{ padding: '9px 20px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--blue)', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13 }}>
                📁 اختر الملف
              </button>
              <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportJSON} />
            </div>

            {/* استعادة آخر نسخة تلقائية */}
            <div style={{ padding: '20px 18px', border: '1px solid var(--border)', borderRadius: 12, textAlign: 'center', background: 'var(--surface2)' }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>🔄</div>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 6 }}>النسخة التلقائية</div>
              {autoStatus ? (
                <>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 6 }}>
                    محفوظة في: {new Date(autoStatus.savedAt).toLocaleString('ar-EG')}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 14 }}>الحجم: {autoStatus.size} KB</div>
                  <button onClick={handleRestoreAuto}
                    style={{ padding: '9px 20px', borderRadius: 9, border: 'none', cursor: 'pointer', background: 'var(--green)', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13 }}>
                    ♻️ استعادة
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 10 }}>لا توجد نسخة تلقائية بعد</div>
              )}
            </div>
          </div>

          {/* تحذير */}
          <div style={{ padding: '12px 16px', background: 'rgba(245,166,35,0.08)', border: '1px solid rgba(245,166,35,0.3)', borderRadius: 10 }}>
            <div style={{ fontWeight: 800, color: 'var(--orange)', marginBottom: 4 }}>⚠️ تنبيه مهم</div>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              استعادة البيانات ستستبدل كل البيانات الحالية بالنسخة المختارة.
              تأكد من حفظ نسخة احتياطية من البيانات الحالية أولاً قبل الاستعادة.
            </div>
          </div>
        </div>
      )}

      {/* ══ تبويب المعلومات ══ */}
      {tab === 'info' && (
        <div className="card">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* بطاقة النظام */}
            <div style={{ padding: '18px 20px', background: 'var(--surface2)', borderRadius: 12, border: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 14, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>🖥️ معلومات النظام</div>
              {[
                ['الاسم',        'Costify POS'],
                ['الإصدار',      'v5.0'],
                ['الشعار',       'Control Your Costs. Grow Your Profit.'],
                ['المستخدم الحالي', currentUser],
                ['التاريخ',      new Date().toLocaleDateString('ar-EG')],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <span style={{ color: 'var(--text3)', fontWeight: 700 }}>{k}</span>
                  <span style={{ color: 'var(--text)', fontWeight: 800 }}>{v}</span>
                </div>
              ))}
            </div>

            {/* إحصائيات البيانات */}
            <div style={{ padding: '18px 20px', background: 'var(--surface2)', borderRadius: 12, border: '1px solid var(--border)' }}>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 14, borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>📊 إحصائيات البيانات</div>
              {Object.entries(appState || {}).map(([key, val]) => {
                if (!Array.isArray(val)) return null;
                const labels = {
                  branches:'الفروع', suppliers:'الموردين', items:'الأصناف', recipes:'الوصفات',
                  purchases:'المشتريات', sales:'المبيعات', waste:'الهدر', transfers:'التحويلات',
                  employees:'الموظفين', loans:'القروض', payroll:'المرتبات',
                  cashSales:'المبيعات النقدية', expenses:'المصروفات',
                  supplierReceipts:'استلامات الموردين', supplierPayments:'مدفوعات الموردين',
                  inbound:'الوارد', outbound:'المنصرف',
                };
                if (!labels[key]) return null;
                return (
                  <div key={key} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                    <span style={{ color: 'var(--text3)', fontWeight: 700 }}>{labels[key]}</span>
                    <span style={{ color: 'var(--accent)', fontFamily: 'Cairo,sans-serif', fontWeight: 800 }}>{val.length.toLocaleString('ar-EG')}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const SettingsModuleSafe = withErrorBoundary(SettingsModule, 'SettingsModule');
export default SettingsModuleSafe;
