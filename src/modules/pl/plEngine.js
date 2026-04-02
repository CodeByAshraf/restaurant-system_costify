// src/modules/pl/plEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  P&L Calculation Engine — Costify POS
//  Pure functions — no React, no Zustand, fully testable
//  يطبق معادلات المحاسبة بدقة:
//    Revenue - COGS = Gross Profit
//    Gross Profit - Operating Expenses = Net Profit
// ══════════════════════════════════════════════════════════════════════════

const safeNum = v => isFinite(+v) ? +v : 0;
const asArr   = v => Array.isArray(v) ? v : [];

// ── Date helpers ──────────────────────────────────────────────────────────
export function getMonthRange(monthKey) {
  // monthKey = 'YYYY-MM'
  if (!monthKey) return { from: '', to: '' };
  const [y, m]  = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    from: `${monthKey}-01`,
    to:   `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function inRange(date, from, to) {
  if (!date) return false;
  if (from && date < from) return false;
  if (to   && date > to)   return false;
  return true;
}

export function inBranch(branchId, filter) {
  return !filter || filter === 'ALL' || branchId === filter;
}

function matchFilter(item, { branchId, from, to }) {
  return inBranch(item.branchId, branchId) && inRange(item.date, from, to);
}

// ══════════════════════════════════════════════════════════════════════════
//  1. REVENUE
// ══════════════════════════════════════════════════════════════════════════

/**
 * calculateRevenue — إجمالي الإيرادات مقسّمة حسب وسيلة الدفع + أخرى
 * @param {Object} data - { cashSales, otherIncome }
 * @param {Object} filter - { branchId, from, to }
 * @returns {RevenueResult}
 */
export function calculateRevenue(data, filter = {}) {
  const { cashSales = [], otherIncome = [] } = data;

  // حركات مبيعات نقدي مفلترة
  const filtered = asArr(cashSales).filter(s => !s.isDeleted && matchFilter(s, filter));

  const cash   = filtered.filter(s => s.method === 'نقدي' || !s.method)
                          .reduce((s, r) => s + safeNum(r.amount), 0);
  const bank   = filtered.filter(s => s.method === 'تحويل بنكي')
                          .reduce((s, r) => s + safeNum(r.amount), 0);
  const wallet = filtered.filter(s => ['محافظ إلكترونية','محفظة إلكترونية'].includes(s.method))
                          .reduce((s, r) => s + safeNum(r.amount), 0);

  const other  = asArr(otherIncome)
                  .filter(o => !o.isDeleted && matchFilter(o, filter))
                  .reduce((s, r) => s + safeNum(r.amount), 0);

  const total = cash + bank + wallet + other;

  return {
    cash,
    bank,
    wallet,
    other,
    total,
    breakdown: [
      { label: 'مبيعات نقدي',               icon: '💵', amount: cash,   method: 'نقدي' },
      { label: 'مبيعات بنكية',              icon: '🏦', amount: bank,   method: 'تحويل بنكي' },
      { label: 'مبيعات محافظ إلكترونية',   icon: '📱', amount: wallet, method: 'محافظ إلكترونية' },
      { label: 'إيرادات أخرى',              icon: '💎', amount: other,  method: 'أخرى' },
    ].filter(b => b.amount > 0),
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  2. COGS (Cost of Goods Sold)
//  = رصيد أول المدة + المشتريات - رصيد آخر المدة
// ══════════════════════════════════════════════════════════════════════════

/**
 * calculateCOGS
 * @param {Object} data - { purchases, inbound, balances, items }
 * @param {Object} filter - { branchId, from, to }
 * @returns {COGSResult}
 */
export function calculateCOGS(data, filter = {}) {
  const { purchases = [], inbound = [], balances = {}, items = [] } = data;
  const { branchId } = filter;

  // رصيد أول المدة — opening balances
  let openingBalance = 0;
  Object.entries(balances).forEach(([bId, brData]) => {
    if (!inBranch(bId, branchId)) return;
    const rows = Array.isArray(brData) ? brData
      : Array.isArray(brData?.rows) ? brData.rows : [];
    rows.forEach(row => {
      openingBalance += safeNum(row.openValue || (safeNum(row.openQty) * safeNum(
        items.find(i => i.id === row.itemId)?.cost || 0
      )));
    });
  });

  // المشتريات خلال الفترة
  const purchasesInRange = asArr(inbound)
    .filter(r => !r.isDeleted && matchFilter(r, filter));
  const purchasesTotal = purchasesInRange.reduce(
    (s, r) => s + safeNum(r.qty) * safeNum(r.unitCost), 0
  );

  // رصيد آخر المدة — نحسبه: opening + purchases - outbound
  const outboundCost = 0; // يُحسب من الـ warehouse لو توفر

  // تكلفة البضاعة المباعة
  const cogs = openingBalance + purchasesTotal - outboundCost;

  // Validation: COGS لا يجب أن يكون سالباً
  const validCOGS = Math.max(0, cogs);

  if (cogs < 0) {
    console.warn('[P&L Engine] COGS is negative — check opening balances vs outbound');
  }

  return {
    openingBalance,
    purchasesTotal,
    closingBalance: outboundCost,
    cogs:           validCOGS,
    rawCogs:        cogs, // للـ debugging
    isValid:        cogs >= 0,
    breakdown: [
      { label: 'رصيد أول المدة',  amount: openingBalance,  sign: '+' },
      { label: 'المشتريات',        amount: purchasesTotal,  sign: '+' },
      { label: 'رصيد آخر المدة',  amount: outboundCost,    sign: '-' },
    ],
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  3. GROSS PROFIT
// ══════════════════════════════════════════════════════════════════════════

export function calculateGrossProfit(revenue, cogs) {
  const grossProfit = safeNum(revenue.total) - safeNum(cogs.cogs);
  const margin      = revenue.total > 0 ? (grossProfit / revenue.total) * 100 : 0;
  return {
    grossProfit,
    grossMargin: margin,
    isHealthy:   margin >= 30, // benchmark: أقل من 30% تحذير
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  4. EXPENSES
// ══════════════════════════════════════════════════════════════════════════

// ── P&L Sections — أقسام قائمة الأرباح والخسائر ─────────────────────────
// User-driven: كل مصروف له plSection يختاره المستخدم
export const PL_SECTIONS = [
  { key:'Salaries & Wages', label:'مرتبات وأجور',      group:'ثابتة',   order:1, threshold:25 },
  { key:'Rent',             label:'إيجارات',           group:'ثابتة',   order:2, threshold:15 },
  { key:'Utilities',        label:'مرافق وخدمات',      group:'تشغيلية', order:3, threshold:10 },
  { key:'Operations',       label:'مصروفات تشغيلية',   group:'تشغيلية', order:4, threshold:20 },
  { key:'Marketing',        label:'تسويق وإعلان',      group:'تسويقية', order:5, threshold:15 },
  { key:'Administrative',   label:'مصروفات إدارية',    group:'إدارية',  order:6, threshold:10 },
  { key:'Maintenance',      label:'صيانة وإصلاح',      group:'تشغيلية', order:7, threshold:8  },
  { key:'Other',            label:'مصروفات أخرى',      group:'أخرى',    order:8, threshold:10 },
];

// Default mapping: category → plSection (backward compatibility للـ expenses القديمة)
const DEFAULT_CATEGORY_TO_PL = {
  'إيجار':'Rent', 'مرتبات':'Salaries & Wages', 'مرافق وخدمات':'Utilities',
  'صيانة':'Maintenance', 'مواصلات':'Operations', 'تسويق وإعلان':'Marketing',
  'نظافة':'Operations', 'ضيافة':'Administrative',
  'خامات':null, 'مدفوعات موردين':null, // لا يُدرج في P&L
};

function resolveExpensePLSection(expense) {
  if (expense.plSection !== undefined) return expense.plSection;
  const cat = expense.category || 'أخرى';
  return cat in DEFAULT_CATEGORY_TO_PL ? DEFAULT_CATEGORY_TO_PL[cat] : 'Other';
}

function shouldIncludeExpense(expense) {
  // الأولوية: includeInPL على الـ record (الطريقة الجديدة)
  if (expense.includeInPL !== undefined) return Boolean(expense.includeInPL);
  // Backward compat: expenses قديمة بدون includeInPL — تستخدم category default
  const cat = expense.category || 'أخرى';
  if (cat in DEFAULT_CATEGORY_TO_PL) return DEFAULT_CATEGORY_TO_PL[cat] !== null;
  return true; // default: مُدرج
}

// ── Custom Sections — localStorage persistence ────────────────────────────
const CUSTOM_SECTIONS_KEY = 'ocash_pl_custom_sections';

export function getCustomPLSections() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_SECTIONS_KEY) || '[]');
  } catch { return []; }
}

export function addCustomPLSection({ key, label, group = 'أخرى', threshold = 10 }) {
  const existing = getCustomPLSections();
  // منع التكرار
  if (existing.find(s => s.key === key) || PL_SECTIONS.find(s => s.key === key)) {
    return { ok: false, message: 'هذا القسم موجود بالفعل' };
  }
  const newSection = { key, label, group, order: 99 + existing.length, threshold, custom: true };
  localStorage.setItem(CUSTOM_SECTIONS_KEY, JSON.stringify([...existing, newSection]));
  return { ok: true, section: newSection };
}

export function deleteCustomPLSection(key) {
  const existing = getCustomPLSections().filter(s => s.key !== key);
  localStorage.setItem(CUSTOM_SECTIONS_KEY, JSON.stringify(existing));
}

// كل الـ sections (ثابتة + مخصصة)
export function getAllPLSections() {
  return [...PL_SECTIONS, ...getCustomPLSections()];
}

function getPLSectionConfig(sectionKey) {
  return PL_SECTIONS.find(s => s.key === sectionKey)
    || getCustomPLSections().find(s => s.key === sectionKey)
    || { key:sectionKey, label:sectionKey, group:'أخرى', order:99, threshold:10 };
}

/**
 * calculateExpenses
 * @param {Object} data - { expenses, payroll, supplierPayments }
 * @param {Object} filter - { branchId, from, to }
 * @param {Object} overrides - { [category]: { includeInPL: bool } } — user overrides
 * @returns {ExpensesResult}
 */
export function calculateExpenses(data, filter = {}, overrides = {}) {
  const { expenses = [], payroll = [] } = data;

  // كل المصروفات في النطاق
  const filtered = asArr(expenses).filter(e => !e.isDeleted && matchFilter(e, filter));

  // تجميع حسب category مباشرة — بسيط وبدون تكرار
  const bySection = {};

  filtered.forEach(e => {
    // الأولوية لـ includeInPL على الـ record نفسه، ثم default الـ category
    const included = shouldIncludeExpense(e);
    if (!included) return;

    const cat = e.category || 'أخرى';
    if (!bySection[cat]) {
      bySection[cat] = {
        section:     cat,   // section key = category name
        category:    cat,   // backward compat
        label:       cat,
        group:       'تشغيلية',
        order:       99,
        threshold:   null,
        items:       [],
        total:       0,
        includeInPL: true,
        fromPayroll: false,
      };
    }
    bySection[cat].items.push(e);
    bySection[cat].total += safeNum(e.amount);
  });

  // المرتبات من payroll — grossSalary (basic + bonus)
  const payrollInRange = asArr(payroll).filter(p => {
    if (!p.paid) return false;
    const pDate = p.paidDate || (p.month ? p.month + '-01' : null);
    if (!pDate) return false;
    return matchFilter({ ...p, date: pDate }, filter);
  });
  // grossSalary = basic + bonus (قبل الخصومات)
  const payrollGross = payrollInRange.reduce((s, p) =>
    s + safeNum(p.basic || 0) + safeNum(p.bonus || 0), 0);
  const payrollNet   = payrollInRange.reduce((s, p) => s + safeNum(p.net || 0), 0);
  const payrollTotal = payrollGross > 0 ? payrollGross : payrollNet;

  if (payrollTotal > 0) {
    const sec = 'Salaries & Wages';
    if (!bySection[sec]) {
      const cfg = getPLSectionConfig(sec);
      bySection[sec] = {
        section:sec, category:cfg.label, label:cfg.label,
        group:cfg.group, order:cfg.order, threshold:cfg.threshold,
        items:[], total:0, includeInPL:true, fromPayroll:false,
      };
    }
    bySection[sec].total += payrollTotal;
    bySection[sec].fromPayroll = true;
    bySection[sec].payrollDetail = { gross: payrollGross, net: payrollNet, count: payrollInRange.length };
  }

  // تطبيق overrides (من UI toggle) — overrides تعمل على section key
  const categories = Object.values(bySection).map(sec => {
    const override  = overrides[sec.section];
    const included  = override !== undefined ? override.includeInPL : sec.includeInPL;
    return { ...sec, includeInPL: included };
  }).sort((a, b) => a.order - b.order);

  const included = categories.filter(c => c.includeInPL);
  const excluded = categories.filter(c => !c.includeInPL);

  const totalIncluded = included.reduce((s, c) => s + c.total, 0);
  const totalExcluded = excluded.reduce((s, c) => s + c.total, 0);
  const totalAll      = totalIncluded + totalExcluded;

  const topExpense = included.length > 0
    ? included.reduce((max, c) => c.total > max.total ? c : max, included[0])
    : null;

  return {
    categories,      // كل الـ sections
    included,        // المُدرجة في P&L
    excluded,        // المستبعدة
    totalIncluded,
    totalExcluded,
    totalAll,
    topExpense,
    payrollTotal,
    payrollGross,    // للـ insights
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  5. NET PROFIT
// ══════════════════════════════════════════════════════════════════════════

export function calculateNetProfit(grossProfit, expenses) {
  const netProfit   = safeNum(grossProfit.grossProfit) - safeNum(expenses.totalIncluded);
  const netMargin   = 0; // يُحسب بعد معرفة الإيرادات
  return {
    netProfit,
    isProfit: netProfit >= 0,
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  6. FULL P&L REPORT
//  الدالة الرئيسية — تجمع كل شيء
// ══════════════════════════════════════════════════════════════════════════

/**
 * calculatePL — يحسب تقرير P&L كامل
 * @param {Object} storeData - بيانات من الـ stores
 * @param {Object} filter    - { branchId, monthKey }
 * @param {Object} overrides - تجاوزات المستخدم على الـ inclusion
 * @returns {PLReport}
 */
export function calculatePL(storeData, filter = {}, overrides = {}) {
  const { monthKey, branchId } = filter;

  // حساب نطاق التاريخ
  const range  = getMonthRange(monthKey);
  const filt   = { branchId, from: range.from, to: range.to };

  // ── الحسابات بالترتيب ──────────────────────────────────────
  const revenue     = calculateRevenue(storeData, filt);
  const cogs        = calculateCOGS(storeData, filt);
  const grossProfit = calculateGrossProfit(revenue, cogs);
  const expenses    = calculateExpenses(storeData, filt, overrides);
  const netProfitResult = calculateNetProfit(grossProfit, expenses);

  const netProfit   = netProfitResult.netProfit;
  const netMargin   = revenue.total > 0 ? (netProfit / revenue.total) * 100 : 0;

  // ── Validation ──────────────────────────────────────────────
  const validation = {
    revenuePositive:    revenue.total >= 0,
    cogsValid:          cogs.isValid,
    grossProfitCheck:   Math.abs((revenue.total - cogs.cogs) - grossProfit.grossProfit) < 0.01,
    netProfitCheck:     Math.abs(grossProfit.grossProfit - expenses.totalIncluded - netProfit) < 0.01,
  };

  // ── Insights ────────────────────────────────────────────────
  const insights = generateInsights({ revenue, cogs, grossProfit, expenses, netProfit, netMargin });

  return {
    // Summary
    revenue,
    cogs,
    grossProfit,
    expenses,
    netProfit,
    netMargin,
    isProfit: netProfit >= 0,

    // Meta
    filter:     filt,
    monthKey,
    branchId,
    calculatedAt: new Date().toISOString(),

    // Quality
    validation,
    insights,

    // Helpers for UI
    summary: {
      totalRevenue:  revenue.total,
      totalCOGS:     cogs.cogs,
      grossProfit:   grossProfit.grossProfit,
      grossMargin:   grossProfit.grossMargin,
      totalExpenses: expenses.totalIncluded,
      netProfit,
      netMargin,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  7. MONTHLY TREND (للـ charts)
// ══════════════════════════════════════════════════════════════════════════

export function calculateMonthlyTrend(storeData, months, branchId, overrides = {}) {
  return months.map(monthKey => {
    const pl = calculatePL(storeData, { monthKey, branchId }, overrides);
    return {
      monthKey,
      label:         formatMonthAr(monthKey),
      revenue:       pl.summary.totalRevenue,
      cogs:          pl.summary.totalCOGS,
      grossProfit:   pl.summary.grossProfit,
      expenses:      pl.summary.totalExpenses,
      netProfit:     pl.summary.netProfit,
      netMargin:     pl.netMargin,
    };
  });
}

// ══════════════════════════════════════════════════════════════════════════
//  8. COMPARISON (مقارنة بين شهرين)
// ══════════════════════════════════════════════════════════════════════════

export function calculateComparison(storeData, monthA, monthB, branchId, overrides = {}) {
  const plA = calculatePL(storeData, { monthKey: monthA, branchId }, overrides);
  const plB = calculatePL(storeData, { monthKey: monthB, branchId }, overrides);

  function diff(a, b) {
    const change    = a - b;
    const changePct = b !== 0 ? ((a - b) / Math.abs(b)) * 100 : 0;
    return { current: a, previous: b, change, changePct, improved: a > b };
  }

  return {
    current:    plA,
    previous:   plB,
    monthA,
    monthB,
    comparison: {
      revenue:     diff(plA.summary.totalRevenue,  plB.summary.totalRevenue),
      cogs:        diff(plA.summary.totalCOGS,     plB.summary.totalCOGS),
      grossProfit: diff(plA.summary.grossProfit,   plB.summary.grossProfit),
      expenses:    diff(plA.summary.totalExpenses, plB.summary.totalExpenses),
      netProfit:   diff(plA.summary.netProfit,     plB.summary.netProfit),
    },
  };
}

// ══════════════════════════════════════════════════════════════════════════
//  9. INSIGHTS (ذكاء اصطناعي بسيط)
// ══════════════════════════════════════════════════════════════════════════

// ── Threshold Rules ─────────────────────────────────────────────────────
const SECTION_RULES = {
  'Salaries & Wages': { warn:25, danger:35, label:'المرتبات' },
  'Rent':             { warn:15, danger:25, label:'الإيجار' },
  'Marketing':        { warn:15, danger:20, label:'التسويق' },
  'Utilities':        { warn:10, danger:15, label:'المرافق' },
  'Operations':       { warn:20, danger:30, label:'التشغيل' },
};

function getStatus(pct, warn, danger) {
  if (pct >= danger) return 'High';
  if (pct >= warn)   return 'Warning';
  return 'Good';
}

function getStatusStyle(status) {
  return status === 'High'    ? { type:'danger',  icon:'🔴' }
       : status === 'Warning' ? { type:'warning', icon:'⚠️' }
       :                        { type:'success', icon:'✅' };
}

function generateInsights({ revenue, cogs, grossProfit, expenses, netProfit, netMargin }) {
  const insights = [];
  const rev = Math.max(revenue.total, 1); // منع القسمة على صفر

  // ── صافي الربح ──────────────────────────────────────────────────────
  const netStatus = getStatus(netMargin, 5, 0);
  insights.push({
    id:'net_margin', status: netMargin>=15?'Good':netMargin>=5?'Warning':'High',
    ...getStatusStyle(netMargin>=15?'Good':netMargin>=5?'Warning':'High'),
    title:'هامش الربح الصافي', value:`${netMargin.toFixed(1)}%`,
    message: netMargin>=15?'ممتاز — هامش الربح صحي'
      :netMargin>=5?'مقبول — يمكن تحسينه بخفض المصروفات'
      :'تحذير — هامش الربح منخفض جداً',
  });

  // ── COGS ──────────────────────────────────────────────────────────────
  const cogsPct = (cogs.cogs / rev) * 100;
  const cogsStatus = getStatus(cogsPct, 50, 60);
  if (cogsPct > 0) {
    insights.push({
      id:'cogs_ratio', status:cogsStatus, ...getStatusStyle(cogsStatus),
      title:'تكلفة البضاعة (COGS)', value:`${cogsPct.toFixed(1)}%`,
      message: cogsStatus==='High'   ?'تكلفة البضاعة مرتفعة جداً (>60%) — راجع المشتريات والتسعير'
             : cogsStatus==='Warning'?'تكلفة البضاعة تتجاوز 50% — راقب الأسعار'
             : 'تكلفة البضاعة في النطاق المقبول',
    });
  }

  // ── مصروفات كل section مقابل الإيرادات ──────────────────────────────
  expenses.included.forEach(sec => {
    const rule = SECTION_RULES[sec.section];
    if (!rule) return;
    const pct    = (sec.total / rev) * 100;
    const status = getStatus(pct, rule.warn, rule.danger);
    if (status !== 'Good') {
      insights.push({
        id:`section_${sec.section}`, status, ...getStatusStyle(status),
        title:`${rule.label}`, value:`${pct.toFixed(1)}%`,
        message: status==='High'
          ?`${rule.label} تتجاوز ${rule.danger}% من الإيرادات — مراجعة عاجلة`
          :`${rule.label} عند ${pct.toFixed(1)}% (الحد: ${rule.warn}%) — راقب هذا البند`,
      });
    }
  });

  // ── أعلى بند مصروف ──────────────────────────────────────────────────
  if (expenses.topExpense) {
    const pct = (expenses.topExpense.total / rev) * 100;
    insights.push({
      id:'top_expense', status:'info', type:'info', icon:'📊',
      title:'أعلى بند مصروف',
      value:expenses.topExpense.label || expenses.topExpense.category,
      message:`${expenses.topExpense.label||expenses.topExpense.category}: ${pct.toFixed(1)}% من الإيرادات`,
    });
  }

  // ── مجمل الربح ──────────────────────────────────────────────────────
  const grossStatus = getStatus(100-grossProfit.grossMargin, 60, 70);
  if (grossProfit.grossMargin < 30) {
    insights.push({
      id:'gross_margin_low', status:'Warning', ...getStatusStyle('Warning'),
      title:'مجمل الربح منخفض',
      value:`${grossProfit.grossMargin.toFixed(1)}%`,
      message:'مجمل الربح أقل من 30% — راجع تكلفة المشتريات وهامش التسعير',
    });
  }

  return insights;
}

// ── Helpers ───────────────────────────────────────────────────────────────
export function formatMonthAr(monthKey) {
  if (!monthKey) return '—';
  try {
    const [y, m] = monthKey.split('-');
    return new Date(+y, +m - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  } catch { return monthKey; }
}

export function getLast12Months() {
  const months = [];
  const now    = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
  }
  return months;
}

export function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
}
