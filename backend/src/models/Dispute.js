const mongoose = require('mongoose');

// نزاع بين عميل وفني — يفتحه أي طرف قبل تحرير الفلوس (ضمان الجودة)
const disputeSchema = new mongoose.Schema({
  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest',
    required: true,
    unique: true // نزاع واحد لكل طلب
  },
  openedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  openedByRole: {
    type: String,
    enum: ['customer', 'provider'],
    required: true
  },
  reason: {
    type: String,
    enum: ['price', 'work_quality', 'no_show', 'behavior', 'payment', 'other'],
    required: true
  },
  details: {
    type: String,
    required: true,
    trim: true,
    maxlength: [1000, 'تفاصيل النزاع لا يمكن أن تتجاوز 1000 حرف']
  },
  status: {
    type: String,
    enum: ['open', 'resolved_customer', 'resolved_provider', 'rejected'],
    default: 'open'
  },
  resolutionNote: {
    type: String,
    trim: true,
    maxlength: [1000, 'ملاحظة الحل لا يمكن أن تتجاوز 1000 حرف'],
    default: ''
  },
  resolvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  resolvedAt: {
    type: Date
  }
}, { timestamps: true });

disputeSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Dispute', disputeSchema);
