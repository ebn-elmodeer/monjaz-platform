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
        if (/^capacitor:\/\/localhost/.test(origin)) return callback(null, true);
        if (/^https:\/\/localhost(:\d+)?$/.test(origin)) return callback(null, true);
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

    // غرفة التنبيهات الخاصة بالمستخدم — يستقبل notification:new لحظيًا
    try { socket.join(`user:${socket.user.userId}`); } catch (e) {}

    // Join conversation
    socket.on('conversation:join', async (data, callback) => {
      try {
        const { conversationId } = data;
        
        if (!conversationId) {
          return callback({ success: false, error: 'معرف المحادثة مطلوب' });
        }
        
        const result = await joinConversation(socket, conversationId);
        callback(result);
      } catch (error) {
        console.error('Conversation join error:', error);
        callback({ success: false, error: 'حدث خطأ في الانضمام للمحادثة' });
      }
    });

    // Leave conversation
    socket.on('conversation:leave', async (data) => {
      try {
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
        const { conversationId, text } = data;
        
        if (!conversationId || !text) {
          return callback({ success: false, error: 'معرف المحادثة والنص مطلوبان' });
        }
        
        const result = await sendMessage(socket, conversationId, text);
        callback(result);
      } catch (error) {
        console.error('Message send error:', error);
        callback({ success: false, error: 'حدث خطأ في إرسال الرسالة' });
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