const config = require('./config/env');
const connectDB = require('./config/database');
const app = require('./app');
const { createServer } = require('http');
const { Server } = require('socket.io');
const socketAuthMiddleware = require('./middleware/socket.auth.middleware');
const { joinConversation, leaveConversation, sendMessage } = require('./sockets/chat.socket');
const { setIO } = require('./sockets/notify');

const startServer = async () => {
  await connectDB();

  const PORT = config.port;

  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.nodeEnv === 'development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        const allowed = String(config.clientUrl || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (allowed.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true
    }
  });

  // Socket.IO authentication middleware
  io.use(socketAuthMiddleware);
  setIO(io);

  // Socket.IO connection handling
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id} (user: ${socket.user.userId}, role: ${socket.user.role})`);

    // حد بسيط للرسائل: أقصى 30 رسالة/دقيقة لكل اتصال — يمنع إغراق قاعدة البيانات
    const msgTimestamps = [];
    const isMessageRateLimited = () => {
      const now = Date.now();
      while (msgTimestamps.length && now - msgTimestamps[0] > 60000) msgTimestamps.shift();
      if (msgTimestamps.length >= 30) return true;
      msgTimestamps.push(now);
      return false;
    };

    // غرفة التنبيهات الخاصة بالمستخدم — يستقبل notification:new لحظيًا
    try { socket.join(`user:${socket.user.userId}`); } catch (e) {}

    // Join conversation
    socket.on('conversation:join', async (data, callback) => {
      try {
        data = data || {};
        const { conversationId } = data;

        if (!conversationId) {
          return typeof callback === 'function' && callback({ success: false, error: 'معرف المحادثة مطلوب' });
        }

        const result = await joinConversation(socket, conversationId);
        if (typeof callback === 'function') callback(result);
      } catch (error) {
        console.error('Conversation join error:', error);
        if (typeof callback === 'function') callback({ success: false, error: 'حدث خطأ في الانضمام للمحادثة' });
      }
    });

    // Leave conversation
    socket.on('conversation:leave', async (data) => {
      try {
        data = data || {};
        const { conversationId } = data;
        if (conversationId) {
          await leaveConversation(socket, conversationId);
        }
      } catch (error) {
        console.error('Conversation leave error:', error);
      }
    });

    // Send message
    socket.on('message:send', async (data, callback) => {
      try {
        data = data || {};
        const { conversationId, text } = data;

        if (!conversationId || !text) {
          return typeof callback === 'function' && callback({ success: false, error: 'معرف المحادثة والنص مطلوبان' });
        }

        if (isMessageRateLimited()) {
          return typeof callback === 'function' && callback({ success: false, error: 'رسائل كثيرة جدًا — استنى لحظة' });
        }

        const result = await sendMessage(socket, conversationId, text);
        if (typeof callback === 'function') callback(result);
      } catch (error) {
        console.error('Message send error:', error);
        if (typeof callback === 'function') callback({ success: false, error: 'حدث خطأ في إرسال الرسالة' });
      }
    });

    // Handle disconnect
    socket.on('disconnect', (reason) => {
      console.log(`Socket disconnected: ${socket.id} (user: ${socket.user?.userId}, reason: ${reason})`);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`Server running in ${config.nodeEnv} mode on port ${PORT}`);
    console.log(`API Base URL: http://localhost:${PORT}/api`);
    console.log(`Socket.IO ready on port ${PORT}`);
  });
};

startServer();