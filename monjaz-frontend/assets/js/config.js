const CONFIG = {
  API_BASE_URL: "https://monjaz-platform.onrender.com/api",
  SERVER_URL: "https://monjaz-platform.onrender.com",
  TOKEN_KEY: "monjaz_token",
  USER_KEY: "monjaz_user",
  COMPARE_KEY: "monjaz_compare_list",
  // رقم واتساب الدعم — غيّره لرقمك: كود الدولة بدون + ثم الرقم
  SUPPORT_WA: "201000000000",
  waLink: function (msg) {
    return "https://wa.me/" + this.SUPPORT_WA + (msg ? "?text=" + encodeURIComponent(msg) : "");
  },
};
