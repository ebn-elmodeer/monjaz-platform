const mongoose = require('mongoose');

const providerProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  bio: {
    type: String,
    trim: true,
    maxlength: [500, 'Bio cannot exceed 500 characters'],
    default: ''
  },
  // المهنة/التخصص بحرية الفني — مش مقتصر على خدمات المنصة
  profession: {
    type: String,
    trim: true,
    maxlength: [120, 'Profession cannot exceed 120 characters'],
    default: ''
  },
  experienceYears: {
    type: Number,
    required: [true, 'Experience years is required'],
    min: [0, 'Experience years cannot be negative']
  },
  serviceIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true
  }],
  serviceAreas: [{
    type: String,
    required: true,
    trim: true
  }],
  inspectionFee: {
    type: Number,
    required: [true, 'Inspection fee is required'],
    min: [0, 'Inspection fee cannot be negative']
  },
  // إعدادات الاستشارة أونلاين: السعر والمدة الافتراضية المستخدمة عند اقتراح ميتنج جديد
  consultationPrice: {
    type: Number,
    default: 50,
    min: [0, 'Consultation price cannot be negative']
  },
  consultationDuration: {
    type: Number,
    default: 60,
    min: [15, 'Consultation duration cannot be less than 15 minutes'],
    max: [480, 'Consultation duration cannot exceed 480 minutes']
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  // --- توثيق الفني (فريلانس ستايل) — حساسة: للأدمن والفني فقط ---
  nationalId: {
    type: String,
    trim: true,
    default: '',
    match: [/^[0-9]{14}$/, 'الرقم القومي يجب أن يكون 14 رقمًا']
  },
  idFrontImage: {
    type: String,
    default: ''
  },
  idBackImage: {
    type: String,
    default: ''
  },
  selfieWithId: {
    type: String,
    default: ''
  },
  portfolioImages: [{
    type: String,
    trim: true
  }],
  walletType: {
    type: String,
    enum: ['vodafone_cash', 'orange_cash', 'etisalat_cash', 'instapay', 'fawry', 'other'],
    default: 'vodafone_cash'
  },
  walletNumber: {
    type: String,
    trim: true,
    default: ''
  },
  verificationNotes: {
    type: String,
    trim: true,
    maxlength: [500, 'ملاحظات التحقق لا تتجاوز 500 حرف'],
    default: ''
  },
  rejectionReason: {
    type: String,
    trim: true,
    maxlength: [500, 'سبب الرفض لا يتجاوز 500 حرف'],
    default: ''
  },
  verifiedAt: {
    type: Date
  },
  availability: {
    type: String,
    enum: ['available', 'busy', 'unavailable'],
    default: 'available'
  },
  // الجدول الأسبوعي للفني — كل يوم فيه وقت متاح + تفعيل/تعطيل
  // day: 0=الأحد … 6=السبت (معيار JS Date.getDay)
  weeklySchedule: [{
    day: { type: Number, min: 0, max: 6, required: true },
    from: { type: String, match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'صيغة الوقت غير صحيحة (HH:MM)'], default: '09:00' },
    to: { type: String, match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'صيغة الوقت غير صحيحة (HH:MM)'], default: '17:00' },
    available: { type: Boolean, default: true }
  }],
  profileImage: {
    type: String
  },
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewsCount: {
    type: Number,
    default: 0
  },
  // أداء الفني: شارة الأعلى تقييمًا + سرعة الرد + عدد الشغلات المكتملة
  topProvider: { type: Boolean, default: false },
  completedJobs: { type: Number, default: 0 },
  avgResponseMinutes: { type: Number, default: 0 },
  responseSamples: { type: Number, default: 0 }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

providerProfileSchema.index({ verificationStatus: 1 });
providerProfileSchema.index({ serviceIds: 1 });
// البحث والنخبة: معتمدون مرتبون بالتقييم/الخبرة
providerProfileSchema.index({ verificationStatus: 1, averageRating: -1 });
providerProfileSchema.index({ verificationStatus: 1, experienceYears: -1 });

providerProfileSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

providerProfileSchema.set('toJSON', { virtuals: true });
providerProfileSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('ProviderProfile', providerProfileSchema);