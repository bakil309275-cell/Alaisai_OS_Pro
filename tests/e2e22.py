# مشغّل الفيديو الذكي: python3 tests/e2e22.py (الموقع على 8765)
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(500)
    page.evaluate("UI.loadScript('src/community.js').then(()=>UI.loadScript('src/vplayer.js'))"); page.wait_for_function("window.Vid && window.Community")
    # الصوت المستمر
    page.evaluate("document.body.insertAdjacentHTML('beforeend','<video class=comm-vid id=va muted></video><video class=comm-vid id=vb muted></video>');Vid.setSound(true)")
    check('تفعيل الصوت يفكّ الكتم عن كل المقاطع', page.evaluate("!document.getElementById('va').muted && !document.getElementById('vb').muted"))
    check('التفضيل محفوظ', json.loads(page.evaluate("localStorage.getItem('alaisai_vprefs')"))['sound']==True)
    page.evaluate("Vid.setSound(false)"); check('الكتم يكتم الجميع', page.evaluate("document.getElementById('va').muted && document.getElementById('vb').muted"))
    # سياسة الجودة
    page.evaluate("Vid.prefs.q='save'"); check('توفير البيانات: لا تشغيل ولا تحميل تلقائي', page.evaluate("Vid.tier().auto===0 && Vid.tier().pre===false"))
    page.evaluate("Vid.prefs.q='auto'"); check('تلقائي: يسمح بتشغيل ≤ 3 م.ب', page.evaluate("Vid.canAuto({dataset:{id:'z',mode:'d1',size:'2000000'}}) && !Vid.canAuto({dataset:{id:'z',mode:'d1',size:'9000000'}})"))
    # الكاش: حد أعلى، حد أدنى، تثبيت
    r=page.evaluate("""async()=>{await Vid.clear();Vid.prefs.max=50;const mk=(i)=>String(i).padStart(32,'0');
      for(let i=1;i<=60;i++){await Vid.put(mk(i),new Blob([new Uint8Array(1000)],{type:'video/mp4'}),{name:'v'+i}); await new Promise(r=>setTimeout(r,2));}
      const s=Vid.stats();const oldest=Vid.has(mk(1)), newest=Vid.has(mk(60));return {n:s.n,oldest,newest}}""")
    check('الحد الأعلى 50: الأقدم يُحذف والأحدث يبقى', r['n']==50 and not r['oldest'] and r['newest'], json.dumps(r))
    r=page.evaluate("""async()=>{const id=String(11).padStart(32,'0');const ok=await Vid.pin(id,true);for(let i=61;i<=75;i++){await Vid.put(String(i).padStart(32,'0'),new Blob([new Uint8Array(1000)],{type:'video/mp4'}));await new Promise(r=>setTimeout(r,2))}
      return {ok,kept:Vid.has(id),n:Vid.stats().n,pinned:Vid.stats().pinned}}""")
    check('المثبّت لا يُحذف ولا يُحسب', r['ok'] and r['kept'] and r['pinned']==1 and r['n']==51, json.dumps(r))
    check('الفيديو المحفوظ يُجلب كـ Blob', page.evaluate("Vid.get(String(75).padStart(32,'0')).then(b=>!!b&&b.size===1000)"))
    # التحميل المسبق: الأخف أولاً
    r=page.evaluate("""async()=>{await Vid.clear();Community.sheet=document.body;const order=[];Community.fetchFile=async(id,m)=>{order.push(id.slice(-2));return new Blob([new Uint8Array(500)],{type:'video/mp4'})};
      const sizes=[900000,100000,500000,300000];document.body.insertAdjacentHTML('beforeend',sizes.map((s,i)=>`<div class="comm-vp" data-id="${'0'.repeat(30)+'0'+i}" data-size="${s}" data-mode="d1" data-type="video/mp4"><small class="comm-vsz"></small></div>`).join(''));
      Vid.prefs.q='auto';Vid.prefs.batch=20;Vid.tier=()=>({auto:3e6,pre:true,batch:20,conc:1,cap:6e7,each:2.5e7});Vid.plan();for(let i=0;i<40&&Vid.queue.length+Vid.busy.size>0;i++)await new Promise(r=>setTimeout(r,50));await new Promise(r=>setTimeout(r,100));return order}""")
    check('ترتيب الدفعة من الأصغر: 1 ثم 3 ثم 2 ثم 0', r==['01','03','02','00'], json.dumps(r))
    check('الشارة تعرض جاهز', 'جاهز' in page.inner_text('.comm-vp .comm-vsz'))
    # النسخة دون اتصال
    r=page.evaluate("Vid.snap('t|all',[{id:1,text:'x'}]).then(()=>Vid.snapGet('t|all')).then(s=>s&&s.posts[0].text)"); check('حفظ واسترجاع نسخة القائمة', r=='x')
    # ملء الشاشة: نفس عنصر التشغيل، وسحب للتالي، واستعادة الأصل عند الخروج
    r=page.evaluate("""async()=>{document.querySelectorAll('.comm-vp,.vwrap').forEach(e=>e.remove());Community.sheet=document.body;Community.base=()=>'http://localhost:9';
      const ids=[1,2,3].map(i=>String(i).padStart(32,'0'));
      document.body.insertAdjacentHTML('beforeend',ids.map(id=>`<div class="comm-vp" data-id="${id}" data-size="1000" data-mode="r2" data-type="video/mp4" data-name="v${id.slice(-1)}.mp4"></div>`).join(''));
      const v=document.createElement('video');v.className='comm-vid';v.dataset.id=ids[0];v.src='http://localhost:9/a.mp4';const el=document.querySelector('.comm-vp');
      const w=Vid.wrap(v,el,true);el.replaceWith(w);
      const n0=document.querySelectorAll('video').length;
      Vid.fs={v,id:ids[0],src:v.src,meta:v._meta,t:0};
      await Vid.fsGo(v,1);const after=v.dataset.id,n1=document.querySelectorAll('video').length;
      Vid.fsChange();
      return {ctl:v.controls,hud:document.querySelectorAll('.vhud').length,btn:document.querySelectorAll('.vb').length,n0,n1,swapped:after===ids[1],restored:v.dataset.id===ids[0],src:v.src}}""")
    check('واجهة تحكم واحدة بلا أزرار مكرّرة', (not r['ctl']) and r['btn']==0 and r['hud']==1, json.dumps(r))
    check('السحب للتالي يبدّل المقطع على نفس العنصر (بلا تشغيل ثانٍ)', r['swapped'] and r['n0']==r['n1'], json.dumps(r))
    check('الخروج من ملء الشاشة يعيد المقطع الأصلي', r['restored'] and r['src'].endswith('/a.mp4'), json.dumps(r))
    # منع فيديوهات المنصات الأخرى (فحص محلي)
    r=page.evaluate("""async()=>{const mk=(n,txt)=>{const b=new Uint8Array(3000).fill(7);if(txt)b.set(new TextEncoder().encode(txt),500);return new File([b],n,{type:'video/mp4'})};
      return [await Community.brandLocal(mk('tiktok_123.mp4')),await Community.brandLocal(mk('a.mp4','com.zhiliaoapp.musically')),await Community.brandLocal(mk('clip.mp4')),await Community.brandLocal(mk('snaptik_x.mp4'))]}""")
    check('الفحص المحلي: اسم/بيانات منصة أخرى تُرفض والنظيف يمرّ', r==[True,True,False,True], json.dumps(r))
    # الإعدادات
    page.evaluate("Vid.settings()"); page.wait_for_selector('.vs-ov form'); page.select_option('#vs-q','high'); page.select_option('#vs-m','80'); page.click('.vs-ov button[type=submit]'); page.wait_for_timeout(300)
    check('حفظ الإعدادات', page.evaluate("Vid.prefs.q==='high' && Vid.prefs.max===80"))
    check('لا أخطاء جافاسكربت', not errs, str(errs)[:200])
    br.close()
print('fails=%d'%len(fails)); sys.exit(1 if fails else 0)
