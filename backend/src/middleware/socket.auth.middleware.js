const { verifyToken } = require('../utils/jwt');
const { extractToken } = require('../utils/cookies');
const User = require('../models/User');

const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = extractToken(socket.request) || socket.handshake.auth.token || socket.handshake.query.token;
    
    if (!token) {
      return next(new Error('يجب تسجيل الدخول أولاً'));
    }
    
    const decoded = verifyToken(token);
    
    const user = await User.findById(decoded.userId).select('-passwordHash');
    
    if (!user) {
      return next(new Error('المستخدم غير موجود'));
    }
    
    if (user.status === 'suspended') {
      return next(new Error('الحساب معلق'));
    }
    
    socket.user = {
      userId: user._id.toString(),
      role: user.role,
      name: user.name,
      phone: user.phone
    };
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new Error('رمز المصادقة غير صالح'));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new Error('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى'));
    }
    console.error('Socket auth error:', error);
    return next(new Error('حدث خطأ في المصادقة'));
  }
};

module.exports = socketAuthMiddleware;