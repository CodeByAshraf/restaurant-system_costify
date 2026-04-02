import { useState, useCallback } from 'react';

let _logId = 1;

const MODULE_AR = {
  items:       "الأصناف",
  recipes:     "الوصفات",
  purchases:   "المشتريات",
  sales:       "المبيعات",
  waste:       "الهدر",
  transfers:   "التحويلات",
  balances:    "أرصدة المخزون",
  suppliers:   "الموردون",
  expenses:    "المصروفات",
  hr:          "الموارد البشرية",
  payroll:     "الرواتب",
  loans:       "السلف",
  cashsales:   "المبيعات النقدية",
  treasury:    "الخزينة",
  shortover:   "تقرير القصور والزيادة",
  branches:    "الفروع",
};

const ACTION_AR = {
  create:  "إنشاء",
  update:  "تعديل",
  delete:  "حذف",
  finance: "مالي",
};

function getDevice() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac/i.test(ua)) return "macOS";
  return "Web";
}

function getBrowser() {
  const ua = navigator.userAgent;
  if (ua.includes("Chrome")) return "Chrome";
  if (ua.includes("Firefox")) return "Firefox";
  if (ua.includes("Safari")) return "Safari";
  if (ua.includes("Edge")) return "Edge";
  return "Browser";
}

export default function useActivityLog() {
  const [logs, setLogs] = useState([]);

  const addLog = useCallback(({ userName, action, module, recordId, description }) => {
    const now = new Date();
    const date = now.toLocaleDateString("ar-EG", { year:"numeric", month:"long", day:"numeric" });
    const time = now.toLocaleTimeString("ar-EG", { hour:"2-digit", minute:"2-digit", second:"2-digit", hour12: false });
    const dateISO = now.toISOString().slice(0, 10);
    const timeISO = now.toISOString().slice(11, 19);

    const entry = {
      id:          `LOG-${String(_logId++).padStart(5,"0")}`,
      userName:    userName || "مستخدم",
      action,                              // create | update | delete | finance
      actionAr:    ACTION_AR[action] || action,
      module,                              // key
      moduleAr:    MODULE_AR[module] || module,
      recordId:    recordId || "—",
      description,
      date,
      time,
      dateISO,
      timeISO,
      device:   getDevice(),
      browser:  getBrowser(),
    };

    setLogs(prev => [entry, ...prev].slice(0, 500)); // cap at 500 entries
  }, []);

  return { logs, addLog };
}
