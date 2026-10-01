/* مُنجَز — توثيق الهاتف عبر Firebase SMS (حقيقي ومجاني حتى 10 آلاف رسالة/شهر) */
(function () {
  var confirmation = null;
  var cooldownUntil = 0;
  var cooldownTimer = null;

  function ready() {
    return !!(CONFIG.FIREBASE && typeof firebase !== "undefined" && firebase.auth);
  }

  function ensureApp() {
    if (!ready()) throw new Error("توثيق الهاتف غير مفعّل بعد — كمل إعداد Firebase أولًا");
    if (!firebase.apps.length) firebase.initializeApp(CONFIG.FIREBASE);
    return firebase.auth();
  }

  function toE164(local) {
    var p = String(local || "").replace(/[\s-]/g, "");
    if (/^01[0-9]{9}$/.test(p)) return "+2" + p;
    return p;
  }

  // يبعت كود SMS للرقم — يعمل عدّاد 60 ثانية لمنع السبام
  async function sendCode(localPhone) {
    if (!/^01[0-9]{9}$/.test(String(localPhone || "").trim())) {
      throw new Error("اكتب رقم مصري صحيح الأول (01xxxxxxxxx)");
    }
    if (Date.now() < cooldownUntil) {
      var s = Math.ceil((cooldownUntil - Date.now()) / 1000);
      throw new Error("استنى " + s + " ثانية قبل إعادة الإرسال");
    }
    var auth = ensureApp();
    var box = document.getElementById("recaptchaBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "recaptchaBox";
      document.body.appendChild(box);
    }
    box.innerHTML = "";
    window.__rv = new firebase.auth.RecaptchaVerifier(box, { size: "invisible" });
    confirmation = await auth.signInWithPhoneNumber(toE164(localPhone), window.__rv);
    startCooldown(60);
    return true;
  }

  // يتحقق من الكود ويرجع idToken يتبعت للباك اند
  async function confirmCode(code) {
    if (!confirmation) throw new Error("ابعت الكود الأول");
    code = String(code || "").trim();
    if (!/^\d{4,8}$/.test(code)) throw new Error("الكود من 4 لـ 8 أرقام");
    var cred = await confirmation.confirm(code);
    var token = await cred.user.getIdToken();
    confirmation = null;
    return token;
  }

  function startCooldown(sec) {
    cooldownUntil = Date.now() + sec * 1000;
    var el = document.getElementById("resendIn");
    if (cooldownTimer) clearInterval(cooldownTimer);
    function paint() {
      var left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      if (el) el.innerText = left > 0 ? "إعادة الإرسال بعد " + left + " ث" : "";
      if (left <= 0 && cooldownTimer) { clearInterval(cooldownTimer); cooldownTimer = null; }
    }
    paint();
    cooldownTimer = setInterval(paint, 1000);
  }

  async function resend(localPhone) {
    return sendCode(localPhone);
  }

  window.PhoneAuth = { ready, sendCode, confirmCode, resend };
})();
