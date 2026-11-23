const agreementService = require('../services/agreement.service');

// أخطاء التحقق (422) والصلاحية (403) وعدم الوجود (404) والتعارض (409) تصل من الخدمة عبر error.status
const handleError = (res, error, label) => {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error.name === 'ValidationError') {
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: Object.values(error.errors).map((e) => e.message)
    });
  }
  console.error(label, error);
  return res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
};

// تسجيل تدقيق fire-and-forget — لا يكسر الطلب لو خدمة التدقيق غير متوفرة
const auditAction = (req, action, agreement, details) => {
  try {
    const auditService = require('../services/audit.service');
    if (typeof auditService.record !== 'function') return;
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || '',
      action,
      targetType: 'Agreement',
      targetId: agreement && agreement._id ? agreement._id.toString() : undefined,
      details: details || ''
    });
  } catch (e) {
    // تجاهل — التدقيق لا يجب أن يفشل العملية الأصلية
  }
};

const createAgreement = async (req, res) => {
  try {
    const agreement = await agreementService.createAgreement(req.user.userId, req.body);
    auditAction(req, 'AGREEMENT_CREATED', agreement, agreement.requestId ? String(agreement.requestId) : '');
    res.status(201).json({
      success: true,
      message: 'تم إنشاء الاتفاق بنجاح ✓',
      data: agreement
    });
  } catch (error) {
    handleError(res, error, 'Create agreement error:');
  }
};

const getMyAgreements = async (req, res) => {
  try {
    const agreements = await agreementService.getMyAgreements(req.user.userId);
    res.json({ success: true, data: { agreements } });
  } catch (error) {
    handleError(res, error, 'Get my agreements error:');
  }
};

const getAgreement = async (req, res) => {
  try {
    const agreement = await agreementService.getAgreement(req.params.id, req.user.userId);
    res.json({ success: true, data: { agreement } });
  } catch (error) {
    handleError(res, error, 'Get agreement error:');
  }
};

const signAgreement = async (req, res) => {
  try {
    const role = req.body.role;
    const agreement = await agreementService.signAgreement(req.params.id, req.user.userId, req.body);
    auditAction(
      req,
      agreement.status === 'signed' ? 'AGREEMENT_FULLY_SIGNED' : 'AGREEMENT_SIGNED',
      agreement,
      `role=${role}`
    );
    res.json({
      success: true,
      message: agreement.status === 'signed' ? 'تم توقيع الاتفاق من الطرفين ✓' : 'تم توقيع الاتفاق ✓',
      data: agreement
    });
  } catch (error) {
    handleError(res, error, 'Sign agreement error:');
  }
};

const cancelAgreement = async (req, res) => {
  try {
    const agreement = await agreementService.cancelAgreement(req.params.id, req.user.userId);
    auditAction(req, 'AGREEMENT_CANCELLED', agreement);
    res.json({ success: true, message: 'تم إلغاء الاتفاق', data: agreement });
  } catch (error) {
    handleError(res, error, 'Cancel agreement error:');
  }
};

module.exports = {
  createAgreement,
  getMyAgreements,
  getAgreement,
  signAgreement,
  cancelAgreement
};
