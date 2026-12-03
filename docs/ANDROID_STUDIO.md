# بناء تطبيق أندرويد دون GitHub (Android Studio أو سطر الأوامر)

المسار الحالي (GitHub Actions) يبقى كما هو. هذا مسار موازٍ مستقل يستعمل نفس الملفات والسكربتات.

## المتطلبات
Node 22+، JDK 21، Android Studio (يثبّت Android SDK)، واتصال إنترنت لتنزيل الحزم أول مرة.

## الطريقة السريعة (APK تجريبي)
```bash
./tools/build-android.sh debug      # يخرج native/out/alaisai-debug.apk
```
## عبر Android Studio (للتوقيع والنشر)
```bash
./tools/build-android.sh studio     # يجهّز المشروع ويفتحه في Android Studio
```
ثم: **Build ▸ Generate Signed Bundle / APK** ← اختر AAB لـ Google Play أو APK للتثبيت المباشر. أنشئ **مفتاح توقيع جديداً** للمتجر واحفظه خارج المستودع (لا ترفقه في محادثة).

## ما يفعله السكربت
1. `node tools/android-prepare.mjs www` ينسخ ملفات الموقع إلى `native/www`.
2. `npx cap add android` و`npx cap sync android`.
3. `node tools/android-prepare.mjs patch` يضيف **الأذونات الكاملة** (إشعارات، ميكروفون، كاميرا، شبكة…) إلى `AndroidManifest.xml` ويضبط رقم الإصدار.
4. يولّد الأيقونات إن وُجد ImageMagick.

## الأذونات وقت التشغيل
عند أول فتح يعرض التطبيق شرحاً ثم يطلب الإشعارات والميكروفون (الكاميرا تُطلب عند مسح QR). يمكن تغييرها من إعدادات أندرويد.

## عند تحديث المحتوى فقط
لا حاجة لإعادة البناء: التطبيق يحدّث ملفاته من الموقع المنشور (انظر `docs/ANDROID_APK.md`).

> لم يُجرَّب البناء في بيئتي (لا Android SDK)؛ إن فشلت خطوة أرسل سجلها لأصلحها.
