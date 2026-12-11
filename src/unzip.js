/* فكّ ملف ZIP محلياً في المتصفح (دون رفعه لأي خادم): Unzip.read(file) ← [{ path, file }]
 * يدعم الطريقتين الشائعتين (مخزَّن 0 / DEFLATE 8) وأسماء UTF-8، ويحمي من ضغط القنبلة (حد للعدد والحجم الكلي) ومن مسارات الخروج (../). */
(function () {
  'use strict';
  const MAX_FILES = 6000, MAX_TOTAL = 400 * 1048576, MAX_ONE = 150 * 1048576;
  const u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true);
  // فك مقيَّد بالحجم المعلن فعلاً: رأس الأرشيف قد يكذب في usize (قنبلة ضغط)، فنعدّ البايتات الخارجة ونقطع عند تجاوز الحد
  const inflate = async (blob, limit) => {
    let n = 0; const cap = new TransformStream({ transform(ch, ctl) { n += ch.length; if (n > limit) ctl.error(new Error('محتوى الملف بعد الفك أكبر من حجمه المعلن في الأرشيف')); else ctl.enqueue(ch); } });
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(cap)).blob();
  };
  const Unzip = {
    ok() { return typeof DecompressionStream !== 'undefined'; },
    async read(file, onp) {
      const tail = Math.min(file.size, 65557 + 22), buf = await file.slice(file.size - tail).arrayBuffer(), dv = new DataView(buf); let eocd = -1;
      for (let i = buf.byteLength - 22; i >= 0; i--) if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
      if (eocd < 0) throw new Error('هذا ليس ملف ZIP صالحاً');
      const n = u16(dv, eocd + 10), cdSize = u32(dv, eocd + 12), cdOff = u32(dv, eocd + 16);
      if (n === 0xffff || cdOff === 0xffffffff) throw new Error('ملفات ZIP64 الضخمة غير مدعومة؛ اضغط المجلد بأداة عادية');
      if (n > MAX_FILES) throw new Error('عدد الملفات كبير جداً (الحد ' + MAX_FILES + ')');
      const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), td = new TextDecoder('utf-8'), items = []; let p = 0, total = 0;
      for (let i = 0; i < n; i++) {
        if (p + 46 > cd.byteLength || u32(cd, p) !== 0x02014b50) throw new Error('فهرس ZIP تالف');
        const flag = u16(cd, p + 8), method = u16(cd, p + 10), csize = u32(cd, p + 20), usize = u32(cd, p + 24), nl = u16(cd, p + 28), el = u16(cd, p + 30), cl = u16(cd, p + 32), lo = u32(cd, p + 42);
        const name = td.decode(new Uint8Array(cd.buffer, p + 46, nl)).replace(/\\/g, '/'); p += 46 + nl + el + cl; void flag;
        if (!name || name.endsWith('/')) continue;                                   // مجلد
        if (name.startsWith('/') || name.split('/').some((s) => s === '..')) throw new Error('مسار غير آمن داخل الملف: ' + name);
        if (usize > MAX_ONE) throw new Error('ملف أكبر من الحد (' + Math.round(MAX_ONE / 1048576) + ' م.ب): ' + name);
        total += usize; if (total > MAX_TOTAL) throw new Error('حجم المحتوى بعد الفك كبير جداً (الحد ' + Math.round(MAX_TOTAL / 1048576) + ' م.ب)');
        items.push({ name, method, csize, usize, lo });
      }
      const out = []; let k = 0;
      for (const it of items) {
        const lh = new DataView(await file.slice(it.lo, it.lo + 30).arrayBuffer()); if (u32(lh, 0) !== 0x04034b50) throw new Error('رأس ملف تالف: ' + it.name);
        const start = it.lo + 30 + u16(lh, 26) + u16(lh, 28), raw = file.slice(start, start + it.csize); let blob;
        if (it.method === 0) blob = raw; else if (it.method === 8) { if (!Unzip.ok()) throw new Error('متصفحك لا يدعم فك الضغط؛ حدّثه أو ارفع المجلد مباشرة'); blob = await inflate(raw, Math.min(MAX_ONE, it.usize + 1024)); } else throw new Error('طريقة ضغط غير مدعومة في: ' + it.name);
        out.push({ path: it.name, file: new File([blob], it.name.split('/').pop(), { type: '' }) }); if (onp) onp(++k, items.length);
      }
      return out;
    },
  };
  window.Unzip = Unzip;
})();
