#!/usr/bin/env node
// يولّد مجلدات بوابات جاهزة للنشر المجاني على Vercel وNetlify وDeno Deploy؛ كلٌّ منها يمرّر /v1/* إلى واجهة العيسائي برو من الخادم لا من هاتف المستخدم،
// فإن حُجب workers.dev في شبكة المستخدم يصل عبر نطاق آخر غير محجوب. الاستعمال: node tools/relays/make.mjs [مجلد_الإخراج]
// بعد النشر: أدوات المالك ← التحكم ← «🛟 روابط بديلة» وأضف رابط البوابة (https فقط).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const root = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const rawOut = path.resolve(root, process.argv[2] || 'relay-out');

let probe = rawOut;
while (!fs.existsSync(probe)) {
  const parent = path.dirname(probe);
  if (parent === probe) break;
  probe = parent;
}

const realProbe = fs.realpathSync(probe);
if (realProbe !== root && !realProbe.startsWith(root + path.sep)) {
  console.error('✗ مسار الإخراج غير مسموح: يجب أن يكون مجلداً فرعياً داخل مجلد المشروع');
  process.exit(1);
}

const relFromProbe = path.relative(probe, rawOut);
const safeOut = relFromProbe ? path.resolve(realProbe, relFromProbe) : realProbe;
if (safeOut === root || !safeOut.startsWith(root + path.sep)) {
  console.error('✗ مسار الإخراج غير مسموح: يجب أن يكون مجلداً فرعياً داخل مجلد المشروع');
  process.exit(1);
}

const ch = JSON.parse(fs.readFileSync(path.join(root, 'control/channel.json'), 'utf8'));
const api = String(ch.api || '').replace(/\/+$/, '');
if (!/^https:\/\/[\w.-]+(:\d+)?$/.test(api)) {
  console.error('✗ control/channel.json لا يحوي api صالحاً (https://…)');
  process.exit(1);
}

const w = (f, s) => {
  const target = path.resolve(safeOut, f);
  if (!target.startsWith(safeOut + path.sep)) {
    throw new Error('Invalid relay output path');
  }
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const realDir = fs.realpathSync(dir);
  if (realDir !== safeOut && !realDir.startsWith(safeOut + path.sep)) {
    throw new Error('Invalid resolved relay output directory');
  }
  fs.writeFileSync(target, s);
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
console.log('✓ كُتبت البوابات في', safeOut);
