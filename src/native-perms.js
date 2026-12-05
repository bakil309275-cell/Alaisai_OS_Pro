/* أذونات تطبيق أندرويد المغلَّف: تُعلَن كلها في AndroidManifest عند البناء، وتُطلب هنا مرة واحدة عند أول تشغيل بشرح واضح
 * (الإشعارات للتنبيهات، الميكروفون للرسائل الصوتية، الكاميرا اختيارية وتُطلب عند أول استعمال). لا أثر في المتصفح العادي. */
(function () {
  const C = window.Capacitor, native = !!((C && C.isNativePlatform && C.isNativePlatform()) || window.NATIVE_FORCE);
  const LN = () => (C && C.Plugins && C.Plugins.LocalNotifications) || null;
  const flag = (v) => { try { if (v === undefined) return localStorage.getItem('alaisai_perm'); localStorage.setItem('alaisai_perm', v); } catch (_) { /* لا شيء */ } return null; };
  const Perms = {
    native, ln: LN,
    async notif() { const p = LN(); if (!p) return false; try { let r = await p.checkPermissions(); if (r.display !== 'granted') r = await p.requestPermissions(); return r.display === 'granted'; } catch (_) { return false; } },
    async media(kind) { try { const s = await navigator.mediaDevices.getUserMedia(kind === 'cam' ? { video: true } : { audio: true }); s.getTracks().forEach((t) => t.stop()); return true; } catch (_) { return false; } },
    async ask() {
      const n = await this.notif(), m = await this.media('mic'); flag('done');
      UI.toast((n ? '🔔 الإشعارات ✓ ' : '🔔 الإشعارات ✗ ') + (m ? ' 🎙 الميكروفون ✓' : ' 🎙 الميكروفون ✗') + (n && m ? '' : ' — يمكنك تفعيلها من إعدادات التطبيق في أندرويد'), n && m ? 'success' : 'warn', 6000);
    },
    /** مشاركة ملفات حقيقية عبر لوحة أندرويد (تظهر كل التطبيقات ومدير الملفات): WebView لا يدعم Web Share للملفات فنكتبها في الذاكرة المؤقتة ونمرّرها لإضافة Share */
    async shareFiles(files, text, title) {
      const P = C && C.Plugins, FS = P && P.Filesystem, SH = P && P.Share; if (!FS || !SH) throw new Error('no-native-share');
      const b64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('read')); r.readAsDataURL(b); });
      const uris = []; for (const f of files) { const r = await FS.writeFile({ path: 'share/' + f.name, data: await b64(f), directory: 'CACHE', recursive: true }); uris.push(r.uri); }
      await SH.share({ title: title || 'العيسائي برو', text: text || undefined, files: uris, dialogTitle: 'مشاركة عبر' });
    },
    async first() {
      if (!native || flag()) return;
      const ok = await UI.confirm('لتعمل كل مزايا التطبيق يحتاج إذنك لـ: 🔔 الإشعارات (تنبيهات الإعلانات والرسائل) و🎙 الميكروفون (الرسائل الصوتية). الكاميرا تُطلب عند مسح رمز QR فقط. هل تمنحها الآن؟', { title: 'أذونات التطبيق', okText: 'منح الأذونات', cancelText: 'لاحقاً' });
      if (ok) await this.ask(); else flag('later');
    },
  };
  window.Perms = Perms;
  if (native) setTimeout(() => Perms.first().catch(() => {}), 2500);
})();
