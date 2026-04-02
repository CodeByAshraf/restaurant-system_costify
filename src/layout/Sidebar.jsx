/**
 * Sidebar Component
 *
 * WHY: The sidebar was ~100 lines of JSX inline in App.jsx, mixed with
 * business logic, vault calculations, and navigation state.
 *
 * WHAT THIS DOES:
 * - Pure presentational component (with navigation side effect via hook)
 * - Uses useNavigation() hook — no `page` or `navigateTo` props needed
 * - Uses useAuth() hook — no `role` or `currentUser` props needed
 * - Receives only the data it actually displays (branches, vault balances, theme)
 *
 * PROPS REDUCED: From ~15 implicit dependencies to 5 explicit props.
 */

import React, { useState }   from 'react';
import { useNavigation }     from '../context/NavigationContext';
import { AlertsBadge }       from '../components/SystemAlertsPanel';
import RecycleBin            from '../components/RecycleBin';
import { useAuth }       from '../context/AuthContext';

const NAV_SECTIONS = [
  { id:'overview',         label:'نظرة عامة',       items:[{id:'dashboard',label:'لوحة التحكم'}] },
  { id:'operations',       label:'العمليات',          items:[{id:'operations_setup',label:'إعداد العمليات'},{id:'items',label:'دليل الأصناف'},{id:'recipes',label:'الوصفات'}] },
  { id:'warehouse_section',label:'المخازن',          items:[{id:'warehouse',label:'إدارة المخازن'},{id:'inventory_journal',label:'دفتر اليومية المخزنية'},{id:'warehouse_transfer',label:'تحويل بين المخازن'},{id:'manufacturing',label:'إدارة التصنيع'},{id:'suppliers',label:'إدارة الموردين'},{id:'period_closing',label:'إغلاق الفترات'}] },
  { id:'branches_section', label:'الفروع والمخزون', items:[{id:'sales',label:'المبيعات'},{id:'waste',label:'الهدر والتسويات'},{id:'branch_receipts',label:'استلامات الفرع'},{id:'transfers',label:'التحويلات بين الفروع'},{id:'dept_transfers',label:'التحويل بين الأقسام'},{id:'balances',label:'أرصدة المخزون'},{id:'branches_mgmt',label:'إدارة الفروع'}] },
  { id:'finance',          label:'المالية والخزنة', items:[{id:'cashsales',label:'المبيعات النقدية'},{id:'expenses',label:'المصروفات'},{id:'treasury',label:'الخزنة والتدفق'},{id:'salesanalytics',label:'تحليل المبيعات'}] },
  { id:'hr_section',       label:'الموارد البشرية', items:[{id:'hr',label:'الموظفون والمرتبات'},{id:'payroll_closing',label:'إغلاق المرتبات'}] },
  { id:'reports',          label:'التقارير',         items:[{id:'pl_report',label:'الأرباح والخسائر'},{id:'report',label:'القصور والزيادة'},{id:'cashflow',label:'الحركة النقدية'},{id:'activitylog',label:'سجل النشاط'},{id:'audit_trail',label:'سجل المراجعة'}] },
  { id:'admin_section',    label:'الإدارة',          items:[{id:'usermgmt',label:'المستخدمون والصلاحيات'},{id:'settings',label:'الإعدادات والنسخ الاحتياطية'},{id:'database',label:'إعداد قاعدة البيانات'}] },
];

// WHY inline SVG map: avoids a separate Icon component file for now.
// Step 4 (styling) will move these to a proper icon system.
const ICONS = {
  dashboard:    <svg viewBox="0 0 20 20" fill="currentColor"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>,
  items:        <svg viewBox="0 0 20 20" fill="currentColor"><path d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1z"/></svg>,
  recipes:      <svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z"/><path fillRule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clipRule="evenodd"/></svg>,
  sales:        <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12 7a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0V8.414l-4.293 4.293a1 1 0 01-1.414 0L8 10.414l-4.293 4.293a1 1 0 01-1.414-1.414l5-5a1 1 0 011.414 0L11 10.586 14.586 7H12z" clipRule="evenodd"/></svg>,
  waste:        <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd"/></svg>,
  suppliers:    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 5a1 1 0 100 2h5.586l-1.293 1.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L13.586 5H8z"/><path d="M12 15a1 1 0 100-2H6.414l1.293-1.293a1 1 0 10-1.414-1.414l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L6.414 15H12z"/></svg>,
  branches_mgmt:<svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h8a2 2 0 012 2v12a1 1 0 110 2h-3a1 1 0 01-1-1v-2a1 1 0 00-1-1H9a1 1 0 00-1 1v2a1 1 0 01-1 1H4a1 1 0 110-2V4zm3 1h2v2H7V5zm2 4H7v2h2V9zm2-4h2v2h-2V5zm2 4h-2v2h2V9z" clipRule="evenodd"/></svg>,
  operations_setup:<svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd"/></svg>,
  transfers:     <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 5a1 1 0 100 2h5.586l-1.293 1.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L13.586 5H8zM12 15a1 1 0 100-2H6.414l1.293-1.293a1 1 0 10-1.414-1.414l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L6.414 15H12z"/></svg>,
  dept_transfers:<svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd"/></svg>,
  balances:     <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 2a8 8 0 100 16A8 8 0 0010 2zm0 14a6 6 0 110-12 6 6 0 010 12zm-1-5a1 1 0 011-1h1a1 1 0 110 2h-1v1a1 1 0 11-2 0v-2zm0-4a1 1 0 112 0 1 1 0 01-2 0z" clipRule="evenodd"/></svg>,
  report:       <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm2 10a1 1 0 10-2 0v3a1 1 0 102 0v-3zm2-3a1 1 0 011 1v5a1 1 0 11-2 0v-5a1 1 0 011-1zm4-1a1 1 0 10-2 0v7a1 1 0 102 0V8z" clipRule="evenodd"/></svg>,
  cashsales:    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4z"/><path fillRule="evenodd" d="M18 9H2v5a2 2 0 002 2h12a2 2 0 002-2V9zM4 13a1 1 0 011-1h1a1 1 0 110 2H5a1 1 0 01-1-1zm5-1a1 1 0 100 2h1a1 1 0 100-2H9z" clipRule="evenodd"/></svg>,
  expenses:     <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/></svg>,
  hr:           <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v1h8v-1zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-1a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v1h-3zM4.75 14.094A5.973 5.973 0 004 17v1H1v-1a3 3 0 013.75-2.906z"/></svg>,
  treasury:     <svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4zM2 11a2 2 0 012-2h12a2 2 0 012 2v3a2 2 0 01-2 2H4a2 2 0 01-2-2v-3z"/></svg>,
  cashflow:     <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11 4a1 1 0 10-2 0v4a1 1 0 102 0V7zm-3 1a1 1 0 10-2 0v3a1 1 0 102 0V8zM8 9a1 1 0 00-2 0v2a1 1 0 102 0V9z" clipRule="evenodd"/></svg>,
  usermgmt:     <svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"/></svg>,
  activitylog:  <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd"/></svg>,
  database:     <svg viewBox="0 0 20 20" fill="currentColor"><path d="M3 12v3c0 1.657 3.134 3 7 3s7-1.343 7-3v-3c0 1.657-3.134 3-7 3s-7-1.343-7-3z"/><path d="M3 7v3c0 1.657 3.134 3 7 3s7-1.343 7-3V7c0 1.657-3.134 3-7 3S3 8.657 3 7z"/><path d="M17 5c0 1.657-3.134 3-7 3S3 6.657 3 5s3.134-3 7-3 7 1.343 7 3z"/></svg>,
  settings:     <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd"/></svg>,
  warehouse:    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z"/></svg>,
  branch_receipts: <svg viewBox="0 0 20 20" fill="currentColor"><path d="M3 3a1 1 0 000 2h11a1 1 0 100-2H3zM3 7a1 1 0 000 2h5a1 1 0 000-2H3zM3 11a1 1 0 100 2h4a1 1 0 100-2H3zM13 16v-5.586l1.293 1.293a1 1 0 001.414-1.414l-3-3a1 1 0 00-1.414 0l-3 3a1 1 0 101.414 1.414L11 10.414V16a1 1 0 102 0z"/></svg>,
  audit_trail:    <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd"/></svg>,
  pl_report:      <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 3a1 1 0 000 2v8a2 2 0 002 2h2.586l-1.293 1.293a1 1 0 101.414 1.414L10 15.414l2.293 2.293a1 1 0 001.414-1.414L12.414 15H15a2 2 0 002-2V5a1 1 0 100-2H3zm11 4a1 1 0 10-2 0v4a1 1 0 102 0V7zm-3 1a1 1 0 10-2 0v3a1 1 0 102 0V8zM8 9a1 1 0 00-2 0v2a1 1 0 102 0V9z" clipRule="evenodd"/></svg>,
  manufacturing:  <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 6V5a3 3 0 013-3h2a3 3 0 013 3v1h2a2 2 0 012 2v3.57A22.952 22.952 0 0110 13a22.95 22.95 0 01-8-1.43V8a2 2 0 012-2h2zm2-1a1 1 0 011-1h2a1 1 0 011 1v1H8V5zm1 5a1 1 0 011-1h.01a1 1 0 110 2H10a1 1 0 01-1-1z" clipRule="evenodd"/><path d="M2 13.692V16a2 2 0 002 2h12a2 2 0 002-2v-2.308A24.974 24.974 0 0110 15c-2.796 0-5.487-.46-8-1.308z"/></svg>,
  cash_ledger:    <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd"/></svg>,
  supplier_ledger:<svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"/></svg>,
  period_closing: <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd"/></svg>,
  posting_log:    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z"/><path fillRule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 100-2h-3z" clipRule="evenodd"/></svg>,
  payroll_closing: <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm1 8a1 1 0 000 2h6a1 1 0 100-2H7zm0 3a1 1 0 000 2h4a1 1 0 100-2H7z" clipRule="evenodd"/></svg>,
  inventory_journal: <svg viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd"/></svg>,
};

function NavIcon({ name }) {
  const icon = ICONS[name] || ICONS.items;
  return <span className="nav-svg-icon">{icon}</span>;
}

/**
 * Sidebar
 *
 * Props (only data it displays — no navigation/auth state):
 * - branches: array — for branch filter dropdown
 * - branchFilter + setBranchFilter — branch selector
 * - branchVaultBalances — vault display
 * - mainVaultBalance — admin vault summary
 * - outbound — for pending receipt badge count
 * - theme — display current theme name
 * - onThemeChange — navigate to settings
 */
export default function Sidebar({
  isOpen,
  branches,
  branchFilter,
  setBranchFilter,
  branchVaultBalances,
  mainVaultBalance,
  outbound,
  theme,
  alertsCritical = 0,
  alertsWarning  = 0,
  onAlertsClick,
  currentUser,
}) {
  const [showRecycleBin, setShowRecycleBin] = useState(false);
  const { page, navigateTo, collapsedSections, toggleSection } = useNavigation();
  const { isAdmin, role, logout, canAccess } = useAuth();

  const balColor = (b) => b >= 0 ? 'var(--green)' : 'var(--red)';
  const currentBranchVault = branchFilter !== 'ALL' ? branchVaultBalances?.[branchFilter] : null;

  const THEME_LABELS = {
    dark:'داكن', light:'فاتح', midnight:'منتصف الليل',
    emerald:'زمردي', rose:'وردي', slate:'رمادي', teal:'تيل',
  };

  return (
    <aside className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}>
      {/* ── الشعار ── */}
      <div className="sidebar-logo">
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ fontSize:26, lineHeight:1 }}>💰</div>
          <div>
            <div className="logo-title">Costify POS</div>
            <div className="logo-slogan">Control Your Costs. Grow Your Profit.</div>
          </div>
        </div>
        <div className="logo-sub" style={{ marginTop:5 }}>v5.0 // ERP + HR + TREASURY</div>
      </div>

      {/* ── التنقل ── */}
      <nav className="sidebar-nav">
        {NAV_SECTIONS.map(section => {
          const hasAccess = section.items.some(item => canAccess(item.id));
          if (!hasAccess) return null;
          const isCollapsed = collapsedSections[section.id];

          return (
            <div key={section.id} className="nav-section">
              <div className="nav-section-header" onClick={() => toggleSection(section.id)}>
                <span className="nav-section-title">{section.label}</span>
                <span className={`nav-section-arrow ${isCollapsed ? '' : 'open'}`}>›</span>
              </div>
              {!isCollapsed && (
                <div className="nav-section-items">
                  {section.items.map(item => {
                    if (!canAccess(item.id)) return null;
                    const isActive = page === item.id;
                    // WHY: badge only computed where needed, not globally
                    const pendingCount = item.id === 'branch_receipts'
                      ? (outbound || []).filter(r => r.status === 'pending_receipt').length
                      : 0;

                    return (
                      <div
                        key={item.id}
                        className={`nav-item ${isActive ? 'active' : ''}`}
                        onClick={() => navigateTo(item.id)}
                      >
                        <NavIcon name={item.id} />
                        <span className="nav-item-label">{item.label}</span>
                        {pendingCount > 0 && (
                          <span style={{
                            background:'var(--red)', color:'#fff',
                            borderRadius:10, minWidth:18, height:18,
                            padding:'0 5px', fontSize:10, fontWeight:900,
                            display:'flex', alignItems:'center', justifyContent:'center',
                            marginRight:'auto', flexShrink:0,
                            animation:'pulse 1.8s infinite',
                          }}>
                            {pendingCount}
                          </span>
                        )}
                        {isActive && !pendingCount && <span className="nav-active-dot" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── Footer ── */}
      <div className="sidebar-footer">
        {/* خزنة الفرع الحالي */}
        {currentBranchVault && (
          <div className="vault-mini-card">
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>
              🏦 خزنة الفرع
            </div>
            <div style={{ fontFamily:'Cairo,sans-serif', fontSize:14, fontWeight:900, color:balColor(currentBranchVault.balance) }}>
              {currentBranchVault.balance.toLocaleString('ar-EG', { minimumFractionDigits:2, maximumFractionDigits:2 })}{' '}
              <span style={{ fontSize:10 }}>ج.م</span>
            </div>
          </div>
        )}

        {/* الخزنة الرئيسية — للأدمن فقط */}
        {isAdmin && mainVaultBalance && (
          <div className="vault-mini-card vault-main" onClick={() => navigateTo('treasury')}>
            <div style={{ fontSize:10, color:'var(--accent)', fontWeight:700, marginBottom:3 }}>
              🏛 الخزنة الرئيسية
            </div>
            <div style={{ fontFamily:'Cairo,sans-serif', fontSize:14, fontWeight:900, color:balColor(mainVaultBalance.balance) }}>
              {mainVaultBalance.balance.toLocaleString('ar-EG', { minimumFractionDigits:2, maximumFractionDigits:2 })}{' '}
              <span style={{ fontSize:10 }}>ج.م</span>
            </div>
          </div>
        )}

        {/* فلتر الفروع */}
        <div className="footer-label">🏢 الفرع الحالي</div>
        <select
          className="form-select full-width footer-select"
          value={branchFilter}
          onChange={e => setBranchFilter(e.target.value)}
        >
          <option value="ALL">جميع الفروع</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>

        {/* سلة المحذوفات */}
        <button
          onClick={() => setShowRecycleBin(true)}
          style={{
            width:'100%', marginBottom:6, padding:'6px 10px',
            background:'var(--surface2)', border:'1px solid var(--border)',
            borderRadius:8, cursor:'pointer', fontFamily:"'Cairo',sans-serif",
            fontSize:11, fontWeight:700, color:'var(--text3)',
            display:'flex', alignItems:'center', gap:6, direction:'rtl',
          }}
        >
          <span>🗑️</span> سلة المحذوفات
        </button>

        {/* تنبيهات النظام */}
        {(alertsCritical + alertsWarning) > 0 && (
          <div style={{ marginBottom:8 }}>
            <AlertsBadge
              criticalCount={alertsCritical}
              warningCount={alertsWarning}
              onClick={onAlertsClick}
            />
          </div>
        )}

        {/* الثيم */}
        <div className="footer-label" style={{ marginTop:8 }}>
          🎨 المظهر:
          <span style={{ marginRight:6, color:'var(--accent)', fontWeight:800 }}>
            {THEME_LABELS[theme] || theme}
          </span>
          <button
            onClick={() => navigateTo('settings')}
            style={{
              fontSize:10, padding:'1px 7px', borderRadius:6,
              border:'1px solid var(--border)', background:'var(--surface2)',
              color:'var(--text3)', cursor:'pointer',
              fontFamily:'Cairo,sans-serif', fontWeight:700, marginRight:4,
            }}
          >
            تغيير
          </button>
        </div>

        {/* المستخدم + تسجيل الخروج */}
        <div style={{
          marginTop:8, padding:'6px 10px', background:'var(--surface2)',
          borderRadius:8, display:'flex', alignItems:'center', justifyContent:'space-between',
        }}>
          <div className="role-badge" style={{ margin:0 }}>
            <div className="role-dot" />
            {role}
          </div>
          <button
            onClick={logout}
            style={{
              background:'none', border:'none', cursor:'pointer',
              color:'var(--text3)', fontSize:11,
              fontFamily:'Cairo,sans-serif', fontWeight:700,
            }}
          >
            خروج ←
          </button>
        </div>
      </div>
      {showRecycleBin && (
        <RecycleBin
          currentUser={currentUser}
          onClose={() => setShowRecycleBin(false)}
        />
      )}
    </aside>
  );
}