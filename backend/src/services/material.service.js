// البنود/المواد الإضافية — شفافية كاملة وتجنب النزاع على "مين دفع القطعة"
const ServiceRequest = require('../models/ServiceRequest');
const Notification = require('../models/Notification');
const { getFileUrl } = require('../middleware/upload.middleware');

const requireOwner = (requestId, userId, role) => {
  return ServiceRequest.findById(requestId).then(r => {
    if (!r) throw new Error('الطلب غير موجود');
    return r;
  });
};

/// الفني يضيف بند بعد ما يوصل للموقع
const addMaterial = async (requestId, providerId, data, filename) => {
  const r = await requireOwner(requestId, providerId);
  if (r.providerId.toString() !== providerId) throw new Error('ليس لديك صلاحية لإضافة بند لهذا الطلب');
  if (!['ARRIVED', 'STARTED'].includes(r.status)) throw new Error('البنود الإضافية تُضاف بعد الوصول للموقع فقط');
  const name = String(data.name || '').trim();
  const price = Number(data.price);
  const kind = String(data.kind || '');
  if (!name) throw new Error('اسم البند مطلوب');
  if (!Number.isFinite(price) || price < 0) throw new Error('سعر البند غير صحيح');
  if (!['provider_sold', 'customer_requested', 'customer_optional'].includes(kind)) throw new Error('نوع البند غير صحيح');

  r.extraItems = r.extraItems || [];
  r.extraItems.push({
    name: name.slice(0, 120),
    price,
    kind,
    receiptImage: filename ? getFileUrl(filename) : '',
    addedBy: providerId,
    status: 'pending',
  });
  await r.save();
  // إشعار العميل بالبند الجديد عشان يراجعه ويرد عليه
  await Notification.create({
    userId: r.customerId,
    type: 'MATERIAL_ADDED',
    title: 'بند جديد على الطلب',
    message: `أضاف الفني بند "${name.slice(0, 120)}" بقيمة ${price} ج.م — راجعه ووافق أو ارفض.`,
    relatedRequestId: r._id
  }).catch(() => {});
  return r;
};

/// العميل يوافق أو يرفض البند
const respondMaterial = async (requestId, itemId, customerId, accept, note) => {
  const r = await requireOwner(requestId, customerId);
  if (r.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية للرد على هذا البند');
  const item = r.extraItems && r.extraItems.id(itemId);
  if (!item) throw new Error('البند غير موجود');
  if (item.status !== 'pending') throw new Error('تم الرد على هذا البند مسبقًا');
  item.customerNote = String(note || '').slice(0, 500);
  if (!accept) {
    item.status = 'rejected';
  } else if (item.kind === 'customer_optional') {
    item.status = 'noted'; // زيادة اختيارية على حساب العميل — تسجيل بس
  } else {
    item.status = 'approved';
  }
  await r.save();
  // إشعار الفني برد العميل على البند اللي أضافه
  const responseText = item.status === 'rejected' ? 'رفضه' : (item.status === 'noted' ? 'سجّل الزيادة على حسابه' : 'وافق عليه');
  await Notification.create({
    userId: r.providerId,
    type: 'MATERIAL_RESPONSE',
    title: 'العميل رد على البند',
    message: `رد العميل على بند "${item.name}": ${responseText}${item.customerNote ? ` — ملاحظته: ${item.customerNote.slice(0, 200)}` : ''}.`,
    relatedRequestId: r._id
  }).catch(() => {});
  return r;
};

/// العميل يرفع إيصال دفع بند "الفني اشترى وباع"
const payMaterial = async (requestId, itemId, customerId, filename) => {
  const r = await requireOwner(requestId, customerId);
  if (r.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية');
  const item = r.extraItems && r.extraItems.id(itemId);
  if (!item) throw new Error('البند غير موجود');
  if (item.kind !== 'provider_sold' || item.status !== 'approved') throw new Error('هذا البند لا يتطلب دفعًا إضافيًا');
  if (!filename) throw new Error('ارفع إيصال الدفع');
  item.paymentReceipt = getFileUrl(filename);
  item.status = 'paid';
  await r.save();
  return r;
};

/// الأدمن: تأكيد دفع البند أو إقرار رد مبلغ "العميل اشترى بطلب من الفني"
const confirmMaterial = async (requestId, itemId, note) => {
  const r = await requireOwner(requestId);
  const item = r.extraItems && r.extraItems.id(itemId);
  if (!item) throw new Error('البند غير موجود');
  const cleanNote = String(note || '').slice(0, 500);
  if (item.kind === 'provider_sold' && item.status === 'paid') {
    item.status = 'confirmed';
  } else if (item.kind === 'customer_requested' && item.status === 'approved') {
    item.status = 'refunded'; // يُرد للعميل من مستحقات الفني عند التحرير
  } else {
    throw new Error('البند مش في الحالة الصحيحة للمراجعة');
  }
  item.adminNote = cleanNote;
  await r.save();
  // إشعار الطرف المعني بقرار الإدارة (الفني يستلم مستحقه / العميل يسترد مبلغه)
  if (item.kind === 'provider_sold') {
    await Notification.create({
      userId: r.providerId,
      type: 'MATERIAL_CONFIRMED',
      title: 'تم تأكيد بند إضافي',
      message: `أكدت الإدارة دفع بند "${item.name}" بقيمة ${item.price} ج.م — سيُضاف لمستحقاتك عند تحرير الطلب.`,
      relatedRequestId: r._id
    }).catch(() => {});
  } else {
    await Notification.create({
      userId: r.customerId,
      type: 'MATERIAL_CONFIRMED',
      title: 'تمت الموافقة على رد بند',
      message: `قررت الإدارة رد ${item.price} ج.م لك عن بند "${item.name}" — سيُرد لك عند تحرير الطلب.`,
      relatedRequestId: r._id
    }).catch(() => {});
  }
  return r;
};

/// العميل يضيف زيادة اختيارية من جيبه — بتسجّل وتتنفّذ فورًا (noted) بدون موافقة تانية
const addCustomerOptional = async (requestId, customerId, data) => {
  const r = await requireOwner(requestId, customerId);
  if (r.customerId.toString() !== customerId) throw new Error('ليس لديك صلاحية لإضافة بند لهذا الطلب');
  if (!['ARRIVED', 'STARTED'].includes(r.status)) throw new Error('الزيادات الإضافية تُضاف قبل إنهاء الخدمة فقط');
  const name = String(data.name || '').trim();
  const price = Number(data.price);
  if (!name) throw new Error('اسم الزيادة مطلوب');
  if (!Number.isFinite(price) || price < 0) throw new Error('السعر غير صحيح');

  r.extraItems = r.extraItems || [];
  r.extraItems.push({
    name: name.slice(0, 120),
    price,
    kind: 'customer_optional',
    status: 'noted',
    addedBy: customerId,
    customerNote: 'زيادة اختيارية أضافها العميل على حسابه',
  });
  await r.save();
  return r;
};

/// الأدمن يحذف بند (لتنظيف بيانات اختبار أو بند مضاف بالغلط)
const deleteMaterial = async (requestId, itemId) => {
  const r = await requireOwner(requestId);
  if (!r.extraItems || !r.extraItems.id(itemId)) throw new Error('البند غير موجود');
  r.extraItems.pull(itemId);
  await r.save();
  return r;
};

/// ملخص البنود: المبلغ المضاف للمستحقات - المبلغ المردود للعميل
const summarize = (requestDoc) => {
  const items = (requestDoc.extraItems || []).filter(i => ['confirmed', 'refunded'].includes(i.status));
  let extrasForProvider = 0, refundToCustomer = 0;
  for (const i of items) {
    if (i.kind === 'provider_sold' && i.status === 'confirmed') extrasForProvider += Number(i.price) || 0;
    if (i.kind === 'customer_requested' && i.status === 'refunded') refundToCustomer += Number(i.price) || 0;
  }
  return { extrasForProvider, refundToCustomer };
};

module.exports = { addMaterial, addCustomerOptional, respondMaterial, payMaterial, confirmMaterial, deleteMaterial, summarize };
