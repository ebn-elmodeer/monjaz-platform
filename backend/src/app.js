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
    // Capacitor app WebView origin — allow always (auth is via JWT, not origin)
    if (/^capacitor:\/\/localhost/.test(origin)) return callback(null, true);
    // Capacitor 7+ serves app as https://localhost — same app, allow it too
    if (/^https:\/\/localhost(:\d+)?$/.test(origin)) return callback(null, true);
    // In development allow any localhost / 127.0.0.1 port (VS Code Live Server, serve, file preview, etc.)
    if (config.nodeEnv === 'development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    // Otherwise allow configured CLIENT_URL (supports comma-separated list)
    const allowed = String(config.clientUrl || '').split(',').map((s) => s.trim()).filter(Boolean);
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

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;