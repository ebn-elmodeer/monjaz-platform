const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { registerCustomerValidation, registerProviderValidation, loginValidation } = require('../validators/auth.validator');
const authMiddleware = require('../middleware/auth.middleware');
const { authRateLimiter, loginRateLimiter, passwordResetRateLimiter } = require('../middleware/rateLimiter');

router.post(
  '/register/customer',
  authRateLimiter,
  registerCustomerValidation,
  authController.handleValidationErrors,
  authController.registerCustomer
);

router.post(
  '/register/provider',
  authRateLimiter,
  registerProviderValidation,
  authController.handleValidationErrors,
  authController.registerProvider
);

router.post(
  '/login',
  loginRateLimiter,
  loginValidation,
  authController.handleValidationErrors,
  authController.login
);

router.get('/me', authMiddleware, authController.getMe);

router.patch(
  '/me/photo',
  authMiddleware,
  require('../middleware/upload.middleware').uploadAvatarMemory.single('image'),
  require('../middleware/upload.middleware').handleMulterError,
  authController.updateMyPhoto
);

router.delete('/me/photo', authMiddleware, authController.deleteMyPhoto);

router.post('/forgot-password', passwordResetRateLimiter, authController.forgotPassword);

router.post('/reset-password', passwordResetRateLimiter, authController.resetPassword);

router.post('/logout', authController.logout);

module.exports = router;