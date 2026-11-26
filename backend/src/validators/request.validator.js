const { body, param } = require('express-validator');

const createRequestValidation = [
  body('providerId')
    .notEmpty()
    .withMessage('معرف مقدم الخدمة مطلوب')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح'),
  
  body('serviceId')
    .notEmpty()
    .withMessage('معرف الخدمة مطلوب')
    .isMongoId()
    .withMessage('معرف الخدمة غير صحيح'),
  
  body('couponCode')
    .optional()
    .trim()
    .isLength({ max: 32 })
    .withMessage('كود الكوبون لا يتجاوز 32 حرفًا'),

  body('description')
    .trim()
    .notEmpty()
    .withMessage('وصف المشكلة مطلوب')
    .isLength({ max: 1000 })
    .withMessage('الوصف لا يمكن أن يتجاوز 1000 حرف'),
  
  body('address')
    .notEmpty()
    .withMessage('العنوان مطلوب')
    .custom((value) => {
      try {
        const parsed = JSON.parse(value);
        if (typeof parsed !== 'object' || parsed === null) {
          throw new Error();
        }
        return true;
      } catch (e) {
        throw new Error('العنوان يجب أن يكون كائن JSON صالح');
      }
    }),
  
  body('preferredTime')
    .notEmpty()
    .withMessage('الوقت المفضل مطلوب')
    .custom((value) => {
      try {
        const parsed = JSON.parse(value);
        if (typeof parsed !== 'object' || parsed === null) {
          throw new Error();
        }
        // Validate required fields
        if (!parsed.date || !parsed.timeFrom || !parsed.timeTo) {
          throw new Error('الحقول مطلوبة: date, timeFrom, timeTo');
        }
        // Validate date format
        if (isNaN(Date.parse(parsed.date))) {
          throw new Error('صيغة التاريخ غير صحيحة');
        }
        // Validate time format HH:MM
        const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
        if (!timeRegex.test(parsed.timeFrom) || !timeRegex.test(parsed.timeTo)) {
          throw new Error('صيغة الوقت غير صحيحة (HH:MM)');
        }
        return true;
      } catch (e) {
        throw new Error(e.message || 'الوقت المفضل يجب أن يكون كائن JSON صالح مع date, timeFrom, timeTo');
      }
    }),
  
  // These fields should NOT be sent by client - they will be ignored
  body('inspectionFee')
    .optional(),

  body('inspectionType')
    .optional()
    .isIn(['onsite', 'remote'])
    .withMessage('نوع الكشف غير صحيح (onsite أو remote)'),
  
  body('paymentMethod')
    .optional()
    .isIn(['wallet'])
    .withMessage('الدفع بالمحفظة فقط'),
  
  body('status')
    .optional(),
  
  body('customerId')
    .optional(),
  
  body('rejectionReason')
    .optional(),
  
  body('statusHistory')
    .optional(),
  
  body('completedAt')
    .optional()
];

const rejectRequestValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  
  body('rejectionReason')
    .notEmpty()
    .withMessage('سبب الرفض مطلوب')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('سبب الرفض يجب أن يكون بين 1 و 500 حرف'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('status')
    .optional(),
  
  body('changedBy')
    .optional(),
  
  body('customerId')
    .optional(),
  
  body('providerId')
    .optional(),
  
  body('serviceId')
    .optional()
];

const acceptRequestValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('status')
    .optional(),
  
  body('changedBy')
    .optional(),
  
  body('customerId')
    .optional(),
  
  body('providerId')
    .optional(),
  
  body('serviceId')
    .optional()
];

const updateStatusValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  
  body('status')
    .notEmpty()
    .withMessage('الحالة مطلوبة')
    .isIn(['ON_THE_WAY'])
    .withMessage('التحديث المباشر للطريق فقط (ON_THE_WAY) — الوصول والبدء من الأزرار المخصصة بتأكيد العميل'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('changedBy')
    .optional(),
  
  body('customerId')
    .optional(),
  
  body('providerId')
    .optional(),
  
  body('serviceId')
    .optional()
];

const cancelRequestValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('سبب الإلغاء لا يمكن أن يتجاوز 500 حرف'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('status')
    .optional(),
  
  body('changedBy')
    .optional(),
  
  body('customerId')
    .optional(),
  
  body('providerId')
    .optional(),
  
  body('serviceId')
    .optional()
];

const createRatingValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  
  body('rating')
    .notEmpty()
    .withMessage('التقييم مطلوب')
    .isInt({ min: 1, max: 5 })
    .withMessage('التقييم يجب أن يكون رقمًا صحيحًا بين 1 و 5'),
  
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('التعليق لا يمكن أن يتجاوز 1000 حرف'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('customerId')
    .optional(),
  
  body('providerId')
    .optional(),
  
  body('serviceId')
    .optional(),
  
  body('status')
    .optional(),
  
  body('changedBy')
    .optional()
];

const openDisputeValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),

  body('reason')
    .notEmpty()
    .withMessage('سبب النزاع مطلوب')
    .isIn(['price', 'work_quality', 'no_show', 'behavior', 'payment', 'other'])
    .withMessage('سبب النزاع غير صحيح'),

  body('details')
    .trim()
    .notEmpty()
    .withMessage('تفاصيل النزاع مطلوبة')
    .isLength({ min: 10, max: 1000 })
    .withMessage('التفاصيل يجب أن تكون بين 10 و 1000 حرف')
];

const providerRateValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),

  body('rating')
    .notEmpty()
    .withMessage('التقييم مطلوب')
    .isInt({ min: 1, max: 5 })
    .withMessage('التقييم يجب أن يكون رقمًا صحيحًا بين 1 و 5'),

  body('comment')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('التعليق لا يتجاوز 1000 حرف')
];

const resolveDisputeValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف النزاع غير صحيح'),

  body('outcome')
    .notEmpty()
    .withMessage('نتيجة الحل مطلوبة')
    .isIn(['resolved_customer', 'resolved_provider', 'rejected'])
    .withMessage('نتيجة الحل غير صحيحة'),

  body('note')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('ملاحظة الحل لا تتجاوز 1000 حرف')
];

const checkCouponValidation = [
  body('providerId')
    .notEmpty()
    .withMessage('معرف مقدم الخدمة مطلوب')
    .isMongoId()
    .withMessage('معرف مقدم الخدمة غير صحيح'),

  body('couponCode')
    .trim()
    .notEmpty()
    .withMessage('كود الكوبون مطلوب')
    .isLength({ max: 32 })
    .withMessage('كود الكوبون لا يتجاوز 32 حرفًا')
];

const getRequestValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
];

const priceOfferValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('agreedPrice')
    .notEmpty()
    .withMessage('السعر مطلوب')
    .isFloat({ min: 1 })
    .withMessage('السعر يجب أن يكون رقمًا أكبر من صفر'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('سبب التعديل لا يتجاوز 500 حرف'),
];

const priceResponseValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('accept')
    .isBoolean()
    .withMessage('accept يجب أن تكون true أو false'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('سبب الرفض لا يتجاوز 500 حرف'),
];

const priceCounterValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('price')
    .notEmpty()
    .withMessage('سعر المساومة مطلوب')
    .isFloat({ min: 1 })
    .withMessage('سعر المساومة يجب أن يكون رقمًا أكبر من صفر'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('الملاحظة لا تتجاوز 500 حرف'),
];

const providerPriceResponseValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('accept')
    .isBoolean()
    .withMessage('accept يجب أن تكون true أو false'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('سبب الرفض لا يتجاوز 500 حرف'),
];

// تحويل الكشف عن بُعد إلى زيارة ميدانية — بطلب صريح من العميل فقط (السبب اختياري)
const escalateInspectionValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('سبب التحويل لا يتجاوز 500 حرف'),
];

// الفني يسجّل نتيجة الكشف (المشكلة + المطلوب إصلاحه) قبل قرار العميل
const submitInspectionValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('inspectionNote')
    .trim()
    .notEmpty()
    .withMessage('نتيجة الكشف مطلوبة')
    .isLength({ min: 10, max: 2000 })
    .withMessage('نتيجة الكشف يجب أن تكون بين 10 و 2000 حرف'),
];

// العميل يقرر الاستمرار مع الفني بعد الكشف (yes/no) — ملاحظته اختيارية
const continueDecisionValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
  body('decision')
    .notEmpty()
    .withMessage('القرار مطلوب')
    .isIn(['yes', 'no'])
    .withMessage('القرار يجب أن يكون yes أو no'),
  body('note')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('ملاحظة القرار لا تتجاوز 500 حرف'),
];

module.exports = {
  createRequestValidation,
  rejectRequestValidation,
  acceptRequestValidation,
  updateStatusValidation,
  cancelRequestValidation,
  createRatingValidation,
  getRequestValidation,
  openDisputeValidation,
  providerRateValidation,
  resolveDisputeValidation,
  checkCouponValidation,
  priceOfferValidation,
  priceResponseValidation,
  priceCounterValidation,
  providerPriceResponseValidation,
  escalateInspectionValidation,
  submitInspectionValidation,
  continueDecisionValidation
};