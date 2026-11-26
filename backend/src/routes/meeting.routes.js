const express = require('express');
const router = express.Router();
const meetingController = require('../controllers/meeting.controller');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');

// كل المسارات تتطلب مصادقة (الملكية تُتحقق داخل الخدمة)
router.use(authMiddleware);

// الفني ينشئ ميتنج مع عميل طلبه مباشرةً (مسار مختلف عن مسار العميل)
router.post('/by-provider', requireRole('provider'), meetingController.proposeByProvider);

// العميل يقترح ميتنجًا جديدًا
router.post('/', requireRole('customer'), meetingController.proposeMeeting);

// ميتنجات المستخدم (عميل أو فني)
router.get('/my', meetingController.getMyMeetings);

// توليد رابط لميتنج قديم بدون رابط — قبل المسارات العامة (/meetings/:id/...)
router.patch('/:id/ensure-link', meetingController.ensureLink);

// تفاصيل ميتنج واحد — التحقق من كون المستخدم طرفًا فيه داخل الخدمة
router.get('/:id', meetingController.getMeeting);

// الفني يرد على الميتنج (قبول/رفض)
router.patch('/:id/respond', requireRole('provider'), meetingController.respondMeeting);

// إكمال أو إلغاء — لأي طرف في الميتنج
router.patch('/:id/complete', meetingController.completeMeeting);
router.patch('/:id/cancel', meetingController.cancelMeeting);

module.exports = router;
