const errorMiddleware = (err, req, res, next) => {
  // سجل منظم: طابع زمني + المسار + نوع الخطأ (بدون بيانات حساسة)
  const stamp = new Date().toISOString();
  console.error(`[${stamp}] ${req.method} ${req.originalUrl} → ${err.name || 'Error'}: ${err.message}`);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: messages
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'معرف غير صحيح'
    });
  }

  if (err.code === 11000) {
    const keys = err.keyValue ? Object.keys(err.keyValue) : [];
    const field = keys[0] || 'الحقل';
    return res.status(409).json({
      success: false,
      message: `${field} مستخدم بالفعل`
    });
  }

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'رمز المصادقة غير صالح'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'انتهت صلاحية الجلسة'
    });
  }

  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'حدث خطأ في الخادم'
  });
};

const notFoundMiddleware = (req, res) => {
  res.status(404).json({
    success: false,
    message: 'المسار غير موجود'
  });
};

module.exports = {
  errorMiddleware,
  notFoundMiddleware
};