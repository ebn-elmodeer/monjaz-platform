const User = require('../models/User');
const ProviderProfile = require('../models/ProviderProfile');
const ServiceRequest = require('../models/ServiceRequest');
const Review = require('../models/Review');
const OtpCode = require('../models/OtpCode');
const cache = require('../utils/cache');

const STATS_KEY = 'admin:stats';

const getDashboardStats = async () => {
  // 14 عدًا متوازيًا — كاش 20 ثانية يمتص تحديثات اللوحة المتكررة
  const hit = cache.get(STATS_KEY);
  if (hit) return hit;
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

  const stats = {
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
  cache.set(STATS_KEY, stats, 20 * 1000);
  return stats;
};

const getUsers = async (query = {}) => {
  const { page = 1, limit = 20, role, status, search } = query;
  const { clampLimit, clampPage, cleanSearch, escapeRegex, allowOne } = require('../utils/security');
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};

  const safeRole = allowOne(role, ['customer', 'provider', 'admin']);
  if (safeRole) filter.role = safeRole;
  const safeStatus = allowOne(status, ['active', 'pending', 'suspended']);
  if (safeStatus) filter.status = safeStatus;
  const q = cleanSearch(search);
  if (q) {
    const safe = escapeRegex(q);
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { phone: { $regex: safe, $options: 'i' } },
      { email: { $regex: safe, $options: 'i' } }
    ];
  }

  const skip = (safePage - 1) * safeLimit;
  const limitNum = safeLimit;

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
      page: safePage,
      limit: safeLimit,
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

// حذف نهائي (للعملاء/الفنيين فقط — ولا يمكن حذف الأدمن)
const deleteUser = async (id) => {
  const target = await User.findById(id).select('_id role status').lean();
  if (!target) throw new Error('المستخدم غير موجود');
  if (target.role === 'admin') throw new Error('لا يمكن حذف حساب الأدمن');
  const ServiceRequest = require('../models/ServiceRequest');
  const uid = target._id;
  // متطلبات: ممنوع إذا فيه طلبات نشطة أو مبالغ معلقة
  const [activeReq, pendingPay] = await Promise.all([
    ServiceRequest.countDocuments({
      $or: [{ customerId: uid }, { providerId: uid }],
      status: { $in: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED'] }
    }),
    ServiceRequest.countDocuments({
      $or: [{ customerId: uid }, { providerId: uid }],
      paymentStatus: { $in: ['awaiting_confirm', 'held'] }
    }),
  ]);
  if (activeReq > 0) throw new Error('لا يمكن الحذف — توجد طلبات نشطة لهذا المستخدم');
  if (pendingPay > 0) throw new Error('لا يمكن الحذف — توجد مبالغ محتجزة أو بانتظار التأكيد');
  const ProviderProfile = require('../models/ProviderProfile');
  const Attendance = require('../models/Attendance');
  const Notification = require('../models/Notification');
  const Review = require('../models/Review');
  const Conversation = require('../models/Conversation');
  const Message = require('../models/Message');
  const ProviderLedger = require('../models/ProviderLedger');
  const convs = await Conversation.find({ $or: [{ customerId: uid }, { providerId: uid }] }).select('_id').lean();
  const convIds = convs.map(c => c._id);
  const ops = [
    ProviderProfile.deleteMany({ userId: uid }),
    Attendance.deleteMany({ providerId: uid }),
    Notification.deleteMany({ userId: uid }),
    Review.deleteMany({ $or: [{ customerId: uid }, { providerId: uid }] }),
    ProviderLedger.deleteMany({ providerId: uid }),
  ];
  if (convIds.length) {
    ops.push(Message.deleteMany({ conversationId: { $in: convIds } }));
    ops.push(Conversation.deleteMany({ _id: { $in: convIds } }));
  }
  await Promise.all(ops);
  await User.findByIdAndDelete(uid);
  return { deleted: true };
};

const getProviders = async (query = {}) => {
  const { page = 1, limit = 20, verificationStatus, search } = query;
  const { clampLimit, clampPage, cleanSearch, escapeRegex, allowOne } = require('../utils/security');
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};

  const safeVerification = allowOne(verificationStatus, ['pending', 'approved', 'rejected']);
  if (safeVerification) filter.verificationStatus = safeVerification;
  // الاسم والهاتف موجودين على User مش ProviderProfile — نفلتر المستخدمين أولًا
  // ده كمان بيصحّح الـ pagination (كان بيعمل filter بعد الـ skip)
  const userFilter = { role: 'provider' };
  const q = cleanSearch(search);
  if (q) {
    const safe = escapeRegex(q);
    userFilter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { phone: { $regex: safe, $options: 'i' } }
    ];
  }
  const matchingUsers = await User.find(userFilter).select('_id').lean();
  filter.userId = { $in: matchingUsers.map(u => u._id) };

  const skip = (safePage - 1) * safeLimit;
  const limitNum = safeLimit;

  const [providers, total] = await Promise.all([
    ProviderProfile.find(filter)
      .populate('userId', 'name phone email status role')
      .populate('serviceIds', 'name nameEn icon isActive')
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
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const getProviderById = async (id) => {
  const providerProfile = await ProviderProfile.findOne({ userId: id })
    .populate('userId', 'name phone email status role')
    .populate('serviceIds', 'name nameEn description descriptionEn icon isActive');

  if (!providerProfile) return null;

  const user = await User.findById(id).select('-passwordHash');
  if (!user || user.role !== 'provider') return null;

  return {
    user,
    providerProfile
  };
};

const updateProviderVerification = async (id, verificationStatus, extra = {}) => {
  // الاعتماد يشترط صورة شخصية للفني — ممنوع بروفايل باسم بس
  if (verificationStatus === 'approved') {
    const prof = await ProviderProfile.findOne({ userId: id }).select('profileImage').lean();
    if (!prof || !prof.profileImage) {
      throw new Error('لا يمكن الاعتماد بدون صورة شخصية للفني — اطلب منه رفع صورته أولًا');
    }
  }
  const update = { verificationStatus };
  if (extra.verificationNotes !== undefined) update.verificationNotes = String(extra.verificationNotes || '').slice(0, 500);
  if (verificationStatus === 'rejected') {
    update.rejectionReason = String(extra.rejectionReason || 'البيانات غير مكتملة أو غير واضحة').slice(0, 500);
    update.verifiedAt = undefined;
  } else {
    update.rejectionReason = '';
    update.verifiedAt = new Date();
  }
  const providerProfile = await ProviderProfile.findOneAndUpdate(
    { userId: id },
    { $set: update },
    { new: true, runValidators: true }
  ).populate('serviceIds', 'name nameEn icon isActive');

  if (!providerProfile) return null;

  const user = await User.findById(id).select('-passwordHash');
  if (!user || user.role !== 'provider') return null;

  // تفعيل حساب الفني عند الاعتماد حتى يستقبل طلبات
  if (verificationStatus === 'approved' && user.status !== 'active') {
    user.status = 'active';
    await user.save();
  }

  return {
    user: user.toObject ? user.toObject() : user,
    providerProfile
  };
};

// سجل حضور الفنيين — فلترة باليوم اختياري (YYYY-MM-DD)
const getAttendance = async (query = {}) => {
  const Attendance = require('../models/Attendance');
  const { clampLimit, clampPage } = require('../utils/security');
  const { page = 1, limit = 20, day } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) filter.day = day;
  const skip = (safePage - 1) * safeLimit;
  const [records, total, presentToday] = await Promise.all([
    Attendance.find(filter)
      .populate('providerId', 'name phone')
      .sort({ day: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Attendance.countDocuments(filter),
    Attendance.countDocuments({ day: new Date().toISOString().slice(0, 10) })
  ]);
  return {
    records,
    presentToday,
    pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) || 1 }
  };
};

// دفتر المديونية: عمولات الكاش المستحقة على الفنيين
const getLedger = async (query = {}) => {  const ProviderLedger = require('../models/ProviderLedger');
  const { clampLimit, clampPage, allowOne } = require('../utils/security');
  const { page = 1, limit = 20, providerId, status } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {};
  let providerObjectId;
  if (providerId) {
    try { providerObjectId = require('mongoose').Types.ObjectId.createFromHexString(String(providerId)); }
    catch (e) { throw new Error('معرف مقدم الخدمة غير صحيح'); }
    filter.providerId = providerObjectId;
  }
  const safeStatus = allowOne(status, ['pending', 'awaiting_confirm', 'paid']);
  if (safeStatus) filter.status = safeStatus;
  const skip = (safePage - 1) * safeLimit;
  const [entries, total, pendingTotal] = await Promise.all([
    ProviderLedger.find(filter)
      .populate('providerId', 'name phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    ProviderLedger.countDocuments(filter),
    ProviderLedger.aggregate([
      { $match: { status: 'pending', ...(providerObjectId ? { providerId: providerObjectId } : {}) } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ])
  ]);
  return {
    entries,
    pendingTotal: (pendingTotal[0] && pendingTotal[0].total) || 0,
    pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) || 1 }
  };
};

// الأدمن يؤكد سداد الفني (كل البنود المعلقة بإيصال) — بعد مراجعة الإيصال
const confirmDebtPayment = async (providerId) => {
  const ProviderLedger = require('../models/ProviderLedger');
  const Notification = require('../models/Notification');
  const pendings = await ProviderLedger.find({ providerId, status: 'awaiting_confirm' });
  if (!pendings.length) throw new Error('لا يوجد سداد بانتظار التأكيد لهذا الفني');
  const total = pendings.reduce((s, e) => s + (e.amount || 0), 0);
  await ProviderLedger.updateMany({ providerId, status: 'awaiting_confirm' }, { $set: { status: 'paid', paidAt: new Date() } });
  await Notification.create({
    userId: providerId, type: 'DEBT_SETTLED', title: 'تم تأكيد سدادك ✓',
    message: `اعتمدت الإدارة إيصالك — سددت ${total} ج.م ورصيدك صفر.`,
    relatedRequestId: pendings[0].requestId
  });
  return { total, count: pendings.length };
};

// الأدمن يرفض الإيصال — ترجع البنود مستحقة مع السبب
const rejectDebtPayment = async (providerId, reason) => {
  const ProviderLedger = require('../models/ProviderLedger');
  const Notification = require('../models/Notification');
  const pendings = await ProviderLedger.find({ providerId, status: 'awaiting_confirm' });
  if (!pendings.length) throw new Error('لا يوجد سداد بانتظار المراجعة لهذا الفني');
  await ProviderLedger.updateMany({ providerId, status: 'awaiting_confirm' }, { $set: { status: 'pending', receipt: '' } });
  await Notification.create({
    userId: providerId, type: 'DEBT_REJECTED', title: 'إيصال السداد مرفوض',
    message: `رُفض إيصالك. السبب: ${String(reason || 'الإيصال غير واضح').slice(0, 200)} — حول وارفع إيصالًا صحيحًا.`,
    relatedRequestId: pendings[0].requestId
  });
  return { count: pendings.length };
};

// الأدمن يسجل سداد الفني لمديونيته (تحويل يدوي لمحفظة المنصة)
const settleDebt = async (id, notes) => {
  const ProviderLedger = require('../models/ProviderLedger');
  const Notification = require('../models/Notification');
  const entry = await ProviderLedger.findById(id);
  if (!entry) return null;
  if (entry.status === 'paid') throw new Error('هذه المديونية مسددة بالفعل');
  entry.status = 'paid';
  entry.paidAt = new Date();
  if (notes) entry.notes = String(notes).slice(0, 500);
  await entry.save();
  await Notification.create({
    userId: entry.providerId, type: 'DEBT_SETTLED', title: 'تم تسجيل سدادك',
    message: `تم تسجيل سداد عمولة ${entry.amount} ج.م — رصيدك لدى المنصة صفر.`,
    relatedRequestId: entry.requestId
  });
  return entry;
};

// رموز التحقق النشطة — الدعم يقرأ الكود ويرسله للعميل عبر واتساب (بدون أي خدمة مدفوعة)
const listActiveOtps = async () => {
  return OtpCode.find({ used: false, expiresAt: { $gt: new Date() } })
    .select('phone code expiresAt attempts createdAt')
    .sort({ createdAt: -1 })
    .lean();
};

// إبطال كل رموز الهاتف (مثلًا لو العميل طلب إلغاء الرمز)
const invalidateOtp = async (phone) => {
  return OtpCode.updateMany(
    { phone, used: false },
    { $set: { used: true, expiresAt: new Date() } }
  );
};

module.exports = {
  getDashboardStats,
  getUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
  getProviders,
  getProviderById,
  updateProviderVerification,
  getAttendance,
  getLedger,
  settleDebt,
  confirmDebtPayment,
  rejectDebtPayment,
  listActiveOtps,
  invalidateOtp
};
