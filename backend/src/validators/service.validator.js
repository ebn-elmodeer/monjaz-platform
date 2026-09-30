const { body, param } = require('express-validator');

const createServiceValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('اسم الخدمة مطلوب')
    .isLength({ min: 2, max: 100 })
    .withMessage('اسم الخدمة يجب أن يكون بين 2 و 100 حرف'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('الوصف لا يمكن أن يتجاوز 500 حرف'),

  body('nameEn')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('الاسم الإنجليزي لا يمكن أن يتجاوز 100 حرف'),

  body('descriptionEn')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('الوصف الإنجليزي لا يمكن أن يتجاوز 500 حرف'),

  body('icon')
    .optional()
    .trim()
    .isString()
    .withMessage('الأيقونة يجب أن تكون نصًا'),

  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('حالة التفعيل يجب أن تكون boolean')
];

const updateServiceValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح'),
  
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('اسم الخدمة يجب أن يكون بين 2 و 100 حرف'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('الوصف لا يمكن أن يتجاوز 500 حرف'),

  body('nameEn')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('الاسم الإنجليزي لا يمكن أن يتجاوز 100 حرف'),

  body('descriptionEn')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('الوصف الإنجليزي لا يمكن أن يتجاوز 500 حرف'),

  body('icon')
    .optional()
    .trim()
    .isString()
    .withMessage('الأيقونة يجب أن تكون نصًا'),
  
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('حالة التفعيل يجب أن تكون boolean')
];

const getServiceValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح')
];

const deleteServiceValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح')
];

module.exports = {
  createServiceValidation,
  updateServiceValidation,
  getServiceValidation,
  deleteServiceValidation
};