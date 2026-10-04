const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters'],
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    trim: true,
    match: [/^01[0-9]{9}$/, 'Please enter a valid Egyptian phone number']
  },
  phoneVerified: {
    type: Boolean,
    default: false
  },
  email: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email']
  },
  passwordHash: {
    type: String,
    required: [true, 'Password is required'],
    select: false
  },
  profileImage: {
    type: String,
    default: '',
    trim: true
  },
  role: {
    type: String,
    enum: ['customer', 'provider', 'admin'],
    default: 'customer'
  },
  status: {
    type: String,
    enum: ['active', 'pending', 'suspended'],
    default: 'active'
  },
  // اشتراك العميل الشهري (أولوية المستعجل + نخبة الفنيين الأعلى كفاءة)
  subscription: {
    status: {
      type: String,
      enum: ['none', 'pending', 'active', 'expired'],
      default: 'none'
    },
    plan: { type: String, default: 'monthly' },
    price: { type: Number, default: 0, min: 0 },
    receipt: { type: String, default: '', trim: true },
    startedAt: { type: Date },
    expiresAt: { type: Date }
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.passwordHash;
      delete ret.__v;
      return ret;
    }
  },
  toObject: {
    transform: function(doc, ret) {
      delete ret.passwordHash;
      delete ret.__v;
      return ret;
    }
  }
});

userSchema.index({ role: 1 });

userSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

userSchema.set('toJSON', { virtuals: true });
userSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('User', userSchema);