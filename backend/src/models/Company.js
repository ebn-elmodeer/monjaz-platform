const mongoose = require('mongoose');

// دليل الشركات/الشركاء — تُعرض للعملاء وتُدار من لوحة الأدمن
const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'اسم الشركة مطلوب'],
    trim: true
  },
  logo: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    trim: true
  },
  whatsapp: {
    type: String,
    trim: true
  },
  contactMethod: {
    type: String,
    enum: ['whatsapp', 'phone', 'other'],
    default: 'whatsapp'
  },
  contactValue: {
    type: String,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  serviceIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service'
  }],
  serviceAreas: [{
    type: String,
    trim: true
  }],
  commercialRegistration: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isVerified: {
    type: Boolean,
    default: false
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

companySchema.index({ isActive: 1 });
companySchema.index({ createdAt: -1 });

companySchema.virtual('id').get(function() {
  return this._id.toHexString();
});

companySchema.set('toJSON', { virtuals: true });
companySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Company', companySchema);
