/**
 * ProtectedRoute
 *
 * WHY: With React Router, users can now type /app/warehouse directly
 * in the browser. Without this guard, they'd see the app shell without
 * being logged in — a broken state.
 *
 * HOW IT WORKS:
 * - Wraps any route that requires authentication
 * - If not logged in → redirect to /login (preserving the intended URL
 *   in `state.from` so we can redirect back after login)
 * - If logged in → render children normally
 *
 * USAGE in router:
 *   <Route element={<ProtectedRoute />}>
 *     <Route path="/app/:pageId" element={<AppShell />} />
 *   </Route>
 */

import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function ProtectedRoute() {
  const { isLoggedIn } = useAuth();
  const location = useLocation();

  if (!isLoggedIn) {
    // Preserve where they were trying to go
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Render the matched child route
  return <Outlet />;
}
