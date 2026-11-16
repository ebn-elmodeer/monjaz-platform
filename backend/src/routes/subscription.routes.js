const express = require('express');
const router = express.Router();
const subscriptionController = require('../controllers/subscription.controller');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');
const { uploadAvatar, handleMulterError } = require('../middleware/upload.middleware');

router.use(authMiddleware);

// اشتراكي الحالي
router.get('/me', subscriptionController.getMine);

// العميل يشترك: تحويل 500ج + رفع الإيصال
router.post(
  '/subscribe',
  requireRole('customer'),
  uploadAvatar.single('receipt'),
  handleMulterError,
  subscriptionController.subscribe
);

const { param, validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, message: 'بيانات غير صحيحة' });
  }
  next();
};

const mongoIdParam = (name) => [
  param(name).isMongoId().withMessage('المعرف غير صحيح'),
  handleValidationErrors
];

// الإدارة: طابور الاشتراكات + التفعيل + الرفض
router.get('/pending', requireRole('admin'), subscriptionController.adminList);
router.patch('/confirm/:userId', requireRole('admin'), mongoIdParam('userId'), subscriptionController.adminConfirm);
router.patch('/reject/:userId', requireRole('admin'), mongoIdParam('userId'), subscriptionController.adminReject);

module.exports = router;
