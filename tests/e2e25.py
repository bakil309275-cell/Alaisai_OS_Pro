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
    # تأكيد البريد (واجهة)
    r=page.evaluate("""async()=>{
      const h=document.createElement('div'); h.innerHTML='<div id="comm-ver"></div>'; document.body.append(h);
      Community.st.user={id:1,name:'ليلى',ident:'layla@x.com',ver:0}; Community.save=async()=>{}; const calls=[];
      Community.call=async(p,o)=>{calls.push(p+' '+JSON.stringify(o&&o.body||{})); return {ok:true,mailed:true,to:'l***@x.com'}};
      Community.verBox(); const shown=document.getElementById('ver-code')!==null;
      document.getElementById('ver-code').value='123456'; document.getElementById('ver-ok').click(); await new Promise(r=>setTimeout(r,200));
      return {shown, calls, ver:Community.st.user.ver, hidden:document.getElementById('comm-ver').innerHTML===''}
    }""")
    check('لافتة تأكيد البريد تظهر وتُرسل الرمز وتختفي بعد النجاح', r['shown'] and r['calls'][0]=='/v1/auth/verify-email {"code":"123456"}' and r['ver']==1 and r['hidden'], json.dumps(r,ensure_ascii=False))
    # تطبيق أندرويد: مجلد على الهاتف + مشاركة أصلية (إضافات Capacitor وهمية)
    r=page.evaluate("""async()=>{
      const mem=new Map(), log=[]; const fail=new Set(['DOCUMENTS']);
      window.Capacitor={isNativePlatform:()=>true,Plugins:{
        Filesystem:{checkPermissions:async()=>({publicStorage:'granted'}),requestPermissions:async()=>({}),
          async writeFile(o){ if(fail.has(o.directory)) throw new Error('denied'); mem.set(o.directory+'/'+o.path,o.data); return {uri:'file:///cache/'+o.path}},
          async deleteFile(o){ mem.delete(o.directory+'/'+o.path)}, async readFile(o){ return {data:mem.get(o.directory+'/'+o.path)}},
          async readdir(o){ const pre=o.directory+'/'+o.path+'/'; return {files:[...mem.keys()].filter(k=>k.startsWith(pre)&&!k.endsWith('.probe')).map(k=>({name:k.slice(pre.length),type:'file',size:3,mtime:1}))}}},
        Share:{async share(o){ log.push(o)}}}};
      await UI.loadScript('src/cloud.js').catch(()=>{}); await Cloud.init();
      const pr=await Cloud.capProbe();
      const s={id:'c1',type:'capfs',name:'x',dir:pr.dir}; Cloud.sources=[s];
      await Cloud.put('a.txt', new Blob(['hello']), {src:'c1'}); const L=(await Cloud.list('c1')).filter(x=>x.name==='a.txt'); const back=await (await Cloud.getBlob('c1',L[0].ref)).text();
      await UI.loadScript('src/native-perms.js'); 
      await Perms.shareFiles([new File([new Uint8Array(4)],'clip.mp4',{type:'video/mp4'})],'نص','عنوان');
      return {dir:pr.dir, names:L.map(x=>x.name), back, share:log[0]&&{n:log[0].files.length,u:log[0].files[0],t:log[0].text}, native:Perms.native}
    }""")
    check('المجلد على الهاتف: يتراجع من Documents إلى المجلد الخارجي عند الرفض', r['dir']=='EXTERNAL', json.dumps(r,ensure_ascii=False))
    check('المجلد على الهاتف: كتابة وقراءة وسرد', r['names']==['a.txt'] and r['back']=='hello', json.dumps(r,ensure_ascii=False))
    check('مشاركة أندرويد الأصلية بملف حقيقي', r['native'] and r['share'] and r['share']['n']==1 and r['share']['u'].endswith('share/clip.mp4') and r['share']['t']=='نص', json.dumps(r,ensure_ascii=False))
    # المتصفح: انتهاء صلاحية اللمسة يطلب لمسة جديدة بدل الحفظ الصامت
    r=page.evaluate("""async()=>{
      window.Capacitor=undefined; Perms.native=false; await UI.loadScript('src/community.js').catch(()=>{});
      let n=0, asked=0; navigator.canShare=()=>true; navigator.share=async()=>{ if(++n===1){ const e=new Error('x'); e.name='NotAllowedError'; throw e } };
      UI.confirm=async()=>{ asked++; return true }; Community.fetchFile=async()=>new Blob([new Uint8Array(5)],{type:'video/mp4'});
      await Community.sharePost({author:{id:1,name:'a'},text:'',media:[{t:'file',id:'b'.repeat(32),name:'v',type:'video/mp4',size:5,mode:'d1'}]});
      return {n,asked}
    }""")
    check('انتهاء اللمسة: يُطلب تأكيد ثم تظهر لوحة المشاركة', r['n']==2 and r['asked']==1, json.dumps(r))
    check('لا أخطاء صفحة', not errs, str(errs))
    br.close()
print('e2e25: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
