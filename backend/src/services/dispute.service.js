const Dispute = require('../models/Dispute');
const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { clampLimit, clampPage, allowOne } = require('../utils/security');

// تجميد أي حركة مالية على الطلب لو فيه نزاع مفتوح — القرار بيد الإدارة بعد الحسم
const assertNoOpenDispute = async (requestId) => {
  const open = await Dispute.findOne({ requestId, status: 'open' }).lean();
  if (open) {
    throw new Error('يوجد نزاع مفتوح على هذا الطلب — لا يمكن تحويل أي مبالغ قبل حسم النزاع من الإدارة');
  }
};

// فتح نزاع على طلب — متاح للطرفين المشاركين في الطلب فقط
const openDispute = async (requestId, userId, reason, details) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');

  const isCustomer = request.customerId.toString() === userId;
  const isProvider = request.providerId.toString() === userId;
  if (!isCustomer && !isProvider) throw new Error('ليس لديك صلاحية لفتح نزاع على هذا الطلب');

  const allowedReasons = ['price', 'work_quality', 'no_show', 'behavior', 'payment', 'other'];
  if (!allowedReasons.includes(reason)) throw new Error('سبب النزاع غير صحيح');

  const d = String(details || '').trim();
  if (d.length < 10) throw new Error('اكتب تفاصيل أكثر (10 أحرف على الأقل)');

  const existing = await Dispute.findOne({ requestId });
  if (existing) throw new Error('تم فتح نزاع على هذا الطلب بالفعل');

  const dispute = await Dispute.create({
    requestId,
    openedBy: userId,
    openedByRole: isCustomer ? 'customer' : 'provider',
    reason,
    details: d.slice(0, 1000)
  });

  // إشعار الطرف الآخر
  const otherParty = isCustomer ? request.providerId : request.customerId;
  await Notification.create({
    userId: otherParty,
    type: 'DISPUTE_OPENED',
    title: 'تم فتح نزاع على طلبك',
    message: `فتح ${isCustomer ? 'العميل' : 'الفني'} نزاعًا على طلب ${request.orderNumber || ''} — ${reason}`,
    relatedRequestId: request._id
  });

  // إشعار كل الأدمن
  const admins = await User.find({ role: 'admin' }).select('_id').lean();
  for (const a of admins) {
    await Notification.create({
      userId: a._id,
      type: 'DISPUTE_OPENED',
      title: '⚠️ نزاع جديد مفتوح',
      message: `نزاع على الطلب ${request.orderNumber || request._id} — السبب: ${reason}`,
      relatedRequestId: request._id
    });
  }

  // أي نزاع مفتوح يوقف شارة «توب بروفايدر» فورًا (ترجع تلقائيًا بعد الحسم)
  if (request.providerId) {
    await require('./top.service').refreshTopBadge(request.providerId).catch(() => {});
  }

  return dispute;
};

const getDispute = async (requestId, userId, userRole) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');

  const isCustomer = request.customerId.toString() === userId;
  const isProvider = request.providerId.toString() === userId;
  if (!isCustomer && !isProvider && userRole !== 'admin') {
    throw new Error('ليس لديك صلاحية لعرض النزاع');
  }
  const dispute = await Dispute.findOne({ requestId })
    .populate('openedBy', 'name role')
    .populate('resolvedBy', 'name');
  return dispute;
};

const listDisputesAdmin = async (query = {}) => {
  const { status = 'open', page = 1, limit = 20 } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};
  if (allowOne(status, ['open', 'resolved_customer', 'resolved_provider', 'rejected'])) {
    filter.status = status;
  }
  const skip = (safePage - 1) * safeLimit;
  const [disputes, total] = await Promise.all([
    Dispute.find(filter)
      .populate('requestId', 'orderNumber status agreedPrice customerId providerId description')
      .populate('openedBy', 'name phone role')
      .populate('resolvedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Dispute.countDocuments(filter)
  ]);
  return {
    disputes,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit) || 1
    }
  };
};

const resolveDispute = async (disputeId, adminId, outcome, note) => {
  const allowed = ['resolved_customer', 'resolved_provider', 'rejected'];
  if (!allowed.includes(outcome)) throw new Error('نتيجة الحل غير صحيحة');

  const dispute = await Dispute.findById(disputeId);
  if (!dispute) throw new Error('النزاع غير موجود');
  if (dispute.status !== 'open') throw new Error('تم غلق هذا النزاع بالفعل');

  dispute.status = outcome;
  dispute.resolutionNote = String(note || '').slice(0, 1000);
  dispute.resolvedBy = adminId;
  dispute.resolvedAt = new Date();
  await dispute.save();

  // إشعار الطرفين بنتيجة النزاع
  const request = await ServiceRequest.findById(dispute.requestId);
  if (request) {
    const msg = `تم حل النزاع على الطلب ${request.orderNumber || request._id}. ${dispute.resolutionNote}`;
    await Notification.create({
      userId: request.customerId, type: 'DISPUTE_RESOLVED', title: 'تم حل النزاع',
      message: msg, relatedRequestId: request._id
    });
    await Notification.create({
      userId: request.providerId, type: 'DISPUTE_RESOLVED', title: 'تم حل النزاع',
      message: msg, relatedRequestId: request._id
    });
    await require('./top.service').refreshTopBadge(request.providerId);
  }

  return dispute;
};

module.exports = { assertNoOpenDispute, openDispute, getDispute, listDisputesAdmin, resolveDispute };
