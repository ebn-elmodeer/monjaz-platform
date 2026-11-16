const mongoose = require('mongoose');

// عداد تسلسلي ذري (atomic) — لتوليد أرقام الطلبات الرسمية MNZ-YYYY-NNNN
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

module.exports = mongoose.model('Counter', counterSchema);
