const User = require('../models/User');
const Notification = require('../models/Notification');
const { getFileUrl } = require('../middleware/upload.middleware');

// الاشتراك الشهري للعملاء (مرحلة النمو: الموقع فري + ميزة مدفوعة)
// السعر: 500 ج/شهر — المزايا: طلبات مستعجلة بأولوية تلقائية + فلتر نخبة الفنيين (الأعلى كفاءة وخبرة)
const SUBSCRIPTION_PRICE = 500;
const SUBSCRIPTION_DAYS = 30;

const refreshStatus = async (user) => {
  if (user.subscription && user.subscription.status === 'active' && user.subscription.expiresAt &&
      new Date() > new Date(user.subscription.expiresAt)) {
    user.subscription.status = 'expired';
    await user.save();
    await Notification.create({
      userId: user._id, type: 'SUBSCRIPTION_EXPIRED', title: 'انتهى اشتراكك',
      message: 'انتهى اشتراكك الشهري — جدده من صفحة الاشتراك عشان تفضل أولوية.',
      relatedRequestId: null
    }).catch(() => {});
  }
  return user;
};

const getMySubscription = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new Error('المستخدم غير موجود');
  await refreshStatus(user);
  return {
    status: user.subscription.status,
    plan: user.subscription.plan,
    price: SUBSCRIPTION_PRICE,
    days: SUBSCRIPTION_DAYS,
    startedAt: user.subscription.startedAt,
    expiresAt: user.subscription.expiresAt
  };
};

// العميل يشترك: يحول 500ج لمحفظة المنصة ويرفع الإيصال — بانتظار تأكيد الإدارة
const subscribe = async (userId, filename) => {
  const user = await User.findById(userId);
  if (!user) throw new Error('المستخدم غير موجود');
  if (user.role !== 'customer') throw new Error('الاشتراك للعملاء فقط حاليًا');
  await refreshStatus(user);
  if (user.subscription.status === 'active') throw new Error('اشتراكك شغال بالفعل');
  if (user.subscription.status === 'pending') throw new Error('إيصالك بانتظار تأكيد الإدارة');
  user.subscription.status = 'pending';
  user.subscription.plan = 'monthly';
  user.subscription.price = SUBSCRIPTION_PRICE;
  user.subscription.receipt = getFileUrl(filename);
  await user.save();
  await Notification.create({
    userId: userId, type: 'SUBSCRIPTION_SENT', title: 'إيصال الاشتراك اتبعت',
    message: 'بانتظار تأكيد الإدارة لتفعيل اشتراكك الشهري.',
    relatedRequestId: null
  }).catch(() => {});
  return getMySubscription(userId);
};

// الإدارة تفعل الاشتراك 30 يومًا بعد مراجعة الإيصال
const adminConfirm = async (userId) => {
  const user = await User.findById(userId);
  if (!user) throw new Error('المستخدم غير موجود');
  if (user.subscription.status !== 'pending') throw new Error('لا يوجد اشتراك بانتظار التفعيل');
  const now = new Date();
  user.subscription.status = 'active';
  user.subscription.startedAt = now;
  user.subscription.expiresAt = new Date(now.getTime() + SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000);
  await user.save();
  await Notification.create({
    userId: user._id, type: 'SUBSCRIPTION_ACTIVE', title: 'اشتراكك اتفعل 🎉',
    message: `اشتراكك الشهري شغال 30 يومًا — طلباتك مستعجلة بأولوية وفلتر النخبة مفتوح لك.`,
    relatedRequestId: null
  }).catch(() => {});
  return getMySubscription(userId);
};

const adminList = async (status) => {  const filter = { role: 'customer' };
  if (status) filter['subscription.status'] = status;
  const users = await User.find(filter).select('name phone subscription').sort({ updatedAt: -1 }).lean();
  return users;
};

// الإدارة ترفض إيصال الاشتراك (غير واضح/غير صحيح) — يرجع بلا اشتراك مع إشعار بالسبب
const adminReject = async (userId, reason) => {
  const user = await User.findById(userId);
  if (!user) throw new Error('المستخدم غير موجود');
  if (user.subscription.status !== 'pending') throw new Error('لا يوجد اشتراك بانتظار المراجعة');
  user.subscription.status = 'none';
  user.subscription.receipt = '';
  await user.save();
  await Notification.create({
    userId: user._id, type: 'SUBSCRIPTION_REJECTED', title: 'إيصال الاشتراك مرفوض',
    message: `رُفض إيصال اشتراكك. السبب: ${String(reason || 'الإيصال غير واضح').slice(0, 200)} — ارفع إيصالًا صحيحًا وحاول مجددًا.`,
    relatedRequestId: null
  }).catch(() => {});
  return getMySubscription(userId);
};

// هل العميل مشترك نشط؟ (مع انتهاء كسول) — تُستخدم عند إنشاء الطلب للأولوية التلقائية
const isActiveSubscriber = async (userId) => {
  const user = await User.findById(userId).select('subscription');
  if (!user) return false;
  if (user.subscription.status === 'active' && user.subscription.expiresAt &&
      new Date() > new Date(user.subscription.expiresAt)) {
    user.subscription.status = 'expired';
    await user.save();
    return false;
  }
  return user.subscription.status === 'active';
};

// هل يستحق الأولوية المستعجلة؟ النشط + المنتظر (رفع الإيصال) — عشان مسار: اشترك ← اطلب مستعجل فورًا بدون انتظار الإدارة
const hasUrgentAccess = async (userId) => {
  const user = await User.findById(userId).select('subscription');
  if (!user) return false;
  if (user.subscription.status === 'active') return isActiveSubscriber(userId);
  return user.subscription.status === 'pending';
};

module.exports = {
  SUBSCRIPTION_PRICE,
  SUBSCRIPTION_DAYS,
  getMySubscription,
  subscribe,
  adminConfirm,
  adminReject,
  adminList,
  isActiveSubscriber,
  hasUrgentAccess
};
