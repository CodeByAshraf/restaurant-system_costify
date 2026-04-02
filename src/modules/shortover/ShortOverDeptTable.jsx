/**
 * ShortOverDeptTable
 * جدول Short & Over مستقل لكل قسم استهلاك
 *
 * Props:
 *   dept       — { id, name } | null  (null = بدون قسم / غير مصنّف)
 *   rows       — reportRows[] مفلترة لهذا القسم من useCalcEngine
 *   searchItem — string بحث اختياري
 */
import { useMemo, useState } from 'react';
import { fmt, fmtC, fmtPct } from '../../utils/helpers';

const sn = v => (isFinite(+v) ? +v : 0);

// ── tiny helpers ─────────────────────────────────────────────────
function Qty({ v, pos, neg }) {
  if (!v || Math.abs(v) < 0.001) return <span style={{ color:'var(--text3)' }}>—</span>;
  const color = v > 0 ? (pos || 'var(--green)') : (neg || 'var(--red)');
  return (
    <span style={{ fontFamily:"'Cairo',sans-serif", fontWeight:700, color }}>
      {v > 0 ? '+' : ''}{fmt(v, 2)}
    </span>
  );
}

function StatusChip({ status }) {
  const map = {
    'قصور':   { bg:'rgba(220,38,38,0.1)',   color:'var(--red)',   label:'🔴 قصور'  },
    'زيادة':  { bg:'rgba(22,163,74,0.1)',   color:'var(--green)', label:'🟢 زيادة' },
    'مطابق':  { bg:'rgba(100,116,139,0.1)', color:'var(--text3)', label:'✅ مطابق' },
    'خطأ':    { bg:'rgba(234,88,12,0.1)',   color:'var(--orange)',label:'⚠ خطأ'   },
  };
  const m = map[status] || map['خطأ'];
  return (
    <span style={{ display:'inline-block', padding:'2px 8px', borderRadius:6,
      fontSize:11, fontWeight:800, background:m.bg, color:m.color, whiteSpace:'nowrap' }}>
      {m.label}
    </span>
  );
}

// ── KPI summary row ────────────────────────────────────────────
function DeptKPIRow({ rows }) {
  const short = rows.filter(r => r.status === 'قصور');
  const over  = rows.filter(r => r.status === 'زيادة');
  const totalShortVal = short.reduce((s,r) => s + Math.abs(sn(r.varianceVal)), 0);
  const totalOverVal  = over.reduce((s,r)  => s + sn(r.varianceVal), 0);
  const totalAvail    = rows.reduce((s,r)  => s + sn(r.availableVal), 0);
  const variancePct   = totalAvail > 0
    ? (Math.abs(rows.reduce((s,r) => s+sn(r.varianceVal), 0)) / totalAvail * 100)
    : 0;

  return (
    <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, marginBottom:14 }}>
      {[
        { label:'أصناف القصور', value: short.length,          color:'var(--red)',    bg:'rgba(220,38,38,0.07)'   },
        { label:'قيمة القصور',  value: fmtC(totalShortVal),    color:'var(--red)',    bg:'rgba(220,38,38,0.07)'   },
        { label:'أصناف الزيادة',value: over.length,            color:'var(--green)',  bg:'rgba(22,163,74,0.07)'   },
        { label:'قيمة الزيادة', value: fmtC(totalOverVal),     color:'var(--green)',  bg:'rgba(22,163,74,0.07)'   },
      ].map(k => (
        <div key={k.label} style={{ padding:'10px 14px', borderRadius:10,
          background:k.bg, border:`1px solid ${k.color}33` }}>
          <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>{k.label}</div>
          <div style={{ fontSize:16, fontWeight:900, color:k.color, fontFamily:"'Cairo',sans-serif" }}>
            {k.value}
          </div>
        </div>
      ))}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
export default function ShortOverDeptTable({ dept, rows = [], searchItem = '' }) {
  const [collapsed, setCollapsed] = useState(false);

  // Filter by search
  const filtered = useMemo(() => {
    const q = searchItem.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r =>
      r.name?.toLowerCase().includes(q) || (r.id||'').toLowerCase().includes(q)
    );
  }, [rows, searchItem]);

  // Totals
  const totals = useMemo(() => ({
    openVal:            filtered.reduce((s,r) => s + sn(r.openVal),            0),
    purchVal:           filtered.reduce((s,r) => s + sn(r.purchVal),           0),
    transInVal:         filtered.reduce((s,r) => s + sn(r.transInVal),         0),
    transOutVal:        filtered.reduce((s,r) => s + sn(r.transOutVal),        0),
    deptTransInVal:     filtered.reduce((s,r) => s + sn(r.deptTransInVal),     0),
    deptTransOutVal:    filtered.reduce((s,r) => s + sn(r.deptTransOutVal),    0),
    availableVal:       filtered.reduce((s,r) => s + sn(r.availableVal),       0),
    theoConsumptionVal: filtered.reduce((s,r) => s + sn(r.theoConsumptionVal), 0),
    wasteVal:           filtered.reduce((s,r) => s + sn(r.wasteVal),           0),
    expectedEndingVal:  filtered.reduce((s,r) => s + sn(r.expectedEndingVal),  0),
    actualEndingVal:    filtered.reduce((s,r) => s + sn(r.actualEndingVal),    0),
    varianceVal:        filtered.reduce((s,r) => s + sn(r.varianceVal),        0),
    openQty:            filtered.reduce((s,r) => s + sn(r.openQty),            0),
    purchQty:           filtered.reduce((s,r) => s + sn(r.purchQty),           0),
    transInQty:         filtered.reduce((s,r) => s + sn(r.transInQty),         0),
    transOutQty:        filtered.reduce((s,r) => s + sn(r.transOutQty),        0),
    deptTransInQty:     filtered.reduce((s,r) => s + sn(r.deptTransInQty),     0),
    deptTransOutQty:    filtered.reduce((s,r) => s + sn(r.deptTransOutQty),    0),
    wasteQty:           filtered.reduce((s,r) => s + sn(r.wasteQty),           0),
  }), [filtered]);

  const deptName  = dept ? dept.name : 'بدون قسم';
  const deptColor = dept ? 'var(--accent)' : 'var(--text3)';
  const shortCount = filtered.filter(r=>r.status==='قصور').length;
  const overCount  = filtered.filter(r=>r.status==='زيادة').length;

  return (
    <div style={{ marginBottom:28, borderRadius:14, overflow:'hidden',
      border:'1px solid var(--border)',
      boxShadow:'0 2px 12px rgba(0,0,0,0.08)' }}>

      {/* ── Header ────────────────────────────────────────────── */}
      <div
        onClick={() => setCollapsed(c => !c)}
        style={{ display:'flex', alignItems:'center', justifyContent:'space-between',
          padding:'14px 20px', cursor:'pointer', userSelect:'none',
          background: dept ? 'var(--surface2)' : 'var(--surface3)',
          borderBottom: collapsed ? 'none' : '1px solid var(--border)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <span style={{ fontSize:20 }}>{dept ? '🏪' : '📦'}</span>
          <div>
            <div style={{ fontSize:15, fontWeight:900, color:deptColor }}>{deptName}</div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {filtered.length} صنف
              {shortCount > 0 && (
                <span style={{ marginRight:8, color:'var(--red)', fontWeight:700 }}>
                  🔴 {shortCount} قصور
                </span>
              )}
              {overCount > 0 && (
                <span style={{ marginRight:8, color:'var(--green)', fontWeight:700 }}>
                  🟢 {overCount} زيادة
                </span>
              )}
            </div>
          </div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:16 }}>
          {/* variance summary chip */}
          {Math.abs(totals.varianceVal) > 0.01 && (
            <span style={{ padding:'4px 12px', borderRadius:8, fontSize:13, fontWeight:800,
              fontFamily:"'Cairo',sans-serif",
              background: totals.varianceVal < 0 ? 'rgba(220,38,38,0.1)' : 'rgba(22,163,74,0.1)',
              color: totals.varianceVal < 0 ? 'var(--red)' : 'var(--green)' }}>
              {totals.varianceVal > 0 ? '+' : ''}{fmtC(totals.varianceVal)}
            </span>
          )}
          <span style={{ fontSize:18, color:'var(--text3)',
            transform: collapsed ? 'rotate(-90deg)' : 'rotate(0)',
            transition:'transform 0.2s' }}>▼</span>
        </div>
      </div>

      {!collapsed && (
        <div style={{ background:'var(--surface)' }}>
          {/* ── KPI row ─────────────────────────────────────────── */}
          <div style={{ padding:'16px 20px 0' }}>
            <DeptKPIRow rows={filtered} />
          </div>

          {/* ── Table ───────────────────────────────────────────── */}
          <div style={{ overflowX:'auto' }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12, minWidth:1100 }}>
              <thead>
                <tr style={{ background:'var(--surface2)' }}>
                  {/* الصنف */}
                  <th style={thS('140px', 'var(--text)')}>الصنف</th>
                  {/* أول المدة */}
                  <th style={thS('70px')}>أول المدة</th>
                  {/* الوارد */}
                  <th style={thS('70px')}>الوارد</th>
                  {/* تحويلات الفروع — header group */}
                  <th colSpan={2} style={thS(null, 'var(--blue)', true)}>تحويلات الفروع</th>
                  {/* تحويلات الأقسام — header group */}
                  <th colSpan={2} style={thS(null, 'var(--accent)', true)}>تحويلات الأقسام</th>
                  {/* المتاح */}
                  <th style={thS('75px', 'var(--text2)')}>المتاح</th>
                  {/* الاستهلاك */}
                  <th style={thS('80px')}>الاستهلاك النظري</th>
                  {/* الهدر */}
                  <th style={thS('65px')}>الهدر</th>
                  {/* الرصيد المتوقع */}
                  <th style={thS('80px')}>الرصيد المتوقع</th>
                  {/* رصيد آخر المدة */}
                  <th style={thS('80px')}>آخر المدة</th>
                  {/* الانحراف */}
                  <th style={thS('80px', 'var(--text2)')}>الانحراف</th>
                  {/* الحالة */}
                  <th style={thS('80px')}>الحالة</th>
                </tr>
                {/* sub-headers for grouped columns */}
                <tr style={{ background:'var(--surface3)', fontSize:10 }}>
                  <th colSpan={3} />
                  <th style={subThS('var(--blue)')}>↓ وارد</th>
                  <th style={subThS('var(--blue)')}>↑ صادر</th>
                  <th style={subThS('var(--accent)')}>↓ وارد</th>
                  <th style={subThS('var(--accent)')}>↑ صادر</th>
                  <th colSpan={7} />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={14} style={{ textAlign:'center', padding:32,
                      color:'var(--text3)', fontSize:13 }}>
                      {searchItem ? 'لا توجد نتائج مطابقة للبحث' : 'لا توجد أصناف في هذا القسم للفترة المحددة'}
                    </td>
                  </tr>
                ) : filtered.map((r, idx) => {
                  const varPct = Math.max(sn(r.theoConsumptionVal), sn(r.availableVal)) > 0
                    ? (Math.abs(sn(r.varianceVal)) / Math.max(sn(r.theoConsumptionVal), sn(r.availableVal)) * 100).toFixed(1) + '%'
                    : '—';

                  return (
                    <tr key={r.id} style={{
                      background: r.status==='قصور' ? 'rgba(220,38,38,0.025)'
                        : r.status==='زيادة' ? 'rgba(22,163,74,0.025)'
                        : idx%2===0 ? 'transparent' : 'var(--surface2)',
                    }}>
                      {/* اسم الصنف */}
                      <td style={{ padding:'8px 10px', fontWeight:700, fontSize:13,
                        maxWidth:140, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                        {r.name}
                        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:400 }}>{r.uom}</div>
                      </td>

                      {/* أول المدة */}
                      <td style={tdS()}>{fmt(r.openQty, 2)}</td>

                      {/* الوارد */}
                      <td style={tdS('var(--text2)')}>{fmt(r.purchQty, 2)}</td>

                      {/* تحويلات فروع — واردة */}
                      <td style={tdS()}>
                        <Qty v={r.transInQty} pos='var(--blue)' />
                      </td>
                      {/* تحويلات فروع — صادرة */}
                      <td style={tdS()}>
                        {r.transOutQty > 0 && (
                          <span style={{ color:'var(--blue)', fontFamily:"'Cairo',sans-serif",
                            fontWeight:700 }}>
                            -{fmt(r.transOutQty, 2)}
                          </span>
                        )}
                        {(!r.transOutQty || r.transOutQty < 0.001) && (
                          <span style={{ color:'var(--text3)' }}>—</span>
                        )}
                      </td>

                      {/* تحويلات أقسام — واردة */}
                      <td style={tdS()}>
                        <Qty v={r.deptTransInQty} pos='var(--accent)' />
                      </td>
                      {/* تحويلات أقسام — صادرة */}
                      <td style={tdS()}>
                        {r.deptTransOutQty > 0 && (
                          <span style={{ color:'var(--accent)', fontFamily:"'Cairo',sans-serif",
                            fontWeight:700 }}>
                            -{fmt(r.deptTransOutQty, 2)}
                          </span>
                        )}
                        {(!r.deptTransOutQty || r.deptTransOutQty < 0.001) && (
                          <span style={{ color:'var(--text3)' }}>—</span>
                        )}
                      </td>

                      {/* المتاح الصافي */}
                      <td style={{ ...tdS('var(--text)'), fontWeight:800 }}>
                        {fmt(r.available, 2)}
                      </td>

                      {/* الاستهلاك النظري */}
                      <td style={tdS('var(--text2)')}>{fmt(r.theoConsumption, 3)}</td>

                      {/* الهدر */}
                      <td style={tdS(r.wasteQty > 0 ? 'var(--orange)' : undefined)}>
                        {r.wasteQty > 0 ? fmt(r.wasteQty, 2) : '—'}
                      </td>

                      {/* الرصيد المتوقع */}
                      <td style={tdS('var(--text2)')}>{fmt(r.expectedEnding, 3)}</td>

                      {/* رصيد آخر المدة */}
                      <td style={tdS()}>{fmt(r.actualEnding, 2)}</td>

                      {/* الانحراف */}
                      <td style={{ padding:'8px 10px', textAlign:'right', fontFamily:"'Cairo',sans-serif",
                        fontWeight:800,
                        color: r.varianceVal < 0 ? 'var(--red)' : r.varianceVal > 0 ? 'var(--green)' : 'var(--text3)' }}>
                        <div>{r.varianceVal > 0 ? '+' : ''}{fmtC(r.varianceVal)}</div>
                        <div style={{ fontSize:10, fontWeight:400, color:'var(--text3)' }}>{varPct}</div>
                      </td>

                      {/* الحالة */}
                      <td style={{ padding:'8px 10px', textAlign:'center' }}>
                        <StatusChip status={r.status} />
                      </td>
                    </tr>
                  );
                })}

                {/* Totals row */}
                {filtered.length > 0 && (
                  <tr style={{ background:'var(--surface2)', fontWeight:800,
                    borderTop:'2px solid var(--border)' }}>
                    <td style={{ padding:'8px 10px', fontSize:12, fontWeight:900 }}>
                      الإجماليات ({filtered.length})
                    </td>
                    <td style={tdTotS()}>{fmtC(totals.openVal)}</td>
                    <td style={tdTotS()}>{fmtC(totals.purchVal)}</td>
                    <td style={tdTotS('var(--blue)')}>{fmtC(totals.transInVal)}</td>
                    <td style={tdTotS('var(--blue)')}>{fmtC(totals.transOutVal)}</td>
                    <td style={tdTotS('var(--accent)')}>{fmtC(totals.deptTransInVal)}</td>
                    <td style={tdTotS('var(--accent)')}>{fmtC(totals.deptTransOutVal)}</td>
                    <td style={tdTotS('var(--text)', true)}>{fmtC(totals.availableVal)}</td>
                    <td style={tdTotS()}>{fmtC(totals.theoConsumptionVal)}</td>
                    <td style={tdTotS('var(--orange)')}>{fmtC(totals.wasteVal)}</td>
                    <td style={tdTotS()}>{fmtC(totals.expectedEndingVal)}</td>
                    <td style={tdTotS()}>{fmtC(totals.actualEndingVal)}</td>
                    <td style={tdTotS(totals.varianceVal<0?'var(--red)':'var(--green)', true)}>
                      {totals.varianceVal>0?'+':''}{fmtC(totals.varianceVal)}
                    </td>
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ── style helpers ──────────────────────────────────────────────
const thS = (w, color, center) => ({
  padding:'8px 10px', textAlign: center ? 'center' : 'right',
  fontWeight:800, fontSize:11, color: color || 'var(--text3)',
  borderBottom:'2px solid var(--border)', borderLeft:'1px solid var(--border)',
  whiteSpace:'nowrap', width: w || undefined,
});
const subThS = (color) => ({
  padding:'4px 8px', textAlign:'center', fontWeight:700, fontSize:10,
  color, borderBottom:'1px solid var(--border)', borderLeft:'1px solid var(--border)',
});
const tdS = (color) => ({
  padding:'8px 10px', textAlign:'right',
  fontFamily:"'Cairo',sans-serif", fontSize:12,
  borderLeft:'1px solid var(--border)',
  color: color || 'var(--text)',
});
const tdTotS = (color, bold) => ({
  padding:'8px 10px', textAlign:'right',
  fontFamily:"'Cairo',sans-serif", fontSize:12,
  color: color || 'var(--text2)',
  fontWeight: bold ? 900 : 700,
  borderLeft:'1px solid var(--border)',
});
