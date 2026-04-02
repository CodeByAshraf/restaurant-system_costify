/**
 * /server/config/dbManager.js
 * Dynamic SQL Server Connection Pool Manager
 *
 * - Supports hot-reload: pool can be torn down and re-initialized without
 *   restarting the server.
 * - Password is AES-256-CBC encrypted at rest in database.json.
 * - Exports: pool getter, initPool, testConnection, getStatus
 */

import sql    from 'mssql';
import fs     from 'fs';
import path   from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'database.json');

// ── Encryption config ─────────────────────────────────────────────────────────
// Key is derived from an env variable or a stable machine-specific fallback.
// In production: set DB_ENCRYPTION_KEY in your environment.
const ENCRYPTION_KEY = (() => {
  const raw = process.env.DB_ENCRYPTION_KEY || 'ocash-v5-default-key-change-in-prod';
  return crypto.createHash('sha256').update(raw).digest(); // 32 bytes
})();
const IV_LENGTH = 16;

function encrypt(text) {
  const iv         = crypto.randomBytes(IV_LENGTH);
  const cipher     = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
  const encrypted  = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
  try {
    const [ivHex, encHex] = text.split(':');
    const iv        = Buffer.from(ivHex, 'hex');
    const encrypted = Buffer.from(encHex, 'hex');
    const decipher  = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Failed to decrypt password — check DB_ENCRYPTION_KEY');
  }
}

// ── Config file helpers ────────────────────────────────────────────────────────
export function saveConfig(cfg) {
  const toSave = {
    server:                 cfg.server,
    database:               cfg.database,
    user:                   cfg.user,
    passwordEncrypted:      encrypt(cfg.password),
    port:                   Number(cfg.port) || 1433,
    instance:               cfg.instance  || '',
    trustServerCertificate: !!cfg.trustServerCertificate,
    encrypt:                cfg.encrypt !== false,
    savedAt:                new Date().toISOString(),
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(toSave, null, 2), 'utf8');
  return toSave;
}

export function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return {
      ...raw,
      password: decrypt(raw.passwordEncrypted),
    };
  } catch (err) {
    console.error('[dbManager] Failed to load config:', err.message);
    return null;
  }
}

export function configExists() {
  return fs.existsSync(CONFIG_PATH);
}

// ── Build mssql config object ─────────────────────────────────────────────────
function buildMssqlConfig(cfg) {
  const config = {
    server:   cfg.server,
    database: cfg.database,
    user:     cfg.user,
    password: cfg.password,
    port:     Number(cfg.port) || 1433,
    options: {
      trustServerCertificate: !!cfg.trustServerCertificate,
      encrypt:                cfg.encrypt !== false,
      enableArithAbort:       true,
      connectTimeout:         15000,
      requestTimeout:         30000,
    },
    pool: {
      max:               10,
      min:               0,
      idleTimeoutMillis: 30000,
    },
  };

  // Named instance: server\instance or server,port
  if (cfg.instance) {
    config.server = `${cfg.server}\\${cfg.instance}`;
  }

  return config;
}

// ── Pool state ────────────────────────────────────────────────────────────────
let _pool   = null;
let _status = 'not_configured'; // 'not_configured' | 'connecting' | 'connected' | 'error'
let _lastError = null;

export function getStatus() {
  return {
    status:    _status,
    lastError: _lastError,
    configured: configExists(),
  };
}

// Exposed as a getter so callers always get the live pool reference.
export function getPool() {
  return _pool;
}

// ── Core: close existing pool ─────────────────────────────────────────────────
async function closePool() {
  if (_pool) {
    try {
      await _pool.close();
      console.log('[dbManager] Pool closed.');
    } catch (err) {
      console.warn('[dbManager] Error closing pool:', err.message);
    } finally {
      _pool = null;
    }
  }
}

// ── Core: initialize pool from config object ──────────────────────────────────
export async function initPool(cfg) {
  await closePool();
  _status    = 'connecting';
  _lastError = null;

  try {
    const mssqlCfg = buildMssqlConfig(cfg);
    _pool   = await sql.connect(mssqlCfg);
    _status = 'connected';
    console.log(`[dbManager] Connected → ${cfg.server} / ${cfg.database}`);

    // Reconnect on pool error
    _pool.on('error', (err) => {
      console.error('[dbManager] Pool error:', err.message);
      _status    = 'error';
      _lastError = err.message;
      _pool      = null;
    });

    return { ok: true };
  } catch (err) {
    _status    = 'error';
    _lastError = translateSqlError(err);
    _pool      = null;
    throw err;
  }
}

// ── Boot: auto-connect from saved config ─────────────────────────────────────
export async function autoConnect() {
  const cfg = loadConfig();
  if (!cfg) {
    _status = 'not_configured';
    console.log('[dbManager] No database.json found — awaiting configuration.');
    return false;
  }
  try {
    await initPool(cfg);
    return true;
  } catch (err) {
    console.error('[dbManager] Auto-connect failed:', _lastError);
    return false;
  }
}

// ── Test connection (throws on failure) ───────────────────────────────────────
export async function testConnection(cfg) {
  let testPool = null;
  try {
    const mssqlCfg = buildMssqlConfig(cfg);
    testPool = await sql.connect(mssqlCfg);
    // Minimal smoke test
    await testPool.request().query('SELECT 1 AS ok');
    return { ok: true, message: 'Connection successful' };
  } catch (err) {
    throw new Error(translateSqlError(err));
  } finally {
    if (testPool) {
      try { await testPool.close(); } catch { /* ignore */ }
    }
  }
}

// ── SQL Server error translator ───────────────────────────────────────────────
function translateSqlError(err) {
  const msg = err?.message || String(err);
  const num = err?.number;

  if (num === 18456 || msg.includes('Login failed'))
    return 'Login failed — check username and password.';
  if (num === 4060 || msg.includes('Cannot open database'))
    return `Database not found or access denied.`;
  if (msg.includes('ECONNREFUSED') || msg.includes('Could not connect'))
    return `Cannot reach server — check hostname, port, and firewall rules.`;
  if (msg.includes('ETIMEOUT') || msg.includes('timeout'))
    return `Connection timed out — server may be unreachable or overloaded.`;
  if (msg.includes('self signed') || msg.includes('certificate'))
    return `SSL certificate error — try enabling "Trust Server Certificate".`;
  if (msg.includes('Named Pipes') || msg.includes('TCP/IP'))
    return `SQL Server TCP/IP protocol may be disabled — check SQL Server Configuration Manager.`;
  if (msg.includes('instance') || msg.includes('MSSQLSERVER'))
    return `Named instance not found — check instance name or use IP:port format.`;

  return msg;
}
