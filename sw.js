/* Service Worker: hält die App auf dem Gerät, damit sie ohne Netz startet, und merkt sich Fotos und Kartenkacheln.
   FASSUNG und TEILE schreibt werkzeug/fassung.mjs, nicht von Hand ändern.
   Unter derselben Adresse laufen auch andere Apps: Hier werden nur Speicher angefasst, die mit „tf-“ beginnen. */
const FASSUNG = '1.2.0', TEILE = ["./","stil.css","manifest.webmanifest","lib/leaflet.css","lib/leaflet.js","js/abgleich.js","js/app.js","js/dom.js","js/fassung.js","js/gpx.js","js/hilfe.js","js/karte.js","js/mehr.js","js/mischen.js","js/speicher.js","js/strecke.js","js/unterwegs.js","js/version.js","js/wetter.js","daten/fotos.json","daten/strecken.json","daten/touren.json","daten/wetterorte.json","schrift/barlow-condensed-latin-600-normal.woff2","schrift/barlow-condensed-latin-700-normal.woff2","schrift/barlow-latin-400-normal.woff2","schrift/barlow-latin-500-normal.woff2","schrift/barlow-latin-600-normal.woff2","symbol/apple-touch-icon.png","symbol/berg.svg","symbol/favicon-32.png","symbol/icon-192.png","symbol/icon-512.png","symbol/maskable-512.png","foto/klein/m1-1.webp","foto/klein/m10-1.webp","foto/klein/m11-1.webp","foto/klein/m2-1.webp","foto/klein/m4-1.webp","foto/klein/m5-1.webp","foto/klein/m6-1.webp","foto/klein/m7-1.webp","foto/klein/m8-1.webp","foto/klein/m9-1.webp","foto/klein/t1-1.webp","foto/klein/t2-1.webp","foto/klein/t4-1.webp","foto/klein/t5-1.webp","foto/klein/t7-1.webp","foto/klein/t8-1.webp","foto/klein/w1-1.webp","foto/klein/w10-1.webp","foto/klein/w11-1.webp","foto/klein/w12-1.webp","foto/klein/w13-1.webp","foto/klein/w14-1.webp","foto/klein/w15-1.webp","foto/klein/w16-1.webp","foto/klein/w17-1.webp","foto/klein/w18-1.webp","foto/klein/w19-1.webp","foto/klein/w2-1.webp","foto/klein/w3-1.webp","foto/klein/w4-1.webp","foto/klein/w5-1.webp","foto/klein/w6-1.webp","foto/klein/w7-1.webp","foto/klein/w8-1.webp","foto/klein/w9-1.webp"];
const HUELLE = 'tf-huelle-' + FASSUNG, FOTOS = 'tf-fotos', KARTE = 'tf-karte', FEST = 'tf-unterwegs', KACHELN = 1500, TAGE30 = 30 * 864e5;
const BASIS = new URL('./', self.location), KARTENWIRTE = /(^|\.)(geodatenzentrum\.de|tile\.opentopomap\.org|tile\.waymarkedtrails\.org)$/;

async function fuelle(nurFehlende) { // lädt die Teile der App, beim Nachsehen nur die, die fehlen
  const c = await caches.open(HUELLE), fehlt = []; for (const t of TEILE) if (!nurFehlende || !(await c.match(t))) fehlt.push(t);
  await c.addAll(fehlt.map(t => new Request(t, { cache: 'reload' })));
}
self.addEventListener('install', e => e.waitUntil(fuelle(false)));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('tf-huelle-') && k !== HUELLE) await caches.delete(k); await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'uebernehmen') self.skipWaiting(); if (e.data === 'pruefen') e.waitUntil(fuelle(true).catch(() => { })); });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (KARTENWIRTE.test(u.hostname)) { e.respondWith(kachel(r, u)); return; }
  if (u.origin !== BASIS.origin || !u.pathname.startsWith(BASIS.pathname) || u.pathname.startsWith(BASIS.pathname + 'api/')) return;
  if (r.mode === 'navigate' && (u.pathname === BASIS.pathname || u.pathname === BASIS.pathname + 'index.html')) e.respondWith(huelle('./', r));
  else if (u.pathname.startsWith(BASIS.pathname + 'foto/')) e.respondWith(foto(r)); else e.respondWith(huelle(r, r));
});
async function huelle(schluessel, r) { return (await (await caches.open(HUELLE)).match(schluessel, { ignoreSearch: true })) || fetch(r); }
async function foto(r) { // Fotos ändern sich nie, ein neues Foto hat einen neuen Namen
  const da = (await (await caches.open(FEST)).match(r.url)) || (await (await caches.open(HUELLE)).match(r.url)) || (await (await caches.open(FOTOS)).match(r.url)); if (da) return da;
  const a = await fetch(r); if (a.ok && a.status === 200) { const c = await caches.open(FOTOS); await c.put(r.url, a.clone()).catch(() => { }); } return a;
}
const geht = new Map(); let seitPutz = 0; // geht: erlaubt der Kartenserver Abrufe, deren Inhalt man messen darf?
async function kachel(r, u) {
  const k = r.url.replace(/^https:\/\/[abc]\.tile\./, 'https://a.tile.'), fest = await (await caches.open(FEST)).match(k); if (fest) return fest;
  const c = await caches.open(KARTE), da = await c.match(k); if (da && Date.now() - +(da.headers.get('x-tf-zeit') || Date.now()) < TAGE30) return da;
  try {
    let a; if (geht.get(u.hostname) !== false) try { a = await fetch(r.url, { mode: 'cors', credentials: 'omit' }); geht.set(u.hostname, true); } catch (f) { if (geht.get(u.hostname)) throw f; }
    if (!a) { a = await fetch(r); geht.set(u.hostname, false); return a; }
    if (a.ok) { const b = await a.blob(), neu = () => new Response(b, { headers: { 'Content-Type': b.type || 'image/png', 'x-tf-zeit': String(Date.now()) } }); c.put(k, neu()).then(() => putze(c)).catch(() => { }); return neu(); } return da || a;
  } catch (f) { if (da) return da; throw f; }
}
async function putze(c) { if (++seitPutz % 60) return; const l = await c.keys(); if (l.length > KACHELN) for (const x of l.slice(0, l.length - KACHELN + 200)) await c.delete(x); }
