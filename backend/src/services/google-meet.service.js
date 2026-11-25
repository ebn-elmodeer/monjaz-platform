// توليد روابط Google Meet حقيقية عبر Google Calendar API
// لو متغيرات البيئة غير مضبوطة بترجع الدالة null والـ fallback يتم في meeting.service
const { google } = require('googleapis');
const crypto = require('crypto');

const TIME_ZONE = 'Africa/Cairo';

// 'google' لو البيانات كلها موجودة، وإلا 'jitsi' (السلوك الافتراضي بدون إعداد)
const meetLinkProvider = () => {
  const { GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_CALENDAR_ID } = process.env;
  return GOOGLE_CLIENT_EMAIL && GOOGLE_PRIVATE_KEY && GOOGLE_CALENDAR_ID ? 'google' : 'jitsi';
};

// إنشاء حدث في التقويم بـConference Link واسترجاع رابط Meet — أي فشل=no link (بدون كسر الميتنج)
const generateGoogleMeetLink = async ({ title, description, startDateTime, endDateTime, attendees } = {}) => {
  try {
    if (meetLinkProvider() !== 'google') return null;

    const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
    // المفتاح يُخزَّن في Render بـ \n بدل الأسطر الجديدة — نرجّعه هنا لصيغة PEM
    const privateKey = String(process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
    const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';
    if (!clientEmail || !privateKey) return null;
    if (!startDateTime || !endDateTime) return null;

    const auth = new google.auth.JWT({
      email: clientEmail,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/calendar']
    });
    await auth.authorize();

    const calendar = google.calendar({ version: 'v3', auth });
    const event = {
      summary: String(title || 'ميتنج مُنجَز').slice(0, 200),
      description: String(description || '').slice(0, 1000),
      start: { dateTime: startDateTime, timeZone: TIME_ZONE },
      end: { dateTime: endDateTime, timeZone: TIME_ZONE },
      conferenceData: {
        createRequest: {
          requestId: crypto.randomBytes(16).toString('hex'),
          conferenceSolution: { key: { type: 'hangoutsMeet' } }
        }
      }
    };

    if (Array.isArray(attendees) && attendees.length) {
      event.attendees = attendees.filter(Boolean).map((email) => ({ email }));
    }

    const response = await calendar.events.insert({
      calendarId,
      conferenceDataVersion: 1,
      sendUpdates: 'none',
      resource: event
    });

    const data = response && response.data;
    if (data && data.hangoutLink) return data.hangoutLink;

    const entryPoints = data && data.conferenceData && Array.isArray(data.conferenceData.entryPoints)
      ? data.conferenceData.entryPoints
      : [];
    const video = entryPoints.find((entry) => entry && entry.entryPointType === 'video');
    return video && video.uri ? video.uri : null;
  } catch (_) {
    // انتهت الصلاحية / رفض Google / مشكلة شبكة → نرجع null فيتولّد رابط Jitsi
    return null;
  }
};

module.exports = {
  generateGoogleMeetLink,
  meetLinkProvider
};
