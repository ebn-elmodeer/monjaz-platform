const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const Service = require('../models/Service');
const ProviderProfile = require('../models/ProviderProfile');
const Notification = require('../models/Notification');
const Review = require('../models/Review');
const { getFileUrl } = require('../middleware/upload.middleware');

const createRequest = async (customerId, requestData) => {
  const { providerId, serviceId, description, images, address, preferredTime } = requestData;
  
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
    paymentMethod: 'cash',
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
    .populate('serviceId', 'name description icon isActive');
  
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
  // Define allowed cancellation states
  const allowedCancellationStates = ['PENDING', 'ACCEPTED', 'ON_THE_WAY'];
  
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

module.exports = {
  createRequest,
  getUserRequests,
  getRequestById,
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
  cancelRequest,
  createRating
};