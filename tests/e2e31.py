# لوحة المالك: الحذف/الحظر يُحدّث الصف في مكانه دون إعادة تحميل: python3 tests/e2e31.py
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from seed import seeded
BASE='http://localhost:8765/index.html'; fails=[]
def check(n,c,x=''):
    print(('✓ ' if c else '✗ ')+n, '' if c else x)
    if not c: fails.append(n)
with sync_playwright() as p:
    br=seeded(p.chromium.launch(args=['--no-sandbox'])); ctx=br.new_context(service_workers='block'); page=ctx.new_page()
    page.goto(BASE); page.wait_for_selector('#comm-btn'); page.evaluate("UI.loadScript('src/community.js')"); page.wait_for_function("window.Community")
    page.evaluate("""()=>{const d=document.createElement('div');d.id='t';d.innerHTML=
      '<div class="admin-row"><span class="grow">أحمد <small>a</small></span><button data-c="mod" data-op="ban" data-id="5">🚫 حظر</button><button data-c="mod" data-op="deluser" data-id="5">حذف</button></div>'+
      '<div class="admin-row"><span class="grow">منشور #9</span><button data-c="mod" data-op="clearrep" data-id="9">x</button><button data-c="mod" data-op="delpost" data-id="9">حذف</button></div>';document.body.append(d)}""")
    check('الحظر يبدّل الزر ويضيف الشارة', page.evaluate("Community.ownerPatch('ban','5')") and page.evaluate("document.querySelector('[data-id=\"5\"]').dataset.op")=='unban' and page.evaluate("!!document.querySelector('#t .badge')"))
    check('رفع الحظر يعيد الزر ويزيل الشارة', page.evaluate("Community.ownerPatch('unban','5')") and page.evaluate("document.querySelector('[data-id=\"5\"]').dataset.op")=='ban' and page.evaluate("!document.querySelector('#t .badge')"))
    check('حذف المنشور يزيل صفّه فقط', page.evaluate("Community.ownerPatch('delpost','9')") and page.evaluate("document.querySelectorAll('#t .admin-row').length")==1)
    check('صف غير موجود يعيد false (يرجع للرسم الكامل)', page.evaluate("Community.ownerPatch('delpost','404')")==False)
    br.close()
print('\nفشل:',fails) if fails else print('\nكل الفحوص نجحت'); sys.exit(1 if fails else 0)
