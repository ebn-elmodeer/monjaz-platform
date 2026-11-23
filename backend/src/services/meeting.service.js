// ميتنج أونلاين: اقتراح من العميل، قبول/رفض من الفني، وإكمال/إلغاء من الطرفين
const mongoose = require('mongoose');
const crypto = require('crypto');
const Meeting = require('../models/Meeting');
const User = require('../models/User');
const Notification = require('../models/Notification');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const fail = (message, status) => {
  const error = new Error(message);
  error.status = status;
  return error;
};
const bad = (message) => fail(message, 422);
const forbidden = (message) => fail('ليس لديك صلاحية لتنفيذ هذا الإجراء', 403);
const notFound = () => fail('الميتنج غير موجود', 404);

const validId = (value) => !!value && mongoose.Types.ObjectId.isValid(String(value));
const optionalId = (value, field) => {
  if (value === undefined || value === null || value === '') return null;
  if (!validId(value)) throw bad(`معرف ${field} غير صحيح`);
  return String(value);
};

// رابط ميتنج مجاني يُنشأ تلقائيًا عند القبول إن لم يرسل الفني رابطًا خاصًا به
const generateMeetUrl = () => `https://meet.jit.si/Monjaz-${crypto.randomBytes(5).toString('hex')}`;

const notify = (userId, type, title, message, requestId) => {
  if (!userId) return;
  Notification.create({
    userId,
    type,
    title,
    message: String(message).slice(0, 500),
    ...(requestId ? { relatedRequestId: requestId } : {})
  }).catch(() => {});
};

// العميل يقترح ميتنجًا مع فني (حالة ابتدائية proposed، الرابط يُولّد عند القبول)
const proposeMeeting = async (customerId, data = {}) => {
  const providerId = data.providerId;
  if (!validId(providerId)) throw bad('معرف مقدم الخدمة غير صحيح');

  const provider = await User.findById(providerId).select('name role');
  if (!provider) throw bad('مقدم الخدمة غير موجود');
  if (provider.role !== 'provider') throw bad('المستخدم المحدد ليس مقدم خدمة');

  const date = String(data.date || '').trim();
  if (!DATE_RE.test(date)) throw bad('صيغة التاريخ غير صحيحة (YYYY-MM-DD)');

  const timeFrom = String(data.timeFrom || '').trim();
  const timeTo = String(data.timeTo || '').trim();
  if (!TIME_RE.test(timeFrom) || !TIME_RE.test(timeTo)) throw bad('صيغة الوقت غير صحيحة (HH:mm)');

  const notes = String(data.notes || '').trim();
  if (notes.length > 500) throw bad('الملاحظات لا يمكن أن تتجاوز 500 حرف');

  const meetUrl = String(data.meetUrl || '').trim();
  if (meetUrl.length > 500) throw bad('رابط الميتنج لا يمكن أن يتجاوز 500 حرف');

  const requestId = optionalId(data.requestId, 'الطلب');
  const serviceId = optionalId(data.serviceId, 'الخدمة');

  const meeting = await Meeting.create({
    customerId,
    providerId,
    requestId,
    serviceId,
    date,
    timeFrom,
    timeTo,
    notes,
    meetUrl,
    status: 'proposed',
    createdBy: customerId
  });

  const customer = await User.findById(customerId).select('name').lean();
  const customerName = (customer && customer.name) || 'العميل';
  notify(
    providerId,
    'MEETING_PROPOSED',
    'ميتنج جديد',
    `اقترح ${customerName} ميتنجًا جديدًا يوم ${date} من ${timeFrom} إلى ${timeTo}${notes ? ` — ${notes}` : ''}`,
    requestId
  );

  return meeting;
};

// قائمة ميتنجات المستخدم (عميل أو فني) — الأقرب موعدًا أولًا
const getMyMeetings = async (userId) => {
  return Meeting.find({ $or: [{ customerId: userId }, { providerId: userId }] })
    .sort({ date: 1, timeFrom: 1 })
    .populate('providerId', 'name profileImage phone')
    .populate('customerId', 'name profileImage phone')
    .populate('serviceId', 'name icon')
    .lean();
};

// تأكيد أن المستخدم طرف في الميتنج
const assertParty = (meeting, userId, message) => {
  const isCustomer = meeting.customerId && meeting.customerId.toString() === String(userId);
  const isProvider = meeting.providerId && meeting.providerId.toString() === String(userId);
  if (!isCustomer && !isProvider) throw forbidden(message || 'ليس لديك صلاحية لتنفيذ هذا الإجراء');
  return { isCustomer, isProvider };
};

// الفني يرد على الميتنج: قبول (مع رابط أو رابط تلقائي) أو رفض
const respondMeeting = async (meetingId, providerId, data = {}) => {
  if (!validId(meetingId)) throw notFound();
  const meeting = await Meeting.findById(meetingId);
  if (!meeting) throw notFound();
  assertParty(meeting, providerId);
  if (!meeting.providerId || meeting.providerId.toString() !== String(providerId)) {
    throw forbidden('فقط مقدم الخدمة صاحب الميتنج يمكنه الرد عليه');
  }

  const accept = data.accept === true || data.accept === 'true';
  const requestId = meeting.requestId || null;

  if (accept) {
    const provided = String(data.meetUrl || '').trim();
    if (provided.length > 500) throw bad('رابط الميتنج لا يمكن أن يتجاوز 500 حرف');
    meeting.meetUrl = provided || generateMeetUrl();
    meeting.status = 'accepted';
    meeting.respondedAt = new Date();
    await meeting.save();

    notify(
      meeting.customerId,
      'MEETING_ACCEPTED',
      'تم قبول الميتنج',
      `قبل مقدم الخدمة الميتنج يوم ${meeting.date} من ${meeting.timeFrom} إلى ${meeting.timeTo} — رابط الميتنج: ${meeting.meetUrl}`,
      requestId
    );
  } else {
    meeting.status = 'rejected';
    meeting.respondedAt = new Date();
    await meeting.save();

    notify(
      meeting.customerId,
      'MEETING_REJECTED',
      'تم رفض الميتنج',
      `رفض مقدم الخدمة الميتنج المقترح يوم ${meeting.date} من ${meeting.timeFrom} إلى ${meeting.timeTo}`,
      requestId
    );
  }

  return meeting;
};

// إكمال الميتنج — متاح لأي من الطرفين
const completeMeeting = async (meetingId, userId) => {
  if (!validId(meetingId)) throw notFound();
  const meeting = await Meeting.findById(meetingId);
  if (!meeting) throw notFound();
  assertParty(meeting, userId);
  meeting.status = 'completed';
  await meeting.save();
  return meeting;
};

// إلغاء الميتنج — متاح لأي من الطرفين
const cancelMeeting = async (meetingId, userId) => {
  if (!validId(meetingId)) throw notFound();
  const meeting = await Meeting.findById(meetingId);
  if (!meeting) throw notFound();
  assertParty(meeting, userId);
  meeting.status = 'cancelled';
  await meeting.save();
  return meeting;
};

module.exports = {
  proposeMeeting,
  getMyMeetings,
  respondMeeting,
  completeMeeting,
  cancelMeeting,
  generateMeetUrl
};
