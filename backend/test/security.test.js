// اختبارات وحدة لأدوات الأمان — بدون قاعدة بيانات
const test = require('node:test');
const assert = require('node:assert');
const { clampLimit, clampPage, escapeRegex, cleanSearch, allowOne } = require('../src/utils/security');

test('clampLimit: ترجع القيمة الافتراضية عند إدخال غير صالح', () => {
  assert.strictEqual(clampLimit(undefined), 20);
  assert.strictEqual(clampLimit('abc'), 20);
  assert.strictEqual(clampLimit('-5'), 20);
  assert.strictEqual(clampLimit('0'), 20);
});

test('clampLimit: تحترم الحد الأقصى', () => {
  assert.strictEqual(clampLimit('50'), 50);
  assert.strictEqual(clampLimit('9999'), 100);
  assert.strictEqual(clampLimit('9999', 20, 50), 50);
});

test('clampPage: صفحة أولى افتراضيًا عند إدخال غير صالح', () => {
  assert.strictEqual(clampPage(undefined), 1);
  assert.strictEqual(clampPage('abc'), 1);
  assert.strictEqual(clampPage('-1'), 1);
  assert.strictEqual(clampPage('0'), 1);
  assert.strictEqual(clampPage('7'), 7);
});

test('escapeRegex: كل محارف regex الخاصة تُهرّب', () => {
  assert.strictEqual(escapeRegex('a.*b'), 'a\\.\\*b');
  assert.strictEqual(escapeRegex('(x)[y]'), '\\(x\\)\\[y\\]');
  assert.strictEqual(escapeRegex('^$\\'), '\\^\\$\\\\');
  assert.strictEqual(escapeRegex('عادي'), 'عادي');
  // المحرك، عندما يهرب المدخلات، لا يمكن "اختراق"ه بأحرف خاصة
  assert.doesNotThrow(() => new RegExp(escapeRegex('($*!')));
});

test('cleanSearch: قص وإزالة الفراغات', () => {
  assert.strictEqual(cleanSearch('  مدينة نصر  '), 'مدينة نصر');
  assert.strictEqual(cleanSearch('x'.repeat(200)), 'x'.repeat(64));
  assert.strictEqual(cleanSearch(null), '');
});

test('allowOne: ترجع القيمة فقط إن كانت مسموحة', () => {
  assert.strictEqual(allowOne('open', ['open', 'resolved']), 'open');
  assert.strictEqual(allowOne('hacked', ['open', 'resolved']), undefined);
  assert.strictEqual(allowOne(undefined, ['open']), undefined);
});
