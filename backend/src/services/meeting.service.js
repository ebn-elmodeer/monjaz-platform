// ميتنج أونلاين: اقتراح من العميل، قبول/رفض من الفني، وإكمال/إلغاء من الطرفين
const mongoose = require('mongoose');
const crypto = require('crypto');
const Meeting = require('../models/Meeting');
const ServiceRequest = require('../models/ServiceRequest');
const User = require('../models/User');
const ProviderProfile = require('../models/ProviderProfile');
const Notification = require('../models/Notification');
const { generateGoogleMeetLink, meetLinkProvider } = require('./google-meet.service');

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

// رابط Jitsi احتياطي — يُستخدم لو Google Meet غير مضبوط أو فشل إنشاء الرابط
const generateJitsiUrl = () => `https://meet.jit.si/Monjaz-${crypto.randomBytes(5).toString('hex')}`;

const CAIRO_TIME_ZONE = 'Africa/Cairo';

// إزالة التوقيت الفعلية للقاهرة في التاريخ المطلوب (تراعي التوقيت الصيفي)
const cairoOffsetMinutes = (wallDateTime) => {
  try {
    const guess = new Date(`${wallDateTime}Z`);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: CAIRO_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(guess);
    const part = (type) => Number(parts.find((p) => p.type === type).value);
    const asUtc = Date.UTC(
      part('year'), part('month') - 1, part('day'),
      part('hour'), part('minute'), part('second')
    );
    return Math.round((asUtc - guess.getTime()) / 60000);
  } catch (_) {
    return 120; // القاهرة UTC+2 كقيمة افتراضية آمنة
  }
};

// RFC3339 من التاريخ + الوقت المخزنين، بإزالة توقيت القاهرة الصحيحة
const cairoIsoDateTime = (date, time) => {
  const wallDateTime = `${String(date)}T${String(time || '00:00')}:00`;
  const offset = cairoOffsetMinutes(wallDateTime);
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const minutes = String(absolute % 60).padStart(2, '0');
  return `${wallDateTime}${sign}${hours}:${minutes}`;
};

// لو مفيش وقت نهاية نضيف ساعة لوقت البداية (مع عبور منتصف الليل)
const plusOneHour = (date, time) => {
  const d = new Date(`${String(date)}T${String(time || '00:00')}:00Z`);
  d.setUTCHours(d.getUTCHours() + 1);
  const iso = d.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
};

// Google Meet هو المفضل، وJitsi هو الاحتياطي في كل الأحوال
const generateMeetUrl = async ({ date, timeFrom, timeTo, notes, customerName, providerName } = {}) => {
  if (meetLinkProvider() === 'google') {
    const end = timeTo ? { date, time: timeTo } : plusOneHour(date, timeFrom);
    const description = [
      `ميتنج بين ${customerName || 'العميل'} و${providerName || 'الفني'}`,
      `الموعد: ${date} من ${timeFrom} إلى ${end.time}`,
      notes ? `ملاحظات: ${notes}` : ''
    ].filter(Boolean).join('\n');

    const link = await generateGoogleMeetLink({
      title: `ميتنج مُنجَز — ${customerName || 'العميل'} مع ${providerName || 'الفني'}`,
      description,
      startDateTime: cairoIsoDateTime(date, timeFrom),
      endDateTime: cairoIsoDateTime(end.date, end.time),
      attendees: []
    });
    if (link) return { url: link, provider: 'google' };
  }
  return { url: generateJitsiUrl(), provider: 'jitsi' };
};

// مدة الفترة المحجوزة بالدقائق (مع التعامل مع عبور منتصف الليل)
const minutesBetween = (from, to) => {
  const [fh, fm] = String(from).split(':').map(Number);
  const [th, tm] = String(to).split(':').map(Number);
  let diff = (th * 60 + tm) - (fh * 60 + fm);
  if (diff <= 0) diff += 24 * 60;
  return diff;
};

// أي قيمة مدة تُضبط داخل النطاق 15..480، والقيمة الافتراضية عند القيم غير الرقمية
const clampDuration = (value, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), 15), 480);
};

// سعر الاستشارة: رقم غير سالب، والافتراضي 50 إن لم يكن لإعداد الفني قيمة صالحة
const normalizePrice = (value) => {
  if (value === undefined || value === null) return 50;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 50;
};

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

// إشعار الطرفين فور جاهزية رابط الميتنج (العميل + الفني)
const notifyMeetLinkReady = (customerId, providerId, url, requestId) => {
  if (!url) return;
  const message = `رابط الميتنج جاهز 🎥: ${url}`;
  notify(customerId, 'MEETING_LINK_READY', 'رابط الميتنج جاهز 🎥', message, requestId);
  notify(providerId, 'MEETING_LINK_READY', 'رابط الميتنج جاهز 🎥', message, requestId);
};

// العميل يقترح ميتنجًا مع فني — الرابط والسعر والمدة يُحددون هنا وقت الاقتراح
const proposeMeeting = async (customerId, data = {}) => {
  const providerId = data.providerId;
  if (!validId(providerId)) throw bad('معرف مقدم الخدمة غير صحيح');

  const provider = await User.findById(providerId).select('name role');
  if (!provider) throw bad('مقدم الخدمة غير موجود');
  if (provider.role !== 'provider') throw bad('المستخدم المحدد ليس مقدم خدمة');

  // إعدادات الفني للاستشارة: نسخة منه تُحفظ في الميتنج وقت الاقتراح
  const profile = await ProviderProfile.findOne({ userId: providerId })
    .select('consultationPrice consultationDuration')
    .lean();
  const price = normalizePrice(profile && profile.consultationPrice);
  const providerDuration = clampDuration(profile && profile.consultationDuration, 60);

  const date = String(data.date || '').trim();
  if (!DATE_RE.test(date)) throw bad('صيغة التاريخ غير صحيحة (YYYY-MM-DD)');

  const timeFrom = String(data.timeFrom || '').trim();
  const timeTo = String(data.timeTo || '').trim();
  if (!TIME_RE.test(timeFrom) || !TIME_RE.test(timeTo)) throw bad('صيغة الوقت غير صحيحة (HH:mm)');

  const notes = String(data.notes || '').trim();
  if (notes.length > 500) throw bad('الملاحظات لا يمكن أن تتجاوز 500 حرف');

  // الرابط يتولّد وقت الاقتراح عشان الطرفين يشوفوه فورًا — وensureMeetUrl يفضل fallback للسجلات القديمة
  const customer = await User.findById(customerId).select('name').lean();
  const customerName = (customer && customer.name) || 'العميل';
  let generated;
  try {
    generated = await generateMeetUrl({
      date,
      timeFrom,
      timeTo,
      notes,
      customerName,
      providerName: provider.name || 'الفني'
    });
  } catch (_) {
    generated = { url: generateJitsiUrl(), provider: 'jitsi' };
  }
  const meetUrl = generated.url;
  const meetProvider = generated.provider || 'jitsi';

  // المدة: إن بعت العميل durationMinutes نعتمد الفترة المحجوزة فعليًا (timeFrom/timeTo)
  // ونرجع لرقمه لو كانت الفترة غير صالحة، وإلا نستخدم مدة الفني الافتراضية.
  // في كل الحالات تُضبط المدة داخل النطاق 15..480 دقيقة.
  let durationMinutes;
  if (data.durationMinutes !== undefined && data.durationMinutes !== null && data.durationMinutes !== '') {
    const slot = minutesBetween(timeFrom, timeTo);
    durationMinutes = (slot >= 15 && slot <= 480)
      ? clampDuration(slot, providerDuration)
      : clampDuration(data.durationMinutes, providerDuration);
  } else {
    durationMinutes = providerDuration;
  }

  const requestId = optionalId(data.requestId, 'الطلب');
  const serviceId = optionalId(data.serviceId, 'الخدمة');

  // لما الميتنج مرتبط بطلب كشف عن بُعد => غرضه "كشف" وليس "استشارة" (الطلب لسه متخزن في requestId)
  let purpose = 'consultation';
  if (requestId) {
    const linkedRequest = await ServiceRequest.findById(requestId).select('inspectionType').lean();
    if (linkedRequest && linkedRequest.inspectionType === 'remote') {
      purpose = 'inspection';
    }
  }

  const meeting = await Meeting.create({
    customerId,
    providerId,
    requestId,
    serviceId,
    purpose,
    date,
    timeFrom,
    timeTo,
    notes,
    durationMinutes,
    price,
    meetUrl,
    meetProvider,
    status: 'proposed',
    createdBy: customerId
  });

  notify(
    providerId,
    'MEETING_PROPOSED',
    'ميتنج جديد',
    `اقترح ${customerName} ميتنجًا جديدًا يوم ${date} من ${timeFrom} إلى ${timeTo}${notes ? ` — ${notes}` : ''} — الاستشارة ${price} ج.م / ${durationMinutes} دقيقة`,
    requestId
  );
  notifyMeetLinkReady(customerId, providerId, meetUrl, requestId);

  return meeting;
};

// الفني ينشئ ميتنج مع عميل طلب مقبول — العميل والخدمة والسعر/المدة تُؤخذ من الطلب وإعدادات الفني، لا من العميل
const proposeMeetingByProvider = async (providerId, data = {}) => {
  const requestId = data.requestId;
  if (!validId(requestId)) throw bad('معرف الطلب غير صحيح');

  const request = await ServiceRequest.findById(requestId).lean();
  if (!request) throw fail('الطلب غير موجود', 404);
  if (!request.providerId || request.providerId.toString() !== String(providerId)) {
    throw forbidden('ليس لديك صلاحية لإنشاء ميتنج لهذا الطلب');
  }
  const customerId = request.customerId;
  if (!customerId) throw bad('العميل غير موجود في هذا الطلب');

  // إعدادات الفني للاستشارة: نسخة منه تُحفظ في الميتنج وقت الإنشاء
  const profile = await ProviderProfile.findOne({ userId: providerId })
    .select('consultationPrice consultationDuration')
    .lean();
  const price = normalizePrice(profile && profile.consultationPrice);
  const providerDuration = clampDuration(profile && profile.consultationDuration, 60);

  // نفس التحقق المستخدم في اقتراح العميل
  const date = String(data.date || '').trim();
  if (!DATE_RE.test(date)) throw bad('صيغة التاريخ غير صحيحة (YYYY-MM-DD)');

  const timeFrom = String(data.timeFrom || '').trim();
  const timeTo = String(data.timeTo || '').trim();
  if (!TIME_RE.test(timeFrom) || !TIME_RE.test(timeTo)) throw bad('صيغة الوقت غير صحيحة (HH:mm)');

  const notes = String(data.notes || '').trim();
  if (notes.length > 500) throw bad('الملاحظات لا يمكن أن تتجاوز 500 حرف');

  // الرابط يتولّد فور الإنشاء — الفني والعميل يشوفوه من غير ما يستنوا موعد الميتنج
  const provider = await User.findById(providerId).select('name').lean();
  const providerName = (provider && provider.name) || 'الفني';
  const customer = await User.findById(customerId).select('name').lean();
  const customerName = (customer && customer.name) || 'العميل';
  let generated;
  try {
    generated = await generateMeetUrl({
      date,
      timeFrom,
      timeTo,
      notes,
      customerName,
      providerName
    });
  } catch (_) {
    generated = { url: generateJitsiUrl(), provider: 'jitsi' };
  }
  const meetUrl = generated.url;
  const meetProvider = generated.provider || 'jitsi';

  let durationMinutes;
  if (data.durationMinutes !== undefined && data.durationMinutes !== null && data.durationMinutes !== '') {
    const slot = minutesBetween(timeFrom, timeTo);
    durationMinutes = (slot >= 15 && slot <= 480)
      ? clampDuration(slot, providerDuration)
      : clampDuration(data.durationMinutes, providerDuration);
  } else {
    durationMinutes = providerDuration;
  }

  // الخدمة والغرض من الطلب — لا نثق في قيم العميل (الفني هو صاحب الطلب)
  const serviceId = request.serviceId || null;
  const purpose = request.inspectionType === 'remote' ? 'inspection' : 'consultation';

  const meeting = await Meeting.create({
    customerId,
    providerId,
    requestId: request._id,
    serviceId,
    purpose,
    date,
    timeFrom,
    timeTo,
    notes,
    durationMinutes,
    price,
    meetUrl,
    meetProvider,
    status: 'proposed',
    createdBy: providerId
  });

  const requestLabel = request.orderNumber || requestId.toString();
  notify(
    customerId,
    'MEETING_PROPOSED',
    'الفني يقترح ميتنج 🎥',
    `اقترح ${providerName} ميتنجًا معك يوم ${date} من ${timeFrom} إلى ${timeTo} لشرح المشكلة ومناقشتها${notes ? ` — ${notes}` : ''} — الطلب ${requestLabel} — الاستشارة ${price} ج.م / ${durationMinutes} دقيقة`,
    request._id
  );
  notifyMeetLinkReady(customerId, providerId, meetUrl, request._id);

  // تدقيق fire-and-forget — فشل التدقيق لا يكسر إنشاء الميتنج
  try {
    const auditService = require('./audit.service');
    if (typeof auditService.record === 'function') {
      auditService.record({
        actorId: providerId,
        action: 'MEETING_PROPOSED_BY_PROVIDER',
        targetType: 'Meeting',
        targetId: meeting._id.toString(),
        details: `طلب ${requestLabel} — ${date} ${timeFrom}-${timeTo}`
      });
    }
  } catch (_) {}

  return meeting;
};

// حالات الميتنج اللي ليها رابط — المستبعدة (مرفوض/ملغي) ما بيولّدوش رابط
const LINKABLE_STATUSES = ['proposed', 'accepted', 'completed'];

// fallback للسجلات القديمة اللي اتنشأت قبل توليد الرابط وقت الإنشاء:
// أي ميتنج مقترح/مؤكد/مكتمل وبدون رابط ياخد رابط عند قراءته — أو من نقطة ensure-link — بدون cron
const ensureMeetUrl = async (meeting) => {
  if (!meeting || meeting.meetUrl) return meeting;
  if (!LINKABLE_STATUSES.includes(String(meeting.status || '').toLowerCase())) return meeting;
  try {
    const customerName = (meeting.customerId && meeting.customerId.name) || 'العميل';
    const providerName = (meeting.providerId && meeting.providerId.name) || 'الفني';
    const { url, provider } = await generateMeetUrl({
      date: meeting.date,
      timeFrom: meeting.timeFrom,
      timeTo: meeting.timeTo,
      notes: meeting.notes,
      customerName,
      providerName
    });
    if (!url) return meeting;
    meeting.meetUrl = url;
    meeting.meetProvider = provider || 'jitsi';
    await Meeting.updateOne(
      { _id: meeting._id },
      { $set: { meetUrl: url, meetProvider: meeting.meetProvider } }
    );
    const customerId = meeting.customerId && (meeting.customerId._id || meeting.customerId);
    const providerId = meeting.providerId && (meeting.providerId._id || meeting.providerId);
    notifyMeetLinkReady(customerId, providerId, url, meeting.requestId);
  } catch (_) {}
  return meeting;
};

// قائمة ميتنجات المستخدم (عميل أو فني) — الأقرب موعدًا أولًا
const getMyMeetings = async (userId) => {
  const meetings = await Meeting.find({ $or: [{ customerId: userId }, { providerId: userId }] })
    .sort({ date: 1, timeFrom: 1 })
    .populate('providerId', 'name profileImage phone')
    .populate('customerId', 'name profileImage phone')
    .populate('serviceId', 'name icon')
    .lean();
  return Promise.all(meetings.map(ensureMeetUrl));
};

// تأكيد أن المستخدم طرف في الميتنج
const assertParty = (meeting, userId, message) => {
  const customerId = meeting.customerId && (meeting.customerId._id || meeting.customerId);
  const providerId = meeting.providerId && (meeting.providerId._id || meeting.providerId);
  const isCustomer = customerId && customerId.toString() === String(userId);
  const isProvider = providerId && providerId.toString() === String(userId);
  if (!isCustomer && !isProvider) throw forbidden(message || 'ليس لديك صلاحية لتنفيذ هذا الإجراء');
  return { isCustomer, isProvider };
};

// تفاصيل ميتنج واحد — متاحة لأطراف الميتنج فقط
const getMeetingById = async (meetingId, userId) => {
  if (!validId(meetingId)) throw notFound();
  const meeting = await Meeting.findById(meetingId)
    .populate('providerId', 'name profileImage phone')
    .populate('customerId', 'name profileImage phone')
    .populate('serviceId', 'name icon')
    .lean();
  if (!meeting) throw notFound();
  assertParty(meeting, userId);
  return ensureMeetUrl(meeting);
};

// نقطة يدوية لتوليد رابط ميتنج قديم بدون رابط (لأطراف الميتنج فقط)
const ensureMeetingLink = async (meetingId, userId) => {
  if (!validId(meetingId)) throw notFound();
  const meeting = await Meeting.findById(meetingId)
    .populate('providerId', 'name')
    .populate('customerId', 'name')
    .lean();
  if (!meeting) throw notFound();
  assertParty(meeting, userId);
  const updated = await ensureMeetUrl(meeting);
  return { meetUrl: updated.meetUrl || '', meetProvider: updated.meetProvider || '' };
};

// الفني يرد على الميتنج: قبول (بالرابط المولّد وقت الاقتراح أو رابط بديل صالح) أو رفض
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
    // الرابط المولّد وقت الاقتراح هو الافتراضي — لا يُستبدل برابط عشوائي جديد عند القبول.
    // استبداله يتم فقط لو أرسل الفني/الأدمن صراحةً رابط http(s) صالحًا.
    const provided = data.meetUrl === undefined || data.meetUrl === null ? '' : String(data.meetUrl).trim();
    if (provided) {
      if (provided.length > 500) throw bad('رابط الميتنج لا يمكن أن يتجاوز 500 حرف');
      if (!/^https?:\/\//i.test(provided)) throw bad('رابط الميتنج يجب أن يبدأ بـ http أو https');
      meeting.meetUrl = provided;
      meeting.meetProvider = 'custom'; // رابط أرسله الفني/الأدمن صراحةً
    }
    meeting.status = 'accepted';
    meeting.respondedAt = new Date();
    await meeting.save();

    notify(
      meeting.customerId,
      'MEETING_ACCEPTED',
      'تم قبول الميتنج',
      `قبل مقدم الخدمة الميتنج يوم ${meeting.date} من ${meeting.timeFrom} إلى ${meeting.timeTo}${meeting.meetUrl ? ` — رابط الميتنج جاهز 🎥: ${meeting.meetUrl}` : ''}`,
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
  proposeMeetingByProvider,
  getMyMeetings,
  getMeetingById,
  ensureMeetingLink,
  respondMeeting,
  completeMeeting,
  cancelMeeting,
  generateMeetUrl,
  generateJitsiUrl
};
