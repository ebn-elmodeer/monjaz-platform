const ProviderProfile = require('../models/ProviderProfile');
const Service = require('../models/Service');
const ServiceRequest = require('../models/ServiceRequest');
const Review = require('../models/Review');
const { clampLimit, clampPage, cleanSearch, allowOne, escapeRegex } = require('../utils/security');

// الحالات التي يُعتبر فيها الطلب "محجوزًا" — فقط أطراف هذه الطلبات يرون رقم الفني
const BOOKED_REQUEST_STATUSES = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED', 'RATED'];

const hasBookedRequest = (customerId, providerId) => ServiceRequest.findOne({
  customerId,
  providerId,
  status: { $in: BOOKED_REQUEST_STATUSES }
}).select('_id').lean();

const getProviderById = async (id, viewerId, viewerRole) => {
  const providerProfile = await ProviderProfile.findOne({ userId: id })
    .populate('serviceIds', 'name nameEn description descriptionEn icon isActive')
    .lean();
  
  if (!providerProfile) {
    return null;
  }
  
  // Get user info
  const User = require('../models/User');
  const user = await User.findById(id).select('-passwordHash').lean();
  
  if (!user) {
    return null;
  }
  
  // رقم الفني خاص: الفني نفسه أو الأدمن أو عميل حجز معه كشف فقط. البريد لا يُعرض أبدًا هنا.
  let showPhone = false;
  if (viewerId) {
    if (viewerRole === 'admin' || String(viewerId) === String(id)) {
      showPhone = true;
    } else if (await hasBookedRequest(viewerId, id)) {
      showPhone = true;
    }
  }
  
  // Combine user and provider profile info
  const result = {
    id: user.id,
    name: user.name,
    role: user.role,
    bio: providerProfile.bio,
    profession: providerProfile.profession,
    topProvider: !!providerProfile.topProvider,
    completedJobs: providerProfile.completedJobs || 0,
    avgResponseMinutes: providerProfile.avgResponseMinutes || 0,
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
    consultationPrice: providerProfile.consultationPrice ?? 50,
    consultationDuration: providerProfile.consultationDuration ?? 60,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
  
  if (showPhone) {
    result.phone = user.phone;
  }
  
  return result;
};

// رقم تواصل الفني للعميل الذي حجز معه كشف فقط (يُستخدم لزر "اتصل الآن")
const getProviderContact = async (providerId, customerId) => {
  const booked = await hasBookedRequest(customerId, providerId);
  if (!booked) {
    return null;
  }
  const User = require('../models/User');
  const provider = await User.findById(providerId).select('phone').lean();
  return provider ? { phone: provider.phone } : null;
};

const getMyProfile = async (providerId) => {
  const providerProfile = await ProviderProfile.findOne({ userId: providerId })
    .populate('serviceIds', 'name nameEn description descriptionEn icon isActive')
    .lean();
  
  if (!providerProfile) {
    return null;
  }
  
  // Get user info
  const User = require('../models/User');
  const user = await User.findById(providerId).select('-passwordHash').lean();
  
  if (!user) {
    return null;
  }
  
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    bio: providerProfile.bio,
    profession: providerProfile.profession,
    topProvider: !!providerProfile.topProvider,
    completedJobs: providerProfile.completedJobs || 0,
    avgResponseMinutes: providerProfile.avgResponseMinutes || 0,
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
    consultationPrice: providerProfile.consultationPrice ?? 50,
    consultationDuration: providerProfile.consultationDuration ?? 60,
    // مستندات التوثيق — خاصة بالفني نفسه (لا تُرجع في البحث العام)
    nationalId: providerProfile.nationalId || '',
    idFrontImage: providerProfile.idFrontImage || '',
    idBackImage: providerProfile.idBackImage || '',
    selfieWithId: providerProfile.selfieWithId || '',
    portfolioImages: providerProfile.portfolioImages || [],
    walletType: providerProfile.walletType || 'vodafone_cash',
    walletNumber: providerProfile.walletNumber || '',
    verificationNotes: providerProfile.verificationNotes || '',
    rejectionReason: providerProfile.rejectionReason || '',
    verifiedAt: providerProfile.verifiedAt || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
};

const submitVerificationDocs = async (providerId, textFields = {}, files = {}) => {
  const ProviderProfileModel = require('../models/ProviderProfile');
  const { getFileUrl, deleteFile } = require('../middleware/upload.middleware');

  const profile = await ProviderProfileModel.findOne({ userId: providerId });
  if (!profile) {
    throw new Error('ملف مقدم الخدمة غير موجود');
  }

  const update = {};
  if (textFields.nationalId) update.nationalId = String(textFields.nationalId).trim();
  if (textFields.walletType) update.walletType = textFields.walletType;
  if (textFields.walletNumber) update.walletNumber = String(textFields.walletNumber).trim();

  const singleMap = { idFront: 'idFrontImage', idBack: 'idBackImage', selfie: 'selfieWithId' };
  for (const [field, docKey] of Object.entries(singleMap)) {
    if (files[field] && files[field][0]) {
      if (profile[docKey]) {
        try { deleteFile(profile[docKey].split('/').pop()); } catch (e) {}
      }
      update[docKey] = getFileUrl(files[field][0].filename);
    }
  }

  if (files.portfolio && files.portfolio.length) {
    (profile.portfolioImages || []).forEach((old) => {
      try { if (old) deleteFile(old.split('/').pop()); } catch (e) {}
    });
    update.portfolioImages = files.portfolio.slice(0, 3).map((f) => getFileUrl(f.filename));
  }

  // أي رفع جديد يرجع الحالة pending ليعيد الأدمن المراجعة
  update.verificationStatus = 'pending';
  update.rejectionReason = '';
  update.verifiedAt = undefined;

  const updated = await ProviderProfileModel.findOneAndUpdate(
    { userId: providerId },
    { $set: update },
    { new: true, runValidators: true }
  ).populate('serviceIds', 'name nameEn description descriptionEn icon isActive');

  return updated;
};

const updateProfile = async (providerId, updateData) => {
  // Only allow specific fields to be updated
  const allowedFields = ['bio', 'profession', 'experienceYears', 'serviceAreas', 'serviceIds', 'inspectionFee', 'availability', 'nationalId', 'walletType', 'walletNumber', 'consultationPrice', 'consultationDuration'];
  const update = {};
  
  for (const field of allowedFields) {
    if (updateData[field] !== undefined) {
      update[field] = updateData[field];
    }
  }
  
  // Validate serviceIds if provided
  if (update.serviceIds) {
    const services = await Service.find({ _id: { $in: update.serviceIds }, isActive: true });
    if (services.length !== update.serviceIds.length) {
      throw new Error('بعض الخدمات المحددة غير موجودة أو غير مفعلة');
    }
  }
  
  const providerProfile = await ProviderProfile.findOneAndUpdate(
    { userId: providerId },
    { $set: update },
    { new: true, runValidators: true }
  ).populate('serviceIds', 'name nameEn description descriptionEn icon isActive');
  
  if (!providerProfile) {
    throw new Error('ملف مقدم الخدمة غير موجود');
  }
  
  // Get user info
  const User = require('../models/User');
  const user = await User.findById(providerId).select('-passwordHash').lean();
  
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    bio: providerProfile.bio,
    profession: providerProfile.profession,
    topProvider: !!providerProfile.topProvider,
    completedJobs: providerProfile.completedJobs || 0,
    avgResponseMinutes: providerProfile.avgResponseMinutes || 0,
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
    consultationPrice: providerProfile.consultationPrice ?? 50,
    consultationDuration: providerProfile.consultationDuration ?? 60,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
};

const updateAvailability = async (providerId, availability) => {
  const providerProfile = await ProviderProfile.findOneAndUpdate(
    { userId: providerId },
    { $set: { availability } },
    { new: true, runValidators: true }
  ).populate('serviceIds', 'name nameEn description descriptionEn icon isActive');
  
  if (!providerProfile) {
    throw new Error('ملف مقدم الخدمة غير موجود');
  }
  
  // Get user info
  const User = require('../models/User');
  const user = await User.findById(providerId).select('-passwordHash').lean();
  
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    bio: providerProfile.bio,
    profession: providerProfile.profession,
    topProvider: !!providerProfile.topProvider,
    completedJobs: providerProfile.completedJobs || 0,
    avgResponseMinutes: providerProfile.avgResponseMinutes || 0,
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
    consultationPrice: providerProfile.consultationPrice ?? 50,
    consultationDuration: providerProfile.consultationDuration ?? 60,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
};

const getDashboardStats = async (providerId) => {
  // Get request counts by status
  const [
    pendingCount,
    activeCount,
    completedCount,
    rejectedCount,
    cancelledCount
  ] = await Promise.all([
    ServiceRequest.countDocuments({ providerId, status: 'PENDING' }),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    }),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['COMPLETED', 'RATED'] }
    }),
    ServiceRequest.countDocuments({ providerId, status: 'REJECTED' }),
    ServiceRequest.countDocuments({ providerId, status: 'CANCELLED' })
  ]);

  // Get provider profile for rating info
  const providerProfile = await ProviderProfile.findOne({ userId: providerId })
    .select('averageRating reviewsCount')
    .lean();

  // إحصائيات الأرباح (طلبات محوّلة فعليًا) + تفصيل الشهر الحالي
  const mongoose = require('mongoose');
  let providerObjectId;
  try { providerObjectId = mongoose.Types.ObjectId.createFromHexString(String(providerId)); }
  catch (e) { throw new Error('معرف مقدم الخدمة غير صحيح'); }
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const earningsAgg = await ServiceRequest.aggregate([
    {
      $match: {
        providerId: providerObjectId,
        paymentStatus: 'released'
      }
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$providerPayout' },
        thisMonth: {
          $sum: { $cond: [{ $gte: ['$releasedAt', monthStart] }, '$providerPayout', 0] }
        },
        count: { $sum: 1 }
      }
    }
  ]);
  const earn = earningsAgg[0] || { total: 0, thisMonth: 0, count: 0 };

  return {
    requests: {
      pending: pendingCount,
      active: activeCount,
      completed: completedCount,
      rejected: rejectedCount,
      cancelled: cancelledCount,
      total: pendingCount + activeCount + completedCount + rejectedCount + cancelledCount
    },
    earnings: {
      total: earn.total || 0,
      thisMonth: earn.thisMonth || 0,
      paidJobs: earn.count || 0
    },
    rating: {
      averageRating: providerProfile?.averageRating || 0,
      reviewsCount: providerProfile?.reviewsCount || 0
    }
  };
};

const getIncomingRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: 'PENDING' 
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ priority: -1, isUrgent: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    ServiceRequest.countDocuments({ providerId, status: 'PENDING' })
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

const getActiveRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    })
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

const getCompletedRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: { $in: ['COMPLETED', 'RATED'] }
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ completedAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['COMPLETED', 'RATED'] }
    })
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

const getRecentReviews = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;

  const [reviews, total] = await Promise.all([
    Review.find({ providerId })
      .populate('customerId', 'name phone')
      .populate('requestId', 'serviceId')
      .populate({
        path: 'requestId',
        populate: { path: 'serviceId', select: 'name icon' }
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    Review.countDocuments({ providerId })
  ]);

  return {
    reviews,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

// Public search: only approved + active providers (spec: GET /api/providers) — userId اختياري (مسار عام)
const searchProviders = async (query = {}, userId) => {
  const { serviceId, availability, search, minRating, sort, elite, topOnly, page = 1, limit = 12 } = query;
  const User = require('../models/User');

  const profileFilter = { verificationStatus: 'approved' };
  if (serviceId) profileFilter.serviceIds = serviceId;
  const safeAvailability = allowOne(availability, ['available', 'busy', 'unavailable']);
  if (safeAvailability) profileFilter.availability = safeAvailability;
  const parsedMinRating = parseFloat(minRating);
  if (Number.isFinite(parsedMinRating)) {
    profileFilter.averageRating = { $gte: Math.min(Math.max(parsedMinRating, 0), 5) };
  }
  // البحث الجغرافي: بالمحافظة (يطابق أي منطقة من مناطقها) أو بالمنطقة المحددة
  const { governorate, area } = query;
  const { governorateAreas } = require('../data/egypt-geo');
  const safeArea = typeof area === 'string' ? cleanSearch(area, 80) : '';
  const safeGov = typeof governorate === 'string' ? cleanSearch(governorate, 80) : '';
  const geoClauses = [];
  if (safeArea) {
    const rxa = new RegExp(escapeRegex(safeArea), 'i');
    geoClauses.push({ serviceAreas: { $elemMatch: { $regex: rxa } } });
  } else if (safeGov) {
    const areas = governorateAreas(safeGov);
    if (areas.length) {
      const rxes = areas.map(a => new RegExp(escapeRegex(a), 'i'));
      geoClauses.push({ $or: rxes.map(rx => ({ serviceAreas: { $elemMatch: { $regex: rx } } })) });
    }
  }
  if (geoClauses.length) {
    profileFilter.$and = (profileFilter.$and || []).concat(geoClauses);
  }

  // فلتر "الأعلى تقييمًا" (توب فنيين) — متاح للكل
  if (topOnly === true || topOnly === 'true') profileFilter.topProvider = true;

  // نخبة الفنيين (ميزة المشتركين): تقييم 4.5+ وخبرة 5+ سنوات — تُفحص صلاحية العميل على السيرفر
  if (elite === true || elite === 'true') {
    if (userId) {
      const { isActiveSubscriber } = require('./subscription.service');
      const ok = await isActiveSubscriber(userId);
      if (ok) {
        profileFilter.averageRating = { $gte: 4.5 };
        profileFilter.experienceYears = { $gte: 5 };
      }
    }
    // زائر غير مشترك: فلتر النخبة لا يُطبق (الميزة للمشتركين فقط)
  }

  let sortObj = { averageRating: -1 };
  if (sort === 'fee_asc') sortObj = { inspectionFee: 1 };
  else if (sort === 'fee_desc') sortObj = { inspectionFee: -1 };
  else if (sort === 'experience') sortObj = { experienceYears: -1 };
  else if (sort === 'rating') sortObj = { averageRating: -1 };
  else if (sort === 'top') sortObj = { topProvider: -1, averageRating: -1, completedJobs: -1 };

  const pageNum = Math.max(parseInt(page) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit) || 12, 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const doQuery = (s, l) => ProviderProfile.find(profileFilter)
    .populate({ path: 'userId', select: 'name role status createdAt' })
    .populate('serviceIds', 'name nameEn description descriptionEn icon isActive')
    .sort(sortObj)
    .skip(s)
    .limit(l)
    .lean();

  let profiles, total;
  if (!search) {
    // المسار السريع (الأغلب): العد والترقيم على مستوى القاعدة — لا يُحمّل إلا صفحة واحدة
    [total, profiles] = await Promise.all([
      ProviderProfile.countDocuments(profileFilter),
      doQuery(skip, limitNum)
    ]);
  } else {
    // مع بحث نصي: الفلاتر أولًا من القاعدة ثم البحث النصي في الذاكرة على المجموعة المصغرة
    profiles = await doQuery(0, 500);
    total = profiles.length;
  }

  // Only active provider users
  profiles = profiles.filter(p => p.userId && p.userId.role === 'provider' && p.userId.status === 'active');

  let paged = profiles;
  if (search) {
    // Text search on provider name / specialty / service areas
    const s = search.trim();
    const matched = profiles.filter(p =>
      (p.userId.name && p.userId.name.includes(s)) ||
      (p.profession && p.profession.includes(s)) ||
      (p.serviceAreas || []).some(a => a.includes(s))
    );
    total = matched.length;
    paged = matched.slice(skip, skip + limitNum);
  }

  const providers = paged.map(pp => ({
    id: pp.userId._id.toString(),
    _id: pp.userId._id.toString(),
    name: pp.userId.name,
    bio: pp.bio,
    profession: pp.profession,
    topProvider: !!pp.topProvider,
    completedJobs: pp.completedJobs || 0,
    avgResponseMinutes: pp.avgResponseMinutes || 0,
    experienceYears: pp.experienceYears,
    serviceAreas: pp.serviceAreas,
    inspectionFee: pp.inspectionFee,
    verificationStatus: pp.verificationStatus,
    availability: pp.availability,
    profileImage: pp.profileImage,
    averageRating: pp.averageRating,
    rating: pp.averageRating,
    reviewsCount: pp.reviewsCount,
    services: pp.serviceIds,
    createdAt: pp.createdAt
  }));

  return {
    providers,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) || 1 }
  };
};

// Public reviews for a provider profile page
const getPublicReviews = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const safeLimit = clampLimit(limit, 10);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;
  const [reviews, total] = await Promise.all([
    Review.find({ providerId })
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Review.countDocuments({ providerId })
  ]);
  return {
    reviews,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit) || 1
    }
  };
};

// مديونية الفني لدى المنصة (عمولات الكاش غير المسددة)
const getMyDebt = async (providerId) => {
  const ProviderLedger = require('../models/ProviderLedger');
  let providerObjectId;
  try { providerObjectId = require('mongoose').Types.ObjectId.createFromHexString(String(providerId)); }
  catch (e) { throw new Error('معرف مقدم الخدمة غير صحيح'); }
  const [entries, agg] = await Promise.all([
    ProviderLedger.find({ providerId }).sort({ createdAt: -1 }).lean(),
    ProviderLedger.aggregate([
      { $match: { providerId: providerObjectId, status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ])
  ]);
  return { totalPending: (agg[0] && agg[0].total) || 0, entries };
};

// الفني يُقر بسداد مديونيته: يحول الإجمالي المستحق ويرفع الإيصال — بانتظار تأكيد الإدارة
const declareDebtPayment = async (providerId, filename) => {
  const ProviderLedger = require('../models/ProviderLedger');
  const Notification = require('../models/Notification');
  const { getFileUrl } = require('../middleware/upload.middleware');
  const pendings = await ProviderLedger.find({ providerId, status: 'pending' });
  if (!pendings.length) throw new Error('لا توجد مديونية مستحقة عليك');
  const url = getFileUrl(filename);
  const total = pendings.reduce((s, e) => s + (e.amount || 0), 0);
  await ProviderLedger.updateMany({ providerId, status: 'pending' }, { $set: { status: 'awaiting_confirm', receipt: url } });
  await Notification.create({
    userId: providerId, type: 'DEBT_PAID', title: 'إيصال السداد اتبعت',
    message: `أرسلت إيصال سداد ${total} ج.م — بانتظار تأكيد الإدارة وتصفير رصيدك.`,
    relatedRequestId: pendings[0].requestId
  });
  return { total, count: pendings.length };
};

const todayStr = () => new Date().toISOString().slice(0, 10);

// تسجيل حضور يومي بسيلفي جديد — مرفوض: نفس اليوم مرة تانية / نفس الصورة
const checkIn = async (providerId, filename, fileHash) => {
  const Attendance = require('../models/Attendance');
  const { getFileUrl } = require('../middleware/upload.middleware');
  const day = todayStr();
  const already = await Attendance.findOne({ providerId, day }).lean();
  if (already) throw new Error('سجلت حضورك النهاردة خلاص ✓');
  const recent = await Attendance.find({ providerId }).sort({ createdAt: -1 }).limit(5).select('fileHash').lean();
  if (recent.some((a) => a.fileHash === fileHash)) {
    throw new Error('الصورة دي اترفعت قبل كده — خد سيلفي جديد');
  }
  try {
    return await Attendance.create({ providerId, day, selfieImage: getFileUrl(filename), fileHash });
  } catch (e) {
    if (e && e.code === 11000) throw new Error('سجلت حضورك النهاردة خلاص ✓');
    throw e;
  }
};

// حالة حضوري + سلسلة الأيام المتتالية + آخر 7
const getMyAttendance = async (providerId) => {
  const Attendance = require('../models/Attendance');
  const day = todayStr();
  const [today, last] = await Promise.all([
    Attendance.findOne({ providerId, day }).lean(),
    Attendance.find({ providerId }).sort({ day: -1 }).limit(30).select('day').lean()
  ]);
  let streak = 0;
  const d = new Date(day + 'T00:00:00Z');
  if (!today) d.setUTCDate(d.getUTCDate() - 1); // الاستمرارية تتحسب من امبارح لو لسه مسجلش النهاردة
  const days = new Set(last.map((a) => a.day));
  while (days.has(d.toISOString().slice(0, 10))) { streak += 1; d.setUTCDate(d.getUTCDate() - 1); }
  const history = await Attendance.find({ providerId }).sort({ day: -1 }).limit(7).lean();
  return { today: !!today, todayRecord: today, streak, history };
};

module.exports = {
  getProviderById,
  getProviderContact,
  getMyProfile,
  submitVerificationDocs,
  getMyDebt,
  declareDebtPayment,
  checkIn,
  getMyAttendance,
  updateProfile,
  updateAvailability,
  getDashboardStats,
  getIncomingRequests,
  getActiveRequests,
  getCompletedRequests,
  getRecentReviews,
  searchProviders,
  getPublicReviews
};
