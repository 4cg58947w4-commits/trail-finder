# Zeichnet App-Symbol und iPhone-Startbilder. Aufruf: python3 werkzeug/symbole.py  (braucht playwright mit Chromium)
import base64, pathlib
from playwright.sync_api import sync_playwright
W = pathlib.Path(__file__).resolve().parent.parent
SCHRIFT = base64.b64encode((W/'schrift/barlow-condensed-latin-700-normal.woff2').read_bytes()).decode()
# Gelb wie ein Wanderschild, schwarzer Berg, Pfad zum Gipfel, roter Wimpel
BILD = '''<rect width="512" height="512" fill="#ffd21f"/>
<path d="M222 190V58" stroke="#14181a" stroke-width="16" stroke-linecap="round"/>
<path d="M229 60 352 99 229 138Z" fill="#c8201a" stroke="#14181a" stroke-width="12" stroke-linejoin="round"/>
<path d="M-168 760 222 174l72 108 50-64 330 542Z" fill="#14181a" stroke="#14181a" stroke-width="30" stroke-linejoin="round"/>
<path d="M322 548c-112-28-150-74-60-112 66-28 62-58-4-76-54-15-54-44-14-66 26-15 18-38-18-70" fill="none" stroke="#ffd21f" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>'''
def svg(px, rand=0, rund=0):
    innen = BILD if not rand else '<rect width="512" height="512" fill="#ffd21f"/><g transform="translate(%g %g) scale(%g)">%s</g>' % (rand, rand, (512-2*rand)/512, BILD)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{px}" height="{px}" viewBox="0 0 512 512" style="display:block;border-radius:{rund}px">{innen}</svg>'
START = [(320,568,2),(375,667,2),(414,736,3),(375,812,3),(414,896,2),(414,896,3),(390,844,3),(428,926,3),(393,852,3),(430,932,3),(402,874,3),(440,956,3),(420,912,3)]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    def bild(html, w, h, ziel, dpr=1):
        s = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr); s.set_content(f'<style>@font-face{{font-family:S;src:url(data:font/woff2;base64,{SCHRIFT})}}html,body{{margin:0;background:#141718}}</style>{html}'); s.evaluate('document.fonts.ready'); s.wait_for_timeout(60); s.screenshot(path=str(W/ziel)); s.close()
    for px, name, rand in [(32,'favicon-32',0),(180,'apple-touch-icon',0),(192,'icon-192',0),(512,'icon-512',0),(512,'maskable-512',58)]: bild(svg(px, rand), px, px, f'symbol/{name}.png')
    berg = 'data:image/svg+xml;base64,' + base64.b64encode((W/'symbol/berg.svg').read_bytes()).decode()
    for w, h, d in START: # gleiche Anordnung wie #auftakt in stil.css
        bild(f'<div style="height:{h}px;background:#20272a url({berg}) 50% 100%/max(100%,390px) auto no-repeat"><div style="padding-top:{h*.26}px;text-align:center;font:700 40px/1 S;color:#f3f2ed">Trail-Finder</div></div>', w, h, f'start/{w*d}x{h*d}.png', d)
    b.close()
