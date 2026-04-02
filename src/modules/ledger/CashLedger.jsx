// src/modules/ledger/CashLedger.jsx
// ══════════════════════════════════════════════════════════════════════════
//  Cash Ledger Report — تقرير الخزنة المحاسبي
//  يعرض كل حركات الخزنة مع Running Balance بنظام Double Entry
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback } from 'react';
import { useShallow }         from 'zustand/react/shallow';
import { useFinanceStore }      from '../../stores/useFinanceStore';
import { useHRStore }           from '../../stores/useHRStore';
import { useOperationsStore }   from '../../stores/useOperationsStore';
import { withErrorBoundary }  from '../../components/ErrorBoundary';
import {
  buildAllJournalEntries, buildCashLedger,
  fmtLedger, fmtC, fmtDate, paginate, TX_TYPES,
} from './accountingEngine';

const safeN = v => isFinite(+v) ? +v : 0;
const PAYMENT_METHODS = ['نقدي','تحويل بنكي','محافظ إلكترونية'];
const PAGE_SIZE = 30;

// ── Status badge for running balance ─────────────────────────────────────
function BalanceBadge({ value }) {
  const positive = value >= 0;
  return (
    <span style={{
      fontFamily: "'Cairo',sans-serif", fontWeight: 900, fontSize: 13,
      color: positive ? 'var(--green)' : 'var(--red)',
    }}>
      {positive ? '' : '('}{fmtC(Math.abs(value))}{positive ? '' : ')'}
    </span>
  );
}

// ── Type badge ────────────────────────────────────────────────────────────
function TypeBadge({ type, label, icon }) {
  const colors = {
    CASH_SALE:          { bg: 'rgba(22,163,74,0.1)',   color: '#15803d' },
    CASH_REGISTER_SALE: { bg: 'rgba(22,163,74,0.12)',  color: '#166534' },
    OTHER_INCOME:       { bg: 'rgba(37,99,235,0.1)',   color: '#1d4ed8' },
    EXPENSE:            { bg: 'rgba(220,38,38,0.1)',   color: '#dc2626' },
    SALARY:             { bg: 'rgba(124,58,237,0.1)',  color: '#7c3aed' },
    SUPPLIER_PAYMENT:   { bg: 'rgba(234,88,12,0.1)',   color: '#ea580c' },
    CASH_PURCHASE:      { bg: 'rgba(234,88,12,0.08)',  color: '#c2410c' },
    VAULT_TRANSFER:     { bg: 'rgba(6,182,212,0.1)',   color: '#0891b2' },
  };
  const c = colors[type] || { bg: 'rgba(107,114,128,0.1)', color: '#374151' };
  return (
    <span style={{ background: c.bg, color: c.color, padding: '2px 8px',
      borderRadius: 6, fontSize: 10, fontWeight: 800, whiteSpace: 'nowrap' }}>
      {icon} {label}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════════════════
function CashLedger({ branches = [] }) {
  // ── Store ─────────────────────────────────────────────────────────────
  const { cashSales, otherIncome, expenses, supplierPayments, vaultTx } = useFinanceStore(
    useShallow(s => ({
      cashSales:        s.cashSales,
      otherIncome:      s.otherIncome,
      expenses:         s.expenses,
      supplierPayments: s.supplierPayments,
      vaultTx:          s.vaultTx,
    }))
  );
  const { payroll } = useHRStore(useShallow(s => ({ payroll: s.payroll })));
  // مبيعات POS المرحّلة — تدخل الخزنة في المدين
  const { salesEntries } = useOperationsStore(useShallow(s => ({ salesEntries: s.salesEntries })));

  // ── Filters ───────────────────────────────────────────────────────────
  const today   = new Date().toISOString().slice(0, 10);
  const firstDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

  const [dateFrom,  setDateFrom]  = useState(firstDay());
  const [dateTo,    setDateTo]    = useState(today);
  const [method,    setMethod]    = useState('');       // '' = all
  const [branchId,  setBranchId]  = useState('ALL');
  const [txType,    setTxType]    = useState('');       // '' = all
  const [page,      setPage]      = useState(1);
  const [search,    setSearch]    = useState('');

  // ── Build Journal Entries ─────────────────────────────────────────────
  const allEntries = useMemo(() => buildAllJournalEntries({
    cashSales, salesEntries, otherIncome, expenses, supplierPayments,
    payroll, vaultTx,
  }), [cashSales, salesEntries, otherIncome, expenses, supplierPayments, payroll, vaultTx]);

  // ── Build Ledger ──────────────────────────────────────────────────────
  const ledger = useMemo(() => buildCashLedger(allEntries, {
    method:   method || undefined,
    branchId: branchId !== 'ALL' ? branchId : undefined,
    dateFrom: dateFrom || undefined,
    dateTo:   dateTo   || undefined,
    txType:   txType   || undefined,
  }), [allEntries, method, branchId, dateFrom, dateTo, txType]);

  // ── Search ────────────────────────────────────────────────────────────
  const searched = useMemo(() => {
    if (!search.trim()) return ledger.rows;
    const q = search.trim().toLowerCase();
    return ledger.rows.filter(r =>
      r.description.toLowerCase().includes(q) ||
      r.ref.toLowerCase().includes(q) ||
      r.typeLabel.toLowerCase().includes(q)
    );
  }, [ledger.rows, search]);

  // ── Pagination ────────────────────────────────────────────────────────
  const paged = useMemo(() => paginate(searched, page, PAGE_SIZE), [searched, page]);
  const resetPage = useCallback(() => setPage(1), []);

  // ── PDF Print ─────────────────────────────────────────────────────────
  const handlePrint = () => {
    let runBal = 0;
    const sortedRows = [...searched].sort((a,b)=>a.date.localeCompare(b.date));
    const rows = sortedRows.map((r, i) => {
      runBal += r.debit - r.credit;
      return `
      <tr style="background:${i%2===0?'#fff':'#fafafa'}">
        <td style="padding:8px 10px;color:#374151;font-family:'Cairo',sans-serif;font-size:11px">${r.date}</td>
        <td style="padding:8px 10px">
          <span style="background:${
            ['CASH_SALE','CASH_REGISTER_SALE','OTHER_INCOME'].includes(r.type)
              ?'rgba(22,163,74,0.1)':'rgba(220,38,38,0.1)'
          };color:${
            ['CASH_SALE','CASH_REGISTER_SALE','OTHER_INCOME'].includes(r.type)
              ?'#15803d':'#dc2626'
          };padding:2px 8px;border-radius:5px;font-size:10px;font-weight:800">
            ${r.typeIcon} ${r.typeLabel}
          </span>
        </td>
        <td style="padding:8px 10px;font-size:11px;color:#374151">${r.description}</td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:800;text-align:left;color:#16a34a">
          ${r.debit > 0 ? fmtC(r.debit) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:800;text-align:left;color:#dc2626">
          ${r.credit > 0 ? fmtC(r.credit) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:900;text-align:left;
          color:${runBal>=0?'#2563eb':'#dc2626'}">
          ${fmtC(runBal)}
        </td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير الخزنة</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Cairo',sans-serif;direction:rtl;padding:24px;color:#111;font-size:12px}
.hdr{display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:3px solid #1e3a8a;margin-bottom:18px}
.logo{font-size:22px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}
.kpi{border:1.5px solid #e5e7eb;border-radius:8px;padding:10px;text-align:center}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:3px}
.kv{font-size:14px;font-weight:900;font-family:'Cairo',sans-serif}
table{width:100%;border-collapse:collapse}th{background:#1e3a8a;color:#fff;padding:8px 10px;text-align:right;font-weight:700;font-size:10px}
td{border-bottom:1px solid #f0f0f0}tfoot tr{background:#f0f4f8;font-weight:800;border-top:2px solid #e5e7eb}
.footer{border-top:1px solid #e0e0e0;padding-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:14px}
.pbtn{text-align:center;padding:16px 0}.btn{padding:9px 26px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:10mm 12mm;size:A4}}</style></head><body>
<div class="hdr">
  <div><div class="logo">Costify POS</div>
    <div style="font-size:16px;font-weight:900;margin:4px 0">📒 تقرير الخزنة — ${method || 'جميع الخزن'}</div>
    <div style="font-size:11px;color:#6b7280">${dateFrom || '—'} → ${dateTo || '—'} | ${branches.find(b=>b.id===branchId)?.name||'جميع الفروع'}</div>
  </div>
  <div style="text-align:left"><div style="font-size:10px;color:#999">${new Date().toLocaleString('ar-EG')}</div></div>
</div>
<div class="kpis">
  <div class="kpi" style="border-top:3px solid #16a34a"><div class="kl">إجمالي الوارد (مدين)</div><div class="kv" style="color:#16a34a">${fmtC(ledger.totalDebit)}</div></div>
  <div class="kpi" style="border-top:3px solid #dc2626"><div class="kl">إجمالي الصادر (دائن)</div><div class="kv" style="color:#dc2626">${fmtC(ledger.totalCredit)}</div></div>
  <div class="kpi" style="border-top:3px solid ${ledger.closingBalance>=0?'#2563eb':'#dc2626'}"><div class="kl">الرصيد الختامي</div><div class="kv" style="color:${ledger.closingBalance>=0?'#2563eb':'#dc2626'}">${fmtC(ledger.closingBalance)}</div></div>
  <div class="kpi" style="border-top:3px solid #6b7280"><div class="kl">عدد الحركات</div><div class="kv">${searched.length}</div></div>
</div>
<div style="font-size:10px;color:#374151;padding:8px 12px;background:#f8fafc;border-right:3px solid #1e3a8a;border-radius:4px;margin-bottom:10px">
  📒 <strong>القاعدة المحاسبية:</strong>
  &nbsp; مدين (DR) = دخل الخزنة ← الرصيد يزيد &nbsp;[مبيعات + إيرادات]&nbsp; |&nbsp;
  دائن (CR) = خرج الخزنة ← الرصيد يقل &nbsp;[مصروفات + سداد موردين]&nbsp; |&nbsp;
  الرصيد = Σ مدين − Σ دائن
</div>
<table><thead><tr>
  <th>التاريخ</th>
  <th>نوع الحركة</th>
  <th>البيان</th>
  <th style="text-align:left;color:#86efac">مدين DR ↑ (وارد)</th>
  <th style="text-align:left;color:#fca5a5">دائن CR ↓ (صادر)</th>
  <th style="text-align:left">الرصيد المتحرك</th>
</tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td colspan="3" style="padding:9px 10px;font-weight:800">الإجمالي</td>
<td style="padding:9px 10px;font-family:'Cairo',sans-serif;color:#16a34a;font-weight:900">${fmtC(ledger.totalDebit)}</td>
<td style="padding:9px 10px;font-family:'Cairo',sans-serif;color:#dc2626;font-weight:900">${fmtC(ledger.totalCredit)}</td>
<td style="padding:9px 10px;font-family:'Cairo',sans-serif;font-weight:900;color:${ledger.closingBalance>=0?'#2563eb':'#dc2626'}">${fmtC(ledger.closingBalance)}</td>
</tr></tfoot></table>
<div class="footer"><span>Costify POS — Double Entry Accounting</span><span>${method||'جميع الخزن'} | ${dateFrom}→${dateTo}</span></div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / PDF</button></div>
</body></html>`;
    const w = window.open('','_blank','width=900,height=700,scrollbars=yes');
    if (!w) return;
    w.document.write(html); w.document.close();
  };

  // ══════════════════════════════════════════════════════════════════════
  return (
    <div style={{ direction: 'rtl', fontFamily: "'Cairo',sans-serif" }}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom: 16 }}>
        <div>
          <div className="page-title">📒 تقرير الخزنة</div>
          <div className="page-sub">// Cash Ledger — Double Entry Accounting</div>
        </div>
        <button onClick={handlePrint} style={{
          padding: '9px 20px', borderRadius: 9, border: 'none', cursor: 'pointer',
          background: 'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color: '#fff',
          fontFamily: "'Cairo',sans-serif", fontWeight: 800, fontSize: 13,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>🖨️ PDF</button>
      </div>

      {/* ── KPI Summary ────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 16 }}>
        {[
          { label:'إجمالي المدين (وارد)', value: fmtC(ledger.totalDebit),    accent:'#16a34a', icon:'📥' },
          { label:'إجمالي الدائن (صادر)', value: fmtC(ledger.totalCredit),   accent:'#dc2626', icon:'📤' },
          { label:'الرصيد الختامي',        value: fmtC(ledger.closingBalance),accent: ledger.closingBalance>=0?'#2563eb':'#dc2626', icon:'💰' },
          { label:'عدد الحركات',           value: searched.length,            accent:'#6b7280', icon:'📋' },
        ].map(k => (
          <div key={k.label} style={{ background:'var(--surface)', borderRadius:10,
            padding:'14px 16px', border:'1px solid var(--border)', borderTop:`3px solid ${k.accent}` }}>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{k.icon} {k.label}</div>
            <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900, color:k.accent }}>
              {typeof k.value === 'number' ? k.value : k.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Filters ────────────────────────────────────────────────────── */}
      <div style={{ background:'var(--surface2)', borderRadius:10, border:'1px solid var(--border)',
        padding:'12px 16px', marginBottom:16, display:'flex', flexWrap:'wrap', gap:10, alignItems:'flex-end' }}>

        {/* Date From */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>من تاريخ</span>
          <input type="date" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);resetPage();}}
            className="form-input" style={{ width:155 }} />
        </div>

        {/* Date To */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>إلى تاريخ</span>
          <input type="date" value={dateTo} onChange={e=>{setDateTo(e.target.value);resetPage();}}
            className="form-input" style={{ width:155 }} />
        </div>

        {/* Method (Vault) */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>الخزنة</span>
          <select value={method} onChange={e=>{setMethod(e.target.value);resetPage();}}
            className="form-select" style={{ minWidth:160 }}>
            <option value="">💵 جميع الخزن</option>
            {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>

        {/* Branch */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>الفرع</span>
          <select value={branchId} onChange={e=>{setBranchId(e.target.value);resetPage();}}
            className="form-select" style={{ minWidth:160 }}>
            <option value="ALL">🏢 جميع الفروع</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>

        {/* Transaction Type */}
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>نوع العملية</span>
          <select value={txType} onChange={e=>{setTxType(e.target.value);resetPage();}}
            className="form-select" style={{ minWidth:160 }}>
            <option value="">📄 جميع العمليات</option>
            <optgroup label="── الوارد (مدين) ──">
              <option value="CASH_SALE">🍽️ مبيعات POS</option>
              <option value="CASH_REGISTER_SALE">💰 مبيعات كاشير</option>
              <option value="OTHER_INCOME">💎 إيرادات أخرى</option>
            </optgroup>
            <optgroup label="── الصادر (دائن) ──">
              <option value="EXPENSE">📊 مصروفات تشغيلية</option>
              <option value="SALARY">👥 مرتبات</option>
              <option value="SUPPLIER_PAYMENT">💳 سداد مورد</option>
              <option value="CASH_PURCHASE">🛒 مشتريات نقدية</option>
              <option value="LOAN_ADVANCE">📑 سلف موظفين</option>
            </optgroup>
          </select>
        </div>

        {/* Search */}
        <div style={{ flex:1, display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>بحث</span>
          <input value={search} onChange={e=>{setSearch(e.target.value);resetPage();}}
            placeholder="بحث في البيان أو المرجع..." className="form-input" />
        </div>

        {/* Reset */}
        <button onClick={()=>{setDateFrom(firstDay());setDateTo(today);setMethod('');setBranchId('ALL');setTxType('');setSearch('');setPage(1);}}
          style={{ padding:'8px 14px', borderRadius:8, border:'1px solid var(--border)',
            background:'var(--surface3)', color:'var(--text3)', cursor:'pointer',
            fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700 }}>
          ↺ إعادة
        </button>
      </div>

      {/* ── Ledger Table ───────────────────────────────────────────────── */}
      <div className="card" style={{ padding:0, overflow:'hidden' }}>
        {/* Accounting Theory Header */}
        <div style={{ padding:'10px 16px', background:'rgba(30,58,138,0.04)',
          borderBottom:'1px solid var(--border)', display:'flex', gap:24, alignItems:'center' }}>
          <div style={{ fontSize:11, color:'var(--text3)' }}>
            📒 <strong>مدين (DR)</strong> = وارد ← يزيد الرصيد &nbsp;|&nbsp;
            <strong>دائن (CR)</strong> = صادر ← يقلل الرصيد
          </div>
          <div style={{ marginRight:'auto', fontSize:11, color:'var(--text3)' }}>
            الرصيد = مدين − دائن
          </div>
        </div>

        <div style={{ overflowX:'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', minWidth:820 }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {[
                  {label:'التاريخ',        w:100},
                  {label:'المرجع',          w:80},
                  {label:'النوع',           w:130},
                  {label:'البيان',          w:'auto'},
                  {label:'مدين ↑',          w:120, color:'#16a34a', align:'left'},
                  {label:'دائن ↓',          w:120, color:'#dc2626', align:'left'},
                  {label:'الرصيد المتحرك',  w:140, align:'left'},
                ].map(h => (
                  <th key={h.label} style={{
                    padding:'9px 12px', textAlign: h.align || 'right',
                    fontSize:11, fontWeight:800, color: h.color || 'var(--text2)',
                    width: h.w, whiteSpace:'nowrap',
                  }}>{h.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paged.rows.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
                  <div style={{ fontSize:36, marginBottom:10 }}>📂</div>
                  <div style={{ fontWeight:700 }}>لا توجد حركات في هذه الفترة</div>
                </td></tr>
              ) : paged.rows.map((row, i) => (
                <tr key={row.id} style={{
                  borderBottom:'1px solid var(--border)',
                  background: i % 2 === 0 ? 'transparent' : 'var(--surface2)',
                  transition:'background 0.1s',
                }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(30,58,138,0.04)'}
                  onMouseLeave={e => e.currentTarget.style.background = i%2===0?'transparent':'var(--surface2)'}
                >
                  <td style={{ padding:'9px 12px', fontSize:12, color:'var(--text3)',
                    fontFamily:"'Cairo',sans-serif", whiteSpace:'nowrap' }}>
                    {fmtDate(row.date)}
                  </td>
                  <td style={{ padding:'9px 12px', fontSize:10, color:'var(--text3)',
                    fontFamily:"'Cairo',sans-serif" }}>
                    {row.ref}
                  </td>
                  <td style={{ padding:'9px 12px' }}>
                    <TypeBadge type={row.type} label={row.typeLabel} icon={row.typeIcon} />
                  </td>
                  <td style={{ padding:'9px 12px', fontSize:12, color:'var(--text)', fontWeight:600 }}>
                    {row.description}
                  </td>
                  {/* Debit — green */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    {row.debit > 0 && (
                      <span style={{
                        fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800,
                        color:'var(--green)',
                      }}>
                        {fmtC(row.debit)}
                      </span>
                    )}
                  </td>
                  {/* Credit — red */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    {row.credit > 0 && (
                      <span style={{
                        fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800,
                        color:'var(--red)',
                      }}>
                        {fmtC(row.credit)}
                      </span>
                    )}
                  </td>
                  {/* Running Balance */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    <BalanceBadge value={row.runningBalance} />
                  </td>
                </tr>
              ))}
            </tbody>

            {/* Totals footer */}
            {paged.rows.length > 0 && (
              <tfoot>
                <tr style={{ background:'var(--surface2)', borderTop:'2px solid var(--border)' }}>
                  <td colSpan={4} style={{ padding:'10px 12px', fontSize:12, fontWeight:800, color:'var(--text2)' }}>
                    الإجمالي ({searched.length} حركة)
                  </td>
                  <td style={{ padding:'10px 12px', textAlign:'left',
                    fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:'var(--green)' }}>
                    {fmtC(ledger.totalDebit)}
                  </td>
                  <td style={{ padding:'10px 12px', textAlign:'left',
                    fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:'var(--red)' }}>
                    {fmtC(ledger.totalCredit)}
                  </td>
                  <td style={{ padding:'10px 12px', textAlign:'left' }}>
                    <span style={{
                      fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:15,
                      color: ledger.closingBalance >= 0 ? 'var(--blue)' : 'var(--red)',
                    }}>
                      {ledger.closingBalance >= 0 ? '🟢' : '🔴'} {fmtC(ledger.closingBalance)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* ── Pagination ─────────────────────────────────────────────── */}
        {paged.pages > 1 && (
          <div style={{ padding:'12px 16px', display:'flex', justifyContent:'space-between',
            alignItems:'center', borderTop:'1px solid var(--border)' }}>
            <div style={{ fontSize:12, color:'var(--text3)' }}>
              صفحة {paged.page} من {paged.pages} — {paged.total} حركة
            </div>
            <div style={{ display:'flex', gap:6 }}>
              <button onClick={()=>setPage(1)} disabled={!paged.hasPrev} style={pgBtn}>«</button>
              <button onClick={()=>setPage(p=>p-1)} disabled={!paged.hasPrev} style={pgBtn}>‹</button>
              {Array.from({length:Math.min(5,paged.pages)}, (_,i) => {
                const p = Math.max(1, Math.min(paged.pages-4, paged.page-2)) + i;
                return (
                  <button key={p} onClick={()=>setPage(p)}
                    style={{...pgBtn, background:p===paged.page?'var(--accent)':'var(--surface2)',
                      color:p===paged.page?'#fff':'var(--text)', fontWeight:p===paged.page?900:400}}>
                    {p}
                  </button>
                );
              })}
              <button onClick={()=>setPage(p=>p+1)} disabled={!paged.hasNext} style={pgBtn}>›</button>
              <button onClick={()=>setPage(paged.pages)} disabled={!paged.hasNext} style={pgBtn}>»</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const pgBtn = {
  padding:'5px 10px', borderRadius:6, border:'1px solid var(--border)',
  background:'var(--surface2)', color:'var(--text2)', cursor:'pointer',
  fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:700,
};

export default withErrorBoundary(CashLedger, 'CashLedger');
