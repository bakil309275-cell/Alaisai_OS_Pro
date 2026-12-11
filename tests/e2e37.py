# فك الضغط: أرشيف سليم ينجح، وأرشيف يكذب في الحجم المعلن (قنبلة ضغط) يُرفض
import sys,io,zipfile,struct,base64
from playwright.sync_api import sync_playwright
def ok(c,m):
    print(('✔ ' if c else '✘ ')+m)
    if not c: sys.exit(1)
def mk(lie=False):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z: z.writestr('a/big.bin',b'\0'*(6*1024*1024)); z.writestr('a/ok.txt','hello')
    d=bytearray(b.getvalue())
    if lie:  # صغّر usize المعلن للملف الأول في الدليل المركزي
        i=d.index(b'PK\x01\x02'); struct.pack_into('<I',d,i+24,100)
    return base64.b64encode(bytes(d)).decode()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1000)
    pg.evaluate("() => UI.loadScript('src/unzip.js')")
    JS="""async (b64) => { const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); try { const r=await Unzip.read(new File([u],'t.zip')); return {n:r.length, sz:r[0].file.size}; } catch(e){ return {err:String(e.message||e)}; } }"""
    r=pg.evaluate(JS,mk(False)); ok(r.get('n')==2 and r.get('sz')==6*1024*1024,'أرشيف سليم يُفكّ: '+str(r))
    r=pg.evaluate(JS,mk(True)); ok('err' in r,'أرشيف يكذب في الحجم يُرفض: '+str(r))
    b.close()
