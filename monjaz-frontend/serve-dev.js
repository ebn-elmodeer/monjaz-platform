/* سيرفر ثابت محلي بسيط — بلا إعادة توجيه إطلاقًا
   الصفحات والروابط تُخدم كما هي (مع الـ query string) — مناسب للتطوير المحلي */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 5500);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8"
};

function resolvePath(urlPathname) {
  // منع Path Traversal — النطاق دايمًا جوه المجلد
  let rel = decodeURIComponent(urlPathname || "/");
  rel = rel.replace(/\\/g, "/");
  const joined = path.normalize(path.join(ROOT, rel));
  if (!joined.startsWith(ROOT)) return null;
  // لو ملف موجود مباشرة — استخدمه (مع .html لو الناقص امتداد)
  if (fs.existsSync(joined) && fs.statSync(joined).isFile()) return joined;
  if (fs.existsSync(joined + ".html") && fs.statSync(joined + ".html").isFile()) return joined + ".html";
  if (fs.existsSync(path.join(joined, "index.html"))) return path.join(joined, "index.html");
  return null;
}

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = new URL(req.url, "http://x").pathname; } catch (e) { res.writeHead(400); return res.end("Bad request"); }
  const file = resolvePath(pathname);
  if (!file) {
    const page404 = path.join(ROOT, "404.html");
    if (fs.existsSync(page404)) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      return fs.createReadStream(page404).pipe(res);
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 — الملف غير موجود محليًا");
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("Monjaz local static server (no redirects): http://127.0.0.1:" + PORT);
});
