const express = require('express');
const router = express.Router();
const agreementController = require('../controllers/agreement.controller');
const authMiddleware = require('../middleware/auth.middleware');

// كل المسارات تتطلب مصادقة (الملكية تُتحقق داخل الخدمة — أي دور مسموح)
router.use(authMiddleware);

router.post('/', agreementController.createAgreement);

// /my قبل /:id حتى لا يُقرأ كمعرف
router.get('/my', agreementController.getMyAgreements);
router.get('/:id', agreementController.getAgreement);

router.patch('/:id/sign', agreementController.signAgreement);
router.patch('/:id/cancel', agreementController.cancelAgreement);

module.exports = router;
