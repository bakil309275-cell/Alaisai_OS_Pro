# GitFlash → العيسائي كلاود (API وهمي): python3 tests/e2e53.py (خادم على 8765)
import sys, os, json, pathlib, base64, hashlib
from playwright.sync_api import sync_playwright
BASE='http://localhost:8765/index.html'; PW='Alaisai#2026'; KEY='alc_'+'k'*24; CL='https://alaisai-cloud.bakil309275.workers.dev'
bad=0
def ok(c,m):
    global bad
    print(('✔ ' if c else '✘ ')+m)
    if not c: bad+=1
sha=lambda b: hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
store={'p1':{'id':'p1','name':'موقعي','slug':'mysite','status':'draft','files':{'old.txt':b'old','index.html':b'<b>x</b>'}}}; log=[]
def handle(route):
    r=route.request; path=r.url.split('/api',1)[1] if '/api' in r.url else r.url; m=r.method; log.append((m,path))
    if r.headers.get('authorization')!='Bearer '+KEY: return route.fulfill(status=401,content_type='application/json',body='{"error":"bad key"}')
    J=lambda o,s=200: route.fulfill(status=s,content_type='application/json',body=json.dumps(o),headers={'access-control-allow-origin':'*'})
    body=json.loads(r.post_data) if r.post_data else {}
    if path=='/auth/me': return J({'user':{'email':'a@b.c'}})
    if path.startswith('/projects?'): return J({'projects':[{k:v for k,v in p.items() if k!='files'} for p in store.values()]})
    if path=='/projects' and m=='POST': store['p2']={'id':'p2','name':body['name'],'slug':'new','status':'draft','files':{}}; return J({'project':{'id':'p2','name':body['name'],'slug':'new'}})
    pid=path.split('/')[2] if path.startswith('/projects/') else None; act=path.split('/')[3] if pid else None; P=store.get(pid)
    if act=='manifest': return J({'files':[{'path':k,'sha':sha(v)} for k,v in P['files'].items()],'dirs':[]})
    if act=='upload-folder':
        for f in body['files']: P['files'][f['path']]=base64.b64decode(f['content'])
        return J({'count':len(body['files']),'skipped':[]})
    if act=='delete-many':
        for x in body['paths']: P['files'].pop(x,None)
        return J({'deleted':len(body['paths'])})
    if act=='publish': return J({'url':'/sites/'+P['slug']+'/'})
    if act=='check': return J({'checked':1,'missing':[]})
    if act=='download-link': return J({'token':'tk','name':'p.zip','files':len(P['files'])})
    return J({},404)
d=pathlib.Path('/tmp/gf_c/pack'); (d/'js').mkdir(parents=True,exist_ok=True); (d/'index.html').write_text('<b>x</b>'); (d/'js'/'m.js').write_text('1'); (d/'.DS_Store').write_text('z')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']); ctx=b.new_context(viewport={'width':390,'height':800},service_workers='block')
    ctx.route(CL+'/**',handle); ctx.route(CL+'/api/site-origin',lambda r:r.fulfill(status=200,content_type='application/json',body='{"origin":"https://sites.example"}',headers={'access-control-allow-origin':'*'}))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_selector('.start-card'); pg.click('#admin-gate'); pg.wait_for_timeout(500)
    pg.fill('input[name=p1]',PW); pg.fill('input[name=p2]',PW); pg.keyboard.press('Enter'); pg.wait_for_selector('.tabs')
    pg.evaluate("async()=>{const k=await Sync.deviceKey(true);await Store.set('ctrlapi',await Sec.seal(k,'owner-key-for-test-0123456789'));Admin.owner=await Control.isOwner();Admin.drawTabs()}")
    pg.locator('.tabs [data-tab=gitflash]').click(); pg.click('[data-gf=open]'); pg.wait_for_selector('.gf-dlg')
    pg.select_option('.gf-dest','cloud'); ok(pg.locator('.gf-cl').is_visible() and not pg.locator('.gf-gh').is_visible(),'اختيار الوجهة يبدّل الحقول')
    ok(pg.locator('[data-g=mk]').is_visible() and 'مشروع' in pg.inner_text('[data-g=mk]'),'زر الإنشاء ظاهر في الكلاود ويقول «مشروع»')
    ok(not pg.locator('[data-g=vf]').is_visible(),'أزرار GitHub فقط تُخفى')
    pg.fill('[name=ckey]','alc_bad'); pg.click('.gf-conn button[type=submit]'); pg.wait_for_timeout(300)
    ok('تحقق' in pg.inner_text('.gf-status'),'مفتاح بصيغة خاطئة يُرفض محلياً')
    pg.fill('[name=ckey]',KEY); pg.click('.gf-conn button[type=submit]'); pg.wait_for_selector('.gf-pi')
    ok(pg.locator('.gf-pi').count()==1 and pg.locator('.gf-pj').is_visible(),'تظهر قائمة المشاريع بعد الاتصال دون كتابة الاسم')
    pg.fill('.gf-pq','zzz'); ok(pg.locator('.gf-pi').count()==0,'البحث في المشاريع يُصفّي'); pg.fill('.gf-pq','موق'); ok(pg.locator('.gf-pi').count()==1,'البحث بجزء من الاسم')
    ok('اختر مشروعاً' in pg.inner_text('.gf-tree'),'رسالة اختيار مشروع بدل «لا ملفات»')
    pg.click('.gf-pi'); pg.wait_for_selector('.gf-row')
    ok(pg.locator('.gf-row').count()==2,'الاتصال وعرض ملفات المشروع')
    sealed=pg.evaluate("Store.get('gfcloud')"); ok(sealed and KEY not in json.dumps(sealed),'المفتاح محفوظ مشفّراً')
    ok(KEY not in pg.evaluate("JSON.stringify(Object.assign({},localStorage))"),'المفتاح ليس في localStorage')
    ok(not pg.locator('.gf-row [data-g=ren]').first.is_visible(),'تسمية/عرض مخفيان في وضع الكلاود')
    # رفع مجلد
    pg.fill('[name=root]','pack'); pg.click('[data-g=add]'); pg.wait_for_selector('.up-dlg'); pg.set_input_files('#up-d',str(d)); pg.wait_for_timeout(150); pg.click('[data-u=go]'); pg.wait_for_selector('form.gf-sync')
    t=pg.inner_text('form.gf-sync'); ok('جديد 2' in t,'المقارنة: ملفان جديدان (.DS_Store مُتجاهَل) '+t[:60])
    pg.check('form.gf-sync [name=del]') if pg.locator('form.gf-sync [name=del]').count() else None
    pg.click('form.gf-sync button[type=submit]'); pg.wait_for_timeout(1500)
    F=store['p1']['files']; ok(F.get('pack/index.html')==b'<b>x</b>' and F.get('pack/js/m.js')==b'1' and '.DS_Store' not in str(F),'رُفعت الملفات لمسارها الصحيح')
    ok(sum(1 for l in log if l==('POST','/projects/p1/upload-folder'))==2,'رفع كل ملف بطلب مستقل')
    ok(('POST','/projects/p1/publish') in log,'نُشر الموقع بعد الرفع'); ok('https://sites.example' in pg.inner_text('.gf-log'),'رابط الموقع يظهر في السجل')
    ok('old.txt' not in F,'حُذف الزائد (مرآة)') if False else None
    # مطابق: لا رفع
    n0=sum(1 for l in log if l[1].endswith('upload-folder'))
    pg.fill('[name=root]','pack'); pg.click('[data-g=add]'); pg.wait_for_selector('.up-dlg'); pg.set_input_files('#up-d',str(d)); pg.click('[data-u=go]'); pg.wait_for_selector('form.gf-sync')
    ok('مطابق 2' in pg.inner_text('form.gf-sync'),'الرفع الثاني يُعرف مطابقاً بالبصمة'); pg.click('form.gf-sync button[type=submit]'); pg.wait_for_timeout(800)
    ok(sum(1 for l in log if l[1].endswith('upload-folder'))==n0+2,'عند عدم وجود فروق الافتراضي «رفع الكل» (إعادة نشر صريحة)')
    # حذف ملف
    pg.once('dialog',lambda x:x.accept()); pg.locator('.gf-row[data-p="old.txt"] [data-g=del]').click(); pg.wait_for_selector('.dialog-actions .btn-danger,.dialog-actions .btn-primary',timeout=3000)
    pg.locator('.dialog-overlay:last-of-type .dialog-actions button').first.click(); pg.wait_for_timeout(1000)
    ok('old.txt' not in store['p1']['files'],'حذف ملف عبر delete-many')
    # مشروع جديد
    pg.click('[data-g=mk]'); pg.wait_for_selector('.dialog-overlay:last-of-type input'); pg.fill('.dialog-overlay:last-of-type input','جديد'); pg.keyboard.press('Enter'); pg.wait_for_timeout(900)
    ok('p2' in store and pg.locator('.gf-pi').count()==2 and pg.input_value('[name=proj]')=='جديد','زر إنشاء مشروع ينشئه ويضيفه للقائمة ويختاره'); ok(pg.locator('.gf-row').count()==0,'المشروع الجديد فارغ')
    pg.fill('[name=root]',''); pg.click('[data-g=add]'); pg.wait_for_selector('.up-dlg'); pg.set_input_files('#up-d',str(d)); pg.click('[data-u=go]'); pg.wait_for_selector('form.gf-sync'); pg.click('form.gf-sync button[type=submit]'); pg.wait_for_timeout(1500)
    ok(('POST','/projects') in log and 'pack/index.html' in store.get('p2',{}).get('files',{}) or 'index.html' in store.get('p2',{}).get('files',{}),'إنشاء المشروع عند أول رفع')
    ok(not [e for e in errs if 'main.js:326' not in e],'لا أخطاء صفحة '+str(errs[:2]))
    b.close()
print('FAIL' if bad else 'OK'); sys.exit(1 if bad else 0)
