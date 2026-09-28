const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');
const { markNotificationReadValidation } = require('../validators/notification.validator');
const authMiddleware = require('../middleware/auth.middleware');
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

// Get user's notifications
router.get('/', notificationController.getMyNotifications);

// Mark notification as read
router.patch(
  '/:id/read',
  markNotificationReadValidation,
  handleValidationErrors,
  notificationController.markAsRead
);

// Mark all notifications as read
router.patch('/read-all', notificationController.markAllAsRead);

module.exports = router;