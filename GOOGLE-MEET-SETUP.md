# إعداد روابط Google Meet (اختياري)

التطبيق يولّد روابط **Google Meet حقيقية** عبر Google Calendar API. لو المتغيرات أدناه غير مضبوطة، يرجع تلقائيًا إلى **Jitsi** بدون أي توقف أو تعديل في الكود.

## 1) Google Cloud

1. أنشئ مشروعًا جديدًا في [Google Cloud Console](https://console.cloud.google.com/).
2. فعّل **Google Calendar API** من `APIs & Services → Library`.
3. اذهب إلى `APIs & Services → Credentials → Create Credentials → Service Account` وأنشئ حساب خدمة.
4. افتح حساب الخدمة → `Keys → Add key → Create new key` واختر **JSON**، ثم حمّل الملف.
5. من ملف JSON انسخ قيمتي `client_email` و `private_key`.

## 2) متغيرات البيئة في Render

أضف في قسم `Environment` في الخدمة (بدون مسافات حول `=`):

| المتغير | القيمة |
| --- | --- |
| `GOOGLE_CLIENT_EMAIL` | `client_email` من ملف JSON |
| `GOOGLE_PRIVATE_KEY` | `private_key` من ملف JSON، مع استبدال كل سطر جديد بـ `\n` نصيًا (سطر واحد طويل بين علامتي تنصيص) |
| `GOOGLE_CALENDAR_ID` | `primary` لاستخدام تقويم حساب الخدمة، أو بريد التقويم الذي تريد إنشاء الفعاليات فيه |

> لا تضع المفتاح في الكود أو في ملفات Git. المتغيرات الثلاثة مطلوبة لتفعيل Google Meet.

## 3) مشاركة التقويم

- إذا كنت تستخدم تقويمًا آخر غير `primary`، شاركه مع بريد حساب الخدمة (`client_email`) وامنحه صلاحية **Make changes to events** على الأقل.
- نفس البريد يُستخدم كـ `GOOGLE_CALENDAR_ID` إذا كان تقويمًا مشتركًا.
- بعد الحفظ في Render أعد نشر الخدمة ( redeploy ) حتى تقرأ المتغيرات الجديدة.

## 4) ملاحظات

- **بدون المتغيرات:** كل الميتنجات تعمل كما كانت بروابط `meet.jit.si` تلقائيًا.
- **فشل Google مؤقتًا** (صلاحية/شبكة/حصة): الرابط يرجع إلى Jitsi تلقائيًا ولا يتوقف الميتنج.
- **الخطة المجانية:** حصة Google Calendar API المجانية تكفي لمشروع صغير، وGoogle Meet المجاني مناسب للاستشارات الفردية (ميتنجات المجموعات المجانية محدودة بـ 60 دقيقة). لا حاجة لخطة Workspace مدفوعة للبداية.
- الرابط يُنشأ قبيل الموعد بـ 10 دقائق عند قراءة الميتنجات، ويُحفظ مصدره في الحقل `meetProvider` (`google` / `jitsi` / `custom`).
