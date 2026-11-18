const User = require('../models/User');
const ProviderProfile = require('../models/ProviderProfile');
const Service = require('../models/Service');
const { hashPassword, comparePassword } = require('../utils/password');
const { generateToken } = require('../utils/jwt');

const registerCustomer = async (userData) => {
  const { name, phone, email, password } = userData;

  const existingUser = await User.findOne({ phone });
  if (existingUser) {
    throw new Error('رقم الهاتف مستخدم بالفعل');
  }

  if (email) {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      throw new Error('البريد الإلكتروني مستخدم بالفعل');
    }
  }

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    name,
    phone,
    email: email || undefined,
    passwordHash,
    role: 'customer',
    status: 'active',
    phoneVerified: false
  });

  const token = generateToken({ userId: user._id, role: user.role });

  // Explicitly remove passwordHash from response
  const userObj = user.toObject();
  delete userObj.passwordHash;

  return {
    user: userObj,
    token
  };
};

const registerProvider = async (userData) => {
  const { name, phone, email, password, experienceYears, serviceIds, serviceAreas, inspectionFee, bio, profession, nationalId, walletType, walletNumber } = userData;

  const existingUser = await User.findOne({ phone });
  if (existingUser) {
    throw new Error('رقم الهاتف مستخدم بالفعل');
  }

  if (email) {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      throw new Error('البريد الإلكتروني مستخدم بالفعل');
    }
  }

  const passwordHash = await hashPassword(password);

  // Validate that all serviceIds exist and are active
  // المهنة الحرة قد تُرسل بدون serviceIds — نعتبرها قائمة فارغة بدل ما نرمي 500
  const ids = Array.isArray(serviceIds) ? serviceIds : [];
  const services = ids.length ? await Service.find({ _id: { $in: ids }, isActive: true }) : [];
  if (services.length !== new Set(ids.map(String)).size) {
    throw new Error('بعض الخدمات المحددة غير موجودة أو غير مفعلة');
  }

  const user = await User.create({
    name,
    phone,
    email: email || undefined,
    passwordHash,
    role: 'provider',
    status: 'pending',
    phoneVerified: false
  });

  await ProviderProfile.create({
    userId: user._id,
    bio: bio || '',
    profession: String(profession || '').trim().slice(0, 120),
    experienceYears,
    serviceIds,
    serviceAreas,
    inspectionFee,
    nationalId: nationalId || '',
    walletType: walletType || 'vodafone_cash',
    walletNumber: walletNumber || '',
    verificationStatus: 'pending',
    availability: 'available'
  });

  const token = generateToken({ userId: user._id, role: user.role });

  // Explicitly remove passwordHash from response
  const userObj = user.toObject();
  delete userObj.passwordHash;

  return {
    user: userObj,
    token
  };
};

const login = async (phone, password) => {
  const user = await User.findOne({ phone }).select('+passwordHash');
  
  if (!user) {
    throw new Error('رقم الهاتف أو كلمة المرور غير صحيحة');
  }

  const isMatch = await comparePassword(password, user.passwordHash);
  
  if (!isMatch) {
    throw new Error('رقم الهاتف أو كلمة المرور غير صحيحة');
  }

  if (user.status === 'suspended') {
    throw new Error('الحساب معلق');
  }

  const token = generateToken({ userId: user._id, role: user.role });

  // Explicitly remove passwordHash from response
  const userObj = user.toObject();
  delete userObj.passwordHash;

  return {
    user: userObj,
    token
  };
};

const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  
  if (!user) {
    throw new Error('المستخدم غير موجود');
  }

  return user.toObject();
};

module.exports = {
  registerCustomer,
  registerProvider,
  login,
  getCurrentUser
};