// التحقق من توكن Firebase Phone Auth — يثبت ملكية رقم الهاتف عبر SMS حقيقي
let admin = null;

const getAdmin = () => {
  if (admin) return admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error('Firebase غير مهيأ على السيرفر (FIREBASE_SERVICE_ACCOUNT)');
  }
  let creds;
  try {
    creds = JSON.parse(raw);
  } catch (e) {
    throw new Error('بيانات Firebase غير صالحة');
  }
  admin = require('firebase-admin');
  if (admin.apps.length === 0) {
    admin.initializeApp({ credential: admin.credential.cert(creds) });
  }
  return admin;
};

// يتحقق من idToken ويرجع الرقم الموثق بصيغة E.164 (+2010...)
const verifyPhoneToken = async (idToken) => {
  if (!idToken) {
    throw new Error('رمز التحقق مطلوب');
  }
  const fb = getAdmin();
  let decoded;
  try {
    decoded = await fb.auth().verifyIdToken(idToken);
  } catch (e) {
    throw new Error('رمز التحقق غير صحيح أو منتهي — ابعت كود جديد');
  }
  if (!decoded.phone_number) {
    throw new Error('التوكن لا يحمل رقم هاتف موثق');
  }
  return decoded.phone_number;
};

// +2010xxxxxxxxx ← 01xxxxxxxxx للمقارنة مع صيغة الداتا
const normalizeEgPhone = (phone) => {
  const p = String(phone || '').replace(/[\s-]/g, '');
  if (/^\+201[0-9]{9}$/.test(p)) return '0' + p.slice(3);
  return p;
};

module.exports = { verifyPhoneToken, normalizeEgPhone };
