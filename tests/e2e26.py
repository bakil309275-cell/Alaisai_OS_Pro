# واجهة تحكم الفيديو (شريط التقدم أسفل المقطع وفوقه الأزرار، وزر خروج علوي في ملء الشاشة): python3 tests/e2e26.py
import sys, os, json, pathlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]; OUT=pathlib.Path('/tmp/claude-0/shots'); OUT.mkdir(exist_ok=True,parents=True)
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block',has_touch=True,is_mobile=True); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(500)
    page.evaluate("UI.loadScript('src/community.js').then(()=>UI.loadScript('src/vplayer.js'))"); page.wait_for_function("window.Vid && window.Community")
    # مقطع حقيقي قصير يُسجَّل من canvas
    page.evaluate("""async()=>{const c=document.createElement('canvas');c.width=320;c.height=568;const x=c.getContext('2d');const s=c.captureStream(15);const rec=new MediaRecorder(s,{mimeType:'video/webm'});const ch=[];rec.ondataavailable=e=>ch.push(e.data);rec.start();
      for(let i=0;i<30;i++){x.fillStyle='hsl('+(i*12)+',70%,45%)';x.fillRect(0,0,320,568);x.fillStyle='#fff';x.font='40px sans-serif';x.fillText('Alaisai '+i,40,280);await new Promise(r=>setTimeout(r,100))}
      await new Promise(r=>{rec.onstop=r;rec.stop()});window.__blob=URL.createObjectURL(new Blob(ch,{type:'video/webm'}))}""")
    page.evaluate("""()=>{document.body.style.background='#222';const box=document.createElement('div');box.id='box';box.style.cssText='position:fixed;top:60px;left:0;right:0;padding:0 12px';document.body.append(box);
      const v=document.createElement('video');v.className='comm-vid';v.src=window.__blob;v.loop=true;v.playsInline=true;v.dataset.id='a'.repeat(32);const w=Vid.wrap(v,v,false);box.append(w);v.muted=true;v.play().catch(()=>{})}""")
    page.wait_for_timeout(1200)
    g=page.evaluate("""()=>{const w=document.querySelector('.vwrap'),r=w.getBoundingClientRect(),s=w.querySelector('.vhud-seek').getBoundingClientRect(),b=w.querySelector('.vhud-row').getBoundingClientRect(),v=w.querySelector('video');
      return {native:v.controls,wb:r.bottom,sb:s.bottom,sTop:s.top,rowBottom:b.bottom,gap:r.bottom-s.bottom,btns:w.querySelectorAll('.vhud-btn').length,exitShown:getComputedStyle(w.querySelector('.vhud-top')).display}}""")
    check('بلا أدوات أصلية مكرّرة وبأزرار الشريط', (not g['native']) and g['btns']>=3, json.dumps(g))
    check('شريط التقدم قرب الحافة السفلية (≤ 12 بكسل)', g['gap']<=12, json.dumps(g))
    check('الأزرار فوق شريط التقدم', g['rowBottom']<=g['sTop']+1, json.dumps(g))
    check('زر الخروج غير ظاهر خارج ملء الشاشة', g['exitShown']=='none', json.dumps(g))
    page.screenshot(path=str(OUT/'vid-normal.png'))
    # تقدم الشريط عند التشغيل
    t0=page.evaluate("document.querySelector('.vhud-seek').value"); page.wait_for_timeout(1200); t1=page.evaluate("document.querySelector('.vhud-seek').value")
    check('الشريط يتقدم مع التشغيل', int(t1)>int(t0), f'{t0}->{t1}')
    # ملء الشاشة (قد لا يدعمه المتصفح الآلي فيُستعمل الصنف الاحتياطي)
    page.evaluate("Vid.enterFs(document.querySelector('.vwrap'))"); page.wait_for_timeout(700)
    f=page.evaluate("""()=>{const w=document.querySelector('.vwrap'),r=w.getBoundingClientRect(),s=w.querySelector('.vhud-seek').getBoundingClientRect(),e=w.querySelector('.vhud-exit').getBoundingClientRect(),row=w.querySelector('.vhud-row').getBoundingClientRect();
      return {fs:Vid.isFsWrap(w),w:r.width,h:r.height,iw:innerWidth,ih:innerHeight,exitTop:e.top,exitVis:getComputedStyle(w.querySelector('.vhud-top')).display,sb:s.bottom,rowTop:row.top,gap:r.bottom-s.bottom}}""")
    check('ملء الشاشة يغطي الشاشة', f['fs'] and f['w']>=f['iw']-1 and f['h']>=f['ih']-1, json.dumps(f))
    check('زر الخروج ظاهر في أعلى الشاشة', f['exitVis']!='none' and f['exitTop']<120, json.dumps(f))
    check('الشريط مرفوع فوق شريط أندرويد السفلي (≥ 40 بكسل)', f['gap']>=40, json.dumps(f))
    page.screenshot(path=str(OUT/'vid-full.png'))
    page.evaluate("Vid.exitFs(document.querySelector('.vwrap'))"); page.wait_for_timeout(400)
    check('الخروج يعيد الوضع العادي', page.evaluate("!Vid.isFsWrap(document.querySelector('.vwrap'))"))
    # التمرير للسابق والتالي داخل ملء الشاشة (كان الرجوع للسابق لا يعمل بعد الانتقال للتالي)
    r=page.evaluate("""async()=>{
      document.querySelector('#box').innerHTML='';
      const ids=['a','b','c','d'].map(x=>x.repeat(32)), ws=[];
      for(const id of ids){ const v=document.createElement('video'); v.className='comm-vid'; v.src=window.__blob; v.loop=true; v.muted=true; v.playsInline=true; v.dataset.id=id; v._meta={mode:'d1',size:5,type:'video/webm',name:id[0]}; Vid.urls.set(id,window.__blob); const w=Vid.wrap(v,v,false); document.querySelector('#box').append(w); ws.push([w,v]) }
      const [w,v]=ws[1]; Vid.enterFs(w); await new Promise(r=>setTimeout(r,500));
      const seq=[]; const cur=()=>v.dataset.id[0];
      seq.push(cur()); await Vid.fsGo(v,1); seq.push(cur()); await Vid.fsGo(v,1); seq.push(cur()); await Vid.fsGo(v,1); seq.push(cur());
      await Vid.fsGo(v,-1); seq.push(cur()); await Vid.fsGo(v,-1); seq.push(cur()); await Vid.fsGo(v,-1); seq.push(cur()); await Vid.fsGo(v,-1); seq.push(cur());
      return seq.join('')}""")
    check('التمرير في ملء الشاشة للتالي ثم للسابق حتى الأول (b→c→d→d→c→b→a→a)', r=='bcddcbaa', r)
    check('لا أخطاء صفحة', not errs, str(errs))
    br.close()
print('e2e26: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
