const mongoose = require('mongoose');

// تسجيل الحضور اليومي للفنيين بسيلفي جديد كل يوم
const attendanceSchema = new mongoose.Schema({
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // تاريخ اليوم YYYY-MM-DD — حضور واحد فقط يوميًا
  day: {
    type: String,
    required: true,
    match: [/^\d{4}-\d{2}-\d{2}$/, 'صيغة اليوم غير صحيحة']
  },
  selfieImage: {
    type: String,
    required: true
  },
  // بصمة الملف لمنع إعادة رفع نفس الصورة
  fileHash: {
    type: String,
    required: true
  }
}, { timestamps: true });

attendanceSchema.index({ providerId: 1, day: 1 }, { unique: true });
attendanceSchema.index({ providerId: 1, createdAt: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
