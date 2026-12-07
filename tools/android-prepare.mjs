// يجهّز مشروع أندرويد (Capacitor) للبناء، سواء في GitHub Actions أو محلياً (Android Studio):
//   node tools/android-prepare.mjs www      ← ينسخ ملفات الموقع إلى native/www
//   node tools/android-prepare.mjs patch    ← بعد «npx cap add android»: يضيف الأذونات ويضبط رقم الإصدار (ورقم البناء: BUILD_NUMBER)
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), nat = path.join(root, 'native'), mode = process.argv[2] || 'www';
const ver = (/APP_VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(root, 'src/version.js'), 'utf8')) || [])[1] || '1.0.0';
// الأذونات الكاملة التي يحتاجها التطبيق، تُمنح للمستخدم عند أول تشغيل (انظر src/native-perms.js)
const PERMS = ['INTERNET', 'ACCESS_NETWORK_STATE', 'POST_NOTIFICATIONS', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'CAMERA', 'VIBRATE', 'WAKE_LOCK']
const LEGACY = ['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']   // للمجلد على الهاتف في أندرويد 9 وأقدم فقط (maxSdkVersion=28);

// نشاط أندرويد الرئيسي: يدخل نمط «صورة داخل صورة» عند الخروج من التطبيق إن كان فيديو بصوت قيد التشغيل (تبلغه الصفحة عبر AlaisaiPip.set)
function mainActivity(pkg) {
  return `package ${pkg};

import android.app.PictureInPictureParams;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private volatile boolean wantPip = false;
  private volatile int pipW = 16;
  private volatile int pipH = 9;

  public class PipBridge {
    @JavascriptInterface
    public void set(boolean on, int w, int h) {
      wantPip = on;
      if (w > 0 && h > 0) { pipW = w; pipH = h; }
    }
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    WebView wv = getBridge().getWebView();
    if (wv != null) wv.addJavascriptInterface(new PipBridge(), "AlaisaiPip");
  }

  @Override
  public void onUserLeaveHint() {
    super.onUserLeaveHint();
    if (!wantPip || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    try {
      int w = Math.max(1, pipW);
      int h = Math.max(1, pipH);
      double r = (double) w / (double) h;
      if (r > 2.39) { w = 239; h = 100; } else if (r < 0.42) { w = 42; h = 100; }
      enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational(w, h)).build());
    } catch (Exception ignored) {
      // الجهاز لا يدعم النافذة العائمة: يبقى السلوك المعتاد
    }
  }

  @Override
  public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
    WebView wv = getBridge().getWebView();
    if (wv != null) wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-pip',{detail:" + isInPictureInPictureMode + "}))", null);
  }
}
`;
}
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
  if (add) x = x.replace(/<application/, add + '    <application');
  // نافذة الفيديو العائمة (صورة داخل صورة): يُسمح بها في النشاط الرئيسي مع إبقاء تغيّرات الحجم تُعالَج دون إعادة إنشائه
  x = x.replace(/<activity\b[^>]*>/, (tag) => {
    if (!tag.includes('supportsPictureInPicture')) tag = tag.replace(/<activity\b/, '<activity android:supportsPictureInPicture="true"');
    return tag.replace(/android:configChanges="([^"]*)"/, (m, v) => { const l = v.split('|'); for (const t of ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation']) if (!l.includes(t)) l.push(t); return 'android:configChanges="' + l.join('|') + '"'; });
  });
  fs.writeFileSync(mf, x);
  const cfg = JSON.parse(fs.readFileSync(path.join(nat, 'capacitor.config.json'), 'utf8')), pkg = String(cfg.appId || ''), jd = path.join(nat, 'android/app/src/main/java', ...pkg.split('.'));
  if (/^[a-z][\w]*(\.[a-z][\w]*)+$/.test(pkg) && fs.existsSync(jd)) { fs.writeFileSync(path.join(jd, 'MainActivity.java'), mainActivity(pkg)); console.log('✓ MainActivity: دعم النافذة العائمة للفيديو'); }
  let g = fs.readFileSync(gr, 'utf8'); const vc = process.env.BUILD_NUMBER || String(Math.floor(Date.now() / 60000));
  g = g.replace(/versionCode \d+/, 'versionCode ' + vc).replace(/versionName "[^"]*"/, 'versionName "' + ver + '"'); fs.writeFileSync(gr, g);
  console.log('✓ أُضيفت الأذونات (' + (add.match(/uses-permission/g) || []).length + ' جديد) وضُبط الإصدار ' + ver + ' (' + vc + ')');
} else { console.error('استعمل: www أو patch'); process.exit(1); }
