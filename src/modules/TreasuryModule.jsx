import { useState, useMemo, useCallback, memo } from 'react';
import { useModal } from '../components/GlobalModal';
import TreasuryReportNew from './treasury/TreasuryReport';
import { fmtC, safeId } from '../utils/helpers';
import { withErrorBoundary } from '../components/ErrorBoundary';
import BranchSelector from '../components/BranchSelector';
import SlidePanel from '../components/SlidePanel';
import SearchableSelect from '../components/SearchableSelect';
import { EXPENSE_CATEGORIES } from '../data/initialData';

const METHOD_COLOR = { "نقدي":"var(--green)", "تحويل بنكي":"var(--blue)", "محافظ إلكترونية":"var(--purple)" };
const METHOD_ICON  = { "نقدي":"💵", "تحويل بنكي":"🏦", "محافظ إلكترونية":"📱" };
const PAYMENT_METHODS = ["نقدي","تحويل بنكي","محافظ إلكترونية"];

// ── خزنة فرع واحدة ───────────────────────────────────────────
function BranchVault({ branch, cashSales, otherIncome, expenses, supplierPayments, branchBalance, vaultTx }) {
  const [activeTab, setActiveTab] = useState("movements");
  const modal = useModal();
  const [dateFrom,  setDateFrom]  = useState("");
  const [dateTo,    setDateTo]    = useState("");

  const bId = branch.id;

  // بناء كل حركات الخزنة من المصادر الفعلية فقط (بدون حركات يدوية)
  const allTx = useMemo(() => {
    const rows = [];
    cashSales.filter(s=>s.branchId===bId).forEach(s =>
      rows.push({ id:s.id, date:s.date, dir:"in",  category:"مبيعات نقدية",    description:s.notes||"مبيعات يومية", amount:+s.amount, method:s.method||"نقدي",  icon:"💰" }));
    otherIncome.filter(o=>o.branchId===bId).forEach(o =>
      rows.push({ id:o.id, date:o.date, dir:"in",  category:"إيرادات أخرى",   description:o.description,           amount:+o.amount, method:o.method||"نقدي",  icon:"💎" }));
    expenses.filter(e=>e.branchId===bId).forEach(e =>
      rows.push({ id:e.id, date:e.date, dir:"out", category:e.category||"مصروفات", description:e.description,     amount:+e.amount, method:e.method||"نقدي",  icon:"📊" }));
    supplierPayments.filter(p=>p.branchId===bId).forEach(p =>
      rows.push({ id:p.id, date:p.date, dir:"out", category:"مدفوعات موردين", description:"دفعة مورد",            amount:+p.amount, method:p.method||"نقدي",  icon:"🏭" }));
    // ── vaultTx: سلف + مرتبات + استلام بضاعة كاش + أي حركة يدوية ──
    const VAULT_ICONS = { 'سلفة موظف':'💳', 'مرتب':'💼', 'استلام بضاعة':'📦',
                          'in':'⬆️', 'out':'⬇️' };
    const VAULT_CAT_ICONS = { in:'💚', out:'❤️' };
    (vaultTx?.[bId] || []).forEach(tx => {
      const icon = VAULT_ICONS[tx.category] || (tx.dir==='in' ? '⬆️' : '⬇️');
      rows.push({
        id:          tx.id,
        date:        tx.date,
        dir:         tx.dir,
        category:    tx.category || (tx.dir==='in' ? 'وارد' : 'صادر'),
        description: tx.description || tx.notes || '',
        amount:      +tx.amount,
        method:      tx.method || 'نقدي',
        icon,
        ref:         tx.ref,
        refType:     tx.refType,
      });
    });
    return rows.sort((a,b) => b.date.localeCompare(a.date));
  }, [cashSales, otherIncome, expenses, supplierPayments, vaultTx, bId]);

  // ── memoize الفلتر والحسابات معاً ──────────────────────────
  const { filtered, totalIn, totalOut, withRunning } = useMemo(() => {
    const filt = allTx.filter(m =>
      (!dateFrom || m.date >= dateFrom) && (!dateTo || m.date <= dateTo));
    const tIn  = filt.filter(m=>m.dir==="in").reduce((s,m)=>s+m.amount,0);
    const tOut = filt.filter(m=>m.dir==="out").reduce((s,m)=>s+m.amount,0);
    const sorted = [...filt].sort((a,b)=>a.date.localeCompare(b.date));
    let run = 0;
    const running = sorted.map(m => {
      run += m.dir==="in" ? m.amount : -m.amount;
      return { ...m, running: run };
    }).reverse();
    return { filtered: filt, totalIn: tIn, totalOut: tOut, withRunning: running };
  }, [allTx, dateFrom, dateTo]);

  const balance = branchBalance?.balance ?? (totalIn - totalOut);

  const bc = v => v >= 0 ? "var(--green)" : "var(--red)";

  return (
    <div className="card" style={{ borderTop:`3px solid ${bc(balance)}`, marginBottom:16 }}>
      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
        <div>
          <div className="card-title" style={{ marginBottom:4 }}>🏦 خزنة {branch.name}</div>
          <div style={{ fontSize:11, color:"var(--text3)" }}>مدير الفرع: {branch.manager||"—"}</div>
        </div>
        <div style={{ textAlign:"left" }}>
          <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:22, fontWeight:900, color:bc(balance) }}>{fmtC(balance)}</div>
          <div style={{ fontSize:10, color:"var(--text3)", marginTop:2 }}>
            ▲ {fmtC(branchBalance?.totalIn||totalIn)} &nbsp;|&nbsp; ▼ {fmtC(branchBalance?.totalOut||totalOut)}
          </div>
        </div>
      </div>

      {/* KPI صغيرة */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8, marginBottom:14 }}>
        {[["💰 وارد", branchBalance?.totalIn||totalIn, "var(--green)"],
          ["📤 صادر", branchBalance?.totalOut||totalOut, "var(--red)"],
          ["🏦 الرصيد", balance, bc(balance)]
        ].map(([l,v,c]) => (
          <div key={l} style={{ background:"var(--surface2)", borderRadius:8, padding:"8px 12px", textAlign:"center" }}>
            <div style={{ fontSize:10, color:"var(--text3)", fontWeight:700, marginBottom:3 }}>{l}</div>
            <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800, color:c }}>{fmtC(v)}</div>
          </div>
        ))}
      </div>

      {/* فلاتر التاريخ */}
      <div style={{ display:"flex", gap:8, marginBottom:12, flexWrap:"wrap", alignItems:"center" }}>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <span style={{ fontSize:11, color:"var(--text3)", fontWeight:700 }}>من</span>
          <input className="form-input" type="date" value={dateFrom}
            onChange={e=>setDateFrom(e.target.value)} style={{ width:150, fontSize:12 }} />
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <span style={{ fontSize:11, color:"var(--text3)", fontWeight:700 }}>إلى</span>
          <input className="form-input" type="date" value={dateTo}
            onChange={e=>setDateTo(e.target.value)} style={{ width:150, fontSize:12 }} />
        </div>
        {(dateFrom||dateTo) && (
          <button className="btn btn-ghost btn-sm" onClick={()=>{setDateFrom("");setDateTo("");}}>✕ مسح</button>
        )}
        <span style={{ fontSize:11, color:"var(--text3)", marginRight:"auto" }}>{filtered.length} حركة</span>
      </div>

      {/* تبويبات */}
      <div style={{ display:"flex", gap:4, marginBottom:10 }}>
        {[["movements","📋 الحركات"],["summary","📊 الملخص"]].map(([id,label]) => (
          <button key={id} onClick={()=>setActiveTab(id)}
            style={{ padding:"5px 12px", borderRadius:6,
              border:`1px solid ${activeTab===id?"var(--accent)":"var(--border2)"}`,
              background:activeTab===id?"rgba(245,166,35,0.1)":"transparent",
              color:activeTab===id?"var(--accent)":"var(--text2)",
              fontSize:12, fontWeight:700, cursor:"pointer" }}>
            {label}
          </button>
        ))}
      </div>

      {/* جدول الحركات */}
      {activeTab === "movements" && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th><th>الفئة</th><th>البيان</th><th>ط.الدفع</th>
                <th style={{color:"var(--green)"}}>وارد ▲</th>
                <th style={{color:"var(--red)"}}>صادر ▼</th>
                <th>الرصيد</th>
              </tr>
            </thead>
            <tbody>
              {withRunning.length === 0 && (
                <tr><td colSpan={7} style={{textAlign:"center",padding:24,color:"var(--text3)"}}>
                  لا توجد حركات
                </td></tr>
              )}
              {withRunning.map(m => (
                <tr key={m.id} style={{ background:m.dir==="in"?"rgba(31,212,160,0.02)":"rgba(240,82,82,0.02)" }}>
                  <td className="td-mono">{m.date}</td>
                  <td><span style={{fontSize:12,fontWeight:700,color:m.dir==="in"?"var(--green)":"var(--red)"}}>{m.icon} {m.category}</span></td>
                  <td className="td-main" style={{fontSize:13}}>{m.description}</td>
                  <td><span style={{color:METHOD_COLOR[m.method],fontWeight:700,fontSize:11}}>{METHOD_ICON[m.method]} {m.method}</span></td>
                  <td className="td-mono" style={{color:"var(--green)",fontWeight:700}}>{m.dir==="in"?fmtC(m.amount):"—"}</td>
                  <td className="td-mono" style={{color:"var(--red)",fontWeight:700}}>{m.dir==="out"?fmtC(m.amount):"—"}</td>
                  <td className="td-mono" style={{color:bc(m.running),fontWeight:800}}>{fmtC(m.running)}</td>
                </tr>
              ))}
              {withRunning.length > 0 && (
                <tr className="totals-row">
                  <td colSpan={4} className="td-main">الإجماليات</td>
                  <td className="td-mono" style={{color:"var(--green)"}}>{fmtC(totalIn)}</td>
                  <td className="td-mono" style={{color:"var(--red)"}}>{fmtC(totalOut)}</td>
                  <td className="td-mono" style={{color:bc(balance),fontWeight:900}}>{fmtC(balance)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ملخص بالفئة */}
      {activeTab === "summary" && (
        <div>
          {Object.entries(
            filtered.reduce((acc, m) => {
              if (!acc[m.category]) acc[m.category] = { in:0, out:0, count:0 };
              if (m.dir==="in") acc[m.category].in += m.amount; else acc[m.category].out += m.amount;
              acc[m.category].count++;
              return acc;
            }, {})
          ).map(([cat, data]) => (
            <div key={cat} style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
              padding:"9px 12px", borderBottom:"1px solid var(--border)",
              background:data.in>0?"rgba(31,212,160,0.02)":"rgba(240,82,82,0.02)" }}>
              <span style={{ fontSize:13, fontWeight:700 }}>{cat} <span style={{ fontSize:10, color:"var(--text3)" }}>({data.count})</span></span>
              <div style={{ display:"flex", gap:16, fontFamily:"'Cairo',sans-serif", fontSize:13 }}>
                {data.in  > 0 && <span style={{color:"var(--green)",fontWeight:700}}>▲ {fmtC(data.in)}</span>}
                {data.out > 0 && <span style={{color:"var(--red)",fontWeight:700}}>▼ {fmtC(data.out)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── الخزنة الرئيسية ───────────────────────────────────────────
function MainVault({ branches, branchVaultBalances, mainVaultBalance, mainVaultTx, setMainVaultTx, suppliers = [], supplierPayments = [], setSupplierPayments = () => {}, supplierReceipts = [] }) {
  const [mvPanel, setMvPanel] = useState(false);
  const emptyForm = () => ({
    date: new Date().toISOString().slice(0,10),
    dir: "out",
    category: EXPENSE_CATEGORIES[0] || "مصروفات",
    description: "",
    amount: "",
    method: "نقدي",
    notes: "",
    // سداد مورد
    isSupplierPayment: false,
    supplierId: "",
  });
  const [form,   setForm]   = useState(emptyForm);
  const [errors, setErrors] = useState({});

  const handleSave = () => {
    const e = {};
    if (!form.description.trim()) e.description = "البيان مطلوب";
    if (!form.amount || +form.amount <= 0) e.amount = "أدخل مبلغاً صحيحاً";
    if (form.isSupplierPayment && !form.supplierId) e.supplierId = "اختر المورد";
    setErrors(e);
    if (Object.keys(e).length) return;

    const mvId  = safeId(mainVaultTx, "MV");
    const sup   = form.isSupplierPayment ? suppliers.find(s => s.id === form.supplierId) : null;

    // ── Build supplier payment entry (may be null) ──────────────
    const spEntry = (form.isSupplierPayment && sup) ? {
      id:          "SP-MV-" + mvId,
      supplierId:  form.supplierId,
      date:        form.date,
      amount:      +form.amount,
      method:      form.method,
      branchId:    "",
      notes:       form.notes || `سداد من الخزنة الرئيسية — ${form.description}`,
      source:      "main_vault",
      mainVaultId: mvId,
    } : null;

    // ── ATOMIC: vault tx + supplier payment together ──────────────
    commitTreasuryPayment({
      payment: { id: mvId, ...form, amount: +form.amount, supplierName: sup?.name || "" },
      vaultTxEntry: spEntry,
    });

    setForm(emptyForm());
    setErrors({});
    setMvPanel(false);
  };

  const bc = v => v >= 0 ? "var(--green)" : "var(--red)";

  return (
    <div>
      {/* KPI */}
      <div className="kpi-grid" style={{ gridTemplateColumns:"repeat(4,1fr)", marginBottom:20 }}>
        <div className="kpi-card" style={{ borderTop:`3px solid ${bc(mainVaultBalance.balance)}` }}>
          <div className="kpi-label">🏛 إجمالي الخزنة الرئيسية</div>
          <div className="kpi-value" style={{ color:bc(mainVaultBalance.balance), fontSize:24 }}>{fmtC(mainVaultBalance.balance)}</div>
          <div className="kpi-sub">{mainVaultBalance.balance >= 0 ? "▲ رصيد موجب" : "▼ عجز"}</div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">💰 مجموع خزن الفروع</div>
          <div className="kpi-value" style={{ fontSize:20 }}>{fmtC(mainVaultBalance.branchTotal)}</div>
          <div className="kpi-sub">{branches.length} فروع</div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">⬆ وارد رئيسي</div>
          <div className="kpi-value" style={{ fontSize:20 }}>{fmtC(mainVaultBalance.mainIn)}</div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-label">⬇ صرف من الخزنة الرئيسية</div>
          <div className="kpi-value" style={{ fontSize:20 }}>{fmtC(mainVaultBalance.mainOut)}</div>
        </div>
      </div>

      {/* أرصدة الفروع */}
      <div className="card" style={{ marginBottom:16 }}>
        <div className="card-title">📊 أرصدة خزن الفروع</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:10, marginTop:10 }}>
          {branches.map(b => {
            const bv = branchVaultBalances[b.id] || { balance:0, totalIn:0, totalOut:0 };
            return (
              <div key={b.id} style={{ background:"var(--surface2)", borderRadius:10, padding:"12px 16px",
                border:`1px solid ${bv.balance>=0?"rgba(31,212,160,0.25)":"rgba(240,82,82,0.25)"}` }}>
                <div style={{ fontSize:12, fontWeight:800, marginBottom:8 }}>🏢 {b.name}</div>
                <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:18, fontWeight:900, color:bc(bv.balance) }}>{fmtC(bv.balance)}</div>
                <div style={{ display:"flex", gap:12, marginTop:6 }}>
                  <span style={{ fontSize:10, color:"var(--green)" }}>▲ {fmtC(bv.totalIn)}</span>
                  <span style={{ fontSize:10, color:"var(--red)" }}>▼ {fmtC(bv.totalOut)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* زر تسجيل حركة */}
      <div style={{ marginBottom:14 }}>
        <button className="btn-add" onClick={()=>{ setForm(emptyForm()); setErrors({}); setMvPanel(true); }}>
          💸 تسجيل حركة في الخزنة الرئيسية
        </button>
      </div>

      {/* SlidePanel */}
      <SlidePanel open={mvPanel} onClose={()=>setMvPanel(false)}
        title="حركة الخزنة الرئيسية" subtitle="صلاحية الإدارة فقط" icon="🏛" width={460}>

        {/* ── تنبيه ديناميكي حسب الاتجاه ── */}
        <div style={{
          padding:"9px 13px", borderRadius:8, marginBottom:16, fontSize:12,
          display:"flex", alignItems:"center", gap:8,
          background: form.dir==="in" ? "rgba(31,212,160,0.07)" : "rgba(245,166,35,0.06)",
          border: form.dir==="in" ? "1px solid rgba(31,212,160,0.25)" : "1px solid rgba(245,166,35,0.2)",
          color: form.dir==="in" ? "var(--green)" : "var(--text2)",
        }}>
          <span style={{ fontSize:15 }}>{form.dir==="in" ? "✅" : "⚠"}</span>
          {form.dir==="in"
            ? "الإيداع إلى الخزنة الرئيسية يزيد الرصيد الكلي"
            : "الصرف من الخزنة الرئيسية يخفض الرصيد الكلي"}
        </div>

        {/* ── اتجاه الحركة ── */}
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:11, color:"var(--text3)", fontWeight:700, marginBottom:8 }}>اتجاه الحركة</div>
          <div style={{ display:"flex", gap:8 }}>
            {[["in","▲ إيداع","var(--green)"],["out","▼ صرف","var(--red)"]].map(([v,l,c]) => (
              <button key={v}
                onClick={()=>setForm(f=>({
                  ...f, dir:v,
                  isSupplierPayment: v==="in" ? false : f.isSupplierPayment,
                  supplierId: v==="in" ? "" : f.supplierId,
                  description: "",
                }))}
                style={{ flex:1, padding:"11px 0", borderRadius:8,
                  border:`2px solid ${form.dir===v?c:"var(--border2)"}`,
                  background:form.dir===v?`${c}18`:"var(--surface2)",
                  color:form.dir===v?c:"var(--text2)",
                  fontWeight:800, fontSize:14, cursor:"pointer", transition:"all 0.15s" }}>
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* ══════════════════════════════════════════
            حالة: صرف — اختر صرف عادي أو سداد مورد
        ══════════════════════════════════════════ */}
        {form.dir === "out" && (
          <>
            {/* toggle سداد مورد */}
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, color:"var(--text3)", fontWeight:700, marginBottom:8 }}>نوع الصرف</div>
              <div style={{ display:"flex", gap:8 }}>
                {[[false,"📋 صرف عادي","var(--accent)"],[true,"🏭 سداد مورد","var(--red)"]].map(([val,label,c])=>(
                  <button key={String(val)}
                    onClick={()=>setForm(f=>({...f, isSupplierPayment:val, supplierId:"", description:"", category:EXPENSE_CATEGORIES[0]||"مصروفات"}))}
                    style={{ flex:1, padding:"9px 0", borderRadius:8, cursor:"pointer", fontWeight:700, fontSize:13,
                      border:`2px solid ${form.isSupplierPayment===val?c:"var(--border2)"}`,
                      background:form.isSupplierPayment===val?`${c}15`:"var(--surface2)",
                      color:form.isSupplierPayment===val?c:"var(--text2)",
                      transition:"all 0.15s" }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── حقول صرف عادي ── */}
            {!form.isSupplierPayment && (
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
                <div className="sp-form-group">
                  <label className="sp-label">التاريخ</label>
                  <input className="form-input" type="date" value={form.date}
                    onChange={e=>setForm(f=>({...f,date:e.target.value}))} />
                </div>
                <div className="sp-form-group">
                  <label className="sp-label">طريقة الدفع</label>
                  <select className="form-select" value={form.method}
                    onChange={e=>setForm(f=>({...f,method:e.target.value}))}>
                    {PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}
                  </select>
                </div>
                <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                  <label className="sp-label">قسم المصروف</label>
                  <select className="form-select" value={form.category}
                    onChange={e=>setForm(f=>({...f,category:e.target.value}))}>
                    {EXPENSE_CATEGORIES.map(c=><option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                  <label className="sp-label">المبلغ (ج.م) <span className="req">*</span></label>
                  <input className={`form-input${errors.amount?" error":""}`} type="number" min="0" step="0.01"
                    value={form.amount} placeholder="0.00"
                    onChange={e=>{setForm(f=>({...f,amount:e.target.value}));setErrors(v=>({...v,amount:""}));}} />
                  {errors.amount && <div className="sp-err">⚠ {errors.amount}</div>}
                </div>
                <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                  <label className="sp-label">البيان <span className="req">*</span></label>
                  <input className={`form-input${errors.description?" error":""}`} value={form.description}
                    onChange={e=>{setForm(f=>({...f,description:e.target.value}));setErrors(v=>({...v,description:""}));}}
                    placeholder="مثال: صرف مرتبات، مصروف إداري..." />
                  {errors.description && <div className="sp-err">⚠ {errors.description}</div>}
                </div>
              </div>
            )}

            {/* ── حقول سداد مورد ── */}
            {form.isSupplierPayment && (()=>{
              // حساب مديونية المورد المحدد
              const selSup = suppliers.find(s=>s.id===form.supplierId);
              const supDebt = form.supplierId ? (() => {
                const totalPurchases = supplierReceipts
                  ? supplierReceipts.filter(r=>r.supplierId===form.supplierId&&(r.paymentType==="credit"||r.paidStatus!=="paid")).reduce((s,r)=>s+(+r.amount||0),0)
                  : 0;
                const totalPaid = supplierPayments
                  ? supplierPayments.filter(p=>p.supplierId===form.supplierId).reduce((s,p)=>s+(+p.amount||0),0)
                  : 0;
                return Math.max(0, totalPurchases - totalPaid);
              })() : 0;

              return (
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
                  {/* المورد */}
                  <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                    <label className="sp-label">المورد <span className="req">*</span></label>
                    <SearchableSelect
                value={form.supplierId}
                onChange={id => {
                  const sup = suppliers.find(s=>s.id===id);
                  setForm(f=>({...f, supplierId:id, isSupplierPayment:!!id,
                    description: id ? (f.description||`سداد — ${sup?.name||""}`) : f.description }));
                  setErrors(e=>({...e,supplierId:""}));
                }}
                options={suppliers.map(s => ({ value:s.id, label:s.name, sub:s.phone||"", icon:"🏭" }))}
                placeholder="اختر المورد (اختياري)"
                clearable
              />
                    {errors.supplierId && <div className="sp-err">⚠ {errors.supplierId}</div>}
                    {/* مديونية المورد */}
                    {form.supplierId && (
                      <div style={{ marginTop:7, padding:"8px 12px", borderRadius:8,
                        background: supDebt>0?"rgba(240,82,82,0.07)":"rgba(31,212,160,0.07)",
                        border:`1px solid ${supDebt>0?"rgba(240,82,82,0.2)":"rgba(31,212,160,0.2)"}`,
                        display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                        <span style={{ fontSize:12, fontWeight:700,
                          color:supDebt>0?"var(--red)":"var(--green)" }}>
                          {supDebt>0 ? "💳 المديونية المتبقية" : "✅ لا توجد مديونية"}
                        </span>
                        {supDebt>0 && (
                          <span style={{ fontFamily:"'Cairo',sans-serif", fontWeight:900, fontSize:14,
                            color:"var(--red)" }}>
                            {fmtC(supDebt)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  {/* التاريخ */}
                  <div className="sp-form-group">
                    <label className="sp-label">التاريخ</label>
                    <input className="form-input" type="date" value={form.date}
                      onChange={e=>setForm(f=>({...f,date:e.target.value}))} />
                  </div>
                  {/* طريقة الدفع */}
                  <div className="sp-form-group">
                    <label className="sp-label">طريقة الدفع</label>
                    <select className="form-select" value={form.method}
                      onChange={e=>setForm(f=>({...f,method:e.target.value}))}>
                      {PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}
                    </select>
                  </div>
                  {/* المبلغ */}
                  <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                    <label className="sp-label">المبلغ (ج.م) <span className="req">*</span></label>
                    <input className={`form-input${errors.amount?" error":""}`} type="number" min="0" step="0.01"
                      value={form.amount} placeholder="0.00"
                      onChange={e=>{setForm(f=>({...f,amount:e.target.value}));setErrors(v=>({...v,amount:""}));}} />
                    {errors.amount && <div className="sp-err">⚠ {errors.amount}</div>}
                    {form.supplierId && supDebt>0 && (
                      <button type="button"
                        onClick={()=>setForm(f=>({...f,amount:String(supDebt)}))}
                        style={{ marginTop:5, fontSize:11, color:"var(--blue)", background:"none",
                          border:"1px solid rgba(91,164,245,0.3)", borderRadius:6, padding:"3px 10px",
                          cursor:"pointer", fontFamily:"Cairo,sans-serif" }}>
                        ← استخدم كامل المديونية {fmtC(supDebt)}
                      </button>
                    )}
                  </div>
                  {/* ملاحظات */}
                  <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
                    <label className="sp-label">ملاحظات</label>
                    <input className="form-input" value={form.description}
                      onChange={e=>setForm(f=>({...f,description:e.target.value}))}
                      placeholder="مثال: دفعة جزئية، سداد فاتورة..." />
                  </div>
                  {/* تنبيه التسجيل التلقائي */}
                  <div style={{ gridColumn:"span 2", padding:"8px 12px", borderRadius:8,
                    background:"rgba(91,164,245,0.07)", border:"1px solid rgba(91,164,245,0.2)",
                    fontSize:11, color:"var(--blue)" }}>
                    💡 سيُسجَّل السداد تلقائياً في حساب المورد عند الحفظ
                  </div>
                </div>
              );
            })()}
          </>
        )}

        {/* ══════════════════════════════════════════
            حالة: إيداع — التاريخ + المبلغ + ملاحظات فقط
        ══════════════════════════════════════════ */}
        {form.dir === "in" && (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 16px" }}>
            <div className="sp-form-group">
              <label className="sp-label">التاريخ</label>
              <input className="form-input" type="date" value={form.date}
                onChange={e=>setForm(f=>({...f,date:e.target.value}))} />
            </div>
            <div className="sp-form-group">
              <label className="sp-label">طريقة الدفع</label>
              <select className="form-select" value={form.method}
                onChange={e=>setForm(f=>({...f,method:e.target.value}))}>
                {PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}
              </select>
            </div>
            <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
              <label className="sp-label">المبلغ (ج.م) <span className="req">*</span></label>
              <input className={`form-input${errors.amount?" error":""}`} type="number" min="0" step="0.01"
                value={form.amount} placeholder="0.00"
                onChange={e=>{setForm(f=>({...f,amount:e.target.value}));setErrors(v=>({...v,amount:""}));}} />
              {errors.amount && <div className="sp-err">⚠ {errors.amount}</div>}
            </div>
            <div className="sp-form-group" style={{ gridColumn:"span 2" }}>
              <label className="sp-label">ملاحظات</label>
              <input className="form-input" value={form.description}
                onChange={e=>setForm(f=>({...f,description:e.target.value}))}
                placeholder="مثال: تحويل من الإدارة، إيداع رأس مال..." />
            </div>
          </div>
        )}

        <div className="sp-actions">
          <button className="btn btn-primary"
            style={{ flex:1, background:form.dir==="in"?"var(--green)":"var(--red)", border:"none" }}
            onClick={handleSave}>
            {form.dir==="in" ? "▲ تسجيل إيداع" : form.isSupplierPayment ? "🏭 تسجيل سداد مورد" : "▼ تسجيل صرف"}
          </button>
          <button className="btn btn-ghost" onClick={()=>setMvPanel(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* سجل حركات الخزنة الرئيسية */}
      {mainVaultTx.length > 0 && (
        <div className="card">
          <div className="card-title">📋 سجل حركات الخزنة الرئيسية ({mainVaultTx.length})</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>التاريخ</th><th>الاتجاه</th><th>قسم المصروف</th>
                  <th>البيان</th><th>المورد</th><th>طريقة الدفع</th><th>المبلغ</th><th></th>
                </tr>
              </thead>
              <tbody>
                {[...mainVaultTx].reverse().map(t => (
                  <tr key={t.id} style={{ background:t.dir==="in"?"rgba(31,212,160,0.02)":"rgba(240,82,82,0.02)" }}>
                    <td className="td-mono">{t.date}</td>
                    <td>
                      <span style={{ color:t.dir==="in"?"var(--green)":"var(--red)", fontWeight:700 }}>
                        {t.dir==="in"?"▲ إيداع":"▼ صرف"}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize:12, fontWeight:700,
                        background:"var(--surface2)", padding:"2px 8px",
                        borderRadius:6, color:"var(--text2)" }}>
                        {t.category||"—"}
                      </span>
                    </td>
                    <td className="td-main">{t.description}</td>
                    <td>
                      {t.isSupplierPayment && t.supplierName ? (
                        <span style={{ display:"flex", alignItems:"center", gap:5, fontSize:12, fontWeight:700, color:"var(--red)" }}>
                          🏭 {t.supplierName}
                        </span>
                      ) : <span style={{ color:"var(--text3)", fontSize:12 }}>—</span>}
                    </td>
                    <td>
                      <span style={{ color:METHOD_COLOR[t.method], fontWeight:700, fontSize:12 }}>
                        {METHOD_ICON[t.method]} {t.method}
                      </span>
                    </td>
                    <td className="td-mono" style={{ color:t.dir==="in"?"var(--green)":"var(--red)", fontWeight:700 }}>
                      {fmtC(t.amount)}
                      {t.isSupplierPayment && (
                        <div style={{ fontSize:9, color:"var(--green)", fontWeight:700, marginTop:1 }}>✓ مُسجَّل</div>
                      )}
                    </td>
                    <td>
                      <button className="btn btn-danger btn-sm"
                        onClick={()=>setMainVaultTx(prev=>prev.filter(x=>x.id!==t.id))}>
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// تقرير الخزنة — مختصر + مفصل + PDF
// ══════════════════════════════════════════════════════════════
function TreasuryReport({ branches, cashSales, otherIncome, expenses, supplierPayments, branchVaultBalances, mainVaultBalance }) {
  const [viewType, setViewType] = useState('summary'); // 'summary' | 'detailed'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo,   setDateTo]   = useState('');
  const [selBranch,setSelBranch]= useState('ALL');

  const METHODS = ['نقدي','تحويل بنكي','محافظ إلكترونية'];
  const MC2 = {'نقدي':'var(--green)','تحويل بنكي':'var(--blue)','محافظ إلكترونية':'var(--purple)'};
  const MI2 = {'نقدي':'💵','تحويل بنكي':'🏦','محافظ إلكترونية':'📱'};

  // حساب ملخص كل طريقة دفع لكل فرع
  const summaryData = useMemo(() => {
    const brs = selBranch === 'ALL' ? branches : branches.filter(b=>b.id===selBranch);
    return brs.map(b => {
      const bf = id => { const r=branchVaultBalances?.[id]; return r; };
      const bv = bf(b.id) || {};
      const byM = {};
      METHODS.forEach(m => {
        const inCS  = cashSales.filter(s=>s.branchId===b.id&&s.method===m&&(!dateFrom||s.date>=dateFrom)&&(!dateTo||s.date<=dateTo)).reduce((s,r)=>s+(+r.amount||0),0);
        const inOI  = otherIncome.filter(o=>o.branchId===b.id&&o.method===m&&(!dateFrom||o.date>=dateFrom)&&(!dateTo||o.date<=dateTo)).reduce((s,r)=>s+(+r.amount||0),0);
        const outEX = expenses.filter(e=>e.branchId===b.id&&e.method===m&&(!dateFrom||e.date>=dateFrom)&&(!dateTo||e.date<=dateTo)).reduce((s,r)=>s+(+r.amount||0),0);
        const outSP = supplierPayments.filter(p=>p.branchId===b.id&&p.method===m&&(!dateFrom||p.date>=dateFrom)&&(!dateTo||p.date<=dateTo)).reduce((s,r)=>s+(+r.amount||0),0);
        byM[m] = { in: inCS+inOI, out: outEX+outSP, bal: inCS+inOI-outEX-outSP };
      });
      const totalIn  = Object.values(byM).reduce((s,v)=>s+v.in,0);
      const totalOut = Object.values(byM).reduce((s,v)=>s+v.out,0);
      return { branch:b, byMethod:byM, totalIn, totalOut, totalBal:totalIn-totalOut };
    });
  }, [branches, cashSales, otherIncome, expenses, supplierPayments, branchVaultBalances, selBranch, dateFrom, dateTo]);

  // حركات مفصلة
  const detailedRows = useMemo(() => {
    const brs = selBranch === 'ALL' ? branches.map(b=>b.id) : [selBranch];
    const rows = [];
    cashSales.filter(s=>brs.includes(s.branchId)&&(!dateFrom||s.date>=dateFrom)&&(!dateTo||s.date<=dateTo))
      .forEach(s=>rows.push({id:s.id,date:s.date,branchId:s.branchId,dir:'in',cat:'مبيعات نقدية',desc:s.notes||'مبيعات يومية',amount:+s.amount,method:s.method}));
    otherIncome.filter(o=>brs.includes(o.branchId)&&(!dateFrom||o.date>=dateFrom)&&(!dateTo||o.date<=dateTo))
      .forEach(o=>rows.push({id:o.id,date:o.date,branchId:o.branchId,dir:'in',cat:'إيرادات أخرى',desc:o.description,amount:+o.amount,method:o.method}));
    expenses.filter(e=>brs.includes(e.branchId)&&(!dateFrom||e.date>=dateFrom)&&(!dateTo||e.date<=dateTo))
      .forEach(e=>rows.push({id:e.id,date:e.date,branchId:e.branchId,dir:'out',cat:e.category||'مصروفات',desc:e.description,amount:+e.amount,method:e.method}));
    supplierPayments.filter(p=>brs.includes(p.branchId)&&(!dateFrom||p.date>=dateFrom)&&(!dateTo||p.date<=dateTo))
      .forEach(p=>rows.push({id:p.id,date:p.date,branchId:p.branchId,dir:'out',cat:'مدفوعات موردين',desc:p.description||'سداد مورد',amount:+p.amount,method:p.method}));
    return rows.sort((a,b)=>b.date.localeCompare(a.date));
  }, [branches, cashSales, otherIncome, expenses, supplierPayments, selBranch, dateFrom, dateTo]);

  const { detTotalIn, detTotalOut } = useMemo(() => ({
    detTotalIn:  detailedRows.filter(r=>r.dir==='in').reduce((s,r)=>s+r.amount,0),
    detTotalOut: detailedRows.filter(r=>r.dir==='out').reduce((s,r)=>s+r.amount,0),
  }), [detailedRows]);

  const printReport = () => {
    const fc = n => (n||0).toLocaleString('ar-EG',{minimumFractionDigits:2}) + ' ج.م';
    const today = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
    const selBrName = selBranch==='ALL' ? 'جميع الفروع' : branches.find(b=>b.id===selBranch)?.name||'';

    const summaryTable = summaryData.map(d => `
      <tr>
        <td><strong>${d.branch.name}</strong></td>
        <td style="color:#16a34a;font-family:'Cairo',sans-serif">${fc(d.byMethod['نقدي']?.in||0)}</td>
        <td style="color:#dc2626;font-family:'Cairo',sans-serif">${fc(d.byMethod['نقدي']?.out||0)}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;color:${d.byMethod['نقدي']?.bal>=0?'#16a34a':'#dc2626'}">${fc(d.byMethod['نقدي']?.bal||0)}</td>
        <td style="color:#16a34a;font-family:'Cairo',sans-serif">${fc(d.byMethod['تحويل بنكي']?.in||0)}</td>
        <td style="color:#dc2626;font-family:'Cairo',sans-serif">${fc(d.byMethod['تحويل بنكي']?.out||0)}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;color:${d.byMethod['تحويل بنكي']?.bal>=0?'#16a34a':'#dc2626'}">${fc(d.byMethod['تحويل بنكي']?.bal||0)}</td>
        <td style="color:#16a34a;font-family:'Cairo',sans-serif">${fc(d.byMethod['محافظ إلكترونية']?.in||0)}</td>
        <td style="color:#dc2626;font-family:'Cairo',sans-serif">${fc(d.byMethod['محافظ إلكترونية']?.out||0)}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;color:${d.byMethod['محافظ إلكترونية']?.bal>=0?'#16a34a':'#dc2626'}">${fc(d.byMethod['محافظ إلكترونية']?.bal||0)}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:900;font-size:14px;color:${d.totalBal>=0?'#16a34a':'#dc2626'}">${fc(d.totalBal)}</td>
      </tr>`).join('');

    const detailTable = detailedRows.map((r,i) => {
      const br = branches.find(b=>b.id===r.branchId)?.name||r.branchId;
      return `<tr style="background:${i%2===0?'#fff':'#f9fafb'}">
        <td>${r.date}</td><td><strong>${br}</strong></td>
        <td style="color:${r.dir==='in'?'#16a34a':'#dc2626'};font-weight:700">${r.dir==='in'?'▲ وارد':'▼ صادر'}</td>
        <td>${r.cat}</td><td>${r.desc}</td>
        <td style="color:${MC2[r.method]||'#374151'};font-weight:700">${MI2[r.method]||'💳'} ${r.method}</td>
        <td style="font-family:'Cairo',sans-serif;font-weight:800;color:${r.dir==='in'?'#16a34a':'#dc2626'}">${fc(r.amount)}</td>
      </tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير الخزنة</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{font-family:Cairo,sans-serif;direction:rtl;background:#fff;color:#111;padding:20px}
.hdr{display:flex;justify-content:space-between;padding:14px 0 14px;border-bottom:2px solid #e5e7eb;margin-bottom:18px}
.brand{font-family:'Cairo',sans-serif;font-size:24px;font-weight:700;color:#2563eb}h2{font-size:17px;margin-top:6px}
.kpi-row{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
.kpi-c{border:1px solid #e5e7eb;border-radius:10px;padding:11px;text-align:center}
.kpi-l{font-size:10px;color:#6b7280;font-weight:700;margin-bottom:3px}.kpi-v{font-size:14px;font-weight:900}
table{width:100%;border-collapse:collapse;font-size:11px}
th{background:#1e3a8a;color:#fff;padding:8px 8px;text-align:right;font-weight:700}
td{padding:7px 8px;border-bottom:1px solid #f3f4f6;text-align:right}
.sec-title{font-size:14px;font-weight:800;margin:16px 0 8px;padding:8px 12px;background:#f8fafc;border-right:4px solid #2563eb;border-radius:4px}
.footer{text-align:center;font-size:10px;color:#9ca3af;padding-top:8px;border-top:1px solid #f3f4f6;margin-top:10px}
.no-print{text-align:center;padding:14px 0}.btn-p{padding:8px 24px;background:#1e3a8a;color:#fff;border:none;border-radius:8px;font-family:Cairo,sans-serif;font-size:13px;font-weight:700;cursor:pointer}
@media print{.no-print{display:none}@page{margin:1cm;size:A4 landscape}}
</style></head><body>
<div class="hdr">
  <div><div class="brand">Costify POS</div>
    <h2>🏦 تقرير الخزنة ${viewType==='summary'?'— ملخص':'— مفصّل'}</h2>
    <div style="font-size:11px;color:#6b7280;margin-top:4px">${dateFrom||dateTo?`الفترة: ${dateFrom||'—'} ← ${dateTo||'—'}`:'جميع التواريخ'} | ${selBrName}</div>
  </div>
  <div style="text-align:left">
    <div style="font-size:11px;color:#6b7280">📅 ${today}</div>
    <div style="font-size:10px;color:#9ca3af;margin-top:3px">powered by Ashraf Magdy</div>
  </div>
</div>
${viewType==='summary' ? `
<div class="sec-title">📊 الملخص حسب وسيلة الدفع لكل فرع</div>
<table>
<thead><tr>
  <th rowspan="2">الفرع</th>
  <th colspan="3" style="text-align:center;background:#064e3b">💵 نقدي</th>
  <th colspan="3" style="text-align:center;background:#1e3a8a">🏦 بنك</th>
  <th colspan="3" style="text-align:center;background:#4c1d95">📱 محافظ</th>
  <th rowspan="2" style="background:#0f172a">الإجمالي</th>
</tr><tr>
  <th style="background:#065f46">وارد</th><th style="background:#065f46">صادر</th><th style="background:#065f46">رصيد</th>
  <th style="background:#1e40af">وارد</th><th style="background:#1e40af">صادر</th><th style="background:#1e40af">رصيد</th>
  <th style="background:#5b21b6">وارد</th><th style="background:#5b21b6">صادر</th><th style="background:#5b21b6">رصيد</th>
</tr></thead>
<tbody>${summaryTable}</tbody></table>` : `
<div class="kpi-row">
  <div class="kpi-c" style="border-top:3px solid #16a34a"><div class="kpi-l">إجمالي الوارد</div><div class="kpi-v" style="color:#16a34a">${fc(detTotalIn)}</div></div>
  <div class="kpi-c" style="border-top:3px solid #dc2626"><div class="kpi-l">إجمالي الصادر</div><div class="kpi-v" style="color:#dc2626">${fc(detTotalOut)}</div></div>
  <div class="kpi-c" style="border-top:3px solid #2563eb"><div class="kpi-l">صافي الرصيد</div><div class="kpi-v" style="color:${detTotalIn-detTotalOut>=0?'#16a34a':'#dc2626'}">${fc(detTotalIn-detTotalOut)}</div></div>
  <div class="kpi-c" style="border-top:3px solid #6b7280"><div class="kpi-l">عدد الحركات</div><div class="kpi-v">${detailedRows.length}</div></div>
</div>
<div class="sec-title">📋 تفاصيل الحركات</div>
<table><thead><tr><th>التاريخ</th><th>الفرع</th><th>النوع</th><th>الفئة</th><th>البيان</th><th>وسيلة الدفع</th><th>المبلغ</th></tr></thead>
<tbody>${detailTable}
<tr style="background:#f0fdf4;font-weight:900;border-top:2px solid #16a34a">
  <td colspan="5">الإجمالي (${detailedRows.length} حركة)</td>
  <td style="color:#16a34a">▲ ${fc(detTotalIn)}&nbsp;&nbsp;▼ ${fc(detTotalOut)}</td>
  <td style="font-family:'Cairo',sans-serif;font-size:13px;color:${detTotalIn-detTotalOut>=0?'#16a34a':'#dc2626'}">${fc(detTotalIn-detTotalOut)}</td>
</tr>
</tbody></table>`}
<div class="footer">Costify POS — Control Your Costs. Grow Your Profit. | powered by Ashraf Magdy</div>
<div class="no-print"><button class="btn-p" onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
</body></html>`;
    const w = window.open('','_blank','width=1280,height=900,scrollbars=yes');
    if (!w) { modal.popupBlocked(); return; }
    w.document.write(html); w.document.close();
  };

  return (
    <div>
      {/* أدوات التقرير */}
      <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:16,flexWrap:'wrap'}}>
        <div style={{display:'flex',gap:4,background:'var(--surface2)',borderRadius:10,padding:4}}>
          {[['summary','📊 ملخص'],['detailed','📋 مفصّل']].map(([v,l])=>(
            <button key={v} onClick={()=>setViewType(v)}
              style={{padding:'7px 18px',borderRadius:8,border:'none',cursor:'pointer',fontFamily:'Cairo,sans-serif',fontWeight:800,fontSize:12,
                background:viewType===v?'var(--surface)':'transparent',
                color:viewType===v?'var(--accent)':'var(--text3)',
                boxShadow:viewType===v?'0 1px 4px rgba(0,0,0,0.1)':'none',transition:'all 0.15s'}}>
              {l}
            </button>
          ))}
        </div>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontSize:11,color:'var(--text3)',fontWeight:700}}>من</span>
          <input className="form-input" type="date" value={dateFrom} style={{width:148}}
            onChange={e=>setDateFrom(e.target.value)} />
        </div>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontSize:11,color:'var(--text3)',fontWeight:700}}>إلى</span>
          <input className="form-input" type="date" value={dateTo} style={{width:148}}
            onChange={e=>setDateTo(e.target.value)} />
        </div>
        <select className="form-select" style={{minWidth:160}} value={selBranch} onChange={e=>setSelBranch(e.target.value)}>
          <option value="ALL">جميع الفروع</option>
          {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {(dateFrom||dateTo||selBranch!=='ALL') && <button className="btn btn-ghost btn-sm" onClick={()=>{setDateFrom('');setDateTo('');setSelBranch('ALL');}}>✕ مسح</button>}
        <div style={{flex:1}}/>
        <button onClick={printReport}
          style={{padding:'9px 20px',borderRadius:9,border:'none',cursor:'pointer',
            background:'linear-gradient(135deg,#1e3a8a,#1d4ed8)',color:'#fff',
            fontFamily:'Cairo,sans-serif',fontWeight:800,fontSize:13,
            display:'flex',alignItems:'center',gap:6,
            boxShadow:'0 2px 10px rgba(30,58,138,0.35)'}}>
          🖨️ طباعة PDF
        </button>
      </div>

      {/* عرض ملخص */}
      {viewType === 'summary' && (
        <div>
          {summaryData.map(d => (
            <div key={d.branch.id} className="card" style={{marginBottom:12}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
                <div style={{fontSize:15,fontWeight:900}}>🏢 {d.branch.name}</div>
                <div style={{fontFamily:'Cairo,sans-serif',fontSize:18,fontWeight:900,color:d.totalBal>=0?'var(--green)':'var(--red)'}}>{fmtC(d.totalBal)}</div>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:10}}>
                {METHODS.map(m=>(
                  <div key={m} style={{borderRadius:10,padding:'12px 14px',border:`1.5px solid ${MC2[m]}33`,background:`${MC2[m]}08`}}>
                    <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:8}}>
                      <span style={{fontSize:16}}>{MI2[m]}</span>
                      <span style={{fontSize:12,fontWeight:800,color:MC2[m]}}>{m}</span>
                    </div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:6,textAlign:'center'}}>
                      {[['وارد',d.byMethod[m]?.in||0,'var(--green)'],['صادر',d.byMethod[m]?.out||0,'var(--red)'],['رصيد',d.byMethod[m]?.bal||0,d.byMethod[m]?.bal>=0?'var(--green)':'var(--red)']].map(([l,v,c])=>(
                        <div key={l} style={{background:'var(--surface)',borderRadius:7,padding:'6px 4px',border:'1px solid var(--border)'}}>
                          <div style={{fontSize:9,color:'var(--text3)',fontWeight:700,marginBottom:2}}>{l}</div>
                          <div style={{fontFamily:'Cairo,sans-serif',fontSize:11,fontWeight:800,color:c}}>{fmtC(v)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:10,padding:'8px 14px',borderRadius:8,background:'var(--surface2)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <span style={{fontSize:12,fontWeight:700,color:'var(--text2)'}}>💰 إجمالي الفرع</span>
                <div style={{display:'flex',gap:20}}>
                  <span style={{fontSize:12,color:'var(--green)',fontFamily:'Cairo,sans-serif',fontWeight:800}}>▲ {fmtC(d.totalIn)}</span>
                  <span style={{fontSize:12,color:'var(--red)',fontFamily:'Cairo,sans-serif',fontWeight:800}}>▼ {fmtC(d.totalOut)}</span>
                  <span style={{fontSize:13,fontFamily:'Cairo,sans-serif',fontWeight:900,color:d.totalBal>=0?'var(--green)':'var(--red)'}}>= {fmtC(d.totalBal)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* عرض مفصّل */}
      {viewType === 'detailed' && (
        <div className="card">
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10,marginBottom:16}}>
            {[['▲ إجمالي الوارد',detTotalIn,'var(--green)'],['▼ إجمالي الصادر',detTotalOut,'var(--red)'],['= صافي الرصيد',detTotalIn-detTotalOut,detTotalIn-detTotalOut>=0?'var(--green)':'var(--red)']].map(([l,v,c])=>(
              <div key={l} style={{background:'var(--surface2)',borderRadius:10,padding:'12px',textAlign:'center',border:'1px solid var(--border)'}}>
                <div style={{fontSize:11,color:'var(--text3)',fontWeight:700,marginBottom:4}}>{l}</div>
                <div style={{fontFamily:'Cairo,sans-serif',fontSize:16,fontWeight:900,color:c}}>{fmtC(v)}</div>
              </div>
            ))}
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>التاريخ</th><th>الفرع</th><th>النوع</th><th>الفئة</th><th>البيان</th>
                <th style={{textAlign:'center'}}>وسيلة الدفع</th>
                <th style={{textAlign:'center'}}>المبلغ</th>
              </tr></thead>
              <tbody>
                {detailedRows.length===0 && (<tr><td colSpan={7}><div className="empty-state"><div className="empty-state-icon">📋</div><div className="empty-state-title">لا توجد حركات</div></div></td></tr>)}
                {detailedRows.map((r,i)=>{
                  const br=branches.find(b=>b.id===r.branchId);
                  return (
                    <tr key={r.id+i} style={{background:r.dir==='in'?'rgba(31,212,160,0.02)':'rgba(240,82,82,0.02)'}}>
                      <td className="td-mono">{r.date}</td>
                      <td><span className="badge badge-branch">{br?.name||r.branchId}</span></td>
                      <td><span style={{fontWeight:700,color:r.dir==='in'?'var(--green)':'var(--red)',fontSize:12}}>{r.dir==='in'?'▲ وارد':'▼ صادر'}</span></td>
                      <td style={{fontSize:11}}>{r.cat}</td>
                      <td className="td-main" style={{maxWidth:180}}>{r.desc}</td>
                      <td style={{textAlign:'center'}}><span style={{color:MC2[r.method]||'var(--text2)',fontWeight:700,fontSize:12}}>{MI2[r.method]||'💳'} {r.method}</span></td>
                      <td className="td-mono" style={{textAlign:'center',fontWeight:900,color:r.dir==='in'?'var(--green)':'var(--red)'}}>{fmtC(r.amount)}</td>
                    </tr>
                  );
                })}
                {detailedRows.length>0&&(
                  <tr className="totals-row">
                    <td colSpan={5} className="td-main">الإجمالي ({detailedRows.length} حركة)</td>
                    <td className="td-mono" style={{textAlign:'center',color:'var(--green)'}}>▲ {fmtC(detTotalIn)}&nbsp;&nbsp;<span style={{color:'var(--red)'}}>▼ {fmtC(detTotalOut)}</span></td>
                    <td className="td-mono" style={{textAlign:'center',fontWeight:900,color:detTotalIn-detTotalOut>=0?'var(--green)':'var(--red)'}}>{fmtC(detTotalIn-detTotalOut)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
//  الوحدة الرئيسية
// ══════════════════════════════════════════════════════════════
function TreasuryModule({
  cashSales = [], otherIncome = [], expenses = [], supplierPayments = [], setSupplierPayments = () => {},
  suppliers = [], supplierReceipts = [],
  branches = [], branchFilter = "ALL", setBranchFilter = () => {},
  payroll = [], loans = [],
  branchVaultBalances = {}, mainVaultBalance = { balance:0, branchTotal:0, mainIn:0, mainOut:0 },
  vaultTx = {}, setVaultTx = () => {}, mainVaultTx = [], setMainVaultTx = () => {},
  isAdmin = false,
}) {
  const [activeView, setActiveView] = useState("branches");
  const visibleBranches = branchFilter === "ALL" ? branches : branches.filter(b=>b.id===branchFilter);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">🏦 إدارة الخزنة</div>
          <div className="page-sub">// خزنة لكل فرع + خزنة رئيسية + تقارير PDF</div>
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      <div className="tabs" style={{ marginBottom:20 }}>
        <div className={`tab${activeView==="branches"?" active":""}`} onClick={()=>setActiveView("branches")}>
          🏢 خزن الفروع{branchFilter==="ALL"?` (${branches.length})`:""}
        </div>
        <div className={`tab${activeView==="reports"?" active":""}`} onClick={()=>setActiveView("reports")}>
          📊 التقارير
        </div>
        {isAdmin && (
          <div className={`tab${activeView==="main"?" active":""}`} onClick={()=>setActiveView("main")}>
            🏛 الخزنة الرئيسية
            <span style={{ marginRight:6, fontFamily:"'Cairo',sans-serif", fontSize:12, fontWeight:800,
              color:mainVaultBalance.balance>=0?"var(--green)":"var(--red)" }}>
              {fmtC(mainVaultBalance.balance)}
            </span>
          </div>
        )}
      </div>

      {activeView === "branches" && (
        <div>
          {visibleBranches.length === 0 && (
            <div className="card" style={{ textAlign:"center", padding:40, color:"var(--text3)" }}>
              لا توجد فروع متاحة
            </div>
          )}
          {visibleBranches.map(branch => (
            <BranchVault key={branch.id} branch={branch} cashSales={cashSales}
              otherIncome={otherIncome} expenses={expenses} supplierPayments={supplierPayments}
              branchBalance={branchVaultBalances[branch.id]}
              vaultTx={vaultTx} />
          ))}
        </div>
      )}

      {activeView === "reports" && (
        <TreasuryReportNew
          branches={branches}
          cashSales={cashSales}
          otherIncome={otherIncome}
          expenses={expenses}
          supplierPayments={supplierPayments}
        />
      )}

      {activeView === "main" && isAdmin && (
        <MainVault branches={branches} branchVaultBalances={branchVaultBalances}
          mainVaultBalance={mainVaultBalance} mainVaultTx={mainVaultTx}
          setMainVaultTx={setMainVaultTx} suppliers={suppliers}
          supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments}
          supplierReceipts={supplierReceipts} />
      )}
    </div>
  );
}

const TreasuryModuleSafe = withErrorBoundary(TreasuryModule, 'TreasuryModule');
export default TreasuryModuleSafe;
import { commitTreasuryPayment } from '../stores/useAtomicStore';
