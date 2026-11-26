const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  governorate: {
    type: String,
    required: [true, 'المحافظة مطلوبة'],
    trim: true
  },
  city: {
    type: String,
    required: [true, 'المدينة مطلوبة'],
    trim: true
  },
  area: {
    type: String,
    required: [true, 'المنطقة مطلوبة'],
    trim: true
  },
  street: {
    type: String,
    trim: true
  },
  building: {
    type: String,
    trim: true
  },
  apartment: {
    type: String,
    trim: true
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [200, 'الملاحظات لا يمكن أن تتجاوز 200 حرف']
  }
}, { _id: false });

const preferredTimeSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: [true, 'التاريخ مطلوب']
  },
  timeFrom: {
    type: String,
    required: [true, 'وقت البداية مطلوب'],
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'صيغة الوقت غير صحيحة (HH:MM)']
  },
  timeTo: {
    type: String,
    required: [true, 'وقت النهاية مطلوب'],
    match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'صيغة الوقت غير صحيحة (HH:MM)']
  }
}, { _id: false });

const statusHistorySchema = new mongoose.Schema({
  status: {
    type: String,
    required: true,
    enum: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED', 'RATED', 'REJECTED', 'CANCELLED', 'ESCALATED_TO_ONSITE']
  },
  changedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  changedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const serviceRequestSchema = new mongoose.Schema({
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'معرف العميل مطلوب']
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'معرف مقدم الخدمة مطلوب']
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: [true, 'معرف الخدمة مطلوب']
  },
  description: {
    type: String,
    required: [true, 'وصف المشكلة مطلوب'],
    trim: true,
    maxlength: [1000, 'الوصف لا يمكن أن يتجاوز 1000 حرف']
  },
  images: [{
    type: String,
    trim: true
  }],
  address: {
    type: addressSchema,
    required: [true, 'العنوان مطلوب']
  },
  preferredTime: {
    type: preferredTimeSchema,
    required: [true, 'الوقت المفضل مطلوب']
  },
  inspectionFee: {
    type: Number,
    required: [true, 'رسوم المعاينة مطلوبة'],
    min: [0, 'رسوم المعاينة لا يمكن أن تكون سالبة']
  },
  // نوع الكشف: كشف عن بُعد عبر ميتنج فيديو (افتراضي) أو زيارة ميدانية
  // التحويل للميداني يتم فقط بطلب صريح من العميل ( escalate-inspection ) — المسار الافتراضي عن بُعد
  inspectionType: {
    type: String,
    enum: ['onsite', 'remote'],
    default: 'remote'
  },
  // توثيق تحويل العميل من كشف عن بُعد إلى زيارة ميدانية
  escalatedAt: { type: Date },
  escalationReason: {
    type: String,
    trim: true,
    maxlength: [500, 'سبب التحويل لا يتجاوز 500 حرف'],
    default: ''
  },
  // --- نتيجة الكشف ثم قرار العميل بالاستمرار (بوابة قبل عرض السعر والتنفيذ) ---
  // الفني يسجّل اللي لاقاه والمطلوب إصلاحه، وبعدين العميل يقرر يكمّل معاه ولا لا
  inspectionNote: {
    type: String,
    trim: true,
    maxlength: [2000, 'نتيجة الكشف لا تتجاوز 2000 حرف'],
    default: ''
  },
  inspectionDoneAt: { type: Date },
  customerContinue: {
    type: String,
    enum: ['none', 'yes', 'no'],
    default: 'none'
  },
  customerContinueAt: { type: Date },
  customerContinueNote: {
    type: String,
    trim: true,
    maxlength: [500, 'ملاحظة قرار العميل لا تتجاوز 500 حرف'],
    default: ''
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'wallet'],
    default: 'wallet'
  },
  // --- الطلب المستعجل (ميزة مدفوعة للمنصة) + رسم الإلغاء المتأخر (تعويض الفني) ---
  // --- بنود/مواد إضافية (شفافية وتجنب النزاع) ---
  materialsIncluded: { type: Boolean, default: true }, // السعر المتفق شامل المواد؟
  extraItems: [{
    name: { type: String, trim: true, maxlength: 120 },
    price: { type: Number, min: 0, default: 0 },
    kind: {
      type: String,
      enum: ['provider_sold', 'customer_requested', 'customer_optional'],
      required: true
    },
    receiptImage: { type: String, default: '' },
    paymentReceipt: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'paid', 'confirmed', 'refunded', 'noted'],
      default: 'pending'
    },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    customerNote: { type: String, default: '' },
    adminNote: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
  }],
  isUrgent: {
    type: Boolean,
    default: false
  },
  // أولوية المشتركين في ترتيب الطلبات عند الفني
  priority: { type: Boolean, default: false },
  urgentFee: {
    type: Number,
    default: 0,
    min: 0
  },
  cancelFee: {
    type: Number,
    default: 0,
    min: 0
  },
  // الصافي اللي يرجع للعميل بعد خصم رسوم الإلغاء (يُحتسب وقت الإلغاء ويُستخدم وقت الاسترداد)
  refundAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  // تعويض الفني عند إلغاء العميل أثناء الحركة = رسوم الكشف كاملة (تُفرج له عند الإلغاء)
  providerCompensation: {
    type: Number,
    default: 0,
    min: 0
  },
  // --- التأكيد المزدوج: العميل يؤكد وصول الفني ثم بدء الشغل ---
  // موقع الفني اللحظي أثناء الطريق (يشارك برضاه من زر الطريق — يظهر للعميل فقط أثناء ON_THE_WAY)
  providerLocation: {
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 },
    updatedAt: { type: Date }
  },
  // pending = بانتظار تأكيد العميل / confirmed = أكد العميل بنفسه / auto = تأكيد تلقائي بعد المهلة (حماية للفني من العميل الصامت)
  arrivalStatus: {
    type: String,
    enum: ['none', 'pending', 'confirmed', 'auto'],
    default: 'none'
  },
  arrivalMarkedAt: { type: Date },
  arrivalConfirmedAt: { type: Date },
  startStatus: {
    type: String,
    enum: ['none', 'pending', 'confirmed', 'auto'],
    default: 'none'
  },
  startRequestedAt: { type: Date },
  startConfirmedAt: { type: Date },
  // --- اتفاق السعر بعد المعاينة + ضمان المحفظة اليدوي ---
  priceStatus: {
    type: String,
    enum: ['none', 'offered', 'accepted', 'rejected'],
    default: 'none'
  },
  agreedPrice: {
    type: Number,
    min: [0, 'السعر المتفق عليه لا يمكن أن يكون سالبًا']
  },
  platformFeePercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 50
  },
  platformFee: {
    type: Number,
    default: 0,
    min: 0
  },
  providerPayout: {
    type: Number,
    default: 0,
    min: 0
  },
  priceRejectionReason: {
    type: String,
    trim: true,
    maxlength: [500, 'سبب رفض السعر لا يتجاوز 500 حرف']
  },
  priceChangeReason: {
    type: String,
    trim: true,
    maxlength: [500, 'سبب تعديل السعر لا يتجاوز 500 حرف'],
    default: ''
  },
  // الفصال: مين صاحب آخر عرض + عدد الجولات
  lastOfferBy: {
    type: String,
    enum: ['provider', 'customer']
  },
  negotiationRound: {
    type: Number,
    default: 0,
    min: 0
  },
  priceHistory: [{
    price: { type: Number, required: true },
    by: { type: String, enum: ['provider', 'customer'], default: 'provider' },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    changedAt: { type: Date, default: Date.now }
  }],
  priceOfferedAt: { type: Date },
  priceDecidedAt: { type: Date },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'awaiting_confirm', 'held', 'released', 'refunded'],
    default: 'unpaid'
  },
  paymentReceipt: {
    type: String,
    trim: true,
    default: ''
  },
  paidAt: { type: Date },
  heldAt: { type: Date },
  releasedAt: { type: Date },
  // --- إثبات الإنجاز: صور الفني + تأكيد استلام العميل ---
  completionPhotos: [{
    type: String,
    trim: true
  }],
  completionNote: {
    type: String,
    trim: true,
    maxlength: [500, 'ملاحظة الإنجاز لا تتجاوز 500 حرف'],
    default: ''
  },
  customerConfirmed: {
    type: Boolean,
    default: false
  },
  confirmedAt: { type: Date },
  // --- رسوم الكشف للمنصة مقدمًا (بدون عمولة — ضد هروب الفني بالعميل) ---
  inspectionPaymentStatus: {
    type: String,
    enum: ['unpaid', 'awaiting_confirm', 'held', 'released', 'refunded'],
    default: 'unpaid'
  },
  inspectionReceipt: {
    type: String,
    trim: true,
    default: ''
  },
  inspectionPaidAt: { type: Date },
  inspectionHeldAt: { type: Date },
  inspectionReleasedAt: { type: Date },
  // --- رقم الطلب الرسمي: MNZ-YYYY-NNNN ---
  orderNumber: {
    type: String,
    trim: true
  },
  // --- الكوبون المطبق على الطلب (يُتحقق منه على السيرفر) ---
  couponCode: {
    type: String,
    trim: true,
    default: ''
  },
  couponType: {
    type: String,
    enum: ['percent', 'flat', 'none'],
    default: 'none'
  },
  couponDiscount: {
    type: Number,
    default: 0,
    min: 0
  },
  couponTarget: {
    type: String,
    enum: ['inspectionFee', 'job', 'all', 'none'],
    default: 'none'
  },
  status: {
    type: String,
    enum: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED', 'RATED', 'REJECTED', 'CANCELLED'],
    default: 'PENDING'
  },
  rejectionReason: {
    type: String,
    trim: true,
    maxlength: [500, 'سبب الرفض لا يمكن أن يتجاوز 500 حرف']
  },
  statusHistory: [statusHistorySchema],
  completedAt: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  },
  toObject: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

serviceRequestSchema.index({ customerId: 1 });
serviceRequestSchema.index({ providerId: 1 });
serviceRequestSchema.index({ status: 1 });
serviceRequestSchema.index({ createdAt: -1 });
serviceRequestSchema.index({ orderNumber: 1 }, { unique: true, sparse: true });
// لوحات الطلبات: طلبات يوزر حسب الحالة والأحدث (تغطي incoming/active/completed/my)
serviceRequestSchema.index({ customerId: 1, status: 1, createdAt: -1 });
serviceRequestSchema.index({ providerId: 1, status: 1, createdAt: -1 });

serviceRequestSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

serviceRequestSchema.set('toJSON', { virtuals: true });
serviceRequestSchema.set('toObject', { virtuals: true });

serviceRequestSchema.pre('save', function(next) {
  if (this.images && this.images.length > 3) {
    return next(new Error('لا يمكن إضافة أكثر من 3 صور'));
  }
  next();
});

module.exports = mongoose.model('ServiceRequest', serviceRequestSchema);