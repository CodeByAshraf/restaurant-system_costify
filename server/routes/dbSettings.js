/**
 * /server/routes/dbSettings.js
 * API Routes for Database Configuration
 *
 * POST /api/settings/test-db-config  — test only, no save
 * POST /api/settings/save-db-config  — test + save + hot-reload pool
 * GET  /api/settings/db-status       — returns current pool status
 * GET  /api/settings/db-config       — returns config (password redacted)
 * DELETE /api/settings/db-config     — remove config (reset to setup mode)
 */

import express  from 'express';
import {
  testConnection,
  initPool,
  saveConfig,
  loadConfig,
  getStatus,
  configExists,
} from '../config/dbManager.js';

const router = express.Router();

// ── Admin token auth for write operations ─────────────────────────────────────
// Token must be set via DB_ADMIN_TOKEN env variable in production.
// In dev mode (NODE_ENV=development) with no token set, write ops are allowed
// from localhost only — still safer than no protection at all.
function requireAdminToken(req, res, next) {
  const adminToken = process.env.DB_ADMIN_TOKEN;
  const isProd     = process.env.NODE_ENV === 'production';

  // Production: always require token
  if (isProd) {
    const provided = req.headers['x-admin-token'] || req.headers['authorization']?.replace('Bearer ', '');
    if (!adminToken) {
      return res.status(503).json({ ok: false, code: 'SERVER_MISCONFIGURED',
        message: 'DB_ADMIN_TOKEN is not set. Configure it before using this endpoint.' });
    }
    if (!provided || provided !== adminToken) {
      return res.status(401).json({ ok: false, code: 'UNAUTHORIZED',
        message: 'Valid admin token required.' });
    }
    return next();
  }

  // Development: allow localhost without token, but warn if no token set
  const ip = req.ip || req.connection?.remoteAddress || '';
  const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  if (!isLocal) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED',
      message: 'Non-localhost access requires DB_ADMIN_TOKEN in development.' });
  }
  next();
}

// ── Input validation ──────────────────────────────────────────────────────────
function validateDbConfig(body) {
  const errors = [];
  const { server, database, user, password, port } = body;

  if (!server?.trim())    errors.push('server is required');
  if (!database?.trim())  errors.push('database is required');
  if (!user?.trim())      errors.push('user (username) is required');
  if (!password)          errors.push('password is required');
  if (port && (isNaN(port) || port < 1 || port > 65535))
    errors.push('port must be between 1 and 65535');

  return errors;
}

function sanitizeConfig(body) {
  return {
    server:                 String(body.server || '').trim(),
    database:               String(body.database || '').trim(),
    user:                   String(body.user || '').trim(),
    password:               String(body.password || ''),
    port:                   Number(body.port) || 1433,
    instance:               String(body.instance || '').trim(),
    trustServerCertificate: Boolean(body.trustServerCertificate),
    encrypt:                body.encrypt !== false,
  };
}

// ── GET /api/settings/db-status ───────────────────────────────────────────────
router.get('/db-status', (req, res) => {
  const status = getStatus();
  res.json({
    ok:         status.status === 'connected',
    status:     status.status,
    configured: status.configured,
    lastError:  status.lastError,
  });
});

// ── GET /api/settings/db-config ───────────────────────────────────────────────
router.get('/db-config', (req, res) => {
  if (!configExists()) {
    return res.status(404).json({
      ok:      false,
      code:    'NOT_CONFIGURED',
      message: 'No database configuration found.',
    });
  }

  const cfg = loadConfig();
  if (!cfg) {
    return res.status(500).json({ ok: false, message: 'Failed to read configuration.' });
  }

  // Redact password
  res.json({
    ok: true,
    config: {
      server:                 cfg.server,
      database:               cfg.database,
      user:                   cfg.user,
      port:                   cfg.port,
      instance:               cfg.instance,
      trustServerCertificate: cfg.trustServerCertificate,
      encrypt:                cfg.encrypt,
      savedAt:                cfg.savedAt,
    },
  });
});

// ── POST /api/settings/test-db-config ────────────────────────────────────────
router.post('/test-db-config', requireAdminToken, async (req, res) => {
  const errors = validateDbConfig(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', errors });
  }

  const cfg = sanitizeConfig(req.body);

  try {
    await testConnection(cfg);
    res.json({
      ok:      true,
      message: `Successfully connected to "${cfg.database}" on ${cfg.server}`,
    });
  } catch (err) {
    res.status(400).json({
      ok:      false,
      code:    'CONNECTION_FAILED',
      message: err.message,
    });
  }
});

// ── POST /api/settings/save-db-config ────────────────────────────────────────
router.post('/save-db-config', requireAdminToken, async (req, res) => {
  const errors = validateDbConfig(req.body);
  if (errors.length) {
    return res.status(400).json({ ok: false, code: 'VALIDATION_ERROR', errors });
  }

  const cfg = sanitizeConfig(req.body);

  // Step 1: Test connection before saving
  try {
    await testConnection(cfg);
  } catch (err) {
    return res.status(400).json({
      ok:      false,
      code:    'CONNECTION_FAILED',
      message: err.message,
      hint:    'Connection test failed — configuration not saved.',
    });
  }

  // Step 2: Persist config (password encrypted)
  try {
    saveConfig(cfg);
  } catch (err) {
    return res.status(500).json({
      ok:      false,
      code:    'SAVE_FAILED',
      message: 'Failed to write configuration file: ' + err.message,
    });
  }

  // Step 3: Hot-reload the live pool — no server restart needed
  try {
    await initPool(cfg);
  } catch (err) {
    // Config is saved but pool failed — client should be aware
    return res.status(207).json({
      ok:      false,
      code:    'POOL_RELOAD_FAILED',
      message: 'Config saved but pool failed to re-initialize: ' + err.message,
      hint:    'Restart the server to retry.',
    });
  }

  res.json({
    ok:      true,
    message: `Connected to "${cfg.database}" on ${cfg.server}. Pool reloaded — no restart needed.`,
    config: {
      server:   cfg.server,
      database: cfg.database,
      user:     cfg.user,
      port:     cfg.port,
    },
  });
});

// ── DELETE /api/settings/db-config ───────────────────────────────────────────
router.delete('/db-config', requireAdminToken, async (req, res) => {
  const { getPool } = await import('../config/dbManager.js');
  try {
    const pool = getPool();
    if (pool) await pool.close();
  } catch { /* ignore */ }

  const fs   = await import('fs');
  const path = await import('path');
  const { fileURLToPath } = await import('url');
  const __dirname  = path.dirname(fileURLToPath(import.meta.url));
  const configPath = path.join(__dirname, '../config/database.json');

  if (fs.existsSync(configPath)) {
    fs.unlinkSync(configPath);
  }

  res.json({ ok: true, message: 'Database configuration removed. App returned to setup mode.' });
});

export default router;
