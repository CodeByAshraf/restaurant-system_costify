/**
 * AppLayout — Step 5: Responsive Layout
 *
 * CHANGES FROM STEP 4:
 * - Added hamburger toggle button (visible on mobile < 768px)
 * - Added overlay (semi-transparent backdrop on mobile when sidebar is open)
 * - Sidebar receives `isOpen` to control transform on mobile
 * - Overlay click closes sidebar (better UX than only hamburger)
 * - Sidebar auto-closes on navigation (handled inside Sidebar component)
 *
 * BREAKPOINTS (matches globals.css):
 *   > 1024px  Desktop  — sidebar always visible, 256px wide
 *   768-1024  Tablet   — sidebar still visible but page gets more breathing room
 *   < 768px   Mobile   — sidebar hidden off-screen, hamburger shows
 *
 * WHY HAMBURGER IN AppLayout (not Sidebar):
 * The hamburger is part of the LAYOUT (fixed top bar), not the sidebar.
 * AppLayout already owns the layout shell — this is the right place.
 * Sidebar only knows whether it's open, not how to toggle itself.
 */

import { Suspense, useEffect, useState } from 'react';
import { useSystemAlerts }    from '../hooks/useSystemAlerts';
import { useAuth }           from '../context/AuthContext';
import SystemAlertsPanel      from '../components/SystemAlertsPanel';
import ErrorBoundary        from '../components/ErrorBoundary';
import PageLoader           from '../components/PageLoader';
import NavigationProgress   from '../components/NavigationProgress';
import Sidebar              from './Sidebar';
import { useNavigation }    from '../context/NavigationContext';
import { useUIStore }       from '../stores/useUIStore';

/**
 * HamburgerButton — only renders on mobile (hidden via CSS)
 * Three horizontal bars → animated to X when open
 */
function HamburgerButton({ isOpen, onToggle }) {
  return (
    <button
      className={`hamburger-btn ${isOpen ? 'is-open' : ''}`}
      onClick={onToggle}
      aria-label={isOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
      aria-expanded={isOpen}
    >
      <span className="hamburger-line" />
      <span className="hamburger-line" />
      <span className="hamburger-line" />
    </button>
  );
}

export default function AppLayout({
  children,
  branches,
  branchFilter,
  setBranchFilter,
  branchVaultBalances,
  mainVaultBalance,
  outbound,
  theme,
}) {
  const { page }        = useNavigation();
  const { currentUser } = useAuth?.() || {};
  const { sidebarOpen, toggleSidebar, closeSidebar } = useUIStore();

  // Close sidebar when route changes (mobile nav item clicked)
  useEffect(() => {
    closeSidebar();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // Close sidebar on Escape key
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape' && sidebarOpen) closeSidebar(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [sidebarOpen, closeSidebar]);

  // Prevent body scroll when mobile sidebar is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [sidebarOpen]);

  const [storageWarning,  setStorageWarning]  = useState(null);
  const [showAlertsPanel, setShowAlertsPanel] = useState(false);
  const systemAlerts = useSystemAlerts();

  useEffect(() => {
    const onWarning = (e) => setStorageWarning(e.detail);
    const onFull    = ()   => setStorageWarning({ usageMB: 5, limitMB: 5, full: true });
    window.addEventListener('ocash:storage-warning', onWarning);
    window.addEventListener('ocash:storage-full',    onFull);
    return () => {
      window.removeEventListener('ocash:storage-warning', onWarning);
      window.removeEventListener('ocash:storage-full',    onFull);
    };
  }, []);

  return (
    <div className="app">
      {storageWarning && (
        <div style={{
          position:'fixed', top:0, left:0, right:0, zIndex:99999,
          background: storageWarning.full ? 'var(--red)' : 'var(--orange)',
          color:'#fff', padding:'8px 16px', textAlign:'center',
          fontSize:12, fontWeight:700, fontFamily:"'Cairo',sans-serif",
          display:'flex', alignItems:'center', justifyContent:'center', gap:12,
        }}>
          <span>
            {storageWarning.full
              ? '⛔ مساحة التخزين ممتلئة — لا يمكن حفظ بيانات جديدة! صدّر نسخة احتياطية فوراً'
              : `⚠️ مساحة التخزين ${storageWarning.usageMB}MB من ${storageWarning.limitMB}MB — يُنصح بتصدير نسخة احتياطية`}
          </span>
          <button onClick={() => setStorageWarning(null)} style={{
            background:'rgba(255,255,255,0.2)', border:'none', borderRadius:4,
            color:'#fff', padding:'2px 8px', cursor:'pointer', fontSize:12,
            fontFamily:"'Cairo',sans-serif",
          }}>✕</button>
        </div>
      )}

      {/* ── Navigation progress bar (top of screen) ──────── */}
      <NavigationProgress />

      {/* ── Mobile top bar ───────────────────────────────── */}
      {/*
        WHY a separate top bar (not inside sidebar):
        On mobile the sidebar is off-screen. The user needs a visible
        control to open it. This bar is always on top, always accessible.
        Hidden on desktop via CSS (display:none above 768px).
      */}
      <header className="mobile-topbar">
        <HamburgerButton isOpen={sidebarOpen} onToggle={toggleSidebar} />
        <div className="mobile-logo">
          <span style={{ fontSize:18 }}>💰</span>
          <span className="logo-title" style={{ fontSize:16 }}>Costify POS</span>
        </div>
        {/* Spacer — keeps logo centered */}
        <div style={{ width:44 }} />
      </header>

      {/* ── Overlay (mobile only) ────────────────────────── */}
      {/*
        WHY: Without an overlay, the user has no visual cue that
        tapping outside the sidebar should close it.
        The overlay provides the expected mobile drawer behaviour.
      */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* ── Sidebar ──────────────────────────────────────── */}
      <Sidebar
        isOpen={sidebarOpen}
        branches={branches}
        branchFilter={branchFilter}
        setBranchFilter={setBranchFilter}
        branchVaultBalances={branchVaultBalances}
        mainVaultBalance={mainVaultBalance}
        outbound={outbound}
        theme={theme}
        alertsCritical={systemAlerts.criticalCount}
        alertsWarning={systemAlerts.warningCount}
        onAlertsClick={() => setShowAlertsPanel(true)}
        currentUser={currentUser}
      />

      {/* ── Main content ─────────────────────────────────── */}
      <main className="main">
        <ErrorBoundary label={page} key={page}>
          <Suspense fallback={<PageLoader />}>
            {children}
          </Suspense>
        </ErrorBoundary>
      </main>

      {showAlertsPanel && (
        <SystemAlertsPanel
          alerts={systemAlerts.alerts}
          onDismiss={systemAlerts.dismiss}
          onClose={() => setShowAlertsPanel(false)}
          lastChecked={systemAlerts.lastChecked}
          onRefresh={systemAlerts.runCheck}
          isChecking={systemAlerts.isChecking}
        />
      )}
    </div>
  );
}