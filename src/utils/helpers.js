// src/utils/helpers.js — دوال مساعدة (بدون JSX)
// كل الدوال defensive — لا ترمي exceptions

// ── تنسيق الأرقام ──────────────────────────────────────────
const fmt = (n, d = 2) => {
  const num = isFinite(+n) ? +n : 0;
  return num.toLocaleString('ar-EG', { minimumFractionDigits: d, maximumFractionDigits: d });
};
const fmtPct = (n) => fmt(isFinite(+n) ? +n : 0, 1) + '%';
const fmtC   = (n) => fmt(isFinite(+n) ? +n : 0, 2) + ' ج.م';
const today  = () => {
  try { return new Date().toLocaleDateString('ar-EG', { year:'numeric', month:'long', day:'numeric' }); }
  catch { return new Date().toISOString().slice(0, 10); }
};

// ── توليد رقم فاتورة تلقائي ─────────────────────────────────
const genInvoiceNo = (purchases) => {
  try {
    const year   = new Date().getFullYear();
    const maxNum = (Array.isArray(purchases) ? purchases : []).reduce((max, p) => {
      const m = p?.invoiceNo?.match(/INV-\d{4}-(\d+)/);
      return m ? Math.max(max, parseInt(m[1])) : max;
    }, 0);
    return `INV-${year}-${String(maxNum + 1).padStart(4, '0')}`;
  } catch {
    return `INV-${new Date().getFullYear()}-0001`;
  }
};

// ── توليد كود تلقائي ─────────────────────────────────────────
const genId = (list, prefix, pad = 3) => {
  try {
    const re   = new RegExp(`^${prefix}(\\d+)$`);
    const nums = (Array.isArray(list) ? list : [])
      .map(r => { const m = (r?.id || '').match(re); return m ? parseInt(m[1], 10) : 0; })
      .filter(n => n > 0);
    const next = nums.length ? Math.max(...nums) + 1 : 1;
    return prefix + String(next).padStart(pad, '0');
  } catch {
    return prefix + String(Date.now()).slice(-4);
  }
};

// ── توليد ID آمن ─────────────────────────────────────────────
const safeId = (list, prefix, pad = 3) => {
  try {
    if (Array.isArray(list)) return genId(list, prefix, pad);
  } catch { /* fall through */ }
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
};

// ── ألوان الفئات ─────────────────────────────────────────────
const CAT_COLORS = {
  'لحوم':            '#e74c3c',
  'طيور':            '#e67e22',
  'دواجن':           '#e67e22',
  'ألبان':           '#3498db',
  'بقالة':           '#27ae60',
  'خضروات':          '#2ecc71',
  'مخبوزات':         '#f39c12',
  'مشروبات':         '#9b59b6',
  'مأكولات بحرية':   '#1abc9c',
  'خامات':           '#d4820a',
  'مرافق وخدمات':    '#5ba4f5',
  'ضيافة':           '#a78bfa',
  'نظافة':           '#2ecc71',
  'صيانة':           '#e67e22',
  'إيجار':           '#e74c3c',
  'تسويق وإعلان':    '#f39c12',
  'مواصلات':         '#3498db',
};

const getCatColor = (cat) => (cat && CAT_COLORS[cat]) || '#7f8c8d';

// ── safe array operations ────────────────────────────────────
const safeArr  = (v) => Array.isArray(v) ? v : [];
const safeNum  = (v, fallback = 0) => isFinite(+v) ? +v : fallback;
const safeStr  = (v, fallback = '') => (v != null && v !== undefined) ? String(v) : fallback;

export { fmt, fmtPct, fmtC, today, genInvoiceNo, genId, safeId, getCatColor, CAT_COLORS, safeArr, safeNum, safeStr };

// ── قراءة صفوف الأرصدة — يدعم الشكل القديم (array) والجديد ({ rows }) ──
export function getBalanceRows(branchData) {
  if (!branchData) return [];
  if (Array.isArray(branchData)) return branchData;
  if (Array.isArray(branchData.rows)) return branchData.rows;
  return [];
}
