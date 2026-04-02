/**
 * warehouse/OutboundTab.jsx
 * Manages Issue Orders — stock outbound to departments/branches.
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useModal }       from '../../components/GlobalModal';
import { useToastNotify } from '../../hooks/useToastNotify';
import { fmt, fmtC, genId, getBalanceRows, safeId } from '../../utils/helpers';
import SlidePanel          from '../../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../../components/QuickAddModal';
import { F, Badge, KpiRow, mkLineKey, emptyLine } from './shared';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import DeptItemSelect      from '../../components/DeptItemSelect';
import IssueLinesTable     from './IssueLinesTable';
import {
  runWarehouseTransaction,
  commitBranchReceiptsPost,
} from '../../stores/useAtomicStore';
import { useWarehouseStore } from '../../stores';
import { useShallow } from 'zustand/react/shallow';
import { useStockStore, WAREHOUSE_MAIN_ID } from '../../stores/useStockStore';

function IssueOrderModal({ issue, onClose }) {
  if (!issue) return null;

  const fc  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
  const f2  = (n,d=2) => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:d,maximumFractionDigits:d});
  const grandTotal = issue.total || 0;
  const totalItems = issue.items?.length || 0;

  const handlePrintPDF = () => {
    const P = {
      navy:'#1e3a5f', blue:'#2563eb', green:'#16a34a',
      red:'#dc2626', amber:'#d97706', slate:'#475569',
      purple:'#6d28d9', border:'#e2e8f0', stripe:'#f8fafc',
    };

    const itemRows = (issue.items||[]).map((r,i) => `
      <tr style="background:${i%2===1?P.stripe:'#fff'}">
        <td style="padding:9px 12px;font-weight:800;font-size:13px;color:${P.navy}">${r.itemName||'—'}</td>
        <td style="padding:9px 12px;text-align:center;font-size:12px;color:${P.slate}">${r.uom||'—'}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700">${f2(r.qty,3)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px">${fc(r.unitCost)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:14px;font-weight:900;color:${P.red}">${fc(r.total)}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8">
<title>أمر صرف — ${issue.issueNo}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Cairo',system-ui,sans-serif;direction:rtl;background:#f8fafc;color:#1e293b;font-size:12px}
  .page{background:#fff;max-width:800px;margin:24px auto;padding:36px 40px;
        border-radius:12px;box-shadow:0 2px 16px rgba(0,0,0,.1)}
  .inv-hdr{display:flex;justify-content:space-between;align-items:flex-start;
           margin-bottom:28px;padding-bottom:20px;border-bottom:3px solid ${P.navy}}
  .inv-logo{font-size:10px;font-weight:900;color:${P.navy};letter-spacing:1px;
            font-family:'Cairo',sans-serif;text-transform:uppercase;opacity:.6;margin-bottom:4px}
  .inv-title{font-size:26px;font-weight:900;color:${P.navy}}
  .inv-no{font-size:14px;font-family:'Cairo',sans-serif;color:${P.purple};font-weight:700;margin-top:4px}
  .dept-badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;
              border-radius:20px;background:rgba(109,40,217,0.08);color:${P.purple};
              border:1px solid rgba(109,40,217,0.2);font-size:13px;font-weight:800;margin-top:6px}
  .info-grid{display:grid;grid-template-columns:1fr 1fr;gap:0;margin-bottom:24px;
             border:1px solid ${P.border};border-radius:10px;overflow:hidden}
  .info-cell{padding:12px 16px;border-bottom:1px solid ${P.border}}
  .info-cell:nth-child(odd){background:#f8fafc;border-left:1px solid ${P.border}}
  .info-lbl{font-size:10px;font-weight:700;color:${P.slate};margin-bottom:3px;letter-spacing:.5px}
  .info-val{font-size:14px;font-weight:800;color:${P.navy}}
  table{width:100%;border-collapse:collapse;margin-bottom:20px}
  thead tr{background:${P.navy}}
  th{padding:10px 12px;text-align:right;color:#fff;font-size:11px;font-weight:800;white-space:nowrap}
  td{border-bottom:1px solid ${P.border}}
  .total-bar{display:flex;justify-content:flex-end;margin-bottom:24px}
  .total-box{background:${P.navy};color:#fff;padding:14px 24px;border-radius:10px;
             text-align:center;min-width:220px}
  .total-lbl{font-size:11px;opacity:.8;margin-bottom:4px;font-weight:700}
  .total-val{font-size:24px;font-weight:900;font-family:'Cairo',sans-serif}
  .footer{display:flex;justify-content:space-between;padding-top:16px;
          border-top:1px solid ${P.border};color:${P.slate};font-size:10px}
  .stamp-area{text-align:center;flex:1}
  .stamp-box{border:1px dashed #cbd5e1;border-radius:8px;padding:20px 30px;
             display:inline-block;font-size:11px;color:${P.slate}}
  @media print{
    body{background:#fff}.page{box-shadow:none;margin:0;padding:20px 24px;border-radius:0}
    .no-print{display:none}
    @page{margin:8mm 10mm;size:A4 portrait}
  }
</style></head><body>
<div class="page">

  <div class="inv-hdr">
    <div>
      <div class="inv-logo">O-CASH ERP v5.0</div>
      <div class="inv-title">أمر صرف من المخزن</div>
      <div class="inv-no"># ${issue.issueNo}</div>
      <div class="dept-badge">🏢 ${issue.departmentName||'—'}</div>
    </div>
    <div style="text-align:left">
      <div style="font-size:48px;margin-bottom:8px">📤</div>
      <div style="font-size:11px;color:${P.slate};text-align:center">أمر صرف رسمي</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-cell">
      <div class="info-lbl">القسم المُصرَف إليه</div>
      <div class="info-val" style="color:${P.purple}">${issue.departmentName||'—'}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">تاريخ الصرف</div>
      <div class="info-val" style="font-family:'Cairo',sans-serif">${issue.date||'—'}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">رقم أمر الصرف</div>
      <div class="info-val" style="font-family:'Cairo',sans-serif;color:${P.purple}">${issue.issueNo}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">الفرع</div>
      <div class="info-val">${issue.branchName||'—'}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>الصنف</th>
        <th style="text-align:center">الوحدة</th>
        <th style="text-align:center">الكمية المصروفة</th>
        <th style="text-align:center">سعر الوحدة</th>
        <th style="text-align:center">الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
      <tr style="background:#f1f5f9;border-top:2px solid ${P.border}">
        <td colspan="4" style="padding:10px 12px;font-size:13px;font-weight:900;color:${P.navy}">
          إجمالي المصروف (${totalItems} صنف)
        </td>
        <td style="padding:10px 12px;text-align:center;font-family:'Cairo',sans-serif;
                   font-size:15px;font-weight:900;color:${P.red}">
          ${fc(grandTotal)}
        </td>
      </tr>
    </tbody>
  </table>

  <div class="total-bar">
    <div class="total-box">
      <div class="total-lbl">إجمالي قيمة المصروف</div>
      <div class="total-val">${fc(grandTotal)}</div>
    </div>
  </div>

  <div class="footer" style="margin-bottom:20px">
    <div class="stamp-area"><div class="stamp-box">توقيع أمين المخزن<br><br><br></div></div>
    <div class="stamp-area"><div class="stamp-box">توقيع المستلم / المسؤول<br><br><br></div></div>
    <div class="stamp-area"><div class="stamp-box">اعتماد المدير<br><br><br></div></div>
  </div>

  <div class="footer">
    <span>Costify POS</span>
    <span>طُبعت: ${new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'})}</span>
    <span>${issue.issueNo}</span>
  </div>

  <div class="no-print" style="text-align:center;padding:20px 0">
    <button onclick="window.print()" style="padding:10px 32px;background:${P.navy};color:#fff;
      border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:14px;
      font-weight:800;cursor:pointer">🖨️ طباعة / حفظ PDF</button>
  </div>

</div>
</body></html>`;

    const w = window.open('','_blank','width=900,height=750,scrollbars=yes');
    if (!w) return;
    w.document.write(html);
    w.document.close();
  };

  return (
    <div onClick={e=>e.target===e.currentTarget&&onClose()}
      style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',zIndex:10002,
        display:'flex',alignItems:'center',justifyContent:'center',padding:20,
        backdropFilter:'blur(4px)',direction:'rtl',fontFamily:"'Cairo',sans-serif"}}>
      <div style={{background:'var(--surface)',borderRadius:16,width:'100%',maxWidth:680,
        maxHeight:'88vh',overflowY:'auto',
        boxShadow:'0 24px 64px rgba(0,0,0,0.4)',
        border:'1px solid var(--border)',borderTop:'4px solid #6d28d9'}}>

        {/* Header */}
        <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border)',
          display:'flex',justifyContent:'space-between',alignItems:'center',
          background:'var(--surface2)'}}>
          <div>
            <div style={{fontSize:16,fontWeight:900,color:'var(--text)'}}>📤 أمر صرف</div>
            <div style={{fontSize:12,color:'var(--text3)',marginTop:2,fontFamily:"'Cairo',sans-serif"}}>
              {issue.issueNo} &nbsp;|&nbsp; {issue.date}
            </div>
          </div>
          <div style={{display:'flex',gap:8}}>
            <button onClick={handlePrintPDF}
              style={{padding:'8px 18px',borderRadius:8,border:'none',cursor:'pointer',
                background:'linear-gradient(135deg,#1e3a5f,#6d28d9)',color:'#fff',
                fontFamily:"'Cairo',sans-serif",fontWeight:800,fontSize:13}}>
              📄 PDF
            </button>
            <button onClick={onClose}
              style={{padding:'8px 14px',borderRadius:8,border:'1px solid var(--border)',
                background:'var(--surface2)',color:'var(--text2)',cursor:'pointer',
                fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:700}}>
              ✕ إغلاق
            </button>
          </div>
        </div>

        {/* Info */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0,
          borderBottom:'1px solid var(--border)'}}>
          {[
            ['القسم',     issue.departmentName||'—', '🏢'],
            ['التاريخ',   issue.date||'—',           '📅'],
            ['رقم الأمر', issue.issueNo,              '🔢'],
            ['الفرع',     issue.branchName||'—',      '🏪'],
          ].map(([lbl,val,icon])=>(
            <div key={lbl} style={{padding:'12px 16px',borderBottom:'1px solid var(--border)',
              borderLeft:'1px solid var(--border)'}}>
              <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>{icon} {lbl}</div>
              <div style={{fontSize:13,fontWeight:800,color:'var(--text)',fontFamily:"'Cairo',sans-serif"}}>{val}</div>
            </div>
          ))}
        </div>

        {/* Items */}
        <div style={{padding:'16px 20px'}}>
          <div style={{fontSize:12,fontWeight:800,color:'var(--text)',marginBottom:10}}>
            📦 الأصناف المصروفة ({issue.items?.length||0})
          </div>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
            <thead>
              <tr style={{background:'#1e3a5f'}}>
                {['الصنف','الوحدة','الكمية','سعر الوحدة','الإجمالي'].map(h=>(
                  <th key={h} style={{padding:'8px 12px',textAlign:'right',color:'#fff',
                    fontSize:11,fontWeight:800,borderLeft:'1px solid rgba(255,255,255,0.15)'}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(issue.items||[]).map((r,i)=>(
                <tr key={r.id||i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                  <td style={{padding:'9px 12px',fontWeight:700,color:'var(--text)'}}>{r.itemName||'—'}</td>
                  <td style={{padding:'9px 12px',color:'var(--text3)',textAlign:'center'}}>{r.uom||'—'}</td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:700,textAlign:'center'}}>
                    {(+r.qty||0).toFixed(3)}
                  </td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",textAlign:'center'}}>
                    {(+r.unitCost||0).toFixed(2)} ج.م
                  </td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:900,
                    textAlign:'center',color:'var(--red)'}}>
                    {(+r.total||0).toFixed(2)} ج.م
                  </td>
                </tr>
              ))}
              <tr style={{background:'var(--surface2)',borderTop:'2px solid var(--border)'}}>
                <td colSpan={4} style={{padding:'10px 12px',fontWeight:900,fontSize:13}}>الإجمالي الكلي</td>
                <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:900,
                  fontSize:15,textAlign:'center',color:'var(--red)'}}>
                  {issue.total?.toFixed(2)||'0.00'} ج.م
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Total bar */}
        <div style={{margin:'0 20px 20px',padding:'14px 20px',borderRadius:10,
          background:'linear-gradient(135deg,#1e3a5f,#6d28d9)',color:'#fff',
          display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <span style={{fontSize:14,fontWeight:800,opacity:.9}}>إجمالي قيمة المصروف</span>
          <span style={{fontSize:22,fontWeight:900,fontFamily:"'Cairo',sans-serif"}}>
            {issue.total?.toFixed(2)||'0.00'} ج.م
          </span>
        </div>

      </div>
    </div>
  );
}



function WasteAdjustModal({ open, onClose, items, departments = [], getItemStock, onSave }) {
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const emptyForm = () => ({ opType:'WASTE', itemId:'', consumptionDeptId:'', qty:'', reason:'', date:todayISO() });

  const [form,    setForm]    = useState(emptyForm);
  const [errs,    setErrs]    = useState({});
  const [search,  setSearch]  = useState('');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(emptyForm()); setErrs({}); setSearch('');
      const t = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(t);
    } else { setVisible(false); }
  }, [open]); // eslint-disable-line

  useEffect(() => {
    if (!open) return;
    const h = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);

  const setF = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const stock    = form.itemId ? Math.max(0, getItemStock(form.itemId) ?? 0) : null;
  const selItem  = items.find(i => i.id === form.itemId);
  const reqQty   = parseFloat(form.qty) || 0;
  const afterStk = stock !== null ? stock - reqQty : null;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return items.filter(it => it.name?.toLowerCase().includes(q) || it.id?.toLowerCase().includes(q));
  }, [items, search]);

  const OP_CFG = {
    WASTE:      { label:'هدر',   icon:'🗑️', accent:'#dc2626', bg:'rgba(220,38,38,0.08)',  btnBg:'linear-gradient(135deg,#dc2626,#b91c1c)', desc:'خصم بسبب تلف' },
    ADJUSTMENT: { label:'تسوية', icon:'⚖️', accent:'#d97706', bg:'rgba(217,119,6,0.08)',  btnBg:'linear-gradient(135deg,#d97706,#b45309)', desc:'تصحيح الرصيد' },
  };
  const cfg = OP_CFG[form.opType];

  const validate = () => {
    const e = {};
    if (!form.consumptionDeptId) e.consumptionDeptId = 'يرجى اختيار القسم أولاً';
    if (!form.itemId)          e.itemId = 'يرجى اختيار الخامة';
    if (!form.qty || reqQty<=0) e.qty   = 'يرجى إدخال كمية صحيحة أكبر من صفر';
    if (stock !== null && stock<=0) e.qty = 'لا يمكن تنفيذ العملية — لا يوجد رصيد كافٍ';
    else if (stock !== null && reqQty>stock)
      e.qty = `الكمية المطلوبة (${fmt(reqQty,3)}) أكبر من المتاح (${fmt(stock,3)} ${selItem?.uom||''})`;
    if (!form.reason.trim())       e.reason = 'يرجى إدخال سبب العملية';
    if (form.reason.trim().length < 5) e.reason = 'السبب يجب أن يكون 5 أحرف على الأقل';
    setErrs(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    onSave({ opType:form.opType, itemId:form.itemId, qty:reqQty, reason:form.reason.trim(), date:form.date });
    onClose();
  };

  const iS = { padding:'9px 12px', borderRadius:8, border:'1px solid var(--border)',
    background:'var(--surface)', color:'var(--text)', fontFamily:"'Cairo',sans-serif",
    fontSize:13, width:'100%', outline:'none', boxSizing:'border-box' };

  if (!open) return null;

  return (
    <div onClick={e=>e.target===e.currentTarget&&onClose()} style={{
      position:'fixed', inset:0, zIndex:10000, fontFamily:"'Cairo',sans-serif", direction:'rtl',
      background: visible?'rgba(0,0,0,0.55)':'rgba(0,0,0,0)',
      backdropFilter: visible?'blur(3px)':'none',
      display:'flex', alignItems:'center', justifyContent:'center', padding:20,
      transition:'background 0.2s, backdrop-filter 0.2s',
    }}>
      <div style={{
        background:'var(--surface)', borderRadius:16, padding:'24px 24px 20px',
        maxWidth:500, width:'100%',
        border:`1px solid ${cfg.accent}44`, borderTop:`4px solid ${cfg.accent}`,
        boxShadow:'0 24px 64px rgba(0,0,0,0.5)',
        transform: visible?'scale(1) translateY(0)':'scale(0.93) translateY(20px)',
        opacity: visible?1:0,
        transition:'transform 0.22s cubic-bezier(.34,1.56,.64,1), opacity 0.18s ease',
      }}>
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:900, color:'var(--text)' }}>{cfg.icon} تسجيل {cfg.label}</div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:3 }}>
              // المخزن الرئيسي — {cfg.desc}
            </div>
          </div>
          <button onClick={onClose} style={{ background:'none', border:'none', cursor:'pointer',
            color:'var(--text3)', fontSize:18, padding:'2px 6px', borderRadius:6 }}>✕</button>
        </div>

        {/* نوع العملية */}
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:8 }}>نوع العملية</div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            {Object.entries(OP_CFG).map(([key,c]) => (
              <button key={key} onClick={() => setF('opType', key)} type="button" style={{
                padding:'11px 8px', borderRadius:10, border:'none', cursor:'pointer',
                background: form.opType===key ? c.bg : 'var(--surface2)',
                outline: form.opType===key ? `2px solid ${c.accent}` : 'none',
                transition:'all 0.15s',
                display:'flex', alignItems:'center', justifyContent:'center', gap:8,
              }}>
                <span style={{ fontSize:20 }}>{c.icon}</span>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontSize:13, fontWeight:800, color:form.opType===key?c.accent:'var(--text2)' }}>{c.label}</div>
                  <div style={{ fontSize:10, color:'var(--text3)' }}>{c.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* القسم + الخامة */}
        <div style={{ marginBottom:14 }}>
          <DeptItemSelect
            departments={departments}
            items={items}
            deptId={form.consumptionDeptId}
            itemId={form.itemId}
            deptError={errs.consumptionDeptId}
            itemError={errs.itemId}
            showStock
            getItemStock={getItemStock}
            onDeptChange={id => { setF('consumptionDeptId', id); setF('itemId',''); setErrs(v=>({...v,consumptionDeptId:'',itemId:''})); }}
            onItemChange={(id) => { setF('itemId', id); setErrs(v=>({...v,itemId:''})); }}
          />
        </div>

        {/* بطاقة الرصيد */}
        {form.itemId && stock !== null && (
          <div style={{ padding:'12px 14px', borderRadius:10, marginBottom:14,
            background: stock>0?'rgba(22,163,74,0.06)':'rgba(220,38,38,0.07)',
            border:`1.5px solid ${stock>0?'rgba(22,163,74,0.3)':'rgba(220,38,38,0.35)'}` }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: reqQty>0&&stock>0?10:0 }}>
              <div style={{ fontSize:12, fontWeight:800, color:'var(--text2)' }}>📦 {selItem?.name}</div>
              <div style={{ fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900,
                color:stock>0?'var(--green)':'var(--red)' }}>
                {stock<=0 ? '🚫 لا يوجد رصيد' : `${fmt(stock,3)} ${selItem?.uom||''}`}
              </div>
            </div>
            {reqQty>0 && stock>0 && (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, textAlign:'center' }}>
                {[
                  ['المطلوب',`-${fmt(reqQty,3)} ${selItem?.uom||''}`,'var(--orange)'],
                  ['المتبقي',`${fmt(afterStk,3)} ${selItem?.uom||''}`,afterStk>=0?'var(--green)':'var(--red)'],
                ].map(([lbl,val,clr]) => (
                  <div key={lbl} style={{ background:'var(--surface)', borderRadius:8,
                    padding:'7px 4px', border:'1px solid var(--border)' }}>
                    <div style={{ fontSize:9, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>{lbl}</div>
                    <div style={{ fontSize:12, fontWeight:900, fontFamily:"'Cairo',sans-serif", color:clr }}>{val}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* الكمية والتاريخ */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:14 }}>
          <div>
            <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>
              الكمية <span style={{ color:'var(--red)' }}>*</span>
              {selItem && <span style={{ color:'var(--text3)', marginRight:4 }}>({selItem.uom})</span>}
            </div>
            <input type="number" min="0.001" step="any" placeholder="0.000"
              value={form.qty}
              onChange={e=>{ setF('qty',e.target.value); setErrs(v=>({...v,qty:''})); }}
              style={{ ...iS, border:errs.qty?'1.5px solid var(--red)':'1px solid var(--border)' }}
            />
            {errs.qty && <div style={{ fontSize:11, color:'var(--red)', marginTop:4, fontWeight:700 }}>⚠ {errs.qty}</div>}
          </div>
          <div>
            <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700, marginBottom:6 }}>التاريخ</div>
            <input type="date" value={form.date} onChange={e=>setF('date',e.target.value)} style={iS} />
          </div>
        </div>

        {/* السبب */}
        <div style={{ marginBottom:20 }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
            <div style={{ fontSize:11, color:'var(--text3)', fontWeight:700 }}>
              السبب <span style={{ color:'var(--red)' }}>*</span>
            </div>
            <div style={{ fontSize:10, color: form.reason.trim().length>=5?'var(--green)':'var(--text3)' }}>
              {form.reason.trim().length} / 5 أحرف
            </div>
          </div>
          <textarea rows={2}
            placeholder={form.opType==='WASTE'
              ? 'مثال: تلف بسبب تغير درجة الحرارة — انتهاء الصلاحية...'
              : 'مثال: تصحيح خطأ في إدخال سابق...'
            }
            value={form.reason}
            onChange={e=>{ setF('reason',e.target.value); setErrs(v=>({...v,reason:''})); }}
            style={{ ...iS, resize:'vertical', minHeight:60, lineHeight:1.6,
              border:errs.reason?'1.5px solid var(--red)':'1px solid var(--border)' }}
          />
          {errs.reason && <div style={{ fontSize:11, color:'var(--red)', marginTop:4, fontWeight:700 }}>⚠ {errs.reason}</div>}
        </div>

        {/* Buttons */}
        <div style={{ display:'flex', gap:10 }}>
          <button onClick={onClose} style={{ flex:1, padding:'10px', borderRadius:9,
            border:'1px solid var(--border)', background:'var(--surface2)',
            color:'var(--text2)', fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:700, cursor:'pointer' }}>
            إلغاء
          </button>
          <button onClick={handleSave}
            disabled={stock!==null && stock<=0}
            style={{ flex:2, padding:'10px', borderRadius:9, border:'none', cursor:'pointer',
              background:(stock!==null&&stock<=0)?'var(--surface2)':cfg.btnBg,
              color:(stock!==null&&stock<=0)?'var(--text3)':'#fff',
              fontFamily:"'Cairo',sans-serif", fontSize:14, fontWeight:900,
              boxShadow:(stock!==null&&stock<=0)?'none':`0 3px 14px ${cfg.accent}55`,
              transition:'all 0.15s' }}>
            {cfg.icon} تسجيل {cfg.label}
          </button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// TAB 2: المنصرف — صرف متعدد الأصناف مع الأقسام
// ══════════════════════════════════════════════════════════════════

// ── SearchableItemSelect — autocomplete لاختيار الصنف ──────────────

function OutboundTab({ outbound, setOutbound, items, branches, inbound, balances, departments, addDepartment, addLog, currentUser }) {
  const modal  = useModal();
  const { warehouses } = useStockStore(useShallow(s => ({ warehouses: s.warehouses })));
  const notify = useToastNotify();

  // ── Header form ──────────────────────────────────────────────────
  const emptyHeader = () => ({
    date:          new Date().toISOString().slice(0,10),
    issueNo:       genId(outbound, 'ISS'),
    branchId:      branches?.[0]?.id || '',
    departmentId:  '',
    warehouseId:   WAREHOUSE_MAIN_ID,
    notes:         '',
  });

  const [open,        setOpen]        = useState(false);
  const [editIssueId, setEditIssueId] = useState(null);
  const [viewIssue,     setViewIssue]     = useState(null);
  const [header,      setHeader]      = useState(emptyHeader);
  const [lines,       setLines]       = useState([emptyLine()]);
  const [hErrs,       setHErrs]       = useState({});
  const [lineErrs,    setLineErrs]    = useState({});
  const [deptModal,   setDeptModal]   = useState(false);
  const [newDeptName, setNewDeptName] = useState('');

  // ── List filters ─────────────────────────────────────────────────
  const [srch,  setSrch]  = useState('');
  const [dateF, setDateF] = useState('');
  const [deptF, setDeptF] = useState('');

  const setH = (key, val) => setHeader(h => ({...h, [key]:val}));

  // ── Stock calculation ────────────────────────────────────────────
  const getItemStock = useCallback((itemId) => {
    if (!itemId) return null;
    let openQty = 0;
    Object.values(balances || {}).forEach(brData => {
      const b = getBalanceRows(brData).find(x => x?.itemId === itemId);
      if (b) openQty += b.openQty || 0;
    });
    const inQty  = (inbound  || []).filter(r => r.itemId === itemId).reduce((s,r)=>s+(r.qty||0),0);
    const outQty = (outbound || []).filter(r => r.itemId === itemId).reduce((s,r)=>s+(r.qty||0),0);
    return Math.max(0, openQty + inQty - outQty);
  }, [inbound, outbound, balances]);

  // ── Grand total ──────────────────────────────────────────────────
  const grandTotal = useMemo(() =>
    lines.reduce((s,l) => {
      const q=parseFloat(l.qty)||0, c=parseFloat(l.unitCost)||0;
      return s+q*c;
    }, 0), [lines]);

  // ── Open new issue ───────────────────────────────────────────────
  const openAdd = () => {
    setHeader(emptyHeader());
    setLines([emptyLine()]);
    setHErrs({}); setLineErrs({});
    setEditIssueId(null);
    setOpen(true);
  };

  // ── Open edit ────────────────────────────────────────────────────
  const openEditIssue = (issueId) => {
    const grpRecs = outbound.filter(r => r.issueId === issueId && r.outboundType === 'BRANCH_USAGE');
    if (!grpRecs.length) return;
    const first = grpRecs[0];
    setHeader({
      date:         first.date,
      issueNo:      first.issueNo || issueId,
      branchId:     first.branchId || '',
      departmentId: first.departmentId || '',
      notes:        first.notes || '',
    });
    setLines(grpRecs.map(r => ({
      _key:     mkLineKey(),
      itemId:   r.itemId,
      qty:      String(r.qty),
      unitCost: String(r.unitCost),
      uom:      r.uom || '',
    })));
    setHErrs({}); setLineErrs({});
    setEditIssueId(issueId);
    setOpen(true);
  };

  // ── Add department ───────────────────────────────────────────────
  const handleAddDept = () => {
    const name = newDeptName.trim();
    if (!name) return;
    const newDept = { id: 'DEPT-' + Date.now(), name };
    addDepartment(newDept);
    setH('departmentId', newDept.id);
    setHErrs(h => ({...h, departmentId:''}));
    setNewDeptName('');
    setDeptModal(false);
  };

  // ── Validate ─────────────────────────────────────────────────────
  const validate = () => {
    const he = {};
    const le = {};
    let valid = true;

    if (!header.date)         { he.date         = 'مطلوب';       valid=false; }
    if (!header.departmentId) { he.departmentId = 'اختر القسم';  valid=false; }
    if (lines.length === 0)   { he.lines        = 'أضف صنفاً واحداً على الأقل'; valid=false; }

    lines.forEach(l => {
      const e   = {};
      const qty = parseFloat(l.qty) || 0;
      if (!l.itemId)    e.itemId = 'اختر الصنف';
      if (qty <= 0)     e.qty    = 'كمية مطلوبة';
      else {
        const stock = getItemStock(l.itemId);
        if (stock !== null && qty > stock) {
          e.qty = `الكمية (${fmt(qty,3)}) تتجاوز الرصيد (${fmt(stock,3)})`;
        }
      }
      if (Object.keys(e).length) { le[l._key] = e; valid = false; }
    });

    // Duplicate check
    const seen = new Set();
    lines.forEach(l => {
      if (l.itemId && seen.has(l.itemId)) {
        le[l._key] = { ...(le[l._key]||{}), itemId:'صنف مكرر' };
        valid = false;
      }
      seen.add(l.itemId);
    });

    setHErrs(he); setLineErrs(le);
    return valid;
  };

  // ── Save issue ───────────────────────────────────────────────────
  const handleSave = () => {
    if (!validate()) return;

    const branch     = branches?.find(b => b.id === header.branchId);
    const dept       = departments?.find(d => d.id === header.departmentId);
    const issueId    = editIssueId || genId(outbound, 'ISS');
    const today      = header.date;

    const newRecords = lines.map(l => {
      const item = items.find(i => i.id === l.itemId);
      const qty  = parseFloat(l.qty);
      const cost = parseFloat(l.unitCost) || (item?.cost || 0);
      return {
        id:              genId(outbound, 'OUT') + '-' + l._key.slice(-4),
        issueId,
        warehouseId:     header.warehouseId || WAREHOUSE_MAIN_ID,  // ← correct warehouse
        date:            today,
        issueNo:         header.issueNo,
        branchId:        header.branchId,
        branchName:      branch?.name || '',
        departmentId:    header.departmentId,
        departmentName:  dept?.name || '',
        itemId:          l.itemId,
        itemName:        item?.name || '',
        uom:             item?.uom  || '',
        qty,
        unitCost:        cost,
        total:           qty * cost,
        notes:           header.notes,
        outboundType:    'BRANCH_USAGE',
        transactionType: 'ISSUE',              // ← unified type for stock report
      };
    });

    if (editIssueId) {
      setOutbound(prev => [
        ...prev.filter(r => r.issueId !== editIssueId),
        ...newRecords,
      ]);
      addLog?.({ userName:currentUser, action:'update', module:'warehouse', recordId:issueId,
        description:`تعديل أمر صرف: ${header.issueNo} — ${dept?.name} — ${newRecords.length} صنف` });
    } else {
      setOutbound(prev => [...prev, ...newRecords]);
      addLog?.({ userName:currentUser, action:'create', module:'warehouse', recordId:issueId,
        description:`أمر صرف: ${header.issueNo} — ${dept?.name} — ${newRecords.length} صنف — ${fmtC(grandTotal)}` });
    }

    setOpen(false);
    notify.saved('أمر الصرف', editIssueId?'تحديث':'تسجيل');
  };

  // ── Delete issue ─────────────────────────────────────────────────
  const handleDeleteIssue = (issueId, label) => {
    modal.confirmDelete({ title:'حذف أمر الصرف', message:`حذف "${label}"؟ سيتم حذف جميع بنوده.`,
      onConfirm: () => {
        setOutbound(prev => prev.filter(r => r.issueId !== issueId));
        addLog?.({ userName:currentUser, action:'delete', module:'warehouse', recordId:issueId,
          description:`حذف أمر صرف: ${issueId}` });
      },
    });
  };

  // ── Group outbound by issueId for display ─────────────────────────
  const issueGroups = useMemo(() => {
    const manual = outbound.filter(r =>
      r.outboundType === 'BRANCH_USAGE' &&
      !r.batchId && r.type !== 'manufacturing_issue'
    );
    const grouped = {};
    manual.forEach(r => {
      const key = r.issueId || r.id;
      if (!grouped[key]) {
        grouped[key] = {
          issueId:       key,
          issueNo:       r.issueNo || key,
          date:          r.date,
          branchId:      r.branchId,
          branchName:    r.branchName || '',
          departmentId:  r.departmentId  || '',
          departmentName:r.departmentName || '',
          items:         [],
          total:         0,
        };
      }
      grouped[key].items.push(r);
      grouped[key].total += r.total || 0;
    });
    return Object.values(grouped).sort((a,b) => b.date.localeCompare(a.date));
  }, [outbound]);

  // ── Manufacturing consumption (locked rows) ─────────────────────
  const mfgRows = useMemo(() =>
    outbound.filter(r => r.batchId || r.type === 'manufacturing_issue'),
  [outbound]);

  // ── Filtered ────────────────────────────────────────────────────
  const filteredIssues = useMemo(() =>
    issueGroups.filter(g => {
      const ms = !srch || g.issueNo?.includes(srch) || g.departmentName?.includes(srch) ||
        g.branchName?.includes(srch) || g.items.some(r=>r.itemName?.includes(srch));
      const md = !dateF || g.date === dateF;
      const dd = !deptF || g.departmentId === deptF;
      return ms && md && dd;
    }), [issueGroups, srch, dateF, deptF]);

  const totQty = [...filteredIssues.flatMap(g=>g.items), ...mfgRows]
    .reduce((s,r)=>s+(r.qty||0),0);
  const totVal = [...filteredIssues.flatMap(g=>g.items), ...mfgRows]
    .reduce((s,r)=>s+(r.total||0),0);

  // ══════════════════════════════════════════════════════════════════
  return (
    <div>
      <KpiRow kpis={[
        { icon:'📤', label:'أوامر الصرف',       value:filteredIssues.length, color:'orange' },
        { icon:'📦', label:'إجمالي الأصناف',    value:filteredIssues.reduce((s,g)=>s+g.items.length,0), color:'blue' },
        { icon:'💸', label:'قيمة المنصرف (ج.م)', value:fmtC(totVal), color:'red' },
      ]} />

      <div className="card">
        {/* Toolbar */}
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالقسم / الصنف / رقم الأمر..."
                value={srch} onChange={e=>setSrch(e.target.value)} />
            </div>
            <div className="list-search" style={{maxWidth:160}}><span className="list-search-icon">📅</span>
              <input className="form-input" type="date" value={dateF} onChange={e=>setDateF(e.target.value)} />
            </div>
            <select className="form-select" style={{minWidth:140}} value={deptF} onChange={e=>setDeptF(e.target.value)}>
              <option value="">كل الأقسام</option>
              {(departments||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {(srch||dateF||deptF)&&<button className="btn btn-ghost btn-sm"
              onClick={()=>{setSrch('');setDateF('');setDeptF('');}}>✕ مسح</button>}
          </div>
          <div className="list-toolbar-left">
            <span style={{color:'var(--red)',fontWeight:800,fontSize:13}}>{fmtC(totVal)}</span>
            <button className="btn-add" onClick={openAdd}>+ أمر صرف جديد</button>
          </div>
        </div>

        {/* List */}
        <div className="table-wrap">
          <table style={{minWidth:920}}>
            <thead>
              <tr style={{background:'var(--surface2)',borderBottom:'2px solid var(--border)'}}>
                {[
                  {l:'التاريخ',w:95},
                  {l:'رقم الأمر',w:110},
                  {l:'القسم',w:130},
                  {l:'الفرع',w:110},
                  {l:'الصنف',w:'auto'},
                  {l:'الوحدة',w:60,c:'center'},
                  {l:'الكمية',w:80,c:'center'},
                  {l:'سعر الوحدة',w:100,c:'left'},
                  {l:'الإجمالي',w:110,c:'left'},
                  {l:'',w:80},
                ].map((h,i)=>(
                  <th key={i} style={{padding:'9px 12px',fontSize:11,fontWeight:800,
                    color:'var(--text2)',width:h.w,textAlign:h.c||'right'}}>{h.l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredIssues.length===0 && mfgRows.length===0 && (
                <tr><td colSpan={7}>
                  <div className="empty-state">
                    <div className="empty-state-icon">📤</div>
                    <div className="empty-state-title">لا توجد أوامر صرف</div>
                    <div className="empty-state-sub">اضغط "+ أمر صرف جديد" للبدء</div>
                  </div>
                </td></tr>
              )}

              {/* ── صف لكل صنف منصرف (flat view) ── */}
              {filteredIssues.flatMap((g, gi) =>
                g.items.map((item, ii) => {
                  const isFirst = ii === 0;
                  const rowIdx  = filteredIssues.slice(0,gi).reduce((s,x)=>s+x.items.length,0) + ii;
                  return (
                    <tr key={`${g.issueId}-${item.id||ii}`} style={{
                      borderBottom: '1px solid var(--border)',
                      borderRight: isFirst ? '3px solid rgba(37,99,235,0.5)' : '3px solid rgba(37,99,235,0.12)',
                      background: rowIdx%2===0 ? 'rgba(37,99,235,0.03)' : 'transparent',
                    }}>
                      <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontSize:12,
                        color:'var(--text2)',whiteSpace:'nowrap',opacity:isFirst?1:0}}>
                        {isFirst ? g.date : ' '}
                      </td>
                      <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontSize:11,
                        color:'var(--accent)',fontWeight:700,opacity:isFirst?1:0}}>
                        {isFirst ? g.issueNo : ''}
                      </td>
                      <td style={{padding:'9px 12px',fontSize:12}}>
                        {isFirst
                          ? <span style={{display:'inline-flex',alignItems:'center',gap:4,
                              background:'rgba(124,58,237,0.08)',color:'var(--accent)',
                              padding:'2px 8px',borderRadius:6,fontSize:11,fontWeight:700}}>
                              🏢 {g.departmentName||'—'}
                            </span>
                          : <span style={{color:'var(--text3)',fontSize:10,paddingRight:8}}>↳</span>
                        }
                      </td>
                      <td style={{padding:'9px 12px',fontSize:11,color:'var(--text3)',opacity:isFirst?1:0}}>
                        {isFirst ? (g.branchName||'—') : ''}
                      </td>
                      <td style={{padding:'9px 12px',fontWeight:700,fontSize:13,color:'var(--text1)'}}>
                        {item.itemName||item.itemId||'—'}
                      </td>
                      <td style={{padding:'9px 12px',textAlign:'center',fontSize:11,color:'var(--text3)'}}>
                        {item.uom||'—'}
                      </td>
                      <td style={{padding:'9px 12px',textAlign:'center',
                        fontFamily:"'Cairo',sans-serif",fontWeight:900,fontSize:13,color:'var(--red)'}}>
                        {fmt(item.qty,3)}
                      </td>
                      <td style={{padding:'9px 12px',textAlign:'left',
                        fontFamily:"'Cairo',sans-serif",fontSize:12,color:'var(--text2)'}}>
                        {fmtC(item.unitCost||0)}
                      </td>
                      <td style={{padding:'9px 12px',textAlign:'left',
                        fontFamily:"'Cairo',sans-serif",fontWeight:800,fontSize:13,color:'var(--red)'}}>
                        {fmtC(item.total||0)}
                      </td>
                      <td style={{padding:'9px 12px'}}>
                        {isFirst && (
                          <div className="row-actions">
                            <button className="btn btn-sm" style={{color:'var(--accent)',fontWeight:800,fontSize:11}}
                              onClick={()=>setViewIssue(g)}>📄</button>
                            <button className="btn btn-sm" style={{color:'var(--blue)',fontSize:11}}
                              onClick={()=>openEditIssue(g.issueId)}>تعديل</button>
                            <button className="btn btn-danger btn-sm"
                              onClick={()=>handleDeleteIssue(g.issueId, g.issueNo)}>حذف</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}

              {/* Manufacturing rows — locked */}
              {mfgRows.slice(0,5).map((r,i)=>(
                <tr key={r.id} style={{borderBottom:'1px solid var(--border)',
                  borderRight:'3px solid rgba(234,88,12,0.35)',
                  background:'rgba(234,88,12,0.03)'}}>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:12,
                    color:'var(--text3)'}}>{r.date}</td>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:11,
                    color:'var(--orange)',fontWeight:700}}>
                    🏭 {r.batchId||r.ref||'—'}
                  </td>
                  <td style={{padding:'10px 12px',fontWeight:700}}>{r.itemName}</td>
                  <td style={{padding:'10px 12px',fontSize:11,color:'var(--text3)'}}>—</td>
                  <td style={{padding:'10px 12px',textAlign:'center',
                    fontFamily:"'Cairo',sans-serif",fontWeight:700,fontSize:12}}>
                    {fmt(r.qty,3)} {r.uom}
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'left',
                    fontFamily:"'Cairo',sans-serif",color:'var(--orange)',fontSize:12}}>
                    {r.total>0?fmtC(r.total):'—'}
                  </td>
                  <td style={{padding:'10px 12px'}}>
                    <span style={{fontSize:10,color:'var(--text3)',fontStyle:'italic'}}>مقفول</span>
                  </td>
                </tr>
              ))}
              {mfgRows.length>5&&(
                <tr style={{background:'var(--surface2)'}}>
                  <td colSpan={7} style={{padding:'8px 12px',fontSize:11,
                    color:'var(--text3)',textAlign:'center'}}>
                    + {mfgRows.length-5} حركة تصنيع مقفولة
                  </td>
                </tr>
              )}

              {/* Totals */}
              {(filteredIssues.length+mfgRows.length)>0&&(
                <tr style={{background:'var(--surface2)',borderTop:'2px solid var(--border)'}}>
                  <td colSpan={6} style={{padding:'10px 12px',fontSize:12,fontWeight:800,color:'var(--text2)'}}>
                    الإجمالي — {filteredIssues.length} أمر صرف ({filteredIssues.reduce((s,g)=>s+g.items.length,0)} صنف)
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'center',fontFamily:"'Cairo',sans-serif",
                    fontWeight:900,fontSize:13,color:'var(--blue)'}}>
                    {fmt(totQty,3)}
                  </td>
                  <td/>
                  <td style={{padding:'10px 12px',textAlign:'left',fontFamily:"'Cairo',sans-serif",
                    fontWeight:900,fontSize:14,color:'var(--red)'}}>
                    {fmtC(totVal)}
                  </td>
                  <td/>
                </tr>              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══ Issue SlidePanel ══ */}
      <SlidePanel open={open} onClose={()=>setOpen(false)}
        title={editIssueId?'تعديل أمر صرف':'أمر صرف جديد'}
        subtitle="// Multi-Item Stock Issue — المخزن الرئيسي" icon="📤" width={700}>

        {/* Header */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          <F label="التاريخ" required error={hErrs.date}>
            <input className={`form-input${hErrs.date?' error':''}`} type="date"
              value={header.date} onChange={e=>{setH('date',e.target.value);setHErrs(h=>({...h,date:''}));}} />
          </F>
          <F label="رقم الأمر">
            <input className="form-input" value={header.issueNo} readOnly
              style={{fontFamily:'Cairo,sans-serif',direction:'ltr',textAlign:'left',
                background:'var(--surface2)',color:'var(--text3)',cursor:'default'}} />
          </F>
        </div>

        {/* القسم */}
        <F label="القسم" required error={hErrs.departmentId}>
          <div style={{display:'flex',gap:8,alignItems:'center'}}>
            <select className={`form-select${hErrs.departmentId?' error':''}`} style={{flex:1}}
              value={header.departmentId}
              onChange={e=>{setH('departmentId',e.target.value);setHErrs(h=>({...h,departmentId:''}));}}>
              <option value="">-- اختر القسم --</option>
              {(departments||[]).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <button type="button" onClick={()=>{setNewDeptName('');setDeptModal(true);}}
              style={{padding:'8px 14px',borderRadius:8,border:'1px solid rgba(124,58,237,0.35)',
                background:'rgba(124,58,237,0.08)',color:'var(--accent)',
                fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:700,cursor:'pointer',
                whiteSpace:'nowrap',display:'flex',alignItems:'center',gap:5}}>
              ＋ قسم جديد
            </button>
          </div>
        </F>

        {/* الفرع */}
        {/* المخزن والفرع */}
        {branches?.length > 0 && (
          <>
            <F label="المخزن">
              <select className="form-select" value={header.warehouseId}
                onChange={e=>setH('warehouseId',e.target.value)}>
                {(warehouses||[]).map(w=>(
                  <option key={w.id} value={w.id}>
                    {w.type==='main'?'🏭':'🏪'} {w.name}
                  </option>
                ))}
              </select>
            </F>
            <F label="الفرع">
              <select className="form-select" value={header.branchId}
                onChange={e=>setH('branchId',e.target.value)}>
                <option value="">-- اختياري --</option>
                {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </F>
          </>
        )}

        {/* Lines Table */}
        <div style={{marginTop:14}}>
          <div style={{fontSize:12,fontWeight:800,color:'var(--text)',marginBottom:8,
            display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <span>📦 الأصناف ({lines.length})</span>
            <span style={{fontFamily:"'Cairo',sans-serif",color:'var(--red)',fontWeight:900,fontSize:14}}>
              الإجمالي: {fmtC(grandTotal)}
            </span>
          </div>
          {hErrs.lines && (
            <div style={{fontSize:11,color:'var(--red)',marginBottom:6,fontWeight:700}}>⚠ {hErrs.lines}</div>
          )}
          <IssueLinesTable
            deptId={header.departmentId}
            lines={lines}
            items={items}
            onChange={setLines}
            onDelete={idx=>setLines(l=>l.filter((_,i)=>i!==idx))}
            onAddRow={()=>setLines(l=>[...l,emptyLine()])}
            lineErrs={lineErrs}
            getItemStock={getItemStock}
          />
        </div>

        <F label="ملاحظات">
          <input className="form-input" placeholder="ملاحظات على أمر الصرف (اختياري)"
            value={header.notes} onChange={e=>setH('notes',e.target.value)} />
        </F>

        {/* Summary */}
        <div style={{padding:'12px 16px',borderRadius:10,
          background:'rgba(220,38,38,0.05)',border:'1px solid rgba(220,38,38,0.2)',
          display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
          <div>
            <div style={{fontSize:11,color:'var(--text3)',fontWeight:700}}>إجمالي الصرف</div>
            <div style={{fontSize:11,color:'var(--text3)',marginTop:2}}>
              {lines.filter(l=>l.itemId&&parseFloat(l.qty)>0).length} صنف
              {header.departmentId ? ` — 🏢 ${(departments||[]).find(d=>d.id===header.departmentId)?.name}` : ''}
            </div>
          </div>
          <div style={{fontFamily:"'Cairo',sans-serif",fontSize:22,fontWeight:900,color:'var(--red)'}}>
            {fmtC(grandTotal)}
          </div>
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary"
            style={{flex:1,background:'var(--orange)',color:'#fff'}}
            onClick={handleSave}>
            {editIssueId?'💾 حفظ التعديل':'📤 تسجيل أمر الصرف'}
          </button>
          <button className="btn btn-ghost" onClick={()=>setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ Issue Order Viewer ══ */}
      {viewIssue && (
        <IssueOrderModal
          issue={viewIssue}
          onClose={() => setViewIssue(null)}
        />
      )}

      {/* ══ Department Quick Add Modal ══ */}
      {deptModal && (
        <div onClick={e=>e.target===e.currentTarget&&setDeptModal(false)}
          style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:10001,
            display:'flex',alignItems:'center',justifyContent:'center',padding:20,
            backdropFilter:'blur(3px)',direction:'rtl',fontFamily:"'Cairo',sans-serif"}}>
          <div style={{background:'var(--surface)',borderRadius:14,padding:24,
            maxWidth:360,width:'100%',border:'1px solid rgba(124,58,237,0.3)',
            borderTop:'4px solid var(--accent)',boxShadow:'0 20px 60px rgba(0,0,0,0.5)'}}>
            <div style={{fontSize:15,fontWeight:900,color:'var(--text)',marginBottom:16}}>
              ＋ إضافة قسم جديد
            </div>
            <div style={{marginBottom:16}}>
              <div style={{fontSize:11,color:'var(--text3)',fontWeight:700,marginBottom:6}}>
                اسم القسم <span style={{color:'var(--red)'}}>*</span>
              </div>
              <input autoFocus className="form-input"
                placeholder="مثال: المطبخ، المخبز، التجهيز..."
                value={newDeptName}
                onChange={e=>setNewDeptName(e.target.value)}
                onKeyDown={e=>{if(e.key==='Enter')handleAddDept();if(e.key==='Escape')setDeptModal(false);}}
              />
            </div>
            <div style={{display:'flex',gap:10}}>
              <button onClick={()=>setDeptModal(false)}
                style={{flex:1,padding:'10px',borderRadius:8,border:'1px solid var(--border)',
                  background:'var(--surface2)',color:'var(--text2)',
                  fontFamily:"'Cairo',sans-serif",fontSize:13,fontWeight:700,cursor:'pointer'}}>
                إلغاء
              </button>
              <button onClick={handleAddDept} disabled={!newDeptName.trim()}
                style={{flex:2,padding:'10px',borderRadius:8,border:'none',cursor:'pointer',
                  background:newDeptName.trim()?'linear-gradient(135deg,var(--accent),#6d28d9)':'var(--surface2)',
                  color:newDeptName.trim()?'#fff':'var(--text3)',
                  fontFamily:"'Cairo',sans-serif",fontSize:14,fontWeight:800}}>
                ＋ إضافة القسم
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════

export default withErrorBoundary(OutboundTab, 'OutboundTab');