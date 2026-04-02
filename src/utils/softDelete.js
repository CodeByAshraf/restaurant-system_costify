// src/utils/softDelete.js
// ══════════════════════════════════════════════════════════════════════════
//  Soft Delete Utility — Costify POS
//
//  بدل الحذف الفعلي، نضيف حقول على الـ entity:
//    isDeleted:  true
//    deletedAt:  ISO timestamp
//    deletedBy:  userId
//    deleteNote: سبب الحذف (اختياري)
//
//  الكيانات الحساسة المدعومة:
//    employees | suppliers | items | recipes | expenses | loans | payroll
// ══════════════════════════════════════════════════════════════════════════

// ── إنشاء علامة الحذف ──────────────────────────────────────────────────
export function markDeleted(entity, userId, note = '') {
  return {
    ...entity,
    isDeleted:  true,
    deletedAt:  new Date().toISOString(),
    deletedBy:  userId || 'system',
    deleteNote: note || '',
  };
}

// ── استعادة كيان محذوف ──────────────────────────────────────────────────
export function markRestored(entity, userId) {
  const { isDeleted, deletedAt, deletedBy, deleteNote, ...rest } = entity;
  return {
    ...rest,
    restoredAt: new Date().toISOString(),
    restoredBy: userId || 'system',
  };
}

// ── فلتر: الكيانات النشطة فقط ──────────────────────────────────────────
export function activeOnly(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(e => !e?.isDeleted);
}

// ── فلتر: المحذوفة فقط (للـ recycle bin) ──────────────────────────────
export function deletedOnly(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(e => e?.isDeleted === true);
}

// ── تطبيق soft delete على array بالـ id ────────────────────────────────
export function softDeleteById(arr, id, userId, note = '') {
  if (!Array.isArray(arr)) return arr;
  return arr.map(e =>
    e?.id === id ? markDeleted(e, userId, note) : e
  );
}

// ── استعادة كيان بالـ id ────────────────────────────────────────────────
export function restoreById(arr, id, userId) {
  if (!Array.isArray(arr)) return arr;
  return arr.map(e =>
    e?.id === id ? markRestored(e, userId) : e
  );
}

// ── تحقق: هل يمكن حذفه؟ (ليس محذوفاً مسبقاً) ──────────────────────────
export function canSoftDelete(entity) {
  return entity && !entity.isDeleted;
}
