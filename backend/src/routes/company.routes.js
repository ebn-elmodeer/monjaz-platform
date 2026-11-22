const express = require('express');
const router = express.Router();
const companyController = require('../controllers/company.controller');
const authMiddleware = require('../middleware/auth.middleware');
const optionalAuthMiddleware = require('../middleware/optionalAuth.middleware');
const requireRole = require('../middleware/role.middleware');

// عام: دليل الشركات (المصادقة اختيارية)
router.get('/', optionalAuthMiddleware, companyController.listCompanies);

// عميل: طلباتي — لازم تكون قبل /:id عشان ما تتحجزش كـ id
router.get('/leads/my', authMiddleware, requireRole('customer'), companyController.getMyLeads);

// عام: شركة بعينها
router.get('/:id', companyController.getCompanyById);

// عميل: إرسال طلب تواصل لشركة
router.post('/:id/leads', authMiddleware, requireRole('customer'), companyController.createLead);

module.exports = router;
