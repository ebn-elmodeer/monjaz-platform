// تصنيف "الأعلى تقييمًا" (توب بروفايدر) + متوسط سرعة الرد — زي Upwork
const ProviderProfile = require('../models/ProviderProfile');
const ServiceRequest = require('../models/ServiceRequest');
const Dispute = require('../models/Dispute');

const MIN_RATING = 4.5;
const MIN_REVIEWS = 5;
const MIN_COMPLETED = 10;

const refreshTopBadge = async (providerUserId) => {
  const profile = await ProviderProfile.findOne({ userId: providerUserId });
  if (!profile) return null;

  const completed = await ServiceRequest.countDocuments({
    providerId: providerUserId,
    status: { $in: ['COMPLETED', 'RATED'] },
  });

  // أي نزاع مفتوح على طلبات الفني يمنع الشارة
  const reqIds = await ServiceRequest.find({ providerId: providerUserId }).select('_id').lean();
  const openDisputes = await Dispute.countDocuments({
    status: 'open',
    requestId: { $in: reqIds.map((r) => r._id) },
  });

  profile.completedJobs = completed;
  profile.topProvider =
    profile.verificationStatus === 'approved' &&
    (profile.averageRating || 0) >= MIN_RATING &&
    (profile.reviewsCount || 0) >= MIN_REVIEWS &&
    completed >= MIN_COMPLETED &&
    openDisputes === 0;
  await profile.save();
  return profile.topProvider;
};

/// يُنادى بعد كل قبول/اعتذار لتحديث متوسط زمن الرد (من حجز الكشف للرد الفعلي)
const recordResponse = async (providerUserId, request) => {
  try {
    const heldAt = request.inspectionHeldAt;
    if (!heldAt) return;
    const now = new Date();
    const minutes = Math.max(0, Math.round((now - new Date(heldAt)) / 60000));
    const profile = await ProviderProfile.findOne({ userId: providerUserId });
    if (!profile) return;
    const current = profile.avgResponseMinutes || 0;
    const responses = profile.responseSamples || 0;
    profile.avgResponseMinutes = Math.round((current * responses + minutes) / (responses + 1));
    profile.responseSamples = responses + 1;
    await profile.save();
  } catch (_) {}
};

module.exports = { refreshTopBadge, recordResponse, MIN_RATING, MIN_REVIEWS, MIN_COMPLETED };
