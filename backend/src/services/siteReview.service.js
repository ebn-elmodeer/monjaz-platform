const SiteReview = require('../models/SiteReview');

// رأي واحد لكل حساب — التعديل مسموح لصاحبه
const upsertReview = async (userId, rating, comment) => {
  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) {
    throw new Error('التقييم يجب أن يكون رقمًا صحيحًا بين 1 و 5');
  }
  return await SiteReview.findOneAndUpdate(
    { userId },
    { $set: { rating: r, comment: String(comment || '').slice(0, 500) } },
    { new: true, upsert: true, runValidators: true }
  );
};

const listPublic = async (limit = 12) => {
  const n = Math.min(Math.max(parseInt(limit) || 12, 1), 50);
  const [reviews, total, agg] = await Promise.all([
    SiteReview.find({ isVisible: true })
      .populate('userId', 'name role')
      .sort({ createdAt: -1 })
      .limit(n)
      .lean(),
    SiteReview.countDocuments({ isVisible: true }),
    SiteReview.aggregate([
      { $match: { isVisible: true } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ])
  ]);
  return {
    reviews,
    total,
    average: agg[0] ? Number(agg[0].avg.toFixed(1)) : 0,
    count: agg[0] ? agg[0].count : 0
  };
};

const adminList = async (query = {}) => {
  const { clampLimit, clampPage } = require('../utils/security');
  const { page = 1, limit = 20 } = query;
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const skip = (safePage - 1) * safeLimit;
  const [reviews, total] = await Promise.all([
    SiteReview.find({})
      .populate('userId', 'name phone role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    SiteReview.countDocuments({})
  ]);
  return {
    reviews,
    pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) || 1 }
  };
};

const setVisibility = async (id, isVisible) => {
  const review = await SiteReview.findByIdAndUpdate(
    id,
    { $set: { isVisible: !!isVisible } },
    { new: true }
  );
  return review;
};

module.exports = { upsertReview, listPublic, adminList, setVisibility };
