# التخزين الأساسي (Mirror) + أجهزة المالك + بحث الأشخاص (واجهة) + مشاركة الملف: python3 tests/e2e25.py (الموقع على 8765)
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
    errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('#claude-btn'); page.wait_for_timeout(800)
    # مزوّد وهمي في الذاكرة يمثّل مصدراً سحابياً
    r=page.evaluate("""async()=>{
      await UI.loadScript('src/cloud.js').catch(()=>{}); await Cloud.init();
      const mem=new Map(); Cloud.sources=[{id:'x1',type:'webdav',name:'قرص المنزل',url:'https://nas.test'}];
      Cloud.prov=()=>({async list(){return [...mem].map(([k,b])=>({ref:k,name:k,size:b.size,type:'application/json',t:Date.now()}))},async put(n,b){mem.set(n,b);return {ref:n,size:b.size}},async get(r){return mem.get(r)},async del(r){mem.delete(r)},async quota(){return null}});
      window.__mem=mem;
      localStorage.setItem('alaisai_prim', JSON.stringify({src:'x1',mode:'mirror',enc:true,dirty:0}));
      await UI.loadScript('src/mirror.js'); await Mirror.init(); await Mirror.pwSave('كلمة-سرية-123');
      Store.db.notes.push({id:'n1',title:'سري جداً',text:'محتوى-ملاحظة-فريد-987'}); Store.save();
      await new Promise(r=>setTimeout(r,4800));
      const keys=[...mem.keys()], txt=keys.length?await mem.get(keys[0]).text():'';
      let back=null; try{ back=await Mirror.fetchRemote('x1',true,'كلمة-سرية-123'); }catch(e){ back={err:e.message}; }
      let wrong=null; try{ await Mirror.fetchRemote('x1',true,'خطأ-خطأ'); wrong='no-error'; }catch(e){ wrong=e.message; }
      return {keys, plain: txt.includes('محتوى-ملاحظة-فريد-987'), enc: txt.includes('"encrypted":true'), st:Mirror.st, dirty:Mirror.cfg.dirty, hasNote: !!(back&&back.p&&back.p.data&&back.p.data.notes.some(n=>n.id==='n1')), wrong}
    }""")
    check('النسخة تُكتب تلقائياً باسم مخفي', r['keys']==['.alaisai-primary.json.enc'], json.dumps(r,ensure_ascii=False))
    check('النسخة مشفّرة ولا تحوي النص الصريح', r['enc'] and not r['plain'], json.dumps(r,ensure_ascii=False))
    check('الحالة سليمة وبلا تغييرات معلّقة', r['st']=='ok' and r['dirty']==0, json.dumps(r,ensure_ascii=False))
    check('الاستعادة بكلمة المرور تعيد الملاحظة', r['hasNote'], json.dumps(r,ensure_ascii=False))
    check('كلمة المرور الخاطئة ترفض', 'خاطئة' in str(r['wrong']), str(r['wrong']))
    # نافذة المالك: الأجهزة
    r=page.evaluate("""async()=>{
      await UI.loadScript('src/devices.js'); const d=document.createElement('div'); document.body.append(d);
      let saved=0; const ctl={draft:{api:'https://old.example.com'},saveDraft:async()=>{saved++},body(){}};
      Store.set=Store.set.bind(Store); await Devices.render(d,ctl);
      Devices.list=[{id:'a',name:'قرص المنزل',kind:'nas',role:'api',url:'https://nas.example.com',pri:'main',on:true},{id:'b',name:'Pi',kind:'rpi',role:'api',url:'https://pi.example.com',pri:'alt',on:true},{id:'c',name:'ملفات',kind:'webdav',role:'files',url:'https://w.example.com',pri:'alt',on:true}]; Devices.draw();
      const rows=d.querySelectorAll('[data-id]').length; UI.confirm=async()=>true;
      await Devices.act('apply',{}); return {rows, api:ctl.draft.api, apis:ctl.draft.apis, saved}
    }""")
    check('نافذة الأجهزة تعرض البطاقات', r['rows']==3, json.dumps(r))
    check('التطبيق على القناة: الأساسي api والبقية + القديم احتياطي', r['api']=='https://nas.example.com' and r['apis']==['https://pi.example.com','https://old.example.com'] and r['saved']==1, json.dumps(r))
    # مشاركة: الفيديو ملف حقيقي، ولا نسخ للفيديو
    r=page.evaluate("""async()=>{
      await UI.loadScript('src/community.js').catch(()=>{});
      const vid={author:{id:1,name:'Hi'},text:'',media:[{t:'file',id:'a'.repeat(32),name:'clip',type:'video/mp4',size:10,mode:'d1'}]};
      const txt={author:{id:1,name:'Hi'},text:'نص المنشور',media:[]};
      let shared=null; navigator.canShare=()=>true; navigator.share=async(d)=>{shared=d};
      Community.fetchFile=async()=>new Blob([new Uint8Array(10)],{type:'video/mp4'});
      await Community.sharePost(vid);
      return {copyVid: Community.card(Object.assign({id:5,scopes:[],ts:Date.now()},vid)).includes('data-c="copy"'), copyTxt: Community.card(Object.assign({id:6,scopes:[],ts:Date.now()},txt)).includes('data-c="copy"'), name: shared&&shared.files[0].name, type: shared&&shared.files[0].type, hasText: shared&&('text' in shared), pt: Community.postText(txt)}
    }""")
    check('زر النسخ لا يظهر مع الفيديو ويظهر مع النص', (not r['copyVid']) and r['copyTxt'], json.dumps(r,ensure_ascii=False))
    check('مشاركة الفيديو ملف mp4 حقيقي بلا نص زائد', r['name']=='clip.mp4' and r['type']=='video/mp4' and not r['hasText'], json.dumps(r,ensure_ascii=False))
    check('نص المنشور بلا اسم الناشر', r['pt']=='نص المنشور', r['pt'])
    # الشبكة الضعيفة: سباق الروابط (الأول بطيء، الثاني سريع) ولا تكرار للكتابة
    r=page.evaluate("""async()=>{
      const calls=[]; const orig=window.fetch;
      window.fetch=(u,o)=>{ calls.push((o&&o.method||'GET')+' '+u); if(String(u).startsWith('https://slow.test')) return new Promise((_,rej)=>{ o.signal.addEventListener('abort',()=>rej(new DOMException('a','AbortError'))) }); if(String(u).startsWith('https://fast.test')) return Promise.resolve(new Response('{"ok":true}',{status:200})); return orig(u,o) };
      Control.bases=()=>['https://slow.test','https://fast.test'];
      const t0=Date.now(); const g=await Control.fetchApi('/v1/health',{},8000); const dg=Date.now()-t0;
      calls.length=0; const p=await Control.fetchApi('/v1/x',{method:'POST',body:'{}'},300); 
      window.fetch=orig; return {base:g&&g.base, dg, postCalls:calls.slice(), postNull:p===null}
    }""")
    check('GET: يفوز الرابط السريع بعد تأخر الأول (≈2.5ث لا 8ث)', r['base']=='https://fast.test' and 2300<r['dg']<4500, json.dumps(r))
    check('POST: تتابع بلا تكرار متوازٍ', r['postCalls'][0].startswith('POST https://slow.test'), json.dumps(r))
    # واجهة البحث بالاسم ونشاطي (بخادم وهمي)
    r=page.evaluate("""async()=>{
      await UI.loadScript('src/community.js').catch(()=>{});
      const h=document.createElement('div'); h.innerHTML='<div id="comm-act"></div><input id="comm-us"><div id="comm-ur"></div>'; document.body.append(h);
      Community.call=async(path)=>path.startsWith('/v1/users')?{users:[{id:7,name:'سلمى',bio:'مصممة',friend:'sent',following:true,av:0}]}:{followers:3,following:2,friends:1,posts:4,reacts:9,comments:5,newFollowers:[{id:7,name:'سلمى',av:0,ts:Date.now()}],recent:[{id:1,post:1,text:'رائع',ts:Date.now(),by:{id:7,name:'سلمى'}}],top:[{id:1,text:'منشور',rx:3,cm:2}]};
      Community.usBind(); const i=document.getElementById('comm-us'); i.value='سل'; i.dispatchEvent(new Event('input')); await new Promise(r=>setTimeout(r,700)); await Community.activity();
      return {res:document.getElementById('comm-ur').innerHTML, act:document.getElementById('comm-act').textContent}
    }""")
    check('نتيجة البحث تنقر لصفحة الحساب مع حالة الصداقة', 'data-c="prof"' in r['res'] and 'سلمى' in r['res'] and 'طلب مُرسَل' in r['res'], r['res'][:200])
    check('لوحة نشاطي تعرض المتابعين والتفاعل', '3' in r['act'] and 'متابِع' in r['act'] and 'رائع' in r['act'], r['act'][:200])
    check('لا أخطاء صفحة', not errs, str(errs))
    br.close()
print('e2e25: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
