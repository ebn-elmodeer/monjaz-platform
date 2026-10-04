const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: [true, 'Conversation ID is required']
  },
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Sender ID is required']
  },
  text: {
    type: String,
    trim: true,
    maxlength: [2000, 'Message text cannot exceed 2000 characters']
  },
  image: {
    type: String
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

messageSchema.index({ conversationId: 1 });
messageSchema.index({ senderId: 1 });
messageSchema.index({ createdAt: 1 });
// تاريخ الشات: رسائل محادثة مرتبة من الأحدث
messageSchema.index({ conversationId: 1, createdAt: -1 });

messageSchema.pre('validate', function(next) {
  if (!this.text && !this.image) {
    this.invalidate('text', 'Message must contain text or image');
  }
  next();
});

messageSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

messageSchema.set('toJSON', { virtuals: true });
messageSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Message', messageSchema);