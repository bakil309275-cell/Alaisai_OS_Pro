// فاحص حقن HTML: يمنع إدخال نص قد يكتبه مستخدم داخل innerHTML دون تهريب (E() أو UI.esc()).
// تقريبي بقصد: يفحص عبارات innerHTML/insertAdjacentHTML ويُبلغ عن ${…} يحوي خاصية نصية حرة غير مهرَّبة.
import { readdirSync, readFileSync } from 'node:fs';
const FREE = /\.(name|title|text|body|note|msg|message|descr|desc|bio|url|email|phone|ident|comment|caption|label|path|owner|repo|branch|token|from|file|reason|handle|error|errNote|err)\b/;
const SAFE = /\bE\(|\besc\(|\bUI\.esc\(|\.length\b|\bNumber\(|parseInt|\+\w|Math\.|\bsize\(/;
let bad = 0;
for (const f of readdirSync('src').filter((x) => x.endsWith('.js'))) {
  const s = readFileSync('src/' + f, 'utf8');
  for (const m of s.matchAll(/(innerHTML\s*\+?=|insertAdjacentHTML\([^,]+,)/g)) {
    let seg = s.slice(m.index + m[0].length, m.index + m[0].length + 3000); const e = seg.search(/;\s*\n/); if (e > 0) seg = seg.slice(0, e);
    for (const x of seg.matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      let ex = x[1]; if (/^\s*(E|esc|UI\.esc)\(/.test(ex)) continue; const q = ex.indexOf(' ? '); if (q > 0) ex = ex.slice(q + 3).replace(/'[^']*'|"[^"]*"|`[^`$]*`/g, ''); // شرط التفرع لا يُطبع، الفروع فقط
      if (FREE.test(ex) && !SAFE.test(ex)) { bad++; console.log(`✗ src/${f}:${s.slice(0, m.index).split('\n').length}  \${${ex.slice(0, 80)}}`); }
    }
  }
}
console.log(bad ? `\n${bad} موضع قد يحتاج تهريباً` : '✓ لا نص حرّ غير مهرَّب داخل innerHTML');
process.exit(bad ? 1 : 0);
