const mongoose = require('mongoose');

// تقييم المنصة نفسها من المستخدمين (منفصل عن تقييم الفنيين) — رأي واحد لكل حساب
const siteReviewSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  rating: {
    type: Number,
    required: [true, 'التقييم مطلوب'],
    min: [1, 'التقييم من 1 إلى 5'],
    max: [5, 'التقييم من 1 إلى 5']
  },
  comment: {
    type: String,
    trim: true,
    maxlength: [500, 'التعليق لا يتجاوز 500 حرف'],
    default: ''
  },
  isVisible: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

siteReviewSchema.index({ isVisible: 1, createdAt: -1 });

module.exports = mongoose.model('SiteReview', siteReviewSchema);
