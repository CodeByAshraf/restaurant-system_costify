// src/modules/posting/PostingLog.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PostingLog — سجل الترحيلات (Orchestrator)
//  يجمع: PostingLogList + PostingLogDetails + PostingLogPDF
//  يدمج: الهدر + التسويات في قائمة موحدة
//  قابل للتوسع: أضف نوع جديد في postingHelpers.js
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback } from 'react';
import { withErrorBoundary }              from '../../components/ErrorBoundary';
import PostingLogList                     from './PostingLogList';
import PostingLogDetails                  from './PostingLogDetails';
import PostingLogPDF                      from './PostingLogPDF';
import { buildWasteGroups, buildAdjustmentGroups, buildTransferGroups } from './postingHelpers';

// ══════════════════════════════════════════════════════════════════════════
function PostingLog({
  waste     = [],
  transfers = [],
  inbound   = [],
  outbound  = [],
  branches  = [],
  items     = [],
}) {
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [mode,          setMode]          = useState(null); // null | 'view' | 'pdf'

  // ── بناء مجموعات الترحيل (Lazy — يُحسب مرة عند تغيير البيانات) ──────
  const allGroups = useMemo(() => {
    const wasteGroups    = buildWasteGroups(waste, branches, items);
    const adjGroups      = buildAdjustmentGroups(inbound, outbound, branches, items);
    const transferGroups = buildTransferGroups(transfers, branches, items);
    return [...wasteGroups, ...adjGroups, ...transferGroups]
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [waste, transfers, inbound, outbound, branches, items]);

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
    setTimeout(() => setSelectedGroup(null), 200);
  }, []);

  const handleViewToPDF = useCallback(() => {
    setMode('pdf');
  }, []);

  // ── إحصائيات سريعة ────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const wasteCount    = allGroups.filter(g => g.type === 'waste').length;
    const adjCount      = allGroups.filter(g => g.type === 'adjustment').length;
    const transferCount = allGroups.filter(g => g.type === 'transfer').length;
    const totalValue    = allGroups.reduce((s, g) => s + (g.totalValue || 0), 0);
    return { wasteCount, adjCount, transferCount, totalValue, total: allGroups.length };
  }, [allGroups]);

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── عنوان الصفحة ──────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom:20 }}>
        <div>
          <div className="page-title">سجل الترحيلات</div>
          <div className="page-sub">// الهدر والتسويات المرحّلة</div>
        </div>

        {/* KPIs مصغّرة */}
        <div style={{ display:'flex', gap:12, alignItems:'center', flexWrap:'wrap' }}>
          <KPIBadge icon="🗑️" label="هدر"         value={stats.wasteCount}    color="var(--red)"    />
          <KPIBadge icon="⚖️" label="تسويات"      value={stats.adjCount}      color="var(--blue)"   />
          <KPIBadge icon="↔️" label="تحويلات"     value={stats.transferCount} color="#8B5CF6"       />
          <KPIBadge icon="💰" label="إجمالي القيمة"
            value={(stats.totalValue).toLocaleString('ar-EG', { minimumFractionDigits:2 }) + ' ج.م'}
            color="var(--text)" />
        </div>
      </div>

      {/* ── الجريد الرئيسي ────────────────────────────────────────────── */}
      <PostingLogList
        groups={allGroups}
        branches={branches}
        onView={handleView}
        onPDF={handlePDF}
      />

      {/* ── Modal التفاصيل (Lazy) ─────────────────────────────────────── */}
      {mode === 'view' && selectedGroup && (
        <PostingLogDetails
          group={selectedGroup}
          onClose={handleClose}
          onPDF={handleViewToPDF}
        />
      )}

      {/* ── صفحة PDF ─────────────────────────────────────────────────── */}
      {mode === 'pdf' && selectedGroup && (
        <PostingLogPDF
          group={selectedGroup}
          onClose={handleClose}
        />
      )}
    </div>
  );
}

// ── KPI Badge صغير ────────────────────────────────────────────────────────
function KPIBadge({ icon, label, value, color }) {
  return (
    <div style={{
      display:'flex', alignItems:'center', gap:8,
      padding:'8px 14px', borderRadius:10,
      background:'var(--surface2)', border:'1px solid var(--border)',
    }}>
      <span style={{ fontSize:16 }}>{icon}</span>
      <div>
        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>{label}</div>
        <div style={{ fontSize:13, fontWeight:900, color, fontFamily:"'Cairo',sans-serif" }}>{value}</div>
      </div>
    </div>
  );
}

export default withErrorBoundary(PostingLog, 'PostingLog');
