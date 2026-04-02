import { useState, useRef, useEffect, useCallback } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { sanitizeString } from '../utils/security';

const MAX_VISIBLE_USERS = 4;

function LoginScreen({ onLogin, users = [] }) {
  const [id,       setId]       = useState('');
  const [pass,     setPass]     = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [lockInfo, setLockInfo] = useState(null);
  const [attempts, setAttempts] = useState(0);
  const idRef = useRef(null);
  const usersRef = useRef(users);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { idRef.current?.focus(); }, []);

  useEffect(() => {
    if (!lockInfo) return;
    const t = setInterval(() => {
      setLockInfo(prev => {
        if (!prev || prev.minutesLeft <= 0) { clearInterval(t); return null; }
        return { ...prev, minutesLeft: prev.minutesLeft - 1 };
      });
    }, 60000);
    return () => clearInterval(t);
  }, [lockInfo]);

  const submit = useCallback(async () => {
    const cleanId   = sanitizeString(id).trim();
    const cleanPass = String(pass);
    if (!cleanId || !cleanPass) { setError('أدخل اسم المستخدم وكلمة المرور'); return; }
    if (cleanPass.length < 2)   { setError('كلمة المرور قصيرة جداً'); return; }
    setLoading(true); setError('');
    try {
      await new Promise(r => setTimeout(r, 400 + Math.random() * 200));
      const result = await onLogin(cleanId, cleanPass);
      if (!result) {
        setAttempts(a => a + 1); setError('اسم المستخدم أو كلمة المرور غير صحيحة');
        setPass(''); setLoading(false); return;
      }
      if (result.error === 'locked') {
        setLockInfo({ minutesLeft: result.minutesLeft });
        setError('تم تعليق الحساب مؤقتاً لـ ' + result.minutesLeft + ' دقيقة');
        setPass(''); setLoading(false); return;
      }
      if (result.error === 'disabled') {
        setError('هذا الحساب موقوف — تواصل مع المدير');
        setPass(''); setLoading(false); return;
      }
      if (result.error === 'invalid') {
        const rem = result.remaining;
        setAttempts(a => a + 1);
        if (rem <= 2 && rem > 0) setError('كلمة المرور خاطئة — باقي ' + rem + ' محاولات قبل التعليق');
        else if (result.locked) { setLockInfo({ minutesLeft: 15 }); setError('تم تعليق الحساب مؤقتاً لـ 15 دقيقة'); }
        else setError('اسم المستخدم أو كلمة المرور غير صحيحة');
        setPass(''); setLoading(false); return;
      }
    } catch { setError('حدث خطأ — حاول مرة أخرى'); setLoading(false); }
  }, [id, pass, onLogin]);

  const onKey = useCallback((e) => { if (e.key === 'Enter') submit(); }, [submit]);
  const activeUsers = (users || []).filter(u => u.active !== false);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;600;700;900&display=swap');
        @keyframes spin    { to { transform: rotate(360deg); } }
        @keyframes fadeUp  { from { opacity:0; transform:translateY(24px); } to { opacity:1; transform:translateY(0); } }
        @keyframes floatA  { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-16px) rotate(4deg)} }
        @keyframes floatB  { 0%,100%{transform:translateY(0)} 50%{transform:translateY(12px)} }
        @keyframes shimmer { 0%{background-position:200% center} 100%{background-position:-200% center} }
        @keyframes pulseGlow { 0%,100%{box-shadow:0 8px 32px rgba(37,99,235,0.35)} 50%{box-shadow:0 8px 40px rgba(37,99,235,0.55)} }
        .l-inp {
          width:100%; padding:13px 46px 13px 14px;
          background:#fff; border:1.5px solid #dde4f0;
          border-radius:12px; font-family:'Cairo',sans-serif;
          font-size:14px; color:#0f172a; outline:none;
          direction:rtl; text-align:right; box-sizing:border-box;
          transition:border-color 0.2s, box-shadow 0.2s;
        }
        .l-inp:focus { border-color:#2563eb; box-shadow:0 0 0 3px rgba(37,99,235,0.12); }
        .l-inp::placeholder { color:#9aa5bd; }
        .l-inp.err { border-color:#dc2626; box-shadow:0 0 0 3px rgba(220,38,38,0.1); }
        .l-btn {
          width:100%; padding:14px; border-radius:12px; border:none;
          background:linear-gradient(135deg,#2563eb,#4f46e5);
          color:#fff; font-size:15px; font-weight:800;
          font-family:'Cairo',sans-serif; cursor:pointer;
          transition:all 0.2s; display:flex; align-items:center;
          justify-content:center; gap:8px;
          box-shadow:0 4px 18px rgba(37,99,235,0.35);
        }
        .l-btn:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 26px rgba(37,99,235,0.45); background:linear-gradient(135deg,#1d4ed8,#4338ca); }
        .l-btn:active:not(:disabled) { transform:translateY(0); }
        .l-btn:disabled { background:#bfdbfe; cursor:not-allowed; box-shadow:none; }
        .l-quick {
          padding:6px 14px; border-radius:20px;
          border:1.5px solid #dde4f0; background:#f5f8ff;
          color:#374151; font-size:11px; cursor:pointer;
          font-family:'Cairo',sans-serif; font-weight:700;
          transition:all 0.15s;
        }
        .l-quick:hover { background:#eff6ff; border-color:#93c5fd; color:#2563eb; transform:translateY(-1px); }
      `}</style>

      <div style={{
        minHeight:'100vh', direction:'rtl', fontFamily:'Cairo,sans-serif',
        background:'linear-gradient(145deg,#eef2ff 0%,#f0f7ff 45%,#e8f0fe 100%)',
        display:'flex', alignItems:'center', justifyContent:'center',
        position:'relative', overflow:'hidden',
      }}>

        {/* ── زخارف خلفية ── */}
        <div style={{ position:'fixed', top:-200, right:-200, width:550, height:550, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.09) 0%,transparent 70%)', pointerEvents:'none' }}/>
        <div style={{ position:'fixed', bottom:-160, left:-160, width:480, height:480, borderRadius:'50%', background:'radial-gradient(circle,rgba(99,102,241,0.07) 0%,transparent 70%)', pointerEvents:'none' }}/>
        <div style={{ position:'fixed', top:'35%', left:-80, width:200, height:200, borderRadius:'50%', background:'radial-gradient(circle,rgba(59,130,246,0.06) 0%,transparent 70%)', pointerEvents:'none' }}/>

        {/* شبكة خفيفة */}
        <svg style={{ position:'fixed', inset:0, width:'100%', height:'100%', opacity:0.025, pointerEvents:'none' }}>
          <defs>
            <pattern id="lg" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#2563eb" strokeWidth="1"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#lg)"/>
        </svg>

        {/* نقاط عائمة */}
        {[
          { top:'10%', left:'7%',  s:10, c:'rgba(37,99,235,0.18)',  a:'floatA 7s ease-in-out infinite' },
          { top:'22%', right:'5%', s:7,  c:'rgba(99,102,241,0.22)', a:'floatB 9s ease-in-out infinite' },
          { top:'68%', left:'4%',  s:13, c:'rgba(37,99,235,0.12)',  a:'floatB 6s ease-in-out infinite' },
          { top:'78%', right:'8%', s:8,  c:'rgba(139,92,246,0.16)', a:'floatA 8s ease-in-out infinite' },
          { top:'42%', left:'2%',  s:5,  c:'rgba(59,130,246,0.22)', a:'floatA 5s ease-in-out infinite' },
          { top:'55%', right:'3%', s:6,  c:'rgba(37,99,235,0.14)',  a:'floatB 11s ease-in-out infinite' },
        ].map((d, i) => (
          <div key={i} style={{
            position:'fixed', top:d.top, left:d.left, right:d.right,
            width:d.s, height:d.s, borderRadius:'50%',
            background:d.c, animation:d.a, pointerEvents:'none',
          }}/>
        ))}

        {/* ── المحتوى الرئيسي ── */}
        <div style={{ position:'relative', zIndex:1, width:'100%', maxWidth:440, padding:'0 20px', animation:'fadeUp 0.55s cubic-bezier(0.22,1,0.36,1)' }}>

          {/* ─── الشعار ─── */}
          <div style={{ textAlign:'center', marginBottom:28 }}>

            {/* أيقونة */}
            <div style={{
              display:'inline-flex', alignItems:'center', justifyContent:'center',
              width:84, height:84, borderRadius:26,
              background:'linear-gradient(135deg,#2563eb 0%,#4f46e5 100%)',
              boxShadow:'0 12px 40px rgba(37,99,235,0.4)',
              marginBottom:18, fontSize:38,
              animation:'pulseGlow 3s ease-in-out infinite',
            }}>
              💰
            </div>

            {/* Costify POS */}
            <div style={{
              fontFamily:'Cairo,sans-serif',
              fontSize:52, fontWeight:700, lineHeight:1,
              letterSpacing:'-2.5px', marginBottom:6,
              background:'linear-gradient(120deg,#1d4ed8 0%,#4f46e5 40%,#2563eb 70%,#1d4ed8 100%)',
              backgroundSize:'300% auto',
              WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
              backgroundClip:'text',
              animation:'shimmer 5s linear infinite',
            }}>
              Costify POS
            </div>

            {/* Tagline */}
            <div style={{
              fontFamily:'Cairo,sans-serif', fontSize:9.5,
              color:'#6b7280', letterSpacing:'0.2em',
              textTransform:'uppercase', marginBottom:14,
            }}>
              Master the Menu · Control the Cash
            </div>

            {/* Badge */}
            <div style={{
              display:'inline-flex', alignItems:'center', gap:6,
              background:'rgba(37,99,235,0.06)', border:'1px solid rgba(37,99,235,0.16)',
              borderRadius:20, padding:'4px 14px',
            }}>
              <div style={{ width:6, height:6, borderRadius:'50%', background:'#059669', boxShadow:'0 0 8px rgba(5,150,105,0.7)' }}/>
              <span style={{ fontFamily:'Cairo,sans-serif', fontSize:9, color:'#374151', letterSpacing:'0.08em' }}>
                v5.0 · ERP + HR + TREASURY
              </span>
            </div>
          </div>

          {/* ─── كارت الدخول ─── */}
          <div style={{
            background:'rgba(255,255,255,0.88)',
            backdropFilter:'blur(24px)',
            WebkitBackdropFilter:'blur(24px)',
            borderRadius:22,
            padding:'32px 28px',
            border:'1px solid rgba(37,99,235,0.1)',
            boxShadow:'0 24px 64px rgba(37,99,235,0.1), 0 4px 24px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,0.9)',
          }}>

            <div style={{
              fontSize:17, fontWeight:800, color:'#0f172a',
              marginBottom:22, textAlign:'center',
              display:'flex', alignItems:'center', justifyContent:'center', gap:8,
            }}>
              <span style={{ fontSize:18 }}>🔐</span>
              تسجيل الدخول
            </div>

            {/* تعليق الحساب */}
            {lockInfo && (
              <div style={{
                padding:'10px 14px', borderRadius:10,
                background:'rgba(220,38,38,0.06)', border:'1px solid rgba(220,38,38,0.2)',
                marginBottom:16, fontSize:12, color:'#dc2626',
                textAlign:'center', fontWeight:800,
              }}>
                🔒 الحساب معلق — يُرفع بعد {lockInfo.minutesLeft} دقيقة
              </div>
            )}

            {/* اسم المستخدم */}
            <div style={{ marginBottom:14, position:'relative' }}>
              <span style={{ position:'absolute', right:14, top:'50%', transform:'translateY(-50%)', fontSize:16, color:'#93a3b8', pointerEvents:'none' }}>👤</span>
              <input
                ref={idRef}
                className={'l-inp' + (error ? ' err' : '')}
                value={id}
                onChange={e => { setId(e.target.value); setError(''); }}
                onKeyDown={onKey}
                placeholder="اسم المستخدم"
                autoComplete="username"
                spellCheck={false}
                disabled={loading || !!lockInfo}
                maxLength={50}
              />
            </div>

            {/* كلمة المرور */}
            <div style={{ marginBottom:16, position:'relative' }}>
              <span style={{ position:'absolute', right:14, top:'50%', transform:'translateY(-50%)', fontSize:16, color:'#93a3b8', pointerEvents:'none' }}>🔑</span>
              <input
                className={'l-inp' + (error ? ' err' : '')}
                style={{ paddingLeft:42 }}
                type={showPass ? 'text' : 'password'}
                value={pass}
                onChange={e => { setPass(e.target.value); setError(''); }}
                onKeyDown={onKey}
                placeholder="كلمة المرور"
                autoComplete="current-password"
                disabled={loading || !!lockInfo}
                maxLength={128}
              />
              <button type="button" onClick={() => setShowPass(v => !v)}
                style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'#93a3b8', fontSize:14, padding:0, lineHeight:1 }}
                tabIndex={-1}>
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>

            {/* خطأ */}
            {error && (
              <div style={{
                padding:'10px 13px', borderRadius:10,
                background:'rgba(220,38,38,0.06)', border:'1px solid rgba(220,38,38,0.18)',
                marginBottom:14, fontSize:12, color:'#dc2626',
                fontWeight:700, display:'flex', gap:7, alignItems:'center',
              }}>
                <span>⚠️</span><span>{error}</span>
              </div>
            )}

            {/* تحذير المحاولات */}
            {attempts > 0 && attempts < 5 && !error && (
              <div style={{ fontSize:11, color:'#d97706', marginBottom:10, textAlign:'center', fontWeight:700 }}>
                ⚠️ محاولات فاشلة: {attempts} / 5
              </div>
            )}

            {/* زر الدخول */}
            <button className="l-btn" onClick={submit} disabled={loading || !!lockInfo}>
              {loading
                ? <><span style={{ animation:'spin 0.8s linear infinite', display:'inline-block', fontSize:16 }}>⟳</span> جاري التحقق...</>
                : lockInfo ? '🔒 الحساب معلق مؤقتاً'
                : <><span style={{ fontSize:16 }}>→</span> دخول</>}
            </button>

            {/* دخول سريع */}
            {activeUsers.length > 0 && (
              <div style={{ marginTop:22 }}>
                <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
                  <div style={{ flex:1, height:1, background:'#e5e7eb' }}/>
                  <span style={{ fontSize:10, color:'#9aa5bd', letterSpacing:'0.1em', whiteSpace:'nowrap' }}>دخول سريع</span>
                  <div style={{ flex:1, height:1, background:'#e5e7eb' }}/>
                </div>
                <div style={{ display:'flex', gap:6, flexWrap:'wrap', justifyContent:'center' }}>
                  {activeUsers.slice(0, MAX_VISIBLE_USERS).map(u => (
                    <button key={u.id} className="l-quick"
                      onClick={() => { setId(u.id); setError(''); idRef.current?.focus(); }}>
                      {u.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ─── footer ─── */}
          <div style={{ textAlign:'center', marginTop:22 }}>
            <div style={{ fontFamily:'Cairo,sans-serif', fontSize:11, color:'#4b5563', fontWeight:500, letterSpacing:'0.04em', marginBottom:5 }}>
              Costify POS · Control Your Costs. Grow Your Profit.
            </div>
            <div style={{ fontFamily:'Cairo,sans-serif', fontSize:10, color:'#9aa5bd' }}>
              powered by <span style={{ color:'#2563eb', fontWeight:800 }}>Ashraf Magdy</span>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}

const LoginScreenSafe = withErrorBoundary(LoginScreen, 'LoginScreen');
export default LoginScreenSafe;
