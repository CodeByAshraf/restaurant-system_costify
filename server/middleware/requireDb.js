/**
 * /server/middleware/requireDb.js
 *
 * Middleware that gates API routes behind a live database connection.
 *
 * Exemptions (bypass this middleware):
 *   - All /api/settings/* routes (needed for initial setup)
 *   - GET /api/health
 *
 * When DB is not configured:
 *   → 503 { code: 'DB_NOT_CONFIGURED' }  — frontend redirects to /setup
 *
 * When DB is configured but disconnected:
 *   → 503 { code: 'DB_UNAVAILABLE' }     — frontend shows retry banner
 */

import { getPool, getStatus, configExists } from '../config/dbManager.js';

// Routes that must work even without a database
const EXEMPT_PATTERNS = [
  /^\/api\/settings\//,
  /^\/api\/health$/,
];

function isExempt(path) {
  return EXEMPT_PATTERNS.some(p => p.test(path));
}

export default function requireDb(req, res, next) {
  if (isExempt(req.path)) return next();

  const { status } = getStatus();

  if (!configExists()) {
    return res.status(503).json({
      ok:      false,
      code:    'DB_NOT_CONFIGURED',
      message: 'Database is not configured. Please complete setup first.',
      setupUrl: '/setup',
    });
  }

  if (status !== 'connected' || !getPool()) {
    return res.status(503).json({
      ok:      false,
      code:    'DB_UNAVAILABLE',
      message: 'Database connection is not available. Please check settings.',
      status,
    });
  }

  next();
}
