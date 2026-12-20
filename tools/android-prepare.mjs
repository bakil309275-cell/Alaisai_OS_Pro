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
// منتقي المجلدات الأصلي (Storage Access Framework): نافذة النظام التي فيها «استخدام هذا المجلد».
// WebView لا يدعم <input webkitdirectory> فكان يفتح قائمة ملفات عادية. يعيد قائمة الملفات بمساراتها، ويقرأ المحتوى على دفعات.
const FOLDER_JAVA = String.raw`
  private static final int REQ_TREE = 7741;

  public class FolderBridge {
    @JavascriptInterface
    public void pick() {
      runOnUiThread(() -> {
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQ_TREE); }
        catch (Exception e) { emitFolder("{\"error\":\"unsupported\"}"); }
      });
    }
    @JavascriptInterface
    public String chunk(String uri, int off, int len) {
      try (android.os.ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(Uri.parse(uri), "r")) {
        if (pfd == null) return "";
        java.io.FileInputStream in = new java.io.FileInputStream(pfd.getFileDescriptor());
        in.getChannel().position(off);
        byte[] buf = new byte[len]; int r = 0;
        while (r < len) { int n = in.read(buf, r, len - r); if (n < 0) break; r += n; }
        return r <= 0 ? "" : Base64.encodeToString(buf, 0, r, Base64.NO_WRAP);
      } catch (Exception e) { return ""; }
    }
  }

  private void walkTree(Uri tree, String docId, String base, JSONArray out, int depth) throws Exception {
    if (depth > 14 || out.length() > 20000) return;
    Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
    String[] cols = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE };
    try (Cursor c = getContentResolver().query(kids, cols, null, null, null)) {
      while (c != null && c.moveToNext()) {
        String id = c.getString(0), nm = c.getString(1), mt = c.getString(2);
        if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mt)) walkTree(tree, id, base + nm + "/", out, depth + 1);
        else {
          JSONObject f = new JSONObject();
          f.put("path", base + nm); f.put("size", c.getLong(3)); f.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString());
          out.put(f);
        }
      }
    }
  }

  private void emitFolder(final String json) {
    final WebView wv = getBridge().getWebView(); if (wv == null) return;
    final String b = Base64.encodeToString(json.getBytes(java.nio.charset.StandardCharsets.UTF_8), Base64.NO_WRAP);
    wv.post(() -> wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-folder',{detail:'" + b + "'}))", null));
  }

  @Override
  protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req != REQ_TREE) return;
    final Uri tree = (res == RESULT_OK && data != null) ? data.getData() : null;
    new Thread(() -> {
      String json;
      if (tree == null) json = "{\"cancel\":true}";
      else {
        try {
          String rootId = DocumentsContract.getTreeDocumentId(tree);
          JSONArray a = new JSONArray(); walkTree(tree, rootId, "", a, 0);
          JSONObject o = new JSONObject();
          String nm = rootId.contains(":") ? rootId.substring(rootId.indexOf(':') + 1) : rootId;
          o.put("name", nm.contains("/") ? nm.substring(nm.lastIndexOf('/') + 1) : nm); o.put("files", a);
          json = o.toString();
        } catch (Exception e) { json = "{\"error\":\"read\"}"; }
      }
      emitFolder(json);
    }).start();
  }
`;

function mainActivity(pkg, push) {
  return `package ${pkg};

import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
${push ? 'import android.app.NotificationChannel;\nimport android.app.NotificationManager;\nimport android.content.SharedPreferences;\nimport com.google.firebase.messaging.FirebaseMessaging;' : ''}

public class MainActivity extends BridgeActivity {
  private static final String PIP_ACT = "${pkg}.PIP_ACTION";
  private volatile boolean wantPip = false;
  private volatile int pipW = 16;
  private volatile int pipH = 9;
  private BroadcastReceiver pipRx = null;

  public class PipBridge {
    @JavascriptInterface
    public int api() { return 2; }

    @JavascriptInterface
    public void set(boolean on, int w, int h) {
      wantPip = on;
      if (w > 0 && h > 0) { pipW = w; pipH = h; }
    }
  }

${FOLDER_JAVA}
${push ? `  // إشعارات Firebase: رمز الجهاز يقرؤه التطبيق عبر AlaisaiPush.token() ثم يسجّله في الخادم
  public class PushBridge {
    @JavascriptInterface
    public String token() { return getSharedPreferences("alaisai_push", MODE_PRIVATE).getString("tok", ""); }
  }

  private void setupPush(final WebView wv) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationChannel ch = new NotificationChannel("alaisai_default", "تنبيهات العيسائي برو", NotificationManager.IMPORTANCE_HIGH);
      NotificationManager nm = getSystemService(NotificationManager.class);
      if (nm != null) nm.createNotificationChannel(ch);
    }
    if (wv != null) wv.addJavascriptInterface(new PushBridge(), "AlaisaiPush");
    try {
      FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> {
        getSharedPreferences("alaisai_push", MODE_PRIVATE).edit().putString("tok", t).apply();
        if (wv != null) wv.post(() -> wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-push-token'))", null));
      });
    } catch (Exception ignored) { /* Firebase غير مهيّأ */ }
  }
` : ''}
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    WebView wv = getBridge().getWebView();
    if (wv != null) wv.addJavascriptInterface(new PipBridge(), "AlaisaiPip");
    if (wv != null) wv.addJavascriptInterface(new FolderBridge(), "AlaisaiFolder");
${push ? '    setupPush(wv);' : ''}
  }

  private PictureInPictureParams pipParams() {
    int w = Math.max(1, pipW);
    int h = Math.max(1, pipH);
    double r = (double) w / (double) h;
    if (r > 2.39) { w = 239; h = 100; } else if (r < 0.42) { w = 42; h = 100; }
    ArrayList<RemoteAction> acts = new ArrayList<>();
    // الأسهم تتجه للخارج: السابق ◀ على اليسار والتالي ▶ على اليمين. نظام أندرويد يرصّ الأزرار بحسب اتجاه الواجهة (يمين←يسار في العربية) فنعكس الترتيب هناك
    boolean rtl = getResources().getConfiguration().getLayoutDirection() == android.view.View.LAYOUT_DIRECTION_RTL;
    RemoteAction prev = pipAction("prev", android.R.drawable.ic_media_previous, "السابق", 1);
    RemoteAction next = pipAction("next", android.R.drawable.ic_media_next, "التالي", 2);
    if (rtl) { acts.add(next); acts.add(prev); } else { acts.add(prev); acts.add(next); }
    return new PictureInPictureParams.Builder().setAspectRatio(new Rational(w, h)).setActions(acts).build();
  }

  private RemoteAction pipAction(String d, int icon, String title, int code) {
    Intent it = new Intent(PIP_ACT).setPackage(getPackageName()).putExtra("d", d);
    PendingIntent pi = PendingIntent.getBroadcast(this, code, it, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    return new RemoteAction(Icon.createWithResource(this, icon), title, title, pi);
  }

  @Override
  public void onUserLeaveHint() {
    super.onUserLeaveHint();
    if (!wantPip || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    try {
      enterPictureInPictureMode(pipParams());
    } catch (Exception ignored) {
      // الجهاز لا يدعم النافذة العائمة: يبقى السلوك المعتاد
    }
  }

  @Override
  public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
    if (isInPictureInPictureMode) {
      if (pipRx == null) {
        pipRx = new BroadcastReceiver() {
          @Override
          public void onReceive(Context ctx, Intent intent) {
            String d = intent.getStringExtra("d");
            WebView w = getBridge().getWebView();
            if (d != null && w != null) w.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-pip-act',{detail:'" + ("next".equals(d) ? "next" : "prev") + "'}))", null);
          }
        };
        ContextCompat.registerReceiver(this, pipRx, new IntentFilter(PIP_ACT), ContextCompat.RECEIVER_NOT_EXPORTED);
      }
    } else if (pipRx != null) {
      try { unregisterReceiver(pipRx); } catch (Exception ignored) { /* غير مسجَّل */ }
      pipRx = null;
    }
    WebView wv = getBridge().getWebView();
    if (wv != null) wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-pip',{detail:" + isInPictureInPictureMode + "}))", null);
  }

  // إغلاق النافذة العائمة بزر ✕ يوقف التطبيق (onStop) والنافذة ما زالت في نمط الصورة داخل الصورة؛ نوقف الفيديو نهائياً حتى لا يعود عند فتح التطبيق
  private void pipClosed() {
    wantPip = false;
    WebView wv = getBridge().getWebView();
    if (wv != null) wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('alaisai-pip-close'))", null);
  }

  @Override
  public void onStop() {
    boolean dismissed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isInPictureInPictureMode();
    if (dismissed) pipClosed();
    super.onStop();
  }

  @Override
  public void onDestroy() {
    if (pipRx != null) {
      try { unregisterReceiver(pipRx); } catch (Exception ignored) { /* غير مسجَّل */ }
      pipRx = null;
    }
    super.onDestroy();
  }
}
`;
}

// خدمة استقبال الإشعارات والتطبيق مفتوح (وعند التجديد التلقائي للرمز). في الخلفية يعرضها النظام نفسه
function fcmService(pkg) {
  return `package ${pkg};

import android.app.PendingIntent;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class AlaisaiFcmService extends FirebaseMessagingService {
  @Override
  public void onNewToken(String t) {
    getSharedPreferences("alaisai_push", MODE_PRIVATE).edit().putString("tok", t).apply();
  }

  @Override
  public void onMessageReceived(RemoteMessage m) {
    RemoteMessage.Notification n = m.getNotification();
    if (n == null) return;
    Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
    PendingIntent pi = PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    NotificationCompat.Builder b = new NotificationCompat.Builder(this, "alaisai_default")
      .setSmallIcon(getApplicationInfo().icon).setContentTitle(n.getTitle()).setContentText(n.getBody())
      .setAutoCancel(true).setContentIntent(pi).setPriority(NotificationCompat.PRIORITY_HIGH);
    try { NotificationManagerCompat.from(this).notify((int) (System.currentTimeMillis() % 100000000), b.build()); } catch (SecurityException ignored) { /* لا إذن إشعارات */ }
  }
}
`;
}

if (mode === 'www') {
  const www = path.join(nat, 'www'); fs.rmSync(www, { recursive: true, force: true }); fs.mkdirSync(www, { recursive: true });
  for (const f of ['index.html', '404.html', 'privacy.html', 'terms.html', 'delete-account.html', 'manifest.json', 'sw.js', 'favicon.ico', 'release-manifest.json', 'assets', 'src', 'claude', 'catalog', 'control', 'addons', 'promo', 'store']) { const s = path.join(root, f); if (fs.existsSync(s)) fs.cpSync(s, path.join(www, f), { recursive: true }); }
  if (!fs.existsSync(path.join(www, 'index.html'))) { console.error('✗ index.html مفقود'); process.exit(1); } console.log('✓ نُسخت ملفات الموقع إلى native/www (الإصدار ' + ver + ')');
} else if (mode === 'patch') {
  const mf = path.join(nat, 'android/app/src/main/AndroidManifest.xml'), gr = path.join(nat, 'android/app/build.gradle');
  if (!fs.existsSync(mf)) { console.error('✗ شغّل «npx cap add android» داخل native أولاً'); process.exit(1); }
  // Firebase اختياري: يُفعَّل فقط إن وُجد native/google-services.json (يكتبه سير العمل من السر FIREBASE_GOOGLE_SERVICES_B64)؛ دونه يُبنى التطبيق كما كان
  const gsj = path.join(nat, 'google-services.json'), push = fs.existsSync(gsj);
  if (push) {
    fs.copyFileSync(gsj, path.join(nat, 'android/app/google-services.json'));
    const rg = path.join(nat, 'android/build.gradle'); let r = fs.readFileSync(rg, 'utf8');
    if (!r.includes('com.google.gms:google-services')) { r = r.replace(/(classpath\s+['"]com\.android\.tools\.build:gradle[^\n]*\n)/, "$1        classpath 'com.google.gms:google-services:4.4.2'\n"); fs.writeFileSync(rg, r); }
    let a = fs.readFileSync(gr, 'utf8');
    if (!a.includes('firebase-messaging')) a = a.replace(/dependencies\s*\{/, "dependencies {\n    implementation 'com.google.firebase:firebase-messaging:24.1.2'");
    if (!a.includes('com.google.gms.google-services')) a += "\napply plugin: 'com.google.gms.google-services'\n";
    fs.writeFileSync(gr, a);
  }
  let x = fs.readFileSync(mf, 'utf8'), add = '';
  for (const p of PERMS) if (!x.includes('android.permission.' + p + '"')) add += `    <uses-permission android:name="android.permission.${p}" />\n`;
  for (const p of LEGACY) if (!x.includes('android.permission.' + p + '"')) add += `    <uses-permission android:name="android.permission.${p}" android:maxSdkVersion="28" />\n`;
  for (const f of ['camera', 'microphone']) if (!x.includes('android.hardware.' + f)) add += `    <uses-feature android:name="android.hardware.${f}" android:required="false" />\n`;
  if (add) x = x.replace(/<application/, add + '    <application');
  if (push && !x.includes('AlaisaiFcmService')) x = x.replace(/<\/application>/, '        <service android:name=".AlaisaiFcmService" android:exported="false"><intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT" /></intent-filter></service>\n        <meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="alaisai_default" />\n    </application>');
  // نافذة الفيديو العائمة (صورة داخل صورة): يُسمح بها في النشاط الرئيسي مع إبقاء تغيّرات الحجم تُعالَج دون إعادة إنشائه
  x = x.replace(/<activity\b[^>]*>/, (tag) => {
    if (!tag.includes('supportsPictureInPicture')) tag = tag.replace(/<activity\b/, '<activity android:supportsPictureInPicture="true"');
    return tag.replace(/android:configChanges="([^"]*)"/, (m, v) => { const l = v.split('|'); for (const t of ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation']) if (!l.includes(t)) l.push(t); return 'android:configChanges="' + l.join('|') + '"'; });
  });
  fs.writeFileSync(mf, x);
  const cfg = JSON.parse(fs.readFileSync(path.join(nat, 'capacitor.config.json'), 'utf8')), pkg = String(cfg.appId || ''), jd = path.join(nat, 'android/app/src/main/java', ...pkg.split('.'));
  if (/^[a-z][\w]*(\.[a-z][\w]*)+$/.test(pkg) && fs.existsSync(jd)) { fs.writeFileSync(path.join(jd, 'MainActivity.java'), mainActivity(pkg, push)); if (push) fs.writeFileSync(path.join(jd, 'AlaisaiFcmService.java'), fcmService(pkg)); console.log('✓ MainActivity: دعم النافذة العائمة للفيديو'); }
  let g = fs.readFileSync(gr, 'utf8'); const vc = process.env.BUILD_NUMBER || String(Math.floor(Date.now() / 60000));
  g = g.replace(/versionCode \d+/, 'versionCode ' + vc).replace(/versionName "[^"]*"/, 'versionName "' + ver + '"'); fs.writeFileSync(gr, g);
  console.log(push ? '✓ إشعارات Firebase مفعّلة' : '• Firebase غير مفعّل (لا google-services.json)');
  console.log('✓ أُضيفت الأذونات (' + (add.match(/uses-permission/g) || []).length + ' جديد) وضُبط الإصدار ' + ver + ' (' + vc + ')');
} else { console.error('استعمل: www أو patch'); process.exit(1); }
