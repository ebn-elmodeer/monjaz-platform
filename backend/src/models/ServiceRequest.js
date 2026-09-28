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
    enum: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED', 'RATED', 'REJECTED', 'CANCELLED']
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
  paymentMethod: {
    type: String,
    enum: ['cash'],
    default: 'cash'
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