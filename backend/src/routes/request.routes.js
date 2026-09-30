const express = require('express');
const router = express.Router();
const requestController = require('../controllers/request.controller');
const { createRequestValidation, acceptRequestValidation, rejectRequestValidation, updateStatusValidation, cancelRequestValidation, createRatingValidation, getRequestValidation, priceOfferValidation, priceResponseValidation, priceCounterValidation, providerPriceResponseValidation } = require('../validators/request.validator');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');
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

// Provider updates request status
router.patch(
  '/:id/status',
  requireRole('provider'),
  updateStatusValidation,
  handleValidationErrors,
  requestController.updateRequestStatus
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

module.exports = router;