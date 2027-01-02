"""Prüft die App in WebKit, dem Motor von Safari. Nur für eine Wegwerf-Umgebung mit Ubuntu und root gedacht: Für die Dauer
des Laufs zeigen github.io, Wetter- und Kartenadressen in /etc/hosts auf einen Nachbau auf diesem Rechner.
Braucht: apt-get install webkit2gtk-driver xvfb dbus-x11 openssl
Aufruf: python3 test/webkit.py [Ordner mit einer älteren Fassung], mit Ordner wird auch der Wechsel auf die neue geprüft."""
import sys, os, ssl, json, time, http.server, threading, subprocess, tempfile, pathlib, shutil, signal, urllib.request, urllib.error, datetime as dt
import nachbau as n
SEITE, PFAD = '4cg58947w4-commits.github.io', '/trail-finder/'
WIRTE = [SEITE, 'api.open-meteo.com', 'api.brightsky.dev', 'sgx.geodatenzentrum.de', 'tile.waymarkedtrails.org'] + [f'{x}.tile.opentopomap.org' for x in 'abc']
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1'
MINI = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'
TMP, BILD, aus, ordner, offen = pathlib.Path(tempfile.mkdtemp()), n.kachelbild(), set(), [n.WURZEL], []
direkt = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def pruefe(name, gut, dazu=''): print(('ok     ' if gut else 'FEHLER ') + name + (f'  [{dazu}]' if dazu != '' and not gut else ''), flush=True); gut or offen.append(name)

class Griff(n.Dienst):
    def do_GET(self):
        h = (self.headers.get('Host') or '').split(':')[0]; u = f'https://{h}{self.path}'; art = 'seite' if h == SEITE else 'open-meteo' if 'open-meteo' in h else 'brightsky' if 'brightsky' in h else 'karte'
        if art in aus: self.connection.close(); return
        if art == 'seite':
            if not self.path.startswith(PFAD): return self.gib(404, b'', 'text/plain')
            self.directory = str(ordner[0]); self.path = self.path[len(PFAD) - 1:]; return super().do_GET()
        if art == 'karte': return self.gib(200, BILD, 'image/png')
        s, j = n.open_meteo(u, dt.date.today()) if art == 'open-meteo' else n.warnungen(u, dt.date.today()) if '/alerts' in u else n.bright_sky(u, dt.date.today()); self.gib(s, json.dumps(j).encode(), 'application/json')
    def gib(self, s, b, t):
        self.send_response(s); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

class Browser: # das Nötigste vom WebDriver-Protokoll
    def __init__(self, port=4477):
        umgebung = {k: v for k, v in os.environ.items() if not k.lower().endswith('_proxy')} | {'DISPLAY': ':77', 'TZ': 'Europe/Berlin', 'NO_AT_BRIDGE': '1', 'LIBGL_ALWAYS_SOFTWARE': '1'}
        self.p = subprocess.Popen(['dbus-run-session', '--', 'WebKitWebDriver', f'--port={port}'], env=umgebung, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True); self.u = f'http://127.0.0.1:{port}'
        for _ in range(50):
            try: self.ruf('GET', '/status'); break
            except OSError: time.sleep(.2)
        self.s = '/session/' + self.ruf('POST', '/session', {'capabilities': {'alwaysMatch': {'acceptInsecureCerts': True, 'webkitgtk:browserOptions': {'binary': MINI, 'args': ['--automation', '--user-agent=' + IPHONE]}}}})['sessionId']
        self.ruf('POST', self.s + '/window/rect', {'x': 0, 'y': 0, 'width': 393, 'height': 852}); self.ruf('POST', self.s + '/timeouts', {'script': 30000, 'pageLoad': 60000})
    def ruf(self, art, pfad, daten=None):
        q = urllib.request.Request(self.u + pfad, method=art, data=json.dumps(daten or {}).encode() if art == 'POST' else None, headers={'Content-Type': 'application/json'})
        try: return json.loads(direkt.open(q, timeout=90).read())['value']
        except urllib.error.HTTPError as e: raise RuntimeError(json.loads(e.read())['value']) from None
    def js(self, code): return self.ruf('POST', self.s + '/execute/sync', {'script': code, 'args': []})
    def spaeter(self, code): return self.ruf('POST', self.s + '/execute/async', {'script': 'const fertig=arguments[arguments.length-1];' + code, 'args': []})
    def bis(self, code, sek=15):
        for _ in range(int(sek * 5)):
            if self.js(f'return !!({code})'): return True
            time.sleep(.2)
        return False
    def start(self, neu=True):
        self.ruf('POST', self.s + ('/refresh' if neu else '/url'), {} if neu else {'url': f'https://{SEITE}{PFAD}'}); self.js(FANG); return self.bis("document.querySelectorAll('.tour').length>30", 20)
    def ende(self):
        try: self.ruf('DELETE', self.s)
        except Exception: pass
        os.killpg(self.p.pid, signal.SIGTERM)

FANG = "if(!window.__f){window.__f=[];addEventListener('error',e=>/ResizeObserver/.test(e.message)||__f.push(e.message+' '+e.filename+':'+e.lineno));addEventListener('unhandledrejection',e=>__f.push('Promise '+(e.reason?.message||e.reason)))}"
TEILEN = "window.__g=[];navigator.canShare=()=>true;navigator.share=async d=>{window.__g.push({text:d.text||'',dateien:await Promise.all((d.files||[]).map(async f=>({name:f.name,typ:f.type,inhalt:await f.text()})))})}"
FOTO = "const c=document.createElement('canvas');c.width=2400;c.height=1600;c.getContext('2d').fillRect(0,0,2400,1600);c.toBlob(b=>{const d=new DataTransfer();d.items.add(new File([b],'a.jpg',{type:'image/jpeg'}));const i=document.querySelector('#e-bild');i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}));fertig(1)},'image/jpeg',.9)"
HAKEN = "!!document.querySelector('#version .haken')"
knopf = lambda t: f"[...document.querySelectorAll('button')].find(b=>/{t}/.test(b.textContent)&&b.offsetParent)"

def lauf(alt):
    if alt: ordner[0] = alt
    w = Browser(); tippe = lambda t: (w.js(knopf(t) + '.click()'), time.sleep(.6)); tour = lambda nr: (w.js(f"location.hash='#{nr}'"), time.sleep(1.2)); blatt = "document.querySelector('.zaehler')?.textContent.endsWith('/7')"
    try:
        pruefe('startet mit allen Touren', w.start(False)); pruefe('Wetter geladen', w.bis("/^Wetter \\d/.test(document.querySelector('#wetter-stand').textContent)")); time.sleep(2); pruefe('Anleitung für den Home-Bildschirm', w.js("return !!document.querySelector('#einrichten[open]')")); w.js("document.querySelector('#einrichten .dfuss [data-zu]')?.click()"); pruefe('Service Worker aktiv', w.bis('navigator.serviceWorker.controller', 20)); alt or pruefe('Version mit grünem Haken', w.bis(HAKEN), w.js("return document.querySelector('#version')?.textContent"))
        tour('w6'); w.js("document.querySelectorAll('.meine .sterne button')[4].click()"); time.sleep(1.2); tippe('Karte für unterwegs'); pruefe('Karte für unterwegs gespeichert', w.bis(knopf('Für unterwegs gespeichert'), 60))
        if alt:
            ordner[0] = n.WURZEL; w.start(); pruefe('neue Fassung wird angeboten', w.bis(knopf('Neu starten'), 30)); tippe('Neu starten'); time.sleep(3); w.start(); soll = 'tf-huelle-' + json.loads((n.WURZEL / 'package.json').read_text())['version']; ist = w.spaeter('caches.keys().then(fertig)'); pruefe('neue Fassung läuft', soll in ist, ist); pruefe('grüner Haken nach dem Wechsel', w.bis(HAKEN) and w.js("return document.querySelector('#version').textContent") == 'Version ' + soll.split('-')[-1]); tour('w6'); pruefe('gespeicherte Karte bleibt', w.js('return !!' + knopf('Für unterwegs gespeichert')))
        w.js(TEILEN); tippe('GPX teilen'); g = w.js('return window.__g'); pruefe('GPX wird als Datei geteilt', len(g) == 1 and g[0]['dateien'][0]['name'] == 'W6 Ehrbachklamm.gpx' and g[0]['dateien'][0]['inhalt'].count('<trkpt') > 100)
        w.spaeter(FOTO); pruefe('eigenes Bild gespeichert', w.bis(blatt)); w.start(); time.sleep(1.2); pruefe('Bild und Sterne nach Neustart', w.js(f"return {blatt}&&document.querySelectorAll('.meine .sterne .voll').length===5"))
        w.js("document.querySelector('.blattkopf [aria-label=Schließen]').click()"); w.js(TEILEN); w.js("document.querySelector('#mehr-knopf').click()"); time.sleep(.6); tippe('Sicherung erstellen'); w.bis(knopf('Sicherung teilen')); tippe('Sicherung teilen'); s = json.loads(w.js('return window.__g.pop().dateien[0].inhalt')); pruefe('Sicherung enthält Bild und Sterne', len(s['bilder']) == 1 and s['eintraege']['W6']['sterne'] == 5)
        aus.update(('seite', 'open-meteo', 'brightsky', 'karte')); pruefe('startet ohne Netz', w.start()); pruefe('ohne Netz kein Haken', w.bis("document.querySelector('#version').className==='unklar'") and not w.js('return ' + HAKEN)); tour('w6'); time.sleep(2); pruefe('Karte und Fotos ohne Netz', w.js("const i=document.querySelector('#detail .blatt img');return [...document.querySelectorAll('.leaflet-tile')].filter(k=>k.complete&&k.naturalWidth===256).length>3&&i.complete&&i.naturalWidth>0")); f = w.js('return window.__f'); pruefe('keine Fehler', not f, f)
    finally: w.ende()

if __name__ == '__main__':
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', TMP / 'k', '-out', TMP / 'c', '-subj', '/CN=Test', '-addext', 'subjectAltName=' + ','.join('DNS:' + w for w in WIRTE)], check=True, capture_output=True)
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 443), Griff); c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(TMP / 'c', TMP / 'k'); s.socket = c.wrap_socket(s.socket, server_side=True); s.handle_error = lambda *a: None; threading.Thread(target=s.serve_forever, daemon=True).start()
    hosts = pathlib.Path('/etc/hosts'); vorher = hosts.read_text(); schirm = subprocess.Popen(['Xvfb', ':77', '-screen', '0', '900x1400x24'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try: hosts.write_text(vorher + '127.0.0.1 ' + ' '.join(WIRTE) + '\n'); time.sleep(1); lauf(pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None)
    finally: hosts.write_text(vorher); schirm.terminate(); s.shutdown(); shutil.rmtree(TMP, ignore_errors=True)
    print('\n' + (f'{len(offen)} Fehler' if offen else 'Alles in Ordnung.')); sys.exit(bool(offen))
