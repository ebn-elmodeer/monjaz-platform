require('dotenv').config();

// تحذير أمني: السر الافتراضي مقبول في التطوير فقط — لازم يتضبط JWT_SECRET في الإنتاج
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.warn('⚠️  JWT_SECRET غير مضبوط في الإنتاج — يتم استخدام سر افتراضي. اضبطه في متغيرات البيئة.');
}

module.exports = {
  port: process.env.PORT || 5000,
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/mongaz'
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  cookieName: process.env.COOKIE_NAME || 'monjaz_token',
  platformFeePercent: Number(process.env.PLATFORM_FEE_PERCENT || 0),
  providerSubscriptionPrice: Number(process.env.PROVIDER_SUBSCRIPTION_PRICE || 0),
  // بيانات حساب الخدمة لتوليد روابط Google Meet — تُقرأ فقط ولا تُطبع أبدًا في السجلات
  googleMeet: {
    clientEmail: process.env.GOOGLE_CLIENT_EMAIL || '',
    privateKey: process.env.GOOGLE_PRIVATE_KEY || '',
    calendarId: process.env.GOOGLE_CALENDAR_ID || 'primary'
  }
};