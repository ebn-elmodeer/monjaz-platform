# مُنجَز — Frontend (متوافق مع الباك أند الفعلي)

## التشغيل
1. شغّل الباك أند:
```powershell
cd F:\joo\backend
npm install
copy .env.example .env   # ثم اضبط MONGODB_URI و JWT_SECRET
npm run dev              # http://localhost:5000
```
2. افتح الفرونت أند (static — لا يحتاج build):
```powershell
cd "F:\joo\مشروع التخرج\New folder (2)\monjaz-frontend"
node serve-dev.js             # http://127.0.0.1:5500
# السيرفر المحلي هذا مقصود عدم استعماله `npx serve` — الأخير كان يحوّل (301) كل رابط .html?x إلى الرابط بدون الـ query فيكون فيكتشف كل الوظائف المعتمدة على الـ query
```
3. اضبط `assets/js/config.js` إذا تغيّر عنوان الباك أند (`API_BASE_URL` / `SERVER_URL`).

## المطابقة مع الباك أند (الحقيقي وليس التخمين)
| الوظيفة | Endpoint الفعلي المستخدم |
|---|---|
| تسجيل عميل | POST /api/auth/register/customer `{name, phone, email?, password, confirmPassword}` |
| تسجيل فني | POST /api/auth/register/provider `{name, phone, email?, password, confirmPassword, experienceYears, serviceIds[], serviceAreas[], inspectionFee, bio?}` |
| دخول | POST /api/auth/login `{phone, password}` → `{data:{user, token}}` |
| بياناتي | GET /api/auth/me |
| نسيت/تعيين | POST /api/auth/forgot-password `{phone}` / POST /api/auth/reset-password `{phone, otp, newPassword}` |
| الخدمات | GET /api/services — POST/PUT/DELETE للإدارة فقط |
| بحث الفنيين | GET /api/providers `?serviceId&availability&search&minRating&sort&page&limit` (**أُضيف للباك أند** لأنه كان مفقودًا رغم وجوده في API-Spec) |
| بروفايل فني | GET /api/providers/:id |
| تقييمات فني (عام) | GET /api/providers/:id/reviews (**أُضيف للباك أند**) |
| بروفايل الفني (خاص) | GET/PATCH /api/providers/me + PATCH /me/availability |
| لوحة الفني | GET /api/providers/dashboard/stats + /requests/incoming + /active + /completed + /reviews |
| إنشاء طلب | POST /api/requests **multipart**: `providerId, serviceId, description, address(JSON string), preferredTime(JSON string), images[≤3]` — الدفع محفظة فقط + `isUrgent` اختياري (مستعجل +15ج) |
| طلباتي/تفاصيل | GET /api/requests/my + GET /api/requests/:id (يطبق التأكيد التلقائي عند القراءة لو انتهت المهلة) |
| قبول/رفض | **POST** /api/requests/:id/accept — **POST** /:id/reject `{rejectionReason}` (وليس PATCH كما في الـ Spec القديم) |
| الطريق | PATCH /api/requests/:id/status `{status: ON_THE_WAY}` فقط (الوصول والبدء لهما أزرار مخصصة) |
| إعلان الوصول | **POST** /api/requests/:id/arrive (فني من ON_THE_WAY → ARRIVED + وصول pending) |
| تأكيد الوصول | **PATCH** /api/requests/:id/confirm-arrival (عميل — التأكيد الأول، أو تلقائي بعد 30 دقيقة) |
| طلب البدء | **POST** /api/requests/:id/start-request (فني — يشترط وصول مؤكد + سعر مقبول + مبلغ محجوز) |
| تأكيد البدء | **PATCH** /api/requests/:id/confirm-start (عميل — التأكيد الثاني → STARTED) |
| إلغاء الفني | **POST** /api/requests/:id/provider-cancel `{reason?}` (قبل البدء فقط — تعويض المشوار من الكشف لو وصل) |
| إلغاء العميل | PATCH /api/requests/:id/cancel — مجاني لو الفني متحركش (رد الكل) / نص الكشف للفني + 10ج للمنصة لو اتحرك |
| الاشتراك الشهري | GET /subscriptions/me + POST /subscriptions/subscribe (بإيصال 500ج) + إدارة: GET /pending + PATCH /confirm/:userId (تفعيل 30 يوم) + PATCH /reject/:userId (رفض بسبب) |
| نخبة الفنيين | GET /api/providers?elite=true (تقييم 4.5+ وخبرة 5+ سنوات — ميزة المشتركين) |
| موقع الفني | PATCH /api/requests/:id/location `{lat, lng}` (فني — أثناء الطريق فقط، يظهر للعميل على الخريطة) |
| سداد المديونية | POST /providers/me/debt/pay (بإيصال) + إدارة: PATCH /admin/ledger/confirm/:providerId + PATCH /reject/:providerId — والمقاصة تلقائية عند التحويل |
| إلغاء | PATCH /api/requests/:id/cancel `{reason?}` (مسموح فقط PENDING/ACCEPTED/ON_THE_WAY) |
| تقييم | **POST** /api/requests/:id/rating `{rating, comment}` (وليس POST /api/reviews) |
| شات | GET /api/conversations + POST / `{requestId}` + GET /:id/messages + POST /:id/messages (FormData `text` + `image`) |
| سوكيت | `conversation:join` / `message:send` / `message:new` مع `auth:{token}` (وليس أسماء أحداث الـ Spec القديمة) |
| تنبيهات | GET /api/notifications + PATCH /:id/read + PATCH /read-all |
| إدارة | GET /api/admin/dashboard/stats + /users + /providers + PATCH /users/:id/status `{status}` + PATCH /providers/:id/verification `{verificationStatus}` |

## ملاحظات عن فروق الـ Spec مقابل التنفيذ الفعلي
- لا يوجد `requestNumber` (MNZ-xxxx) في موديل الباك أند — الفرونت يعرض `#MNZ-<آخر 6 من _id>` كرقم عرض فقط.
- لا توجد Complaints APIs في الباك أند — لم تُبنَ لها واجهة (خارج التنفيذ الفعلي).
- صور الطلب تُخزن كـ `/uploads/images/...` — الفرونت يبني الرابط الكامل عبر `CONFIG.SERVER_URL`.
- التوجيه بعد الدخول يعتمد على `role` + `verificationStatus` الفعلي من `GET /providers/me`.
- الدفع محفظة فقط: دفتر مديونية الكاش متوقف عن التسجيل الجديد (يبقى للسجلات القديمة).
- إلغاء العميل قبل البدء يرد مبلغ الشغل المحجوز تلقائيًا — الكشف تحسمه الإدارة بعدل.

## الصفحات
- `index.html` — لاندنج + خدمات حية + بحث
- `pages/auth/` — login / register-customer / register-provider / forgot-password / verification-pending
- `pages/customer/` — home / providers / provider-details / compare (≤3) / request-service (خطوتان) / tracking (تتبع + شات سوكيت) / request-history / rating-review
- `pages/provider/` — dashboard / request-details (قبول/رفض/تحديث مرحلي) / profile
- `pages/admin/` — dashboard (إحصائيات + تحقق + مستخدمون + خدمات + طلبات)
- `pages/notifications.html` / `pages/chat.html`
