/**
 * useFormSubmit — adds loading state to any save operation
 *
 * WHY:
 * Every module had save buttons that:
 * 1. Could be double-clicked (no protection)
 * 2. Gave no visual feedback while processing
 * 3. Had no error handling for unexpected failures
 *
 * This hook wraps any synchronous or async save function and returns:
 * - `submitting` — boolean to disable the button and show spinner
 * - `submit(fn)` — call this instead of the save function directly
 * - `error` — the last error message (if any)
 *
 * WHY A HOOK INSTEAD OF MODIFYING EACH MODULE:
 * Modules are already complex. Adding `submitting` state to each one
 * means touching 20 files. This hook wraps the save pattern once.
 *
 * USAGE IN A MODULE:
 *   const { submitting, submit } = useFormSubmit();
 *
 *   const handleSave = () => {
 *     submit(() => {
 *       validateAndSave();   // existing save logic, unchanged
 *     });
 *   };
 *
 *   <button onClick={handleSave} disabled={submitting}>
 *     {submitting ? <PageLoader variant="inline" label="جاري الحفظ..." /> : '💾 حفظ'}
 *   </button>
 *
 * ASYNC USAGE:
 *   const handleSave = () => {
 *     submit(async () => {
 *       await api.save(data);
 *     }, {
 *       successMsg: 'تم الحفظ بنجاح',
 *       errorMsg: 'فشل الحفظ — حاول مرة أخرى',
 *       toast,   // optional: show toast on success/error
 *     });
 *   };
 */

import { useState, useCallback } from 'react';

export function useFormSubmit() {
  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState(null);

  const submit = useCallback(async (fn, options = {}) => {
    const { successMsg, errorMsg, toast, onSuccess, onError } = options;

    if (submitting) return; // guard against double-submit

    setSubmitting(true);
    setError(null);

    try {
      const result = await fn();
      if (successMsg && toast) toast.success(successMsg);
      if (onSuccess) onSuccess(result);
      return result;
    } catch (err) {
      const msg = errorMsg || err?.message || 'حدث خطأ غير متوقع';
      setError(msg);
      if (toast) toast.error(msg);
      if (onError) onError(err);
      console.error('[useFormSubmit]', err);
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [submitting]);

  const clearError = useCallback(() => setError(null), []);

  return { submitting, submit, error, clearError };
}

/**
 * SubmitButton — pre-wired button that shows loading state
 *
 * WHY: A companion component so modules don't need to write the
 * disabled/spinner logic themselves.
 *
 * USAGE:
 *   <SubmitButton submitting={submitting} onClick={handleSave}>
 *     💾 حفظ
 *   </SubmitButton>
 */
export function SubmitButton({
  submitting,
  onClick,
  children,
  disabled,
  className = 'btn btn-primary',
  style = {},
}) {
  return (
    <button
      onClick={onClick}
      disabled={submitting || disabled}
      className={className}
      style={{
        position: 'relative',
        opacity: submitting ? 0.85 : 1,
        cursor: submitting ? 'not-allowed' : 'pointer',
        ...style,
      }}
    >
      {submitting ? (
        <span style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{
            width: 14, height: 14,
            border: '2px solid rgba(255,255,255,0.35)',
            borderTopColor: '#fff',
            borderRadius: '50%',
            animation: 'spin 0.7s linear infinite',
            display: 'inline-block', flexShrink: 0,
          }} />
          جاري الحفظ...
        </span>
      ) : children}
    </button>
  );
}
