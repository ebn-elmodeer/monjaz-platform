const { verifyToken } = require('../utils/jwt');
const { extractToken } = require('../utils/cookies');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  try {
    const token = extractToken(req);
    const hasBearer = (req.headers.authorization || '').startsWith('Bearer ');

    if (!token && !hasBearer) {
      return res.status(401).json({
        success: false,
        message: 'يجب تسجيل الدخول أولاً'
      });
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'رمز المصادقة غير صالح'
      });
    }

    const decoded = verifyToken(token);
    
    const user = await User.findById(decoded.userId).select('-passwordHash');
    
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'المستخدم غير موجود'
      });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'الحساب معلق'
      });
    }

    req.user = {
      userId: user._id.toString(),
      role: user.role,
      name: user.name,
      phone: user.phone
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'رمز المصادقة غير صالح'
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى'
      });
    }
    console.error('Auth middleware error:', error);
    return res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

module.exports = authMiddleware;