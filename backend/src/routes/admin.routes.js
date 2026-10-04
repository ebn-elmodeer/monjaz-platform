const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const {
  getUserValidation,
  getProviderValidation,
  paginationValidation,
  roleFilterValidation,
  statusFilterValidation,
  verificationStatusFilterValidation,
  updateUserStatusValidation,
  updateProviderVerificationValidation,
  settleDebtValidation
} = require('../validators/admin.validator');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');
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

// All admin routes require authentication and admin role
router.use(authMiddleware);
router.use(requireRole('admin'));

// Dashboard
router.get('/dashboard/stats', adminController.getDashboardStats);

// User Management
router.get('/users', paginationValidation, roleFilterValidation, statusFilterValidation, handleValidationErrors, adminController.getUsers);
router.get('/users/:id', getUserValidation, handleValidationErrors, adminController.getUserById);
router.patch('/users/:id/status', updateUserStatusValidation, handleValidationErrors, adminController.updateUserStatus);

// Provider Management
router.get('/providers', paginationValidation, verificationStatusFilterValidation, handleValidationErrors, adminController.getProviders);
router.get('/providers/:id', getProviderValidation, handleValidationErrors, adminController.getProviderById);
router.patch('/providers/:id/verification', updateProviderVerificationValidation, handleValidationErrors, adminController.updateProviderVerification);

// دفتر المديونية (عمولات الكاش)
router.get('/ledger', paginationValidation, handleValidationErrors, adminController.getLedger);
router.patch('/ledger/:id/settle', settleDebtValidation, handleValidationErrors, adminController.settleDebt);
// تأكيد/رفض إيصال سداد الفني لمديونيته (تسوية جماعية لكل البنود المعلقة)
router.patch('/ledger/confirm/:providerId', adminController.confirmDebtPayment);
router.patch('/ledger/reject/:providerId', adminController.rejectDebtPayment);

// سجل حضور الفنيين
router.get('/attendance', paginationValidation, handleValidationErrors, adminController.getAttendance);

module.exports = router;