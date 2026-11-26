const meetingService = require('../services/meeting.service');

// أخطاء التحقق (422) والصلاحية (403) تصل من الخدمة عبر error.status
const handleError = (res, error, label) => {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error.name === 'ValidationError') {
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: Object.values(error.errors).map((e) => e.message)
    });
  }
  console.error(label, error);
  return res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
};

// تسجيل تدقيق fire-and-forget — لا يكسر الطلب لو خدمة التدقيق غير متوفرة
const auditAction = (req, action, meeting, details) => {
  try {
    const auditService = require('../services/audit.service');
    if (typeof auditService.record !== 'function') return;
    auditService.record({
      actorId: req.user.userId,
      actorName: req.user.name || '',
      action,
      targetType: 'Meeting',
      targetId: meeting && meeting._id ? meeting._id.toString() : undefined,
      details: details || ''
    });
  } catch (e) {
    // تجاهل — التدقيق لا يجب أن يفشل العملية الأصلية
  }
};

const proposeMeeting = async (req, res) => {
  try {
    const meeting = await meetingService.proposeMeeting(req.user.userId, req.body);
    auditAction(req, 'MEETING_PROPOSED', meeting, `${meeting.date} ${meeting.timeFrom}-${meeting.timeTo}`);
    res.status(201).json({
      success: true,
      message: 'تم اقتراح الميتنج ✓',
      data: meeting
    });
  } catch (error) {
    handleError(res, error, 'Propose meeting error:');
  }
};

// الفني ينشئ ميتنج مباشرةً مع عميل طلب مقبول
const proposeByProvider = async (req, res) => {
  try {
    const meeting = await meetingService.proposeMeetingByProvider(req.user.userId, req.body);
    res.status(201).json({
      success: true,
      message: 'تم إنشاء الميتنج ✓',
      data: meeting
    });
  } catch (error) {
    handleError(res, error, 'Propose meeting by provider error:');
  }
};

const getMyMeetings = async (req, res) => {
  try {
    const meetings = await meetingService.getMyMeetings(req.user.userId);
    res.json({ success: true, data: { meetings } });
  } catch (error) {
    handleError(res, error, 'Get my meetings error:');
  }
};

const getMeeting = async (req, res) => {
  try {
    const meeting = await meetingService.getMeetingById(req.params.id, req.user.userId);
    res.json({ success: true, data: { meeting } });
  } catch (error) {
    handleError(res, error, 'Get meeting error:');
  }
};

// توليد رابط لميتنج قديم بدون رابط (الخدمة تتحقق من كون المستخدم طرفًا فيه)
const ensureLink = async (req, res) => {
  try {
    const link = await meetingService.ensureMeetingLink(req.params.id, req.user.userId);
    res.json({ success: true, data: link });
  } catch (error) {
    handleError(res, error, 'Ensure meeting link error:');
  }
};

const respondMeeting = async (req, res) => {
  try {
    const accept = req.body.accept === true || req.body.accept === 'true';
    const meeting = await meetingService.respondMeeting(req.params.id, req.user.userId, req.body);
    auditAction(req, accept ? 'MEETING_ACCEPTED' : 'MEETING_REJECTED', meeting, meeting.meetUrl || '');
    res.json({
      success: true,
      message: accept ? 'تم قبول الميتنج ✓' : 'تم رفض الميتنج',
      data: meeting
    });
  } catch (error) {
    handleError(res, error, 'Respond meeting error:');
  }
};

const completeMeeting = async (req, res) => {
  try {
    const meeting = await meetingService.completeMeeting(req.params.id, req.user.userId);
    auditAction(req, 'MEETING_COMPLETED', meeting);
    res.json({ success: true, message: 'تم إكمال الميتنج ✓', data: meeting });
  } catch (error) {
    handleError(res, error, 'Complete meeting error:');
  }
};

const cancelMeeting = async (req, res) => {
  try {
    const meeting = await meetingService.cancelMeeting(req.params.id, req.user.userId);
    auditAction(req, 'MEETING_CANCELLED', meeting);
    res.json({ success: true, message: 'تم إلغاء الميتنج', data: meeting });
  } catch (error) {
    handleError(res, error, 'Cancel meeting error:');
  }
};

module.exports = {
  proposeMeeting,
  proposeByProvider,
  getMyMeetings,
  getMeeting,
  ensureLink,
  respondMeeting,
  completeMeeting,
  cancelMeeting
};
