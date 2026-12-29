# Makes the app's spin sheets (mobile/assets/images/trophies/spin-*.webp) from source.html, served at localhost:8140 as index.html.
# Usage: python3 spin.py gold silver bronze toilet last
import base64,io,math,sys
from playwright.sync_api import sync_playwright
from PIL import Image
# 88 sides: every 1.5 degrees near the front, 3 further out, 5 around the back. Same order as sideAt() in the app.
H=[i*1.5 for i in range(9)]+[12+3*i for i in range(1,7)]+[30+5*i for i in range(1,31)]
A=H+[-a for a in H[43:0:-1]];assert len(H)==45 and len(A)==88
C,FW,FH=11,450,550
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for k in sys.argv[1:]:
        x=b.new_page();x.goto(f'http://localhost:8140/index.html?k={k}&w=480&pad=1');x.wait_for_function("document.title=='done'",timeout=120000)
        S=Image.new('RGBA',(FW*C,FH*8))
        for i,a in enumerate(A):
            im=Image.open(io.BytesIO(base64.b64decode(x.evaluate(f"window.turn({math.radians(a)})").split(',')[1]))).convert('RGBA').resize((FW,FH),Image.LANCZOS);S.paste(im,(i%C*FW,i//C*FH))
        S.save(f'spin-{k}.webp',quality=62,method=6);print(k,flush=True);x.close()
