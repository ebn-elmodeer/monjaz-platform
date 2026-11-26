const express = require('express');
const router = express.Router();
const requestController = require('../controllers/request.controller');
const { createRequestValidation, acceptRequestValidation, rejectRequestValidation, updateStatusValidation, cancelRequestValidation, createRatingValidation, getRequestValidation, priceOfferValidation, priceResponseValidation, priceCounterValidation, providerPriceResponseValidation, openDisputeValidation, providerRateValidation, checkCouponValidation, escalateInspectionValidation, submitInspectionValidation, continueDecisionValidation } = require('../validators/request.validator');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');
const { authRateLimiter } = require('../middleware/rateLimiter');
const { uploadRequestImages, uploadAvatar, handleMulterError } = require('../middleware/upload.middleware');
const { validationResult } = require('express-validator');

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

// All routes require authentication
router.use(authMiddleware);

// Customer creates a request (with image upload support)
router.post(
  '/',
  requireRole('customer'),
  uploadRequestImages.array('images', 3),
  handleMulterError,
  createRequestValidation,
  handleValidationErrors,
  requestController.createRequest
);

// Authenticated user gets their requests (customer, provider, or admin)
router.get('/my', requestController.getMyRequests);

// رقم تواصل العميل — للفني صاحب الطلب فقط (يجب أن يسبق مسار /:id العام)
router.get('/:id/customer-contact', authMiddleware, requireRole('provider'), requestController.getCustomerContact);

// Get request by id (customer, provider, or admin)
router.get('/:id', getRequestValidation, handleValidationErrors, requestController.getRequestById);

// Provider accepts a request
router.post(
  '/:id/accept',
  requireRole('provider'),
  acceptRequestValidation,
  handleValidationErrors,
  requestController.acceptRequest
);

// Provider rejects a request
router.post(
  '/:id/reject',
  requireRole('provider'),
  rejectRequestValidation,
  handleValidationErrors,
  requestController.rejectRequest
);

// Provider updates request status (الطريق فقط — الوصول والبدء لهما endpoints مخصصة بتأكيد العميل)
router.patch(
  '/:id/status',
  requireRole('provider'),
  updateStatusValidation,
  handleValidationErrors,
  requestController.updateRequestStatus
);

// الفني يعلن وصوله للموقع (يطلب تأكيد الوصول من العميل)
router.post(
  '/:id/arrive',
  requireRole('provider'),
  getRequestValidation,
  handleValidationErrors,
  requestController.markArrived
);

// العميل يؤكد وصول الفني فعلًا
router.patch(
  '/:id/confirm-arrival',
  requireRole('customer'),
  getRequestValidation,
  handleValidationErrors,
  requestController.confirmArrival
);

// الفني يطلب بدء الشغل (يطلب تأكيد البدء من العميل)
router.post(
  '/:id/start-request',
  requireRole('provider'),
  getRequestValidation,
  handleValidationErrors,
  requestController.requestStart
);

// العميل يؤكد بدء الشغل فعلًا
router.patch(
  '/:id/confirm-start',
  requireRole('customer'),
  getRequestValidation,
  handleValidationErrors,
  requestController.confirmStart
);

// العميل يحوّل الكشف عن بُعد إلى زيارة ميدانية — صريحًا منه فقط (قبل أي مسار PATCH عام)
router.patch(
  '/:id/escalate-inspection',
  authMiddleware,
  requireRole('customer'),
  escalateInspectionValidation,
  handleValidationErrors,
  requestController.escalateInspection
);

// الفني يسجّل نتيجة الكشف — قبل أي مسار PATCH عام (بوابة قرار العميل بالاستمرار)
router.patch(
  '/:id/inspection-note',
  authMiddleware,
  requireRole('provider'),
  submitInspectionValidation,
  handleValidationErrors,
  requestController.submitInspection
);

// العميل يقرر الاستمرار مع الفني بعد الكشف (yes/no) — قبل أي مسار PATCH عام
router.patch(
  '/:id/continue',
  authMiddleware,
  requireRole('customer'),
  continueDecisionValidation,
  handleValidationErrors,
  requestController.decideContinue
);

// الفني يشارك موقعه اللحظي أثناء الطريق (يظهر للعميل على الخريطة)
router.patch(
  '/:id/location',
  requireRole('provider'),
  getRequestValidation,
  handleValidationErrors,
  requestController.updateLocation
);
router.post(
  '/:id/provider-cancel',
  requireRole('provider'),
  cancelRequestValidation,
  handleValidationErrors,
  requestController.providerCancel
);

// Customer cancels a request
router.patch(
  '/:id/cancel',
  requireRole('customer'),
  cancelRequestValidation,
  handleValidationErrors,
  requestController.cancelRequest
);

// Customer rates a completed request
router.post(
  '/:id/rating',
  requireRole('customer'),
  createRatingValidation,
  handleValidationErrors,
  requestController.createRating
);

// الفني يعرض السعر النهائي بعد المعاينة (ARRIVED فقط)
router.post(
  '/:id/price-offer',
  requireRole('provider'),
  priceOfferValidation,
  handleValidationErrors,
  requestController.offerPrice
);

// العميل يقبل/يرفض السعر
router.patch(
  '/:id/price-response',
  requireRole('customer'),
  priceResponseValidation,
  handleValidationErrors,
  requestController.respondPrice
);

// العميل يفاصل بسعر (inDrive ستايل)
router.post(
  '/:id/price-counter',
  requireRole('customer'),
  priceCounterValidation,
  handleValidationErrors,
  requestController.counterPrice
);

// الفني يرد على مساومة العميل
router.patch(
  '/:id/price-provider-response',
  requireRole('provider'),
  providerPriceResponseValidation,
  handleValidationErrors,
  requestController.providerRespondPrice
);

// الفني ينهي مع صور إثبات (إجبارية)
router.post(
  '/:id/complete',
  requireRole('provider'),
  uploadRequestImages.array('photos', 3),
  handleMulterError,
  requestController.completeWithProof
);

// العميل يؤكد استلام الشغل بعد مراجعة صور الإثبات
router.patch(
  '/:id/confirm-receipt',
  requireRole('customer'),
  requestController.confirmReceipt
);

// العميل يرفع إيصال تحويل المحفظة
router.post(
  '/:id/pay',
  requireRole('customer'),
  uploadAvatar.single('receipt'),
  handleMulterError,
  requestController.uploadReceipt
);

// العميل يدفع رسوم الكشف للمنصة مقدمًا
router.post(
  '/:id/inspection-pay',
  requireRole('customer'),
  uploadAvatar.single('receipt'),
  handleMulterError,
  requestController.uploadInspectionReceipt
);

// الأدمن: تأكيد حجز / تحويل / استرداد
router.patch('/:id/payment/confirm', requireRole('admin'), requestController.confirmPayment);
router.patch('/:id/payment/release', requireRole('admin'), requestController.releasePayment);
router.patch('/:id/payment/refund', requireRole('admin'), requestController.refundPayment);

// الأدمن: الكشف (حجز / إفراج كامل بدون عمولة / استرداد)
router.patch('/:id/inspection/confirm', requireRole('admin'), requestController.confirmInspectionPayment);
router.patch('/:id/inspection/release', requireRole('admin'), requestController.releaseInspectionPayment);
router.patch('/:id/inspection/refund', requireRole('admin'), requestController.refundInspectionPayment);

// بنود/مواد إضافية — بعد الوصول
router.post('/:id/materials', authMiddleware, requireRole('provider'), uploadRequestImages.single('receipt'), requestController.addMaterial);
router.post('/:id/materials/self', authMiddleware, requireRole('customer'), requestController.addCustomerOptional);
router.patch('/:id/materials/:itemId/respond', authMiddleware, requireRole('customer'), requestController.respondMaterial);
router.post('/:id/materials/:itemId/pay', authMiddleware, requireRole('customer'), uploadRequestImages.single('receipt'), handleMulterError, requestController.payMaterial);
router.patch('/:id/materials/:itemId/confirm', authMiddleware, requireRole('admin'), requestController.confirmMaterial);
router.delete('/:id/materials/:itemId', authMiddleware, requireRole('admin'), requestController.deleteMaterial);

// التحقق من كوبون قبل الإنشاء (حد أقصى 20 محاولة / 15 دقيقة للحماية من التخمين)
router.post(
  '/check-coupon',
  authRateLimiter,
  checkCouponValidation,
  handleValidationErrors,
  requestController.checkCoupon
);

// الفني يقيّم العميل بعد بدء الشغل
router.post(
  '/:id/provider-rate',
  requireRole('provider'),
  providerRateValidation,
  handleValidationErrors,
  requestController.rateCustomer
);

// مراجعات الطلب في الاتجاهين (لصفحة تفاصيل الطلب)
router.get('/:id/reviews', getRequestValidation, handleValidationErrors, requestController.getRequestReviews);

// فتح نزاع على الطلب — متاح للعميل أو الفني المشارك في الطلب (لا يحتاج دورًا محددًا لأن الملكية تُتحقق في الخدمة)
router.post(
  '/:id/dispute',
  openDisputeValidation,
  handleValidationErrors,
  requestController.openDispute
);
router.get('/:id/dispute', getRequestValidation, handleValidationErrors, requestController.getDispute);

module.exports = router;