const mongoose = require('mongoose');

// ميتنج أونلاين بين العميل ومقدم الخدمة (رابط Google Meet أو أي رابط يختاره الفني)
const meetingSchema = new mongoose.Schema({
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
  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest',
    default: null
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    default: null
  },
  // غرض الميتنج: استشارة عادية أو كشف عن بُعد لطلب خدمة
  purpose: {
    type: String,
    enum: ['consultation', 'inspection'],
    default: 'consultation'
  },
  date: {
    type: String,
    required: [true, 'التاريخ مطلوب'],
    trim: true,
    match: [/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صحيحة (YYYY-MM-DD)']
  },
  timeFrom: {
    type: String,
    required: [true, 'وقت البداية مطلوب'],
    trim: true,
    match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'صيغة الوقت غير صحيحة (HH:mm)']
  },
  timeTo: {
    type: String,
    required: [true, 'وقت النهاية مطلوب'],
    trim: true,
    match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'صيغة الوقت غير صحيحة (HH:mm)']
  },
  // مدة الاستشارة وسعرها — نسخة من إعدادات الفني وقت الاقتراح (لا تتغير بتعديل إعداداته لاحقًا)
  durationMinutes: {
    type: Number,
    default: 60,
    min: [15, 'مدة الاستشارة لا يمكن أن تقل عن 15 دقيقة'],
    max: [480, 'مدة الاستشارة لا يمكن أن تتجاوز 480 دقيقة']
  },
  price: {
    type: Number,
    default: 0,
    min: [0, 'سعر الاستشارة لا يمكن أن يكون سالبًا']
  },
  notes: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'الملاحظات لا يمكن أن تتجاوز 500 حرف']
  },
  meetUrl: {
    type: String,
    default: '',
    trim: true,
    maxlength: [500, 'رابط الميتنج لا يمكن أن يتجاوز 500 حرف']
  },
  // مصدر الرابط: jitsi (الافتراضي), google (Google Meet), custom (أرسله الفني صراحةً)
  meetProvider: {
    type: String,
    enum: ['jitsi', 'google', 'custom'],
    default: 'jitsi'
  },
  status: {
    type: String,
    enum: ['proposed', 'accepted', 'rejected', 'completed', 'cancelled'],
    default: 'proposed'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  respondedAt: {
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

meetingSchema.index({ customerId: 1, status: 1 });
meetingSchema.index({ providerId: 1, status: 1 });
meetingSchema.index({ requestId: 1 });

meetingSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

meetingSchema.set('toJSON', { virtuals: true });
meetingSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Meeting', meetingSchema);
