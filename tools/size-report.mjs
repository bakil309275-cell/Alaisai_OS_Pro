// تقرير حجم الحزمة: node tools/size-report.mjs [--budget]  (يفشل مع --budget إن تجاوز تحميل البدء الميزانية)
import fs from 'node:fs'; import zlib from 'node:zlib';
const html = fs.readFileSync('index.html', 'utf8');
const refs = [...html.matchAll(/(?:src|href)="((?:src|assets)\/[^"?#]+\.(?:js|css))/g)].map((m) => m[1]);
const BUDGET_KB = 330;   // مجموع gzip لملفات js/css المحمَّلة عند البدء (من index.html)
let raw = 0, gz = 0; const rows = [];
for (const f of [...new Set(refs)]) { if (!fs.existsSync(f)) continue; const b = fs.readFileSync(f), z = zlib.gzipSync(b, { level: 9 }).length; raw += b.length; gz += z; rows.push([f, b.length, z]); }
rows.sort((a, b) => b[2] - a[2]).forEach(([f, r, z]) => console.log(String((z / 1024).toFixed(1)).padStart(7) + ' KB gz  ' + String((r / 1024).toFixed(1)).padStart(7) + ' KB  ' + f));
const lazy = fs.readdirSync('src').filter((f) => f.endsWith('.js') && !refs.includes('src/' + f));
let lz = 0; for (const f of lazy) lz += zlib.gzipSync(fs.readFileSync('src/' + f), { level: 9 }).length;
console.log(`\nتحميل البدء: ${(gz / 1024).toFixed(0)} KB gzip (خام ${(raw / 1024).toFixed(0)} KB) من ${rows.length} ملفاً • محمَّل عند الطلب: ${lazy.length} ملفاً ${(lz / 1024).toFixed(0)} KB gzip • الميزانية ${BUDGET_KB} KB`);
if (process.argv.includes('--budget') && gz / 1024 > BUDGET_KB) { console.error('❌ تجاوز ميزانية الحجم'); process.exit(1); }
