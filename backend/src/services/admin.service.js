const User = require('../models/User');
const ProviderProfile = require('../models/ProviderProfile');
const ServiceRequest = require('../models/ServiceRequest');
const Review = require('../models/Review');

const getDashboardStats = async () => {
  const [
    totalUsers,
    totalCustomers,
    totalProviders,
    totalAdmins,
    pendingVerifications,
    approvedProviders,
    rejectedProviders,
    totalRequests,
    pendingRequests,
    activeRequests,
    completedRequests,
    rejectedRequests,
    cancelledRequests,
    totalReviews
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'provider' }),
    User.countDocuments({ role: 'admin' }),
    ProviderProfile.countDocuments({ verificationStatus: 'pending' }),
    ProviderProfile.countDocuments({ verificationStatus: 'approved' }),
    ProviderProfile.countDocuments({ verificationStatus: 'rejected' }),
    ServiceRequest.countDocuments({}),
    ServiceRequest.countDocuments({ status: 'PENDING' }),
    ServiceRequest.countDocuments({ status: { $in: ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] } }),
    ServiceRequest.countDocuments({ status: { $in: ['COMPLETED', 'RATED'] } }),
    ServiceRequest.countDocuments({ status: 'REJECTED' }),
    ServiceRequest.countDocuments({ status: 'CANCELLED' }),
    Review.countDocuments({})
  ]);

  return {
    users: {
      total: totalUsers,
      customers: totalCustomers,
      providers: totalProviders,
      admins: totalAdmins
    },
    providers: {
      pendingVerification: pendingVerifications,
      approved: approvedProviders,
      rejected: rejectedProviders
    },
    requests: {
      total: totalRequests,
      pending: pendingRequests,
      active: activeRequests,
      completed: completedRequests,
      rejected: rejectedRequests,
      cancelled: cancelledRequests
    },
    reviews: {
      total: totalReviews
    }
  };
};

const getUsers = async (query = {}) => {
  const { page = 1, limit = 20, role, status, search } = query;
  const filter = {};

  if (role) filter.role = role;
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const limitNum = parseInt(limit);

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    User.countDocuments(filter)
  ]);

  return {
    users,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limitNum)
    }
  };
};

const getUserById = async (id) => {
  const user = await User.findById(id).select('-passwordHash');
  if (!user) return null;
  return user;
};

const updateUserStatus = async (id, status) => {
  const user = await User.findByIdAndUpdate(
    id,
    { $set: { status } },
    { new: true, runValidators: true }
  ).select('-passwordHash');
  return user;
};

const getProviders = async (query = {}) => {
  const { page = 1, limit = 20, verificationStatus, search } = query;
  const filter = {};

  if (verificationStatus) filter.verificationStatus = verificationStatus;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } }
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const limitNum = parseInt(limit);

  const [providers, total] = await Promise.all([
    ProviderProfile.find(filter)
      .populate('userId', 'name phone email status role')
      .populate('serviceIds', 'name icon isActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    ProviderProfile.countDocuments(filter)
  ]);

  // Filter to only include actual providers (role=provider)
  const validProviders = providers.filter(p => p.userId && p.userId.role === 'provider');

  return {
    providers: validProviders,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit))
    }
  };
};

const getProviderById = async (id) => {
  const providerProfile = await ProviderProfile.findOne({ userId: id })
    .populate('userId', 'name phone email status role')
    .populate('serviceIds', 'name description icon isActive');

  if (!providerProfile) return null;

  const user = await User.findById(id).select('-passwordHash');
  if (!user || user.role !== 'provider') return null;

  return {
    user,
    providerProfile
  };
};

const updateProviderVerification = async (id, verificationStatus) => {
  const providerProfile = await ProviderProfile.findOneAndUpdate(
    { userId: id },
    { $set: { verificationStatus } },
    { new: true, runValidators: true }
  ).populate('serviceIds', 'name icon isActive');

  if (!providerProfile) return null;

  const user = await User.findById(id).select('-passwordHash');
  if (!user || user.role !== 'provider') return null;

  return {
    user,
    providerProfile
  };
};

module.exports = {
  getDashboardStats,
  getUsers,
  getUserById,
  updateUserStatus,
  getProviders,
  getProviderById,
  updateProviderVerification
};