const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/service.controller');
const { 
  createServiceValidation, 
  updateServiceValidation, 
  getServiceValidation, 
  deleteServiceValidation 
} = require('../validators/service.validator');
const authMiddleware = require('../middleware/auth.middleware');
const optionalAuthMiddleware = require('../middleware/optionalAuth.middleware');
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

// Public routes
router.get('/', optionalAuthMiddleware, serviceController.getAllServices);
router.get('/:id', getServiceValidation, handleValidationErrors, serviceController.getServiceById);

// Admin only routes
router.post(
  '/',
  authMiddleware,
  requireRole('admin'),
  createServiceValidation,
  handleValidationErrors,
  serviceController.createService
);

router.put(
  '/:id',
  authMiddleware,
  requireRole('admin'),
  updateServiceValidation,
  handleValidationErrors,
  serviceController.updateService
);

router.delete(
  '/:id',
  authMiddleware,
  requireRole('admin'),
  deleteServiceValidation,
  handleValidationErrors,
  serviceController.deleteService
);

// Hard delete (only when unreferenced) - must be before /:id? No: 2 segments, no conflict
router.delete(
  '/:id/permanent',
  authMiddleware,
  requireRole('admin'),
  deleteServiceValidation,
  handleValidationErrors,
  serviceController.permanentDeleteService
);

module.exports = router;