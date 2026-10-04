// ضغط gzip للردود الكبيرة باستخدام zlib المدمجة (بدون مكتبات خارجية)
// يقلل حجم JSON المنقول ~70% — مهم مع باقات الموبايل وعدد المستخدمين الكبير
const zlib = require('zlib');

const THRESHOLD = 1024; // لا تضغط الردود الصغيرة (التكلفة أعلى من الفائدة)

const gzipMiddleware = (req, res, next) => {
  const accept = req.headers['accept-encoding'] || '';
  if (!/\bgzip\b/.test(accept) || req.method === 'HEAD') return next();

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);

  const compress = (body) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    if (buf.length < THRESHOLD) return null;
    const type = String(res.getHeader('Content-Type') || '');
    if (/image|video|audio|zip|octet-stream/.test(type)) return null; // الصور مضغوطة أصلًا
    return zlib.gzipSync(buf);
  };

  res.json = (data) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const gz = compress(JSON.stringify(data));
    if (!gz) return originalJson(data);
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', gz.length);
    return originalSend(gz);
  };

  res.send = (body) => {
    if (typeof body === 'string' || Buffer.isBuffer(body)) {
      const gz = compress(body);
      if (gz) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', gz.length);
        return originalSend(gz);
      }
    }
    return originalSend(body);
  };

  next();
};

module.exports = { gzipMiddleware };
