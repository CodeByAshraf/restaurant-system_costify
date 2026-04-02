/**
 * useToastNotify — convenience wrappers for common notification patterns
 *
 * WHY:
 * Modules currently give zero feedback on save/delete/error.
 * Adding `useToast()` + calling `toast.success(...)` in every module
 * works but creates repetitive boilerplate.
 *
 * This hook provides pre-built notification patterns so modules
 * only need one import to get consistent, well-worded feedback.
 *
 * USAGE:
 *   const notify = useToastNotify();
 *
 *   // On save:
 *   notify.saved('صنف');            // "✅ تم حفظ الصنف"
 *   notify.saved('مورد', 'تحديث'); // "✅ تم تحديث المورد"
 *
 *   // On delete:
 *   notify.deleted('موظف');         // "🗑️ تم حذف الموظف"
 *
 *   // On error:
 *   notify.error('فشل الحفظ');
 *
 *   // On validation fail:
 *   notify.validation('يرجى إدخال اسم الفرع');
 *
 *   // On copy:
 *   notify.copied('كود العملية');
 *
 * WHY PRE-BUILT STRINGS:
 * Consistent Arabic phrasing across all 20 modules without each module
 * author having to write (and potentially mistranslate) the messages.
 */

import { useCallback } from 'react';
import { useToast } from '../components/Toast';

export function useToastNotify() {
  const toast = useToast();

  return {
    /** تم الحفظ / التحديث / الإضافة */
    saved: useCallback((entity = '', action = 'حفظ') => {
      toast.success(`تم ${action} ${entity} بنجاح`);
    }, [toast]),

    /** تم الحذف */
    deleted: useCallback((entity = '') => {
      toast.success(`🗑️ تم حذف ${entity}`);
    }, [toast]),

    /** خطأ عام */
    error: useCallback((msg = 'حدث خطأ — يرجى المحاولة مرة أخرى') => {
      toast.error(msg);
    }, [toast]),

    /** خطأ validation */
    validation: useCallback((msg = 'يرجى التحقق من البيانات المدخلة') => {
      toast.warning(`⚠️ ${msg}`);
    }, [toast]),

    /** نسخ */
    copied: useCallback((what = '') => {
      toast.info(`📋 تم نسخ ${what}`);
    }, [toast]),

    /** تحذير */
    warning: useCallback((msg) => {
      toast.warning(msg);
    }, [toast]),

    /** معلومة */
    info: useCallback((msg) => {
      toast.info(msg);
    }, [toast]),

    /** raw toast — للحالات الخاصة */
    raw: toast,
  };
}
