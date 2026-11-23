// اتفاق إلكتروني: يُنشأ بعد قبول الطلب، ويُوقّع أونلاين من العميل والفني بالاسم + توقيع اختياري
const mongoose = require('mongoose');
const Agreement = require('../models/Agreement');
const ServiceRequest = require('../models/ServiceRequest');
const Notification = require('../models/Notification');

const DEFAULT_TERMS = Agreement.DEFAULT_TERMS || [
  'السعر المتفق عليه نهائي بعد موافقة العميل',
  'الفني يقدم صور إثبات قبل الإنهاء',
  'المواد الإضافية لا تُحصّل إلا بموافقة العميل',
  'الاسترداد يتم بعد تأكيد الاستلام',
  'أي نزاع يُحسم من الإدارة'
];

const ALLOWED_REQUEST_STATUSES = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'];
const MAX_SIGNATURE_IMAGE_LENGTH = 2 * 1024 * 1024; // 2MB

const fail = (message, status) => {
  const error = new Error(message);
  error.status = status;
  return error;
};
const bad = (message) => fail(message, 422);
const forbidden = (message) => fail(message || 'ليس لديك صلاحية لتنفيذ هذا الإجراء', 403);
const notFound = (message) => fail(message || 'الاتفاق غير موجود', 404);
const conflict = (message) => fail(message, 409);

const validId = (value) => !!value && mongoose.Types.ObjectId.isValid(String(value));

// إشعار fire-and-forget — فشل الإشعار لا يكسر العملية الأصلية
const notify = (userId, type, title, message, requestId) => {
  if (!userId) return;
  Notification.create({
    userId,
    type,
    title,
    message: String(message).slice(0, 500),
    relatedRequestId: requestId || undefined
  }).catch(() => {});
};

// التأكد أن المستخدم طرف في الاتفاق (عميل أو فني)
const assertParty = (agreement, userId, message) => {
  const isCustomer = agreement.customerId && agreement.customerId.toString() === String(userId);
  const isProvider = agreement.providerId && agreement.providerId.toString() === String(userId);
  if (!isCustomer && !isProvider) throw forbidden(message || 'ليس لديك صلاحية لتنفيذ هذا الإجراء على هذا الاتفاق');
  return { isCustomer, isProvider };
};

// إنشاء اتفاق من طلب مقبول — طرفا الطلب فقط، واتفاق واحد لكل طلب
const createAgreement = async (userId, data = {}) => {
  const requestId = data.requestId;
  if (!validId(requestId)) throw bad('معرف الطلب غير صحيح');

  const request = await ServiceRequest.findById(requestId).populate('serviceId', 'name');
  if (!request) throw notFound('الطلب غير موجود');

  if (!ALLOWED_REQUEST_STATUSES.includes(request.status)) {
    throw bad('لا يمكن إنشاء اتفاق لهذا الطلب في حالته الحالية');
  }

  const isCustomer = request.customerId && request.customerId.toString() === String(userId);
  const isProvider = request.providerId && request.providerId.toString() === String(userId);
  if (!isCustomer && !isProvider) throw forbidden('ليس لديك صلاحية لإنشاء اتفاق لهذا الطلب');

  const existing = await Agreement.findOne({ requestId: request._id });
  if (existing) throw conflict('يوجد اتفاق لهذا الطلب بالفعل');

  const terms = Array.isArray(data.terms) && data.terms.length
    ? data.terms.map((t) => String(t)).slice(0, 50)
    : DEFAULT_TERMS.slice();

  let agreedDate = '';
  if (request.preferredTime && request.preferredTime.date) {
    const d = new Date(request.preferredTime.date);
    if (!isNaN(d.getTime())) agreedDate = d.toISOString().slice(0, 10);
  }

  const agreement = await Agreement.create({
    requestId: request._id,
    customerId: request.customerId,
    providerId: request.providerId,
    serviceName: (request.serviceId && request.serviceId.name) || 'خدمة',
    description: request.description || '',
    agreedPrice: request.agreedPrice || 0,
    inspectionFee: request.inspectionFee || 0,
    materialsIncluded: request.materialsIncluded === undefined || request.materialsIncluded === null
      ? ''
      : String(request.materialsIncluded),
    agreedDate,
    terms,
    status: 'pending_customer'
  });

  const requestLabel = request.orderNumber || request._id.toString();
  notify(
    request.customerId,
    'AGREEMENT_CREATED',
    'اتفاق جديد بانتظار توقيعك',
    `أُنشئ اتفاق إلكتروني للطلب ${requestLabel} — يرجى مراجعته وتوقيعه`,
    request._id
  );
  notify(
    request.providerId,
    'AGREEMENT_CREATED',
    'اتفاق جديد بانتظار توقيعك',
    `أُنشئ اتفاق إلكتروني للطلب ${requestLabel} — يرجى مراجعته وتوقيعه`,
    request._id
  );

  return agreement;
};

// اتفاقيات المستخدم (عميل أو فني) — الأحدث أولًا
const getMyAgreements = async (userId) => {
  return Agreement.find({ $or: [{ customerId: userId }, { providerId: userId }] })
    .populate('requestId', 'orderNumber status')
    .sort({ createdAt: -1 })
    .lean();
};

// عرض اتفاق واحد — لأطرافه فقط
const getAgreement = async (agreementId, userId) => {
  if (!validId(agreementId)) throw bad('معرف الاتفاق غير صحيح');
  const agreement = await Agreement.findById(agreementId).populate('requestId', 'orderNumber status');
  if (!agreement) throw notFound();
  assertParty(agreement, userId, 'ليس لديك صلاحية لعرض هذا الاتفاق');
  return agreement;
};

// توقيع الاتفاق بالاسم + صورة توقيع اختيارية (data URI PNG)
const signAgreement = async (agreementId, userId, data = {}) => {
  if (!validId(agreementId)) throw bad('معرف الاتفاق غير صحيح');

  const role = data.role;
  if (role !== 'customer' && role !== 'provider') {
    throw bad('نوع التوقيع غير صحيح (customer أو provider)');
  }

  const agreement = await Agreement.findById(agreementId);
  if (!agreement) throw notFound();

  const isCustomer = agreement.customerId && agreement.customerId.toString() === String(userId);
  const isProvider = agreement.providerId && agreement.providerId.toString() === String(userId);
  if (!isCustomer && !isProvider) throw forbidden('ليس لديك صلاحية لتوقيع هذا الاتفاق');
  if (role === 'customer' && !isCustomer) throw forbidden('فقط العميل صاحب الاتفاق يمكنه التوقيع كعميل');
  if (role === 'provider' && !isProvider) throw forbidden('فقط مقدم الخدمة صاحب الاتفاق يمكنه التوقيع كفني');

  if (agreement.status === 'cancelled') throw conflict('تم إلغاء هذا الاتفاق');
  if (agreement[`${role}SignedAt`]) throw conflict('تم توقيع هذا الاتفاق من قبلك مسبقًا');

  const signatureName = String(data.signatureName || '').trim();
  if (signatureName.length < 2) throw bad('الاسم مطلوب (حرفان على الأقل)');
  if (signatureName.length > 100) throw bad('الاسم لا يمكن أن يتجاوز 100 حرف');

  let signatureImage = '';
  if (data.signatureImage !== undefined && data.signatureImage !== null && data.signatureImage !== '') {
    if (typeof data.signatureImage !== 'string' || !data.signatureImage.startsWith('data:image/')) {
      throw bad('صورة التوقيع غير صحيحة');
    }
    if (data.signatureImage.length > MAX_SIGNATURE_IMAGE_LENGTH) {
      throw bad('حجم صورة التوقيع كبير جدًا — الحد الأقصى 2 ميجابايت');
    }
    signatureImage = data.signatureImage;
  }

  agreement[`${role}Name`] = signatureName;
  agreement[`${role}Signature`] = signatureImage;
  agreement[`${role}SignedAt`] = new Date();

  const otherRole = role === 'customer' ? 'provider' : 'customer';
  const fullySigned = !!(agreement.customerSignedAt && agreement.providerSignedAt);
  if (fullySigned) agreement.status = 'signed';

  await agreement.save();

  const requestLabel = agreement.requestId ? agreement.requestId.toString() : '';
  if (fullySigned) {
    notify(
      agreement[`${otherRole}Id`],
      'AGREEMENT_FULLY_SIGNED',
      'تم توقيع الاتفاق من الطرفين',
      `اكتمل توقيع الاتفاق للطلب ${requestLabel} — أصبح الاتفاق نافذًا`,
      agreement.requestId
    );
  } else {
    notify(
      agreement[`${otherRole}Id`],
      'AGREEMENT_SIGNED',
      'تم توقيع الاتفاق',
      `وقّع ${signatureName} الاتفاق للطلب ${requestLabel} — بانتظار توقيعك`,
      agreement.requestId
    );
  }

  return agreement;
};

// إلغاء الاتفاق — لأي من الطرفين
const cancelAgreement = async (agreementId, userId) => {
  if (!validId(agreementId)) throw bad('معرف الاتفاق غير صحيح');
  const agreement = await Agreement.findById(agreementId);
  if (!agreement) throw notFound();

  const { isCustomer } = assertParty(agreement, userId, 'ليس لديك صلاحية لإلغاء هذا الاتفاق');
  agreement.status = 'cancelled';
  await agreement.save();

  const otherRole = isCustomer ? 'provider' : 'customer';
  notify(
    agreement[`${otherRole}Id`],
    'AGREEMENT_CANCELLED',
    'تم إلغاء الاتفاق',
    `ألغى أحد الطرفين الاتفاق${agreement.requestId ? ` للطلب ${agreement.requestId}` : ''}`,
    agreement.requestId
  );

  return agreement;
};

module.exports = {
  createAgreement,
  getMyAgreements,
  getAgreement,
  signAgreement,
  cancelAgreement,
  DEFAULT_TERMS
};
