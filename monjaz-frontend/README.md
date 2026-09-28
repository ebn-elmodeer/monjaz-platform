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
- مباشرة: افتح `F:\joo\frontend\monjaz-frontend\index.html`
- أو بسيرفر بسيط:
```powershell
cd F:\joo\frontend\monjaz-frontend
npx serve . -l 3000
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
| إنشاء طلب | POST /api/requests **multipart**: `providerId, serviceId, description, address(JSON string), preferredTime(JSON string), images[≤3]` |
| طلباتي/تفاصيل | GET /api/requests/my + GET /api/requests/:id |
| قبول/رفض | **POST** /api/requests/:id/accept — **POST** /:id/reject `{rejectionReason}` (وليس PATCH كما في الـ Spec القديم) |
| تحديث حالة | PATCH /api/requests/:id/status `{status: ON_THE_WAY|ARRIVED|STARTED|COMPLETED}` |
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

## الصفحات
- `index.html` — لاندنج + خدمات حية + بحث
- `pages/auth/` — login / register-customer / register-provider / forgot-password / verification-pending
- `pages/customer/` — home / providers / provider-details / compare (≤3) / request-service (خطوتان) / tracking (تتبع + شات سوكيت) / request-history / rating-review
- `pages/provider/` — dashboard / request-details (قبول/رفض/تحديث مرحلي) / profile
- `pages/admin/` — dashboard (إحصائيات + تحقق + مستخدمون + خدمات + طلبات)
- `pages/notifications.html` / `pages/chat.html`
