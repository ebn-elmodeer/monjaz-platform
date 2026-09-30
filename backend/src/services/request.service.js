const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const Service = require('../models/Service');
const ProviderProfile = require('../models/ProviderProfile');
const Notification = require('../models/Notification');
const Review = require('../models/Review');
const { getFileUrl } = require('../middleware/upload.middleware');

const createRequest = async (customerId, requestData) => {
  const { providerId, serviceId, description, images, address, preferredTime, paymentMethod } = requestData;
  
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
  
  // Get inspection fee from provider profile (not from client)
  const inspectionFee = providerProfile.inspectionFee;
  
  // Convert uploaded image filenames to URLs
  const imageUrls = (images || []).map(img => getFileUrl(img));
  
  // Create the request
  const request = await ServiceRequest.create({
    customerId,
    providerId,
    serviceId,
    description,
    images: imageUrls,
    address,
    preferredTime,
    inspectionFee,
    paymentMethod: paymentMethod === 'wallet' ? 'wallet' : 'cash',
    priceStatus: 'none',
    paymentStatus: 'unpaid',
    status: 'PENDING',
    statusHistory: [{
      status: 'PENDING',
      changedBy: customerId,
      changedAt: new Date()
    }]
  });
  
  // Create notification for provider
  await Notification.create({
    userId: providerId,
    type: 'NEW_REQUEST',
    title: 'طلب خدمة جديد',
    message: `لديك طلب خدمة جديد من ${description.substring(0, 50)}...`,
    relatedRequestId: request._id
  });
  
  return request;
};

const getUserRequests = async (userId, userRole, query = {}) => {
  const { status, page = 1, limit = 10 } = query;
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
  
  if (status) {
    filter.status = status;
  }
  
  const skip = (page - 1) * limit;
  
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
      .limit(parseInt(limit)),
    ServiceRequest.countDocuments(filter)
  ]);
  
  return {
    requests,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit)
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
  
  return request;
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
  // Define valid transitions
  const validTransitions = {
    'ACCEPTED': 'ON_THE_WAY',
    'ON_THE_WAY': 'ARRIVED',
    'ARRIVED': 'STARTED',
    'STARTED': 'COMPLETED'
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
    throw new Error('لا يمكن تحديث حالة طلب في وضعه الحالي');
  }
  
  if (newStatus !== expectedNextStatus) {
    throw new Error(`لا يمكن الانتقال من ${request.status} إلى ${newStatus}. الانتقال المسموح: ${expectedNextStatus}`);
  }

  // الإنجاز لا يتم إلا بصور إثبات عبر endpoint الإنهاء المخصص
  if (newStatus === 'COMPLETED') {
    throw new Error('أنهِ الخدمة من زر الإنهاء مع صور الإثبات — الإغلاق المباشر غير مسموح');
  }

  // ضمان المنصة: لا بدء قبل قبول السعر (للكل) + حجز المبلغ (للمحفظة)
  // الكاش: السعر المتفق عليه أساس حساب العمولة اللاحقة في الدفتر
  if (newStatus === 'STARTED') {
    if (request.priceStatus !== 'accepted') {
      throw new Error('لا يمكن بدء العمل قبل موافقة العميل على السعر بعد المعاينة');
    }
    if (request.paymentMethod === 'wallet' && request.paymentStatus !== 'held') {
      throw new Error('لا يمكن بدء العمل قبل تأكيد حجز المبلغ عند المنصة');
    }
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
  
  // Update status to CANCELLED
  request.status = 'CANCELLED';
  request.statusHistory.push({
    status: 'CANCELLED',
    changedBy: customerId,
    changedAt: new Date()
  });
  
  // Optionally store cancellation reason in rejectionReason field or we could add a separate field
  // Since we don't have a cancellationReason field, we'll use rejectionReason for this
  if (reason) {
    request.rejectionReason = `إلغاء من العميل: ${reason}`;
  }
  
  await request.save();
  
  // Create notification for provider
  await Notification.create({
    userId: request.providerId,
    type: 'REQUEST_CANCELLED',
    title: 'تم إلغاء طلبك',
    message: reason 
      ? `ألغى العميل الطلب. السبب: ${reason}`
      : 'ألغى العميل الطلب.',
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
  const existingReview = await Review.findOne({ requestId });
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
  
  // Update provider's average rating and review count
  const providerProfile = await ProviderProfile.findOne({ userId: providerId });
  if (providerProfile) {
    const allReviews = await Review.find({ providerId });
    const totalRating = allReviews.reduce((sum, r) => sum + r.rating, 0);
    providerProfile.averageRating = totalRating / allReviews.length;
    providerProfile.reviewsCount = allReviews.length;
    await providerProfile.save();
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

const PLATFORM_FEE_PERCENT = 10;

const calcFees = (agreedPrice) => {
  const fee = Math.round((agreedPrice * PLATFORM_FEE_PERCENT) / 100);
  return { fee, payout: agreedPrice - fee };
};

// الفني يعرض السعر النهائي بعد المعاينة (حالة ARRIVED) — ويسمح بالتعديل بسبب موثق
const offerPrice = async (requestId, providerId, agreedPrice, reason) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (request.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لتسعير هذا الطلب');
  if (request.status !== 'ARRIVED') throw new Error('التسعير يتم بعد الوصول للموقع والمعاينة فقط');
  const price = Number(agreedPrice);
  if (!Number.isFinite(price) || price <= 0) throw new Error('السعر يجب أن يكون رقمًا أكبر من صفر');

  // تعديل السعر بعد عرض سابق = يتوثق في السجل (السبب اختياري)
  const isChange = request.agreedPrice != null && Number(request.agreedPrice) !== price;
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (isChange) {
    request.priceHistory = request.priceHistory || [];
    request.priceHistory.push({ price: request.agreedPrice, by: request.lastOfferBy || 'provider', reason: request.priceChangeReason || '', changedAt: request.priceOfferedAt || new Date() });
    request.priceChangeReason = cleanReason;
    // المبلغ اتغير = أي حجز قديم باطل ولازم العميل يحول من جديد
    if (['awaiting_confirm', 'held'].includes(request.paymentStatus)) {
      request.paymentStatus = 'unpaid';
      request.paymentReceipt = '';
      request.paidAt = undefined;
      request.heldAt = undefined;
    }
  } else if (cleanReason) {
    request.priceChangeReason = cleanReason;
  }

  const { fee, payout } = calcFees(price);
  request.agreedPrice = price;
  request.platformFeePercent = PLATFORM_FEE_PERCENT;
  request.platformFee = fee;
  request.providerPayout = payout;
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
  if (['awaiting_confirm', 'held'].includes(request.paymentStatus)) {
    request.paymentStatus = 'unpaid';
    request.paymentReceipt = '';
    request.paidAt = undefined;
    request.heldAt = undefined;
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
  if (request.paymentMethod !== 'wallet') throw new Error('هذا الطلب نقدي وليس بالمحفظة');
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
    message: `المبلغ ${request.agreedPrice} ج.م محجوز وسيتحول للفني بعد الإتمام (عمولة المنصة ${request.platformFee} ج.م).`,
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
  request.paymentStatus = 'released';
  request.releasedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'PAYMENT_RELEASED', title: 'تم تحويل مستحقاتك',
    message: `تم تحويل ${request.providerPayout} ج.م لمحفظتك بعد خصم عمولة المنصة ${request.platformFee} ج.م.`,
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
  await request.save();
  await Notification.create({
    userId: request.customerId, type: 'PAYMENT_REFUNDED', title: 'تم استرداد المبلغ',
    message: 'تمت إعادة المبلغ المحجوز لمحفظتك.',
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
  // دفتر المديونية: طلب الكاش يُسجل عمولته دينًا على الفني (المحفظة مخصومة مقدمًا)
  if (request.paymentMethod === 'cash' && request.priceStatus === 'accepted' && (request.agreedPrice || 0) > 0 && (request.platformFee || 0) > 0) {
    const ProviderLedger = require('../models/ProviderLedger');
    const exists = await ProviderLedger.findOne({ requestId: request._id, kind: 'commission_debt' });
    if (!exists) {
      await ProviderLedger.create({
        providerId: request.providerId,
        requestId: request._id,
        kind: 'commission_debt',
        amount: request.platformFee,
        status: 'pending',
        notes: `عمولة طلب كاش ${request.agreedPrice} ج.م`
      });
      await Notification.create({
        userId: request.providerId, type: 'COMMISSION_DEBT', title: 'اتسجل عليك عمولة للمنصة',
        message: `طلب كاش بمبلغ ${request.agreedPrice} ج.م — عليك ${request.platformFee} ج.م سددها لمحفظة المنصة.`,
        relatedRequestId: request._id
      });
    }
  }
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
  return request;
};

// الأدمن يفرج عن الكشف للفني كاملًا بدون عمولة — بعد إتمام المعاينة (ARRIVED)
const releaseInspectionPayment = async (requestId) => {
  const request = await ServiceRequest.findById(requestId);
  if (!request) throw new Error('الطلب غير موجود');
  if (!['ARRIVED', 'STARTED', 'COMPLETED', 'RATED'].includes(request.status)) throw new Error('الإفراج عن الكشف بعد إتمام المعاينة فقط');
  if (request.inspectionPaymentStatus !== 'held') throw new Error('الكشف غير محجوز للإفراج');
  request.inspectionPaymentStatus = 'released';
  request.inspectionReleasedAt = new Date();
  await request.save();
  await Notification.create({
    userId: request.providerId, type: 'INSPECTION_RELEASED', title: 'استلمت رسوم الكشف كاملة',
    message: `تم تحويل ${request.inspectionFee} ج.م لمحفظتك بدون أي عمولة.`,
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
  return request;
};

module.exports = {
  createRequest,
  getUserRequests,
  getRequestById,
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
  cancelRequest,
  createRating,
  offerPrice,
  respondPrice,
  counterPrice,
  providerRespondPrice,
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
