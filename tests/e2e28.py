# أندرويد: النوافذ تحت شريط الحالة + حفظ التخزين الأساسي في مجلد الهاتف مع ملف قديم غير قابل للكتابة: python3 tests/e2e28.py
import sys, os, json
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
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.wait_for_timeout(600)
    # --- 1) هوامش أشرطة النظام: النافذة تبدأ تحت شريط الحالة وتنتهي فوق شريط التنقل
    page.evaluate("document.documentElement.classList.add('is-native');document.documentElement.style.setProperty('--safe-area-inset-top','40px');document.documentElement.style.setProperty('--safe-area-inset-bottom','30px')")
    page.evaluate("Desktop._open('اختبار')") if page.evaluate("typeof Desktop!=='undefined' && !!Desktop._open") else page.evaluate("document.getElementById('stage-overlay').classList.remove('hidden')")
    page.wait_for_timeout(400)
    r=page.evaluate("(()=>{const f=document.querySelector('.window-frame').getBoundingClientRect();return {top:f.top,bottom:f.bottom,ih:innerHeight}})()")
    check('النافذة لا تصعد فوق شريط الحالة (top ≥ 40)', r['top']>=39.5, json.dumps(r))
    check('النافذة لا تنزل تحت شريط التنقل (bottom ≤ ارتفاع−30)', r['bottom']<=r['ih']-29.5, json.dumps(r))
    # --- 2) مجلد الهاتف: الملف الأساسي القديم يرفض الكتابة والحذف (EACCES)
    r=page.evaluate("""async()=>{
      const mem=new Map(); const locked=new Set(['DOCUMENTS/AlaisaiPro/.alaisai-primary.json.enc']); mem.set('DOCUMENTS/AlaisaiPro/.alaisai-primary.json.enc','OLD');
      window.Capacitor={isNativePlatform:()=>true,Plugins:{Filesystem:{checkPermissions:async()=>({publicStorage:'granted'}),requestPermissions:async()=>({}),
        async writeFile(o){const k=o.directory+'/'+o.path; if(locked.has(k)) throw new Error("'writeFile' failed with: open failed: EACCES (Permission denied)"); mem.set(k,o.data); return {uri:'x'}},
        async deleteFile(o){const k=o.directory+'/'+o.path; if(locked.has(k)) throw new Error('EACCES'); mem.delete(k)},
        async readFile(o){return {data:mem.get(o.directory+'/'+o.path)}},
        async readdir(o){const pre=o.directory+'/'+o.path+'/'; return {files:[...mem.keys()].filter(k=>k.startsWith(pre)).map(k=>({name:k.slice(pre.length),type:'file',size:3,mtime:k.endsWith('json.enc')?1000:Date.now()}))}}}}};
      await UI.loadScript('src/cloud.js').catch(()=>{}); await Cloud.init(); await UI.loadScript('src/mirror.js').catch(()=>{});
      const s=await Cloud.addSource({type:'capfs',name:'📁 Documents/AlaisaiPro',dir:'DOCUMENTS'});
      Mirror.cfg={src:s.id,mode:'mirror',enc:true,dirty:1,t:0}; Mirror._pw='pw-123456';
      const ok=await Mirror.push(true);
      const names=[...mem.keys()].map(k=>k.replace('DOCUMENTS/AlaisaiPro/',''));
      let back=null,err=''; try{ back=await Mirror.fetchRemote(s.id,true,'pw-123456') }catch(e){err=String(e.message||e)}
      return {ok,st:Mirror.st,err:Mirror.err,names,restored:!!(back&&back.p&&back.p.data),errRead:err}
    }""")
    check('الحفظ ينجح رغم الملف القديم المقفل', r['ok'] and r['st']=='ok', json.dumps(r,ensure_ascii=False))
    check('كُتب ملف بديل مشفّر بجانب القديم', any(n.startswith('.alaisai-primary.') and n.endswith('.enc') and n!='.alaisai-primary.json.enc' for n in r['names']), json.dumps(r,ensure_ascii=False))
    check('الاستعادة تقرأ أحدث نسخة وتفك التشفير', r['restored'], json.dumps(r,ensure_ascii=False))
    check('لا أخطاء صفحة', not errs, str(errs))
    br.close()
print('e2e28: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
