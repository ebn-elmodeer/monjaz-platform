/* AuthManager + guards + shared UI helpers */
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
    if (!this.isAuthenticated()) { window.location.href = loginPath; return null; }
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
  el.innerHTML = '<div class="d-flex"><div class="toast-body">' + msg + '</div></div>';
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
  const label = (window.Mnjz && Mnjz.STATUS_AR[status]) || status;
  return '<span class="badge text-bg-' + (map[status] || "secondary") + '">' + label + "</span>";
}

function avatarHtml(name, img) {
  if (img) return '<img src="' + Mnjz.imgUrl(img) + '" class="rounded-circle" width="48" height="48" style="object-fit:cover" alt="">';
  const ch = (name || "؟").trim().charAt(0);
  return '<div class="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold" style="width:48px;height:48px">' + ch + "</div>";
}

// أفاتار قابل للضغط: الوقوف عليه يُظهر أيقونة كاميرا والضغط يفتح اختيار صورة
function avatarEditHtml(name, img, size) {
  size = size || 96;
  const safe = String(name || "؟").replace(/[<>&"]/g, "");
  const inner = img
    ? '<img src="' + Mnjz.imgUrl(img) + '" width="' + size + '" height="' + size + '" alt="">'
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
});
