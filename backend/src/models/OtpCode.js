const mongoose = require('mongoose');

// رموز التحقق (OTP) — محفوظة في MongoDB بدل الذاكرة عشان ما تضيعش عند إعادة تشغيل السيرفر
// الدعم يقرأ الرمز النشط من لوحة الأدمن ويرسله للعميل عبر واتساب (قناة مجانية)
const otpCodeSchema = new mongoose.Schema({
  phone: {
    type: String,
    required: true,
    index: true
  },
  code: {
    type: String,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true
  },
  attempts: {
    type: Number,
    default: 0
  },
  used: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

// فهرس مركّب لتسريع البحث عن أحدث رمز نشط لرقم معيّن
otpCodeSchema.index({ phone: 1, expiresAt: 1 });

// TTL: MongoDB يمسح الرموز المنتهية تلقائيًا (expireAfterSeconds: 0)
otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('OtpCode', otpCodeSchema);
