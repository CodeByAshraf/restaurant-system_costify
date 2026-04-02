import { useState, useMemo } from 'react';
import { openPrintWindow } from '../utils/printUtils';
import { withErrorBoundary } from '../components/ErrorBoundary';

const ACTION_COLORS = {
  create:  { bg: "rgba(31,212,160,0.12)", color: "#1fd4a0", label: "إنشاء" },
  update:  { bg: "rgba(91,164,245,0.12)", color: "#5ba4f5", label: "تعديل" },
  delete:  { bg: "rgba(240,82,82,0.12)",  color: "#f05252", label: "حذف"   },
  finance: { bg: "rgba(245,166,35,0.12)", color: "#f5a623", label: "مالي"  },
};

const MODULE_ICONS = {
  items: "📦", recipes: "📋", purchases: "🛒", sales: "💰", waste: "🗑️",
  transfers: "🔄", balances: "⚖️", suppliers: "🏭", expenses: "💸",
  hr: "👥", payroll: "💳", loans: "🤝", cashsales: "🏪",
  treasury: "🏦", shortover: "📊", branches: "🏢",
};

function ActivityLog({ logs = [], currentUser, branches }) {
  const [filterUser,   setFilterUser]   = useState("");
  const [filterModule, setFilterModule] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [filterStart,  setFilterStart]  = useState("");
  const [filterEnd,    setFilterEnd]    = useState("");
  const [search,       setSearch]       = useState("");

  // جمع قيم فريدة للفلاتر
  const allUsers   = useMemo(() => [...new Set(logs.map(l => l.userName))], [logs]);
  const allModules = useMemo(() => [...new Set(logs.map(l => l.module))],   [logs]);

  // تطبيق الفلاتر
  const filtered = useMemo(() => logs.filter(l => {
    if (filterUser   && l.userName !== filterUser)                       return false;
    if (filterModule && l.module   !== filterModule)                     return false;
    if (filterAction && l.action   !== filterAction)                     return false;
    if (filterStart  && l.dateISO  <  filterStart)                      return false;
    if (filterEnd    && l.dateISO  >  filterEnd)                        return false;
    if (search) {
      const q = search.toLowerCase();
      if (!l.description?.toLowerCase().includes(q) &&
          !l.userName?.toLowerCase().includes(q)     &&
          !l.moduleAr?.includes(search)              &&
          !l.recordId?.toLowerCase().includes(q))    return false;
    }
    return true;
  }), [logs, filterUser, filterModule, filterAction, filterStart, filterEnd, search]);

  const clearFilters = () => {
    setFilterUser(""); setFilterModule(""); setFilterAction("");
    setFilterStart(""); setFilterEnd(""); setSearch("");
  };
  const hasFilters = filterUser || filterModule || filterAction || filterStart || filterEnd || search;

  // ── Export Excel (CSV) ──
  const exportCSV = () => {
    const header = ["رقم السجل","التاريخ","الوقت","المستخدم","الوحدة","الإجراء","رقم السجل المرتبط","الوصف","الجهاز","المتصفح"];
    const rows   = filtered.map(l => [
      l.id, l.date, l.time, l.userName, l.moduleAr, l.actionAr,
      l.recordId, l.description, l.device, l.browser
    ]);
    const bom = "\uFEFF";
    const csv = bom + [header, ...rows].map(r => r.map(v => `"${(v||"").replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `activity-log-${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  // ── Print/PDF ──
  const handlePrint = () => {
    const rowsHtml = filtered.map(l => {
      const ac = ACTION_COLORS[l.action] || ACTION_COLORS.finance;
      return `<tr>
        <td style="font-size:11px;color:#888;font-family:'Cairo',sans-serif">${l.id}</td>
        <td style="white-space:nowrap;font-size:11px">${l.date}<br/><span style="color:#888;font-size:10px">${l.time}</span></td>
        <td style="font-weight:800;font-size:12px">${l.userName}</td>
        <td>${MODULE_ICONS[l.module]||""} ${l.moduleAr}</td>
        <td><span style="background:${ac.bg};color:${ac.color};padding:2px 10px;border-radius:12px;font-weight:800;font-size:11px;white-space:nowrap">${l.actionAr}</span></td>
        <td style="font-size:12px;max-width:280px">${l.description}</td>
        <td style="font-size:11px;color:#888;font-family:'Cairo',sans-serif">${l.recordId}</td>
      </tr>`;
    }).join("");

    const body = `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px">
        ${[
          ["إجمالي السجلات", logs.length],
          ["المعروض",         filtered.length],
          ["إنشاء",           filtered.filter(l=>l.action==="create").length],
          ["تعديل",           filtered.filter(l=>l.action==="update").length],
          ["حذف",             filtered.filter(l=>l.action==="delete").length],
          ["مالي",            filtered.filter(l=>l.action==="finance").length],
        ].map(([lbl,val]) =>
          `<div style="background:#f9f9f9;border:1px solid #ddd;border-radius:8px;padding:12px;text-align:center">
            <div style="font-size:11px;color:#555;font-weight:700;margin-bottom:6px">${lbl}</div>
            <div style="font-size:20px;font-weight:900">${val}</div>
          </div>`
        ).join("")}
      </div>
      <table>
        <thead><tr>
          <th>رقم</th><th>التاريخ والوقت</th><th>المستخدم</th><th>الوحدة</th>
          <th>الإجراء</th><th>الوصف</th><th>رقم السجل</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
    openPrintWindow("سجل نشاط المستخدمين", "", body, "normal");
  };

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">📋 سجل نشاط المستخدمين</div>
          <div className="page-sub">تتبع كامل لجميع الإجراءات — للمراجعة والشفافية والمساءلة</div>
        </div>
        <div className="flex-gap">
          <button onClick={exportCSV} className="btn btn-ghost btn-sm" title="تصدير Excel">
            ⬇ Excel
          </button>

        </div>
      </div>

      {/* ── KPI strip ── */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(6,1fr)", gap:10, marginBottom:14 }}>
        {[
          ["إجمالي السجلات", logs.length,                                  "var(--text1)"],
          ["إنشاء",          logs.filter(l=>l.action==="create").length,    "#1fd4a0"],
          ["تعديل",          logs.filter(l=>l.action==="update").length,    "#5ba4f5"],
          ["حذف",            logs.filter(l=>l.action==="delete").length,    "#f05252"],
          ["مالي",           logs.filter(l=>l.action==="finance").length,   "#f5a623"],
          ["المعروض",        filtered.length,                               "var(--accent)"],
        ].map(([lbl, val, clr]) => (
          <div key={lbl} className="card" style={{ padding:"12px 14px", textAlign:"center" }}>
            <div style={{ fontSize:11, color:"var(--text3)", fontWeight:700, marginBottom:4 }}>{lbl}</div>
            <div style={{ fontSize:20, fontWeight:900, color:clr, fontFamily:"'Cairo',sans-serif" }}>{val}</div>
          </div>
        ))}
      </div>

      {/* ── Filters ── */}
      <div style={{
        background:"var(--surface2)", border:"1px solid var(--border)",
        borderRadius:10, padding:"12px 14px", marginBottom:14,
        display:"flex", gap:10, flexWrap:"wrap", alignItems:"center"
      }}>
        {/* بحث حر */}
        <div style={{ position:"relative", flex:"1 1 180px", minWidth:160 }}>
          <span style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", fontSize:13, color:"var(--text3)" }}>🔍</span>
          <input className="form-input" placeholder="بحث في الوصف..." value={search}
            onChange={e=>setSearch(e.target.value)} style={{ paddingRight:34, fontSize:12 }} />
        </div>

        {/* المستخدم */}
        <select className="form-input" value={filterUser} onChange={e=>setFilterUser(e.target.value)}
          style={{ flex:"0 0 140px", fontSize:12 }}>
          <option value="">كل المستخدمين</option>
          {allUsers.map(u => <option key={u} value={u}>{u}</option>)}
        </select>

        {/* الوحدة */}
        <select className="form-input" value={filterModule} onChange={e=>setFilterModule(e.target.value)}
          style={{ flex:"0 0 150px", fontSize:12 }}>
          <option value="">كل الوحدات</option>
          {allModules.map(m => <option key={m} value={m}>{MODULE_ICONS[m]||""} {m}</option>)}
        </select>

        {/* الإجراء */}
        <select className="form-input" value={filterAction} onChange={e=>setFilterAction(e.target.value)}
          style={{ flex:"0 0 130px", fontSize:12 }}>
          <option value="">كل الإجراءات</option>
          <option value="create">إنشاء</option>
          <option value="update">تعديل</option>
          <option value="delete">حذف</option>
          <option value="finance">مالي</option>
        </select>

        {/* نطاق التاريخ */}
        <input type="date" className="form-input" value={filterStart}
          onChange={e=>setFilterStart(e.target.value)}
          style={{ flex:"0 0 140px", fontSize:12, direction:"ltr" }} />
        <span style={{ color:"var(--text3)", fontSize:12 }}>←</span>
        <input type="date" className="form-input" value={filterEnd}
          onChange={e=>setFilterEnd(e.target.value)}
          style={{ flex:"0 0 140px", fontSize:12, direction:"ltr" }} />

        {hasFilters && (
          <button className="btn btn-ghost btn-sm" onClick={clearFilters} style={{ fontSize:11, whiteSpace:"nowrap" }}>
            ✕ مسح الفلاتر
          </button>
        )}

        <span style={{ marginRight:"auto", fontSize:11, color:"var(--text3)", fontFamily:"'Cairo',sans-serif" }}>
          {filtered.length} / {logs.length} سجل
        </span>
      </div>

      {/* ── جدول السجلات ── */}
      <div className="card" style={{ padding:0 }}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width:100 }}>رقم السجل</th>
                <th style={{ width:130 }}>التاريخ</th>
                <th style={{ width:80  }}>الوقت</th>
                <th style={{ width:110 }}>المستخدم</th>
                <th style={{ width:120 }}>الوحدة</th>
                <th style={{ width:90  }}>الإجراء</th>
                <th>الوصف</th>
                <th style={{ width:110 }}>رقم السجل</th>
                <th style={{ width:100 }}>الجهاز</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign:"center", padding:40, color:"var(--text3)" }}>
                    {logs.length === 0
                      ? "لا توجد سجلات بعد — ستظهر هنا عند تنفيذ أي إجراء في النظام"
                      : "لا توجد نتائج تطابق الفلاتر المحددة"}
                  </td>
                </tr>
              )}
              {filtered.map((l, idx) => {
                const ac = ACTION_COLORS[l.action] || ACTION_COLORS.finance;
                return (
                  <tr key={l.id} style={{ opacity: idx === 0 && logs[0]?.id === l.id ? 1 : undefined }}>
                    <td className="td-code" style={{ fontSize:10, color:"var(--text3)" }}>{l.id}</td>
                    <td style={{ fontSize:12 }}>{l.date}</td>
                    <td className="td-mono" style={{ fontSize:11, color:"var(--text3)" }}>{l.timeISO}</td>
                    <td style={{ fontWeight:700, fontSize:13 }}>
                      <span style={{
                        display:"inline-flex", alignItems:"center", gap:5,
                        background:"var(--surface2)", borderRadius:20, padding:"2px 10px"
                      }}>
                        👤 {l.userName}
                      </span>
                    </td>
                    <td style={{ fontSize:12 }}>
                      {MODULE_ICONS[l.module] || "📌"} {l.moduleAr}
                    </td>
                    <td>
                      <span style={{
                        background: ac.bg, color: ac.color,
                        padding:"3px 10px", borderRadius:12,
                        fontWeight:800, fontSize:11, whiteSpace:"nowrap"
                      }}>
                        {l.actionAr}
                      </span>
                    </td>
                    <td style={{ fontSize:12, maxWidth:320 }}>{l.description}</td>
                    <td className="td-code" style={{ fontSize:11 }}>{l.recordId}</td>
                    <td style={{ fontSize:11, color:"var(--text3)" }}>{l.browser} / {l.device}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ملاحظة للقراءة فقط */}
      <div style={{
        marginTop:12, padding:"8px 14px", background:"rgba(240,82,82,0.07)",
        border:"1px solid rgba(240,82,82,0.2)", borderRadius:8,
        fontSize:11, color:"var(--red)", display:"flex", alignItems:"center", gap:8
      }}>
        🔒 سجل النشاط للقراءة فقط — لا يمكن تعديل أو حذف أي سجل · مرئي لمديري النظام فقط
      </div>
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const ActivityLogSafe = withErrorBoundary(ActivityLog, 'ActivityLog');
export default ActivityLogSafe;
