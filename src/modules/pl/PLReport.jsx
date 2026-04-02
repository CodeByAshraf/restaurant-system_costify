// src/modules/pl/PLReport.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PLReport — تقرير الأرباح والخسائر التفصيلي
//  يعرض: Revenue → COGS → Gross Profit → Expenses → Net Profit
//  مع طباعة PDF وإمكانية inclusion/exclusion لكل بند
// ══════════════════════════════════════════════════════════════════════════

import { formatMonthAr } from './plEngine';

const fmtC  = n => (isFinite(+n)?+n:0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
const fmtP  = n => `${(isFinite(+n)?+n:0).toFixed(1)}%`;
const pos   = n => n >= 0;
const pctOf = (val, total) => total > 0 ? `${((val/total)*100).toFixed(1)}%` : '—';

// ── Section wrapper ───────────────────────────────────────────────────────
function Section({ title, badge, color = 'var(--accent)', children, total, totalLabel, totalColor }) {
  return (
    <div style={{ marginBottom:20 }}>
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'10px 16px', background:'var(--surface2)',
        borderRight:`4px solid ${color}`, borderRadius:'0 8px 8px 0',
        marginBottom:8,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:14, fontWeight:900, color:'var(--text)' }}>{title}</span>
          {badge && (
            <span style={{ padding:'2px 8px', borderRadius:10, fontSize:10, fontWeight:800, background:`${color}20`, color }}>{badge}</span>
          )}
        </div>
        {total !== undefined && (
          <span style={{
            fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900,
            color: totalColor || (pos(total) ? 'var(--green)' : 'var(--red)'),
          }}>
            {fmtC(total)}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

// ── Line Item ─────────────────────────────────────────────────────────────
function LineItem({ label, amount, sub, icon, dimmed, action, sign = '', pct, status }) {
  const statusColor = status === 'High' ? 'var(--red)' : status === 'Warning' ? 'var(--orange)' : null;
  return (
    <div style={{
      display:'flex', justifyContent:'space-between', alignItems:'center',
      padding:'8px 16px', borderBottom:'1px solid var(--border)',
      opacity: dimmed ? 0.45 : 1, transition:'opacity 0.2s',
    }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, flex:1 }}>
        {icon && <span style={{ fontSize:14 }}>{icon}</span>}
        <div style={{ flex:1 }}>
          <div style={{ fontSize:12, fontWeight:700, color:'var(--text)', display:'flex', alignItems:'center', gap:6 }}>
            {label}
            {status && status !== 'Good' && (
              <span style={{ fontSize:9, fontWeight:800, padding:'1px 5px', borderRadius:6,
                background: statusColor+'20', color: statusColor }}>
                {status === 'High' ? '🔴 مرتفع' : '⚠️ تحذير'}
              </span>
            )}
          </div>
          {sub && <div style={{ fontSize:10, color:'var(--text3)' }}>{sub}</div>}
        </div>
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        {/* عمود % من الإيرادات */}
        {pct !== undefined && (
          <span style={{ fontSize:11, color: statusColor || 'var(--text3)',
            fontFamily:"'Cairo',sans-serif", minWidth:48, textAlign:'left', fontWeight: statusColor ? 700 : 400 }}>
            {pct}
          </span>
        )}
        <span style={{
          fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800,
          color: sign==='+' ? 'var(--green)' : sign==='-' ? 'var(--red)' : 'var(--text)',
        }}>
          {sign}{fmtC(amount)}
        </span>
        {action}
      </div>
    </div>
  );
}

// ── Subtotal row ──────────────────────────────────────────────────────────
function SubtotalRow({ label, amount, color, borderTop = true }) {
  return (
    <div style={{
      display:'flex', justifyContent:'space-between', alignItems:'center',
      padding:'10px 16px',
      borderTop: borderTop ? '2px solid var(--border)' : 'none',
      background:'var(--surface2)',
    }}>
      <span style={{ fontSize:13, fontWeight:800, color:'var(--text2)' }}>{label}</span>
      <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:15, fontWeight:900, color: color || (amount>=0?'var(--green)':'var(--red)') }}>
        {fmtC(amount)}
      </span>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
export default function PLReport({ plReport, comparison, monthKey, compareMonth, branchId, branches, toggleExpenseCategory, onPDF }) {

  if (!plReport) return null;
  const { revenue, cogs, grossProfit, expenses, netProfit, netMargin, summary } = plReport;

  const branchName = branchId === 'ALL'
    ? 'جميع الفروع'
    : branches?.find(b => b.id === branchId)?.name || branchId;

  // ── Toggle button ──────────────────────────────────────────────────────
  const ToggleBtn = ({ category, included }) => (
    <button
      onClick={() => toggleExpenseCategory(category)}
      title={included ? 'استبعاد من P&L' : 'إدراج في P&L'}
      style={{
        padding:'2px 8px', borderRadius:6, fontSize:10, fontWeight:700, cursor:'pointer',
        border:`1px solid ${included ? 'var(--green)' : 'var(--border)'}`,
        background: included ? 'rgba(31,212,160,0.1)' : 'var(--surface3)',
        color: included ? 'var(--green)' : 'var(--text3)',
        fontFamily:"'Cairo',sans-serif",
      }}
    >
      {included ? '✓ مدرج' : '+ إدراج'}
    </button>
  );

  // ── Comparison badge ───────────────────────────────────────────────────
  const CompBadge = ({ value, reversed = false }) => {
    if (!comparison || value === undefined) return null;
    const up = value >= 0;
    const good = reversed ? !up : up;
    return (
      <span style={{
        fontSize:10, fontWeight:700, padding:'1px 6px', borderRadius:8,
        background: good ? 'rgba(31,212,160,0.12)' : 'rgba(240,82,82,0.12)',
        color: good ? 'var(--green)' : 'var(--red)',
        marginRight:8,
      }}>
        {up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
      </span>
    );
  };

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif", maxWidth:820, margin:'0 auto' }}>

      {/* ── Report Header ─────────────────────────────────────────────── */}
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'flex-start',
        marginBottom:20, padding:'16px 20px',
        background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12,
      }}>
        <div>
          <div style={{ fontSize:18, fontWeight:900, color:'var(--text)', marginBottom:4 }}>
            📊 قائمة الأرباح والخسائر
          </div>
          <div style={{ fontSize:12, color:'var(--text3)' }}>
            {formatMonthAr(monthKey)} &nbsp;·&nbsp; {branchName}
            {compareMonth && (
              <span style={{ marginRight:8, color:'var(--blue)' }}>
                مقارنة بـ {formatMonthAr(compareMonth)}
              </span>
            )}
          </div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          {/* Net Profit badge */}
          <div style={{
            padding:'8px 16px', borderRadius:10,
            background: netProfit >= 0 ? 'rgba(31,212,160,0.1)' : 'rgba(240,82,82,0.1)',
            border: `1px solid ${netProfit >= 0 ? 'rgba(31,212,160,0.3)' : 'rgba(240,82,82,0.3)'}`,
          }}>
            <div style={{ fontSize:10, color:'var(--text3)', marginBottom:2 }}>صافي الربح</div>
            <div style={{
              fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900,
              color: netProfit >= 0 ? 'var(--green)' : 'var(--red)',
            }}>
              {fmtC(netProfit)}
            </div>
          </div>
          {onPDF && (
            <button onClick={onPDF} style={{
              padding:'8px 16px', borderRadius:9, border:'none', cursor:'pointer',
              background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff',
              fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:12,
              display:'flex', alignItems:'center', gap:6,
            }}>
              🖨️ PDF
            </button>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          1. REVENUE
      ═══════════════════════════════════════════════════════════════ */}
      <Section title="الإيرادات" color="#16a34a" badge="Revenue"
        total={revenue.total} totalColor="var(--green)">
        <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
          {revenue.breakdown.map(b => (
            <LineItem key={b.method} icon={b.icon} label={b.label}
              amount={b.amount} sign="+"
              pct={pctOf(b.amount, revenue.total)} />
          ))}
          {revenue.breakdown.length === 0 && (
            <div style={{ padding:'16px', textAlign:'center', color:'var(--text3)', fontSize:12 }}>
              لا توجد إيرادات في هذه الفترة
            </div>
          )}
          <SubtotalRow label="إجمالي الإيرادات" amount={revenue.total} color="var(--green)" />
        </div>
      </Section>

      {/* ═══════════════════════════════════════════════════════════════
          2. COGS
      ═══════════════════════════════════════════════════════════════ */}
      <Section title="تكلفة البضاعة المباعة" color="#f59e0b" badge="COGS"
        total={-cogs.cogs} totalColor="var(--orange)">
        <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
          <LineItem icon="📦" label="رصيد أول المدة"
            amount={cogs.openingBalance} sign="+"
            pct={pctOf(cogs.openingBalance, revenue.total)} />
          <LineItem icon="🛒" label="المشتريات خلال الفترة"
            amount={cogs.purchasesTotal} sign="+"
            pct={pctOf(cogs.purchasesTotal, revenue.total)} />
          <LineItem icon="📦" label="رصيد آخر المدة"
            amount={cogs.closingBalance} sign="-" />
          <SubtotalRow label="تكلفة البضاعة المباعة" amount={cogs.cogs}
            color="var(--orange)" />
        </div>
      </Section>

      {/* ═══════════════════════════════════════════════════════════════
          3. GROSS PROFIT
      ═══════════════════════════════════════════════════════════════ */}
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'14px 20px', marginBottom:20,
        background: grossProfit.isHealthy ? 'rgba(31,212,160,0.08)' : 'rgba(245,158,11,0.08)',
        border:`2px solid ${grossProfit.isHealthy ? 'rgba(31,212,160,0.35)' : 'rgba(245,158,11,0.35)'}`,
        borderRadius:10,
      }}>
        <div>
          <div style={{ fontSize:14, fontWeight:900, color:'var(--text)', marginBottom:2 }}>
            مجمل الربح (Gross Profit)
          </div>
          <div style={{ fontSize:11, color:'var(--text3)' }}>
            = الإيرادات − تكلفة البضاعة المباعة
          </div>
        </div>
        <div style={{ textAlign:'left' }}>
          <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:22, fontWeight:900,
            color: grossProfit.grossProfit >= 0 ? 'var(--green)' : 'var(--red)' }}>
            {fmtC(grossProfit.grossProfit)}
          </div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
            هامش: {fmtP(grossProfit.grossMargin)}
            {comparison && (
              <CompBadge value={comparison.comparison.grossProfit.changePct} />
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          4. EXPENSES (مع toggle)
      ═══════════════════════════════════════════════════════════════ */}
      <Section title="المصروفات التشغيلية" color="#dc2626" badge="Expenses"
        total={-expenses.totalIncluded} totalColor="var(--red)">
        <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
          {expenses.categories.length === 0 && (
            <div style={{ padding:'16px', textAlign:'center', color:'var(--text3)', fontSize:12 }}>
              لا توجد مصروفات في هذه الفترة
            </div>
          )}
          {expenses.categories.map(cat => {
            const secKey = cat.section || cat.category;
            const pct = pctOf(cat.total, revenue.total);
            // تحديد status من threshold
            const pctNum = revenue.total > 0 ? (cat.total/revenue.total)*100 : 0;
            const thr = cat.threshold;
            const status = thr
              ? pctNum >= thr*1.4 ? 'High' : pctNum >= thr ? 'Warning' : 'Good'
              : 'Good';
            return (
              <LineItem
                key={secKey}
                icon={cat.fromPayroll ? '👥' : '📊'}
                label={cat.label || cat.category}
                sub={cat.group}
                amount={cat.total}
                sign="-"
                pct={cat.includeInPL ? pct : undefined}
                status={cat.includeInPL ? status : undefined}
                dimmed={!cat.includeInPL}
                action={
                  <ToggleBtn category={secKey} included={cat.includeInPL} />
                }
              />
            );
          })}
          {expenses.excluded.length > 0 && (
            <div style={{ padding:'8px 16px', fontSize:10, color:'var(--text3)', borderTop:'1px dashed var(--border)' }}>
              * {expenses.excluded.length} فئة مستبعدة من P&L
              &nbsp;(إجمالي: {fmtC(expenses.totalExcluded)})
            </div>
          )}
          <SubtotalRow label="إجمالي المصروفات" amount={expenses.totalIncluded}
            color="var(--red)" />
        </div>
      </Section>

      {/* ═══════════════════════════════════════════════════════════════
          5. NET PROFIT
      ═══════════════════════════════════════════════════════════════ */}
      <div style={{
        padding:'20px 24px',
        background: netProfit >= 0
          ? 'linear-gradient(135deg,rgba(31,212,160,0.12),rgba(31,212,160,0.05))'
          : 'linear-gradient(135deg,rgba(240,82,82,0.12),rgba(240,82,82,0.05))',
        border:`2px solid ${netProfit >= 0 ? 'rgba(31,212,160,0.4)' : 'rgba(240,82,82,0.4)'}`,
        borderRadius:12,
      }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:16, fontWeight:900, color:'var(--text)', marginBottom:4 }}>
              {netProfit >= 0 ? '🟢' : '🔴'} صافي الربح (Net Profit)
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginBottom:8 }}>
              = مجمل الربح − إجمالي المصروفات
            </div>
            <div style={{ display:'flex', gap:16 }}>
              <div style={{ fontSize:11 }}>
                <span style={{ color:'var(--text3)' }}>هامش صافي: </span>
                <span style={{ fontWeight:800, color: netProfit>=0?'var(--green)':'var(--red)' }}>
                  {fmtP(netMargin)}
                </span>
              </div>
              <div style={{ fontSize:11 }}>
                <span style={{ color:'var(--text3)' }}>الوضع: </span>
                <span style={{ fontWeight:800, color: netProfit>=0?'var(--green)':'var(--red)' }}>
                  {netProfit >= 0 ? 'ربح ✓' : 'خسارة ✗'}
                </span>
              </div>
            </div>
          </div>
          <div style={{ textAlign:'left' }}>
            <div style={{
              fontFamily:"'Cairo',sans-serif", fontSize:28, fontWeight:900,
              color: netProfit >= 0 ? 'var(--green)' : 'var(--red)',
            }}>
              {fmtC(netProfit)}
            </div>
            {comparison && (
              <CompBadge value={comparison.comparison.netProfit.changePct} />
            )}
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          6. COMPARISON TABLE (اختياري)
      ═══════════════════════════════════════════════════════════════ */}
      {comparison && (
        <div style={{ marginTop:20 }}>
          <div style={{ fontSize:14, fontWeight:800, color:'var(--text)', marginBottom:10, display:'flex', alignItems:'center', gap:8 }}>
            📊 مقارنة بين الشهرين
          </div>
          <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
              <thead>
                <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                  {['البند', formatMonthAr(monthKey), formatMonthAr(compareMonth), 'التغيير'].map(h => (
                    <th key={h} style={{ padding:'9px 14px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ['الإيرادات',         comparison.comparison.revenue,     false],
                  ['تكلفة البضاعة',     comparison.comparison.cogs,        true],
                  ['مجمل الربح',        comparison.comparison.grossProfit,  false],
                  ['المصروفات',         comparison.comparison.expenses,     true],
                  ['صافي الربح',        comparison.comparison.netProfit,   false],
                ].map(([label, data, reversed]) => {
                  const good = reversed ? data.change <= 0 : data.change >= 0;
                  return (
                    <tr key={label} style={{ borderBottom:'1px solid var(--border)' }}>
                      <td style={{ padding:'9px 14px', fontSize:12, fontWeight:700 }}>{label}</td>
                      <td style={{ padding:'9px 14px', fontFamily:"'Cairo',sans-serif", fontSize:12 }}>{fmtC(data.current)}</td>
                      <td style={{ padding:'9px 14px', fontFamily:"'Cairo',sans-serif", fontSize:12, color:'var(--text3)' }}>{fmtC(data.previous)}</td>
                      <td style={{ padding:'9px 14px' }}>
                        <span style={{
                          padding:'2px 8px', borderRadius:8, fontSize:11, fontWeight:800,
                          background: good ? 'rgba(31,212,160,0.1)' : 'rgba(240,82,82,0.1)',
                          color: good ? 'var(--green)' : 'var(--red)',
                          fontFamily:"'Cairo',sans-serif",
                        }}>
                          {data.change >= 0 ? '+' : ''}{fmtC(data.change)}
                          &nbsp;({data.changePct >= 0 ? '+' : ''}{data.changePct.toFixed(1)}%)
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
