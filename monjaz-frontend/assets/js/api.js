/* مُنجَز — API client مطابق للباك أند الفعلي (F:\joo\backend) */
(function () {
  // مهلة 15 ثانية لأي طلب — بدل التعليق الأبدي على spinner لو السيرفر واقع
  const __fetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    opts = opts || {};
    // إرسال الكوكيز (جلسة httpOnly) مع كل طلب — أساس المصادقة الآمنة
    opts.credentials = opts.credentials || "include";
    const ctrl = new AbortController();
    // Render free tier بياخد 30-60 ثانية في أول طلب بعد سكون — مهلة 60 ثانية عشان ما تقطعش الرفع
    const timer = setTimeout(function () { ctrl.abort(); }, 60000);
    opts.signal = ctrl.signal;
    return __fetch(url, opts).then(
      function (res) { clearTimeout(timer); return res; },
      function (err) {
        clearTimeout(timer);
        if (err && err.name === "AbortError") throw new Error("انتهت مهلة الاتصال — تأكد أن الباك أند يعمل على " + CONFIG.SERVER_URL);
        throw err;
      }
    );
  };

  const base = () => CONFIG.API_BASE_URL;

  function token() {
    return localStorage.getItem(CONFIG.TOKEN_KEY) || sessionStorage.getItem(CONFIG.TOKEN_KEY);
  }

  function authHeaders(isJson = true) {
    const h = {};
    if (isJson) h["Content-Type"] = "application/json";
    const t = token();
    if (t) h["Authorization"] = "Bearer " + t;
    return h;
  }

  async function parse(res) {
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    if (!res.ok) {
      const msg = (body && (body.message || (body.errors && body.errors[0] && body.errors[0].message))) || ("خطأ " + res.status);
      const err = new Error(msg);
      err.status = res.status;
      err.body = body;
      throw err;
    }
    return body;
  }

  function qs(obj) {
    const p = new URLSearchParams();
    Object.entries(obj || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") p.append(k, v);
    });
    const s = p.toString();
    return s ? "?" + s : "";
  }

  // إبطال كاش الخدمات بعد أي تعديل إداري عشان لوحة الإدارة تشوف التغيير فورًا
  function clearServicesCache() {
    try { localStorage.removeItem("monjaz_services"); } catch (e) {}
  }

  function imgUrl(path) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    // نسمح فقط بصور data URI — ممنوع أي نوع محتوى تاني
    if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(path)) return path;
    if (path.startsWith("data:")) return "";
    return CONFIG.SERVER_URL + path;
  }

  function shortId(idOrReq) {
    if (!idOrReq) return "—";
    if (typeof idOrReq === "object") {
      if (idOrReq.orderNumber) return idOrReq.orderNumber;
      idOrReq = idOrReq._id || idOrReq.id;
      if (!idOrReq) return "—";
    }
    const s = String(idOrReq);
    return "#MNZ-" + s.slice(-6).toUpperCase();
  }

  const STATUS_AR = {
    PENDING: "في انتظار قبول مقدم الخدمة",
    ACCEPTED: "تم قبول الطلب",
    ON_THE_WAY: "الفني في الطريق إليك",
    ARRIVED: "الفني وصل للموقع",
    STARTED: "الخدمة بدأت",
    COMPLETED: "اكتملت الخدمة",
    RATED: "تم التقييم",
    REJECTED: "مقدم الخدمة اعتذر عن قبول الطلب",
    CANCELLED: "تم إلغاء الطلب",
  };

  const ApiService = {
    /* ---------- Auth ---------- */
    registerCustomer(d) {
      return fetch(base() + "/auth/register/customer", {
        method: "POST", headers: authHeaders(),
        body: JSON.stringify({ name: d.name, phone: d.phone, email: d.email || undefined, password: d.password, confirmPassword: d.confirmPassword }),
      }).then(parse);
    },
    registerProvider(d) {
      return fetch(base() + "/auth/register/provider", {
        method: "POST", headers: authHeaders(),
        body: JSON.stringify({
          name: d.name, phone: d.phone, email: d.email || undefined,
          password: d.password, confirmPassword: d.confirmPassword,
          experienceYears: Number(d.experienceYears), serviceIds: d.serviceIds,
          serviceAreas: d.serviceAreas, inspectionFee: Number(d.inspectionFee), bio: d.bio || "",
          profession: d.profession || undefined,
          nationalId: d.nationalId || undefined,
          walletType: d.walletType || undefined,
          walletNumber: d.walletNumber || undefined,
        }),
      }).then(parse);
    },
    uploadVerificationDocs({ nationalId, walletType, walletNumber, idFront, idBack, selfie, portfolio = [] }) {
      const fd = new FormData();
      if (nationalId) fd.append("nationalId", nationalId);
      if (walletType) fd.append("walletType", walletType);
      if (walletNumber) fd.append("walletNumber", walletNumber);
      if (idFront) fd.append("idFront", idFront);
      if (idBack) fd.append("idBack", idBack);
      if (selfie) fd.append("selfie", selfie);
      (portfolio || []).slice(0, 3).forEach((f) => fd.append("portfolio", f));
      return fetch(base() + "/providers/me/verification-docs", {
        method: "PATCH", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    login(phone, password) {
      return fetch(base() + "/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password }),
      }).then(parse);
    },
    getMe() {
      return fetch(base() + "/auth/me", { headers: authHeaders(false) }).then(parse);
    },
    // الصورة الشخصية للحساب (عميل/فني/إدارة) — PATCH /auth/me/photo
    uploadMyPhoto(file) {
      const fd = new FormData();
      fd.append("image", file);
      return fetch(base() + "/auth/me/photo", {
        method: "PATCH", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    // مسح الصورة الشخصية — DELETE /auth/me/photo
    deleteMyPhoto() {
      return fetch(base() + "/auth/me/photo", {
        method: "DELETE", headers: authHeaders(false),
      }).then(parse);
    },
    forgotPassword(phone) {
      return fetch(base() + "/auth/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      }).then(parse);
    },
    resetPassword(phone, otp, newPassword) {
      return fetch(base() + "/auth/reset-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp, newPassword }),
      }).then(parse);
    },

    /* ---------- Services ---------- */
    // كاش قصير (10 دقائق) + تحديث في الخلفية — عشان الخدمات الجديدة تظهر بسرعة
    getServices() {
      const CACHE_KEY = "monjaz_services_v2";
      const TTL_MS = 10 * 60 * 1000;
      // امسح مفتاح النسخة القديمة (كان بيخزّن القائمة لمدة ساعة)
      try { localStorage.removeItem("monjaz_services"); } catch (e) {}
      const refresh = function () {
        return fetch(base() + "/services", { headers: authHeaders(false) }).then(parse).then(function (res) {
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: res })); } catch (e) {}
          return res;
        });
      };
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
        if (cached && Number(cached.at) && (Date.now() - Number(cached.at)) < TTL_MS && cached.data) {
          // Stale-while-revalidate: رجّع المخزّن فورًا وحدّثه بهدوء في الخلفية
          refresh().catch(function () {});
          return Promise.resolve(cached.data);
        }
        if (cached) localStorage.removeItem(CACHE_KEY);
      } catch (e) {
        try { localStorage.removeItem(CACHE_KEY); } catch (e2) {}
      }
      return refresh();
    },
    getServiceById(id) {
      return fetch(base() + "/services/" + id, { headers: authHeaders(false) }).then(parse);
    },

    getGeo() {
      return fetch(base() + "/geo", { headers: authHeaders(false) }).then(parse);
    },
    /* ---------- Providers (public search — endpoint مضاف للباك أند) ---------- */
    searchProviders(q = {}) {
      return fetch(base() + "/providers" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    getProviderById(id) {
      return fetch(base() + "/providers/" + id, { headers: authHeaders(false) }).then(parse);
    },
    getProviderReviews(id, q = {}) {
      return fetch(base() + "/providers/" + id + "/reviews" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    // رقم هاتف الفني — للعميل اللي عنده طلب محجوز بس — GET /providers/:id/contact (403 لغير ذلك)
    getProviderContact(providerId) {
      return fetch(base() + "/providers/" + encodeURIComponent(providerId) + "/contact", { headers: authHeaders(false) }).then(parse);
    },

    /* ---------- Provider dashboard ---------- */
    getMyProviderProfile() {
      return fetch(base() + "/providers/me", { headers: authHeaders(false) }).then(parse);
    },
    updateMyProviderProfile(data) {
      return fetch(base() + "/providers/me", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(data),
      }).then(parse);
    },
    updateAvailability(availability) {
      return fetch(base() + "/providers/me/availability", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ availability }),
      }).then(parse);
    },
    // صورة الفني المهنية — PATCH /providers/me/photo (تظهر للعملاء في البحث والملف)
    uploadProviderPhoto(file) {
      const fd = new FormData();
      fd.append("image", file);
      return fetch(base() + "/providers/me/photo", {
        method: "PATCH", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    // مسح صورة الفني — DELETE /providers/me/photo
    deleteProviderPhoto() {
      return fetch(base() + "/providers/me/photo", {
        method: "DELETE", headers: authHeaders(false),
      }).then(parse);
    },
    providerStats() {
      return fetch(base() + "/providers/dashboard/stats", { headers: authHeaders(false) }).then(parse);
    },
    providerIncoming(q = {}) {
      return fetch(base() + "/providers/dashboard/requests/incoming" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    providerActive(q = {}) {
      return fetch(base() + "/providers/dashboard/requests/active" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    providerCompleted(q = {}) {
      return fetch(base() + "/providers/dashboard/requests/completed" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    providerRecentReviews(q = {}) {
      return fetch(base() + "/providers/dashboard/reviews" + qs(q), { headers: authHeaders(false) }).then(parse);
    },

    /* ---------- Requests ---------- */
    // الباك أند يستقبل multipart: providerId, serviceId, description, address(JSON string), preferredTime(JSON string), images[], couponCode?, inspectionType? ('onsite'|'remote') — الدفع محفظة فقط (الأولوية المستعجلة للمشتركين تلقائيًا)
    createRequest({ providerId, serviceId, description, address, preferredTime, imageFiles = [], couponCode, inspectionType }) {
      const fd = new FormData();
      fd.append("providerId", providerId);
      fd.append("serviceId", serviceId);
      fd.append("description", description);
      fd.append("address", JSON.stringify(address));
      fd.append("preferredTime", JSON.stringify(preferredTime));
      fd.append("paymentMethod", "wallet");
      // نوع الكشف: كشف بالفيديو (افتراضي) أو كشف في البيت (حالات لا تشرح بالكاميرا)
      if (inspectionType) fd.append("inspectionType", inspectionType);
      if (couponCode) fd.append("couponCode", couponCode);
      (imageFiles || []).slice(0, 3).forEach((f) => fd.append("images", f));
      return fetch(base() + "/requests", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    getProviderSlots(providerId, date) {
      return fetch(base() + "/providers/" + providerId + "/slots" + qs({ date }), { headers: authHeaders(false) }).then(parse);
    },
    getMySchedule() {
      return fetch(base() + "/providers/me/schedule", { headers: authHeaders(false) }).then(parse);
    },
    setMySchedule(schedule) {
      return fetch(base() + "/providers/me/schedule", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ schedule }),
      }).then(parse);
    },
    getMyRequests(q = {}) {
      return fetch(base() + "/requests/my" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    getRequestById(id) {
      return fetch(base() + "/requests/" + id, { headers: authHeaders(false) }).then(parse);
    },
    // رقم هاتف العميل — للفني صاحب الطلب فقط — GET /requests/:id/customer-contact (403/404 لغير ذلك)
    getCustomerContact(requestId) {
      return fetch(base() + "/requests/" + encodeURIComponent(requestId) + "/customer-contact", { headers: authHeaders(false) }).then(parse);
    },
    acceptRequest(id) {
      return fetch(base() + "/requests/" + id + "/accept", {
        method: "POST", headers: authHeaders(),
      }).then(parse);
    },
    rejectRequest(id, rejectionReason) {
      return fetch(base() + "/requests/" + id + "/reject", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ rejectionReason }),
      }).then(parse);
    },
    updateRequestStatus(id, status) {
      return fetch(base() + "/requests/" + id + "/status", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ status }),
      }).then(parse);
    },
    // تحويل الكشف من بالفيديو (الافتراضي) إلى ميداني — للعميل فقط: PATCH /requests/:id/escalate-inspection { reason? }
    escalateInspection(requestId, reason) {
      return fetch(base() + "/requests/" + requestId + "/escalate-inspection", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(reason ? { reason } : {}),
      }).then(parse);
    },
    // نتيجة الكشف: الفني يرسل الملاحظات للعميل — PATCH /requests/:id/inspection-note { inspectionNote } (10 أحرف على الأقل)
    submitInspection(requestId, inspectionNote) {
      return fetch(base() + "/requests/" + encodeURIComponent(requestId) + "/inspection-note", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ inspectionNote }),
      }).then(parse);
    },
    // قرار العميل بعد الكشف: 'yes' يسمح للفني بعرض السعر، 'no' يلغي الطلب — PATCH /requests/:id/continue { decision, note? }
    decideContinue(requestId, decision, note) {
      return fetch(base() + "/requests/" + encodeURIComponent(requestId) + "/continue", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ decision, note: note || undefined }),
      }).then(parse);
    },
    // التأكيد المزدوج: الفني يعلن وصوله -> العميل يؤكد الوصول فعلًا
    arriveRequest(id) {
      return fetch(base() + "/requests/" + id + "/arrive", {
        method: "POST", headers: authHeaders(),
      }).then(parse);
    },
    confirmArrival(id) {
      return fetch(base() + "/requests/" + id + "/confirm-arrival", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    // التأكيد المزدوج: الفني يطلب بدء الشغل -> العميل يؤكد البدء فعلًا
    requestStart(id) {
      return fetch(base() + "/requests/" + id + "/start-request", {
        method: "POST", headers: authHeaders(),
      }).then(parse);
    },
    confirmStart(id) {
      return fetch(base() + "/requests/" + id + "/confirm-start", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    // الفني يلغي لعذر قبل بدء الشغل (تعويض المشوار لو وصل)
    providerCancel(id, reason) {
      return fetch(base() + "/requests/" + id + "/provider-cancel", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(reason ? { reason } : {}),
      }).then(parse);
    },
    // الفني يشارك موقعه اللحظي أثناء الطريق (يظهر للعميل على الخريطة)
    updateLocation(id, lat, lng) {
      return fetch(base() + "/requests/" + id + "/location", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ lat, lng }),
      }).then(parse);
    },
    cancelRequest(id, reason) {
      return fetch(base() + "/requests/" + id + "/cancel", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(reason ? { reason } : {}),
      }).then(parse);
    },
    // التقييم في الباك أند: POST /requests/:id/rating {rating, comment}
    createRating(id, rating, comment) {
      return fetch(base() + "/requests/" + id + "/rating", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ rating: Number(rating), comment: comment || "" }),
      }).then(parse);
    },
    // اتفاق السعر بعد المعاينة + ضمان المحفظة
    offerPrice(id, agreedPrice, reason, materialsIncluded) {
      return fetch(base() + "/requests/" + id + "/price-offer", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ agreedPrice: Number(agreedPrice), reason: reason || undefined, materialsIncluded: !!materialsIncluded }),
      }).then(parse);
    },
    respondPrice(id, accept, reason) {
      return fetch(base() + "/requests/" + id + "/price-response", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ accept: !!accept, reason: reason || undefined }),
      }).then(parse);
    },
    counterPrice(id, price, reason) {
      return fetch(base() + "/requests/" + id + "/price-counter", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ price: Number(price), reason: reason || undefined }),
      }).then(parse);
    },
    providerRespondPrice(id, accept, reason) {
      return fetch(base() + "/requests/" + id + "/price-provider-response", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ accept: !!accept, reason: reason || undefined }),
      }).then(parse);
    },
    uploadPaymentReceipt(id, file) {
      const fd = new FormData();
      fd.append("receipt", file);
      return fetch(base() + "/requests/" + id + "/pay", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    adminConfirmPayment(id) {
      return fetch(base() + "/requests/" + id + "/payment/confirm", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    adminReleasePayment(id) {
      return fetch(base() + "/requests/" + id + "/payment/release", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    adminRefundPayment(id) {
      return fetch(base() + "/requests/" + id + "/payment/refund", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    uploadInspectionReceipt(id, file) {
      const fd = new FormData();
      fd.append("receipt", file);
      return fetch(base() + "/requests/" + id + "/inspection-pay", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    completeWithProof(id, files, note) {
      const fd = new FormData();
      (files || []).slice(0, 3).forEach((f) => fd.append("photos", f));
      if (note) fd.append("note", note);
      return fetch(base() + "/requests/" + id + "/complete", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    confirmReceipt(id) {
      return fetch(base() + "/requests/" + id + "/confirm-receipt", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    adminConfirmInspection(id) {
      return fetch(base() + "/requests/" + id + "/inspection/confirm", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    adminReleaseInspection(id) {
      return fetch(base() + "/requests/" + id + "/inspection/release", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    adminRefundInspection(id) {
      return fetch(base() + "/requests/" + id + "/inspection/refund", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },

    /* ---------- Chat ---------- */
    getMyConversations(q = {}) {
      return fetch(base() + "/conversations" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    getOrCreateConversation(requestId) {
      return fetch(base() + "/conversations", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ requestId }),
      }).then(parse);
    },
    getConversationById(id) {
      return fetch(base() + "/conversations/" + id, { headers: authHeaders(false) }).then(parse);
    },
    getMessages(conversationId, q = {}) {
      return fetch(base() + "/conversations/" + conversationId + "/messages" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    sendMessage(conversationId, text, imageFile) {
      const fd = new FormData();
      if (text) fd.append("text", text);
      if (imageFile) fd.append("image", imageFile);
      return fetch(base() + "/conversations/" + conversationId + "/messages", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },

    /* ---------- Notifications ---------- */
    getNotifications(q = {}) {
      return fetch(base() + "/notifications" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    markNotificationRead(id) {
      return fetch(base() + "/notifications/" + id + "/read", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    markAllNotificationsRead() {
      return fetch(base() + "/notifications/read-all", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },

    /* ---------- Admin ---------- */
    adminStats() {
      return fetch(base() + "/admin/dashboard/stats", { headers: authHeaders(false) }).then(parse);
    },
    adminGetUsers(q = {}) {
      return fetch(base() + "/admin/users" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    adminUpdateUserStatus(id, status) {
      return fetch(base() + "/admin/users/" + id + "/status", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ status }),
      }).then(parse);
    },
    adminDeleteUser(id) {
      return fetch(base() + "/admin/users/" + id, {
        method: "DELETE", headers: authHeaders(),
      }).then(parse);
    },
    adminGetProviders(q = {}) {
      return fetch(base() + "/admin/providers" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    // كل بيانات الفني (حساب + بروفايل + وثائق) — للأدمن فقط
    adminGetProviderById(id) {
      return fetch(base() + "/admin/providers/" + id, { headers: authHeaders(false) }).then(parse);
    },
    adminVerifyProvider(id, verificationStatus, extra = {}) {
      return fetch(base() + "/admin/providers/" + id + "/verification", {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({
          verificationStatus,
          rejectionReason: extra.rejectionReason || undefined,
          verificationNotes: extra.verificationNotes || undefined,
        }),
      }).then(parse);
    },
    adminGetLedger(q = {}) {
      return fetch(base() + "/admin/ledger" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    adminSettleDebt(id, notes) {
      return fetch(base() + "/admin/ledger/" + id + "/settle", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ notes: notes || undefined }),
      }).then(parse);
    },
    getMyDebt() {
      return fetch(base() + "/providers/me/debt", { headers: authHeaders(false) }).then(parse);
    },
    // الفني يُقر بسداد مديونيته بإيصال (بانتظار تأكيد الإدارة)
    declareDebtPayment(file) {
      const fd = new FormData();
      fd.append("receipt", file);
      return fetch(base() + "/providers/me/debt/pay", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    // الإدارة: تأكيد/رفض إيصال سداد الفني
    adminConfirmDebt(providerId) {
      return fetch(base() + "/admin/ledger/confirm/" + providerId, {
        method: "PATCH", headers: authHeaders(false),
      }).then(parse);
    },
    adminRejectDebt(providerId, reason) {
      return fetch(base() + "/admin/ledger/reject/" + providerId, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ reason: reason || undefined }),
      }).then(parse);
    },
    checkIn(file) {
      const fd = new FormData();
      fd.append("selfie", file);
      return fetch(base() + "/providers/me/attendance", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    getMyAttendance() {
      return fetch(base() + "/providers/me/attendance", { headers: authHeaders(false) }).then(parse);
    },
    getSiteReviews(limit = 6) {
      return fetch(base() + "/site-reviews?limit=" + (limit || 6), { headers: authHeaders(false) }).then(parse);
    },
    // الإدارة: رموز التحقق النشطة (للدعم يسلّمها عبر واتساب) — GET /admin/otps
    adminGetOtps() {
      return fetch(base() + "/admin/otps", { headers: authHeaders(false) }).then(parse);
    },
    // الإدارة: توليد رمز استعادة للعميل — POST /admin/otps/:phone
    adminGenerateOtp(phone) {
      return fetch(base() + "/admin/otps/" + encodeURIComponent(phone), {
        method: "POST", headers: authHeaders(false),
      }).then(parse);
    },
    adminInvalidateOtp(phone) {
      return fetch(base() + "/admin/otps/" + encodeURIComponent(phone), { method: "DELETE", headers: authHeaders(false) }).then(parse);
    },
    // الإدارة: كل آراء الموقع (ظاهرة ومخفية) — GET /site-reviews/admin
    adminGetSiteReviews(q = {}) {
      return fetch(base() + "/site-reviews/admin" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    // الإدارة: إظهار/إخفاء رأي — PATCH /site-reviews/admin/:id { isVisible }
    adminSetSiteReviewVisibility(id, isVisible) {
      return fetch(base() + "/site-reviews/admin/" + id, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ isVisible: !!isVisible }),
      }).then(parse);
    },
    // الاشتراك الشهري (500ج): حالتي + اشتراك بإيصال + إدارة (طابور + تفعيل)
    getMySubscription() {
      return fetch(base() + "/subscriptions/me", { headers: authHeaders(false) }).then(parse);
    },
    subscribeUpload(file) {
      const fd = new FormData();
      fd.append("receipt", file);
      return fetch(base() + "/subscriptions/subscribe", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    adminGetSubscriptions(status) {
      return fetch(base() + "/subscriptions/pending" + (status ? "?status=" + status : ""), { headers: authHeaders(false) }).then(parse);
    },
    adminConfirmSubscription(userId) {
      return fetch(base() + "/subscriptions/confirm/" + userId, {
        method: "PATCH", headers: authHeaders(false),
      }).then(parse);
    },
    adminRejectSubscription(userId, reason) {
      return fetch(base() + "/subscriptions/reject/" + userId, {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({ reason: reason || undefined }),
      }).then(parse);
    },
    postSiteReview(rating, comment) {
      return fetch(base() + "/site-reviews", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ rating: Number(rating), comment: comment || "" }),
      }).then(parse);
    },
    adminGetAttendance(q = {}) {
      return fetch(base() + "/admin/attendance" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    adminCreateService(d) {
      clearServicesCache();
      return fetch(base() + "/services", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(d),
      }).then(parse);
    },
    adminUpdateService(id, d) {
      clearServicesCache();
      return fetch(base() + "/services/" + id, {
        method: "PUT", headers: authHeaders(), body: JSON.stringify(d),
      }).then(parse);
    },
    adminDeleteService(id) {
      clearServicesCache();
      return fetch(base() + "/services/" + id, {
        method: "DELETE", headers: authHeaders(false),
      }).then(parse);
    },
    // مسح نهائي (يفشل لو الخدمة مرتبطة بفنيين/طلبات) — DELETE /services/:id/permanent
    adminPermanentDeleteService(id) {
      clearServicesCache();
      return fetch(base() + "/services/" + id + "/permanent", {
        method: "DELETE", headers: authHeaders(false),
      }).then(parse);
    },
    /* ---------- Coupons / Disputes / Cross-ratings ---------- */
    /* ---------- بنود/مواد إضافية ---------- */
    addMaterial(requestId, name, price, kind, file) {
      const fd = new FormData();
      fd.append("name", name);
      fd.append("price", price);
      fd.append("kind", kind);
      if (file) fd.append("receipt", file);
      return fetch(base() + "/requests/" + requestId + "/materials", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    addCustomerOptional(requestId, name, price) {
      return fetch(base() + "/requests/" + requestId + "/materials/self", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ name, price }),
      }).then(parse);
    },
    uploadMaterialReceipt(requestId, itemId, file) {
      const fd = new FormData();
      fd.append("receipt", file);
      return fetch(base() + "/requests/" + requestId + "/materials/" + itemId + "/pay", {
        method: "POST", headers: authHeaders(false), body: fd,
      }).then(parse);
    },
    delete(path) {
      return fetch(base() + path, {
        method: "DELETE", headers: authHeaders(),
      }).then(parse);
    },
    patch(path, body) {
      return fetch(base() + path, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(body || {}),
      }).then(parse);
    },
    checkCoupon(providerId, couponCode) {
      return fetch(base() + "/requests/check-coupon", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ providerId, couponCode }),
      }).then(parse);
    },
    providerRate(id, rating, comment) {
      return fetch(base() + "/requests/" + id + "/provider-rate", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ rating: Number(rating), comment: comment || "" }),
      }).then(parse);
    },
    getRequestReviews(id) {
      return fetch(base() + "/requests/" + id + "/reviews", { headers: authHeaders(false) }).then(parse);
    },
    openDispute(id, reason, details) {
      return fetch(base() + "/requests/" + id + "/dispute", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ reason, details }),
      }).then(parse);
    },
    getDispute(id) {
      return fetch(base() + "/requests/" + id + "/dispute", { headers: authHeaders(false) }).then(parse);
    },
    adminListDisputes(q = {}) {
      return fetch(base() + "/admin/disputes" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    adminResolveDispute(id, outcome, note) {
      return fetch(base() + "/admin/disputes/" + id + "/resolve", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ outcome, note: note || undefined }),
      }).then(parse);
    },
    adminListCoupons() {
      return fetch(base() + "/admin/coupons", { headers: authHeaders(false) }).then(parse);
    },
    adminCreateCoupon(d) {
      return fetch(base() + "/admin/coupons", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(d),
      }).then(parse);
    },
    adminToggleCoupon(id, isActive) {
      return fetch(base() + "/admin/coupons/" + id + "/toggle", {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ isActive }),
      }).then(parse);
    },

    /* ---------- Companies / Partners directory ---------- */
    // دليل شركات الصيانة — بحث عام للعملاء
    getCompanies(q = {}) {
      return fetch(base() + "/companies" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    getCompany(id) {
      return fetch(base() + "/companies/" + id, { headers: authHeaders(false) }).then(parse);
    },
    createCompanyLead(id, body) {
      return fetch(base() + "/companies/" + id + "/leads", {
        method: "POST", headers: authHeaders(),
        body: JSON.stringify(body),
      }).then(parse);
    },
    getMyCompanyLeads() {
      return fetch(base() + "/companies/leads/my", { headers: authHeaders(false) }).then(parse);
    },
    // إدارة الشركات وطلبات التواصل
    adminGetCompanies(q = {}) {
      return fetch(base() + "/admin/companies" + qs(q), { headers: authHeaders(false) }).then(parse);
    },
    adminCreateCompany(data) {
      return fetch(base() + "/admin/companies", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(data),
      }).then(parse);
    },
    adminUpdateCompany(id, data) {
      return fetch(base() + "/admin/companies/" + id, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(data),
      }).then(parse);
    },
    adminDeleteCompany(id) {
      return fetch(base() + "/admin/companies/" + id, {
        method: "DELETE", headers: authHeaders(false),
      }).then(parse);
    },
    adminGetCompanyLeads(status) {
      return fetch(base() + "/admin/company-leads" + (status ? "?status=" + encodeURIComponent(status) : ""), { headers: authHeaders(false) }).then(parse);
    },
    adminSendCompanyLead(id, note, channel) {
      return fetch(base() + "/admin/company-leads/" + id + "/send", {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({ note: note || "", channel: channel || "whatsapp" }),
      }).then(parse);
    },
    adminCloseCompanyLead(id, note) {
      return fetch(base() + "/admin/company-leads/" + id + "/close", {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({ note: note || "" }),
      }).then(parse);
    },

    /* ---------- Meetings (استشارات أونلاين) ---------- */
    // العميل والفني يشوفوا كل الميتنجات المرتبطة بحسابهم
    getMyMeetings() {
      return fetch(base() + "/meetings/my", { headers: authHeaders(false) }).then(parse);
    },
    // تفاصيل ميتنج واحد (لأطراف الميتنج فقط) — GET /meetings/:id
    getMeeting(id) {
      return fetch(base() + "/meetings/" + encodeURIComponent(id), { headers: authHeaders(false) }).then(parse);
    },
    // توليد رابط لميتنج قديم بدون رابط — PATCH /meetings/:id/ensure-link
    ensureMeetingLink(id) {
      return fetch(base() + "/meetings/" + encodeURIComponent(id) + "/ensure-link", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    // اقتراح ميتنج جديد: {providerId, requestId?, serviceId?, date, timeFrom, timeTo, notes?, meetUrl?}
    createMeeting(data) {
      return fetch(base() + "/meetings", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(data),
      }).then(parse);
    },
    // الفني ينشئ ميتنج مع عميل طلبه: {requestId, date, timeFrom, timeTo, notes?, durationMinutes?}
    // العميل والخدمة والسعر/المدة تُحدد في الباك أند من الطلب وإعدادات الفني
    createMeetingByProvider(data) {
      return fetch(base() + "/meetings/by-provider", {
        method: "POST", headers: authHeaders(), body: JSON.stringify(data),
      }).then(parse);
    },
    // رد الفني على ميتنج مقترح — meetUrl اختياري (رابط Google Meet مثلًا)
    respondMeeting(id, accept, meetUrl) {
      return fetch(base() + "/meetings/" + id + "/respond", {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({ accept: !!accept, meetUrl: meetUrl || undefined }),
      }).then(parse);
    },
    completeMeeting(id) {
      return fetch(base() + "/meetings/" + id + "/complete", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
    cancelMeeting(id) {
      return fetch(base() + "/meetings/" + id + "/cancel", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },

    /* ---------- Agreements (اتفاقية توقيع الخدمة) ---------- */
    // إنشاء اتفاقية من طلب مقبول: POST /agreements {requestId} → 201
    createAgreement(requestId) {
      return fetch(base() + "/agreements", {
        method: "POST", headers: authHeaders(), body: JSON.stringify({ requestId }),
      }).then(parse);
    },
    // كل اتفاقيات المستخدم الحالي (عميل أو فني): { data: { agreements: [...] } }
    getMyAgreements() {
      return fetch(base() + "/agreements/my", { headers: authHeaders(false) }).then(parse);
    },
    getAgreement(id) {
      return fetch(base() + "/agreements/" + id, { headers: authHeaders(false) }).then(parse);
    },
    // role: "customer" | "provider" — signatureImage: data URL من canvas.toDataURL("image/png")
    signAgreement(id, role, signatureName, signatureImage) {
      return fetch(base() + "/agreements/" + id + "/sign", {
        method: "PATCH", headers: authHeaders(),
        body: JSON.stringify({
          role,
          signatureName,
          signatureImage: signatureImage || undefined,
        }),
      }).then(parse);
    },
    cancelAgreement(id) {
      return fetch(base() + "/agreements/" + id + "/cancel", {
        method: "PATCH", headers: authHeaders(),
      }).then(parse);
    },
  };

  window.ApiService = ApiService;
  window.API = ApiService;
  // اسم/وصف الخدمة حسب لغة الواجهة — إنجليزي إن وجد وإلا العربي
  function svcName(s) {
    if (!s) return "";
    try {
      if (typeof LANG !== "undefined" && LANG === "en" && s.nameEn) return s.nameEn;
    } catch (e) {}
    return s.name || s;
  }
  function svcDesc(s) {
    if (!s || typeof s !== "object") return "";
    try {
      if (typeof LANG !== "undefined" && LANG === "en" && s.descriptionEn) return s.descriptionEn;
    } catch (e) {}
    return s.description || "";
  }
  window.Mnjz = { imgUrl, shortId, STATUS_AR, svcName, svcDesc };

  /* ---------- ضغط الصور في المتصفح قبل الإرسال ----------
     الهدف: تقليل حجم الصور من ~3MB إلى أقل من 200KB غالبًا — توفير مساحة MongoDB والباندويدث.
     Max side = 1600px, JPEG quality = 0.7 افتراضيًا. عند أي خطأ نرجّع الأصل بدل تعطيل الرفع. */
  function __compressPrepare(file, maxSide, quality, onReady, onFail) {
    maxSide = Number(maxSide) || 1600;
    quality = quality || 0.7;
    var reader = new FileReader();
    reader.onload = function () {
      var original = String(reader.result);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) { onFail(original, file); return; }
          var scale = Math.min(1, maxSide / Math.max(w, h));
          var tw = Math.max(1, Math.round(w * scale));
          var th = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;
          var ctx = canvas.getContext("2d");
          // خلفية بيضاء عشان الشفافية ما تتحولش لسود في JPEG
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, tw, th);
          ctx.drawImage(img, 0, 0, tw, th);
          onReady(canvas, original, file);
        } catch (e) { onFail(original, file); }
      };
      img.onerror = function () { onFail(original, file); };
      img.src = original;
    };
    reader.onerror = function () { onFail("", file); };
    reader.readAsDataURL(file);
  }

  // data URI مضغوط — للحقول اللي بتتخزن كنص في قاعدة البيانات (صور الطلبات/لوجو الشركة)
  window.compressImageFile = function (file, maxSide, quality) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type || "")) { resolve(""); return; }
      __compressPrepare(file, maxSide, quality, function (canvas, original) {
        try {
          var out = canvas.toDataURL("image/jpeg", quality || 0.7);
          resolve(out || original);
        } catch (e) { resolve(original); }
      }, function (original) { resolve(original); });
    });
  };

  // مصفوفة ملفات → مصفوفة data URIs مضغوطة (نفس الترتيب)
  window.compressImageFiles = async function (files, maxSide, quality) {
    var arr = Array.prototype.slice.call(files || []);
    return Promise.all(arr.map(function (f) {
      return window.compressImageFile(f, maxSide, quality);
    }));
  };

  // File مضغوط (JPEG) للحقول اللي بتتبعت multipart — يحتفظ بالاسم بامتداد .jpg
  window.compressImageToFile = function (file, maxSide, quality) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type || "")) { resolve(file); return; }
      __compressPrepare(file, maxSide, quality, function (canvas, original, srcFile) {
        try {
          var name = String(srcFile.name || "image").replace(/\.[^.]+$/, "") + ".jpg";
          if (typeof canvas.toBlob !== "function") { resolve(srcFile); return; }
          canvas.toBlob(function (blob) {
            if (!blob) { resolve(srcFile); return; }
            try { resolve(new File([blob], name, { type: "image/jpeg" })); }
            catch (e) { resolve(srcFile); }
          }, "image/jpeg", quality || 0.7);
        } catch (e) { resolve(srcFile); }
      }, function (original, srcFile) { resolve(srcFile); });
    });
  };

  // بطاقات هيكلية (skeleton) بدل مؤشرات الدوران على الاتصالات البطيئة
  window.skeletonCards = function (n) {
    n = Math.max(1, Number(n) || 4);
    var h = '<div class="row g-3">';
    for (var i = 0; i < n; i++) {
      h += '<div class="col-md-6"><div class="monjaz-card skeleton-card">' +
        '<div class="d-flex gap-2 align-items-center mb-2"><div class="skeleton skeleton-avatar"></div><div class="flex-grow-1"><div class="skeleton skeleton-line" style="width:65%"></div><div class="skeleton skeleton-line" style="width:40%"></div></div></div>' +
        '<div class="skeleton skeleton-line" style="width:92%"></div><div class="skeleton skeleton-line" style="width:76%"></div>' +
        '<div class="d-flex gap-2 mt-3"><div class="skeleton skeleton-line" style="width:90px"></div><div class="skeleton skeleton-line" style="width:90px"></div></div></div></div>';
    }
    return h + '</div>';
  };
  window.skeletonBlock = function () {
    return '<div class="monjaz-card skeleton-card"><div class="skeleton skeleton-line" style="width:60%"></div><div class="skeleton skeleton-line" style="width:90%"></div><div class="skeleton skeleton-line" style="width:75%"></div><div class="skeleton skeleton-line mt-3" style="width:40%"></div></div>';
  };
})();
