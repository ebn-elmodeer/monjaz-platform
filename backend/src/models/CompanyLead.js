const mongoose = require('mongoose');

// طلب تواصل عميل مع شركة/شريك — يمرّ على الإدارة قبل إرساله للشركة
const companyLeadSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company'
  },
  companyName: {
    type: String,
    trim: true
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  customerName: {
    type: String,
    trim: true
  },
  customerPhone: {
    type: String,
    trim: true,
    default: ''
  },
  customerAddress: {
    type: String,
    trim: true,
    default: ''
  },
  problemDescription: {
    type: String,
    trim: true,
    default: ''
  },
  customerWish: {
    type: String,
    trim: true,
    default: ''
  },
  neededService: {
    type: String,
    trim: true,
    default: ''
  },
  photos: {
    type: [String],
    default: []
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service'
  },
  serviceName: {
    type: String,
    trim: true
  },
  details: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['pending', 'sent', 'closed'],
    default: 'pending'
  },
  adminNote: {
    type: String,
    default: '',
    trim: true
  },
  channel: {
    type: String,
    default: 'whatsapp'
  },
  sentAt: {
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

companyLeadSchema.index({ status: 1 });
companyLeadSchema.index({ customerId: 1 });

companyLeadSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

companyLeadSchema.set('toJSON', { virtuals: true });
companyLeadSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('CompanyLead', companyLeadSchema);
