const mongoose = require('mongoose');

// اتفاق إلكتروني بين العميل ومقدم الخدمة على طلب مقبول — يُوقّع أونلاين من الطرفين
const DEFAULT_TERMS = [
  'السعر المتفق عليه نهائي بعد موافقة العميل',
  'الفني يقدم صور إثبات قبل الإنهاء',
  'المواد الإضافية لا تُحصّل إلا بموافقة العميل',
  'الاسترداد يتم بعد تأكيد الاستلام',
  'أي نزاع يُحسم من الإدارة'
];

const agreementSchema = new mongoose.Schema({
  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest',
    required: true,
    unique: true // اتفاق واحد لكل طلب
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  serviceName: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  },
  agreedPrice: {
    type: Number,
    default: 0
  },
  inspectionFee: {
    type: Number,
    default: 0
  },
  materialsIncluded: {
    type: String,
    default: ''
  },
  agreedDate: {
    type: String,
    default: ''
  },
  terms: {
    type: [String],
    default: []
  },
  customerName: {
    type: String,
    default: ''
  },
  customerSignature: {
    type: String,
    default: '' // data URI PNG
  },
  customerSignedAt: {
    type: Date
  },
  providerName: {
    type: String,
    default: ''
  },
  providerSignature: {
    type: String,
    default: ''
  },
  providerSignedAt: {
    type: Date
  },
  status: {
    type: String,
    enum: ['pending_customer', 'pending_provider', 'signed', 'cancelled'],
    default: 'pending_customer'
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

agreementSchema.index({ customerId: 1 });
agreementSchema.index({ providerId: 1 });
agreementSchema.index({ status: 1 });

agreementSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

agreementSchema.set('toJSON', { virtuals: true });
agreementSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Agreement', agreementSchema);
module.exports.DEFAULT_TERMS = DEFAULT_TERMS;
