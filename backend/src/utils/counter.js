// توليد رقم الطلب الرسمي MNZ-YYYY-NNNN — ذري (atomic) بدون تكرار
const Counter = require('../models/Counter');

const nextOrderNumber = async () => {
  const year = new Date().getFullYear();
  const key = `order-${year}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `MNZ-${year}-${String(counter.seq).padStart(4, '0')}`;
};

module.exports = { nextOrderNumber };
