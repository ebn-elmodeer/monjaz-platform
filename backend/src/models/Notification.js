const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: [100, 'العنوان لا يمكن أن يتجاوز 100 حرف']
  },
  message: {
    type: String,
    required: true,
    trim: true,
    maxlength: [500, 'الرسالة لا يمكن أن تتجاوز 500 حرف']
  },
  relatedRequestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceRequest'
  },
  isRead: {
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

notificationSchema.index({ userId: 1 });
notificationSchema.index({ isRead: 1 });
notificationSchema.index({ createdAt: -1 });
// استعلام علبة الوارد الشائع: تنبيهات يوزر + غير مقروء + الأحدث
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

notificationSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

notificationSchema.set('toJSON', { virtuals: true });
notificationSchema.set('toObject', { virtuals: true });

// أي تنبيه يُحفظ يتبث لحظيًا لصاحبه عبر السوكيت (غرفة user:<id>)
notificationSchema.post('save', function (doc) {
  try {
    const { notifyUser } = require('../sockets/notify');
    notifyUser(doc.userId && doc.userId.toString(), doc.toObject ? doc.toObject() : doc);
  } catch (e) {
    console.error('notification broadcast error:', e.message);
  }
});

module.exports = mongoose.model('Notification', notificationSchema);