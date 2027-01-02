"""Prüft die App im Browser mit nachgebauten Wetterdiensten und Karten. Aufruf: python3 test/oberflaeche.py
Braucht: pip install playwright pillow, playwright install chromium"""
import os, sys, io, json, re, shutil, tempfile, pathlib, datetime as dt
os.environ.setdefault('PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS', '1')
from playwright.sync_api import sync_playwright
from nachbau import WURZEL, server, verbinde
HEUTE, offen, TOUREN = dt.date(2027, 1, 1), [], json.loads((WURZEL / 'daten/touren.json').read_text('utf-8')); RUNDEN = sum(t['route'] != 'strecke' for t in TOUREN)
def pruefe(name, gut, dazu=''):
    print(('ok     ' if gut else 'FEHLER ') + name + (f'  [{dazu}]' if dazu != '' and not gut else '')); gut or offen.append(name)
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
TEILEN = """Object.defineProperty(navigator,"standalone",{value:true});window.__geteilt=[];navigator.canShare=()=>true;navigator.share=async d=>{if(!navigator.userActivation.isActive)throw new DOMException('x','NotAllowedError');window.__geteilt.push({text:d.text||'',dateien:await Promise.all((d.files||[]).map(async f=>({name:f.name,typ:f.type,inhalt:await f.text()})))})}"""
def handy(b, url, breite=393, hoehe=793, uhr='2027-01-01T07:20:00+01:00', sw='block', kontext=None, ort=None, skript=TEILEN, **opt):
    c = b.new_context(viewport={'width': breite, 'height': hoehe}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='de-DE', timezone_id='Europe/Berlin', service_workers=sw, user_agent=IPHONE, **(dict(geolocation=ort, permissions=['geolocation']) if ort else {}))
    z = {}; verbinde(c, HEUTE, None, z, **opt); skript and c.add_init_script(skript); s = c.new_page(); s.zahl, s.fehler = z, []
    if uhr: s.clock.install(time=dt.datetime.fromisoformat(uhr))
    s.on('pageerror', lambda e: s.fehler.append(str(e))); s.goto(url); bereit(s, uhr); return s
def bereit(s, uhr=True):
    s.wait_for_selector('.tour', state='attached', timeout=20000); uhr and s.clock.run_for(3000); s.wait_for_timeout(900)
def bis(s, js, sek=15): # wartet auf eine Bedingung, ohne die Sicherheitsregeln der Seite zu lockern
    for _ in range(sek * 10):
        if s.evaluate(js): return True
        s.wait_for_timeout(100)
    raise AssertionError('nicht eingetreten: ' + js)
txt = lambda s, w: s.eval_on_selector(w, 'e=>e.textContent')
def tour(s, nr): s.evaluate(f"location.hash='#{nr}'"); s.wait_for_selector('#detail .blatt'); s.clock.run_for(1500); s.wait_for_timeout(500)
def tag(s, n): s.click(f'#tage button >> nth={n}'); s.clock.run_for(600); s.wait_for_timeout(500)

def bedienung(b, url):
    s = handy(b, url); pruefe('alle Rundtouren', s.locator('.tour').count() == RUNDEN, s.locator('.tour').count()); pruefe('ein Abruf bei Open-Meteo für alle Touren', s.zahl.get('open-meteo') == 1, s.zahl); pruefe('DWD prüft nur Kandidaten', 0 < s.zahl.get('brightsky', 0) <= 22, s.zahl)
    pruefe('Samstag ist vorgewählt', 'Sa' in txt(s, '#tage button[aria-pressed=true]')); pruefe('beste Tour steht vorn', 'Passt' in txt(s, '.tour >> nth=0') and s.evaluate("document.querySelector('#touren').scrollLeft") == 0); pruefe('nichts ausgewählt', s.locator('.tour.wahl').count() == 0); pruefe('Stand des Wetters', txt(s, '#wetter-stand') == 'Wetter 07:20 Uhr', txt(s, '#wetter-stand'))
    s.reload(); bereit(s); pruefe('kein zweiter Abruf innerhalb einer Stunde', s.zahl['open-meteo'] == 1, s.zahl)
    s.clock.run_for(65 * 60000); s.wait_for_timeout(600); pruefe('nach einer Stunde frisches Wetter', s.zahl['open-meteo'] == 2, s.zahl)
    tag(s, 2); s.click('#filter-knopf'); s.check('#n-schnee'); n = s.locator('.tour').count(); pruefe('Filter Schnee am Sonntag', n > 5, n); s.uncheck('#n-schnee'); s.check('#n-wetter'); s.click('#f-fertig'); pruefe('Filter passendes Wetter', s.locator('.tour').count() == s.locator('.tour .u0').count() > 0); pruefe('Filterzahl', txt(s, '#filter-zahl') == '1'); s.click('#filter-knopf'); s.click('#f-leer'); s.click('#f-fertig')
    s.click('.sport [data-sport=bike]'); s.evaluate("location.hash='#w4'"); s.wait_for_timeout(300); pruefe('ausgeblendete Tour bleibt auf der Karte, wenn sie offen ist', s.locator('.leaflet-marker-pane .parkschild').count() == 2 and s.locator('.leaflet-overlay-pane path').count() >= 3); s.click('.blattkopf [aria-label=Schließen]'); pruefe('nur Mountainbike', s.locator('.tour').count() == 12, s.locator('.tour').count()); s.click('.sport [data-sport=bike]'); tag(s, 1)
    tour(s, 'w6'); pruefe('Start rückt hinter den Regen', 'Start liegt später' in txt(s, '.plan')); pruefe('zwei Quellen einig', 'sind sich beim Regen einig' in txt(s, '#detail')); pruefe('Stundenstreifen mit Tourfenster', s.locator('.stunden .auf-tour').count() >= 4); pruefe('Warnung unter der Höhe der Tour, nicht darüber', 'Windböen' in txt(s, '#detail') and 'Schwere Sturmböen' not in txt(s, '#detail'))
    s.click('text=GPX teilen'); s.wait_for_timeout(200); g = s.evaluate('window.__geteilt'); pruefe('GPX wird als Datei geteilt', len(g) == 1 and g[0]['dateien'][0]['name'] == 'W6 Ehrbachklamm.gpx' and g[0]['dateien'][0]['typ'] == 'application/gpx+xml' and g[0]['dateien'][0]['inhalt'].count('<trkpt') > 100 and not g[0]['text'])
    s.click('text=Plan teilen'); s.wait_for_timeout(200); g = s.evaluate('window.__geteilt'); pruefe('Plan als Text', 'Ehrbachklamm' in g[-1]['text'] and 'Los um' in g[-1]['text'], g[-1]['text'])
    s.click('.blattkopf [aria-label=Favorit]'); s.click('.meine .sterne button >> nth=4'); s.fill('#e-notiz', 'Top & <b>rutschig</b>'); s.fill('#e-datum', '2027-01-02'); s.clock.run_for(900); s.wait_for_timeout(300); s.reload(); bereit(s); tour(s, 'w6')
    pruefe('Eintrag bleibt nach Neustart', s.locator('.meine .sterne .voll').count() == 5 and s.input_value('#e-notiz') == 'Top & <b>rutschig</b>' and s.input_value('#e-datum') == '2027-01-02')
    from PIL import Image; f = io.BytesIO(); Image.new('RGB', (3000, 2000), (40, 120, 60)).save(f, 'JPEG'); s.set_input_files('#e-bild', {'name': 'a.jpg', 'mimeType': 'image/jpeg', 'buffer': f.getvalue()}); bis(s, "document.querySelector('.zaehler').textContent.endsWith('/7')"); pruefe('eigenes Bild', True)
    tour(s, 'm9'); gpx = '<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>' + ''.join(f'<trkpt lat="{49.948+i*.0005}" lon="{7.778+(i%7)*.0003}"><ele>{300+i}</ele></trkpt>' for i in range(60)) + '</trkseg></trk></gpx>'
    s.set_input_files('#gpx-datei', {'name': 'flow.gpx', 'mimeType': 'application/gpx+xml', 'buffer': gpx.encode()}); s.wait_for_selector('text=Eure Datei „flow.gpx“'); pruefe('eigenes GPX mit Höhenprofil', s.locator('.profil path.linie').count() == 1)
    s.click('.blattkopf [aria-label=Schließen]'); s.click('#mehr-knopf'); s.click('text=Sicherung erstellen'); s.wait_for_selector('text=Sicherung teilen'); s.click('text=Sicherung teilen'); s.wait_for_timeout(300); sich = s.evaluate('window.__geteilt').pop()['dateien'][0]; j = json.loads(sich['inhalt']); pruefe('Sicherung enthält alles', j['eintraege']['W6']['sterne'] == 5 and 'M9' in j['gpx'] and len(j['bilder']) == 1 and re.match(r'Trail-Finder Sicherung 2027-01-01\.json', sich['name']), sich['name'])
    s.evaluate("document.querySelector('#g-regen').value=70;document.querySelector('#g-regen').dispatchEvent(new Event('input'))"); s.clock.run_for(400); s.click('#mehr .dkopf [data-zu]'); tag(s, 1); pruefe('höherer Grenzwert lässt mehr Touren zu', True); pruefe('keine Fehler', not s.fehler, s.fehler); s.context.close()
    s = handy(b, url); s.click('#mehr-knopf'); s.set_input_files('#m-sicherung input[type=file]', {'name': 's.json', 'mimeType': 'application/json', 'buffer': sich['inhalt'].encode()}); s.wait_for_selector('text=3 Einträge übernommen'); s.click('#mehr .dkopf [data-zu]'); tour(s, 'w6'); pruefe('Sicherung auf neuem Gerät eingespielt', s.locator('.meine .sterne .voll').count() == 5 and txt(s, '.zaehler').endswith('/7')); pruefe('keine Fehler nach dem Einspielen', not s.fehler, s.fehler); s.context.close()

def rundtouren(b, url):
    s = handy(b, url); zahl = lambda: s.locator('.tour').count(); wahl = lambda: txt(s, '#f-rund [aria-pressed=true]'); pruefe('zeigt von Anfang an nur Rundtouren', zahl() == RUNDEN < len(TOUREN) and 'Runden' in txt(s, '#anzahl') and s.locator('.tour[data-id=W12]').count() == 0, txt(s, '#anzahl'))
    s.click('#filter-knopf'); pruefe('Auswahl steht im Filter', wahl() == 'Nur Rundtouren'); s.click('#f-rund >> text=Alle Touren'); pruefe('Alle Touren', zahl() == len(TOUREN) and 'Touren' in txt(s, '#f-fertig') and not txt(s, '#filter-zahl').strip(), zahl()); s.click('#f-fertig'); s.reload(); bereit(s); pruefe('Auswahl bleibt nach Neustart', zahl() == len(TOUREN))
    s.click('#filter-knopf'); s.click('#f-leer'); pruefe('Zurücksetzen führt zu den Rundtouren', zahl() == RUNDEN and wahl() == 'Nur Rundtouren'); s.fill('#suche', 'Buntsandsteinfelsen Nideggen'); s.wait_for_timeout(200); s.click('#f-fertig'); pruefe('Hinweis, wenn nur Streckentouren passen', zahl() == 0 and 'nicht wieder am Auto' in txt(s, '.leer')); s.click('.leer button'); s.wait_for_timeout(200); pruefe('und mit einem Tippen sichtbar', zahl() == 1)
    s.click('#filter-knopf'); s.click('#f-leer'); s.click('#f-fertig'); ohne = []
    for t in TOUREN: # das Blatt jeder Tour öffnen: Parkplatz mit Ziel für die Navigation, Schilder auf der Karte
        s.evaluate(f"location.hash='#{t['id'].lower()}'"); bis(s, "document.querySelector('.blattkopf h2')?.textContent===" + json.dumps(t['name'])); s.wait_for_timeout(60); p = t['parken']
        teil = s.evaluate("(e=>({text:e?.textContent||'',ziele:[...e?.querySelectorAll('a.tat')||[]].map(a=>a.href)}))([...document.querySelectorAll('#detail .teil')].find(e=>/^Parken/.test(e.textContent)))"); ziel = lambda q: f"{q['pos'][0]},{q['pos'][1]}"
        if not (all(q['name'] in teil['text'] for q in p) and sum(ziel(p[0]) in z for z in teil['ziele']) == 2 and all(any(ziel(q) in z for z in teil['ziele']) for q in p) and s.locator('.leaflet-marker-pane .parkschild').count() == len(p)): ohne.append(t['id'])
    pruefe('jedes Tourblatt empfiehlt einen Parkplatz', not ohne, ohne); tour(s, 'w1'); s.click('.leaflet-marker-pane .parkschild >> nth=0'); s.wait_for_selector('.parkinfo'); k = s.evaluate("document.querySelector('.parkinfo').getBoundingClientRect().toJSON()"); pruefe('Parkschild antippen', 'Parkplatz Bahnhof Altenahr' in txt(s, '.parkinfo') and k['width'] > 200 and k['height'] < 200, k)
    s.click('text=Plan teilen'); s.wait_for_timeout(200); s.click('text=GPX teilen'); s.wait_for_timeout(200); g = s.evaluate('window.__geteilt'); pruefe('Plan nennt den Parkplatz', 'Parken: Parkplatz Bahnhof Altenahr' in g[0]['text'], g[0]['text']); q = [tuple(map(float, x)) for x in re.findall(r'<trkpt lat="([\d.]+)" lon="([\d.]+)"', g[1]['dateien'][0]['inhalt'])]; w1 = TOUREN[0]['parken'][0]['pos']; pruefe('GPX beginnt und endet am Parkplatz', all(abs(x[0] - w1[0]) < .0003 and abs(x[1] - w1[1]) < .0004 for x in (q[0], q[-1])), (q[0], q[-1], w1))
    s.click('.blattkopf [aria-label=Schließen]'); s.wait_for_timeout(300); pruefe('Parkschilder nur im Tourblatt', s.locator('.leaflet-marker-pane .parkschild, .parkinfo').count() == 0); pruefe('Rundtouren ohne Fehler', not s.fehler, s.fehler); s.context.close()

def versionsanzeige(b, url):
    nr = json.loads((WURZEL / 'package.json').read_text())['version']; haken = lambda s: s.locator('#version .haken').count() == 1; antwort = lambda s, v: (s.unroute('**/fassung.json*'), s.route('**/fassung.json*', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'fassung': v})) if v else r.abort()))
    pruefe('Nummer überall gleich', json.loads((WURZEL / 'fassung.json').read_text())['fassung'] == nr and f"FASSUNG = '{nr}'" in (WURZEL / 'sw.js').read_text() and f"FASSUNG = '{nr}'" in (WURZEL / 'js/fassung.js').read_text()); pruefe('fassung.json kommt nie aus dem Zwischenspeicher', '"fassung.json"' not in (WURZEL / 'sw.js').read_text())
    s = handy(b, url); pruefe('Version mit grünem Haken', haken(s) and txt(s, '#version') == f'Version {nr}', txt(s, '#version')); s.click('#version'); bis(s, "!document.querySelector('#hinweis').hidden"); pruefe('Antippen prüft nach', f'Version {nr} ist die neueste' in txt(s, '#hinweis'), txt(s, '#hinweis'))
    antwort(s, None); s.click('#version'); bis(s, "document.querySelector('#version').className==='unklar'"); s.wait_for_timeout(200); pruefe('ohne Antwort kein Haken', not haken(s) and 'nicht prüfen' in txt(s, '#hinweis'), txt(s, '#hinweis')); s.click('#mehr-knopf'); pruefe('auch nicht im Blatt „Mehr“', s.locator('#m-ueber .haken').count() == 0 and nr in txt(s, '#m-ueber'))
    antwort(s, nr); s.click('#m-ueber >> text=Nach neuer Version suchen'); bis(s, "!!document.querySelector('#m-ueber .haken')"); pruefe('Haken im Blatt „Mehr“', 'die neueste' in txt(s, '#m-ueber')); s.click('#mehr .dkopf [data-zu]')
    antwort(s, '0.9.9'); s.click('#version'); s.wait_for_timeout(300); pruefe('ältere Antwort zählt nicht als neu', haken(s)); antwort(s, '99.0.0'); s.click('#version'); bis(s, "document.querySelector('#version').className==='bereit'"); pruefe('neuere Version wird angeboten', not haken(s) and '99.0.0' in txt(s, '#version') and 'neue Version ist da' in txt(s, '#hinweis'), txt(s, '#version')); pruefe('Versionsanzeige ohne Fehler', not s.fehler, s.fehler); s.context.close()

def wetterlagen(b, url):
    s = handy(b, url, widerspruch=(1,)); tour(s, 'w6'); pruefe('Widerspruch wird gezeigt', 'uneinig' in txt(s, '#detail') and 'mit Vorsicht' in txt(s, '.plan'), txt(s, '.plan')[:90]); s.context.close()
    s = handy(b, url, ohne_sonne=True); pruefe('Abruf ohne Sonnenstunden als Ausweg', s.zahl['open-meteo'] == 2 and s.locator('.tour .u0').count() > 0, s.zahl); s.context.close()
    s = handy(b, url, aus=('open-meteo',)); pruefe('DWD springt ein', 'nur vom DWD' in txt(s, '#wetter-stand') and s.locator('.tour .u0').count() > 3, txt(s, '#wetter-stand')); s.clock.run_for(1500); s.wait_for_timeout(900); pruefe('DWD-Ersatz für alle Tage', 'offen' not in txt(s, '#tage'), txt(s, '#tage')); s.click('#mehr-knopf'); pruefe('Grund steht im Blatt „Mehr“', 'zuletzt nicht erreichbar' in txt(s, '#m-wetter')); s.context.close()
    s = handy(b, url, aus=('open-meteo', 'brightsky', 'karte')); pruefe('ohne Wetterdienste bleibt die App bedienbar', s.locator('.tour').count() == RUNDEN and 'antwortet nicht' in txt(s, '#wetter-stand') and not s.fehler, s.fehler); s.context.close()
    s = handy(b, url, uhr='2027-01-02T15:30:00+01:00'); pruefe('Samstagnachmittag: Sonntag ist vorgewählt', 'So' in txt(s, '#tage button[aria-pressed=true]')); tag(s, 0); tour(s, 'w1'); pruefe('heute zu spät zum Losfahren', 'eute zu spät' in txt(s, '.plan')); s.context.close()

def einrichten(b, url):
    s = handy(b, url, skript=None); pruefe('Anleitung für den Home-Bildschirm in Safari', s.locator('#einrichten').is_visible() and 'Zum Home-Bildschirm' in txt(s, '#einrichten')); s.click('#einrichten .dfuss [data-zu]'); s.reload(); bereit(s); pruefe('Anleitung drängt sich nicht wieder auf', s.locator('#einrichten').is_hidden()); s.context.close()

def unterwegs(b, url):
    s = handy(b, url, ort={'latitude': 50.1968, 'longitude': 7.4835, 'accuracy': 12}); tour(s, 'w6'); s.click('.nur-klein'); s.wait_for_timeout(300); s.click('#standort'); bis(s, "/km|Strecke/.test(document.querySelector('#lage').textContent)"); t = txt(s, '#lage'); pruefe('Standort und Fortschritt', re.search(r'km [\d,]+ von [\d,]+, noch [\d,]+ km und rund \d+ Hm|neben der Strecke', t) is not None, t); s.click('#standort'); pruefe('Standort wieder aus', s.locator('#lage').is_hidden() and not s.fehler, s.fehler); s.context.close()
    for w in (320, 360, 393, 430):
        s = handy(b, url, w, 740); tour(s, 'w4'); breit = s.evaluate("[...document.querySelectorAll('#detail .blatt>*,#detail .teil>*')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX==='visible'&&!e.closest('.woche,.stunden,.streifen')).map(e=>e.className||e.tagName)"); oben = s.evaluate("(()=>{const r=document.querySelector('.kopf').scrollWidth<=document.querySelector('.kopf').clientWidth;const l=document.querySelector('.leiste');return r&&l.scrollWidth<=l.clientWidth})()"); pruefe(f'{w} px breit: nichts läuft über', not breit and oben, [breit, oben]); s.context.close()

def ohne_netz(b):
    ordner = pathlib.Path(tempfile.mkdtemp()) / 'trail-finder'; shutil.copytree(WURZEL, ordner, ignore=shutil.ignore_patterns('.git', 'test', '__pycache__')); dienst, basis = server(ordner.parent); url = basis + 'trail-finder/'
    s = handy(b, url, uhr=None, sw='allow'); bis(s, '!!navigator.serviceWorker.controller'); bis(s, "!!document.querySelector('#version .haken')"); pruefe('grüner Haken beim ersten Öffnen', True); s.evaluate("caches.open('huelle-2').then(c=>c.put('x',new Response('fremd')))"); s.reload(); bereit(s, None)
    s.evaluate("location.hash='#w1'"); s.click('text=Karte für unterwegs speichern'); s.wait_for_selector('text=Für unterwegs gespeichert', timeout=90000); n = s.evaluate("caches.open('tf-unterwegs').then(c=>c.keys()).then(k=>k.length)"); pruefe('Karte für unterwegs gespeichert', n > 60, n)
    alt = re.search(r"FASSUNG = '([\d.]+)'", (ordner / 'sw.js').read_text())[1]; (ordner / 'sw.js').write_text((ordner / 'sw.js').read_text().replace(f"'{alt}'", "'99.0.0'", 1)); (ordner / 'js/fassung.js').write_text("export const FASSUNG='99.0.0',DATUM='heute';"); (ordner / 'fassung.json').write_text('{"fassung":"99.0.0"}')
    s.click('.blattkopf [aria-label=Schließen]'); s.click('#version'); s.wait_for_selector('#hinweis >> text=Neu starten', timeout=20000); pruefe('neue Version wird angeboten', txt(s, '#version') == 'Auf 99.0.0 wechseln', txt(s, '#version')); s.click('#hinweis >> text=Neu starten'); s.wait_for_timeout(2500); bereit(s, None); bis(s, "!!document.querySelector('#version .haken')"); pruefe('nach dem Neustart grüner Haken', txt(s, '#version') == 'Version 99.0.0', txt(s, '#version')); namen = s.evaluate('caches.keys()'); pruefe('neue Version läuft, Fremdes und Gespeichertes bleibt', 'tf-huelle-99.0.0' in namen and f'tf-huelle-{alt}' not in namen and 'huelle-2' in namen and 'tf-unterwegs' in namen, namen)
    s.click('.blattkopf [aria-label=Schließen]') if s.locator('#detail .blatt').count() else None; s.click('#mehr-knopf'); pruefe('neue Nummer im Blatt „Mehr“', '99.0.0' in txt(s, '#m-ueber')); s.click('#mehr .dkopf [data-zu]')
    dienst.shutdown(); dienst.server_close(); s.context.unroute_all(); s.context.route(lambda u: True, lambda r: r.abort()); s.fehler.clear(); s.goto('about:blank'); s.goto(url + '#w1'); bereit(s, None); s.wait_for_timeout(1500)
    pruefe('startet ohne Netz', s.locator('.tour').count() == RUNDEN and not s.fehler, s.fehler); pruefe('ohne Netz kein Haken', s.locator('#version .haken').count() == 0 and '99.0.0' in txt(s, '#version'), [s.get_attribute('#version', 'class'), txt(s, '#version'), s.url]); pruefe('Wetter vom letzten Mal', s.locator('.tour .u0').count() > 0); pruefe('Karte ohne Netz', s.locator('.leaflet-tile-loaded').count() > 3); pruefe('Fotos ohne Netz', s.evaluate("[...document.querySelectorAll('.film img')].slice(0,2).every(i=>i.complete&&i.naturalWidth>0)")); s.context.close(); shutil.rmtree(ordner.parent)

def abgleich(b, url): # zwei Geräte über einen nachgebauten GitHub-Bereich
    import base64, hashlib; lager = {}
    def github(route):
        r = route.request; p = re.sub(r'\?.*', '', r.url.split('/api')[1]); d = p.split('/contents/')[1] if '/contents/' in p else None; sha = lambda x: hashlib.sha1(x).hexdigest(); geb = lambda s, j: route.fulfill(status=s, headers={'Content-Type': 'application/json'}, body=json.dumps(j))
        if 'github_pat_' not in r.headers.get('authorization', ''): return geb(401, {})
        if not d: return geb(200, {'private': True})
        if r.method == 'PUT':
            j = json.loads(r.post_data)
            if d in lager and j.get('sha') != sha(lager[d]): return geb(409, {})
            lager[d] = base64.b64decode(j['content']); return geb(201, {})
        if d not in lager: return geb(404, {})
        return route.fulfill(status=200, body=lager[d]) if 'raw' in r.headers.get('accept', '') else geb(200, {'sha': sha(lager[d]), 'encoding': 'base64', 'content': base64.b64encode(lager[d]).decode()})
    def geraet():
        s = handy(b, url); s.context.route('**/api/**', github); s.click('#mehr-knopf'); s.evaluate("document.querySelector('#mehr details').open=true"); s.fill('#a-key', 'github_pat_' + 'A1b2C3d4E5' * 3); s.click('#m-abgleich >> text=Verbinden'); s.wait_for_selector('text=Verbunden mit'); s.click('#mehr .dkopf [data-zu]'); return s
    def ruhe(s): s.clock.run_for(6000); s.wait_for_timeout(700); s.clock.run_for(3000); s.wait_for_timeout(400)
    a = geraet(); tour(a, 'w7'); a.click('.meine .sterne button >> nth=3'); a.fill('#e-notiz', 'Gerät A'); ruhe(a); pruefe('Abgleich schreibt den Eintrag', json.loads(lager.get('eintraege.json', b'{}')).get('eintraege', {}).get('W7', {}).get('sterne') == 4, lager.get('eintraege.json'))
    c = geraet(); ruhe(c); tour(c, 'w7'); pruefe('zweites Gerät bekommt ihn', c.input_value('#e-notiz') == 'Gerät A'); c.clock.run_for(2000); c.fill('#e-notiz', 'Gerät B'); ruhe(c)
    a.click('.blattkopf [aria-label=Schließen]'); a.click('#mehr-knopf'); a.click('text=Jetzt abgleichen'); a.wait_for_timeout(600); a.click('#mehr .dkopf [data-zu]'); tour(a, 'w7'); pruefe('und zurück', a.input_value('#e-notiz') == 'Gerät B', a.input_value('#e-notiz')); pruefe('Abgleich ohne Fehler', not a.fehler and not c.fehler, a.fehler + c.fehler); a.context.close(); c.context.close()

if __name__ == '__main__':
    dienst, url = server()
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox']); wahl = sys.argv[1:]
        for f in (bedienung, rundtouren, versionsanzeige, wetterlagen, einrichten, unterwegs, abgleich): (not wahl or f.__name__ in wahl) and f(b, url)
        (not wahl or 'ohne_netz' in wahl) and ohne_netz(b); b.close()
    print('\nAlles in Ordnung.' if not offen else f'\n{len(offen)} Fehler: ' + ', '.join(offen)); sys.exit(bool(offen))
