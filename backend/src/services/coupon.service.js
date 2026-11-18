const Coupon = require('../models/Coupon');

// التحقق من صلاحية الكوبون — يرمي خطأ عربي لو مش صالح
const validateCoupon = async (code, subscriber = false) => {
  const c = await Coupon.findOne({ code: String(code).trim().toUpperCase() });
  if (!c) throw new Error('الكوبون غير موجود');
  if (!c.isActive) throw new Error('هذا الكوبون غير مفعل');
  if (c.expiresAt && new Date() > new Date(c.expiresAt)) throw new Error('انتهت صلاحية الكوبون');
  if (c.maxUses > 0 && c.usedCount >= c.maxUses) throw new Error('استُنفدت استخدامات هذا الكوبون');
  if (c.appliesTo === 'job') throw new Error('هذا الكوبون لا ينطبق على رسوم الكشف');
  if (c.subscriberOnly && !subscriber) throw new Error('هذا الكوبون حصري للمشتركين فقط');
  return c;
};

// أقصى خصم مسموح = 10% من المبلغ (حتى لو الكوبون القديم بقيمة أكبر)
const MAX_DISCOUNT_PERCENT = 10;

const calcDiscount = (coupon, amount) => {
  const a = Math.max(0, Number(amount) || 0);
  const cap = Math.round((a * MAX_DISCOUNT_PERCENT) / 100);
  const raw = coupon.type === 'percent'
    ? Math.round((a * Number(coupon.value || 0)) / 100)
    : Math.max(0, Number(coupon.value) || 0);
  return Math.min(cap, a, raw);
};

// تطبيق الكوبون على رسوم الكشف — يعيد المبلغ بعد الخصم
const applyToInspectionFee = (coupon, fee) => {
  const a = Math.max(0, Number(fee) || 0);
  const discount = calcDiscount(coupon, a);
  return {
    discount,
    finalFee: Math.max(0, a - discount)
  };
};

// الاستهلاك يُحتسب عند إنشاء الطلب (وليس عند التحقق فقط)
const incrementUsage = async (code) => {
  const updated = await Coupon.findOneAndUpdate(
    { code: String(code).trim().toUpperCase() },
    { $inc: { usedCount: 1 } },
    { new: true }
  );
  return updated;
};

// إنشاء كوبون (للأدمن)
const createCoupon = async ({ code, type, value, maxUses, expiresAt, appliesTo, subscriberOnly, createdBy }) => {
  if (!code || !String(code).trim()) throw new Error('كود الكوبون مطلوب');
  const clean = String(code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  if (clean.length < 3) throw new Error('كود الكوبون يجب أن يكون 3 أحرف على الأقل');
  if (!['percent', 'flat'].includes(type)) throw new Error('نوع الخصم يجب أن يكون percent (نسبة) أو flat (مبلغ ثابت)');
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) throw new Error('قيمة الخصم يجب أن تكون أكبر من صفر');
  if (type === 'percent' && v > MAX_DISCOUNT_PERCENT) throw new Error('الخصم لا يمكن أن يتجاوز 10% من رسوم الكشف');
  const exists = await Coupon.findOne({ code: clean });
  if (exists) throw new Error('هذا الكوبون موجود بالفعل');
  // لا يوجد نظام خصم على سعر الشغل — نمنع إنشاؤه بدل ما يتعمل ويبقى غير صالح عند الاستخدام
  if (appliesTo !== undefined && appliesTo !== null && !['all', 'inspectionFee'].includes(appliesTo)) {
    throw new Error('نوع تطبيق الكوبون غير صحيح — لا يمكن إنشاء كوبون على سعر الشغل حاليًا؛ اختر "رسوم الكشف" (inspectionFee) أو "الكل" (all)');
  }
  const doc = await Coupon.create({
    code: clean,
    type,
    value: v,
    maxUses: Math.max(0, parseInt(maxUses, 10) || 0),
    expiresAt: expiresAt ? new Date(expiresAt) : undefined,
    appliesTo: appliesTo === 'inspectionFee' ? 'inspectionFee' : 'all',
    subscriberOnly: !!subscriberOnly,
    createdBy: createdBy || undefined
  });
  return doc;
};

const listCoupons = async () => {
  return Coupon.find({}).sort({ createdAt: -1 }).lean();
};

const toggleCoupon = async (id, isActive) => {
  const doc = await Coupon.findById(id);
  if (!doc) return null;
  doc.isActive = !!isActive;
  await doc.save();
  return doc;
};

module.exports = {
  validateCoupon,
  calcDiscount,
  applyToInspectionFee,
  incrementUsage,
  createCoupon,
  listCoupons,
  toggleCoupon,
  MAX_DISCOUNT_PERCENT
};
