const { body, param, query } = require('express-validator');

const updateProfileValidation = [
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('السيرة الذاتية لا يمكن أن تتجاوز 500 حرف'),
  
  body('experienceYears')
    .optional()
    .isInt({ min: 0, max: 60 })
    .withMessage('سنوات الخبرة يجب أن تكون رقمًا صحيحًا بين 0 و 60'),
  
  body('serviceAreas')
    .optional()
    .isArray({ max: 20 })
    .withMessage('مناطق الخدمة يجب أن تكون مصفوفة (حتى 20 منطقة)'),

  body('serviceAreas.*')
    .optional()
    .trim()
    .notEmpty()
    .isLength({ max: 80 })
    .withMessage('منطقة الخدمة غير صحيحة (أقصى 80 حرفًا)'),
  
  body('serviceIds')
    .optional()
    .isArray({ max: 15 })
    .withMessage('معرفات الخدمات يجب أن تكون مصفوفة (حتى 15 خدمة)'),
  
  body('serviceIds.*')
    .optional()
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح'),
  
  body('inspectionFee')
    .optional()
    .isFloat({ min: 0, max: 5000 })
    .withMessage('رسوم المعاينة يجب أن تكون رقمًا بين 0 و 5000'),

  body('consultationPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('سعر الاستشارة يجب أن يكون رقمًا غير سالب'),

  body('consultationDuration')
    .optional()
    .isInt({ min: 15, max: 480 })
    .withMessage('مدة الاستشارة يجب أن تكون رقمًا صحيحًا بين 15 و 480 دقيقة'),
  
  body('availability')
    .optional()
    .isIn(['available', 'busy', 'unavailable'])
    .withMessage('حالة التوفر يجب أن تكون: available, busy, أو unavailable'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('verificationStatus')
    .optional(),
  body('averageRating')
    .optional(),
  body('reviewsCount')
    .optional(),
  body('userId')
    .optional(),
  body('role')
    .optional(),
  body('passwordHash')
    .optional()
];

const updateAvailabilityValidation = [
  body('availability')
    .notEmpty()
    .withMessage('حالة التوفر مطلوبة')
    .isIn(['available', 'busy', 'unavailable'])
    .withMessage('حالة التوفر يجب أن تكون: available, busy, أو unavailable'),
  
  // These fields should NOT be sent by client
  body('verificationStatus')
    .optional(),
  body('averageRating')
    .optional(),
  body('reviewsCount')
    .optional(),
  body('userId')
    .optional(),
  body('role')
    .optional()
];

const getProviderValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح')
];

const updateScheduleValidation = [
  body('schedule')
    .isArray()
    .withMessage('الجدول يجب أن يكون مصفوفة'),

  body('schedule.*.day')
    .isInt({ min: 0, max: 6 })
    .withMessage('رقم اليوم غير صحيح (0=الأحد … 6=السبت)'),

  body('schedule.*.from')
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('صيغة وقت البداية غير صحيحة (HH:MM)'),

  body('schedule.*.to')
    .matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .withMessage('صيغة وقت النهاية غير صحيحة (HH:MM)'),

  body('schedule.*.available')
    .optional()
    .isBoolean()
    .withMessage('حالة التفعيل يجب أن تكون true/false')
];

const getSlotsValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح'),
  query('date')
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('صيغة التاريخ غير صحيحة (YYYY-MM-DD)')
];

module.exports = {
  getProviderValidation,
  updateProfileValidation,
  updateAvailabilityValidation,
  updateScheduleValidation,
  getSlotsValidation
};