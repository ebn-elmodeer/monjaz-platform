const rateLimit = require('express-rate-limit');

// في التطوير الحدود مرخية (اختبار مكثف + Live Server يعيد التحميل كثيرًا)
// وفي الإنتاج تبقى الحدود الصارمة الأصلية
const isDev = process.env.NODE_ENV !== 'production';

// Rate limiter for authentication endpoints
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 100 : 20,
  message: {
    success: false,
    message: 'محاولات كثيرة جداً، يرجى المحاولة لاحقاً'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true // Don't count successful requests
});

// Stricter rate limiter for login attempts
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 50 : 8,
  message: {
    success: false,
    message: 'محاولات تسجيل دخول كثيرة جداً، يرجى المحاولة بعد 15 دقيقة'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true
});

// Rate limiter for password reset endpoints
const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isDev ? 20 : 3,
  message: {
    success: false,
    message: 'طلبات إعادة تعيين كلمة المرور كثيرة جداً، يرجى المحاولة لاحقاً'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// في الإنتاج 400/15د لكل IP — كافٍ للاستخدام الطبيعي ويمنع الاستنزاف
// General API rate limiter (مرخي بما يكفي لشبكات الموبايل المشتركة — آلاف المستخدمين خلف IP واحد)
const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 1000 : 400,
  message: {
    success: false,
    message: 'طلبات كثيرة جداً، يرجى المحاولة لاحقاً'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/health' // نبضة الاستضافة لا تُحتسب
});

module.exports = {
  authRateLimiter,
  loginRateLimiter,
  passwordResetRateLimiter,
  apiRateLimiter
};