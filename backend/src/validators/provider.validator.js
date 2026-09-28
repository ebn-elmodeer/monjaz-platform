const { body, param } = require('express-validator');

const updateProfileValidation = [
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('السيرة الذاتية لا يمكن أن تتجاوز 500 حرف'),
  
  body('experienceYears')
    .optional()
    .isInt({ min: 0 })
    .withMessage('سنوات الخبرة يجب أن تكون رقمًا صحيحًا غير سالب'),
  
  body('serviceAreas')
    .optional()
    .isArray()
    .withMessage('مناطق الخدمة يجب أن تكون مصفوفة'),
  
  body('serviceAreas.*')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('منطقة الخدمة لا يمكن أن تكون فارغة'),
  
  body('serviceIds')
    .optional()
    .isArray()
    .withMessage('معرفات الخدمات يجب أن تكون مصفوفة'),
  
  body('serviceIds.*')
    .optional()
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح'),
  
  body('inspectionFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('رسوم المعاينة يجب أن تكون رقمًا غير سالب'),
  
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

module.exports = {
  getProviderValidation,
  updateProfileValidation,
  updateAvailabilityValidation
};