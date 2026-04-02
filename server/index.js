/**
 * /server/index.js
 * O-Cash v5.0 — Express API Server
 *
 * Start: node server/index.js
 * Dev:   nodemon server/index.js
 */

import express   from 'express';
import cors      from 'cors';
import helmet    from 'helmet';
import { autoConnect, getStatus } from './config/dbManager.js';
import requireDb       from './middleware/requireDb.js';
import dbSettingsRouter from './routes/dbSettings.js';
import {
  generalLimiter, dbConfigLimiter,
  sanitizeInput, securityHeaders,
  requestLogger, globalErrorHandler,
} from './middleware/security.js';

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Security & Parsing ────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:     ["'self'"],
      scriptSrc:      ["'self'", "'unsafe-inline'"],   // Vite dev needs this
      styleSrc:       ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:        ["'self'", "https://fonts.gstatic.com"],
      imgSrc:         ["'self'", "data:", "blob:"],
      connectSrc:     ["'self'", "http://localhost:3001", "ws://localhost:5173"],
      objectSrc:      ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge:            31536000,
    includeSubDomains: true,
    preload:           true,
  },
  frameguard:         { action: 'deny' },
  noSniff:            true,
  xssFilter:          true,
}));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '512kb' }));  // tighter limit
app.use(express.urlencoded({ extended: true, limit: '512kb' }));
app.use(securityHeaders);
app.use(requestLogger);
app.use(generalLimiter);
app.use(sanitizeInput);

// ── Health check (no DB required) ────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const { status, configured } = getStatus();
  res.json({
    ok:         true,
    server:     'O-Cash API v5.0',
    db:         status,
    configured,
    ts:         new Date().toISOString(),
  });
});

// ── DB Settings routes (exempt from requireDb) ────────────────────────────────
app.use('/api/settings', dbConfigLimiter, dbSettingsRouter);

// ── All other API routes require a live DB connection ────────────────────────
app.use('/api', requireDb);

// ── Example protected route ───────────────────────────────────────────────────
app.get('/api/ping', (req, res) => {
  res.json({ ok: true, message: 'Database is connected and API is live.' });
});

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, message: `Route ${req.method} ${req.path} not found.` });
});

app.use(globalErrorHandler);

// ── Boot ──────────────────────────────────────────────────────────────────────
async function start() {
  console.log('🚀 O-Cash API Server starting...');

  // Attempt auto-connect (non-fatal if it fails)
  const connected = await autoConnect();
  if (connected) {
    console.log('✅ Database connected on startup.');
  } else {
    console.log('⚠️  No database configured — visit /setup to configure.');
  }

  app.listen(PORT, () => {
    console.log(`\n🟢 Server running on http://localhost:${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/api/health`);
    console.log(`   DB:     http://localhost:${PORT}/api/settings/db-status\n`);
  });
}

start().catch(err => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
