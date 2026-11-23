const subscriptionService = require('../services/subscription.service');
const auditService = require('../services/audit.service');

const getMine = async (req, res) => {
  try {
    const data = await subscriptionService.getMySubscription(req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    res.status(404).json({ success: false, message: error.message });
  }
};

const subscribe = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'أرفق صورة إيصال تحويل الاشتراك (500 ج)' });
    }
    const data = await subscriptionService.subscribe(req.user.userId, req.file.filename);
    res.json({ success: true, message: 'تم إرسال الإيصال بانتظار تأكيد الإدارة', data });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const adminList = async (req, res) => {
  try {
    const data = await subscriptionService.adminList(req.query.status);
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const adminConfirm = async (req, res) => {
  try {
    const data = await subscriptionService.adminConfirm(req.params.userId);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'SUBSCRIPTION_CONFIRMED',
      targetType: 'User',
      targetId: req.params.userId
    });
    res.json({ success: true, message: 'تم تفعيل الاشتراك الشهري', data });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const adminReject = async (req, res) => {
  try {
    const data = await subscriptionService.adminReject(req.params.userId, req.body.reason);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'SUBSCRIPTION_REJECTED',
      targetType: 'User',
      targetId: req.params.userId,
      details: req.body.reason || ''
    });
    res.json({ success: true, message: 'تم رفض إيصال الاشتراك', data });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

module.exports = { getMine, subscribe, adminList, adminConfirm, adminReject };
