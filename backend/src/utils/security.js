// أدوات حماية مشتركة

// حد أقصى لعدد العناصر في أي قائمة — يمنع DoS بالذاكرة
const clampLimit = (limit, def = 20, max = 100) => {
  const n = parseInt(limit, 10);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(n, max);
};

const clampPage = (page) => {
  const n = parseInt(page, 10);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return n;
};

// تحويل نص المستخدم إلى regex آمن — يمنع ReDoS
const escapeRegex = (s) => String(s == null ? '' : s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// تنظيف فلتر نصي: حد للطول + إزالة الفراغات الزائدة
const cleanSearch = (s, max = 64) => String(s == null ? '' : s).trim().slice(0, max);

// التحقق من أن القيمة ضمن قائمة مسموحة (تمنع operator injection)
const allowOne = (value, allowed) => (allowed.indexOf(value) >= 0 ? value : undefined);

module.exports = { clampLimit, clampPage, escapeRegex, cleanSearch, allowOne };
