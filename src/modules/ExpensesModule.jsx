import { useState, useMemo, useCallback } from 'react';
import { useModal } from '../components/GlobalModal';
import { useTransactionEngine } from '../engine/TransactionEngine';
import { useFinanceStore }       from '../stores/useFinanceStore';
import { FinancialRules, runValidations } from '../engine/ValidationEngine';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC, safeId } from '../utils/helpers';

import { EXPENSE_CATEGORIES as DEFAULT_CATS, PAYMENT_METHODS } from '../data/initialData';
import SlidePanel from '../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';
import SearchableSelect from '../components/SearchableSelect';

const MC = { 'نقدي':'var(--green)', 'تحويل بنكي':'var(--blue)', 'محافظ إلكترونية':'var(--purple)' };
const MI = { 'نقدي':'💵', 'تحويل بنكي':'🏦', 'محافظ إلكترونية':'📱' };
const CC = { 'خامات':'var(--accent)', 'مرافق وخدمات':'var(--blue)', 'ضيافة':'var(--purple)',
             'نظافة':'var(--green)', 'صيانة':'var(--orange)', 'إيجار':'var(--red)',
             'تسويق وإعلان':'var(--purple)', 'مواصلات':'var(--blue)' };
const cc = cat => CC[cat] || 'var(--blue)';

function Field({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

// ── PDF print ─────────────────────────────────────────────────
function printExpenses(rows, totals, filters, branches) {
  const fmt2 = n => (n||0).toLocaleString('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fc   = n => fmt2(n) + ' ج.م';
  const today = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
  const brName = filters.branchId ? branches.find(b=>b.id===filters.branchId)?.name||'' : 'جميع الفروع';

  const mColor = m => m==='تحويل بنكي'?'#2563eb':m==='محافظ إلكترونية'?'#7c3aed':'#16a34a';

  const tableRows = rows.map((e,i) => {
    const br = branches.find(b=>b.id===e.branchId)?.name||e.branchId;
    return `<tr style="background:${i%2===0?'#fff':'#fafafa'}">
      <td>${e.date}</td>
      <td><strong>${br}</strong></td>
      <td><span style="background:#f1f5f9;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700">${e.category}</span></td>
      <td>${e.description}</td>
      <td style="color:${mColor(e.method)};font-weight:700;font-size:12px">${MI[e.method]||'💳'} ${e.method||'نقدي'}</td>
      <td style="color:#dc2626;font-family:'Cairo',sans-serif;font-weight:800;font-size:14px">${fc(e.amount)}</td>
      <td style="font-size:12px;color:#6b7280">${e.notes||'—'}</td>
    </tr>`;
  }).join('');

  const catRows = Object.entries(totals.byCat)
    .filter(([,v])=>v>0)
    .sort((a,b)=>b[1]-a[1])
    .map(([cat,v]) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 12px;border-bottom:1px solid #f3f4f6;font-size:13px">
      <span style="font-weight:700">${cat}</span>
      <span style="font-family:'Cairo',sans-serif;font-weight:800;color:#dc2626">${fc(v)}</span>
    </div>`).join('');

  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير المصروفات</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Tajawal,sans-serif;direction:rtl;background:#fff;color:#111;padding:24px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding:16px 20px;border-bottom:2px solid #e5e7eb;margin-bottom:20px}
.htitle{font-size:22px;font-weight:900;color:#111827;margin-bottom:4px}
.hsub{font-size:13px;color:#6b7280}
.body-grid{display:grid;grid-template-columns:1fr 260px;gap:20px;align-items:start}
.summary-box{border:1px solid #e5e7eb;border-radius:10px;overflow:hidden}
.summary-hdr{background:#f9fafb;padding:10px 14px;font-weight:800;font-size:13px;border-bottom:1px solid #e5e7eb}
.total-card{background:#fff0f0;border:1.5px solid #fca5a5;border-radius:10px;padding:14px;text-align:center;margin-top:12px}
table{width:100%;border-collapse:collapse;font-size:13px}
th{background:#f9fafb;padding:10px 12px;text-align:right;font-weight:800;color:#374151;border-bottom:2px solid #e5e7eb;white-space:nowrap;font-size:12px}
td{padding:9px 12px;border-bottom:1px solid #f3f4f6;text-align:right}
.tr-total td{background:#fff0f0!important;font-weight:900;border-top:2px solid #dc2626;font-size:14px}
.actions{text-align:center;padding:16px 0 4px;border-top:1px solid #f3f4f6;margin-top:10px}
.btn-p{padding:10px 32px;background:#111827;color:#fff;border:none;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;font-weight:700;cursor:pointer;margin-left:8px}
.btn-c{padding:10px 22px;background:#f9fafb;color:#374151;border:1px solid #e5e7eb;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;cursor:pointer}
.footer{text-align:center;font-size:11px;color:#9ca3af;padding-top:8px;border-top:1px solid #f3f4f6;margin-top:8px}
@media print{.actions{display:none!important} body{padding:10px} @page{margin:1cm;size:A4 portrait}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="htitle">📊 تقرير المصروفات التشغيلية</div>
    <div class="hsub">
      ${filters.dateFrom||filters.dateTo?`الفترة: ${filters.dateFrom||'—'} ← ${filters.dateTo||'—'}` : 'جميع التواريخ'}
      &nbsp;|&nbsp; الفرع: ${brName}
      ${filters.category&&filters.category!=='الكل'?` &nbsp;|&nbsp; القسم: ${filters.category}`:''}
    </div>
  </div>
  <div style="text-align:left">
    <div style="font-weight:700;color:#374151;font-size:13px">Costify POS</div>
    <div style="font-size:12px;color:#9ca3af;margin-top:2px">📅 ${today}</div>
  </div>
</div>
<div class="body-grid">
  <div>
    <table>
      <thead><tr>
        <th>التاريخ</th><th>الفرع</th><th>القسم</th>
        <th>البيان</th><th>طريقة الدفع</th>
        <th style="color:#dc2626">💸 المبلغ</th><th>ملاحظات</th>
      </tr></thead>
      <tbody>
        ${tableRows}
        <tr class="tr-total">
          <td colspan="5">الإجمالي الكلي (${rows.length} بند)</td>
          <td style="color:#dc2626;font-family:'Cairo',sans-serif;font-size:16px">${fc(totals.grand)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  </div>
  <div>
    <div class="summary-box">
      <div class="summary-hdr">📋 ملخص حسب القسم</div>
      ${catRows||'<div style="padding:14px;text-align:center;color:#9ca3af;font-size:12px">لا توجد بيانات</div>'}
    </div>
    <div class="total-card">
      <div style="font-size:12px;color:#dc2626;font-weight:700;margin-bottom:6px">💸 الإجمالي الكلي</div>
      <div style="font-size:22px;font-weight:900;color:#dc2626;font-family:'Cairo',sans-serif">${fc(totals.grand)}</div>
      <div style="font-size:11px;color:#9ca3af;margin-top:4px">${rows.length} بند</div>
    </div>
    <div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;margin-top:12px">
      <div style="background:#f9fafb;padding:10px 14px;font-weight:800;font-size:13px;border-bottom:1px solid #e5e7eb">
        💳 ملخص طريقة الدفع
      </div>
      ${['نقدي','تحويل بنكي','محافظ إلكترونية'].map(m=>`
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:13px">
        <span style="font-weight:700;color:${mColor(m)}">${MI[m]||'💳'} ${m}</span>
        <span style="font-family:'Cairo',sans-serif;font-weight:800;color:${mColor(m)}">${fc(totals.byMethod[m]||0)}</span>
      </div>`).join('')}
    </div>
  </div>
</div>
<div class="footer">Costify POS — Control Your Costs. Grow Your Profit.</div>
<div class="actions">
  <button class="btn-p" onclick="window.print()">🖨️ طباعة / حفظ PDF</button>
  <button class="btn-c" onclick="window.close()">✕ إغلاق</button>
</div>
</body></html>`;

  const w = window.open('','_blank','width=1100,height=860,scrollbars=yes');
  if (!w) { modal.popupBlocked(); return; }
  w.document.write(html);
  w.document.close();
}

// ── Main component ────────────────────────────────────────────
function ExpensesModule({ expenses, setExpenses, branches, branchFilter, setBranchFilter,
  onPrint, addLog, currentUser, branchVaultBalances = {} }) {

  const { run, Transactions } = useTransactionEngine();
  const { softDeleteExpense } = useFinanceStore(s => ({ softDeleteExpense: s.softDeleteExpense }));
  const modal = useModal();
  const [customCats,   setCustomCats]   = useState([]);
  const allCats = [...DEFAULT_CATS, ...customCats];

  // panel state
  const [panelOpen,    setPanelOpen]    = useState(false);
  const [editId,       setEditId]       = useState(null);
  const [catPanelOpen, setCatPanelOpen] = useState(false);
  const [newCatInput,  setNewCatInput]  = useState('');
  const [newCatError,  setNewCatError]  = useState('');
  const [quickAddCat,  setQuickAddCat]  = useState(false);


  // form
  const makeEmpty = () => ({
    date:        new Date().toISOString().slice(0,10),
    branchId:    branchFilter !== 'ALL' ? branchFilter : '',
    category:    allCats[0] || '',
    description: '',
    amount:      '',
    method:      'نقدي',
    notes:       '',
    includeInPL: true,
  });
  const [form,   setForm]   = useState(makeEmpty);
  const [errors, setErrors] = useState({});

  const openAdd  = () => { setForm(makeEmpty()); setEditId(null); setErrors({}); setPanelOpen(true); };
  const openEdit = row => { setForm({...row,amount:String(row.amount)}); setEditId(row.id); setErrors({}); setPanelOpen(true); };
  const closePanel = () => { setPanelOpen(false); setEditId(null); };

  const validate = () => {
    const e = {};
    if (!form.date)               e.date        = 'التاريخ مطلوب';
    if (!form.branchId)           e.branchId    = 'اختر الفرع';
    if (!form.category)           e.category    = 'اختر القسم';
    if (!form.description.trim()) e.description = 'البيان مطلوب';
    if (!form.amount || +form.amount <= 0) e.amount = 'أدخل مبلغاً صحيحاً';
    // التحقق من كفاية الرصيد
    if (form.branchId && +form.amount > 0 && vaultInfo && !vaultInfo.enough && !editId) {
      e.amount = `رصيد ${vaultInfo.label} غير كافٍ — المتاح: ${fmtC(vaultInfo.bal)}`;
    }
    // validation: category مطلوبة عند تفعيل includeInPL (محقق بالفعل أعلاه)
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = async () => {
    if (!validate()) return;
    if (editId) {
      // تعديل — لا يحتاج validation مالي
      const updated = {...form, id:editId, amount:+form.amount};
      setExpenses(expenses.map(x => x.id===editId ? updated : x));
      addLog?.({userName:currentUser,action:'update',module:'expenses',recordId:editId,description:`تعديل مصروف: ${form.description}`});
      closePanel();
    } else {
      // إضافة جديدة — Atomic: validation + save
      const newExp = {...form, id:safeId(expenses,'EX'), amount:+form.amount};
      const result = await run(Transactions.addExpense, {
        expense:    newExp,
        branchId:   form.branchId,
        branchName: branches.find(b=>b.id===form.branchId)?.name,
        amount:     +form.amount,
        method:     form.method,
        addExpenseFn: () => setExpenses(prev => [...prev, newExp]),
      });
      if (result.ok) {
        addLog?.({userName:currentUser,action:'create',module:'expenses',recordId:newExp.id,description:`إضافة مصروف: ${form.description} — ${form.amount} ج.م`});
        closePanel();
      }
      // لو result.ok = false، الـ useTransactionEngine عرض toast تلقائياً
    }
  };

  const handleDelete = id => {
    modal.confirmDelete({
      title: 'حذف المصروف',
      message: 'سيتم إخفاؤه مع إمكانية الاستعادة من سلة المحذوفات.',
      onConfirm: () => {
        softDeleteExpense(id, currentUser, 'حذف يدوي');
        addLog?.({ userName:currentUser, action:'delete', module:'expenses', recordId:id, description:`حذف (soft) مصروف ${id}` });
      },
    });
  };

  const handleAddCat = () => {
    const name = newCatInput.trim();
    if (!name) { setNewCatError('أدخل اسم القسم'); return; }
    if (allCats.includes(name)) { setNewCatError('هذا القسم موجود'); return; }
    setCustomCats(p => [...p, name]);
    setNewCatInput(''); setNewCatError(''); setCatPanelOpen(false);
  };

  // ── الفلاتر ──────────────────────────────────────────────────
  const [dateFrom,      setDateFrom]      = useState('');
  const [dateTo,        setDateTo]        = useState('');
  const [filterBranch,  setFilterBranch]  = useState('ALL');
  const [filterCat,     setFilterCat]     = useState('الكل');
  const [searchText,    setSearchText]    = useState('');

  const filtered = useMemo(() => {
    return expenses.filter(e => {
      if (filterBranch !== 'ALL' && e.branchId !== filterBranch) return false;
      if (dateFrom && e.date < dateFrom)  return false;
      if (dateTo   && e.date > dateTo)    return false;
      if (filterCat !== 'الكل' && e.category !== filterCat) return false;
      if (searchText && !e.description.includes(searchText) && !(e.notes||'').includes(searchText)) return false;
      return true;
    });
  }, [expenses, filterBranch, dateFrom, dateTo, filterCat, searchText]);

  const totals = useMemo(() => {
    const grand    = filtered.reduce((s,e)=>s+e.amount, 0);
    const byCat    = {};
    const byMethod = {};
    filtered.forEach(e => {
      byCat[e.category]    = (byCat[e.category]||0)    + e.amount;
      byMethod[e.method||'نقدي'] = (byMethod[e.method||'نقدي']||0) + e.amount;
    });
    return { grand, byCat, byMethod };
  }, [filtered]);

  const hasFilter = dateFrom || dateTo || filterBranch!=='ALL' || filterCat!=='الكل' || searchText;
  const clearFilters = () => { setDateFrom(''); setDateTo(''); setFilterBranch('ALL'); setFilterCat('الكل'); setSearchText(''); };

  // رصيد الخزنة حسب الفرع وطريقة الدفع في النموذج — real-time
  const vaultInfo = useMemo(() => {
    if (!form.branchId) return null;
    const vb = branchVaultBalances?.[form.branchId];
    const methodKey = form.method === 'تحويل بنكي' ? 'تحويل بنكي'
      : form.method === 'محافظ إلكترونية' ? 'محافظ إلكترونية' : 'نقدي';
    const bal = vb?.byMethod?.[methodKey]?.balance ?? (methodKey === 'نقدي' ? (vb?.balance ?? 0) : 0);
    const brName = branches.find(b=>b.id===form.branchId)?.name || '';
    const icon  = methodKey === 'تحويل بنكي' ? '🏦' : methodKey === 'محافظ إلكترونية' ? '📱' : '💵';
    const label = methodKey === 'تحويل بنكي' ? `رصيد البنك — ${brName}`
      : methodKey === 'محافظ إلكترونية' ? `رصيد المحفظة — ${brName}` : `رصيد الخزنة النقدية — ${brName}`;
    const amount   = +form.amount || 0;
    const enough   = bal >= amount;
    const afterBal = bal - amount;
    return { bal, label, icon, enough, afterBal, methodKey };
  }, [form.branchId, form.method, form.amount, branchVaultBalances, branches]);

  const handlePrint = useCallback(() => {
    printExpenses(filtered, totals,
      { dateFrom, dateTo, branchId: filterBranch, category: filterCat },
      branches
    );
  }, [filtered, totals, dateFrom, dateTo, filterBranch, filterCat, branches]);

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">وحدة المصروفات</div>
          <div className="page-sub">// إدارة وتصنيف المصروفات التشغيلية</div>
        </div>
        <button onClick={handlePrint} style={{
          padding:'9px 20px', borderRadius:8, border:'none', cursor:'pointer',
          background:'linear-gradient(135deg,#111827,#374151)', color:'#fff',
          fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13,
          display:'flex', alignItems:'center', gap:7,
          boxShadow:'0 2px 10px rgba(0,0,0,0.2)',
        }}>🖨️ طباعة التقرير</button>
      </div>

      {/* ── KPI ── */}
      {Object.keys(totals.byCat).length > 0 && (
        <div className="kpi-grid">
          {Object.entries(totals.byCat).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([cat,total]) => (
            <div key={cat} className="kpi-card" style={{borderTop:`3px solid ${cc(cat)}`}}>
              <div className="kpi-label">{cat}</div>
              <div className="kpi-value" style={{color:cc(cat),fontSize:18}}>{fmtC(total)}</div>
              <div className="kpi-sub">{filtered.filter(e=>e.category===cat).length} بند</div>
            </div>
          ))}
          <div className="kpi-card red">
            <div className="kpi-label">📊 الإجمالي</div>
            <div className="kpi-value" style={{fontSize:18}}>{fmtC(totals.grand)}</div>
            <div className="kpi-sub">{filtered.length} بند</div>
          </div>
        </div>
      )}

      <div className="card">
        {/* ── شريط الفلاتر ── */}
        <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:16,flexWrap:'wrap'}}>
          {/* من */}
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <span style={{fontSize:12,color:'var(--text3)',fontWeight:700,whiteSpace:'nowrap'}}>من</span>
            <input type="date" className="form-input" value={dateFrom}
              onChange={e=>setDateFrom(e.target.value)} style={{width:150}} />
          </div>
          {/* إلى */}
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <span style={{fontSize:12,color:'var(--text3)',fontWeight:700,whiteSpace:'nowrap'}}>إلى</span>
            <input type="date" className="form-input" value={dateTo}
              onChange={e=>setDateTo(e.target.value)} style={{width:150}} />
          </div>
          {/* الفرع */}
          <select className="form-select" value={filterBranch}
            onChange={e=>setFilterBranch(e.target.value)} style={{minWidth:160}}>
            <option value="ALL">كل الفروع</option>
            {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          {/* القسم */}
          <select className="form-select" value={filterCat}
            onChange={e=>setFilterCat(e.target.value)} style={{minWidth:140}}>
            <option>الكل</option>
            {allCats.map(c=><option key={c}>{c}</option>)}
          </select>
          {/* بحث نصي */}
          <div className="list-search" style={{maxWidth:190}}>
            <span className="list-search-icon">🔍</span>
            <input className="form-input" placeholder="بحث بالبيان..." value={searchText}
              onChange={e=>setSearchText(e.target.value)} />
          </div>
          {hasFilter && <button className="btn btn-ghost btn-sm" onClick={clearFilters}>✕ مسح</button>}
          <div style={{marginRight:'auto',display:'flex',gap:8,alignItems:'center'}}>
            <span style={{fontSize:12,color:'var(--text3)'}}>
              <strong style={{color:'var(--red)',fontFamily:'Cairo,sans-serif'}}>{fmtC(totals.grand)}</strong>
              {' '}({filtered.length} بند)
            </span>
            <button className="btn btn-ghost btn-sm" onClick={()=>setCatPanelOpen(true)}>🏷 الأقسام</button>
            <button className="btn-add" onClick={openAdd}>+ إضافة مصروف</button>
          </div>
        </div>

        {/* ── الجريد ── */}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>التاريخ</th><th>الفرع</th><th>القسم</th><th>البيان</th>
                <th>طريقة الدفع</th><th>المبلغ</th><th>ملاحظات</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={8}>
                  <div className="empty-state">
                    <div className="empty-state-icon">📋</div>
                    <div className="empty-state-title">{hasFilter?'لا توجد نتائج مطابقة':'لا توجد مصروفات'}</div>
                    {!hasFilter && <div className="empty-state-sub">اضغط "+ إضافة مصروف" للبدء</div>}
                  </div>
                </td></tr>
              )}
              {filtered.map((e,idx) => {
                const br = branches.find(b=>b.id===e.branchId);
                return (
                  <tr key={e.id} style={{background:idx%2===0?'transparent':'var(--surface2)'}}>
                    <td className="td-mono">{e.date}</td>
                    <td><span className="badge badge-branch">{br?.name}</span></td>
                    <td><span style={{color:cc(e.category),fontWeight:700,fontSize:12}}>{e.category}</span></td>
                    <td className="td-main">{e.description}</td>
                    <td>
                      <span style={{fontSize:12,fontWeight:700,color:MC[e.method]||'var(--text2)'}}>
                        {MI[e.method]||'💳'} {e.method||'نقدي'}
                      </span>
                    </td>
                    <td className="td-mono" style={{color:'var(--red)',fontWeight:700}}>{fmtC(e.amount)}</td>
                    <td style={{fontSize:12,color:'var(--text3)'}}>{e.notes||'—'}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-ghost btn-sm" onClick={()=>openEdit(e)}>تعديل</button>
                        <button className="btn btn-danger btn-sm" onClick={()=>handleDelete(e.id)}>حذف</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length > 0 && (
                <tr className="totals-row">
                  <td colSpan={5} className="td-main">الإجمالي ({filtered.length} بند)</td>
                  <td className="td-mono" style={{color:'var(--red)'}}>{fmtC(totals.grand)}</td>
                  <td colSpan={2}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SlidePanel: نموذج المصروف ── */}
      <SlidePanel open={panelOpen} onClose={closePanel}
        title={editId?'تعديل مصروف':'إضافة مصروف جديد'}
        subtitle="وحدة المصروفات التشغيلية" icon="📊">
        <div className="sp-section-title">بيانات المصروف</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          <Field label="التاريخ" required error={errors.date}>
            <input className={`form-input${errors.date?' error':''}`} type="date" value={form.date}
              onChange={e=>{setForm(f=>({...f,date:e.target.value}));setErrors(v=>({...v,date:''}));}} />
          </Field>
          <Field label="الفرع" required error={errors.branchId}>
            <SearchableSelect
                value={form.branchId}
                onChange={id => { setForm(f=>({...f,branchId:id})); setErrors(v=>({...v,branchId:""})); }}
                options={branches.map(b => ({ value:b.id, label:b.name, icon:"🏪" }))}
                placeholder="-- اختر الفرع --"
                error={errors.branchId}
                clearable
              />
          </Field>
          <Field label="القسم / الفئة" required error={errors.category}>
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <select className={`form-select${errors.category?' error':''}`} style={{ flex:1 }} value={form.category}
                onChange={e=>{setForm(f=>({...f,category:e.target.value}));setErrors(v=>({...v,category:''}));}}>
                {allCats.map(c=><option key={c}>{c}</option>)}
              </select>
              <QuickAddBtn onClick={() => setQuickAddCat(true)} label="قسم" />
            </div>
          </Field>
          <Field label="طريقة الدفع">
            <select className="form-select" value={form.method}
              onChange={e=>{setForm(f=>({...f,method:e.target.value}));setErrors(v=>({...v,amount:''}));}}>
              {PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}
            </select>
          </Field>
        </div>

        {/* ── إدراج في تقرير P&L ─────────────────────────────── */}
        {/* ── إدراج في P&L — checkbox بسيط ── */}
        <label
          title="سيتم إدراج المصروف في تقرير الأرباح والخسائر بنفس القسم المختار"
          style={{
            display:'flex', alignItems:'flex-start', gap:10, cursor:'pointer',
            marginBottom:14, padding:'11px 14px', borderRadius:10,
            background:'var(--surface2)', border:'1px solid var(--border)',
            userSelect:'none',
          }}
        >
          <input
            type="checkbox"
            checked={!!form.includeInPL}
            onChange={e => setForm(f => ({ ...f, includeInPL: e.target.checked }))}
            style={{ width:16, height:16, marginTop:2, cursor:'pointer', accentColor:'var(--accent)', flexShrink:0 }}
          />
          <div>
            <div style={{ fontSize:12, fontWeight:800, color:'var(--text)' }}>
              إدراج في تقرير الأرباح والخسائر (P&L)
            </div>
            <div style={{ fontSize:10, color:'var(--text3)', marginTop:2, lineHeight:1.5 }}>
              {form.includeInPL
                ? <>✓ سيُدرج تحت قسم <strong style={{ color:'var(--accent)' }}>{form.category || '—'}</strong></>
                : 'فعّل لإظهار هذا المصروف في تقرير P&L بنفس القسم المختار'
              }
            </div>
          </div>
        </label>

        {/* رصيد الخزنة — real-time */}
        {vaultInfo && (
          <div style={{
            marginBottom:14, padding:'12px 14px', borderRadius:10,
            background: vaultInfo.enough ? 'rgba(5,150,105,0.07)' : 'rgba(220,38,38,0.07)',
            border: `1.5px solid ${vaultInfo.enough ? 'rgba(5,150,105,0.3)' : 'rgba(220,38,38,0.35)'}`,
          }}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <span style={{fontSize:18}}>{vaultInfo.icon}</span>
              <span style={{fontSize:12,fontWeight:800,color:'var(--text2)'}}>{vaultInfo.label}</span>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
              <div style={{background:'var(--surface)',borderRadius:8,padding:'8px 10px',textAlign:'center',border:'1px solid var(--border)'}}>
                <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>الرصيد الحالي</div>
                <div style={{fontFamily:'Cairo,sans-serif',fontWeight:900,fontSize:14,color:vaultInfo.bal>=0?'var(--green)':'var(--red)'}}>
                  {fmtC(vaultInfo.bal)}
                </div>
              </div>
              <div style={{background:'var(--surface)',borderRadius:8,padding:'8px 10px',textAlign:'center',border:`1px solid ${vaultInfo.enough?'var(--border)':'rgba(220,38,38,0.3)'}`}}>
                <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>بعد الصرف</div>
                <div style={{fontFamily:'Cairo,sans-serif',fontWeight:900,fontSize:14,color:vaultInfo.enough?'var(--green)':'var(--red)'}}>
                  {+form.amount>0 ? fmtC(vaultInfo.afterBal) : '—'}
                </div>
              </div>
            </div>
            {!vaultInfo.enough && +form.amount > 0 && (
              <div style={{marginTop:8,padding:'6px 10px',borderRadius:7,background:'rgba(220,38,38,0.08)',fontSize:12,color:'var(--red)',fontWeight:800,display:'flex',alignItems:'center',gap:6}}>
                🚫 المبلغ يتجاوز الرصيد المتاح — لا يمكن تسجيل هذا المصروف
              </div>
            )}
          </div>
        )}

        <Field label="المبلغ (ج.م)" required error={errors.amount}>
          <input className={`form-input${errors.amount?' error':''}`} type="number" min="0" step="0.01"
            value={form.amount} placeholder="0.00"
            onChange={e=>{setForm(f=>({...f,amount:e.target.value}));setErrors(v=>({...v,amount:''}));}} />
        </Field>
        <Field label="الوصف / البيان" required error={errors.description}>
          <input className={`form-input${errors.description?' error':''}`} value={form.description}
            placeholder="مثال: فاتورة كهرباء يناير"
            onChange={e=>{setForm(f=>({...f,description:e.target.value}));setErrors(v=>({...v,description:''}));}} />
        </Field>
        <Field label="ملاحظات (اختياري)">
          <input className="form-input" value={form.notes}
            onChange={e=>setForm(f=>({...f,notes:e.target.value}))} />
        </Field>
        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1}} onClick={handleSave}>
            {editId?'💾 تحديث':'+ حفظ المصروف'}
          </button>
          <button className="btn btn-ghost" onClick={closePanel}>إلغاء</button>
        </div>
      </SlidePanel>

            <QuickAddModal
        open={quickAddCat}
        onClose={() => setQuickAddCat(false)}
        title="إضافة قسم مصروفات جديد"
        icon="🏷️"
        hint="سيتم اختيار القسم الجديد تلقائياً بعد الحفظ"
        fields={[
          { key:'name', label:'اسم القسم', required:true, autoFocus:true, placeholder:'مثال: تغليف، عمولات...' },
        ]}
        onSave={({ name }) => {
          const n = name.trim();
          if (!n || allCats.includes(n)) return false;
          setCustomCats(p => [...p, n]);
          setForm(f => ({ ...f, category: n }));
        }}
      />
    </div>
  );
}

const ExpensesModuleSafe = withErrorBoundary(ExpensesModule, 'ExpensesModule');
export default ExpensesModuleSafe;
