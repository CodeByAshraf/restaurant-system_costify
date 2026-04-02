// src/components/ErrorBoundary.jsx
// عزل الأخطاء — كل شاشة معزولة تماماً عن الباقي
import { Component } from 'react';

function logError(label, error, info) {
  try {
    const entry = {
      ts: new Date().toISOString(), label,
      msg: error?.message || String(error),
      stack: info?.componentStack?.slice(0, 500) || '',
    };
    const stored = JSON.parse(localStorage.getItem('ocash_error_log') || '[]');
    stored.unshift(entry);
    localStorage.setItem('ocash_error_log', JSON.stringify(stored.slice(0, 20)));
  } catch { /* silent */ }
  console.error(`[Costify POS][${label}]`, error?.message, error?.stack?.slice(0, 200));
}

// ── Page-level boundary ───────────────────────────────────────
export default class ErrorBoundary extends Component {
  state = { hasError: false, error: null, info: null, retryCount: 0 };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    this.setState({ info });
    logError(this.props.label || 'page', error, info);
  }

  retry = () => this.setState(s => ({
    hasError: false, error: null, info: null, retryCount: s.retryCount + 1,
  }));

  render() {
    if (!this.state.hasError) return this.props.children;
    const { error, info, retryCount } = this.state;
    const label = this.props.label || 'هذه الصفحة';

    return (
      <div style={{
        padding: '32px 28px', maxWidth: 580, margin: '32px auto',
        background: 'var(--surface)', borderRadius: 16,
        border: '1px solid rgba(240,82,82,0.25)',
        borderTop: '4px solid var(--red)',
        boxShadow: '0 4px 24px rgba(240,82,82,0.08)',
        direction: 'rtl', fontFamily: 'Cairo,sans-serif',
      }}>
        {/* Header */}
        <div style={{ display:'flex', gap:14, alignItems:'flex-start', marginBottom:16 }}>
          <div style={{
            width:44, height:44, borderRadius:12, flexShrink:0,
            background:'rgba(240,82,82,0.1)',
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:22,
          }}>⚠️</div>
          <div>
            <div style={{ fontSize:17, fontWeight:900, color:'var(--red)', marginBottom:4 }}>
              حدث خطأ في {label}
            </div>
            <div style={{ fontSize:12, color:'var(--text2)', lineHeight:1.7 }}>
              باقي النظام يعمل بشكل طبيعي — يمكنك الانتقال لأي شاشة أخرى
              {retryCount > 0 &&
                <span style={{ color:'var(--orange)', marginRight:6 }}> (محاولة {retryCount})</span>}
            </div>
          </div>
        </div>

        {/* تنبيه "الباقي شغال" */}
        <div style={{
          padding:'10px 14px', borderRadius:9, marginBottom:16,
          background:'rgba(31,212,160,0.08)', border:'1px solid rgba(31,212,160,0.25)',
          display:'flex', gap:8, alignItems:'center',
        }}>
          <span style={{ fontSize:16 }}>✅</span>
          <span style={{ fontSize:12, fontWeight:700, color:'var(--green)' }}>
            باقي شاشات النظام تعمل بشكل طبيعي — هذا الخطأ معزول تماماً
          </span>
        </div>

        {/* تفاصيل الخطأ */}
        <details style={{ marginBottom:18 }}>
          <summary style={{
            cursor:'pointer', fontSize:12, fontWeight:700, color:'var(--text3)',
            padding:'8px 12px', background:'rgba(240,82,82,0.05)', borderRadius:8,
            border:'1px solid rgba(240,82,82,0.12)', listStyle:'none',
            display:'flex', alignItems:'center', gap:6,
          }}>
            <span>🔍</span> تفاصيل الخطأ التقني
          </summary>
          <div style={{
            marginTop:8, padding:'12px 14px', borderRadius:8,
            background:'rgba(240,82,82,0.04)', border:'1px solid rgba(240,82,82,0.12)',
          }}>
            <pre style={{
              fontSize:11, color:'var(--red)', margin:0, whiteSpace:'pre-wrap',
              wordBreak:'break-all', fontFamily:'Cairo,sans-serif',
              maxHeight:80, overflow:'auto',
            }}>
              {error?.message || String(error)}
            </pre>
            {info?.componentStack && (
              <pre style={{
                fontSize:10, color:'var(--text3)', margin:'6px 0 0',
                whiteSpace:'pre-wrap', maxHeight:80, overflow:'auto',
              }}>
                {info.componentStack.slice(0, 400)}
              </pre>
            )}
          </div>
        </details>

        {/* الأزرار */}
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={this.retry} style={{
            flex:1, padding:'11px 0', borderRadius:9, border:'none', cursor:'pointer',
            background:'linear-gradient(135deg,var(--accent),var(--accent2))',
            color:'#fff', fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13,
            display:'flex', alignItems:'center', justifyContent:'center', gap:6,
          }}>
            🔄 إعادة المحاولة
          </button>
          <button onClick={() => window.location.reload()} style={{
            padding:'11px 20px', borderRadius:9, cursor:'pointer',
            border:'1px solid var(--border)', background:'var(--surface2)',
            color:'var(--text2)', fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:13,
          }}>
            ↺ تحديث
          </button>
        </div>
      </div>
    );
  }
}

// ── Section-level boundary ────────────────────────────────────
export class SectionBoundary extends Component {
  state = { hasError: false, error: null };
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) { logError(this.props.label || 'section', error, info); }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{
        padding:'12px 16px', margin:'8px 0', borderRadius:10,
        background:'rgba(240,82,82,0.06)', border:'1px solid rgba(240,82,82,0.2)',
        display:'flex', gap:10, alignItems:'center', direction:'rtl',
        fontFamily:'Cairo,sans-serif',
      }}>
        <span style={{ fontSize:18, flexShrink:0 }}>⚠️</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:'var(--red)', marginBottom:2 }}>
            تعذّر تحميل {this.props.label || 'هذا القسم'}
          </div>
          <div style={{ fontSize:11, color:'var(--text3)' }}>
            {this.state.error?.message || 'خطأ غير متوقع'}
          </div>
        </div>
        <button onClick={() => this.setState({ hasError:false, error:null })}
          style={{ padding:'6px 14px', borderRadius:7, border:'none', flexShrink:0,
            background:'var(--accent)', color:'#fff',
            fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12, cursor:'pointer' }}>
          إعادة
        </button>
      </div>
    );
  }
}

// ── Widget-level boundary ─────────────────────────────────────
export class WidgetBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error, info) { logError(this.props.label || 'widget', error, info); }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <span style={{
        display:'inline-flex', alignItems:'center', gap:4,
        padding:'3px 10px', borderRadius:6, fontSize:11,
        background:'rgba(240,82,82,0.08)', color:'var(--red)',
        border:'1px solid rgba(240,82,82,0.2)', fontFamily:'Cairo,sans-serif',
      }}>
        ⚠️ {this.props.fallback || 'خطأ في هذا العنصر'}
      </span>
    );
  }
}

// ── withErrorBoundary HOC ─────────────────────────────────────
export function withErrorBoundary(WrappedComponent, label) {
  function BoundaryWrapper(props) {
    return (
      <ErrorBoundary label={label || WrappedComponent.displayName || WrappedComponent.name}>
        <WrappedComponent {...props} />
      </ErrorBoundary>
    );
  }
  BoundaryWrapper.displayName = `WithBoundary(${label || WrappedComponent.name})`;
  return BoundaryWrapper;
}
