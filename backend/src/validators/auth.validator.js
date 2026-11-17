const { body } = require('express-validator');

const registerCustomerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('الاسم مطلوب')
    .isLength({ min: 2, max: 100 })
    .withMessage('الاسم يجب أن يكون بين 2 و 100 حرف'),
  
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('رقم الهاتف مطلوب')
    .matches(/^01[0-9]{9}$/)
    .withMessage('رقم الهاتف غير صحيح (مثال: 01000000000)'),
  
  body('email')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('البريد الإلكتروني غير صحيح')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('كلمة المرور مطلوبة')
    .isLength({ min: 6 })
    .withMessage('كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
  
  body('confirmPassword')
    .notEmpty()
    .withMessage('تأكيد كلمة المرور مطلوب')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('كلمة المرور غير متطابقة');
      }
      return true;
    })
];

const registerProviderValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('الاسم مطلوب')
    .isLength({ min: 2, max: 100 })
    .withMessage('الاسم يجب أن يكون بين 2 و 100 حرف'),
  
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('رقم الهاتف مطلوب')
    .matches(/^01[0-9]{9}$/)
    .withMessage('رقم الهاتف غير صحيح (مثال: 01000000000)'),
  
  body('email')
    .optional({ checkFalsy: true })
    .trim()
    .isEmail()
    .withMessage('البريد الإلكتروني غير صحيح')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('كلمة المرور مطلوبة')
    .isLength({ min: 6 })
    .withMessage('كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
  
  body('confirmPassword')
    .notEmpty()
    .withMessage('تأكيد كلمة المرور مطلوب')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('كلمة المرور غير متطابقة');
      }
      return true;
    }),

  body('experienceYears')
    .notEmpty()
    .withMessage('سنوات الخبرة مطلوبة')
    .isInt({ min: 0 })
    .withMessage('سنوات الخبرة يجب أن تكون رقمًا صحيحًا غير سالب'),
  
  body('serviceIds')
    .custom((value, { req }) => {
      if (Array.isArray(value) && value.length > 0) return true;
      // لو الفني كتب تخصصه الحر، اختيار الخدمات مش إلزامي
      return String(req.body.profession || '').trim().length > 0;
    })
    .withMessage('اكتب تخصصك أو اختر خدمة واحدة على الأقل'),
  
  body('serviceIds.*')
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح'),
  
  body('serviceAreas')
    .isArray({ min: 1 })
    .withMessage('يجب تحديد منطقة خدمة واحدة على الأقل'),
  
  body('serviceAreas.*')
    .trim()
    .notEmpty()
    .withMessage('منطقة الخدمة لا يمكن أن تكون فارغة'),
  
  body('inspectionFee')
    .notEmpty()
    .withMessage('رسوم المعاينة مطلوبة')
    .isFloat({ min: 0 })
    .withMessage('رسوم المعاينة يجب أن تكون رقمًا غير سالب'),
  
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('السيرة الذاتية لا يمكن أن تتجاوز 500 حرف'),

  body('profession')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('المهنة لا يمكن أن تتجاوز 120 حرفًا'),

  body('nationalId')
    .trim()
    .notEmpty()
    .withMessage('الرقم القومي مطلوب')
    .matches(/^[0-9]{14}$/)
    .withMessage('الرقم القومي يجب أن يكون 14 رقمًا'),

  body('walletType')
    .optional({ checkFalsy: true })
    .isIn(['vodafone_cash', 'orange_cash', 'etisalat_cash', 'instapay', 'fawry', 'other'])
    .withMessage('نوع المحفظة غير صحيح'),

  body('walletNumber')
    .optional({ checkFalsy: true })
    .trim()
    .matches(/^01[0-9]{9}$/)
    .withMessage('رقم المحفظة غير صحيح (مثال: 01000000000)')
];

const loginValidation = [
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('رقم الهاتف مطلوب')
    .matches(/^01[0-9]{9}$/)
    .withMessage('رقم الهاتف غير صحيح'),
  
  body('password')
    .notEmpty()
    .withMessage('كلمة المرور مطلوبة')
];

module.exports = {
  registerCustomerValidation,
  registerProviderValidation,
  loginValidation
};