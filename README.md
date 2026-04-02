# O-Cash v5.0 — نظام رقابة تكاليف المطاعم

## 🚀 طريقة التشغيل (مهمة!)

### المتطلبات
- Node.js v18 أو أحدث
- npm v9 أو أحدث

### الخطوات

```bash
# 1. فك الضغط عن الملف
unzip restaurant-system-fixed.zip
cd restaurant-system

# 2. تثبيت الحزم (مرة واحدة فقط)
npm install

# 3. تشغيل التطبيق
npm run dev
```

### ثم افتح المتصفح على:
```
http://localhost:5173
```

---

## 🔑 بيانات الدخول

> ⚠️ **تنبيه أمني:** بيانات الدخول الافتراضية موثقة في ملف `.env.example` فقط.
> **غيّر كلمات المرور فوراً بعد أول تشغيل** خصوصاً في بيئة الإنتاج.
>
> للحصول على بيانات الدخول الافتراضية، راجع ملف `.env.example` في مجلد `server/`.
> (هذا الملف غير مرفوع على GitHub عمداً لأسباب أمنية)

---

## ⚠️ ملاحظة
إذا ظهر خطأ `Cannot find module`, تأكد من تنفيذ `npm install` أولاً.


---

## 🔒 الأمان (Security)

### قبل النشر في الإنتاج (Production Checklist)

```bash
# 1. إنشاء ملف .env في مجلد server/
cp server/.env.example server/.env

# 2. توليد مفتاح تشفير قوي
openssl rand -hex 32  # → ضعه في DB_ENCRYPTION_KEY

# 3. توليد admin token للـ API
openssl rand -hex 32  # → ضعه في DB_ADMIN_TOKEN

# 4. تغيير كلمات المرور الافتراضية من إعدادات النظام
```

### ⚠️ تحذيرات مهمة
- لا ترفع ملف `.env` على GitHub أبداً (موجود في `.gitignore`)
- لا ترفع `server/config/database.json` (يحتوي كلمة مرور DB مشفرة)
- غيّر `DB_ENCRYPTION_KEY` قبل أي deployment
- فعّل `DB_ADMIN_TOKEN` في production لحماية endpoints إعداد قاعدة البيانات

---

## 🏗️ هيكل المشروع

```
restaurant-system/
├── src/
│   ├── modules/          # الشاشات (HR, Finance, Warehouse...)
│   ├── stores/           # Zustand state management
│   ├── components/       # مكونات مشتركة
│   ├── context/          # Auth + Navigation context
│   ├── hooks/            # Custom hooks
│   └── utils/            # Helper functions
├── server/
│   ├── config/           # DB connection manager
│   ├── middleware/        # Security, auth, rate limiting
│   └── routes/           # API endpoints
└── database/             # SQL scripts (schema + seed data)
```

