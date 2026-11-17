const mongoose = require('mongoose');

// كوبونات الخصم — للتسويق واكتساب عملاء جدد
const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
    minlength: 3,
    maxlength: 32
  },
  type: {
    type: String,
    enum: ['percent', 'flat'],
    required: true
  },
  // percent: نسبة مئوية من 1 إلى 100 | flat: مبلغ ثابت بالجنيه
  value: {
    type: Number,
    required: true,
    min: 0
  },
  // الحد الأقصى لاستخدام الكوبون عبر كل العملاء (0 = بلا حد)
  maxUses: {
    type: Number,
    default: 1,
    min: 0
  },
  usedCount: {
    type: Number,
    default: 0,
    min: 0
  },
  expiresAt: {
    type: Date
  },
  isActive: {
    type: Boolean,
    default: true
  },
  // نوع الخصم: على رسوم الكشف أو على سعر الشغل أو على الاثنين
  appliesTo: {
    type: String,
    enum: ['inspectionFee', 'job', 'all'],
    default: 'all'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // كوبون حصري للمشتركين فقط
  subscriberOnly: { type: Boolean, default: false }
}, { timestamps: true });

couponSchema.index({ isActive: 1, expiresAt: 1 });

module.exports = mongoose.model('Coupon', couponSchema);
