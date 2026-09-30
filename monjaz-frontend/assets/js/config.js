const __PROD_API = "https://monjaz-platform.onrender.com/api";
const __PROD_SRV = "https://monjaz-platform.onrender.com";
// داخل التطبيق (Capacitor) نستخدم السحابة دائمًا — اللوكال للابتوب فقط عبر http
const __INAPP = typeof location !== "undefined" && (location.protocol === "capacitor:" || location.protocol === "ionic:");
const __LOCAL = !__INAPP && typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1");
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
  waLink: function (msg) {
    return "https://wa.me/" + this.SUPPORT_WA + (msg ? "?text=" + encodeURIComponent(msg) : "");
  },
};
