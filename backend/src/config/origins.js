// النطاقات الإنتاجية المسموح لها دايمًا + أي حاجة في CLIENT_URL (مفصولة بفواصل)
// صُمّمت عشان الموقع يفضل شغال حتى لو الدومين اتغير على Vercel قبل ما تتحدث متغيرات البيئة على Render
const PRODUCTION_ORIGINS = [
  'https://monjaz-eg.vercel.app',
  'https://monjaz-platform-monjaz-frontend.vercel.app'
];

const allowedOrigins = (clientUrl) => [
  ...PRODUCTION_ORIGINS,
  ...String(clientUrl || '').split(',')
].map((s) => s.trim()).filter(Boolean);

module.exports = { PRODUCTION_ORIGINS, allowedOrigins };
