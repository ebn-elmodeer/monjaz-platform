const __PROD_API = "https://monjaz-platform.onrender.com/api";
const __PROD_SRV = "https://monjaz-platform.onrender.com";
// داخل التطبيق (Capacitor WebView) نستخدم السحابة دائمًا — يُكتشف عبر جسر Capacitor الأصلي
function __isNativeApp() {
  try {
    if (typeof window !== "undefined" && window.Capacitor) {
      if (typeof window.Capacitor.isNativePlatform === "function") return window.Capacitor.isNativePlatform();
      return true;
    }
    if (typeof location !== "undefined" && (location.protocol === "capacitor:" || location.protocol === "ionic:")) return true;
  } catch (e) {}
  return false;
}
// اللوكال = لابتوب عبر http فقط — أي https (ومنها WebView التطبيق) = سحابة
const __LOCAL = !__isNativeApp() && typeof location !== "undefined" &&
  (location.hostname === "localhost" || location.hostname === "127.0.0.1") &&
  location.protocol === "http:";
const CONFIG = {
  // تلقائي: محليًا يكلم سيرفر اللابتوب، ومنشورًا يكلم Render — من غير تبديل يدوي
  API_BASE_URL: __LOCAL ? "http://localhost:5000/api" : __PROD_API,
  SERVER_URL: __LOCAL ? "http://localhost:5000" : __PROD_SRV,
  TOKEN_KEY: "monjaz_token",
  USER_KEY: "monjaz_user",
  COMPARE_KEY: "monjaz_compare_list",
  // رقم واتساب الدعم — كود الدولة بدون + ثم الرقم
  SUPPORT_WA: "201555972489",
  // رقم محفظة المنصة (فودافون كاش) — يظهر في كل تعليمات الدفع
  PLATFORM_WALLET: "01555972489",
  // إعدادات Firebase Phone Auth (تتحط لما تعمل المشروع — مفاتيح عامة آمنة)
  // انسخها من Firebase Console ← Project settings ← Your apps (Web): apiKey, authDomain, projectId
  FIREBASE: null,
  // مثال بعد الإعداد:
  // FIREBASE: { apiKey: "AIza...", authDomain: "monjaz-xxxxx.firebaseapp.com", projectId: "monjaz-xxxxx" },
  waLink: function (msg) {
    return "https://wa.me/" + this.SUPPORT_WA + (msg ? "?text=" + encodeURIComponent(msg) : "");
  },
};
