/**
 * errors/useErrorHandler.js — Centralized Error Handler Hook
 *
 * THE SINGLE IMPORT that replaces scattered modal.error() and
 * notify.error() calls across the entire codebase.
 *
 * USAGE:
 *   const handleError = useErrorHandler();
 *   try { commitGRN(...) }
 *   catch (err) { handleError(err, opts) }
 *
 * ROUTING:
 *   VALIDATION_ERROR    → toast + setFieldErrors
 *   BUSINESS_RULE_ERROR → warning modal
 *   INSUFFICIENT_STOCK  → warning modal with stock details
 *   WAL_ERROR           → critical modal, blocking
 *   UNKNOWN_ERROR       → error modal, safe fallback
 *
 * NEVER THROWS — always safe to call in any catch block.
 */
import { useCallback } from 'react';
import { useModal }       from '../components/GlobalModal';
import { useToastNotify } from '../hooks/useToastNotify';
import { normalizeError, ERROR_TYPES, SEVERITY } from './errorTypes';

/**
 * useErrorHandler
 *
 * @returns {Object} { handleError, handleResult, createErrorBoundary }
 */
export function useErrorHandler() {
  const modal  = useModal();
  const notify = useToastNotify();

  /**
   * handleError
   * Main entry point — normalizes and routes any error to the correct UI.
   *
   * @param {any}    err  — anything caught in a catch block
   * @param {Object} opts — optional overrides
   *   @param {Function} opts.setFieldErrors — called with { field: message } for validation
   *   @param {string}   opts.context        — where the error happened (for logging)
   *   @param {string}   opts.fallbackMessage— shown instead of generic message
   *   @param {boolean}  opts.silent         — suppress UI, just log
   */
  const handleError = useCallback((err, opts = {}) => {
    const { setFieldErrors, context, fallbackMessage, silent } = opts;

    // Normalize FIRST — always produces consistent AppError
    const appErr = normalizeError(err);

    // Log to console for debugging (structured)
    console.error(
      `[Costify POS Error] ${appErr.type}${context ? ` in ${context}` : ''}:`,
      appErr.message,
      appErr.original !== err ? appErr : ''
    );

    // Silent mode — log only, no UI
    if (silent) return;

    // ── Route to correct UI based on strategy ────────────────────
    switch (appErr.uiStrategy) {

      // ── Validation: toast for speed + field highlighting ────────
      case 'field_error': {
        const msg = fallbackMessage || appErr.message;
        notify.validation(msg);
        // Highlight specific fields if handler provided
        if (setFieldErrors && Object.keys(appErr.fields).length > 0) {
          setFieldErrors(appErr.fields);
        }
        break;
      }

      // ── Business rule / stock: warning modal with explanation ───
      case 'warning_toast': {
        const msg = fallbackMessage || appErr.message;
        // For stock errors, show as modal (more detail than toast)
        if (appErr.type === ERROR_TYPES.INSUFFICIENT_STOCK) {
          modal.warning(msg, {
            title:   appErr.title,
            content: appErr.all.length > 1 ? appErr.all.join('\n') : undefined,
          });
        } else {
          notify.warning(`${appErr.icon} ${msg}`);
        }
        break;
      }

      // ── WAL: critical blocking modal — never auto-dismiss ───────
      case 'critical_modal': {
        modal.error(
          fallbackMessage || appErr.message,
          {
            title:   appErr.title,
            content: 'يرجى إعادة تحميل الصفحة. إذا تكرر الخطأ، تحقق من مساحة التخزين المتاحة في المتصفح.\n\nالعملية لم تُطبَّق — لا يوجد تلف في البيانات.',
          }
        );
        break;
      }

      // ── Unknown / generic: error modal with safe message ────────
      case 'error_modal':
      default: {
        const msg = fallbackMessage || appErr.message;
        modal.error(msg, { title: appErr.title });
        break;
      }
    }
  }, [modal, notify]);

  /**
   * handleResult
   * For functions that return { ok, reason } or { ok, first, fields }
   * instead of throwing. Returns true if ok, false + shows error if not.
   *
   * @example
   *   const result = validateFinalPost(countId);
   *   if (!handleResult(result, { context: 'InventoryTab' })) return;
   *   // proceed — result was ok
   *
   * @param {Object} result — { ok, reason?, first?, fields?, code? }
   * @param {Object} opts   — same as handleError opts
   * @returns {boolean} true if result.ok, false otherwise
   */
  const handleResult = useCallback((result, opts = {}) => {
    if (result?.ok) return true;
    handleError(result, opts);
    return false;
  }, [handleError]);

  /**
   * createErrorBoundary
   * Returns a stable catch handler for a specific context.
   * Useful when you need to bind a context name once.
   *
   * @example
   *   const onError = createErrorBoundary('commitGRN');
   *   try { commitGRN(...) } catch(err) { onError(err) }
   */
  const createErrorBoundary = useCallback((context, opts = {}) => {
    return (err) => handleError(err, { context, ...opts });
  }, [handleError]);

  return { handleError, handleResult, createErrorBoundary };
}

/**
 * withErrorHandling
 * Wraps an async/sync function with automatic error handling.
 * Returns the wrapped function — errors are caught and routed to UI.
 *
 * NOTE: This is a factory function, NOT a hook.
 * Use it inside a component that already has handleError.
 *
 * @example
 *   const safeSave = withErrorHandling(handleSave, handleError,
 *     "InboundTab.handleSave");
 *   // button: onClick={safeSave}
 */
export function withErrorHandling(fn, handleError, opts = {}) {
  return async function safeWrapped(...args) {
    try {
      return await fn(...args);
    } catch (err) {
      handleError(err, opts);
    }
  };
}
