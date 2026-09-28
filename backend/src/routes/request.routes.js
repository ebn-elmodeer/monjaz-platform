const express = require('express');
const router = express.Router();
const requestController = require('../controllers/request.controller');
const { createRequestValidation, acceptRequestValidation, rejectRequestValidation, updateStatusValidation, cancelRequestValidation, createRatingValidation, getRequestValidation } = require('../validators/request.validator');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');
const { uploadRequestImages, handleMulterError } = require('../middleware/upload.middleware');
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

module.exports = router;