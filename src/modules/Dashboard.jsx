import { fmt, fmtPct, fmtC } from '../utils/helpers';
import { withErrorBoundary } from '../components/ErrorBoundary';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';

// ── أيقونات وألوان طرق الدفع ─────────────────────────────────────
const METHOD_META = {
  'نقدي':               { icon: '💵', color: '#16a34a', bg: 'rgba(22,163,74,0.08)',   label: 'نقدي'            },
  'تحويل بنكي':         { icon: '🏦', color: '#2563eb', bg: 'rgba(37,99,235,0.08)',   label: 'تحويل بنكي'      },
  'محافظ إلكترونية':   { icon: '📱', color: '#7c3aed', bg: 'rgba(124,58,237,0.08)',  label: 'محافظ إلكترونية' },
  'محفظة إلكترونية':   { icon: '📱', color: '#7c3aed', bg: 'rgba(124,58,237,0.08)',  label: 'محافظ إلكترونية' },
};
const DEFAULT_META = { icon: '💰', color: '#64748b', bg: 'rgba(100,116,139,0.08)', label: 'أخرى' };

// ── مكوّن خزنة فرع واحدة ─────────────────────────────────────────
function BranchVaultCard({ branch, vaultData }) {
  if (!vaultData) return null;
  const { balance, totalIn, totalOut, byMethod } = vaultData;

  const bc = v => v >= 0 ? '#16a34a' : '#dc2626';

  // طرق الدفع اللي عندها بيانات فعلية
  const methodEntries = Object.entries(byMethod || {})
    .filter(([, d]) => d.in > 0 || d.out > 0 || d.balance !== 0)
    // دمج المحافظ المكررة (نقدي / بنكي / محافظ)
    .reduce((acc, [method, data]) => {
      const meta  = METHOD_META[method] || DEFAULT_META;
      const key   = meta.label;
      if (!acc[key]) acc[key] = { ...data, meta };
      else {
        acc[key].in      += data.in;
        acc[key].out     += data.out;
        acc[key].balance += data.balance;
      }
      return acc;
    }, {});

  const uniqueMethods = Object.entries(methodEntries);

  return (
    <div style={{
      borderRadius: 14,
      border: `2px solid ${bc(balance)}22`,
      background: 'var(--surface)',
      padding: '20px 22px',
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
    }}>
      {/* Header — اسم الفرع */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--text1)' }}>
          🏪 {branch.name}
        </div>
        <div style={{
          fontSize: 11, fontWeight: 700, color: 'var(--text3)',
          background: 'var(--surface2)', borderRadius: 6, padding: '3px 10px',
        }}>
          ▲ {fmtC(totalIn)} &nbsp;|&nbsp; ▼ {fmtC(totalOut)}
        </div>
      </div>

      {/* الرصيد الإجمالي */}
      <div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
        <div style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 700, marginBottom: 4, letterSpacing: 1 }}>
          إجمالي الرصيد
        </div>
        <div style={{
          fontSize: 36,
          fontWeight: 900,
          color: bc(balance),
          fontFamily: 'Cairo,sans-serif',
          lineHeight: 1.1,
          letterSpacing: -1,
        }}>
          {fmtC(balance)}
        </div>
      </div>

      {/* تفصيل حسب طريقة الدفع */}
      {uniqueMethods.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          {uniqueMethods.map(([label, { in: inAmt, out: outAmt, balance: bal, meta }]) => (
            <div key={label} style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: meta.bg,
              borderRadius: 10,
              padding: '10px 14px',
              border: `1px solid ${meta.color}22`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>{meta.icon}</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: meta.color }}>{label}</div>
                  <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 1 }}>
                    ▲ {fmtC(inAmt)} &nbsp;▼ {fmtC(outAmt)}
                  </div>
                </div>
              </div>
              <div style={{
                fontSize: 22,
                fontWeight: 900,
                color: bc(bal),
                fontFamily: 'Cairo,sans-serif',
                letterSpacing: -0.5,
              }}>
                {fmtC(bal)}
              </div>
            </div>
          ))}
        </div>
      )}

      {uniqueMethods.length === 0 && (
        <div style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12, padding: '4px 0 8px' }}>
          لا توجد حركات مسجّلة
        </div>
      )}
    </div>
  );
}

// ── Dashboard الرئيسي ─────────────────────────────────────────────
function Dashboard({
  calc, items, recipes, branches, branchFilter, setBranchFilter,
  onPrint, purchases = [], sales = [], waste = [], transfers = [],
  balances = {}, cashSales = [], branchVaultBalances = {},
}) {
  const topShorts  = [...calc.reportRows]
    .filter(r => r.status === 'قصور')
    .sort((a, b) => a.varianceVal - b.varianceVal)
    .slice(0, 5);
  const branchName = branchFilter === 'ALL'
    ? 'جميع الفروع'
    : branches.find(b => b.id === branchFilter)?.name;

  // ── إيرادات الشهر الحالي من المبيعات النقدية ─────────────────
  const currentPeriod       = new Date().toISOString().slice(0, 7);
  const currentMonthRevenue = cashSales
    .filter(s =>
      !s.isDeleted &&
      s.date?.slice(0, 7) === currentPeriod &&
      (branchFilter === 'ALL' || s.branchId === branchFilter)
    )
    .reduce((sum, s) => sum + (+s.amount || 0), 0);

  // ── الفروع المراد عرض خزائنها ────────────────────────────────
  const visibleBranches = branchFilter === 'ALL'
    ? branches
    : branches.filter(b => b.id === branchFilter);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">لوحة التحكم الرئيسية</div>
          <div className="page-sub">// مراقبة التكاليف في الوقت الفعلي — {branchName}</div>
        </div>
        <PrintPdfBtn
          title="لوحة التحكم" branch={branchName} onPrint={() => onPrint('dashboard')}
          reportType="dashboard" calc={calc} items={items} recipes={recipes}
          purchases={purchases} sales={sales} waste={waste} transfers={transfers}
          balances={balances} branches={branches} suppliers={[]} branchFilter={branchFilter}
        />
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* ── KPI Cards ──────────────────────────────────────────── */}
      <div className="kpi-grid">
        <div className="kpi-card accent">
          <div className="kpi-label">% تكلفة الطعام</div>
          <div className="kpi-value">{fmtPct(calc.foodCostPct)}</div>
          <div className="kpi-sub">الهدف: أقل من 30%</div>
          <div className="progress-bar">
            <div className="progress-fill" style={{
              width: Math.min(calc.foodCostPct, 100) + '%',
              background: calc.foodCostPct > 35 ? 'var(--red)' : 'var(--accent)',
            }} />
          </div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">إجمالي الربح</div>
          <div className="kpi-value">{fmtC(calc.grossProfit)}</div>
          <div className="kpi-sub">نسبة الربح: {fmtPct(calc.grossProfitPct)}</div>
        </div>
        <div className="kpi-card blue">
          <div className="kpi-label">إجمالي الإيرادات</div>
          <div className="kpi-value">{fmtC(currentMonthRevenue)}</div>
          <div className="kpi-sub">
            {new Date().toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })}
          </div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-label">قيمة الانحراف</div>
          <div className="kpi-value">{fmtC(Math.abs(calc.totalVarianceVal))}</div>
          <div className="kpi-sub">نسبة: {fmtPct(calc.variancePct)}</div>
        </div>
        <div className="kpi-card purple">
          <div className="kpi-label">% الهدر</div>
          <div className="kpi-value">{fmtPct(calc.wasteValPct)}</div>
          <div className="kpi-sub">قيمة: {fmtC(calc.totalWasteCost)}</div>
        </div>
        <div className="kpi-card orange">
          <div className="kpi-label">دوران المخزون</div>
          <div className="kpi-value">{fmt(calc.inventoryTurnover, 1)}x</div>
          <div className="kpi-sub">كلما زاد كان أفضل</div>
        </div>
      </div>

      {/* ── أرصدة الخزائن ──────────────────────────────────────── */}
      {visibleBranches.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{
            fontSize: 15, fontWeight: 800, color: 'var(--text1)',
            marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8,
          }}>
            🏦 أرصدة الخزائن
            <span style={{
              fontSize: 11, fontWeight: 600, color: 'var(--text3)',
              background: 'var(--surface2)', borderRadius: 6, padding: '2px 8px',
            }}>
              {branchName}
            </span>
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(280px, 1fr))`,
            gap: 16,
          }}>
            {visibleBranches.map(branch => (
              <BranchVaultCard
                key={branch.id}
                branch={branch}
                vaultData={branchVaultBalances[branch.id]}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── جداول الأداء والقصور ───────────────────────────────── */}
      <div className="two-col">
        <div className="card">
          <div className="card-title">أداء قائمة الطعام</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الصنف</th><th>التكلفة المعيارية</th>
                  <th>سعر البيع</th><th>% التكلفة</th>
                </tr>
              </thead>
              <tbody>
                {recipes.map(r => {
                  const rc  = calc.recipeCosts[r.id];
                  const pct = rc?.foodCostPct || 0;
                  return (
                    <tr key={r.id}>
                      <td className="td-main">{r.name}</td>
                      <td className="td-mono">{fmtC(rc?.stdCost || 0)}</td>
                      <td className="td-mono">{fmtC(r.sellingPrice)}</td>
                      <td>
                        <span style={{
                          color:      pct > 35 ? 'var(--red)' : pct > 30 ? 'var(--accent)' : 'var(--green)',
                          fontWeight: 800,
                        }}>
                          {fmtPct(pct)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-title">🔴 أعلى حالات القصور</div>
          {topShorts.length === 0
            ? (
              <div style={{ color: 'var(--green)', fontSize: 14, textAlign: 'center', padding: '20px 0' }}>
                ✓ لا يوجد قصور في المخزون
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>الصنف</th><th>كمية القصور</th><th>قيمة القصور</th></tr>
                  </thead>
                  <tbody>
                    {topShorts.map(r => (
                      <tr key={r.id}>
                        <td className="td-main">{r.name}</td>
                        <td className="td-mono variance-neg">{fmt(r.varianceQty)} {r.uom}</td>
                        <td className="td-mono variance-neg">{fmtC(r.varianceVal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      </div>

      {/* ── الملخص المالي ──────────────────────────────────────── */}
      <div className="card">
        <div className="card-title">الملخص المالي</div>
        <div className="report-summary">
          <div className="summary-item">
            <div className="summary-label">إجمالي الإيرادات النقدية</div>
            <div className="summary-value" style={{ color: 'var(--blue)' }}>{fmtC(currentMonthRevenue)}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">تكلفة الطعام</div>
            <div className="summary-value" style={{ color: 'var(--accent)' }}>{fmtC(calc.totalTheoConsumptionVal)}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">تكلفة الهدر</div>
            <div className="summary-value" style={{ color: 'var(--red)' }}>{fmtC(calc.totalWasteCost)}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">إجمالي المشتريات</div>
            <div className="summary-value" style={{ color: 'var(--purple)' }}>{fmtC(calc.totalPurchaseCost)}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">إجمالي الربح</div>
            <div className="summary-value" style={{ color: 'var(--green)' }}>{fmtC(calc.grossProfit)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const DashboardSafe = withErrorBoundary(Dashboard, 'Dashboard');
export default DashboardSafe;
