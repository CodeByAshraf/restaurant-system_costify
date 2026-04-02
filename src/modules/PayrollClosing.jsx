// src/modules/PayrollClosing.jsx
// ══════════════════════════════════════════════════════════════════════
//  إغلاق المرتبات — Payroll Closing (Full Featured)
//  - السلف وأقساط السلف المؤجلة ترحل تلقائياً
//  - اختيار الفرع وطريقة الدفع مع عرض الرصيد
//  - Reset الشاشة بعد الحفظ
// ══════════════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { useShallow }          from 'zustand/react/shallow';
import { useTransactionEngine } from '../engine/TransactionEngine';
import { useHRStore }      from '../stores/useHRStore';
import { useFinanceStore } from '../stores/useFinanceStore';
import { useBranchStore }  from '../stores/useBranchStore';
import { fmtC, genId }     from '../utils/helpers';

// ── ثوابت ─────────────────────────────────────────────────────────────
const ARABIC_MONTHS = [
  'يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر',
];
const PAYMENT_METHODS  = ['نقدي', 'تحويل بنكي', 'محافظ إلكترونية'];
const DEDUCTION_TYPES  = ['خصم نقدي','غياب','تأخير','جزاء','خصم إداري','أخرى'];
const thisMonth        = new Date().toISOString().slice(0, 7);
const pos              = (v) => Math.max(0, isFinite(+v) ? +v : 0);

// ══════════════════════════════════════════════════════════════════════
function PayrollClosing() {
  const { run, Transactions } = useTransactionEngine();
  const { employees, loans, payroll, setLoans, addPayrollEntry, updatePayrollEntry } = useHRStore(
    useShallow(s => ({
      employees:s.employees, loans:s.loans, payroll:s.payroll,
      setLoans:s.setLoans, addPayrollEntry:s.addPayrollEntry, updatePayrollEntry:s.updatePayrollEntry,
    }))
  );
  const { branches } = useBranchStore(useShallow(s => ({ branches: s.branches })));
  const {
    getBranchVaultBalances, addBranchVaultTx,
    cashSales, otherIncome, expenses, supplierPayments, vaultTx,
  } = useFinanceStore(useShallow(s => ({
    getBranchVaultBalances:s.getBranchVaultBalances, addBranchVaultTx:s.addBranchVaultTx,
    cashSales:s.cashSales, otherIncome:s.otherIncome, expenses:s.expenses,
    supplierPayments:s.supplierPayments, vaultTx:s.vaultTx,
  })));

  // رصيد الخزنة لكل فرع — يتحدث عند أي تغيير في بيانات الخزنة
  const branchVaultBalances = useMemo(
    () => getBranchVaultBalances(branches),
    [branches, cashSales, otherIncome, expenses, supplierPayments, vaultTx]
  );

  // ── state اختيار الموظف / الشهر ─────────────────────────────────
  const [selectedEmpId,  setSelectedEmpId]  = useState('');
  const [selectedMonth,  setSelectedMonth]  = useState(thisMonth);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [payMethod,      setPayMethod]      = useState('');

  // ── حقول الأيام ──────────────────────────────────────────────────
  const [workDays,    setWorkDays]    = useState(30);
  const [overDays,    setOverDays]    = useState(0);
  const [absenceDays, setAbsenceDays] = useState(0);

  // ── حقول مالية ───────────────────────────────────────────────────
  const [basicSalary,   setBasicSalary]   = useState(0);
  const [incentives,    setIncentives]    = useState(0);
  const [rewards,       setRewards]       = useState(0);
  const [cashDeduction, setCashDeduction] = useState(0);

  // ── السلف (تُملأ تلقائياً) ────────────────────────────────────────
  const [loanDeduction,  setLoanDeduction]  = useState(0);
  const [deferredDeduct, setDeferredDeduct] = useState(0);

  // ── تفاصيل الخصومات ──────────────────────────────────────────────
  const [deductions,       setDeductions]       = useState([]);
  const [showDeductModal,  setShowDeductModal]  = useState(false);

  // ── حالة الحفظ ───────────────────────────────────────────────────
  const [saved,    setSaved]    = useState(false);
  const [showPrint,setShowPrint]= useState(false);

  // ── الموظف المختار ───────────────────────────────────────────────
  const employee = useMemo(
    () => employees.find(e => e.id === selectedEmpId) || null,
    [selectedEmpId, employees]
  );

  // ── سجل مرتب موجود ────────────────────────────────────────────────
  const existingPayroll = useMemo(
    () => payroll.find(p => p.empId === selectedEmpId && p.month === selectedMonth) || null,
    [selectedEmpId, selectedMonth, payroll]
  );

  // ── السلف العادية الخاصة بالموظف والشهر ──────────────────────────
  const autoLoanDeduct = useMemo(() => {
    if (!selectedEmpId || !selectedMonth) return 0;
    const [yr, mo] = selectedMonth.split('-');
    const first = `${yr}-${mo}-01`;
    const last  = `${yr}-${mo}-${new Date(+yr, +mo, 0).getDate().toString().padStart(2,'0')}`;
    return loans
      .filter(l =>
        l.empId === selectedEmpId &&
        l.type  !== 'deferred'   &&
        l.status !== 'مسدد'      &&
        l.date >= first          &&
        l.date <= last
      )
      .reduce((s, l) => s + (l.amount - l.paid), 0);
  }, [selectedEmpId, selectedMonth, loans]);

  // ── القسط الشهري للسلف المؤجلة ───────────────────────────────────
  const autoDeferred = useMemo(() => {
    if (!selectedEmpId) return 0;
    return loans
      .filter(l => l.empId === selectedEmpId && l.type === 'deferred' && l.status !== 'مسدد')
      .reduce((s, l) => s + (+l.monthlyInstallment || 0), 0);
  }, [selectedEmpId, loans]);

  // ── رصيد السلف المؤجلة الكلي ─────────────────────────────────────
  const deferredBalance = useMemo(() => {
    if (!selectedEmpId) return 0;
    return loans
      .filter(l => l.empId === selectedEmpId && l.type === 'deferred' && l.status !== 'مسدد')
      .reduce((s, l) => s + ((l.totalAmount || l.amount) - (l.paidSoFar || l.paid)), 0);
  }, [selectedEmpId, loans]);

  // ── تعبئة تلقائية عند تغيير الموظف أو الشهر ──────────────────────
  useEffect(() => {
    if (!employee) return;
    setBasicSalary(employee.salary || 0);
    setSelectedBranch(employee.branchId || '');
    setLoanDeduction(autoLoanDeduct > 0 ? autoLoanDeduct : 0);
    setDeferredDeduct(
      autoDeferred > 0 ? Math.min(autoDeferred, deferredBalance) : 0
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmpId, selectedMonth, autoLoanDeduct, autoDeferred]);

  // ── حسابات الصافي ────────────────────────────────────────────────
  const netDays        = pos(workDays) + pos(overDays) - pos(absenceDays);
  const dailyRate      = pos(basicSalary) / 30;
  const salaryForDays  = dailyRate * pos(netDays);
  const totalAdditions = pos(incentives) + pos(rewards);
  const deductionsListTotal = deductions.reduce((s, d) => s + pos(d.amount), 0);
  const totalDeductions =
    pos(cashDeduction) + pos(loanDeduction) + pos(deferredDeduct) + deductionsListTotal;
  const netSalary = Math.max(0, salaryForDays + totalAdditions - totalDeductions);

  // ── رصيد طريقة الدفع ─────────────────────────────────────────────
  const methodBalance = useMemo(() => {
    if (!selectedBranch || !payMethod) return null;
    const bv = branchVaultBalances[selectedBranch];
    if (!bv?.byMethod) return null;
    return bv.byMethod[payMethod]?.balance ?? null;
  }, [selectedBranch, payMethod, branchVaultBalances]);

  // ── reset الشاشة للوضع الطبيعي ───────────────────────────────────
  const resetForm = useCallback(() => {
    setSelectedEmpId('');
    setSelectedMonth(thisMonth);
    setSelectedBranch('');
    setPayMethod('');
    setWorkDays(30);
    setOverDays(0);
    setAbsenceDays(0);
    setBasicSalary(0);
    setIncentives(0);
    setRewards(0);
    setCashDeduction(0);
    setLoanDeduction(0);
    setDeferredDeduct(0);
    setDeductions([]);
    setSaved(false);
    setShowPrint(false);
  }, []);

  // ── اختيار الموظف ───────────────────────────────────────────────
  const handleSelectEmployee = useCallback((empId) => {
    setSelectedEmpId(empId);
    setSaved(false);
    if (!empId) {
      setBasicSalary(0);
      setSelectedBranch('');
      setLoanDeduction(0);
      setDeferredDeduct(0);
      setDeductions([]);
    }
  }, []);

  // ── حفظ الإغلاق ──────────────────────────────────────────────────
  const handleSave = async () => {
    if (!employee) return;

    // خصم السلف المؤجلة من رصيدها
    const dd = pos(deferredDeduct);
    if (dd > 0) {
      let remaining = dd;
      setLoans(prev => prev.map(l => {
        if (l.empId !== employee.id || l.type !== 'deferred' || l.status === 'مسدد' || remaining <= 0) return l;
        const canDeduct    = Math.min((l.totalAmount || l.amount) - (l.paidSoFar || 0), remaining);
        remaining         -= canDeduct;
        const newPaidSoFar = (l.paidSoFar || 0) + canDeduct;
        const total        = l.totalAmount || l.amount;
        return {
          ...l,
          paidSoFar: newPaidSoFar,
          paid:      (l.paid || 0) + canDeduct,
          status:    newPaidSoFar >= total ? 'مسدد' : 'جزئي',
        };
      }));
    }

    // ── تحقق من duplicate + validation مالي عبر TransactionEngine ────

    const entryId = existingPayroll?.id || genId(payroll, 'PR');
    const entry = {
      id:              entryId,
      empId:           employee.id,
      employeeId:      employee.id,
      month:           selectedMonth,
      branchId:        selectedBranch,
      payMethod,
      workDays:        pos(workDays),
      overDays:        pos(overDays),
      absenceDays:     pos(absenceDays),
      netDays:         pos(netDays),
      dailyRate,       salaryForDays,
      basic:           pos(basicSalary),
      baseSalary:      pos(basicSalary),
      bonus:           pos(incentives) + pos(rewards),
      incentives:      pos(incentives), rewards: pos(rewards),
      deductions:      totalDeductions,
      cashDeduction:   pos(cashDeduction),
      loanDeduct:      pos(loanDeduction),
      deferredDeduct:  pos(deferredDeduct),
      deductionItems:  deductions,
      totalAdditions,  totalDeductions,
      net:             netSalary,
      paid:            true,
      paidDate:        new Date().toISOString().split('T')[0],
      closedAt:        new Date().toISOString(),
    };

    // ── Atomic: Validate + Execute + Audit ──────────────────────────────
    const result = await run(Transactions.closePayroll, {
      employee, month: selectedMonth, netSalary,
      branchId:        selectedBranch,
      branchName:      branches.find(b=>b.id===selectedBranch)?.name,
      payMethod,
      entry, addPayrollEntry, updatePayrollEntry, setLoans,
      existingPayroll, deferredDeduct: pos(deferredDeduct), loans,
    });

    if (!result.ok) return; // toast shown by engine

    // ── Vault debit: cash salary payment ────────────────────────
    if (payMethod === 'cash' && selectedBranch && netSalary > 0) {
      addBranchVaultTx(selectedBranch, {
        id:          `VTX-PR-${entryId}`,
        dir:         'out',
        amount:      netSalary,
        date:        entry.paidDate,
        category:    'مرتب',
        description: `مرتب ${employee.name} — ${selectedMonth}`,
        ref:         entryId,
        refType:     'payroll',
        method:      'cash',
      });
    }

    setSaved(true);

    // reset بعد 1.5 ثانية
    setTimeout(() => resetForm(), 1500);
  };

  const activeEmployees = employees.filter(e => e.status === 'نشط');

  // ════════════════════════════════════════ RENDER ════════════════════
  return (
    <div style={S.page}>

      {/* ══ رأس الصفحة ══ */}
      <div style={S.pageHeader}>
        <div>
          <div style={S.pageTitleRow}>
            <span style={S.pageIcon}>💼</span>
            <h1 style={S.pageTitle}>إغلاق المرتبات</h1>
            {saved && <span style={S.savedBadge}>✓ تم الحفظ بنجاح</span>}
          </div>
          <p style={S.pageSub}>Payroll Closing — تصفية وإغلاق مرتب الشهر</p>
        </div>
        <div style={S.headerBtns}>
          <button
            style={{ ...S.btnOutline, opacity: !employee ? 0.4 : 1, cursor: !employee ? 'not-allowed' : 'pointer' }}
            onClick={() => employee && setShowPrint(true)}
            disabled={!employee}
          >
            🖨️ طباعة مفردة
          </button>
          <button
            style={{ ...S.btnPrimary, opacity: !employee ? 0.4 : 1, cursor: !employee ? 'not-allowed' : 'pointer' }}
            onClick={handleSave}
            disabled={!employee}
          >
            ✅ حفظ الإغلاق
          </button>
        </div>
      </div>

      {/* ══ بطاقة اختيار الموظف / الشهر / الفرع / الدفع ══ */}
      <div style={S.selectorCard}>
        <div style={S.selectorGrid}>

          {/* الموظف */}
          <div style={S.field}>
            <label style={S.label}>
              <span style={{ color:'var(--blue)', marginLeft:5 }}>👤</span> اختر الموظف
            </label>
            <select
              style={S.select}
              value={selectedEmpId}
              onChange={e => handleSelectEmployee(e.target.value)}
            >
              <option value="">— اختر موظف —</option>
              {activeEmployees.map(e => (
                <option key={e.id} value={e.id}>{e.name} — {e.job}</option>
              ))}
            </select>
          </div>

          {/* الشهر */}
          <div style={S.field}>
            <label style={S.label}>
              <span style={{ color:'var(--accent)', marginLeft:5 }}>📅</span> الشهر
            </label>
            <input
              type="month"
              style={S.input}
              value={selectedMonth}
              onChange={e => { setSelectedMonth(e.target.value); setSaved(false); }}
            />
          </div>

          {/* الفرع */}
          <div style={S.field}>
            <label style={S.label}>
              <span style={{ color:'var(--orange)', marginLeft:5 }}>🏢</span> فرع الصرف
            </label>
            <select
              style={S.select}
              value={selectedBranch}
              onChange={e => { setSelectedBranch(e.target.value); setPayMethod(''); setSaved(false); }}
            >
              <option value="">— اختر الفرع —</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          {/* طريقة الدفع */}
          <div style={S.field}>
            <label style={S.label}>
              <span style={{ color:'var(--green)', marginLeft:5 }}>💳</span> طريقة الدفع
            </label>
            <select
              style={S.select}
              value={payMethod}
              onChange={e => { setPayMethod(e.target.value); setSaved(false); }}
              disabled={!selectedBranch}
            >
              <option value="">— اختر طريقة الدفع —</option>
              {PAYMENT_METHODS.map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            {/* رصيد طريقة الدفع */}
            {payMethod && selectedBranch && (
              <div style={{
                ...S.balanceBox,
                background: methodBalance !== null && methodBalance < netSalary
                  ? 'rgba(240,82,82,0.07)'
                  : 'rgba(31,212,160,0.07)',
                borderColor: methodBalance !== null && methodBalance < netSalary
                  ? 'rgba(240,82,82,0.25)'
                  : 'rgba(31,212,160,0.25)',
              }}>
                <span style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>
                  💰 الرصيد المتاح ({payMethod})
                </span>
                <span style={{
                  fontFamily:"'Cairo',sans-serif",
                  fontWeight:900,
                  fontSize:13,
                  color: methodBalance !== null && methodBalance < netSalary
                    ? 'var(--red)'
                    : 'var(--green)',
                }}>
                  {methodBalance !== null ? fmtC(methodBalance) : '—'}
                </span>
                {methodBalance !== null && methodBalance < netSalary && (
                  <span style={{ fontSize:10, color:'var(--red)', width:'100%', display:'block', marginTop:2 }}>
                    ⚠ الرصيد أقل من صافي المرتب
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* معلومات الموظف المختار */}
        {employee && (
          <div style={S.empInfo}>
            <div style={S.empInfoName}>{employee.name}</div>
            <div style={S.empInfoMeta}>
              {employee.job}
              {branches.find(b => b.id === employee.branchId) &&
                ` · ${branches.find(b => b.id === employee.branchId).name}`}
              {` · مرتب أساسي: ${fmtC(employee.salary)}`}
            </div>
            <div style={{ display:'flex', gap:12, marginTop:6, flexWrap:'wrap' }}>
              {autoLoanDeduct > 0 && (
                <span style={S.infoBadgeRed}>
                  💳 سلف هذا الشهر: {fmtC(autoLoanDeduct)}
                </span>
              )}
              {deferredBalance > 0 && (
                <span style={S.infoBadgePurple}>
                  🔄 قسط مؤجل: {fmtC(Math.min(autoDeferred, deferredBalance))} (رصيد: {fmtC(deferredBalance)})
                </span>
              )}
              {existingPayroll && (
                <span style={S.infoBadgeOrange}>⚠ يوجد إغلاق مسجل — سيتم التحديث</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ══ المحتوى الرئيسي ══ */}
      {employee ? (
        <div style={S.body}>

          {/* ════ بيانات الأيام ════ */}
          <Section icon="📅" title="بيانات الأيام" subtitle="توزيع الأيام خلال الشهر" color="var(--blue)">
            <div style={S.grid4}>
              <NumField label="أيام العمل"   value={workDays}    onChange={v=>{setWorkDays(v);setSaved(false);}}   icon="📆" color="var(--blue)"  />
              <NumField label="أيام الأوفر"  value={overDays}    onChange={v=>{setOverDays(v);setSaved(false);}}   icon="⬆️" color="var(--green)" />
              <NumField label="أيام الغياب"  value={absenceDays} onChange={v=>{setAbsenceDays(v);setSaved(false);}} icon="⬇️" color="var(--red)"   />
              <ReadField label="صافي الأيام" value={netDays} suffix="يوم"
                color={netDays >= 30 ? 'var(--green)' : netDays > 0 ? 'var(--accent)' : 'var(--red)'}
                icon="✅" highlight />
            </div>
          </Section>

          {/* ════ بيانات المرتب ════ */}
          <Section icon="💰" title="بيانات المرتب" subtitle="المرتب الأساسي والأجر اليومي" color="var(--accent)">
            <div style={S.grid3}>
              <NumField label="المرتب الأساسي" value={basicSalary} onChange={v=>{setBasicSalary(v);setSaved(false);}} icon="💵" color="var(--accent)" suffix="ج.م" />
              <ReadField label="الأجر اليومي"  value={dailyRate.toFixed(2)}    icon="📊" color="var(--accent)" suffix="ج.م/يوم" />
              <ReadField label="مرتب الأيام"   value={salaryForDays.toFixed(2)} icon="🧾" color="var(--accent)" suffix="ج.م" highlight />
            </div>
          </Section>

          {/* ════ الإضافات ════ */}
          <Section icon="➕" title="الإضافات" subtitle="الحوافز والمكافآت" color="var(--green)">
            <div style={S.grid3}>
              <NumField label="حوافز"   value={incentives} onChange={v=>{setIncentives(v);setSaved(false);}} icon="⭐" color="var(--green)" suffix="ج.م" />
              <NumField label="مكافآت"  value={rewards}    onChange={v=>{setRewards(v);setSaved(false);}}    icon="🏆" color="var(--green)" suffix="ج.م" />
              <ReadField label="إجمالي الإضافات" value={totalAdditions.toFixed(2)} icon="➕" color="var(--green)" suffix="ج.م" highlight />
            </div>
          </Section>

          {/* ════ الخصومات ════ */}
          <Section
            icon="➖" title="الخصومات" subtitle="الخصومات والسلف"
            color="var(--red)"
            action={
              <button style={S.btnPlus} onClick={() => setShowDeductModal(true)}>
                + تفاصيل
              </button>
            }
          >
            <div style={S.grid3}>
              <NumField label="خصم نقدي" value={cashDeduction} onChange={v=>{setCashDeduction(v);setSaved(false);}} icon="💸" color="var(--red)" suffix="ج.م" />

              {/* سلفة عادية — تلقائية */}
              <div style={S.field}>
                <label style={{ ...S.fieldLabel, color:'var(--red)' }}>
                  <span style={{ fontSize:14, marginLeft:5 }}>💳</span>
                  خصم سلفة عادية
                  <span style={S.fieldSuffix}>ج.م</span>
                </label>
                <input
                  type="number" min="0"
                  style={{ ...S.input }}
                  value={loanDeduction}
                  onChange={e => { setLoanDeduction(+e.target.value||0); setSaved(false); }}
                />
                {autoLoanDeduct > 0 && (
                  <div style={S.autoTag}>
                    🔄 رُحِّل تلقائياً: {fmtC(autoLoanDeduct)}
                  </div>
                )}
              </div>

              {/* سلفة مؤجلة — تلقائية */}
              <div style={S.field}>
                <label style={{ ...S.fieldLabel, color:'var(--purple)' }}>
                  <span style={{ fontSize:14, marginLeft:5 }}>🔄</span>
                  قسط السلفة المؤجلة
                  <span style={S.fieldSuffix}>ج.م</span>
                </label>
                <input
                  type="number" min="0"
                  style={{ ...S.input }}
                  value={deferredDeduct}
                  onChange={e => { setDeferredDeduct(+e.target.value||0); setSaved(false); }}
                />
                {deferredBalance > 0 && (
                  <div style={{ ...S.autoTag, borderColor:'rgba(167,139,250,0.3)', color:'var(--purple)' }}>
                    🔄 رصيد مؤجل: {fmtC(deferredBalance)} · قسط: {fmtC(autoDeferred)}
                  </div>
                )}
              </div>
            </div>

            {/* تفاصيل إضافية */}
            {deductions.length > 0 && (
              <div style={S.deductSummary}>
                <span style={{ fontSize:12, color:'var(--text2)' }}>📋 خصومات تفصيلية ({deductions.length} بند):</span>
                <span style={{ color:'var(--red)', fontWeight:800, fontFamily:"'Cairo',sans-serif" }}>− {fmtC(deductionsListTotal)}</span>
                <button style={{ ...S.btnGhost, fontSize:11 }} onClick={() => setShowDeductModal(true)}>عرض / تعديل</button>
              </div>
            )}

            <div style={{ ...S.grid3, marginTop:14 }}>
              <ReadField label="إجمالي الخصومات" value={totalDeductions.toFixed(2)} icon="➖" color="var(--red)" suffix="ج.م" highlight />
            </div>
          </Section>

          {/* ════ صافي المرتب ════ */}
          <div style={S.netCard}>
            <div style={S.netLeft}>
              <span style={S.netIcon}>🏦</span>
              <div>
                <div style={S.netLabel}>صافي المرتب</div>
                <div style={S.netCalc}>
                  {fmtC(salaryForDays)} + {fmtC(totalAdditions)} − {fmtC(totalDeductions)}
                </div>
                {payMethod && selectedBranch && (
                  <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
                    {payMethod} · {branches.find(b=>b.id===selectedBranch)?.name || ''}
                  </div>
                )}
              </div>
            </div>
            <span style={{ ...S.netValue, color: netSalary > 0 ? 'var(--green)' : 'var(--red)' }}>
              {fmtC(netSalary)}
            </span>
          </div>

        </div>
      ) : (
        <div style={S.emptyState}>
          <div style={S.emptyIcon}>👤</div>
          <div style={S.emptyTitle}>اختر موظفاً للبدء</div>
          <div style={S.emptySub}>اختر الموظف والشهر وفرع الصرف لبدء عملية إغلاق المرتب</div>
        </div>
      )}

      {/* ══ Modal: تفاصيل الخصومات ══ */}
      {showDeductModal && (
        <DeductionsModal
          deductions={deductions}
          setDeductions={setDeductions}
          onClose={() => setShowDeductModal(false)}
          onChanged={() => setSaved(false)}
        />
      )}

      {/* ══ نافذة الطباعة ══ */}
      {showPrint && employee && (
        <PrintModal
          employee={employee}
          month={selectedMonth}
          branchName={branches.find(b=>b.id===selectedBranch)?.name || ''}
          payMethod={payMethod}
          workDays={workDays} overDays={overDays} absenceDays={absenceDays} netDays={netDays}
          basicSalary={basicSalary} dailyRate={dailyRate} salaryForDays={salaryForDays}
          incentives={incentives} rewards={rewards} totalAdditions={totalAdditions}
          cashDeduction={cashDeduction} loanDeduction={loanDeduction}
          deferredDeduct={deferredDeduct} deductions={deductions}
          deductionsListTotal={deductionsListTotal} totalDeductions={totalDeductions}
          netSalary={netSalary}
          onClose={() => setShowPrint(false)}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  Section
// ══════════════════════════════════════════════════════════════════════
function Section({ icon, title, subtitle, color, action, children }) {
  return (
    <div style={S.section}>
      <div style={{ ...S.sectionHeader, borderRightColor: color }}>
        <div style={S.sectionHLeft}>
          <span style={{ ...S.sectionIcon, color }}>{icon}</span>
          <div>
            <div style={S.sectionTitle}>{title}</div>
            <div style={S.sectionSub}>{subtitle}</div>
          </div>
        </div>
        {action}
      </div>
      <div style={S.sectionBody}>{children}</div>
    </div>
  );
}

// ── حقل إدخال رقمي ──────────────────────────────────────────────────
function NumField({ label, value, onChange, icon, color, suffix }) {
  return (
    <div style={S.field}>
      <label style={{ ...S.fieldLabel, color }}>
        <span style={{ fontSize:14, marginLeft:5 }}>{icon}</span>
        {label}
        {suffix && <span style={S.fieldSuffix}>{suffix}</span>}
      </label>
      <input type="number" min="0" style={S.input} value={value}
        onChange={e => onChange(+e.target.value || 0)} />
    </div>
  );
}

// ── حقل قراءة فقط ───────────────────────────────────────────────────
function ReadField({ label, value, icon, color, suffix, highlight }) {
  return (
    <div style={S.field}>
      <label style={{ ...S.fieldLabel, color }}>
        <span style={{ fontSize:14, marginLeft:5 }}>{icon}</span>
        {label}
        {suffix && <span style={S.fieldSuffix}>{suffix}</span>}
      </label>
      <div style={{
        ...S.readOnly,
        borderColor: color,
        background:  highlight ? `${color}18` : 'var(--surface2)',
        color:       highlight ? color : 'var(--text)',
        fontWeight:  highlight ? 800 : 600,
      }}>
        {value}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  Modal: تفاصيل الخصومات
// ══════════════════════════════════════════════════════════════════════
function DeductionsModal({ deductions, setDeductions, onClose, onChanged }) {
  const empty = { date: new Date().toISOString().slice(0,10), type: DEDUCTION_TYPES[0], amount: 0, reason: '' };
  const [form,   setForm]   = useState(empty);
  const [editId, setEditId] = useState(null);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!form.date)              e.date   = 'مطلوب';
    if (!(pos(form.amount) > 0)) e.amount = 'يجب > 0';
    return e;
  };

  const handleSubmit = () => {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    if (editId) {
      setDeductions(prev => prev.map(d => d.id === editId ? { ...form, id: editId } : d));
      setEditId(null);
    } else {
      setDeductions(prev => [...prev, { ...form, id: Date.now().toString() }]);
    }
    setForm(empty); setErrors({}); onChanged();
  };

  const total = deductions.reduce((s,d) => s + pos(d.amount), 0);

  return (
    <div style={S.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={S.modal}>
        <div style={S.modalHeader}>
          <div>
            <div style={S.modalTitle}>➖ تفاصيل الخصومات</div>
            <div style={S.modalSub}>إضافة وتعديل وحذف بنود الخصم</div>
          </div>
          <button style={S.btnClose} onClick={onClose}>✕</button>
        </div>

        <div style={S.modalForm}>
          <div style={S.grid4}>
            <div style={S.field}>
              <label style={S.fieldLabel}>التاريخ</label>
              <input type="date" style={{ ...S.input, ...(errors.date?{borderColor:'var(--red)'}:{}) }}
                value={form.date} onChange={e => setForm(f=>({...f,date:e.target.value}))} />
              {errors.date && <span style={S.error}>{errors.date}</span>}
            </div>
            <div style={S.field}>
              <label style={S.fieldLabel}>نوع الخصم</label>
              <select style={S.select} value={form.type} onChange={e => setForm(f=>({...f,type:e.target.value}))}>
                {DEDUCTION_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div style={S.field}>
              <label style={S.fieldLabel}>القيمة (ج.م)</label>
              <input type="number" min="0"
                style={{ ...S.input, ...(errors.amount?{borderColor:'var(--red)'}:{}) }}
                value={form.amount} onChange={e => setForm(f=>({...f,amount:+e.target.value||0}))} />
              {errors.amount && <span style={S.error}>{errors.amount}</span>}
            </div>
            <div style={S.field}>
              <label style={S.fieldLabel}>السبب</label>
              <input type="text" style={S.input} value={form.reason} placeholder="اختياري..."
                onChange={e => setForm(f=>({...f,reason:e.target.value}))} />
            </div>
          </div>
          <div style={{ display:'flex', gap:8, marginTop:10 }}>
            <button style={S.btnPrimary} onClick={handleSubmit}>
              {editId ? '💾 حفظ التعديل' : '➕ إضافة'}
            </button>
            {editId && (
              <button style={S.btnOutline} onClick={() => { setForm(empty); setEditId(null); setErrors({}); }}>
                إلغاء
              </button>
            )}
          </div>
        </div>

        <div style={{ overflowX:'auto' }}>
          {deductions.length === 0 ? (
            <div style={{ ...S.emptyState, padding:'24px' }}>
              <div style={S.emptySub}>لا توجد خصومات مضافة بعد</div>
            </div>
          ) : (
            <table style={S.table}>
              <thead>
                <tr style={S.thead}>
                  {['التاريخ','نوع الخصم','القيمة','السبب','إجراء'].map(h => (
                    <th key={h} style={S.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {deductions.map(d => (
                  <tr key={d.id} style={S.tr}>
                    <td style={S.td}>{d.date}</td>
                    <td style={S.td}>
                      <span style={S.typeBadge}>{d.type}</span>
                    </td>
                    <td style={{ ...S.td, color:'var(--red)', fontWeight:800, fontFamily:"'Cairo',sans-serif" }}>
                      − {fmtC(d.amount)}
                    </td>
                    <td style={{ ...S.td, color:'var(--text2)' }}>{d.reason || '—'}</td>
                    <td style={S.td}>
                      <div style={{ display:'flex', gap:6 }}>
                        <button style={S.btnEdit} onClick={() => { setForm({date:d.date,type:d.type,amount:d.amount,reason:d.reason}); setEditId(d.id); }}>✏</button>
                        <button style={S.btnDel}  onClick={() => { setDeductions(prev=>prev.filter(x=>x.id!==d.id)); onChanged(); }}>🗑</button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr style={S.trTotal}>
                  <td colSpan={2} style={{ ...S.td, fontWeight:800 }}>الإجمالي</td>
                  <td style={{ ...S.td, color:'var(--red)', fontWeight:900, fontFamily:"'Cairo',sans-serif" }}>− {fmtC(total)}</td>
                  <td colSpan={2} style={S.td}/>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div style={S.modalFooter}>
          <button style={S.btnPrimary} onClick={onClose}>✓ تم</button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  نافذة الطباعة
// ══════════════════════════════════════════════════════════════════════
function PrintModal({ employee, month, branchName, payMethod,
  workDays, overDays, absenceDays, netDays,
  basicSalary, dailyRate, salaryForDays,
  incentives, rewards, totalAdditions,
  cashDeduction, loanDeduction, deferredDeduct,
  deductions, deductionsListTotal, totalDeductions,
  netSalary, onClose }) {

  const printRef = useRef();

  const monthLabel = (() => {
    const [y, m] = month.split('-');
    return `${ARABIC_MONTHS[+m-1]} ${y}`;
  })();

  const handlePrint = () => {
    const win = window.open('', '_blank');
    win.document.write(`
      <html dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>مفردة مرتب — ${employee.name}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
          *{box-sizing:border-box;margin:0;padding:0}
          body{font-family:'Cairo',sans-serif;color:#0f172a;padding:24px;direction:rtl}
          h1{font-size:20px;font-weight:900;color:#1e40af}
          .sec{font-size:13px;font-weight:800;color:#1e40af;border-bottom:2px solid #bfdbfe;padding-bottom:6px;margin:16px 0 8px}
          table{width:100%;border-collapse:collapse;font-size:12px}
          th{background:#eff6ff;color:#1e40af;font-weight:800;padding:7px 10px;text-align:right;border:1px solid #bfdbfe}
          td{padding:7px 10px;border:1px solid #e5e7eb}
          .g{color:#16a34a;font-weight:800}.r{color:#dc2626;font-weight:800}
          .net{background:#eff6ff;border:2px solid #2563eb;border-radius:10px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;margin-top:16px}
          .net-l{font-size:16px;font-weight:900;color:#1e40af}
          .net-v{font-size:30px;font-weight:900;color:#16a34a}
          .grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
          .info{padding:10px 14px;background:#f8faff;border:1px solid #bfdbfe;border-radius:8px;margin-bottom:14px}
          .row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #f1f5f9;font-size:12px}
          .lbl{color:#6b7280}.val{font-weight:700}
          .tot-row{background:#f8faff}.tot-val{font-weight:900}
        </style>
      </head>
      <body>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #bfdbfe;padding-bottom:14px;margin-bottom:16px">
          <div><h1>💼 مفردة مرتب</h1><div style="font-size:11px;color:#6b7280;margin-top:3px">Costify POS — Payroll Closing</div></div>
          <div style="text-align:left"><div style="font-size:15px;font-weight:800">${monthLabel}</div><div style="font-size:11px;color:#9ca3af">${new Date().toLocaleDateString('ar-EG')}</div></div>
        </div>
        <div class="info">
          <div class="row"><span class="lbl">الموظف</span><span class="val">${employee.name}</span></div>
          <div class="row"><span class="lbl">الوظيفة</span><span class="val">${employee.job}</span></div>
          <div class="row"><span class="lbl">كود الموظف</span><span class="val">${employee.id}</span></div>
          <div class="row"><span class="lbl">فرع الصرف</span><span class="val">${branchName || '—'}</span></div>
          <div class="row"><span class="lbl">طريقة الدفع</span><span class="val">${payMethod || '—'}</span></div>
        </div>
        <div class="grid2">
          <div>
            <div class="sec">📅 تفاصيل الأيام</div>
            <div class="row"><span class="lbl">أيام العمل</span><span class="val">${workDays} يوم</span></div>
            <div class="row"><span class="lbl">أيام الأوفر</span><span class="val">${overDays} يوم</span></div>
            <div class="row"><span class="lbl">أيام الغياب</span><span class="val">${absenceDays} يوم</span></div>
            <div class="row"><span class="lbl">صافي الأيام</span><span class="val">${netDays} يوم</span></div>
          </div>
          <div>
            <div class="sec">💰 تفاصيل المرتب</div>
            <div class="row"><span class="lbl">المرتب الأساسي</span><span class="val">${fmtC(basicSalary)}</span></div>
            <div class="row"><span class="lbl">الأجر اليومي</span><span class="val">${fmtC(dailyRate)}</span></div>
            <div class="row"><span class="lbl">مرتب الأيام</span><span class="val">${fmtC(salaryForDays)}</span></div>
          </div>
        </div>
        <div class="grid2" style="margin-top:14px">
          <div>
            <div class="sec" style="color:#16a34a;border-color:#bbf7d0">➕ الإضافات</div>
            <div class="row"><span class="lbl">حوافز</span><span class="val g">${fmtC(incentives)}</span></div>
            <div class="row"><span class="lbl">مكافآت</span><span class="val g">${fmtC(rewards)}</span></div>
            <div class="row tot-row"><span class="lbl">الإجمالي</span><span class="tot-val g">${fmtC(totalAdditions)}</span></div>
          </div>
          <div>
            <div class="sec" style="color:#dc2626;border-color:#fecaca">➖ الخصومات</div>
            <div class="row"><span class="lbl">خصم نقدي</span><span class="val r">${fmtC(cashDeduction)}</span></div>
            <div class="row"><span class="lbl">خصم سلفة</span><span class="val r">${fmtC(loanDeduction)}</span></div>
            <div class="row"><span class="lbl">قسط مؤجل</span><span class="val r">${fmtC(deferredDeduct)}</span></div>
            ${deductionsListTotal > 0 ? `<div class="row"><span class="lbl">خصومات إضافية</span><span class="val r">${fmtC(deductionsListTotal)}</span></div>` : ''}
            <div class="row tot-row"><span class="lbl">الإجمالي</span><span class="tot-val r">${fmtC(totalDeductions)}</span></div>
          </div>
        </div>
        ${deductions.length > 0 ? `
        <div class="sec" style="margin-top:14px;color:#dc2626;border-color:#fecaca">📋 تفاصيل بنود الخصم</div>
        <table><thead><tr><th>التاريخ</th><th>نوع الخصم</th><th>القيمة</th><th>السبب</th></tr></thead>
        <tbody>${deductions.map(d=>`<tr><td>${d.date}</td><td>${d.type}</td><td class="r">− ${fmtC(d.amount)}</td><td style="color:#6b7280">${d.reason||'—'}</td></tr>`).join('')}</tbody>
        </table>` : ''}
        <div class="net">
          <div class="net-l">💰 صافي المرتب</div>
          <div class="net-v">${fmtC(netSalary)}</div>
        </div>
      </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  return (
    <div style={S.overlay}>
      <div style={{ ...S.modal, maxWidth:780 }}>
        <div style={S.modalHeader}>
          <div>
            <div style={S.modalTitle}>🖨️ مفردة المرتب — {employee.name}</div>
            <div style={S.modalSub}>{monthLabel} · {branchName || '—'} · {payMethod || '—'}</div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <button style={S.btnPrimary} onClick={handlePrint}>🖨️ طباعة / PDF</button>
            <button style={S.btnClose} onClick={onClose}>✕</button>
          </div>
        </div>

        {/* معاينة مبسطة */}
        <div ref={printRef} style={{ padding:'20px 24px' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:14 }}>
            <InfoBox title="📅 الأيام" rows={[
              ['أيام العمل', workDays + ' يوم'],
              ['أيام الأوفر', overDays + ' يوم'],
              ['أيام الغياب', absenceDays + ' يوم'],
              ['صافي الأيام', netDays + ' يوم'],
            ]} />
            <InfoBox title="💰 المرتب" rows={[
              ['المرتب الأساسي', fmtC(basicSalary)],
              ['الأجر اليومي', fmtC(dailyRate)],
              ['مرتب الأيام', fmtC(salaryForDays)],
            ]} />
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:14 }}>
            <InfoBox title="➕ الإضافات" rows={[
              ['حوافز', fmtC(incentives)],
              ['مكافآت', fmtC(rewards)],
              ['الإجمالي', fmtC(totalAdditions)],
            ]} accentColor="#16a34a" />
            <InfoBox title="➖ الخصومات" rows={[
              ['خصم نقدي', fmtC(cashDeduction)],
              ['خصم سلفة', fmtC(loanDeduction)],
              ['قسط مؤجل', fmtC(deferredDeduct)],
              ['الإجمالي', fmtC(totalDeductions)],
            ]} accentColor="#dc2626" />
          </div>
          {/* صافي */}
          <div style={{ background:'var(--surface2)', border:'2px solid var(--accent)', borderRadius:10, padding:'16px 20px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ fontSize:16, fontWeight:900, color:'var(--text)' }}>💰 صافي المرتب</span>
            <span style={{ fontSize:28, fontWeight:900, color:'var(--green)', fontFamily:"'Cairo',sans-serif" }}>{fmtC(netSalary)}</span>
          </div>
        </div>

        <div style={S.modalFooter}>
          <button style={S.btnPrimary} onClick={handlePrint}>🖨️ طباعة / تصدير PDF</button>
          <button style={{ ...S.btnOutline, marginRight:8 }} onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}

function InfoBox({ title, rows, accentColor }) {
  return (
    <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
      <div style={{ padding:'8px 14px', background:'var(--surface2)', borderBottom:'1px solid var(--border)', fontSize:12, fontWeight:800, color: accentColor || 'var(--text2)' }}>
        {title}
      </div>
      <div style={{ padding:'4px 0' }}>
        {rows.map(([l,v]) => (
          <div key={l} style={{ display:'flex', justifyContent:'space-between', padding:'6px 14px', borderBottom:'1px solid var(--border)', fontSize:12 }}>
            <span style={{ color:'var(--text3)' }}>{l}</span>
            <span style={{ fontWeight:700, color: accentColor || 'var(--text)' }}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  Styles
// ══════════════════════════════════════════════════════════════════════
const S = {
  page:       { padding:'24px', direction:'rtl', fontFamily:"'Cairo',sans-serif", maxWidth:960, margin:'0 auto' },
  pageHeader: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20, flexWrap:'wrap', gap:12 },
  pageTitleRow:{ display:'flex', alignItems:'center', gap:10, marginBottom:4 },
  pageIcon:   { fontSize:26 },
  pageTitle:  { fontSize:22, fontWeight:900, color:'var(--text)', margin:0 },
  pageSub:    { fontSize:11, color:'var(--text3)', margin:0, fontFamily:"'Cairo',sans-serif" },
  savedBadge: { fontSize:11, fontWeight:800, color:'var(--green)', background:'rgba(31,212,160,0.1)', border:'1px solid rgba(31,212,160,0.3)', borderRadius:20, padding:'3px 10px' },
  headerBtns: { display:'flex', gap:8, alignItems:'center' },

  selectorCard: { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:'18px', marginBottom:18 },
  selectorGrid: { display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:14, alignItems:'start' },

  balanceBox: { display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:6, marginTop:6, padding:'7px 12px', borderRadius:8, border:'1px solid', fontSize:12 },

  empInfo:     { marginTop:14, padding:'10px 14px', background:'rgba(91,164,245,0.06)', border:'1px solid rgba(91,164,245,0.15)', borderRadius:8 },
  empInfoName: { fontSize:13, fontWeight:800, color:'var(--blue)' },
  empInfoMeta: { fontSize:11, color:'var(--text3)', marginTop:2 },
  infoBadgeRed:    { fontSize:11, fontWeight:700, color:'var(--red)',    background:'rgba(240,82,82,0.08)',   border:'1px solid rgba(240,82,82,0.2)',   borderRadius:12, padding:'2px 10px' },
  infoBadgePurple: { fontSize:11, fontWeight:700, color:'var(--purple)', background:'rgba(167,139,250,0.08)',border:'1px solid rgba(167,139,250,0.2)', borderRadius:12, padding:'2px 10px' },
  infoBadgeOrange: { fontSize:11, fontWeight:700, color:'var(--orange)', background:'rgba(251,146,60,0.08)', border:'1px solid rgba(251,146,60,0.2)',  borderRadius:12, padding:'2px 10px' },

  autoTag: { fontSize:10, color:'var(--red)', marginTop:4, padding:'4px 8px', background:'rgba(240,82,82,0.06)', border:'1px solid rgba(240,82,82,0.2)', borderRadius:6, display:'flex', justifyContent:'space-between' },

  body:   { display:'flex', flexDirection:'column', gap:14 },
  section:{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, overflow:'hidden' },
  sectionHeader: { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 18px', borderBottom:'1px solid var(--border)', borderRight:'4px solid', background:'var(--surface2)' },
  sectionHLeft:  { display:'flex', alignItems:'center', gap:10 },
  sectionIcon:   { fontSize:18 },
  sectionTitle:  { fontSize:14, fontWeight:800, color:'var(--text)' },
  sectionSub:    { fontSize:11, color:'var(--text3)', marginTop:2, fontFamily:"'Cairo',sans-serif" },
  sectionBody:   { padding:'16px 18px' },

  grid3: { display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:14 },
  grid4: { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14 },

  field:      { display:'flex', flexDirection:'column', gap:4 },
  fieldLabel: { fontSize:11, fontWeight:800, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'0.04em', display:'flex', alignItems:'center', flexWrap:'wrap', gap:2 },
  fieldSuffix:{ fontSize:9, color:'var(--text3)', marginRight:4, fontWeight:400, textTransform:'none' },

  input:  { width:'100%', padding:'8px 12px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:8, color:'var(--text)', fontSize:13, fontFamily:"'Cairo',sans-serif", outline:'none', direction:'rtl' },
  select: { width:'100%', padding:'8px 12px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:8, color:'var(--text)', fontSize:13, fontFamily:"'Cairo',sans-serif", outline:'none', cursor:'pointer', direction:'rtl' },
  readOnly: { width:'100%', padding:'8px 12px', border:'1px solid', borderRadius:8, fontSize:14, fontFamily:"'Cairo',sans-serif", textAlign:'center' },

  deductSummary: { display:'flex', alignItems:'center', gap:12, marginTop:10, padding:'8px 12px', background:'rgba(240,82,82,0.05)', border:'1px solid rgba(240,82,82,0.15)', borderRadius:8, flexWrap:'wrap' },

  netCard:  { background:'var(--surface)', border:'2px solid var(--accent)', borderRadius:14, padding:'22px 28px', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:16 },
  netLeft:  { display:'flex', alignItems:'center', gap:14 },
  netIcon:  { fontSize:32 },
  netLabel: { fontSize:18, fontWeight:900, color:'var(--text)' },
  netCalc:  { fontSize:11, color:'var(--text3)', marginTop:4, fontFamily:"'Cairo',sans-serif" },
  netValue: { fontSize:36, fontWeight:900, fontFamily:"'Cairo',sans-serif", letterSpacing:'-1px' },

  emptyState: { textAlign:'center', padding:'48px 24px', color:'var(--text3)' },
  emptyIcon:  { fontSize:40, marginBottom:12, opacity:0.4 },
  emptyTitle: { fontSize:15, fontWeight:700, color:'var(--text2)', marginBottom:8 },
  emptySub:   { fontSize:12 },

  btnPrimary: { padding:'8px 20px', background:'var(--accent)', border:'none', borderRadius:8, color:'#fff', fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, cursor:'pointer', whiteSpace:'nowrap' },
  btnOutline: { padding:'7px 16px', background:'transparent', border:'1px solid var(--border2)', borderRadius:8, color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700, cursor:'pointer', whiteSpace:'nowrap' },
  btnGhost:   { padding:'4px 10px', background:'transparent', border:'1px solid var(--border)', borderRadius:6, color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700, cursor:'pointer' },
  btnPlus:    { padding:'5px 14px', background:'rgba(240,82,82,0.1)', border:'1px solid rgba(240,82,82,0.3)', borderRadius:8, color:'var(--red)', fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:800, cursor:'pointer' },
  btnClose:   { padding:'6px 12px', background:'transparent', border:'1px solid var(--border)', borderRadius:8, color:'var(--text3)', cursor:'pointer', fontSize:16, fontFamily:"'Cairo',sans-serif" },
  btnEdit:    { padding:'4px 8px', background:'rgba(91,164,245,0.1)', border:'1px solid rgba(91,164,245,0.2)', borderRadius:6, cursor:'pointer', fontSize:12 },
  btnDel:     { padding:'4px 8px', background:'rgba(240,82,82,0.1)', border:'1px solid rgba(240,82,82,0.2)', borderRadius:6, cursor:'pointer', fontSize:12 },
  error:      { fontSize:10, color:'var(--red)', marginTop:2 },

  overlay: { position:'fixed', inset:0, background:'rgba(0,0,0,0.75)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 },
  modal:   { background:'var(--surface)', border:'1px solid var(--border)', borderRadius:16, width:'100%', maxWidth:720, maxHeight:'90vh', overflowY:'auto', direction:'rtl', fontFamily:"'Cairo',sans-serif" },
  modalHeader: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', padding:'18px 24px', borderBottom:'1px solid var(--border)', background:'var(--surface2)', borderRadius:'16px 16px 0 0', position:'sticky', top:0, zIndex:1 },
  modalTitle:  { fontSize:16, fontWeight:900, color:'var(--text)' },
  modalSub:    { fontSize:11, color:'var(--text3)', marginTop:3, fontFamily:"'Cairo',sans-serif" },
  modalForm:   { padding:'16px 24px', borderBottom:'1px solid var(--border)', background:'var(--surface2)' },
  modalFooter: { padding:'14px 24px', display:'flex', justifyContent:'flex-end', borderTop:'1px solid var(--border)' },

  table:   { width:'100%', borderCollapse:'collapse', fontSize:12, minWidth:500 },
  thead:   { background:'var(--surface3)' },
  th:      { padding:'10px 14px', textAlign:'right', fontWeight:800, fontSize:11, color:'var(--text2)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap' },
  tr:      { borderBottom:'1px solid var(--border)' },
  trTotal: { background:'var(--surface3)', borderTop:'2px solid var(--border2)' },
  td:      { padding:'10px 14px', color:'var(--text)', verticalAlign:'middle' },
  typeBadge:{ display:'inline-block', padding:'2px 8px', background:'rgba(240,82,82,0.1)', border:'1px solid rgba(240,82,82,0.2)', borderRadius:10, fontSize:11, color:'var(--red)', fontWeight:700 },
};

const PayrollClosingSafe = withErrorBoundary(PayrollClosing, 'PayrollClosing');
export default PayrollClosingSafe;
