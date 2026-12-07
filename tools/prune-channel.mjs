// تنظيف قناة المالك: يؤرشف القديم (يبقى العنوان) ويحذف المنتهي. يطابق Control.prune في التطبيق.
// الاستخدام: node tools/prune-channel.mjs [control/channel.json]
import fs from 'node:fs';
import path from 'node:path';
// المسار يجب أن يكون ملف .json داخل مجلد العمل (يمنع اجتياز المسارات عبر وسيط الأمر)
const root = fs.realpathSync(process.cwd()), requested = path.resolve(root, process.argv[2] || 'control/channel.json'), DAY = 864e5, now = Date.now();
const isProjectJson = (p) => {
  const rel = path.relative(root, p);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep) && p.endsWith('.json');
};
const invalid = () => { console.error('مسار غير مسموح: يجب أن يكون ملف .json داخل مجلد المشروع'); process.exit(1); };
if (!isProjectJson(requested)) invalid();
const file = fs.realpathSync(requested);
if (!isProjectJson(file) || !fs.statSync(file).isFile()) invalid();
const ch = JSON.parse(fs.readFileSync(file, 'utf8')); // NOSONAR المسار مقيَّد بملف .json داخل مجلد المشروع بعد realpath
if (ch.format !== 'alaisai-channel' || !Array.isArray(ch.items)) { console.error('ملف قناة غير صالح'); process.exit(1); }
const r = ch.retain || {}, ad = +r.archiveDays || 60, dd = +r.deleteDays || 240; let del = 0, arch = 0;
ch.items = ch.items.filter((i) => { const gone = (i.expires && i.expires < now) || now - (i.created || 0) > dd * DAY; if (gone) del++; return !gone; });
ch.items.forEach((i) => { if (!i.arch && now - (i.created || 0) > ad * DAY) { i.arch = true; delete i.body; arch++; } });
if (del || arch) { ch.seq = (ch.seq || 0) + 1; ch.updated = now; fs.writeFileSync(file, JSON.stringify(ch, null, 1) + '\n'); } // NOSONAR المسار مقيَّد بملف .json داخل مجلد المشروع بعد realpath
console.log(`archived=${arch} deleted=${del} changed=${del || arch ? 'yes' : 'no'}`);
