import { useState, useMemo, useCallback, useRef } from 'react';
import { useModal } from '../components/GlobalModal';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmtC, safeId } from '../utils/helpers';
import SlidePanel from '../components/SlidePanel';

// ── ألوان الرسوم البيانية ─────────────────────────────────────
const COLORS  = ['#f5a623','#2563eb','#10b981','#f43f5e','#a78bfa','#fb923c','#06b6d4','#84cc16'];
const SALE_TYPES = ['صالة','دليفري','تيك أواي'];

// ── Menu Engineering classification ──────────────────────────
const ME_CLASS = {
  STAR:      { label:'⭐ Star',      ar:'نجم',         color:'#10b981', bg:'rgba(16,185,129,0.1)',  tip:'ركّز عليه في التسويق والعروض — أعلى مبيعاً وأعلى ربحاً' },
  PUZZLE:    { label:'🧩 Puzzle',   ar:'لغز',         color:'#2563eb', bg:'rgba(37,99,235,0.1)',   tip:'ربح عالٍ لكن مبيعاته أقل من المتوسط — حسّن العرض أو السعر' },
  PLOWHORSE: { label:'🐴 Plowhorse',ar:'عامل صبور',   color:'#f5a623', bg:'rgba(245,166,35,0.1)',  tip:'مبيعاته عالية لكن ربحه ضعيف — راجع التسعير أو خفّض التكلفة' },
  DOG:       { label:'🐕 Dog',      ar:'كلب',         color:'#f43f5e', bg:'rgba(244,63,94,0.1)',   tip:'مبيعاته ضعيفة وربحه منخفض — فكر في الإلغاء أو التطوير' },
};

function classifyME(qty, profit, avgQty, avgProfit) {
  const highQty = qty >= avgQty;
  const highPrf = profit >= avgProfit;
  if (highQty && highPrf)  return 'STAR';
  if (!highQty && highPrf) return 'PUZZLE';
  if (highQty && !highPrf) return 'PLOWHORSE';
  return 'DOG';
}

// ── مساعدات ─────────────────────────────────────────────────
const fmt2 = n => (n||0).toLocaleString('ar-EG',{minimumFractionDigits:0,maximumFractionDigits:0});
const pct  = (a,b) => b>0 ? ((a/b)*100).toFixed(1)+'%' : '0%';
const today = () => new Date().toISOString().slice(0,10);
const firstDay = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

// ── Mini Bar Chart (SVG) ──────────────────────────────────────
function BarChart({ data, color='var(--accent)', height=120, labelKey='label', valueKey='value' }) {
  if (!data?.length) return <div style={{textAlign:'center',padding:20,color:'var(--text3)',fontSize:12}}>لا توجد بيانات</div>;
  const max = Math.max(...data.map(d=>d[valueKey]), 1);
  const w   = Math.max(28, Math.min(56, Math.floor(560/data.length) - 6));
  return (
    <div style={{overflowX:'auto'}}>
      <svg width={Math.max(560, data.length*(w+8)+40)} height={height+50} style={{display:'block',margin:'0 auto'}}>
        {data.map((d,i) => {
          const barH = Math.max(4, ((d[valueKey]/max)*(height-16)));
          const x    = i*(w+8)+20;
          const y    = height-barH;
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={barH} rx={4}
                fill={Array.isArray(color)?color[i%color.length]:color} opacity={0.85}/>
              <text x={x+w/2} y={y-4} textAnchor="middle"
                fontSize={10} fill="var(--text2)" fontFamily="Cairo,sans-serif">
                {d[valueKey]>999?Math.round(d[valueKey]/1000)+'k':fmt2(d[valueKey])}
              </text>
              <text x={x+w/2} y={height+18} textAnchor="middle"
                fontSize={9} fill="var(--text3)" fontFamily="Cairo,sans-serif">
                {String(d[labelKey]).slice(0,6)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── Pie Chart (SVG) ──────────────────────────────────────────
function PieChart({ data, size=160 }) {
  if (!data?.length) return null;
  const total = data.reduce((s,d)=>s+d.value,0);
  if (!total) return <div style={{textAlign:'center',color:'var(--text3)',fontSize:12,padding:20}}>لا توجد بيانات</div>;
  let angle = -Math.PI/2;
  const cx=size/2, cy=size/2, r=size/2-8;
  const slices = data.map((d,i) => {
    const sa    = angle;
    const sweep = (d.value/total)*2*Math.PI;
    angle += sweep;
    const ea = angle;
    const x1 = cx+r*Math.cos(sa), y1 = cy+r*Math.sin(sa);
    const x2 = cx+r*Math.cos(ea), y2 = cy+r*Math.sin(ea);
    const lg = sweep > Math.PI ? 1 : 0;
    return { ...d, path:`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${lg} 1 ${x2} ${y2} Z`,
      color: COLORS[i%COLORS.length], pct: pct(d.value, total) };
  });
  return (
    <div style={{display:'flex',alignItems:'center',gap:16,flexWrap:'wrap',justifyContent:'center'}}>
      <svg width={size} height={size}>
        {slices.map((s,i)=><path key={i} d={s.path} fill={s.color} stroke="var(--surface)" strokeWidth={2}/>)}
      </svg>
      <div style={{display:'flex',flexDirection:'column',gap:6}}>
        {slices.map((s,i)=>(
          <div key={i} style={{display:'flex',alignItems:'center',gap:7,fontSize:12}}>
            <span style={{width:10,height:10,borderRadius:2,background:s.color,flexShrink:0,display:'inline-block'}}/>
            <span style={{color:'var(--text2)',fontWeight:700}}>{s.label}</span>
            <span style={{fontFamily:'Cairo,sans-serif',color:'var(--text3)',fontSize:11}}>{s.pct}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── KPI Card ─────────────────────────────────────────────────
function KpiCard({ icon, label, value, sub, color='var(--accent)', trend }) {
  return (
    <div className="kpi-card" style={{borderTop:`3px solid ${color}`,padding:'14px 16px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
        <div style={{fontSize:22}}>{icon}</div>
        {trend!==undefined && (
          <span style={{fontSize:10,fontWeight:800,color:trend>=0?'var(--green)':'var(--red)',
            background:trend>=0?'rgba(16,185,129,0.1)':'rgba(244,63,94,0.1)',
            padding:'2px 7px',borderRadius:8}}>
            {trend>=0?'↑':'↓'} {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
      <div style={{fontSize:11,color:'var(--text3)',fontWeight:700,marginBottom:4}}>{label}</div>
      <div style={{fontSize:20,fontWeight:900,color,fontFamily:'Cairo,sans-serif',lineHeight:1}}>{value}</div>
      {sub && <div style={{fontSize:10,color:'var(--text3)',marginTop:4}}>{sub}</div>}
    </div>
  );
}

// ── Menu Engineering Matrix (SVG scatter plot) ───────────────
function MEMatrix({ items }) {
  if (!items?.length) return (
    <div style={{textAlign:'center',padding:40,color:'var(--text3)',fontSize:12}}>
      لا توجد بيانات كافية لعرض المصفوفة
    </div>
  );
  const W = 460, H = 300, PAD = 44;
  const maxQ = Math.max(...items.map(d=>d.qty), 1);
  const maxP = Math.max(...items.map(d=>Math.abs(d.profit)), 1);
  const avgQ = items.reduce((s,d)=>s+d.qty,0)/items.length;
  const avgP = items.reduce((s,d)=>s+d.profit,0)/items.length;
  const cx = x => PAD + (x/maxQ)*(W-PAD*2);
  const cy = y => (H-PAD) - (Math.max(0,y)/maxP)*(H-PAD*2);
  const avgX = cx(avgQ), avgY = cy(avgP);
  return (
    <div style={{overflowX:'auto',padding:'8px 0'}}>
      <svg width={W} height={H} style={{display:'block',margin:'0 auto',fontFamily:'Cairo,sans-serif'}}>
        {/* Quadrant background */}
        <rect x={avgX} y={PAD}     width={W-PAD-avgX} height={avgY-PAD}     fill="rgba(16,185,129,0.06)" rx={4}/>
        <rect x={PAD}  y={PAD}     width={avgX-PAD}   height={avgY-PAD}     fill="rgba(37,99,235,0.06)"  rx={4}/>
        <rect x={avgX} y={avgY}    width={W-PAD-avgX} height={H-PAD-avgY}   fill="rgba(245,166,35,0.06)" rx={4}/>
        <rect x={PAD}  y={avgY}    width={avgX-PAD}   height={H-PAD-avgY}   fill="rgba(244,63,94,0.06)"  rx={4}/>
        {/* Quadrant labels */}
        <text x={W-PAD-4} y={PAD+14}  textAnchor="end" fontSize={9} fill="rgba(16,185,129,0.7)"  fontWeight="700">⭐ Star</text>
        <text x={PAD+4}   y={PAD+14}  fontSize={9} fill="rgba(37,99,235,0.7)"   fontWeight="700">🧩 Puzzle</text>
        <text x={W-PAD-4} y={H-PAD-6} textAnchor="end" fontSize={9} fill="rgba(245,166,35,0.7)"  fontWeight="700">🐴 Plowhorse</text>
        <text x={PAD+4}   y={H-PAD-6} fontSize={9} fill="rgba(244,63,94,0.7)"   fontWeight="700">🐕 Dog</text>
        {/* Axes */}
        <line x1={PAD} y1={PAD} x2={PAD} y2={H-PAD} stroke="var(--border2)" strokeWidth={1}/>
        <line x1={PAD} y1={H-PAD} x2={W-PAD} y2={H-PAD} stroke="var(--border2)" strokeWidth={1}/>
        {/* Average lines */}
        <line x1={avgX} y1={PAD} x2={avgX} y2={H-PAD} stroke="var(--text3)" strokeWidth={1} strokeDasharray="4,3" opacity={0.6}/>
        <line x1={PAD} y1={avgY} x2={W-PAD} y2={avgY} stroke="var(--text3)" strokeWidth={1} strokeDasharray="4,3" opacity={0.6}/>
        {/* Axis labels */}
        <text x={W/2} y={H-4} textAnchor="middle" fontSize={9} fill="var(--text3)">الشعبية (كمية البيع) →</text>
        <text x={10} y={H/2} textAnchor="middle" fontSize={9} fill="var(--text3)" transform={`rotate(-90,10,${H/2})`}>الربح →</text>
        {/* Data points */}
        {items.map((d,i) => {
          const x = cx(d.qty), y = cy(d.profit);
          const c = ME_CLASS[d.classification]?.color || '#888';
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={6} fill={c} opacity={0.85}/>
              <text x={x} y={y-9} textAnchor="middle" fontSize={8} fill={c} fontWeight="700">
                {d.name.slice(0,6)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── print PDF ────────────────────────────────────────────────
function printSalesAnalytics(entries, recipes, branches, dateFrom, dateTo, branchFilter) {
  const fc = n => fmtC(n);
  const today_s = new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'});
  const filtered = entries.filter(e =>
    (!dateFrom||e.date>=dateFrom) && (!dateTo||e.date<=dateTo) &&
    (branchFilter==='ALL'||e.branchId===branchFilter)
  );
  const totalRev  = filtered.reduce((s,e)=>s+e.total,0);
  const totalQty  = filtered.reduce((s,e)=>s+e.qty,0);

  // top items
  const byItem = {};
  filtered.forEach(e => {
    const key = e.itemName||e.recipeId;
    if (!byItem[key]) byItem[key] = {name:key,qty:0,rev:0};
    byItem[key].qty += e.qty; byItem[key].rev += e.total;
  });
  const topItems = Object.values(byItem).sort((a,b)=>b.rev-a.rev).slice(0,10);

  // by branch
  const byBranch = {};
  filtered.forEach(e => {
    const br = branches.find(b=>b.id===e.branchId)?.name||e.branchId;
    if (!byBranch[br]) byBranch[br] = {name:br,qty:0,rev:0};
    byBranch[br].qty += e.qty; byBranch[br].rev += e.total;
  });

  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head>
<meta charset="UTF-8"><title>تقرير تحليل المبيعات</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Tajawal,sans-serif;direction:rtl;background:#fff;color:#111;padding:20px;font-size:13px}
.hdr{display:flex;justify-content:space-between;align-items:flex-start;padding:16px 20px;background:#f9fafb;border-radius:12px;margin-bottom:20px;border:1px solid #e5e7eb}
.logo{font-size:22px;font-weight:900;color:#0d9488}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}
.kpi{background:#f9fafb;border-radius:10px;padding:14px;border-top:3px solid #0d9488;text-align:center}
.kpi-l{font-size:10px;color:#6b7280;font-weight:700;margin-bottom:4px}
.kpi-v{font-size:18px;font-weight:900;color:#0d9488;font-family:'Cairo',sans-serif}
h2{font-size:15px;font-weight:900;margin:20px 0 10px;padding-bottom:6px;border-bottom:2px solid #e5e7eb;color:#111}
table{width:100%;border-collapse:collapse;margin-bottom:20px}
th{background:#f3f4f6;padding:9px 12px;text-align:right;font-weight:800;border-bottom:2px solid #e5e7eb;font-size:12px}
td{padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:12px}
.hi{background:#ecfdf5!important}
.lo{background:#fef2f2!important}
.num{font-family:'Cairo',sans-serif;font-weight:700}
.tot td{background:#f0fdf4!important;font-weight:900;border-top:2px solid #10b981}
.badge{padding:2px 8px;border-radius:8px;font-size:10px;font-weight:700}
.actions{text-align:center;padding:14px 0;border-top:1px solid #f3f4f6;margin-top:16px}
.btn-p{padding:10px 28px;background:#0d9488;color:#fff;border:none;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;font-weight:700;cursor:pointer;margin-left:8px}
.btn-c{padding:10px 20px;background:#f9fafb;color:#374151;border:1px solid #e5e7eb;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;cursor:pointer}
@media print{.actions{display:none!important}body{padding:10px}@page{margin:1.2cm;size:A4}}
</style></head><body>
<div class="hdr">
  <div>
    <div class="logo">📊 تقرير تحليل المبيعات</div>
    <div style="font-size:12px;color:#6b7280;margin-top:4px">الفترة: ${dateFrom||'—'} ← ${dateTo||'—'}</div>
    ${branchFilter!=='ALL'?`<div style="font-size:12px;color:#0d9488;margin-top:2px">الفرع: ${branches.find(b=>b.id===branchFilter)?.name||''}</div>`:''}
  </div>
  <div style="text-align:left">
    <div style="font-weight:700;color:#374151">Costify POS</div>
    <div style="font-size:11px;color:#9ca3af;margin-top:2px">📅 ${today_s}</div>
  </div>
</div>

<div class="kpis">
  <div class="kpi"><div class="kpi-l">💰 إجمالي الإيرادات</div><div class="kpi-v">${fc(totalRev)}</div></div>
  <div class="kpi"><div class="kpi-l">📦 إجمالي الكميات</div><div class="kpi-v">${fmt2(totalQty)}</div></div>
  <div class="kpi"><div class="kpi-l">📋 عدد السجلات</div><div class="kpi-v">${filtered.length}</div></div>
  <div class="kpi"><div class="kpi-l">💎 متوسط الفاتورة</div><div class="kpi-v">${fc(filtered.length?totalRev/filtered.length:0)}</div></div>
</div>

<h2>🏆 أفضل 10 أصناف مبيعاً</h2>
<table>
  <thead><tr><th>#</th><th>الصنف</th><th>الكمية المباعة</th><th>الإيرادات</th><th>النسبة</th></tr></thead>
  <tbody>
    ${topItems.map((it,i)=>`<tr class="${i===0?'hi':''}">
      <td><span class="badge" style="background:${i<3?'#fef3c7':'#f3f4f6'};color:${i<3?'#92400e':'#374151'}">${i+1}</span></td>
      <td style="font-weight:${i<3?900:700}">${it.name}</td>
      <td class="num">${fmt2(it.qty)}</td>
      <td class="num" style="color:#0d9488;font-weight:800">${fc(it.rev)}</td>
      <td class="num">${pct(it.rev,totalRev)}</td>
    </tr>`).join('')}
    <tr class="tot"><td colspan="2">الإجمالي</td><td class="num">${fmt2(topItems.reduce((s,i)=>s+i.qty,0))}</td><td class="num">${fc(topItems.reduce((s,i)=>s+i.rev,0))}</td><td>100%</td></tr>
  </tbody>
</table>

<h2>🏢 مبيعات الفروع</h2>
<table>
  <thead><tr><th>الفرع</th><th>الكمية</th><th>الإيرادات</th><th>النسبة من الإجمالي</th></tr></thead>
  <tbody>
    ${Object.values(byBranch).sort((a,b)=>b.rev-a.rev).map(b=>`<tr>
      <td style="font-weight:800">${b.name}</td>
      <td class="num">${fmt2(b.qty)}</td>
      <td class="num" style="color:#0d9488;font-weight:800">${fc(b.rev)}</td>
      <td class="num">${pct(b.rev,totalRev)}</td>
    </tr>`).join('')}
  </tbody>
</table>

<h2>📋 سجل المبيعات التفصيلي</h2>
<table>
  <thead><tr><th>التاريخ</th><th>الفرع</th><th>الصنف</th><th>النوع</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead>
  <tbody>
    ${filtered.slice(0,100).map(e=>{
      const br=branches.find(b=>b.id===e.branchId)?.name||e.branchId;
      return `<tr>
        <td class="num">${e.date}</td><td>${br}</td>
        <td style="font-weight:700">${e.itemName||e.recipeId}</td>
        <td><span class="badge" style="background:#f0fdf4;color:#065f46">${e.saleType||'صالة'}</span></td>
        <td class="num">${fmt2(e.qty)}</td>
        <td class="num">${fc(e.unitPrice)}</td>
        <td class="num" style="color:#0d9488;font-weight:800">${fc(e.total)}</td>
      </tr>`;
    }).join('')}
    ${filtered.length>100?`<tr><td colspan="7" style="text-align:center;color:#6b7280;padding:10px">... ${filtered.length-100} سجل إضافي</td></tr>`:''}
    <tr class="tot"><td colspan="4">الإجمالي (${filtered.length} سجل)</td><td class="num">${fmt2(totalQty)}</td><td></td><td class="num">${fc(totalRev)}</td></tr>
  </tbody>
</table>

<div class="actions">
  <button class="btn-p" onclick="window.print()">🖨️ طباعة / PDF</button>
  <button class="btn-c" onclick="window.close()">✕ إغلاق</button>
</div>
</body></html>`;
  const w = window.open('','_blank','width=1100,height=860,scrollbars=yes');
  if (w) { w.document.write(html); w.document.close(); }
}

// ══════════════════════════════════════════════════════════════
// MAIN MODULE
// ══════════════════════════════════════════════════════════════
function SalesAnalytics({ salesEntries=[], setSalesEntries=()=>{}, recipes=[], branches=[], branchFilter='ALL', setBranchFilter=()=>{} }) {
  const [activeTab,    setActiveTab]    = useState('dashboard');
  const [panelOpen,    setPanelOpen]    = useState(false);
  const [editId,       setEditId]       = useState(null);
  const [dateFrom,     setDateFrom]     = useState(firstDay());
  const [dateTo,       setDateTo]       = useState(today());
  const [filterBranch, setFilterBranch] = useState('ALL');
  const modal = useModal();
  const [filterItem,   setFilterItem]   = useState('');
  const [filterType,   setFilterType]   = useState('');

  const emptyForm = () => ({
    date:      today(),
    branchId:  branchFilter !== 'ALL' ? branchFilter : (branches[0]?.id||''),
    recipeId:  '',
    itemName:  '',
    qty:       '',
    unitPrice: '',
    saleType:  'صالة',
    notes:     '',
  });
  const [form,   setForm]   = useState(emptyForm);
  const [errors, setErrors] = useState({});

  // لما يختار وصفة يعبي السعر تلقائياً
  const handleRecipeChange = (recipeId) => {
    const r = recipes.find(r=>r.id===recipeId);
    setForm(f=>({...f, recipeId, itemName:r?.name||'', unitPrice:r?String(r.sellingPrice):''}));
  };

  const validate = () => {
    const e={};
    if (!form.date)    e.date    = 'مطلوب';
    if (!form.branchId) e.branchId='اختر الفرع';
    if (!form.itemName.trim() && !form.recipeId) e.itemName='اختر صنف أو أدخل اسمه';
    if (!form.qty||+form.qty<=0)   e.qty  = 'الكمية مطلوبة';
    if (!form.unitPrice||+form.unitPrice<=0) e.unitPrice='السعر مطلوب';
    setErrors(e); return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const r = recipes.find(r=>r.id===form.recipeId);
    const entry = {
      ...form,
      id:        editId || safeId(salesEntries,'SA'),
      itemName:  form.itemName || r?.name || '',
      qty:       +form.qty,
      unitPrice: +form.unitPrice,
      total:     +form.qty * +form.unitPrice,
    };
    if (editId) {
      setSalesEntries(prev=>prev.map(e=>e.id===editId?entry:e));
    } else {
      setSalesEntries(prev=>[...prev,entry]);
    }
    setPanelOpen(false); setEditId(null); setForm(emptyForm());
  };

  const openEdit = (e) => {
    setForm({...e, qty:String(e.qty), unitPrice:String(e.unitPrice)});
    setEditId(e.id); setErrors({}); setPanelOpen(true);
  };

  const handleDelete = (id) => setSalesEntries(prev=>prev.filter(e=>e.id!==id));

  // ── Filtered data ─────────────────────────────────────────
  const filtered = useMemo(() =>
    salesEntries.filter(e =>
      (!dateFrom  || e.date>=dateFrom) &&
      (!dateTo    || e.date<=dateTo) &&
      (filterBranch==='ALL' || e.branchId===filterBranch) &&
      (!filterItem  || e.itemName?.includes(filterItem)) &&
      (!filterType  || e.saleType===filterType)
    ), [salesEntries,dateFrom,dateTo,filterBranch,filterItem,filterType]
  );

  // ── Analytics ─────────────────────────────────────────────
  const analytics = useMemo(() => {
    if (!filtered.length) return null;

    const totalRev  = filtered.reduce((s,e)=>s+e.total,0);
    const totalQty  = filtered.reduce((s,e)=>s+e.qty,0);
    const avgTicket = totalRev / filtered.length;

    // by date
    const byDate = {};
    filtered.forEach(e => {
      byDate[e.date] = (byDate[e.date]||0) + e.total;
    });
    const dailyData = Object.entries(byDate)
      .sort(([a],[b])=>a.localeCompare(b))
      .map(([date,value])=>({ label:date.slice(5), value:Math.round(value) }));
    const maxDay = dailyData.reduce((m,d)=>d.value>m.value?d:m, {label:'—',value:0});
    const minDay = dailyData.reduce((m,d)=>d.value<m.value?d:m, {label:'—',value:Infinity});

    // by item
    const byItem = {};
    filtered.forEach(e => {
      const k = e.itemName||e.recipeId||'غير محدد';
      if (!byItem[k]) byItem[k]={name:k,qty:0,rev:0};
      byItem[k].qty += e.qty; byItem[k].rev += e.total;
    });
    const itemsArr = Object.values(byItem).sort((a,b)=>b.rev-a.rev);
    const topItems = itemsArr.slice(0,8);
    const weakItems = itemsArr.slice(-5).reverse();

    // by saleType
    const byType = {};
    SALE_TYPES.forEach(t=>{byType[t]=0;});
    filtered.forEach(e=>{ byType[e.saleType||'صالة'] = (byType[e.saleType||'صالة']||0)+e.total; });
    const typeData = SALE_TYPES.map(t=>({label:t, value:Math.round(byType[t]||0)})).filter(d=>d.value>0);

    // by branch
    const byBranch = {};
    filtered.forEach(e=>{
      const br=branches.find(b=>b.id===e.branchId)?.name||e.branchId;
      byBranch[br]=(byBranch[br]||0)+e.total;
    });
    const branchData = Object.entries(byBranch)
      .sort(([,a],[,b])=>b-a)
      .map(([label,value])=>({label,value:Math.round(value)}));

    // insights
    const insights = [];
    if (topItems[0]) insights.push({ icon:'🏆', type:'success', msg:`أفضل صنف: "${topItems[0].name}" حقق ${fmtC(topItems[0].rev)} — ${pct(topItems[0].rev,totalRev)} من الإجمالي` });
    if (maxDay.label!=='—') insights.push({ icon:'📈', type:'info', msg:`أفضل يوم مبيعات: ${maxDay.label} بإيراد ${fmtC(maxDay.value)}` });
    const hallPct  = totalRev>0?((byType['صالة']||0)/totalRev*100).toFixed(0):0;
    const delivPct = totalRev>0?((byType['دليفري']||0)/totalRev*100).toFixed(0):0;
    if (+delivPct>0) insights.push({ icon:'🛵', type:'info', msg:`الدليفري يمثل ${delivPct}% من المبيعات — الصالة ${hallPct}%` });
    if (weakItems.length>0) insights.push({ icon:'⚠️', type:'warning', msg:`أضعف الأصناف: "${weakItems[0].name}" (${fmt2(weakItems[0].qty)} وحدة فقط) — قد يحتاج مراجعة` });
    if (branchData.length>1) insights.push({ icon:'🏢', type:'info', msg:`أعلى فرع: "${branchData[0].label}" بإيراد ${fmtC(branchData[0].value)} — ${pct(branchData[0].value,totalRev)} من الإجمالي` });

    return { totalRev, totalQty, avgTicket, dailyData, topItems, weakItems, typeData, branchData, maxDay, minDay: {...minDay,value:minDay.value===Infinity?0:minDay.value}, itemsArr, insights };
  }, [filtered, branches]);

  // ── Menu Engineering Data ────────────────────────────────────
  // Single-loop: join salesEntries with recipes for cost + profit
  const menuEngineering = useMemo(() => {
    if (!filtered.length || !recipes.length) return null;

    // Build recipe lookup map (O(1) access)
    const recipeMap = {};
    recipes.forEach(r => { recipeMap[r.id] = r; });

    // Single loop: accumulate qty + revenue per recipeId
    const byRecipe = {};
    filtered.forEach(e => {
      const rid = e.recipeId;
      if (!rid) return; // skip manual entries without recipeId
      if (!byRecipe[rid]) {
        const r = recipeMap[rid];
        if (!r) return;
        byRecipe[rid] = {
          recipeId:    rid,
          name:        r.name || e.itemName || rid,
          sellingPrice: +(r.sellingPrice || e.unitPrice || 0),
          cost:        +(r.cost || r.stdCost || 0),
          hasNoCost:   !(r.cost || r.stdCost),
          qty:         0,
          revenue:     0,
        };
      }
      byRecipe[rid].qty     += e.qty;
      byRecipe[rid].revenue += e.total;
    });

    const items = Object.values(byRecipe);
    if (!items.length) return null;

    // Compute profit per item
    items.forEach(item => {
      item.profit            = item.sellingPrice - item.cost;
      item.contributionMargin = item.revenue - (item.cost * item.qty);
    });

    // Benchmarks
    const avgQty    = items.reduce((s,d)=>s+d.qty,    0) / items.length;
    const avgProfit = items.reduce((s,d)=>s+d.profit,  0) / items.length;

    // Classify each item
    items.forEach(item => {
      item.classification = classifyME(item.qty, item.profit, avgQty, avgProfit);
    });

    // Sort by revenue desc
    items.sort((a,b) => b.revenue - a.revenue);

    // Count per class
    const counts = { STAR:0, PUZZLE:0, PLOWHORSE:0, DOG:0 };
    items.forEach(d => { counts[d.classification]++; });

    // Insights per class
    const insights = [];
    items.filter(d=>d.classification==='STAR').slice(0,2).forEach(d =>
      insights.push({ cls:'STAR',   name:d.name, msg:`${d.name}: ركّز عليه في قوائم الطعام والتسويق — مبيعاته ${Math.round(d.qty)} وحدة وهامش ${fmtC(d.contributionMargin)}` })
    );
    items.filter(d=>d.classification==='PUZZLE').forEach(d =>
      insights.push({ cls:'PUZZLE', name:d.name, msg:`${d.name}: ربحه جيد لكن مبيعاته ضعيفة — أبرزه في القائمة أو قدّمه كـ Special` })
    );
    items.filter(d=>d.classification==='PLOWHORSE').forEach(d =>
      insights.push({ cls:'PLOWHORSE', name:d.name, msg:`${d.name}: مبيعاته عالية لكن هامش ربحه ضعيف — راجع التسعير أو خفّض التكلفة` })
    );
    items.filter(d=>d.classification==='DOG').forEach(d =>
      insights.push({ cls:'DOG', name:d.name, msg:`${d.name}: مبيعاته ضعيفة وربحه منخفض — فكر في إلغائه أو تطويره جذرياً` })
    );

    const noCostItems = items.filter(d=>d.hasNoCost).map(d=>d.name);

    return { items, counts, avgQty, avgProfit, insights, noCostItems };
  }, [filtered, recipes]);

  // ── Import Excel (basic) ──────────────────────────────────
  const handleImportExcel = useCallback((e) => {
    const file = e.target.files[0];
    if (!file) return;
    // شوف اسم الملف
    modal.alert(`استيراد Excel سيُدعم قريباً.\nالملف: ${file.name}\n\nيرجى استخدام الإدخال اليدوي حالياً.`, { type:'info', title:'قريباً' });
    e.target.value='';
  }, []);

  const TABS = [
    { id:'dashboard', label:'📊 لوحة التحكم' },
    { id:'entry',     label:'➕ إدخال المبيعات' },
    { id:'reports',   label:'📋 التقارير' },
    { id:'insights',  label:'💡 التحليل الذكي' },
    { id:'menu_eng',  label:'🧠 Menu Engineering' },
  ];

  const syncedCount = salesEntries.filter(e => e._fromSales).length;

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">📊 تحليل المبيعات</div>
          <div className="page-sub">// Sales Analytics — لوحة تحكم تحليلية للمبيعات الشهرية</div>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <label style={{
            display:'flex',alignItems:'center',gap:6,padding:'7px 14px',borderRadius:8,cursor:'pointer',
            border:'1px solid var(--border2)',background:'var(--surface2)',
            fontSize:12,fontWeight:700,color:'var(--text2)',fontFamily:'Cairo,sans-serif'
          }}>
            📥 استيراد Excel
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} style={{display:'none'}}/>
          </label>
          <button className="btn-add" onClick={()=>{setForm(emptyForm());setEditId(null);setErrors({});setPanelOpen(true);}}>
            + إضافة مبيعة
          </button>
          {filtered.length>0 && (
            <button onClick={()=>printSalesAnalytics(salesEntries,recipes,branches,dateFrom,dateTo,filterBranch)}
              style={{
                padding:'7px 16px',borderRadius:8,border:'none',cursor:'pointer',
                background:'linear-gradient(135deg,#111827,#374151)',color:'#fff',
                fontFamily:'Cairo,sans-serif',fontWeight:700,fontSize:12,
                display:'flex',alignItems:'center',gap:6,
              }}>
              🖨️ طباعة التقرير
            </button>
          )}
        </div>
      </div>

      {/* ── بنر المزامنة ── */}
      {syncedCount > 0 && (
        <div style={{
          padding:'10px 16px', borderRadius:9, marginBottom:14,
          background:'rgba(37,99,235,0.07)', border:'1px solid rgba(37,99,235,0.2)',
          display:'flex', alignItems:'center', gap:10,
        }}>
          <span style={{fontSize:18}}>🔗</span>
          <div style={{flex:1}}>
            <span style={{fontSize:13,fontWeight:700,color:'var(--blue)'}}>
              {syncedCount} سجل مرحّل تلقائياً من قسم المبيعات
            </span>
            <span style={{fontSize:11,color:'var(--text3)',marginRight:8}}>
              — هذه السجلات تُحدَّث تلقائياً عند كل ترحيل جديد
            </span>
          </div>
          <span style={{fontSize:11,color:'var(--text3)',fontFamily:'Cairo,sans-serif'}}>
            {salesEntries.filter(e=>!e._fromSales).length} مدخل يدوياً
          </span>
        </div>
      )}

      {/* ── فلاتر عامة ── */}
      <div style={{
        background:'var(--surface)',border:'1px solid var(--border)',borderRadius:10,
        padding:'12px 16px',marginBottom:16,
        display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'
      }}>
        <span style={{fontSize:12,fontWeight:800,color:'var(--text3)'}}>🔍 فلترة:</span>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontSize:11,color:'var(--text3)'}}>من</span>
          <input type="date" className="form-input" value={dateFrom}
            onChange={e=>setDateFrom(e.target.value)} style={{width:148,fontSize:12}}/>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:6}}>
          <span style={{fontSize:11,color:'var(--text3)'}}>إلى</span>
          <input type="date" className="form-input" value={dateTo}
            onChange={e=>setDateTo(e.target.value)} style={{width:148,fontSize:12}}/>
        </div>
        <select className="form-select" value={filterBranch} onChange={e=>setFilterBranch(e.target.value)} style={{minWidth:160,fontSize:12}}>
          <option value="ALL">كل الفروع</option>
          {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select className="form-select" value={filterType} onChange={e=>setFilterType(e.target.value)} style={{minWidth:130,fontSize:12}}>
          <option value="">كل الأنواع</option>
          {SALE_TYPES.map(t=><option key={t}>{t}</option>)}
        </select>
        <div className="list-search" style={{flex:1,maxWidth:200}}>
          <span className="list-search-icon">🔍</span>
          <input className="form-input" placeholder="بحث بالصنف..." value={filterItem}
            onChange={e=>setFilterItem(e.target.value)} style={{fontSize:12}}/>
        </div>
        {(dateFrom!==firstDay()||dateTo!==today()||filterBranch!=='ALL'||filterType||filterItem) && (
          <button className="btn btn-ghost btn-sm" onClick={()=>{setDateFrom(firstDay());setDateTo(today());setFilterBranch('ALL');setFilterType('');setFilterItem('');}}>
            ↺ مسح
          </button>
        )}
        <span style={{fontSize:11,color:'var(--text3)',fontFamily:'Cairo,sans-serif',marginRight:'auto'}}>
          {filtered.length} سجل
        </span>
      </div>

      {/* ── Tabs ── */}
      <div className="tabs" style={{marginBottom:0}}>
        {TABS.map(t=>(
          <div key={t.id} className={`tab${activeTab===t.id?' active':''}`}
            onClick={()=>setActiveTab(t.id)}>
            {t.label}
          </div>
        ))}
      </div>

      {/* ══════════ DASHBOARD ══════════ */}
      {activeTab === 'dashboard' && (
        <div style={{paddingTop:16}}>
          {!analytics ? (
            <div className="card">
              <div className="empty-state">
                <div className="empty-state-icon">📊</div>
                <div className="empty-state-title">لا توجد بيانات مبيعات</div>
                <div className="empty-state-sub">أضف مبيعات من تبويب "إدخال المبيعات" أو غيّر الفترة الزمنية</div>
              </div>
            </div>
          ) : (
            <>
              {/* KPIs */}
              <div className="kpi-grid" style={{gridTemplateColumns:'repeat(4,1fr)',marginBottom:16}}>
                <KpiCard icon="💰" label="إجمالي الإيرادات" value={fmtC(analytics.totalRev)} color="var(--accent)" sub={`${filtered.length} سجل بيع`}/>
                <KpiCard icon="📦" label="إجمالي الكميات" value={fmt2(analytics.totalQty)} color="var(--blue)" sub="وحدة مباعة"/>
                <KpiCard icon="🧾" label="متوسط الفاتورة" value={fmtC(analytics.avgTicket)} color="var(--purple)" sub="لكل سجل"/>
                <KpiCard icon="📈" label="أفضل يوم" value={analytics.maxDay.label!=='—'?fmtC(analytics.maxDay.value):'—'} color="var(--green)" sub={analytics.maxDay.label!=='—'?`يوم ${analytics.maxDay.label}`:''} />
              </div>

              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:14}}>
                {/* Daily Chart */}
                <div className="card">
                  <div className="card-title">📈 المبيعات اليومية</div>
                  {analytics.dailyData.length > 0
                    ? <BarChart data={analytics.dailyData} color="var(--accent)" height={130}/>
                    : <div style={{textAlign:'center',color:'var(--text3)',padding:20,fontSize:12}}>لا توجد بيانات</div>
                  }
                </div>

                {/* Top Items */}
                <div className="card">
                  <div className="card-title">🏆 أكثر الأصناف مبيعاً</div>
                  <BarChart
                    data={analytics.topItems.map(d=>({label:d.name,value:Math.round(d.rev)}))}
                    color={COLORS} height={130}/>
                </div>
              </div>

              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
                {/* Pie: saleType */}
                <div className="card">
                  <div className="card-title">🥧 توزيع المبيعات حسب النوع</div>
                  <div style={{padding:'8px 0'}}>
                    <PieChart data={analytics.typeData} size={160}/>
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8,marginTop:12}}>
                    {analytics.typeData.map((d,i)=>(
                      <div key={i} style={{textAlign:'center',padding:'8px',borderRadius:8,background:'var(--surface2)'}}>
                        <div style={{fontSize:10,color:'var(--text3)',marginBottom:3}}>{d.label}</div>
                        <div style={{fontSize:14,fontWeight:900,color:COLORS[i%COLORS.length],fontFamily:'Cairo,sans-serif'}}>{fmtC(d.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Branch */}
                <div className="card">
                  <div className="card-title">🏢 مبيعات الفروع</div>
                  {analytics.branchData.length>0 ? (
                    <>
                      <BarChart data={analytics.branchData} color={COLORS} height={130}/>
                      <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:6}}>
                        {analytics.branchData.map((d,i)=>(
                          <div key={i} style={{display:'flex',justifyContent:'space-between',alignItems:'center',
                            padding:'6px 10px',borderRadius:7,background:'var(--surface2)'}}>
                            <div style={{display:'flex',alignItems:'center',gap:6}}>
                              <span style={{width:8,height:8,borderRadius:2,background:COLORS[i%COLORS.length],display:'inline-block'}}/>
                              <span style={{fontSize:12,fontWeight:700}}>{d.label}</span>
                            </div>
                            <div style={{display:'flex',gap:12,alignItems:'center'}}>
                              <span style={{fontFamily:'Cairo,sans-serif',fontSize:12,fontWeight:800,color:'var(--accent)'}}>{fmtC(d.value)}</span>
                              <span style={{fontSize:11,color:'var(--text3)'}}>{pct(d.value,analytics.totalRev)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : <div style={{textAlign:'center',color:'var(--text3)',padding:20,fontSize:12}}>لا توجد بيانات</div>}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ══════════ ENTRY TAB ══════════ */}
      {activeTab === 'entry' && (
        <div style={{paddingTop:16}}>
          <div className="card">
            <div className="list-toolbar">
              <div className="list-toolbar-right">
                <span style={{fontSize:13,color:'var(--text2)',fontWeight:700}}>{filtered.length} سجل</span>
                {filtered.length>0 && (
                  <span style={{fontSize:13,color:'var(--accent)',fontWeight:800,fontFamily:'Cairo,sans-serif'}}>
                    — {fmtC(filtered.reduce((s,e)=>s+e.total,0))}
                  </span>
                )}
              </div>
              <div className="list-toolbar-left">
                <button className="btn-add" onClick={()=>{setForm(emptyForm());setEditId(null);setErrors({});setPanelOpen(true);}}>
                  + إضافة مبيعة
                </button>
              </div>
            </div>
            <div className="table-wrap">
              <table style={{minWidth:900}}>
                <thead><tr>
                  <th>التاريخ</th><th>الفرع</th><th>الصنف</th><th>النوع</th>
                  <th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>ملاحظات</th><th></th>
                </tr></thead>
                <tbody>
                  {filtered.length===0 && (
                    <tr><td colSpan={9}>
                      <div className="empty-state">
                        <div className="empty-state-icon">📊</div>
                        <div className="empty-state-title">لا توجد سجلات بيع</div>
                        <div className="empty-state-sub">اضغط "+ إضافة مبيعة" لبدء الإدخال</div>
                      </div>
                    </td></tr>
                  )}
                  {filtered.map((e,idx)=>{
                    const br=branches.find(b=>b.id===e.branchId);
                    return (
                      <tr key={e.id} style={{background:idx%2===0?'transparent':'var(--surface2)'}}>
                        <td className="td-mono">{e.date}</td>
                        <td><span className="badge badge-branch">{br?.name||e.branchId}</span></td>
                        <td className="td-main">{e.itemName||e.recipeId}</td>
                        <td>
                          <span style={{
                            padding:'2px 8px',borderRadius:8,fontSize:11,fontWeight:700,
                            background:e.saleType==='دليفري'?'rgba(37,99,235,0.1)':e.saleType==='تيك أواي'?'rgba(167,139,250,0.1)':'rgba(16,185,129,0.1)',
                            color:e.saleType==='دليفري'?'var(--blue)':e.saleType==='تيك أواي'?'var(--purple)':'var(--green)',
                          }}>{e.saleType||'صالة'}</span>
                        </td>
                        <td className="td-mono">{fmt2(e.qty)}</td>
                        <td className="td-mono">{fmtC(e.unitPrice)}</td>
                        <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(e.total)}</td>
                        <td style={{fontSize:11,color:'var(--text3)',maxWidth:120,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                          {e.notes||'—'}
                        </td>
                        <td>
                          <div className="row-actions">
                            {e._fromSales
                              ? <span style={{fontSize:10,color:'var(--blue)',background:'rgba(37,99,235,0.08)',padding:'2px 8px',borderRadius:8,fontWeight:700}}>🔗 من المبيعات</span>
                              : <>
                                  <button className="btn btn-ghost btn-sm" onClick={()=>openEdit(e)}>تعديل</button>
                                  <button className="btn btn-danger btn-sm" onClick={()=>handleDelete(e.id)}>حذف</button>
                                </>
                            }
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length>0 && (
                    <tr className="totals-row">
                      <td colSpan={4} className="td-main">الإجمالي ({filtered.length} سجل)</td>
                      <td className="td-mono">{fmt2(filtered.reduce((s,e)=>s+e.qty,0))}</td>
                      <td></td>
                      <td className="td-mono" style={{color:'var(--accent)',fontWeight:900,fontSize:15}}>
                        {fmtC(filtered.reduce((s,e)=>s+e.total,0))}
                      </td>
                      <td colSpan={2}></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ REPORTS TAB ══════════ */}
      {activeTab === 'reports' && (
        <div style={{paddingTop:16}}>
          {!analytics ? (
            <div className="card"><div className="empty-state"><div className="empty-state-icon">📋</div><div className="empty-state-title">لا توجد بيانات</div></div></div>
          ) : (
            <div style={{display:'flex',flexDirection:'column',gap:14}}>

              {/* تقرير أفضل الأصناف */}
              <div className="card">
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
                  <div className="card-title" style={{marginBottom:0}}>🏆 أفضل الأصناف مبيعاً</div>
                  <span style={{fontSize:11,color:'var(--text3)'}}>أعلى {Math.min(10,analytics.itemsArr.length)} صنف</span>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>الإيرادات</th><th>النسبة</th><th>التقييم</th></tr></thead>
                    <tbody>
                      {analytics.itemsArr.slice(0,10).map((it,i)=>(
                        <tr key={i} style={{background:i===0?'rgba(245,166,35,0.05)':'transparent'}}>
                          <td>
                            <span style={{
                              fontWeight:900,fontSize:12,
                              background:i<3?'rgba(245,166,35,0.15)':'var(--surface2)',
                              color:i<3?'var(--accent)':'var(--text3)',
                              padding:'2px 8px',borderRadius:8
                            }}>{i+1}</span>
                          </td>
                          <td className="td-main">{it.name}</td>
                          <td className="td-mono">{fmt2(it.qty)}</td>
                          <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(it.rev)}</td>
                          <td>
                            <div style={{display:'flex',alignItems:'center',gap:6}}>
                              <div style={{flex:1,background:'var(--surface2)',borderRadius:4,height:6,overflow:'hidden',minWidth:60}}>
                                <div style={{width:pct(it.rev,analytics.totalRev),background:'var(--accent)',height:'100%',borderRadius:4}}/>
                              </div>
                              <span style={{fontSize:11,fontFamily:'Cairo,sans-serif',color:'var(--text2)',minWidth:36}}>{pct(it.rev,analytics.totalRev)}</span>
                            </div>
                          </td>
                          <td>
                            <span style={{fontSize:11,fontWeight:700,
                              color:i<3?'var(--green)':i<6?'var(--accent)':'var(--text3)'}}>
                              {i<3?'⭐ ممتاز':i<6?'✓ جيد':'○ عادي'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* تقرير الأصناف الضعيفة */}
              <div className="card">
                <div className="card-title" style={{color:'var(--red)'}}>⚠️ الأصناف الضعيفة (تحتاج مراجعة)</div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>الصنف</th><th>الكمية</th><th>الإيرادات</th><th>النسبة</th><th>التوصية</th></tr></thead>
                    <tbody>
                      {analytics.weakItems.map((it,i)=>(
                        <tr key={i} style={{background:'rgba(240,82,82,0.02)'}}>
                          <td className="td-main">{it.name}</td>
                          <td className="td-mono" style={{color:'var(--red)'}}>{fmt2(it.qty)}</td>
                          <td className="td-mono" style={{color:'var(--red)'}}>{fmtC(it.rev)}</td>
                          <td className="td-mono" style={{color:'var(--text3)'}}>{pct(it.rev,analytics.totalRev)}</td>
                          <td>
                            <span style={{fontSize:11,color:'var(--red)',fontWeight:700,
                              background:'rgba(240,82,82,0.08)',padding:'2px 8px',borderRadius:8}}>
                              🔄 مراجعة التسعير أو الاستبدال
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* تقرير مبيعات الفروع */}
              <div className="card">
                <div className="card-title">🏢 تقرير مبيعات الفروع</div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>الفرع</th><th>عدد السجلات</th><th>الكمية</th><th>الإيرادات</th><th>النسبة</th></tr></thead>
                    <tbody>
                      {analytics.branchData.map((d,i)=>{
                        const brRows = filtered.filter(e=>branches.find(b=>b.id===e.branchId)?.name===d.label||e.branchId===d.label);
                        return (
                          <tr key={i}>
                            <td className="td-main">{d.label}</td>
                            <td className="td-mono">{brRows.length}</td>
                            <td className="td-mono">{fmt2(brRows.reduce((s,e)=>s+e.qty,0))}</td>
                            <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(d.value)}</td>
                            <td>
                              <div style={{display:'flex',alignItems:'center',gap:6}}>
                                <div style={{flex:1,background:'var(--surface2)',borderRadius:4,height:6,overflow:'hidden',minWidth:60}}>
                                  <div style={{width:pct(d.value,analytics.totalRev),background:COLORS[i%COLORS.length],height:'100%',borderRadius:4}}/>
                                </div>
                                <span style={{fontSize:11,fontFamily:'Cairo,sans-serif',color:'var(--text2)'}}>{pct(d.value,analytics.totalRev)}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}
        </div>
      )}

      {/* ══════════ INSIGHTS TAB ══════════ */}
      {activeTab === 'insights' && (
        <div style={{paddingTop:16}}>
          {!analytics ? (
            <div className="card"><div className="empty-state"><div className="empty-state-icon">💡</div><div className="empty-state-title">أضف بيانات مبيعات أولاً</div></div></div>
          ) : (
            <>
              {/* Insights cards */}
              <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:16}}>
                {analytics.insights.map((ins,i)=>(
                  <div key={i} style={{
                    padding:'14px 18px',borderRadius:10,
                    background:ins.type==='success'?'rgba(16,185,129,0.07)':ins.type==='warning'?'rgba(240,82,82,0.07)':'rgba(37,99,235,0.07)',
                    border:`1px solid ${ins.type==='success'?'rgba(16,185,129,0.25)':ins.type==='warning'?'rgba(240,82,82,0.25)':'rgba(37,99,235,0.25)'}`,
                    display:'flex',alignItems:'flex-start',gap:12,
                  }}>
                    <span style={{fontSize:22,flexShrink:0}}>{ins.icon}</span>
                    <div>
                      <div style={{
                        fontSize:13,fontWeight:700,
                        color:ins.type==='success'?'var(--green)':ins.type==='warning'?'var(--red)':'var(--blue)'
                      }}>{ins.msg}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* جدول تفصيلي بكل الأصناف */}
              <div className="card">
                <div className="card-title">📊 أداء جميع الأصناف</div>
                <div className="table-wrap">
                  <table>
                    <thead><tr>
                      <th>الترتيب</th><th>الصنف</th>
                      <th>الكمية</th><th>الإيرادات</th><th>النسبة</th>
                      <th>التقييم</th>
                    </tr></thead>
                    <tbody>
                      {analytics.itemsArr.map((it,i)=>{
                        const rank = i+1;
                        const total = analytics.itemsArr.length;
                        const tier  = rank<=total*0.2?'ممتاز':rank<=total*0.5?'جيد':rank<=total*0.8?'مقبول':'ضعيف';
                        const tierC = tier==='ممتاز'?'var(--green)':tier==='جيد'?'var(--blue)':tier==='مقبول'?'var(--accent)':'var(--red)';
                        return (
                          <tr key={i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                            <td><span style={{fontFamily:'Cairo,sans-serif',fontSize:11,color:'var(--text3)'}}>{rank}</span></td>
                            <td className="td-main">{it.name}</td>
                            <td className="td-mono">{fmt2(it.qty)}</td>
                            <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(it.rev)}</td>
                            <td>
                              <div style={{display:'flex',alignItems:'center',gap:6}}>
                                <div style={{width:80,background:'var(--surface2)',borderRadius:3,height:5,overflow:'hidden'}}>
                                  <div style={{width:pct(it.rev,analytics.totalRev),background:tierC,height:'100%'}}/>
                                </div>
                                <span style={{fontSize:10,fontFamily:'Cairo,sans-serif',color:'var(--text3)'}}>{pct(it.rev,analytics.totalRev)}</span>
                              </div>
                            </td>
                            <td>
                              <span style={{fontSize:11,fontWeight:700,color:tierC,
                                background:`${tierC}18`,padding:'2px 8px',borderRadius:8}}>
                                {tier}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ══════════ MENU ENGINEERING TAB ══════════ */}
      {activeTab === 'menu_eng' && (
        <div style={{paddingTop:16}}>
          {!menuEngineering ? (
            <div className="card">
              <div className="empty-state">
                <div className="empty-state-icon">🧠</div>
                <div className="empty-state-title">لا توجد بيانات كافية</div>
                <div className="empty-state-sub">
                  يتطلب Menu Engineering مبيعات مرتبطة بوصفات محددة (عبر حقل الوصفة)
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* No-cost warning */}
              {menuEngineering.noCostItems.length > 0 && (
                <div style={{
                  padding:'10px 16px',borderRadius:9,marginBottom:14,
                  background:'rgba(245,166,35,0.08)',border:'1px solid rgba(245,166,35,0.3)',
                  display:'flex',alignItems:'center',gap:10,
                }}>
                  <span style={{fontSize:18}}>⚠️</span>
                  <div style={{fontSize:12,color:'var(--accent)',fontWeight:700}}>
                    الأصناف التالية ليس لها تكلفة محددة في الوصفات — يُعاملها النظام كـ cost=0 مما يؤثر على دقة التصنيف:&nbsp;
                    <span style={{fontWeight:900}}>{menuEngineering.noCostItems.join(' • ')}</span>
                  </div>
                </div>
              )}

              {/* Summary cards */}
              <div className="kpi-grid" style={{gridTemplateColumns:'repeat(4,1fr)',marginBottom:16}}>
                {Object.entries(ME_CLASS).map(([key, cls]) => (
                  <div key={key} className="kpi-card" style={{borderTop:`3px solid ${cls.color}`,padding:'14px 16px'}}>
                    <div style={{fontSize:22,marginBottom:6}}>{cls.label.split(' ')[0]}</div>
                    <div style={{fontSize:11,color:'var(--text3)',fontWeight:700,marginBottom:4}}>{cls.label}</div>
                    <div style={{fontSize:28,fontWeight:900,color:cls.color,fontFamily:'Cairo,sans-serif',lineHeight:1}}>
                      {menuEngineering.counts[key]}
                    </div>
                    <div style={{fontSize:10,color:'var(--text3)',marginTop:4}}>{cls.ar}</div>
                  </div>
                ))}
              </div>

              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14,marginBottom:14}}>
                {/* Matrix chart */}
                <div className="card">
                  <div className="card-title">📍 مصفوفة Menu Engineering</div>
                  <div style={{fontSize:11,color:'var(--text3)',marginBottom:8,display:'flex',gap:14,flexWrap:'wrap'}}>
                    {Object.entries(ME_CLASS).map(([k,v])=>(
                      <span key={k} style={{display:'flex',alignItems:'center',gap:4}}>
                        <span style={{width:8,height:8,borderRadius:'50%',background:v.color,display:'inline-block'}}/>
                        <span style={{color:v.color,fontWeight:700,fontSize:10}}>{v.label}</span>
                      </span>
                    ))}
                  </div>
                  <MEMatrix items={menuEngineering.items}/>
                </div>

                {/* Smart Insights */}
                <div className="card">
                  <div className="card-title">💡 توصيات ذكية</div>
                  <div style={{display:'flex',flexDirection:'column',gap:8,maxHeight:320,overflowY:'auto'}}>
                    {menuEngineering.insights.length === 0 ? (
                      <div style={{textAlign:'center',color:'var(--text3)',fontSize:12,padding:20}}>لا توجد توصيات</div>
                    ) : menuEngineering.insights.map((ins,i)=>{
                      const cls = ME_CLASS[ins.cls];
                      return (
                        <div key={i} style={{
                          padding:'10px 14px',borderRadius:9,
                          background:cls.bg, border:`1px solid ${cls.color}30`,
                          display:'flex',alignItems:'flex-start',gap:10,
                        }}>
                          <span style={{fontSize:16,flexShrink:0}}>{ME_CLASS[ins.cls].label.split(' ')[0]}</span>
                          <div>
                            <div style={{fontSize:11,fontWeight:900,color:cls.color,marginBottom:2}}>{ins.name}</div>
                            <div style={{fontSize:11,color:'var(--text2)',lineHeight:1.5}}>{ins.msg}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Full table */}
              <div className="card">
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
                  <div className="card-title" style={{marginBottom:0}}>📊 تحليل الأصناف التفصيلي</div>
                  <div style={{display:'flex',gap:8}}>
                    {Object.entries(ME_CLASS).map(([k,v])=>(
                      <span key={k} style={{
                        fontSize:10,fontWeight:700,padding:'3px 8px',borderRadius:8,
                        background:v.bg, color:v.color, cursor:'pointer',
                      }}>{v.label}</span>
                    ))}
                  </div>
                </div>
                <div className="table-wrap">
                  <table style={{minWidth:800}}>
                    <thead>
                      <tr>
                        <th>الصنف</th>
                        <th>الكمية المباعة</th>
                        <th>الإيرادات</th>
                        <th>التكلفة</th>
                        <th>الربح للوحدة</th>
                        <th>هامش المساهمة</th>
                        <th>التصنيف</th>
                        <th>التوصية</th>
                      </tr>
                    </thead>
                    <tbody>
                      {menuEngineering.items.map((d,i) => {
                        const cls = ME_CLASS[d.classification];
                        return (
                          <tr key={i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                            <td className="td-main">{d.name}</td>
                            <td className="td-mono">{Math.round(d.qty)}</td>
                            <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(d.revenue)}</td>
                            <td className="td-mono" style={{color:d.hasNoCost?'var(--text3)':'inherit'}}>
                              {d.hasNoCost ? <span title="لا توجد تكلفة محددة" style={{color:'var(--accent)'}}>⚠ —</span> : fmtC(d.cost)}
                            </td>
                            <td className="td-mono" style={{color:d.profit>0?'var(--green)':'var(--red)',fontWeight:800}}>
                              {fmtC(d.profit)}
                            </td>
                            <td className="td-mono" style={{color:d.contributionMargin>0?'var(--green)':'var(--red)',fontWeight:800}}>
                              {fmtC(d.contributionMargin)}
                            </td>
                            <td>
                              <span style={{
                                padding:'3px 10px',borderRadius:9,fontSize:11,fontWeight:800,
                                background:cls.bg, color:cls.color,
                              }}>{cls.label}</span>
                            </td>
                            <td style={{fontSize:11,color:'var(--text3)',maxWidth:180,lineHeight:1.4}}>
                              {cls.tip}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ══ SlidePanel: إضافة/تعديل مبيعة ══ */}
      <SlidePanel open={panelOpen}
        onClose={()=>{setPanelOpen(false);setEditId(null);}}
        title={editId?'تعديل مبيعة':'إضافة مبيعة جديدة'}
        subtitle="// Sales Analytics Entry"
        icon="📊" width={480}>

        <div className="sp-section-title">بيانات البيع</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          {/* التاريخ */}
          <div className="sp-form-group">
            <label className="sp-label">التاريخ <span className="req">*</span></label>
            <input className={`form-input${errors.date?' error':''}`} type="date" value={form.date}
              onChange={e=>{setForm(f=>({...f,date:e.target.value}));setErrors(v=>({...v,date:''}));}}/>
            {errors.date && <div className="sp-err">⚠ {errors.date}</div>}
          </div>

          {/* الفرع */}
          <div className="sp-form-group">
            <label className="sp-label">الفرع <span className="req">*</span></label>
            <select className={`form-select${errors.branchId?' error':''}`} value={form.branchId}
              onChange={e=>{setForm(f=>({...f,branchId:e.target.value}));setErrors(v=>({...v,branchId:''}));}}>
              <option value="">-- اختر الفرع --</option>
              {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {errors.branchId && <div className="sp-err">⚠ {errors.branchId}</div>}
          </div>
        </div>

        {/* الصنف */}
        <div className="sp-form-group">
          <label className="sp-label">الصنف <span className="req">*</span></label>
          <select className="form-select" value={form.recipeId}
            onChange={e=>handleRecipeChange(e.target.value)}>
            <option value="">-- اختر من الوصفات --</option>
            {recipes.map(r=><option key={r.id} value={r.id}>{r.name} — {fmtC(r.sellingPrice)}</option>)}
          </select>
          <input className={`form-input${errors.itemName?' error':''} `} value={form.itemName}
            onChange={e=>{setForm(f=>({...f,itemName:e.target.value}));setErrors(v=>({...v,itemName:''}));}}
            placeholder="أو اكتب اسم الصنف يدوياً..."
            style={{marginTop:6}}/>
          {errors.itemName && <div className="sp-err">⚠ {errors.itemName}</div>}
        </div>

        {/* نوع البيع */}
        <div className="sp-form-group">
          <label className="sp-label">نوع البيع</label>
          <div style={{display:'flex',gap:8}}>
            {SALE_TYPES.map(t=>(
              <button key={t} type="button"
                onClick={()=>setForm(f=>({...f,saleType:t}))}
                style={{flex:1,padding:'8px 0',borderRadius:8,cursor:'pointer',fontWeight:700,fontSize:12,
                  border:`2px solid ${form.saleType===t?
                    (t==='صالة'?'var(--green)':t==='دليفري'?'var(--blue)':'var(--purple)'):
                    'var(--border2)'}`,
                  background:form.saleType===t?
                    (t==='صالة'?'rgba(16,185,129,0.1)':t==='دليفري'?'rgba(37,99,235,0.1)':'rgba(167,139,250,0.1)'):
                    'var(--surface2)',
                  color:form.saleType===t?
                    (t==='صالة'?'var(--green)':t==='دليفري'?'var(--blue)':'var(--purple)'):
                    'var(--text2)'}}>
                {t==='صالة'?'🍽 صالة':t==='دليفري'?'🛵 دليفري':'🥡 تيك أواي'}
              </button>
            ))}
          </div>
        </div>

        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0 16px'}}>
          {/* الكمية */}
          <div className="sp-form-group">
            <label className="sp-label">الكمية <span className="req">*</span></label>
            <input className={`form-input${errors.qty?' error':''}`} type="number" min="0" step="1"
              value={form.qty} placeholder="0"
              onChange={e=>{setForm(f=>({...f,qty:e.target.value}));setErrors(v=>({...v,qty:''}));}}/>
            {errors.qty && <div className="sp-err">⚠ {errors.qty}</div>}
          </div>

          {/* سعر الوحدة */}
          <div className="sp-form-group">
            <label className="sp-label">سعر الوحدة (ج.م) <span className="req">*</span></label>
            <input className={`form-input${errors.unitPrice?' error':''}`} type="number" min="0" step="0.01"
              value={form.unitPrice} placeholder="0.00"
              onChange={e=>{setForm(f=>({...f,unitPrice:e.target.value}));setErrors(v=>({...v,unitPrice:''}));}}/>
            {errors.unitPrice && <div className="sp-err">⚠ {errors.unitPrice}</div>}
          </div>
        </div>

        {/* إجمالي preview */}
        {form.qty && form.unitPrice && +form.qty>0 && +form.unitPrice>0 && (
          <div className="sp-calc-display" style={{marginBottom:14}}>
            <span className="sp-calc-label">💰 الإجمالي المحسوب</span>
            <span className="sp-calc-value">{fmtC(+form.qty * +form.unitPrice)}</span>
          </div>
        )}

        {/* ملاحظات */}
        <div className="sp-form-group">
          <label className="sp-label">ملاحظات</label>
          <input className="form-input" value={form.notes}
            onChange={e=>setForm(f=>({...f,notes:e.target.value}))}
            placeholder="مثال: عرض خاص، خصم عميل، وجبة مركبة..."/>
        </div>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{flex:1}} onClick={handleSave}>
            {editId ? '💾 حفظ التعديل' : '+ إضافة المبيعة'}
          </button>
          <button className="btn btn-ghost" onClick={()=>{setPanelOpen(false);setEditId(null);}}>إلغاء</button>
        </div>
      </SlidePanel>
    </div>
  );
}

const SalesAnalyticsSafe = withErrorBoundary(SalesAnalytics, 'SalesAnalytics');
export default SalesAnalyticsSafe;
