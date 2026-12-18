# النافذة العائمة للفيديو (أندرويد) + ثبات رأس المنصة + إعادة المحاولة التلقائية: python3 tests/e2e29.py
import sys, os, json, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page()
    errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
    page.add_init_script("window.__pip=[];window.AlaisaiPip={set:(on,w,h)=>window.__pip.push([on,w,h])};")
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(500)
    page.evaluate("UI.loadScript('src/community.js').then(()=>UI.loadScript('src/vplayer.js'))"); page.wait_for_function("window.Vid && window.Community")
    page.evaluate("""()=>{const v=document.createElement('video');v.id='tv';v.muted=false;v.dataset.id='a'.repeat(32);const w=Vid.wrap(v,v,false);document.body.append(w);
      Object.defineProperty(v,'paused',{value:false,configurable:true});Object.defineProperty(v,'videoWidth',{value:1280});Object.defineProperty(v,'videoHeight',{value:720});v.dispatchEvent(new Event('play'))}""")
    r=page.evaluate("window.__pip"); check('فيديو بصوت يعمل يُبلَّغ للتطبيق الأصلي', bool(r) and r[-1][0] is True and r[-1][1]==1280, json.dumps(r))
    page.evaluate("document.getElementById('tv').muted=true; document.getElementById('tv').dispatchEvent(new Event('volumechange'))")
    r=page.evaluate("window.__pip"); check('الفيديو الصامت لا يستدعي النافذة العائمة', r[-1][0] is False, json.dumps(r))
    page.evaluate("document.getElementById('tv').muted=false; document.getElementById('tv').dispatchEvent(new Event('volumechange'));window.dispatchEvent(new CustomEvent('alaisai-pip',{detail:true}))")
    st=page.evaluate("({c:document.documentElement.classList.contains('in-pip'),v:document.getElementById('tv').classList.contains('pip-on'),pos:getComputedStyle(document.getElementById('tv')).position,vis:getComputedStyle(document.getElementById('tv')).visibility,hid:getComputedStyle(document.querySelector('#comm-btn')).visibility})")
    check('عند دخول النافذة العائمة يظهر الفيديو وحده ملء النافذة', st['c'] and st['v'] and st['pos']=='fixed' and st['vis']=='visible' and st['hid']=='hidden', json.dumps(st))
    page.evaluate("Vid.fsGo=(v,d)=>{window.__go=(window.__go||[]).concat(d)};window.dispatchEvent(new CustomEvent('alaisai-pip-act',{detail:'next'}));window.dispatchEvent(new CustomEvent('alaisai-pip-act',{detail:'prev'}))")
    check('زرّا السابق والتالي في النافذة العائمة ينقلان المقطع', page.evaluate("window.__go")==[1,-1], str(page.evaluate("window.__go")))
    page.evaluate("window.dispatchEvent(new CustomEvent('alaisai-pip',{detail:false}))")
    check('عند الخروج منها تعود الواجهة', page.evaluate("!document.documentElement.classList.contains('in-pip')"))
    # ✕ على النافذة العائمة: إيقاف نهائي وإبلاغ التطبيق الأصلي بألا يدخل النافذة العائمة مجدداً
    page.evaluate("window.__paused=0;const t=document.getElementById('tv');t.pause=()=>{window.__paused++};window.dispatchEvent(new CustomEvent('alaisai-pip',{detail:true}));window.dispatchEvent(new CustomEvent('alaisai-pip-close'))")
    check('✕ على النافذة العائمة يوقف الفيديو ولا يعود', page.evaluate("window.__paused")>=1 and page.evaluate("!document.documentElement.classList.contains('in-pip')") and page.evaluate("window.__pip")[-1][0] is False, json.dumps(page.evaluate("window.__pip")))
    # رأس المنصة: موضع ✕ ثابت مهما تغيّرت الشارة
    page.evaluate("Community.open()"); page.wait_for_selector('.comm-head'); page.wait_for_timeout(600)
    pos=[]
    for t in ['🟢 متصل','🌸 غير متصل','🔴 تعذّر الاتصال','⏳ جارٍ الاتصال','⚪ غير مفعّلة']:
        pos.append(page.evaluate("t=>{document.getElementById('comm-chip').textContent=t;const b=document.querySelector('.comm-head [data-c=close]').getBoundingClientRect(),s=document.querySelector('.comm-sheet').getBoundingClientRect();return [Math.round(b.left),Math.round(b.right),Math.round(s.left),Math.round(s.right)]}",t))
    check('زر ✕ لا يتحرك ولا يُقصّ مع تغيّر الشارة', len({tuple(x[:2]) for x in pos})==1 and all(x[0]>=x[2] and x[1]<=x[3] for x in pos), json.dumps(pos))
    check('لا أخطاء صفحة', not errs, str(errs))
    page.close(); ctx.close()
    # شبكة متذبذبة: أول طلبي منشورات يفشلان ثم ينجح؛ المنصة تعيد المحاولة تلقائياً ولا تُظهر الخطأ، وأول طلب بحدّ صغير
    srv=subprocess.Popen(['node','--no-warnings','tools/worker/serve.mjs','8788'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5)
    try:
        ctx=br.new_context(viewport={'width':390,'height':800},service_workers='block'); page=ctx.new_page(); n={'c':0}; urls=[]
        ctx.route('**/control/channel.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'format':'alaisai-channel','version':1,'seq':5,'updated':1,'contact':{},'pub':None,'revoked':[],'retain':{'archiveDays':60,'deleteDays':240},'addons':{},'items':[],'api':'http://localhost:8788','plans':[],'pay':[],'channels':[]})))
        def posts(r):
            n['c']+=1; urls.append(r.request.url)
            if n['c']<=8: r.abort()
            else: r.continue_()
        ctx.route('http://localhost:8788/v1/posts*', posts)
        page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(800); page.click('#comm-btn'); page.wait_for_selector('.comm-sheet'); page.wait_for_timeout(1500)
        chip=page.inner_text('#comm-chip'); check('أثناء إعادة المحاولة تظهر «جارٍ الاتصال» لا الخطأ', 'جارٍ' in chip, chip)
        page.wait_for_function("document.querySelector('#comm-chip').textContent.includes('متصل')&&!document.querySelector('#comm-chip').textContent.includes('غير')", timeout=40000)
        check('نجح الاتصال تلقائياً بعد إخفاقات متتالية', True); check('الطلب الأول بحدّ 8 منشورات', any('limit=8' in u for u in urls), str(urls[:2]))
    finally: srv.kill()
    br.close()
print('\nالنتيجة:', 'نجح' if not fails else 'فشل: '+str(fails)); sys.exit(1 if fails else 0)
