// دوال الطباعة وبناء HTML


// ── بناء HTML للتقارير ──────────────────────────────────────
function buildReportHtml(type, calc, items, recipes, purchases, sales, waste, transfers, balances, branches, suppliers, branchFilter, cashSales, expenses, employees, loans, payroll, otherIncome = [], supplierPayments = [], departments = [], deptTransfers = []) {
  const f2  = (n,d=2)  => (n||0).toLocaleString("ar-EG",{minimumFractionDigits:d,maximumFractionDigits:d});
  const fc  = n        => f2(n,2) + " ج.م";
  // البيانات بتيجي جاهزة مفلترة من الموديول — استخدمها مباشرة
  const fp  = purchases;
  const fs  = sales;
  const fw  = waste;
  const ft  = transfers;
  const th  = cols     => "<thead><tr>" + cols.map(h=>"<th>"+h+"</th>").join("") + "</tr></thead>";
  const td  = (v,cls)  => "<td"+(cls?' style="color:'+cls+';font-weight:700"':"")+">"+( v ?? "—")+"</td>";
  const tbl = (cols,rows,foot) => "<table>"+th(cols)+"<tbody>"+rows+(foot||"")+"</tbody></table>";

  if (type === "dashboard") {
    // ── Dashboard summary — KPIs + top recipes + recent sales ─────────────────
    const rr           = calc?.reportRows || [];
    const totalRevenue = calc?.totalRevenue || 0;
    const totalTheo    = calc?.totalTheoConsumptionVal || 0;
    const grossProfit  = calc?.grossProfit || 0;
    const foodCostPct  = calc?.foodCostPct || 0;
    const totalWaste   = calc?.totalWasteCost || 0;
    const totalVariance= calc?.totalVarianceVal || 0;

    const kpiCards = [
      ["💰 إجمالي الإيرادات",   fc(totalRevenue),              "#16a34a", "#f0fff4", "#86efac"],
      ["🍽️ إجمالي الربح",       fc(grossProfit),               grossProfit>=0?"#16a34a":"#c0392b", grossProfit>=0?"#f0fff4":"#fff5f5", grossProfit>=0?"#86efac":"#fca5a5"],
      ["% تكلفة الطعام",        f2(foodCostPct,1)+"%",          foodCostPct>35?"#c0392b":foodCostPct>30?"#d97706":"#16a34a", "#f9fafb", "#e5e7eb"],
      ["📦 الاستهلاك النظري",   fc(totalTheo),                 "#374151", "#f9fafb", "#e5e7eb"],
      ["🗑️ قيمة الهدر",         fc(totalWaste),                "#d97706", "#fffbeb", "#fcd34d"],
      ["📊 إجمالي الانحراف",    (totalVariance>=0?"+":"")+fc(totalVariance), totalVariance<0?"#c0392b":"#16a34a", totalVariance<0?"#fff5f5":"#f0fff4", totalVariance<0?"#fca5a5":"#86efac"],
    ].map(([l,v,c,bg,br]) =>
      '<div style="background:'+bg+';border:1.5px solid '+br+';border-radius:10px;padding:16px;text-align:center">'+
      '<div style="font-size:13px;color:#555;font-weight:700;margin-bottom:6px">'+l+'</div>'+
      '<div style="font-size:22px;font-weight:900;color:'+c+'">'+v+'</div>'+
      '</div>'
    ).join("");

    const kpiHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px">' + kpiCards + '</div>';

    // top recipes by revenue
    const recRows = recipes.slice(0,10).map(r => {
      const rc = calc?.recipeCosts?.[r.id];
      return "<tr>"
        +"<td style='padding:9px 12px;font-weight:800'>"+r.name+"</td>"
        +"<td style='padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:700;color:#16a34a'>"+fc(r.sellingPrice)+"</td>"
        +"<td style='padding:9px 12px;text-align:center;font-family:'Cairo',sans-serif;font-weight:700;color:#d97706'>"+fc(rc?.stdCost||0)+"</td>"
        +"<td style='padding:9px 12px;text-align:center;font-weight:800;color:"+(rc?.foodCostPct>35?"#c0392b":rc?.foodCostPct>30?"#d97706":"#16a34a")+"'>"+f2(rc?.foodCostPct||0,1)+"%</td>"
        +"</tr>";
    }).join("");

    const recHtml = recipes.length > 0
      ? '<div class="section-title" style="font-size:15px">🍽️ تكاليف الوصفات' +
        '</div><table style="width:100%;border-collapse:collapse;margin-bottom:20px">' +
        '<thead><tr style="background:#f9fafb">' +
        ['الوصفة','سعر البيع','تكلفة الطعام','% التكلفة'].map(h=>
          '<th style="padding:9px 12px;text-align:right;font-size:13px;font-weight:800;border-bottom:2px solid #e5e7eb">'+h+'</th>'
        ).join("")+'</tr></thead><tbody>'+recRows+'</tbody></table>'
      : "";

    // variance summary
    const shortCount = rr.filter(r=>r.status==="قصور").length;
    const overCount  = rr.filter(r=>r.status==="زيادة").length;
    const stockHtml  = rr.length > 0
      ? '<div class="section-title" style="font-size:15px">📦 ملخص المخزون</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px">' +
        [
          ["أصناف مطابقة", rr.length-shortCount-overCount, "#374151"],
          ["أصناف قصور",   shortCount,                      "#c0392b"],
          ["أصناف زيادة",  overCount,                       "#16a34a"],
        ].map(([l,v,c]) =>
          '<div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:12px;text-align:center">' +
          '<div style="font-size:12px;color:#6b7280;margin-bottom:4px">'+l+'</div>' +
          '<div style="font-size:20px;font-weight:900;color:'+c+'">'+v+'</div></div>'
        ).join("")+'</div>'
      : "";

    return kpiHtml + recHtml + stockHtml;
  }

  if (type === "shortover") {
    const sn  = v => (isFinite(+v) ? +v : 0);
    const f2  = (n,d=2) => sn(n).toLocaleString("ar-EG",{minimumFractionDigits:d,maximumFractionDigits:d});
    const fc  = n => f2(n,2) + " ج.م";
    const rr  = calc?.reportRows || [];

    // ── Palette هادية للعين ──────────────────────────────────────
    const P = {
      navy:    '#1e3a5f',  // العنوان الرئيسي
      blue:    '#2563eb',  // تحويلات الفروع
      purple:  '#6d28d9',  // تحويلات الأقسام
      red:     '#dc2626',  // قصور
      green:   '#16a34a',  // زيادة
      amber:   '#d97706',  // هدر / تحذير
      slate:   '#475569',  // نص ثانوي
      border:  '#e2e8f0',  // حدود خفيفة
      stripe:  '#f8fafc',  // تظليل صفوف بديلة
      white:   '#ffffff',
    };

    // ── حساب الأرقام الكلية ──────────────────────────────────────
    const totalShortVal  = rr.filter(r=>r.status==="قصور").reduce((s,r)=>s+Math.abs(sn(r.varianceVal)),0);
    const totalOverVal   = rr.filter(r=>r.status==="زيادة").reduce((s,r)=>s+sn(r.varianceVal),0);
    const totalTheo      = rr.reduce((s,r)=>s+sn(r.theoConsumptionVal),0);
    const totalVariance  = rr.reduce((s,r)=>s+sn(r.varianceVal),0);
    const variancePct    = totalTheo>0 ? (Math.abs(totalVariance)/totalTheo*100).toFixed(1) : "0.0";
    const shortCount     = rr.filter(r=>r.status==="قصور").length;
    const overCount      = rr.filter(r=>r.status==="زيادة").length;

    // ── تجميع حسب القسم ──────────────────────────────────────────
    const deptMap = {};
    (departments||[]).forEach(d => { deptMap[d.id] = {dept:d, rows:[]}; });
    rr.forEach(r => {
      const key = r.consumptionDeptId || '__none__';
      if (!deptMap[key]) deptMap[key] = {
        dept: key==='__none__' ? null : {id:key,name:r.consumptionDeptName||key},
        rows: [],
      };
      deptMap[key].rows.push(r);
    });
    const deptGroups = Object.values(deptMap)
      .filter(g=>g.rows.length>0)
      .sort((a,b)=>(!a.dept&&b.dept)?1:(a.dept&&!b.dept)?-1:0);

    // ── CSS مشترك ──────────────────────────────────────────────────
    const css = `
      @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap');
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:'Cairo',system-ui,sans-serif;direction:rtl;color:#1e293b;
           background:#f8fafc;font-size:12px;line-height:1.5}
      .page{background:#fff;max-width:1050px;margin:0 auto;padding:28px 32px;
            box-shadow:0 1px 3px rgba(0,0,0,.08)}
      /* Header */
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;
           padding-bottom:16px;border-bottom:2px solid ${P.navy};margin-bottom:20px}
      .logo{font-size:11px;font-weight:900;color:${P.navy};letter-spacing:.5px;
            font-family:'Cairo',sans-serif;opacity:.7}
      .hdr-title{font-size:20px;font-weight:900;color:${P.navy};margin:4px 0}
      .hdr-sub{font-size:11px;color:${P.slate};margin-top:2px}
      /* KPI strip */
      .kpi-strip{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:20px}
      .kpi{border-radius:8px;padding:12px 10px;text-align:center;border:1px solid ${P.border}}
      .kpi-lbl{font-size:10px;font-weight:700;color:${P.slate};margin-bottom:4px}
      .kpi-val{font-size:16px;font-weight:900;font-family:'Cairo',sans-serif}
      /* Dept block */
      .dept-block{margin-bottom:24px;border:1px solid ${P.border};border-radius:10px;
                  overflow:hidden;page-break-inside:avoid}
      .dept-hdr{padding:10px 16px;display:flex;justify-content:space-between;align-items:center;
                background:#f1f5f9;border-bottom:1px solid ${P.border}}
      .dept-name{font-size:14px;font-weight:900;color:${P.navy}}
      .dept-chips{display:flex;gap:10px;align-items:center}
      .chip{padding:2px 10px;border-radius:12px;font-size:10px;font-weight:800;
            font-family:'Cairo',sans-serif}
      .chip-red{background:#fef2f2;color:${P.red};border:1px solid #fca5a5}
      .chip-grn{background:#f0fdf4;color:${P.green};border:1px solid #86efac}
      .chip-slate{background:#f1f5f9;color:${P.slate};border:1px solid ${P.border}}
      /* KPI row per dept */
      .dept-kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:10px 14px;
                background:#fafafa;border-bottom:1px solid ${P.border}}
      .dk{border-radius:6px;padding:8px;text-align:center;border:1px solid ${P.border}}
      .dk-lbl{font-size:9px;font-weight:700;color:${P.slate};margin-bottom:3px}
      .dk-val{font-size:13px;font-weight:900;font-family:'Cairo',sans-serif}
      /* Table */
      table{width:100%;border-collapse:collapse;font-size:11px}
      thead tr{background:#f1f5f9}
      .grp-hdr-blue{background:${P.blue}!important;color:#fff!important}
      .grp-hdr-purple{background:${P.purple}!important;color:#fff!important}
      th{padding:8px 10px;text-align:right;font-weight:800;font-size:10px;
         border:1px solid ${P.border};white-space:nowrap;color:${P.slate}}
      td{padding:7px 10px;border:1px solid ${P.border};
         font-family:'Cairo',sans-serif;font-size:11px;vertical-align:middle}
      .td-name{font-family:'Cairo',sans-serif;font-weight:700;font-size:12px;
               color:${P.navy};font-family:'Cairo',sans-serif}
      .td-num{text-align:right;font-size:11px}
      .td-dash{text-align:center;color:#cbd5e1;font-size:14px}
      .row-short{background:#fef2f2}
      .row-over{background:#f0fdf4}
      .row-alt{background:${P.stripe}}
      .totals-row td{background:#f1f5f9!important;font-weight:900;
                     border-top:2px solid ${P.border}!important}
      .badge{display:inline-block;padding:2px 8px;border-radius:10px;
             font-size:10px;font-weight:800;font-family:'Cairo',sans-serif}
      .badge-short{background:#fef2f2;color:${P.red};border:1px solid #fca5a5}
      .badge-over{background:#f0fdf4;color:${P.green};border:1px solid #86efac}
      .badge-ok{background:#f1f5f9;color:${P.slate};border:1px solid ${P.border}}
      /* print */
      @media print{
        body{background:#fff}.page{box-shadow:none;padding:16px 20px}
        @page{margin:8mm 10mm;size:A4 landscape}
        .no-print{display:none}
      }
    `;

    // ── Header HTML ─────────────────────────────────────────────
    const hdrHtml = `
      <div class="hdr">
        <div>
          <div class="logo">O-CASH ERP v5.0</div>
          <div class="hdr-title">📊 تقرير القصور والزيادة</div>
          <div class="hdr-sub">
            ${rr.length} صنف &nbsp;|&nbsp;
            ${deptGroups.length} قسم &nbsp;|&nbsp;
            طُبع: ${new Date().toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'})}
          </div>
        </div>
        <div style="text-align:left">
          <div style="font-size:10px;color:${P.slate};line-height:1.8">
            <div style="font-size:28px;text-align:center;margin-bottom:4px">
              ${totalVariance<0?'🔴':totalVariance>0?'🟢':'✅'}
            </div>
            <div style="font-size:11px;font-weight:900;color:${totalVariance<0?P.red:totalVariance>0?P.green:P.slate};text-align:center">
              ${totalVariance>=0?'+':''}${fc(totalVariance)}
            </div>
          </div>
        </div>
      </div>`;

    // ── KPI Strip ────────────────────────────────────────────────
    const kpiStripHtml = `
      <div class="kpi-strip">
        <div class="kpi" style="background:#fef2f2;border-color:#fca5a5">
          <div class="kpi-lbl">أصناف القصور</div>
          <div class="kpi-val" style="color:${P.red}">${shortCount}</div>
        </div>
        <div class="kpi" style="background:#fef2f2;border-color:#fca5a5">
          <div class="kpi-lbl">قيمة القصور</div>
          <div class="kpi-val" style="color:${P.red};font-size:13px">${fc(totalShortVal)}</div>
        </div>
        <div class="kpi" style="background:#f0fdf4;border-color:#86efac">
          <div class="kpi-lbl">أصناف الزيادة</div>
          <div class="kpi-val" style="color:${P.green}">${overCount}</div>
        </div>
        <div class="kpi" style="background:#f0fdf4;border-color:#86efac">
          <div class="kpi-lbl">قيمة الزيادة</div>
          <div class="kpi-val" style="color:${P.green};font-size:13px">${fc(totalOverVal)}</div>
        </div>
        <div class="kpi" style="background:#fffbeb;border-color:#fcd34d">
          <div class="kpi-lbl">استهلاك نظري</div>
          <div class="kpi-val" style="color:${P.amber};font-size:13px">${fc(totalTheo)}</div>
        </div>
        <div class="kpi" style="background:#f1f5f9;border-color:${P.border}">
          <div class="kpi-lbl">نسبة الانحراف</div>
          <div class="kpi-val" style="color:${totalVariance<0?P.red:totalVariance>0?P.green:P.slate}">${variancePct}%</div>
        </div>
      </div>`;

    // ── دالة بناء جدول قسم واحد ──────────────────────────────────
    const buildDeptBlock = (dept, rows) => {
      const deptName   = dept ? dept.name : 'بدون قسم';
      const dShort     = rows.filter(r=>r.status==="قصور");
      const dOver      = rows.filter(r=>r.status==="زيادة");
      const dShortVal  = dShort.reduce((s,r)=>s+Math.abs(sn(r.varianceVal)),0);
      const dOverVal   = dOver.reduce((s,r)=>s+sn(r.varianceVal),0);
      const dTheo      = rows.reduce((s,r)=>s+sn(r.theoConsumptionVal),0);
      const dVariance  = rows.reduce((s,r)=>s+sn(r.varianceVal),0);
      const dAvail     = rows.reduce((s,r)=>s+sn(r.availableVal),0);
      const dVarPct    = dTheo>0?(Math.abs(dVariance)/dTheo*100).toFixed(1):"0.0";

      // KPI mini-row
      const deptKpiHtml = `
        <div class="dept-kpi">
          <div class="dk" style="background:#fef2f2;border-color:#fca5a5">
            <div class="dk-lbl">القصور</div>
            <div class="dk-val" style="color:${P.red}">${fc(dShortVal)}</div>
          </div>
          <div class="dk" style="background:#f0fdf4;border-color:#86efac">
            <div class="dk-lbl">الزيادة</div>
            <div class="dk-val" style="color:${P.green}">${fc(dOverVal)}</div>
          </div>
          <div class="dk" style="background:#fffbeb;border-color:#fcd34d">
            <div class="dk-lbl">الاستهلاك النظري</div>
            <div class="dk-val" style="color:${P.amber}">${fc(dTheo)}</div>
          </div>
          <div class="dk">
            <div class="dk-lbl">نسبة الانحراف</div>
            <div class="dk-val" style="color:${dVariance<0?P.red:dVariance>0?P.green:P.slate}">${dVarPct}%</div>
          </div>
        </div>`;

      // Table rows
      const tableRows = rows.map((r,i) => {
        const isShort = r.status==="قصور";
        const isOver  = r.status==="زيادة";
        const cls     = isShort?"row-short":isOver?"row-over":i%2===1?"row-alt":"";
        const vColor  = isShort?P.red:isOver?P.green:P.slate;
        const vPct    = Math.max(sn(r.theoConsumptionVal),sn(r.availableVal))>0
          ? (Math.abs(sn(r.varianceVal))/Math.max(sn(r.theoConsumptionVal),sn(r.availableVal))*100).toFixed(1)+"%"
          : "—";
        const badge   = isShort
          ? "<span class='badge badge-short'>🔴 قصور</span>"
          : isOver
          ? "<span class='badge badge-over'>🟢 زيادة</span>"
          : "<span class='badge badge-ok'>✅ مطابق</span>";
        const qCell = (v,col) => {
          if(!v || Math.abs(sn(v))<0.001) return `<td class="td-dash">—</td>`;
          return `<td class="td-num" style="color:${col}">${sn(v)>0?"+":""}${f2(v,2)}</td>`;
        };
        return `<tr class="${cls}">
          <td class="td-name">${r.name||''}<br><span style="font-size:9px;color:${P.slate};font-weight:400">${r.uom||''}</span></td>
          <td class="td-num">${f2(r.openQty,2)}</td>
          <td class="td-num">${f2(r.purchQty,2)}</td>
          ${qCell(r.transInQty,  P.blue)}
          ${qCell(-sn(r.transOutQty), P.blue)}
          ${qCell(r.deptTransInQty,  P.purple)}
          ${qCell(-sn(r.deptTransOutQty), P.purple)}
          <td class="td-num" style="font-weight:900">${f2(r.available,2)}</td>
          <td class="td-num">${f2(r.theoConsumption,3)}</td>
          <td class="td-num" style="color:${sn(r.wasteQty)>0?P.amber:P.slate}">${sn(r.wasteQty)>0?f2(r.wasteQty,2):"—"}</td>
          <td class="td-num">${f2(r.expectedEnding,3)}</td>
          <td class="td-num" style="font-weight:900">${f2(r.actualEnding,2)}</td>
          <td class="td-num" style="color:${vColor};font-weight:900">${sn(r.varianceVal)>=0?"+":""}${fc(r.varianceVal)}</td>
          <td class="td-num" style="color:${vColor};font-weight:800">${vPct}</td>
          <td style="text-align:center">${badge}</td>
        </tr>`;
      }).join("");

      // Totals row
      const totRow = `<tr class="totals-row">
        <td class="td-name">الإجماليات (${rows.length})</td>
        <td class="td-num">${fc(rows.reduce((s,r)=>s+sn(r.openVal),0))}</td>
        <td class="td-num">${fc(rows.reduce((s,r)=>s+sn(r.purchVal),0))}</td>
        <td class="td-num" style="color:${P.blue}">${fc(rows.reduce((s,r)=>s+sn(r.transInVal),0))}</td>
        <td class="td-num" style="color:${P.blue}">${fc(rows.reduce((s,r)=>s+sn(r.transOutVal),0))}</td>
        <td class="td-num" style="color:${P.purple}">${fc(rows.reduce((s,r)=>s+sn(r.deptTransInVal),0))}</td>
        <td class="td-num" style="color:${P.purple}">${fc(rows.reduce((s,r)=>s+sn(r.deptTransOutVal),0))}</td>
        <td class="td-num" style="font-weight:900">${fc(dAvail)}</td>
        <td class="td-num">${fc(dTheo)}</td>
        <td class="td-num">${fc(rows.reduce((s,r)=>s+sn(r.wasteVal),0))}</td>
        <td class="td-num">${fc(rows.reduce((s,r)=>s+sn(r.expectedEndingVal),0))}</td>
        <td class="td-num">${fc(rows.reduce((s,r)=>s+sn(r.actualEndingVal),0))}</td>
        <td class="td-num" style="color:${dVariance<0?P.red:dVariance>0?P.green:P.slate};font-weight:900">
          ${dVariance>=0?"+":""}${fc(dVariance)}
        </td>
        <td class="td-num" style="color:${dVariance<0?P.red:dVariance>0?P.green:P.slate}">${dVarPct}%</td>
        <td></td>
      </tr>`;

      return `
        <div class="dept-block">
          <div class="dept-hdr">
            <div class="dept-name">${dept?"🏪":"📦"} ${deptName}</div>
            <div class="dept-chips">
              ${dShort.length>0?`<span class="chip chip-red">🔴 ${dShort.length} قصور — ${fc(dShortVal)}</span>`:""}
              ${dOver.length>0?`<span class="chip chip-grn">🟢 ${dOver.length} زيادة — ${fc(dOverVal)}</span>`:""}
              <span class="chip chip-slate">${rows.length} صنف</span>
            </div>
          </div>
          ${deptKpiHtml}
          <div style="overflow-x:auto">
          <table>
            <thead>
              <tr>
                <th rowspan="2" style="min-width:120px">الصنف</th>
                <th rowspan="2">أول المدة</th>
                <th rowspan="2">الوارد</th>
                <th colspan="2" class="grp-hdr-blue" style="text-align:center">تحويلات الفروع</th>
                <th colspan="2" class="grp-hdr-purple" style="text-align:center">تحويلات الأقسام</th>
                <th rowspan="2">المتاح</th>
                <th rowspan="2">استهلاك نظري</th>
                <th rowspan="2">الهدر</th>
                <th rowspan="2">رصيد متوقع</th>
                <th rowspan="2">رصيد فعلي</th>
                <th rowspan="2">الانحراف</th>
                <th rowspan="2">%</th>
                <th rowspan="2">الحالة</th>
              </tr>
              <tr>
                <th class="grp-hdr-blue" style="font-size:9px;text-align:center">↓ وارد</th>
                <th class="grp-hdr-blue" style="font-size:9px;text-align:center">↑ صادر</th>
                <th class="grp-hdr-purple" style="font-size:9px;text-align:center">↓ وارد</th>
                <th class="grp-hdr-purple" style="font-size:9px;text-align:center">↑ صادر</th>
              </tr>
            </thead>
            <tbody>${tableRows}${totRow}</tbody>
          </table>
          </div>
        </div>`;
    };

    // ── الناتج النهائي ─────────────────────────────────────────
    if (rr.length === 0) {
      return hdrHtml + kpiStripHtml
        + '<div style="text-align:center;padding:48px;color:#94a3b8;font-size:15px">'
        + '📦 لا توجد بيانات — يرجى إدخال أرصدة المخزون أولاً'
        + '</div>';
    }

    const allDeptTablesHtml = deptGroups
      .map(g => buildDeptBlock(g.dept, g.rows))
      .join("");

    return `<style>${css}</style><div class="page">${hdrHtml}${kpiStripHtml}${allDeptTablesHtml}</div>`;
  }

  if (type === "purchases") {
    const cols = ["رقم الفاتورة","التاريخ","الفرع","الصنف","المورد","الكمية","سعر الوحدة","الإجمالي"];
    const rows = fp.map(p => { const it=items.find(i=>i.id===p.itemId); const br=branches.find(b=>b.id===p.branchId); return "<tr>"+td(p.invoiceNo)+td(p.date)+td(br?.name)+td(it?.name)+td(p.supplier)+td(f2(p.qty)+" "+(it?.uom||""))+td(fc(p.unitCost))+td(fc(p.qty*p.unitCost),"#374151")+"</tr>"; }).join("");
    const tot = fp.reduce((s,p)=>s+p.qty*p.unitCost,0);
    return tbl(cols,rows,'<tr class="totals-row"><td colspan="7">الإجمالي</td><td>'+fc(tot)+'</td></tr>');
  }

  if (type === "sales") {
    const cols = ["التاريخ","الفرع","الوصفة","الكمية","سعر البيع","إجمالي الإيراد"];
    const rows = fs.map(s => { const r=recipes.find(rc=>rc.id===s.recipeId); const br=branches.find(b=>b.id===s.branchId); return "<tr>"+td(s.date)+td(br?.name)+td(r?.name)+td(s.qty)+td(r?fc(r.sellingPrice):"—")+td(fc(r?r.sellingPrice*s.qty:0),"#16a34a")+"</tr>"; }).join("");
    const tot = fs.reduce((s,sale)=>{ const r=recipes.find(rc=>rc.id===sale.recipeId); return s+(r?r.sellingPrice*sale.qty:0); },0);
    return tbl(cols,rows,'<tr class="totals-row"><td colspan="5">الإجمالي</td><td>'+fc(tot)+'</td></tr>');
  }

  if (type === "waste") {
    const cols = ["التاريخ","الفرع","الصنف","الكمية","سبب الهدر","التكلفة"];
    const rows = fw.map(w => { const it=items.find(i=>i.id===w.itemId); const br=branches.find(b=>b.id===w.branchId); return "<tr>"+td(w.date)+td(br?.name)+td(it?.name)+td(f2(w.qty)+" "+(it?.uom||""))+td(w.reason||"—")+td(fc((it?.cost||0)*w.qty),"#dc2626")+"</tr>"; }).join("");
    const tot = fw.reduce((s,w)=>{ const it=items.find(i=>i.id===w.itemId); return s+(it?it.cost*w.qty:0); },0);
    return tbl(cols,rows,'<tr class="totals-row"><td colspan="5">الإجمالي</td><td>'+fc(tot)+'</td></tr>');
  }

  if (type === "transfers") {
    const cols = ["التاريخ","الصنف","من فرع","إلى فرع","الكمية","قيمة التحويل"];
    const rows = ft.map(t => { const it=items.find(i=>i.id===t.itemId); const frB=branches.find(b=>b.id===t.fromBranch); const toB=branches.find(b=>b.id===t.toBranch); return "<tr>"+td(t.date)+td(it?.name)+td(frB?.name)+td(toB?.name)+td(f2(t.qty)+" "+(it?.uom||""))+td(fc(t.qty*(t.unitCost||it?.cost||0)),"#2d7dd2")+"</tr>"; }).join("");
    const tot = ft.reduce((s,t)=>s+t.qty*(t.unitCost||items.find(i=>i.id===t.itemId)?.cost||0),0);
    return tbl(cols,rows,'<tr class="totals-row"><td colspan="5">الإجمالي</td><td>'+fc(tot)+'</td></tr>');
  }

  if (type === "balances") {
    const bItems = Object.entries(balances||{}).flatMap(([brId,bMap])=>Object.entries(bMap).map(([itId,v])=>({brId,itId,...v})));
    const cols = ["الفرع","الصنف","رصيد أول مدة","رصيد آخر مدة"];
    const rows = bItems.map(b=>{ const br=branches.find(x=>x.id===b.brId); const it=items.find(x=>x.id===b.itId); return "<tr>"+td(br?.name)+td(it?.name)+td(f2(b.opening||0)+" "+(it?.uom||""))+td(f2(b.closing||0)+" "+(it?.uom||""))+"</tr>"; }).join("");
    return tbl(cols,rows);
  }

  if (type === "items") {
    const cols = ["الكود","الاسم","الفئة","وحدة القياس","التكلفة","المورد"];
    const rows = items.map(i => "<tr>"+td(i.id)+td(i.name)+td(i.category)+td(i.uom)+td(fc(i.cost),"#374151")+td(i.supplier||"—")+"</tr>").join("");
    return tbl(cols,rows);
  }

  if (type === "recipes") {
    const cols = ["الكود","الاسم","سعر البيع","التكلفة","هامش الربح"];
    const rows = recipes.map(r => "<tr>"+td(r.id)+td(r.name)+td(fc(r.sellingPrice),"#16a34a")+td(fc(r.cost||0),"#dc2626")+td(r.sellingPrice>0?f2((1-(r.cost||0)/r.sellingPrice)*100,1)+"%":"—","#7c5cbf")+"</tr>").join("");
    return tbl(cols,rows);
  }

  if (type === "suppliers") {
    const cols = ["الكود","الاسم","جهة الاتصال","رقم الهاتف","الفئة"];
    const rows = suppliers.map(s => "<tr>"+td(s.id)+td(s.name)+td(s.contact||"—")+td(s.phone||"—")+td(s.category||"—")+"</tr>").join("");
    return tbl(cols,rows);
  }

  if (type === "branches") {
    const cols = ["الكود","الاسم","المدير","رقم الهاتف","الحالة"];
    const rows = branches.map(b => "<tr>"+td(b.id)+td(b.name)+td(b.manager||"—")+td(b.phone||"—")+td(b.active?"نشط":"متوقف")+"</tr>").join("");
    return tbl(cols,rows);
  }

  if (type === "cashsales") {
    const mColor = {"نقدي":"#16a34a","تحويل بنكي":"#2d7dd2","محافظ إلكترونية":"#7c5cbf"};
    const bfCS = branchFilter === "ALL" ? (cashSales||[]) : (cashSales||[]).filter(s => s.branchId === branchFilter);
    const bfOI = branchFilter === "ALL" ? (otherIncome||[]) : (otherIncome||[]).filter(o => o.branchId === branchFilter);
    const totCS = bfCS.reduce((s,r)=>s+r.amount,0);
    const totOI = bfOI.reduce((s,r)=>s+r.amount,0);

    const salesHtml = bfCS.length > 0
      ? '<div class="section-title">💰 المبيعات النقدية ('+bfCS.length+' سجل)</div>'
        + tbl(["التاريخ","الفرع","طريقة الدفع","المبلغ","ملاحظات"],
            bfCS.map(s=>{ const br=branches.find(b=>b.id===s.branchId); return "<tr>"+td(s.date)+td(br?.name)+td(s.method,mColor[s.method])+td(fc(s.amount),"#16a34a")+td(s.notes||"—")+"</tr>"; }).join(""),
            '<tr class="totals-row"><td colspan="3">الإجمالي</td><td style="color:#16a34a">'+fc(totCS)+'</td><td></td></tr>')
      : '<p style="color:#999;font-size:12px;padding:12px">لا توجد مبيعات نقدية</p>';

    const otherHtml = bfOI.length > 0
      ? '<div class="section-title">💎 الإيرادات الأخرى ('+bfOI.length+' سجل)</div>'
        + tbl(["التاريخ","الفرع","النوع","البيان","طريقة الاستلام","المبلغ"],
            bfOI.map(o=>{ const br=branches.find(b=>b.id===o.branchId); return "<tr>"+td(o.date)+td(br?.name)+td(o.type)+td(o.description)+td(o.method,mColor[o.method])+td(fc(o.amount),"#374151")+"</tr>"; }).join(""),
            '<tr class="totals-row"><td colspan="5">الإجمالي الإيرادات الأخرى</td><td style="color:#2563eb">'+fc(totOI)+'</td></tr>')
      : "";

    const grandHtml = '<div style="margin-top:16px;padding:14px 20px;background:#f0fdf4;border:2px solid #16a34a;border-radius:10px;display:flex;justify-content:space-between;align-items:center">'
      + '<span style="font-size:15px;font-weight:800">💰 إجمالي الإيرادات الكلية (مبيعات + أخرى)</span>'
      + '<span style="font-size:20px;font-weight:900;color:#16a34a">'+fc(totCS+totOI)+'</span></div>';

    return salesHtml + otherHtml + grandHtml;
  }

  if (type === "expenses") {
    const bf = branchFilter === "ALL" ? (expenses||[]) : (expenses||[]).filter(e => e.branchId === branchFilter);
    if (bf.length === 0) return '<p style="text-align:center;padding:30px;color:#999;font-size:14px">⚠ لا توجد مصروفات مسجلة للفرع المحدد</p>';

    // ملخص بالأقسام
    const cats = [...new Set(bf.map(e=>e.category))];
    const summaryHtml = '<div class="section-title">📊 ملخص المصروفات بالأقسام</div>'
      + '<div class="kpi-grid">'
      + cats.map(c => {
          const t = bf.filter(e=>e.category===c).reduce((s,e)=>s+e.amount,0);
          const cnt = bf.filter(e=>e.category===c).length;
          return '<div class="kpi-card"><div class="kpi-label">'+c+'</div><div class="kpi-value" style="color:#dc2626">'+fc(t)+'</div><div style="font-size:10px;color:#999">'+cnt+' بند</div></div>';
        }).join("")
      + '<div class="kpi-card" style="border:2px solid #dc2626">'
        + '<div class="kpi-label">📊 الإجمالي الكلي</div>'
        + '<div class="kpi-value" style="color:#dc2626">'+fc(bf.reduce((s,e)=>s+e.amount,0))+'</div>'
        + '<div style="font-size:10px;color:#999">'+bf.length+' بند</div></div>'
      + '</div>';

    const cols = ["التاريخ","الفرع","القسم","البيان","طريقة الدفع","المبلغ","ملاحظات"];
    const rows = bf.map(e => { const br=branches.find(b=>b.id===e.branchId); return "<tr>"+td(e.date)+td(br?.name)+td(e.category)+td(e.description)+td(e.method||"نقدي")+td(fc(e.amount),"#dc2626")+td(e.notes||"—")+"</tr>"; }).join("");
    const tot  = bf.reduce((s,e)=>s+e.amount,0);
    return summaryHtml + '<div class="section-title">📋 تفاصيل المصروفات ('+bf.length+' بند)</div>'
      + tbl(cols, rows, '<tr class="totals-row"><td colspan="5">الإجمالي</td><td style="color:#dc2626">'+fc(tot)+'</td><td></td></tr>');
  }

  if (type === "hr") {
    const empTable = '<div class="section-title">👥 الموظفون</div>'
      + tbl(["الكود","الاسم","الوظيفة","الفرع","الراتب","الحالة"],
          (employees||[]).map(e => { const br=branches.find(b=>b.id===e.branchId); return "<tr>"+td(e.id)+td(e.name)+td(e.job)+td(br?.name)+td(fc(e.salary),"#374151")+td(e.status)+"</tr>"; }).join(""));
    const loanTable = '<div class="section-title">💳 السلف</div>'
      + tbl(["رقم السلفة","الموظف","المبلغ","المسدد","المتبقي","الحالة"],
          (loans||[]).map(l => { const e=(employees||[]).find(e=>e.id===l.empId); const rem=l.amount-l.paid; return "<tr>"+td(l.id)+td(e?.name)+td(fc(l.amount))+td(fc(l.paid),"#16a34a")+td(rem>0?fc(rem):"✓","#dc2626")+td(l.status||"قائم")+"</tr>"; }).join(""));
    const payTable = '<div class="section-title">💰 المرتبات المصروفة</div>'
      + tbl(["الموظف","الشهر","الراتب الأساسي","الحوافز","الخصومات","خصم سلفة","الصافي"],
          (payroll||[]).map(p => { const e=(employees||[]).find(e=>e.id===p.empId); return "<tr>"+td(e?.name)+td(p.month)+td(fc(p.baseSalary))+td(p.bonus>0?"+"+fc(p.bonus):"—","#16a34a")+td(p.deductions>0?"-"+fc(p.deductions):"—","#dc2626")+td(p.loanDeduct>0?"-"+fc(p.loanDeduct):"—","#d97706")+td(fc(p.net),"#374151")+"</tr>"; }).join(""));
    return empTable + loanTable + payTable;
  }

  if (type === "all") {
    const bf_p  = purchases;
    const bf_s  = sales;
    const bf_w  = waste;
    const bf_t  = transfers;
    const bf_e  = branchFilter === "ALL" ? (expenses||[])      : (expenses||[]).filter(e => e.branchId === branchFilter);
    const bf_cs = branchFilter === "ALL" ? (cashSales||[])     : (cashSales||[]).filter(s => s.branchId === branchFilter);
    const bf_oi = branchFilter === "ALL" ? (otherIncome||[])   : (otherIncome||[]).filter(o => o.branchId === branchFilter);

    const totPurch = bf_p.reduce((s,p)=>s+p.qty*p.unitCost,0);
    const totSales = bf_s.reduce((s,sale)=>{ const r=recipes.find(rc=>rc.id===sale.recipeId); return s+(r?r.sellingPrice*sale.qty:0); },0);
    const totWaste = bf_w.reduce((s,w)=>{ const it=items.find(i=>i.id===w.itemId); return s+(it?it.cost*w.qty:0); },0);
    const totTrans = bf_t.reduce((s,t)=>s+t.qty*(t.unitCost||items.find(i=>i.id===t.itemId)?.cost||0),0);
    const totExp   = bf_e.reduce((s,e)=>s+e.amount,0);
    const totCS    = bf_cs.reduce((s,c)=>s+c.amount,0);
    const totOI    = bf_oi.reduce((s,o)=>s+o.amount,0);

    const kpisHtml = '<div class="kpi-grid">' + [
      ["إجمالي المشتريات",   fc(totPurch), "#374151"],
      ["إجمالي المبيعات",    fc(totSales), "#16a34a"],
      ["تكلفة الهدر",        fc(totWaste), "#dc2626"],
      ["إجمالي المصروفات",   fc(totExp),   "#dc2626"],
      ["المبيعات النقدية",   fc(totCS),    "#16a34a"],
      ["إيرادات أخرى",       fc(totOI),    "#374151"],
    ].map(([l,v,c])=>'<div class="kpi-card"><div class="kpi-label">'+l+'</div><div class="kpi-value" style="color:'+c+'">'+v+'</div></div>').join("") + '</div>';

    const purchHtml = bf_p.length === 0 ? "" :
      '<div class="section-title">🛒 المشتريات ('+bf_p.length+')</div>'
      + tbl(["رقم الفاتورة","التاريخ","الفرع","الصنف","المورد","الكمية","سعر الوحدة","الإجمالي"],
          bf_p.map(p=>{ const it=items.find(i=>i.id===p.itemId); const br=branches.find(b=>b.id===p.branchId); return "<tr>"+td(p.invoiceNo)+td(p.date)+td(br?.name)+td(it?.name)+td(p.supplier)+td(f2(p.qty)+" "+(it?.uom||""))+td(fc(p.unitCost))+td(fc(p.qty*p.unitCost),"#374151")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="7">الإجمالي</td><td>'+fc(totPurch)+'</td></tr>');
    const csHtml = bf_cs.length === 0 ? "" :
      '<div class="section-title">💰 المبيعات النقدية ('+bf_cs.length+')</div>'
      + tbl(["التاريخ","الفرع","طريقة الدفع","المبلغ","ملاحظات"],
          bf_cs.map(s=>{ const br=branches.find(b=>b.id===s.branchId); return "<tr>"+td(s.date)+td(br?.name)+td(s.method)+td(fc(s.amount),"#16a34a")+td(s.notes||"—")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="3">الإجمالي</td><td>'+fc(totCS)+'</td><td></td></tr>');
    const oiHtml = bf_oi.length === 0 ? "" :
      '<div class="section-title">💎 إيرادات أخرى ('+bf_oi.length+')</div>'
      + tbl(["التاريخ","الفرع","النوع","البيان","المبلغ"],
          bf_oi.map(o=>{ const br=branches.find(b=>b.id===o.branchId); return "<tr>"+td(o.date)+td(br?.name)+td(o.type)+td(o.description)+td(fc(o.amount),"#374151")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="4">الإجمالي</td><td>'+fc(totOI)+'</td></tr>');
    const expHtml = bf_e.length === 0 ? "" :
      '<div class="section-title">📊 المصروفات ('+bf_e.length+')</div>'
      + tbl(["التاريخ","الفرع","القسم","البيان","المبلغ"],
          bf_e.map(e=>{ const br=branches.find(b=>b.id===e.branchId); return "<tr>"+td(e.date)+td(br?.name)+td(e.category)+td(e.description)+td(fc(e.amount),"#dc2626")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="4">الإجمالي</td><td>'+fc(totExp)+'</td></tr>');

    return kpisHtml + purchHtml + csHtml + oiHtml + expHtml;
  }

  return '<p style="color:#999;text-align:center;padding:30px">لا توجد بيانات متاحة</p>';
}

// ── تقرير الحركة النقدية الكامل ─────────────────────────────
function buildCashFlowHtml(cashSales, otherIncome, expenses, supplierPayments, payroll, loans, branches, branchFilter) {
  const f2 = (n,d=2) => (n||0).toLocaleString("ar-EG",{minimumFractionDigits:d,maximumFractionDigits:d});
  const fc = n => f2(n,2) + " ج.م";
  const th = cols => "<thead><tr>"+cols.map(h=>"<th>"+h+"</th>").join("")+"</tr></thead>";
  const td = (v,cls) => "<td"+(cls?' style="color:'+cls+';font-weight:700"':"")+">"+( v??"—")+"</td>";
  const tbl = (cols,rows,foot) => "<table>"+th(cols)+"<tbody>"+rows+(foot||"")+"</tbody></table>";

  const bf   = x => branchFilter === "ALL" ? (x||[]) : (x||[]).filter(r => !r.branchId || r.branchId === branchFilter);
  const bfCS = bf(cashSales);
  const bfOI = bf(otherIncome);
  const bfEX = bf(expenses);
  const bfSP = bf(supplierPayments);
  const bfPR = payroll || [];
  const bfLN = loans || [];

  const totCS = bfCS.reduce((s,r)=>s+r.amount,0);
  const totOI = bfOI.reduce((s,r)=>s+r.amount,0);
  const totEX = bfEX.reduce((s,r)=>s+r.amount,0);
  const totSP = bfSP.reduce((s,r)=>s+r.amount,0);
  const totPR = bfPR.reduce((s,p)=>s+(p.net||p.netSalary||0),0);
  const totLN = bfLN.reduce((s,l)=>s+(l.amount||0),0);

  const totalIn  = totCS + totOI;
  const totalOut = totEX + totSP + totPR + totLN;
  const netBal   = totalIn - totalOut;
  const balColor = netBal >= 0 ? "#16a34a" : "#dc2626";

  // ─ ملخص KPI ─
  const kpiHtml = '<div class="kpi-grid">'
    + [["💰 مبيعات نقدية",totCS,"#16a34a"],["💎 إيرادات أخرى",totOI,"#374151"],["📊 مصروفات تشغيلية",totEX,"#dc2626"],["🏭 مدفوعات موردين",totSP,"#e67e22"],["👥 رواتب",totPR,"#7c5cbf"],["💳 سلف موظفين",totLN,"#2d7dd2"]]
      .map(([l,v,c])=>'<div class="kpi-card"><div class="kpi-label">'+l+'</div><div class="kpi-value" style="color:'+c+'">'+fc(v)+'</div></div>').join("")
    + '</div>';

  // ─ شريط الصافي ─
  const netHtml = '<div style="margin:16px 0;padding:16px 24px;background:'+(netBal>=0?'#f0fdf4':'#fef2f2')+';border:2px solid '+balColor+';border-radius:10px;display:flex;justify-content:space-between;align-items:center">'
    + '<div><div style="font-size:15px;font-weight:800;color:#333">📊 ملخص الحركة النقدية</div>'
    + '<div style="font-size:13px;color:#666;margin-top:4px">الوارد: '+fc(totalIn)+' &nbsp;|&nbsp; الصادر: '+fc(totalOut)+'</div></div>'
    + '<div style="font-size:24px;font-weight:900;color:'+balColor+'">'+fc(netBal)+'<div style="font-size:13px;font-weight:700;text-align:center;margin-top:2px">'+(netBal>=0?'▲ رصيد موجب':'▼ عجز')+'</div></div>'
    + '</div>';

  // ─ جدول الوارد ─
  const inHtml = '<div class="section-title" style="border-right-color:#16a34a">📥 الإيرادات الواردة — '+fc(totalIn)+'</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">'
    + '<div><div style="font-size:14px;font-weight:800;margin-bottom:6px;color:#16a34a">💰 المبيعات النقدية ('+bfCS.length+')</div>'
    + tbl(["التاريخ","الفرع","طريقة الدفع","المبلغ"],
        bfCS.map(s=>{ const br=branches.find(b=>b.id===s.branchId); return "<tr>"+td(s.date)+td(br?.name)+td(s.method)+td(fc(s.amount),"#16a34a")+"</tr>"; }).join(""),
        bfCS.length>0?'<tr class="totals-row"><td colspan="3">المجموع</td><td style="color:#16a34a">'+fc(totCS)+'</td></tr>':"") + '</div>'
    + '<div><div style="font-size:14px;font-weight:800;margin-bottom:6px;color:#2563eb">💎 الإيرادات الأخرى ('+bfOI.length+')</div>'
    + (bfOI.length > 0
        ? tbl(["التاريخ","الفرع","النوع","المبلغ"],
            bfOI.map(o=>{ const br=branches.find(b=>b.id===o.branchId); return "<tr>"+td(o.date)+td(br?.name)+td(o.type)+td(fc(o.amount),"#374151")+"</tr>"; }).join(""),
            '<tr class="totals-row"><td colspan="3">المجموع</td><td style="color:#2563eb">'+fc(totOI)+'</td></tr>')
        : '<p style="color:#999;font-size:13px;padding:8px">لا توجد إيرادات أخرى</p>')
    + '</div></div>';

  // ─ جدول الصادر (المصروفات) ─
  const expCats = [...new Set(bfEX.map(e=>e.category))];
  const catSummary = expCats.length > 0
    ? '<div style="margin-bottom:10px">'
      + expCats.map(c=>{
          const t = bfEX.filter(e=>e.category===c).reduce((s,e)=>s+e.amount,0);
          return '<span style="display:inline-block;margin:3px;padding:4px 10px;background:#fff5f5;border:1px solid #fca5a5;border-radius:16px;font-size:13px;font-weight:700;color:#dc2626">'+c+': '+fc(t)+'</span>';
        }).join("")
      + '</div>'
    : "";

  const outHtml = '<div class="section-title" style="border-right-color:#dc2626">📤 المصروفات الصادرة — '+fc(totalOut)+'</div>'
    + catSummary
    + (bfEX.length>0 ? '<div style="font-size:13px;font-weight:800;margin-bottom:4px;color:#dc2626">📊 المصروفات التشغيلية ('+bfEX.length+')</div>'
      + tbl(["التاريخ","الفرع","القسم","البيان","ط.الدفع","المبلغ"],
          bfEX.map(e=>{ const br=branches.find(b=>b.id===e.branchId); return "<tr>"+td(e.date)+td(br?.name)+td(e.category)+td(e.description)+td(e.method||"نقدي")+td(fc(e.amount),"#dc2626")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="5">الإجمالي</td><td>'+fc(totEX)+'</td></tr>') : "")
    + (bfSP.length>0 ? '<div style="font-size:13px;font-weight:800;margin:8px 0 4px;color:#e67e22">🏭 مدفوعات الموردين ('+bfSP.length+')</div>'
      + tbl(["التاريخ","المورد","طريقة الدفع","المبلغ"],
          bfSP.map(p=>{ return "<tr>"+td(p.date)+td(p.supplierName||"مورد")+td(p.method||"نقدي")+td(fc(p.amount),"#e67e22")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="3">الإجمالي</td><td>'+fc(totSP)+'</td></tr>') : "")
    + (bfPR.length>0 ? '<div style="font-size:13px;font-weight:800;margin:8px 0 4px;color:#7c5cbf">👥 الرواتب المصروفة ('+bfPR.length+')</div>'
      + tbl(["الموظف","الشهر","الصافي"],
          bfPR.map(p=>{ return "<tr>"+td(p.empName||p.empId)+td(p.month)+td(fc(p.net||p.netSalary||0),"#7c5cbf")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="2">الإجمالي</td><td>'+fc(totPR)+'</td></tr>') : "")
    + (bfLN.length>0 ? '<div style="font-size:13px;font-weight:800;margin:8px 0 4px;color:#2d7dd2">💳 السلف ('+bfLN.length+')</div>'
      + tbl(["الموظف","التاريخ","السبب","المبلغ"],
          bfLN.map(l=>{ return "<tr>"+td(l.empName||l.empId)+td(l.date||"—")+td(l.reason||"—")+td(fc(l.amount),"#2d7dd2")+"</tr>"; }).join(""),
          '<tr class="totals-row"><td colspan="3">الإجمالي</td><td>'+fc(totLN)+'</td></tr>') : "");

  return kpiHtml + netHtml + inHtml + outHtml;
}

// ── فتح نافذة الطباعة ───────────────────────────────────────
function openPrintWindow(title, branchName, bodyHtml, reportType, periodLabel = '') {
  const dateStr = new Date().toLocaleDateString("ar-EG",{year:"numeric",month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"});

  // ── CSS مشترك لكل التقارير ──
  const baseCss = `
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:Tajawal,sans-serif;direction:rtl;background:#fff;color:#111}
    .hdr{display:flex;justify-content:space-between;align-items:flex-start;padding:18px 24px 16px;border-bottom:2px solid #e5e7eb;margin-bottom:18px;background:#ffffff}
    .htitle{font-size:22px;font-weight:900;color:#111827;line-height:1.2}
    .hsub{font-size:15px;color:#6b7280;margin-top:4px;font-weight:500}
    .hbadge{display:inline-block;margin-top:6px;padding:4px 14px;background:#f0fdf4;border:1px solid #86efac;border-radius:12px;font-size:13px;color:#16a34a;font-weight:700}
    .hright{text-align:left;min-width:160px}
    .hcompany{font-size:16px;font-weight:900;color:#374151}
    .hdate{font-size:13px;color:#9ca3af;margin-top:3px}
    .section-title{font-size:16px;font-weight:800;margin:18px 0 10px;padding:10px 16px;background:#f9fafb;border-right:4px solid #374151;border-radius:0 8px 8px 0;color:#111827}
    .kpi-grid{display:grid;gap:12px;margin-bottom:18px}
    .kpi-card{background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;padding:16px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,0.06)}
    .kpi-label{font-size:13px;color:#6b7280;font-weight:700;margin-bottom:6px}
    .kpi-value{font-size:22px;font-weight:900;line-height:1.1}
    .actions{margin-top:24px;text-align:center;display:flex;gap:10px;justify-content:center;padding-top:16px;border-top:1px solid #f3f4f6}
    .btn-p{padding:10px 32px;background:#111827;color:#fff;border:none;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;font-weight:700;cursor:pointer}
    .btn-c{padding:10px 20px;background:#f9fafb;color:#374151;border:1px solid #e5e7eb;border-radius:8px;font-family:Tajawal,sans-serif;font-size:14px;cursor:pointer}
    .footer{margin-top:16px;padding-top:8px;border-top:1px solid #f3f4f6;font-size:11px;color:#9ca3af;text-align:center}
    table{width:100%;border-collapse:collapse;margin-bottom:14px}
    .totals-row td{background:#f9fafb!important;font-weight:900;border-top:2px solid #374151}
  `;

  // ── CSS خاص بتقرير الشورت والأوفر ──
  const shortoverCss = `
    body{padding:0;font-size:15px}
    td{border:1px solid #d5ead5;color:#111;text-align:right;line-height:1.6;font-size:14px;padding:10px 13px}
    th{font-size:14px;padding:11px 13px}
    tr:nth-child(even) td{background:#f9fdf9}
    .section-title{font-size:17px;font-weight:900;background:#e8f4e8;border-right-color:#16a34a;padding:11px 18px}
    @media print{
      .actions{display:none!important}
      body{padding:0 8px;font-size:14px}
      @page{margin:1.5cm 1.2cm;size:A4 landscape}
      table{page-break-inside:auto}
      thead{display:table-header-group}
      tr{page-break-inside:avoid}
      .section-title{page-break-after:avoid}
    }
  `;

  // ── CSS للتقارير العادية ──
  const normalCss = `
    body{padding:18px 22px;font-size:15px}
    th{background:#f9fafb;padding:11px 13px;text-align:right;font-size:14px;font-weight:800;color:#374151;border:1px solid #e5e7eb;border-bottom:2px solid #d1d5db}
    td{padding:10px 13px;border:1px solid #f3f4f6;color:#374151;text-align:right;font-size:14px}
    tr:nth-child(even) td{background:#fafafa}
    tr:hover td{background:#f9fafb}
    .kpi-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
    @media print{
      .actions{display:none!important}
      body{padding:10px;font-size:13px}
      th{font-size:12px;padding:8px 10px}
      td{font-size:12px;padding:7px 10px}
      @page{margin:1cm;size:A4 landscape}
      table{page-break-inside:auto}
      thead{display:table-header-group}
      tr{page-break-inside:avoid}
    }
  `;

  const isShortOver = reportType === "shortover";
  const specificCss = isShortOver ? shortoverCss : normalCss;

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>
${baseCss}
${specificCss}
</style>
</head>
<body>
<div class="hdr">
  <div>
    <div class="htitle">${title}</div>
    <div class="hsub">Costify POS — Control Your Costs. Grow Your Profit.</div>
    <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">
      ${branchName ? '<div class="hbadge">📍 '+branchName+'</div>' : ''}
      ${periodLabel ? '<div class="hbadge" style="border-color:#6366f1;color:#6366f1;background:rgba(99,102,241,0.07)">📅 '+periodLabel+'</div>' : ''}
    </div>
  </div>
  <div class="hright">
    <div class="hcompany" style="color:#6b7280;font-size:13px;font-weight:700">Costify POS</div>
    <div class="hdate">📅 ${dateStr}</div>
  </div>
</div>
${bodyHtml || '<p style="text-align:center;padding:40px;color:#999;font-size:14px">⚠ لا توجد بيانات للطباعة</p>'}
<div class="footer">Costify POS — Control Your Costs. Grow Your Profit.</div>
<div class="actions">
  <button class="btn-p" onclick="window.print()">📄 حفظ PDF</button>
  <button class="btn-c" onclick="window.close()">✕ إغلاق</button>
</div>
</body>
</html>`;

  const win = window.open("","_blank","width=1300,height=900,scrollbars=yes,resizable=yes");
  if (!win) { console.warn("[printUtils] Popup blocked"); return; }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export { buildReportHtml, buildCashFlowHtml, openPrintWindow };
