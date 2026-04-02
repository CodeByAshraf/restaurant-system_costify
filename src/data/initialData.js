// ══════════════════════════════════════════════════════════════════
// بيانات النظام — فارغة للبدء من الصفر
// ══════════════════════════════════════════════════════════════════

// ── الفروع — فارغ ────────────────────────────────────────────────
const INITIAL_BRANCHES = [];

// ── الموردون — فارغ ──────────────────────────────────────────────
const INITIAL_SUPPLIERS = [];

// ── أقسام الأصناف ────────────────────────────────────────────────
const INITIAL_ITEM_CATEGORIES = [
  'دواجن','لحوم','زيوت وتوابل','خضروات','ألبان ومنتجاتها',
  'مخبوزات','مأكولات بحرية','بهارات ونشويات',
];

// ── الأصناف — فارغ ───────────────────────────────────────────────
const INITIAL_ITEMS = [];

// ── الوصفات — فارغ ───────────────────────────────────────────────
const INITIAL_RECIPES = [];

// ── الموظفون — فارغ ──────────────────────────────────────────────
const INITIAL_EMPLOYEES = [];

// ── العمليات — كلها فارغة ────────────────────────────────────────
const INITIAL_PURCHASES     = [];
const INITIAL_INBOUND_DATA  = [];
const INITIAL_SALES_DATA    = [];
const INITIAL_EXPENSES_DATA = [];
const INITIAL_WASTE_DATA    = [];
const INITIAL_CASH_SALES_DATA = [];
const INITIAL_PAYROLL_DATA  = [];
const INITIAL_BALANCES      = {};
const INITIAL_TRANSFERS_DATA = [];

// ── المتغيرات الثابتة (تبقى كما هي — ضرورية للنظام) ─────────────
const EXPENSE_CATEGORIES = [
  'خامات','مرافق وخدمات','ضيافة','نظافة','صيانة',
  'إيجار','تسويق وإعلان','مواصلات','قرطاسية ومستلزمات',
  'رواتب وأجور','تأمينات','أخرى',
];
const PAYMENT_METHODS = ['نقدي','تحويل بنكي','محافظ إلكترونية'];
const JOB_TITLES      = ['مدير الفرع','محاسب','أمين مخزن','كاشير','طباخ','مساعد طباخ','نادل','عامل نظافة','حارس أمن','سائق'];
const CATEGORIES      = ['لحوم','دواجن','ألبان','بقالة','خضروات','مخبوزات','مشروبات','مأكولات بحرية'];
const UOM_OPTIONS     = ['كجم','جرام','لتر','قطعة','زجاجة','علبة'];
const WASTE_REASONS   = ['تلف','وجبة موظفين','تجربة','إنتاج زائد','تلف ميكانيكي','سرقة'];
const COSTING_METHODS = ['المتوسط المرجح (WAC)'];
const ROLES           = ['مدير النظام','مدير الفرع','محاسب','أمين المخزن'];

const INITIAL_FIN_SALES  = [];
const INITIAL_ADVANCES   = [];
const INITIAL_OUTBOUND   = [];
const INITIAL_PERIODS    = [];

// ── الأسماء النهائية للـ export ───────────────────────────────────
const INITIAL_SALES      = INITIAL_SALES_DATA;
const INITIAL_WASTE      = INITIAL_WASTE_DATA;
const INITIAL_EXPENSES   = INITIAL_EXPENSES_DATA;
const INITIAL_CASH_SALES = INITIAL_CASH_SALES_DATA;
const INITIAL_PAYROLL    = INITIAL_PAYROLL_DATA;
const INITIAL_LOANS      = [];
const INITIAL_TRANSFERS  = INITIAL_TRANSFERS_DATA;

export {
  INITIAL_BRANCHES,
  INITIAL_SUPPLIERS,
  INITIAL_ITEMS,
  INITIAL_BALANCES,
  INITIAL_RECIPES,
  INITIAL_PURCHASES,
  INITIAL_SALES,
  INITIAL_WASTE,
  INITIAL_TRANSFERS,
  INITIAL_EMPLOYEES,
  INITIAL_LOANS,
  INITIAL_PAYROLL,
  INITIAL_CASH_SALES,
  INITIAL_EXPENSES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  JOB_TITLES,
  INITIAL_FIN_SALES,
  INITIAL_ADVANCES,
  CATEGORIES,
  INITIAL_ITEM_CATEGORIES,
  UOM_OPTIONS,
  WASTE_REASONS,
  COSTING_METHODS,
  ROLES,
  INITIAL_OUTBOUND,
  INITIAL_PERIODS,
  INITIAL_INBOUND_DATA,
};
