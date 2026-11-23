const { validationResult } = require('express-validator');
const authService = require('../services/auth.service');
const { generateOTP, setOTP, verifyOTP, hitAttempt } = require('../utils/otp');
const { setAuthCookie, clearAuthCookie } = require('../utils/cookies');
const config = require('../config/env');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: errors.array().map(err => ({
        field: err.path,
        message: err.msg
      }))
    });
  }
  next();
};

const registerCustomer = async (req, res) => {
  try {
    const result = await authService.registerCustomer(req.body);
    setAuthCookie(res, result.token, config);
    
    res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب بنجاح',
      data: result
    });
  } catch (error) {
    if (error.message.includes('مستخدم بالفعل')) {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('رمز') || error.message.includes('الكود') || error.message.includes('وثّق')) {
      return res.status(401).json({
        success: false,
        message: error.message
      });
    }
    console.error('Register customer error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const registerProvider = async (req, res) => {
  try {
    const result = await authService.registerProvider(req.body);
    setAuthCookie(res, result.token, config);
    
    res.status(201).json({
      success: true,
      message: 'تم إنشاء حساب مقدم الخدمة بنجاح، جاري مراجعة بياناتك',
      data: result
    });
  } catch (error) {
    if (error.message.includes('مستخدم بالفعل')) {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('رمز') || error.message.includes('الكود') || error.message.includes('وثّق')) {
      return res.status(401).json({
        success: false,
        message: error.message
      });
    }
    console.error('Register provider error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const login = async (req, res) => {
  try {
    const { phone, password } = req.body;
    const result = await authService.login(phone, password);
    setAuthCookie(res, result.token, config);
    
    res.json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      data: result
    });
  } catch (error) {
    if (error.message.includes('غير صحيحة') || error.message.includes('معلق')) {
      return res.status(401).json({
        success: false,
        message: error.message
      });
    }
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await authService.getCurrentUser(req.user.userId);
    
    res.json({
      success: true,
      data: { user }
    });
  } catch (error) {
    if (error.message.includes('غير موجود')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    console.error('Get me error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { phone } = req.body;
    
    const user = await require('../models/User').findOne({ phone });
    if (!user) {
      return res.json({
        success: true,
        message: 'إذا كان الحساب موجوداً، سيتم إرسال رمز التحقق'
      });
    }

    // Generate secure OTP — محفوظ في MongoDB (مش في الذاكرة)
    const otp = generateOTP();

    // Store OTP with 10-minute TTL
    await setOTP(phone, otp, 10);

    // في الإنتاج: الدعم يقرأ الرمز من لوحة الأدمن ويرسله عبر واتساب — لا يُطبع في اللوج أبدًا
    // في التطوير فقط نرجّعه في الرد عشان اختبار محلي من غير أي خدمة خارجية
    const devOtp = process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {};

    res.json({
      success: true,
      message: 'تم إرسال رمز التحقق',
      ...devOtp
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { phone, otp, newPassword } = req.body;
    
    // الدالة القديمة كانت ترجّع true = مسموح؛ النسخة الجديدة (MongoDB) ترجّع true = محظور
    const blocked = await hitAttempt(phone);
    if (blocked) {
      return res.status(429).json({ success: false, message: 'محاولات كثيرة جدًا — اطلب رمزًا جديدًا بعد 10 دقائق' });
    }
    if (!(await verifyOTP(phone, otp))) {
      return res.status(400).json({
        success: false,
        message: 'رمز التحقق غير صحيح أو منتهي الصلاحية'
      });
    }
    
    const user = await require('../models/User').findOne({ phone });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'المستخدم غير موجود'
      });
    }
    
    const { hashPassword } = require('../utils/password');
    user.passwordHash = await hashPassword(newPassword);
    await user.save();
    
    res.json({
      success: true,
      message: 'تم إعادة تعيين كلمة المرور بنجاح'
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const updateMyPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'اختر صورة لرفعها' });
    }
    const User = require('../models/User');
    const { avatarDataUri, deleteOldAvatarFile } = require('../middleware/upload.middleware');
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }
    deleteOldAvatarFile(user.profileImage);
    user.profileImage = await avatarDataUri(req.file.buffer);
    await user.save();
    res.json({ success: true, message: 'تم تحديث الصورة الشخصية', data: { user: user.toObject() } });
  } catch (error) {
    console.error('Update photo error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const deleteMyPhoto = async (req, res) => {
  try {
    const User = require('../models/User');
    const { deleteOldAvatarFile } = require('../middleware/upload.middleware');
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
    }
    if (user.profileImage) {
      deleteOldAvatarFile(user.profileImage);
      user.profileImage = '';
      await user.save();
    }
    res.json({ success: true, message: 'تم مسح الصورة الشخصية', data: { user: user.toObject() } });
  } catch (error) {
    console.error('Delete photo error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const logout = async (req, res) => {
  try {
    clearAuthCookie(res);
    res.json({ success: true, message: 'تم تسجيل الخروج' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

module.exports = {
  registerCustomer,
  registerProvider,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  updateMyPhoto,
  deleteMyPhoto,
  logout,
  handleValidationErrors
};