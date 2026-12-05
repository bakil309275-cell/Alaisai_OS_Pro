// يجهّز مشروع أندرويد (Capacitor) للبناء، سواء في GitHub Actions أو محلياً (Android Studio):
//   node tools/android-prepare.mjs www      ← ينسخ ملفات الموقع إلى native/www
//   node tools/android-prepare.mjs patch    ← بعد «npx cap add android»: يضيف الأذونات ويضبط رقم الإصدار (ورقم البناء: BUILD_NUMBER)
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), nat = path.join(root, 'native'), mode = process.argv[2] || 'www';
const ver = (/APP_VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/version.js'), 'utf8')) || [])[1] || '1.0.0';
// الأذونات الكاملة التي يحتاجها التطبيق، تُمنح للمستخدم عند أول تشغيل (انظر src/native-perms.js)
const PERMS = ['INTERNET', 'ACCESS_NETWORK_STATE', 'POST_NOTIFICATIONS', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'CAMERA', 'VIBRATE', 'WAKE_LOCK']
const LEGACY = ['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']   // للمجلد على الهاتف في أندرويد 9 وأقدم فقط (maxSdkVersion=28);
if (mode === 'www') {
  const www = path.join(nat, 'www'); fs.rmSync(www, { recursive: true, force: true }); fs.mkdirSync(www, { recursive: true });
  for (const f of ['index.html', '404.html', 'privacy.html', 'terms.html', 'manifest.json', 'sw.js', 'favicon.ico', 'release-manifest.json', 'assets', 'src', 'claude', 'catalog', 'control', 'addons', 'promo', 'store']) { const s = path.join(root, f); if (fs.existsSync(s)) fs.cpSync(s, path.join(www, f), { recursive: true }); }
  if (!fs.existsSync(path.join(www, 'index.html'))) { console.error('✗ index.html مفقود'); process.exit(1); } console.log('✓ نُسخت ملفات الموقع إلى native/www (الإصدار ' + ver + ')');
} else if (mode === 'patch') {
  const mf = path.join(nat, 'android/app/src/main/AndroidManifest.xml'), gr = path.join(nat, 'android/app/build.gradle');
  if (!fs.existsSync(mf)) { console.error('✗ شغّل «npx cap add android» داخل native أولاً'); process.exit(1); }
  let x = fs.readFileSync(mf, 'utf8'), add = '';
  for (const p of PERMS) if (!x.includes('android.permission.' + p + '"')) add += `    <uses-permission android:name="android.permission.${p}" />\n`;
  for (const p of LEGACY) if (!x.includes('android.permission.' + p + '"')) add += `    <uses-permission android:name="android.permission.${p}" android:maxSdkVersion="28" />\n`;
  for (const f of ['camera', 'microphone']) if (!x.includes('android.hardware.' + f)) add += `    <uses-feature android:name="android.hardware.${f}" android:required="false" />\n`;
  if (add) x = x.replace(/<application/, add + '    <application'); fs.writeFileSync(mf, x);
  let g = fs.readFileSync(gr, 'utf8'); const vc = process.env.BUILD_NUMBER || String(Math.floor(Date.now() / 60000));
  g = g.replace(/versionCode \d+/, 'versionCode ' + vc).replace(/versionName "[^"]*"/, 'versionName "' + ver + '"'); fs.writeFileSync(gr, g);
  console.log('✓ أُضيفت الأذونات (' + (add.match(/uses-permission/g) || []).length + ' جديد) وضُبط الإصدار ' + ver + ' (' + vc + ')');
} else { console.error('استعمل: www أو patch'); process.exit(1); }
