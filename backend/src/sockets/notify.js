// بث التنبيهات اللحظية — كل مستخدم ينضم لغرفته user:<id> ويستقبل notification:new
let io = null;

const setIO = (instance) => { io = instance; };

const notifyUser = (userId, payload) => {
  try {
    if (!io || !userId) return;
    io.to(`user:${userId}`).emit('notification:new', payload);
  } catch (e) {
    console.error('notifyUser error:', e.message);
  }
};

module.exports = { setIO, notifyUser };
