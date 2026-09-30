const ProviderProfile = require('../models/ProviderProfile');
const Service = require('../models/Service');
const ServiceRequest = require('../models/ServiceRequest');
const Review = require('../models/Review');

const getProviderById = async (id) => {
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
  
  // Combine user and provider profile info
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    bio: providerProfile.bio,
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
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
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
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
  const allowedFields = ['bio', 'experienceYears', 'serviceAreas', 'serviceIds', 'inspectionFee', 'availability', 'nationalId', 'walletType', 'walletNumber'];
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
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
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
    experienceYears: providerProfile.experienceYears,
    serviceAreas: providerProfile.serviceAreas,
    inspectionFee: providerProfile.inspectionFee,
    verificationStatus: providerProfile.verificationStatus,
    availability: providerProfile.availability,
    profileImage: providerProfile.profileImage,
    averageRating: providerProfile.averageRating,
    reviewsCount: providerProfile.reviewsCount,
    services: providerProfile.serviceIds,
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

  return {
    requests: {
      pending: pendingCount,
      active: activeCount,
      completed: completedCount,
      rejected: rejectedCount,
      cancelled: cancelledCount,
      total: pendingCount + activeCount + completedCount + rejectedCount + cancelledCount
    },
    rating: {
      averageRating: providerProfile?.averageRating || 0,
      reviewsCount: providerProfile?.reviewsCount || 0
    }
  };
};

const getIncomingRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: 'PENDING' 
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    ServiceRequest.countDocuments({ providerId, status: 'PENDING' })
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

const getActiveRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    })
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

const getCompletedRequests = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const skip = (page - 1) * limit;

  const [requests, total] = await Promise.all([
    ServiceRequest.find({ 
      providerId, 
      status: { $in: ['COMPLETED', 'RATED'] }
    })
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name nameEn icon')
      .sort({ completedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    ServiceRequest.countDocuments({ 
      providerId, 
      status: { $in: ['COMPLETED', 'RATED'] }
    })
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

const getRecentReviews = async (providerId, query = {}) => {
  const { page = 1, limit = 10 } = query;
  const skip = (page - 1) * limit;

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
      .limit(parseInt(limit)),
    Review.countDocuments({ providerId })
  ]);

  return {
    reviews,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

// Public search: only approved + active providers (spec: GET /api/providers)
const searchProviders = async (query = {}) => {
  const { serviceId, availability, search, minRating, sort, page = 1, limit = 12 } = query;
  const User = require('../models/User');

  const profileFilter = { verificationStatus: 'approved' };
  if (serviceId) profileFilter.serviceIds = serviceId;
  if (availability) profileFilter.availability = availability;
  if (minRating) profileFilter.averageRating = { $gte: parseFloat(minRating) };

  let sortObj = { averageRating: -1 };
  if (sort === 'fee_asc') sortObj = { inspectionFee: 1 };
  else if (sort === 'fee_desc') sortObj = { inspectionFee: -1 };
  else if (sort === 'experience') sortObj = { experienceYears: -1 };
  else if (sort === 'rating') sortObj = { averageRating: -1 };

  const pageNum = Math.max(parseInt(page) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit) || 12, 1), 50);
  const skip = (pageNum - 1) * limitNum;

  let profiles = await ProviderProfile.find(profileFilter)
    .populate({ path: 'userId', select: 'name phone email role status createdAt' })
    .populate('serviceIds', 'name nameEn description descriptionEn icon isActive')
    .sort(sortObj)
    .lean();

  // Only active provider users
  profiles = profiles.filter(p => p.userId && p.userId.role === 'provider' && p.userId.status === 'active');

  // Text search on provider name / service areas
  if (search) {
    const s = search.trim();
    profiles = profiles.filter(p =>
      (p.userId.name && p.userId.name.includes(s)) ||
      (p.serviceAreas || []).some(a => a.includes(s))
    );
  }

  const total = profiles.length;
  const paged = profiles.slice(skip, skip + limitNum);

  const providers = paged.map(pp => ({
    id: pp.userId._id.toString(),
    _id: pp.userId._id.toString(),
    name: pp.userId.name,
    phone: pp.userId.phone,
    bio: pp.bio,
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
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [reviews, total] = await Promise.all([
    Review.find({ providerId })
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean(),
    Review.countDocuments({ providerId })
  ]);
  return {
    reviews,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit)) || 1
    }
  };
};

// مديونية الفني لدى المنصة (عمولات الكاش غير المسددة)
const getMyDebt = async (providerId) => {
  const ProviderLedger = require('../models/ProviderLedger');
  const [entries, agg] = await Promise.all([
    ProviderLedger.find({ providerId }).sort({ createdAt: -1 }).lean(),
    ProviderLedger.aggregate([
      { $match: { providerId: require('mongoose').Types.ObjectId.createFromHexString(String(providerId)), status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ])
  ]);
  return { totalPending: (agg[0] && agg[0].total) || 0, entries };
};

module.exports = {
  getProviderById,
  getMyProfile,
  submitVerificationDocs,
  getMyDebt,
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
