import { useState, useMemo, useCallback } from 'react';
import { useModal } from '../components/GlobalModal';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC, safeId } from '../utils/helpers';
import SlidePanel from '../components/SlidePanel';
import BranchSelector from '../components/BranchSelector';
import SearchableSelect from '../components/SearchableSelect';

const M_CASH   = 'نقدي';
const M_BANK   = 'تحويل بنكي';
const M_WALLET = 'محافظ إلكترونية';
const MC = { [M_CASH]:'var(--green)', [M_BANK]:'var(--blue)', [M_WALLET]:'var(--purple)' };
const MI = { [M_CASH]:'💵', [M_BANK]:'🏦', [M_WALLET]:'📱' };
const OTHER_INCOME_TYPES = ['إيجار معدات','عمولات','تبرعات','استرداد مشتريات','إيراد استثمار','دعم حكومي','أخرى'];

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

// توليد كود فريد للعملية
function genSaleCode(existingList) {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  const prefix = `SAL-${stamp}-`;
  const used = (existingList||[])
    .map(r => r.code||'')
    .filter(c => c.startsWith(prefix))
    .map(c => parseInt(c.replace(prefix,''),10))
    .filter(n => !isNaN(n));
  const next = used.length > 0 ? Math.max(...used) + 1 : 1;
  return `${prefix}${String(next).padStart(4,'0')}`;
}

function printSalesReport(rows, totals, dateFrom, dateTo, branchName, branches) {
  const fc = n => (n||0).toLocaleString('ar-EG',{minimumFractionDigits:2}) + ' ج.م';
  const today = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
  const grandTotal = (totals.cash||0)+(totals.bank||0)+(totals.wallet||0);
  const tableRows = rows.map((r,i) => {
    const br = branches.find(b=>b.id===r.branchId)?.name || r.branchId;
    const total = (r.cash||0)+(r.bank||0)+(r.wallet||0);
    return `<tr style="background:${i%2===0?'#fff':'#f9fafb'}">
      <td>${r.code||'—'}</td><td>${r.date}</td><td><strong>${br}</strong></td>
      <td style="color:#16a34a;font-family:'Cairo',sans-serif">${r.cash>0?fc(r.cash):'—'}</td>
      <td style="color:#2563eb;font-family:'Cairo',sans-serif">${r.bank>0?fc(r.bank):'—'}</td>
      <td style="color:#7c3aed;font-family:'Cairo',sans-serif">${r.wallet>0?fc(r.wallet):'—'}</td>
      <td style="font-family:'Cairo',sans-serif;font-weight:900">${fc(total)}</td>
      <td style="font-size:11px;color:#6b7280">${r.notes||'—'}</td>
    </tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير المبيعات النقدية</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{font-family:Cairo,sans-serif;direction:rtl;background:#fff;color:#111;padding:24px}
.hdr{display:flex;justify-content:space-between;padding:16px 0 16px;border-bottom:2px solid #e5e7eb;margin-bottom:20px}
.brand{font-family:'Cairo',sans-serif;font-size:26px;font-weight:700;color:#2563eb}.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
.kpi-card{border:1px solid #e5e7eb;border-radius:10px;padding:12px;text-align:center}.kpi-lbl{font-size:11px;color:#6b7280;font-weight:700;margin-bottom:4px}.kpi-val{font-size:16px;font-weight:900}
table{width:100%;border-collapse:collapse;font-size:12px}th{background:#1e3a8a;color:#fff;padding:9px 10px;text-align:right;font-weight:700}
td{padding:8px 10px;border-bottom:1px solid #f3f4f6;text-align:right}.tr-total td{background:#f0fdf4!important;font-weight:900;border-top:2px solid #16a34a}
.footer{text-align:center;font-size:10px;color:#9ca3af;padding-top:10px;border-top:1px solid #f3f4f6;margin-top:10px}
.no-print{text-align:center;padding:16px 0}.btn-p{padding:8px 24px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:Cairo,sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.no-print{display:none}@page{margin:1cm;size:A4 landscape}}
</style></head><body>
<div class="hdr">
  <div><div class="brand">Costify POS</div><div style="font-size:11px;color:#6b7280">Control Your Costs. Grow Your Profit.</div>
    <h2 style="font-size:18px;margin-top:8px">📊 تقرير المبيعات النقدية</h2>
    <div style="font-size:12px;color:#6b7280;margin-top:4px">${dateFrom||dateTo?`الفترة: ${dateFrom||'—'} ← ${dateTo||'—'}`:'جميع التواريخ'}${branchName?' | الفرع: '+branchName:' | جميع الفروع'}</div>
  </div>
  <div style="text-align:left"><div style="font-size:12px;color:#6b7280">📅 ${today}</div><div style="font-size:11px;color:#9ca3af;margin-top:4px">powered by Ashraf Magdy</div></div>
</div>
<div class="kpi">
  <div class="kpi-card" style="border-top:3px solid #16a34a"><div class="kpi-lbl">💵 نقدي</div><div class="kpi-val" style="color:#16a34a">${fc(totals.cash||0)}</div><div style="font-size:10px;color:#9ca3af">${totals.cashCount||0} عملية</div></div>
  <div class="kpi-card" style="border-top:3px solid #2563eb"><div class="kpi-lbl">🏦 تحويل بنكي</div><div class="kpi-val" style="color:#2563eb">${fc(totals.bank||0)}</div><div style="font-size:10px;color:#9ca3af">${totals.bankCount||0} عملية</div></div>
  <div class="kpi-card" style="border-top:3px solid #7c3aed"><div class="kpi-lbl">📱 محافظ</div><div class="kpi-val" style="color:#7c3aed">${fc(totals.wallet||0)}</div><div style="font-size:10px;color:#9ca3af">${totals.walletCount||0} عملية</div></div>
  <div class="kpi-card" style="border-top:3px solid #0f172a"><div class="kpi-lbl">💰 الإجمالي</div><div class="kpi-val">${fc(grandTotal)}</div><div style="font-size:10px;color:#9ca3af">${rows.length} سجل</div></div>
</div>
<table><thead><tr><th>الكود</th><th>التاريخ</th><th>الفرع</th><th style="color:#86efac">💵 نقدي</th><th style="color:#93c5fd">🏦 بنك</th><th style="color:#c4b5fd">📱 محافظ</th><th>💰 الإجمالي</th><th>ملاحظات</th></tr></thead>
<tbody>${tableRows}
<tr class="tr-total"><td colspan="3">الإجمالي (${rows.length} سجل)</td>
<td style="color:#16a34a;font-family:'Cairo',sans-serif">${fc(totals.cash||0)}</td>
<td style="color:#2563eb;font-family:'Cairo',sans-serif">${fc(totals.bank||0)}</td>
<td style="color:#7c3aed;font-family:'Cairo',sans-serif">${fc(totals.wallet||0)}</td>
<td style="font-family:'Cairo',sans-serif;font-size:15px">${fc(grandTotal)}</td><td></td></tr>
</tbody></table>
<div class="footer">Costify POS — Control Your Costs. Grow Your Profit. | powered by Ashraf Magdy</div>
<div class="no-print"><button class="btn-p" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
  const w = window.open('','_blank','width=1200,height=860,scrollbars=yes');
  if (!w) { modal.popupBlocked(); return; }
  w.document.write(html); w.document.close();
}

function CashSalesModule({ cashSales, setCashSales, otherIncome=[], setOtherIncome,
  branches, branchFilter, setBranchFilter }) {

  const today = new Date().toISOString().slice(0,10);
  const [activeTab,    setActiveTab]    = useState('sales');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');
  const [filterBranch, setFilterBranch] = useState('ALL');
  const modal = useModal();
  const [salePanelOpen,  setSalePanelOpen]  = useState(false);
  const [otherPanelOpen, setOtherPanelOpen] = useState(false);

  // ── فورم المبيعات الجديد ─────────────────────────────────────
  const emptySale = () => ({
    date: today,
    code: genSaleCode(cashSales),
    branchId: branchFilter !== 'ALL' ? branchFilter : '',
    cash: '', bank: '', wallet: '',
    notes: '',
  });
  const [sForm,   setSForm]   = useState(emptySale);
  const [sErrors, setSErrors] = useState({});

  const sTotal = (+sForm.cash||0) + (+sForm.bank||0) + (+sForm.wallet||0);

  const openSalePanel = () => {
    setSForm(emptySale());
    setSErrors({});
    setSalePanelOpen(true);
  };

  const validateSale = () => {
    const e = {};
    if (!sForm.date)     e.date     = 'التاريخ مطلوب';
    if (!sForm.branchId) e.branchId = 'اختر الفرع';
    if (sTotal <= 0)     e.total    = 'يجب إدخال مبلغ في وسيلة دفع واحدة على الأقل';
    setSErrors(e); return !Object.keys(e).length;
  };

  const handleSaveSale = () => {
    if (!validateSale()) return;
    const entries = [];
    const baseId = safeId(cashSales, 'CS');
    const code = sForm.code;
    // نحفظ كل وسيلة دفع كـ record منفصل
    if (+sForm.cash   > 0) entries.push({ id: baseId+'C', code, date: sForm.date, branchId: sForm.branchId, amount: +sForm.cash,   method: M_CASH,   notes: sForm.notes });
    if (+sForm.bank   > 0) entries.push({ id: baseId+'B', code, date: sForm.date, branchId: sForm.branchId, amount: +sForm.bank,   method: M_BANK,   notes: sForm.notes });
    if (+sForm.wallet > 0) entries.push({ id: baseId+'W', code, date: sForm.date, branchId: sForm.branchId, amount: +sForm.wallet, method: M_WALLET, notes: sForm.notes });
    setCashSales(prev => [...prev, ...entries]);
    setSalePanelOpen(false);
  };

  // ── فورم الإيرادات الأخرى ────────────────────────────────────
  const emptyOther = () => ({
    date: today,
    branchId: branchFilter !== 'ALL' ? branchFilter : '',
    type: OTHER_INCOME_TYPES[0], description: '', amount: '', method: M_CASH, notes: '',
  });
  const [oForm,   setOForm]   = useState(emptyOther);
  const [oErrors, setOErrors] = useState({});

  const validateOther = () => {
    const e = {};
    if (!oForm.date)               e.date        = 'التاريخ مطلوب';
    if (!oForm.branchId)           e.branchId    = 'اختر الفرع';
    if (!oForm.description.trim()) e.description = 'البيان مطلوب';
    if (!oForm.amount || +oForm.amount <= 0) e.amount = 'أدخل مبلغاً صحيحاً';
    setOErrors(e); return !Object.keys(e).length;
  };
  const handleSaveOther = () => {
    if (!validateOther()) return;
    setOtherIncome(prev => [...prev, {...oForm, id:safeId(prev,'OI'), amount:+oForm.amount}]);
    setOtherPanelOpen(false);
  };

  // ── pivot: group by (date + branch + code) ───────────────────
  const pivotRows = useMemo(() => {
    let f = cashSales;
    if (filterBranch !== 'ALL') f = f.filter(s => s.branchId === filterBranch);
    if (dateFrom) f = f.filter(s => s.date >= dateFrom);
    if (dateTo)   f = f.filter(s => s.date <= dateTo);
    const map = {};
    f.forEach(s => {
      const k = s.code || `${s.date}__${s.branchId}`;
      if (!map[k]) map[k] = { code:s.code||k, date:s.date, branchId:s.branchId, cash:0, bank:0, wallet:0, notes:'' };
      if (s.method === M_CASH)      map[k].cash   += +s.amount;
      else if (s.method === M_BANK) map[k].bank   += +s.amount;
      else                           map[k].wallet += +s.amount;
      if (s.notes) map[k].notes = s.notes;
    });
    return Object.values(map).sort((a,b) => b.date.localeCompare(a.date) || b.code?.localeCompare(a.code||''));
  }, [cashSales, filterBranch, dateFrom, dateTo]);

  const totals = useMemo(() => ({
    cash:        pivotRows.reduce((s,r) => s+r.cash,   0),
    bank:        pivotRows.reduce((s,r) => s+r.bank,   0),
    wallet:      pivotRows.reduce((s,r) => s+r.wallet, 0),
    cashCount:   cashSales.filter(s=>s.method===M_CASH).length,
    bankCount:   cashSales.filter(s=>s.method===M_BANK).length,
    walletCount: cashSales.filter(s=>s.method!==M_CASH&&s.method!==M_BANK).length,
  }), [pivotRows, cashSales]);

  const grandTotal = totals.cash + totals.bank + totals.wallet;
  const hasFilter  = dateFrom || dateTo || filterBranch !== 'ALL';
  const clearF     = () => { setDateFrom(''); setDateTo(''); setFilterBranch('ALL'); };
  const selBrName  = filterBranch === 'ALL' ? '' : branches.find(b=>b.id===filterBranch)?.name||'';

  const bfOther     = filterBranch === 'ALL' ? otherIncome : otherIncome.filter(o => o.branchId === filterBranch);
  const filteredOth = bfOther.filter(o => !dateFrom||o.date>=dateFrom).filter(o => !dateTo||o.date<=dateTo);
  const grandOther  = filteredOth.reduce((s,r) => s+r.amount, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">المبيعات النقدية والإيرادات</div>
          <div className="page-sub">// نقدي + بنك + محافظ — مرتبطة بالخزنة</div>
        </div>
        <button className="btn btn-primary" style={{gap:6,display:'flex',alignItems:'center'}}
          onClick={() => printSalesReport(pivotRows, totals, dateFrom, dateTo, selBrName, branches)}>
          🖨️ طباعة PDF
        </button>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      <div className="tabs">
        <div className={`tab${activeTab==='sales'?' active':''}`} onClick={()=>setActiveTab('sales')}>💵 المبيعات النقدية</div>
        <div className={`tab${activeTab==='other'?' active':''}`} onClick={()=>setActiveTab('other')}>💎 إيرادات أخرى</div>
      </div>

      {activeTab === 'sales' && (
        <div className="card">
          {/* فلاتر */}
          <div className="list-toolbar">
            <div className="list-toolbar-right" style={{flexWrap:'wrap',gap:8}}>
              <div style={{display:'flex',alignItems:'center',gap:6}}>
                <span style={{fontSize:12,color:'var(--text3)',fontWeight:700}}>من</span>
                <input className="form-input" type="date" value={dateFrom} style={{width:155}}
                  onChange={e=>setDateFrom(e.target.value)} />
              </div>
              <div style={{display:'flex',alignItems:'center',gap:6}}>
                <span style={{fontSize:12,color:'var(--text3)',fontWeight:700}}>إلى</span>
                <input className="form-input" type="date" value={dateTo} style={{width:155}}
                  onChange={e=>setDateTo(e.target.value)} />
              </div>
              <select className="form-select" style={{minWidth:170}} value={filterBranch} onChange={e=>setFilterBranch(e.target.value)}>
                <option value="ALL">جميع الفروع</option>
                {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              {hasFilter && <button className="btn btn-ghost btn-sm" onClick={clearF}>✕ مسح</button>}
            </div>
            <div className="list-toolbar-left">
              <span style={{color:'var(--green)',fontWeight:900,fontSize:14,fontFamily:'Cairo,sans-serif'}}>{fmtC(grandTotal)}</span>
              <button className="btn-add" onClick={openSalePanel}>+ تسجيل مبيعات</button>
            </div>
          </div>

          {/* KPIs */}
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:16}}>
            {[
              ['💵 نقدي',    totals.cash,   'var(--green)' ],
              ['🏦 بنك',     totals.bank,   'var(--blue)'  ],
              ['📱 محافظ',  totals.wallet, 'var(--purple)'],
              ['💰 الإجمالي',grandTotal,    'var(--text)'  ],
            ].map(([l,v,c]) => (
              <div key={l} style={{background:'var(--surface2)',borderRadius:10,padding:'10px 14px',textAlign:'center',border:'1px solid var(--border)'}}>
                <div style={{fontSize:11,color:'var(--text3)',fontWeight:700,marginBottom:3}}>{l}</div>
                <div style={{fontFamily:'Cairo,sans-serif',fontSize:15,fontWeight:900,color:c}}>{fmtC(v)}</div>
              </div>
            ))}
          </div>

          {/* الجدول */}
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>الكود</th><th>التاريخ</th><th>الفرع</th>
                <th style={{textAlign:'center',color:'var(--green)'}}>💵 نقدي</th>
                <th style={{textAlign:'center',color:'var(--blue)'}}>🏦 بنك</th>
                <th style={{textAlign:'center',color:'var(--purple)'}}>📱 محافظ</th>
                <th style={{textAlign:'center'}}>💰 الإجمالي</th>
                <th>ملاحظات</th><th></th>
              </tr></thead>
              <tbody>
                {pivotRows.length===0 && (
                  <tr><td colSpan={9}>
                    <div className="empty-state">
                      <div className="empty-state-icon">💵</div>
                      <div className="empty-state-title">لا توجد مبيعات</div>
                      <div className="empty-state-sub">اضغط "+ تسجيل مبيعات" للبدء</div>
                    </div>
                  </td></tr>
                )}
                {pivotRows.map((r,i) => {
                  const br    = branches.find(b=>b.id===r.branchId);
                  const total = r.cash + r.bank + r.wallet;
                  return (
                    <tr key={r.code||i}>
                      <td><span className="td-code" style={{fontFamily:'Cairo,sans-serif',fontSize:11}}>{r.code||'—'}</span></td>
                      <td className="td-mono">{r.date}</td>
                      <td><span className="badge badge-branch">{br?.name||r.branchId}</span></td>
                      <td className="td-mono" style={{textAlign:'center',color:'var(--green)'}}>{r.cash>0?fmtC(r.cash):'—'}</td>
                      <td className="td-mono" style={{textAlign:'center',color:'var(--blue)'}}>{r.bank>0?fmtC(r.bank):'—'}</td>
                      <td className="td-mono" style={{textAlign:'center',color:'var(--purple)'}}>{r.wallet>0?fmtC(r.wallet):'—'}</td>
                      <td className="td-mono" style={{textAlign:'center',fontWeight:900}}>{fmtC(total)}</td>
                      <td style={{fontSize:11,color:'var(--text3)'}}>{r.notes||'—'}</td>
                      <td>
                        <button className="btn btn-danger btn-sm" onClick={()=>{
                          const code = r.code;
                          setCashSales(prev => code
                            ? prev.filter(s => s.code !== code)
                            : prev.filter(s => !(s.date===r.date && s.branchId===r.branchId)));
                        }}>حذف</button>
                      </td>
                    </tr>
                  );
                })}
                {pivotRows.length>0 && (
                  <tr className="totals-row">
                    <td colSpan={3} className="td-main">الإجمالي ({pivotRows.length} عملية)</td>
                    <td className="td-mono" style={{textAlign:'center',color:'var(--green)'}}>{fmtC(totals.cash)}</td>
                    <td className="td-mono" style={{textAlign:'center',color:'var(--blue)'}}>{fmtC(totals.bank)}</td>
                    <td className="td-mono" style={{textAlign:'center',color:'var(--purple)'}}>{fmtC(totals.wallet)}</td>
                    <td className="td-mono" style={{textAlign:'center',fontWeight:900}}>{fmtC(grandTotal)}</td>
                    <td colSpan={2}></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'other' && (
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <select className="form-select" style={{minWidth:170}} value={filterBranch} onChange={e=>setFilterBranch(e.target.value)}>
                <option value="ALL">جميع الفروع</option>
                {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="list-toolbar-left">
              <span style={{color:'var(--accent)',fontWeight:900,fontSize:13}}>{fmtC(grandOther)}</span>
              <button className="btn-add" style={{background:'var(--accent)'}} onClick={()=>{setOForm(emptyOther());setOErrors({});setOtherPanelOpen(true);}}>+ إيراد آخر</button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>التاريخ</th><th>الفرع</th><th>النوع</th><th>البيان</th><th>طريقة الاستلام</th><th>المبلغ</th><th></th></tr></thead>
              <tbody>
                {filteredOth.length===0 && (<tr><td colSpan={7}><div className="empty-state"><div className="empty-state-icon">💎</div><div className="empty-state-title">لا توجد إيرادات أخرى</div></div></td></tr>)}
                {filteredOth.map(o => {
                  const br = branches.find(b=>b.id===o.branchId);
                  return (
                    <tr key={o.id}>
                      <td className="td-mono">{o.date}</td>
                      <td><span className="badge badge-branch">{br?.name}</span></td>
                      <td><span style={{color:'var(--accent)',fontWeight:700,fontSize:12}}>{o.type}</span></td>
                      <td className="td-main">{o.description}</td>
                      <td><span style={{color:MC[o.method]||'var(--text2)',fontWeight:700,fontSize:12}}>{MI[o.method]||'💳'} {o.method}</span></td>
                      <td className="td-mono" style={{color:'var(--accent)',fontWeight:700}}>{fmtC(o.amount)}</td>
                      <td><button className="btn btn-danger btn-sm" onClick={()=>setOtherIncome(otherIncome.filter(x=>x.id!==o.id))}>حذف</button></td>
                    </tr>
                  );
                })}
                {filteredOth.length>0 && (<tr className="totals-row"><td colSpan={5} className="td-main">الإجمالي</td><td className="td-mono" style={{color:'var(--accent)'}}>{fmtC(grandOther)}</td><td></td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ SlidePanel: تسجيل مبيعات ══ */}
      <SlidePanel open={salePanelOpen} onClose={()=>setSalePanelOpen(false)}
        title="تسجيل مبيعات يومية" subtitle="// نقدي + بنك + محافظ" icon="💵" width={460}>

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          <Field label="التاريخ" required error={sErrors.date}>
            <input className={`form-input${sErrors.date?' error':''}`} type="date" value={sForm.date}
              onChange={e=>{setSForm(f=>({...f,date:e.target.value}));setSErrors(v=>({...v,date:''}));}} />
          </Field>
          <Field label="كود العملية">
            <input className="form-input" value={sForm.code} readOnly
              style={{fontFamily:'Cairo,sans-serif',background:'var(--surface2)',color:'var(--text3)',cursor:'default'}} />
          </Field>
        </div>

        <Field label="الفرع" required error={sErrors.branchId}>
          <SearchableSelect
                value={sForm.branchId}
                onChange={id => { setSForm(f=>({...f,branchId:id}));setSErrors(v=>({...v,branchId:""})) }}
                options={branches.map(b => ({ value:b.id, label:b.name, icon:"🏪" }))}
                placeholder="-- اختر الفرع --"
                error={sErrors.branchId}
                clearable
              />
        </Field>

        <div style={{padding:'12px 14px',borderRadius:10,background:'var(--surface2)',border:'1px solid var(--border)',marginBottom:4}}>
          <div style={{fontSize:12,fontWeight:800,color:'var(--text2)',marginBottom:10}}>💳 وسائل الدفع</div>
          <div style={{display:'flex',flexDirection:'column',gap:10}}>
            {[
              [M_CASH,   'cash',   '💵', 'var(--green)' ],
              [M_BANK,   'bank',   '🏦', 'var(--blue)'  ],
              [M_WALLET, 'wallet', '📱', 'var(--purple)'],
            ].map(([label, key, icon, color]) => (
              <div key={key} style={{display:'flex',alignItems:'center',gap:10}}>
                <div style={{width:110,display:'flex',alignItems:'center',gap:6,flexShrink:0}}>
                  <span style={{fontSize:16}}>{icon}</span>
                  <span style={{fontSize:12,fontWeight:700,color}}>{label}</span>
                </div>
                <input type="number" min="0" step="0.01" placeholder="0.00"
                  value={sForm[key]}
                  onChange={e=>setSForm(f=>({...f,[key]:e.target.value}))}
                  style={{flex:1,padding:'9px 12px',borderRadius:8,border:`1.5px solid ${sForm[key]>0?color:'var(--border2)'}`,
                    background:'var(--surface)',color:'var(--text)',fontFamily:'Cairo,sans-serif',fontWeight:700,fontSize:13,outline:'none',
                    boxShadow:+sForm[key]>0?`0 0 0 3px ${color}22`:'none',transition:'all 0.15s'}} />
                <span style={{fontFamily:'Cairo,sans-serif',fontSize:12,color:'var(--text3)',width:30}}>ج.م</span>
              </div>
            ))}
          </div>
        </div>

        {/* إجمالي تلقائي */}
        <div style={{
          padding:'12px 16px',borderRadius:10,marginBottom:4,
          background: sTotal>0 ? 'rgba(31,212,160,0.08)' : 'var(--surface2)',
          border:`1.5px solid ${sTotal>0?'rgba(31,212,160,0.4)':'var(--border)'}`,
          display:'flex',justifyContent:'space-between',alignItems:'center',
        }}>
          <span style={{fontSize:13,fontWeight:800,color:'var(--text2)'}}>💰 إجمالي المبيعات</span>
          <span style={{fontFamily:'Cairo,sans-serif',fontSize:20,fontWeight:900,color:sTotal>0?'var(--green)':'var(--text3)'}}>{fmtC(sTotal)}</span>
        </div>

        {sErrors.total && <div style={{fontSize:12,color:'var(--red)',fontWeight:700,margin:'4px 0 8px',padding:'8px 12px',background:'rgba(240,82,82,0.07)',borderRadius:8}}>⚠ {sErrors.total}</div>}

        <Field label="ملاحظات">
          <textarea className="form-input" rows={2} placeholder="ملاحظات اختيارية..." value={sForm.notes}
            onChange={e=>setSForm(f=>({...f,notes:e.target.value}))}
            style={{resize:'none'}} />
        </Field>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1,background:'var(--green)'}} onClick={handleSaveSale}>
            💾 تسجيل المبيعات
          </button>
          <button className="btn btn-ghost" onClick={()=>setSalePanelOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ SlidePanel: إيراد آخر ══ */}
      <SlidePanel open={otherPanelOpen} onClose={()=>setOtherPanelOpen(false)}
        title="تسجيل إيراد آخر" subtitle="// إيجار · عمولات · استرداد..." icon="💎" width={460}>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          <Field label="التاريخ" required error={oErrors.date}>
            <input className={`form-input${oErrors.date?' error':''}`} type="date" value={oForm.date}
              onChange={e=>{setOForm(f=>({...f,date:e.target.value}));setOErrors(v=>({...v,date:''}));}} />
          </Field>
          <Field label="الفرع" required error={oErrors.branchId}>
            <SearchableSelect
                value={oForm.branchId}
                onChange={id => { setOForm(f=>({...f,branchId:id}));setOErrors(v=>({...v,branchId:""})) }}
                options={branches.map(b => ({ value:b.id, label:b.name, icon:"🏪" }))}
                placeholder="-- اختر الفرع --"
                error={oErrors.branchId}
                clearable
              />
          </Field>
          <Field label="نوع الإيراد">
            <select className="form-select" value={oForm.type} onChange={e=>setOForm(f=>({...f,type:e.target.value}))}>
              {OTHER_INCOME_TYPES.map(t=><option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="طريقة الاستلام">
            <select className="form-select" value={oForm.method} onChange={e=>setOForm(f=>({...f,method:e.target.value}))}>
              {['نقدي','تحويل بنكي','محافظ إلكترونية'].map(m=><option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>
        <Field label="المبلغ (ج.م)" required error={oErrors.amount}>
          <input className={`form-input${oErrors.amount?' error':''}`} type="number" min="0" step="0.01"
            value={oForm.amount} placeholder="0.00"
            onChange={e=>{setOForm(f=>({...f,amount:e.target.value}));setOErrors(v=>({...v,amount:''}));}} />
        </Field>
        <Field label="البيان / الوصف" required error={oErrors.description}>
          <input className={`form-input${oErrors.description?' error':''}`} value={oForm.description}
            placeholder="مثال: إيجار معدة لمطعم آخر"
            onChange={e=>{setOForm(f=>({...f,description:e.target.value}));setOErrors(v=>({...v,description:''}));}} />
        </Field>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1,background:'var(--accent)'}} onClick={handleSaveOther}>+ تسجيل الإيراد</button>
          <button className="btn btn-ghost" onClick={()=>setOtherPanelOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>
    </div>
  );
}

const CashSalesModuleSafe = withErrorBoundary(CashSalesModule, 'CashSalesModule');
export default CashSalesModuleSafe;
