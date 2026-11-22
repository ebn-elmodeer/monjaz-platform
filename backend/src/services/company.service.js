// دليل الشركات/الشركاء وطلبات التواصل معهم
const mongoose = require('mongoose');
const Company = require('../models/Company');
const CompanyLead = require('../models/CompanyLead');
const Service = require('../models/Service');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { clampLimit, clampPage, cleanSearch, escapeRegex, allowOne } = require('../utils/security');

const CHANNELS = ['whatsapp', 'phone', 'other'];
const isId = (v) => mongoose.Types.ObjectId.isValid(v);

// أخطاء تحقق عربية تُترجم إلى 422 في الـ controller
const fail = (message, status = 422) => {
  const err = new Error(message);
  err.status = status;
  throw err;
};

const toBool = (v) => v === true || v === 'true';
const cleanIds = (v) => (Array.isArray(v) ? v.filter(isId) : []);
const cleanAreas = (v) => (Array.isArray(v)
  ? v.map((a) => String(a == null ? '' : a).trim()).filter(Boolean)
  : []);

// ─────────────────────────────────────────────────────────────
// عام: دليل الشركات
// ─────────────────────────────────────────────────────────────

const listCompanies = async (query = {}) => {
  const { serviceId, area, search, page, limit } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = { isActive: true };

  if (serviceId && isId(serviceId)) filter.serviceIds = serviceId;

  const safeArea = cleanSearch(area, 64);
  if (safeArea) filter.serviceAreas = { $regex: escapeRegex(safeArea), $options: 'i' };

  const q = cleanSearch(search);
  if (q) {
    const safe = escapeRegex(q);
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
      { serviceAreas: { $regex: safe, $options: 'i' } }
    ];
  }

  const skip = (safePage - 1) * safeLimit;
  const [docs, total] = await Promise.all([
    Company.find(filter)
      .populate('serviceIds', 'name nameEn icon')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Company.countDocuments(filter)
  ]);

  const companies = docs.map((c) => ({ ...c, id: String(c._id) }));
  return {
    companies,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const getCompanyById = async (id) => {
  if (!isId(id)) return null;
  return Company.findById(id).populate('serviceIds', 'name nameEn icon');
};

// ─────────────────────────────────────────────────────────────
// عميل: طلبات التواصل
// ─────────────────────────────────────────────────────────────

const createLead = async (companyId, customerId, data = {}) => {
  if (!isId(companyId)) fail('الشركة غير موجودة', 404);
  const company = await Company.findById(companyId);
  if (!company) fail('الشركة غير موجودة', 404);
  if (!company.isActive) fail('هذه الشركة غير متاحة حاليًا', 404);

  const serviceId = data.serviceId;
  if (!serviceId || !isId(serviceId)) fail('معرف الخدمة غير صحيح');
  const service = await Service.findById(serviceId);
  if (!service) fail('الخدمة غير موجودة', 404);

  const details = String(data.details == null ? '' : data.details).trim();
  if (details.length < 10 || details.length > 1000) {
    fail('يرجى كتابة تفاصيل الطلب بين 10 و 1000 حرف');
  }

  const customer = await User.findById(customerId).select('name phone');
  if (!customer) fail('المستخدم غير موجود', 404);

  const lead = await CompanyLead.create({
    companyId: company._id,
    companyName: company.name,
    customerId: customer._id,
    customerName: customer.name,
    customerPhone: customer.phone,
    serviceId: service._id,
    serviceName: service.name,
    details,
    status: 'pending',
    channel: 'whatsapp'
  });

  // إشعار كل الأدمن بوصول طلب تواصل جديد (لا يُفشل الطلب لو فشل الإشعار)
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  const message = `طلب تواصل جديد من ${customer.name} لشركة ${company.name} — خدمة ${service.name}`;
  for (const admin of admins) {
    Notification.create({
      userId: admin._id,
      type: 'COMPANY_LEAD_NEW',
      title: 'طلب تواصل جديد لشركة',
      message
    }).catch(() => {});
  }

  return lead;
};

const getMyLeads = async (customerId) => {
  return CompanyLead.find({ customerId }).sort({ createdAt: -1 });
};

// ─────────────────────────────────────────────────────────────
// أدمن: الشركات
// ─────────────────────────────────────────────────────────────

const listCompaniesAdmin = async (query = {}) => {
  const { page, limit, search } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};

  const q = cleanSearch(search);
  if (q) {
    const safe = escapeRegex(q);
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
      { commercialRegistration: { $regex: safe, $options: 'i' } },
      { serviceAreas: { $regex: safe, $options: 'i' } }
    ];
  }

  const skip = (safePage - 1) * safeLimit;
  const [companies, total] = await Promise.all([
    Company.find(filter)
      .populate('serviceIds', 'name nameEn icon')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    Company.countDocuments(filter)
  ]);

  return {
    companies,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const createCompany = async (data = {}) => {
  const name = String(data.name == null ? '' : data.name).trim();
  if (name.length < 2) fail('اسم الشركة مطلوب (حرفان على الأقل)');

  const phone = String(data.phone == null ? '' : data.phone).trim();
  if (!phone) fail('رقم الهاتف مطلوب');
  if (!/^01[0-9]{9}$/.test(phone)) fail('رقم الهاتف غير صحيح — يجب أن يكون 11 رقمًا مصريًا');

  const contactMethod = data.contactMethod === undefined || data.contactMethod === null
    ? 'whatsapp'
    : String(data.contactMethod);
  if (!CHANNELS.includes(contactMethod)) fail('طريقة التواصل غير صحيحة');

  const company = await Company.create({
    name,
    logo: String(data.logo == null ? '' : data.logo).trim(),
    phone,
    whatsapp: String(data.whatsapp == null ? '' : data.whatsapp).trim(),
    contactMethod,
    contactValue: String(data.contactValue == null ? '' : data.contactValue).trim(),
    description: String(data.description == null ? '' : data.description).trim(),
    serviceIds: cleanIds(data.serviceIds),
    serviceAreas: cleanAreas(data.serviceAreas),
    commercialRegistration: String(data.commercialRegistration == null ? '' : data.commercialRegistration).trim(),
    isActive: data.isActive === undefined ? undefined : toBool(data.isActive),
    isVerified: data.isVerified === undefined ? undefined : toBool(data.isVerified)
  });
  return company;
};

const updateCompany = async (id, data = {}) => {
  if (!isId(id)) fail('الشركة غير موجودة', 404);
  const company = await Company.findById(id);
  if (!company) fail('الشركة غير موجودة', 404);

  if (data.name !== undefined) {
    const name = String(data.name == null ? '' : data.name).trim();
    if (name.length < 2) fail('اسم الشركة يجب أن يكون حرفين على الأقل');
    company.name = name;
  }
  if (data.phone !== undefined) {
    const phone = String(data.phone == null ? '' : data.phone).trim();
    if (!/^01[0-9]{9}$/.test(phone)) fail('رقم الهاتف غير صحيح — يجب أن يكون 11 رقمًا مصريًا');
    company.phone = phone;
  }
  if (data.contactMethod !== undefined) {
    const method = String(data.contactMethod);
    if (!CHANNELS.includes(method)) fail('طريقة التواصل غير صحيحة');
    company.contactMethod = method;
  }

  ['logo', 'whatsapp', 'contactValue', 'description', 'commercialRegistration'].forEach((field) => {
    if (data[field] !== undefined) company[field] = String(data[field] == null ? '' : data[field]).trim();
  });
  if (data.serviceIds !== undefined) company.serviceIds = cleanIds(data.serviceIds);
  if (data.serviceAreas !== undefined) company.serviceAreas = cleanAreas(data.serviceAreas);
  if (data.isActive !== undefined) company.isActive = toBool(data.isActive);
  if (data.isVerified !== undefined) company.isVerified = toBool(data.isVerified);

  await company.save();
  return company;
};

const deleteCompany = async (id) => {
  if (!isId(id)) fail('الشركة غير موجودة', 404);
  const company = await Company.findByIdAndDelete(id);
  if (!company) fail('الشركة غير موجودة', 404);
  // حذف طلبات التواصل الخاصة بالشركة معها
  await CompanyLead.deleteMany({ companyId: id });
  return { deleted: true };
};

// ─────────────────────────────────────────────────────────────
// أدمن: طلبات التواصل مع الشركات
// ─────────────────────────────────────────────────────────────

const listCompanyLeads = async (query = {}) => {
  const { status, page, limit } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};

  const safeStatus = allowOne(status, ['pending', 'sent', 'closed']);
  if (safeStatus) filter.status = safeStatus;

  const skip = (safePage - 1) * safeLimit;
  const [leads, total] = await Promise.all([
    CompanyLead.find(filter)
      .populate('companyId', 'name')
      .populate('serviceId', 'name')
      .populate('customerId', 'name phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    CompanyLead.countDocuments(filter)
  ]);

  return {
    leads,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const sendLead = async (id, data = {}) => {
  if (!isId(id)) fail('الطلب غير موجود', 404);
  const lead = await CompanyLead.findById(id);
  if (!lead) fail('الطلب غير موجود', 404);

  const note = String(data.note == null ? '' : data.note).trim().slice(0, 500);
  const channel = allowOne(String(data.channel == null ? '' : data.channel), CHANNELS) || 'whatsapp';

  lead.status = 'sent';
  lead.adminNote = note;
  lead.channel = channel;
  lead.sentAt = new Date();
  await lead.save();

  // إشعار العميل بأن طلبه وصل للشركة
  if (lead.customerId) {
    Notification.create({
      userId: lead.customerId,
      type: 'COMPANY_LEAD_SENT',
      title: 'تم إرسال طلبك للشركة',
      message: `تم إرسال طلبك لشركة ${lead.companyName} ${note ? '— ملاحظة: ' + note : ''}`
    }).catch(() => {});
  }

  return lead;
};

const closeLead = async (id, data = {}) => {
  if (!isId(id)) fail('الطلب غير موجود', 404);
  const note = String(data.note == null ? '' : data.note).trim().slice(0, 500);
  const lead = await CompanyLead.findByIdAndUpdate(
    id,
    { $set: { status: 'closed', adminNote: note } },
    { new: true, runValidators: true }
  );
  if (!lead) fail('الطلب غير موجود', 404);
  return lead;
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
