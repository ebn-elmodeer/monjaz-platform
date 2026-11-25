// اختبارات وحدة لحسابات الكوبون — بدون قاعدة بيانات
const test = require('node:test');
const assert = require('node:assert');
const { calcDiscount } = require('../src/services/coupon.service');

test('calcDiscount: نسبة مئوية', () => {
  assert.strictEqual(calcDiscount({ type: 'percent', value: 15 }, 80), 12);
  assert.strictEqual(calcDiscount({ type: 'percent', value: 10 }, 55), 6); // Math.round(5.5) = 6
});

test('calcDiscount: سقف مفتوح — 100% و150% على 80', () => {
  assert.strictEqual(calcDiscount({ type: 'percent', value: 100 }, 80), 80); // 100% = المبلغ كامل
  assert.strictEqual(calcDiscount({ type: 'percent', value: 150 }, 80), 120); // السقف مفتوح — الخصم بيتطبق كما هو
});

test('calcDiscount: مبلغ ثابت بلا سقف', () => {
  assert.strictEqual(calcDiscount({ type: 'flat', value: 20 }, 80), 20);
  assert.strictEqual(calcDiscount({ type: 'flat', value: 150 }, 80), 150); // لا سقف — الأدمن يحدد القيمة
});

test('calcDiscount: مدخلات غير صالحة', () => {
  assert.strictEqual(calcDiscount({ type: 'flat', value: 'x' }, 80), 0);
  assert.strictEqual(calcDiscount({ type: 'percent', value: 25 }, 0), 0);
  assert.strictEqual(calcDiscount({ type: 'percent', value: 25 }, -50), 0);
});
