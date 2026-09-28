const mongoose = require('mongoose');

const providerProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  bio: {
    type: String,
    trim: true,
    maxlength: [500, 'Bio cannot exceed 500 characters'],
    default: ''
  },
  experienceYears: {
    type: Number,
    required: [true, 'Experience years is required'],
    min: [0, 'Experience years cannot be negative']
  },
  serviceIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true
  }],
  serviceAreas: [{
    type: String,
    required: true,
    trim: true
  }],
  inspectionFee: {
    type: Number,
    required: [true, 'Inspection fee is required'],
    min: [0, 'Inspection fee cannot be negative']
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  availability: {
    type: String,
    enum: ['available', 'busy', 'unavailable'],
    default: 'available'
  },
  profileImage: {
    type: String
  },
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  reviewsCount: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

providerProfileSchema.index({ verificationStatus: 1 });
providerProfileSchema.index({ serviceIds: 1 });

providerProfileSchema.virtual('id').get(function() {
  return this._id.toHexString();
});

providerProfileSchema.set('toJSON', { virtuals: true });
providerProfileSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('ProviderProfile', providerProfileSchema);