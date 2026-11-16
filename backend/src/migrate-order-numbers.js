// ترقيم الطلبات القديمة بأرقام MNZ-YYYY-NNNN — تُشغّل مرة واحدة بعد نشر الميزة
// التشغيل من فولدر backend:  node src/migrate-order-numbers.js
require('dotenv').config();
const mongoose = require('mongoose');
const ServiceRequest = require('./models/ServiceRequest');
const Counter = require('./models/Counter');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mongaz');
  console.log('متصل بالداتا...');

  const missing = await ServiceRequest.find({
    $or: [{ orderNumber: { $exists: false } }, { orderNumber: '' }, { orderNumber: null }]
  }).sort({ createdAt: 1 }).lean();

  console.log(`طلبات بدون رقم الطلب: ${missing.length}`);
  if (!missing.length) {
    await mongoose.disconnect();
    process.exit(0);
  }

  let fixed = 0;
  for (const req of missing) {
    const year = new Date(req.createdAt).getFullYear();
    const key = `order-${year}`;
    const counter = await Counter.findOneAndUpdate(
      { _id: key },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const orderNumber = `MNZ-${year}-${String(counter.seq).padStart(4, '0')}`;
    await ServiceRequest.updateOne({ _id: req._id }, { $set: { orderNumber } });
    fixed += 1;
    console.log(`${req._id} → ${orderNumber}`);
  }

  console.log(`\nتم ترقيم ${fixed} طلبًا بأرقام رسمية.`);
  await mongoose.disconnect();
  process.exit(0);
})().catch(e => { console.error('MIGRATION_FAIL:', e); process.exit(1); });
