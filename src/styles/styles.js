// src/styles/styles.js

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;500;600;700;900&display=swap');

  * { box-sizing: border-box; margin: 0; padding: 0; }

  /* ══════════════════════════════════════════════
     THEMES — Costify POS
     dark · light · midnight · emerald · rose · slate
  ══════════════════════════════════════════════ */

  /* ── 1. Dark (default) — ذهبي على كحلي ── */
  :root, [data-theme="dark"] {
    --bg:        #0d1117;
    --surface:   #161b22;
    --surface2:  #1c2230;
    --surface3:  #212736;
    --border:    #2a3245;
    --border2:   #333d54;
    --accent:    #f5a623;
    --accent2:   #e8873a;
    --green:     #1fd4a0;
    --red:       #f05252;
    --blue:      #5ba4f5;
    --purple:    #a78bfa;
    --orange:    #fb923c;
    --text:      #e6eaf4;
    --text2:     #8892a8;
    --text3:     #505a70;
    --shadow:    0 4px 24px rgba(0,0,0,0.45);
    --hover-row: rgba(255,255,255,0.022);
  }

  /* ── 2. Light — أزرق سماوي ناعم ── */
  [data-theme="light"] {
    --bg:        #f0f4fb;
    --surface:   #ffffff;
    --surface2:  #f5f8ff;
    --surface3:  #eaeffa;
    --border:    #d8e2f5;
    --border2:   #c5d3ec;
    --accent:    #2563eb;
    --accent2:   #1d4ed8;
    --green:     #059669;
    --red:       #dc2626;
    --blue:      #2563eb;
    --purple:    #7c3aed;
    --orange:    #ea580c;
    --text:      #0f172a;
    --text2:     #374151;
    --text3:     #6b7280;
    --shadow:    0 2px 16px rgba(37,99,235,0.10);
    --hover-row: rgba(37,99,235,0.03);
  }

  /* ── 3. Midnight — بنفسجي عميق ── */
  [data-theme="midnight"] {
    --bg:        #0a0a1a;
    --surface:   #12122a;
    --surface2:  #1a1a35;
    --surface3:  #222242;
    --border:    #2d2d5a;
    --border2:   #3a3a70;
    --accent:    #a78bfa;
    --accent2:   #7c3aed;
    --green:     #34d399;
    --red:       #f87171;
    --blue:      #60a5fa;
    --purple:    #c084fc;
    --orange:    #fb923c;
    --text:      #ede9fe;
    --text2:     #a5b4fc;
    --text3:     #6366f1;
    --shadow:    0 4px 28px rgba(124,58,237,0.35);
    --hover-row: rgba(167,139,250,0.05);
  }

  /* ── 4. Emerald — أخضر زمردي غامق ── */
  [data-theme="emerald"] {
    --bg:        #021a12;
    --surface:   #062a1c;
    --surface2:  #0a3824;
    --surface3:  #0f4730;
    --border:    #165c3c;
    --border2:   #1e7350;
    --accent:    #10b981;
    --accent2:   #059669;
    --green:     #34d399;
    --red:       #f87171;
    --blue:      #38bdf8;
    --purple:    #a78bfa;
    --orange:    #fb923c;
    --text:      #d1fae5;
    --text2:     #6ee7b7;
    --text3:     #34d399;
    --shadow:    0 4px 28px rgba(16,185,129,0.30);
    --hover-row: rgba(16,185,129,0.06);
  }

  /* ── 5. Rose — وردي أنيق ── */
  [data-theme="rose"] {
    --bg:        #1a0a0f;
    --surface:   #2a0f18;
    --surface2:  #361525;
    --surface3:  #421a2f;
    --border:    #5c2040;
    --border2:   #7a2b55;
    --accent:    #fb7185;
    --accent2:   #f43f5e;
    --green:     #34d399;
    --red:       #fca5a5;
    --blue:      #60a5fa;
    --purple:    #c084fc;
    --orange:    #fb923c;
    --text:      #ffe4e6;
    --text2:     #fda4af;
    --text3:     #f43f5e;
    --shadow:    0 4px 28px rgba(244,63,94,0.30);
    --hover-row: rgba(251,113,133,0.06);
  }

  /* ── 6. Slate — رمادي احترافي ── */
  [data-theme="slate"] {
    --bg:        #f8fafc;
    --surface:   #ffffff;
    --surface2:  #f1f5f9;
    --surface3:  #e2e8f0;
    --border:    #cbd5e1;
    --border2:   #94a3b8;
    --accent:    #0f172a;
    --accent2:   #1e293b;
    --green:     #16a34a;
    --red:       #dc2626;
    --blue:      #2563eb;
    --purple:    #7c3aed;
    --orange:    #ea580c;
    --text:      #0f172a;
    --text2:     #334155;
    --text3:     #64748b;
    --shadow:    0 2px 16px rgba(15,23,42,0.08);
    --hover-row: rgba(15,23,42,0.03);
  }

  /* ── 7. Teal — أخضر مائي فاتح (من الصورة) ── */
  [data-theme="teal"] {
    --bg:        #f0f2f7;
    --surface:   #ffffff;
    --surface2:  #e8edf5;
    --surface3:  #dde3ef;
    --border:    #c8d3e8;
    --border2:   #a8b8d4;
    --accent:    #0d9488;
    --accent2:   #0f766e;
    --green:     #0d9488;
    --red:       #e53e3e;
    --blue:      #3182ce;
    --purple:    #805ad5;
    --orange:    #dd6b20;
    --text:      #1a2340;
    --text2:     #3a4a6b;
    --text3:     #6b7a9e;
    --shadow:    0 2px 16px rgba(13,148,136,0.10);
    --hover-row: rgba(13,148,136,0.04);
  }

  html, body {
    direction: rtl;
    font-family: 'Cairo', sans-serif;
    background: var(--bg);
    color: var(--text);
    transition: background 0.25s, color 0.25s;
  }

  .app { display: flex; flex-direction: row-reverse; min-height: 100vh; background: var(--bg); }

  /* ════════════════════════════════════════
     الشريط الجانبي — تصميم جديد منظم
     ════════════════════════════════════════ */
  .sidebar {
    width: 256px;
    height: 100vh;
    background: var(--surface);
    border-left: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    position: fixed;
    top: 0; right: 0;
    z-index: 100;
    direction: rtl;
    overflow: hidden;
  }

  /* ── الشعار ── */
  .sidebar-logo {
    padding: 16px 16px 14px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
    background: var(--surface);
  }
  .logo-title  { font-size: 20px; font-weight: 900; color: var(--accent); letter-spacing: -0.5px; line-height: 1.1; }
  .logo-slogan { font-size: 8.5px; color: var(--text3); font-family: 'Cairo', sans-serif; margin-top: 3px; line-height: 1.4; }
  .logo-sub    { font-size: 8px; color: var(--border2); font-family: 'Cairo', sans-serif; margin-top: 3px; }

  /* ── التنقل ── */
  .sidebar-nav {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    direction: rtl;
    min-height: 0;
    padding: 6px 0 8px;
  }
  .sidebar-nav::-webkit-scrollbar { width: 3px; }
  .sidebar-nav::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 3px; }

  /* ── قسم في القائمة ── */
  .nav-section { margin-bottom: 2px; }

  .nav-section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 14px 6px;
    cursor: pointer;
    user-select: none;
    transition: background 0.12s;
    border-radius: 0;
  }
  .nav-section-header:hover { background: var(--surface2); }

  .nav-section-title {
    font-size: 9.5px;
    font-weight: 800;
    color: var(--text3);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-align: right;
  }
  .nav-section-arrow {
    font-size: 14px;
    color: var(--text3);
    font-weight: 400;
    transition: transform 0.2s;
    transform: rotate(90deg);
    line-height: 1;
    opacity: 0.5;
  }
  .nav-section-arrow.open {
    transform: rotate(-90deg);
    opacity: 0.7;
  }

  .nav-section-items { padding: 0 0 4px; }

  /* ── عناصر التنقل ── */
  .nav-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 8px 10px;
    margin: 1px 8px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    color: var(--text2);
    transition: all 0.13s;
    border-radius: 8px;
    text-align: right;
    direction: rtl;
    position: relative;
  }
  .nav-item:hover { color: var(--text); background: var(--surface2); }
  .nav-item.active {
    color: var(--accent);
    background: rgba(37,99,235,0.09);
    font-weight: 700;
  }
  [data-theme="dark"]     .nav-item.active { background: rgba(245,166,35,0.09); }
  [data-theme="midnight"] .nav-item.active { background: rgba(167,139,250,0.10); }
  [data-theme="emerald"]  .nav-item.active { background: rgba(16,185,129,0.10); }
  [data-theme="rose"]     .nav-item.active { background: rgba(251,113,133,0.10); }
  [data-theme="slate"]    .nav-item.active { background: rgba(15,23,42,0.07); }
  [data-theme="teal"]     .nav-item.active { background: rgba(13,148,136,0.10); }

  .nav-item-label { flex: 1; }

  .nav-active-dot {
    width: 6px; height: 6px;
    border-radius: 50%;
    background: var(--accent);
    flex-shrink: 0;
    box-shadow: 0 0 0 2px rgba(245,166,35,0.2);
  }

  /* ── أيقونة SVG ── */
  .nav-svg-icon {
    width: 16px; height: 16px;
    flex-shrink: 0;
    opacity: 0.55;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .nav-svg-icon svg { width: 16px; height: 16px; }
  .nav-item.active .nav-svg-icon { opacity: 1; }
  .nav-item:hover .nav-svg-icon { opacity: 0.8; }

  /* ── Footer الشريط ── */
  .sidebar-footer {
    padding: 12px 14px 14px;
    border-top: 1px solid var(--border);
    text-align: right;
    direction: rtl;
    flex-shrink: 0;
    background: var(--surface);
  }

  .footer-label {
    font-size: 9px;
    font-weight: 800;
    color: var(--text3);
    letter-spacing: 0.07em;
    text-transform: uppercase;
    margin-bottom: 5px;
    text-align: right;
  }

  .footer-select { font-size: 11.5px !important; padding: 6px 9px !important; }

  /* ── بطاقة الخزنة المصغرة ── */
  .vault-mini-card {
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: 8px;
    padding: 8px 12px;
    margin-bottom: 10px;
    text-align: right;
  }
  .vault-mini-card.vault-main {
    border-color: rgba(245,166,35,0.35);
    background: rgba(245,166,35,0.05);
    cursor: pointer;
    transition: background 0.13s;
  }
  .vault-mini-card.vault-main:hover { background: rgba(245,166,35,0.1); }

  /* ── شارة الدور ── */
  .role-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(37,99,235,0.07);
    border: 1px solid rgba(37,99,235,0.18);
    padding: 4px 10px;
    border-radius: 16px;
    font-size: 11px;
    color: var(--accent);
    font-weight: 700;
    direction: rtl;
  }
  [data-theme="dark"]     .role-badge { background: rgba(245,166,35,0.09); border-color: rgba(245,166,35,0.2); }
  [data-theme="midnight"] .role-badge { background: rgba(167,139,250,0.09); border-color: rgba(167,139,250,0.25); }
  [data-theme="emerald"]  .role-badge { background: rgba(16,185,129,0.09); border-color: rgba(16,185,129,0.25); }
  [data-theme="rose"]     .role-badge { background: rgba(251,113,133,0.09); border-color: rgba(251,113,133,0.25); }
  [data-theme="teal"]     .role-badge { background: rgba(13,148,136,0.10); border-color: rgba(13,148,136,0.25); }

  .role-dot {
    width: 7px; height: 7px;
    border-radius: 50%;
    background: var(--accent);
    animation: pulse 2s infinite;
    flex-shrink: 0;
  }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.2} }

  /* ===== المحتوى الرئيسي ===== */
  .main { margin-right: 256px; flex: 1; padding: 24px; min-height: 100vh; background: var(--bg); overflow-x: hidden; min-width: 0; }

  .page-header { margin-bottom: 22px; display: flex; justify-content: space-between; align-items: flex-start; flex-direction: row-reverse; }
  .page-title { font-size: 26px; font-weight: 900; color: var(--text); }
  .page-sub   { font-size: 11px; color: var(--text3); margin-top: 3px; font-family: 'Cairo', sans-serif; }

  /* ===== بطاقات ===== */
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 20px; margin-bottom: 18px; min-width: 0; overflow: visible; }
  .card-title { font-size: 12px; font-weight: 800; color: var(--text2); letter-spacing: 0.06em; margin-bottom: 14px; text-transform: uppercase; }

  [data-theme="light"] .card { box-shadow: var(--shadow); }

  /* ===== KPI ===== */
  .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 13px; margin-bottom: 18px; }
  .kpi-card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 17px 20px; position: relative; overflow: hidden; min-width: 0; }
  .kpi-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; }
  .kpi-card.accent::before { background: linear-gradient(90deg, var(--accent), var(--accent2)); }
  .kpi-card.green::before  { background: var(--green); }
  .kpi-card.red::before    { background: var(--red); }
  .kpi-card.blue::before   { background: var(--blue); }
  .kpi-card.purple::before { background: var(--purple); }
  .kpi-card.orange::before { background: var(--orange); }
  .kpi-label { font-size: 11.5px; font-weight: 700; color: var(--text3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kpi-value { font-size: 22px; font-weight: 900; margin: 6px 0 3px; overflow-wrap: break-word; word-break: break-all; min-width: 0; }
  .kpi-card.accent .kpi-value { color: var(--accent); }
  .kpi-card.green  .kpi-value { color: var(--green); }
  .kpi-card.red    .kpi-value { color: var(--red); }
  .kpi-card.blue   .kpi-value { color: var(--blue); }
  .kpi-card.purple .kpi-value { color: var(--purple); }
  .kpi-card.orange .kpi-value { color: var(--orange); }
    .kpi-sub { font-size: 11px; color: var(--text3); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  [data-theme="light"] .kpi-card { box-shadow: 0 2px 10px rgba(37,99,235,0.08); }

  /* ===== جداول ===== */
  .table-wrap { overflow-x: auto; border-radius: 12px; border: 1px solid var(--border); }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  thead { background: var(--surface2); }
  th { padding: 11px 14px; text-align: right; font-size: 11.5px; font-weight: 800; color: var(--text3); border-bottom: 1px solid var(--border); }
  td { padding: 10px 14px; border-bottom: 1px solid var(--border); color: var(--text2); vertical-align: middle; text-align: right; }
  tr:last-child td { border-bottom: none; }
  tr:hover td { background: var(--hover-row); color: var(--text); }
  .td-main { color: var(--text); font-weight: 700; max-width: 250px; word-break: break-word; }
  .td-mono { font-family: 'Cairo', sans-serif; font-size: 12.5px; }
  .td-code { font-family: 'Cairo', sans-serif; font-size: 11.5px; color: var(--accent); background: rgba(37,99,235,0.08); padding: 2px 7px; border-radius: 4px; }
  [data-theme="dark"]     .td-code { background: rgba(245,166,35,0.08); }
  [data-theme="midnight"] .td-code { background: rgba(167,139,250,0.10); }
  [data-theme="emerald"]  .td-code { background: rgba(16,185,129,0.10); }
  [data-theme="rose"]     .td-code { background: rgba(251,113,133,0.10); }
  [data-theme="teal"]     .td-code { background: rgba(13,148,136,0.10); }
  .totals-row td { background: rgba(37,99,235,0.04); font-weight: 800; color: var(--text); border-top: 1px solid var(--border2); }
  [data-theme="dark"]     .totals-row td { background: rgba(245,166,35,0.05); }
  [data-theme="midnight"] .totals-row td { background: rgba(167,139,250,0.06); }
  [data-theme="emerald"]  .totals-row td { background: rgba(16,185,129,0.06); }
  [data-theme="rose"]     .totals-row td { background: rgba(251,113,133,0.06); }
  [data-theme="teal"]     .totals-row td { background: rgba(13,148,136,0.06); }
  [data-theme="light"] thead { background: #eef2ff; }

  /* ===== شارات ===== */
  .badge { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 20px; font-size: 11.5px; font-weight: 700; }
  .badge-لحوم      { background: rgba(220,38,38,0.1);  color: var(--red); }
  .badge-دواجن     { background: rgba(234,88,12,0.12); color: var(--orange); }
  .badge-ألبان     { background: rgba(37,99,235,0.10); color: var(--blue); }
  .badge-بقالة,
  .badge-خضروات   { background: rgba(5,150,105,0.10); color: var(--green); }
  .badge-مخبوزات  { background: rgba(124,58,237,0.10); color: var(--purple); }
  .badge-مشروبات  { background: rgba(37,99,235,0.10);  color: var(--blue); }
  .badge-default   { background: var(--surface3); color: var(--text2); }
  .badge-short     { background: rgba(220,38,38,0.1);  color: var(--red); }
  .badge-over      { background: rgba(5,150,105,0.10); color: var(--green); }
  .badge-ok        { background: rgba(100,100,100,0.10); color: var(--text3); }
  .badge-branch    { background: rgba(37,99,235,0.10); color: var(--blue); border: 1px solid rgba(37,99,235,0.2); }
  .badge-transfer-out { background: rgba(234,88,12,0.12); color: var(--orange); }
  .badge-transfer-in  { background: rgba(5,150,105,0.10); color: var(--green); }

  /* ===== نماذج ===== */
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); gap: 14px; margin-bottom: 16px; }
  .form-group { display: flex; flex-direction: column; gap: 5px; }
  .form-label { font-size: 12.5px; font-weight: 800; color: var(--text3); text-align: right; }
  .form-input, .form-select, .form-textarea {
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: 9px;
    padding: 9px 13px;
    color: var(--text);
    font-family: 'Cairo', sans-serif;
    font-size: 14px;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
    text-align: right;
    direction: rtl;
    width: 100%;
  }
  .form-input:focus, .form-select:focus, .form-textarea:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px rgba(37,99,235,0.12);
  }
  [data-theme="dark"]     .form-input:focus,
  [data-theme="dark"]     .form-select:focus { box-shadow: 0 0 0 3px rgba(245,166,35,0.12); }
  [data-theme="midnight"] .form-input:focus,
  [data-theme="midnight"] .form-select:focus { box-shadow: 0 0 0 3px rgba(167,139,250,0.15); }
  [data-theme="emerald"]  .form-input:focus,
  [data-theme="emerald"]  .form-select:focus { box-shadow: 0 0 0 3px rgba(16,185,129,0.15); }
  [data-theme="rose"]     .form-input:focus,
  [data-theme="rose"]     .form-select:focus { box-shadow: 0 0 0 3px rgba(251,113,133,0.15); }
  [data-theme="teal"]     .form-input:focus,
  [data-theme="teal"]     .form-select:focus { box-shadow: 0 0 0 3px rgba(13,148,136,0.15); }
  .form-select option { background: var(--surface2); }
  .form-textarea { resize: vertical; min-height: 70px; }
  .form-input.error, .form-select.error { border-color: var(--red) !important; box-shadow: 0 0 0 3px rgba(220,38,38,0.1); }
  [data-theme="light"] .form-input,
  [data-theme="light"] .form-select,
  [data-theme="light"] .form-textarea { background: #fff; border-color: var(--border2); box-shadow: 0 1px 3px rgba(0,0,0,0.04); }

  /* ===== أزرار ===== */
  .btn { display: inline-flex; align-items: center; gap: 7px; padding: 9px 17px; border-radius: 9px; font-family: 'Cairo', sans-serif; font-size: 13px; font-weight: 700; cursor: pointer; border: none; transition: all 0.15s; white-space: nowrap; }
  .btn-primary { background: var(--accent); color: #fff; }
  .btn-primary:hover { background: var(--accent2); }
  [data-theme="dark"]     .btn-primary { color: #fff; }
  [data-theme="midnight"] .btn-primary { color: #fff; }
  [data-theme="light"]    .btn-primary { color: #fff; }
  [data-theme="emerald"]  .btn-primary { color: #fff; }
  [data-theme="rose"]     .btn-primary { color: #fff; }
  [data-theme="teal"]     .btn-primary { color: #fff; }
  [data-theme="slate"]    .btn-primary { color: #fff; }

  /* ── Teal: light dashboard overrides ── */
  [data-theme="teal"] .main        { background: #f0f2f7; overflow-x: hidden; min-width: 0; }
  [data-theme="teal"] .app         { background: #f0f2f7; }
  html[data-theme="teal"],
  [data-theme="teal"] body,
  [data-theme="teal"]              { background: #f0f2f7; }
  [data-theme="teal"] .card        { background: #ffffff; box-shadow: 0 2px 12px rgba(13,148,136,0.08); }
  [data-theme="teal"] .kpi-card    { background: #ffffff; box-shadow: 0 2px 10px rgba(13,148,136,0.07); }
  [data-theme="teal"] .sidebar     { background: #ffffff; border-left-color: #c8d3e8; }
  [data-theme="teal"] .sidebar-logo{ background: linear-gradient(135deg,#fff 0%,#e8f0fc 100%); border-bottom-color: #c8d3e8; }
  [data-theme="teal"] .table-wrap  { background: #ffffff; }
  [data-theme="teal"] thead        { background: #f0f4fd; }
  [data-theme="teal"] .tabs        { border-bottom-color: #c8d3e8; background: transparent; }
  [data-theme="teal"] .form-input,
  [data-theme="teal"] .form-select,
  [data-theme="teal"] .form-textarea { background: #ffffff; border-color: #c8d3e8; }
  [data-theme="teal"] .list-toolbar { background: transparent; }
  .btn-ghost   { background: transparent; color: var(--text2); border: 1px solid var(--border2); }
  .btn-ghost:hover { border-color: var(--accent); color: var(--accent); }
  .btn-danger  { background: rgba(220,38,38,0.10); color: var(--red); border: 1px solid rgba(220,38,38,0.22); }
  .btn-danger:hover { background: rgba(220,38,38,0.18); }
  .btn-print   { background: rgba(37,99,235,0.10); color: var(--blue); border: 1px solid rgba(37,99,235,0.25); }
  .btn-print:hover { background: rgba(37,99,235,0.18); }
  .btn-green   { background: rgba(5,150,105,0.10); color: var(--green); border: 1px solid rgba(5,150,105,0.25); }
  .btn-green:hover { background: rgba(5,150,105,0.18); }
  .btn-sm { padding: 5px 11px; font-size: 12.5px; }
  .btn-orange { background: rgba(234,88,12,0.10); color: var(--orange); border: 1px solid rgba(234,88,12,0.25); }

  /* ===== تبويبات ===== */
  .tabs { display: flex; flex-direction: row-reverse; gap: 3px; border-bottom: 1px solid var(--border); margin-bottom: 18px; }
  .tab { padding: 9px 17px; font-size: 13.5px; font-weight: 700; color: var(--text3); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; transition: all 0.15s; }
  .tab:hover { color: var(--text2); }
  .tab.active { color: var(--accent); border-bottom-color: var(--accent); }

  /* ===== ملخص التقرير ===== */
  .report-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 20px; padding: 18px; background: var(--surface2); border: 1px solid var(--border); border-radius: 12px; }
  .summary-item { text-align: center; }
  .summary-label { font-size: 11px; font-weight: 800; color: var(--text3); margin-bottom: 5px; }
  .summary-value { font-size: 21px; font-weight: 900; }

  /* ===== مربع المعادلات ===== */
  .formula-box { background: var(--surface2); border: 1px solid var(--border2); border-right: 3px solid var(--accent); border-radius: 9px; padding: 13px 16px; margin: 10px 0; font-size: 12px; color: var(--text2); line-height: 2; }
  .formula-box strong { color: var(--accent); font-size: 13px; }
  [data-theme="light"] .formula-box { background: #eff6ff; border-color: #bfdbfe; border-right-color: var(--accent); }

  .variance-pos  { color: var(--green); font-weight: 700; }
  .variance-neg  { color: var(--red);   font-weight: 700; }
  .variance-zero { color: var(--text3); }

  .divider     { border: none; border-top: 1px solid var(--border); margin: 16px 0; }
  .flex-between { display: flex; justify-content: space-between; align-items: center; flex-direction: row-reverse; }
  .flex-gap    { display: flex; gap: 9px; align-items: center; flex-direction: row-reverse; flex-wrap: wrap; }
  .two-col     { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .three-col   { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; }
  .mt-16 { margin-top: 16px; }
  .full-width { width: 100%; }
  .progress-bar  { height: 4px; background: var(--surface3); border-radius: 2px; overflow: hidden; margin-top: 10px; }
  .progress-fill { height: 100%; border-radius: 2px; transition: width 0.3s; }
  .ingredient-row { display: flex; align-items: center; gap: 9px; margin-bottom: 8px; flex-direction: row-reverse; }

  .costing-toggle { display: flex; gap: 7px; flex-direction: row-reverse; margin-bottom: 16px; }
  .costing-btn { padding: 7px 16px; border-radius: 20px; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all 0.15s; border: 1px solid var(--border2); color: var(--text3); background: var(--surface2); font-family: 'Cairo', sans-serif; }
  .costing-btn.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  [data-theme="dark"] .costing-btn.active { color: #0d1117; }

  .branch-selector { display: flex; gap: 8px; flex-direction: row-reverse; flex-wrap: wrap; margin-bottom: 18px; }
  .branch-btn { padding: 6px 15px; border-radius: 20px; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: all 0.15s; border: 1px solid var(--border2); color: var(--text3); background: var(--surface2); font-family: 'Cairo', sans-serif; }
  .branch-btn:hover { border-color: var(--blue); color: var(--blue); }
  .branch-btn.active { background: rgba(37,99,235,0.12); border-color: var(--blue); color: var(--blue); }
  .branch-btn.all.active { background: rgba(37,99,235,0.10); border-color: var(--accent); color: var(--accent); }

  .transfer-arrow { display: flex; align-items: center; justify-content: center; font-size: 22px; color: var(--orange); padding: 0 6px; }

  /* ===== CSS الطباعة ===== */
  @media print {
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .no-print, .sidebar, .branch-selector, .costing-toggle, .form-grid, .tabs, .btn:not(.btn-noop) { display: none !important; }
    .main { margin-right: 0 !important; padding: 10px !important; }
    body { background: white !important; color: black !important; direction: rtl; font-family: 'Cairo', sans-serif; }
    .card { background: white !important; border: 1px solid #ddd !important; break-inside: avoid; box-shadow: none !important; }
    table { font-size: 11px !important; }
    th { background: #eef2ff !important; color: #1e3a8a !important; border: 1px solid #c7d2fe !important; }
    td { color: #374151 !important; border: 1px solid #e5e7eb !important; }
    .td-main { color: #111 !important; }
    .kpi-grid { display: grid !important; }
    .kpi-card { background: #f9f9f9 !important; border: 1px solid #ddd !important; box-shadow: none !important; }
    .kpi-value { font-size: 18px !important; }
    .report-summary { background: #f5f5f5 !important; }
    .pdf-print-header { display: block !important; padding: 12px 0 16px; border-bottom: 2px solid #1e3a8a; margin-bottom: 16px; }
    .pdf-print-header-hide { display: none !important; }
    @page { margin: 1.2cm; size: A4 landscape; }
  }
  .pdf-print-header { display: none; direction: rtl; }

  /* ===== نافذة الطباعة ===== */
  .print-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.80); z-index: 9999; display: flex; align-items: center; justify-content: center; }
  .print-modal { background: white; color: #111; width: 90vw; max-width: 1100px; max-height: 90vh; overflow-y: auto; border-radius: 14px; padding: 32px; direction: rtl; font-family: 'Cairo', sans-serif; }
  .print-modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 2px solid #e5e7eb; }
  .print-modal-title { font-size: 22px; font-weight: 900; color: #111; }
  .print-modal-sub { font-size: 12px; color: #6b7280; margin-top: 3px; }
  .print-company { font-size: 13px; color: #374151; }
  .print-date { font-size: 12px; color: #9ca3af; font-family: 'Cairo', sans-serif; }
  .print-table table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .print-table th { background: #eef2ff; padding: 9px 12px; text-align: right; font-size: 11px; font-weight: 800; color: #1e3a8a; border: 1px solid #c7d2fe; }
  .print-table td { padding: 8px 12px; border: 1px solid #e5e7eb; color: #374151; text-align: right; }
  .print-table tr:nth-child(even) td { background: #f8faff; }
  .print-table .td-total td { background: #eff6ff; font-weight: 800; color: #111; border-top: 2px solid #2563eb; }
  .print-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
  .print-kpi { background: #f5f8ff; border: 1px solid #dbeafe; border-radius: 9px; padding: 14px; text-align: center; }
  .print-kpi-label { font-size: 11px; color: #6b7280; margin-bottom: 5px; font-weight: 700; }
  .print-kpi-value { font-size: 22px; font-weight: 900; color: #1e3a8a; }
  .print-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 20px; padding-top: 16px; border-top: 1px solid #e5e7eb; }
  .print-btn { padding: 9px 20px; border-radius: 9px; font-family: 'Cairo', sans-serif; font-size: 13px; font-weight: 700; cursor: pointer; border: none; }
  .print-btn-do { background: #2563eb; color: #fff; }
  .print-btn-close { background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; }
  .short-neg { color: #dc2626; font-weight: 700; }
  .short-pos { color: #16a34a; font-weight: 700; }

  @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
  @keyframes fadeIn  { from{opacity:0} to{opacity:1} }
  @keyframes slideUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-track { background: var(--surface); }
  ::-webkit-scrollbar-thumb { background: var(--border2); border-radius: 3px; }

  /* ===== زر تبديل الثيم ===== */
  .theme-toggle-wrap {
    display: flex; align-items: center; gap: 0; margin-top: 12px;
    background: var(--surface2); border: 1px solid var(--border2);
    border-radius: 30px; padding: 3px; width: 100%;
  }
  .theme-btn {
    flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px;
    padding: 7px 10px; border-radius: 25px; font-size: 12px; font-weight: 700;
    cursor: pointer; border: none; background: transparent;
    color: var(--text3); font-family: 'Cairo', sans-serif; transition: all 0.2s;
  }
  .theme-btn.active { background: var(--accent); color: #fff; box-shadow: 0 2px 8px rgba(37,99,235,0.30); }
  [data-theme="dark"] .theme-btn.active { color: #0d1117; box-shadow: 0 2px 8px rgba(245,166,35,0.35); }
  .theme-btn:not(.active):hover { color: var(--text2); }

  /* Light theme sidebar */
  [data-theme="light"] .sidebar { box-shadow: -2px 0 16px rgba(37,99,235,0.07); }
  [data-theme="light"] .sidebar-logo { background: linear-gradient(135deg,#fff 0%,#f0f4ff 100%); border-bottom-color: #e0e8ff; }
  [data-theme="light"] .nav-section-header:hover { background: #f5f7ff; }
  [data-theme="light"] .nav-item.active { background: rgba(37,99,235,0.08); }
  [data-theme="light"] .vault-mini-card { background: #f8faff; border-color: #d4deff; }
  [data-theme="light"] .vault-mini-card.vault-main { background: #fffbf0; border-color: rgba(212,130,10,0.3); }
  [data-theme="light"] .nav-item.active { background: rgba(37,99,235,0.08); }
  [data-theme="light"] .role-badge { background: rgba(37,99,235,0.07); border-color: rgba(37,99,235,0.2); }
  [data-theme="light"] .totals-row td { background: rgba(37,99,235,0.04); }
  [data-theme="light"] .report-summary { background: #f0f4ff; border-color: #c7d2fe; }
  [data-theme="light"] .costing-btn { background: #fff; border-color: var(--border2); }
  [data-theme="light"] .branch-btn { background: #fff; }
  [data-theme="light"] .print-modal-overlay { background: rgba(0,0,0,0.5); }
  /* ════════════════════════════════════════
     SlidePanel — شريط جانبي منزلق ERP
     ════════════════════════════════════════ */

  /* Form داخل الـ SlidePanel */
  .sp-form-group {
    margin-bottom: 16px;
  }
  .sp-label {
    display: block;
    font-size: 11.5px;
    font-weight: 700;
    color: var(--text2);
    margin-bottom: 5px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .sp-label .req { color: var(--accent); margin-right: 2px; }
  .sp-err {
    font-size: 10.5px;
    color: var(--red);
    margin-top: 3px;
    display: flex;
    align-items: center;
    gap: 4px;
  }

  /* Divider داخل الـ Panel */
  .sp-section {
    margin-bottom: 18px;
    padding-bottom: 18px;
    border-bottom: 1px solid var(--border);
  }
  .sp-section-title {
    font-size: 10px;
    font-weight: 800;
    color: var(--text3);
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sp-section-title::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--border);
  }

  /* Actions footer */
  .sp-actions {
    display: flex;
    gap: 8px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
    margin-top: 8px;
  }

  /* Auto-calc display */
  .sp-calc-display {
    background: linear-gradient(135deg, rgba(31,212,160,0.08), rgba(31,212,160,0.03));
    border: 1px solid rgba(31,212,160,0.2);
    border-radius: 8px;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .sp-calc-label { font-size: 11px; color: var(--text3); }
  .sp-calc-value { font-family: 'Cairo', sans-serif; font-size: 15px; font-weight: 800; color: var(--green); }

  /* ── List View Toolbar ── */
  .list-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  .list-toolbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    flex: 1;
  }
  .list-toolbar-left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }
  .list-search {
    position: relative;
    flex: 1;
    min-width: 180px;
    max-width: 280px;
  }
  .list-search input { padding-right: 32px; }
  .list-search-icon {
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text3);
    font-size: 14px;
    pointer-events: none;
  }

  /* ── btn-add — زر الإضافة الرئيسي ── */
  .btn-add {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 16px;
    background: var(--accent);
    color: #fff;
    border: none;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 800;
    font-family: 'Cairo', sans-serif;
    cursor: pointer;
    transition: all 0.15s;
    white-space: nowrap;
  }
  .btn-add:hover {
    background: var(--accent2);
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
  }
  .btn-add:active { transform: translateY(0); }

  /* dark / midnight / teal: accent فاتح → نص أبيض ✓ (default فوق) */
  /* light: accent أزرق     → نص أبيض ✓ */
  /* emerald: accent أخضر   → نص أبيض ✓ */
  /* rose: accent وردي      → نص أبيض ✓ */
  /* الاستثناء الوحيد: ثيم slate حيث الـ accent غامق جداً → أبيض كمان ✓ */
  [data-theme="dark"]     .btn-add { color: #fff; }
  [data-theme="midnight"] .btn-add { color: #fff; }
  [data-theme="light"]    .btn-add { color: #fff; }
  [data-theme="emerald"]  .btn-add { color: #fff; }
  [data-theme="rose"]     .btn-add { color: #fff; }
  [data-theme="teal"]     .btn-add { color: #fff; }
  [data-theme="slate"]    .btn-add { color: #fff; }

  /* ── Empty state ── */
  .empty-state {
    text-align: center;
    padding: 48px 24px;
    color: var(--text3);
  }
  .empty-state-icon { font-size: 36px; margin-bottom: 12px; opacity: 0.5; }
  .empty-state-title { font-size: 14px; font-weight: 700; color: var(--text2); margin-bottom: 6px; }
  .empty-state-sub { font-size: 12px; }

  /* ── Row Actions ── */
  .row-actions { display: flex; gap: 4px; opacity: 0; transition: opacity 0.15s; }
  tr:hover .row-actions { opacity: 1; }

  /* Preview strip inside SlidePanel (e.g. transfer preview) */
  .sp-preview {
    background: rgba(251,146,60,0.07);
    border: 1px solid rgba(251,146,60,0.18);
    border-radius: 10px;
    padding: 12px 14px;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 4px;
  }

`;

export default styles;
