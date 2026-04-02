// src/modules/ledger/SupplierLedger.jsx
// ══════════════════════════════════════════════════════════════════════════
//  Supplier Ledger Report — تقرير حساب المورد
//  Credit = مشتريات آجلة (يزيد الدين)
//  Debit  = سداد          (يقلل الدين)
// ══════════════════════════════════════════════════════════════════════════

import { useState, useMemo, useCallback } from 'react';
import { useModal } from '../../components/GlobalModal';
import { useShallow }         from 'zustand/react/shallow';
import { useFinanceStore }    from '../../stores/useFinanceStore';
import { useCatalogStore }    from '../../stores/useCatalogStore';
import { withErrorBoundary }  from '../../components/ErrorBoundary';
import {
  buildAllJournalEntries, buildSupplierLedger,
  fmtC, fmtDate, paginate,
} from './accountingEngine';

const PAGE_SIZE = 25;

// ── Debt status badge ─────────────────────────────────────────────────────
function DebtBadge({ value }) {
  if (value === 0) return (
    <span style={{ color:'var(--green)', fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:13 }}>
      ✅ لا توجد مديونية
    </span>
  );
  const danger = value > 10000;
  return (
    <span style={{
      fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:13,
      color: danger ? 'var(--red)' : value > 0 ? 'var(--orange)' : 'var(--green)',
    }}>
      {value > 0 ? `${fmtC(value)} مستحق` : `${fmtC(Math.abs(value))} رصيد دائن`}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════════════════
function SupplierLedger({ branches = [] }) {
  // ── Stores ────────────────────────────────────────────────────────────
  const { supplierReceipts, supplierPayments } = useFinanceStore(
    useShallow(s => ({
      supplierReceipts: s.supplierReceipts,
      supplierPayments: s.supplierPayments,
    }))
  );
  const modal = useModal();
  const { suppliers } = useCatalogStore(useShallow(s => ({ suppliers: s.suppliers })));

  // ── Filters ───────────────────────────────────────────────────────────
  const today    = new Date().toISOString().slice(0, 10);
  const firstDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

  const [supplierId, setSupplierId] = useState('');
  const [dateFrom,   setDateFrom]   = useState('');
  const [dateTo,     setDateTo]     = useState(today);
  const [txType,     setTxType]     = useState('');
  const [page,       setPage]       = useState(1);
  const [search,     setSearch]     = useState('');

  const resetPage = useCallback(() => setPage(1), []);

  // ── Build Journal Entries ─────────────────────────────────────────────
  const allEntries = useMemo(() => buildAllJournalEntries({
    supplierReceipts, supplierPayments,
  }), [supplierReceipts, supplierPayments]);

  // ── Build Supplier Ledger ─────────────────────────────────────────────
  const ledger = useMemo(() => buildSupplierLedger(allEntries, {
    supplierId: supplierId || undefined,
    dateFrom:   dateFrom   || undefined,
    dateTo:     dateTo     || undefined,
    txType:     txType     || undefined,
  }), [allEntries, supplierId, dateFrom, dateTo, txType]);

  // ── Search ────────────────────────────────────────────────────────────
  const searched = useMemo(() => {
    if (!search.trim()) return ledger.rows;
    const q = search.toLowerCase();
    return ledger.rows.filter(r =>
      r.description.toLowerCase().includes(q) || r.ref.toLowerCase().includes(q)
    );
  }, [ledger.rows, search]);

  // ── Pagination ────────────────────────────────────────────────────────
  const paged = useMemo(() => paginate(searched, page, PAGE_SIZE), [searched, page]);

  // ── Summary per supplier ──────────────────────────────────────────────
  const supplierSummary = useMemo(() => {
    const map = {};
    allEntries
      .filter(e => e.type === 'SUPPLIER_PURCHASE' || e.type === 'SUPPLIER_PAYMENT')
      .forEach(e => {
        const sId = e.supplierId || 'unknown';
        if (!map[sId]) {
          const sup = suppliers.find(s => s.id === sId);
          map[sId] = { supplierId: sId, name: sup?.name || sId, totalCredit: 0, totalDebit: 0, balance: 0 };
        }
        const line = e.lines.find(l => l.account.code === '2110');
        if (line) {
          map[sId].totalCredit += line.cr;
          map[sId].totalDebit  += line.dr;
          map[sId].balance     += line.cr - line.dr;
        }
      });
    return Object.values(map).sort((a, b) => b.balance - a.balance);
  }, [allEntries, suppliers]);

  // ── PDF Print ─────────────────────────────────────────────────────────
  const handlePrint = () => {
    const sup = suppliers.find(s => s.id === supplierId);
    // ترتيب الصفوف بالتاريخ مع Running Balance صحيح
    let runBal = 0;
    const sortedRows = [...searched].sort((a,b)=>a.date.localeCompare(b.date));
    const rows = sortedRows.map((r, i) => {
      // DR = مدين = سداد (يقلل الدين) — CR = دائن = مشتريات (يزيد الدين)
      runBal += r.credit - r.debit;
      return `
      <tr style="background:${i%2===0?'#fff':'#fafafa'}">
        <td style="padding:8px 10px;color:#374151;font-family:'Cairo',sans-serif;font-size:11px">${r.date}</td>
        <td style="padding:8px 10px">
          <span style="background:${r.type==='SUPPLIER_PAYMENT'?'rgba(22,163,74,0.1)':'rgba(234,88,12,0.1)'};
            color:${r.type==='SUPPLIER_PAYMENT'?'#15803d':'#c2410c'};
            padding:2px 8px;border-radius:5px;font-size:10px;font-weight:800">
            ${r.typeIcon} ${r.typeLabel}
          </span>
        </td>
        <td style="padding:8px 10px;font-size:11px;color:#374151">${r.description}</td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:800;text-align:left;color:#16a34a">
          ${r.debit > 0 ? fmtC(r.debit) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:800;text-align:left;color:#ea580c">
          ${r.credit > 0 ? fmtC(r.credit) : '<span style=\"color:#d1d5db\">—</span>'}
        </td>
        <td style="padding:8px 10px;font-family:'Cairo',sans-serif;font-weight:900;text-align:left;
          color:${runBal>0?'#dc2626':runBal<0?'#16a34a':'#6b7280'}">
          ${runBal===0?'—':fmtC(Math.abs(runBal))+' '+(runBal>0?'مستحق':'رصيد دائن')}
        </td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>كشف حساب مورد — ${sup?.name||''}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cairo',sans-serif;direction:rtl;padding:28px 32px;color:#111;font-size:12px;background:#fff}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:3px solid #1e3a8a;margin-bottom:20px}
.logo{font-size:24px;font-weight:900;color:#1e3a8a;font-family:'Cairo',sans-serif}
.stamp{background:#ea580c;color:#fff;padding:4px 14px;border-radius:6px;font-size:12px;font-weight:700}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}
.kpi{border:1.5px solid #e5e7eb;border-radius:10px;padding:12px;text-align:center}
.kl{font-size:9px;color:#6b7280;font-weight:700;margin-bottom:4px;text-transform:uppercase}
.kv{font-size:15px;font-weight:900;font-family:'Cairo',sans-serif}
.theory{font-size:10px;color:#6b7280;padding:8px 12px;background:#f8fafc;border-right:3px solid #1e3a8a;border-radius:4px;margin-bottom:12px}
table{width:100%;border-collapse:collapse}
th{background:#1e3a8a;color:#fff;padding:9px 10px;text-align:right;font-weight:700;font-size:11px}
td{border-bottom:1px solid #f0f0f0;text-align:right}
tfoot tr{background:#f0f4f8;border-top:2px solid #1e3a8a}
.footer{border-top:1px solid #e0e0e0;padding-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#9ca3af;margin-top:16px}
.pbtn{text-align:center;padding:18px 0}
.btn{padding:10px 28px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.pbtn{display:none}@page{margin:10mm 14mm;size:A4}}
</style></head><body>

<div class="hdr">
  <div>
    <div class="logo">Costify POS</div>
    <div style="font-size:18px;font-weight:900;margin:5px 0">📦 كشف حساب مورد</div>
    <div style="font-size:12px;color:#6b7280">
      🏭 ${sup?.name || 'جميع الموردين'} &nbsp;|&nbsp;
      📅 ${dateFrom||'منذ البداية'} → ${dateTo} &nbsp;|&nbsp;
      ${new Date().toLocaleString('ar-EG')}
    </div>
  </div>
  <div style="text-align:left">
    <div class="stamp">🏭 كشف حساب مورد</div>
  </div>
</div>

<div class="kpis">
  <div class="kpi" style="border-top:3px solid #ea580c">
    <div class="kl">إجمالي المشتريات الآجلة</div>
    <div class="kv" style="color:#ea580c">${fmtC(ledger.totalCredit)}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:3px">دائن CR ↑ يزيد الدين</div>
  </div>
  <div class="kpi" style="border-top:3px solid #16a34a">
    <div class="kl">إجمالي المدفوعات</div>
    <div class="kv" style="color:#16a34a">${fmtC(ledger.totalDebit)}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:3px">مدين DR ↑ يقلل الدين</div>
  </div>
  <div class="kpi" style="border-top:3px solid ${ledger.balance>0?'#dc2626':'#16a34a'}">
    <div class="kl">الرصيد المستحق للمورد</div>
    <div class="kv" style="color:${ledger.balance>0?'#dc2626':'#16a34a'}">${fmtC(Math.abs(ledger.balance))}</div>
    <div style="font-size:10px;color:#6b7280;margin-top:3px">${ledger.balance>0?'مستحق للمورد':ledger.balance<0?'رصيد لصالحنا':'مسدّد بالكامل'}</div>
  </div>
  <div class="kpi" style="border-top:3px solid #6b7280">
    <div class="kl">عدد الحركات</div>
    <div class="kv">${searched.length}</div>
  </div>
</div>

<div class="theory">
  📒 <strong>القاعدة المحاسبية:</strong>
  &nbsp; مدين (DR) = سداد للمورد ← يُقلل الدين &nbsp;|&nbsp;
  دائن (CR) = مشتريات آجلة ← يُزيد الدين &nbsp;|&nbsp;
  الرصيد = Σ دائن − Σ مدين (موجب = مستحق للمورد)
</div>

<table>
  <thead>
    <tr>
      <th>التاريخ</th>
      <th>نوع الحركة</th>
      <th>البيان / المرجع</th>
      <th style="text-align:left;color:#86efac">مدين DR (سداد)</th>
      <th style="text-align:left;color:#fed7aa">دائن CR (مشتريات)</th>
      <th style="text-align:left">الرصيد المستحق</th>
    </tr>
  </thead>
  <tbody>${rows}</tbody>
  <tfoot>
    <tr>
      <td colspan="3" style="padding:10px;font-weight:800;font-size:13px">
        الإجمالي (${sortedRows.length} حركة)
      </td>
      <td style="padding:10px;font-family:'Cairo',sans-serif;color:#16a34a;font-weight:900;text-align:left;font-size:13px">
        ${fmtC(ledger.totalDebit)}
      </td>
      <td style="padding:10px;font-family:'Cairo',sans-serif;color:#ea580c;font-weight:900;text-align:left;font-size:13px">
        ${fmtC(ledger.totalCredit)}
      </td>
      <td style="padding:10px;font-family:'Cairo',sans-serif;font-weight:900;text-align:left;font-size:14px;
        color:${ledger.balance>0?'#dc2626':ledger.balance<0?'#16a34a':'#6b7280'}">
        ${ledger.balance===0?'✅ مسدّد':fmtC(Math.abs(ledger.balance))+' '+(ledger.balance>0?'مستحق':'رصيد دائن')}
      </td>
    </tr>
  </tfoot>
</table>

<div class="footer">
  <span>Costify POS — Double Entry Accounting</span>
  <span>كشف حساب: ${sup?.name||'جميع الموردين'}</span>
</div>
<div class="pbtn"><button class="btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
    const w = window.open('','_blank','width=960,height=750,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html); w.document.close();
  };

  // ══════════════════════════════════════════════════════════════════════
  const selectedSupplier = suppliers.find(s => s.id === supplierId);

  return (
    <div style={{ direction:'rtl', fontFamily:"'Cairo',sans-serif" }}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="page-header" style={{ marginBottom:16 }}>
        <div>
          <div className="page-title">📦 كشف حساب الموردين</div>
          <div className="page-sub">// Supplier Ledger — Accounts Payable</div>
        </div>
        <button onClick={handlePrint} style={{
          padding:'9px 20px', borderRadius:9, border:'none', cursor:'pointer',
          background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)', color:'#fff',
          fontFamily:"'Cairo',sans-serif", fontWeight:800, fontSize:13,
          display:'flex', alignItems:'center', gap:6,
        }}>🖨️ PDF</button>
      </div>

      {/* ── Supplier Summary Cards ──────────────────────────────────────── */}
      {!supplierId && supplierSummary.length > 0 && (
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:800, color:'var(--text)', marginBottom:10 }}>
            📊 ملخص أرصدة الموردين
          </div>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
            {supplierSummary.map(s => (
              <div key={s.supplierId}
                onClick={() => { setSupplierId(s.supplierId); resetPage(); }}
                style={{ background:'var(--surface)', border:'1px solid var(--border)',
                  borderRight:`4px solid ${s.balance > 0 ? 'var(--red)' : 'var(--green)'}`,
                  borderRadius:10, padding:'12px 16px', cursor:'pointer', minWidth:200,
                  transition:'all 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--surface2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--surface)'}
              >
                <div style={{ fontSize:12, fontWeight:800, color:'var(--text)', marginBottom:4 }}>
                  🏭 {s.name}
                </div>
                <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:15, fontWeight:900,
                  color: s.balance > 0 ? 'var(--red)' : 'var(--green)' }}>
                  {s.balance > 0 ? fmtC(s.balance) : '✅ مسدّد'}
                </div>
                {s.balance > 0 && (
                  <div style={{ fontSize:10, color:'var(--text3)', marginTop:3 }}>مستحق للمورد</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── KPI Summary ────────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'المشتريات الآجلة (دائن)', value: fmtC(ledger.totalCredit),  accent:'#dc2626', icon:'📦' },
          { label:'إجمالي المدفوعات (مدين)', value: fmtC(ledger.totalDebit),   accent:'#16a34a', icon:'💳' },
          { label:'المستحق للموردين',         value: fmtC(Math.abs(ledger.balance)), accent: ledger.balance>0?'#dc2626':'#16a34a', icon:'⚖️' },
          { label:'عدد الحركات',              value: searched.length,           accent:'#6b7280', icon:'📋' },
        ].map(k => (
          <div key={k.label} style={{ background:'var(--surface)', borderRadius:10,
            padding:'14px 16px', border:'1px solid var(--border)', borderTop:`3px solid ${k.accent}` }}>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{k.icon} {k.label}</div>
            <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:16, fontWeight:900, color:k.accent }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Filters ────────────────────────────────────────────────────── */}
      <div style={{ background:'var(--surface2)', borderRadius:10, border:'1px solid var(--border)',
        padding:'12px 16px', marginBottom:16, display:'flex', flexWrap:'wrap', gap:10, alignItems:'flex-end' }}>

        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>المورد</span>
          <select value={supplierId} onChange={e=>{setSupplierId(e.target.value);resetPage();}}
            className="form-select" style={{ minWidth:200 }}>
            <option value="">🏭 جميع الموردين</option>
            {suppliers.filter(s=>!s.isDeleted).map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>من تاريخ</span>
          <input type="date" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);resetPage();}}
            className="form-input" style={{ width:155 }} />
        </div>

        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>إلى تاريخ</span>
          <input type="date" value={dateTo} onChange={e=>{setDateTo(e.target.value);resetPage();}}
            className="form-input" style={{ width:155 }} />
        </div>

        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>نوع الحركة</span>
          <select value={txType} onChange={e=>{setTxType(e.target.value);resetPage();}}
            className="form-select" style={{ minWidth:160 }}>
            <option value="">جميع الحركات</option>
            <option value="SUPPLIER_PURCHASE">📦 مشتريات آجلة</option>
            <option value="SUPPLIER_PAYMENT">💳 مدفوعات</option>
          </select>
        </div>

        <div style={{ flex:1, display:'flex', flexDirection:'column', gap:4 }}>
          <span style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>بحث</span>
          <input value={search} onChange={e=>{setSearch(e.target.value);resetPage();}}
            placeholder="بحث في البيان..." className="form-input" />
        </div>

        <button onClick={()=>{setSupplierId('');setDateFrom('');setDateTo(today);setTxType('');setSearch('');setPage(1);}}
          style={{ padding:'8px 14px', borderRadius:8, border:'1px solid var(--border)',
            background:'var(--surface3)', color:'var(--text3)', cursor:'pointer',
            fontFamily:"'Cairo',sans-serif", fontSize:11, fontWeight:700 }}>
          ↺ إعادة
        </button>
      </div>

      {/* ── Ledger Table ───────────────────────────────────────────────── */}
      <div className="card" style={{ padding:0, overflow:'hidden' }}>
        {/* Selected supplier header */}
        {selectedSupplier && (
          <div style={{ padding:'10px 16px', background:'rgba(30,58,138,0.04)',
            borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ display:'flex', gap:16, alignItems:'center' }}>
              <span style={{ fontSize:13, fontWeight:800 }}>🏭 {selectedSupplier.name}</span>
              <span style={{ fontSize:11, color:'var(--text3)' }}>{selectedSupplier.phone || ''}</span>
            </div>
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <span style={{ fontSize:11, color:'var(--text3)' }}>الرصيد المستحق:</span>
              <DebtBadge value={ledger.balance} />
              <button onClick={()=>{setSupplierId('');resetPage();}}
                style={{ fontSize:11, padding:'3px 10px', borderRadius:6,
                  border:'1px solid var(--border)', background:'var(--surface2)',
                  color:'var(--text3)', cursor:'pointer' }}>
                ✕ كل الموردين
              </button>
            </div>
          </div>
        )}

        {/* Theory note */}
        <div style={{ padding:'8px 16px', background:'rgba(234,88,12,0.03)',
          borderBottom:'1px solid var(--border)', fontSize:11, color:'var(--text3)' }}>
          📒 <strong>مدين (DR)</strong> = سداد ← يقلل الدين &nbsp;|&nbsp;
          <strong>دائن (CR)</strong> = مشتريات آجلة ← يزيد الدين &nbsp;|&nbsp;
          الرصيد = دائن − مدين (موجب = مستحق للمورد)
        </div>

        <div style={{ overflowX:'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', minWidth:780 }}>
            <thead>
              <tr style={{ background:'var(--surface2)', borderBottom:'2px solid var(--border)' }}>
                {[
                  {label:'التاريخ',          w:100},
                  {label:'المرجع',            w:80},
                  {label:'النوع',             w:130},
                  {label:'البيان',            w:'auto'},
                  {label:'مدين ↑ (سداد)',     w:130, color:'#16a34a', align:'left'},
                  {label:'دائن ↑ (مشتريات)', w:140, color:'#dc2626', align:'left'},
                  {label:'المستحق للمورد',    w:150, align:'left'},
                ].map(h => (
                  <th key={h.label} style={{
                    padding:'9px 12px', textAlign: h.align||'right',
                    fontSize:11, fontWeight:800, color: h.color||'var(--text2)',
                    width:h.w, whiteSpace:'nowrap',
                  }}>{h.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paged.rows.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign:'center', padding:'48px 0', color:'var(--text3)' }}>
                  <div style={{ fontSize:36, marginBottom:10 }}>📂</div>
                  <div style={{ fontWeight:700 }}>
                    {supplierId ? 'لا توجد حركات لهذا المورد' : 'لا توجد حركات موردين'}
                  </div>
                  <div style={{ fontSize:12, marginTop:6 }}>
                    سجّل مشتريات آجلة أو مدفوعات للموردين لتظهر هنا
                  </div>
                </td></tr>
              ) : paged.rows.map((row, i) => (
                <tr key={row.id} style={{
                  borderBottom:'1px solid var(--border)',
                  background: i%2===0?'transparent':'var(--surface2)',
                }}
                  onMouseEnter={e => e.currentTarget.style.background='rgba(234,88,12,0.03)'}
                  onMouseLeave={e => e.currentTarget.style.background=i%2===0?'transparent':'var(--surface2)'}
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
                    <span style={{
                      background: row.type==='SUPPLIER_PAYMENT' ? 'rgba(22,163,74,0.1)' : 'rgba(234,88,12,0.1)',
                      color:      row.type==='SUPPLIER_PAYMENT' ? 'var(--green)' : 'var(--orange)',
                      padding:'2px 8px', borderRadius:6, fontSize:10, fontWeight:800,
                    }}>
                      {row.typeIcon} {row.typeLabel}
                    </span>
                  </td>
                  <td style={{ padding:'9px 12px', fontSize:12, color:'var(--text)', fontWeight:600 }}>
                    {row.description}
                  </td>
                  {/* Debit — سداد — green */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    {row.debit > 0 && (
                      <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, color:'var(--green)' }}>
                        {fmtC(row.debit)}
                      </span>
                    )}
                  </td>
                  {/* Credit — مشتريات — red/orange */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    {row.credit > 0 && (
                      <span style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, color:'var(--orange)' }}>
                        {fmtC(row.credit)}
                      </span>
                    )}
                  </td>
                  {/* Running Balance */}
                  <td style={{ padding:'9px 12px', textAlign:'left' }}>
                    <span style={{
                      fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:13,
                      color: row.runningBalance > 0 ? 'var(--red)' : row.runningBalance < 0 ? 'var(--green)' : 'var(--text3)',
                    }}>
                      {row.runningBalance === 0 ? '—' : `${fmtC(Math.abs(row.runningBalance))}${row.runningBalance > 0 ? ' مستحق' : ' رصيد'}`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>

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
                    fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14, color:'var(--orange)' }}>
                    {fmtC(ledger.totalCredit)}
                  </td>
                  <td style={{ padding:'10px 12px', textAlign:'left' }}>
                    <DebtBadge value={ledger.balance} />
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination */}
        {paged.pages > 1 && (
          <div style={{ padding:'12px 16px', display:'flex', justifyContent:'space-between',
            alignItems:'center', borderTop:'1px solid var(--border)' }}>
            <div style={{ fontSize:12, color:'var(--text3)' }}>
              صفحة {paged.page} من {paged.pages} — {paged.total} حركة
            </div>
            <div style={{ display:'flex', gap:6 }}>
              <button onClick={()=>setPage(1)} disabled={!paged.hasPrev} style={pgBtn}>«</button>
              <button onClick={()=>setPage(p=>p-1)} disabled={!paged.hasPrev} style={pgBtn}>‹</button>
              {Array.from({length:Math.min(5,paged.pages)},(_,i)=>{
                const p = Math.max(1,Math.min(paged.pages-4,paged.page-2))+i;
                return <button key={p} onClick={()=>setPage(p)}
                  style={{...pgBtn,background:p===paged.page?'var(--accent)':'var(--surface2)',
                    color:p===paged.page?'#fff':'var(--text)',fontWeight:p===paged.page?900:400}}>{p}</button>;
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

export default withErrorBoundary(SupplierLedger, 'SupplierLedger');
