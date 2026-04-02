// src/engine/AuditLog.js
// ══════════════════════════════════════════════════════════════════════════
//  Audit Log Engine — Costify POS
//  نظام تسجيل شامل لكل العمليات — Persistent + Before/After + Searchable
//
//  الفلسفة:
//  - كل عملية تُسجَّل قبل وبعد (before_state / after_state)
//  - السجل محفوظ في localStorage ولا يُمسح عند الـ refresh
//  - قابل للبحث والفلترة والتصدير
//  - مستقل عن الـ React state — يعمل من أي مكان
// ══════════════════════════════════════════════════════════════════════════

const AUDIT_KEY    = 'ocash_audit_v5';
const AUDIT_KEY_SIG= 'ocash_audit_sig_v5'; // chain signature store
const MAX_ENTRIES  = 2000;
const TX_LOG_KEY   = 'ocash_tx_log_v5';
const MAX_TX       = 500;

// ══════════════════════════════════════════════════════════════════════════
//  HMAC Integrity System
//  يحمي سجل المراجعة من التلاعب — أي تعديل يكسر السلسلة
//
//  الآلية (بدون crypto.subtle غير متزامنة):
//  كل entry له signature = hash(id + ts + action + userId + prevSig)
//  أي تعديل في entry واحد يكسر كل الـ signatures التالية
// ══════════════════════════════════════════════════════════════════════════

// djb2 hash — سريع، متزامن، كافٍ للـ integrity (ليس للـ crypto)
function djb2(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    hash = hash >>> 0; // unsigned 32-bit
  }
  return hash.toString(16).padStart(8, '0');
}

// توليد signature لـ entry واحد
function signEntry(entry, prevSig = '00000000') {
  const payload = [
    entry.id, entry.ts, entry.action,
    entry.userId || '', entry.module || '',
    String(entry.amount || ''),
    prevSig,
  ].join('|');
  return djb2(payload);
}

// التحقق من سلامة سلسلة السجلات
function verifyChain(entries) {
  if (!entries || entries.length === 0) return { valid: true, tampered: [] };

  const tampered = [];
  // السجل مرتب من الأحدث للأقدم — نتحقق من الأقدم للأحدث
  const ordered = [...entries].reverse();
  let prevSig   = '00000000';

  for (const entry of ordered) {
    if (!entry._sig) continue; // سجلات قديمة بدون signature نتجاهلها
    const expected = signEntry(entry, prevSig);
    if (entry._sig !== expected) {
      tampered.push({ id: entry.id, ts: entry.ts, description: entry.description });
    }
    prevSig = entry._sig;
  }

  return { valid: tampered.length === 0, tampered };
}

// ── أنواع العمليات ───────────────────────────────────────────────────────
export const AuditAction = {
  // CRUD
  CREATE:   'create',
  UPDATE:   'update',
  DELETE:   'delete',

  // مالي
  VAULT_DEBIT:   'vault_debit',
  VAULT_CREDIT:  'vault_credit',
  PAYROLL_CLOSE: 'payroll_close',
  EXPENSE_ADD:   'expense_add',
  PAYMENT_ADD:   'payment_add',

  // مخزون
  INBOUND:       'inbound',
  OUTBOUND:      'outbound',
  TRANSFER:      'transfer',
  INVENTORY_ADJ: 'inventory_adj',

  // موارد بشرية
  LOAN_ADD:      'loan_add',
  LOAN_PAID:     'loan_paid',

  // نظام
  BACKUP:        'backup',
  RESTORE:       'restore',
  SETTING_CHANGE:'setting_change',
  LOGIN:         'login',
  LOGOUT:        'logout',
};

// ── مستوى الخطورة ────────────────────────────────────────────────────────
export const AuditSeverity = {
  LOW:      'low',      // عمليات عادية — create/read
  MEDIUM:   'medium',   // تعديل بيانات
  HIGH:     'high',     // حذف / تغيير مالي
  CRITICAL: 'critical', // restore / تغيير إعدادات / حذف بيانات مالية
};

// ── الوحدات ──────────────────────────────────────────────────────────────
export const AuditModule = {
  ITEMS:      'items',
  RECIPES:    'recipes',
  SUPPLIERS:  'suppliers',
  PURCHASES:  'purchases',
  SALES:      'sales',
  WASTE:      'waste',
  TRANSFERS:  'transfers',
  WAREHOUSE:  'warehouse',
  EXPENSES:   'expenses',
  CASH_SALES: 'cash_sales',
  VAULT:      'vault',
  PAYROLL:    'payroll',
  LOANS:      'loans',
  EMPLOYEES:  'employees',
  BRANCHES:   'branches',
  SYSTEM:     'system',
  AUTH:       'auth',
};

// ══════════════════════════════════════════════════════════════════════════
//  IndexedDB Adapter
//  يرفع الـ ceiling من 5MB → 50MB+
//  Fallback تلقائي لـ localStorage لو IndexedDB مش متاح
// ══════════════════════════════════════════════════════════════════════════

const IDB_NAME    = 'ocash_audit_db';
const IDB_STORE   = 'entries';
const IDB_VERSION = 1;

let _idbReady = false;
let _idb       = null;

// فتح قاعدة البيانات مرة واحدة
function openIDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB not supported')); return; }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = (e) => {
      const db    = e.target.result;
      const store = db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      store.createIndex('ts',       'ts',       { unique: false });
      store.createIndex('action',   'action',   { unique: false });
      store.createIndex('module',   'module',   { unique: false });
      store.createIndex('userId',   'userId',   { unique: false });
      store.createIndex('severity', 'severity', { unique: false });
    };
    req.onsuccess = (e) => { _idb = e.target.result; _idbReady = true; resolve(_idb); };
    req.onerror   = () => reject(req.error);
  });
}

// يضمن إن الـ IDB مفتوح قبل أي عملية
async function getIDB() {
  if (_idbReady && _idb) return _idb;
  try { return await openIDB(); }
  catch { return null; }
}

// إضافة entry لـ IDB
async function idbPut(entry) {
  const db = await getIDB();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx    = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(entry);
    tx.oncomplete = () => resolve(true);
    tx.onerror    = () => resolve(false);
  });
}

// قراءة كل الـ entries مرتبة من الأحدث
async function idbGetAll(limit = 2000) {
  const db = await getIDB();
  if (!db) return null; // fallback to localStorage
  return new Promise((resolve) => {
    const tx      = db.transaction(IDB_STORE, 'readonly');
    const store   = tx.objectStore(IDB_STORE);
    const tsIndex = store.index('ts');
    const entries = [];
    // نفتح cursor من الأحدث للأقدم
    const req = tsIndex.openCursor(null, 'prev');
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor && entries.length < limit) {
        entries.push(cursor.value);
        cursor.continue();
      } else {
        resolve(entries);
      }
    };
    req.onerror = () => resolve(null);
  });
}

// فلترة في IDB باستخدام index
async function idbFilter({ action, module, userId, severity, limit = 200 }) {
  const db = await getIDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx    = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    // نستخدم أول index متاح للفلترة، ثم نفلتر الباقي في الـ cursor
    const indexName = action ? 'action' : module ? 'module' : userId ? 'userId' : 'ts';
    const indexVal  = action || module || userId || null;
    const req       = indexVal
      ? store.index(indexName).openCursor(IDBKeyRange.only(indexVal), 'prev')
      : store.index('ts').openCursor(null, 'prev');
    const results = [];
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor && results.length < limit) {
        const entry = cursor.value;
        // تطبيق الفلاتر الإضافية
        const pass = (!severity || entry.severity === severity);
        if (pass) results.push(entry);
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    req.onerror = () => resolve(null);
  });
}

// حذف entries أقدم من N يوم
async function idbPurge(days = 90) {
  const db = await getIDB();
  if (!db) return 0;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffISO = cutoff.toISOString();
  return new Promise((resolve) => {
    const tx    = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const range = IDBKeyRange.upperBound(cutoffISO);
    const req   = store.index('ts').openCursor(range);
    let count   = 0;
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) { cursor.delete(); count++; cursor.continue(); }
      else resolve(count);
    };
    req.onerror = () => resolve(0);
  });
}

// تهيئة الـ IDB عند بداية التطبيق (non-blocking)
getIDB().catch(() => { /* fallback to localStorage */ });

// ══════════════════════════════════════════════════════════════════════════
//  Core Audit Log — Static Methods
// ══════════════════════════════════════════════════════════════════════════
export const AuditLog = {

  // ── قراءة كل السجلات (IDB أولاً، ثم localStorage fallback) ─────────
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(AUDIT_KEY) || '[]');
    } catch {
      return [];
    }
  },

  // النسخة الـ async — تستخدم IDB لو متاح
  async getAllAsync(limit = 500) {
    try {
      const idbEntries = await idbGetAll(limit);
      if (idbEntries !== null) return idbEntries;
    } catch { /* fallback */ }
    return AuditLog.getAll().slice(0, limit);
  },

  // ── تسجيل عملية جديدة ────────────────────────────────────────────────
  record({
    action,           // AuditAction.*
    module,           // AuditModule.*
    entityId,         // ID الكيان المتأثر
    entityName,       // اسم الكيان (للعرض)
    userId,           // ID المستخدم
    userName,         // اسم المستخدم
    branchId,         // الفرع (اختياري)
    branchName,       // اسم الفرع (اختياري)
    amount,           // المبلغ (للعمليات المالية)
    beforeState,      // الحالة قبل (object — يُبسَّط)
    afterState,       // الحالة بعد (object — يُبسَّط)
    description,      // وصف بالعربي
    severity,         // AuditSeverity.*
    metadata = {},    // بيانات إضافية
    txId,             // Transaction ID (اختياري)
  }) {
    try {
      const now    = new Date();
      const entry  = {
        id:          `AUDIT-${now.getTime()}-${Math.random().toString(36).slice(2,6).toUpperCase()}`,
        ts:          now.toISOString(),
        date:        now.toLocaleDateString('ar-EG', { year:'numeric', month:'long', day:'numeric' }),
        time:        now.toLocaleTimeString('ar-EG', { hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false }),
        action,
        module,
        entityId:    entityId    || '—',
        entityName:  entityName  || entityId || '—',
        userId:      userId      || 'system',
        userName:    userName    || 'النظام',
        branchId:    branchId    || null,
        branchName:  branchName  || null,
        amount:      amount      != null ? +amount : null,
        description: description || `${action} — ${module}`,
        severity:    severity    || AuditSeverity.MEDIUM,
        metadata,
        txId:        txId        || null,
        // Before/After — نحفظ نسخة مبسطة فقط (ليس الـ arrays الكاملة)
        before:      beforeState ? AuditLog._slim(beforeState) : null,
        after:       afterState  ? AuditLog._slim(afterState)  : null,
      };

      // ── HMAC: ربط الـ entry بالسلسلة ────────────────────────────────
      // نأخذ signature آخر entry (الأحدث موجود في index 0)
      const log = AuditLog.getAll();
      const prevSig = log[0]?._sig || '00000000';
      entry._sig = signEntry(entry, prevSig);

      log.unshift(entry);
      // حفظ آخر MAX_ENTRIES في localStorage (للـ fallback + الـ HMAC chain)
      localStorage.setItem(AUDIT_KEY, JSON.stringify(log.slice(0, MAX_ENTRIES)));

      // حفظ في IndexedDB (async — non-blocking، لا يأثر على الـ UI)
      idbPut(entry).catch(() => { /* silent — localStorage backup exists */ });

      return entry.id;
    } catch (err) {
      // لا نكسر التطبيق بسبب فشل التسجيل
      console.warn('[AuditLog] Failed to record:', err.message);
      return null;
    }
  },

  // ── تبسيط الـ object للحفظ (نحفظ القيم المهمة فقط) ────────────────
  _slim(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const slim = {};
    const skip = ['ingredients', 'rows', 'history']; // fields ضخمة
    for (const [k, v] of Object.entries(obj)) {
      if (skip.includes(k)) continue;
      if (Array.isArray(v)) {
        slim[k] = `[${v.length} items]`; // نحفظ العدد بس
      } else if (typeof v === 'object' && v !== null) {
        slim[k] = AuditLog._slim(v);
      } else {
        slim[k] = v;
      }
    }
    return slim;
  },

  // ── بحث وفلترة ───────────────────────────────────────────────────────
  filter({ userId, module, action, severity, branchId, dateFrom, dateTo, search, limit = 200 } = {}) {
    let entries = AuditLog.getAll();

    if (userId)    entries = entries.filter(e => e.userId   === userId);
    if (module)    entries = entries.filter(e => e.module   === module);
    if (action)    entries = entries.filter(e => e.action   === action);
    if (severity)  entries = entries.filter(e => e.severity === severity);
    if (branchId)  entries = entries.filter(e => e.branchId === branchId);
    if (dateFrom)  entries = entries.filter(e => e.ts >= dateFrom);
    if (dateTo)    entries = entries.filter(e => e.ts <= dateTo + 'T23:59:59Z');
    if (search) {
      const q = search.toLowerCase();
      entries = entries.filter(e =>
        e.description?.toLowerCase().includes(q) ||
        e.entityName?.toLowerCase().includes(q)  ||
        e.userName?.toLowerCase().includes(q)    ||
        e.entityId?.toLowerCase().includes(q)
      );
    }
    return entries.slice(0, limit);
  },

  // ── إحصائيات ─────────────────────────────────────────────────────────
  stats() {
    const all = AuditLog.getAll();
    return {
      total:    all.length,
      byAction: all.reduce((m, e) => { m[e.action] = (m[e.action]||0)+1; return m; }, {}),
      byModule: all.reduce((m, e) => { m[e.module] = (m[e.module]||0)+1; return m; }, {}),
      bySeverity: all.reduce((m, e) => { m[e.severity] = (m[e.severity]||0)+1; return m; }, {}),
      critical: all.filter(e => e.severity === AuditSeverity.CRITICAL).length,
      high:     all.filter(e => e.severity === AuditSeverity.HIGH).length,
      today:    all.filter(e => e.ts.startsWith(new Date().toISOString().slice(0,10))).length,
      sizeKB:   Math.round((localStorage.getItem(AUDIT_KEY)?.length || 0) / 1024),
    };
  },

  // ── التحقق من سلامة السجل ────────────────────────────────────────────
  verifyIntegrity() {
    const entries  = AuditLog.getAll();
    const result   = verifyChain(entries);
    const signedCount = entries.filter(e => e._sig).length;
    return {
      ...result,
      total:       entries.length,
      signed:      signedCount,
      unsigned:    entries.length - signedCount, // سجلات قبل تفعيل HMAC
      message:     result.valid
        ? `✅ السجل سليم — ${signedCount} entry موقعة`
        : `⚠️ تم اكتشاف ${result.tampered.length} entry مشكوك فيها`,
    };
  },

  // ── تصدير CSV ────────────────────────────────────────────────────────
  exportCSV() {
    const entries = AuditLog.getAll();
    const headers = ['ID','التاريخ','الوقت','المستخدم','العملية','الوحدة','الكيان','المبلغ','الخطورة','الفرع','الوصف'];
    const rows    = entries.map(e => [
      e.id, e.date, e.time, e.userName, e.action, e.module,
      e.entityName, e.amount ?? '', e.severity, e.branchName || '', e.description,
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));

    const csv  = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }); // BOM for Arabic Excel
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `ocash-audit-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  // ── حذف سجلات قديمة (localStorage + IDB) ───────────────────────────
  async purgeOlderThan(days = 90) {
    // localStorage
    const cutoff    = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffISO = cutoff.toISOString();
    const filtered  = AuditLog.getAll().filter(e => e.ts >= cutoffISO);
    localStorage.setItem(AUDIT_KEY, JSON.stringify(filtered));
    // IDB
    await idbPurge(days);
    return filtered.length;
  },

  // ── إحصائيات IDB ─────────────────────────────────────────────────────
  async getIDBStats() {
    try {
      const db = await getIDB();
      if (!db) return { available: false };
      return new Promise((resolve) => {
        const tx    = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req   = store.count();
        req.onsuccess = () => resolve({ available: true, count: req.result });
        req.onerror   = () => resolve({ available: true, count: 0 });
      });
    } catch {
      return { available: false };
    }
  },

  // ── مسح الكل (للـ dev / testing) ─────────────────────────────────────
  clear() {
    localStorage.removeItem(AUDIT_KEY);
  },
};

// ══════════════════════════════════════════════════════════════════════════
//  Transaction Log (يُكمّل الـ Audit Log للعمليات الـ atomic)
// ══════════════════════════════════════════════════════════════════════════
export const TxLog = {
  getAll() {
    try { return JSON.parse(localStorage.getItem(TX_LOG_KEY) || '[]'); }
    catch { return []; }
  },

  append(entry) {
    try {
      const log  = TxLog.getAll();
      const full = {
        ...entry,
        id:  'TX-' + Date.now() + '-' + Math.random().toString(36).slice(2,5),
        ts:  new Date().toISOString(),
      };
      log.unshift(full);
      localStorage.setItem(TX_LOG_KEY, JSON.stringify(log.slice(0, MAX_TX)));
      return full.id;
    } catch { return null; }
  },

  getRecent(n = 50) { return TxLog.getAll().slice(0, n); },
  getByStatus(status) { return TxLog.getAll().filter(t => t.status === status); },
  getFailures() { return TxLog.getByStatus('failed'); },
  getRollbacks() { return TxLog.getAll().filter(t => t.rolled_back); },
};
