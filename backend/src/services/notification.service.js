const Notification = require('../models/Notification');

const getUserNotifications = async (userId, query = {}) => {
  const { page = 1, limit = 20, isRead } = query;
  const { clampLimit, clampPage, allowOne } = require('../utils/security');
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = { userId };

  const safeRead = allowOne(isRead, ['true', 'false']);
  if (safeRead !== undefined) {
    filter.isRead = safeRead === 'true';
  }

  const skip = (safePage - 1) * safeLimit;

  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    Notification.countDocuments(filter)
  ]);

  return {
    notifications,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const markAsRead = async (notificationId, userId) => {
  const notification = await Notification.findById(notificationId);
  
  if (!notification) {
    throw new Error('الإشعار غير موجود');
  }
  
  if (notification.userId.toString() !== userId) {
    throw new Error('ليس لديك صلاحية لتعديل هذا الإشعار');
  }
  
  if (!notification.isRead) {
    notification.isRead = true;
    await notification.save();
  }
  
  return notification;
};

const markAllAsRead = async (userId) => {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true } }
  );
  
  return result;
};

module.exports = {
  getUserNotifications,
  markAsRead,
  markAllAsRead
};