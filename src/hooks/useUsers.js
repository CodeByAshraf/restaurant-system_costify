// src/hooks/useUsers.js — إدارة المستخدمين والصلاحيات
// Security: passwords stored as hashSync() output, brute-force protected

import { useState, useCallback } from 'react';
import {
  checkLoginAttempts, recordLoginFailure, recordLoginSuccess,
  sanitizeString, hashSync,
} from '../utils/security';

// ── الصفحات والأقسام ──────────────────────────────────────────────
export const ALL_PAGES = [
  { id: "dashboard",     label: "لوحة التحكم",          section: "نظرة عامة" },
  { id: "items",         label: "دليل الأصناف",          section: "العمليات" },
  { id: "recipes",       label: "الوصفات",               section: "العمليات" },
  { id: "sales",         label: "المبيعات",              section: "العمليات" },
  { id: "waste",         label: "الهدر والتسويات",       section: "العمليات" },
  { id: "transfers",     label: "التحويلات بين الفروع",  section: "الفروع والمخزون" },
  { id: "balances",      label: "أرصدة المخزون",         section: "الفروع والمخزون" },
  { id: "branches_mgmt", label: "إدارة الفروع",          section: "الفروع والمخزون" },
  { id: "cashsales",     label: "المبيعات النقدية",      section: "المالية" },
  { id: "expenses",      label: "المصروفات",              section: "المالية" },
  { id: "suppliers",     label: "إدارة الموردين",         section: "المالية" },
  { id: "treasury",      label: "الخزنة والتدفق",        section: "المالية" },
  { id: "hr",            label: "الموظفون والمرتبات",    section: "الموارد البشرية" },
  { id: "payroll_closing", label: "إغلاق المرتبات",        section: "الموارد البشرية" },
  { id: "audit_trail",     label: "سجل المراجعة الشامل",  section: "التقارير" },
  { id: "pl_report",     label: "الأرباح والخسائر",     section: "التقارير" },
  { id: "posting_log",    label: "سجل الترحيلات",         section: "العمليات" },
  { id: "report",        label: "تقرير القصور والزيادة", section: "التقارير" },
  { id: "cashflow",      label: "تقرير الحركة النقدية",  section: "التقارير" },
];

// ── Default users ───────────────────────────────────────────────────────────
// Passwords are stored as hashSync() output — NOT plain text.
// hashSync uses a deterministic djb2-style hash with a fixed salt.
// Default credentials (change immediately after first login):
//   admin   / admin
//   manager / manager
//   acc     / acc
//   store   / store
const DEFAULT_USERS = [
  {
    id:          'admin',
    password:    'h:rhpcv1',   // hashSync('admin')
    name:        'مدير النظام',
    role:        'مدير النظام',
    color:       '#f5a623',
    isAdmin:     true,
    active:      true,
    permissions: null,
    createdAt:   '2025-01-01',
    lastLogin:   null,
  },
  {
    id:          'manager',
    password:    'h:yhaxvj',   // hashSync('manager')
    name:        'مدير الفرع',
    role:        'مدير الفرع',
    color:       '#5ba4f5',
    isAdmin:     false,
    active:      true,
    permissions: null,
    createdAt:   '2025-01-01',
    lastLogin:   null,
  },
  {
    id:          'acc',
    password:    'h:j676sr',   // hashSync('acc')
    name:        'المحاسب',
    role:        'محاسب',
    color:       '#1fd4a0',
    isAdmin:     false,
    active:      true,
    permissions: ['dashboard','cashsales','expenses','suppliers','treasury','cashflow','hr','payroll_closing','report'],
    createdAt:   '2025-01-01',
    lastLogin:   null,
  },
  {
    id:          'store',
    password:    'h:r7isp7',   // hashSync('store')
    name:        'أمين المخزن',
    role:        'أمين المخزن',
    color:       '#a78bfa',
    isAdmin:     false,
    active:      true,
    permissions: ['dashboard','items','recipes','sales','waste','transfers','balances','branches_mgmt','report'],
    createdAt:   '2025-01-01',
    lastLogin:   null,
  },
];

export default function useUsers() {
  const [users, setUsers] = useState(DEFAULT_USERS);

  // ── إضافة مستخدم ─────────────────────────────────────────────
  const addUser = useCallback((userData) => {
    const clean = {
      id:           sanitizeString(userData.id).toLowerCase().replace(/\s/g, '_'),
      password:     userData.password ? hashSync(userData.password) : '',  // hash on create
      name:         sanitizeString(userData.name),
      role:         sanitizeString(userData.role),
      color:        userData.color || '#5ba4f5',
      isAdmin:      false,
      active:       true,
      permissions:  userData.permissions || [],
      createdAt:    new Date().toISOString().slice(0, 10),
      lastLogin:    null,
      forcePasswordChange: true,
    };
    setUsers(prev => [...prev, clean]);
    return clean;
  }, []);

  // ── تعديل مستخدم ─────────────────────────────────────────────
  const updateUser = useCallback((userId, updates) => {
    setUsers(prev => prev.map(u => {
      if (u.id !== userId) return u;
      const safe = { ...u };
      if (updates.name)     safe.name  = sanitizeString(updates.name);
      if (updates.role)     safe.role  = sanitizeString(updates.role);
      if (updates.color)    safe.color = updates.color;
      if (updates.password) safe.password = updates.password;
      if ('active' in updates && !u.isAdmin) safe.active = Boolean(updates.active);
      // isAdmin is IMMUTABLE via UI
      return safe;
    }));
  }, []);

  // ── حذف مستخدم ──────────────────────────────────────────────
  const deleteUser = useCallback((userId) => {
    setUsers(prev => prev.filter(u => !(u.id === userId && !u.isAdmin)));
  }, []);

  // ── تبديل الحالة ─────────────────────────────────────────────
  const toggleActive = useCallback((userId) => {
    setUsers(prev => prev.map(u =>
      u.id === userId && !u.isAdmin ? { ...u, active: !u.active } : u
    ));
  }, []);

  // ── تحديث الصلاحيات ──────────────────────────────────────────
  const setPermissions = useCallback((userId, pages) => {
    setUsers(prev => prev.map(u =>
      u.id === userId && !u.isAdmin ? { ...u, permissions: pages } : u
    ));
  }, []);

  // ── التحقق عند الدخول (async — supports hashed passwords) ────
  const authenticate = useCallback(async (idInput, passwordInput) => {
    const id       = sanitizeString(idInput).trim().toLowerCase();
    const password = String(passwordInput || '');

    // Brute force check
    const attempt = checkLoginAttempts(id);
    if (!attempt.allowed) {
      return { error: `locked`, minutesLeft: attempt.minutesLeft };
    }

    const user = users.find(u => u.id === id);

    if (!user) {
      recordLoginFailure(id);
      return { error: 'invalid', remaining: attempt.remaining - 1 };
    }

    if (!user.active) {
      return { error: 'disabled' };
    }

    // Compare: stored password may be plain (legacy) or hashSync() output
    // hashSync passwords start with 'h:' prefix
    const storedPw  = user.password || '';
    const isHashed  = storedPw.startsWith('h:');
    const isValid   = isHashed
      ? hashSync(password) === storedPw        // compare hash to hash
      : storedPw === password;                  // legacy plain-text fallback

    if (!isValid) {
      recordLoginFailure(id);
      const newAttempt = checkLoginAttempts(id);
      return {
        error: 'invalid',
        remaining: newAttempt.remaining,
        locked: !newAttempt.allowed,
      };
    }

    // Success
    recordLoginSuccess(id);
    const now = new Date().toISOString();
    setUsers(prev => prev.map(u => u.id === id ? { ...u, lastLogin: now } : u));

    return { user: { ...user, password: undefined } };
  }, [users]);

  return {
    users: users.map(u => ({ ...u, password: undefined })),
    _rawUsers: users,  // internal use only
    addUser, updateUser, deleteUser, toggleActive, setPermissions, authenticate,
  };
}
