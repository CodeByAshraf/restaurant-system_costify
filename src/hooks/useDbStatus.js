/**
 * src/hooks/useDbStatus.js
 *
 * Checks the backend DB status on mount and whenever the app
 * makes API calls. If the server returns 503 DB_NOT_CONFIGURED,
 * the caller can redirect to /setup.
 *
 * Usage:
 *   const { dbReady, dbStatus, checkDb } = useDbStatus();
 */

import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export function useDbStatus() {
  const [dbStatus, setDbStatus] = useState(null);
  const [loading,  setLoading]  = useState(true);

  const checkDb = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/api/settings/db-status`);
      const data = await res.json();
      setDbStatus(data);
      return data;
    } catch {
      const fallback = { status: 'error', configured: false, ok: false };
      setDbStatus(fallback);
      return fallback;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkDb();
  }, [checkDb]);

  return {
    dbReady:    dbStatus?.ok === true,
    dbStatus,
    loading,
    checkDb,
    notConfigured: dbStatus?.status === 'not_configured',
  };
}

/**
 * apiFetch — wrapper around fetch that handles 503 gracefully.
 *
 * If the server returns 503 with DB_NOT_CONFIGURED,
 * it calls onSetupRequired (e.g., navigate to /setup).
 */
export async function apiFetch(path, options = {}, onSetupRequired) {
  const url = `${API}${path}`;
  try {
    const res  = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });

    const data = await res.json().catch(() => ({
      ok: false, message: 'Invalid server response',
    }));

    // Handle DB not configured → redirect to setup
    if (res.status === 503 && data.code === 'DB_NOT_CONFIGURED') {
      if (typeof onSetupRequired === 'function') {
        onSetupRequired();
      }
      return { status: 503, ...data };
    }

    return { status: res.status, ...data };
  } catch (err) {
    return {
      status:  0,
      ok:      false,
      code:    'NETWORK_ERROR',
      message: 'Cannot reach server — is the backend running?',
    };
  }
}
