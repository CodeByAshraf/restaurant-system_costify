/**
 * /server/middleware/security.js
 * Production security middleware stack
 */

import { rateLimit } from 'express-rate-limit';

// ── Rate limiters ─────────────────────────────────────────────────────────────

// General API rate limit: 200 requests / 15 min per IP
export const generalLimiter = rateLimit({
  windowMs:   15 * 60 * 1000,
  max:        200,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { ok: false, code: 'RATE_LIMITED', message: 'Too many requests. Try again in 15 minutes.' },
  skip: (req) => req.path === '/api/health',
});

// DB config endpoint: 10 attempts / 15 min
export const dbConfigLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      10,
  message: { ok: false, code: 'RATE_LIMITED', message: 'Too many config attempts.' },
});

// ── Input sanitization middleware ─────────────────────────────────────────────
const DANGEROUS_PATTERNS = [
  /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
  /javascript:/gi,
  /on\w+\s*=/gi,
  /<\s*iframe/gi,
  /\bDROP\b|\bDELETE\b|\bTRUNCATE\b|\bUNION\b/gi,
];

function sanitizeValue(val) {
  if (typeof val !== 'string') return val;
  let clean = val.trim();
  DANGEROUS_PATTERNS.forEach(p => { clean = clean.replace(p, ''); });
  return clean;
}

function sanitizeDeep(obj) {
  if (Array.isArray(obj))      return obj.map(sanitizeDeep);
  if (obj && typeof obj === 'object') {
    const result = {};
    for (const [k, v] of Object.entries(obj)) result[k] = sanitizeDeep(v);
    return result;
  }
  return sanitizeValue(obj);
}

export function sanitizeInput(req, res, next) {
  if (req.body)   req.body   = sanitizeDeep(req.body);
  if (req.query)  req.query  = sanitizeDeep(req.query);
  if (req.params) req.params = sanitizeDeep(req.params);
  next();
}

// ── Security headers (supplement helmet) ─────────────────────────────────────
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options',    'nosniff');
  res.setHeader('X-Frame-Options',           'DENY');
  res.setHeader('X-XSS-Protection',          '1; mode=block');
  res.setHeader('Referrer-Policy',           'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy',        'camera=(), microphone=(), geolocation=()');
  res.removeHeader('X-Powered-By');
  next();
}

// ── Request logger ────────────────────────────────────────────────────────────
export function requestLogger(req, res, next) {
  const start = Date.now();
  const ip    = req.ip || req.connection?.remoteAddress || 'unknown';

  res.on('finish', () => {
    const ms     = Date.now() - start;
    const level  = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO';
    const line   = `[${new Date().toISOString()}] ${level} ${req.method} ${req.path} ${res.statusCode} ${ms}ms IP:${ip}`;

    if (process.env.NODE_ENV !== 'test') {
      if (level === 'ERROR')      console.error(line);
      else if (level === 'WARN')  console.warn(line);
      else if (ms > 1000)         console.warn(`[SLOW] ${line}`);
    }
  });
  next();
}

// ── Global error handler ──────────────────────────────────────────────────────
export function globalErrorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || err.status || 500;
  const isProd     = process.env.NODE_ENV === 'production';

  // Log full details server-side
  console.error(`[ERROR] ${req.method} ${req.path}`, {
    message: err.message,
    stack:   err.stack?.slice(0, 500),
    code:    err.code,
  });

  // Send safe response to client
  res.status(statusCode).json({
    ok:      false,
    code:    err.code || 'INTERNAL_ERROR',
    message: isProd ? 'An error occurred. Please try again.' : err.message,
    // Never expose stack traces to clients
  });
}
