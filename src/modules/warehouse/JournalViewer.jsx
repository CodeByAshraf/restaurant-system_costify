/**
 * modules/warehouse/JournalViewer.jsx
 * ══════════════════════════════════════════════════════════════════
 * Inventory Journal — Preview / Post / Reverse / Reports
 *
 * Tabs:
 *   📋 القيود     — list all journal entries (draft + posted)
 *   📊 تقرير حركة — stock movement per item
 *   💰 تقييم المخزون — inventory valuation at current date
 * ══════════════════════════════════════════════════════════════════
 */
import { useState, useMemo } from 'react';
import { useShallow }        from 'zustand/react/shallow';
import { useJournalStore }   from '../../stores/useJournalStore.js';
import { useWarehouseStore } from '../../stores/useWarehouseStore.js';
import { withErrorBoundary } from '../../components/ErrorBoundary.jsx';
import { fmtC as _fmtC }    from '../../utils/helpers.js';
import {
  buildInventoryValuationReport,
  buildStockMovementReport,
  JOURNAL_STATUS,
} from '../../engine/inventoryAccountingEngine.js';
import { INVENTORY_EVENTS } from '../../engine/inventoryEvents.js';
import { inventoryReverse }  from '../../engine/inventoryService.js';

const fmtC  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2}) + ' ج.م';
const fmtN  = n => (+n||0).toLocaleString('ar-EG',{minimumFractionDigits:2});
const fmtD  = d => d ? new Date(d).toLocaleDateString('ar-EG',{year:'numeric',month:'short',day:'numeric'}) : '—';
const today = () => new Date().toISOString().slice(0,10);
const firstDay = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; };

const EVENT_LABELS = {
  [INVENTORY_EVENTS.RECEIVED]:    { icon:'📥', label:'استلام بضاعة',   color:'var(--green)'  },
  [INVENTORY_EVENTS.ISSUED]:      { icon:'📤', label:'صرف بضاعة',     color:'var(--red)'    },
  [INVENTORY_EVENTS.TRANSFERRED]: { icon:'🔄', label:'تحويل داخلي',    color:'var(--blue)'   },
  [INVENTORY_EVENTS.ADJUSTED]:    { icon:'⚖️', label:'تسوية مخزون',   color:'var(--purple)' },
};
const statusLabel = {
  [JOURNAL_STATUS.DRAFT]:    { label:'مسودة',   color:'#f5a623', bg:'rgba(245,166,35,0.1)'  },
  [JOURNAL_STATUS.POSTED]:   { label:'مُرحَّل',  color:'#10b981', bg:'rgba(16,185,129,0.1)'  },
  [JOURNAL_STATUS.REVERSED]: { label:'معكوس',   color:'#6b7280', bg:'rgba(107,114,128,0.1)' },
  [JOURNAL_STATUS.VOID]:     { label:'ملغي',    color:'#f43f5e', bg:'rgba(244,63,94,0.1)'   },
};

// ── Sub-component: Entry detail expand ───────────────────────────
function EntryLines({ entries }) {
  if (!entries?.length) return <div style={{color:'var(--text3)',fontSize:12,padding:'8px 16px'}}>لا توجد حركات محاسبية (قيد ذاكرة)</div>;
  const totalDr = entries.reduce((s,e)=>s+(e.debit||0),0);
  const totalCr = entries.reduce((s,e)=>s+(e.credit||0),0);
  const balanced = Math.abs(totalDr-totalCr)<0.01;
  return (
    <div style={{padding:'0 16px 12px',background:'var(--surface2)',borderTop:'1px solid var(--border2)'}}>
      <table style={{width:'100%',fontSize:12,borderCollapse:'collapse'}}>
        <thead>
          <tr style={{borderBottom:'1px solid var(--border2)'}}>
            <th style={{padding:'6px 8px',textAlign:'right',color:'var(--text3)',fontWeight:700}}>كود الحساب</th>
            <th style={{padding:'6px 8px',textAlign:'right',color:'var(--text3)',fontWeight:700}}>اسم الحساب</th>
            <th style={{padding:'6px 8px',textAlign:'right',color:'var(--green)',fontWeight:700}}>مدين</th>
            <th style={{padding:'6px 8px',textAlign:'right',color:'var(--red)',fontWeight:700}}>دائن</th>
            <th style={{padding:'6px 8px',textAlign:'right',color:'var(--text3)',fontWeight:700}}>بيان</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e,i)=>(
            <tr key={i} style={{borderBottom:'1px solid var(--border)',background:i%2===0?'transparent':'var(--surface)'}}>
              <td style={{padding:'5px 8px',fontFamily:'Cairo,sans-serif',fontSize:11,color:'var(--text3)'}}>{e.accountId}</td>
              <td style={{padding:'5px 8px',fontWeight:700}}>{e.accountName}</td>
              <td style={{padding:'5px 8px',fontFamily:'Cairo,sans-serif',color:'var(--green)',fontWeight:800}}>{e.debit>0?fmtC(e.debit):'—'}</td>
              <td style={{padding:'5px 8px',fontFamily:'Cairo,sans-serif',color:'var(--red)',fontWeight:800}}>{e.credit>0?fmtC(e.credit):'—'}</td>
              <td style={{padding:'5px 8px',color:'var(--text3)',fontSize:11}}>{e.note}</td>
            </tr>
          ))}
          <tr style={{borderTop:'2px solid var(--border2)',fontWeight:900}}>
            <td colSpan={2} style={{padding:'6px 8px'}}>
              {balanced
                ? <span style={{color:'var(--green)',fontSize:11}}>✓ القيد متوازن</span>
                : <span style={{color:'var(--red)',fontSize:11}}>⚠ القيد غير متوازن!</span>
              }
            </td>
            <td style={{padding:'6px 8px',fontFamily:'Cairo,sans-serif',color:'var(--green)',fontWeight:900}}>{fmtC(totalDr)}</td>
            <td style={{padding:'6px 8px',fontFamily:'Cairo,sans-serif',color:'var(--red)',fontWeight:900}}>{fmtC(totalCr)}</td>
            <td/>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// MAIN MODULE
// ══════════════════════════════════════════════════════════════════
function JournalViewer({ currentUser = 'system' }) {
  const { journalEntries, postJournalEntry, postAllDrafts } = useJournalStore(
    useShallow(s => ({
      journalEntries: s.journalEntries,
      postJournalEntry: s.postJournalEntry,
      postAllDrafts:    s.postAllDrafts,
    }))
  );
  const { inbound } = useWarehouseStore(useShallow(s => ({ inbound: s.inbound })));

  const [activeTab,   setActiveTab]   = useState('journal');
  const [expanded,    setExpanded]    = useState(new Set());
  const [dateFrom,    setDateFrom]    = useState(firstDay());
  const [dateTo,      setDateTo]      = useState(today());
  const [filterType,  setFilterType]  = useState('');
  const [filterStatus,setFilterStatus]= useState('');
  const [selItem,     setSelItem]     = useState('');
  const [reverseId,   setReverseId]   = useState(null);
  const [reverseReason,setReverseReason]=useState('');

  // ── Filtered entries ──────────────────────────────────────────
  const filtered = useMemo(() =>
    (journalEntries||[]).filter(je =>
      (!dateFrom     || je.date >= dateFrom) &&
      (!dateTo       || je.date <= dateTo) &&
      (!filterType   || je.eventType === filterType) &&
      (!filterStatus || je.status   === filterStatus)
    ).sort((a,b)=>(b.date||'').localeCompare(a.date||'')),
    [journalEntries, dateFrom, dateTo, filterType, filterStatus]
  );

  // ── KPIs ─────────────────────────────────────────────────────
  const kpi = useMemo(() => {
    const posted = filtered.filter(je=>je.status===JOURNAL_STATUS.POSTED && !je.isMemo);
    const drafts = filtered.filter(je=>je.status===JOURNAL_STATUS.DRAFT);
    const totalInventoryIn = posted
      .filter(je=>je.eventType===INVENTORY_EVENTS.RECEIVED)
      .reduce((s,je)=>s+je._totalDr,0);
    const totalCOGS = posted
      .filter(je=>je.eventType===INVENTORY_EVENTS.ISSUED)
      .reduce((s,je)=>s+je._totalDr,0);
    return { total:filtered.length, posted:posted.length, drafts:drafts.length, totalInventoryIn, totalCOGS };
  },[filtered]);

  // ── Valuation report ─────────────────────────────────────────
  const valuation = useMemo(() =>
    buildInventoryValuationReport(journalEntries||[]),
    [journalEntries]
  );

  // ── Unique items for movement filter ─────────────────────────
  const allItems = useMemo(() => {
    const map = {};
    (journalEntries||[]).forEach(je =>
      (je.items||[]).forEach(i => { map[i.itemId] = i.itemName || i.itemId; })
    );
    return Object.entries(map).map(([id,name])=>({id,name}));
  },[journalEntries]);

  // ── Stock movement for selected item ─────────────────────────
  const movement = useMemo(() => {
    if (!selItem) return null;
    return buildStockMovementReport(journalEntries||[], selItem);
  },[journalEntries, selItem]);

  const toggleExpand = id => setExpanded(s => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });

  const handleReverse = () => {
    if (!reverseId || !reverseReason.trim()) return;
    try {
      inventoryReverse(reverseId, reverseReason, currentUser);
      setReverseId(null);
      setReverseReason('');
    } catch(err) {
      alert(`خطأ في العكس: ${err.message}`);
    }
  };

  const draftCount = (journalEntries||[]).filter(je=>je.status===JOURNAL_STATUS.DRAFT).length;

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">📒 دفتر اليومية المخزنية</div>
          <div className="page-sub">// Inventory Journal — Event-Driven Double Entry</div>
        </div>
        {draftCount > 0 && (
          <button
            className="btn btn-primary"
            onClick={() => { if(window.confirm(`ترحيل ${draftCount} قيد معلق؟`)) postAllDrafts(); }}
          >
            ✅ ترحيل كل القيود المعلقة ({draftCount})
          </button>
        )}
      </div>

      {/* ── KPIs ── */}
      <div className="kpi-grid" style={{gridTemplateColumns:'repeat(5,1fr)',marginBottom:16}}>
        {[
          ['📋','إجمالي القيود',      kpi.total,            'var(--text2)',   ''],
          ['✅','قيود مُرحَّلة',        kpi.posted,           'var(--green)',   ''],
          ['⏳','قيود معلقة',          kpi.drafts,           '#f5a623',        ''],
          ['📥','إجمالي المشتريات',   fmtC(kpi.totalInventoryIn),'var(--blue)',''],
          ['📤','تكلفة المبيعات COGS', fmtC(kpi.totalCOGS),  'var(--red)',     ''],
        ].map(([icon,label,val,color])=>(
          <div key={label} className="kpi-card" style={{borderTop:`3px solid ${color}`,padding:'12px 14px'}}>
            <div style={{fontSize:20,marginBottom:4}}>{icon}</div>
            <div style={{fontSize:10,color:'var(--text3)',fontWeight:700,marginBottom:3}}>{label}</div>
            <div style={{fontSize:typeof val==='string'?15:24,fontWeight:900,color,fontFamily:'Cairo,sans-serif',lineHeight:1}}>{val}</div>
          </div>
        ))}
      </div>

      {/* ── Tabs ── */}
      <div className="tabs" style={{marginBottom:0}}>
        {[
          {id:'journal',   label:'📋 القيود اليومية'},
          {id:'movement',  label:'📊 حركة الأصناف'},
          {id:'valuation', label:'💰 تقييم المخزون'},
        ].map(t=>(
          <div key={t.id} className={`tab${activeTab===t.id?' active':''}`} onClick={()=>setActiveTab(t.id)}>
            {t.label}
          </div>
        ))}
      </div>

      {/* ══ JOURNAL TAB ══ */}
      {activeTab==='journal' && (
        <div style={{paddingTop:16}}>
          {/* Filters */}
          <div style={{background:'var(--surface)',border:'1px solid var(--border)',borderRadius:10,padding:'10px 14px',marginBottom:14,display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
            <span style={{fontSize:12,fontWeight:800,color:'var(--text3)'}}>🔍</span>
            <input type="date" className="form-input" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} style={{width:148,fontSize:12}}/>
            <span style={{fontSize:11,color:'var(--text3)'}}>←</span>
            <input type="date" className="form-input" value={dateTo} onChange={e=>setDateTo(e.target.value)} style={{width:148,fontSize:12}}/>
            <select className="form-select" value={filterType} onChange={e=>setFilterType(e.target.value)} style={{minWidth:160,fontSize:12}}>
              <option value="">كل العمليات</option>
              {Object.entries(EVENT_LABELS).map(([k,v])=><option key={k} value={k}>{v.icon} {v.label}</option>)}
            </select>
            <select className="form-select" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)} style={{minWidth:130,fontSize:12}}>
              <option value="">كل الحالات</option>
              {Object.entries(statusLabel).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
            <span style={{fontSize:11,color:'var(--text3)',fontFamily:'Cairo,sans-serif',marginRight:'auto'}}>{filtered.length} قيد</span>
          </div>

          {/* Reversal modal */}
          {reverseId && (
            <div style={{padding:'14px 16px',borderRadius:10,marginBottom:14,background:'rgba(244,63,94,0.07)',border:'1px solid rgba(244,63,94,0.3)'}}>
              <div style={{fontWeight:700,color:'var(--red)',marginBottom:8}}>↩ عكس العملية: {reverseId}</div>
              <div style={{display:'flex',gap:8}}>
                <input className="form-input" value={reverseReason} onChange={e=>setReverseReason(e.target.value)} placeholder="سبب العكس..." style={{flex:1}}/>
                <button className="btn btn-danger" onClick={handleReverse}>تأكيد العكس</button>
                <button className="btn btn-ghost" onClick={()=>{setReverseId(null);setReverseReason('');}}>إلغاء</button>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <div className="empty-state-icon">📒</div>
                <div className="empty-state-title">لا توجد قيود</div>
                <div className="empty-state-sub">قم بعمليات مخزنية لتظهر القيود هنا تلقائياً</div>
              </div>
            </div>
          ) : (
            <div className="card" style={{padding:0,overflow:'hidden'}}>
              {filtered.map((je,i)=>{
                const evLabel = EVENT_LABELS[je.eventType] || {icon:'📄',label:je.eventType,color:'var(--text2)'};
                const stLabel = statusLabel[je.status]     || {label:je.status,color:'var(--text3)',bg:'var(--surface2)'};
                const isExp   = expanded.has(je.journalId);
                return (
                  <div key={je.journalId} style={{borderBottom:'1px solid var(--border)'}}>
                    <div
                      style={{display:'flex',alignItems:'center',gap:12,padding:'12px 16px',cursor:'pointer',
                        background:i%2===0?'transparent':'var(--surface2)',
                        transition:'background 0.1s'}}
                      onClick={()=>toggleExpand(je.journalId)}
                    >
                      {/* Event type icon */}
                      <span style={{fontSize:20,flexShrink:0}}>{evLabel.icon}</span>

                      {/* Date + ID */}
                      <div style={{flexShrink:0,minWidth:110}}>
                        <div style={{fontSize:11,fontFamily:'Cairo,sans-serif',color:'var(--text3)'}}>{fmtD(je.date)}</div>
                        <div style={{fontSize:10,color:'var(--text3)',marginTop:2}}>{je.journalId}</div>
                      </div>

                      {/* Description */}
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:13,fontWeight:700,color:'var(--text1)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                          {je.description}
                        </div>
                        <div style={{display:'flex',gap:8,marginTop:3,flexWrap:'wrap'}}>
                          <span style={{fontSize:10,fontWeight:700,color:evLabel.color}}>{evLabel.label}</span>
                          {je.isMemo && <span style={{fontSize:10,color:'var(--text3)'}}>• قيد ذاكرة فقط</span>}
                          {je.invoiceNo && <span style={{fontSize:10,color:'var(--text3)'}}>• {je.invoiceNo}</span>}
                        </div>
                      </div>

                      {/* Amount */}
                      <div style={{textAlign:'left',flexShrink:0,minWidth:110}}>
                        <div style={{fontSize:14,fontWeight:900,color:'var(--accent)',fontFamily:'Cairo,sans-serif'}}>{fmtC(je._totalDr||0)}</div>
                        <div style={{fontSize:10,color:'var(--text3)',marginTop:2}}>إجمالي المدين</div>
                      </div>

                      {/* Status badge */}
                      <span style={{padding:'3px 10px',borderRadius:9,fontSize:11,fontWeight:800,flexShrink:0,
                        background:stLabel.bg,color:stLabel.color}}>{stLabel.label}</span>

                      {/* Actions */}
                      <div style={{display:'flex',gap:6,flexShrink:0}}>
                        {je.status===JOURNAL_STATUS.DRAFT && !je.isMemo && (
                          <button className="btn btn-primary btn-sm"
                            onClick={e=>{e.stopPropagation();postJournalEntry(je.journalId);}}>
                            ✅ ترحيل
                          </button>
                        )}
                        {je.status===JOURNAL_STATUS.POSTED && !je.isMemo && (
                          <button className="btn btn-danger btn-sm"
                            onClick={e=>{e.stopPropagation();setReverseId(je.transactionId);}}>
                            ↩ عكس
                          </button>
                        )}
                        <span style={{color:'var(--text3)',fontSize:16,lineHeight:1}}>{isExp?'▲':'▼'}</span>
                      </div>
                    </div>

                    {/* Expanded: journal entry lines */}
                    {isExp && <EntryLines entries={je.entries}/>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══ MOVEMENT TAB ══ */}
      {activeTab==='movement' && (
        <div style={{paddingTop:16}}>
          <div className="card">
            <div className="card-title">📊 حركة صنف</div>
            <select className="form-select" value={selItem} onChange={e=>setSelItem(e.target.value)} style={{marginBottom:14}}>
              <option value="">-- اختر الصنف --</option>
              {allItems.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
            </select>

            {movement ? (
              <>
                <div className="kpi-grid" style={{gridTemplateColumns:'repeat(3,1fr)',marginBottom:14}}>
                  <div className="kpi-card" style={{borderTop:'3px solid var(--green)'}}>
                    <div style={{fontSize:11,color:'var(--text3)',marginBottom:3}}>إجمالي الوارد</div>
                    <div style={{fontSize:22,fontWeight:900,color:'var(--green)',fontFamily:'Cairo,sans-serif'}}>{fmtN(movement.totalIn)}</div>
                  </div>
                  <div className="kpi-card" style={{borderTop:'3px solid var(--red)'}}>
                    <div style={{fontSize:11,color:'var(--text3)',marginBottom:3}}>إجمالي الصادر</div>
                    <div style={{fontSize:22,fontWeight:900,color:'var(--red)',fontFamily:'Cairo,sans-serif'}}>{fmtN(movement.totalOut)}</div>
                  </div>
                  <div className="kpi-card" style={{borderTop:`3px solid ${movement.netQty>=0?'var(--blue)':'var(--red)'}`}}>
                    <div style={{fontSize:11,color:'var(--text3)',marginBottom:3}}>صافي الكمية</div>
                    <div style={{fontSize:22,fontWeight:900,color:movement.netQty>=0?'var(--blue)':'var(--red)',fontFamily:'Cairo,sans-serif'}}>{fmtN(movement.netQty)}</div>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr>
                      <th>التاريخ</th><th>العملية</th><th>البيان</th>
                      <th>وارد</th><th>صادر</th><th>القيمة</th><th>الحالة</th>
                    </tr></thead>
                    <tbody>
                      {movement.rows.map((r,i)=>{
                        const evL = EVENT_LABELS[r.eventType]||{icon:'📄',label:r.eventType,color:'var(--text2)'};
                        return (
                          <tr key={i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                            <td className="td-mono">{fmtD(r.date)}</td>
                            <td><span style={{color:evL.color,fontWeight:700,fontSize:12}}>{evL.icon} {evL.label}</span></td>
                            <td style={{fontSize:12}}>{r.description}</td>
                            <td className="td-mono" style={{color:'var(--green)',fontWeight:800}}>{r.qtyIn>0?fmtN(r.qtyIn):'—'}</td>
                            <td className="td-mono" style={{color:'var(--red)',fontWeight:800}}>{r.qtyOut>0?fmtN(r.qtyOut):'—'}</td>
                            <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(r.amount)}</td>
                            <td>
                              <span style={{fontSize:10,padding:'2px 8px',borderRadius:8,
                                background:statusLabel[r.status]?.bg,color:statusLabel[r.status]?.color,fontWeight:700}}>
                                {statusLabel[r.status]?.label||r.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div style={{textAlign:'center',color:'var(--text3)',padding:30,fontSize:13}}>اختر صنفاً لعرض حركته</div>
            )}
          </div>
        </div>
      )}

      {/* ══ VALUATION TAB ══ */}
      {activeTab==='valuation' && (
        <div style={{paddingTop:16}}>
          <div className="card">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
              <div className="card-title" style={{marginBottom:0}}>💰 تقييم المخزون (WAC)</div>
              <div style={{fontSize:18,fontWeight:900,color:'var(--accent)',fontFamily:'Cairo,sans-serif'}}>
                {fmtC(valuation.totalValue)}
              </div>
            </div>
            {valuation.items.length === 0 ? (
              <div style={{textAlign:'center',color:'var(--text3)',padding:30}}>لا توجد بيانات كافية لتقييم المخزون</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr>
                    <th>الصنف</th><th>الكمية الحالية</th><th>متوسط التكلفة (WAC)</th>
                    <th>قيمة المخزون</th><th>النسبة</th>
                  </tr></thead>
                  <tbody>
                    {valuation.items
                      .sort((a,b)=>b.stockValue-a.stockValue)
                      .map((item,i)=>(
                        <tr key={i} style={{background:i%2===0?'transparent':'var(--surface2)'}}>
                          <td className="td-main">{item.itemName}</td>
                          <td className="td-mono">{fmtN(item.totalQty)}</td>
                          <td className="td-mono">{fmtC(item.avgCost)}</td>
                          <td className="td-mono" style={{color:'var(--accent)',fontWeight:800}}>{fmtC(item.stockValue)}</td>
                          <td>
                            <div style={{display:'flex',alignItems:'center',gap:6}}>
                              <div style={{flex:1,background:'var(--surface2)',borderRadius:3,height:5,overflow:'hidden',minWidth:60}}>
                                <div style={{width:`${valuation.totalValue>0?(item.stockValue/valuation.totalValue*100):0}%`,background:'var(--accent)',height:'100%'}}/>
                              </div>
                              <span style={{fontSize:10,fontFamily:'Cairo,sans-serif',color:'var(--text3)',minWidth:36}}>
                                {valuation.totalValue>0?((item.stockValue/valuation.totalValue*100).toFixed(1))+'%':'0%'}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                  <tfoot>
                    <tr style={{background:'var(--surface2)',fontWeight:900}}>
                      <td className="td-main" colSpan={3}>إجمالي قيمة المخزون</td>
                      <td className="td-mono" style={{color:'var(--accent)',fontSize:15,fontWeight:900}}>{fmtC(valuation.totalValue)}</td>
                      <td>100%</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(JournalViewer, 'JournalViewer');
