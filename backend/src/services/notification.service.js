const Notification = require('../models/Notification');

const getUserNotifications = async (userId, query = {}) => {
  const { page = 1, limit = 20, isRead } = query;
  const filter = { userId };
  
  if (isRead !== undefined) {
    filter.isRead = isRead === 'true';
  }
  
  const skip = (page - 1) * limit;
  
  const [notifications, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Notification.countDocuments(filter)
  ]);
  
  return {
    notifications,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit)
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