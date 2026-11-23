const crypto = require('crypto');
const OtpCode = require('../models/OtpCode');

// كل الدوال هنا async ومبنية على MongoDB — مفيش أي Map في الذاكرة
// كده الرموز بتفضل محفوظة بعد إعادة تشغيل السيرفر، والدعم يقدر يشوفها من لوحة الأدمن

// رمز من 6 أرقام
const generateOTP = () => crypto.randomInt(100000, 999999).toString();

// تخزين/تجديد رمز الهاتف: نبطل كل الرموز القديمة وننشئ أو نحدّث رمز واحد نشط
const setOTP = async (phone, code, ttlMinutes = 10) => {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  // رمز جديد = إبطال كل الرموز القديمة لهذا الرقم + تصفير عدّاد المحاولات
  await OtpCode.updateMany({ phone, used: false }, { $set: { used: true } });

  return OtpCode.findOneAndUpdate(
    { phone },
    { $set: { code: String(code), expiresAt, attempts: 0, used: false } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

// التحقق: نجيب أحدث رمز غير مستخدم وغير منتهي، ولو طابق نعلّمه مستخدم (مرة واحدة بس)
const verifyOTP = async (phone, code) => {
  const now = new Date();
  const entry = await OtpCode.findOne({
    phone,
    used: false,
    expiresAt: { $gt: now }
  }).sort({ createdAt: -1, _id: -1 });

  if (!entry) return false;
  if (entry.code !== String(code || '')) return false;

  entry.used = true; // الكود يُستخدم مرة واحدة فقط
  await entry.save();
  return true;
};

// حد محاولات التخمين (5 محاولات في 10 دقائق مثلًا)
// يرجّع true معناها "محظور" — لازم المتصل يوقف ويطلب رمز جديد
const hitAttempt = async (phone, max = 5, ttlMinutes = 10) => {
  const now = new Date();
  const entry = await OtpCode.findOne({
    phone,
    used: false,
    expiresAt: { $gt: now }
  }).sort({ createdAt: -1, _id: -1 });

  if (!entry) return false; // مفيش رمز نشط → مفيش حاجة نتتبعها

  const cooldownMs = ttlMinutes * 60 * 1000;
  const lastAttemptAt = entry.updatedAt || entry.createdAt;

  // فترة تهدئة: لو وصلنا للحد، نمنع أي محاولة لمدة ttlMinutes من آخر محاولة
  if (entry.attempts >= max && lastAttemptAt && (now.getTime() - lastAttemptAt.getTime()) < cooldownMs) {
    return true;
  }

  entry.attempts += 1;

  // بلوغ الحد الأقصى: نبطل الكود فورًا عشان ما يتخمّنش بعد كده
  if (entry.attempts >= max) {
    entry.expiresAt = now; // TTL هيمسح السجل تلقائيًا بعدين
  }

  await entry.save();
  return entry.attempts >= max;
};

// تصفير عدّاد المحاولات على الرمز النشط (بعد إرسال رمز جديد مثلًا)
const resetAttempts = async (phone) => {
  await OtpCode.updateMany(
    { phone, used: false, expiresAt: { $gt: new Date() } },
    { $set: { attempts: 0, updatedAt: new Date() } }
  );
  return true;
};

// محتاجين نبقي الاسم ده للتوافق مع الكود القديم — بقى no-op (مفيش timer أو خريطة ننظفها)
const shutdown = () => {};

module.exports = {
  generateOTP,
  setOTP,
  verifyOTP,
  hitAttempt,
  resetAttempts,
  shutdown
};
