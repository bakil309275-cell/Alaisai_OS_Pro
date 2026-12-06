#!/usr/bin/env bash
# بناء APK محلياً دون GitHub (يتطلب Node 22+ و JDK 21 و Android SDK). بديل عن Actions أو مرحلة تمهيدية لـ Android Studio.
#   ./tools/build-android.sh debug      ← APK تجريبي للتثبيت المباشر
#   ./tools/build-android.sh studio     ← يجهّز المشروع ويفتحه في Android Studio (Build ▸ Generate Signed Bundle / APK)
# التوقيع للمتجر: من Android Studio أو بتمرير KS_FILE و KS_PASS و KEY_ALIAS و KEY_PASS كمتغيرات بيئة (لا تكتبها في ملفات).
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/build-manifest.mjs >/dev/null
node tools/android-prepare.mjs www
cd native
npm install --no-audit --no-fund --ignore-scripts
[[ -d android ]] || npx --no-install cap add android
npx --no-install cap sync android
cd ..
node tools/android-prepare.mjs patch
if command -v magick >/dev/null || command -v convert >/dev/null; then
  IM=$(command -v magick || command -v convert); R=native/android/app/src/main/res
  echo '<?xml version="1.0" encoding="utf-8"?><resources><color name="ic_launcher_background">#0b1124</color></resources>' > $R/values/ic_launcher_background.xml
  for d in mdpi:48:108 hdpi:72:162 xhdpi:96:216 xxhdpi:144:324 xxxhdpi:192:432; do IFS=: read n s f <<< "$d"
    $IM assets/images/icon-512.png -resize ${s}x${s} $R/mipmap-$n/ic_launcher.png; $IM assets/images/icon-512.png -resize ${s}x${s} $R/mipmap-$n/ic_launcher_round.png
    $IM assets/images/icon-512.png -resize $((f*62/100))x$((f*62/100)) -background none -gravity center -extent ${f}x${f} $R/mipmap-$n/ic_launcher_foreground.png; done
fi
case "${1:-debug}" in
  studio) (cd native && npx --no-install cap open android) ;;
  debug) (cd native/android && chmod +x gradlew && ./gradlew assembleDebug) && mkdir -p native/out && cp native/android/app/build/outputs/apk/debug/*.apk native/out/alaisai-debug.apk && echo "✓ native/out/alaisai-debug.apk" ;;
  *) echo "استعمل: debug أو studio"; exit 1 ;;
esac
