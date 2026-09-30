const express = require('express');
const router = express.Router();
const siteReviewController = require('../controllers/siteReview.controller');
const { body, param } = require('express-validator');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');

// آراء الناس في المنصة — عام
router.get('/', siteReviewController.listPublic);

// رأيي (مرة واحدة للحساب — التعديل مسموح)
router.post(
  '/',
  authMiddleware,
  [
    body('rating').notEmpty().withMessage('التقييم مطلوب').isInt({ min: 1, max: 5 }).withMessage('التقييم بين 1 و 5'),
    body('comment').optional().trim().isLength({ max: 500 }).withMessage('التعليق لا يتجاوز 500 حرف')
  ],
  siteReviewController.handleValidationErrors,
  siteReviewController.postReview
);

// الإدارة: عرض + إخفاء/إظهار
router.get('/admin', authMiddleware, requireRole('admin'), siteReviewController.adminList);
router.patch(
  '/admin/:id',
  authMiddleware,
  requireRole('admin'),
  [param('id').isMongoId().withMessage('المعرف غير صحيح')],
  siteReviewController.handleValidationErrors,
  siteReviewController.setVisibility
);

module.exports = router;
