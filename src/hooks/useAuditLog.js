// src/hooks/useAuditLog.js
// ══════════════════════════════════════════════════════════════════════════
//  Unified Audit Hook — Costify POS
//  يوحّد نظامَي الـ logging القديم (in-memory) والجديد (localStorage)
//
//  الاستخدام (نفس API القديمة — zero breaking change):
//    const { addLog } = useAuditLog();
//    addLog({ userName, action, module, recordId, description });
//
//  ما يضيفه على القديم:
//  - يُسجَّل في localStorage (لا يُمسح عند refresh)
//  - يُعيّن severity تلقائياً حسب action
//  - يُضاف branchId من context إن توفر
//  - يبقى متوافقاً مع ActivityLog القديم (in-memory للعرض الفوري)
// ══════════════════════════════════════════════════════════════════════════

import { useCallback } from 'react';
import { AuditLog, AuditAction, AuditSeverity } from '../engine/AuditLog';

// ── ربط action القديمة بـ AuditAction ──────────────────────────────────
const ACTION_MAP = {
  create:  { action: AuditAction.CREATE,        severity: AuditSeverity.MEDIUM },
  update:  { action: AuditAction.UPDATE,        severity: AuditSeverity.MEDIUM },
  delete:  { action: AuditAction.DELETE,        severity: AuditSeverity.HIGH   },
  finance: { action: AuditAction.VAULT_DEBIT,   severity: AuditSeverity.HIGH   },
  setting: { action: AuditAction.SETTING_CHANGE,severity: AuditSeverity.CRITICAL },
};

// ── ربط module القديم بـ AuditModule ───────────────────────────────────
const MODULE_MAP = {
  items:          'items',
  recipes:        'recipes',
  purchases:      'purchases',
  sales:          'sales',
  waste:          'waste',
  transfers:      'transfers',
  balances:       'warehouse',
  suppliers:      'suppliers',
  expenses:       'expenses',
  hr:             'employees',
  payroll:        'payroll',
  loans:          'loans',
  cashsales:      'cash_sales',
  treasury:       'vault',
  shortover:      'warehouse',
  branches:       'branches',
  report:         'system',
  warehouse:      'warehouse',
  branch_receipts:'warehouse',
};

/**
 * useAuditLog — Drop-in replacement لـ useActivityLog
 * يرجع addLog بنفس الـ signature القديمة
 * لكن يُسجَّل في localStorage بدل الـ memory فقط
 */
export function useAuditLog(legacyAddLog = null) {
  const addLog = useCallback(({
    userName,
    action,
    module,
    recordId,
    description,
    branchId,
    amount,
  } = {}) => {
    // 1. الـ legacy in-memory log (للـ ActivityLog screen التقليدية)
    legacyAddLog?.({ userName, action, module, recordId, description });

    // 2. الـ persistent AuditLog
    const mapped   = ACTION_MAP[action]   || { action: action, severity: AuditSeverity.LOW };
    const mappedMod= MODULE_MAP[module]   || module || 'system';

    AuditLog.record({
      action:     mapped.action,
      module:     mappedMod,
      entityId:   recordId,
      entityName: recordId,
      userId:     userName,
      userName:   userName,
      branchId:   branchId  || null,
      amount:     amount    || null,
      description:description || `${action} — ${module}`,
      severity:   mapped.severity,
      metadata:   { legacyAction: action, legacyModule: module },
    });
  }, [legacyAddLog]);

  return { addLog };
}

/**
 * createAddLog — للاستخدام في أي مكان بدون hook
 * مفيد في الـ stores أو خارج الـ React tree
 */
export function createAddLog(userId, userName, legacyAddLog = null) {
  return function addLog({ action, module, recordId, description, branchId, amount } = {}) {
    legacyAddLog?.({ userName, action, module, recordId, description });

    const mapped    = ACTION_MAP[action]  || { action: action, severity: AuditSeverity.LOW };
    const mappedMod = MODULE_MAP[module]  || module || 'system';

    AuditLog.record({
      action:      mapped.action,
      module:      mappedMod,
      entityId:    recordId,
      userId:      userId || userName,
      userName:    userName,
      branchId:    branchId || null,
      amount:      amount || null,
      description: description || `${action} — ${module}`,
      severity:    mapped.severity,
      metadata:    { legacyAction: action, legacyModule: module },
    });
  };
}
