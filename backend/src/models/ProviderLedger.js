const mongoose = require('mongoose');

// دفتر مديونية الفنيين — عمولة طلبات الكاش تُسجل دينًا لحين السداد اليدوي
const providerLedgerSchema = new mongoose.Schema({
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest',
    required: true
  },
  kind: {
    type: String,
    enum: ['commission_debt'],
    default: 'commission_debt'
  },
  amount: {
    type: Number,
    required: true,
    min: [0, 'المبلغ لا يمكن أن يكون سالبًا']
  },
  status: {
    type: String,
    enum: ['pending', 'awaiting_confirm', 'paid'],
    default: 'pending'
  },
  // إيصال سداد الفني (عند إقراره بالدفع — بانتظار تأكيد الإدارة)
  receipt: {
    type: String,
    trim: true,
    default: ''
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 500,
    default: ''
  },
  paidAt: {
    type: Date
  }
}, { timestamps: true });

providerLedgerSchema.index({ providerId: 1, status: 1 });
providerLedgerSchema.index({ requestId: 1 });

module.exports = mongoose.model('ProviderLedger', providerLedgerSchema);
