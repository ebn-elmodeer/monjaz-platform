const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const companyController = require('../controllers/company.controller');
const auditController = require('../controllers/audit.controller');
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
const { validationResult, param } = require('express-validator');
const { resolveDisputeValidation } = require('../validators/request.validator');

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

const mongoIdParam = (name) => [
  param(name).isMongoId().withMessage('المعرف غير صحيح'),
  handleValidationErrors
];

// All admin routes require authentication and admin role
router.use(authMiddleware);
router.use(requireRole('admin'));

// Dashboard
router.get('/dashboard/stats', adminController.getDashboardStats);

// User Management
router.get('/users', paginationValidation, roleFilterValidation, statusFilterValidation, handleValidationErrors, adminController.getUsers);
router.get('/users/:id', getUserValidation, handleValidationErrors, adminController.getUserById);
router.patch('/users/:id/status', updateUserStatusValidation, handleValidationErrors, adminController.updateUserStatus);
router.delete('/users/:id', mongoIdParam('id'), adminController.deleteUser);

// Provider Management
router.get('/providers', paginationValidation, verificationStatusFilterValidation, handleValidationErrors, adminController.getProviders);
router.get('/providers/:id', getProviderValidation, handleValidationErrors, adminController.getProviderById);
router.patch('/providers/:id/verification', updateProviderVerificationValidation, handleValidationErrors, adminController.updateProviderVerification);

// دفتر المديونية (عمولات الكاش)
router.get('/ledger', paginationValidation, handleValidationErrors, adminController.getLedger);
router.patch('/ledger/:id/settle', settleDebtValidation, handleValidationErrors, adminController.settleDebt);
// تأكيد/رفض إيصال سداد الفني لمديونيته (تسوية جماعية لكل البنود المعلقة)
router.patch('/ledger/confirm/:providerId', mongoIdParam('providerId'), adminController.confirmDebtPayment);
router.patch('/ledger/reject/:providerId', mongoIdParam('providerId'), adminController.rejectDebtPayment);

// سجل حضور الفنيين
router.get('/attendance', paginationValidation, handleValidationErrors, adminController.getAttendance);

// النزاعات — قائمة + حل
router.get('/disputes', adminController.listDisputes);
router.patch('/disputes/:id/resolve', resolveDisputeValidation, handleValidationErrors, adminController.resolveDispute);

// كوبونات الخصم
router.get('/coupons', adminController.listCoupons);
router.post('/coupons', adminController.createCoupon);
router.patch('/coupons/:id/toggle', adminController.toggleCoupon);

// الشركات/الشركاء — دليل عام تُدار بياناته من هنا (كل الشركات بما فيها غير النشطة)
router.get('/companies', companyController.listCompaniesAdmin);
router.post('/companies', companyController.createCompany);
router.patch('/companies/:id', companyController.updateCompany);
router.delete('/companies/:id', companyController.deleteCompany);

// طلبات التواصل مع الشركات — تمرّ على الإدارة قبل الإرسال
router.get('/company-leads', companyController.listCompanyLeads);
router.patch('/company-leads/:id/send', companyController.sendLead);
router.patch('/company-leads/:id/close', companyController.closeLead);

// سجل التدقيق — من فعل ماذا ومتى
router.get('/audit-logs', auditController.list);

// رموز التحقق النشطة — الدعم يقرأ الكود ويرسله للعميل عبر واتساب (قناة مجانية)
router.get('/otps', adminController.adminListOtps);
router.delete('/otps/:phone', adminController.adminInvalidateOtp);
router.post('/otps/:phone', adminController.adminGenerateOtp);

module.exports = router;