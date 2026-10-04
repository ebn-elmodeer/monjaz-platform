// كاش ذاكرة خفيف بـ TTL للقراءات المكررة (قائمة الخدمات + إحصائيات الإدارة)
// يمتص آلاف الطلبات المتكررة بدون لمس قاعدة البيانات — مع إبطال يدوي عند التعديل
const store = new Map(); // key -> { value, expiresAt }

const get = (key) => {
  const e = store.get(key);
  if (!e) return undefined;
  if (Date.now() > e.expiresAt) { store.delete(key); return undefined; }
  return e.value;
};

const set = (key, value, ttlMs) => {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  // سقف حماية من امتلاء الذاكرة: أقدم 1000 مفتاح يُمسح عند التجاوز
  if (store.size > 1000) {
    const oldest = [...store.keys()].slice(0, store.size - 1000);
    oldest.forEach((k) => store.delete(k));
  }
};

const del = (key) => store.delete(key);
const delPrefix = (prefix) => {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
};

module.exports = { get, set, del, delPrefix };
