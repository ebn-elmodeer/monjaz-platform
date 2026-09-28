const notificationService = require('../services/notification.service');

const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await notificationService.getUserNotifications(userId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get my notifications error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const markAsRead = async (req, res) => {
  try {
    const userId = req.user.userId;
    const notification = await notificationService.markAsRead(req.params.id, userId);
    
    res.json({
      success: true,
      message: 'تم تحديد الإشعار كمقروء',
      data: notification
    });
  } catch (error) {
    if (error.message.includes('غير موجود')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('صلاحية')) {
      return res.status(403).json({
        success: false,
        message: error.message
      });
    }
    console.error('Mark as read error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await notificationService.markAllAsRead(userId);
    
    res.json({
      success: true,
      message: 'تم تحديد جميع الإشعارات كمقروءة',
      data: { modifiedCount: result.modifiedCount }
    });
  } catch (error) {
    console.error('Mark all as read error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead
};