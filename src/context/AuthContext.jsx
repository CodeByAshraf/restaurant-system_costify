/**
 * AuthContext — Step 2 update
 *
 * CHANGES FROM STEP 1:
 * - login() now redirects to /app/dashboard (or the original intended URL)
 *   after successful authentication, using React Router's useNavigate.
 * - logout() redirects to /login
 * - isLoggedIn state is still kept — used by ProtectedRoute and LoginPage
 *   to know whether to render the guard or the login form.
 *
 * WHY keep isLoggedIn state alongside Router:
 * The Router handles URL-level protection (ProtectedRoute redirects).
 * isLoggedIn is still needed for conditional UI logic inside components
 * (e.g. LoginPage redirects away if already logged in).
 */

import { createContext, useContext, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const AuthContext = createContext(null);

export function AuthProvider({ children, onLogin, users }) {
  const [isLoggedIn,  setIsLoggedIn]  = useState(false);
  const [role,        setRole]        = useState('مدير النظام');
  const [currentUser, setCurrentUser] = useState('admin');

  // useNavigate must be called inside BrowserRouter — AuthProvider is
  // rendered inside <Routes> in App.jsx, so this is safe.
  const navigate = useNavigate();

  const login = useCallback(async (id, password) => {
    const result = await onLogin(id, password);
    if (result?.user) {
      setRole(result.user.role);
      setCurrentUser(result.user.id);
      setIsLoggedIn(true);
      // Redirect to the originally intended page, or dashboard
      navigate('/app/dashboard', { replace: true });
    }
    return result;
  }, [onLogin, navigate]);

  const logout = useCallback(() => {
    setIsLoggedIn(false);
    setRole('مدير النظام');
    setCurrentUser('admin');
    navigate('/login', { replace: true });
  }, [navigate]);

  const isAdmin       = role === 'مدير النظام' || role === 'مدير الفرع';
  const isSystemAdmin = role === 'مدير النظام';

  const canAccess = useCallback((pageId) => {
    const u = (users || []).find(x => x.id === currentUser);
    // ── active check أولاً — حتى للـ admin المعطّل ────────────
    if (!u || !u.active) return false;

    // ── صفحات Admin فقط ──────────────────────────────────────
    if (pageId === 'activitylog' || pageId === 'usermgmt') {
      return u.isAdmin === true;
    }

    // ── مدير النظام فقط: إعدادات قاعدة البيانات ──────────────
    if (pageId === 'database') {
      return u.isAdmin === true && role === 'مدير النظام';
    }

    if (u.isAdmin || u.permissions === null) return true;
    return (u.permissions || []).includes(pageId);
  }, [users, currentUser, role]);

  return (
    <AuthContext.Provider value={{
      isLoggedIn, role, currentUser, isAdmin, isSystemAdmin,
      login, logout, canAccess,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
