const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const Service = require('../models/Service');
const ProviderProfile = require('../models/ProviderProfile');
const Notification = require('../models/Notification');
const Review = require('../models/Review');
const { getFileUrl } = require('../middleware/upload.middleware');
const { clampLimit, clampPage, allowOne } = require('../utils/security');

// --- التأكيد المزدوج: مهلة التأكيد التلقائي (حماية للفني من العميل الصامت) ---
const ARRIVAL_AUTO_MINUTES = 30;
const START_AUTO_MINUTES = 30;

// تأكيد تلقائي كسول: يطبق عند قراءة/تحديث الطلب بدل cron — لو المهلة عدت يعتبر مؤكدًا تلقائيًا
const applyAutoConfirms = async (request) => {
  const now = new Date();
  let changed = false;
// طلبات قديمة وُلدت قبل نظام التأكيد (arrivalStatus=none لكنها تخطت الوصول): تُعتبر مؤكدة تلقائيًا — وإلا علقت للأبد
  if (request.arrivalStatus === 'none' && ['ARRIVED', 'STARTED', 'COMPLETED', 'RATED'].includes(request.status)) {
    request.arrivalStatus = 'auto';
    request.arrivalConfirmedAt = now;
    changed = true;
  }
  if (request.startStatus === 'none' && ['STARTED', 'COMPLETED', 'RATED'].includes(request.status)) {
    request.startStatus = 'auto';
    request.startConfirmedAt = now;
    changed = true;
  }
  if (request.status === 'ARRIVED' && request.arrivalStatus === 'pending' && request.arrivalMarkedAt &&
      (now - new Date(request.arrivalMarkedAt)) > ARRIVAL_AUTO_MINUTES * 60 * 1000) {
    request.arrivalStatus = 'auto';
    request.arrivalConfirmedAt = now;
    changed = true;
    await Notification.create({
      userId: request.providerId,
      type: 'ARRIVAL_AUTO_CONFIRMED',
      title: 'تم تأكيد الوصول تلقائيًا ✓',
      message: `العميل لم يؤكد خلال ${ARRIVAL_AUTO_MINUTES} دقيقة فاعتُبر وصولك مؤكدًا — كمل شغلك.`,
      relatedRequestId: request._id
    });
  }
  if (request.status === 'ARRIVED' && request.startStatus === 'pending' && request.startRequestedAt &&
      (now - new Date(request.startRequestedAt)) > START_AUTO_MINUTES * 60 * 1000) {
    request.startStatus = 'auto';
    request.startConfirmedAt = now;
    request.status = 'STARTED';
    request.statusHistory.push({ status: 'STARTED', changedBy: request.customerId, changedAt: now });
    changed = true;
    await Notification.create({
      userId: request.providerId,
      type: 'START_AUTO_CONFIRMED',
      title: 'بدأ الشغل رسميًا (تأكيد تلقائي) ✓',
      message: `العميل لم يؤكد بدء الشغل خلال ${START_AUTO_MINUTES} دقيقة فبدأت المرحلة تلقائيًا — كمل ووثق بصور الإثبات.`,
      relatedRequestId: request._id
    });
  }
  if (changed) await request.save();
  return request;
};

const arrivalConfirmed = (request) => ['confirmed', 'auto'].includes(request.arrivalStatus);

const createRequest = async (customerId, requestData) => {
  const { providerId, serviceId, description, images, address, preferredTime, couponCode } = requestData;
  // الكشف عن بُعد هو المسار الافتراضي — الزيارة الميدانية تتم فقط بطلب صريح من العميل بعد القبول
  const inspectionType = requestData.inspectionType === 'onsite' ? 'onsite' : 'remote';
  
  // Verify provider exists and is a provider
  const provider = await User.findById(providerId);
  if (!provider) {
    throw new Error('مقدم الخدمة غير موجود');
  }
  if (provider.role !== 'provider') {
    throw new Error('المستخدم المحدد ليس مقدم خدمة');
  }
  
  // Verify service exists and is active
  const service = await Service.findById(serviceId);
  if (!service) {
    throw new Error('الخدمة غير موجودة');
  }
  if (!service.isActive) {
    throw new Error('الخدمة غير مفعلة');
  }
  
  // Verify provider profile exists
  const providerProfile = await ProviderProfile.findOne({ userId: providerId });
  if (!providerProfile) {
    throw new Error('ملف مقدم الخدمة غير موجود');
  }
  
  // Verify provider offers this service
  const offersService = providerProfile.serviceIds.some(id => id.toString() === serviceId);
  if (!offersService) {
    throw new Error('مقدم الخدمة لا يقدم هذه الخدمة');
  }
  
  // Verify provider is approved
  if (providerProfile.verificationStatus !== 'approved') {
    throw new Error('مقدم الخدمة غير معتمد بعد');
  }
  
  // الأولوية المستعجلة للمشتركين (نشط + منتظر بايصال مرفوع) — تُمنح تلقائيًا (لا رسم لكل طلب)
  const { hasUrgentAccess, isActiveSubscriber } = require('./subscription.service');
  const subscriber = await hasUrgentAccess(customerId);
  const activeSubscriber = await isActiveSubscriber(customerId);

  // الكوبون: يُتحقق منه على السيرفر قبل احتساب رسوم الكشف
  const { validateCoupon, calcDiscount, incrementUsage } = require('./coupon.service');
  const baseInspectionFee = providerProfile.inspectionFee;
  let appliedCoupon = null;
  let couponDiscount = 0;
  let couponType = 'none';
  let couponTarget = 'none';
  let couponCodeClean = '';
  if (couponCode && String(couponCode).trim()) {
    appliedCoupon = await validateCoupon(couponCode, activeSubscriber); // يرمي خطأ عربي لو مش صالح
    couponDiscount = calcDiscount(appliedCoupon, baseInspectionFee);
    couponType = appliedCoupon.type;
    couponTarget = appliedCoupon.appliesTo === 'job' ? 'job' : 'inspectionFee';
    couponCodeClean = appliedCoupon.code;
  }
  const inspectionFee = Math.max(0, baseInspectionFee - couponDiscount);

  // رقم الطلب الرسمي: MNZ-YYYY-NNNN
  const { nextOrderNumber } = require('../utils/counter');
  const orderNumber = await nextOrderNumber();

  // Convert uploaded image filenames to URLs
  const imageUrls = (images || []).map(img => getFileUrl(img));

  // Create the request (الدفع محفظة فقط — الأولوية المستعجلة للمشتركين مجانًا ضمن اشتراكهم)
  const request = await ServiceRequest.create({
    customerId,
    providerId,
    serviceId,
    description,
    images: imageUrls,
    address,
    preferredTime,
    inspectionFee,
    inspectionType,
    priority: !!activeSubscriber,
    orderNumber,
    couponCode: couponCodeClean,
    couponType,
    couponDiscount,
    couponTarget,
    paymentMethod: 'wallet',
    isUrgent: subscriber,
    urgentFee: 0,
    priceStatus: 'none',
    paymentStatus: 'unpaid',
    status: 'PENDING',
    statusHistory: [{
      status: 'PENDING',
      changedBy: customerId,
      changedAt: new Date()
    }]
  });

  // احتساب استخدام الكوبون بعد نجاح إنشاء الطلب فقط (استخدام = طلب مكتمل الإنشاء)
  if (appliedCoupon) {
    try { await incrementUsage(appliedCoupon.code); } catch (e) { console.error('Coupon increment error:', e.message); }
  }

  // Create notification for provider (طلب المشترك يظهر بشارة أولوية + تنبيه للكشف عن بُعد)
  const remoteNotice = inspectionType === 'remote' ? 'كشف عن بُعد — ابدأ ميتنج فيديو. ' : '';
  const requestNotice = request.isUrgent
    ? `طلب بأولوية (عميل مشترك) من ${description.substring(0, 50)}... — رد بسرعة.`
    : `لديك طلب خدمة جديد من ${description.substring(0, 50)}...`;
  await Notification.create({
    userId: providerId,
    type: 'NEW_REQUEST',
    title: request.isUrgent ? 'طلب مشترك جديد ⚡' : 'طلب خدمة جديد',
    message: `${remoteNotice}${requestNotice}`,
    relatedRequestId: request._id
  });
  
  return request;
};

const getUserRequests = async (userId, userRole, query = {}) => {
  const { status, page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const filter = {};

  if (userRole === 'customer') {
    filter.customerId = userId;
  } else if (userRole === 'provider') {
    filter.providerId = userId;
  } else if (userRole === 'admin') {
    // Admin can filter by customerId or providerId if provided in query
    if (query.customerId) filter.customerId = query.customerId;
    if (query.providerId) filter.providerId = query.providerId;
  }

  const safeStatus = allowOne(status, ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED', 'RATED', 'REJECTED', 'CANCELLED']);
  if (safeStatus) {
    filter.status = safeStatus;
  }

  const skip = (safePage - 1) * safeLimit;
  
  const populateFields = userRole === 'admin' 
    ? [
        { path: 'customerId', select: 'name phone email' },
        { path: 'providerId', select: 'name phone email' },
        { path: 'serviceId', select: 'name icon' }
      ]
    : [
        { path: 'providerId', select: 'name phone' },
        { path: 'serviceId', select: 'name icon' }
      ];
  
  const [requests, total] = await Promise.all([
    ServiceRequest.find(filter)
      .populate(populateFields)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    ServiceRequest.countDocuments(filter)
  ]);
  
  return {
    requests,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const getRequestById = async (requestId, userId, userRole) => {
  const request = await ServiceRequest.findById(requestId)
    .populate('customerId', 'name phone email')
    .populate('providerId', 'name phone email')
    .populate('serviceId', 'name nameEn description descriptionEn icon isActive');
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Check ownership
  const isCustomer = request.customerId._id.toString() === userId;
  const isProvider = request.providerId._id.toString() === userId;
  const isAdmin = userRole === 'admin';
  
  if (!isCustomer && !isProvider && !isAdmin) {
    throw new Error('ليس لديك صلاحية لعرض هذا الطلب');
  }

  // التأكيد التلقائي الكسول: لو مهلة تأكيد العميل عدت تتطبق عند القراءة
  await applyAutoConfirms(request);

  return request;
};

// رقم تواصل العميل — للفني صاحب الطلب فقط (يُستخدم لزر "اتصل الآن")
const getCustomerContactForProvider = async (requestId, providerId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  if (request.providerId.toString() !== providerId) {
    throw new Error('ليس لديك صلاحية لعرض بيانات تواصل العميل');
  }

  const customer = await User.findById(request.customerId).select('phone name').lean();
  if (!customer) {
    throw new Error('العميل غير موجود');
  }

  // تدقيق fire-and-forget — لا يكسر العملية لو خدمة التدقيق غير متوفرة
  try {
    const auditService = require('./audit.service');
    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: providerId,
        action: 'CUSTOMER_CONTACT_VIEWED',
        targetType: 'ServiceRequest',
        targetId: request._id.toString(),
        details: `عرض فني الطلب رقم تواصل العميل ${request.customerId.toString()}`
      });
    }
  } catch (e) {
    // التدقيق لا يجب أن يفشل العملية الأصلية
  }

  return { phone: customer.phone, name: customer.name };
};

const acceptRequest = async (requestId, providerId) => {
  const request = await ServiceRequest.findById(requestId);
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Verify provider owns this request
  if (request.providerId.toString() !== providerId) {
    throw new Error('ليس لديك صلاحية لقبول هذا الطلب');
  }
  
  // Verify current status is PENDING
  if (request.status !== 'PENDING') {
    throw new Error('لا يمكن قبول طلب ليس في حالة انتظار');
  }

  // ضد الهروب: لا قبول قبل حجز الكشف عند المنصة (إجباري محفظة للكل)
  if (request.inspectionPaymentStatus !== 'held') {
    throw new Error('لا يمكن القبول قبل دفع العميل رسوم الكشف لمنصة مُنجَز');
  }

  // الحضور اليومي إجباري: سجل سيلفي النهاردة قبل استلام شغل جديد
  const Attendance = require('../models/Attendance');
  const today = new Date().toISOString().slice(0, 10);
  const present = await Attendance.findOne({ providerId, day: today }).lean();
  if (!present) {
    throw new Error('سجل حضورك بسيلفي النهاردة أولًا من لوحتك قبل قبول الطلبات');
  }
  
  // Update status to ACCEPTED
  request.status = 'ACCEPTED';
  request.statusHistory.push({
    status: 'ACCEPTED',
    changedBy: providerId,
    changedAt: new Date()
  });
  
  await request.save();
  await require('./top.service').recordResponse(providerId, request);

  // Create notification for customer
  await Notification.create({
    userId: request.customerId,
    type: 'REQUEST_ACCEPTED',
    title: 'تم قبول طلبك',
    message: 'قام مقدم الخدمة بقبول طلبك',
    relatedRequestId: request._id
  });
  
  return request;
};

const rejectRequest = async (requestId, providerId, rejectionReason) => {
  const request = await ServiceRequest.findById(requestId);
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Verify provider owns this request
  if (request.providerId.toString() !== providerId) {
    throw new Error('ليس لديك صلاحية لرفض هذا الطلب');
  }
  
  // Verify current status is PENDING
  if (request.status !== 'PENDING') {
    throw new Error('لا يمكن رفض طلب ليس في حالة انتظار');
  }
  
  // Update status to REJECTED
  request.status = 'REJECTED';
  request.rejectionReason = rejectionReason;
  request.statusHistory.push({
    status: 'REJECTED',
    changedBy: providerId,
    changedAt: new Date()
  });
  
  await request.save();
  await require('./top.service').recordResponse(providerId, request);
  
  // Create notification for customer
  await Notification.create({
    userId: request.customerId,
    type: 'REQUEST_REJECTED',
    title: 'تم رفض طلبك',
    message: `اعتذر مقدم الخدمة عن قبول الطلب. السبب: ${rejectionReason}`,
    relatedRequestId: request._id
  });
  
  return request;
};

const updateRequestStatus = async (requestId, providerId, newStatus) => {
  // بعد التأكيد المزدوج: المسار المرحلي الوحيد هنا ACCEPTED -> ON_THE_WAY
  // الوصول وبدء الشغل لهما endpoints مخصصة (arrive / start-request) بتأكيد العميل
  const validTransitions = {
    'ACCEPTED': 'ON_THE_WAY'
  };

  const request = await ServiceRequest.findById(requestId);

  if (!request) {
    throw new Error('الطلب غير موجود');
  }

  // Verify provider owns this request
  if (request.providerId.toString() !== providerId) {
    throw new Error('ليس لديك صلاحية لتحديث حالة هذا الطلب');
  }

  // Verify current status allows this transition
  const expectedNextStatus = validTransitions[request.status];
  if (!expectedNextStatus) {
    throw new Error('استخدم زر الوصول/البدء المخصص — تحديث الحالة المباشر للطريق فقط');
  }

  if (newStatus !== expectedNextStatus) {
    throw new Error(`لا يمكن الانتقال من ${request.status} إلى ${newStatus}. الانتقال المسموح: ${expectedNextStatus}`);
  }
  
  // Update status
  request.status = newStatus;
  request.statusHistory.push({
    status: newStatus,
    changedBy: providerId,
    changedAt: new Date()
  });
  
  // If status becomes COMPLETED, set completedAt
  if (newStatus === 'COMPLETED') {
    request.completedAt = new Date();
  }

  await request.save();
  
  // Create notification for customer
  const statusMessages = {
    'ON_THE_WAY': 'مقدم الخدمة في الطريق',
    'ARRIVED': 'وصل مقدم الخدمة',
    'STARTED': 'بدأت الخدمة',
    'COMPLETED': 'اكتملت الخدمة'
  };
  
  await Notification.create({
    userId: request.customerId,
    type: 'REQUEST_STATUS_UPDATED',
    title: 'تحديث حالة الطلب',
    message: statusMessages[newStatus] || `تم تحديث حالة الطلب إلى ${newStatus}`,
    relatedRequestId: request._id
  });
  
  return request;
};

// الفني يشارك موقعه اللحظي أثناء الطريق (برضاه — يظهر للعميل فقط في مرحلة ON_THE_WAY)
const updateLocation = async (requestId, providerId, lat, lng) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لتحديث هذا الطلب');
  if (request.status !== 'ON_THE_WAY') throw new Error('مشاركة الموقع متاحة أثناء الطريق للعميل فقط');
  const la = Number(lat), ln = Number(lng);
  if (!Number.isFinite(la) || la < -90 || la > 90) throw new Error('خط العرض غير صحيح');
  if (!Number.isFinite(ln) || ln < -180 || ln > 180) throw new Error('خط الطول غير صحيح');
  request.providerLocation = { lat: la, lng: ln, updatedAt: new Date() };
  await request.save();
  return request;
};

// الفني يعلن وصوله للموقع: ON_THE_WAY -> ARRIVED + طلب تأكيد الوصول من العميل
const markArrived = async (requestId, providerId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لتحديث هذا الطلب');
  if (request.status !== 'ON_THE_WAY') throw new Error('إعلان الوصول يتم بعد التحرك للعميل فقط');
  request.status = 'ARRIVED';
  request.arrivalStatus = 'pending';
  request.arrivalMarkedAt = new Date();
  request.statusHistory.push({ status: 'ARRIVED', changedBy: providerId, changedAt: new Date() });
  await request.save();
  await Notification.create({
    userId: request.customerId,
    type: 'PROVIDER_ARRIVED',
    title: 'الفني وصل الموقع 📍',
    message: 'الفني أعلن وصوله — أكد وصوله من صفحة التتبع عشان يبدأ الفحص والتسعير.',
    relatedRequestId: request._id
  });
  return request;
};

// العميل يؤكد وصول الفني فعلًا (التأكيد الأول)
const confirmArrival = async (requestId, customerId) => {
  let request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية لتأكيد هذا الطلب');
  request = await applyAutoConfirms(request);
  if (request.status !== 'ARRIVED') throw new Error('تأكيد الوصول متاح بعد إعلان الفني وصوله فقط');
  if (request.arrivalStatus !== 'pending') throw new Error('تم تأكيد الوصول مسبقًا');
  request.arrivalStatus = 'confirmed';
  request.arrivalConfirmedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId,
    type: 'ARRIVAL_CONFIRMED',
    title: 'العميل أكد وصولك ✓',
    message: 'أكد العميل أنك في الموقع فعلًا — اعرض السعر بعد المعاينة.',
    relatedRequestId: request._id
  });
  return request;
};

// العميل يحوّل الكشف عن بُعد إلى زيارة ميدانية — بإجراء صريح منه فقط (مش قادر يشرح المشكلة على الكاميرا)
const escalateToOnsite = async (requestId, customerId, reason) => {
  const request = await ServiceRequest.findById(requestId).populate('customerId', 'name');
  if (!request) {
    const error = new Error('الطلب غير موجود');
    error.status = 404;
    throw error;
  }

  // الملكية: صاحب الطلب فقط يقدر يحوّل
  const ownerId = request.customerId && request.customerId._id
    ? request.customerId._id.toString()
    : String(request.customerId);
  if (ownerId !== String(customerId)) {
    const error = new Error('ليس لديك صلاحية لتحويل هذا الطلب إلى كشف ميداني');
    error.status = 403;
    throw error;
  }

  // التحويل من الكشف عن بُعد فقط، وفي المراحل اللي قبل عرض السعر/بدء الشغل
  if (request.inspectionType !== 'remote' || !['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(request.status)) {
    const error = new Error('التحويل إلى كشف ميداني متاح فقط للكشف عن بُعد في حالات القبول أو الطريق أو الوصول');
    error.status = 422;
    throw error;
  }

  const now = new Date();
  request.inspectionType = 'onsite';
  request.statusHistory.push({ status: 'ESCALATED_TO_ONSITE', changedBy: customerId, changedAt: now });
  request.escalatedAt = now;
  request.escalationReason = String(reason || '').trim().slice(0, 500);
  await request.save();

  // إشعار الفني: لازم يحضر للموقع بدل الميتنج
  const customerName = (request.customerId && request.customerId.name) ? request.customerId.name : 'العميل';
  await Notification.create({
    userId: request.providerId,
    type: 'INSPECTION_ESCALATED',
    title: 'طلب تحويل لكشف ميداني 🏠',
    message: `${customerName} طلب التحويل إلى كشف ميداني${request.escalationReason ? ` — السبب: ${request.escalationReason}` : ''} — العميل مش قادر يشرح المشكلة عن بُعد.`,
    relatedRequestId: request._id
  });

  // تدقيق fire-and-forget — لا يكسر التحويل لو خدمة التدقيق غير متوفرة
  try {
    const auditService = require('./audit.service');
    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: customerId,
        actorName: customerName,
        action: 'INSPECTION_ESCALATED',
        targetType: 'ServiceRequest',
        targetId: request._id.toString(),
        details: request.escalationReason || ''
      });
    }
  } catch (e) {
    // التدقيق لا يجب أن يفشل العملية الأصلية
  }

  return request;
};

// الفني يسجّل نتيجة الكشف (المشكلة + المطلوب إصلاحه) — بوابة قبل قرار العميل بالاستمرار
const submitInspection = async (requestId, providerId, inspectionNote) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) {
    const error = new Error('الطلب غير موجود');
    error.status = 404;
    throw error;
  }
  if (request.providerId.toString() !== String(providerId)) {
    const error = new Error('ليس لديك صلاحية لتسجيل نتيجة الكشف لهذا الطلب');
    error.status = 403;
    throw error;
  }
  if (!['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'].includes(request.status)) {
    const error = new Error('تسجيل نتيجة الكشف متاح بعد قبول الطلب وقبل إتمامه فقط');
    error.status = 422;
    throw error;
  }

  const note = String(inspectionNote || '').trim().slice(0, 2000);
  request.inspectionNote = note;
  request.inspectionDoneAt = new Date();
  request.customerContinue = 'none';
  await request.save();

  await Notification.create({
    userId: request.customerId,
    type: 'INSPECTION_DONE',
    title: 'الفني خلص الكشف 🔍',
    message: `نتيجة الكشف: ${note.substring(0, 200)}${note.length > 200 ? '...' : ''} — راجع النتيجة وقرر عايز تكمل معاه ولا لا. الطلب ${request.orderNumber || request._id}.`,
    relatedRequestId: request._id
  });

  // تدقيق fire-and-forget — لا يكسر تسجيل الكشف لو خدمة التدقيق غير متوفرة
  try {
    const auditService = require('./audit.service');
    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: providerId,
        action: 'INSPECTION_SUBMITTED',
        targetType: 'ServiceRequest',
        targetId: request._id.toString(),
        details: note.substring(0, 500)
      });
    }
  } catch (e) {
    // التدقيق لا يجب أن يفشل العملية الأصلية
  }

  return request;
};

// العميل يقرر بعد الكشف: يكمّل مع الفني (yes) ولا لا (no) — القرار بوابة قبل السعر والتنفيذ
const decideContinue = async (requestId, customerId, decision, note) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) {
    const error = new Error('الطلب غير موجود');
    error.status = 404;
    throw error;
  }
  if (request.customerId.toString() !== String(customerId)) {
    const error = new Error('ليس لديك صلاحية لتسجيل قرار الاستمرار لهذا الطلب');
    error.status = 403;
    throw error;
  }
  if (!['yes', 'no'].includes(decision)) {
    const error = new Error('القرار يجب أن يكون yes أو no');
    error.status = 422;
    throw error;
  }
  if (!request.inspectionDoneAt) {
    const error = new Error('لم يتم الكشف بعد');
    error.status = 422;
    throw error;
  }
  if (request.customerContinue !== 'none') {
    const error = new Error('تم اتخاذ القرار بالفعل');
    error.status = 409;
    throw error;
  }

  const cleanNote = String(note || '').trim().slice(0, 500);
  const now = new Date();
  request.customerContinue = decision;
  request.customerContinueAt = now;
  request.customerContinueNote = cleanNote;
  if (decision === 'no') {
    request.status = 'CANCELLED';
    request.statusHistory.push({ status: 'CANCELLED', changedBy: customerId, changedAt: now });
  }
  await request.save();

  if (decision === 'no') {
    await Notification.create({
      userId: request.providerId,
      type: 'CUSTOMER_DECLINED_AFTER_INSPECTION',
      title: 'العميل مش عايز يكمل بعد الكشف',
      message: `العميل قرر عدم الاستمرار بعد الكشف${cleanNote ? ` — السبب: ${cleanNote.substring(0, 200)}` : ''}. الطلب ${request.orderNumber || request._id}.`,
      relatedRequestId: request._id
    });
  } else {
    await Notification.create({
      userId: request.providerId,
      type: 'CUSTOMER_ACCEPTED_AFTER_INSPECTION',
      title: 'العميل وافق على الاستمرار بعد الكشف ✓',
      message: `ابدأ اتفق معاه على السعر والشغل. الطلب ${request.orderNumber || request._id}.`,
      relatedRequestId: request._id
    });
  }

  // تدقيق fire-and-forget — لا يكسر القرار لو خدمة التدقيق غير متوفرة
  try {
    const auditService = require('./audit.service');
    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: customerId,
        action: 'CUSTOMER_CONTINUE_DECIDED',
        targetType: 'ServiceRequest',
        targetId: request._id.toString(),
        details: `${decision}${cleanNote ? ` — ${cleanNote.substring(0, 400)}` : ''}`
      });
    }
  } catch (e) {
    // التدقيق لا يجب أن يفشل العملية الأصلية
  }

  return request;
};

// الفني يطلب بدء الشغل: ARRIVED (بوصول مؤكد + سعر مقبول + مبلغ محجوز) -> طلب تأكيد البدء من العميل
const requestStart = async (requestId, providerId) => {
  let request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لبدء هذا الطلب');
  request = await applyAutoConfirms(request);
  // بوابة نتيجة الكشف: الطلبات اللي اتسجّل فيها كشف لازم العميل يوافق على الاستمرار أولًا
  if (request.inspectionDoneAt && request.customerContinue !== 'yes') {
    const error = new Error('لازم العميل يوافق على الاستمرار بعد الكشف قبل عرض السعر');
    error.status = 422;
    throw error;
  }
  const isRemote = request.inspectionType === 'remote';
  // الكشف عن بُعد: المعاينة حصلت في الميتنج — ما فيش وصول ميداني مطلوب
  if (request.status !== 'ARRIVED' && !(isRemote && request.status === 'ACCEPTED')) {
    throw new Error(isRemote ? 'طلب البدء متاح بعد موافقة العميل على السعر' : 'طلب البدء يتم بعد الوصول فقط');
  }
  if (!isRemote && !arrivalConfirmed(request)) throw new Error('استنى تأكيد العميل لوصولك أولًا (أو مهلة التأكيد التلقائي)');
  if (request.priceStatus !== 'accepted') throw new Error('لا يمكن بدء العمل قبل موافقة العميل على السعر بعد المعاينة');
  if (request.paymentStatus !== 'held') throw new Error('لا يمكن بدء العمل قبل تأكيد حجز المبلغ عند المنصة');
  if (request.startStatus !== 'none') throw new Error('تم طلب بدء الشغل مسبقًا');
  request.startStatus = 'pending';
  request.startRequestedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.customerId,
    type: 'START_REQUESTED',
    title: 'الفني عايز يبدأ الشغل 🔧',
    message: 'الفني جاهز للبدء فعلًا — أكد بدء الشغل من صفحة التتبع.',
    relatedRequestId: request._id
  });
  return request;
};

// العميل يؤكد بدء الشغل فعلًا (التأكيد الثاني) -> STARTED
const confirmStart = async (requestId, customerId) => {
  let request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية لتأكيد هذا الطلب');
  request = await applyAutoConfirms(request);
  const isRemote = request.inspectionType === 'remote';
  if (request.status !== 'ARRIVED' && !(isRemote && request.status === 'ACCEPTED')) {
    throw new Error(isRemote ? 'تأكيد البدء متاح بعد موافقة العميل على السعر' : 'تأكيد البدء متاح في مرحلة الوصول فقط');
  }
  if (request.startStatus !== 'pending') throw new Error('لا يوجد طلب بدء بانتظار تأكيدك');
  request.startStatus = 'confirmed';
  request.startConfirmedAt = new Date();
  request.status = 'STARTED';
  request.statusHistory.push({ status: 'STARTED', changedBy: customerId, changedAt: new Date() });
  await request.save();
  await Notification.create({
    userId: request.providerId,
    type: 'START_CONFIRMED',
    title: 'العميل أكد بدء الشغل ✓',
    message: 'بدأت مرحلة التنفيذ رسميًا — وثق شغلك بصور الإثبات عند الإنهاء.',
    relatedRequestId: request._id
  });
  return request;
};

// الفني يلغي لعذر (مشوار على الفاضي / عطل): مسموح قبل بدء الشغل فقط — حماية للفني
const providerCancel = async (requestId, providerId, reason) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لإلغاء هذا الطلب');
  if (!['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'].includes(request.status)) throw new Error('لا يمكن الإلغاء بعد بدء الشغل — أنهِ الخدمة بصور الإثبات');
  request.status = 'CANCELLED';
  request.rejectionReason = `إلغاء من الفني: ${String(reason || 'عذر طارئ').slice(0, 500)}`;
  request.statusHistory.push({ status: 'CANCELLED', changedBy: providerId, changedAt: new Date() });
  // وصلت للموقع والعميل مش موجود؟ الكشف المحجوز يتحول لك تعويض مشوار فورًا (بدون انتظار الإدارة)
  if (request.inspectionPaymentStatus === 'held' && request.arrivalStatus !== 'none') {
    request.inspectionPaymentStatus = 'released';
    request.inspectionReleasedAt = new Date();
    await Notification.create({
      userId: providerId, type: 'INSPECTION_RELEASED', title: 'استلمت تعويض المشوار',
      message: `تحول لك الكشف ${request.inspectionFee} ج.م كاملًا تعويضًا عن المشوار.`,
      relatedRequestId: request._id
    });
  }
  // مبلغ الشغل المحجوز يرجع للعميل (الشغل لم يبدأ أصلًا)
  if (['held', 'awaiting_confirm'].includes(request.paymentStatus)) {
    request.paymentStatus = 'refunded';
    await Notification.create({
      userId: request.customerId, type: 'PAYMENT_REFUNDED', title: 'تم استرداد المبلغ',
      message: 'الفني ألغى قبل بدء الشغل — رجع لك المبلغ المحجوز.',
      relatedRequestId: request._id
    });
  }
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'REQUEST_CANCELLED', title: 'الفني ألغى الطلب',
    message: `ألغى الفني الطلب. السبب: ${request.rejectionReason}. اختر فنيًا آخر بضغطة — بياناتك محفوظة.`,
    relatedRequestId: request._id
  });
  return request;
};

const cancelRequest = async (requestId, customerId, reason) => {
  // Define allowed cancellation states (قبل بدء العمل — يشمل ARRIVED لإلغاء ما بعد المعاينة)
  const allowedCancellationStates = ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED'];
  
  const request = await ServiceRequest.findById(requestId);
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Verify customer owns this request
  if (request.customerId.toString() !== customerId) {
    throw new Error('ليس لديك صلاحية لإلغاء هذا الطلب');
  }
  
  // Verify current status allows cancellation
  if (!allowedCancellationStates.includes(request.status)) {
    throw new Error('لا يمكن إلغاء طلب في وضعه الحالي');
  }
  
  // نحفظ حالة الحركة قبل الكتابة عليها (المعيار: الفني اتحرك ولا لسه)
  const wasMoved = ['ON_THE_WAY', 'ARRIVED'].includes(request.status);

  // Update status to CANCELLED
  request.status = 'CANCELLED';
  request.statusHistory.push({
    status: 'CANCELLED',
    changedBy: customerId,
    changedAt: new Date()
  });

  // سياسة الإلغاء حسب حركة الفني (مش التأكيد):
  // لسه متحركش (PENDING/ACCEPTED) = إلغاء مجاني ورد كل المحجوز — مع إشعار للفني.
  // اتحرك فعلًا (ON_THE_WAY/ARRIVED) = الكشف يُفرج للفني كاملًا (مسار released) + 10ج للمنصة من مبلغ الشغل المحجوز (لو موجود).
  const moved = wasMoved;
  const subscriberCancel = await require('./subscription.service').isActiveSubscriber(customerId);
  if (!moved) {
    // مبكر مجاني: رد كل المحجوز كاملًا (كشف + مستعجل + مبلغ شغل)
    if (['held', 'awaiting_confirm'].includes(request.inspectionPaymentStatus)) {
      request.inspectionPaymentStatus = 'refunded';
    }
    if (['held', 'awaiting_confirm'].includes(request.paymentStatus)) {
      request.paymentStatus = 'refunded';
    }
    request.cancelFee = 0;
    request.refundAmount = Number(request.agreedPrice) || 0; // رد كامل
    request.providerCompensation = 0;
  } else {
    // اتحرك: الكشف يُفرج للفني كاملًا (نفس مسار releaseInspectionPayment) — والـ 10ج للمنصة من مبلغ الشغل المحجوز (لو موجود)
    if (['held', 'awaiting_confirm'].includes(request.paymentStatus)) {
      request.paymentStatus = 'refunded';
      request.cancelFee = subscriberCancel ? 0 : LATE_CANCEL_FEE;
      // رسوم الإلغاء تُخصم فعليًا من المبلغ المحجوز — الباقي فقط هو اللي يرجع للعميل
      request.refundAmount = Math.max(0, (Number(request.agreedPrice) || 0) - request.cancelFee);
    } else {
      request.cancelFee = 0; // مفيش مبلغ شغل محجوز يُخصم منه — الرسم ساقط
      request.refundAmount = 0;
    }
    if (request.inspectionPaymentStatus === 'held') {
      // حالة 'released' تحوّل رسوم الكشف كاملة للفني — سجّل المبلغ المُحوّل فعليًا
      request.providerCompensation = request.inspectionFee;
      request.inspectionPaymentStatus = 'released';
      request.inspectionReleasedAt = new Date();
    } else {
      request.providerCompensation = 0;
    }
  }
  
  // Optionally store cancellation reason in rejectionReason field or we could add a separate field
  // Since we don't have a cancellationReason field, we'll use rejectionReason for this
  if (reason) {
    request.rejectionReason = `إلغاء من العميل: ${reason}`;
  }
  
  await request.save();

  // إشعار العميل بكشف الحساب (مجاني أو بالرسم)
  await Notification.create({
    userId: request.customerId,
    type: 'REQUEST_CANCELLED',
    title: 'تم إلغاء الطلب',
    message: request.cancelFee > 0 || request.providerCompensation > 0
      ? `الفني كان اتحرك فعلًا — استلم رسوم الكشف كاملة (${request.providerCompensation} ج.م) تعويض مشوار، وخُصم رسم الإلغاء ${request.cancelFee} ج.م للمنصة، وسيُرد لك ${request.refundAmount} ج.م من مبلغ الشغل.`
      : 'إلغاء مجاني (الفني لسه متحركش) — كل المبالغ المحجوزة راجعة لك كاملة.',
    relatedRequestId: request._id
  });

  // Create notification for provider
  await Notification.create({
    userId: request.providerId,
    type: 'REQUEST_CANCELLED',
    title: 'تم إلغاء طلبك',
    message: (reason ? `ألغى العميل الطلب. السبب: ${reason}` : 'ألغى العميل الطلب.')
      + (request.providerCompensation > 0 ? ` — استلمت رسوم الكشف كاملة ${request.providerCompensation} ج.م تعويض مشوار.` : ''),
    relatedRequestId: request._id
  });

  return request;
};

const createRating = async (requestId, customerId, rating, comment) => {
  const request = await ServiceRequest.findById(requestId)
    .populate('providerId');
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Verify customer owns this request
  if (request.customerId.toString() !== customerId) {
    throw new Error('ليس لديك صلاحية لتقييم هذا الطلب');
  }
  
  // Check if already rated (before checking status)
  const existingReview = await Review.findOne({ requestId, direction: 'customer_to_provider' });
  if (existingReview) {
    throw new Error('تم تقييم هذا الطلب مسبقًا');
  }
  
  // Verify request is COMPLETED
  if (request.status !== 'COMPLETED') {
    throw new Error('لا يمكن تقييم طلب لم يكتمل');
  }

  // التقييم بعد تأكيد العميل استلام الشغل ومراجعة صور الإثبات
  if (!request.customerConfirmed) {
    throw new Error('أكد استلام الخدمة من صفحة التتبع أولًا ثم قيّم');
  }
  
  const providerId = request.providerId._id.toString();
  
  // Create the review
  const review = await Review.create({
    requestId,
    customerId,
    providerId,
    rating,
    comment: comment || ''
  });
  
  // Update request status to RATED
  request.status = 'RATED';
  request.statusHistory.push({
    status: 'RATED',
    changedBy: customerId,
    changedAt: new Date()
  });
  
  await request.save();
  
  // Update provider's average rating and review count (تقييمات العملاء للفني فقط)
  const providerProfile = await ProviderProfile.findOne({ userId: providerId });
  if (providerProfile) {
    const allReviews = await Review.find({ providerId, direction: 'customer_to_provider' });
    const totalRating = allReviews.reduce((sum, r) => sum + r.rating, 0);
    providerProfile.averageRating = totalRating / allReviews.length;
    providerProfile.reviewsCount = allReviews.length;
    await providerProfile.save();
    await require('./top.service').refreshTopBadge(providerId);
  }
  
  // Create notification for provider
  await Notification.create({
    userId: providerId,
    type: 'NEW_RATING',
    title: 'تقييم جديد',
    message: `حصلت على تقييم ${rating} من 5 نجوم`,
    relatedRequestId: requestId
  });
  
  return review;
};

// الفني يقيّم العميل (بعد بدء الشغل) — لبناء سمعة الطرفين
const rateCustomer = async (requestId, providerId, rating, comment) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لتقييم هذا العميل');
  if (!['STARTED', 'COMPLETED', 'RATED'].includes(request.status)) throw new Error('التقييم متاح بعد بدء الشغل فقط');

  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) throw new Error('التقييم يجب أن يكون رقمًا صحيحًا بين 1 و 5');

  const existing = await Review.findOne({ requestId, direction: 'provider_to_customer' });
  if (existing) throw new Error('قيّمت هذا العميل مسبقًا لهذا الطلب');

  const review = await Review.create({
    requestId,
    customerId: request.customerId,
    providerId,
    rating: r,
    comment: String(comment || '').slice(0, 1000),
    direction: 'provider_to_customer'
  });

  await Notification.create({
    userId: request.customerId, type: 'NEW_RATING', title: 'تقييم جديد من الفني',
    message: `يقيم الفني تجربته معك بـ ${r} من 5 ⭐`,
    relatedRequestId: request._id
  });

  return review;
};

// مراجعات الطلب في الاتجاهين (لصفحة تفاصيل الطلب)
const getRequestReviews = async (requestId, userId, userRole) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  const isCustomer = request.customerId.toString() === userId;
  const isProvider = request.providerId.toString() === userId;
  if (!isCustomer && !isProvider && userRole !== 'admin') throw new Error('ليس لديك صلاحية لعرض هذه المراجعات');
  return Review.find({ requestId }).select('rating comment direction createdAt').lean();
};

// عمولة المنصة % — تُضبط من متغير البيئة PLATFORM_FEE_PERCENT (0 في مرحلة الإطلاق)
const config = require('../config/env');
const PLATFORM_FEE_PERCENT = config.platformFeePercent || 0;
const LATE_CANCEL_FEE = 10; // رسم الإلغاء المتأخر (رمزي — إيراد المنصة، يُخصم من المبلغ المحجوز)
// الأولوية المستعجلة ميزة للمشتركين الشهريين فقط (لا رسم لكل طلب)

const calcFees = (agreedPrice) => {
  const fee = Math.round((agreedPrice * PLATFORM_FEE_PERCENT) / 100);
  return { fee, payout: agreedPrice - fee };
};

// الفني يعرض السعر النهائي بعد المعاينة — الكشف عن بُعد يتسعّر من ACCEPTED/ON_THE_WAY/ARRIVED بعد موافقة العميل على الاستمرار
const offerPrice = async (requestId, providerId, agreedPrice, reason, materialsIncluded) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لتسعير هذا الطلب');
  // بوابة نتيجة الكشف: بعد تسجيل الفني للكشف لازم العميل يوافق على الاستمرار قبل عرض السعر.
  // الطلبات القديمة اللي مفيهاش inspectionDoneAt مش متأثرة بالقاعدة دي.
  if (request.inspectionDoneAt && request.customerContinue !== 'yes') {
    const error = new Error('لازم العميل يوافق على الاستمرار بعد الكشف قبل عرض السعر');
    error.status = 422;
    throw error;
  }
  const isRemote = request.inspectionType === 'remote';
  // ACCEPTED للكشف عن بُعد بقى مشروط بموافقة العميل على الاستمرار (البوابة فوق) — مش سماح مطلق زي قبل كده
  const allowedStatuses = isRemote ? ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED'] : ['ARRIVED', 'STARTED'];
  if (!allowedStatuses.includes(request.status)) {
    throw new Error(isRemote
      ? 'التسعير متاح بعد الكشف عن بُعد وموافقة العميل على الاستمرار (ميتنج فيديو)'
      : 'التسعير يتم بعد الوصول للموقع والمعاينة فقط');
  }
  await applyAutoConfirms(request);
  // الكشف عن بُعد ما فيهش وصول للموقع — مفيش حاجة لتأكيد العميل للوصول
  if (!isRemote && !arrivalConfirmed(request)) throw new Error('التسعير بعد تأكيد العميل لوصولك أولًا');
  const price = Number(agreedPrice);
  if (!Number.isFinite(price) || price <= 0) throw new Error('السعر يجب أن يكون رقمًا أكبر من صفر');

  // هل السعر شامل المواد؟ — كان بيتبعت من الواجهة ويتجاهل، فالعميل كان يشوف معلومة غلط
  if (materialsIncluded !== undefined && materialsIncluded !== null && materialsIncluded !== '') {
    request.materialsIncluded = materialsIncluded === true || materialsIncluded === 'true';
  }

  // تعديل السعر بعد عرض سابق =يتوثق في السجل (السبب اختياري)
  const isChange = request.agreedPrice != null && Number(request.agreedPrice) !== price;
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (isChange) {
    request.priceHistory = request.priceHistory || [];
    request.priceHistory.push({ price: request.agreedPrice, by: request.lastOfferBy || 'provider', reason: request.priceChangeReason || '', changedAt: request.priceOfferedAt || new Date() });
    request.priceChangeReason = cleanReason;
    // المبلغ اتغير = أي حجز قديم باطل. لو كان held عند المنصة يرجع بانتظار تأكيد الإدارة (مش بيتمسح) — حماية للفلوس
    if (request.paymentStatus === 'held') {
      request.paymentStatus = 'awaiting_confirm';
      request.heldAt = undefined;
    } else if (request.paymentStatus === 'awaiting_confirm') {
      request.paymentStatus = 'unpaid';
      request.paymentReceipt = '';
      request.paidAt = undefined;
    }
  } else if (cleanReason) {
    request.priceChangeReason = cleanReason;
  }

  const { fee, payout } = calcFees(price);
  request.agreedPrice = price;
  request.platformFeePercent = PLATFORM_FEE_PERCENT;
  request.platformFee = fee;
  request.providerPayout = payout;
  if (materialsIncluded !== undefined) request.materialsIncluded = materialsIncluded === true || materialsIncluded === 'true';
  request.priceStatus = 'offered';
  request.lastOfferBy = 'provider';
  request.negotiationRound = (request.negotiationRound || 0) + 1;
  request.priceRejectionReason = undefined;
  request.priceOfferedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'PRICE_OFFERED', title: isChange ? 'الفني عدّل السعر' : 'عرض سعر جديد',
    message: isChange
      ? `السعر الجديد: ${price} ج.م — السبب: ${cleanReason}. المبلغ المحجوز القديم اتلغى ولو كنت حولت هتحول من جديد بعد الموافقة.`
      : `الفني عرض السعر النهائي: ${price} ج.م (شامل الكشف). وافق أو فاصل بسعر من صفحة التتبع.`,
    relatedRequestId: request._id
  });
  return request;
};

// العميل يفاصل بسعر أقل (inDrive ستايل) — مسموح بعد أول عرض من الفني
const counterPrice = async (requestId, customerId, price, reason) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية للمساومة على هذا الطلب');
  if (request.status !== 'ARRIVED') throw new Error('الفصال متاح بعد وصول الفني والمعاينة فقط');
  if (request.agreedPrice == null) throw new Error('استنى عرض الفني الأول وبعدين فاصل');
  if (!['offered', 'rejected', 'accepted'].includes(request.priceStatus)) throw new Error('لا يوجد سعر للمساومة عليه حاليًا');
  if (request.lastOfferBy === 'customer' && request.priceStatus === 'offered') throw new Error('عرضك عند الفني بالفعل — استنى رده');
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) throw new Error('سعر المساومة يجب أن يكون رقمًا أكبر من صفر');
  const cleanReason = String(reason || '').trim().slice(0, 500);
  request.priceHistory = request.priceHistory || [];
  request.priceHistory.push({ price: request.agreedPrice, by: request.lastOfferBy || 'provider', reason: request.priceChangeReason || '', changedAt: request.priceOfferedAt || new Date() });
  const { fee, payout } = calcFees(p);
  request.agreedPrice = p;
  request.platformFeePercent = PLATFORM_FEE_PERCENT;
  request.platformFee = fee;
  request.providerPayout = payout;
  request.priceStatus = 'offered';
  request.lastOfferBy = 'customer';
  request.priceChangeReason = cleanReason;
  request.negotiationRound = (request.negotiationRound || 0) + 1;
  request.priceRejectionReason = undefined;
  request.priceOfferedAt = new Date();
  // حماية الفلوس: held يرجع بانتظار التأكيد بدل المسح (نفس حماية offerPrice)
  if (request.paymentStatus === 'held') {
    request.paymentStatus = 'awaiting_confirm';
    request.heldAt = undefined;
  } else if (request.paymentStatus === 'awaiting_confirm') {
    request.paymentStatus = 'unpaid';
    request.paymentReceipt = '';
    request.paidAt = undefined;
  }
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'PRICE_COUNTERED', title: 'العميل بيفاصل 🛒',
    message: `العميل عرض ${p} ج.م` + (cleanReason ? ` — ملاحظته: ${cleanReason}` : '') + '. اقبل عرضه أو فاصل بسعر جديد.',
    relatedRequestId: request._id
  });
  return request;
};

// الفني يرد على مساومة العميل (يقبلها أو يرفضها)
const providerRespondPrice = async (requestId, providerId, accept, reason) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية للرد على المساومة');
  if (request.priceStatus !== 'offered' || request.lastOfferBy !== 'customer') throw new Error('لا توجد مساومة من العميل بانتظار ردك');
  if (accept) {
    request.priceStatus = 'accepted';
    request.priceDecidedAt = new Date();
  } else {
    request.priceStatus = 'rejected';
    request.priceRejectionReason = String(reason || 'السعر المعروض غير مناسب').slice(0, 500);
    request.priceDecidedAt = new Date();
  }
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'PRICE_RESPONSE', title: accept ? 'الفني وافق على سعرك 🎉' : 'الفني رفض مساومتك',
    message: accept ? `اتفقتم على ${request.agreedPrice} ج.م — حوّل المبلغ على محفظة المنصة.` : `الفني رفض ${request.agreedPrice} ج.م. السبب: ${request.priceRejectionReason}`,
    relatedRequestId: request._id
  });
  return request;
};

// العميل يقبل/يرفض السعر
const respondPrice = async (requestId, customerId, accept, reason) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية للرد على السعر');
  if (request.priceStatus !== 'offered') throw new Error('لا يوجد عرض سعر بانتظار الرد');
  if (request.lastOfferBy === 'customer') throw new Error('ده عرضك أنت — استنى رد الفني عليه');
  if (accept) {
    request.priceStatus = 'accepted';
    request.priceDecidedAt = new Date();
  } else {
    request.priceStatus = 'rejected';
    request.priceRejectionReason = (reason || 'السعر غير مناسب').slice(0, 500);
    request.priceDecidedAt = new Date();
  }
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'PRICE_RESPONSE', title: accept ? 'العميل وافق على السعر' : 'العميل رفض السعر',
    message: accept ? `وافق العميل على ${request.agreedPrice} ج.م` : `رفض العميل السعر. السبب: ${request.priceRejectionReason}`,
    relatedRequestId: request._id
  });
  return request;
};

// العميل يرفع إيصال تحويل المحفظة (يدوي MVP)
const uploadPaymentReceipt = async (requestId, customerId, filename) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية للدفع لهذا الطلب');
  if (request.priceStatus !== 'accepted') throw new Error('ادفع بعد موافقتك على السعر أولًا');
  if (!['unpaid'].includes(request.paymentStatus)) throw new Error('تم إرسال إيصال الدفع مسبقًا');
  request.paymentReceipt = getFileUrl(filename);
  request.paymentStatus = 'awaiting_confirm';
  request.paidAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'PAYMENT_SENT', title: 'العميل أرسل إيصال الدفع',
    message: 'بانتظار تأكيد المنصة لحجز المبلغ قبل بدء العمل.',
    relatedRequestId: request._id
  });
  return request;
};

// الأدمن يؤكد حجز المبلغ
const confirmPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.paymentStatus !== 'awaiting_confirm') throw new Error('لا يوجد إيصال بانتظار التأكيد');
  request.paymentStatus = 'held';
  request.heldAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'PAYMENT_HELD', title: 'تم حجز المبلغ عند المنصة',
    message: `المبلغ ${request.agreedPrice} ج.م محجوز وسيتحول للفني بعد الإتمام كاملًا بدون عمولة (مرحلة الإطلاق).`,
    relatedRequestId: request._id
  });
  return request;
};

// الأدمن يحول للفني بعد الإتمام
const releasePayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (!['COMPLETED', 'RATED'].includes(request.status)) throw new Error('التحويل للفني بعد إتمام الخدمة فقط');
  if (request.paymentStatus !== 'held') throw new Error('المبلغ غير محجوز للحجز');
  if (!request.customerConfirmed) throw new Error('لا يمكن تحويل المستحقات قبل تأكيد العميل استلام الشغل');
  // تجميد التحويل لو فيه نزاع مفتوح على الطلب — القرار بيد الإدارة بعد الحسم
  const { assertNoOpenDispute } = require('./dispute.service');
  await assertNoOpenDispute(request._id);
  // تسجيل عمولة المنصة في دفتر المديونية — تُخصم تلقائيًا من مستحقات الفني
  const config = require('../config/env');
  const feePercent = config.platformFeePercent || 0;
  const ProviderLedger = require('../models/ProviderLedger');
  if (feePercent > 0 && request.platformFee > 0) {
    await ProviderLedger.create({
      providerId: request.providerId,
      requestId: request._id,
      kind: 'commission_debt',
      amount: request.platformFee,
      status: 'pending',
      notes: `عمولة المنصة ${feePercent}% على طلب ${request._id}`
    });
  }
  // المقاصة التلقائية: لو على الفني مديونية تُخصم من مستحقاته مباشرة (الأقدم أولًا) والباقي يتحول له
  const debts = await ProviderLedger.find({ providerId: request.providerId, status: 'pending' }).sort({ createdAt: 1 });
  let settled = 0;
  let payout = request.providerPayout || 0;
  // البنود الإضافية: زيادة للمحفظة بتاعت الفني + رد للعميل لو اشترى بطلب منه
  const { extrasForProvider, refundToCustomer } = require('./material.service').summarize(request);
  payout = Math.max(0, payout + extrasForProvider - refundToCustomer);
  if (refundToCustomer > 0) {
    const Notification = require('../models/Notification');
    await Notification.create({
      userId: request.customerId, type: 'MATERIAL_REFUND',
      title: 'رد مبلغ مواد إضافية 💰',
      message: `قررت الإدارة رد ${refundToCustomer} ج.م لك — القطعة كانت على حساب الفني حسب الاتفاق.`,
      relatedRequestId: request._id,
    });
  }
  for (const d of debts) {
    if (payout <= 0) break;
    const take = Math.min(d.amount, payout);
    payout -= take;
    settled += take;
    if (take >= d.amount) {
      d.status = 'paid';
      d.paidAt = new Date();
      d.notes = (d.notes ? d.notes + ' | ' : '') + 'خُصم تلقائيًا من مستحقات طلب ' + request._id;
    } else {
      d.amount = d.amount - take;
      d.notes = (d.notes ? d.notes + ' | ' : '') + 'خُصم جزئي تلقائيًا من مستحقات طلب ' + request._id;
    }
    await d.save();
  }
  request.providerPayout = payout;
  request.paymentStatus = 'released';
  request.releasedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'PAYMENT_RELEASED', title: 'تم تحويل مستحقاتك',
    message: settled > 0
      ? `مستحقاتك ${request.agreedPrice} ج.م — خُصم منها ${settled} ج.م مديونية مستحقة عليك، واتحول لك ${payout} ج.م.`
      : `تم تحويل ${payout} ج.م لمحفظتك كاملة بدون أي عمولة.`,
    relatedRequestId: request._id
  });
  return request;
};

// الأدمن يسترد للعميل عند الإلغاء/الرفض
const refundPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (!['held', 'awaiting_confirm'].includes(request.paymentStatus)) throw new Error('لا يوجد مبلغ قابل للاسترداد');
  if (!['CANCELLED', 'REJECTED'].includes(request.status)) throw new Error('الاسترداد للطلبات الملغاة أو المرفوضة فقط');
  request.paymentStatus = 'refunded';
  // لو فيه رسوم إلغاء متسجلة، العميل يستلم الصافي بس والفرق إيراد للمنصة
  const refund = request.cancelFee > 0 && request.refundAmount > 0
    ? request.refundAmount
    : (Number(request.agreedPrice) || 0);
  request.refundAmount = refund;
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'PAYMENT_REFUNDED', title: 'تم استرداد المبلغ',
    message: request.cancelFee > 0
      ? `تم استرداد ${refund} ج.م لمحفظتك بعد خصم رسم الإلغاء ${request.cancelFee} ج.م.`
      : `تمت إعادة المبلغ المحجوز (${refund} ج.م) لمحفظتك.`,
    relatedRequestId: request._id
  });
  return request;
};

// العميل يدفع رسوم الكشف للمنصة مقدمًا (إجباري محفظة لكل الطلبات) — قبل وصول الفني
const uploadInspectionReceipt = async (requestId, customerId, filename) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية للدفع لهذا الطلب');
  if (!['PENDING', 'ACCEPTED', 'ON_THE_WAY'].includes(request.status)) throw new Error('ادفع الكشف قبل وصول الفني');
  if (request.inspectionPaymentStatus !== 'unpaid') throw new Error('تم إرسال إيصال الكشف مسبقًا');
  request.inspectionReceipt = getFileUrl(filename);
  request.inspectionPaymentStatus = 'awaiting_confirm';
  request.inspectionPaidAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'INSPECTION_PAID', title: 'العميل دفع الكشف للمنصة',
    message: `رسوم الكشف ${request.inspectionFee} ج.م مدفوعة ومحجوزة — اقبل الطلب وانت مطمن.`,
    relatedRequestId: request._id
  });
  return request;
};

// الفني ينهي الخدمة مع صور إثبات (قبل/بعد) — إجبارية
const completeWithProof = async (requestId, providerId, filenames = [], note) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لإنهاء هذا الطلب');
  if (request.status !== 'STARTED') throw new Error('الإنهاء يتم بعد بدء العمل فقط');
  if (!filenames || !filenames.length) throw new Error('أرفق صورة إثبات واحدة على الأقل (قبل/بعد الشغل)');
  request.completionPhotos = filenames.slice(0, 3).map(getFileUrl);
  if (note) request.completionNote = String(note).slice(0, 500);
  request.status = 'COMPLETED';
  request.completedAt = new Date();
  request.statusHistory.push({ status: 'COMPLETED', changedBy: providerId, changedAt: new Date() });
  await request.save();
  await require('./top.service').refreshTopBadge(providerId);
  await Notification.create({
    userId: request.customerId, type: 'WORK_COMPLETED', title: 'الفني أنهى الشغل 📸',
    message: 'راجع صور الإثبات في صفحة التتبع ودوس تأكيد الاستلام — التقييم بعد التأكيد.',
    relatedRequestId: request._id
  });
  return request;
};

// العميل يؤكد استلام الشغل بعد مراجعة صور الإثبات
const confirmReceipt = async (requestId, customerId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية لتأكيد هذا الطلب');
  if (request.status !== 'COMPLETED') throw new Error('التأكيد بعد اكتمال الخدمة فقط');
  if (request.customerConfirmed) throw new Error('تم تأكيد الاستلام مسبقًا');
  request.customerConfirmed = true;
  request.confirmedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'RECEIPT_CONFIRMED', title: 'العميل أكد الاستلام ✓',
    message: 'أكد العميل استلام الشغل — مستحقاتك في طريقها إليك.',
    relatedRequestId: request._id
  });
  return request;
};

// الأدمن يؤكد حجز الكشف
const confirmInspectionPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.inspectionPaymentStatus !== 'awaiting_confirm') throw new Error('لا يوجد إيصال كشف بانتظار التأكيد');
  request.inspectionPaymentStatus = 'held';
  request.inspectionHeldAt = new Date();
  await request.save();
  // الفني لازم يعرف إن الرسم ات حجز عشان يقدر يقبل الطلب (كان مفيش إشعار)
  await Notification.create({
    userId: request.providerId,
    type: 'INSPECTION_HELD',
    title: 'تم حجز رسوم الكشف ✓',
    message: `رسوم الكشف ${request.inspectionFee} ج.م محجوزة عند المنصة — يمكنك الآن قبول الطلب والمعاينة.`,
    relatedRequestId: request._id
  }).catch(() => {});
  return request;
};

// الأدمن يفرج عن الكشف للفني كاملًا بدون عمولة — بعد إتمام المعاينة (ARRIVED)
const releaseInspectionPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (!['ARRIVED', 'STARTED', 'COMPLETED', 'RATED'].includes(request.status)) throw new Error('الإفراج عن الكشف بعد إتمام المعاينة فقط');
  if (request.inspectionPaymentStatus !== 'held') throw new Error('الكشف غير محجوز للإفراج');
  // تجميد الإفراج لو فيه نزاع مفتوح على الطلب — القرار بيد الإدارة بعد الحسم
  const { assertNoOpenDispute } = require('./dispute.service');
  await assertNoOpenDispute(request._id);
  request.inspectionPaymentStatus = 'released';
  request.inspectionReleasedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'INSPECTION_RELEASED', title: 'استلمت رسوم الكشف كاملة',
    message: request.urgentFee > 0
      ? `تم تحويل الكشف ${request.inspectionFee} ج.م لمحفظتك بدون أي عمولة — ورسم الاستعجال ${request.urgentFee} ج.م للمنصة.`
      : `تم تحويل ${request.inspectionFee} ج.م لمحفظتك بدون أي عمولة.`,
    relatedRequestId: request._id
  });
  return request;
};

// استرداد الكشف عند الإلغاء قبل المعاينة
const refundInspectionPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (!['held', 'awaiting_confirm'].includes(request.inspectionPaymentStatus)) throw new Error('لا يوجد كشف قابل للاسترداد');
  if (!['CANCELLED', 'REJECTED'].includes(request.status)) throw new Error('الاسترداد للطلبات الملغاة أو المرفوضة فقط');
  request.inspectionPaymentStatus = 'refunded';
  await request.save();
  await Notification.create({
    userId: request.customerId,
    type: 'INSPECTION_REFUNDED',
    title: 'تم استرداد رسوم الكشف',
    message: `رُدت رسوم الكشف ${request.inspectionFee} ج.م لمحفظتك بعد إلغاء الطلب.`,
    relatedRequestId: request._id
  }).catch(() => {});
  return request;
};

module.exports = {
  createRequest,
  getUserRequests,
  getRequestById,
  getCustomerContactForProvider,
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
  cancelRequest,
  createRating,
  rateCustomer,
  getRequestReviews,
  offerPrice,
  respondPrice,
  counterPrice,
  providerRespondPrice,
  markArrived,
  confirmArrival,
  escalateToOnsite,
  submitInspection,
  decideContinue,
  requestStart,
  confirmStart,
  providerCancel,
  updateLocation,
  completeWithProof,
  confirmReceipt,
  uploadInspectionReceipt,
  confirmInspectionPayment,
  releaseInspectionPayment,
  refundInspectionPayment,
  uploadPaymentReceipt,
  confirmPayment,
  releasePayment,
  refundPayment
};
