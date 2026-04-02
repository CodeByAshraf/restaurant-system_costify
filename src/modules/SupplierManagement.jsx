import { useState, useMemo } from 'react';
import { useModal } from '../components/GlobalModal';
import { useCatalogStore } from '../stores/useCatalogStore';
import { useShallow } from 'zustand/react/shallow';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC, genId, safeId } from '../utils/helpers';
import CatBadge from '../components/CatBadge';
import SlidePanel from '../components/SlidePanel';
import SearchableSelect from '../components/SearchableSelect';

const SUP_CATS    = ["لحوم","دواجن","ألبان","بقالة","خضروات","مخبوزات","مشروبات","مأكولات بحرية","متنوع"];
const PAY_METHODS = ["نقدي","تحويل بنكي","محفظة إلكترونية"];
const WALLETS     = ["فودافون كاش","اتصالات كاش","أورنج كاش","إنستاباي"];
const PAY_COLOR   = { "نقدي":"var(--green)", "تحويل بنكي":"var(--blue)", "محفظة إلكترونية":"var(--purple)" };
const PAY_ICON    = { "نقدي":"💵", "تحويل بنكي":"🏦", "محفظة إلكترونية":"📱" };

function F({ label, required, error, span, children }) {
  return (
    <div className="sp-form-group" style={span ? { gridColumn: `span ${span}` } : {}}>
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

function buildLedger(recs, pays, dateFrom, dateTo, typeFilter) {
  const entries = [];
  recs.forEach(r => {
    const isCredit = r.paymentType === 'credit' || (!r.paymentType && r.paidStatus !== 'paid');
    const isCash   = r.paymentType === 'cash'   || r.paidStatus === 'paid';
    if (typeFilter === 'payment') return;
    if (typeFilter === 'purchase_cash'   && !isCash)   return;
    if (typeFilter === 'purchase_credit' && !isCredit) return;
    entries.push({
      date:    r.date,
      type:    isCredit ? 'purchase_credit' : 'purchase_cash',
      label:   isCredit ? 'شراء أجل' : 'شراء كاش',
      subLabel: isCash  ? '(تم السداد)' : '(غير مدفوع)',
      ref:     r.invoiceNo || r.id,
      debit:   isCredit ? r.amount : 0,
      credit:  isCash   ? r.amount : 0,
      notes:   r.notes || '',
      id:      r.id,
    });
  });
  pays.forEach(p => {
    if (typeFilter && typeFilter !== 'payment') return;
    entries.push({
      date:    p.date,
      type:    'payment',
      label:   'سداد مورد',
      subLabel: `(${p.method}${p.walletName ? ' — ' + p.walletName : ''})`,
      ref:     p.id,
      debit:   0,
      credit:  p.amount,
      notes:   p.notes || '',
      id:      p.id,
    });
  });
  const filtered = entries.filter(e => {
    if (dateFrom && e.date < dateFrom) return false;
    if (dateTo   && e.date > dateTo)   return false;
    return true;
  });
  filtered.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  let running = 0;
  filtered.forEach(e => { running += e.debit - e.credit; e.balance = running; });
  return filtered;
}

function printSupplierReport(sup, ledger, totalDebit, totalCredit, finalBalance) {
  const today    = new Date().toLocaleDateString('ar-EG', { year:'numeric', month:'long', day:'numeric' });
  const balColor = finalBalance > 0 ? '#dc2626' : finalBalance < 0 ? '#059669' : '#6b7280';
  const balLabel = finalBalance > 0 ? 'مستحق للمورد' : finalBalance < 0 ? 'دائن (زيادة سداد)' : 'متوازن';

  const rows = ledger.map((e, i) => {
    const bg   = i % 2 === 0 ? '#fff' : '#f9fafb';
    const dCol = e.debit  > 0 ? '#dc2626' : '#9ca3af';
    const cCol = e.credit > 0 ? '#059669' : '#9ca3af';
    const bCol = e.balance > 0 ? '#dc2626' : e.balance < 0 ? '#059669' : '#374151';
    const tBg  = e.type === 'payment' ? '#d1fae5' : e.type === 'purchase_cash' ? '#eff6ff' : '#fff7ed';
    const tFg  = e.type === 'payment' ? '#065f46' : e.type === 'purchase_cash' ? '#1e40af' : '#92400e';
    return `<tr style="background:${bg}">
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:12px;font-family:'Cairo',sans-serif">${e.date}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6">
        <span style="background:${tBg};color:${tFg};padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700">${e.label}</span>
        <span style="font-size:10px;color:#6b7280;margin-right:4px">${e.subLabel}</span>
      </td>
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-size:12px;color:#374151;font-family:'Cairo',sans-serif">${e.ref}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-weight:700;color:${dCol};text-align:left;font-family:'Cairo',sans-serif">${e.debit > 0 ? e.debit.toLocaleString('ar-EG',{minimumFractionDigits:2}) : '—'}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-weight:700;color:${cCol};text-align:left;font-family:'Cairo',sans-serif">${e.credit > 0 ? e.credit.toLocaleString('ar-EG',{minimumFractionDigits:2}) : '—'}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #f3f4f6;font-weight:900;color:${bCol};text-align:left;font-family:'Cairo',sans-serif">${Math.abs(e.balance).toLocaleString('ar-EG',{minimumFractionDigits:2})}</td>
    </tr>`;
  }).join('');

  const html = `<div style="font-family:Cairo,sans-serif;direction:rtl;padding:32px;max-width:960px;margin:0 auto">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;padding-bottom:16px;border-bottom:3px solid #1b2b45">
      <div>
        <div style="font-size:11px;color:#6b7280;font-weight:700;letter-spacing:0.1em;margin-bottom:4px">O-CASH v5.0 — MASTER THE MENU, CONTROL THE CASH</div>
        <h1 style="margin:0 0 4px;font-size:22px;font-weight:900;color:#111827">كشف حساب مورد</h1>
        <div style="font-size:15px;font-weight:700;color:#374151">${sup.name}</div>
        <div style="font-size:12px;color:#6b7280;margin-top:3px">${[sup.contact,sup.phone?'· '+sup.phone:'',sup.category?'· '+sup.category:''].filter(Boolean).join(' ')}</div>
      </div>
      <div style="text-align:left"><div style="font-size:11px;color:#6b7280;margin-bottom:3px">تاريخ التقرير</div><div style="font-weight:800">${today}</div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:28px">
      <div style="border:1px solid #fecaca;border-radius:12px;padding:16px;text-align:center;background:#fef2f2">
        <div style="font-size:11px;color:#dc2626;font-weight:700;margin-bottom:6px">📦 إجمالي المشتريات (مدين)</div>
        <div style="font-size:22px;font-weight:900;color:#dc2626;font-family:'Cairo',sans-serif">${totalDebit.toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م</div>
      </div>
      <div style="border:1px solid #bbf7d0;border-radius:12px;padding:16px;text-align:center;background:#f0fdf4">
        <div style="font-size:11px;color:#059669;font-weight:700;margin-bottom:6px">💳 إجمالي المدفوعات (دائن)</div>
        <div style="font-size:22px;font-weight:900;color:#059669;font-family:'Cairo',sans-serif">${totalCredit.toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م</div>
      </div>
      <div style="border:1px solid ${finalBalance>0?'#fecaca':'#bbf7d0'};border-radius:12px;padding:16px;text-align:center;background:${finalBalance>0?'#fef2f2':'#f0fdf4'}">
        <div style="font-size:11px;color:${balColor};font-weight:700;margin-bottom:6px">⚖️ الرصيد الختامي</div>
        <div style="font-size:20px;font-weight:900;color:${balColor};font-family:'Cairo',sans-serif">${Math.abs(finalBalance).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م</div>
        <div style="font-size:11px;color:${balColor};margin-top:4px">${balLabel}</div>
      </div>
    </div>
    <h3 style="font-size:14px;font-weight:800;color:#1b2b45;border-right:4px solid #1b2b45;padding-right:10px;margin-bottom:12px">سجل العمليات التفصيلي</h3>
    <table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr style="background:#1b2b45;color:#fff">
        <th style="padding:10px;text-align:right">التاريخ</th>
        <th style="padding:10px;text-align:right">نوع العملية</th>
        <th style="padding:10px;text-align:right">رقم المرجع</th>
        <th style="padding:10px;text-align:left">مدين (ج.م)</th>
        <th style="padding:10px;text-align:left">دائن (ج.م)</th>
        <th style="padding:10px;text-align:left">الرصيد (ج.م)</th>
      </tr></thead>
      <tbody>${rows || '<tr><td colspan="6" style="text-align:center;padding:24px;color:#9ca3af">لا توجد عمليات</td></tr>'}</tbody>
      <tfoot><tr style="background:#f1f5f9;border-top:2px solid #1b2b45">
        <td colspan="3" style="padding:12px;font-weight:900;font-size:13px">الإجماليات</td>
        <td style="padding:12px;font-weight:900;color:#dc2626;font-family:'Cairo',sans-serif;text-align:left">${totalDebit.toLocaleString('ar-EG',{minimumFractionDigits:2})}</td>
        <td style="padding:12px;font-weight:900;color:#059669;font-family:'Cairo',sans-serif;text-align:left">${totalCredit.toLocaleString('ar-EG',{minimumFractionDigits:2})}</td>
        <td style="padding:12px;font-weight:900;color:${balColor};font-family:'Cairo',sans-serif;text-align:left">${Math.abs(finalBalance).toLocaleString('ar-EG',{minimumFractionDigits:2})}</td>
      </tr></tfoot>
    </table>
    <div style="margin-top:20px;padding:14px 18px;background:${finalBalance>0?'#fef2f2':'#f0fdf4'};border:1px solid ${finalBalance>0?'#fecaca':'#bbf7d0'};border-radius:10px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-weight:800;font-size:14px">⚖️ الرصيد الختامي للمورد</span>
      <span style="font-weight:900;font-size:18px;color:${balColor};font-family:'Cairo',sans-serif">
        ${finalBalance>0?`مستحق للمورد: ${finalBalance.toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م`:finalBalance<0?`دائن — زيادة دفع: ${Math.abs(finalBalance).toLocaleString('ar-EG',{minimumFractionDigits:2})} ج.م`:'متوازن تماماً ✓'}
      </span>
    </div>
  </div>`;

  const w = window.open('','_blank','width=1050,height=800');
  if (!w) { modal.popupBlocked(); return; }
  w.document.write(`<html><head><title>كشف حساب — ${sup.name}</title>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
    <style>*{box-sizing:border-box}body{margin:0}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>
    </head><body>${html}<script>window.onload=()=>{window.print();}<\/script></body></html>`);
  w.document.close();
}

function SupplierManagement({
  suppliers, setSuppliers,
  supplierReceipts = [], setSupplierReceipts = () => {},
  supplierPayments = [], setSupplierPayments = () => {},
  purchases = [], branches = [], branchVaultBalances = {},
  addLog, currentUser
}) {
  const [tab, setTab] = useState("list");
  const modal = useModal();
  const [supPanel, setSupPanel]   = useState(false);
  const [payPanel, setPayPanel]   = useState(false);
  const [editSupId, setEditSupId] = useState(null);
  const [editPayId, setEditPayId] = useState(null);
  const [itemSearch, setItemSearch] = useState('');

  // ── Catalog items — for linkedItems selection ─────────────────
  const { items: catalogItems } = useCatalogStore(
    useShallow(s => ({ items: s.items || [] }))
  );

  const emptyS = (list) => ({ id: genId(list, "SUP"), name:"", contact:"", phone:"", category:"لحوم", email:"", address:"", linkedItems:[] });
  const emptyP = () => ({ supplierId:"", date:new Date().toISOString().slice(0,10), amount:"", method:"نقدي", walletName:"", branchId:"", notes:"" });

  const [sForm, setSForm] = useState(() => emptyS([]));
  const [pForm, setPForm] = useState(emptyP);
  const [errS, setErrS] = useState({});
  const [errP, setErrP] = useState({});

  const [reportSup,  setReportSup]  = useState("");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo,   setReportTo]   = useState("");
  const [reportType, setReportType] = useState("");

  const [sSearch,  setSSearch]  = useState("");
  const [rSearch,  setRSearch]  = useState("");
  const [rDate,    setRDate]    = useState("");
  const [rPayType, setRPayType] = useState("");
  const [pSearch,  setPSearch]  = useState("");
  const [pDate,    setPDate]    = useState("");

  const supplierStats = useMemo(() => {
    const map = {};
    suppliers.forEach(s => {
      const recs = supplierReceipts.filter(r => r.supplierId === s.id);
      const pays = supplierPayments.filter(p => p.supplierId === s.id);
      const creditPurchases = recs.reduce((a, r) => {
        const isCredit = r.paymentType === 'credit' || (!r.paymentType && r.paidStatus !== 'paid');
        return a + (isCredit ? r.amount : 0);
      }, 0);
      const totalPaid = pays.reduce((a, p) => a + Number(p.amount), 0);
      const totalAll  = recs.reduce((a, r) => a + Number(r.amount), 0);
      map[s.id] = { totalReceipts: totalAll, creditPurchases, totalPaid, balance: creditPurchases - totalPaid };
    });
    return map;
  }, [suppliers, supplierReceipts, supplierPayments]);

  const totalRecAll  = supplierReceipts.reduce((a,r) => a + Number(r.amount), 0);
  const totalPaidAll = supplierPayments.reduce((a,p) => a + Number(p.amount), 0);
  const totalDueAll  = suppliers.reduce((s, sup) => s + Math.max(0, supplierStats[sup.id]?.balance || 0), 0);

  const openAddSup  = () => { setSForm(emptyS(suppliers)); setEditSupId(null); setErrS({}); setSupPanel(true); };
  const openEditSup = (s) => { setSForm({...s, linkedItems:s.linkedItems||[]}); setEditSupId(s.id); setErrS({}); setSupPanel(true); };
  const openAddPay  = (prefillSup="") => { setPForm({...emptyP(), supplierId:prefillSup}); setEditPayId(null); setErrP({}); setPayPanel(true); };

  const validateS = () => { const e={}; if(!sForm.name.trim()) e.name="الاسم مطلوب"; setErrS(e); return !Object.keys(e).length; };
  const validateP = () => {
    const e={};
    if(!pForm.supplierId) e.supplierId="اختر المورد";
    if(!pForm.date)       e.date="التاريخ مطلوب";
    if(!pForm.amount||+pForm.amount<=0) e.amount="أدخل مبلغاً صحيحاً";
    if(!pForm.branchId)   e.branchId="اختر الفرع";
    if(pForm.method==="محفظة إلكترونية"&&!pForm.walletName) e.walletName="اختر المحفظة";
    // تحقق من رصيد الخزنة
    if(pForm.branchId && +pForm.amount > 0) {
      const vb  = branchVaultBalances[pForm.branchId];
      const methodKey = pForm.method === 'تحويل بنكي' ? 'تحويل بنكي'
        : (pForm.method === 'محفظة إلكترونية' || pForm.method === 'محافظ إلكترونية') ? 'محافظ إلكترونية'
        : 'نقدي';
      const bal = vb?.byMethod?.[methodKey]?.balance ?? (vb?.balance ?? 0);
      if(+pForm.amount > bal) e.amount = `رصيد الخزنة غير كافٍ — المتاح: ${fmtC(bal)}`;
    }
    setErrP(e); return !Object.keys(e).length;
  };

  const handleSaveS = () => {
    if(!validateS()) return;
    if(editSupId) { setSuppliers(suppliers.map(s=>s.id===editSupId?sForm:s)); addLog?.({userName:currentUser,action:'update',module:'suppliers',recordId:editSupId,description:`تعديل مورد: ${sForm.name}`}); }
    else { setSuppliers(prev => [...prev, sForm]); addLog?.({userName:currentUser,action:'create',module:'suppliers',recordId:sForm.id,description:`إضافة مورد: ${sForm.name}`}); }
    setSupPanel(false); setEditSupId(null);
  };

  const handleSaveP = () => {
    if(!validateP()) return;
    const entry = {
      ...pForm,
      id:       editPayId || (safeId(supplierPayments, "SP")),
      amount:   +pForm.amount,
      branchId: pForm.branchId,   // مطلوب للخصم التلقائي من خزنة الفرع
    };
    if(editPayId) setSupplierPayments(supplierPayments.map(p=>p.id===editPayId?entry:p));
    else setSupplierPayments(prev => [...prev, entry]);
    const supName = suppliers.find(s=>s.id===entry.supplierId)?.name||entry.supplierId;
    const brName = branches.find(b=>b.id===entry.branchId)?.name || entry.branchId || '';
    addLog?.({userName:currentUser,action:'finance',module:'suppliers',recordId:entry.id,
      description:`سداد مورد: ${supName} — ${fmtC(entry.amount)} — ${entry.method}${brName?" — خزنة: "+brName:""}`});
    setPayPanel(false); setEditPayId(null);
  };

  const filteredSuppliers = useMemo(() =>
    suppliers.filter(s => !sSearch||s.name.includes(sSearch)||s.id.includes(sSearch)||s.contact?.includes(sSearch))
  ,[suppliers,sSearch]);

  const filteredReceipts = useMemo(() =>
    supplierReceipts.filter(r => {
      const s = suppliers.find(x=>x.id===r.supplierId);
      const isCash = r.paymentType==='cash'||r.paidStatus==='paid';
      const typeOk = !rPayType||(rPayType==='cash'&&isCash)||(rPayType==='credit'&&!isCash);
      return typeOk&&(!rSearch||s?.name.includes(rSearch)||r.invoiceNo?.includes(rSearch))&&(!rDate||r.date===rDate);
    }).sort((a,b)=>b.date.localeCompare(a.date))
  ,[supplierReceipts,rSearch,rDate,rPayType,suppliers]);

  const filteredPayments = useMemo(() =>
    supplierPayments.filter(p => {
      const s = suppliers.find(x=>x.id===p.supplierId);
      return (!pSearch||s?.name.includes(pSearch)||p.notes?.includes(pSearch))&&(!pDate||p.date===pDate);
    }).sort((a,b)=>b.date.localeCompare(a.date))
  ,[supplierPayments,pSearch,pDate,suppliers]);

  const reportData = useMemo(() => {
    if(!reportSup) return null;
    const s    = suppliers.find(x=>x.id===reportSup);
    const recs = supplierReceipts.filter(r=>r.supplierId===reportSup);
    const pays = supplierPayments.filter(p=>p.supplierId===reportSup);
    const ledger       = buildLedger(recs,pays,reportFrom,reportTo,reportType);
    const totalDebit   = ledger.reduce((a,e)=>a+e.debit,0);
    const totalCredit  = ledger.reduce((a,e)=>a+e.credit,0);
    const finalBalance = totalDebit-totalCredit;
    const totalRec  = recs.reduce((a,r)=>a+r.amount,0);
    const totalPaid = pays.reduce((a,p)=>a+p.amount,0);
    return {s,ledger,totalDebit,totalCredit,finalBalance,totalRec,totalPaid};
  },[reportSup,reportFrom,reportTo,reportType,supplierReceipts,supplierPayments,suppliers]);

  const balColor = b => b>0?"var(--red)":b<0?"var(--green)":"var(--text3)";
  const balLabel = b => b>0?`مستحق ${fmtC(b)}`:b<0?`دائن ${fmtC(Math.abs(b))}`:"متوازن";

  const handlePrint = () => {
    if(tab==="report"&&reportData) {
      printSupplierReport(reportData.s,reportData.ledger,reportData.totalDebit,reportData.totalCredit,reportData.finalBalance);
    } else {
      const rows = suppliers.map(s=>{
        const st=supplierStats[s.id]||{};
        const bal=st.balance||0;
        const bTxt=bal>0?`مستحق ${fmtC(bal)}`:bal<0?`دائن ${fmtC(Math.abs(bal))}`:"متوازن";
        const bClr=bal>0?"#dc2626":bal<0?"#059669":"#6b7280";
        return `<tr><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;font-family:'Cairo',sans-serif;font-weight:700">${s.id}</td><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;font-weight:700">${s.name}</td><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;color:#6b7280">${s.category||"—"}</td><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;font-weight:700;color:#dc2626;font-family:'Cairo',sans-serif;text-align:left">${fmtC(st.totalReceipts||0)}</td><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;font-weight:700;color:#059669;font-family:'Cairo',sans-serif;text-align:left">${fmtC(st.totalPaid||0)}</td><td style="padding:9px 12px;border-bottom:1px solid #f3f4f6;font-weight:900;color:${bClr};font-family:'Cairo',sans-serif;text-align:left">${bTxt}</td></tr>`;
      }).join("");
      const totalDebt=suppliers.reduce((s,sup)=>s+Math.max(0,supplierStats[sup.id]?.balance||0),0);
      const today=new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
      const html=`<div style="font-family:Cairo,sans-serif;direction:rtl;padding:32px;max-width:960px;margin:0 auto"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;padding-bottom:16px;border-bottom:3px solid #1b2b45"><div><div style="font-size:10px;color:#9ca3af;letter-spacing:0.1em">O-CASH v5.0</div><h2 style="margin:4px 0;font-size:22px;font-weight:900">كشف الموردين والأرصدة</h2></div><div style="text-align:left;padding:10px 16px;background:#fef2f2;border-radius:10px;border:1px solid #fecaca"><div style="font-size:11px;color:#dc2626;font-weight:700;margin-bottom:3px">إجمالي المستحق للموردين</div><div style="font-size:20px;font-weight:900;color:#dc2626;font-family:'Cairo',sans-serif">${fmtC(totalDebt)}</div></div></div><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#1b2b45;color:#fff"><th style="padding:10px;text-align:right">الكود</th><th style="padding:10px;text-align:right">المورد</th><th style="padding:10px;text-align:right">الفئة</th><th style="padding:10px;text-align:left">الاستلامات</th><th style="padding:10px;text-align:left">المدفوعات</th><th style="padding:10px;text-align:left">الرصيد</th></tr></thead><tbody>${rows||'<tr><td colspan="6" style="text-align:center;padding:24px;color:#9ca3af">لا يوجد موردون</td></tr>'}</tbody></table><div style="margin-top:14px;font-size:11px;color:#9ca3af;text-align:left">${today} — عدد الموردين: ${suppliers.length}</div></div>`;
      const w=window.open("","_blank","width=1050,height=800");
      if (!w) { modal.popupBlocked(); return; }
      w.document.write(`<html><head><title>كشف الموردين</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${html}<script>window.onload=()=>{window.print();}<\/script></body></html>`);
      w.document.close();
    }
  };

  const TypeBadge = ({ type, payType }) => {
    if (type==='payment'||payType===null&&type==='payment')
      return <span style={{background:'rgba(5,150,105,0.1)',color:'var(--green)',padding:'2px 10px',borderRadius:12,fontSize:11,fontWeight:800}}>💳 سداد مورد</span>;
    if (type==='purchase_cash'||payType==='cash')
      return <span style={{background:'rgba(37,99,235,0.1)',color:'var(--blue)',padding:'2px 10px',borderRadius:12,fontSize:11,fontWeight:800}}>💵 شراء كاش</span>;
    return <span style={{background:'rgba(245,158,11,0.1)',color:'var(--orange)',padding:'2px 10px',borderRadius:12,fontSize:11,fontWeight:800}}>📋 شراء أجل</span>;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">إدارة الموردين</div>
          <div className="page-sub">// الموردين · الاستلامات · السداد · كشف الحساب</div>
        </div>

      </div>

      <div className="kpi-grid" style={{gridTemplateColumns:"repeat(4,1fr)",marginBottom:18}}>
        <div className="kpi-card blue"><div className="kpi-label">🏭 عدد الموردين</div><div className="kpi-value">{suppliers.length}</div></div>
        <div className="kpi-card red">
          <div className="kpi-label">📦 إجمالي الاستلامات</div>
          <div className="kpi-value" style={{fontSize:18}}>{fmtC(totalRecAll)}</div>
          <div className="kpi-sub">{supplierReceipts.length} فاتورة</div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">💳 إجمالي المدفوعات</div>
          <div className="kpi-value" style={{fontSize:18}}>{fmtC(totalPaidAll)}</div>
          <div className="kpi-sub">{supplierPayments.length} دفعة</div>
        </div>
        <div className="kpi-card" style={{borderTopColor:totalDueAll>0?"var(--red)":"var(--green)"}}>
          <div className="kpi-label">⚖️ إجمالي المديونية</div>
          <div className="kpi-value" style={{fontSize:18,color:totalDueAll>0?"var(--red)":"var(--green)"}}>{fmtC(totalDueAll)}</div>
          <div className="kpi-sub" style={{color:totalDueAll>0?"var(--red)":"var(--green)"}}>{totalDueAll>0?"مستحق للموردين":"لا مديونية ✓"}</div>
        </div>
      </div>

      <div className="tabs">
        {[["list","🏭 الموردين"],["receipts","📦 الاستلامات"],["payments","💳 سداد الموردين"],["report","📊 كشف الحساب"]].map(([id,label])=>(
          <div key={id} className={`tab${tab===id?" active":""}`} onClick={()=>setTab(id)}>{label}</div>
        ))}
      </div>

      {/* ══ الموردين ══ */}
      {tab==="list"&&(
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <div className="list-search"><span className="list-search-icon">🔍</span>
                <input className="form-input" placeholder="بحث باسم المورد أو الكود..." value={sSearch} onChange={e=>setSSearch(e.target.value)}/>
              </div>
              {sSearch&&<button className="btn btn-ghost btn-sm" onClick={()=>setSSearch("")}>✕ مسح</button>}
            </div>
            <div className="list-toolbar-left">
              <button className="btn-add" onClick={openAddSup}>+ إضافة مورد</button>
            </div>
          </div>
          <div className="table-wrap"><table style={{minWidth:900}}>
            <thead><tr><th>الكود</th><th>المورد</th><th>المسؤول</th><th>الهاتف</th><th>الفئة</th><th>الاستلامات</th><th>المدفوعات</th><th>المديونية</th><th></th></tr></thead>
            <tbody>
              {filteredSuppliers.length===0&&(<tr><td colSpan={9}><div className="empty-state">
                <div className="empty-state-icon">🏭</div>
                <div className="empty-state-title">{sSearch?"لا نتائج":"لا توجد موردين"}</div>
                {!sSearch&&<div className="empty-state-sub">اضغط "+ إضافة مورد" للبدء</div>}
              </div></td></tr>)}
              {filteredSuppliers.map(s=>{
                const st=supplierStats[s.id]||{};
                const bal=st.balance||0;
                return(<tr key={s.id}>
                  <td><span className="td-code">{s.id}</span></td>
                  <td className="td-main">{s.name}</td>
                  <td style={{fontSize:12,color:"var(--text2)"}}>{s.contact||"—"}</td>
                  <td className="td-mono" style={{color:"var(--blue)"}}>{s.phone||"—"}</td>
                  <td><CatBadge cat={s.category}/></td>
                  <td className="td-mono" style={{color:"var(--red)"}}>{fmtC(st.totalReceipts||0)}</td>
                  <td className="td-mono" style={{color:"var(--green)"}}>{fmtC(st.totalPaid||0)}</td>
                  <td className="td-mono" style={{color:balColor(bal),fontWeight:800}}>{balLabel(bal)}</td>
                  <td><div className="row-actions">
                    <button className="btn btn-ghost btn-sm" onClick={()=>openEditSup(s)}>تعديل</button>
                    <button className="btn btn-ghost btn-sm" style={{color:"var(--green)"}} onClick={()=>openAddPay(s.id)}>💳 سداد</button>
                    <button className="btn btn-print btn-sm" onClick={()=>{setReportSup(s.id);setTab("report");}}>📊 كشف</button>
                    <button className="btn btn-danger btn-sm" onClick={()=>{
                      const inPurchases = purchases?.some(p => p.supplierId === s.id);
                      if (inPurchases) { modal.error('يوجد مشتريات مرتبطة', { title:`لا يمكن حذف "${s.name}"` }); return; }
                      const inReceipts = supplierReceipts?.some(r => r.supplierId === s.id);
                      if (inReceipts) { modal.error('يوجد إيصالات مرتبطة', { title:`لا يمكن حذف "${s.name}"` }); return; }
                      modal.confirmDelete({ itemName: s.name, message:'سيتم إخفاؤه مع إمكانية الاستعادة.', onConfirm: () => doDeleteSupplier(s) }); return;
                      softDeleteSupplier(s.id, currentUser, 'حذف يدوي');
                      addLog?.({ userName:currentUser, action:'delete', module:'suppliers', recordId:s.id, description:`حذف (soft) مورد: ${s.name}` });
                    }}>حذف</button>
                  </div></td>
                </tr>);
              })}
            </tbody>
          </table></div>
        </div>
      )}

      {/* ══ الاستلامات ══ */}
      {tab==="receipts"&&(
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <div className="list-search"><span className="list-search-icon">🔍</span>
                <input className="form-input" placeholder="بحث باسم المورد أو رقم الفاتورة..." value={rSearch} onChange={e=>setRSearch(e.target.value)}/>
              </div>
              <div className="list-search" style={{maxWidth:175}}><span className="list-search-icon">📅</span>
                <input className="form-input" type="date" value={rDate} onChange={e=>setRDate(e.target.value)}/>
              </div>
              <select className="form-select" style={{maxWidth:140}} value={rPayType} onChange={e=>setRPayType(e.target.value)}>
                <option value="">كل الأنواع</option>
                <option value="cash">💵 كاش</option>
                <option value="credit">📋 أجل</option>
              </select>
              {(rSearch||rDate||rPayType)&&<button className="btn btn-ghost btn-sm" onClick={()=>{setRSearch("");setRDate("");setRPayType("");}}>✕</button>}
            </div>
            <div className="list-toolbar-left">
              <span style={{color:"var(--red)",fontWeight:800,fontSize:13}}>{fmtC(filteredReceipts.reduce((a,r)=>a+r.amount,0))}</span>
            </div>
          </div>
          <div className="table-wrap"><table style={{minWidth:700}}>
            <thead><tr><th>التاريخ</th><th>المورد</th><th>رقم الفاتورة</th><th>نوع الدفع</th><th>المبلغ</th><th>ملاحظات</th></tr></thead>
            <tbody>
              {filteredReceipts.length===0&&(<tr><td colSpan={6}><div className="empty-state">
                <div className="empty-state-icon">📦</div>
                <div className="empty-state-title">لا توجد استلامات</div>
                <div className="empty-state-sub">يتم تسجيلها تلقائياً من المخازن — الوارد</div>
              </div></td></tr>)}
              {filteredReceipts.map(r=>{
                const s=suppliers.find(x=>x.id===r.supplierId);
                const isCash=r.paymentType==='cash'||r.paidStatus==='paid';
                return(<tr key={r.id}>
                  <td className="td-mono">{r.date}</td>
                  <td className="td-main">{s?.name||"—"}</td>
                  <td><span className="td-code">{r.invoiceNo||"—"}</span></td>
                  <td>
                    <TypeBadge payType={isCash?'cash':'credit'}/>
                    <div style={{fontSize:10,color:"var(--text3)",marginTop:2}}>{isCash?"(تم السداد)":"(غير مدفوع)"}</div>
                  </td>
                  <td className="td-mono" style={{color:"var(--red)",fontWeight:700}}>{fmtC(r.amount)}</td>
                  <td style={{fontSize:12,color:"var(--text3)"}}>{r.notes||"—"}</td>
                </tr>);
              })}
              {filteredReceipts.length>0&&(<tr className="totals-row">
                <td colSpan={4} className="td-main">الإجمالي ({filteredReceipts.length} فاتورة)</td>
                <td className="td-mono" style={{color:"var(--red)"}}>{fmtC(filteredReceipts.reduce((a,r)=>a+r.amount,0))}</td>
                <td></td>
              </tr>)}
            </tbody>
          </table></div>
        </div>
      )}

      {/* ══ سداد الموردين ══ */}
      {tab==="payments"&&(
        <div className="card">
          <div className="list-toolbar">
            <div className="list-toolbar-right">
              <div className="list-search"><span className="list-search-icon">🔍</span>
                <input className="form-input" placeholder="بحث باسم المورد..." value={pSearch} onChange={e=>setPSearch(e.target.value)}/>
              </div>
              <div className="list-search" style={{maxWidth:175}}><span className="list-search-icon">📅</span>
                <input className="form-input" type="date" value={pDate} onChange={e=>setPDate(e.target.value)}/>
              </div>
              {(pSearch||pDate)&&<button className="btn btn-ghost btn-sm" onClick={()=>{setPSearch("");setPDate("");}}>✕</button>}
            </div>
            <div className="list-toolbar-left">
              <span style={{color:"var(--green)",fontWeight:800,fontSize:13}}>{fmtC(filteredPayments.reduce((a,p)=>a+p.amount,0))}</span>
              <button className="btn-add" onClick={()=>openAddPay()}>+ تسجيل سداد</button>
            </div>
          </div>
          <div className="table-wrap"><table style={{minWidth:700}}>
            <thead><tr><th>التاريخ</th><th>المورد</th><th>طريقة الدفع</th><th>المبلغ المسدد</th><th>ملاحظات</th><th></th></tr></thead>
            <tbody>
              {filteredPayments.length===0&&(<tr><td colSpan={6}><div className="empty-state">
                <div className="empty-state-icon">💳</div>
                <div className="empty-state-title">لا توجد مدفوعات</div>
                <div className="empty-state-sub">اضغط "+ تسجيل سداد" لإضافة دفعة</div>
              </div></td></tr>)}
              {filteredPayments.map(p=>{
                const s=suppliers.find(x=>x.id===p.supplierId);
                return(<tr key={p.id}>
                  <td className="td-mono">{p.date}</td>
                  <td className="td-main">{s?.name||"—"}</td>
                  <td><span style={{color:PAY_COLOR[p.method],fontWeight:700}}>{PAY_ICON[p.method]} {p.method}{p.walletName?` — ${p.walletName}`:""}</span></td>
                  <td className="td-mono" style={{color:"var(--green)",fontWeight:700}}>{fmtC(p.amount)}</td>
                  <td style={{fontSize:12,color:"var(--text3)"}}>{p.notes||"—"}</td>
                  <td><div className="row-actions">
                    <button className="btn btn-ghost btn-sm" onClick={()=>{setPForm({...p,amount:String(p.amount)});setEditPayId(p.id);setErrP({});setPayPanel(true);}}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={()=>setSupplierPayments(supplierPayments.filter(x=>x.id!==p.id))}>حذف</button>
                  </div></td>
                </tr>);
              })}
              {filteredPayments.length>0&&(<tr className="totals-row">
                <td colSpan={3} className="td-main">الإجمالي ({filteredPayments.length} دفعة)</td>
                <td className="td-mono" style={{color:"var(--green)"}}>{fmtC(filteredPayments.reduce((a,p)=>a+p.amount,0))}</td>
                <td colSpan={2}></td>
              </tr>)}
            </tbody>
          </table></div>
        </div>
      )}

      {/* ══ كشف الحساب ══ */}
      {tab==="report"&&(
        <div className="card">
          {/* فلاتر */}
          <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:18,padding:"14px 16px",background:"var(--surface2)",borderRadius:10,border:"1px solid var(--border)"}}>
            <div style={{flex:"1 1 220px"}}>
              <div style={{fontSize:11,color:"var(--text3)",fontWeight:700,marginBottom:5}}>المورد</div>
              <select className="form-select" value={reportSup} onChange={e=>setReportSup(e.target.value)}>
                <option value="">-- اختر المورد --</option>
                {suppliers.map(s=>{
                  const st=supplierStats[s.id]||{};
                  return <option key={s.id} value={s.id}>{s.name}{st.balance>0?` ← مستحق ${fmtC(st.balance)}`:""}</option>;
                })}
              </select>
            </div>
            <div style={{flex:"1 1 140px"}}>
              <div style={{fontSize:11,color:"var(--text3)",fontWeight:700,marginBottom:5}}>من تاريخ</div>
              <input className="form-input" type="date" value={reportFrom} onChange={e=>setReportFrom(e.target.value)}/>
            </div>
            <div style={{flex:"1 1 140px"}}>
              <div style={{fontSize:11,color:"var(--text3)",fontWeight:700,marginBottom:5}}>إلى تاريخ</div>
              <input className="form-input" type="date" value={reportTo} onChange={e=>setReportTo(e.target.value)}/>
            </div>
            <div style={{flex:"1 1 160px"}}>
              <div style={{fontSize:11,color:"var(--text3)",fontWeight:700,marginBottom:5}}>نوع العملية</div>
              <select className="form-select" value={reportType} onChange={e=>setReportType(e.target.value)}>
                <option value="">كل العمليات</option>
                <option value="purchase_cash">💵 شراء كاش</option>
                <option value="purchase_credit">📋 شراء أجل</option>
                <option value="payment">💳 سداد مورد</option>
              </select>
            </div>
            <div style={{display:"flex",alignItems:"flex-end",gap:8}}>
              {(reportFrom||reportTo||reportType)&&<button className="btn btn-ghost btn-sm" onClick={()=>{setReportFrom("");setReportTo("");setReportType("");}}>✕ مسح</button>}
              {reportData&&<button className="btn btn-print" onClick={handlePrint}>📄 حفظ PDF</button>}
            </div>
          </div>

          {reportData?(
            <>
              {/* بيانات المورد */}
              <div style={{background:"var(--surface2)",border:"1px solid var(--border)",borderRadius:12,padding:18,marginBottom:18}}>
                <div style={{display:"flex",gap:14,alignItems:"center",marginBottom:16}}>
                  <div style={{fontSize:28}}>🏭</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:20,fontWeight:900,color:"var(--text)"}}>{reportData.s.name}</div>
                    <div style={{fontSize:12,color:"var(--text3)",marginTop:2}}>
                      {[reportData.s.contact,reportData.s.phone?"· "+reportData.s.phone:"",reportData.s.category?"· "+reportData.s.category:""].filter(Boolean).join(" ")}
                    </div>
                  </div>
                  <button className="btn btn-print" onClick={handlePrint} style={{flexShrink:0}}>📄 حفظ PDF</button>
                </div>
                {/* KPIs */}
                <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10}}>
                  {[
                    ["📦 إجمالي المشتريات", fmtC(reportData.totalRec),              "var(--red)"],
                    ["💳 إجمالي المدفوعات", fmtC(reportData.totalPaid),             "var(--green)"],
                    ["⚖️ صافي المديونية",   fmtC(Math.abs(reportData.finalBalance)), balColor(reportData.finalBalance)],
                    ["📋 عدد العمليات",     reportData.ledger.length+" عملية",       "var(--blue)"],
                  ].map(([label,value,color])=>(
                    <div key={label} style={{textAlign:"center",padding:"10px 8px",background:"var(--surface)",borderRadius:10,border:"1px solid var(--border)"}}>
                      <div style={{fontSize:11,color:"var(--text3)",fontWeight:700,marginBottom:4}}>{label}</div>
                      <div style={{fontSize:16,fontWeight:900,color}}>{value}</div>
                    </div>
                  ))}
                </div>
                {/* رصيد ختامي */}
                <div style={{marginTop:12,padding:"10px 14px",borderRadius:9,
                  background:reportData.finalBalance>0?"rgba(220,38,38,0.07)":"rgba(5,150,105,0.07)",
                  border:`1px solid ${reportData.finalBalance>0?"rgba(220,38,38,0.2)":"rgba(5,150,105,0.2)"}`,
                  display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontWeight:800,color:"var(--text)"}}>⚖️ الرصيد الختامي للمورد</span>
                  <span style={{fontWeight:900,fontSize:17,fontFamily:"'Cairo',sans-serif",color:balColor(reportData.finalBalance)}}>
                    {reportData.finalBalance>0?`مستحق للمورد: ${fmtC(reportData.finalBalance)}`:reportData.finalBalance<0?`دائن — زيادة سداد: ${fmtC(Math.abs(reportData.finalBalance))}`:"متوازن تماماً ✓"}
                  </span>
                </div>
              </div>

              {/* جدول Ledger */}
              <div style={{fontWeight:800,fontSize:13,color:"var(--text2)",marginBottom:10,borderRight:"3px solid var(--accent)",paddingRight:10}}>
                سجل العمليات التفصيلي ({reportData.ledger.length} عملية)
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr>
                    <th>#</th><th>التاريخ</th><th>نوع العملية</th><th>رقم المرجع</th>
                    <th style={{color:"var(--red)"}}>مدين (ج.م)</th>
                    <th style={{color:"var(--green)"}}>دائن (ج.م)</th>
                    <th>الرصيد (ج.م)</th>
                    <th>ملاحظات</th>
                  </tr></thead>
                  <tbody>
                    {reportData.ledger.length===0?(
                      <tr><td colSpan={8} style={{textAlign:"center",padding:30,color:"var(--text3)"}}>لا توجد عمليات في هذه الفترة</td></tr>
                    ):reportData.ledger.map((e,i)=>(
                      <tr key={e.id+i}>
                        <td style={{fontSize:11,color:"var(--text3)"}}>{i+1}</td>
                        <td className="td-mono">{e.date}</td>
                        <td>
                          <TypeBadge type={e.type} payType={e.type==='purchase_cash'?'cash':e.type==='purchase_credit'?'credit':null}/>
                          <div style={{fontSize:10,color:"var(--text3)",marginTop:2}}>{e.subLabel}</div>
                        </td>
                        <td><span className="td-code">{e.ref}</span></td>
                        <td className="td-mono" style={{color:"var(--red)",fontWeight:700}}>
                          {e.debit>0?fmtC(e.debit):<span style={{color:"var(--text3)"}}>—</span>}
                        </td>
                        <td className="td-mono" style={{color:"var(--green)",fontWeight:700}}>
                          {e.credit>0?fmtC(e.credit):<span style={{color:"var(--text3)"}}>—</span>}
                        </td>
                        <td className="td-mono" style={{color:balColor(e.balance),fontWeight:900}}>
                          {fmtC(Math.abs(e.balance))}
                          <span style={{fontSize:9,marginRight:4,color:"var(--text3)"}}>{e.balance>0?"↑":e.balance<0?"↓":""}</span>
                        </td>
                        <td style={{fontSize:11,color:"var(--text3)"}}>{e.notes||"—"}</td>
                      </tr>
                    ))}
                    {reportData.ledger.length>0&&(
                      <tr className="totals-row">
                        <td colSpan={4} className="td-main">الإجماليات</td>
                        <td className="td-mono" style={{color:"var(--red)",fontWeight:900}}>{fmtC(reportData.totalDebit)}</td>
                        <td className="td-mono" style={{color:"var(--green)",fontWeight:900}}>{fmtC(reportData.totalCredit)}</td>
                        <td className="td-mono" style={{color:balColor(reportData.finalBalance),fontWeight:900}}>{fmtC(Math.abs(reportData.finalBalance))}</td>
                        <td></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ):(
            <div style={{textAlign:"center",padding:"60px 0",color:"var(--text3)"}}>
              <div style={{fontSize:52,marginBottom:12}}>📊</div>
              <div style={{fontSize:16,fontWeight:800,color:"var(--text2)",marginBottom:6}}>اختر مورداً لعرض كشف الحساب</div>
              <div style={{fontSize:12}}>يمكنك أيضاً الضغط على "📊 كشف" من قائمة الموردين مباشرةً</div>
            </div>
          )}
        </div>
      )}

      {/* ══ SlidePanel — مورد ══ */}
      <SlidePanel open={supPanel} onClose={()=>{setSupPanel(false);setEditSupId(null);setItemSearch('');}}
        title={editSupId?"تعديل مورد":"إضافة مورد جديد"} subtitle="إدارة الموردين" icon="🏭">
        <div className="sp-section-title">بيانات المورد</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
          <F label="كود المورد"><input className="form-input" value={sForm.id} readOnly style={{background:"var(--surface3)",color:"var(--accent)",fontFamily:"'Cairo',sans-serif",fontWeight:700,cursor:"default"}}/></F>
          <F label="اسم المورد / الشركة" required error={errS.name}>
            <input className={`form-input${errS.name?" error":""}`} value={sForm.name}
              onChange={e=>{setSForm(f=>({...f,name:e.target.value}));setErrS(v=>({...v,name:""}));}}
              placeholder="مثال: شركة النيل للتوريدات" autoFocus/>
          </F>
          <F label="اسم المسؤول"><input className="form-input" value={sForm.contact} onChange={e=>setSForm(f=>({...f,contact:e.target.value}))}/></F>
          <F label="رقم الهاتف"><input className="form-input" value={sForm.phone} onChange={e=>setSForm(f=>({...f,phone:e.target.value}))} placeholder="01X..."/></F>
          <F label="التخصص">
            <select className="form-select" value={sForm.category} onChange={e=>setSForm(f=>({...f,category:e.target.value}))}>
              {SUP_CATS.map(c=><option key={c}>{c}</option>)}
            </select>
          </F>
          <F label="البريد الإلكتروني"><input className="form-input" value={sForm.email} onChange={e=>setSForm(f=>({...f,email:e.target.value}))} placeholder="info@..."/></F>
          <F label="العنوان" span={2}><input className="form-input" value={sForm.address} onChange={e=>setSForm(f=>({...f,address:e.target.value}))}/></F>
        </div>
        {/* ══ الأصناف المرتبطة بالمورد ══ */}
        <div className="sp-section-title" style={{marginTop:18}}>
          الأصناف المرتبطة بهذا المورد
          <span style={{fontSize:11,fontWeight:400,color:'var(--text3)',marginRight:8}}>
            (اختياري — يُستخدم لتصفية الأصناف عند الاستلام)
          </span>
        </div>

        {/* بحث سريع */}
        <div style={{position:'relative',marginBottom:10}}>
          <input
            className="form-input"
            placeholder="ابحث في الأصناف..."
            value={itemSearch}
            onChange={e => setItemSearch(e.target.value)}
            style={{paddingRight:34,fontSize:12}}
          />
          <span style={{position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',
            color:'var(--text3)',fontSize:14,pointerEvents:'none'}}>🔍</span>
        </div>

        {/* شريط الإجماليات */}
        {(() => {
          const linked = sForm.linkedItems || [];
          return linked.length > 0 && (
            <div style={{marginBottom:8,padding:'6px 12px',borderRadius:7,
              background:'rgba(37,99,235,0.07)',border:'1px solid rgba(37,99,235,0.2)',
              display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:12}}>
              <span style={{color:'var(--blue)',fontWeight:800}}>
                ✅ {linked.length} صنف مرتبط
              </span>
              <button
                onClick={() => setSForm(f=>({...f,linkedItems:[]}))}
                style={{fontSize:11,color:'var(--red)',background:'none',border:'none',
                  cursor:'pointer',fontFamily:"'Cairo',sans-serif",fontWeight:700}}>
                ✕ إلغاء الكل
              </button>
            </div>
          );
        })()}

        {/* قائمة الأصناف */}
        <div style={{
          maxHeight:220, overflowY:'auto', border:'1px solid var(--border)',
          borderRadius:9, background:'var(--surface)',
        }}>
          {(() => {
            const linked  = sForm.linkedItems || [];
            const visible = catalogItems.filter(it =>
              !itemSearch ||
              it.name?.includes(itemSearch) ||
              it.id?.includes(itemSearch) ||
              it.uom?.includes(itemSearch)
            );
            if (visible.length === 0) return (
              <div style={{padding:'20px',textAlign:'center',color:'var(--text3)',fontSize:12}}>
                لا توجد أصناف{itemSearch ? ` تطابق "${itemSearch}"` : ''}
              </div>
            );
            return visible.map((it, idx) => {
              const checked = linked.includes(it.id);
              return (
                <label key={it.id}
                  style={{
                    display:'flex', alignItems:'center', gap:10, padding:'8px 12px',
                    cursor:'pointer', borderBottom: idx < visible.length-1 ? '1px solid var(--border)' : 'none',
                    background: checked ? 'rgba(37,99,235,0.05)' : 'transparent',
                    transition:'background 0.1s',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      setSForm(f => {
                        const prev = f.linkedItems || [];
                        return {
                          ...f,
                          linkedItems: checked
                            ? prev.filter(id => id !== it.id)
                            : [...prev, it.id],
                        };
                      });
                    }}
                    style={{accentColor:'var(--accent)',width:15,height:15,cursor:'pointer'}}
                  />
                  <span style={{flex:1,fontSize:13,fontWeight: checked ? 700 : 400,
                    color: checked ? 'var(--accent)' : 'var(--text)'}}>
                    {it.name}
                  </span>
                  {it.uom && (
                    <span style={{fontSize:10,color:'var(--text3)',padding:'2px 6px',
                      borderRadius:4,background:'var(--surface2)'}}>
                      {it.uom}
                    </span>
                  )}
                </label>
              );
            });
          })()}
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1}} onClick={handleSaveS}>{editSupId?"💾 تحديث":"+ إضافة"}</button>
          <button className="btn btn-ghost" onClick={()=>{setSupPanel(false);setEditSupId(null);}}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ SlidePanel — سداد مورد ══ */}
      <SlidePanel open={payPanel} onClose={()=>{setPayPanel(false);setEditPayId(null);}}
        title={editPayId?"تعديل الدفعة":"تسجيل سداد مورد"} subtitle="إدارة الموردين" icon="💳" width={480}>
        <div className="sp-section-title">بيانات السداد</div>

        <F label="المورد" required error={errP.supplierId}>
          <SearchableSelect
                value={pForm.supplierId}
                onChange={id => { setPForm(f=>({...f,supplierId:id})); setErrP(v=>({...v,supplierId:""})); }}
                options={suppliers.map(s => ({ value:s.id, label:s.name, sub:s.phone||'', icon:'🏭' }))}
                placeholder="-- اختر المورد --"
                error={errP.supplierId}
                clearable
              />
        </F>

        {pForm.supplierId&&(()=>{
          const st=supplierStats[pForm.supplierId]||{};
          const bal=st.balance||0;
          return(<div style={{marginBottom:14,padding:"10px 14px",borderRadius:9,
            background:bal>0?"rgba(220,38,38,0.07)":"rgba(5,150,105,0.07)",
            border:`1px solid ${bal>0?"rgba(220,38,38,0.2)":"rgba(5,150,105,0.2)"}`,
            display:"flex",gap:10,alignItems:"flex-start"}}>
            <span style={{fontSize:18}}>{bal>0?"⚠️":"✅"}</span>
            <div>
              <div style={{fontSize:11,fontWeight:800,color:"var(--text2)",marginBottom:3}}>المديونية الحالية لهذا المورد</div>
              <div style={{fontFamily:"'Cairo',sans-serif",fontWeight:900,fontSize:15,color:bal>0?"var(--red)":"var(--green)"}}>
                {bal>0?`${fmtC(bal)} مستحق`:"لا توجد مديونية ✓"}
              </div>
              {+pForm.amount>0&&bal>0&&(
                <div style={{fontSize:11,color:"var(--text3)",marginTop:3}}>
                  بعد السداد: {fmtC(Math.max(0,bal-+pForm.amount))} {bal-+pForm.amount<0?"(زيادة سداد)":""}
                </div>
              )}
            </div>
          </div>);
        })()}

        {/* ── اختيار الفرع (الخزنة) ── */}
        <F label="الفرع" required error={errP.branchId}>
          <SearchableSelect
                value={pForm.branchId}
                onChange={id => { setPForm(f=>({...f,branchId:id})); setErrP(v=>({...v,branchId:"",amount:""})); }}
                options={branches.map(b => ({ value:b.id, label:b.name, icon:'🏪' }))}
                placeholder="-- اختر الفرع --"
                clearable
              />
        </F>

        {/* رصيد الخزنة حسب طريقة الدفع */}
        {pForm.branchId && pForm.method && (()=>{
          const vb     = branchVaultBalances[pForm.branchId];
          // حدد الـ key حسب طريقة الدفع
          const methodKey = pForm.method === 'تحويل بنكي'
            ? 'تحويل بنكي'
            : pForm.method === 'محفظة إلكترونية' || pForm.method === 'محافظ إلكترونية'
            ? 'محافظ إلكترونية'
            : 'نقدي';
          const methodData = vb?.byMethod?.[methodKey];
          const bal        = methodData?.balance ?? (vb?.balance ?? 0);
          const afterPay   = bal - (+pForm.amount||0);
          const insufficient = +pForm.amount > 0 && afterPay < 0;

          const vaultLabel = methodKey === 'تحويل بنكي'
            ? `خزنة البنك — ${branches.find(b=>b.id===pForm.branchId)?.name||''}`
            : methodKey === 'محافظ إلكترونية'
            ? `خزنة المحافظ — ${branches.find(b=>b.id===pForm.branchId)?.name||''}`
            : `الخزنة النقدية — ${branches.find(b=>b.id===pForm.branchId)?.name||''}`;

          const bgColor     = insufficient ? 'rgba(220,38,38,0.07)' : bal <= 0 ? 'rgba(220,38,38,0.05)' : 'rgba(13,148,136,0.07)';
          const borderColor = insufficient || bal <= 0 ? 'rgba(220,38,38,0.25)' : 'rgba(13,148,136,0.25)';
          const icon        = insufficient ? '🚫' : bal > 0 ? '💰' : '⚠️';

          return (
            <div style={{marginBottom:14,padding:'12px 14px',borderRadius:9,
              background:bgColor, border:`1px solid ${borderColor}`,
              display:'flex', gap:10, alignItems:'flex-start'}}>
              <span style={{fontSize:20}}>{icon}</span>
              <div style={{flex:1}}>
                <div style={{fontSize:11,fontWeight:800,color:'var(--text2)',marginBottom:4}}>
                  {vaultLabel}
                </div>
                <div style={{fontFamily:'Cairo,sans-serif',fontWeight:900,fontSize:16,
                  color:bal>0?'var(--green)':'var(--red)'}}>
                  {fmtC(bal)}
                </div>
                {bal <= 0 && +pForm.amount === 0 && (
                  <div style={{fontSize:11,color:'var(--red)',marginTop:3,fontWeight:700}}>
                    ⚠️ لا يوجد رصيد في هذه الخزنة
                  </div>
                )}
                {+pForm.amount > 0 && (
                  <div style={{fontSize:12,marginTop:5,
                    color:insufficient?'var(--red)':'var(--text3)',
                    fontWeight:insufficient?800:400}}>
                    {insufficient
                      ? `🚫 رصيد غير كافٍ — العجز: ${fmtC(Math.abs(afterPay))}`
                      : `✅ بعد السداد: ${fmtC(afterPay)}`}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0 16px"}}>
          <F label="طريقة الدفع" required>
            <select className="form-select" value={pForm.method}
              onChange={e=>{setPForm(f=>({...f,method:e.target.value,walletName:""}));setErrP(v=>({...v,amount:""}));}}>
              {PAY_METHODS.map(m=><option key={m}>{m}</option>)}
            </select>
          </F>
          <F label="تاريخ السداد" required error={errP.date}>
            <input className={`form-input${errP.date?" error":""}`} type="date" value={pForm.date}
              onChange={e=>{setPForm(f=>({...f,date:e.target.value}));setErrP(v=>({...v,date:""}));}}/>
          </F>
        </div>

        <F label="المبلغ المسدد (ج.م)" required error={errP.amount}>
          <input className={`form-input${errP.amount?" error":""}`} type="number" min="0" step="0.01"
            value={pForm.amount} placeholder="0.00"
            onChange={e=>{setPForm(f=>({...f,amount:e.target.value}));setErrP(v=>({...v,amount:""}));}}/>
        </F>

        {pForm.method==="محفظة إلكترونية"&&(
          <F label="اسم المحفظة" required error={errP.walletName}>
            <select className={`form-select${errP.walletName?" error":""}`} value={pForm.walletName}
              onChange={e=>{setPForm(f=>({...f,walletName:e.target.value}));setErrP(v=>({...v,walletName:""}));}}>
              <option value="">-- اختر --</option>
              {WALLETS.map(w=><option key={w}>{w}</option>)}
            </select>
          </F>
        )}

        <F label="ملاحظات">
          <input className="form-input" value={pForm.notes}
            onChange={e=>setPForm(f=>({...f,notes:e.target.value}))}
            placeholder="اختياري — مثال: دفعة الشهر يناير"/>
        </F>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1,background:"var(--green)",color:"#fff"}} onClick={handleSaveP}>
            {editPayId?"💾 تحديث الدفعة":"💳 تسجيل السداد"}
          </button>
          <button className="btn btn-ghost" onClick={()=>{setPayPanel(false);setEditPayId(null);}}>إلغاء</button>
        </div>
      </SlidePanel>
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const SupplierManagementSafe = withErrorBoundary(SupplierManagement, 'SupplierManagement');
export default SupplierManagementSafe;
