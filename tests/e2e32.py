# تنزيل الفيديو: طلبان متزامنان لنفس الملف لا يتقاطعان، والتقدّم لا يتجاوز 100%: python3 tests/e2e32.py
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
PRIMARY='https://alaisai-pro-api.bakil309275.workers.dev'
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(service_workers='block'); page=ctx.new_page()
    hits=[]
    def api(r):
        u=r.request.url; hits.append(u); h={'access-control-allow-origin':'*'}
        if '/v1/files/f1/' in u: r.fulfill(status=200,content_type='application/octet-stream',headers=h,body=b'x'*1000)
        else: r.fulfill(status=200,content_type='application/json',headers=h,body=json.dumps({'ok':True,'posts':[]}))
    page.route(PRIMARY+'/**',api)
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.evaluate("UI.loadScript('src/community.js')"); page.wait_for_function("window.Community")
    res=page.evaluate("""async()=>{const prog=[];const m={mode:'d1',chunks:5,type:'video/mp4',onProgress:(a,b)=>prog.push(Math.round(a*100/b))};
      const [x,y]=await Promise.all([Community.fetchFile('f1',m),Community.fetchFile('f1',m)]);
      return {size:x.size,same:x===y,max:Math.max(...prog),n:prog.length}}""")
    check('الحجم صحيح (5 أجزاء × 1000)', res['size']==5000, str(res))
    check('الطلبان المتزامنان يشتركان في تنزيل واحد', res['same'])
    check('التقدّم لا يتجاوز 100%', res['max']==100, str(res))
    check('كل جزء يُطلب مرة واحدة فقط', len([u for u in hits if '/v1/files/f1/' in u])==5, str(len(hits)))
    br.close()
print('\nفشل:',fails) if fails else print('\nكل الفحوص نجحت'); sys.exit(1 if fails else 0)
