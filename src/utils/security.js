/**
 * src/utils/security.js
 * Security utilities — hashing, sanitization, rate limiting, CSRF
 * Pure browser-compatible implementation (no server deps needed for frontend).
 */

// ── Password hashing (SHA-256 via SubtleCrypto) ──────────────────────────────
// In production, use bcrypt on the server. This is for the local-first frontend.
export async function hashPassword(plain) {
  if (!plain) return '';
  try {
    const encoder = new TextEncoder();
    // Use a fixed salt per installation — in production derive from server secret
    const salt    = 'ocash-v5-salt-2025';
    const data    = encoder.encode(salt + plain);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    const hashArr = Array.from(new Uint8Array(hashBuf));
    return hashArr.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Fallback for environments without SubtleCrypto
    return btoa(encodeURIComponent(plain));
  }
}

export async function verifyPassword(plain, hashed) {
  if (!plain || !hashed) return false;
  // Support legacy plain-text passwords during migration
  if (hashed === plain) return true;
  const h = await hashPassword(plain);
  return h === hashed;
}

// ── Synchronous hash (for initial state) ─────────────────────────────────────
export function hashSync(plain) {
  // Simple deterministic obfuscation for storing defaults
  // Replace with async hashPassword on first login
  if (!plain) return '';
  let hash = 0;
  const str = 'ocash-salt-' + plain;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return 'h:' + Math.abs(hash).toString(36);
}

// ── Input sanitization ────────────────────────────────────────────────────────
const HTML_ENTITIES = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#x27;', '/':'&#x2F;' };

export function sanitizeString(str) {
  if (str == null) return '';
  return String(str).replace(/[&<>"'/]/g, c => HTML_ENTITIES[c] || c);
}

export function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const result = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === 'string') result[key] = sanitizeString(val);
    else if (typeof val === 'object' && val !== null) result[key] = sanitizeObject(val);
    else result[key] = val;
  }
  return result;
}

// Strip SQL injection patterns from strings
export function sanitizeForSQL(str) {
  if (!str) return '';
  return String(str)
    .replace(/['";\\]/g, '')
    .replace(/\b(DROP|DELETE|INSERT|UPDATE|SELECT|UNION|ALTER|CREATE|EXEC|EXECUTE)\b/gi, '')
    .trim();
}

// ── Brute force protection (in-memory, per-session) ───────────────────────────
const loginAttempts = new Map(); // userId → { count, lockedUntil }
const MAX_ATTEMPTS  = 5;
const LOCKOUT_MS    = 15 * 60 * 1000; // 15 minutes

export function checkLoginAttempts(userId) {
  const rec = loginAttempts.get(userId);
  if (!rec) return { allowed: true, remaining: MAX_ATTEMPTS };

  if (rec.lockedUntil && Date.now() < rec.lockedUntil) {
    const minutesLeft = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
    return { allowed: false, remaining: 0, minutesLeft };
  }

  if (rec.lockedUntil && Date.now() >= rec.lockedUntil) {
    loginAttempts.delete(userId);
    return { allowed: true, remaining: MAX_ATTEMPTS };
  }

  return { allowed: rec.count < MAX_ATTEMPTS, remaining: MAX_ATTEMPTS - rec.count };
}

export function recordLoginFailure(userId) {
  const rec = loginAttempts.get(userId) || { count: 0 };
  rec.count += 1;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.lockedUntil = Date.now() + LOCKOUT_MS;
  }
  loginAttempts.set(userId, rec);
}

export function recordLoginSuccess(userId) {
  loginAttempts.delete(userId);
}

// ── Input validation ──────────────────────────────────────────────────────────
export const validators = {
  required:    (v) => v != null && String(v).trim() !== '',
  minLength:   (v, n) => String(v).length >= n,
  maxLength:   (v, n) => String(v).length <= n,
  numeric:     (v) => !isNaN(+v) && isFinite(+v),
  positive:    (v) => +v > 0,
  nonNegative: (v) => +v >= 0,
  date:        (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)),
  arabicOrLatin: (v) => /^[\u0600-\u06FFa-zA-Z0-9\s\-_.()]+$/.test(v),
  safeText:    (v) => !/<[^>]*>/.test(v),   // no HTML tags
  email:       (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  phone:       (v) => /^[0-9+\-\s()]{7,20}$/.test(v),
};

export function validate(value, rules, label = 'الحقل') {
  for (const rule of rules) {
    if (rule === 'required' && !validators.required(value))
      return `${label} مطلوب`;
    if (Array.isArray(rule)) {
      const [name, ...args] = rule;
      if (validators[name] && !validators[name](value, ...args)) {
        if (name === 'minLength') return `${label} لا يقل عن ${args[0]} أحرف`;
        if (name === 'maxLength') return `${label} لا يزيد عن ${args[0]} أحرف`;
        if (name === 'positive')  return `${label} يجب أن يكون أكبر من صفر`;
        if (name === 'numeric')   return `${label} يجب أن يكون رقماً`;
        if (name === 'safeText')  return `${label} يحتوي على رموز غير مسموح بها`;
        return `${label} غير صالح`;
      }
    }
    if (typeof rule === 'string' && rule !== 'required' && validators[rule] && !validators[rule](value))
      return `${label} غير صالح`;
  }
  return null;
}

// ── CSRF token (for future API calls) ────────────────────────────────────────
export function generateCSRFToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Store token in sessionStorage (not localStorage — cleared on tab close)
export const csrfToken = {
  get() {
    let token = sessionStorage.getItem('ocash_csrf');
    if (!token) {
      token = generateCSRFToken();
      sessionStorage.setItem('ocash_csrf', token);
    }
    return token;
  },
  validate(token) {
    return token === sessionStorage.getItem('ocash_csrf');
  },
};

// ── Content Security Policy helper ───────────────────────────────────────────
export function getSecurityHeaders() {
  return {
    'X-CSRF-Token': csrfToken.get(),
    'Content-Type': 'application/json',
  };
}
