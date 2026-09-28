const { param, query, body } = require('express-validator');

const getUserValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف المستخدم غير صحيح')
];

const getProviderValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح')
];

const paginationValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('رقم الصفحة يجب أن يكون رقمًا صحيحًا أكبر من 0'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('حد النتائج يجب أن يكون بين 1 و 100')
];

const roleFilterValidation = [
  query('role')
    .optional()
    .isIn(['customer', 'provider', 'admin'])
    .withMessage('الدور يجب أن يكون: customer, provider, أو admin')
];

const statusFilterValidation = [
  query('status')
    .optional()
    .isIn(['active', 'pending', 'suspended'])
    .withMessage('الحالة يجب أن تكون: active, pending, أو suspended')
];

const verificationStatusFilterValidation = [
  query('verificationStatus')
    .optional()
    .isIn(['pending', 'approved', 'rejected'])
    .withMessage('حالة التحقق يجب أن تكون: pending, approved, أو rejected')
];

const updateUserStatusValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف المستخدم غير صحيح'),
  body('status')
    .notEmpty()
    .withMessage('الحالة مطلوبة')
    .isIn(['active', 'pending', 'suspended'])
    .withMessage('الحالة يجب أن تكون: active, pending, أو suspended')
];

const updateProviderVerificationValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح'),
  body('verificationStatus')
    .notEmpty()
    .withMessage('حالة التحقق مطلوبة')
    .isIn(['approved', 'rejected'])
    .withMessage('حالة التحقق يجب أن تكون: approved أو rejected')
];

module.exports = {
  getUserValidation,
  getProviderValidation,
  paginationValidation,
  roleFilterValidation,
  statusFilterValidation,
  verificationStatusFilterValidation,
  updateUserStatusValidation,
  updateProviderVerificationValidation
};