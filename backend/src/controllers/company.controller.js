const companyService = require('../services/company.service');
const auditService = require('../services/audit.service');

// أخطاء التحقق (422) والعدم (404) تصل من الخدمة عبر error.status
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

// ── عام ──────────────────────────────────────────────────────

const listCompanies = async (req, res) => {
  try {
    const data = await companyService.listCompanies(req.query);
    res.json({ success: true, data });
  } catch (error) {
    handleError(res, error, 'List companies error:');
  }
};

const getCompanyById = async (req, res) => {
  try {
    const company = await companyService.getCompanyById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'الشركة غير موجودة' });
    res.json({ success: true, data: company });
  } catch (error) {
    handleError(res, error, 'Get company by id error:');
  }
};

// ── عميل ─────────────────────────────────────────────────────

const createLead = async (req, res) => {
  try {
    const lead = await companyService.createLead(req.params.id, req.user.userId, req.body);
    res.status(201).json({
      success: true,
      message: 'تم إرسال طلب التواصل للإدارة ✓',
      data: lead
    });
  } catch (error) {
    handleError(res, error, 'Create company lead error:');
  }
};

const getMyLeads = async (req, res) => {
  try {
    const leads = await companyService.getMyLeads(req.user.userId);
    res.json({ success: true, data: { leads } });
  } catch (error) {
    handleError(res, error, 'Get my company leads error:');
  }
};

// ── أدمن: الشركات ────────────────────────────────────────────

const listCompaniesAdmin = async (req, res) => {
  try {
    const data = await companyService.listCompaniesAdmin(req.query);
    res.json({ success: true, data });
  } catch (error) {
    handleError(res, error, 'Admin list companies error:');
  }
};

const createCompany = async (req, res) => {
  try {
    const company = await companyService.createCompany(req.body);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'COMPANY_CREATED',
      targetType: 'Company',
      targetId: company && company._id ? company._id.toString() : undefined,
      details: req.body.name || ''
    });
    res.status(201).json({ success: true, message: 'تم إنشاء الشركة بنجاح', data: company });
  } catch (error) {
    handleError(res, error, 'Create company error:');
  }
};

const updateCompany = async (req, res) => {
  try {
    const company = await companyService.updateCompany(req.params.id, req.body);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'COMPANY_UPDATED',
      targetType: 'Company',
      targetId: req.params.id
    });
    res.json({ success: true, message: 'تم تحديث الشركة بنجاح', data: company });
  } catch (error) {
    handleError(res, error, 'Update company error:');
  }
};

const deleteCompany = async (req, res) => {
  try {
    const result = await companyService.deleteCompany(req.params.id);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'COMPANY_DELETED',
      targetType: 'Company',
      targetId: req.params.id
    });
    res.json({ success: true, message: 'تم حذف الشركة بنجاح', data: result });
  } catch (error) {
    handleError(res, error, 'Delete company error:');
  }
};

// ── أدمن: طلبات التواصل ──────────────────────────────────────

const listCompanyLeads = async (req, res) => {
  try {
    const data = await companyService.listCompanyLeads(req.query);
    res.json({ success: true, data });
  } catch (error) {
    handleError(res, error, 'List company leads error:');
  }
};

const sendLead = async (req, res) => {
  try {
    const lead = await companyService.sendLead(req.params.id, req.body);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'LEAD_SENT',
      targetType: 'CompanyLead',
      targetId: req.params.id
    });
    res.json({ success: true, message: 'تم إرسال الطلب للشركة ✓', data: lead });
  } catch (error) {
    handleError(res, error, 'Send company lead error:');
  }
};

const closeLead = async (req, res) => {
  try {
    const lead = await companyService.closeLead(req.params.id, req.body);
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || 'أدمن',
      action: 'LEAD_CLOSED',
      targetType: 'CompanyLead',
      targetId: req.params.id
    });
    res.json({ success: true, message: 'تم إغلاق الطلب بنجاح', data: lead });
  } catch (error) {
    handleError(res, error, 'Close company lead error:');
  }
};

module.exports = {
  listCompanies,
  getCompanyById,
  createLead,
  getMyLeads,
  listCompaniesAdmin,
  createCompany,
  updateCompany,
  deleteCompany,
  listCompanyLeads,
  sendLead,
  closeLead
};
