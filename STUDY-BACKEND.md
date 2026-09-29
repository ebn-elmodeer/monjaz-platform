# مذكرة الباك أند — منصة مُنجَز (شرح مفصل)

> المشروع: `backend/` — Node.js + Express + MongoDB/Mongoose + JWT + bcrypt + Socket.IO + multer + express-validator + helmet + cors + rate-limit. المبدأ المعماري: `routes` (عناوين) ← `controllers` (HTTP فقط) ← `services` (المنطق) ← `models` (البيانات). أي منطق داخل route خطأ معماري.

## 1. التشغيل (`server.js` + `app.js`)

- `server.js`: اتصال MongoDB ← إنشاء HTTP server ← تركيب Socket.IO مع `socketAuthMiddleware` (التوكن يُرسل في `auth:{token}`) ← الأحداث `conversation:join/leave` و`message:send`.
- `app.js` — ترتيب الـ middleware **مقصود**:
  1. helmet (ترويسات أمان) ← 2. cors (يقبل أي localhost في التطوير + `CLIENT_URL` في الإنتاج) ← 3. `express.json` ← 4. **rate limit العام** ← 5. ملفات `/uploads` كمحتوى ثابت ← 6. المسارات الـ 7 (`auth/services/providers/requests/notifications/conversations/admin`) ← 7. معالج 404 ← 8. معالج الأخطاء المركزي.
- `config/env.js`: قراءة `.env` (المنفذ/رابط القاعدة/JWT/بيئة التشغيل) — الأسرار **لا** تُكتب في الكود أبدًا.

## 2. الموديلات (8)

| الموديل | أهم الحقول والقواعد |
|---|---|
| **User** | `name/phone(unique,01xxxxxxxxx)/email/passwordHash(select:false)/role(customer\|provider\|admin)/status(active\|pending\|suspended)` + `profileImage` |
| **ProviderProfile** | `userId` فريد + `bio/experienceYears/serviceIds[]/serviceAreas[]/inspectionFee` + `verificationStatus(pending\|approved\|rejected)` + `availability` + `averageRating/reviewsCount` (يُحسبان من التقييمات) + `profileImage` |
| **Service** | `name` فريد + `description/icon/isActive` — **التعطيل = `isActive:false`** (soft delete) والمسح النهائي منفصل |
| **ServiceRequest (الأهم)** | `customerId/providerId/serviceId/description/images[](URLs)/address{governorate,city,area,street,building,notes}/preferredTime{date,timeFrom,timeTo}/inspectionFee/paymentMethod:cash/status/statusHistory[{status,changedBy,changedAt}]/rejectionReason/completedAt` — **لا يوجد requestNumber** (الفرونت يعرض آخر 6 أحرف) |
| **Review** | فريد لكل `requestId` + `rating 1-5` + `comment/tags` |
| **Conversation** | فريدة لكل `requestId` + الطرفين |
| **Message** | `conversationId/senderId/text/image` (نص أو صورة على الأقل) |
| **Notification** | `userId/type/title/message/relatedRequestId/isRead` |

## 3. الـ Middleware

| الـ Middleware | الدور بالتفصيل |
|---|---|
| `auth.middleware` | يقرأ `Bearer` ← يتحقق من JWT ← يجلب المستخدم ← يرفض المعلق `suspended` ← يزرع `req.user={userId,role,...}` — بدونه كل الطلبات مجهولة |
| `role.middleware` | `requireRole('customer')` يرفض `403` أي role آخر — إخفاء الزر في الفرونت تجميل، والمنع هنا أمان |
| `upload.middleware` (multer) | تخزين قرصي بأسماء عشوائية + فلتر (JPEG/PNG/WebP/GIF حتى 5MB) + 3 نسخ (طلبات: 3 صور / شات: 1 / أفاتار: 1) + `getFileUrl` (يُخزَّن `/uploads/images/..` لا الملف نفسه) + `deleteFile` للقديم |
| `rateLimiter` (4) | عام 1000 + تسجيل 100 + دخول 50 + استعادة 20 — مرخية في التطوير وصارمة في الإنتاج |
| `validators` | كل endpoint له قواعد (الهاتف regex، `address/preferredTime` كنصوص JSON تُفحص بنيتها، التقييم 1-5، الحالات من قائمة مغلقة) — الفشل `422` برسائل عربية |
| `error.middleware` | رد موحد `{success:false,message}` لكل الأخطاء |

## 4. الخدمات — قلب المنطق

### `auth.service`
- التسجيل: منع تكرار الهاتف/الإيميل + تشفير bcrypt + الفني يُنشئ بروفايل `pending`.
- الدخول: مقارنة bcrypt + رفض المعلق + إصدار JWT `{userId, role}`.
- الرد دائمًا `{user(بدون hash), token}`.

### `request.service` (الأطول)
- **الإنشاء — 7 شروط:** المستخدم عميل + الفني موجود ودوره provider + الخدمة مفعلة + الفني يقدمها فعلًا + الفني **معتمد** + الكشف يُؤخذ من بروفايل الفني (لا من المتصفح!) + الدفع `cash` ثابت ← الحالة `PENDING` + تنبيه للفني.
- **القبول/الرفض:** المالك فقط + `PENDING` فقط (وإلا `409` — يمنع القبول المزدوج) + سبب الرفض يُحفظ + تنبيه للعميل. لا توزيع تلقائي لبديل.
- **تحديث الحالة:** جدول انتقالات صارم + `completedAt` عند الإتمام + تنبيه لكل مرحلة.
- **الإلغاء:** العميل المالك + `PENDING/ACCEPTED/ON_THE_WAY` فقط.
- **التقييم:** المالك + غير مقيّم سابقًا + `COMPLETED` ← إنشاء Review + `RATED` + إعادة حساب متوسط الفني (مجموع/عدد) + تنبيه له.

### `provider.service`
- البحث العام: موثّقون ونشطون فقط + فلترة `serviceId/availability/minRating` + ترتيب + بحث نصي + تقسيم صفحات.
- البروفايل العام: بدون أي بيانات حساسة (لا رقم قومي ولا مستندات).
- لوحة الفني: عدّادات (واردة/نشطة/مكتملة/مرفوضة/ملغاة) + الطلبات مصنفة + التقييمات.

### `chat / notification / admin / service`
- محادثة واحدة لكل طلب + تحقق عضوية قبل كل قراءة/كتابة.
- التنبيهات تُنشأ **بعد** تغيير الحالة لا قبله (التنبيه إبلاغ لا منطق).
- الأدمن: إحصائيات + اعتماد فنيين + تعليق/تفعيل مستخدمين.
- الخدمات + **المسح النهائي المحمي**: يعدّ الفنيين والطلبات المرتبطة ويرفض `409` عند وجودها.

## 5. State Machine (احفظه)

| من | إلى | الفاعل |
|---|---|---|
| PENDING | ACCEPTED / REJECTED | الفني |
| ACCEPTED | ON_THE_WAY | الفني |
| ON_THE_WAY | ARRIVED | الفني |
| ARRIVED | STARTED | الفني |
| STARTED | COMPLETED | الفني |
| COMPLETED | RATED | العميل (اختياري لا يمنع الإغلاق) |
| PENDING/ACCEPTED/ON_THE_WAY | CANCELLED | العميل |

أي انتقال خارج الجدول مرفوض `409` حتى لو أرسله الفرونت.

## 6. جدول الـ Endpoints الكامل

| المسار | الدور | ملاحظة |
|---|---|---|
| `POST /auth/register/customer\|provider` | عام | +`confirmPassword` يُطابَق |
| `POST /auth/login` | عام | `{phone,password}` ← `{user,token}` |
| `GET /auth/me` | مسجل | بيانات الجلسة |
| `POST /auth/forgot-password\|reset-password` | عام | OTP بعمر 10 دقائق (يُقرأ من الكونسول تجريبيًا) |
| `PATCH+DELETE /auth/me/photo` | مسجل | صورة الحساب (إضافتنا) |
| `GET /services` | عام | الأدمن يرى المعطلة أيضًا |
| `POST\|PUT /services/:id` + `DELETE /:id` | أدمن | الحذف = تعطيل (soft) |
| `DELETE /services/:id/permanent` | أدمن | نهائي ومحمي من الارتباط (إضافتنا) |
| `GET /providers?…` | عام | البحث (أُضيف — كان مفقودًا رغم الـ Spec) |
| `GET /providers/:id` + `/:id/reviews` | عام | `:id` مقيد بصيغة MongoId حتى لا يبتلع `/dashboard/*` (إصلاحنا) |
| `GET\|PATCH /providers/me` + `/me/availability` + `/me/photo` | فني | (إضافتنا للصورة) |
| `GET /providers/dashboard/stats\|requests/incoming\|active\|completed\|reviews` | فني | PENDING للواردة فقط |
| `POST /requests` | عميل | **multipart**: حقول + `address/preferredTime` كنصوص JSON + حتى 3 صور |
| `GET /requests/my\|:id` | صاحب علاقة | العميل/الفني/الأدمن حسب الملكية |
| `POST /requests/:id/accept\|reject` | الفني المالك | لاحظ **POST** وليس PATCH + `{rejectionReason}` |
| `PATCH /requests/:id/status` | الفني | `{status}` من القائمة المسموحة فقط |
| `PATCH /requests/:id/cancel` | العميل | `{reason}` — للحالات المبكرة فقط |
| `POST /requests/:id/rating` | العميل | `{rating,comment}` — مرة واحدة (وليس `POST /reviews`) |
| `GET /conversations` + `POST /{requestId}` + `GET /:id/messages` + `POST /:id/messages` | الطرفان | عضوية إجبارية |
| `GET /notifications` + `PATCH /:id/read` + `/read-all` | مسجل | خاصة بصاحبها |
| `GET /admin/dashboard/stats\|users\|providers` + `PATCH ../status\|../verification` | أدمن | إدارة كاملة |

## 7. السوكيت والأدوات
- غرف `conversation:<id>` + حدث `message:new` للطرف الآخر فقط + كل رسالة تُحفظ في DB أولًا.
- `utils/jwt` (توقيع/تحقق) / `password` (bcrypt) / `otp` (ذاكرة مؤقتة).

## 8. أسئلة متوقعة وإجاباتها
1. "أين تُفرض القواعد؟" ← طبقة `services` + الـ validators — الفرونت تجميل فقط.
2. "كيف تمنع قبول طلب مرتين؟" ← فحص `status===PENDING` قبل الحفظ + `409`.
3. "لماذا soft delete للخدمات؟" ← فنيون وطلبات يشيرون إليها — والنهائي ممنوع عند الارتباط.
4. "أين الصور؟" ← ملفات على القرص + URLs في MongoDB (لا Blobs في القاعدة) + حذف القديم عند الاستبدال.
5. "كيف يُحسب متوسط الفني؟" ← بعد كل تقييم: مجموع التقييمات ÷ عددها من `Review`.
6. "ماذا يحدث لو غيّر عميل الـ ID في الرابط؟" ← فحص الملكية يرفض `403` (منع IDOR).
