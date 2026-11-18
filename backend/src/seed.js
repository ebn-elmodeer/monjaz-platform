// Seed داتا العرض للمناقشة — يمسح الداتا التجريبية القديمة ويبنيها من جديد
// التشغيل من فولدر backend:  node src/seed.js
require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const User = require('./models/User');
const ProviderProfile = require('./models/ProviderProfile');
const ServiceRequest = require('./models/ServiceRequest');
const Attendance = require('./models/Attendance');
const ProviderLedger = require('./models/ProviderLedger');
const Review = require('./models/Review');
const Notification = require('./models/Notification');
const Service = require('./models/Service');
const Coupon = require('./models/Coupon');
const { hashPassword } = require('./utils/password');

// كلمات المرور للعرض — تُضبط من متغيرات البيئة في أي بيئة غير محلية
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || '123456';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'admin123';
const requestService = require('./services/request.service');
const adminService = require('./services/admin.service');

const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function dummyReceipt(name) {
  const dir = path.join(__dirname, '..', 'uploads', 'images');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const file = 'seed-' + name + '-' + Date.now() + '.png';
  fs.writeFileSync(path.join(dir, file), Buffer.from(TINY_PNG, 'base64'));
  return file;
}

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mongaz');
  console.log('متصل بالداتا...');

  // 1. نضافة: امسح داتا العرض القديمة فقط (تليفونات العرض الثابتة)
  const demoPhones = ['01011112222', '01033334444', '01055556666'];
  const demoUsers = await User.find({ phone: { $in: demoPhones } });
  const demoIds = demoUsers.map(u => u._id);
  if (demoIds.length) {
    await ServiceRequest.deleteMany({ $or: [{ customerId: { $in: demoIds } }, { providerId: { $in: demoIds } }] });
    await ProviderLedger.deleteMany({ providerId: { $in: demoIds } });
    await Review.deleteMany({ $or: [{ customerId: { $in: demoIds } }, { providerId: { $in: demoIds } }] });
    await Notification.deleteMany({ userId: { $in: demoIds } });
    await ProviderProfile.deleteMany({ userId: { $in: demoIds } });
    await User.deleteMany({ _id: { $in: demoIds } });
    console.log('اتمسحت الداتا القديمة.');
  }

  // 2. أدمن العرض
  let admin = await User.findOne({ phone: '01000000001' });
  if (!admin) {
    admin = await User.create({ name: 'إدارة مُنجَز', phone: '01000000001', passwordHash: await hashPassword(ADMIN_PASSWORD), role: 'admin', status: 'active' });
  }

  // 3. خدمات أساسية (تُبنى تلقائيًا لو الداتا فاضية — مهم لأول نشر سحابي)
  const baseServices = [
    { name: 'سباكة', description: 'إصلاح التسريبات والأحواض والمحابس والمواسير', icon: '🔧', nameEn: 'Plumbing', descriptionEn: 'Leaks, sinks, faucets and pipes repair' },
    { name: 'كهرباء', description: 'إصلاح الأعطال الكهربائية والتركيبات والإضاءة', icon: '⚡', nameEn: 'Electrical', descriptionEn: 'Electrical faults, installations and lighting' },
    { name: 'تكييف', description: 'تركيب وصيانة وشحن أجهزة التكييف', icon: '❄️', nameEn: 'AC', descriptionEn: 'AC installation, maintenance and recharge' },
    { name: 'نجارة', description: 'إصلاح الأبواب والشبابيك والأثاث', icon: '🪚', nameEn: 'Carpentry', descriptionEn: 'Doors, windows and furniture repair' },
    { name: 'تنظيف', description: 'تنظيف الشقق والمفروشات', icon: '🧹', nameEn: 'Cleaning', descriptionEn: 'Apartments and upholstery cleaning' },
    { name: 'دهانات', description: 'دهانات ونقاشة الشقق والتشطيبات', icon: '🎨', nameEn: 'Painting', descriptionEn: 'Apartment painting and finishing' },
    { name: 'أجهزة منزلية', description: 'إصلاح الغسالات والثلاجات والبوتاجازات', icon: '🔌', nameEn: 'Home Appliances', descriptionEn: 'Washing machines, fridges and cookers repair' },
    { name: 'صيانة عامة', description: 'صيانة عامة وإصلاحات متنوعة بالمنزل', icon: '🛠️', nameEn: 'General Maintenance', descriptionEn: 'General home repairs' },
  ];
  for (const s of baseServices) {
    const { nameEn, descriptionEn, ...rest } = s;
    await Service.updateOne(
      { name: s.name },
      { $setOnInsert: { ...rest, isActive: true }, $set: { nameEn, descriptionEn } },
      { upsert: true }
    );
  }
  const svc = await Service.findOne({ isActive: true });
  if (!svc) throw new Error('مفيش خدمات مفعلة — ضيف خدمة من لوحة الأدمن الأول');

  // 4. عميل العرض
  const customer = await User.create({ name: 'عميل العرض', phone: '01011112222', passwordHash: await hashPassword(DEMO_PASSWORD), role: 'customer', status: 'active' });

  // 5. فني العرض (موثّق + محفظة + صورة شخصية — شرط الاعتماد)
  const providerUser = await User.create({ name: 'فني العرض', phone: '01033334444', passwordHash: await hashPassword(DEMO_PASSWORD), role: 'provider', status: 'pending' });
  await ProviderProfile.create({
    userId: providerUser._id, bio: 'سباك محترف — خبرة في التأسيس والتشطيب',
    experienceYears: 7, serviceIds: [svc._id], serviceAreas: ['مدينة نصر', 'المعادي'],
    inspectionFee: 80, nationalId: '29901011234567',
    walletType: 'vodafone_cash', walletNumber: '01099990000',
    profileImage: '/uploads/images/' + dummyReceipt('avatar'),
    verificationStatus: 'pending', availability: 'available'
  });
  await adminService.updateProviderVerification(providerUser._id, 'approved');

  // 6. فني قيد المراجعة (لطابور الاعتماد)
  const pendUser = await User.create({ name: 'فني جديد', phone: '01055556666', passwordHash: await hashPassword(DEMO_PASSWORD), role: 'provider', status: 'pending' });
  await ProviderProfile.create({
    userId: pendUser._id, bio: 'كهربائي', experienceYears: 3,
    serviceIds: [svc._id], serviceAreas: ['التجمع'], inspectionFee: 60,
    nationalId: '29902021234567', walletType: 'vodafone_cash', walletNumber: '01099991111',
    verificationStatus: 'pending', availability: 'available'
  });

  const d = new Date(); d.setDate(d.getDate() + 1);
  const base = {
    providerId: String(providerUser._id), serviceId: String(svc._id),
    description: 'تسريب أسفل حوض المطبخ مع ضعف ضغط المياه',
    address: { governorate: 'القاهرة', city: 'مدينة نصر', area: 'الحي العاشر', street: 'شارع 5', building: 'عمارة 12' },
    preferredTime: { date: d, timeFrom: '14:00', timeTo: '16:00' }
  };

  // 7. طلب مشترك جاهز للفصال (ARRIVED بوصول مؤكد + عرض 1000) — للتجربة لايف
  const C = String(customer._id), P = String(providerUser._id);
  // اشتراك العرض للمشترك (500ج/شهر): يُفعل مباشرة لداتا العرض
  const demoCustomer = await User.findById(customer._id);
  demoCustomer.subscription.status = 'active';
  demoCustomer.subscription.plan = 'monthly';
  demoCustomer.subscription.price = 500;
  demoCustomer.subscription.startedAt = new Date();
  demoCustomer.subscription.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await demoCustomer.save();
  // حضور اليوم للفني (شرط القبول) — سيلفي العرض
  const today = new Date().toISOString().slice(0, 10);
  await Attendance.updateOne(
    { providerId: providerUser._id, day: today },
    { $setOnInsert: { selfieImage: '/uploads/images/' + dummyReceipt('att'), fileHash: 'seed-' + today } },
    { upsert: true }
  );
  let r1 = await requestService.createRequest(C, { ...base, paymentMethod: 'wallet' });
  await requestService.uploadInspectionReceipt(r1._id, C, dummyReceipt('insp'));
  await requestService.confirmInspectionPayment(r1._id);
  await requestService.acceptRequest(r1._id, P);
  await requestService.updateRequestStatus(r1._id, P, 'ON_THE_WAY');
  await requestService.markArrived(r1._id, P);
  await requestService.confirmArrival(r1._id, C);
  r1 = await requestService.offerPrice(r1._id, P, 1000);

  // 8. طلب محفظة مكتمل (لتجربة التقييم لايف — بالدورة الكاملة: تأكيد وصول + تأكيد بدء)
  let r2 = await requestService.createRequest(C, { ...base, description: 'صيانة سيفون الحمام', paymentMethod: 'wallet' });
  await requestService.uploadInspectionReceipt(r2._id, C, dummyReceipt('insp2'));
  await requestService.confirmInspectionPayment(r2._id);
  await requestService.acceptRequest(r2._id, P);
  await requestService.updateRequestStatus(r2._id, P, 'ON_THE_WAY');
  await requestService.markArrived(r2._id, P);
  await requestService.confirmArrival(r2._id, C);
  await requestService.offerPrice(r2._id, P, 500);
  await requestService.respondPrice(r2._id, C, true);
  await requestService.uploadPaymentReceipt(r2._id, C, dummyReceipt('pay2'));
  await requestService.confirmPayment(r2._id);
  await requestService.requestStart(r2._id, P);
  await requestService.confirmStart(r2._id, C);
  r2 = await requestService.completeWithProof(r2._id, P, [dummyReceipt('proof')], 'تم الإصلاح والتجربة');
  await requestService.confirmReceipt(r2._id, C);

  // كوبون الديمو: 10% على رسوم الكشف (السقف مفتوح — الأدمن يحدد أي قيمة)
  await Coupon.updateOne(
    { code: 'JOO10' },
    { $set: { code: 'JOO10', type: 'percent', value: 10, appliesTo: 'inspectionFee', isActive: true, maxUses: 0, subscriberOnly: false } },
    { upsert: true }
  );
  await Coupon.updateOne(
    { code: 'VIP10' },
    { $set: { code: 'VIP10', type: 'percent', value: 10, appliesTo: 'inspectionFee', isActive: true, maxUses: 0, subscriberOnly: true } },
    { upsert: true }
  );

  // تحديث شارات "الأعلى تقييمًا" لكل الفنيين بعد إعادة البناء
  const { refreshTopBadge } = require('./services/top.service');
  const providerUsers = await User.find({ role: 'provider' }).select('_id').lean();
  for (const u of providerUsers) await refreshTopBadge(u._id);

  await mongoose.disconnect();
  console.log('\n===== داتا العرض جاهزة =====');
  console.log('أدمن    : 01000000001 / (SEED_ADMIN_PASSWORD أو admin123 محليًا)');
  console.log('عميل    : 01011112222 / (SEED_DEMO_PASSWORD أو 123456 محليًا)');
  console.log('فني     : 01033334444 / (SEED_DEMO_PASSWORD) (موثّق)');
  console.log('فني جديد: 01055556666 / (SEED_DEMO_PASSWORD) (قيد المراجعة)');
  console.log('طلب فصال (محفظة/ARRIVED/عرض 1000): ' + r1._id);
  console.log('طلب مكتمل (محفظة/COMPLETED للتقييم لايف): ' + r2._id);
})().catch(e => { console.error('SEED_FAIL:', e.message); process.exit(1); });
