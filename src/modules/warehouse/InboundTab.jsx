/**
 * warehouse/InboundTab.jsx
 * Handles all Goods Received Notes (GRN) — purchase inbound.
 * Protected by WAL (Write-Ahead Log) via commitGRN.
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useModal }       from '../../components/GlobalModal';
import { useToastNotify } from '../../hooks/useToastNotify';
import { fmt, fmtC, genId, safeId } from '../../utils/helpers';
import SlidePanel          from '../../components/SlidePanel';
import QuickAddModal, { QuickAddBtn } from '../../components/QuickAddModal';
import { F, Badge, KpiRow, mkLineKey, emptyLine } from './shared';
import { withErrorBoundary } from '../../components/ErrorBoundary';
import { useErrorHandler } from '../../errors';
import SearchableSelect    from '../../components/SearchableSelect';
import GRNLinesTable       from './GRNLinesTable';
import {
  commitGRN,
} from '../../stores/useAtomicStore';
import {
  useWarehouseStore,
  useCatalogStore,
  useFinanceStore,
} from '../../stores';
import { useShallow } from 'zustand/react/shallow';
import { useStockStore, WAREHOUSE_MAIN_ID } from '../../stores/useStockStore';

// ── Invoice number generator ──────────────────────────────────────
function genInvoiceNo(existing = []) {
  const d     = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  const prefix = `REC-${stamp}-`;
  const used   = (existing || [])
    .map(r => r.invoiceNo || '')
    .filter(n => n.startsWith(prefix))
    .map(n => parseInt(n.replace(prefix, ''), 10))
    .filter(n => !isNaN(n));
  const next = used.length > 0 ? Math.max(...used) + 1 : 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}


function InvoiceViewerModal({ grn, onClose }) {
  if (!grn) return null;

  const fc  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2})+' ج.م';
  const f2  = (n,d=2) => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:d,maximumFractionDigits:d});
  const totalItems = grn.items?.length || 0;
  const grandTotal = grn.total || 0;

  // ── PDF generator ─────────────────────────────────────────────
  const handlePrintPDF = () => {
    const P = {
      navy:'#1e3a5f', blue:'#2563eb', green:'#16a34a',
      red:'#dc2626', amber:'#d97706', slate:'#475569',
      border:'#e2e8f0', stripe:'#f8fafc',
    };

    const itemRows = (grn.items||[]).map((r,i) => `
      <tr style="background:${i%2===1?P.stripe:'#fff'}">
        <td style="padding:9px 12px;font-weight:800;font-size:13px;color:${P.navy}">${r.itemName||'—'}</td>
        <td style="padding:9px 12px;text-align:center;font-size:12px;color:${P.slate}">${r.uom||'—'}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700">${f2(r.qty)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px">${fc(r.unitCost)}</td>
        <td style="padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-size:13px;font-weight:900;color:${P.green}">${fc(r.total)}</td>
      </tr>`).join('');

    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8">
<title>فاتورة استلام — ${grn.invoiceNo}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Cairo',system-ui,sans-serif;direction:rtl;background:#f8fafc;color:#1e293b;font-size:12px}
  .page{background:#fff;max-width:800px;margin:24px auto;padding:36px 40px;
        border-radius:12px;box-shadow:0 2px 16px rgba(0,0,0,.1)}
  /* Header strip */
  .inv-hdr{display:flex;justify-content:space-between;align-items:flex-start;
           margin-bottom:28px;padding-bottom:20px;border-bottom:3px solid ${P.navy}}
  .inv-logo{font-size:10px;font-weight:900;color:${P.navy};letter-spacing:1px;
            font-family:'Cairo',sans-serif;text-transform:uppercase;opacity:.6;margin-bottom:4px}
  .inv-title{font-size:26px;font-weight:900;color:${P.navy}}
  .inv-no{font-size:14px;font-family:'Cairo',sans-serif;color:${P.blue};font-weight:700;margin-top:4px}
  /* Badge */
  .badge{display:inline-block;padding:4px 14px;border-radius:20px;font-size:12px;font-weight:800}
  .badge-cash{background:#f0fdf4;color:${P.green};border:1px solid #86efac}
  .badge-credit{background:#fffbeb;color:${P.amber};border:1px solid #fcd34d}
  /* Info grid */
  .info-grid{display:grid;grid-template-columns:1fr 1fr;gap:0;margin-bottom:24px;
             border:1px solid ${P.border};border-radius:10px;overflow:hidden}
  .info-cell{padding:12px 16px;border-bottom:1px solid ${P.border}}
  .info-cell:nth-child(odd){background:#f8fafc;border-left:1px solid ${P.border}}
  .info-lbl{font-size:10px;font-weight:700;color:${P.slate};margin-bottom:3px;text-transform:uppercase;letter-spacing:.5px}
  .info-val{font-size:14px;font-weight:800;color:${P.navy}}
  /* Table */
  table{width:100%;border-collapse:collapse;margin-bottom:20px}
  thead tr{background:${P.navy}}
  th{padding:10px 12px;text-align:right;color:#fff;font-size:11px;font-weight:800;white-space:nowrap}
  td{border-bottom:1px solid ${P.border}}
  /* Total bar */
  .total-bar{display:flex;justify-content:flex-end;margin-bottom:24px}
  .total-box{background:${P.navy};color:#fff;padding:14px 24px;border-radius:10px;text-align:center;min-width:220px}
  .total-lbl{font-size:11px;opacity:.8;margin-bottom:4px;font-weight:700}
  .total-val{font-size:24px;font-weight:900;font-family:'Cairo',sans-serif}
  /* Footer */
  .footer{display:flex;justify-content:space-between;padding-top:16px;
          border-top:1px solid ${P.border};color:${P.slate};font-size:10px}
  .stamp-area{text-align:center;flex:1}
  .stamp-box{border:1px dashed #cbd5e1;border-radius:8px;padding:20px 30px;
             display:inline-block;font-size:11px;color:${P.slate}}
  /* Print */
  @media print{
    body{background:#fff}.page{box-shadow:none;margin:0;padding:20px 24px;border-radius:0}
    .no-print{display:none}
    @page{margin:8mm 10mm;size:A4 portrait}
  }
</style></head><body>
<div class="page">

  <!-- Header -->
  <div class="inv-hdr">
    <div>
      <div class="inv-logo">O-CASH ERP v5.0</div>
      <div class="inv-title">فاتورة استلام بضاعة</div>
      <div class="inv-no"># ${grn.invoiceNo}</div>
    </div>
    <div style="text-align:left">
      <div style="font-size:32px;margin-bottom:8px">🧾</div>
      <span class="badge ${grn.paymentType==='cash'?'badge-cash':'badge-credit'}">
        ${grn.paymentType==='cash'?'💵 دفع كاش':'📋 دفع آجل'}
      </span>
    </div>
  </div>

  <!-- Info grid -->
  <div class="info-grid">
    <div class="info-cell">
      <div class="info-lbl">المورد</div>
      <div class="info-val">${grn.supplierName||'—'}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">تاريخ الاستلام</div>
      <div class="info-val" style="font-family:'Cairo',sans-serif">${grn.date||'—'}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">رقم الفاتورة</div>
      <div class="info-val" style="font-family:'Cairo',sans-serif;color:${P.blue}">${grn.invoiceNo}</div>
    </div>
    <div class="info-cell">
      <div class="info-lbl">عدد الأصناف</div>
      <div class="info-val">${totalItems} صنف</div>
    </div>
  </div>

  <!-- Items Table -->
  <table>
    <thead>
      <tr>
        <th>الصنف</th>
        <th style="text-align:center">الوحدة</th>
        <th style="text-align:center">الكمية</th>
        <th style="text-align:center">سعر الوحدة</th>
        <th style="text-align:center">الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
      <tr style="background:#f1f5f9;border-top:2px solid ${P.border}">
        <td colspan="4" style="padding:10px 12px;font-size:13px;font-weight:900;color:${P.navy}">
          المجموع الكلي (${totalItems} صنف)
        </td>
        <td style="padding:10px 12px;text-align:center;font-family:'Cairo',sans-serif;
                   font-size:15px;font-weight:900;color:${P.green}">
          ${fc(grandTotal)}
        </td>
      </tr>
    </tbody>
  </table>

  <!-- Total bar -->
  <div class="total-bar">
    <div class="total-box">
      <div class="total-lbl">إجمالي الفاتورة</div>
      <div class="total-val">${fc(grandTotal)}</div>
    </div>
  </div>

  <!-- Stamps -->
  <div class="footer">
    <div class="stamp-area">
      <div class="stamp-box">توقيع المستلم<br><br><br></div>
    </div>
    <div class="stamp-area">
      <div class="stamp-box">توقيع المورد / المندوب<br><br><br></div>
    </div>
    <div class="stamp-area">
      <div class="stamp-box">ختم الشركة<br><br><br></div>
    </div>
  </div>

  <div class="footer" style="margin-top:16px">
    <span>Costify POS</span>
    <span>طُبعت: ${new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'})}</span>
    <span>${grn.invoiceNo}</span>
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
        border:'1px solid var(--border)',borderTop:'4px solid #1e3a5f'}}>

        {/* Modal Header */}
        <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border)',
          display:'flex',justifyContent:'space-between',alignItems:'center',
          background:'var(--surface2)'}}>
          <div>
            <div style={{fontSize:16,fontWeight:900,color:'var(--text)'}}>
              🧾 فاتورة استلام
            </div>
            <div style={{fontSize:12,color:'var(--text3)',marginTop:2,fontFamily:"'Cairo',sans-serif"}}>
              {grn.invoiceNo} &nbsp;|&nbsp; {grn.date}
            </div>
          </div>
          <div style={{display:'flex',gap:8}}>
            <button onClick={handlePrintPDF}
              style={{padding:'8px 18px',borderRadius:8,border:'none',cursor:'pointer',
                background:'linear-gradient(135deg,#1e3a5f,#2563eb)',color:'#fff',
                fontFamily:"'Cairo',sans-serif",fontWeight:800,fontSize:13,
                display:'flex',alignItems:'center',gap:6}}>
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

        {/* Supplier + Date info */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0,
          borderBottom:'1px solid var(--border)'}}>
          {[
            ['المورد',         grn.supplierName||'—',          '🏭'],
            ['تاريخ الاستلام', grn.date||'—',                  '📅'],
            ['رقم الفاتورة',   grn.invoiceNo,                  '🔢'],
            ['طريقة الدفع',    grn.paymentType==='cash'?'💵 كاش':'📋 آجل', '💳'],
          ].map(([lbl,val,icon])=>(
            <div key={lbl} style={{padding:'12px 16px',borderBottom:'1px solid var(--border)',
              borderLeft:'1px solid var(--border)'}}>
              <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>
                {icon} {lbl}
              </div>
              <div style={{fontSize:13,fontWeight:800,color:'var(--text)',fontFamily:"'Cairo',sans-serif"}}>{val}</div>
            </div>
          ))}
        </div>

        {/* Items Table */}
        <div style={{padding:'16px 20px'}}>
          <div style={{fontSize:12,fontWeight:800,color:'var(--text)',marginBottom:10}}>
            📦 الأصناف ({grn.items?.length||0})
          </div>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
            <thead>
              <tr style={{background:'#1e3a5f'}}>
                {['الصنف','الوحدة','الكمية','سعر الوحدة','الإجمالي'].map(h=>(
                  <th key={h} style={{padding:'8px 12px',textAlign:'right',color:'#fff',
                    fontSize:11,fontWeight:800,borderLeft:'1px solid rgba(255,255,255,0.15)'}}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(grn.items||[]).map((r,i)=>(
                <tr key={r.id||i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                  <td style={{padding:'9px 12px',fontWeight:700,color:'var(--text)'}}>{r.itemName||'—'}</td>
                  <td style={{padding:'9px 12px',color:'var(--text3)',textAlign:'center'}}>{r.uom||'—'}</td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:700,textAlign:'center'}}>
                    {(+r.qty||0).toFixed(2)}
                  </td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",textAlign:'center'}}>
                    {(+r.unitCost||0).toFixed(2)} ج.م
                  </td>
                  <td style={{padding:'9px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:900,
                    textAlign:'center',color:'var(--green)'}}>
                    {(+r.total||0).toFixed(2)} ج.م
                  </td>
                </tr>
              ))}
              <tr style={{background:'var(--surface2)',borderTop:'2px solid var(--border)'}}>
                <td colSpan={4} style={{padding:'10px 12px',fontWeight:900,fontSize:13}}>
                  الإجمالي الكلي
                </td>
                <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontWeight:900,
                  fontSize:15,textAlign:'center',color:'var(--green)'}}>
                  {grn.total?.toFixed(2)||'0.00'} ج.م
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Total highlight */}
        <div style={{margin:'0 20px 20px',padding:'14px 20px',borderRadius:10,
          background:'linear-gradient(135deg,#1e3a5f,#2563eb)',color:'#fff',
          display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <span style={{fontSize:14,fontWeight:800,opacity:.9}}>إجمالي الفاتورة</span>
          <span style={{fontSize:22,fontWeight:900,fontFamily:"'Cairo',sans-serif"}}>
            {grn.total?.toFixed(2)||'0.00'} ج.م
          </span>
        </div>

      </div>
    </div>
  );
}


// ══════════════════════════════════════════════════════════════════
// WasteAdjustModal  — تسجيل الهدر والتسوية
// ══════════════════════════════════════════════════════════════════

function InboundTab({ inbound, setInbound, items, setItems, setRecipes, suppliers, setSuppliers, supplierReceipts, setSupplierReceipts, branches, branchVaultBalances, vaultTx, setVaultTx, addLog, currentUser }) {
  const modal  = useModal();
  const { warehouses } = useStockStore(useShallow(s => ({ warehouses: s.warehouses })));
  const notify = useToastNotify();

  // ── Header form ───────────────────────────────────────────────────
  const emptyHeader = () => ({
    date:          new Date().toISOString().slice(0,10),
    invoiceNo:     genInvoiceNo(inbound),
    supplierId:    '',
    paymentType:   'credit',
    vaultBranchId: '',
    warehouseId:   WAREHOUSE_MAIN_ID,  // default to main warehouse
    notes:         '',
  });

  const [open,         setOpen]         = useState(false);
  const [editGrnId,    setEditGrnId]    = useState(null);
  const [viewInvoice,   setViewInvoice]   = useState(null);
  const [header,       setHeader]       = useState(emptyHeader);
  const [lines,        setLines]        = useState([emptyLine()]);
  const [hErrs,        setHErrs]        = useState({});
  const [lineErrs,     setLineErrs]     = useState({});
  const [quickAddSup,  setQuickAddSup]  = useState(false);

  // ── List filters ──────────────────────────────────────────────────
  const [srch,  setSrch]  = useState('');
  const [dateF, setDateF] = useState('');
  const [supF,  setSupF]  = useState('');
  const [typeF, setTypeF] = useState('');

  // ── Linked items for selected supplier ───────────────────────────
  const linkedItems = useMemo(() => {
    if (!header.supplierId) return [];  // no supplier → no items (locked)
    const sup    = suppliers.find(s => s.id === header.supplierId);
    const linked = sup?.linkedItems || [];
    // If supplier has specific items → filter to those items only
    // If supplier has no linked items configured → show all items
    return linked.length > 0 ? items.filter(i => linked.includes(i.id)) : items;
  }, [header.supplierId, suppliers, items]);

  // Whether supplier has specific item restrictions
  const supplierHasLinkedItems = useMemo(() => {
    if (!header.supplierId) return false;
    const sup = suppliers.find(s => s.id === header.supplierId);
    return (sup?.linkedItems || []).length > 0;
  }, [header.supplierId, suppliers]);

  // ── Grand total ───────────────────────────────────────────────────
  const grandTotal = useMemo(() =>
    lines.reduce((s,l)=>{
      const q=parseFloat(l.qty)||0, c=parseFloat(l.unitCost)||0;
      return s+q*c;
    },0), [lines]);

  const setH = (key, val) => {
    setHeader(h => ({ ...h, [key]: val }));
    // Supplier changed → clear any item selections not linked to new supplier
    if (key === 'supplierId') {
      const newSup    = suppliers.find(s => s.id === val);
      const linked    = newSup?.linkedItems || [];
      const hasFilter = linked.length > 0;
      setLines(prev => prev.map(l => ({
        ...l,
        // keep item only if it belongs to new supplier (or supplier has no filter)
        itemId:   (!hasFilter || linked.includes(l.itemId)) ? l.itemId : '',
        unitCost: (!hasFilter || linked.includes(l.itemId)) ? l.unitCost : '',
        uom:      (!hasFilter || linked.includes(l.itemId)) ? l.uom : '',
      })));
    }
  };

  const openAdd = () => {
    setHeader(emptyHeader());
    setLines([emptyLine()]);
    setHErrs({});
    setLineErrs({});
    setEditGrnId(null);
    setOpen(true);
  };

  // Edit GRN — rebuild header + lines from existing inbound records
  const openEditGrn = (grnId) => {
    const grpRecs = inbound.filter(r=>r.grnId===grnId && !r.fromProduction);
    if (!grpRecs.length) return;
    const first = grpRecs[0];
    setHeader({
      date:          first.date,
      invoiceNo:     first.invoiceNo || '',
      supplierId:    first.supplierId,
      paymentType:   first.paymentType || 'credit',
      vaultBranchId: first.vaultBranchId || '',
      notes:         first.notes || '',
    });
    setLines(grpRecs.map(r=>({
      _key:     mkLineKey(),
      itemId:   r.itemId,
      qty:      String(r.qty),
      unitCost: String(r.unitCost),
      uom:      r.uom || '',
    })));
    setHErrs({}); setLineErrs({});
    setEditGrnId(grnId);
    setOpen(true);
  };

  // ── Validate ──────────────────────────────────────────────────────
  const validate = () => {
    const he = {};
    const le = {};
    let valid = true;

    if (!header.date)       { he.date       = 'مطلوب';       valid=false; }
    if (!header.supplierId) { he.supplierId = 'اختر المورد'; valid=false; }

    if (header.paymentType === 'cash') {
      if (!header.vaultBranchId) {
        he.vaultBranchId = 'اختر الخزنة';
        valid = false;
      } else {
        const bal = branchVaultBalances?.[header.vaultBranchId]?.balance ?? 0;
        if (grandTotal > bal) {
          he.vaultBranchId = `رصيد الخزنة غير كافٍ — المتاح: ${fmtC(bal)}`;
          valid = false;
        }
      }
    }

    if (lines.length === 0) { he.lines = 'أضف صنفاً واحداً على الأقل'; valid=false; }

    lines.forEach(l => {
      const e = {};
      if (!l.itemId)                          e.itemId   = 'اختر الصنف';
      if (!l.qty    || parseFloat(l.qty)<=0)  e.qty      = 'كمية مطلوبة';
      if (l.unitCost===''||parseFloat(l.unitCost)<0) e.unitCost = 'سعر مطلوب';
      if (Object.keys(e).length) { le[l._key]=e; valid=false; }
    });

    // Duplicate items
    const seen = new Set();
    lines.forEach(l => {
      if (l.itemId && seen.has(l.itemId)) {
        le[l._key] = { ...(le[l._key]||{}), itemId:'مكرر في الفاتورة' };
        valid = false;
      }
      seen.add(l.itemId);
    });

    setHErrs(he); setLineErrs(le);
    return valid;
  };

  // ── Save GRN ──────────────────────────────────────────────────────
  const handleSave = () => {
    if (!validate()) return;

    const sup    = suppliers.find(s=>s.id===header.supplierId);
    const grnId  = editGrnId || genId(inbound, 'GRN');
    const isCash = header.paymentType === 'cash';
    const today  = header.date;

    // Build one inbound record per line
    const newRecords = lines.map(l => {
      const item   = items.find(i=>i.id===l.itemId);
      const qty    = parseFloat(l.qty);
      const cost   = parseFloat(l.unitCost);
      return {
        id:              genId(inbound, 'IN') + '-' + l._key.slice(-4),
        grnId,
        transactionType: 'PURCHASE',       // ← unified type for stock report
        warehouseId:     header.warehouseId || WAREHOUSE_MAIN_ID,
        date:         today,
        invoiceNo:    header.invoiceNo,
        supplierId:   header.supplierId,
        supplierName: sup?.name || '',
        itemId:       l.itemId,
        itemName:     item?.name || '',
        uom:          item?.uom  || '',
        qty,
        unitCost:     cost,
        total:        qty * cost,
        paymentType:  header.paymentType,
        vaultBranchId:header.vaultBranchId,
        notes:        header.notes,
      };
    });

    // Update item costs (weighted average approach: use latest cost)
    const updatedItems = [...items];
    lines.forEach(l => {
      const newCost = parseFloat(l.unitCost);
      const idx     = updatedItems.findIndex(i=>i.id===l.itemId);
      if (idx>=0 && newCost>0 && newCost !== updatedItems[idx].cost) {
        updatedItems[idx] = { ...updatedItems[idx], cost: newCost };
      }
    });
    // ── Build recipe updater (pure function, no side effects) ──────
    const recipesUpdater = prev => prev.map(recipe => {
      const affectedLines = lines.filter(
        l => recipe.ingredients?.some(ing => ing.itemId === l.itemId)
      );
      if (!affectedLines.length) return recipe;
      return {
        ...recipe,
        ingredients: recipe.ingredients.map(ing => {
          const line = lines.find(l => l.itemId === ing.itemId);
          return line ? { ...ing, cost: parseFloat(line.unitCost) } : ing;
        }),
      };
    });

    // ── Build supplier receipt ────────────────────────────────────
    const srEntry = editGrnId ? null : {
      id:          `SR-${grnId}`,
      supplierId:  header.supplierId,
      date:        today,
      invoiceNo:   header.invoiceNo,
      amount:      grandTotal,
      paymentType: header.paymentType,
      paidStatus:  isCash ? 'paid' : 'unpaid',
      notes:       header.notes || (isCash
        ? `شراء كاش — ${newRecords.length} صنف`
        : `شراء أجل — ${newRecords.length} صنف`),
      source: 'inbound',
      grnId,
    };

    // ── Build vault tx (cash only) ────────────────────────────────
    const vaultEntry = (!editGrnId && isCash && header.vaultBranchId) ? {
      branchId: header.vaultBranchId,
      tx: {
        id:          `VTX-${grnId}`,
        dir:         'out',
        amount:      grandTotal,
        date:        today,
        category:    'استلام بضاعة',
        description: `استلام بضاعة — ${sup?.name || ''} — ${header.invoiceNo || ''} — ${newRecords.length} صنف`,
        notes:       `دفع كاش — ${header.invoiceNo} — ${sup?.name} — ${newRecords.length} صنف`,
        ref:         grnId,
        refType:     'grn',
        method:      'cash',
      },
    } : null;

    // ── ATOMIC COMMIT — all-or-nothing ────────────────────────────
    // Validation runs inside commitGRN (Zod schema + business rules).
    // Any validation error throws with err.validationError attached.
    try {
      commitGRN({
        grnId,
        editGrnId,
        newRecords,
        updatedItems,
        recipesUpdater,
        srEntry,
        vaultEntry,
      });
    } catch (err) {
      // useErrorHandler normalizes + routes the error automatically
      handleError(err, {
        context: 'InboundTab.commitGRN',
        setFieldErrors: (fields) => {
          // Map newRecords.N.field → lineErrs
          const lineErrs = {};
          Object.entries(fields).forEach(([key, msg]) => {
            const m = key.match(/^newRecords\.?(\d+)/);
            if (m) lineErrs[m[1]] = msg;
          });
          if (Object.keys(lineErrs).length > 0) setLineErrs(lineErrs);
        },
      });
      return;
    }

    addLog?.({
      userName:    currentUser,
      action:      editGrnId ? 'update' : 'create',
      module:      'warehouse',
      recordId:    grnId,
      description: editGrnId
        ? `تعديل GRN: ${header.invoiceNo} — ${newRecords.length} صنف — ${fmtC(grandTotal)}`
        : `وارد جديد GRN: ${header.invoiceNo} — ${sup?.name} — ${newRecords.length} صنف — ${fmtC(grandTotal)}`,
    });

    setOpen(false);
    notify.saved('فاتورة الاستلام', editGrnId?'تحديث':'تسجيل');
  };

  // ── Delete whole GRN ──────────────────────────────────────────────
  const handleDeleteGrn = (grnId, label) => {
    modal.confirmDelete({ title:'حذف فاتورة الاستلام', message:`حذف "${label}"؟ سيتم حذف جميع أصنافها.`,
      onConfirm: () => {
        setInbound(prev=>prev.filter(r=>r.grnId!==grnId));
        addLog?.({ userName:currentUser, action:'delete', module:'warehouse', recordId:grnId,
          description:`حذف GRN: ${grnId}` });
      },
    });
  };

  // ── Type helper ───────────────────────────────────────────────────
  const getRowType = r =>
    r.fromProduction||r.type==='manufacturing_receipt'||r.type==='manufacturing_output'||r.batchId
      ? 'production':'purchase';

  // ── Group purchase inbound by GRN for display ─────────────────────
  const grnGroups = useMemo(() => {
    const purchases = inbound.filter(r => !r.fromProduction && !r.batchId &&
      r.type !== 'manufacturing_receipt' && r.type !== 'manufacturing_output');

    const grouped = {};
    purchases.forEach(r => {
      const key = r.grnId || r.id;
      if (!grouped[key]) {
        grouped[key] = {
          grnId:        key,
          invoiceNo:    r.invoiceNo || key,
          date:         r.date,
          supplierId:   r.supplierId,
          supplierName: r.supplierName || '',
          paymentType:  r.paymentType,
          items:        [],
          total:        0,
        };
      }
      grouped[key].items.push(r);
      grouped[key].total += r.total || 0;
    });
    return Object.values(grouped).sort((a,b)=>b.date.localeCompare(a.date));
  }, [inbound]);

  // ── Production rows (shown flat) ──────────────────────────────────
  const prodRows = useMemo(() =>
    inbound.filter(r=>getRowType(r)==='production'),
  [inbound]);

  // ── Filtered display ──────────────────────────────────────────────
  const filteredGrns = useMemo(() => {
    if (typeF === 'production') return [];
    return grnGroups.filter(g => {
      const ms = !srch || g.invoiceNo?.includes(srch) || g.supplierName?.includes(srch) ||
        g.items.some(r=>r.itemName?.includes(srch));
      const md = !dateF || g.date===dateF;
      const mp = !supF  || g.supplierId===supF;
      return ms && md && mp;
    });
  }, [grnGroups, srch, dateF, supF, typeF]);

  const filteredProd = useMemo(() => {
    if (typeF === 'purchase') return [];
    return prodRows.filter(r => {
      const ms = !srch || r.itemName?.includes(srch) || r.batchId?.includes(srch||'');
      const md = !dateF || r.date===dateF;
      return ms && md;
    });
  }, [prodRows, srch, dateF, typeF]);

  const totGrn  = filteredGrns.reduce((s,g)=>s+g.total,0);
  const totProd = filteredProd.reduce((s,r)=>s+(r.total||0),0);
  const totVal  = totGrn + totProd;
  const totQty  = [...filteredGrns.flatMap(g=>g.items), ...filteredProd].reduce((s,r)=>s+(r.qty||0),0);

  // ── Vault balance card ────────────────────────────────────────────
  const VaultCard = () => {
    if (header.paymentType !== 'cash' || !header.vaultBranchId) return null;
    const bal   = branchVaultBalances?.[header.vaultBranchId]?.balance ?? 0;
    const after = bal - grandTotal;
    const ok    = grandTotal===0||after>=0;
    return (
      <div style={{ marginTop:10, padding:'12px 14px', borderRadius:10,
        background:ok?'rgba(22,163,74,0.07)':'rgba(220,38,38,0.07)',
        border:`1.5px solid ${ok?'rgba(22,163,74,0.3)':'rgba(220,38,38,0.4)'}` }}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, textAlign:'center' }}>
          {[
            ['الرصيد المتاح', bal, bal>=0?'var(--green)':'var(--red)'],
            ['إجمالي الفاتورة', grandTotal>0?-grandTotal:null,'var(--orange)'],
            ['الرصيد بعد الدفع', grandTotal>0?after:null, after>=0?'var(--green)':'var(--red)'],
          ].map(([lbl,val,clr])=>(
            <div key={lbl} style={{ background:'var(--surface)', borderRadius:8,
              padding:'8px 4px', border:'1px solid var(--border)' }}>
              <div style={{ fontSize:9, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{lbl}</div>
              <div style={{ fontSize:13, fontWeight:900, fontFamily:"'Cairo',sans-serif", color:clr }}>
                {val!==null?fmtC(Math.abs(val)):'—'}
              </div>
            </div>
          ))}
        </div>
        {!ok && grandTotal>0 && (
          <div style={{ marginTop:8, fontSize:12, fontWeight:800, color:'var(--red)',
            display:'flex', alignItems:'center', gap:6 }}>
            🚫 رصيد الخزنة غير كافٍ
          </div>
        )}
      </div>
    );
  };

  // ══════════════════════════════════════════════════════════════════
  return (
    <div>
      <KpiRow kpis={[
        { icon:'📥', label:'فواتير الشراء',     value:filteredGrns.length, color:'blue'  },
        { icon:'📦', label:'إجمالي الأصناف',    value:filteredGrns.reduce((s,g)=>s+g.items.length,0)+filteredProd.length, color:'green' },
        { icon:'💰', label:'قيمة الوارد (ج.م)', value:fmtC(totVal), color:'orange' },
      ]} />

      <div className="card">
        {/* Toolbar */}
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالفاتورة / المورد / الصنف..."
                value={srch} onChange={e=>setSrch(e.target.value)} />
            </div>
            <div className="list-search" style={{maxWidth:180}}><span className="list-search-icon">📅</span>
              <input className="form-input" type="date" value={dateF} onChange={e=>setDateF(e.target.value)} />
            </div>
            <select className="form-select" style={{minWidth:160}} value={supF} onChange={e=>setSupF(e.target.value)}>
              <option value="">كل الموردين</option>
              {suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="form-select" style={{minWidth:130}} value={typeF} onChange={e=>setTypeF(e.target.value)}>
              <option value="">كل الأنواع</option>
              <option value="purchase">🛒 شراء</option>
              <option value="production">🏭 تصنيع</option>
            </select>
            {(srch||dateF||supF||typeF)&&<button className="btn btn-ghost btn-sm"
              onClick={()=>{setSrch('');setDateF('');setSupF('');setTypeF('');}}>✕ مسح</button>}
          </div>
          <div className="list-toolbar-left">
            <span style={{color:'var(--green)',fontWeight:800,fontSize:13}}>{fmtC(totVal)}</span>
            <button className="btn-add" onClick={openAdd}>+ استلام جديد (GRN)</button>
          </div>
        </div>

        {/* List Table */}
        <div className="table-wrap">
          <table style={{minWidth:950}}>
            <thead>
              <tr style={{background:'var(--surface2)',borderBottom:'2px solid var(--border)'}}>
                {[
                  {l:'نوع الحركة',w:110},{l:'التاريخ',w:95},{l:'رقم الفاتورة',w:120},
                  {l:'المورد / المرجع',w:'auto'},{l:'الأصناف',w:70,c:'center'},
                  {l:'إجمالي الفاتورة',w:130,c:'left'},{l:'الدفع',w:80},{l:'',w:100},
                ].map((h,i)=>(
                  <th key={i} style={{padding:'9px 12px',fontSize:11,fontWeight:800,
                    color:'var(--text2)',width:h.w,textAlign:h.c||'right'}}>{h.l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredGrns.length===0 && filteredProd.length===0 && (
                <tr><td colSpan={8}>
                  <div className="empty-state">
                    <div className="empty-state-icon">📥</div>
                    <div className="empty-state-title">لا توجد فواتير استلام</div>
                    <div className="empty-state-sub">اضغط "+ استلام جديد (GRN)" للبدء</div>
                  </div>
                </td></tr>
              )}

              {/* Purchase GRNs */}
              {filteredGrns.map((g,i)=>(
                <tr key={g.grnId} style={{borderBottom:'1px solid var(--border)',
                  borderRight:'3px solid rgba(37,99,235,0.35)',
                  background:i%2===0?'rgba(37,99,235,0.04)':'rgba(37,99,235,0.02)'}}>
                  <td style={{padding:'10px 12px'}}>
                    <span style={{display:'inline-flex',alignItems:'center',gap:5,
                      padding:'3px 9px',borderRadius:7,fontSize:11,fontWeight:800,
                      background:'rgba(37,99,235,0.1)',color:'var(--blue)',
                      border:'1px solid rgba(37,99,235,0.2)'}}>
                      🛒 شراء
                    </span>
                  </td>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:12,
                    color:'var(--text3)',whiteSpace:'nowrap'}}>{g.date}</td>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:12,
                    color:'var(--accent)',fontWeight:700}}>{g.invoiceNo}</td>
                  <td style={{padding:'10px 12px',fontWeight:700,fontSize:13}}>{g.supplierName}</td>
                  <td style={{padding:'10px 12px',textAlign:'center'}}>
                    <span style={{background:'rgba(37,99,235,0.1)',color:'var(--blue)',
                      padding:'2px 8px',borderRadius:5,fontSize:11,fontWeight:800}}>
                      {g.items.length} صنف
                    </span>
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'left',
                    fontFamily:"'Cairo',sans-serif",fontWeight:800,fontSize:13,color:'var(--green)'}}>
                    {fmtC(g.total)}
                  </td>
                  <td style={{padding:'10px 12px',fontSize:11}}>
                    <span style={{
                      background:g.paymentType==='cash'?'rgba(22,163,74,0.1)':'rgba(245,158,11,0.1)',
                      color:g.paymentType==='cash'?'var(--green)':'var(--orange)',
                      padding:'2px 8px',borderRadius:5,fontSize:10,fontWeight:800}}>
                      {g.paymentType==='cash'?'💵 كاش':'📋 أجل'}
                    </span>
                  </td>
                  <td style={{padding:'10px 12px'}}>
                    <div className="row-actions">
                      <button className="btn btn-sm" style={{color:'var(--accent)',fontWeight:800}}
                        onClick={()=>setViewInvoice(g)}>📄 عرض</button>
                      <button className="btn btn-sm" style={{color:'var(--blue)'}}
                        onClick={()=>openEditGrn(g.grnId)}>تعديل</button>
                      <button className="btn btn-danger btn-sm"
                        onClick={()=>handleDeleteGrn(g.grnId,g.invoiceNo)}>حذف</button>
                    </div>
                  </td>
                </tr>
              ))}

              {/* Production rows */}
              {filteredProd.map((r,i)=>(
                <tr key={r.id} style={{borderBottom:'1px solid var(--border)',
                  borderRight:'3px solid rgba(22,163,74,0.35)',
                  background:i%2===0?'rgba(22,163,74,0.05)':'rgba(22,163,74,0.02)'}}>
                  <td style={{padding:'10px 12px'}}>
                    <span style={{display:'inline-flex',alignItems:'center',gap:5,
                      padding:'3px 9px',borderRadius:7,fontSize:11,fontWeight:800,
                      background:'rgba(22,163,74,0.12)',color:'var(--green)',
                      border:'1px solid rgba(22,163,74,0.25)'}}>
                      🏭 تصنيع
                    </span>
                  </td>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:12,color:'var(--text3)'}}>{r.date}</td>
                  <td style={{padding:'10px 12px',fontFamily:"'Cairo',sans-serif",fontSize:11,color:'var(--text3)'}}>{r.batchId||r.ref||'—'}</td>
                  <td style={{padding:'10px 12px',fontWeight:700}}>{r.itemName}</td>
                  <td style={{padding:'10px 12px',textAlign:'center',fontFamily:"'Cairo',sans-serif",fontWeight:700}}>
                    {fmt(r.qty,3)} {r.uom}
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'left',fontFamily:"'Cairo',sans-serif",color:'var(--green)',fontWeight:700}}>
                    {r.total>0?fmtC(r.total):'—'}
                  </td>
                  <td colSpan={2} style={{padding:'10px 12px'}}>
                    <span style={{fontSize:10,color:'var(--text3)',fontStyle:'italic'}}>مقفول — من دفعة تصنيع</span>
                  </td>
                </tr>
              ))}

              {/* Totals */}
              {(filteredGrns.length+filteredProd.length)>0 && (
                <tr style={{background:'var(--surface2)',borderTop:'2px solid var(--border)'}}>
                  <td colSpan={4} style={{padding:'10px 12px',fontSize:12,fontWeight:800,color:'var(--text2)'}}>
                    الإجمالي ({filteredGrns.length} فاتورة / {filteredProd.length} تصنيع)
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'center',fontFamily:"'Cairo',sans-serif",
                    fontWeight:900,fontSize:13,color:'var(--blue)'}}>
                    {fmt(totQty,3)}
                  </td>
                  <td style={{padding:'10px 12px',textAlign:'left',fontFamily:"'Cairo',sans-serif",
                    fontWeight:900,fontSize:14,color:'var(--green)'}}>
                    {fmtC(totVal)}
                  </td>
                  <td colSpan={2}/>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ══ GRN Slide Panel ══ */}
      <SlidePanel open={open} onClose={()=>setOpen(false)}
        title={editGrnId?'تعديل فاتورة استلام':'فاتورة استلام جديدة (GRN)'}
        subtitle="// Multi-Item Goods Receipt Note" icon="📥" width={720}>

        {/* Header */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          <F label="التاريخ" required error={hErrs.date}>
            <input className={`form-input${hErrs.date?' error':''}`} type="date"
              value={header.date} onChange={e=>{setH('date',e.target.value);setHErrs(h=>({...h,date:''}));}} />
          </F>
          <F label="رقم الفاتورة">
            <input className="form-input" value={header.invoiceNo} readOnly
              style={{fontFamily:'Cairo,sans-serif',direction:'ltr',textAlign:'left',
                background:'var(--surface2)',color:'var(--text3)',cursor:'default'}} />
            <div style={{fontSize:10,color:'var(--text3)',marginTop:3}}>🔒 يُولَّد تلقائياً</div>
          </F>
        </div>

        <F label="المخزن" required error={hErrs.warehouseId}>
          <SearchableSelect
            value={header.warehouseId}
            onChange={id => { setH('warehouseId', id); setHErrs(h=>({...h,warehouseId:''})); }}
            options={(warehouses||[]).map(w => ({
              value: w.id,
              label: w.name,
              icon:  w.type === 'main' ? '🏭' : '🏪',
            }))}
            placeholder="اختر المخزن..."
            error={hErrs.warehouseId}
          />
        </F>

        <F label="المورد" required error={hErrs.supplierId}>
          <div style={{display:'flex',gap:6,alignItems:'center'}}>
            <SearchableSelect
              value={header.supplierId}
              onChange={id => { setH('supplierId', id); setHErrs(h=>({...h,supplierId:''})); }}
              options={suppliers.map(s => ({
                value: s.id,
                label: s.name,
                sub:   s.phone || s.contact || '',
                icon:  '🏭',
              }))}
              placeholder="🔍 ابحث أو اختر المورد..."
              error={hErrs.supplierId}
              clearable
              style={{ flex:1 }}
            />
            <QuickAddBtn onClick={()=>setQuickAddSup(true)} label="مورد" />
          </div>

          {/* ── linked items hint ─────────────────────────────── */}
          {header.supplierId && (() => {
            const sup    = suppliers.find(s=>s.id===header.supplierId);
            const lCount = sup?.linkedItems?.length || 0;
            const allCnt = items.length;
            return (
              <div style={{ marginTop:5, display:'flex', alignItems:'center', gap:6,
                fontSize:11, color:'var(--text3)' }}>
                <span style={{ fontSize:13 }}>📦</span>
                {lCount > 0 ? (
                  <span>
                    الأصناف المتاحة من هذا المورد:{' '}
                    <strong style={{ color:'var(--accent)' }}>{lCount} صنف</strong>
                    {' '}(من إجمالي {allCnt})
                  </span>
                ) : (
                  <span>
                    لا توجد أصناف محددة لهذا المورد —{' '}
                    <strong style={{ color:'var(--text2)' }}>كل {allCnt} صنف متاح</strong>
                  </span>
                )}
              </div>
            );
          })()}

          {!header.supplierId && (
            <div style={{ marginTop:5, display:'flex', alignItems:'center', gap:6,
              padding:'7px 10px', borderRadius:7, fontSize:11,
              background:'rgba(245,158,11,0.07)',
              border:'1px solid rgba(245,158,11,0.2)',
              color:'var(--amber, #d97706)' }}>
              <span style={{ fontSize:14 }}>⚠️</span>
              <span style={{ fontWeight:700 }}>
                اختر المورد أولاً — حقول الأصناف ستُفعَّل بعد الاختيار
              </span>
            </div>
          )}

          {header.supplierId && (() => {
            const supRecs  = supplierReceipts.filter(r=>r.supplierId===header.supplierId);
            const totalDue = supRecs.reduce((s,r)=>s+(r.paidStatus==='unpaid'?r.amount:0),0);
            return (
              <div style={{marginTop:6,fontSize:11,color:totalDue>0?'var(--red)':'var(--green)',
                fontWeight:700,display:'flex',alignItems:'center',gap:6}}>
                {totalDue>0?`⚠️ مديونية حالية: ${fmtC(totalDue)}`:'✅ لا توجد مديونية'}
              </div>
            );
          })()}
        </F>

        {/* طريقة الدفع */}
        <F label="طريقة الدفع" required>
          <div style={{display:'flex',gap:8}}>
            {[['credit','📋 أجل','orange'],['cash','💵 كاش','green']].map(([val,label,color])=>{
              const active = header.paymentType===val;
              return (
                <button key={val} type="button" onClick={()=>setH('paymentType',val)}
                  style={{flex:1,padding:'10px 0',borderRadius:9,cursor:'pointer',
                    border:`2px solid ${active?`var(--${color})`:'var(--border2)'}`,
                    background:active?`rgba(${color==='green'?'22,163,74':'245,158,11'},0.1)`:'var(--surface2)',
                    color:active?`var(--${color})`:'var(--text3)',
                    fontFamily:'Cairo,sans-serif',fontWeight:800,fontSize:14,transition:'all 0.15s'}}>
                  {label}
                </button>
              );
            })}
          </div>
        </F>

        {/* اختيار الخزنة */}
        {header.paymentType==='cash' && (
          <F label="الخزنة التي ستُدفع منها" required error={hErrs.vaultBranchId}>
            <select className={`form-select${hErrs.vaultBranchId?' error':''}`}
              value={header.vaultBranchId}
              onChange={e=>{setH('vaultBranchId',e.target.value);setHErrs(h=>({...h,vaultBranchId:''}));}}>
              <option value="">-- اختر الخزنة --</option>
              {(branches||[]).map(b=>{
                const bal = branchVaultBalances?.[b.id]?.balance??0;
                return <option key={b.id} value={b.id}>{b.name} — {fmtC(bal)}</option>;
              })}
            </select>
            <VaultCard />
          </F>
        )}

        {/* Lines Table */}
        <div style={{marginTop:12}}>
          <div style={{fontSize:12,fontWeight:800,color:'var(--text)',marginBottom:8,
            display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <span>📦 الأصناف ({lines.length})</span>
            <span style={{fontSize:12,fontFamily:"'Cairo',sans-serif",color:'var(--green)',fontWeight:900}}>
              الإجمالي: {fmtC(grandTotal)}
            </span>
          </div>
          {hErrs.lines && (
            <div style={{fontSize:11,color:'var(--red)',marginBottom:6,fontWeight:700}}>⚠ {hErrs.lines}</div>
          )}
          <GRNLinesTable
            supplierId={header.supplierId}
            lines={lines}
            items={items}
            linkedItems={linkedItems}
            onChange={setLines}
            onDelete={idx=>setLines(l=>l.filter((_,i)=>i!==idx))}
            onAddRow={()=>setLines(l=>[...l,emptyLine()])}
            lineErrs={lineErrs}
          />
        </div>

        <F label="ملاحظات">
          <input className="form-input" placeholder="ملاحظات على الفاتورة (اختياري)"
            value={header.notes} onChange={e=>setH('notes',e.target.value)} />
        </F>

        {/* Grand total summary */}
        <div style={{padding:'12px 16px',borderRadius:10,
          background:'rgba(22,163,74,0.06)',border:'1px solid rgba(22,163,74,0.25)',
          display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
          <div>
            <div style={{fontSize:11,color:'var(--text3)',fontWeight:700}}>إجمالي الفاتورة</div>
            <div style={{fontSize:11,color:'var(--text3)',marginTop:2}}>
              {lines.filter(l=>l.itemId&&parseFloat(l.qty)>0).length} صنف
              {header.paymentType==='cash'?' — 💵 كاش':' — 📋 أجل'}
            </div>
          </div>
          <div style={{fontFamily:"'Cairo',sans-serif",fontSize:22,fontWeight:900,color:'var(--green)'}}>
            {fmtC(grandTotal)}
          </div>
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary"
            style={{flex:1,
              background:header.paymentType==='cash'?'var(--green)':'var(--orange)',
              color:'#fff'}}
            onClick={handleSave}>
            {editGrnId?'💾 حفظ التعديل':header.paymentType==='cash'?'💵 تسجيل — كاش':'📋 تسجيل — أجل'}
          </button>
          <button className="btn btn-ghost" onClick={()=>setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* Quick Add Supplier */}
      <QuickAddModal
        open={quickAddSup} onClose={()=>setQuickAddSup(false)}
        title="إضافة مورد جديد" icon="🏭"
        hint="سيتم اختيار المورد الجديد تلقائياً"
        fields={[
          {key:'name',    label:'اسم المورد',  required:true,autoFocus:true,placeholder:'مثال: شركة الأمل'},
          {key:'contact', label:'اسم المسؤول', placeholder:'اختياري'},
          {key:'phone',   label:'رقم الهاتف',  placeholder:'01X...'},
        ]}
        onSave={({name,contact,phone})=>{
          const n=name.trim(); if(!n) return false;
          const newSup={id:genId(suppliers,'SUP'),name:n,contact:contact||'',phone:phone||'',
            category:'متنوع',email:'',address:'',linkedItems:[]};
          setSuppliers(prev=>[...prev,newSup]);
          setHeader(h=>({...h,supplierId:newSup.id}));
          setHErrs(v=>({...v,supplierId:''}));
        }}
      />

      {/* ══ Invoice Viewer Modal ══ */}
      {viewInvoice && (
        <InvoiceViewerModal
          grn={viewInvoice}
          onClose={() => setViewInvoice(null)}
        />
      )}
    </div>
  );
}


// ══════════════════════════════════════════════════════════════════
// InvoiceViewerModal — عرض فاتورة الاستلام + طباعة PDF
// ══════════════════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════════════════
// IssueOrderModal — عرض أمر الصرف + طباعة PDF
// ══════════════════════════════════════════════════════════════════

export default withErrorBoundary(InboundTab, 'InboundTab');