import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { useModal } from '../components/GlobalModal';
import { fmt, fmtPct, fmtC , getBalanceRows } from '../utils/helpers';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';
import { withErrorBoundary }  from '../components/ErrorBoundary';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useShallow }         from 'zustand/react/shallow';
import CatBadge from '../components/CatBadge';
import useCalcEngine     from '../hooks/useCalcEngine';
import ShortOverDeptTable from './shortover/ShortOverDeptTable';

const ShortOverViewer = lazy(() => import('./shortover/ShortOverViewer'));

// ── helpers ──
const firstOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
};
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

function ShortOverReport({ addLog, currentUser,
  calc: globalCalc,
  costingMethod, setCostingMethod,
  branches, branchFilter, setBranchFilter,
  balances, setBalances,
  items,
  purchases = [], sales = [], waste = [], transfers = [], deptTransfers = [],
  inbound = [], recipes = [],
  onPrint, onBack,
}) {
  const [activeTab,    setActiveTab]   = useState('report');
  const [activeDept,   setActiveDept]  = useState('ALL'); // فلتر القسم في التقرير

  // أقسام الاستهلاك من store
  const { departments } = useWarehouseStore(
    useShallow(s => ({ departments: s.departments || [] }))
  ); // 'report' | 'log' | 'formulas'
  const [searchItem,   setSearchItem]  = useState('');
  const [startDate,    setStartDate]   = useState(firstOfMonth);
  const [endDate,      setEndDate]     = useState(todayStr);
  const [showConfirm,  setShowConfirm] = useState(false);
  const [viewSnap,      setViewSnap]     = useState(null); // الـ snapshot المعروض
  const [validation,   setValidation]  = useState(null); // نتيجة الـ validation

  // ESC handler
  const handleEsc = useCallback((e) => {
    if (e.key === "Escape") {
      if (showConfirm) { setShowConfirm(false); return; }
      if (searchItem)  { setSearchItem(""); return; }
      if (onBack)      { onBack(); }
    }
  }, [searchItem, onBack, showConfirm]);
  const modal = useModal();
  useEffect(() => {
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [handleEsc]);

  // ── Filter transactions by date range ──
  // التقرير يتأثر فقط بالعمليات المرحَّلة
  const filteredPurchases  = useMemo(() =>
    purchases.filter(p => {
      const st = p?.status;
      const inDate = (!startDate || p.date >= startDate) && (!endDate || p.date <= endDate);
      if (!inDate) return false;
      // مشتريات مباشرة من الموردين (بدون fromOutbound) = تدخل دائماً
      if (p.fromOutbound === undefined && !st) return true;
      // استلامات الفروع (fromOutbound موجود) = تدخل لما تكون temp أو final
      if (p.fromOutbound !== undefined) {
        return st === 'final_posted' || st === 'temp_posted' || p.transferred === true;
      }
      // مشتريات بـ status صريح
      return st === 'final_posted' || st === 'temp_posted' || p.transferred === true;
    }), [purchases, startDate, endDate]);

  const filteredSales      = useMemo(() =>
    sales.filter(s =>
      s.posted === true &&
      (!startDate || s.date >= startDate) && (!endDate || s.date <= endDate)
    ), [sales, startDate, endDate]);

  const filteredWaste      = useMemo(() =>
    waste.filter(w => {
      // دعم النظام الجديد (status) والقديم (transferred)
      const st = w?.status;
      const isPosted = st
        ? (st === 'temp_posted' || st === 'final_posted')
        : !!w?.transferred;
      return isPosted &&
        (!startDate || w.date >= startDate) && (!endDate || w.date <= endDate);
    }), [waste, startDate, endDate]);

  const filteredTransfers  = useMemo(() =>
    transfers.filter(t => {
      // فقط التحويلات المرحّلة (مؤقت أو نهائي) تدخل الحساب
      const st = t?.status;
      const isPosted = st
        ? (st === 'temp_posted' || st === 'final_posted')
        : !!(t?.confirmed || t?.transferred);
      return isPosted &&
        (!startDate || t.date >= startDate) && (!endDate || t.date <= endDate);
    }), [transfers, startDate, endDate]);

  // ── Local calc scoped to date range ──
  // فلتر تحويلات الأقسام بنفس الفترة
  const filteredDeptTransfers = useMemo(() =>
    (deptTransfers || []).filter(t => {
      if (!t?.date) return true;
      return (!startDate || t.date >= startDate) && (!endDate || t.date <= endDate);
    }),
    [deptTransfers, startDate, endDate]
  );

  const calc = useCalcEngine(
    items, recipes,
    filteredPurchases, filteredSales, filteredWaste, filteredTransfers,
    balances, costingMethod, branchFilter, filteredDeptTransfers
  );

  // ── فلترة الصفوف بالبحث ──
  const filteredRows = useMemo(() =>
    calc.reportRows.filter(r =>
      !searchItem || r.name.includes(searchItem) || (r.id || "").includes(searchItem)
    ),
    [calc.reportRows, searchItem]
  );

  const totals = useMemo(() => ({
    openVal:            filteredRows.reduce((s,r) => s + r.openVal,            0),
    purchVal:           filteredRows.reduce((s,r) => s + r.purchVal,           0),
    transInVal:         filteredRows.reduce((s,r) => s + r.transInVal,         0),
    transOutVal:        filteredRows.reduce((s,r) => s + r.transOutVal,        0),
    availableVal:       filteredRows.reduce((s,r) => s + r.availableVal,       0),
    theoConsumptionVal: filteredRows.reduce((s,r) => s + r.theoConsumptionVal, 0),
    wasteVal:           filteredRows.reduce((s,r) => s + r.wasteVal,           0),
    expectedEndingVal:  filteredRows.reduce((s,r) => s + r.expectedEndingVal,  0),
    actualEndingVal:    filteredRows.reduce((s,r) => s + r.actualEndingVal,    0),
    varianceVal:        filteredRows.reduce((s,r) => s + r.varianceVal,        0),
  }), [filteredRows]);

  const shortItems = filteredRows.filter(r => r.status === "قصور");
  const overItems  = filteredRows.filter(r => r.status === "زيادة");
  const branchName = branchFilter === "ALL" ? "جميع الفروع" : branches.find(b => b.id === branchFilter)?.name;

  // ── تجميع الصفوف حسب القسم — Dynamic per-dept ──────────────
  const rowsByDept = useMemo(() => {
    const deptMap = {};
    (departments || []).forEach(d => { deptMap[d.id] = { dept: d, rows: [] }; });
    filteredRows.forEach(r => {
      const key = r.consumptionDeptId || '__none__';
      if (!deptMap[key]) {
        deptMap[key] = {
          dept: key === '__none__' ? null : { id: key, name: key },
          rows: [],
        };
      }
      deptMap[key].rows.push(r);
    });
    return Object.values(deptMap)
      .filter(g => g.rows.length > 0)
      .sort((a, b) => (!a.dept && b.dept) ? 1 : (a.dept && !b.dept) ? -1 : 0);
  }, [filteredRows, departments]);

  // ── helpers للـ validation ─────────────────────────────────────────
  const lastDayOf = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  };

  const validatePeriod = () => {
    const errs  = [];
    const warns = [];

    // 1. تحقق من الشهر الكامل
    if (!startDate || !endDate) {
      errs.push({ icon:'📅', label:'نطاق التاريخ ناقص', msg:'حدد تاريخ البداية والنهاية' });
    } else {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const [ey, em, ed] = endDate.split('-').map(Number);
      const expectedLast = lastDayOf(`${ey}-${String(em).padStart(2,'0')}`);
      if (sd !== 1) {
        errs.push({ icon:'📅', label:'تاريخ البداية خاطئ',
          msg:`يجب أن يبدأ من أول الشهر (${ey}-${String(em).padStart(2,'0')}-01)` });
      }
      if (ed !== expectedLast) {
        errs.push({ icon:'📅', label:'تاريخ النهاية خاطئ',
          msg:`يجب أن ينتهي في آخر يوم من الشهر (${ey}-${String(em).padStart(2,'0')}-${expectedLast})` });
      }
      if (sy !== ey || sm !== em) {
        errs.push({ icon:'📅', label:'فترة تمتد على أكثر من شهر',
          msg:'الفترة يجب أن تكون شهراً كاملاً واحداً فقط' });
      }
    }

    // 2. مبيعات — يجب final_posted
    const unfinishedSales = sales.filter(s => {
      if (!s.date || s.date < startDate || s.date > endDate) return false;
      if (branchFilter !== 'ALL' && s.branchId !== branchFilter) return false;
      const st = s.status;
      if (st === 'final_posted') return false;
      if (st === 'temp_posted' || (s.posted && !st)) return true; // مؤقت
      return false;
    });
    if (unfinishedSales.length > 0)
      errs.push({ icon:'📊', label:'مبيعات بترحيل مؤقت',
        msg:`${unfinishedSales.length} سجل مبيعات بحالة مؤقتة — يجب الترحيل النهائي أولاً` });

    // 3. هدر — يجب final_posted
    const unfinishedWaste = waste.filter(w => {
      if (!w.date || w.date < startDate || w.date > endDate) return false;
      if (branchFilter !== 'ALL' && w.branchId !== branchFilter) return false;
      const st = w.status || (w.transferred ? 'final_posted' : 'draft');
      return st === 'draft' || st === 'temp_posted';
    });
    if (unfinishedWaste.length > 0)
      errs.push({ icon:'🗑️', label:'هدر غير مرحّل نهائياً',
        msg:`${unfinishedWaste.length} بند هدر لم يُرحَّل نهائياً` });

    // 4. تحويلات — يجب final_posted
    const unfinishedTransfers = transfers.filter(t => {
      if (!t.date || t.date < startDate || t.date > endDate) return false;
      const brOk = branchFilter === 'ALL' || t.fromBranch === branchFilter || t.toBranch === branchFilter;
      if (!brOk) return false;
      const st = t.status;
      const posted = st ? (st === 'final_posted') : !!(t.confirmed || t.transferred);
      return !posted;
    });
    if (unfinishedTransfers.length > 0)
      errs.push({ icon:'↔️', label:'تحويلات غير مرحّلة نهائياً',
        msg:`${unfinishedTransfers.length} تحويل لم يُرحَّل نهائياً` });

    // 5. استلامات بدون تكلفة (تحذير)
    const zeroCostInbound = inbound.filter(p => {
      if (!p.date || p.date < startDate || p.date > endDate) return false;
      if (branchFilter !== 'ALL' && p.branchId !== branchFilter) return false;
      return !(+p.unitCost > 0) && !(+p.cost > 0);
    });
    if (zeroCostInbound.length > 0)
      warns.push({ icon:'🛒', label:'استلامات بدون تكلفة',
        msg:`${zeroCostInbound.length} استلام تكلفته صفر — سيؤثر على دقة التقرير` });

    return {
      valid:    errs.length === 0,
      errors:   errs,
      warnings: warns,
      blockers: [...errs, ...warns],
    };
  };

  // ── ترحيل الفترة (بعد الـ validation) ──────────────────────
  const handleCarryForward = () => {
    const now      = new Date().toISOString();
    const [ey, em] = endDate.split('-').map(Number);
    // الفترة الجديدة = الشهر التالي
    const newPeriod  = em === 12 ? `${ey+1}-01` : `${ey}-${String(em+1).padStart(2,'0')}`;
    const newFrom    = `${newPeriod}-01`;
    const newLastDay = new Date(+newPeriod.split('-')[0], +newPeriod.split('-')[1], 0).getDate();
    const newTo      = `${newPeriod}-${String(newLastDay).padStart(2,'0')}`;

    // ── Snapshot كامل يُحفظ في السجل ─────────────────────────────
    const snapshot = {
      id:         `SHORTOVER-${branchFilter}-${startDate}-${Date.now()}`,
      branchId:   branchFilter,
      branchName: branchFilter === 'ALL'
        ? 'جميع الفروع'
        : branches.find(b => b.id === branchFilter)?.name || branchFilter,
      periodFrom:  startDate,
      periodTo:    endDate,
      periodLabel: periodLabel,
      closedAt:    now,
      closedBy:    currentUser,
      shortCount:  calc.reportRows.filter(r => r.status === 'قصور').length,
      overCount:   calc.reportRows.filter(r => r.status === 'زيادة').length,
      shortVal:    calc.reportRows.filter(r => r.status === 'قصور').reduce((s,r) => s + Math.abs(r.varianceVal), 0),
      overVal:     calc.reportRows.filter(r => r.status === 'زيادة').reduce((s,r) => s + r.varianceVal, 0),
      // التقرير الكامل للعرض/الطباعة لاحقاً
      reportRows:  calc.reportRows.map(r => ({
        id: r.id, name: r.name, category: r.category,
        openQty: r.openQty, purchQty: r.purchQty,
        transInQty: r.transInQty, transOutQty: r.transOutQty,
        theoConsumption: r.theoConsumption, wasteQty: r.wasteQty,
        expectedEnding: r.expectedEnding,
        actualEnding:   r.actualEnding,   // رصيد آخر المدة الحقيقي
        varianceQty: r.varianceQty, varianceVal: r.varianceVal,
        unitCost: r.unitCost, status: r.status,
      })),
    };

    // ── تحديث الأرصدة — آخر المدة السابقة → أول المدة الجديدة ───
    const branchesToUpdate = branchFilter === 'ALL'
      ? Object.keys(balances)
      : [branchFilter];

    const mergedBalances = { ...balances };

    branchesToUpdate.forEach(brId => {
      const existing  = balances[brId] || {};
      const existRows = Array.isArray(existing) ? existing : (existing?.rows || []);
      const hist      = Array.isArray(existing) ? [] : [...(existing?.history || [])];
      const oldPeriod = Array.isArray(existing) ? null : (existing?.currentPeriod || null);

      // رصيد أول المدة الجديدة = actualEnding من calc engine
      const newRows = items.map(item => {
        const calcRow  = calc.reportRows.find(r => r.id === item.id);
        const openQty  = calcRow ? (calcRow.actualEnding || 0) : 0;
        const openVal  = openQty * (item.cost || 0);
        return {
          itemId:     item.id,
          openQty,
          openValue:  openVal,
          closeQty:   '',   // تصفير → لا شورت/أوفر في الفترة الجديدة
          closeValue: 0,
        };
      });

      // history entry للفترة المنتهية
      if (oldPeriod) {
        hist.push({
          period: oldPeriod, periodLabel, closedAt: now,
          closedBy: currentUser, rows: existRows, isAudit: false,
          snapshotRef: snapshot.id,
        });
      }

      mergedBalances[brId] = {
        currentPeriod: newPeriod,
        status:        'open',
        rows:          newRows,
        history:       hist,
        closedPeriods: [...(existing?.closedPeriods || []), snapshot],
      };
    });

    // ── حفظ الـ snapshot في سجل مستقل (مستوى الـ balances) ───────
    // يضمن ظهور الـ snapshot حتى لو مفيش فروع في balances
    const existingLog = Array.isArray(balances?._shortoverLog)
      ? balances._shortoverLog : [];
    mergedBalances._shortoverLog = [...existingLog, snapshot];

    // ── Commit ────────────────────────────────────────────────────
    setBalances(mergedBalances);
    setStartDate(newFrom);   // فتح الفترة الجديدة تلقائياً
    setEndDate(newTo);
    setValidation(null);
    setShowConfirm(false);
    addLog?.({ userName: currentUser, action: 'finance', module: 'shortover',
      recordId: snapshot.id,
      description: `ترحيل الشورت والأوفر: ${periodLabel} — قصور: ${snapshot.shortVal.toFixed(2)} — زيادة: ${snapshot.overVal.toFixed(2)}` });
    setActiveTab('log');   // انتقل للسجل بعد الترحيل
  }
  // ── Format date for display ──
  const fmtDate = (d) => {
    if (!d) return "—";
    const [y,m,day] = d.split("-");
    const months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    return `${parseInt(day)} ${months[parseInt(m)-1]} ${y}`;
  };

  const periodLabel = startDate && endDate
    ? `${fmtDate(startDate)} ← ${fmtDate(endDate)}`
    : startDate ? `من ${fmtDate(startDate)}` : endDate ? `حتى ${fmtDate(endDate)}` : "كل الفترات";

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">تقرير القصور والزيادة</div>
          <div className="page-sub">
            تحليل الانحرافات ومطابقة المخزون — {branchName}
            {periodLabel && (
              <span style={{ marginRight:10, fontSize:11, color:'var(--accent)', fontFamily:'Cairo,sans-serif',
                background:'rgba(212,130,10,0.08)', padding:'2px 8px', borderRadius:6,
                border:'1px solid rgba(212,130,10,0.2)' }}>
                📅 {periodLabel}
              </span>
            )}
            <span style={{ marginRight: 10, fontSize: 10, color: "var(--text3)", fontFamily: "'Cairo',sans-serif" }}>
              [ ESC للإغلاق ]
            </span>
          </div>
        </div>
        <div className="flex-gap">
          {/* زر ترحيل الفترة */}
          <button
            style={{
              background: 'linear-gradient(135deg,#d4820a,#b8690a)',
              color:'#fff', fontWeight:800, display:'flex', alignItems:'center',
              gap:6, border:'none', borderRadius:8, padding:'8px 16px',
              cursor:'pointer', fontSize:13, boxShadow:'0 2px 8px rgba(212,130,10,0.3)',
            }}
            onClick={() => {
              const result = validatePeriod();
              setValidation(result);
              setShowConfirm(true);
            }}
          >
            ⟳ ترحيل الفترة
          </button>
          <PrintPdfBtn
            title="تقرير القصور والزيادة"
            branch={branchName}
            periodLabel={periodLabel}
            onPrint={() => onPrint("shortover")}
            reportType="shortover"
            calc={calc} items={items} recipes={recipes}
            purchases={filteredPurchases} sales={filteredSales}
            waste={filteredWaste} transfers={filteredTransfers}
            balances={balances} branches={branches} suppliers={[]}
            branchFilter={branchFilter}
            departments={departments}
            deptTransfers={filteredDeptTransfers}
          />
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* ── نطاق التاريخ ── */}
      <div style={{
        display: "flex", gap: 10, alignItems: "center", marginBottom: 14,
        background: "var(--surface2)", borderRadius: 10, padding: "10px 14px",
        border: "1px solid var(--border)", flexWrap: "wrap"
      }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text2)", marginLeft: 4 }}>📅 نطاق الفترة:</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <label style={{ fontSize: 11, color: "var(--text3)", fontWeight: 600 }}>من</label>
          <input
            type="date" value={startDate}
            onChange={e => setStartDate(e.target.value)}
            style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 6, padding: "5px 10px", color: "var(--text1)",
              fontFamily: "'Cairo',sans-serif", fontSize: 12, direction: "ltr"
            }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <label style={{ fontSize: 11, color: "var(--text3)", fontWeight: 600 }}>إلى</label>
          <input
            type="date" value={endDate}
            onChange={e => setEndDate(e.target.value)}
            style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 6, padding: "5px 10px", color: "var(--text1)",
              fontFamily: "'Cairo',sans-serif", fontSize: 12, direction: "ltr"
            }}
          />
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => { setStartDate(firstOfMonth()); setEndDate(todayStr()); }}
          title="إعادة تعيين للشهر الحالي"
          style={{ fontSize: 11 }}
        >↺ الشهر الحالي</button>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => { setStartDate(""); setEndDate(""); }}
          style={{ fontSize: 11 }}
        >كل الفترات</button>
        <span style={{
          marginRight: "auto", fontSize: 11, fontFamily: "'Cairo',sans-serif",
          color: "var(--accent)", fontWeight: 700,
          background: "rgba(212,130,10,0.1)", padding: "3px 10px",
          borderRadius: 6, border: "1px solid rgba(212,130,10,0.2)"
        }}>
          {periodLabel}
        </span>
      </div>

      {/* ── بحث ── */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexDirection: "row-reverse", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
          <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text3)", fontSize: 14 }}>🔍</span>
          <input className="form-input" placeholder="ابحث باسم الصنف..." value={searchItem}
            onChange={e => setSearchItem(e.target.value)} style={{ paddingRight: 34 }} />
        </div>
        {searchItem && <button className="btn btn-ghost btn-sm" onClick={() => setSearchItem("")}>✕ مسح</button>}
        <span style={{ fontSize: 10, color: "var(--text3)", fontFamily: "'Cairo',sans-serif", marginRight: "auto" }}>
          {filteredRows.length} صنف · {filteredPurchases.length} فاتورة · {filteredSales.length} مبيعة
        </span>

        {/* ── WAC indicator badge ── */}
        <span
          title="طريقة تقييم المخزون: المتوسط المرجح المرجح (WAC)&#10;المعادلة: (قيمة الوارد + قيمة رصيد أول المدة) ÷ (كمية الوارد + كمية رصيد أول المدة)&#10;يُعيد الحساب تلقائياً مع كل دفعة واردة"
          style={{
            fontSize: 11, fontWeight: 800, padding: '3px 11px',
            borderRadius: 6, cursor: 'help', userSelect: 'none',
            background: 'rgba(30,58,95,0.07)',
            color: '#1e3a5f',
            border: '1px solid rgba(30,58,95,0.18)',
            display: 'flex', alignItems: 'center', gap: 5,
            fontFamily: "'Cairo', sans-serif",
          }}>
          ⚖️ المتوسط المرجح <strong>WAC</strong>
        </span>
      </div>

      {/* ── ملخص ── */}
      <div className="report-summary">
        <div className="summary-item"><div className="summary-label">إجمالي الإيرادات</div><div className="summary-value" style={{ color: "var(--blue)" }}>{fmtC(calc.totalRevenue)}</div></div>
        <div className="summary-item"><div className="summary-label">تكلفة الطعام النظرية</div><div className="summary-value" style={{ color: "var(--accent)" }}>{fmtC(calc.totalTheoConsumptionVal)}</div></div>
        <div className="summary-item"><div className="summary-label">% تكلفة الطعام</div><div className="summary-value" style={{ color: calc.foodCostPct > 35 ? "var(--red)" : "var(--accent)" }}>{fmtPct(calc.foodCostPct)}</div></div>
        <div className="summary-item"><div className="summary-label">إجمالي الربح</div><div className="summary-value" style={{ color: "var(--green)" }}>{fmtC(calc.grossProfit)}</div></div>
        <div className="summary-item"><div className="summary-label">تكلفة الهدر</div><div className="summary-value" style={{ color: "var(--red)" }}>{fmtC(calc.totalWasteCost)}</div></div>
        <div className="summary-item"><div className="summary-label">إجمالي الانحراف</div><div className="summary-value" style={{ color: totals.varianceVal < 0 ? "var(--red)" : "var(--green)" }}>{fmtC(totals.varianceVal)}</div></div>
        <div className="summary-item"><div className="summary-label">% الانحراف</div><div className="summary-value" style={{ color: "var(--red)" }}>{fmtPct(calc.variancePct)}</div></div>
      </div>

      {/* ── Tabs ── */}
      <div className="tabs">
        <div className={`tab${activeTab==='report'?' active':''}`} onClick={()=>setActiveTab('report')}>📊 التقرير الكامل</div>
        <div className={`tab${activeTab==='log'?' active':''}`} onClick={()=>setActiveTab('log')}>📁 سجل الترحيلات</div>
        <div className={`tab${activeTab==='formulas'?' active':''}`} onClick={()=>setActiveTab('formulas')}>📐 المعادلات</div>
      </div>

      {/* ── التقرير ── */}
      {activeTab === "report" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 16 }}>
            {/* قصور */}
            <div className="card">
              <div className="card-title">🔴 أصناف القصور ({shortItems.length})</div>
              {shortItems.length === 0
                ? <div style={{ color: "var(--green)", fontSize: 13 }}>✓ لا يوجد قصور في هذه الفترة</div>
                : shortItems.map(r => {
                  const pct = Math.max(r.theoConsumptionVal,r.availableVal)>0
                    ? (Math.abs(r.varianceVal)/Math.max(r.theoConsumptionVal,r.availableVal)*100).toFixed(1)+"%"
                    : "";
                  return (
                    <div key={r.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:"1px solid var(--border)",fontSize:13 }}>
                      <span className="td-main">{r.name}</span>
                      <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                        {pct && <span style={{ fontSize:11,fontFamily:"'Cairo',sans-serif",color:"var(--red)",fontWeight:800,background:"rgba(240,82,82,0.1)",padding:"1px 6px",borderRadius:4 }}>{pct}</span>}
                        <span className="short-neg">{fmtC(r.varianceVal)}</span>
                      </div>
                    </div>
                  );
                })
              }
            </div>
            {/* زيادة */}
            <div className="card">
              <div className="card-title">🟢 أصناف الزيادة ({overItems.length})</div>
              {overItems.length === 0
                ? <div style={{ color: "var(--text3)", fontSize: 13 }}>لا توجد زيادة في هذه الفترة</div>
                : overItems.map(r => {
                  const pct = Math.max(r.theoConsumptionVal,r.availableVal)>0
                    ? (Math.abs(r.varianceVal)/Math.max(r.theoConsumptionVal,r.availableVal)*100).toFixed(1)+"%"
                    : "";
                  return (
                    <div key={r.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:"1px solid var(--border)",fontSize:13 }}>
                      <span className="td-main">{r.name}</span>
                      <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                        {pct && <span style={{ fontSize:11,fontFamily:"'Cairo',sans-serif",color:"var(--green)",fontWeight:800,background:"rgba(31,212,160,0.1)",padding:"1px 6px",borderRadius:4 }}>{pct}</span>}
                        <span className="short-pos">+{fmtC(r.varianceVal)}</span>
                      </div>
                    </div>
                  );
                })
              }
            </div>
          </div>

          {/* ══ التقرير التفصيلي — جدول لكل قسم تلقائياً ══ */}
          {rowsByDept.length === 0 ? (
            <div className="card" style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>
              <div style={{ fontSize:32, marginBottom:12 }}>📊</div>
              <div style={{ fontSize:15, fontWeight:700 }}>لا توجد بيانات للفترة المحددة</div>
              <div style={{ fontSize:12, marginTop:6 }}>تأكد من ضبط التواريخ واختيار الفرع الصحيح</div>
            </div>
          ) : rowsByDept.map(({ dept, rows: deptRows }) => (
            <ShortOverDeptTable
              key={dept?.id || '__none__'}
              dept={dept}
              rows={deptRows}
              searchItem={searchItem}
            />
          ))}
        </>
      )}

      {/* ════════ تبويب سجل الترحيلات ════════ */}
      {activeTab === 'log' && (() => {
        // جمع snapshots من المصادر كلها
        const seenIds  = new Set();
        const allSnaps = [];

        // المصدر 1: السجل المستقل (الأحدث والأموثوق)
        const globalLog = Array.isArray(balances?._shortoverLog)
          ? balances._shortoverLog : [];
        globalLog.forEach(snap => {
          if (snap?.id && !seenIds.has(snap.id)) {
            seenIds.add(snap.id);
            allSnaps.push(snap);
          }
        });

        // المصدر 2: closedPeriods في كل فرع (للبيانات القديمة)
        Object.entries(balances).forEach(([key, brData]) => {
          if (key === '_shortoverLog') return;
          if (!brData || Array.isArray(brData)) return;
          (brData.closedPeriods || []).forEach(snap => {
            if (snap?.id && !seenIds.has(snap.id)) {
              seenIds.add(snap.id);
              allSnaps.push(snap);
            }
          });
        });

        allSnaps.sort((a,b) => (b.closedAt||'').localeCompare(a.closedAt||''));

        const handleViewSnap = (snap) => {
          setViewSnap(snap);
        };

        const handlePrintSnap = (snap) => {
          const fc  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
          const fn  = n => (+n||0).toFixed(2);
          const fns = n => {
            const v = +n||0;
            if (Math.abs(v) < 0.001) return '<span style="color:#aaa">—</span>';
            return `<span style="color:${v>0?'#16a34a':'#dc2626'};font-weight:700">${v>0?'+':''}${fn(v)}</span>`;
          };
          const fst = s => {
            const c = s==='قصور'?'#dc2626':s==='زيادة'?'#16a34a':'#6b7280';
            return `<span style="color:${c};font-weight:800;font-size:10px">${s==='قصور'?'🔴':s==='زيادة'?'🟢':'✅'} ${s||'مطابق'}</span>`;
          };

          // Group rows by dept
          const allRows = snap.reportRows || snap.rows || [];
          const deptMap = {};
          allRows.forEach(r => {
            const key  = r.consumptionDeptId || '__none__';
            const name = r.consumptionDeptName || (key === '__none__' ? 'بدون قسم' : key);
            if (!deptMap[key]) deptMap[key] = { name, rows: [] };
            deptMap[key].rows.push(r);
          });
          const deptGroups = Object.values(deptMap);

          // Build per-dept table HTML
          const buildDeptTable = (deptName, rows) => {
            const shortV = rows.filter(r=>r.status==='قصور').reduce((s,r)=>s+Math.abs(+r.varianceVal||0),0);
            const overV  = rows.filter(r=>r.status==='زيادة').reduce((s,r)=>s+(+r.varianceVal||0),0);
            const tRows  = rows.map((r,i) => `
              <tr style="background:${r.status==='قصور'?'#fff5f5':r.status==='زيادة'?'#f0fdf4':i%2===0?'#fff':'#f9fafb'}">
                <td style="padding:5px 8px;font-weight:700;font-size:11px">${r.name||''}<br><span style="font-size:9px;color:#9ca3af">${r.uom||''}</span></td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px">${fn(r.openQty)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px">${fn(r.purchQty)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;color:#2563eb">${+r.transInQty>0?'+'+fn(r.transInQty):'—'}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;color:#2563eb">${+r.transOutQty>0?'-'+fn(r.transOutQty):'—'}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;color:#7c3aed">${+r.deptTransInQty>0?'+'+fn(r.deptTransInQty):'—'}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;color:#7c3aed">${+r.deptTransOutQty>0?'-'+fn(r.deptTransOutQty):'—'}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;font-weight:700">${fn(r.available)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px">${fn(r.theoConsumption)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;color:#d97706">${+r.wasteQty>0?fn(r.wasteQty):'—'}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px">${fn(r.expectedEnding)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px">${fn(r.actualEnding)}</td>
                <td style="padding:5px 8px;text-align:center;font-family:'Cairo',sans-serif;font-size:11px;font-weight:800;color:${+r.varianceVal<0?'#dc2626':+r.varianceVal>0?'#16a34a':'#6b7280'}">${fc(r.varianceVal)}</td>
                <td style="padding:5px 8px;text-align:center">${fst(r.status)}</td>
              </tr>`).join('');
            return `
              <div style="margin-bottom:24px;break-inside:avoid">
                <div style="background:#f1f5f9;padding:10px 14px;border-radius:8px 8px 0 0;border:1px solid #e2e8f0;border-bottom:none;display:flex;justify-content:space-between;align-items:center">
                  <div style="font-size:14px;font-weight:900;color:#1e3a8a">🏪 ${deptName}</div>
                  <div style="display:flex;gap:16px;font-size:11px">
                    ${shortV>0?`<span style="color:#dc2626;font-weight:800">🔴 قصور: ${fc(shortV)}</span>`:''}
                    ${overV>0?`<span style="color:#16a34a;font-weight:800">🟢 زيادة: ${fc(overV)}</span>`:''}
                    <span style="color:#6b7280">${rows.length} صنف</span>
                  </div>
                </div>
                <div style="overflow-x:auto">
                <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #e2e8f0">
                  <thead>
                    <tr style="background:#1e3a8a;color:#fff">
                      <th rowspan="2" style="padding:6px 8px;text-align:right;font-size:10px;border-left:1px solid #3b5fa0">الصنف</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">أول المدة</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">الوارد</th>
                      <th colspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0;background:#1d4ed8">تحويلات الفروع</th>
                      <th colspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0;background:#5b21b6">تحويلات الأقسام</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">المتاح</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">استهلاك نظري</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">هدر</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">ختامي متوقع</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">ختامي فعلي</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px;border-left:1px solid #3b5fa0">الانحراف</th>
                      <th rowspan="2" style="padding:6px 8px;text-align:center;font-size:10px">الحالة</th>
                    </tr>
                    <tr style="background:#1e3a8a;color:#fff;font-size:9px">
                      <th style="padding:4px 8px;text-align:center;border-left:1px solid #3b5fa0;background:#1d4ed8">↓ وارد</th>
                      <th style="padding:4px 8px;text-align:center;border-left:1px solid #3b5fa0;background:#1d4ed8">↑ صادر</th>
                      <th style="padding:4px 8px;text-align:center;border-left:1px solid #3b5fa0;background:#5b21b6">↓ وارد</th>
                      <th style="padding:4px 8px;text-align:center;border-left:1px solid #3b5fa0;background:#5b21b6">↑ صادر</th>
                    </tr>
                  </thead>
                  <tbody>${tRows}</tbody>
                </table>
                </div>
              </div>`;
          };

          const deptTablesHtml = deptGroups.map(g => buildDeptTable(g.name, g.rows)).join('');

          const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>شورت وأوفر — ${snap.periodLabel}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',Arial,sans-serif;direction:rtl;padding:18px 22px;color:#111;font-size:12px}
.hdr{display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:3px solid #1e3a8a;margin-bottom:16px}
.logo{font-size:20px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
.kpi{border:1.5px solid #e5e7eb;border-radius:8px;padding:10px;text-align:center}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:3px}
.kv{font-size:14px;font-weight:900;font-family:'Cairo',sans-serif}
.footer{border-top:1px solid #e0e0e0;padding-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:14px}
.pbtn{text-align:center;padding:16px 0}
.btn{padding:9px 26px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:6mm 8mm;size:A4 landscape}body{padding:8px 12px}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div style="font-size:16px;font-weight:900;margin:3px 0">📊 تقرير القصور والزيادة — ${snap.periodLabel}</div>
    <div style="font-size:11px;color:#666">${snap.branchName||''} | ${snap.periodFrom} ← ${snap.periodTo} | بواسطة: ${snap.closedBy} | طريقة التكلفة: المتوسط المرجح (WAC)</div>
  </div>
  <div style="text-align:left;font-size:10px;color:#999">${new Date(snap.closedAt).toLocaleString('ar-EG')}</div>
</div>
<div class="kpis">
  <div class="kpi" style="border-top:3px solid #dc2626"><div class="kl">أصناف القصور</div><div class="kv" style="color:#dc2626">${snap.shortCount} صنف</div></div>
  <div class="kpi" style="border-top:3px solid #dc2626"><div class="kl">قيمة القصور</div><div class="kv" style="color:#dc2626">${fc(snap.shortVal)}</div></div>
  <div class="kpi" style="border-top:3px solid #16a34a"><div class="kl">أصناف الزيادة</div><div class="kv" style="color:#16a34a">${snap.overCount} صنف</div></div>
  <div class="kpi" style="border-top:3px solid #16a34a"><div class="kl">قيمة الزيادة</div><div class="kv" style="color:#16a34a">${fc(snap.overVal)}</div></div>
</div>
${deptTablesHtml}
<div class="footer"><span>Costify POS</span><span>${snap.periodLabel} | ${snap.branchName||'جميع الفروع'}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة</button></div>
</body></html>`;
          const w = window.open('','_blank','width=1200,height=900,scrollbars=yes');
          if (!w) { modal.popupBlocked(); return; }
          w.document.write(html); w.document.close();
        };

        return (
          <div className="card">
            <div style={{ fontSize:14, fontWeight:800, color:'var(--text)', marginBottom:14,
              display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <span>📁 سجل ترحيلات الشورت والأوفر ({allSnaps.length})</span>
            </div>

            {allSnaps.length === 0 ? (
              <div style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
                <div style={{ fontSize:44, marginBottom:12 }}>📂</div>
                <div style={{ fontSize:14, fontWeight:700, color:'var(--text2)', marginBottom:6 }}>
                  لا توجد فترات مرحّلة بعد
                </div>
                <div style={{ fontSize:12 }}>بعد ترحيل الفترة ستظهر السجلات هنا</div>
              </div>
            ) : (
              <div className="table-wrap">
                <table style={{ minWidth:820 }}>
                  <thead>
                    <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                      {['الفترة (من / إلى)','الفرع','القصور','الزيادة','أُرحِّل بواسطة','التاريخ','العمليات'].map(h => (
                        <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)', whiteSpace:'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {allSnaps.map((snap, i) => (
                      <tr key={snap.id}
                        style={{ borderBottom:'1px solid var(--border)', background:i%2===0?'transparent':'var(--surface2)' }}
                        onMouseEnter={e=>e.currentTarget.style.background='var(--surface2)'}
                        onMouseLeave={e=>e.currentTarget.style.background=i%2===0?'transparent':'var(--surface2)'}
                      >
                        {/* الفترة — أوضح عنصر في الصف */}
                        <td style={{ padding:'11px 12px' }}>
                          <div style={{ fontWeight:900, fontSize:14, color:'var(--text)', marginBottom:3 }}>
                            {snap.periodLabel}
                          </div>
                          <div style={{ fontSize:10, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
                            {snap.periodFrom} → {snap.periodTo}
                          </div>
                        </td>
                        <td style={{ padding:'11px 12px', fontSize:12, color:'var(--text2)', fontWeight:700 }}>
                          {snap.branchName || '—'}
                        </td>
                        <td style={{ padding:'11px 12px' }}>
                          {snap.shortVal > 0 ? (
                            <div>
                              <div style={{ fontFamily:"'Cairo',sans-serif", color:'var(--red)', fontWeight:800, fontSize:12 }}>
                                🔴 {(+snap.shortVal||0).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م
                              </div>
                              <div style={{ fontSize:10, color:'var(--text3)' }}>{snap.shortCount} صنف</div>
                            </div>
                          ) : <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>}
                        </td>
                        <td style={{ padding:'11px 12px' }}>
                          {snap.overVal > 0 ? (
                            <div>
                              <div style={{ fontFamily:"'Cairo',sans-serif", color:'var(--green)', fontWeight:800, fontSize:12 }}>
                                🟢 {(+snap.overVal||0).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م
                              </div>
                              <div style={{ fontSize:10, color:'var(--text3)' }}>{snap.overCount} صنف</div>
                            </div>
                          ) : <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>}
                        </td>
                        <td style={{ padding:'11px 12px', fontSize:11, color:'var(--text3)' }}>{snap.closedBy}</td>
                        <td style={{ padding:'11px 12px', fontSize:11, color:'var(--text3)', fontFamily:"'Cairo',sans-serif" }}>
                          {snap.closedAt?.slice(0,10)}
                        </td>
                        <td style={{ padding:'11px 12px' }}>
                          <div style={{ display:'flex', gap:6 }}>
                            <button onClick={()=>handleViewSnap(snap)}
                              style={{ padding:'5px 11px', borderRadius:7,
                                border:'1px solid rgba(37,99,235,0.3)',
                                background:'rgba(37,99,235,0.07)', color:'var(--blue)',
                                fontFamily:'Cairo,sans-serif', fontSize:11, fontWeight:700, cursor:'pointer' }}>
                              👁️ عرض
                            </button>
                            <button onClick={()=>handlePrintSnap(snap)}
                              style={{ padding:'5px 11px', borderRadius:7,
                                border:'1px solid rgba(30,58,138,0.3)',
                                background:'rgba(30,58,138,0.07)', color:'var(--blue)',
                                fontFamily:'Cairo,sans-serif', fontSize:11, fontWeight:700, cursor:'pointer' }}>
                              🖨️ PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {allSnaps.length > 1 && (
                    <tfoot>
                      <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                        <td colSpan={2} style={{ padding:'9px 12px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
                          الإجمالي ({allSnaps.length} فترة)
                        </td>
                        <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, color:'var(--red)' }}>
                          {allSnaps.reduce((s,sn)=>s+(+sn.shortVal||0),0).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م
                        </td>
                        <td style={{ padding:'9px 12px', fontFamily:"'Cairo',sans-serif", fontWeight:900, color:'var(--green)' }}>
                          {allSnaps.reduce((s,sn)=>s+(+sn.overVal||0),0).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م
                        </td>
                        <td colSpan={3} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {activeTab === "formulas" && (
        <div className="card">
          <div className="card-title">المعادلات الحسابية المستخدمة</div>
          <div className="formula-box"><strong>١. معادلة حركة المخزون (مع التحويلات)</strong><br />المتاح الصافي = رصيد أول المدة + المشتريات + التحويلات الواردة − التحويلات الصادرة<br />الرصيد المتوقع = المتاح الصافي − الاستهلاك النظري − الهدر<br />الانحراف = رصيد آخر المدة (الجرد الفعلي) − الرصيد المتوقع</div>
          <div className="formula-box"><strong>٢. تأثير التحويلات بين الفروع</strong><br />الفرع المُصدِر: يُطرح من متاحه (تحويل صادر = صرف مستودع)<br />الفرع المُستقبِل: يُضاف إلى متاحه (تحويل وارد = استلام مستودع)<br />التكلفة الإجمالية للتحويل = الكمية × سعر الوحدة وقت التحويل</div>
          <div className="formula-box"><strong>٣. رصيد أول المدة وآخر المدة</strong><br />رصيد أول المدة = نتيجة جرد نهاية الفترة السابقة (أو الترحيل)<br />رصيد آخر المدة = الجرد الفعلي في نهاية الفترة الحالية<br />قيمة الرصيد = الكمية × متوسط التكلفة المرجح (WAC) — يُحسب تلقائياً: (قيمة الوارد + رصيد أول المدة) ÷ (كمية الوارد + رصيد أول المدة)</div>
          <div className="formula-box"><strong>٤. تفسير الانحرافات</strong><br />قصور (سالب): لدينا أقل من المتوقع — احتمال سرقة / هدر غير مسجل / خطأ في الوصفات<br />زيادة (موجب): لدينا أكثر من المتوقع — احتمال خطأ في الاستلام / تحويل غير مسجل / ربح في الحصص</div>
          <div className="formula-box"><strong>٥. الترحيل (Carry Forward)</strong><br />عند الضغط على زر الترحيل: رصيد آخر المدة الفعلي → رصيد أول المدة الجديد<br />تُصفَّر أرصدة آخر المدة · تبدأ الفترة الجديدة من تاريخ الترحيل<br />التحويلات والمشتريات السابقة تبقى في سجلاتها ولا تُمس</div>
        </div>
      )}

      {/* ── مودال تأكيد الترحيل ── */}
      {showConfirm && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 9999, backdropFilter: "blur(4px)"
        }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:28,
            maxWidth:520, width:'92%', maxHeight:'85vh', overflowY:'auto',
            border:`2px solid ${validation?.valid ? 'rgba(22,163,74,0.4)' : 'rgba(220,38,38,0.4)'}`,
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>

            {/* Header */}
            <div style={{ textAlign:'center', marginBottom:16 }}>
              <div style={{ fontSize:36, marginBottom:6 }}>
                {validation?.valid ? '⟳' : '🚫'}
              </div>
              <div style={{ fontSize:17, fontWeight:900, color:'var(--text)', marginBottom:4 }}>
                {validation?.valid ? 'ترحيل الفترة' : 'لا يمكن ترحيل الفترة'}
              </div>
              <div style={{ fontSize:12, color:'var(--text3)' }}>
                {startDate} → {endDate}
              </div>
            </div>

            {/* Blockers */}
            {validation && validation.blockers.length > 0 && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:12, fontWeight:800, color:'var(--text2)', marginBottom:8 }}>
                  ⚠️ موانع الترحيل ({validation.errors.length} خطأ{validation.warnings.length > 0 ? ` + ${validation.warnings.length} تحذير` : ''}):
                </div>
                <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
                  {validation.blockers.map((b,i) => (
                    <div key={i} style={{
                      display:'flex', gap:10, alignItems:'flex-start', padding:'9px 12px', borderRadius:8,
                      background: validation.errors.includes(b) ? 'rgba(220,38,38,0.06)' : 'rgba(245,158,11,0.06)',
                      border: `1px solid ${validation.errors.includes(b) ? 'rgba(220,38,38,0.25)' : 'rgba(245,158,11,0.25)'}`,
                    }}>
                      <span style={{ fontSize:16, flexShrink:0 }}>{b.icon}</span>
                      <div>
                        <div style={{ fontSize:11, fontWeight:800,
                          color: validation.errors.includes(b) ? 'var(--red)' : 'var(--orange)', marginBottom:2 }}>
                          {b.label}
                        </div>
                        <div style={{ fontSize:10, color:'var(--text3)', lineHeight:1.5 }}>{b.msg}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Ready state */}
            {validation?.valid && (
              <div style={{ padding:'12px 14px', borderRadius:9, marginBottom:14,
                background:'rgba(22,163,74,0.06)', border:'1px solid rgba(22,163,74,0.2)', fontSize:11 }}>
                <div style={{ fontWeight:700, color:'var(--green)', marginBottom:6 }}>
                  ✅ جميع الشروط متحققة — الفترة جاهزة للترحيل
                </div>
                <div style={{ color:'var(--text3)', lineHeight:1.9 }}>
                  ✅ الفترة شهر كامل<br/>
                  ✅ جميع المبيعات مرحّلة نهائياً<br/>
                  ✅ الهدر والتحويلات مرحّلة نهائياً<br/>
                  ✅ رصيد آخر المدة → أول المدة للفترة الجديدة
                </div>
                <div style={{ maxHeight:120, overflowY:'auto', marginTop:10 }}>
                  {calc.reportRows.slice(0,6).map(r => (
                    <div key={r.id} style={{ display:'flex', justifyContent:'space-between',
                      padding:'4px 0', borderBottom:'1px solid var(--border)', fontSize:11 }}>
                      <span style={{ color:'var(--text2)', fontWeight:600 }}>{r.name}</span>
                      <span style={{ fontFamily:'Cairo,sans-serif', color:'var(--text3)' }}>
                        {fmt(r.openQty)} → <strong style={{ color:'var(--accent)' }}>{fmt(r.actualEnding)}</strong>
                      </span>
                    </div>
                  ))}
                  {calc.reportRows.length > 6 && (
                    <div style={{ textAlign:'center', fontSize:10, color:'var(--text3)', paddingTop:4 }}>
                      + {calc.reportRows.length - 6} صنف آخر
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Buttons */}
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              {validation?.valid && (
                <button onClick={handleCarryForward}
                  style={{ background:'linear-gradient(135deg,#d4820a,#b8690a)',
                    color:'#fff', fontWeight:800, padding:'10px 28px',
                    border:'none', borderRadius:8, cursor:'pointer',
                    fontSize:14, boxShadow:'0 2px 12px rgba(212,130,10,0.4)' }}>
                  ✓ تأكيد الترحيل
                </button>
              )}
              <button onClick={() => { setShowConfirm(false); setValidation(null); }}
                className="btn btn-ghost" style={{ padding:'10px 20px', fontSize:14 }}>
                {validation?.valid ? '✕ إلغاء' : 'حسناً'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── ShortOverViewer Overlay ── */}
      {viewSnap && (
        <Suspense fallback={null}>
          <ShortOverViewer snap={viewSnap} onClose={() => setViewSnap(null)} />
        </Suspense>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const ShortOverReportSafe = withErrorBoundary(ShortOverReport, 'ShortOverReport');
export default ShortOverReportSafe;