// src/modules/sales/SalesLog.jsx
// ══════════════════════════════════════════════════════════════════════════
//  SalesLog — Orchestrator
//  يجمع: SalesLogList + SalesLogDetails + SalesLogPDF
//  State management عبر useState محلي + Zustand للبيانات
// ══════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useMemo } from 'react';
import { withErrorBoundary }     from '../../components/ErrorBoundary';
import SalesLogList              from './SalesLogList';
import SalesLogDetails           from './SalesLogDetails';
import SalesLogPDF               from './SalesLogPDF';

// ── State المحلي للـ Orchestrator ─────────────────────────────────────────
// selectedGroup: الترحيلة المختارة حالياً
// mode: null | 'view' | 'pdf'
// ─────────────────────────────────────────────────────────────────────────

function SalesLog({
  salesEntries   = [],
  sales          = [],   // raw sales — لاكتشاف temp_posted
  branches       = [],
  recipes        = [],
  onRevert       = null, // (date, branchId) => void
}) {
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [mode,          setMode]          = useState(null); // null | 'view' | 'pdf'

  // اكتشاف الـ groups اللي temp_posted (قابلة للرجوع)
  const tempPostedKeys = useMemo(() => {
    const keys = new Set();
    sales.forEach(s => {
      if (s.status === 'temp_posted' && s.posted) {
        keys.add(`${s.date}__${s.branchId}`);
      }
    });
    return keys;
  }, [sales]);

  // ── Handlers ─────────────────────────────────────────────────────────
  const handleView = useCallback((group) => {
    setSelectedGroup(group);
    setMode('view');
  }, []);

  const handlePDF = useCallback((group) => {
    setSelectedGroup(group);
    setMode('pdf');
  }, []);

  const handleClose = useCallback(() => {
    setMode(null);
    // نحتفظ بـ selectedGroup قصير المدى للـ animation
    setTimeout(() => setSelectedGroup(null), 200);
  }, []);

  // من Details → PDF
  const handleViewToPDF = useCallback((group) => {
    setMode('pdf');
  }, []);

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── عنوان القسم ──────────────────────────────────────────────── */}
      <div style={{ marginBottom:20 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
          <span style={{ fontSize:22 }}>📊</span>
          <h1 style={{ fontSize:20, fontWeight:900, color:'var(--text)', margin:0 }}>
            سجل المبيعات المرحّلة
          </h1>
        </div>
        <p style={{ fontSize:12, color:'var(--text3)', margin:0, paddingRight:32 }}>
          عرض وتصدير سجلات الترحيل — اضغط "عرض" للتفاصيل أو "PDF" للطباعة
        </p>
      </div>

      {/* ── الجريد الرئيسي ───────────────────────────────────────────── */}
      <SalesLogList
        salesEntries={salesEntries}
        branches={branches}
        recipes={recipes}
        onView={handleView}
        onPDF={handlePDF}
        onRevert={onRevert ? (group) => onRevert(group.date, group.branchId) : null}
        tempPostedKeys={tempPostedKeys}
      />

      {/* ── Modal التفاصيل (Lazy: يُحمّل فقط عند الضغط) ─────────────── */}
      {mode === 'view' && selectedGroup && (
        <SalesLogDetails
          group={selectedGroup}
          recipes={recipes}
          onClose={handleClose}
          onPDF={handleViewToPDF}
        />
      )}

      {/* ── صفحة PDF ─────────────────────────────────────────────────── */}
      {mode === 'pdf' && selectedGroup && (
        <SalesLogPDF
          group={selectedGroup}
          recipes={recipes}
          onClose={handleClose}
        />
      )}
    </div>
  );
}

export default withErrorBoundary(SalesLog, 'SalesLog');
