/**
 * errors/errorTypes.js — Centralized Error Type System
 * ══════════════════════════════════════════════════════════════════
 *
 * Single source of truth for all error types in Costify POS.
 *
 * DESIGN:
 *   Every error in the system is normalized to AppError shape
 *   before being routed to the UI. This means:
 *     - Zod validation errors → AppError
 *     - WAL crash errors      → AppError
 *     - Stock errors          → AppError
 *     - Raw JS errors         → AppError
 *     - String throws         → AppError
 *
 * NO LOGIC CHANGE — this file is classification + normalization only.
 * The WAL, Zod, and calculation logic remain untouched.
 * ══════════════════════════════════════════════════════════════════
 */

// ── Error type constants ──────────────────────────────────────────
export const ERROR_TYPES = Object.freeze({
  VALIDATION_ERROR:    'VALIDATION_ERROR',    // Zod schema failures
  BUSINESS_RULE_ERROR: 'BUSINESS_RULE_ERROR', // Duplicate invoice, period mismatch
  INSUFFICIENT_STOCK:  'INSUFFICIENT_STOCK',  // Stock < requested qty
  WAL_ERROR:           'WAL_ERROR',           // Write-Ahead Log failure (critical)
  PERMISSION_ERROR:    'PERMISSION_ERROR',     // Unauthorized action
  NOT_FOUND_ERROR:     'NOT_FOUND_ERROR',     // Record doesn't exist
  UNKNOWN_ERROR:       'UNKNOWN_ERROR',        // Unclassified / unexpected
});

// ── Severity levels ───────────────────────────────────────────────
export const SEVERITY = Object.freeze({
  ERROR:   'error',    // Blocking — user must fix before proceeding
  WARNING: 'warning',  // Non-blocking — informs, doesn't block
  CRITICAL:'critical', // System integrity at risk — WAL failures
  INFO:    'info',     // Informational only
});

// ── Arabic display config per error type ─────────────────────────
const ERROR_CONFIG = {
  [ERROR_TYPES.VALIDATION_ERROR]: {
    defaultTitle: '⚠️ خطأ في البيانات',
    severity:     SEVERITY.ERROR,
    icon:         '⚠️',
    // Show first field error + highlight fields
    uiStrategy:   'field_error',
  },
  [ERROR_TYPES.BUSINESS_RULE_ERROR]: {
    defaultTitle: '⚠️ قاعدة عمل مخالفة',
    severity:     SEVERITY.WARNING,
    icon:         '🚫',
    // Show warning toast
    uiStrategy:   'warning_toast',
  },
  [ERROR_TYPES.INSUFFICIENT_STOCK]: {
    defaultTitle: '⚠️ رصيد غير كافٍ',
    severity:     SEVERITY.WARNING,
    icon:         '📦',
    // Show warning toast with details
    uiStrategy:   'warning_toast',
  },
  [ERROR_TYPES.WAL_ERROR]: {
    defaultTitle: '🔴 خطأ حرج في النظام',
    severity:     SEVERITY.CRITICAL,
    icon:         '🔴',
    // Show blocking modal — do NOT dismiss automatically
    uiStrategy:   'critical_modal',
  },
  [ERROR_TYPES.PERMISSION_ERROR]: {
    defaultTitle: '🔒 غير مصرح',
    severity:     SEVERITY.ERROR,
    icon:         '🔒',
    uiStrategy:   'error_modal',
  },
  [ERROR_TYPES.NOT_FOUND_ERROR]: {
    defaultTitle: 'السجل غير موجود',
    severity:     SEVERITY.WARNING,
    icon:         '🔍',
    uiStrategy:   'warning_toast',
  },
  [ERROR_TYPES.UNKNOWN_ERROR]: {
    defaultTitle: 'حدث خطأ غير متوقع',
    severity:     SEVERITY.ERROR,
    icon:         '❌',
    uiStrategy:   'error_modal',
  },
};

/**
 * getErrorConfig
 * Returns display config for a given error type.
 * Always returns something safe (defaults to UNKNOWN_ERROR config).
 */
export function getErrorConfig(type) {
  return ERROR_CONFIG[type] || ERROR_CONFIG[ERROR_TYPES.UNKNOWN_ERROR];
}

// ════════════════════════════════════════════════════════════════
// NORMALIZER — converts ANY thrown value into a consistent AppError
// ════════════════════════════════════════════════════════════════

/**
 * AppError — the normalized shape used throughout the UI.
 * Every error that reaches a component is this shape.
 *
 * @typedef {Object} AppError
 * @property {string}   type      — one of ERROR_TYPES
 * @property {string}   message   — human-readable Arabic message
 * @property {string}   [title]   — modal title
 * @property {Object}   [fields]  — field-specific errors (validation only)
 * @property {string[]} [all]     — all error messages (validation only)
 * @property {string}   severity  — one of SEVERITY
 * @property {string}   uiStrategy — how to display this error
 * @property {string}   icon      — emoji for display
 * @property {Error}    [original]— the original thrown value (for logging)
 */

/**
 * normalizeError
 * Converts any caught value into a consistent AppError object.
 *
 * Handles:
 *   - Validation errors from Zod validators (err.validationError)
 *   - WAL errors (err.message includes 'WAL' or 'WAL_ERROR' code)
 *   - Stock errors (err.code === 'INSUFFICIENT_STOCK')
 *   - Business rule errors (err.code === 'BUSINESS_RULE_ERROR')
 *   - Plain Error objects
 *   - String throws
 *   - null / undefined
 *
 * @param {any} err — anything caught in a catch block
 * @returns {AppError}
 */
export function normalizeError(err) {
  // ── Case 1: Already a structured validation error (from validators.js) ──
  if (err?.validationError) {
    const ve = err.validationError;
    const type = ve.code === ERROR_TYPES.BUSINESS_RULE_ERROR
      ? ERROR_TYPES.BUSINESS_RULE_ERROR
      : ve.code === ERROR_TYPES.INSUFFICIENT_STOCK
        ? ERROR_TYPES.INSUFFICIENT_STOCK
        : ERROR_TYPES.VALIDATION_ERROR;
    const config = getErrorConfig(type);
    return {
      type,
      message:  ve.first   || ve.summary || 'خطأ في البيانات',
      title:    config.defaultTitle,
      fields:   ve.fields  || {},
      all:      ve.all     || [ve.first || ''],
      summary:  ve.summary || ve.first,
      severity: config.severity,
      uiStrategy: config.uiStrategy,
      icon:     config.icon,
      original: err,
    };
  }

  // ── Case 2: Raw validation result object (ok: false from validateXxx) ──
  if (err?.ok === false && err?.code) {
    const type = Object.values(ERROR_TYPES).includes(err.code)
      ? err.code
      : ERROR_TYPES.VALIDATION_ERROR;
    const config = getErrorConfig(type);
    return {
      type,
      message:    err.first   || err.summary || 'خطأ في البيانات',
      title:      config.defaultTitle,
      fields:     err.fields  || {},
      all:        err.all     || [],
      summary:    err.summary || err.first,
      severity:   config.severity,
      uiStrategy: config.uiStrategy,
      icon:       config.icon,
      original:   err,
    };
  }

  // ── Case 3: WAL error ────────────────────────────────────────────
  const isWAL = (
    err?.code === 'WAL_ERROR' ||
    (typeof err?.message === 'string' && (
      err.message.includes('WAL') ||
      err.message.includes('localStorage') ||
      err.message.includes('مساحة التخزين')
    ))
  );
  if (isWAL) {
    const config = getErrorConfig(ERROR_TYPES.WAL_ERROR);
    return {
      type:       ERROR_TYPES.WAL_ERROR,
      message:    err?.message || 'فشل حفظ سجل العملية — تحقق من مساحة التخزين',
      title:      config.defaultTitle,
      fields:     {},
      all:        [err?.message || ''],
      summary:    'فشل النظام في تسجيل العملية بشكل آمن',
      severity:   config.severity,
      uiStrategy: config.uiStrategy,
      icon:       config.icon,
      original:   err,
    };
  }

  // ── Case 4: Stock error ──────────────────────────────────────────
  if (err?.code === ERROR_TYPES.INSUFFICIENT_STOCK) {
    const config = getErrorConfig(ERROR_TYPES.INSUFFICIENT_STOCK);
    return {
      type:       ERROR_TYPES.INSUFFICIENT_STOCK,
      message:    err.message || 'الرصيد غير كافٍ',
      title:      config.defaultTitle,
      fields:     err.fields || {},
      all:        [err.message || ''],
      summary:    err.message,
      severity:   config.severity,
      uiStrategy: config.uiStrategy,
      icon:       config.icon,
      original:   err,
    };
  }

  // ── Case 5: Business rule error ──────────────────────────────────
  if (err?.code === ERROR_TYPES.BUSINESS_RULE_ERROR) {
    const config = getErrorConfig(ERROR_TYPES.BUSINESS_RULE_ERROR);
    return {
      type:       ERROR_TYPES.BUSINESS_RULE_ERROR,
      message:    err.message || err.reason || 'قاعدة عمل مخالفة',
      title:      config.defaultTitle,
      fields:     {},
      all:        [err.message || err.reason || ''],
      summary:    err.message || err.reason,
      severity:   config.severity,
      uiStrategy: config.uiStrategy,
      icon:       config.icon,
      original:   err,
    };
  }

  // ── Case 6: Inventory validation result (ok: false, reason: string) ─
  if (err?.ok === false && err?.reason) {
    const config = getErrorConfig(ERROR_TYPES.BUSINESS_RULE_ERROR);
    return {
      type:       ERROR_TYPES.BUSINESS_RULE_ERROR,
      message:    err.reason,
      title:      config.defaultTitle,
      fields:     {},
      all:        [err.reason],
      summary:    err.reason,
      severity:   config.severity,
      uiStrategy: config.uiStrategy,
      icon:       config.icon,
      original:   err,
    };
  }

  // ── Case 7: Plain Error / string ────────────────────────────────
  const message = typeof err === 'string'
    ? err
    : err?.message || 'حدث خطأ غير متوقع — يرجى المحاولة مرة أخرى';

  const config = getErrorConfig(ERROR_TYPES.UNKNOWN_ERROR);
  return {
    type:       ERROR_TYPES.UNKNOWN_ERROR,
    message,
    title:      config.defaultTitle,
    fields:     {},
    all:        [message],
    summary:    message,
    severity:   config.severity,
    uiStrategy: config.uiStrategy,
    icon:       config.icon,
    original:   err,
  };
}
