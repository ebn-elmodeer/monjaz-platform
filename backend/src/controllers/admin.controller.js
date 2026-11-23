const adminService = require('../services/admin.service');
const auditService = require('../services/audit.service');

const getDashboardStats = async (req, res) => {
  try {
    const stats = await adminService.getDashboardStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getUsers = async (req, res) => {
  try {
    const result = await adminService.getUsers(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getUserById = async (req, res) => {
  try {
    const user = await adminService.getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    console.error('Get user by id error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const user = await adminService.updateUserStatus(req.params.id, req.body.status);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'USER_STATUS_CHANGED',
      targetType: 'User',
      targetId: req.params.id,
      details: req.body.status || ''
    });
    res.json({ success: true, message: 'تم تحديث حالة المستخدم بنجاح', data: user });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(422).json({ success: false, message: 'بيانات غير صحيحة', errors: Object.values(error.errors).map(e => e.message) });
    }
    console.error('Update user status error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// حذف نهائي — للعملاء والفنيين فقط (الأدمن مستبعد)
const deleteUser = async (req, res) => {
  try {
    const result = await adminService.deleteUser(req.params.id);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'USER_DELETED',
      targetType: 'User',
      targetId: req.params.id
    });
    res.json({ success: true, message: 'تم حذف المستخدم نهائيًا', data: result });
  } catch (error) {
    const msg = error.message || '';
    if (msg.includes('غير موجود')) return res.status(404).json({ success: false, message: msg });
    if (msg.includes('الأدمن') || msg.includes('طلبات') || msg.includes('مبالغ')) {
      return res.status(409).json({ success: false, message: msg });
    }
    console.error('Delete user error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getProviders = async (req, res) => {
  try {
    const result = await adminService.getProviders(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Get providers error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getProviderById = async (req, res) => {
  try {
    const provider = await adminService.getProviderById(req.params.id);
    if (!provider) {
      return res.status(404).json({ success: false, message: 'مقدم الخدمة غير موجود' });
    }
    res.json({ success: true, data: provider });
  } catch (error) {
    console.error('Get provider by id error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const updateProviderVerification = async (req, res) => {
  try {
    const provider = await adminService.updateProviderVerification(req.params.id, req.body.verificationStatus, {
      rejectionReason: req.body.rejectionReason,
      verificationNotes: req.body.verificationNotes
    });
    if (!provider) {
      return res.status(404).json({ success: false, message: 'مقدم الخدمة غير موجود' });
    }
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: req.body.verificationStatus === 'approved' ? 'PROVIDER_APPROVED' : 'PROVIDER_REJECTED',
      targetType: 'Provider',
      targetId: req.params.id,
      details: req.body.verificationNotes || req.body.rejectionReason || ''
    });
    res.json({ success: true, message: 'تم تحديث حالة التحقق بنجاح', data: provider });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(422).json({ success: false, message: 'بيانات غير صحيحة', errors: Object.values(error.errors).map(e => e.message) });
    }
    if (error.message.includes('بدون صورة')) {
      return res.status(409).json({ success: false, message: error.message });
    }
    console.error('Update provider verification error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getLedger = async (req, res) => {
  try {
    const result = await adminService.getLedger(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message && error.message.includes('معرف مقدم الخدمة غير صحيح')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('Get ledger error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getAttendance = async (req, res) => {
  try {
    const result = await adminService.getAttendance(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const settleDebt = async (req, res) => {
  try {
    const entry = await adminService.settleDebt(req.params.id, req.body.notes);
    if (!entry) {
      return res.status(404).json({ success: false, message: 'المديونية غير موجودة' });
    }
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'DEBT_SETTLED',
      targetType: 'Ledger',
      targetId: req.params.id,
      details: req.body.notes || ''
    });
    res.json({ success: true, message: 'تم تسجيل السداد', data: entry });
  } catch (error) {
    if (error.message.includes('مسددة بالفعل')) {
      return res.status(409).json({ success: false, message: error.message });
    }
    console.error('Settle debt error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const confirmDebtPayment = async (req, res) => {
  try {
    const result = await adminService.confirmDebtPayment(req.params.providerId);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'DEBT_PAYMENT_CONFIRMED',
      targetType: 'Provider',
      targetId: req.params.providerId
    });
    res.json({ success: true, message: 'تم تأكيد سداد الفني وتصفير رصيده', data: result });
  } catch (error) {
    const code = error.message.includes('لا يوجد') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const rejectDebtPayment = async (req, res) => {
  try {
    const result = await adminService.rejectDebtPayment(req.params.providerId, req.body.reason);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'DEBT_PAYMENT_REJECTED',
      targetType: 'Provider',
      targetId: req.params.providerId,
      details: req.body.reason || ''
    });
    res.json({ success: true, message: 'تم رفض الإيصال ورجوع المديونية مستحقة', data: result });
  } catch (error) {
    const code = error.message.includes('لا يوجد') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

// قائمة النزاعات المفتوحة (أو حسب الحالة)
const listDisputes = async (req, res) => {
  try {
    const data = await require('../services/dispute.service').listDisputesAdmin(req.query);
    res.json({ success: true, data });
  } catch (error) {
    console.error('List disputes error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// حل نزاع — النتيجة وإشعار الطرفين
const resolveDispute = async (req, res) => {
  try {
    const dispute = await require('../services/dispute.service').resolveDispute(req.params.id, req.user.userId, req.body.outcome, req.body.note);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'DISPUTE_RESOLVED',
      targetType: 'Dispute',
      targetId: req.params.id,
      details: req.body.note || req.body.outcome || ''
    });
    res.json({ success: true, message: 'تم حل النزاع وإشعار الطرفين', data: dispute });
  } catch (error) {
    if (error.message.includes('غير موجود')) return res.status(404).json({ success: false, message: error.message });
    if (error.message.includes('غلق') || error.message.includes('غير صحيحة')) {
      return res.status(409).json({ success: false, message: error.message });
    }
    console.error('Resolve dispute error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// كوبونات — القائمة
const listCoupons = async (req, res) => {
  try {
    const coupons = await require('../services/coupon.service').listCoupons();
    res.json({ success: true, data: { coupons } });
  } catch (error) {
    console.error('List coupons error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// إنشاء كوبون (أدمن)
const createCoupon = async (req, res) => {
  try {
    const coupon = await require('../services/coupon.service').createCoupon({ ...req.body, createdBy: req.user.userId });
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'COUPON_CREATED',
      targetType: 'Coupon',
      targetId: coupon && coupon._id ? coupon._id.toString() : undefined,
      details: req.body.code || ''
    });
    res.status(201).json({ success: true, message: 'تم إنشاء الكوبون', data: coupon });
  } catch (error) {
    if (['مطلوب', 'موجود', 'صحيحة', 'أقل', 'أكبر', 'لا يمكن'].some(k => error.message.includes(k))) {
      return res.status(422).json({ success: false, message: error.message });
    }
    console.error('Create coupon error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// تفعيل / تعطيل كوبون
const toggleCoupon = async (req, res) => {
  try {
    const active = req.body.isActive === true || req.body.isActive === 'true';
    const coupon = await require('../services/coupon.service').toggleCoupon(req.params.id, active);
    if (!coupon) return res.status(404).json({ success: false, message: 'الكوبون غير موجود' });
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'COUPON_TOGGLED',
      targetType: 'Coupon',
      targetId: req.params.id,
      details: coupon.isActive ? 'تم التفعيل' : 'تم التعطيل'
    });
    res.json({ success: true, message: coupon.isActive ? 'تم تفعيل الكوبون' : 'تم تعطيل الكوبون', data: coupon });
  } catch (error) {
    console.error('Toggle coupon error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// عرض رموز التحقق النشطة — قناة التوصيل عبر واتساب (الدعم ينسخ الكود ويرسله)
const adminListOtps = async (req, res) => {
  try {
    const otps = await adminService.listActiveOtps();
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'OTP_VIEWED',
      targetType: 'OtpCode',
      details: `عرض ${otps.length} رمز نشط`
    });
    res.json({ success: true, data: { otps } });
  } catch (error) {
    console.error('List OTPs error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// إبطال رمز/رموز رقم معيّن
const adminInvalidateOtp = async (req, res) => {
  try {
    const phone = String(req.params.phone || '').trim();
    const result = await adminService.invalidateOtp(phone);
    const count = result && result.modifiedCount ? result.modifiedCount : 0;
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'OTP_INVALIDATED',
      targetType: 'OtpCode',
      targetId: phone,
      details: `إبطال ${count} رمز`
    });
    res.json({
      success: true,
      message: count ? 'تم إبطال رمز التحقق' : 'لا توجد رموز نشطة لهذا الرقم',
      data: { invalidated: count }
    });
  } catch (error) {
    console.error('Invalidate OTP error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// توليد رمز استعادة يدويًا لأدمن — الكود يُعرض مرة واحدة في الاستجابة ولا يُسجّل في الكونسول
const adminGenerateOtp = async (req, res) => {
  try {
    const phone = String(req.params.phone || '').trim();
    if (!/^01[0-9]{9}$/.test(phone)) {
      return res.status(422).json({ success: false, message: 'رقم الهاتف غير صحيح' });
    }

    const user = await require('../models/User').findOne({ phone });
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }

    const { generateOTP, setOTP } = require('../utils/otp');
    const code = generateOTP();
    const entry = await setOTP(phone, code, 10);
    const expiresAt = entry && entry.expiresAt;

    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: req.user.userId,
        actorName: req.user.name || 'أدمن',
        action: 'OTP_GENERATED',
        targetType: 'User',
        targetId: user._id ? user._id.toString() : phone,
        details: phone
      });
    }

    res.json({ success: true, message: 'تم توليد رمز الاستعادة', data: { phone, code, expiresAt } });
  } catch (error) {
    console.error('Generate OTP error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

module.exports = {
  getDashboardStats,
  getUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
  getProviders,
  getProviderById,
  updateProviderVerification,
  getLedger,
  getAttendance,
  settleDebt,
  confirmDebtPayment,
  rejectDebtPayment,
  listDisputes,
  resolveDispute,
  listCoupons,
  createCoupon,
  toggleCoupon,
  adminListOtps,
  adminInvalidateOtp,
  adminGenerateOtp
};