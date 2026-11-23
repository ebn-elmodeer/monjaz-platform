// Seed خدمة «الخياطة والتفصيل» — تُشغّل مرة واحدة يدويًا:
// من فولدر backend:  node src/seed-tailoring.js
require('dotenv').config();
const mongoose = require('mongoose');
const Service = require('./models/Service');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mongaz');
  console.log('متصل بالداتا...');

  const doc = {
    name: 'خياطة وتفصيل',
    nameEn: 'Tailoring & Custom Fitting',
    description: 'تصميم وتفصيل الملابس حسب المقاس والطلب، استشارة في اختيار الأقمشة والخامات، وميتنج أونلاين مع الخياط لمناقشة التفاصيل والمقاسات قبل التنفيذ.',
    icon: '🧵',
    isActive: true
  };

  // حقل category غير موجود حاليًا في نموذج الخدمة — يُضاف فقط لو وُجد لاحقًا
  if (Service.schema.path('category')) {
    doc.category = 'خياطة وتفصيل';
  }

  await Service.updateOne({ name: doc.name }, { $set: doc }, { upsert: true });
  console.log('خدمة «خياطة وتفصيل» جاهزة.');

  await mongoose.disconnect();
  process.exit(0);
})().catch(e => { console.error('TAILORING_SEED_FAIL:', e); process.exit(1); });
