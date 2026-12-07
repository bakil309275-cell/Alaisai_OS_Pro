#!/usr/bin/env node
// يولّد مجلدات بوابات جاهزة للنشر المجاني على Vercel وNetlify وDeno Deploy؛ كلٌّ منها يمرّر /v1/* إلى واجهة العيسائي برو من الخادم لا من هاتف المستخدم،
// فإن حُجب workers.dev في شبكة المستخدم يصل عبر نطاق آخر غير محجوب. الاستعمال: node tools/relays/make.mjs [مجلد_الإخراج]
// بعد النشر: أدوات المالك ← التحكم ← «🛟 روابط بديلة» وأضف رابط البوابة (https فقط).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const rawOut = process.argv[2];
if (rawOut?.includes('\0')) {
  console.error('✗ مسار الإخراج يحتوي على محارف غير صالحة');
  process.exit(1);
}

const out = rawOut ? path.resolve(root, rawOut) : path.join(root, 'relay-out');
if (!out.startsWith(root + path.sep)) {
  console.error('✗ مجلد الإخراج يجب أن يكون داخل جذر المشروع:', root);
  process.exit(1);
}
if (fs.existsSync(out) && !fs.realpathSync(out).startsWith(fs.realpathSync(root) + path.sep)) {
  console.error('✗ مجلد الإخراج يشير إلى مسار خارج جذر المشروع:', out);
  process.exit(1);
}

const ch = JSON.parse(fs.readFileSync(path.join(root, 'control/channel.json'), 'utf8'));
let api = String(ch?.api ?? '');
while (api.endsWith('/')) api = api.slice(0, -1);

const isHostChar = (c) =>
  (c >= 'a' && c <= 'z') ||
  (c >= 'A' && c <= 'Z') ||
  (c >= '0' && c <= '9') ||
  c === '_' ||
  c === '.' ||
  c === '-';
const isDigitChar = (c) => c >= '0' && c <= '9';
const everyChar = (s, fn) => {
  for (const c of s) if (!fn(c)) return false;
  return s.length > 0;
};

function isValidApiUrl(value) {
  if (!value.startsWith('https://')) return false;
  const authority = value.slice('https://'.length);
  const colonIdx = authority.indexOf(':');
  const host = colonIdx === -1 ? authority : authority.slice(0, colonIdx);
  const port = colonIdx === -1 ? '' : authority.slice(colonIdx + 1);
  if (!everyChar(host, isHostChar)) return false;
  if (colonIdx !== -1 && !everyChar(port, isDigitChar)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

if (!isValidApiUrl(api)) {
  console.error('✗ control/channel.json لا يحوي api صالحاً (https://…)');
  process.exit(1);
}

const w = (f, s) => {
  const p = path.resolve(out, f);
  const dir = path.dirname(p);
  if (!p.startsWith(out + path.sep) || !dir.startsWith(root + path.sep)) {
    throw new Error('مسار ملف غير صالح: ' + f);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, s);
};

w('vercel/vercel.json', JSON.stringify({ rewrites: [{ source: '/v1/:path*', destination: api + '/v1/:path*' }] }, null, 2) + '\n');
w('vercel/index.html', '<!doctype html><meta charset="utf-8"><title>relay</title>ok\n');
w('netlify/netlify.toml', `[[redirects]]\n  from = "/v1/*"\n  to = "${api}/v1/:splat"\n  status = 200\n  force = true\n`);
w('netlify/index.html', '<!doctype html><meta charset="utf-8"><title>relay</title>ok\n');
w('deno/main.ts', `// Deno Deploy: تمرير /v1/* إلى الواجهة الأصلية مع الجسم والترويسات
const UP = "${api}";
Deno.serve(async (req: Request) => {
  const u = new URL(req.url);
  if (!u.pathname.startsWith("/v1/")) return new Response("ok");
  const r = new Request(UP + u.pathname + u.search, req);
  r.headers.delete("host");
  return await fetch(r);
});
`);
w('README.md', `# بوابات الاتصال دون VPN\n\nكل مجلد يُنشر مجاناً على منصته (ارفعه كمستودع أو اسحبه في لوحة المنصة):\n- vercel/  ← vercel.com (Import Project)\n- netlify/ ← app.netlify.com (Add new site ← Deploy manually)\n- deno/    ← dash.deno.com (New Playground، الصق main.ts)\n\nالواجهة الأصلية: ${api}\n\nبعد النشر اختبر في المتصفح: <رابط-البوابة>/v1/health ← يجب أن يعيد JSON فيه ok.\nتنبيه: حدود المعدّل المبنية على عنوان IP تُحسب على عنوان البوابة (مشترك بين مستخدميها)، فالبوابة مناسبة لعدد محدود من المستخدمين وتُستعمل احتياطاً لا بديلاً.\nثم أضف الرابط (https فقط، حتى 5) من «أدوات المالك ← التحكم ← 🛟 روابط بديلة»، ويصل لكل المستخدمين عبر القناة.\n\n\n## تنبيه: الحدّ المعدّل\nالخادم يحسب الحدّ من عنوان IP الواصل إليه مباشرة (cf-connecting-ip). عبر مرحّل يرى الخادم عنوان المرحّل لا عنوان المستخدم، فيتشارك مستخدمو المرحّل الواحد الحدّ نفسه. لذلك المرحّلات احتياط عند الحجب وليست المسار الأساسي، والأفضل نطاق خاص على Cloudflare (يحفظ عنوان العميل).`);
console.log('✓ كُتبت البوابات في', out);
