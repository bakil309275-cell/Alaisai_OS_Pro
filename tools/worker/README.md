# الواجهة الخلفية الاختيارية (إعجابات، عدّاد مستخدمين، صندوق رسائل)

التطبيق يعمل كاملاً بدونها. هي طبقة إضافية مجانية على Cloudflare (الخطة المجانية تكفي لآلاف المستخدمين).
لا تخزّن إلا معرّفاً عشوائياً لكل جهاز، ولا أي بيانات شخصية ما لم يكتب المستخدم اسمه ورقمه في رسالة يرسلها لك.

## الإعداد من الجوال أو الكمبيوتر (بلا أوامر)
1. ادخل إلى dash.cloudflare.com وأنشئ حساباً مجانياً.
2. من القائمة: **Storage & Databases ← D1 ← Create database**، سمّها `alaisai`.
3. من **Workers & Pages ← Create ← Create Worker**، سمّه `alaisai-api` ثم **Deploy**، ثم **Edit code**، احذف كل ما فيه والصق محتوى ملف `worker.js` كاملاً ثم **Deploy**.
4. افتح الـ Worker ← **Settings ← Bindings ← Add ← D1 database**: الاسم `DB` واختر قاعدة `alaisai`.
5. من **Settings ← Variables and Secrets ← Add**: النوع **Secret**، الاسم `OWNER_KEY`، والقيمة نص طويل عشوائي (30 حرفاً أو أكثر) تحتفظ به أنت فقط. لا تكتبه في أي ملف ولا ترسله لأحد.
6. انسخ رابط الـ Worker (مثل `https://alaisai-api.اسمك.workers.dev`).
7. في العيسائي برو: ⚙️ ← 📡 المنصة ← 📥 الرسائل والإحصاءات ← **رابط الواجهة** (الصق الرابط) ثم **مفتاح المالك** (الصق OWNER_KEY) ثم 🚀 نشر للجميع.

بعد النشر يرى كل مستخدم أزرار التفاعل بعدّادات عامة وعدد المستخدمين، ويظهر في نافذة التواصل زر «إرسال مباشر للمالك».

## ما الذي تقدّمه
| المسار | الوصف |
|---|---|
| `POST /v1/hello` | تسجيل جهاز وتحديث «آخر ظهور» (للعدّاد) |
| `GET /v1/stats?ids=` | عدّادات التفاعل لعدة منشورات + عدد المستخدمين والمتصلين |
| `POST /v1/react` | تفاعل (مرة لكل جهاز لكل نوع) أو إلغاؤه، بحد 30 في الدقيقة |
| `POST /v1/inbox` | رسالة للمالك، بحد 5 في الساعة لكل جهاز |
| `GET /v1/inbox`، `DELETE /v1/inbox/:id` | للمالك فقط (Bearer OWNER_KEY) |
| `GET /v1/admin/stats` | للمالك: المستخدمون، المتصلون، الجدد يومياً، الأعلى تفاعلاً |

## منصة العيسائي والاشتراكات (الإصدار 2.10)
أضف سراً ثانياً اختيارياً `TOKEN_SECRET` (16 حرفاً فأكثر) لتوقيع رموز دخول المستخدمين؛ وإن لم تضفه يُستعمل `OWNER_KEY`.
`npx wrangler secret put TOKEN_SECRET` — ثم انشر كالمعتاد (كل شيء في ملف `worker.js` واحد).

| المسار | الوظيفة |
|---|---|
| `POST /v1/auth/register`، `/v1/auth/login` | حساب (PBKDF2 مملّح) ورمز دخول 30 يوماً |
| `GET/POST /v1/posts`، `DELETE /v1/posts/:id` | الموجز والنشر (نص، حتى 3 صور مضغوطة، روابط https، فيديو برابط) والحذف للمؤلف |
| `GET/POST /v1/posts/:id/comments` | التعليقات |
| `POST /v1/report` | بلاغ؛ 3 بلاغات من 3 حسابات تخفي المنشور تلقائياً |
| `POST /v1/sub/request`، `GET /v1/sub/mine` | طلب اشتراك واستلام الرمز بمفتاح سري لصاحب الطلب |
| `POST /v1/admin/post`، `/hide/:id`، `/pin/:id`، `/ban/:uid`، `GET /admin/users`، `/admin/subreq`، `POST /admin/subreq/:id` | أدوات المالك (Bearer OWNER_KEY) |

الحدود: الصور تُخزَّن مضغوطة (≤ 240 ك.ب) داخل D1؛ للفيديو الثقيل استعمل رابطاً (يوتيوب أو ملف mp4 على استضافتك).

## ملاحظات أمان
- الحماية من الإغراق: حدود لكل جهاز، وللحماية الأقوى فعّل قاعدة Rate Limiting في Cloudflare على المسارات `POST`.
- كل البيانات المخزّنة تُحذف تلقائياً (الأجهزة بعد 400 يوم، الرسائل بعد 180 يوماً).
- إن سُرّب `OWNER_KEY` فغيّره من Settings ثم حدّثه في التطبيق.

## اختبار محلي
`node tools/worker/test.mjs` يشغّل نفس الكود على SQLite محلية (يتطلب Node 22).

## النشر التلقائي من المستودع (موصى به)
1. عدّل `tools/worker/wrangler.toml`: `name` (اسم الـ Worker الحالي) و`database_id` (معرّف D1)، وأزل `#` من R2/AI إن كنت تستخدمهما.
2. Cloudflare ← Workers ← الـ Worker ← Settings ← Builds ← Connect ← GitHub ← اختر المستودع والفرع `main`.
3. Root directory: `/tools/worker` — Build command: فارغ — Deploy command: `npx wrangler deploy`.
4. بعدها كل رفع إلى المستودع ينشر `worker.js` تلقائياً. الأسرار تبقى كما هي.

## إشعارات أندرويد (Firebase Cloud Messaging)
1. Firebase Console ← مشروع جديد ← إضافة تطبيق Android بمعرّف الحزمة `io.github.bakil309275.alaisai` ← نزّل `google-services.json`.
2. Project settings ← Service accounts ← Generate new private key (ملف JSON).
3. Cloudflare ← Worker ← Settings ← Variables: أضف سراً باسم `FCM_SERVICE_ACCOUNT` بمحتوى ملف المفتاح كاملاً.
4. GitHub ← Settings ← Secrets: أضف `FIREBASE_GOOGLE_SERVICES_B64` = `base64 -w0 google-services.json`.
5. شغّل Android APK من Actions وثبّت النسخة الجديدة؛ يظهر في لوحة المالك (🛡️ الحماية والتدقيق) عدد الأجهزة المسجّلة.
دون الخطوتين 3 و4 كل شيء يعمل كما كان بلا إشعارات خارجية. لا تضع أيّاً من الملفين في المستودع.
