// src/modules/shortover/ShortOverViewer.jsx
// ══════════════════════════════════════════════════════════════════════════
//  ShortOverViewer — عرض احترافي كامل لتقرير الشورت والأوفر
//  Dashboard + تحليل المخاطر + جداول تفصيلية + طباعة PDF
// ══════════════════════════════════════════════════════════════════════════

import { useMemo, useState } from 'react';
import { useModal } from '../../components/GlobalModal';

const safeN   = v => isFinite(+v) ? +v : 0;
const fmtC    = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 2 }) + ' ج.م';
const fmtN    = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 0 });
const fmtPct  = n => `${safeN(n).toFixed(1)}%`;
const fmtDate = d => {
  if (!d) return '—';
  const months = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const [y, m, day] = d.split('-');
  return `${+day} ${months[+m-1]} ${+y}`;
};

// ── Risk thresholds ───────────────────────────────────────────────────────
const RISK = {
  critical: { pct: 10,  label: 'خطر حرج',   color: '#dc2626', bg: 'rgba(220,38,38,0.1)',  icon: '🔴' },
  high:     { pct: 5,   label: 'مرتفع',      color: '#ea580c', bg: 'rgba(234,88,12,0.1)',  icon: '🟠' },
  medium:   { pct: 2,   label: 'متوسط',      color: '#d97706', bg: 'rgba(217,119,6,0.1)',  icon: '🟡' },
  low:      { pct: 0,   label: 'منخفض',      color: '#16a34a', bg: 'rgba(22,163,74,0.1)',  icon: '🟢' },
};

function getRisk(variancePct) {
  const abs = Math.abs(variancePct);
  if (abs >= RISK.critical.pct) return RISK.critical;
  if (abs >= RISK.high.pct)     return RISK.high;
  if (abs >= RISK.medium.pct)   return RISK.medium;
  return RISK.low;
}

// ── KPI Card ──────────────────────────────────────────────────────────────
function KPI({ label, value, sub, accent, icon, risk }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 12, padding: '18px 20px',
      borderTop: `4px solid ${accent}`,
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</span>
        <span style={{ fontSize: 20 }}>{icon}</span>
      </div>
      <div style={{ fontFamily: "'Cairo',sans-serif", fontSize: 22, fontWeight: 900, color: accent, marginTop: 4 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>{sub}</div>}
      {risk && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6,
          background: risk.bg, borderRadius: 6, padding: '2px 8px', alignSelf: 'flex-start' }}>
          <span style={{ fontSize: 10 }}>{risk.icon}</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: risk.color }}>{risk.label}</span>
        </div>
      )}
    </div>
  );
}

// ── SVG Bar Chart ─────────────────────────────────────────────────────────
function MiniBarChart({ data, color, height = 80 }) {
  if (!data?.length) return null;
  const max = Math.max(...data.map(d => Math.abs(d.value)), 1);
  const w   = Math.min(40, Math.floor(400 / data.length) - 6);
  return (
    <svg width="100%" height={height + 30} viewBox={`0 0 ${data.length * (w + 8)} ${height + 30}`} style={{ overflow: 'visible' }}>
      {data.map((d, i) => {
        const barH = Math.max(4, (Math.abs(d.value) / max) * height);
        const x    = i * (w + 8);
        const y    = height - barH;
        return (
          <g key={i}>
            <rect x={x} y={y} width={w} height={barH} rx={3} fill={color} opacity={0.85} />
            <text x={x + w / 2} y={height + 14} textAnchor="middle" fontSize="9"
              fill="#6b7280" fontFamily="'Cairo',sans-serif"
              style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {d.label.slice(0, 6)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ── Gauge Chart ───────────────────────────────────────────────────────────
function GaugeChart({ pct, label, color }) {
  const angle  = Math.min(pct, 100) * 1.8;   // 0-180 deg
  const rad    = (angle - 90) * (Math.PI / 180);
  const cx = 60, cy = 60, r = 48;
  const x  = cx + r * Math.cos(rad);
  const y  = cy + r * Math.sin(rad);
  return (
    <div style={{ textAlign: 'center' }}>
      <svg width={120} height={80} viewBox="0 0 120 80">
        {/* background arc */}
        <path d={`M 12 60 A 48 48 0 0 1 108 60`} fill="none" stroke="#e5e7eb" strokeWidth="10" strokeLinecap="round" />
        {/* value arc */}
        {pct > 0 && (
          <path d={`M 12 60 A 48 48 0 ${angle > 180 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}`}
            fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" />
        )}
        <text x="60" y="58" textAnchor="middle" fontSize="16" fontWeight="900"
          fill={color} fontFamily="Cairo,sans-serif">{fmtPct(pct)}</text>
        <text x="60" y="72" textAnchor="middle" fontSize="9" fill="#6b7280"
          fontFamily="'Cairo',sans-serif">{label}</text>
      </svg>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
export default function ShortOverViewer({ snap, onClose }) {
  const [activeSection, setActiveSection] = useState('dashboard');
  const modal = useModal();

  const rows       = snap.reportRows || [];
  const shortRows  = rows.filter(r => r.status === 'قصور').sort((a, b) => a.varianceVal - b.varianceVal);
  const overRows   = rows.filter(r => r.status === 'زيادة').sort((a, b) => b.varianceVal - a.varianceVal);
  const matchRows  = rows.filter(r => r.status === 'مطابق');

  // ── Computed metrics ──────────────────────────────────────────────────
  const metrics = useMemo(() => {
    const totalAvail    = rows.reduce((s, r) => s + safeN(r.availableVal || r.openQty * r.unitCost), 0);
    const totalTheo     = rows.reduce((s, r) => s + safeN(r.theoConsumption) * safeN(r.unitCost), 0);
    const totalShortVal = shortRows.reduce((s, r) => s + Math.abs(safeN(r.varianceVal)), 0);
    const totalOverVal  = overRows.reduce((s, r)  => s + safeN(r.varianceVal), 0);
    const netVariance   = totalOverVal - totalShortVal;
    const shortPct      = totalTheo > 0 ? (totalShortVal / totalTheo) * 100 : 0;
    const overPct       = totalTheo > 0 ? (totalOverVal  / totalTheo) * 100 : 0;
    const matchPct      = rows.length > 0 ? (matchRows.length / rows.length) * 100 : 0;
    const criticalItems = shortRows.filter(r => {
      const pct = safeN(r.theoConsumption) > 0
        ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
      return pct >= RISK.critical.pct;
    });

    // Category breakdown
    const byCat = {};
    shortRows.forEach(r => {
      const cat = r.category || 'أخرى';
      if (!byCat[cat]) byCat[cat] = { cat, shortVal: 0, overVal: 0, count: 0 };
      byCat[cat].shortVal += Math.abs(safeN(r.varianceVal));
      byCat[cat].count++;
    });
    overRows.forEach(r => {
      const cat = r.category || 'أخرى';
      if (!byCat[cat]) byCat[cat] = { cat, shortVal: 0, overVal: 0, count: 0 };
      byCat[cat].overVal += safeN(r.varianceVal);
    });
    const categories = Object.values(byCat).sort((a, b) => b.shortVal - a.shortVal);

    return {
      totalShortVal, totalOverVal, netVariance,
      shortPct, overPct, matchPct,
      totalTheo, totalAvail,
      criticalItems, categories,
      accuracyRate: matchPct,
    };
  }, [rows, shortRows, overRows, matchRows]);

  // ── Print full PDF ────────────────────────────────────────────────────
  const handlePrint = () => {
    const fc = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 2 }) + ' ج.م';
    const fn = n => safeN(n).toLocaleString('ar-EG', { minimumFractionDigits: 2 });

    const shortTableRows = shortRows.map((r, i) => {
      const pct     = safeN(r.theoConsumption) > 0 ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
      const risk    = getRisk(pct);
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#fafafa'}">
        <td style="padding:7px 10px;font-weight:700">${r.name}</td>
        <td style="padding:7px 10px;color:#6b7280;font-size:10px">${r.category || '—'}</td>
        <td style="padding:7px 10px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.theoConsumption)}</td>
        <td style="padding:7px 10px;text-align:center;font-family:'Cairo',sans-serif">${fn(r.actualEnding)}</td>
        <td style="padding:7px 10px;text-align:center;font-family:'Cairo',sans-serif;color:#dc2626;font-weight:800">${fn(Math.abs(r.varianceQty))}</td>
        <td style="padding:7px 10px;font-family:'Cairo',sans-serif;color:#dc2626;font-weight:700">${fc(Math.abs(r.varianceVal))}</td>
        <td style="padding:7px 10px;text-align:center">
          <span style="background:${risk.bg};color:${risk.color};padding:2px 7px;border-radius:5px;font-size:10px;font-weight:700">${risk.icon} ${risk.label}</span>
        </td>
      </tr>`;
    }).join('');

    const allTableRows = rows.map((r, i) => {
      const color = r.status === 'قصور' ? '#dc2626' : r.status === 'زيادة' ? '#16a34a' : '#6b7280';
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f9f9f9'}">
        <td style="padding:6px 8px;font-weight:700;font-size:10px">${r.name}</td>
        <td style="padding:6px 8px;color:#6b7280;font-size:9px">${r.category || '—'}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.openQty)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.purchQty)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.theoConsumption)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.wasteQty)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.expectedEnding)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px">${fn(r.actualEnding)}</td>
        <td style="padding:6px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:10px;color:${color};font-weight:800">${fn(r.varianceQty)}</td>
        <td style="padding:6px 8px;font-family:'Cairo',sans-serif;font-size:10px;color:${color};font-weight:700">${fc(r.varianceVal)}</td>
        <td style="padding:6px 8px;text-align:center;font-size:10px;font-weight:700;color:${color}">${r.status}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar"><head>
<meta charset="UTF-8">
<title>تقرير الشورت والأوفر — ${snap.periodLabel}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;background:#f8fafc;color:#111;font-size:12px}
.page{background:#fff;max-width:1100px;margin:0 auto;padding:32px 36px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:18px;border-bottom:3px solid #1e3a8a;margin-bottom:24px}
.logo{font-size:26px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.stamp{background:#1e3a8a;color:#fff;padding:5px 14px;border-radius:6px;font-size:12px;font-weight:700}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-bottom:24px}
.kpi{border:1.5px solid #e5e7eb;border-radius:10px;padding:14px;background:#fff}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:4px;text-transform:uppercase}
.kv{font-size:16px;font-weight:900;font-family:'Cairo',sans-serif}
.risk-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:24px}
.risk-card{border-radius:9px;padding:12px;border:1.5px solid}
.sec{font-size:13px;font-weight:800;padding:8px 12px;background:#f8f9fa;border-right:4px solid;border-radius:4px;margin:20px 0 10px;display:flex;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:16px}
th{background:#1e3a8a;color:#fff;padding:8px 10px;text-align:right;font-weight:700;font-size:10px}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#f0f4f8;font-weight:800;border-top:2px solid #e5e7eb}
.footer{border-top:1px solid #e0e0e0;padding-top:12px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:20px}
.pbtn{text-align:center;padding:20px 0}
.btn{padding:10px 32px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer}
.insight{padding:10px 14px;border-radius:8px;margin-bottom:8px;display:flex;gap:10px;align-items:flex-start}
@media print{.pbtn{display:none}@page{margin:10mm 12mm;size:A4 landscape}}
</style></head><body>
<div class="page">

<!-- Header -->
<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div style="font-size:20px;font-weight:900;margin:5px 0">📊 تقرير القصور والزيادة</div>
    <div style="font-size:12px;color:#6b7280">
      ${snap.branchName} &nbsp;|&nbsp; ${fmtDate(snap.periodFrom)} ← ${fmtDate(snap.periodTo)}
      &nbsp;|&nbsp; أُرحِّل بواسطة: ${snap.closedBy}
    </div>
  </div>
  <div style="text-align:left">
    <div class="stamp">🔒 مرحّل نهائياً</div>
    <div style="font-size:10px;color:#999;margin-top:6px">${new Date(snap.closedAt).toLocaleString('ar-EG')}</div>
  </div>
</div>

<!-- KPIs -->
<div class="kpis">
  <div class="kpi" style="border-top:4px solid #dc2626">
    <div class="kl">إجمالي القصور</div>
    <div class="kv" style="color:#dc2626">${fc(metrics.totalShortVal)}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:4px">${shortRows.length} صنف | ${fmtPct(metrics.shortPct)} من التكلفة</div>
  </div>
  <div class="kpi" style="border-top:4px solid #16a34a">
    <div class="kl">إجمالي الزيادة</div>
    <div class="kv" style="color:#16a34a">${fc(metrics.totalOverVal)}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:4px">${overRows.length} صنف | ${fmtPct(metrics.overPct)} من التكلفة</div>
  </div>
  <div class="kpi" style="border-top:4px solid ${metrics.netVariance >= 0 ? '#16a34a' : '#dc2626'}">
    <div class="kl">الصافي</div>
    <div class="kv" style="color:${metrics.netVariance >= 0 ? '#16a34a' : '#dc2626'}">${fc(Math.abs(metrics.netVariance))}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:4px">${metrics.netVariance >= 0 ? 'صافي زيادة' : 'صافي عجز'}</div>
  </div>
  <div class="kpi" style="border-top:4px solid #2563eb">
    <div class="kl">أصناف مطابقة</div>
    <div class="kv" style="color:#2563eb">${matchRows.length}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:4px">${fmtPct(metrics.matchPct)} من الأصناف</div>
  </div>
  <div class="kpi" style="border-top:4px solid ${metrics.criticalItems.length > 0 ? '#dc2626' : '#16a34a'}">
    <div class="kl">أصناف خطر حرج</div>
    <div class="kv" style="color:${metrics.criticalItems.length > 0 ? '#dc2626' : '#16a34a'}">${metrics.criticalItems.length}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:4px">تجاوز ${RISK.critical.pct}% من الاستهلاك</div>
  </div>
</div>

<!-- Risk Analysis -->
${metrics.criticalItems.length > 0 ? `
<div class="sec" style="border-color:#dc2626">
  <span>🚨 تحليل المخاطر — الأصناف الحرجة (${metrics.criticalItems.length})</span>
</div>
${metrics.criticalItems.slice(0, 5).map(r => {
  const pct  = safeN(r.theoConsumption) > 0 ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
  const risk = getRisk(pct);
  return `<div class="insight" style="background:${risk.bg};border:1px solid ${risk.color}30">
    <span style="font-size:16px">${risk.icon}</span>
    <div style="flex:1">
      <div style="font-weight:800;color:${risk.color}">${r.name} — نسبة العجز: ${fmtPct(pct)}</div>
      <div style="font-size:10px;color:#4b5563;margin-top:2px">
        استهلاك نظري: ${fn(r.theoConsumption)} | عجز: ${fn(Math.abs(r.varianceQty))} | قيمة: ${fc(Math.abs(r.varianceVal))}
      </div>
    </div>
    <span style="font-family:'Cairo',sans-serif;font-weight:900;color:${risk.color}">${fc(Math.abs(r.varianceVal))}</span>
  </div>`;
}).join('')}` : ''}

<!-- Short Table -->
${shortRows.length > 0 ? `
<div class="sec" style="border-color:#dc2626">
  <span>🔴 أصناف القصور (${shortRows.length})</span>
  <span style="font-family:'Cairo',sans-serif;color:#dc2626">${fc(metrics.totalShortVal)}</span>
</div>
<table>
  <thead><tr>
    <th>الصنف</th><th>التصنيف</th>
    <th style="text-align:center">استهلاك نظري</th>
    <th style="text-align:center">ختامي فعلي</th>
    <th style="text-align:center">العجز (كمية)</th>
    <th>قيمة العجز</th>
    <th style="text-align:center">مستوى الخطر</th>
  </tr></thead>
  <tbody>${shortTableRows}</tbody>
  <tfoot><tr>
    <td colspan="5" style="padding:8px 10px">الإجمالي (${shortRows.length} صنف)</td>
    <td style="padding:8px 10px;font-family:'Cairo',sans-serif;color:#dc2626">${fc(metrics.totalShortVal)}</td>
    <td></td>
  </tr></tfoot>
</table>` : ''}

<!-- Full Detail Table -->
<div class="sec" style="border-color:#1e3a8a">
  <span>📋 التفاصيل الكاملة (${rows.length} صنف)</span>
</div>
<table>
  <thead><tr>
    <th>الصنف</th><th>التصنيف</th>
    <th style="text-align:center">أول المدة</th>
    <th style="text-align:center">مشتريات</th>
    <th style="text-align:center">استهلاك نظري</th>
    <th style="text-align:center">هدر</th>
    <th style="text-align:center">متوقع</th>
    <th style="text-align:center">فعلي</th>
    <th style="text-align:center">الفرق</th>
    <th>القيمة</th>
    <th style="text-align:center">الحالة</th>
  </tr></thead>
  <tbody>${allTableRows}</tbody>
</table>

<div class="footer">
  <span>Costify POS — تقرير الشورت والأوفر — نسخة مؤرشفة</span>
  <span>${snap.periodLabel} | ${snap.branchName}</span>
</div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</div>
</body></html>`;

    const w = window.open('', '_blank', 'width=1200,height=900,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html);
    w.document.close();
  };

  // ══════════════════════════════════════════════════════════════════════
  // UI — Full Screen Overlay
  // ══════════════════════════════════════════════════════════════════════
  return (
    <div style={{
      position: 'fixed', inset: 0, background: '#f1f5f9', zIndex: 5000,
      overflowY: 'auto', direction: 'rtl', fontFamily: "'Cairo',sans-serif",
    }}>
      {/* ── Top Navigation Bar ─────────────────────────────────────────── */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: '#1e3a8a', color: '#fff',
        padding: '0 24px', display: 'flex', alignItems: 'center',
        gap: 0, boxShadow: '0 2px 12px rgba(0,0,0,0.25)',
      }}>
        {/* Logo */}
        <div style={{ fontFamily: 'Cairo,sans-serif', fontSize: 18, fontWeight: 900, marginLeft: 24, padding: '14px 0' }}>
          Costify POS
        </div>
        <div style={{ width: 1, height: 32, background: 'rgba(255,255,255,0.2)', marginLeft: 20 }} />

        {/* Period info */}
        <div style={{ flex: 1, padding: '0 20px' }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>📊 تقرير القصور والزيادة — {snap.periodLabel}</div>
          <div style={{ fontSize: 11, opacity: 0.75, marginTop: 1 }}>
            {snap.branchName} &nbsp;·&nbsp; {fmtDate(snap.periodFrom)} ← {fmtDate(snap.periodTo)}
            &nbsp;·&nbsp; بواسطة: {snap.closedBy}
          </div>
        </div>

        {/* Nav tabs */}
        {[
          { id: 'dashboard', label: '📈 Dashboard' },
          { id: 'risk',      label: '⚠️ المخاطر' },
          { id: 'short',     label: `🔴 القصور (${shortRows.length})` },
          { id: 'over',      label: `🟢 الزيادة (${overRows.length})` },
          { id: 'detail',    label: '📋 التفاصيل' },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveSection(tab.id)}
            style={{
              padding: '18px 16px', border: 'none', cursor: 'pointer',
              background: activeSection === tab.id ? 'rgba(255,255,255,0.15)' : 'transparent',
              color: '#fff', fontFamily: "'Cairo',sans-serif", fontSize: 12, fontWeight: 700,
              borderBottom: activeSection === tab.id ? '3px solid #60a5fa' : '3px solid transparent',
              transition: 'all 0.15s',
            }}>
            {tab.label}
          </button>
        ))}

        <div style={{ width: 1, height: 32, background: 'rgba(255,255,255,0.2)', margin: '0 12px' }} />

        {/* Actions */}
        <button onClick={handlePrint}
          style={{ padding: '8px 16px', borderRadius: 7, border: '1px solid rgba(255,255,255,0.3)',
            background: 'rgba(255,255,255,0.1)', color: '#fff', cursor: 'pointer',
            fontFamily: "'Cairo',sans-serif", fontSize: 12, fontWeight: 700, marginLeft: 8 }}>
          🖨️ طباعة PDF
        </button>
        <button onClick={onClose}
          style={{ padding: '8px 14px', borderRadius: 7, border: 'none',
            background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.8)', cursor: 'pointer',
            fontSize: 18, marginRight: 4 }}>
          ✕
        </button>
      </div>

      {/* ── Content ─────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '28px 24px' }}>

        {/* ══ DASHBOARD ══════════════════════════════════════════════════ */}
        {activeSection === 'dashboard' && (
          <>
            {/* KPI Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 14, marginBottom: 24 }}>
              <KPI label="إجمالي القصور" icon="📉" value={fmtC(metrics.totalShortVal)}
                accent="#dc2626" sub={`${shortRows.length} صنف — ${fmtPct(metrics.shortPct)} من التكلفة`}
                risk={getRisk(metrics.shortPct)} />
              <KPI label="إجمالي الزيادة" icon="📈" value={fmtC(metrics.totalOverVal)}
                accent="#16a34a" sub={`${overRows.length} صنف — ${fmtPct(metrics.overPct)} من التكلفة`} />
              <KPI label="الصافي" icon={metrics.netVariance >= 0 ? '✅' : '⚠️'}
                value={fmtC(Math.abs(metrics.netVariance))}
                accent={metrics.netVariance >= 0 ? '#16a34a' : '#dc2626'}
                sub={metrics.netVariance >= 0 ? 'صافي زيادة' : 'صافي عجز'} />
              <KPI label="أصناف مطابقة" icon="🎯" value={`${matchRows.length} صنف`}
                accent="#2563eb" sub={fmtPct(metrics.matchPct)} />
              <KPI label="أصناف خطر حرج" icon="🚨" value={metrics.criticalItems.length}
                accent={metrics.criticalItems.length > 0 ? '#dc2626' : '#16a34a'}
                sub={`تجاوز ${RISK.critical.pct}% عجز`}
                risk={metrics.criticalItems.length > 0 ? RISK.critical : null} />
            </div>

            {/* Gauges + Top Items */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16, marginBottom: 20 }}>
              {/* Gauges */}
              <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 16 }}>🎯 مؤشرات الأداء</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <GaugeChart pct={metrics.matchPct}  label="نسبة المطابقة" color="#2563eb" />
                  <GaugeChart pct={100 - metrics.shortPct} label="دقة المخزون"   color="#16a34a" />
                  <GaugeChart pct={metrics.shortPct} label="نسبة القصور" color="#dc2626" />
                  <GaugeChart pct={metrics.overPct}  label="نسبة الزيادة" color="#f59e0b" />
                </div>
              </div>

              {/* Top Short Items */}
              <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 16, color: '#dc2626' }}>
                  🔴 أعلى أصناف القصور قيمةً
                </div>
                {shortRows.slice(0, 8).map((r, i) => {
                  const maxVal = Math.abs(shortRows[0]?.varianceVal || 1);
                  const pct    = (Math.abs(r.varianceVal) / maxVal) * 100;
                  const riskPct = safeN(r.theoConsumption) > 0
                    ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
                  const risk = getRisk(riskPct);
                  return (
                    <div key={r.id} style={{ marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 10, color: risk.color }}>{risk.icon}</span>
                          <span style={{ fontSize: 12, fontWeight: 700 }}>{r.name}</span>
                          <span style={{ fontSize: 10, color: '#6b7280', background: '#f3f4f6',
                            padding: '1px 6px', borderRadius: 4 }}>{r.category}</span>
                        </div>
                        <span style={{ fontFamily: "'Cairo',sans-serif", fontSize: 12, fontWeight: 800, color: '#dc2626' }}>
                          {fmtC(Math.abs(r.varianceVal))}
                        </span>
                      </div>
                      <div style={{ height: 6, background: '#f3f4f6', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: risk.color, borderRadius: 3 }} />
                      </div>
                    </div>
                  );
                })}
                {shortRows.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '32px 0', color: '#6b7280' }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>🎉</div>
                    <div style={{ fontWeight: 700 }}>لا يوجد قصور في هذه الفترة</div>
                  </div>
                )}
              </div>
            </div>

            {/* Category breakdown */}
            {metrics.categories.length > 0 && (
              <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
                <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 16 }}>📊 القصور حسب التصنيف</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
                  {metrics.categories.slice(0, 8).map((cat, i) => (
                    <div key={i} style={{ padding: '12px 14px', borderRadius: 9,
                      background: 'rgba(220,38,38,0.05)', border: '1px solid rgba(220,38,38,0.15)' }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#374151', marginBottom: 4 }}>{cat.cat}</div>
                      <div style={{ fontFamily: "'Cairo',sans-serif", fontSize: 14, fontWeight: 900, color: '#dc2626' }}>
                        {fmtC(cat.shortVal)}
                      </div>
                      <div style={{ fontSize: 10, color: '#6b7280', marginTop: 2 }}>{cat.count} صنف</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ══ RISK ANALYSIS ═══════════════════════════════════════════════ */}
        {activeSection === 'risk' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Risk summary cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
              {Object.entries(RISK).map(([key, r]) => {
                const count = rows.filter(row => {
                  const pct = safeN(row.theoConsumption) > 0
                    ? (Math.abs(row.varianceQty) / row.theoConsumption) * 100 : 0;
                  if (key === 'critical') return row.status === 'قصور' && pct >= RISK.critical.pct;
                  if (key === 'high')     return row.status === 'قصور' && pct >= RISK.high.pct && pct < RISK.critical.pct;
                  if (key === 'medium')   return row.status === 'قصور' && pct >= RISK.medium.pct && pct < RISK.high.pct;
                  return row.status === 'مطابق' || (row.status === 'قصور' && pct < RISK.medium.pct);
                }).length;
                return (
                  <div key={key} style={{ background: r.bg, border: `2px solid ${r.color}40`,
                    borderRadius: 12, padding: '18px 20px' }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>{r.icon}</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: r.color, marginBottom: 4 }}>{r.label}</div>
                    <div style={{ fontFamily: "'Cairo',sans-serif", fontSize: 28, fontWeight: 900, color: r.color }}>
                      {count}
                    </div>
                    <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>صنف</div>
                    <div style={{ fontSize: 10, color: '#6b7280', marginTop: 6,
                      background: 'rgba(255,255,255,0.5)', borderRadius: 5, padding: '2px 8px', display: 'inline-block' }}>
                      {key === 'low' ? 'أقل من 2%' : key === 'medium' ? '2% - 5%' : key === 'high' ? '5% - 10%' : 'أكثر من 10%'} عجز
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Critical items list */}
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#dc2626', marginBottom: 16 }}>
                🚨 الأصناف في منطقة الخطر (عجز {'>'} {RISK.medium.pct}%)
              </div>
              {shortRows.filter(r => {
                const pct = safeN(r.theoConsumption) > 0 ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
                return pct >= RISK.medium.pct;
              }).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280' }}>
                  <div style={{ fontSize: 40, marginBottom: 10 }}>✅</div>
                  <div style={{ fontWeight: 700 }}>لا توجد أصناف في منطقة الخطر</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: '#fef2f2', borderBottom: '2px solid #fecaca' }}>
                        {['الصنف','التصنيف','استهلاك نظري','عجز (كمية)','نسبة العجز','قيمة العجز','مستوى الخطر','التوصية'].map(h => (
                          <th key={h} style={{ padding: '10px 12px', textAlign: 'right', fontSize: 11,
                            fontWeight: 800, color: '#991b1b' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shortRows.filter(r => {
                        const pct = safeN(r.theoConsumption) > 0 ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
                        return pct >= RISK.medium.pct;
                      }).map((r, i) => {
                        const pct  = safeN(r.theoConsumption) > 0 ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
                        const risk = getRisk(pct);
                        const rec  = pct >= RISK.critical.pct
                          ? 'مراجعة عاجلة — احتمال سرقة أو خطأ كبير'
                          : pct >= RISK.high.pct
                          ? 'مراجعة الوصفات والهدر'
                          : 'متابعة دورية';
                        return (
                          <tr key={r.id} style={{ borderBottom: '1px solid #fee2e2',
                            background: i % 2 === 0 ? '#fff' : '#fef2f2' }}>
                            <td style={{ padding: '10px 12px', fontWeight: 800 }}>{r.name}</td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: '#6b7280' }}>{r.category}</td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center' }}>
                              {fmtN(r.theoConsumption)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", color: '#dc2626',
                              fontWeight: 800, textAlign: 'center' }}>
                              {fmtN(Math.abs(r.varianceQty))}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                              <div style={{ fontFamily: "'Cairo',sans-serif", fontWeight: 900,
                                fontSize: 14, color: risk.color }}>
                                {fmtPct(pct)}
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif",
                              color: '#dc2626', fontWeight: 700 }}>
                              {fmtC(Math.abs(r.varianceVal))}
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{ background: risk.bg, color: risk.color,
                                padding: '3px 10px', borderRadius: 8, fontSize: 11, fontWeight: 800 }}>
                                {risk.icon} {risk.label}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', fontSize: 11, color: '#374151' }}>{rec}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ SHORT / OVER TABLES ════════════════════════════════════════ */}
        {(activeSection === 'short' || activeSection === 'over') && (() => {
          const isShort = activeSection === 'short';
          const tRows   = isShort ? shortRows : overRows;
          const color   = isShort ? '#dc2626' : '#16a34a';
          const total   = isShort ? metrics.totalShortVal : metrics.totalOverVal;

          return (
            <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden',
              boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
              <div style={{ padding: '16px 20px', background: isShort ? '#fef2f2' : '#f0fdf4',
                borderBottom: `2px solid ${color}30`, display: 'flex', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 15, fontWeight: 800, color }}>
                  {isShort ? '🔴 أصناف القصور' : '🟢 أصناف الزيادة'} ({tRows.length} صنف)
                </div>
                <div style={{ fontFamily: "'Cairo',sans-serif", fontSize: 18, fontWeight: 900, color }}>
                  {fmtC(total)}
                </div>
              </div>
              {tRows.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 0', color: '#6b7280' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>
                    {isShort ? 'لا يوجد قصور' : 'لا يوجد زيادة'} في هذه الفترة
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: 'var(--surface2,#f9fafb)', borderBottom: '2px solid #e5e7eb' }}>
                        {['#','الصنف','التصنيف','أول المدة','استهلاك نظري','هدر','ختامي متوقع','ختامي فعلي',
                          isShort ? 'العجز' : 'الزيادة','القيمة',isShort ? 'مستوى الخطر' : ''].map(h => (
                          <th key={h} style={{ padding: '10px 12px', textAlign: 'right', fontSize: 11, fontWeight: 800, color: '#374151' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tRows.map((r, i) => {
                        const riskPct = isShort && safeN(r.theoConsumption) > 0
                          ? (Math.abs(r.varianceQty) / r.theoConsumption) * 100 : 0;
                        const risk = isShort ? getRisk(riskPct) : null;
                        return (
                          <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6',
                            background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                            <td style={{ padding: '10px 12px', color: '#9ca3af', fontSize: 11 }}>{i + 1}</td>
                            <td style={{ padding: '10px 12px', fontWeight: 700 }}>{r.name}</td>
                            <td style={{ padding: '10px 12px' }}>
                              <span style={{ background: '#f3f4f6', padding: '2px 7px', borderRadius: 5,
                                fontSize: 10, fontWeight: 700, color: '#374151' }}>{r.category}</span>
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontSize: 12 }}>
                              {fmtN(r.openQty)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontSize: 12 }}>
                              {fmtN(r.theoConsumption)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontSize: 12 }}>
                              {fmtN(r.wasteQty)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontSize: 12 }}>
                              {fmtN(r.expectedEnding)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontSize: 12 }}>
                              {fmtN(r.actualEnding)}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center',
                              fontWeight: 900, fontSize: 14, color }}>
                              {fmtN(Math.abs(r.varianceQty))}
                            </td>
                            <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", fontWeight: 700, color }}>
                              {fmtC(Math.abs(r.varianceVal))}
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              {risk && (
                                <span style={{ background: risk.bg, color: risk.color,
                                  padding: '3px 9px', borderRadius: 7, fontSize: 11, fontWeight: 800 }}>
                                  {risk.icon} {risk.label}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: '#f9fafb', borderTop: '2px solid #e5e7eb' }}>
                        <td colSpan={9} style={{ padding: '10px 12px', fontWeight: 800, fontSize: 13 }}>
                          الإجمالي ({tRows.length} صنف)
                        </td>
                        <td style={{ padding: '10px 12px', fontFamily: "'Cairo',sans-serif", fontWeight: 900, fontSize: 15, color }}>
                          {fmtC(total)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          );
        })()}

        {/* ══ FULL DETAIL TABLE ══════════════════════════════════════════ */}
        {activeSection === 'detail' && (
          <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden',
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '2px solid #e5e7eb',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>📋 التفاصيل الكاملة ({rows.length} صنف)</div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#1e3a8a', color: '#fff' }}>
                    {['الصنف','التصنيف','أول المدة','مشتريات',
                      'وارد تحويل','صادر تحويل','استهلاك نظري','هدر',
                      'ختامي متوقع','ختامي فعلي','الفرق','القيمة','الحالة'].map(h => (
                      <th key={h} style={{ padding: '10px 12px', textAlign: 'right', fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const color = r.status === 'قصور' ? '#dc2626' : r.status === 'زيادة' ? '#16a34a' : '#6b7280';
                    return (
                      <tr key={r.id} style={{ borderBottom: '1px solid #f3f4f6',
                        background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                        <td style={{ padding: '9px 12px', fontWeight: 700 }}>{r.name}</td>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ background: '#f3f4f6', padding: '1px 6px', borderRadius: 4,
                            fontSize: 10, fontWeight: 700, color: '#374151' }}>{r.category}</span>
                        </td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center' }}>{fmtN(r.openQty)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center' }}>{fmtN(r.purchQty)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', color: '#f59e0b' }}>
                          {safeN(r.transInQty) > 0 ? `+${fmtN(r.transInQty)}` : '—'}
                        </td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', color: '#ea580c' }}>
                          {safeN(r.transOutQty) > 0 ? `-${fmtN(r.transOutQty)}` : '—'}
                        </td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center' }}>{fmtN(r.theoConsumption)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', color: '#f59e0b' }}>{fmtN(r.wasteQty)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center' }}>{fmtN(r.expectedEnding)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontWeight: 700 }}>{fmtN(r.actualEnding)}</td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", textAlign: 'center', fontWeight: 900, color }}>
                          {r.varianceQty > 0 ? '+' : ''}{fmtN(r.varianceQty)}
                        </td>
                        <td style={{ padding: '9px 12px', fontFamily: "'Cairo',sans-serif", fontWeight: 700, color }}>
                          {fmtC(Math.abs(r.varianceVal))}
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ color, fontWeight: 800, fontSize: 12 }}>{r.status}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ background: '#f0f4f8', borderTop: '2px solid #e5e7eb' }}>
                    <td colSpan={2} style={{ padding: '10px 12px', fontWeight: 800 }}>الإجمالي</td>
                    <td colSpan={10} style={{ padding: '10px 12px' }} />
                    <td style={{ padding: '10px 12px', fontWeight: 800, fontSize: 12 }}>
                      <span style={{ color: '#dc2626' }}>قصور: {shortRows.length}</span> |{' '}
                      <span style={{ color: '#16a34a' }}>زيادة: {overRows.length}</span> |{' '}
                      <span style={{ color: '#2563eb' }}>مطابق: {matchRows.length}</span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
