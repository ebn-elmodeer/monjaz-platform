# مذكرة الفرونت أند — منصة مُنجَز (شرح مفصل)

> المشروع: `monjaz-frontend/` — واجهة عربية كاملة (RTL) بدون Build: HTML + CSS + JavaScript + Bootstrap 5 + خط IBM Plex Sans Arabic. تُفتح عبر Live Server وتتكلم مع الباك أند عبر `ApiService` فقط.

## 1. خريطة الملفات (26 ملفًا)

```
monjaz-frontend/
├── index.html                      ← اللاندنج (زوار)
├── assets/
│   ├── css/style.css               ← كل التنسيقات + الدارك مود + الأنيميشن
│   └── js/
│       ├── config.js               ← الإعدادات (روابط + مفاتيح تخزين)
│       ├── api.js                  ← ApiService (البوابة الوحيدة للباك أند)
│       ├── auth.js                 ← AuthManager + حماية + أدوات UI
│       └── compare.js              ← المقارنة (تخزين محلي)
└── pages/
    ├── auth/ (5): login / register-customer / register-provider / forgot-password / verification-pending
    ├── customer/ (9): home / providers / provider-details / compare / request-service /
    │                  tracking / request-history / rating-review / profile (حسابي)
    ├── provider/ (3): dashboard / request-details / profile
    ├── admin/ (1): dashboard
    ├── notifications.html + chat.html
```

## 2. `config.js` — الإعدادات (مكان واحد لأي تغيير)

| المفتاح | القيمة/الدور |
|---|---|
| `API_BASE_URL` | `http://localhost:5000/api` — بداية كل طلبات الـ API (للنشر يُغيَّر لرابط السيرفر) |
| `SERVER_URL` | `http://localhost:5000` — لبناء روابط الصور + اتصال Socket.IO |
| `TOKEN_KEY` | `monjaz_token` — خانة التوكن في localStorage |
| `USER_KEY` | `monjaz_user` — خانة بيانات المستخدم |
| `COMPARE_KEY` | `monjaz_compare_list` — قائمة المقارنة |

## 3. `api.js` — `ApiService` (افهمه 100%)

### 3.1 الترويسات والتوكن
- `authHeaders(isJson)`: تُرجع `{Content-Type + Authorization: Bearer <token>}` — التوكن يُقرأ من localStorage **مع كل طلب**، فالصفحات لا تلمس التوكن يدويًا أبدًا.

### 3.2 `parse(res)` — توحيد الأخطاء
- أي رد غير ناجح يتحول لـ `Error` رسالته عربية من السيرفر (`body.message`) ومعه `err.status` (401/403/404/409/422).
- لذلك كل الصفحات تكتب نفس السطر: `catch(e => showAlert(..., e.message))`.

### 3.3 `qs(obj)` ومهلة الأمان
- `qs`: يحوّل كائن الفلاتر لرابط (`{serviceId, sort}` ← `?serviceId=..&sort=..`) ويتجاهل القيم الفارغة.
- `window.fetch` مُغلَّف بـ `AbortController` ومهلة **15 ثانية** — أي طلب معلق (سيرفر واقع) يتحول لخطأ واضح بدل spinner أبدي.

### 3.4 الدوال (28 دالة)
- **Auth (6):** `registerCustomer` / `registerProvider` (تحويل الأرقام بـ `Number()` + إرسال `confirmPassword` لأن الباك أند يطابقه) / `login(phone,password)` / `getMe` / `forgotPassword` / `resetPassword`.
- **Services:** `getServices` (عامة) + دوال الإدارة (إضافة/تعديل/تعطيل/مسح نهائي).
- **Providers عامة (3):** `searchProviders(q)` / `getProviderById` / `getProviderReviews`.
- **لوحة الفني (7):** `getMyProviderProfile` / `updateMyProviderProfile` / `updateAvailability` / `providerStats` / `providerIncoming|Active|Completed` / `providerRecentReviews`.
- **الطلبات (8) — الأهم:**
  - `createRequest`: تبني `FormData` — `address` و`preferredTime` كـ **JSON strings** (لأن multer لا يفهم الأجسام المتداخلة) والصور بحقل `images` (حتى 3).
  - `getMyRequests` / `getRequestById`.
  - `acceptRequest` و`rejectRequest` بصيغة **POST** (وليس PATCH) + `{rejectionReason}`.
  - `updateRequestStatus({status})` / `cancelRequest({reason})`.
  - `createRating`: `POST /requests/:id/rating` (وليس `POST /reviews`).
- **الشات (5):** `getMyConversations` / `getOrCreateConversation({requestId})` / `getConversationById` / `getMessages` / `sendMessage` (FormData: نص + صورة اختيارية).
- **التنبيهات (3):** `getNotifications` / `markNotificationRead` / `markAllNotificationsRead`.
- **الإدارة (5):** `adminStats` / `adminGetUsers` / `adminUpdateUserStatus` / `adminGetProviders` / `adminVerifyProvider`.
- **الصور (4):** `uploadMyPhoto` / `deleteMyPhoto` / `uploadProviderPhoto` / `deleteProviderPhoto`.

### 3.5 `window.Mnjz` (مساعدات)
- `imgUrl(path)`: يضيف `SERVER_URL` للمسارات النسبية (`/uploads/...`) ويترك الكاملة.
- `shortId(_id)`: رقم عرض `#MNZ-XXXXXX` (آخر 6 أحرف — لأن الموديل لا يحوي requestNumber).
- `STATUS_AR`: ترجمة الحالات التسع للعربية.

## 4. `auth.js` بالتفصيل

| الدالة/الجزء | الدور |
|---|---|
| `saveSession(token,user)` | حفظ الجلسة (بعد الدخول والتسجيل فقط) |
| `getToken/getUser/isAuthenticated` | قراءة الجلسة (`try/catch` حول `JSON.parse` يمنع كسر الصفحة لو التخزين تالف) |
| `logout(redirect)` | مسح التخزين + تحويل |
| `requireAuth(roles)` | حارس كل صفحة: غير مسجل ← الدخول؛ role خاطئ ← يُطرَد للوحة المناسبة. **حماية واجهة فقط** — الحماية الحقيقية في الباك أند |
| `refreshUser/setUser` | تحديث البيانات المخزنة (بعد تغيير الصورة) |
| الدارك مود | يقرأ `monjaz_theme` ويضبط `data-theme` (تنسيقاتنا) + `data-bs-theme` (يتكيف بوتستراب: نصوص/جداول/فورم)، ويحقن زر 🌙/☀️ في كل هيدر تلقائيًا |
| `toast(msg,type)` | تنبيهات عائمة |
| `setLoading(btn)` | منع الضغط المزدوج أثناء التنفيذ |
| `showAlert(id,msg)` | رسائل الخطأ داخل الصفحة |
| `statusBadge(status)` | شارة ملونة لكل حالة طلب |
| `avatarHtml` | صورة أو الحرف الأول داخل دائرة |
| `avatarEditHtml` | دائرة ضغط لرفع الصورة + طبقة كاميرا عند الوقوف (تدعم لوحة المفاتيح) |
| `starsHtml` | نجوم ذهبية/رمادية + الرقم |

## 5. `compare.js`
`getSelectedProviders/addProvider/removeProvider/clear` — مصفوفة في `localStorage`، المنع عند **3** برسالة، ومنع التكرار. المقارنة كلها محلية (لا API) والبيانات الطازجة تُجلب عند العرض فقط.

## 6. `style.css`
متغيرات `:root` (الألوان والمقاسات والظلال) ← مكونات (أزرار 48px، كروت 16px، شارة التوثيق الخضراء، نقطة التوفر النابضة، stepper أفقي، timeline عمودي، فقاعات شات، صناديق OTP، سايدبار) ← قسم الدارك مود (تبديل المتغيرات + إصلاحات بوتستراب) ← أنيميشن (دخول الكروت متدرجًا، طفو الشارات، نبض الحالة النشطة، احترام `prefers-reduced-motion`).

## 7. رحلة الصفحات (ماذا تستدعي كل صفحة)

### Auth
- `login.html` ← `login` ← التوجيه حسب `role` (عميل→home، فني→ فحص `verificationStatus` عبر `getMyProviderProfile` → لوحته أو pending، أدمن→dashboard).
- `register-customer.html` ← `registerCustomer` ← حفظ جلسة ← home.
- `register-provider.html` ← تحميل الخدمات أولًا للاختيار ← `registerProvider` ← `verification-pending.html` (تُحدِث الحالة بزر check).
- `forgot-password.html` ← `forgotPassword` ← خانات OTP الأربع (تنقل تلقائي + لصق) ← `resetPassword` (الرمز يُقرأ من كونسول السيرفر — وضع تجريبي).

### العميل
- `home.html` (داشبورد): `getMe` (الاسم والصورة) + `getServices` (التصنيفات + قائمة البحث) + `searchProviders({available,rating})` (القريبون) + `getMyRequests` (النشط → بطاقة متابعة + العدّادات) + `getNotifications` (عدّاد غير المقروء).
- `providers.html`: **نقطة دقيقة:** الخدمات تُحمَّل أولًا ثم يُطبَّق `?serviceId` القادم من الرئيسية ثم `load()` — ترتيب متعمد بعد إصلاح بج كان يعرض الكل دائمًا.
- `provider-details.html`: `getProviderById` + `getProviderReviews` (بعدّادها).
- `compare.html`: يجلب أحدث بيانات كل فني ثم يعرض مصفوفة (كشف/خبرة/توفر/نطاق/دفع).
- `request-service.html`: خطوتان — نموذج (مواعيد سريعة تملأ التاريخ) ثم `reviewBox` للمراجعة قبل `createRequest` ← تحويل `tracking?id+fresh=1`.
- `tracking.html`: `getRequestById` (الحالة + stepper + بطاقة الفني + التفاصيل) + `getOrCreateConversation` + `getMessages` + سوكيت (`conversation:join` ثم `message:new` يُعيد التحميل) — و`fresh=1` تُظهر بانر النجاح.
- `request-history.html`: تبويبات فلترة `status` + بطاقة "قيّم الآن" للمكتمل غير المقيّم + شريط "تم التقييم" للمقيّم.
- `rating-review.html`: نجوم + chips تُجمَع في التعليق + عدّاد 500 + بعد النجاح تُستبدل بشاشة شكر.
- `profile.html` (حسابي): `getMe` + رفع/مسح الصورة + إحصائيات طلباتي.

### الفني
- `dashboard`: بروفايلي + الإحصائيات + 4 تبويبات (واردة/نشطة/مكتملة/تقييماتي) + فحص إقلاع يُظهر أي ملف ناقص بدل الشاشة الفاضية.
- `request-details`: قبول/رفض (مودال أسباب) / تحديث مرحلي بأزرار تتغير حسب الحالة / stepper ميداني / كارت إتمام.
- `profile`: تعديل البيانات + صورة تظهر للعملاء.

### الأدمن (`admin/dashboard.html`)
تبويبات: إحصائيات 6 مؤشرات / طابور التحقق (اعتماد/رفض) / جدول مستخدمين (تعليق/تفعيل) / خدمات (إضافة بلوحة إيموجي + تعطيل/تفعيل/مسح نهائي محمي) / جدول الطلبات الحية.

## 8. قواعد ذهبية للمناقشة
1. الفرونت **يعرض فقط** — الباك أند مصدر الحقيقة (الحالات/الصلاحيات/الأسعار).
2. لا طلب محمي بدون `Authorization: Bearer` — يُضاف مركزيًا في `api.js`.
3. الصور تُرسل `FormData` دائمًا (multer لا يقرأ JSON للأجسام المتداخلة).
4. أي قائمة لها: تحميل + خطأ + فارغة + نجاح (Loading/Error/Empty/Success).
