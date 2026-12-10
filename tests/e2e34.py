# إتاحة الوصول: كل حقل ظاهر له اسم يقرؤه قارئ الشاشة، والأزرار الرمزية موصوفة
import sys
from playwright.sync_api import sync_playwright
def ok(c,m):
    print(('✔ ' if c else '✘ ')+m)
    if not c: sys.exit(1)
JS="""() => [...document.querySelectorAll('input:not([type=hidden]),textarea,select')].filter(e=>e.offsetParent&&!['checkbox','radio','file'].includes(e.type)).filter(e=>!(e.labels&&e.labels.length)&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>e.name||e.id||e.tagName)"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':420,'height':800})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
    pg.evaluate("() => { UI.dialog({title:'t',fields:[{id:'a',label:'الاسم'},{id:'b',label:'ملاحظة',type:'textarea'}]}); }"); pg.wait_for_timeout(400)
    ok(pg.evaluate(JS)==[],'حوار عام: لا حقول بلا اسم')
    pg.evaluate("document.querySelector('#dialog-root').innerHTML=''")
    pg.evaluate("document.body.insertAdjacentHTML('beforeend','<div id=zz><label class=lbl>الاسم</label><input class=field name=n><label class=lbl>الخطة</label><select class=field name=s><option>a</option></select></div>')"); pg.wait_for_timeout(300)
    ok(pg.evaluate("[...document.querySelectorAll('#zz label')].every(l=>l.htmlFor&&document.getElementById(l.htmlFor))"),'label مرتبطة بالحقل المجاور')
    ok(pg.evaluate("document.querySelector('#zz input').labels.length")==1,'labels API ترى التسمية')
    pg.evaluate("document.getElementById('zz').remove()")
    pg.click('#comm-btn'); pg.wait_for_selector('.comm-sheet'); pg.wait_for_timeout(1500)
    ok(pg.evaluate(JS)==[],'شاشة المنصة: لا حقول بلا اسم: '+str(pg.evaluate(JS)))
    ok(pg.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.textContent.trim().replace(/[\\u{1F000}-\\u{1FFFF}\\u2600-\\u27BF\\uFE0F]/gu,'')&&!b.getAttribute('aria-label')&&!b.title).length")==0,'لا أزرار رمزية بلا وصف')
    ok(not errs,'لا أخطاء: '+str(errs))
    b.close()
