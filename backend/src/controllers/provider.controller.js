const providerService = require('../services/provider.service');

const getProviderById = async (req, res) => {
  try {
    const viewerId = req.user ? req.user.userId : null;
    const viewerRole = req.user ? req.user.role : null;
    const provider = await providerService.getProviderById(req.params.id, viewerId, viewerRole);
    
    if (!provider) {
      return res.status(404).json({
        success: false,
        message: 'مقدم الخدمة غير موجود'
      });
    }
    
    res.json({
      success: true,
      data: provider
    });
  } catch (error) {
    console.error('Get provider by id error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

// رقم تواصل الفني — يُكشف فقط لعميل لديه طلب محجوز/مقبول مع هذا الفني
const getProviderContact = async (req, res) => {
  try {
    const contact = await providerService.getProviderContact(req.params.id, req.user.userId);
    if (!contact) {
      return res.status(403).json({
        success: false,
        message: 'يمكنك التواصل بعد حجز كشف مع الفني'
      });
    }
    res.json({ success: true, data: { phone: contact.phone } });
  } catch (error) {
    console.error('Get provider contact error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getMyProfile = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const provider = await providerService.getMyProfile(providerId);
    
    if (!provider) {
      return res.status(404).json({
        success: false,
        message: 'ملف مقدم الخدمة غير موجود'
      });
    }
    
    res.json({
      success: true,
      data: provider
    });
  } catch (error) {
    console.error('Get my profile error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const updateMyProfile = async (req, res) => {
  try {
    const providerId = req.user.userId;
    // Fields that should never be updated by the provider
    const protectedFields = ['verificationStatus', 'averageRating', 'reviewsCount', 'userId', 'role', 'passwordHash', 'idFrontImage', 'idBackImage', 'selfieWithId', 'portfolioImages', 'verificationNotes', 'rejectionReason', 'verifiedAt'];
    
    // Remove any protected fields from the request body
    const updateData = { ...req.body };
    for (const field of protectedFields) {
      delete updateData[field];
    }
    
    const provider = await providerService.updateProfile(providerId, updateData);
    
    res.json({
      success: true,
      message: 'تم تحديث الملف الشخصي بنجاح',
      data: provider
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('غير موجودة') || error.message.includes('غير مفعلة')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    console.error('Update my profile error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const updateAvailability = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const { availability } = req.body;
    
    const provider = await providerService.updateAvailability(providerId, availability);
    
    res.json({
      success: true,
      message: 'تم تحديث حالة التوفر بنجاح',
      data: provider
    });
  } catch (error) {
    if (error.message.includes('غير موجود')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    console.error('Update availability error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getDashboardStats = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const stats = await providerService.getDashboardStats(providerId);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    if (error.message && error.message.includes('معرف مقدم الخدمة غير صحيح')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('Get dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getIncomingRequests = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const result = await providerService.getIncomingRequests(providerId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get incoming requests error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getActiveRequests = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const result = await providerService.getActiveRequests(providerId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get active requests error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getCompletedRequests = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const result = await providerService.getCompletedRequests(providerId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get completed requests error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getRecentReviews = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const result = await providerService.getRecentReviews(providerId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get recent reviews error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const searchProviders = async (req, res) => {
  try {
    const result = await providerService.searchProviders(req.query, req.user && req.user.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Search providers error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getProviderReviews = async (req, res) => {
  try {
    const result = await providerService.getPublicReviews(req.params.id, req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Get provider reviews error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const updateMyPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'اختر صورة لرفعها' });
    }
    const ProviderProfile = require('../models/ProviderProfile');
    const User = require('../models/User');
    const { avatarDataUri, deleteOldAvatarFile } = require('../middleware/upload.middleware');
    const profile = await ProviderProfile.findOne({ userId: req.user.userId });
    if (!profile) {
      return res.status(404).json({ success: false, message: 'ملف مقدم الخدمة غير موجود' });
    }
    deleteOldAvatarFile(profile.profileImage);
    profile.profileImage = await avatarDataUri(req.file.buffer);
    await profile.save();
    // نزامن الصورة على حساب المستخدم كمان عشان /auth/me والتطبيق يشوفوها
    await User.findByIdAndUpdate(req.user.userId, { profileImage: profile.profileImage });
    res.json({ success: true, message: 'تم تحديث الصورة الشخصية', data: { profileImage: profile.profileImage } });
  } catch (error) {
    console.error('Update provider photo error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const deleteMyPhoto = async (req, res) => {
  try {
    const ProviderProfile = require('../models/ProviderProfile');
    const User = require('../models/User');
    const { deleteOldAvatarFile } = require('../middleware/upload.middleware');
    const profile = await ProviderProfile.findOne({ userId: req.user.userId });
    if (!profile) {
      return res.status(404).json({ success: false, message: 'ملف مقدم الخدمة غير موجود' });
    }
    if (profile.profileImage) {
      deleteOldAvatarFile(profile.profileImage);
      profile.profileImage = '';
      await profile.save();
    }
    await User.findByIdAndUpdate(req.user.userId, { profileImage: '' });
    res.json({ success: true, message: 'تم مسح الصورة الشخصية', data: { profileImage: '' } });
  } catch (error) {
    console.error('Delete provider photo error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getMyDebt = async (req, res) => {
  try {
    const result = await providerService.getMyDebt(req.user.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message && error.message.includes('معرف مقدم الخدمة غير صحيح')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error('Get my debt error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const declareDebtPayment = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'أرفق صورة إيصال سداد المديونية' });
    }
    const result = await providerService.declareDebtPayment(req.user.userId, req.file.filename);
    res.json({ success: true, message: 'تم إرسال إيصال السداد بانتظار تأكيد الإدارة', data: result });
  } catch (error) {
    const code = error.message.includes('لا توجد') ? 409 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const checkIn = async (req, res) => {
  const { deleteFile } = require('../middleware/upload.middleware');
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'خد سيلفي جديد وارفعه' });
    }
    const crypto = require('crypto');
    const fs = require('fs');
    const hash = crypto.createHash('sha256').update(fs.readFileSync(req.file.path)).digest('hex');
    const record = await providerService.checkIn(req.user.userId, req.file.filename, hash);
    res.status(201).json({ success: true, message: 'تم تسجيل حضورك النهاردة ✓', data: record });
  } catch (error) {
    if (req.file) {
      try { deleteFile(req.file.filename); } catch (e) {}
    }
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const getMyAttendance = async (req, res) => {
  try {
    const result = await providerService.getMyAttendance(req.user.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Get my attendance error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const uploadVerificationDocs = async (req, res) => {
  try {
    const hasFiles = req.files && Object.keys(req.files).length > 0;
    const hasText = req.body && (req.body.nationalId || req.body.walletType || req.body.walletNumber);
    if (!hasFiles && !hasText) {
      return res.status(422).json({ success: false, message: 'أرفق مستندًا واحدًا على الأقل أو بيانات التحقق' });
    }
    // تحقق سريع من الرقم القومي ومحفظة مصرية
    if (req.body.nationalId && !/^[0-9]{14}$/.test(String(req.body.nationalId).trim())) {
      return res.status(422).json({ success: false, message: 'الرقم القومي يجب أن يكون 14 رقمًا' });
    }
    if (req.body.walletNumber && !/^01[0-9]{9}$/.test(String(req.body.walletNumber).trim())) {
      return res.status(422).json({ success: false, message: 'رقم المحفظة غير صحيح' });
    }
    if (req.body.walletType && !['vodafone_cash', 'orange_cash', 'etisalat_cash', 'instapay', 'fawry', 'other'].includes(req.body.walletType)) {
      return res.status(422).json({ success: false, message: 'نوع المحفظة غير صحيح' });
    }
    const updated = await providerService.submitVerificationDocs(req.user.userId, req.body, req.files || {});
    res.json({ success: true, message: 'تم إرسال مستندات التوثيق للمراجعة', data: updated });
  } catch (error) {
    console.error('Upload verification docs error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getMySchedule = async (req, res) => {
  try {
    const schedule = await require('../services/schedule.service').getMySchedule(req.user.userId);
    res.json({ success: true, data: { schedule } });
  } catch (error) {
    console.error('Get my schedule error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const setMySchedule = async (req, res) => {
  try {
    const schedule = await require('../services/schedule.service').setMySchedule(req.user.userId, req.body.schedule);
    res.json({ success: true, message: 'تم حفظ جدولك', data: { schedule } });
  } catch (error) {
    if (error.message.includes('مصفوفة') || error.message.includes('يوم') || error.message.includes('وقت') || error.message.includes('غير')) {
      return res.status(422).json({ success: false, message: error.message });
    }
    console.error('Set my schedule error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const getProviderSlots = async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(422).json({ success: false, message: 'التاريخ مطلوب' });
    const result = await require('../services/schedule.service').getAvailableSlots(req.params.id, date);
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.message.includes('تاريخ')) {
      return res.status(422).json({ success: false, message: error.message });
    }
    console.error('Get provider slots error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

module.exports = {
  getProviderById,
  getProviderContact,
  getDashboardStats,
  getIncomingRequests,
  getActiveRequests,
  getCompletedRequests,
  getRecentReviews,
  searchProviders,
  getProviderReviews,
  getMyProfile,
  updateMyProfile,
  updateAvailability,
  updateMyPhoto,
  deleteMyPhoto,
  getMyDebt,
  declareDebtPayment,
  checkIn,
  getMyAttendance,
  uploadVerificationDocs,
  getMySchedule,
  setMySchedule,
  getProviderSlots
};