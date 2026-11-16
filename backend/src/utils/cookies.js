// استخراج التوكن من الكوكيز — الكوكيز httpOnly هي المصدر الأساسي للمصادقة
const parseCookies = (req) => {
  const header = (req && req.headers && req.headers.cookie) || '';
  const out = {};
  String(header).split(';').forEach((pair) => {
    const i = pair.indexOf('=');
    if (i > -1) {
      const k = pair.slice(0, i).trim();
      if (k) out[k] = decodeURIComponent(pair.slice(i + 1).trim());
    }
  });
  return out;
};

// قراءة التوكن: كوكيز httpOnly أولاً ثم Authorization header (ترحيب مؤقت)
const extractToken = (req) => {
  const c = parseCookies(req);
  if (c.monjaz_token) return c.monjaz_token;
  let h = '';
  if (req && req.headers && req.headers.authorization) h = req.headers.authorization;
  if (h.startsWith('Bearer ')) return h.slice(7).trim() || null;
  // Socket.IO: fallback من الـ handshake (غير متوافق مع cookies في كل المتصفحات)
  if (req && req.auth && req.auth.token) return req.auth.token;
  return null;
};

// إعداد الكوكي — secure فقط في الإنتاج (لازم HTTPS)
const setAuthCookie = (res, token) => {
  const isProd = String(process.env.NODE_ENV || 'development').toLowerCase().indexOf('prod') >= 0;
  res.cookie('monjaz_token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 أيام
    path: '/'
  });
};

const clearAuthCookie = (res) => {
  res.clearCookie('monjaz_token', { path: '/' });
};

module.exports = { parseCookies, extractToken, setAuthCookie, clearAuthCookie };
