const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const config = require('./config/env');
const connectDB = require('./config/database');
const { errorMiddleware, notFoundMiddleware } = require('./middleware/error.middleware');
const { apiRateLimiter } = require('./middleware/rateLimiter');

const authRoutes = require('./routes/auth.routes');
const serviceRoutes = require('./routes/service.routes');
const providerRoutes = require('./routes/provider.routes');
const requestRoutes = require('./routes/request.routes');
const notificationRoutes = require('./routes/notification.routes');
const chatRoutes = require('./routes/chat.routes');
const adminRoutes = require('./routes/admin.routes');
const siteReviewRoutes = require('./routes/siteReview.routes');
const subscriptionRoutes = require('./routes/subscription.routes');
const companyRoutes = require('./routes/company.routes');
const meetingRoutes = require('./routes/meeting.routes');
const agreementRoutes = require('./routes/agreement.routes');

const app = express();

// خلف بروكسي الاستضافة (Render) — بدونه كل الزوار يتحسبوا IP واحد ويتبلّكوا مع بعض
app.set('trust proxy', 1);

// Security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"]
    }
  }
}));

app.use(cors({
  origin: (origin, callback) => {
    // No origin (file://, Postman, curl, mobile apps) — allow
    if (!origin) return callback(null, true);
    // In development allow any localhost / 127.0.0.1 port (VS Code Live Server, serve, file preview, etc.)
    if (config.nodeEnv === 'development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    // النطاقات الإنتاجية دايمًا مسموحة + CLIENT_URL لو في فواصل (مفصولة بفواصل)
    const allowed = require('./config/origins').allowedOrigins(config.clientUrl);
    if (allowed.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ضغط gzip للردود (يقلل الباندويث ~70% — مهم لعدد كبير من مستخدمي الموبايل)
app.use(require('./middleware/gzip.middleware').gzipMiddleware);

// Global rate limiting
app.use(apiRateLimiter);

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/providers', providerRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/conversations', chatRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/site-reviews', siteReviewRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/agreements', agreementRoutes);

// تقسيم مصر (المحافظة → المناطق) — عام، بدون مصادقة
app.get('/api/geo', (req, res) => res.json({ success: true, data: require('./data/egypt-geo').EGYPT_GEO }));

// نبض الاستضافة + معلومات المراقبة (بدون كشف أسرار ولا بيانات)
const startedAt = Date.now();
const pkg = (() => { try { return require('../package.json'); } catch { return {}; } })();
app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  const dbState = ['disconnected', 'connected', 'connecting', 'disconnecting'][mongoose.connection.readyState] || 'unknown';
  res.json({
    success: true,
    status: dbState === 'connected' ? 'ok' : 'degraded',
    message: 'Server is running',
    version: pkg.version || '1.0.0',
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    db: dbState,
    env: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;