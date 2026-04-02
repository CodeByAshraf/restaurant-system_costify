// src/hooks/useErrorHandler.js
// hook مركزي لمعالجة الأخطاء في الـ async operations
import { useState, useCallback } from 'react';

// ── ترجمة رسائل الخطأ للعربي ─────────────────────────────────
const translateError = (error) => {
  const msg = error?.message || String(error);

  if (msg.includes('localStorage') || msg.includes('QuotaExceeded'))
    return 'المساحة التخزينية ممتلئة — حذف بيانات قديمة سيحل المشكلة';
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('Failed to fetch'))
    return 'خطأ في الاتصال بالشبكة — تحقق من اتصال الإنترنت';
  if (msg.includes('JSON') || msg.includes('SyntaxError'))
    return 'بيانات تالفة أو غير صالحة';
  if (msg.includes('undefined') || msg.includes('null'))
    return 'بيانات مفقودة أو غير مكتملة';
  if (msg.includes('permission') || msg.includes('Unauthorized'))
    return 'ليس لديك صلاحية لهذه العملية';
  if (msg.includes('popup') || msg.includes('window'))
    return 'المتصفح حجب نافذة منبثقة — يرجى السماح بالنوافذ المنبثقة';
  if (msg.includes('ExcelJS') || msg.includes('xlsx'))
    return 'فشل تصدير الملف — تحقق من اتصال الإنترنت';

  return msg.length > 120 ? msg.slice(0, 120) + '...' : msg;
};

// ── Hook رئيسي ───────────────────────────────────────────────
export function useErrorHandler(toast) {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);

  // تنفيذ عملية async مع error handling تلقائي
  const run = useCallback(async (fn, options = {}) => {
    const {
      onSuccess,
      successMsg,
      errorMsg,
      showLoading = true,
    } = options;

    if (showLoading) setLoading(true);
    setError(null);

    try {
      const result = await fn();
      if (successMsg && toast) toast.success(successMsg);
      if (onSuccess) onSuccess(result);
      return result;
    } catch (err) {
      const friendly = translateError(err);
      const msg = errorMsg || friendly;
      setError(msg);
      if (toast) toast.error(msg);
      console.error('[useErrorHandler]', err);
      return null;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [toast]);

  // تنفيذ عملية sync مع error handling
  const safely = useCallback((fn, errorMsg) => {
    try {
      return fn();
    } catch (err) {
      const friendly = translateError(err);
      const msg = errorMsg || friendly;
      setError(msg);
      if (toast) toast.error(msg);
      console.error('[safely]', err);
      return null;
    }
  }, [toast]);

  const clearError = useCallback(() => setError(null), []);

  return { loading, error, run, safely, clearError };
}

// ── Safe localStorage wrapper ─────────────────────────────────
export const storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try {
      const serialized = JSON.stringify(value);
      localStorage.setItem(key, serialized);

      // ── مراقبة حجم localStorage ─────────────────────────────
      try {
        const totalBytes = Object.keys(localStorage).reduce((sum, k) => {
          return sum + (localStorage.getItem(k)?.length || 0) * 2; // UTF-16
        }, 0);
        const totalMB = totalBytes / (1024 * 1024);
        if (totalMB > 3) {
          console.warn(`[Costify POS] localStorage usage: ${totalMB.toFixed(1)}MB — approaching limit`);
          // Dispatch custom event for UI warning
          window.dispatchEvent(new CustomEvent('ocash:storage-warning', {
            detail: { usageMB: +totalMB.toFixed(1), limitMB: 5 }
          }));
        }
      } catch { /* silent */ }

      return true;
    } catch (e) {
      if (e.name === 'QuotaExceededError') {
        console.error('[Costify POS] localStorage FULL — cannot save data');
        window.dispatchEvent(new CustomEvent('ocash:storage-full'));
      } else {
        console.warn(`[storage] Failed to save "${key}":`, e.message);
      }
      return false;
    }
  },
  remove(key) {
    try { localStorage.removeItem(key); return true; }
    catch { return false; }
  },
};

// ── Safe JSON parse ───────────────────────────────────────────
export const safeJSON = {
  parse(str, fallback = null) {
    try { return JSON.parse(str); }
    catch { return fallback; }
  },
  stringify(val, fallback = '{}') {
    try { return JSON.stringify(val); }
    catch { return fallback; }
  },
};
