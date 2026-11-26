/* AuthManager + guards + shared UI helpers */

/* ============================================================
   🛡️ حماية XSS — كل نص جاي من السيرفر/المستخدم لازم يعدّي هنا
   قبل ما يتحط جوه innerHTML. الاستخدام: esc(القيمة)
   ============================================================ */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
window.esc = esc;
window.MnjzEsc = esc;

/* التحقق من مسار إعادة التوجيه — يقبل مسار نسبي داخل الموقع فقط (يمنع Open Redirect / XSS) — يدعم الروابط بدون امتداد وبـ .html */
function safeNext(v, fallback) {
  var fb = fallback || "home.html";
  if (!v || typeof v !== "string") return fb;
  return /^[\w\-.\/]+(\.html)?(\?[\w=&%.\-\/]*)?$/.test(v) ? v : fb;
}
window.safeNext = safeNext;

class AuthManager {
  // تذكرني: true = حفظ دائم (localStorage)، false = جلسة المتصفح فقط (sessionStorage تتمسح بقفل التبويب)
  static saveSession(token, user, remember = true) {
    const store = remember ? localStorage : sessionStorage;
    const other = remember ? sessionStorage : localStorage;
    store.setItem(CONFIG.TOKEN_KEY, token);
    store.setItem(CONFIG.USER_KEY, JSON.stringify(user));
    other.removeItem(CONFIG.TOKEN_KEY);
    other.removeItem(CONFIG.USER_KEY);
  }
  static _store() {
    return localStorage.getItem(CONFIG.TOKEN_KEY) ? localStorage : sessionStorage;
  }
  static getToken() { return localStorage.getItem(CONFIG.TOKEN_KEY) || sessionStorage.getItem(CONFIG.TOKEN_KEY); }
  static getUser() {
    try { return JSON.parse(this._store().getItem(CONFIG.USER_KEY) || "null"); }
    catch (e) { return null; }
  }
  static setUser(user) {
    this._store().setItem(CONFIG.USER_KEY, JSON.stringify(user));
  }
  static isAuthenticated() { return !!this.getToken(); }
  static logout(redirect = "../../index.html") {
    localStorage.removeItem(CONFIG.TOKEN_KEY);
    localStorage.removeItem(CONFIG.USER_KEY);
    sessionStorage.removeItem(CONFIG.TOKEN_KEY);
    sessionStorage.removeItem(CONFIG.USER_KEY);
    window.location.href = redirect;
  }
  static async refreshUser() {
    try {
      const res = await ApiService.getMe();
      const u = res.data && res.data.user ? res.data.user : res.data;
      if (u) this.setUser(u);
      return u;
    } catch (e) { return this.getUser(); }
  }
  static requireAuth(roles, loginPath = "../auth/login.html") {
    if (!this.isAuthenticated()) {
      // نضيف next عشان يرجّع للصفحة اللي كان عايزها بعد الدخول (زي صفحة الباقة)
      let next = "";
      try { next = location.pathname + location.search; } catch (e) {}
      window.location.href = loginPath + (next && !next.includes("login") ? "?next=" + encodeURIComponent(next) : "");
      return null;
    }
    const u = this.getUser();
    if (roles && roles.length && !roles.includes(u.role)) {
      if (u.role === "customer") window.location.href = "../customer/home.html";
      else if (u.role === "provider") window.location.href = "../provider/dashboard.html";
      else if (u.role === "admin") window.location.href = "../admin/dashboard.html";
      else window.location.href = "../../index.html";
      return null;
    }
    return u;
  }
}

function toast(msg, type = "success") {
  let c = document.getElementById("toastContainer");
  if (!c) {
    c = document.createElement("div");
    c.id = "toastContainer";
    c.className = "toast-container position-fixed bottom-0 start-0 p-3";
    c.style.zIndex = "2000";
    document.body.appendChild(c);
  }
  const el = document.createElement("div");
  el.className = "toast align-items-center text-bg-" + (type === "error" ? "danger" : type === "info" ? "info" : "success") + " border-0 show";
  el.innerHTML = '<div class="d-flex"><div class="toast-body">' + esc(msg) + '</div></div>';
  c.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function setLoading(btn, on, txt) {
  if (!btn) return;
  if (on) { btn.dataset.orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = txt || "جاري التنفيذ..."; }
  else { btn.disabled = false; if (btn.dataset.orig) btn.innerHTML = btn.dataset.orig; }
}

function showAlert(id, msg) {
  const a = document.getElementById(id);
  if (!a) { if (msg) toast(msg, "error"); return; }
  if (!msg) { a.classList.add("d-none"); return; }
  a.innerText = msg;
  a.classList.remove("d-none");
}

function statusBadge(status) {
  const map = {
    PENDING: "warning", ACCEPTED: "primary", ON_THE_WAY: "info", ARRIVED: "info",
    STARTED: "primary", COMPLETED: "success", RATED: "success",
    REJECTED: "danger", CANCELLED: "secondary",
  };
  const label = t("st_" + status);
  return '<span class="badge text-bg-' + (map[status] || "secondary") + '">' + label + "</span>";
}

function avatarHtml(name, img) {
  const ch = String((name || "؟").trim().charAt(0) || "؟").replace(/["<>]/g, "");
  if (img) return '<img src="' + esc(Mnjz.imgUrl(img)) + '" class="rounded-circle" width="48" height="48" style="object-fit:cover" alt="" loading="lazy" decoding="async" data-avname="' + ch + '" onerror="avatarImgFallback(this)">';
  return '<div class="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold" style="width:48px;height:48px">' + ch + "</div>";
}
// أي صورة بروفايل مكسورة (مثلًا ملف مش موجود على السيرفر) ترجع للحرف الافتراضي بدل أيقونة مكسورة
function avatarImgFallback(img) {
  try {
    var d = document.createElement("div");
    d.className = "rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold";
    d.style.cssText = "width:48px;height:48px";
    d.textContent = img.getAttribute("data-avname") || "؟";
    img.replaceWith(d);
  } catch (e) { try { img.style.display = "none"; } catch (_) {} }
}

// أفاتار قابل للضغط: الوقوف عليه يُظهر أيقونة كاميرا والضغط يفتح اختيار صورة
function avatarEditHtml(name, img, size) {
  size = size || 96;
  const safe = String(name || "؟").replace(/[<>&"]/g, "");
  const inner = img
    ? '<img src="' + esc(Mnjz.imgUrl(img)) + '" width="' + size + '" height="' + size + '" alt="" loading="lazy" decoding="async">'
    : '<div class="avatar-initial bg-primary text-white d-flex align-items-center justify-content-center fw-bold" style="width:' + size + "px;height:" + size + "px;font-size:" + Math.round(size / 2.5) + 'px">' + (safe.trim().charAt(0) || "؟") + "</div>";
  return '<span class="avatar-edit" role="button" tabindex="0" title="اضغط لتغيير صورتك">' + inner + '<span class="avatar-overlay"><i class="fa-solid fa-camera"></i></span></span>';
}

function starsHtml(r) {
  r = Number(r) || 0;
  let s = "";
  for (let i = 1; i <= 5; i++) s += '<i class="fa-solid fa-star ' + (i <= Math.round(r) ? "text-warning" : "text-secondary opacity-25") + '"></i>';
  return s + ' <span class="fw-bold">' + r.toFixed(1) + "</span>";
}

document.addEventListener("DOMContentLoaded", () => {
  // ===== الدارك مود: تهيئة + زر تبديل تلقائي في كل الصفحات =====
  // data-theme للتنسيقات المخصصة + data-bs-theme ليتكيف بوتستراب نفسه (نصوص/أزرار/جداول/فورم)
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.setAttribute("data-bs-theme", t === "dark" ? "dark" : "light");
    try { localStorage.setItem("monjaz_theme", t); } catch (e) {}
    const btn = document.getElementById("themeToggle");
    if (btn) btn.innerHTML = t === "dark" ? "☀️" : "🌙";
  }
  try {
    applyTheme(localStorage.getItem("monjaz_theme") || "light");
    const nav = document.querySelector(".navbar .container, .navbar .container-fluid");
    if (nav && !document.getElementById("themeToggle")) {
      const btn = document.createElement("button");
      btn.id = "themeToggle";
      btn.className = "btn btn-outline-secondary btn-sm theme-toggle";
      btn.title = "وضع ليلي / نهاري";
      btn.setAttribute("aria-label", "تبديل الوضع الليلي / النهاري");
      btn.innerHTML = document.documentElement.getAttribute("data-theme") === "dark" ? "☀️" : "🌙";
      btn.addEventListener("click", () => {
        applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
      });
      nav.appendChild(btn);
    }
  } catch (e) {}
  document.querySelectorAll("[data-logout]").forEach((b) =>
    b.addEventListener("click", () => AuthManager.logout(b.dataset.logout))
  );
  try { applyI18n(); } catch (e) {}
});

/* ===== نظام اللغتين AR/EN — قاموس مركزي + زر تبديل تلقائي ===== */
const I18N = {
  ar: {
    app_name: "مُنجَز",
    nav_home: "الرئيسية", nav_services: "استعراض الخدمات", nav_requests: "طلباتي",
    nav_login: "تسجيل الدخول", nav_register: "حساب جديد", nav_logout: "خروج",
    nav_dashboard: "لوحتي", nav_tech_dash: "لوحة الفني", nav_admin: "الإدارة",
    lang_btn: "EN", lang_title: "English",
    st_PENDING: "في انتظار قبول مقدم الخدمة", st_ACCEPTED: "تم قبول الطلب",
    st_ON_THE_WAY: "الفني في الطريق إليك", st_ARRIVED: "الفني وصل للموقع",
    st_STARTED: "الخدمة بدأت", st_COMPLETED: "اكتملت الخدمة", st_RATED: "تم التقييم",
    st_REJECTED: "مقدم الخدمة اعتذر عن قبول الطلب", st_CANCELLED: "تم إلغاء الطلب",
    cm_loading: "جاري التحميل...", cm_no_results: "لا توجد نتائج.",
    cm_load_err: "تعذر التحميل — تأكد من تشغيل السيرفر",
    cm_back: "← رجوع", cm_send: "إرسال", cm_save: "حفظ", cm_cancel: "إلغاء", cm_close: "إغلاق",
    cm_retry: "حاول مرة أخرى", cm_details: "التفاصيل", cm_search: "بحث",
    // اللاندنج
    ld_title: "مُنجَز — خدماتك المنزلية أسهل وأسرع وأكثر أمانًا",
    ld_hero: "خدماتك المنزلية… أسهل، أسرع، وأكثر أمانًا",
    ld_hero_sub: "سباكة • كهرباء • تكييف • نجارة — فنيون موثّقون بالبطاقة والسيلفي، دفع بالمحفظة بضمان المنصة.",
    ld_svc_ph: "اختر الخدمة...", ld_q_ph: "ابحث باسم الفني أو المنطقة...",
    ld_search_btn: "ابحث عن فني", ld_techs: "فني معتمد", ld_svcs: "خدمة متاحة", ld_resp: "دقيقة استجابة",
    ld_rate: "متوسط التقييم", ld_avail: "توثيق بالبطاقة والسيلفي وصور الشغل",
    ld_checked: "قارن حتى 3 فنيين قبل ما تختار", ld_gold: "تقييمات من شغل حقيقي فقط",
    ld_emg: "عطل طارئ؟", ld_emg_txt: "تسريب أو ماس كهربائي — اطلب فنيًا فوريًا الآن",
    ld_emg_btn: "طلب فوري ←", ld_emg_nav: "طلب طارئ فوري",
    ld_browse: "تصفح خدمات الصيانة", ld_all_tech: "عرض كل الفنيين ←",
    ld_how: "كيف تعمل منصة مُنجَز؟",
    ld_s1: "اختر الخدمة", ld_s1d: "ابحث وقارن حتى 3 فنيين موثّقين",
    ld_s2: "حجز الكشف مقدمًا", ld_s2d: "ادفع رسوم الكشف لمحفظة المنصة قبل قبول الفني",
    ld_s3: "الكشف والاتفاق على السعر", ld_s3d: "كشف بالفيديو أو ميداني، ثم اتفق على السعر النهائي",
    ld_s4: "التنفيذ والتقييم", ld_s4d: "التنفيذ والدفع بعد الاتفاق على السعر، ثم قيّم الخدمة",
    ld_why: "لماذا يثق فينا الآلاف؟",
    ld_t1: "فنيون موثّقون", ld_t1d: "فحص هوية ومراجعة إدارية قبل التفعيل",
    ld_t2: "أسعار شفافة", ld_t2d: "رسوم المعاينة معلنة والدفع محفظة بضمان بعد الاتفاق",
    ld_t3: "استجابة سريعة", ld_t3d: "متوسط الوصول خلال 30 دقيقة داخل التغطية",
    ld_t4: "تواصل مباشر", ld_t4d: "محادثة فورية واتصال مع الفني لكل طلب",
    ld_t5: "تقييمات حقيقية", ld_t5d: "تقييمات من عملاء نفذوا الخدمة فعلًا",
    ld_join: "هل أنت فني محترف؟ انضم لشبكة مُنجَز",
    ld_join_d: "+4500 طلب شهريًا • رضا 98% • مراجعة طلبك خلال 24 ساعة",
    ld_join_btn: "سجل كمقدم خدمة ←",
    ld_faq: "الأسئلة الشائعة",
    ts_title: "الناس بتقول إيه عن مُنجَز؟", ts_sub: "تقييمات حقيقية من مستخدمين بأرقام تليفونات موثقة",
    ts_yours: "قيّم المنصة", ts_ph: "احكيلنا تجربتك مع مُنجَز...",
    ts_send: "نشر رأيي", ts_login: "سجل الدخول عشان تقيّم المنصة",
    ts_thanks: "شكرًا! رأيك اتنشر", ts_need_login: "لازم تسجل الدخول الأول",
    at_done: "📸 حضورك متسجل النهاردة ✓", at_streak: "سلسلة", at_title: "📸 تسجيل حضور اليوم",
    at_sub: "ارفع سيلفي جديد — الصور المكررة مرفوضة", at_btn: "تسجيل الحضور",
    at_pick: "اختار صورة السيلفي الأول", at_ok: "تم تسجيل حضورك ✓",    ld_faq1q: "كيف أدفع للفني؟", ld_faq1a: "الدفع بالمحفظة (فودافون كاش/انستا باي) بضمان المنصة — رسوم الكشف تُدفع للمنصة مقدمًا، وأجر الشغل يُحجز عندنا بعد موافقتك على السعر ويتحوَّل للفني كاملًا بدون أي عمولة في مرحلة الإطلاق.",
    ld_faq2q: "ماذا لو رفض الفني طلبي؟", ld_faq2a: "تُحفظ بيانات طلبك (الوصف والصور والعنوان) ويمكنك اختيار فني آخر بنقرة واحدة دون إعادة الإدخال.",
    ld_faq3q: "هل الفنيون موثّقون؟", ld_faq3a: "نعم، كل فني يحمل شارة \"موثّق\" خضع لمراجعة إدارية. المستندات الحساسة لا تظهر للعملاء أبدًا.",
    ld_faq4q: "هل فيه عمولة على الفني؟", ld_faq4a: "لا — في مرحلة الإطلاق الموقع فري تمامًا بدون عمولة، والفني يستلم أجره كاملًا. إيرادنا من الاشتراك الشهري (500 ج: أولوية مستعجلة ونخبة الفنيين) ورسم الإلغاء الرمزي.",
    ld_hello: "مرحبًا، ", ld_my_dash: "لوحتي",
    ld_f_services: "خدماتنا", ld_f_links: "روابط", ld_f_contact: "تواصل",
    ld_f_about: "منصة الخدمات المنزلية الموثوقة في مصر — سباكة وكهرباء وتكييف والمزيد.",
    ld_f_support: "الدعم: 19xxx", ld_f_pay: "الدفع عبر المحفظة بضمان المنصة",
    ld_rights: "مُنجَز © 2026 — جميع الحقوق محفوظة",
    // الدخول
    lg_title: "مرحبًا بعودتك — مُنجَز", lg_hello: "مرحبًا بعودتك 👋",
    lg_sub: "سجّل الدخول برقم هاتفك — مثال: 01000000000",
    lg_phone: "رقم الهاتف", lg_pass: "كلمة المرور", lg_remember: "تذكرني على هذا الجهاز",
    lg_forgot: "نسيت كلمة المرور؟", lg_btn: "تسجيل الدخول ←",
    lg_secure: "اتصال مشفر وآمن", lg_trusted: "منصة معتمدة",
    lg_no_acc: "ليس لديك حساب؟", lg_new_acc: "إنشاء حساب جديد",
    lg_welcome: "مرحبًا بعودتك",
    // البحث عن الفنيين
    pv_title: "نتائج البحث — مُنجَز", pv_crumb: "نتائج البحث",
    pv_h: "الفنيون المعتمدون", pv_note: "كل المعروضين موثّقون بالبطاقة",
    pv_filter: "تصفية النتائج", pv_svc: "الخدمة", pv_avail: "حالة التوفر",
    pv_minrate: "التقييم الأدنى", pv_search: "بحث", pv_search_ph: "اسم / منطقة",
    pv_sort: "الترتيب", pv_all: "الكل", pv_now: "متاح الآن", pv_busy: "مشغول",
    pv_r45: "4.5 فأكثر", pv_r4: "4 فأكثر", pv_r3: "3 فأكثر",
    pv_top: "الأعلى تقييمًا", pv_cheap: "الأقل سعر كشف", pv_exp: "الأكثر خبرة",
    pv_apply: "تطبيق التصفية", pv_urgent: "بحاجة لفني عاجل؟", pv_refresh: "تحديث النتائج",
    pv_comparing: "المقارنة", pv_loading: "جاري البحث عن مقدمي الخدمة...",
    pv_empty: "لم نجد مقدمي خدمة مناسبين حاليًا — جرّب تعديل البحث.",
    pv_count: "فني متاح", pv_verified: "موثّق ✓", pv_exp_y: "سنوات خبرة",
    pv_fee: "الكشف:", pv_egp: "ج.م", pv_reviews: "تقييم",
    pv_book: "حجز فوري ←", pv_profile: "الملف التعريفي", pv_compare: "+ مقارنة",
    pv_avail_now: "متاح الآن", pv_err: "حدث خطأ أثناء تحميل مقدمي الخدمة: ",
    cmp_max: "يمكن مقارنة 3 مقدمي خدمة كحد أقصى.", cmp_dup: "هذا الفني موجود بالفعل في المقارنة.", cmp_added: "تمت إضافة",
    // التتبع
    tr_title: "متابعة الطلب — مُنجَز", tr_my_reqs: "← قائمة طلباتي",
    tr_loading: "جاري تحميل الطلب...", tr_active: "خدمة نشطة الآن",
    tr_live: "تحديث مباشر لحالة الفني", tr_steps: "مراحل تنفيذ الطلب",
    tr_cancel: "إلغاء الطلب", tr_rate: "قيّم الخدمة الآن ←",
    tr_req: "طلب ", tr_progress: "التقدم: ", tr_rejected: "اعتذر مقدم الخدمة عن قبول الطلب.",
    tr_reason: "السبب: ", tr_other: "البحث عن فني آخر — بيانات طلبك محفوظة", tr_history: "سجل طلباتي",
    tr_svc: "الخدمة: ", tr_desc: "الوصف: ", tr_addr: "العنوان: ", tr_time: "الموعد: ",
    tr_fee: "الكشف: ", tr_cash: "ج.م — محفظة بضمان",
    tr_chat: "المحادثة مع الفني", tr_msg_ph: "اكتب رسالة...", tr_send: "إرسال",
    tr_sock_off: "غير متصل بالمحادثة الفورية", tr_sock_on: "متصل بالمحادثة الفورية ✓", tr_sock_api: "المحادثة عبر API فقط",
    tr_support: "دعم مُنجَز 24/7 — كلمنا واتساب", tr_wa: "واتساب الدعم",
    tr_details: "تفاصيل طلب الصيانة", tr_call: "اتصال",
    tr_fresh_t: "تم إرسال طلبك بنجاح!", tr_fresh_d: "الفني بانتظار الاطلاع والموافقة — متوسط الرد 4-8 دقائق",
    tr_no_id: "معرف الطلب مفقود", tr_chat_err: "تعذر فتح المحادثة: ",
    tr_cancel_p: "سبب الإلغاء (اختياري):", tr_cancelled: "تم إلغاء الطلب",
    tr_pay_t: "💰 السعر والدفع", tr_method: "طريقة الدفع: ",
    tr_wallet: "📱 محفظة بضمان المنصة", tr_cash_m: "💵 كاش",
    tr_insp_t: "🔍 رسوم الكشف", tr_insp_pre: "تُدفع للمنصة مقدمًا (بدون عمولة) — الحالة:",
    tr_insp_unpaid: "لم يُدفع بعد", tr_insp_wait: "بانتظار تأكيد المنصة", tr_insp_held: "محجوز عند المنصة ✓",
    tr_insp_rel: "اتحوّل للفني كاملًا بدون عمولة ✓", tr_insp_ref: "اترد لك",
    tr_receipt: "الإيصال 📷", tr_insp_how: "حوّل الكشف على محفظة المنصة",
    tr_insp_then: "ثم ارفع الإيصال (الفني مش هيقبل قبل كده):", tr_insp_btn: "رفع إيصال الكشف",
    tr_price_none: "السعر النهائي يتحدد بعد المعاينة عند وصول الفني.",
    tr_your_offer: "عرضك:", tr_waiting: "عند الفني بانتظار رده ⏳", tr_your_note: "ملاحظتك: ",
    tr_offered: "الفني عرض:", tr_fee_of: "(عمولة المنصة", tr_change_r: "سبب التعديل:",
    tr_accept: "موافق ✓", tr_reject: "رفض", tr_counter_ph: "فاصل بسعر... مثال: 800",
    tr_note_ph: "ملاحظة (اختياري)", tr_haggle: "فاصل 🛒", tr_hist: "سجل الفصال: ",
    tr_you: "🧑 أنت: ", tr_tech: "🧑‍🔧 الفني: ", tr_current: "(حالي)",
    tr_agreed: "تم الاتفاق:", tr_to_tech: "— للفني كاملًا", tr_comm: "بدون عمولة",
    tr_p_unpaid: "بانتظار تحويلك", tr_p_wait: "بانتظار تأكيد المنصة", tr_p_held: "محجوز عند المنصة ✓",
    tr_p_rel: "تم تحويله للفني ✓", tr_p_ref: "تم استرداده لك", tr_p_status: "حالة المبلغ: ",
    tr_show_receipt: "عرض الإيصال 📷", tr_pay_then: "ثم ارفع سكرين شوت:", tr_receipt_btn: "رفع الإيصال",
    tr_price_rej: "رفضت السعر", tr_sent: "تم إرسال الإيصال", tr_agree_ok: "تمت الموافقة",
    tr_rej_ok: "تم الرفض", tr_counter_ok: "اتبعتت مساومتك للفني 🛒",
    tr_reject_p: "سبب رفض السعر:", tr_enter_price: "ادخل سعر المساومة", tr_enter_receipt: "اختر صورة الإيصال",
    tr_wa_q: "عندي استفسار عن طلب ",
    tr_step_names: "تأكيد الطلب|قبول الفني|في الطريق|وصل الموقع|جاري العمل|تم الإنجاز",
    cf_arrive_t: "الفني وصل الموقع 📍", cf_arrive_d: "الفني أعلن وصوله — أكد إنه عندك فعلًا عشان يبدأ الفحص والتسعير. لو مردتش خلال 30 دقيقة يتأكد تلقائيًا.",
    cf_arrive_btn: "أيوه وصل ✓ أكد الوصول", cf_arrived_ok: "تم تأكيد الوصول — الفني هيعاين ويعرض السعر",
    cf_start_t: "الفني جاهز يبدأ الشغل 🔧", cf_start_d: "الفني طلب بدء التنفيذ فعلًا — أكد البدء عشان يشتغل. لو مردتش خلال 30 دقيقة يبدأ تلقائيًا.",
    cf_start_btn: "أكد بدء الشغل ✓", cf_started_ok: "الشغل بدأ رسميًا — تابع التنفيذ",
    cf_confirmed: "مؤكد منك ✓", cf_auto: "تأكيد تلقائي (انتهت المهلة)",
    cf_wait: "بانتظار تأكيد العميل ⏳",
    cf_absent_btn: "العميل مش موجود — إلغاء مع تعويض المشوار",
    cf_pcancel_p: "سبب الإلغاء (مثال: العميل غير موجود):", cf_pcancelled: "تم إلغاء الطلب وتعويض مشوارك من الكشف",
    cf_cancel_fee: "تنبيه: الفني اتحرك فعلًا — الإلغاء دلوقتي يدفع نص الكشف تعويض مشوار للفني + رسم رمزي 10 ج للمنصة من مبلغك المسترد. متأكد؟",
    cf_cancel_free: "الفني لسه متحركش — الإلغاء مجاني وكل فلوسك المحجوزة راجعة كاملة. متأكد؟",
    cf_urgent_fee: "رسم استعجال", cf_fee_applied: "رسم إلغاء مطبق للمنصة:",
    cf_urgent_sub: "أولوية مشترك", pv_elite: "نخبة الفنيين (تقييم 4.5+ وخبرة 5+ سنوات)",
    sub_title: "الاشتراك الشهري — مُنجَز", sub_h: "اشتراك مُنجَز الشهري", sub_per: "/ شهر",
    sub_ben_t: "مزايا المشتركين", sub_b1: "طلباتك مستعجلة بأولوية تلقائيًا (شارة ⚡ وتنبيه أولوية للفني)", sub_b2: "فلتر نخبة الفنيين: الأعلى تقييمًا (4.5+) والأكثر خبرة (5+ سنوات)", sub_b3: "بدون عمولة على شغلك — سعرك كما اتفقت",
    sub_pay_t: "التفعيل: حوّل ثم ارفع الإيصال", sub_pay_d: "حوّل 500 ج على محفظة المنصة", sub_send: "إرسال الإيصال",
    sub_active: "اشتراكك شغال 🎉",
    rq_urgent: "طلب مستعجل بأولوية (للمشتركين)", rq_urgent_need: "الأولوية المستعجلة للمشتركين — اشترك (500 ج/شهر) وارجع كمّل طلبك مستعجل فورًا (حتى قبل تأكيد الإدارة).", rq_urgent_go: "اشترك الآن وكمّل مستعجل ←", sub_back: "رجوع لإكمال طلبي المستعجل ←",
    loc_t: "مكان الفني الآن", loc_refresh: "تحديث الموقع", loc_updated: "آخر تحديث: ", loc_refreshed: "تم تحديث الموقع",
    sub_left: "متبقي", sub_days: "يوم", sub_pending: "إيصالك بانتظار تأكيد الإدارة.", sub_none: "مش مشترك حاليًا — اشترك عشان الأولوية والنخبة.", sub_sent: "اتبعت الإيصال — بانتظار التفعيل",
    // لوحة العميل
    hm_title: "الرئيسية — مُنجَز", hm_hello: "مرحبًا بك 👋", hm_sub: "ما هي الصيانة التي تحتاجها في منزلك اليوم؟",
    hm_urgent: "طلب صيانة عاجل", hm_all_svc: "كل الخدمات", hm_search_btn: "بحث ←",
    hm_live_req: "طلب جارٍ ", hm_live_btn: "متابعة حية ←",
    hm_k_active: "طلبات نشطة", hm_k_done: "خدمات مكتملة", hm_k_notif: "تنبيهات غير مقروءة",
    hm_quick: "وصول سريع", hm_find: "ابحث عن فني", hm_my_reqs: "سجل طلباتي",
    hm_account: "حسابي وصورتي 📸", hm_account_d: "اضغط لتغيير صورتك الشخصية",
    hm_chats: "محادثاتي", hm_notifs: "التنبيهات", hm_compare: "قارن الفنيين",
    hm_cats: "تصنيفات الصيانة", hm_near: "الفنيون المتاحون بالقرب منك",
    hm_trusted: "موثوقون وموثّقون", hm_badge: "بطاقة قومية موثقة", hm_badge_d: "كل فني خضع لتوثيق البطاقة ومراجعة إدارية",
    hm_real: "تقييمات حقيقية", hm_real_d: "من عملاء نفذوا الخدمة فعلًا",
    hm_price: "سعر محدد ودفع بضمان", hm_price_d: "رسوم المعاينة معلنة مقدمًا والمبلغ محجوز عند المنصة",
    hm_help: "تحتاج مساعدة؟", hm_help_d: "فريق الدعم متاح على مدار الساعة — كلمنا واتساب",
    hm_wa: "واتساب الدعم", hm_wa_msg: "أحتاج مساعدة في منصة مُنجَز",
    hm_no_near: "لا يوجد فنيون متاحون حاليًا.", hm_profile: "الملف", hm_inspect: "طلب فحص ←",
    hm_techs: "الفنيون",
    // لوحة الفني
    pd_title: "لوحة الفني — مُنجَز", pd_portal: "بوابة مقدم الخدمة",
    pd_avail_pill: "متاح للعمل", pd_profile: "ملفي المهني",
    pd_hello: "أهلًا بك يا ", pd_verified: "فني معتمد",
    pd_avail_label: "متاح للطلبات الفورية", pd_avail_now: "متاح الآن", pd_avail_busy: "مشغول", pd_avail_off: "غير متاح",
    pd_avail_state: "حالة التوفر:", pd_avail_hint: "تغييرها يحدث حالتك للعملاء فورًا",
    pd_updated: "تم تحديث التوفر",
    pd_k_incoming: "طلبات واردة", pd_k_active: "عمل جارٍ", pd_k_done: "مهام مكتملة",
    pd_k_rating: "التقييم",
    pd_t_incoming: "الطلبات الجديدة", pd_t_active: "عمل جارٍ", pd_t_done: "مكتملة", pd_t_reviews: "تقييماتي والتوثيق",
    pd_no_reqs: "لا توجد طلبات في هذا القسم.", pd_open: "معاينة الطلب وقبوله ←",
    pd_fee: "الكشف:", pd_no_rev: "لا توجد تقييمات بعد.",
    pd_debt: "عليك عمولة مستحقة للمنصة:", pd_debt_mid: "(من طلبات الكاش) — سددها لمحفظة المنصة",
    pd_debt_end: "وبلغ الإدارة.",
    db_wait: "إيصالك بانتظار تأكيد الإدارة.", db_pay_btn: "سددت — إرسال الإيصال", db_sent: "اتبعت إيصال السداد — بانتظار التأكيد",
    pd_stats_err: "تعذر تحميل الإحصائيات: ", pd_list_err: "تعذر تحميل الطلبات: ",
  },
  en: {
    app_name: "Monjaz",
    nav_home: "Home", nav_services: "Browse Services", nav_requests: "My Requests",
    nav_login: "Login", nav_register: "Sign Up", nav_logout: "Logout",
    nav_dashboard: "My Dashboard", nav_tech_dash: "Provider Dashboard", nav_admin: "Admin",
    lang_btn: "عربي", lang_title: "العربية",
    st_PENDING: "Waiting for provider acceptance", st_ACCEPTED: "Request accepted",
    st_ON_THE_WAY: "Technician is on the way", st_ARRIVED: "Technician arrived",
    st_STARTED: "Service started", st_COMPLETED: "Service completed", st_RATED: "Rated",
    st_REJECTED: "Provider declined the request", st_CANCELLED: "Request cancelled",
    cm_loading: "Loading...", cm_no_results: "No results.",
    cm_load_err: "Failed to load — make sure the server is running",
    cm_back: "← Back", cm_send: "Send", cm_save: "Save", cm_cancel: "Cancel", cm_close: "Close",
    cm_retry: "Try again", cm_details: "Details", cm_search: "Search",
    ld_title: "Monjaz — Easier, Faster, Safer Home Services",
    ld_hero: "Home services… easier, faster, and safer",
    ld_hero_sub: "Plumbing • Electrical • AC • Carpentry — ID-verified technicians, wallet payment with platform guarantee.",
    ld_svc_ph: "Choose a service...", ld_q_ph: "Search by technician or area...",
    ld_search_btn: "Find a technician", ld_techs: "verified technicians", ld_svcs: "services available", ld_resp: "min response",
    ld_rate: "avg rating", ld_avail: "Verified with ID, selfie & work photos",
    ld_checked: "Compare up to 3 technicians", ld_gold: "Ratings from real jobs only",
    ld_emg: "Emergency?", ld_emg_txt: "Leak or power fault — request an instant technician now",
    ld_emg_btn: "Instant request ←", ld_emg_nav: "Urgent request",
    ld_browse: "Browse maintenance services", ld_all_tech: "View all technicians ←",
    ld_how: "How does Monjaz work?",
    ld_s1: "Pick a service", ld_s1d: "Search and compare up to 3 verified technicians",
    ld_s2: "Book the inspection upfront", ld_s2d: "Pay the inspection fee to the platform wallet before the technician accepts",
    ld_s3: "Inspect and agree on the price", ld_s3d: "Video or on-site inspection, then agree the final price",
    ld_s4: "Execution and review", ld_s4d: "Work and final payment after price agreement, then rate the service",
    ld_why: "Why do thousands trust us?",
    ld_t1: "Verified technicians", ld_t1d: "ID check and admin review before activation",
    ld_t2: "Transparent prices", ld_t2d: "Inspection fee published, guaranteed wallet payment after agreement",
    ld_t3: "Fast response", ld_t3d: "Average arrival within 30 minutes in coverage",
    ld_t4: "Direct contact", ld_t4d: "Instant chat and calls with the technician",
    ld_t5: "Real reviews", ld_t5d: "Reviews from customers who actually got the service",
    ld_join: "Are you a pro technician? Join Monjaz",
    ld_join_d: "+4500 monthly requests • 98% satisfaction • review within 24 hours",
    ld_join_btn: "Register as a provider ←",
    ld_faq: "FAQ",
    ts_title: "What do people say about Monjaz?", ts_sub: "Real reviews from verified phone users",
    ts_yours: "Rate the platform", ts_ph: "Tell us about your Monjaz experience...",
    ts_send: "Post my review", ts_login: "Login to rate the platform",
    ts_thanks: "Thanks! Your review is live", ts_need_login: "Please login first",
    at_done: "📸 Attendance recorded today ✓", at_streak: "streak", at_title: "📸 Daily check-in",
    at_sub: "Upload a fresh selfie — duplicates rejected", at_btn: "Check in",
    at_pick: "Choose your selfie first", at_ok: "Checked in ✓",
    ld_faq1q: "How do I pay the technician?", ld_faq1a: "Wallet payment (Vodafone Cash/InstaPay) with platform guarantee — inspection fee is paid to the platform upfront, and the job amount is held and released to the technician after completion with zero commission during launch.",
    ld_faq2q: "What if the technician rejects my request?", ld_faq2a: "Your request data (description, photos, address) is saved and you can pick another technician in one click.",
    ld_faq3q: "Are technicians verified?", ld_faq3a: 'Yes, every technician carries a "Verified" badge after admin review. Sensitive documents are never shown to customers.',
    ld_faq4q: "Is there a commission?", ld_faq4a: "No — during launch the platform is fully free with zero commission. Revenue comes from the monthly subscription (500 EGP: urgent priority and elite technicians) and the symbolic cancel fee.",
    ld_hello: "Hello, ", ld_my_dash: "My dashboard",
    ld_f_services: "Our services", ld_f_links: "Links", ld_f_contact: "Contact",
    ld_f_about: "Trusted home services platform in Egypt — plumbing, electrical, AC & more.",
    ld_f_support: "Support: 19xxx", ld_f_pay: "Payment via in-app escrow wallet",
    ld_rights: "Monjaz © 2026 — All rights reserved",
    lg_title: "Welcome back — Monjaz", lg_hello: "Welcome back 👋",
    lg_sub: "Login with your phone — e.g. 01000000000",
    lg_phone: "Phone number", lg_pass: "Password", lg_remember: "Remember me on this device",
    lg_forgot: "Forgot password?", lg_btn: "Login ←",
    lg_secure: "Encrypted & secure", lg_trusted: "Verified platform",
    lg_no_acc: "No account?", lg_new_acc: "Create new account",
    lg_welcome: "Welcome back",
    pv_title: "Search results — Monjaz", pv_crumb: "Search results",
    pv_h: "Verified technicians", pv_note: "Everyone listed is ID-verified",
    pv_filter: "Filter results", pv_svc: "Service", pv_avail: "Availability",
    pv_minrate: "Minimum rating", pv_search: "Search", pv_search_ph: "Name / area",
    pv_sort: "Sort by", pv_all: "All", pv_now: "Available now", pv_busy: "Busy",
    pv_r45: "4.5 & up", pv_r4: "4 & up", pv_r3: "3 & up",
    pv_top: "Top rated", pv_cheap: "Lowest inspection fee", pv_exp: "Most experienced",
    pv_apply: "Apply filters", pv_urgent: "Need an urgent technician?", pv_refresh: "Refresh results",
    pv_comparing: "Compare", pv_loading: "Searching for providers...",
    pv_empty: "No matching providers right now — try adjusting your search.",
    pv_count: "technicians available", pv_verified: "Verified ✓", pv_exp_y: "years experience",
    pv_fee: "Inspection:", pv_egp: "EGP", pv_reviews: "reviews",
    pv_book: "Book now ←", pv_profile: "Profile", pv_compare: "+ Compare",
    pv_avail_now: "Available now", pv_err: "Failed to load providers: ",
    cmp_max: "You can compare up to 3 providers.", cmp_dup: "This technician is already in comparison.", cmp_added: "Added",
    tr_title: "Track request — Monjaz", tr_my_reqs: "← My requests",
    tr_loading: "Loading request...", tr_active: "Active service now",
    tr_live: "Live technician updates", tr_steps: "Request progress",
    tr_cancel: "Cancel request", tr_rate: "Rate the service now ←",
    tr_req: "Request ", tr_progress: "Progress: ", tr_rejected: "The provider declined your request.",
    tr_reason: "Reason: ", tr_other: "Find another technician — your data is saved", tr_history: "My requests",
    tr_svc: "Service: ", tr_desc: "Description: ", tr_addr: "Address: ", tr_time: "Time: ",
    tr_fee: "Inspection: ", tr_cash: "EGP — guaranteed wallet",
    tr_chat: "Chat with technician", tr_msg_ph: "Type a message...", tr_send: "Send",
    tr_sock_off: "Not connected to live chat", tr_sock_on: "Connected to live chat ✓", tr_sock_api: "API chat only",
    tr_support: "Monjaz 24/7 support — message us", tr_wa: "WhatsApp support",
    tr_details: "Maintenance request details", tr_call: "Call",
    tr_fresh_t: "Request sent successfully!", tr_fresh_d: "Waiting for the technician — avg response 4-8 minutes",
    tr_no_id: "Missing request ID", tr_chat_err: "Could not open chat: ",
    tr_cancel_p: "Cancel reason (optional):", tr_cancelled: "Request cancelled",
    tr_pay_t: "💰 Price & payment", tr_method: "Payment method: ",
    tr_wallet: "📱 Wallet with platform guarantee", tr_cash_m: "💵 Cash",
    tr_insp_t: "🔍 Inspection fee", tr_insp_pre: "paid to the platform upfront (no fee) — status:",
    tr_insp_unpaid: "Not paid yet", tr_insp_wait: "Awaiting platform confirmation", tr_insp_held: "Held by platform ✓",
    tr_insp_rel: "Released to technician in full ✓", tr_insp_ref: "Refunded to you",
    tr_receipt: "Receipt 📷", tr_insp_how: "Transfer the fee to the platform wallet",
    tr_insp_then: "then upload the receipt (provider won't accept before):", tr_insp_btn: "Upload fee receipt",
    tr_price_none: "Final price is set after inspection on arrival.",
    tr_your_offer: "Your offer:", tr_waiting: "with technician awaiting reply ⏳", tr_your_note: "Your note: ",
    tr_offered: "Technician offered:", tr_fee_of: "(platform fee", tr_change_r: "Change reason:",
    tr_accept: "Accept ✓", tr_reject: "Reject", tr_counter_ph: "Haggle, e.g. 800",
    tr_note_ph: "Note (optional)", tr_haggle: "Haggle 🛒", tr_hist: "Haggle history: ",
    tr_you: "🧑 You: ", tr_tech: "🧑‍🔧 Technician: ", tr_current: "(current)",
    tr_agreed: "Agreed:", tr_to_tech: "— to technician", tr_comm: "+ fee",
    tr_p_unpaid: "Awaiting your transfer", tr_p_wait: "Awaiting confirmation", tr_p_held: "Held by platform ✓",
    tr_p_rel: "Released to technician ✓", tr_p_ref: "Refunded to you", tr_p_status: "Amount status: ",
    tr_show_receipt: "View receipt 📷", tr_pay_then: "then upload a screenshot:", tr_receipt_btn: "Upload receipt",
    tr_price_rej: "You rejected the price", tr_sent: "Receipt sent", tr_agree_ok: "Price accepted",
    tr_rej_ok: "Rejected", tr_counter_ok: "Your haggle was sent 🛒",
    tr_reject_p: "Rejection reason:", tr_enter_price: "Enter a haggle price", tr_enter_receipt: "Choose a receipt image",
    tr_wa_q: "I have a question about request ",
    tr_step_names: "Request confirmed|Technician accepted|On the way|Arrived|Work started|Done",
    cf_arrive_t: "Technician arrived 📍", cf_arrive_d: "The technician announced arrival — confirm they are actually with you so inspection and pricing can start. Auto-confirmed after 30 minutes.",
    cf_arrive_btn: "Yes, arrived ✓ Confirm", cf_arrived_ok: "Arrival confirmed — the technician will inspect and offer a price",
    cf_start_t: "Technician is ready to start 🔧", cf_start_d: "The technician requested to actually start — confirm so work begins. Auto-starts after 30 minutes.",
    cf_start_btn: "Confirm work start ✓", cf_started_ok: "Work officially started — track progress",
    cf_confirmed: "Confirmed by you ✓", cf_auto: "Auto-confirmed (timeout)",
    cf_wait: "Waiting for customer confirmation ⏳",
    cf_absent_btn: "Customer absent — cancel with trip compensation",
    cf_pcancel_p: "Cancel reason (e.g. customer absent):", cf_pcancelled: "Request cancelled and trip compensated from inspection fee",
    cf_cancel_fee: "Note: the technician is already on the move — cancelling now pays half the inspection as trip compensation plus a symbolic 10 EGP platform fee from your refundable amount. Sure?",
    cf_cancel_free: "The technician hasn't moved yet — cancellation is free and all your held money returns in full. Sure?",
    cf_urgent_fee: "urgency fee", cf_fee_applied: "Platform cancel fee applied:",
    cf_urgent_sub: "subscriber priority", pv_elite: "Elite technicians (4.5+ rating, 5+ years)",
    sub_title: "Monthly subscription — Monjaz", sub_h: "Monjaz monthly subscription", sub_per: "/ month",
    sub_ben_t: "Subscriber benefits", sub_b1: "Your requests get automatic urgent priority", sub_b2: "Elite filter: top-rated (4.5+) most-experienced (5+ years) technicians", sub_b3: "Zero commission on your jobs",
    sub_pay_t: "Activate: transfer then upload receipt", sub_pay_d: "Transfer 500 EGP to the platform wallet", sub_send: "Send receipt",
    sub_active: "Subscription active",
    rq_urgent: "Urgent priority request (subscribers)", rq_urgent_need: "Urgent priority is for subscribers.", rq_urgent_go: "Subscribe now and continue urgent", sub_back: "Back to complete my urgent request",
    loc_t: "Technician live location", loc_refresh: "Refresh location", loc_updated: "Updated: ", loc_refreshed: "Location refreshed",
    sub_left: "remaining", sub_days: "days", sub_pending: "Receipt awaiting admin confirmation.", sub_none: "Not subscribed — join for priority and elite.", sub_sent: "Receipt sent — awaiting activation",
    hm_title: "Home — Monjaz", hm_hello: "Welcome 👋", hm_sub: "What maintenance does your home need today?",
    hm_urgent: "Urgent maintenance request", hm_all_svc: "All services", hm_search_btn: "Search ←",
    hm_live_req: "Ongoing request ", hm_live_btn: "Live tracking ←",
    hm_k_active: "Active requests", hm_k_done: "Completed services", hm_k_notif: "Unread notifications",
    hm_quick: "Quick access", hm_find: "Find a technician", hm_my_reqs: "My request history",
    hm_account: "My account & photo 📸", hm_account_d: "Click to change your profile photo",
    hm_chats: "My chats", hm_notifs: "Notifications", hm_compare: "Compare technicians",
    hm_cats: "Maintenance categories", hm_near: "Available technicians near you",
    hm_trusted: "Trusted & verified", hm_badge: "Verified national ID", hm_badge_d: "Every technician ID-checked by admin review",
    hm_real: "Real reviews", hm_real_d: "From customers who actually got the service",
    hm_price: "Fixed price, guaranteed payment", hm_price_d: "Inspection fee published upfront, amount held by platform",
    hm_help: "Need help?", hm_help_d: "Support is available 24/7 — message us",
    hm_wa: "WhatsApp support", hm_wa_msg: "I need help with Monjaz platform",
    hm_no_near: "No available technicians right now.", hm_profile: "Profile", hm_inspect: "Request inspection ←",
    hm_techs: "Technicians",
    pd_title: "Provider dashboard — Monjaz", pd_portal: "Provider portal",
    pd_avail_pill: "Available for work", pd_profile: "My profile",
    pd_hello: "Welcome ", pd_verified: "Verified provider",
    pd_avail_label: "Available for instant requests", pd_avail_now: "Available now", pd_avail_busy: "Busy", pd_avail_off: "Unavailable",
    pd_avail_state: "Availability:", pd_avail_hint: "Changing it updates your status for customers instantly",
    pd_updated: "Availability updated",
    pd_k_incoming: "Incoming requests", pd_k_active: "Ongoing work", pd_k_done: "Completed tasks",
    pd_k_rating: "Rating",
    pd_t_incoming: "New requests", pd_t_active: "Ongoing", pd_t_done: "Completed", pd_t_reviews: "My reviews & verification",
    pd_no_reqs: "No requests in this section.", pd_open: "View & accept request ←",
    pd_fee: "Inspection:", pd_no_rev: "No reviews yet.",
    pd_debt: "You owe the platform:", pd_debt_mid: "(from cash requests) — pay it to the platform wallet",
    pd_debt_end: "and notify admin.",
    db_wait: "Your receipt is awaiting admin confirmation.", db_pay_btn: "I paid — send receipt", db_sent: "Payment receipt sent — awaiting confirmation",
    pd_stats_err: "Failed to load stats: ", pd_list_err: "Failed to load requests: ",
  }
};

let LANG = "ar";
try { LANG = localStorage.getItem("monjaz_lang") || "ar"; } catch (e) {}
if (LANG !== "ar" && LANG !== "en") LANG = "ar";

function t(k) {
  if (I18N[LANG] && I18N[LANG][k] !== undefined) return I18N[LANG][k];
  if (I18N.ar[k] !== undefined) return I18N.ar[k];
  return k;
}
function setLang(l) {
  LANG = l === "en" ? "en" : "ar";
  try { localStorage.setItem("monjaz_lang", LANG); } catch (e) {}
  location.reload();
}
function applyI18n() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr";
  // Bootstrap: بدّل نسخة RTL/LTR حسب اللغة
  document.querySelectorAll('link[href*="bootstrap"]').forEach(function (l) {
    var h = l.getAttribute("href");
    if (LANG === "en" && h.indexOf("bootstrap.rtl.min.css") >= 0) l.setAttribute("href", h.replace("bootstrap.rtl.min.css", "bootstrap.min.css"));
    if (LANG === "ar" && /bootstrap\.min\.css/.test(h) && h.indexOf("rtl") < 0) l.setAttribute("href", h.replace("bootstrap.min.css", "bootstrap.rtl.min.css"));
  });
  document.querySelectorAll("[data-i18n]").forEach(function (el) {
    el.innerHTML = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-ph]").forEach(function (el) {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
  });
  // زر اللغة التلقائي في كل نافبار
  try {
    var nav = document.querySelector(".navbar .container, .navbar .container-fluid");
    if (nav && !document.getElementById("langToggle")) {
      var b = document.createElement("button");
      b.id = "langToggle";
      b.className = "btn btn-outline-secondary btn-sm";
      b.title = t("lang_title");
      b.innerHTML = '<i class="fa-solid fa-globe"></i> ' + t("lang_btn");
      b.addEventListener("click", function () { setLang(LANG === "ar" ? "en" : "ar"); });
      nav.appendChild(b);
    }
  } catch (e) {}
  // أزرار الخروج موحدة النص حسب اللغة
  try {
    document.querySelectorAll("[data-logout]").forEach(function (b) {
      if (!b.querySelector("img") && !b.querySelector("svg")) b.textContent = t("nav_logout");
    });
  } catch (e) {}
}
