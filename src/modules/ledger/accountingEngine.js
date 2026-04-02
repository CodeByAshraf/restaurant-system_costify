// src/modules/ledger/accountingEngine.js
// ══════════════════════════════════════════════════════════════════════════
//  Double Entry Accounting Engine — Costify POS  (CORRECTED)
//  Pure functions — zero React, zero Zustand, fully testable
// ══════════════════════════════════════════════════════════════════════════

const safeN = v => isFinite(+v) && +v > 0 ? +v : 0;
const asArr = v => Array.isArray(v) ? v : [];

// ══ CHART OF ACCOUNTS ════════════════════════════════════════════════════
export const ACCOUNTS = {
  CASH_VAULT:        { code:"1110", name:"الخزنة النقدية",         type:"asset",     normal:"debit"  },
  BANK_VAULT:        { code:"1120", name:"البنك",                  type:"asset",     normal:"debit"  },
  WALLET_VAULT:      { code:"1130", name:"المحافظ الإلكترونية",    type:"asset",     normal:"debit"  },
  ACCOUNTS_RECV:     { code:"1210", name:"العملاء (ذمم مدينة)",    type:"asset",     normal:"debit"  },
  INVENTORY:         { code:"1310", name:"المخزون",                type:"asset",     normal:"debit"  },
  SUPPLIER_PAYABLE:  { code:"2110", name:"دائنو الموردين",         type:"liability", normal:"credit" },
  SALARY_PAYABLE:    { code:"2210", name:"مرتبات مستحقة",          type:"liability", normal:"credit" },
  RETAINED_EARNINGS: { code:"3110", name:"الأرباح المحتجزة",       type:"equity",    normal:"credit" },
  SALES_REVENUE:     { code:"4110", name:"إيرادات المبيعات",       type:"revenue",   normal:"credit" },
  OTHER_INCOME:      { code:"4120", name:"إيرادات أخرى",           type:"revenue",   normal:"credit" },
  COGS:              { code:"5110", name:"تكلفة البضاعة المباعة",  type:"expense",   normal:"debit"  },
  PURCHASE_EXP:      { code:"5120", name:"مشتريات نقدية",          type:"expense",   normal:"debit"  },
  OPERATING_EXP:     { code:"5210", name:"مصروفات تشغيلية",        type:"expense",   normal:"debit"  },
  SALARY_EXP:        { code:"5310", name:"مصروفات المرتبات",       type:"expense",   normal:"debit"  },
  WASTE_EXP:         { code:"5410", name:"مصروفات الهدر",          type:"expense",   normal:"debit"  },
  LOAN_EXP:          { code:"5510", name:"سلف موظفين",             type:"expense",   normal:"debit"  },
};

// ══ TRANSACTION TYPES ═════════════════════════════════════════════════════
export const TX_TYPES = {
  CASH_SALE:          { label:"مبيعات POS نقدية",    icon:"🍽️", section:"sales",     affectsVault:true,  vaultRole:"debit"  },
  CASH_REGISTER_SALE: { label:"مبيعات كاشير",        icon:"💰", section:"sales",     affectsVault:true,  vaultRole:"debit"  },
  OTHER_INCOME:       { label:"إيرادات أخرى",        icon:"💎", section:"income",    affectsVault:true,  vaultRole:"debit"  },
  EXPENSE:            { label:"مصروفات تشغيلية",     icon:"📊", section:"expenses",  affectsVault:true,  vaultRole:"credit" },
  SALARY:             { label:"مرتبات",              icon:"👥", section:"salary",    affectsVault:true,  vaultRole:"credit" },
  SUPPLIER_PAYMENT:   { label:"سداد مورد",           icon:"💳", section:"payments",  affectsVault:true,  vaultRole:"credit" },
  LOAN_ADVANCE:       { label:"سلفة موظف",           icon:"📑", section:"hr",        affectsVault:true,  vaultRole:"credit" },
  VAULT_TRANSFER:     { label:"تحويل بين خزن",       icon:"🔄", section:"transfer",  affectsVault:true,  vaultRole:"both"   },
  SUPPLIER_PURCHASE:  { label:"مشتريات آجلة",        icon:"🏭", section:"purchases", affectsVault:false, vaultRole:null     },
  CASH_PURCHASE:      { label:"مشتريات نقدية",       icon:"🛒", section:"purchases", affectsVault:true,  vaultRole:"credit" },
  REVERSAL:           { label:"قيد عكسي",            icon:"↩️", section:"reversal",  affectsVault:true,  vaultRole:"both"   },
};

// ══ VAULT RESOLVER ═══════════════════════════════════════════════════════
export function getVaultAccount(method) {
  if (!method) return ACCOUNTS.CASH_VAULT;
  const m = method.toLowerCase();
  if (m.includes("بنك") || m.includes("bank")) return ACCOUNTS.BANK_VAULT;
  if (m.includes("محفظ") || m.includes("إلكتروني") || m.includes("wallet") ||
      m.includes("فودافون") || m.includes("اورنج") || m.includes("etisalat")) return ACCOUNTS.WALLET_VAULT;
  return ACCOUNTS.CASH_VAULT;
}

// ══ VALIDATION LAYER ══════════════════════════════════════════════════════
const VALIDATION_RULES = [
  {
    id: "SUPPLIER_DIRECTION",
    check: (type, lines) => {
      if (type === "SUPPLIER_PURCHASE") {
        const l = lines.find(l => l.account.code === ACCOUNTS.SUPPLIER_PAYABLE.code);
        return !l || l.cr > 0;
      }
      if (type === "SUPPLIER_PAYMENT") {
        const l = lines.find(l => l.account.code === ACCOUNTS.SUPPLIER_PAYABLE.code);
        return !l || l.dr > 0;
      }
      return true;
    },
    message: "خطأ محاسبي: اتجاه حساب المورد غير صحيح",
  },
  {
    id: "EXPENSE_DIRECTION",
    check: (type, lines) => {
      const l = lines.find(l => l.account.type === "expense");
      return !l || l.dr > 0;
    },
    message: "خطأ محاسبي: المصروف يجب أن يكون في المدين",
  },
  {
    id: "VAULT_DIRECTION",
    check: (type, lines) => {
      const vaultCodes = ["1110","1120","1130"];
      const vl = lines.filter(l => vaultCodes.includes(l.account.code));
      if (!vl.length) return true;
      const txInfo = TX_TYPES[type];
      if (!txInfo || txInfo.vaultRole === "both") return true;
      if (txInfo.vaultRole === "debit")  return vl.every(l => l.dr > 0 || l.cr === 0);
      if (txInfo.vaultRole === "credit") return vl.every(l => l.cr > 0 || l.dr === 0);
      return true;
    },
    message: "خطأ محاسبي: اتجاه الخزنة غير صحيح",
  },
  {
    id: "BALANCED",
    check: (type, lines) => {
      const dr = lines.reduce((s,l)=>s+(l.dr||0),0);
      const cr = lines.reduce((s,l)=>s+(l.cr||0),0);
      return Math.abs(dr-cr) < 0.01;
    },
    message: "خطأ محاسبي: القيد غير متوازن (مجموع المدين ≠ مجموع الدائن)",
  },
];

export function validateEntry(type, lines) {
  const errors = VALIDATION_RULES.filter(r => !r.check(type, lines)).map(r => ({ rule:r.id, message:r.message }));
  return { valid: errors.length === 0, errors };
}

// ══ JOURNAL ENTRY BUILDER ════════════════════════════════════════════════
export function buildJournalEntry({ id, date, type, ref, description, amount, method, branchId, supplierId, extra={} }) {
  const amt   = safeN(amount);
  const vault = getVaultAccount(method);

  const base = {
    id:          "JE-"+id,
    date:        date || new Date().toISOString().slice(0,10),
    type,
    typeLabel:   TX_TYPES[type]?.label || type,
    typeIcon:    TX_TYPES[type]?.icon  || "📄",
    ref:         ref || id,
    description: description || TX_TYPES[type]?.label || "",
    branchId:    branchId   || "",
    supplierId:  supplierId || "",
    amount:      amt,
    method:      method     || "نقدي",
    lines:       [],
    ...extra,
  };

  switch (type) {
    // ── مبيعات POS + كاشير → DR خزنة / CR إيرادات ──────────────────
    case "CASH_SALE":
    case "CASH_REGISTER_SALE":
      base.lines = [
        { account:vault,                  dr:amt, cr:0,   role:"debit",  note:"دخل الخزنة"   },
        { account:ACCOUNTS.SALES_REVENUE, dr:0,   cr:amt, role:"credit", note:"إيراد مبيعات" },
      ];
      break;

    // ── إيرادات أخرى → DR خزنة / CR إيرادات ────────────────────────
    case "OTHER_INCOME":
      base.lines = [
        { account:vault,                 dr:amt, cr:0,   role:"debit",  note:"دخل الخزنة" },
        { account:ACCOUNTS.OTHER_INCOME, dr:0,   cr:amt, role:"credit", note:"إيراد آخر"  },
      ];
      break;

    // ── مصروفات → DR مصروفات / CR خزنة ─────────────────────────────
    case "EXPENSE":
      base.lines = [
        { account:ACCOUNTS.OPERATING_EXP, dr:amt, cr:0,   role:"debit",  note:extra.category||"مصروف" },
        { account:vault,                  dr:0,   cr:amt, role:"credit", note:"خرج الخزنة"  },
      ];
      break;

    // ── مرتبات → DR مرتبات / CR خزنة ───────────────────────────────
    case "SALARY":
      base.lines = [
        { account:ACCOUNTS.SALARY_EXP, dr:amt, cr:0,   role:"debit",  note:"مرتبات"     },
        { account:vault,               dr:0,   cr:amt, role:"credit", note:"خرج الخزنة" },
      ];
      break;

    // ── سلف → DR سلف / CR خزنة ──────────────────────────────────────
    case "LOAN_ADVANCE":
      base.lines = [
        { account:ACCOUNTS.LOAN_EXP, dr:amt, cr:0,   role:"debit",  note:"سلفة"       },
        { account:vault,             dr:0,   cr:amt, role:"credit", note:"خرج الخزنة" },
      ];
      break;

    // ── مشتريات آجلة → DR مخزون / CR مورد ──────────────────────────
    case "SUPPLIER_PURCHASE":
      base.lines = [
        { account:ACCOUNTS.INVENTORY,       dr:amt, cr:0,   role:"debit",  note:"مخزون مشترى" },
        { account:ACCOUNTS.SUPPLIER_PAYABLE,dr:0,   cr:amt, role:"credit", note:"دين للمورد"  },
      ];
      break;

    // ── مشتريات نقدية → DR مشتريات / CR خزنة ───────────────────────
    case "CASH_PURCHASE":
      base.lines = [
        { account:ACCOUNTS.PURCHASE_EXP, dr:amt, cr:0,   role:"debit",  note:"مشتريات نقدية" },
        { account:vault,                 dr:0,   cr:amt, role:"credit", note:"خرج الخزنة"    },
      ];
      break;

    // ── سداد مورد → DR مورد / CR خزنة ──────────────────────────────
    case "SUPPLIER_PAYMENT":
      base.lines = [
        { account:ACCOUNTS.SUPPLIER_PAYABLE, dr:amt, cr:0,   role:"debit",  note:"سداد دين مورد" },
        { account:vault,                     dr:0,   cr:amt, role:"credit", note:"خرج الخزنة"    },
      ];
      break;

    // ── تحويل خزنة → DR مستلم / CR مرسل ────────────────────────────
    case "VAULT_TRANSFER": {
      const src = getVaultAccount(extra.srcMethod||method);
      const tgt = getVaultAccount(extra.tgtMethod||method);
      base.lines = [
        { account:tgt, dr:amt, cr:0,   role:"debit",  note:"خزنة واردة"  },
        { account:src, dr:0,   cr:amt, role:"credit", note:"خزنة صادرة" },
      ];
      break;
    }

    // ── قيد عكسي (Reversal) ─────────────────────────────────────────
    case "REVERSAL": {
      const orig = extra.originalLines||[];
      base.lines = orig.map(l => ({
        account: l.account,
        dr:      l.cr,
        cr:      l.dr,
        role:    l.role==="debit"?"credit":"debit",
        note:    "عكس: "+(l.note||""),
      }));
      break;
    }

    default:
      base.lines = [];
  }

  const totalDr = base.lines.reduce((s,l)=>s+(l.dr||0),0);
  const totalCr = base.lines.reduce((s,l)=>s+(l.cr||0),0);
  base._balanced = Math.abs(totalDr-totalCr)<0.01;
  base._totalDr  = totalDr;
  base._totalCr  = totalCr;
  const v = validateEntry(type, base.lines);
  base._valid  = v.valid;
  base._errors = v.errors;
  if (!v.valid) console.warn("[AccountingEngine] Invalid entry "+base.id+":", v.errors.map(e=>e.message));
  return base;
}

// ══ REVERSE ENTRY ═════════════════════════════════════════════════════════
export function buildReverseEntry(originalEntry, reason="تصحيح قيد") {
  return buildJournalEntry({
    id:          "REV-"+originalEntry.id+"-"+Date.now(),
    date:        new Date().toISOString().slice(0,10),
    type:        "REVERSAL",
    ref:         originalEntry.ref,
    description: "↩ "+reason+" — عكس: "+originalEntry.description,
    amount:      originalEntry.amount,
    method:      originalEntry.method,
    branchId:    originalEntry.branchId,
    supplierId:  originalEntry.supplierId,
    extra: {
      originalLines:  originalEntry.lines,
      originalId:     originalEntry.id,
      reversalReason: reason,
    },
  });
}

// ══ BUILD ALL JOURNAL ENTRIES ════════════════════════════════════════════
export function buildAllJournalEntries({
  cashSales=[], salesEntries=[], otherIncome=[], expenses=[],
  supplierReceipts=[], supplierPayments=[], payroll=[], vaultTx={},
}) {
  const entries = [];

  // 1. مبيعات الكاشير → DR خزنة / CR إيرادات
  asArr(cashSales).filter(s=>!s.isDeleted && safeN(s.amount)>0).forEach(s => {
    entries.push(buildJournalEntry({
      id:s.id, date:s.date, type:"CASH_REGISTER_SALE", ref:s.id,
      description:s.notes||s.description||"مبيعات يومية — كاشير",
      amount:s.amount, method:s.method||"نقدي", branchId:s.branchId,
    }));
  });

  // 2. مبيعات POS المرحّلة → DR خزنة / CR إيرادات
  asArr(salesEntries).filter(e=>!e.isDeleted && safeN(e.total)>0).forEach(e => {
    entries.push(buildJournalEntry({
      id:"POS-"+e.id, date:e.date, type:"CASH_SALE", ref:e.id,
      description:"مبيعات POS — "+(e.itemName||e.recipeId||""),
      amount:e.total,
      method: e.saleType==="بنك"?"تحويل بنكي":(e.method||"نقدي"),
      branchId:e.branchId,
    }));
  });

  // 3. إيرادات أخرى → DR خزنة / CR إيرادات أخرى
  asArr(otherIncome).filter(o=>!o.isDeleted && safeN(o.amount)>0).forEach(o => {
    entries.push(buildJournalEntry({
      id:o.id, date:o.date, type:"OTHER_INCOME", ref:o.id,
      description:o.description||"إيراد آخر",
      amount:o.amount, method:o.method||"نقدي", branchId:o.branchId,
    }));
  });

  // 4. مصروفات → DR مصروفات / CR خزنة
  asArr(expenses).filter(e=>!e.isDeleted && safeN(e.amount)>0).forEach(e => {
    entries.push(buildJournalEntry({
      id:e.id, date:e.date, type:"EXPENSE", ref:e.id,
      description:[e.category,e.description].filter(Boolean).join(" — "),
      amount:e.amount, method:e.method||"نقدي", branchId:e.branchId,
      extra:{ category:e.category },
    }));
  });

  // 5. سداد موردين → DR مورد / CR خزنة
  asArr(supplierPayments).filter(p=>!p.isDeleted && safeN(p.amount)>0).forEach(p => {
    entries.push(buildJournalEntry({
      id:p.id, date:p.date, type:"SUPPLIER_PAYMENT", ref:p.id,
      description:["سداد مورد",p.notes].filter(Boolean).join(" — "),
      amount:p.amount, method:p.method||"نقدي",
      branchId:p.branchId, supplierId:p.supplierId,
    }));
  });

  // 6. استلامات موردين
  asArr(supplierReceipts).filter(r=>!r.isDeleted).forEach(r => {
    const amt = safeN(r.amount||r.total||0);
    if (!amt) return;
    const isCredit = r.paymentType==="credit" || r.paymentMethod==="آجل"
      || (!r.paymentType && !r.paidStatus) || r.paidStatus==="unpaid";
    const isCash = r.paymentType==="cash" || r.paidStatus==="paid";
    if (isCredit) {
      entries.push(buildJournalEntry({
        id:r.id, date:r.date, type:"SUPPLIER_PURCHASE", ref:r.id,
        description:["مشتريات آجلة",r.notes||r.description].filter(Boolean).join(" — "),
        amount:amt, method:"آجل", branchId:r.branchId, supplierId:r.supplierId,
      }));
    } else if (isCash) {
      entries.push(buildJournalEntry({
        id:r.id, date:r.date, type:"CASH_PURCHASE", ref:r.id,
        description:["مشتريات نقدية",r.notes||r.description].filter(Boolean).join(" — "),
        amount:amt, method:r.method||"نقدي", branchId:r.branchId, supplierId:r.supplierId,
      }));
    }
  });

  // 7. مرتبات → DR مرتبات / CR خزنة
  asArr(payroll).filter(p=>p.paid && safeN(p.net||p.basic)>0).forEach(p => {
    entries.push(buildJournalEntry({
      id:p.id||"PAY-"+p.employeeId+"-"+p.month,
      date:p.paidDate||p.month+"-01",
      type:"SALARY", ref:p.id,
      description:"مرتب "+(p.month||""),
      amount:p.net||p.basic, method:p.method||"نقدي", branchId:p.branchId||"",
    }));
  });

  // 8. حركات خزنة يدوية
  Object.entries(vaultTx||{}).forEach(([branchId,txList]) => {
    asArr(txList).filter(tx=>safeN(tx.amount)>0).forEach(tx => {
      entries.push(buildJournalEntry({
        id:tx.id, date:tx.date,
        type:tx.dir==="in"?"OTHER_INCOME":"EXPENSE",
        ref:tx.id,
        description:tx.description||tx.note||(tx.dir==="in"?"إيداع يدوي":"سحب يدوي"),
        amount:tx.amount, method:tx.method||"نقدي", branchId,
        extra:tx.dir!=="in"?{ category:"حركة يدوية" }:{},
      }));
    });
  });

  return entries.sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.ref||"").localeCompare(b.ref||""));
}

// ══ CASH LEDGER ═══════════════════════════════════════════════════════════
export function buildCashLedger(entries, filter={}) {
  const { method, branchId, dateFrom, dateTo, txType } = filter;
  const vaultAcc   = method ? getVaultAccount(method) : null;
  const vaultCode  = vaultAcc?.code;
  const allVaults  = ["1110","1120","1130"];

  const relevant = entries.filter(e => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo   && e.date > dateTo)   return false;
    if (branchId && branchId!=="ALL" && e.branchId!==branchId) return false;
    if (txType   && e.type!==txType) return false;
    if (vaultCode) return e.lines.some(l=>l.account.code===vaultCode);
    return e.lines.some(l=>allVaults.includes(l.account.code));
  });

  let balance = 0;
  const rows = relevant.map(e => {
    const line = vaultCode
      ? e.lines.find(l=>l.account.code===vaultCode)
      : e.lines.find(l=>allVaults.includes(l.account.code));
    if (!line) return null;
    const debit  = safeN(line.dr);
    const credit = safeN(line.cr);
    balance += debit - credit;
    return {
      id:e.id, date:e.date, type:e.type, typeLabel:e.typeLabel, typeIcon:e.typeIcon,
      ref:e.ref, description:e.description, method:e.method, branchId:e.branchId,
      debit, credit, runningBalance:balance, _valid:e._valid, _entry:e,
    };
  }).filter(Boolean);

  const totalDebit  = rows.reduce((s,r)=>s+r.debit,0);
  const totalCredit = rows.reduce((s,r)=>s+r.credit,0);
  return { rows, totalDebit, totalCredit, closingBalance:balance, openingBalance:0, count:rows.length };
}

// ══ SUPPLIER LEDGER ═══════════════════════════════════════════════════════
export function buildSupplierLedger(entries, filter={}) {
  const { supplierId, dateFrom, dateTo, txType } = filter;

  const relevant = entries.filter(e => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo   && e.date > dateTo)   return false;
    if (supplierId && e.supplierId!==supplierId) return false;
    if (txType && e.type!==txType) return false;
    return e.type==="SUPPLIER_PURCHASE" || e.type==="SUPPLIER_PAYMENT";
  });

  let balance = 0;
  const rows = relevant.map(e => {
    const line = e.lines.find(l=>l.account.code===ACCOUNTS.SUPPLIER_PAYABLE.code);
    if (!line) return null;
    const credit = safeN(line.cr);
    const debit  = safeN(line.dr);
    balance += credit - debit;
    return {
      id:e.id, date:e.date, type:e.type, typeLabel:e.typeLabel, typeIcon:e.typeIcon,
      ref:e.ref, description:e.description, supplierId:e.supplierId,
      debit, credit, runningBalance:balance, _entry:e,
    };
  }).filter(Boolean);

  const totalDebit  = rows.reduce((s,r)=>s+r.debit,0);
  const totalCredit = rows.reduce((s,r)=>s+r.credit,0);
  return { rows, totalDebit, totalCredit, balance, count:rows.length };
}

// ══ EXPENSE LEDGER ════════════════════════════════════════════════════════
export function buildExpenseLedger(entries, filter={}) {
  const { branchId, dateFrom, dateTo } = filter;
  const expTypes = ["EXPENSE","SALARY","LOAN_ADVANCE","CASH_PURCHASE","SUPPLIER_PAYMENT"];

  const relevant = entries.filter(e => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo   && e.date > dateTo)   return false;
    if (branchId && branchId!=="ALL" && e.branchId!==branchId) return false;
    return expTypes.includes(e.type);
  });

  const byCategory = {};
  relevant.forEach(e => {
    const cat = e.extra?.category||e.typeLabel||"أخرى";
    if (!byCategory[cat]) byCategory[cat]={ label:cat, total:0, count:0, rows:[] };
    byCategory[cat].total  += safeN(e.amount);
    byCategory[cat].count  += 1;
    byCategory[cat].rows.push(e);
  });

  const total = relevant.reduce((s,e)=>s+safeN(e.amount),0);
  return {
    categories: Object.values(byCategory).sort((a,b)=>b.total-a.total),
    total, count:relevant.length, rows:relevant,
  };
}

// ══ PAGINATION ════════════════════════════════════════════════════════════
export function paginate(rows, page=1, pageSize=25) {
  const total = rows.length;
  const pages = Math.max(1,Math.ceil(total/pageSize));
  const start = (page-1)*pageSize;
  return { rows:rows.slice(start,start+pageSize), total, pages, page, pageSize, hasNext:page<pages, hasPrev:page>1 };
}

// ══ FORMAT HELPERS ════════════════════════════════════════════════════════
export const fmtLedger = n => safeN(n)===0?"—":safeN(n).toLocaleString("ar-EG",{minimumFractionDigits:2});
export const fmtC      = n => safeN(n).toLocaleString("ar-EG",{minimumFractionDigits:2})+" ج.م";

const MONTHS_AR=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
export const fmtDate = d => {
  if(!d) return "—";
  try { const [y,m,day]=d.split("-"); return `${+day} ${MONTHS_AR[+m-1]} ${y}`; }
  catch { return d; }
};

// ══ DIAGNOSTIC ════════════════════════════════════════════════════════════
export function diagnoseEntries(entries) {
  const issues = [];
  entries.forEach(e => {
    if (!e._balanced) issues.push({ id:e.id, type:"UNBALANCED", msg:"القيد غير متوازن: DR="+e._totalDr+" CR="+e._totalCr, entry:e });
    if (!e._valid) e._errors?.forEach(err => issues.push({ id:e.id, type:err.rule, msg:err.message, entry:e }));
  });
  return { total:entries.length, valid:entries.filter(e=>e._valid&&e._balanced).length, invalid:issues.length, issues };
}
