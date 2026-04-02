import { useState } from 'react';
import SlidePanel from '../components/SlidePanel';
import { ALL_PAGES } from '../hooks/useUsers';
import { withErrorBoundary } from '../components/ErrorBoundary';

// ── مجموعات الألوان للأدوار ───────────────────────────────────────
const ROLE_COLORS = {
  "مدير النظام":  "#f5a623",
  "مدير الفرع":   "#5ba4f5",
  "محاسب":        "#1fd4a0",
  "أمين المخزن":  "#a78bfa",
  "كاشير":        "#fb923c",
  "مخصص":         "#e879f9",
};

const PRESET_ROLES = ["مدير الفرع","محاسب","أمين المخزن","كاشير","مخصص"];
const PRESET_COLORS = ["#f5a623","#5ba4f5","#1fd4a0","#a78bfa","#fb923c","#e879f9","#34d399","#f87171"];

// ── الصفحات مجمعة حسب القسم ─────────────────────────────────────
const PAGE_SECTIONS = ALL_PAGES.reduce((acc, p) => {
  if (!acc[p.section]) acc[p.section] = [];
  acc[p.section].push(p);
  return acc;
}, {});

// ── مكون حقل الإدخال ─────────────────────────────────────────────
function F({ label, required, error, children }) {
  return (
    <div className="sp-form-group">
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

// ── بطاقة المستخدم ────────────────────────────────────────────────
function UserCard({ user, onEdit, onDelete, onToggle, onPermissions, currentUserId }) {
  const isSelf  = user.id === currentUserId;
  const roleColor = ROLE_COLORS[user.role] || "#7f8c8d";
  const permCount = user.permissions === null ? ALL_PAGES.length : (user.permissions || []).length;

  return (
    <div style={{
      background: "var(--surface)",
      border: `1px solid ${user.active ? "var(--border)" : "rgba(240,82,82,0.25)"}`,
      borderRadius: 12,
      padding: "16px 18px",
      display: "flex",
      alignItems: "center",
      gap: 14,
      transition: "border-color 0.2s",
      opacity: user.active ? 1 : 0.7,
    }}>
      {/* أفاتار */}
      <div style={{
        width: 44, height: 44, borderRadius: 12, flexShrink: 0,
        background: `${user.color || roleColor}22`,
        border: `2px solid ${user.color || roleColor}55`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 18, fontWeight: 900, color: user.color || roleColor,
      }}>
        {(user.name || user.id).charAt(0)}
      </div>

      {/* معلومات */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ fontWeight: 800, fontSize: 14, color: "var(--text)" }}>{user.name || user.id}</span>
          {user.isAdmin && (
            <span style={{ fontSize: 9, fontWeight: 800, padding: "2px 7px", borderRadius: 10, background: "rgba(245,166,35,0.15)", color: "#f5a623", border: "1px solid rgba(245,166,35,0.3)" }}>
              ADMIN
            </span>
          )}
          {isSelf && (
            <span style={{ fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 10, background: "rgba(31,212,160,0.15)", color: "var(--green)", border: "1px solid rgba(31,212,160,0.25)" }}>
              أنت
            </span>
          )}
          {!user.active && (
            <span style={{ fontSize: 9, fontWeight: 700, padding: "2px 7px", borderRadius: 10, background: "rgba(240,82,82,0.15)", color: "var(--red)", border: "1px solid rgba(240,82,82,0.3)" }}>
              موقوف
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, color: "var(--text2)" }}>
            🆔 <span style={{ fontFamily: "'Cairo',sans-serif", color: "var(--accent)" }}>{user.id}</span>
          </span>
          <span style={{
            fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 8,
            background: `${user.color || roleColor}18`,
            color: user.color || roleColor,
            border: `1px solid ${user.color || roleColor}35`,
          }}>{user.role}</span>
          <span style={{ fontSize: 10, color: "var(--text3)" }}>
            {user.permissions === null ? "✅ وصول كامل" : `🔒 ${permCount} صفحة`}
          </span>
        </div>
      </div>

      {/* أزرار */}
      {!user.isAdmin && (
        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          <button
            title="إدارة الصلاحيات"
            onClick={() => onPermissions(user)}
            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--surface2)", color: "var(--purple)", cursor: "pointer", fontSize: 13 }}>
            🔐
          </button>
          <button
            title="تعديل"
            onClick={() => onEdit(user)}
            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--surface2)", color: "var(--blue)", cursor: "pointer", fontSize: 13 }}>
            ✏️
          </button>
          <button
            title={user.active ? "إيقاف الحساب" : "تفعيل الحساب"}
            onClick={() => onToggle(user.id)}
            style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--surface2)", color: user.active ? "var(--orange)" : "var(--green)", cursor: "pointer", fontSize: 13 }}>
            {user.active ? "⏸" : "▶️"}
          </button>
          {!isSelf && (
            <button
              title="حذف"
              onClick={() => onDelete(user.id)}
              style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(240,82,82,0.3)", background: "rgba(240,82,82,0.06)", color: "var(--red)", cursor: "pointer", fontSize: 13 }}>
              🗑
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// المكون الرئيسي
// ══════════════════════════════════════════════════════════════════
function UserManagement({ users, addUser, updateUser, deleteUser, toggleActive, setPermissions, currentUserId }) {

  const [panel,       setPanel]       = useState(false);   // فتح/إغلاق لوحة الإضافة/التعديل
  const [permPanel,   setPermPanel]   = useState(false);   // لوحة الصلاحيات
  const [editUser,    setEditUser]    = useState(null);     // المستخدم الذي يتم تعديله
  const [permUser,    setPermUser]    = useState(null);     // المستخدم الذي تتم إدارة صلاحياته
  const [confirmDel,  setConfirmDel]  = useState(null);    // تأكيد الحذف
  const [search,      setSearch]      = useState("");

  // ── حالة النموذج ────────────────────────────────────────────
  const emptyForm = { id: "", password: "", name: "", role: "مدير الفرع", color: "#5ba4f5" };
  const [form,   setForm]   = useState(emptyForm);
  const [errors, setErrors] = useState({});

  // ── حالة الصلاحيات ──────────────────────────────────────────
  const [tempPerms, setTempPerms] = useState([]);

  // ── فلترة المستخدمين ────────────────────────────────────────
  const filtered = users.filter(u =>
    !search ||
    u.id.toLowerCase().includes(search.toLowerCase()) ||
    (u.name || "").includes(search) ||
    (u.role || "").includes(search)
  );

  // ── فتح نموذج الإضافة ───────────────────────────────────────
  const openAdd = () => {
    setEditUser(null);
    setForm(emptyForm);
    setErrors({});
    setPanel(true);
  };

  // ── فتح نموذج التعديل ───────────────────────────────────────
  const openEdit = (user) => {
    setEditUser(user);
    setForm({ id: user.id, password: user.password, name: user.name || "", role: user.role, color: user.color || "#5ba4f5" });
    setErrors({});
    setPanel(true);
  };

  // ── فتح لوحة الصلاحيات ──────────────────────────────────────
  const openPermissions = (user) => {
    setPermUser(user);
    setTempPerms(user.permissions === null ? ALL_PAGES.map(p => p.id) : [...(user.permissions || [])]);
    setPermPanel(true);
  };

  // ── حفظ الصلاحيات ───────────────────────────────────────────
  const savePermissions = () => {
    setPermissions(permUser.id, tempPerms);
    setPermPanel(false);
  };

  // ── تبديل صلاحية واحدة ──────────────────────────────────────
  const togglePerm = (pageId) => {
    setTempPerms(prev =>
      prev.includes(pageId) ? prev.filter(x => x !== pageId) : [...prev, pageId]
    );
  };

  // ── تبديل قسم كامل ──────────────────────────────────────────
  const toggleSection = (sectionPages) => {
    const ids = sectionPages.map(p => p.id);
    const allOn = ids.every(id => tempPerms.includes(id));
    if (allOn) setTempPerms(prev => prev.filter(x => !ids.includes(x)));
    else setTempPerms(prev => [...new Set([...prev, ...ids])]);
  };

  // ── تحقق من صحة النموذج ─────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!form.id.trim())            e.id       = "مطلوب";
    else if (!/^[a-z0-9_]+$/i.test(form.id.trim())) e.id = "أحرف إنجليزية وأرقام فقط";
    else if (!editUser && users.find(u => u.id === form.id.trim())) e.id = "اسم مستخدم مكرر";
    if (!form.password.trim())      e.password = "مطلوب";
    else if (form.password.length < 3) e.password = "3 أحرف على الأقل";
    if (!form.name.trim())          e.name     = "مطلوب";
    if (!form.role)                 e.role     = "مطلوب";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ── حفظ المستخدم ────────────────────────────────────────────
  const saveUser = () => {
    if (!validate()) return;
    if (editUser) {
      updateUser(editUser.id, {
        password: form.password,
        name:     form.name.trim(),
        role:     form.role,
        color:    form.color,
      });
    } else {
      addUser({
        id:          form.id.trim().toLowerCase(),
        password:    form.password,
        name:        form.name.trim(),
        role:        form.role,
        color:       form.color,
        permissions: [],
      });
    }
    setPanel(false);
  };

  // ── حذف مستخدم ──────────────────────────────────────────────
  const confirmDelete = () => {
    deleteUser(confirmDel);
    setConfirmDel(null);
  };

  // ── إحصائيات ─────────────────────────────────────────────────
  const activeCount   = users.filter(u => u.active).length;
  const inactiveCount = users.filter(u => !u.active).length;

  return (
    <div style={{ padding: "24px 28px", maxWidth: 900, margin: "0 auto" }}>

      {/* ── العنوان ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 900, color: "var(--text)", margin: 0 }}>👥 إدارة المستخدمين والصلاحيات</h2>
          <p style={{ fontSize: 12, color: "var(--text3)", marginTop: 4 }}>
            إنشاء الحسابات وتحديد صلاحيات الوصول لكل مستخدم
          </p>
        </div>
        <button
          onClick={openAdd}
          style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: "var(--accent)", color: "#fff", fontFamily: "Cairo,sans-serif", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
          + مستخدم جديد
        </button>
      </div>

      {/* ── بطاقات إحصاء ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "إجمالي المستخدمين", value: users.length,    color: "var(--blue)",   icon: "👥" },
          { label: "نشطون",             value: activeCount,     color: "var(--green)",  icon: "✅" },
          { label: "موقوفون",           value: inactiveCount,   color: "var(--red)",    icon: "⛔" },
        ].map(k => (
          <div key={k.label} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 22 }}>{k.icon}</span>
            <div>
              <div style={{ fontFamily: "'Cairo',sans-serif", fontSize: 22, fontWeight: 900, color: k.color }}>{k.value}</div>
              <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>{k.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ── بحث ── */}
      <div style={{ position: "relative", marginBottom: 16 }}>
        <input
          className="form-input"
          placeholder="🔍 بحث بالاسم أو المعرف أو الدور..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ paddingRight: 38 }}
        />
      </div>

      {/* ── قائمة المستخدمين ── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: 40, color: "var(--text3)", fontSize: 13 }}>
            لا يوجد مستخدمون مطابقون
          </div>
        )}
        {filtered.map(user => (
          <UserCard
            key={user.id}
            user={user}
            currentUserId={currentUserId}
            onEdit={openEdit}
            onDelete={(id) => setConfirmDel(id)}
            onToggle={toggleActive}
            onPermissions={openPermissions}
          />
        ))}
      </div>

      {/* ══ لوحة إضافة / تعديل مستخدم ══ */}
      <SlidePanel
        open={panel}
        onClose={() => setPanel(false)}
        title={editUser ? `✏️ تعديل: ${editUser.name || editUser.id}` : "👤 إضافة مستخدم جديد"}
        width={440}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

          {/* معرف المستخدم */}
          {!editUser && (
            <F label="معرف المستخدم (username)" required error={errors.id}>
              <input
                className={`form-input${errors.id ? " error" : ""}`}
                placeholder="مثال: john01"
                value={form.id}
                onChange={e => { setForm(f => ({ ...f, id: e.target.value })); setErrors(v => ({ ...v, id: "" })); }}
                style={{ fontFamily: "'Cairo',sans-serif", direction: "ltr", textAlign: "left" }}
              />
              <div style={{ fontSize: 10, color: "var(--text3)", marginTop: 3 }}>أحرف إنجليزية وأرقام فقط، لا يمكن تغييره لاحقاً</div>
            </F>
          )}

          {/* الاسم */}
          <F label="الاسم الكامل" required error={errors.name}>
            <input
              className={`form-input${errors.name ? " error" : ""}`}
              placeholder="مثال: أحمد محمد"
              value={form.name}
              onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setErrors(v => ({ ...v, name: "" })); }}
            />
          </F>

          {/* كلمة المرور */}
          <F label="كلمة المرور" required error={errors.password}>
            <input
              className={`form-input${errors.password ? " error" : ""}`}
              type="text"
              placeholder="كلمة المرور"
              value={form.password}
              onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setErrors(v => ({ ...v, password: "" })); }}
              style={{ fontFamily: "'Cairo',sans-serif", direction: "ltr", textAlign: "left" }}
            />
          </F>

          {/* الدور */}
          <F label="الدور الوظيفي" required error={errors.role}>
            <select
              className="form-select"
              value={form.role}
              onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
              {PRESET_ROLES.map(r => <option key={r}>{r}</option>)}
            </select>
          </F>

          {/* اللون */}
          <F label="لون الهوية">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, color: c }))}
                  style={{
                    width: 28, height: 28, borderRadius: 8, background: c, border: "none",
                    cursor: "pointer", outline: form.color === c ? `3px solid ${c}` : "none",
                    outlineOffset: 2, transform: form.color === c ? "scale(1.15)" : "scale(1)",
                    transition: "transform 0.1s",
                  }}
                />
              ))}
            </div>
          </F>

          {/* معاينة */}
          {form.name && (
            <div style={{ padding: "10px 14px", borderRadius: 10, background: `${form.color}12`, border: `1px solid ${form.color}30`, display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: `${form.color}22`, border: `2px solid ${form.color}55`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 900, color: form.color }}>
                {form.name.charAt(0)}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, color: "var(--text)" }}>{form.name}</div>
                <div style={{ fontSize: 10, color: "var(--text3)", fontFamily: "'Cairo',sans-serif" }}>{form.id || "username"} · {form.role}</div>
              </div>
            </div>
          )}

        </div>

        <div className="sp-actions" style={{ marginTop: 20 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={saveUser}>
            {editUser ? "💾 حفظ التعديلات" : "✅ إنشاء الحساب"}
          </button>
          <button className="btn btn-ghost" onClick={() => setPanel(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ لوحة الصلاحيات ══ */}
      <SlidePanel
        open={permPanel}
        onClose={() => setPermPanel(false)}
        title={`🔐 صلاحيات: ${permUser?.name || permUser?.id || ""}`}
        width={480}
      >
        {permUser && (
          <>
            {/* رأس اللوحة */}
            <div style={{ padding: "10px 14px", borderRadius: 10, background: `${permUser.color || "#5ba4f5"}10`, border: `1px solid ${permUser.color || "#5ba4f5"}25`, marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: `${permUser.color || "#5ba4f5"}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, color: permUser.color || "#5ba4f5" }}>
                  {(permUser.name || permUser.id).charAt(0)}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>{permUser.name}</div>
                  <div style={{ fontSize: 10, color: "var(--text3)" }}>{tempPerms.length} صفحة محددة</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => setTempPerms(ALL_PAGES.map(p => p.id))}
                  style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid var(--green)", background: "rgba(31,212,160,0.08)", color: "var(--green)", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "Cairo,sans-serif" }}>
                  ✅ تحديد الكل
                </button>
                <button
                  onClick={() => setTempPerms([])}
                  style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--surface2)", color: "var(--text2)", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "Cairo,sans-serif" }}>
                  ☐ إلغاء الكل
                </button>
              </div>
            </div>

            {/* الصفحات حسب القسم */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14, maxHeight: "calc(100vh - 320px)", overflowY: "auto", paddingLeft: 4 }}>
              {Object.entries(PAGE_SECTIONS).map(([section, pages]) => {
                const allOn = pages.every(p => tempPerms.includes(p.id));
                const someOn = pages.some(p => tempPerms.includes(p.id));
                return (
                  <div key={section} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
                    {/* رأس القسم */}
                    <div
                      onClick={() => toggleSection(pages)}
                      style={{ padding: "10px 14px", background: "var(--surface2)", display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}>
                      <span style={{ fontWeight: 800, fontSize: 13, color: "var(--text)" }}>{section}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 10, color: "var(--text3)" }}>{pages.filter(p => tempPerms.includes(p.id)).length}/{pages.length}</span>
                        <div style={{
                          width: 18, height: 18, borderRadius: 5, border: `2px solid ${allOn ? "var(--green)" : someOn ? "var(--accent)" : "var(--border2)"}`,
                          background: allOn ? "var(--green)" : someOn ? "rgba(245,166,35,0.2)" : "transparent",
                          display: "flex", alignItems: "center", justifyContent: "center",
                        }}>
                          {allOn && <span style={{ color: "#fff", fontSize: 11, fontWeight: 900 }}>✓</span>}
                          {someOn && !allOn && <span style={{ color: "var(--accent)", fontSize: 11, fontWeight: 900 }}>─</span>}
                        </div>
                      </div>
                    </div>
                    {/* الصفحات */}
                    <div style={{ padding: "8px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
                      {pages.map(page => {
                        const on = tempPerms.includes(page.id);
                        return (
                          <label
                            key={page.id}
                            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                            <span style={{ fontSize: 13, color: on ? "var(--text)" : "var(--text3)", fontWeight: on ? 700 : 400 }}>
                              {page.label}
                            </span>
                            <div
                              onClick={() => togglePerm(page.id)}
                              style={{
                                width: 40, height: 22, borderRadius: 11, position: "relative", cursor: "pointer",
                                background: on ? "var(--green)" : "var(--surface3)",
                                border: `1px solid ${on ? "var(--green)" : "var(--border2)"}`,
                                transition: "background 0.2s",
                                flexShrink: 0,
                              }}>
                              <div style={{
                                position: "absolute", top: 2,
                                right: on ? 2 : undefined,
                                left: on ? undefined : 2,
                                width: 16, height: 16, borderRadius: "50%",
                                background: on ? "#fff" : "var(--text3)",
                                transition: "all 0.2s",
                              }}/>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sp-actions" style={{ marginTop: 16 }}>
              <button className="btn btn-primary" style={{ flex: 1, background: "var(--purple)" }} onClick={savePermissions}>
                🔐 حفظ الصلاحيات
              </button>
              <button className="btn btn-ghost" onClick={() => setPermPanel(false)}>إلغاء</button>
            </div>
          </>
        )}
      </SlidePanel>

      {/* ══ تأكيد الحذف ══ */}
      {confirmDel && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, backdropFilter: "blur(4px)" }}>
          <div style={{ background: "var(--surface)", border: "1px solid rgba(240,82,82,0.3)", borderRadius: 16, padding: "28px 32px", maxWidth: 380, width: "90%", textAlign: "center" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
            <div style={{ fontWeight: 900, fontSize: 16, marginBottom: 8, color: "var(--text)" }}>حذف المستخدم</div>
            <div style={{ fontSize: 13, color: "var(--text2)", marginBottom: 20 }}>
              سيتم حذف الحساب نهائياً ولا يمكن التراجع. هل أنت متأكد؟
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                onClick={confirmDelete}
                style={{ padding: "9px 24px", borderRadius: 9, border: "none", background: "var(--red)", color: "#fff", fontFamily: "Cairo,sans-serif", fontWeight: 800, cursor: "pointer" }}>
                حذف
              </button>
              <button
                onClick={() => setConfirmDel(null)}
                style={{ padding: "9px 24px", borderRadius: 9, border: "1px solid var(--border2)", background: "var(--surface2)", color: "var(--text2)", fontFamily: "Cairo,sans-serif", cursor: "pointer" }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const UserManagementSafe = withErrorBoundary(UserManagement, 'UserManagement');
export default UserManagementSafe;
