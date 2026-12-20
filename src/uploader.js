/* نافذة الإضافة الموحدة: اسحب ملفات أو مجلداً، أو اختر من الجهاز، أو أنشئ ملفاً/مجلداً جديداً.
 * Uploader.choose() تعيد وعداً بـ { files: [{ path, file }], strip } أو { create: 'file' | 'dir' } أو null عند الإلغاء. */
(function () {
  const E = UI.esc;
  const SKIP = /(^|\/)(\.git|node_modules|__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i;
  const size = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');

  /** قراءة عناصر السحب والإفلات (ملفات ومجلدات متداخلة) */
  async function readDropped(items) {
    const out = [];
    const walk = async (entry, base) => {
      if (entry.isFile) { out.push({ path: base + entry.name, file: await new Promise((ok, no) => entry.file(ok, no)) }); return; }
      if (!entry.isDirectory) return;
      const rd = entry.createReader();
      for (;;) {
        const batch = await new Promise((ok, no) => rd.readEntries(ok, no));
        if (!batch.length) break;
        for (const e of batch) await walk(e, base + entry.name + '/');
      }
    };
    const roots = [...items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    for (const r of roots) await walk(r, '');
    return out;
  }

  /** قراءة مجلد عبر File System Access (سطح المكتب/بعض الأجهزة): يتيح اختيار المجلد نفسه بدل التنقل داخله */
  async function readHandle(dir, base, out, cnt) {
    for await (const [name, h] of dir.entries()) {
      const path = base + name; if (SKIP.test(path + (h.kind === 'directory' ? '/' : ''))) continue;
      if (h.kind === 'directory') await readHandle(h, path + '/', out, cnt);
      else { out.push({ path, file: await h.getFile() }); if (cnt) cnt(out.length); }
    }
  }

  const Uploader = {
    choose(o = {}) {
      return new Promise((resolve) => {
        const root = document.getElementById('dialog-root'), ov = document.createElement('div'); ov.className = 'dialog-overlay';
        let list = []; // [{ path, file }]
        ov.innerHTML = `<div class="dialog up-dlg" role="dialog" aria-modal="true" aria-label="${E(o.title || 'إضافة ملفات')}"><h3>${E(o.title || '➕ إضافة ملفات أو مجلد')}</h3>
          <button type="button" class="up-drop" data-u="pick">📁 اسحب ملفات أو مجلداً هنا<br><small>أو اضغط للاختيار من جهازك</small></button>
          <div class="up-btns"><button type="button" class="btn btn-primary" data-u="files">📄 ملفات</button><button type="button" class="btn btn-primary" data-u="dir">📁 مجلد</button><button type="button" class="btn btn-primary" data-u="zip">📦 ملف ZIP</button></div>
          <p class="muted sm up-hint">📱 على الهاتف: الأسهل والأضمن أن تختار <b>ملف ZIP</b> للمجلد، فيُفكّ على جهازك ويُرفع محتواه بمساراته الصحيحة. (متصفحات الهاتف لا تتيح اختيار مجلد كامل.)</p>
          <label class="up-strip"><input type="checkbox" id="up-strip" checked> تجاهل اسم المجلد الرئيسي (ارفع محتواه مباشرة)</label>
          <ul class="up-list" aria-live="polite"></ul><p class="up-sum muted" hidden></p>
          <details class="up-new"><summary>أو أنشئ جديداً</summary><div class="up-btns"><button type="button" class="btn" data-u="newfile">➕ ملف جديد</button><button type="button" class="btn" data-u="newdir">📁 مجلد جديد</button></div></details>
          <div class="dialog-actions"><button type="button" class="btn btn-success" data-u="go" disabled>⬆️ رفع</button><span class="grow"></span><button type="button" class="btn" data-u="x">إلغاء</button></div>
          <input type="file" id="up-f" multiple hidden><input type="file" id="up-d" webkitdirectory directory hidden><input type="file" id="up-z" accept=".zip,application/zip,application/x-zip-compressed" hidden></div>`;
        root.appendChild(ov);
        const ul = ov.querySelector('.up-list'), sum = ov.querySelector('.up-sum'), go = ov.querySelector('[data-u=go]'), strip = ov.querySelector('#up-strip');
        const done = (v) => { ov.remove(); resolve(v); };
        const draw = () => {
          const skipped = list.filter((x) => SKIP.test(x.path)).length, vis = list.filter((x) => !SKIP.test(x.path));
          ul.innerHTML = vis.slice(0, 40).map((x, i) => `<li><span dir="ltr" class="up-name">${E(x.path)}</span><span class="badge">${size(x.file.size)}</span><button type="button" class="btn btn-sm" data-u="rm" data-i="${i}" aria-label="إزالة ${E(x.path)}">✕</button></li>`).join('') +
            (vis.length > 40 ? `<li class="muted">و${vis.length - 40} ملفاً آخر…</li>` : '');
          sum.hidden = !list.length; sum.textContent = vis.length + ' ملف، ' + size(vis.reduce((t, x) => t + x.file.size, 0)) + (skipped ? ` (تُجوهل ${skipped} من مخلّفات النظام)` : '');
          go.disabled = !vis.length; go.textContent = vis.length ? '⬆️ رفع ' + vis.length + ' ملف' : '⬆️ رفع';
        };
        const add = (arr) => { const seen = new Set(list.map((x) => x.path)); arr.forEach((x) => { if (!seen.has(x.path)) { seen.add(x.path); list.push(x); } }); draw(); };
        const fromInput = (inp) => [...inp.files].map((f) => ({ path: (f.webkitRelativePath || f.name).replace(/\\/g, '/').replace(/^\/+/, ''), file: f }));
        ov.querySelector('#up-f').addEventListener('change', (e) => { add(fromInput(e.target)); e.target.value = ''; });
        ov.querySelector('#up-d').addEventListener('change', (e) => { const a = fromInput(e.target); e.target.value = ''; if (!a.length) return UI.toast('لم يُحدَّد شيء: متصفحك لا يتيح اختيار مجلد كامل. اختر «ملف ZIP» للمجلد أو حدّد ملفات متعددة.', 'warn', 6000); add(a); });
        ov.querySelector('#up-z').addEventListener('change', async (e) => {
          const f = e.target.files[0]; e.target.value = ''; if (!f) return;
          try { if (!window.Unzip) await UI.loadScript('src/unzip.js'); sum.hidden = false; sum.textContent = '⏳ جارٍ فكّ الملف على جهازك…'; add(await Unzip.read(f, (d, n) => { sum.textContent = '⏳ فكّ ' + d + '/' + n; })); UI.toast('✅ فُكّ الملف: ' + list.length + ' ملف جاهز للرفع', 'success'); }
          catch (err) { draw(); UI.toast('❌ ' + ((err && err.message) || 'تعذّر فك الملف'), 'error', 6000); }
        });
        /** تطبيق أندرويد: نافذة اختيار المجلد الأصلية في النظام («استخدام هذا المجلد») ثم قراءة الملفات على دفعات */
        const nativeDir = () => {
          const CH = 1048576, onEv = async (ev) => {
            window.removeEventListener('alaisai-folder', onEv);
            let o; try { o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(ev.detail), (c) => c.charCodeAt(0)))); } catch (_) { return UI.toast('تعذّرت قراءة المجلد', 'error'); }
            if (o.cancel) return; if (o.error) return UI.toast(o.error === 'unsupported' ? 'جهازك لا يتيح اختيار المجلد: اختر ملف ZIP' : 'تعذّرت قراءة المجلد', 'error', 6000);
            const fl = (o.files || []).filter((f) => !SKIP.test(o.name + '/' + f.path)), total = fl.reduce((t, f) => t + f.size, 0);
            if (!fl.length) return UI.toast('المجلد فارغ', 'warn');
            if (total > 150 * 1048576 && !(await UI.confirm('حجم المجلد ' + size(total) + ' كبير وقد يستهلك ذاكرة الهاتف. المتابعة؟', { okText: 'متابعة' }))) return;
            const out = []; let got = 0; sum.hidden = false;
            try {
              for (const f of fl) {
                const parts = []; for (let off = 0; off < f.size; off += CH) { const b = AlaisaiFolder.chunk(f.uri, off, Math.min(CH, f.size - off)); if (!b) throw new Error('تعذّرت قراءة ' + f.path); parts.push(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); got += parts[parts.length - 1].length; }
                out.push({ path: o.name + '/' + f.path, file: new File(parts, f.path.split('/').pop()) }); sum.textContent = '⏳ قراءة ' + out.length + '/' + fl.length + ' (' + size(got) + ' من ' + size(total) + ')'; await new Promise((r) => setTimeout(r, 0));
              }
              add(out); UI.toast('✅ قُرئ المجلد «' + o.name + '»: ' + out.length + ' ملف', 'success');
            } catch (e) { draw(); UI.toast('❌ ' + (e.message || 'تعذّرت القراءة'), 'error', 6000); }
          };
          window.addEventListener('alaisai-folder', onEv); AlaisaiFolder.pick();
        };
        const drop = ov.querySelector('.up-drop');
        drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', async (e) => {
          e.preventDefault(); drop.classList.remove('over');
          try { add(e.dataTransfer.items && e.dataTransfer.items.length ? await readDropped(e.dataTransfer.items) : [...e.dataTransfer.files].map((f) => ({ path: f.name, file: f }))); }
          catch (_) { UI.toast('تعذّرت قراءة المجلد المُسقَط. استخدم زر «مجلد».', 'warn'); }
        });
        ov.addEventListener('click', (e) => {
          if (e.target === ov) return done(null);
          const b = e.target.closest('[data-u]'); if (!b) return; const u = b.dataset.u;
          if (u === 'x') done(null);
          else if (u === 'pick' || u === 'files') ov.querySelector('#up-f').click();
          else if (u === 'dir' && window.AlaisaiFolder) nativeDir();
          else if (u === 'dir') {
            if (window.showDirectoryPicker && !(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform())) {
              window.showDirectoryPicker({ mode: 'read' }).then(async (h) => { const a = []; sum.hidden = false; await readHandle(h, h.name + '/', a, (n) => { sum.textContent = '⏳ قراءة ' + n + ' ملف…'; }); if (!a.length) UI.toast('المجلد فارغ', 'warn'); add(a); })
                .catch((err) => { if (err && err.name === 'AbortError') return; ov.querySelector('#up-d').click(); });
            } else ov.querySelector('#up-d').click();
          }
          else if (u === 'zip') ov.querySelector('#up-z').click();
          else if (u === 'rm') { const vis = list.filter((x) => !SKIP.test(x.path)); list = list.filter((x) => x !== vis[+b.dataset.i]); draw(); }
          else if (u === 'newfile') done({ create: 'file' });
          else if (u === 'newdir') done({ create: 'dir' });
          else if (u === 'go') {
            let vis = list.filter((x) => !SKIP.test(x.path));
            // ملفات المجلد الواحد تبدأ كلها باسمه: نُسقطه إن طُلب ذلك
            const first = vis.map((x) => x.path.split('/')[0]);
            if (strip.checked && vis.every((x) => x.path.includes('/')) && new Set(first).size === 1) vis = vis.map((x) => ({ path: x.path.slice(x.path.indexOf('/') + 1), file: x.file }));
            done({ files: vis });
          }
        });
        ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
        draw(); drop.focus();
      });
    },
  };
  window.Uploader = Uploader;
})();
