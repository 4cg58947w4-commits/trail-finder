"""Nachbau der Wetterdienste und Kartenserver für die Tests. Form der Antworten: Open-Meteo laut Dokumentation,
Bright Sky (DWD) laut echter Antwort vom 01.01.2027."""
import json, math, io, datetime as dt, threading, http.server, functools, pathlib, zlib, struct
from urllib.parse import urlparse, parse_qs
WURZEL = pathlib.Path(__file__).resolve().parent.parent

def stunden(von, tage): return [dt.datetime.combine(von + dt.timedelta(d), dt.time(h)) for d in range(tage) for h in range(24)]
def lage(z, heute, lat):
    """Ein Drehbuch: heute Regen, morgen früh Regen und ab 11 Uhr sonnig, übermorgen Schnee, danach kalt und klar, am 6. Tag Sturm."""
    d = (z.date() - heute).days; h = z.hour; w = dict(t=4 + 3*math.sin((h-9)/24*2*math.pi), p=5, mm=0., schnee=0., liegt=0., k=2, b=25, s=30 if 9 <= h <= 16 else 0)
    if d <= 0: w.update(p=75, mm=.8, k=61, s=0, b=38)
    if d == 1: w.update(**(dict(p=70, mm=.9, k=61, s=0) if h < 11 else dict(p=8, mm=0., k=1, s=50 if h < 17 else 0)))
    if d == 2: w.update(t=-2 + 1.5*math.sin((h-9)/24*2*math.pi), p=80, mm=.7, schnee=.49, liegt=.02 + h*.004, k=73, s=0)
    if d in (3, 4): w.update(t=-4 + 4*math.sin((h-9)/24*2*math.pi), p=3, liegt=.1, k=0, s=55 if 9 <= h <= 16 else 0)
    if d == 5: w.update(b=82, p=35, k=3, s=5 if 9 <= h <= 16 else 0)
    if lat > 51.7: w['t'] -= 4
    return w
def open_meteo(url, heute, ohne_sonne=False):
    q = parse_qs(urlparse(url).query); lat = [float(x) for x in q['latitude'][0].split(',')]; lon = [float(x) for x in q['longitude'][0].split(',')]; var = q['hourly'][0].split(',')
    if ohne_sonne and 'sunshine_duration' in var: return 400, {'error': True, 'reason': 'Cannot initialize SurfacePressureAndHeightVariable'}
    zeit = stunden(heute - dt.timedelta(int(q['past_days'][0])), int(q['past_days'][0]) + int(q['forecast_days'][0])); aus = []
    for a, o in zip(lat, lon):
        w = [lage(z, heute, a) for z in zeit]; f = {'temperature_2m': [round(x['t'], 1) for x in w], 'precipitation_probability': [x['p'] for x in w], 'precipitation': [x['mm'] for x in w], 'snowfall': [x['schnee'] for x in w], 'snow_depth': [x['liegt'] for x in w], 'weather_code': [x['k'] for x in w], 'wind_gusts_10m': [x['b'] + .4 for x in w], 'sunshine_duration': [x['s']*60. for x in w]}
        aus.append({'latitude': a, 'longitude': o, 'elevation': 412.0, 'utc_offset_seconds': 3600, 'timezone': 'Europe/Berlin', 'hourly': {'time': [z.strftime('%Y-%m-%dT%H:%M') for z in zeit], **{v: f[v] for v in var}}})
    return 200, aus if len(aus) > 1 else aus[0]
def bright_sky(url, heute, widerspruch=()):
    q = parse_qs(urlparse(url).query); lat = float(q['lat'][0]); a = dt.datetime.fromisoformat(q['date'][0]); b = dt.datetime.fromisoformat(q['last_date'][0]); l = []
    while a <= b:
        w = lage(a, heute, lat); wid = (a.date() - heute).days in widerspruch and a.hour >= 11
        p, mm = (60, .6) if wid else (w['p'], w['mm'])
        l.append({'timestamp': a.strftime('%Y-%m-%dT%H:%M:%S+01:00'), 'source_id': 1, 'precipitation': mm, 'pressure_msl': 1000.1, 'sunshine': w['s'], 'temperature': round(w['t'] + 1, 1), 'wind_speed': 12.0, 'cloud_cover': 90 if w['k'] > 2 else 30, 'visibility': 20000, 'wind_gust_speed': w['b'] - 3., 'condition': 'snow' if w['schnee'] else 'rain' if mm else 'dry', 'precipitation_probability': p if a >= dt.datetime.combine(heute, dt.time(5)) else None, 'icon': 'cloudy'}); a += dt.timedelta(hours=1)
    return 200, {'weather': l, 'sources': [{'id': 1, 'observation_type': 'forecast', 'lat': lat, 'lon': 7.0, 'height': 111.0, 'station_name': 'TEST', 'distance': 4000}]}
def warnungen(url, heute):
    q = parse_qs(urlparse(url).query)
    if float(q['lon'][0]) < 6.2: return 404, {'detail': 'Requested position is not covered by the DWD'}
    t = lambda d, h: dt.datetime.combine(heute + dt.timedelta(d), dt.time(h)).strftime('%Y-%m-%dT%H:%M:%S+01:00')
    return 200, {'alerts': [{'id': 1, 'effective': t(0, 1), 'onset': t(1, 9), 'expires': t(1, 20), 'severity': 'minor', 'status': 'actual', 'event_de': 'WINDBÖEN', 'description_de': 'Es treten Windböen mit Geschwindigkeiten um 55 km/h auf.'}, {'id': 2, 'effective': t(0, 1), 'onset': t(1, 9), 'expires': t(1, 20), 'severity': 'moderate', 'status': 'actual', 'event_de': 'SCHWERE STURMBÖEN', 'description_de': 'Es treten oberhalb 1000 m schwere Sturmböen auf.'}]}
def kachelbild(farbe=(214, 226, 190)): # einfarbige PNG-Kachel 256 x 256 mit Rand
    zeilen = b''.join(b'\0' + b''.join(bytes((150, 160, 140) if x in (0, 255) or y in (0, 255) else farbe) for x in range(256)) for y in range(256)); teil = lambda n, d: struct.pack('>I', len(d)) + n + d + struct.pack('>I', zlib.crc32(n + d))
    return b'\x89PNG\r\n\x1a\n' + teil(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 2, 0, 0, 0)) + teil(b'IDAT', zlib.compress(zeilen)) + teil(b'IEND', b'')
class Dienst(http.server.SimpleHTTPRequestHandler): # Dateien der App, wie GitHub Pages
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.gpx': 'application/gpx+xml', '.woff2': 'font/woff2'}
    def log_message(self, *a): pass
def server(ordner=WURZEL, griff=Dienst):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(griff, directory=str(ordner))); threading.Thread(target=s.serve_forever, daemon=True).start(); return s, f'http://127.0.0.1:{s.server_address[1]}/'
def kopf(**k): return {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', **k}
def verbinde(kontext, heute, kachel=None, zaehler=None, **opt):
    """Leitet alle fremden Adressen auf den Nachbau um. opt: aus=('open-meteo','brightsky','karte'), widerspruch, ohne_sonne"""
    bild = kachelbild(); z = zaehler if zaehler is not None else {}
    def antwort(route):
        u = route.request.url; h = urlparse(u).hostname; aus = opt.get('aus', ())
        art = 'open-meteo' if 'open-meteo' in h else 'brightsky' if 'brightsky' in h else 'karte'; z[art] = z.get(art, 0) + 1
        if art in aus: return route.abort()
        if art == 'open-meteo': s, j = open_meteo(u, heute, opt.get('ohne_sonne'))
        elif art == 'brightsky': s, j = warnungen(u, heute) if '/alerts' in u else bright_sky(u, heute, opt.get('widerspruch', ()))
        else:
            b = (kachel(u) if kachel else None) or bild; return route.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/png'}, body=b)
        route.fulfill(status=s, headers=kopf(), body=json.dumps(j))
    kontext.route(lambda u: not u.startswith('http://127.0.0.1') and u.startswith('http'), antwort); return z
