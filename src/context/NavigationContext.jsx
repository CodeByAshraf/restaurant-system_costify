/**
 * NavigationContext — Step 2: Backed by React Router
 *
 * WHY REACT ROUTER:
 * - F5 (page refresh) was resetting to dashboard — no URL persistence
 * - No browser back/forward button support
 * - Can't share a deep-link URL (e.g. /warehouse)
 * - No history stack — "back" button in modules was a prop hack
 *
 * MIGRATION STRATEGY:
 * ┌────────────────────────────────────────────────────────────┐
 * │  useNavigation() hook API is IDENTICAL to Step 1           │
 * │  { page, navigateTo, collapsedSections, toggleSection }    │
 * │                                                            │
 * │  Sidebar, PageRenderer, AppLayout — ZERO CHANGES NEEDED    │
 * │  The router is an implementation detail behind the hook.   │
 * └────────────────────────────────────────────────────────────┘
 *
 * HOW IT WORKS:
 * - URL pattern: /app/:pageId  (e.g. /app/warehouse)
 * - navigateTo("warehouse") → navigate("/app/warehouse")
 * - page = useParams().pageId  (reads from URL)
 * - Browser back/forward works automatically
 * - F5 restores the exact page
 */

import { createContext, useContext, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

const NavigationContext = createContext(null);

export function NavigationProvider({ children, canAccess }) {
  // collapsedSections is UI state — does NOT belong in URL
  const [collapsedSections, setCollapsedSections] = useState({});

  // React Router hooks — these replace the old `page` useState
  const navigate = useNavigate();
  const { pageId } = useParams();

  // `page` reads from the URL — single source of truth
  const page = pageId || 'dashboard';

  const navigateTo = useCallback((targetPageId) => {
    // Respect access control (same behaviour as Step 1)
    if (!canAccess || canAccess(targetPageId)) {
      navigate(`/app/${targetPageId}`);
    }
  }, [canAccess, navigate]);

  const toggleSection = useCallback((id) => {
    setCollapsedSections(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return (
    <NavigationContext.Provider value={{
      page,           // string — current page ID (from URL)
      navigateTo,     // (pageId: string) => void
      collapsedSections,
      toggleSection,
    }}>
      {children}
    </NavigationContext.Provider>
  );
}

/**
 * useNavigation — identical API to Step 1
 * Any component that called this hook needs ZERO changes.
 */
export function useNavigation() {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used inside <NavigationProvider>');
  return ctx;
}
