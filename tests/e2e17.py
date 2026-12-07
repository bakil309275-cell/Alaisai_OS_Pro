# 2.13: تحديث التطبيق المغلَّف (Capacitor) من المستودع: الملفات المضمَّنة ثم OTA عبر Service Worker، والتراجع الآمن
# يحتاج openssl (شهادة محلية) — يخدم النسخة المضمّنة على 8766، وحزمة Pages على 8767 و8768
import sys, os, json, ssl, subprocess, threading, time, http.server, functools, tempfile, hashlib
from playwright.sync_api import sync_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
d='/tmp/ssl'
if not os.path.exists(d+'/c.pem'): os.makedirs(d,exist_ok=True); subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',d+'/k.pem','-out',d+'/c.pem','-days','2','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost'],check=True,capture_output=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def end_headers(self): self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Cache-Control','no-store'); super().end_headers()
    def do_GET(self):
        if self.path.split('?')[0]=='/sw.js' and self.server.server_port in (8766,8768):
            with open(os.path.join(self.directory,'sw.js'),'rb') as f:
                body=f.read().replace(b'https://bakil309275-cell.github.io/Alaisai_OS_Pro/',b'http://localhost:8767/')
            self.send_response(200); self.send_header('Content-Type','application/javascript'); self.end_headers(); self.wfile.write(body)
            return
        super().do_GET()
def srv(port,directory,tls):
    h=functools.partial(Q,directory=directory); s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h)
    if tls: c=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(d+'/c.pem',d+'/k.pem'); s.socket=c.wrap_socket(s.socket,server_side=True)
    threading.Thread(target=s.serve_forever,daemon=True).start(); return s
# «المستودع البعيد»: نسخة من الجذر بملفات قليلة معدّلة (إصدار 9.9.9)
remote=tempfile.TemporaryDirectory(); R=os.path.join(remote.name,'_site')
subprocess.run(['node','tools/pages-ota.mjs','prepare',R],cwd=ROOT,check=True)
subprocess.run(['node','tools/pages-ota.mjs','verify',R],cwd=ROOT,check=True)
import re
VER=re.search(r"APP_VERSION = '([^']+)'",open(ROOT+'/src/version.js',encoding='utf8').read()).group(1)
vs=open(R+'/src/version.js',encoding='utf8').read().replace("APP_VERSION = '"+VER+"'","APP_VERSION = '9.9.9'"); open(R+'/src/version.js','w',encoding='utf8').write(vs)
m=json.load(open(R+'/release-manifest.json')); m['version']='9.9.9'; m['files']['src/version.js']='f'*40; json.dump(m,open(R+'/release-manifest.json','w'))
a=srv(8766,ROOT,True); b=srv(8767,R,False)
INIT="window.Capacitor={isNativePlatform:()=>true};window.NATIVE_REMOTE='http://localhost:8767/';localStorage.setItem('ota_chk',String(Date.now()));"
c=None
try:
  with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox','--ignore-certificate-errors'])
    ctx=br.new_context(viewport={'width':390,'height':800}); ctx.add_init_script(INIT); page=ctx.new_page()
    page.goto('https://localhost:8766/index.html'); page.wait_for_function("window.NativeUpdate&&NativeUpdate.native"); page.wait_for_function("navigator.serviceWorker.controller||true"); page.wait_for_timeout(2500)
    check('الوضع المغلَّف يُكتشف', page.evaluate("NativeUpdate.native===true"))
    check('الإصدار المضمَّن '+VER, page.evaluate("APP_VERSION")==VER)
    page.reload(); page.wait_for_timeout(1500)  # ليتحكّم الـ SW
    r=page.evaluate("async()=>{const r=await NativeUpdate.check();return r}"); check('اكتشف تحديثاً وحمّل ملفاً متغيّراً', r['state']=='updated' and r['n']==1, str(r))
    page.reload(); page.wait_for_function("window.APP_VERSION", timeout=15000)
    v=page.evaluate("APP_VERSION"); check('بعد إعادة التشغيل يعمل الإصدار الجديد من مخزن OTA', v=='9.9.9', v)
    r=page.evaluate("async()=>NativeUpdate.check()"); check('لا تحديث جديد بعدها', r['state']=='current', str(r))
    # تراجع آمن: علم الإقلاع عالق = انهيار → حذف OTA والعودة للمضمَّن
    page.evaluate("localStorage.setItem('ota_boot','1')"); page.reload(); page.wait_for_timeout(2500); page.wait_for_function("window.APP_VERSION")
    v=page.evaluate("APP_VERSION"); check('انهيار بعد تحديث يرجع للإصدار المضمَّن', v==VER, v)
    br.close()
    def write_artifact(rel, value):
        data=(json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode('utf8')
        with open(os.path.join(R,rel),'wb') as f: f.write(data)
        m['files'][rel]=hashlib.sha1(('blob '+str(len(data))+'\0').encode()+data).hexdigest()
        return data

    with open(os.path.join(R,'catalog/index.json'),encoding='utf8') as f: catalog=json.load(f)
    entry=next(e for e in catalog['addons'] if 'addons/'+e['id']+'/manifest.json' in m['files'])
    old=dict(entry); bundle='catalog/'+entry['file']
    with open(os.path.join(R,bundle),encoding='utf8') as f: pkg=json.load(f)
    old_pkg=json.loads(json.dumps(pkg))
    major,minor,patch=map(int,entry['version'].split('.')); entry['version']=f'{major}.{minor}.{patch+1}'
    embedded=next(f for f in pkg['files'] if f['name']=='manifest.json')
    bundled_manifest=json.loads(embedded['content']); bundled_manifest['version']=entry['version']
    embedded['content']=json.dumps(bundled_manifest,ensure_ascii=False)
    pkg['manifest']['version']=entry['version']
    addon_manifest='addons/'+entry['id']+'/manifest.json'
    write_artifact(addon_manifest,bundled_manifest)
    data=write_artifact(bundle,pkg)
    entry['sha256']=hashlib.sha256(data).hexdigest(); entry['size']=len(data)
    write_artifact('catalog/index.json',catalog)
    with open(R+'/release-manifest.json','w',encoding='utf8') as f: json.dump(m,f)
    subprocess.run(['node','tools/pages-ota.mjs','verify',R],cwd=ROOT,check=True)

    def open_apk(browser,port):
        context=browser.new_context(viewport={'width':390,'height':800})
        context.add_init_script(INIT)
        pg=context.new_page(); pg.goto(f'https://localhost:{port}/index.html')
        pg.wait_for_function("window.NativeUpdate?.native && window.Catalog && document.querySelector('#digital-clock')?.textContent")
        pg.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>!!r?.active)")
        if not pg.evaluate("()=>!!navigator.serviceWorker.controller"): pg.reload()
        pg.wait_for_function("navigator.serviceWorker.controller && document.querySelector('#digital-clock')?.textContent")
        return pg

    br=p.chromium.launch(args=['--no-sandbox','--ignore-certificate-errors'])
    page=open_apk(br,8766)
    page.evaluate("async entry=>{await Catalog.install(entry,{silent:true});await Store.flush();}",old)
    live=page.evaluate("async id=>{const e=(await Catalog.fetchIndex()).find(e=>e.id===id);return [Catalog.state(e),e.version,e.sha256]}",entry['id'])
    check('الفهرس الحي يحتوي على الإصدار الأحدث رغم بقاء الحزمة المضمّنة القديمة', live==['update',entry['version'],entry['sha256']], str(live))
    offered=page.evaluate("()=>Catalog.checkUpdates()")
    check('النسخة المغلّفة لا تعرض تحديث الإضافة قبل توفر الحزمة المطابقة', offered==[], str(offered))
    store=page.evaluate("""async ({id,name})=>{
      const el=document.createElement('div'); await Catalog.mount(el);
      return [el.textContent.includes(name),!!el.querySelector('[data-cat="'+CSS.escape(id)+'"]')];
    }""",entry)
    check('المتجر يعرض الإضافة دون زر تحديث عند عدم تطابق الحزمة', store==[True,False], str(store))
    rejected=page.evaluate("entry=>Catalog.fetchPackage(entry).then(()=>false,e=>e.message.includes('البصمة لا تطابق'))",entry)
    check('الحزمة القديمة تُرفض عند اختلاف SHA-256', rejected)
    cache_entries="""async()=>{const cache=await caches.open('alaisai-ota');return Promise.all((await cache.keys()).map(async r=>[r.url,await (await cache.match(r)).text()]));}"""
    page.evaluate("async()=>{const cache=await caches.open('alaisai-ota');await cache.put('/ota-test-sentinel',new Response('keep'));}")
    before=page.evaluate(cache_entries)
    missing=os.path.join(R,addon_manifest)
    os.rename(missing,missing+'.missing')
    try:
        r=page.evaluate("()=>NativeUpdate.check()")
        check('غياب ملف يلغي الدفعة ويبقي كاش OTA دون تغيير', r['state']=='error' and page.evaluate(cache_entries)==before, str(r))
        check('لا يظهر تحديث الإضافة بعد إلغاء الدفعة', page.evaluate("()=>Catalog.checkUpdates()")==[])
    finally:
        os.rename(missing+'.missing',missing)
    r=page.evaluate("()=>NativeUpdate.check()")
    check('النسخة القديمة تُنزّل دفعة OTA من حزمة Pages', r['state']=='updated' and r['n']==4, str(r))
    page.reload(); page.wait_for_function("document.querySelector('#digital-clock')?.textContent")
    page.click('#store-btn')
    button=page.locator('#cat-list [data-cat]').filter(has_text='⬆ تحديث')
    button.wait_for()
    check('المتجر يعرض زر التحديث بعد وصول الحزمة المطابقة', button.count()==1 and button.get_attribute('data-cat')==entry['id'])
    page.click('#close-stage')
    installed=page.evaluate("""async id=>{
      const updates=await Catalog.checkUpdates();
      return [await Catalog.updateAll(updates),Catalog.installedVersion(id)];
    }""",entry['id'])
    check('تثبيت الإضافة الجديدة بعد OTA', installed==[1,entry['version']], str(installed))

    c=srv(8768,R,True)
    page=open_apk(br,8768)
    r=page.evaluate("()=>NativeUpdate.check()")
    installed=page.evaluate("""async id=>{
      const e=(await Catalog.fetchIndex()).find(x=>x.id===id);
      await Catalog.install(e,{silent:true});
      return Catalog.installedVersion(id);
    }""",entry['id'])
    check('النسخة الحديثة تثبّت الإضافة دون OTA', r['state']=='current' and installed==entry['version'], str(r))
    br.close()
  # متصفح عادي (http أو بلا Capacitor): لا يتدخل
  with sync_playwright() as p:
    br=p.chromium.launch(args=['--no-sandbox','--ignore-certificate-errors']); pg=br.new_page(); pg.goto('https://localhost:8766/index.html'); pg.wait_for_function("window.NativeUpdate")
    check('المتصفح العادي لا يفعّل التحديث الذاتي', pg.evaluate("NativeUpdate.native===false"))
    pg.goto('http://localhost:8767/index.html')
    pg.wait_for_function("document.querySelector('#digital-clock')?.textContent")
    installed=pg.evaluate("""async id=>{
      const e=(await Catalog.fetchIndex()).find(x=>x.id===id);
      await Catalog.install(e,{silent:true});
      return Catalog.installedVersion(id);
    }""",entry['id'])
    check('المتصفح يثبّت الإضافة مباشرةً من حزمة Pages', installed==entry['version'], str(installed))
    updated=pg.evaluate("""async pkg=>{
      Addons.put(Addons.validatePackage(pkg).addon,'catalog');
      const updates=await Catalog.checkUpdates();
      return [updates.map(e=>e.id),await Catalog.updateAll(updates),Catalog.installedVersion(pkg.id)];
    }""",old_pkg)
    check('المتصفح العادي يعرض تحديث الإضافة ويثبّته مباشرة', updated==[[entry['id']],1,entry['version']], str(updated))
    br.close()
finally:
  a.shutdown(); b.shutdown()
  if c: c.shutdown()
  remote.cleanup()
print('e2e17: fails=%d'%len(fails)); sys.exit(1 if fails else 0)
