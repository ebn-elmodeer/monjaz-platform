const User = require('../models/User');
const ProviderProfile = require('../models/ProviderProfile');
const Service = require('../models/Service');
const { hashPassword, comparePassword } = require('../utils/password');
const { generateToken } = require('../utils/jwt');

const registerCustomer = async (userData) => {
  const { name, phone, email, password, firebaseToken } = userData;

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

  // توثيق الرقم عبر Firebase (إجباري لو REQUIRE_PHONE_VERIFICATION=true)
  const { verifyPhoneToken, normalizeEgPhone } = require('../utils/firebase');
  let phoneVerified = false;
  if (firebaseToken) {
    const verifiedPhone = await verifyPhoneToken(firebaseToken);
    if (normalizeEgPhone(verifiedPhone) !== normalizeEgPhone(phone)) {
      throw new Error('الكود يخص رقمًا مختلفًا عن رقم التسجيل');
    }
    phoneVerified = true;
  } else if (process.env.REQUIRE_PHONE_VERIFICATION === 'true') {
    throw new Error('وثّق رقم هاتفك برمز SMS أولًا');
  }

  const user = await User.create({
    name,
    phone,
    email: email || undefined,
    passwordHash,
    role: 'customer',
    status: 'active',
    phoneVerified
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
  const { name, phone, email, password, experienceYears, serviceIds, serviceAreas, inspectionFee, bio, nationalId, walletType, walletNumber, firebaseToken } = userData;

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
  const services = await Service.find({ _id: { $in: serviceIds }, isActive: true });
  if (services.length !== serviceIds.length) {
    throw new Error('بعض الخدمات المحددة غير موجودة أو غير مفعلة');
  }

  // توثيق الرقم عبر Firebase (نفس قواعد العميل)
  const { verifyPhoneToken: __vpt, normalizeEgPhone: __nrm } = require('../utils/firebase');
  let __verified = false;
  if (userData.firebaseToken) {
    const __vp = await __vpt(userData.firebaseToken);
    if (__nrm(__vp) !== __nrm(phone)) {
      throw new Error('الكود يخص رقمًا مختلفًا عن رقم التسجيل');
    }
    __verified = true;
  } else if (process.env.REQUIRE_PHONE_VERIFICATION === 'true') {
    throw new Error('وثّق رقم هاتفك برمز SMS أولًا');
  }

  const user = await User.create({
    name,
    phone,
    email: email || undefined,
    passwordHash,
    role: 'provider',
    status: 'pending',
    phoneVerified: __verified
  });

  await ProviderProfile.create({
    userId: user._id,
    bio: bio || '',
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