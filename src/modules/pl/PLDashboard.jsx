// src/modules/pl/PLDashboard.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PLDashboard — لوحة تحكم الأرباح والخسائر
//  KPI Cards + Line Chart + Pie Chart + Bar Chart + Insights
//  SVG charts — لا تحتاج مكتبة خارجية
// ══════════════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { formatMonthAr } from './plEngine';

const fmtC  = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:0})+' ج.م';
const fmtP  = n => `${(isFinite(+n)?+n:0).toFixed(1)}%`;
const safeN = n => isFinite(+n) ? +n : 0;

// ── KPI Card ──────────────────────────────────────────────────────────────
function KPICard({ label, value, sub, color, accent, icon, trend }) {
  return (
    <div style={{
      background:'var(--surface)', borderRadius:12, padding:'16px 18px',
      border:'1px solid var(--border)', borderTop:`3px solid ${accent}`,
      display:'flex', flexDirection:'column', gap:4,
    }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.5px' }}>
          {label}
        </div>
        <span style={{ fontSize:18 }}>{icon}</span>
      </div>
      <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:20, fontWeight:900, color }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>{sub}</div>
      )}
      {trend !== undefined && (
        <div style={{
          fontSize:11, fontWeight:700, marginTop:4,
          color: trend >= 0 ? 'var(--green)' : 'var(--red)',
        }}>
          {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}%
        </div>
      )}
    </div>
  );
}

// ── Line Chart (SVG) ──────────────────────────────────────────────────────
function LineChart({ data, width = 560, height = 180 }) {
  if (!data?.length) return <EmptyChart label="لا توجد بيانات كافية" />;

  const pad   = { top: 20, right: 20, bottom: 40, left: 60 };
  const W     = width  - pad.left - pad.right;
  const H     = height - pad.top  - pad.bottom;

  const series = [
    { key:'revenue',   color:'#16a34a', label:'الإيرادات' },
    { key:'expenses',  color:'#dc2626', label:'المصروفات' },
    { key:'netProfit', color:'#2563eb', label:'صافي الربح' },
  ];

  const allValues = data.flatMap(d => series.map(s => safeN(d[s.key])));
  const minVal    = Math.min(0, ...allValues);
  const maxVal    = Math.max(1, ...allValues);
  const range     = maxVal - minVal || 1;

  const toX = i  => pad.left + (i / Math.max(data.length - 1, 1)) * W;
  const toY = v  => pad.top  + H - ((safeN(v) - minVal) / range) * H;

  const path = (key) => data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(d[key])}`)
    .join(' ');

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ overflow:'visible' }}>
      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map(t => {
        const y = pad.top + H * (1 - t);
        const v = minVal + range * t;
        return (
          <g key={t}>
            <line x1={pad.left} y1={y} x2={pad.left + W} y2={y}
              stroke="var(--border)" strokeWidth="0.5" />
            <text x={pad.left - 6} y={y + 4} textAnchor="end"
              fontSize="9" fill="var(--text3)" fontFamily="Cairo,sans-serif">
              {(v/1000).toFixed(0)}k
            </text>
          </g>
        );
      })}
      {/* Zero line */}
      {minVal < 0 && (
        <line x1={pad.left} y1={toY(0)} x2={pad.left+W} y2={toY(0)}
          stroke="var(--border)" strokeWidth="1.5" strokeDasharray="4,2" />
      )}
      {/* Lines */}
      {series.map(s => (
        <g key={s.key}>
          <path d={path(s.key)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
          {data.map((d, i) => (
            <circle key={i} cx={toX(i)} cy={toY(d[s.key])}
              r="3" fill={s.color} stroke="#fff" strokeWidth="1.5" />
          ))}
        </g>
      ))}
      {/* X axis labels */}
      {data.map((d, i) => (
        <text key={i} x={toX(i)} y={height - 4} textAnchor="middle"
          fontSize="9" fill="var(--text3)" fontFamily="'Cairo',sans-serif">
          {d.label?.slice(-4) || ''}
        </text>
      ))}
      {/* Legend */}
      {series.map((s, i) => (
        <g key={s.key} transform={`translate(${pad.left + i * 90}, ${height - 10})`}>
          <rect width={8} height={3} y={-1} rx={1.5} fill={s.color} />
          <text x={12} fontSize="9" fill="var(--text3)" fontFamily="'Cairo',sans-serif">{s.label}</text>
        </g>
      ))}
    </svg>
  );
}

// ── Pie Chart (SVG) ───────────────────────────────────────────────────────
const PIE_COLORS = ['#dc2626','#f59e0b','#2563eb','#7c3aed','#16a34a','#0891b2','#ea580c','#6366f1'];

function PieChart({ data, size = 160 }) {
  if (!data?.length) return <EmptyChart label="لا توجد مصروفات" />;

  const total  = data.reduce((s, d) => s + safeN(d.value), 0);
  const r      = size / 2 - 10;
  const cx     = size / 2;
  const cy     = size / 2;

  let startAngle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const angle    = (safeN(d.value) / (total || 1)) * 2 * Math.PI;
    const endAngle = startAngle + angle;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const large = angle > Math.PI ? 1 : 0;
    const midA  = startAngle + angle / 2;
    const result = { ...d, color: PIE_COLORS[i % PIE_COLORS.length], x1, y1, x2, y2, large, midA, pct: total > 0 ? (d.value/total)*100 : 0 };
    startAngle = endAngle;
    return result;
  });

  return (
    <div style={{ display:'flex', gap:20, alignItems:'center', flexWrap:'wrap' }}>
      <svg width={size} height={size} style={{ flexShrink:0 }}>
        {slices.map((s, i) => (
          <path key={i}
            d={`M ${cx} ${cy} L ${s.x1} ${s.y1} A ${r} ${r} 0 ${s.large} 1 ${s.x2} ${s.y2} Z`}
            fill={s.color} stroke="var(--surface)" strokeWidth="2" />
        ))}
      </svg>
      <div style={{ flex:1, minWidth:120 }}>
        {slices.slice(0, 8).map((s, i) => (
          <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <div style={{ width:10, height:10, borderRadius:2, background:s.color, flexShrink:0 }} />
              <span style={{ fontSize:11, color:'var(--text)', maxWidth:100, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                {s.label}
              </span>
            </div>
            <span style={{ fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif", flexShrink:0 }}>
              {s.pct.toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Bar Chart (SVG) ───────────────────────────────────────────────────────
function BarChart({ data, height = 160 }) {
  if (!data?.length) return <EmptyChart label="لا توجد بيانات" />;

  const maxVal = Math.max(...data.flatMap(d => [safeN(d.revenue), safeN(d.expenses)]), 1);
  const barW   = Math.min(40, Math.floor(520 / data.length / 2) - 4);
  const gap    = barW + 4;
  const svgW   = data.length * (gap * 2 + 12) + 40;

  return (
    <div style={{ overflowX:'auto' }}>
      <svg width={svgW} height={height + 40} style={{ display:'block' }}>
        {data.map((d, i) => {
          const x    = 20 + i * (gap * 2 + 12);
          const revH = Math.max(2, (safeN(d.revenue)  / maxVal) * height);
          const expH = Math.max(2, (safeN(d.expenses) / maxVal) * height);
          return (
            <g key={i}>
              {/* Revenue bar */}
              <rect x={x} y={height - revH} width={barW} height={revH}
                rx={3} fill="#16a34a" opacity={0.85} />
              {/* Expenses bar */}
              <rect x={x + gap} y={height - expH} width={barW} height={expH}
                rx={3} fill="#dc2626" opacity={0.85} />
              {/* Label */}
              <text x={x + gap - 2} y={height + 16} textAnchor="middle"
                fontSize="9" fill="var(--text3)" fontFamily="'Cairo',sans-serif">
                {d.label?.slice(-4) || ''}
              </text>
            </g>
          );
        })}
        {/* Legend */}
        <g transform={`translate(20, ${height + 28})`}>
          <rect width={8} height={8} rx={1} fill="#16a34a" />
          <text x={12} y={8} fontSize="9" fill="var(--text3)" fontFamily="'Cairo',sans-serif">إيرادات</text>
          <rect x={65} width={8} height={8} rx={1} fill="#dc2626" />
          <text x={77} y={8} fontSize="9" fill="var(--text3)" fontFamily="'Cairo',sans-serif">مصروفات</text>
        </g>
      </svg>
    </div>
  );
}

// ── Insight Card ──────────────────────────────────────────────────────────
function InsightCard({ insight }) {
  const colors = {
    success: { bg:'rgba(31,212,160,0.08)', border:'rgba(31,212,160,0.3)', text:'var(--green)' },
    warning: { bg:'rgba(245,158,11,0.08)', border:'rgba(245,158,11,0.3)', text:'var(--orange)' },
    danger:  { bg:'rgba(240,82,82,0.08)',  border:'rgba(240,82,82,0.3)',  text:'var(--red)' },
    info:    { bg:'rgba(91,164,245,0.08)', border:'rgba(91,164,245,0.3)', text:'var(--blue)' },
  };
  const c = colors[insight.type] || colors.info;
  const statusLabel = { High:'مرتفع', Warning:'تحذير', Good:'جيد', info:'' }[insight.status] || '';
  return (
    <div style={{
      padding:'12px 14px', borderRadius:10,
      background:c.bg, border:`1px solid ${c.border}`,
      display:'flex', gap:12, alignItems:'flex-start',
    }}>
      <span style={{ fontSize:18, flexShrink:0 }}>{insight.icon}</span>
      <div style={{ flex:1 }}>
        <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:2 }}>
          <span style={{ fontSize:12, fontWeight:800, color:c.text }}>{insight.title}</span>
          {statusLabel && (
            <span style={{ fontSize:9, fontWeight:800, padding:'1px 6px', borderRadius:6,
              background:c.text+'25', color:c.text }}>
              {statusLabel}
            </span>
          )}
        </div>
        <div style={{ fontSize:11, color:'var(--text2)', lineHeight:1.5 }}>{insight.message}</div>
      </div>
      <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900, color:c.text, flexShrink:0 }}>
        {insight.value}
      </div>
    </div>
  );
}

function EmptyChart({ label }) {
  return (
    <div style={{ height:120, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--text3)', fontSize:12 }}>
      {label}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
export default function PLDashboard({ plReport, trend }) {
  if (!plReport) return null;

  const { summary, insights, expenses } = plReport;

  // Pie data — expense breakdown
  const pieData = useMemo(() =>
    expenses.included
      .filter(c => c.total > 0)
      .map(c => ({ label: c.category, value: c.total }))
      .sort((a, b) => b.value - a.value),
    [expenses.included]
  );

  // KPI trend (compare to previous month in trend)
  const prevMonth = trend?.length >= 2 ? trend[trend.length - 2] : null;
  const getTrend  = key => prevMonth && prevMonth[key] > 0
    ? ((summary[key === 'netProfit' ? 'netProfit' : `total${key.charAt(0).toUpperCase() + key.slice(1)}`] - prevMonth[key]) / prevMonth[key]) * 100
    : undefined;

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>

      {/* ── KPI Cards ─────────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:10, marginBottom:20 }}>
        <KPICard label="إجمالي الإيرادات" icon="💰"
          value={fmtC(summary.totalRevenue)}
          accent="#16a34a" color="var(--green)"
          sub={`هامش: ${fmtP(summary.grossMargin)}`}
          trend={getTrend('revenue')} />
        <KPICard label="تكلفة البضاعة" icon="🛒"
          value={fmtC(summary.totalCOGS)}
          accent="#f59e0b" color="var(--orange)"
          sub={summary.totalRevenue > 0 ? `${fmtP((summary.totalCOGS/summary.totalRevenue)*100)} من الإيرادات` : '—'} />
        <KPICard label="مجمل الربح" icon="📊"
          value={fmtC(summary.grossProfit)}
          accent={summary.grossProfit >= 0 ? '#16a34a' : '#dc2626'}
          color={summary.grossProfit >= 0 ? 'var(--green)' : 'var(--red)'}
          sub={`هامش: ${fmtP(summary.grossMargin)}`} />
        <KPICard label="إجمالي المصروفات" icon="📉"
          value={fmtC(summary.totalExpenses)}
          accent="#dc2626" color="var(--red)"
          sub={summary.totalRevenue > 0 ? `${fmtP((summary.totalExpenses/summary.totalRevenue)*100)} من الإيرادات` : '—'} />
        <KPICard label="صافي الربح" icon={summary.netProfit >= 0 ? '🟢' : '🔴'}
          value={fmtC(summary.netProfit)}
          accent={summary.netProfit >= 0 ? '#16a34a' : '#dc2626'}
          color={summary.netProfit >= 0 ? 'var(--green)' : 'var(--red)'}
          sub={`هامش: ${fmtP(summary.netMargin)}`}
          trend={prevMonth ? ((summary.netProfit - prevMonth.netProfit) / (Math.abs(prevMonth.netProfit)||1)) * 100 : undefined} />
      </div>

      {/* ── Charts Row 1 ──────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr', gap:14, marginBottom:14 }}>

        {/* Line Chart */}
        <div className="card">
          <div style={{ fontWeight:800, fontSize:13, color:'var(--text)', marginBottom:14 }}>
            📈 تطور الأرباح عبر الشهور
          </div>
          <LineChart data={trend?.slice(-6) || []} />
        </div>

        {/* Pie Chart */}
        <div className="card">
          <div style={{ fontWeight:800, fontSize:13, color:'var(--text)', marginBottom:14 }}>
            🎯 توزيع المصروفات
          </div>
          <PieChart data={pieData} />
        </div>
      </div>

      {/* ── Charts Row 2 + Insights ────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>

        {/* Bar Chart */}
        <div className="card">
          <div style={{ fontWeight:800, fontSize:13, color:'var(--text)', marginBottom:14 }}>
            📊 إيرادات مقابل مصروفات
          </div>
          <BarChart data={trend?.slice(-6) || []} />
        </div>

        {/* Insights */}
        <div className="card">
          <div style={{ fontWeight:800, fontSize:13, color:'var(--text)', marginBottom:14 }}>
            💡 تحليل ذكي
          </div>
          {insights.length === 0 ? (
            <div style={{ textAlign:'center', padding:'24px 0', color:'var(--text3)', fontSize:12 }}>
              لا توجد تنبيهات — الأداء ممتاز 🎉
            </div>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {insights.map(ins => (
                <InsightCard key={ins.id} insight={ins} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
