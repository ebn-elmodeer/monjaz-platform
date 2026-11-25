const express = require('express');
const router = express.Router();
const providerController = require('../controllers/provider.controller');
const { param } = require('express-validator');
const { validationResult } = require('express-validator');
const authMiddleware = require('../middleware/auth.middleware');
const optionalAuthMiddleware = require('../middleware/optionalAuth.middleware');
const requireRole = require('../middleware/role.middleware');
const { updateProfileValidation, updateAvailabilityValidation, updateScheduleValidation, getSlotsValidation, getProviderValidation } = require('../validators/provider.validator');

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

// Provider profile management (authenticated provider only) - must be before /:id
router.get('/me', authMiddleware, requireRole('provider'), providerController.getMyProfile);
router.patch('/me', authMiddleware, requireRole('provider'), updateProfileValidation, handleValidationErrors, providerController.updateMyProfile);
router.patch('/me/availability', authMiddleware, requireRole('provider'), updateAvailabilityValidation, handleValidationErrors, providerController.updateAvailability);
router.patch(
  '/me/photo',
  authMiddleware,
  requireRole('provider'),
  require('../middleware/upload.middleware').uploadAvatarMemory.single('image'),
  require('../middleware/upload.middleware').handleMulterError,
  providerController.updateMyPhoto
);
router.delete('/me/photo', authMiddleware, requireRole('provider'), providerController.deleteMyPhoto);
router.get('/me/debt', authMiddleware, requireRole('provider'), providerController.getMyDebt);
// الفني يُقر بسداد مديونيته بإيصال (بانتظار تأكيد الإدارة)
router.post(
  '/me/debt/pay',
  authMiddleware,
  requireRole('provider'),
  require('../middleware/upload.middleware').uploadAvatar.single('receipt'),
  require('../middleware/upload.middleware').handleMulterError,
  providerController.declareDebtPayment
);
// الحضور اليومي بسيلفي جديد
router.post(
  '/me/attendance',
  authMiddleware,
  requireRole('provider'),
  require('../middleware/upload.middleware').uploadAvatar.single('selfie'),
  require('../middleware/upload.middleware').handleMulterError,
  providerController.checkIn
);
router.get('/me/attendance', authMiddleware, requireRole('provider'), providerController.getMyAttendance);

// مستندات التوثيق (فني فقط): بطاقة وش/ضهر + سيلفي + أعمال سابقة
router.patch(
  '/me/verification-docs',
  authMiddleware,
  requireRole('provider'),
  require('../middleware/upload.middleware').uploadVerificationDocs.fields([
    { name: 'idFront', maxCount: 1 },
    { name: 'idBack', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
    { name: 'portfolio', maxCount: 3 }
  ]),
  require('../middleware/upload.middleware').handleMulterError,
  providerController.uploadVerificationDocs
);

// جدول الفني الأسبوعي (متاح/مواعيد)
router.get('/me/schedule', authMiddleware, requireRole('provider'), providerController.getMySchedule);
router.patch('/me/schedule', authMiddleware, requireRole('provider'), updateScheduleValidation, handleValidationErrors, providerController.setMySchedule);

// المواعيد المتاحة لفني في تاريخ محدد — عام
router.get('/:id([0-9a-fA-F]{24})/slots', getSlotsValidation, handleValidationErrors, providerController.getProviderSlots);

// Public search - اختياري المصادقة (للتحقق من اشتراك النخبة) — must be before /:id
router.get('/', optionalAuthMiddleware, providerController.searchProviders);

// Public route - anyone can view provider profile (المصادقة اختيارية لتحديد إمكانية إظهار رقم الفني من عدمه)
// :id مقيد بصيغة MongoId حتى لا يبتلع مسارات /dashboard/* الحرفية
router.get('/:id([0-9a-fA-F]{24})', optionalAuthMiddleware, getProviderValidation, handleValidationErrors, providerController.getProviderById);

// Public provider reviews
router.get('/:id([0-9a-fA-F]{24})/reviews', getProviderValidation, handleValidationErrors, providerController.getProviderReviews);

// رقم تواصل الفني — للعميل الذي حجز معه كشف فقط (يجب أن يسبق router.use(authMiddleware) + requireRole('provider'))
router.get('/:id([0-9a-fA-F]{24})/contact', authMiddleware, requireRole('customer'), getProviderValidation, handleValidationErrors, providerController.getProviderContact);

// Provider dashboard routes (authenticated providers only)
router.use(authMiddleware);
router.use(requireRole('provider'));

// Dashboard stats
router.get('/dashboard/stats', providerController.getDashboardStats);

// Incoming requests (PENDING)
router.get('/dashboard/requests/incoming', providerController.getIncomingRequests);

// Active requests (ACCEPTED, ON_THE_WAY, ARRIVED, STARTED)
router.get('/dashboard/requests/active', providerController.getActiveRequests);

// Completed requests (COMPLETED, RATED)
router.get('/dashboard/requests/completed', providerController.getCompletedRequests);

// Recent reviews
router.get('/dashboard/reviews', providerController.getRecentReviews);

module.exports = router;