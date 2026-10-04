const adminService = require('../services/admin.service');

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
    res.json({ success: true, message: 'تم تحديث حالة المستخدم بنجاح', data: user });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(422).json({ success: false, message: 'بيانات غير صحيحة', errors: Object.values(error.errors).map(e => e.message) });
    }
    console.error('Update user status error:', error);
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
    res.json({ success: true, message: 'تم تأكيد سداد الفني وتصفير رصيده', data: result });
  } catch (error) {
    const code = error.message.includes('لا يوجد') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const rejectDebtPayment = async (req, res) => {
  try {
    const result = await adminService.rejectDebtPayment(req.params.providerId, req.body.reason);
    res.json({ success: true, message: 'تم رفض الإيصال ورجوع المديونية مستحقة', data: result });
  } catch (error) {
    const code = error.message.includes('لا يوجد') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

module.exports = {
  getDashboardStats,
  getUsers,
  getUserById,
  updateUserStatus,
  getProviders,
  getProviderById,
  updateProviderVerification,
  getLedger,
  getAttendance,
  settleDebt,
  confirmDebtPayment,
  rejectDebtPayment
};