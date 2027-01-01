/* Touren für unterwegs: Kartenausschnitt entlang der Strecke und Fotos kommen in den festen Speicher „tf-unterwegs“.
   Der Service Worker liefert sie ohne Netz aus. Gespeichert wird nur die amtliche Karte (TopPlusOpen, dl-de/by-2-0). */
import { nebeneinander } from './hilfe.js';
import { weg, kachelnEntlang } from './strecke.js';
import * as sp from './speicher.js';
import { TOPO } from './karte.js';

const LAGER = 'tf-unterwegs', HOECHST = 700;
export let packen = {};
export async function beginnePacken() { packen = await sp.alle('packen').catch(() => ({})); return packen; }
const voll = u => new URL(u, document.baseURI).href;

export function adressen(t, st, fotos) {
  const p = st ? weg(st).p : umkreis(t.start, 1500); let k = [];
  for (const zbis of [17, 16, 15]) { k = [...kachelnEntlang(p, 9, 13, .8), ...kachelnEntlang(p, 14, zbis)]; if (k.length <= HOECHST) break; }
  return [...fotos.filter(f => f.f).map(f => voll('foto/' + f.f)), ...k.map(([z, x, y]) => TOPO.replace('{z}', z).replace('{y}', y).replace('{x}', x))];
}
function umkreis([lat, lon], r) { const a = r / 111200, b = r / (111320 * Math.cos(lat * Math.PI / 180)); return [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [lat + a * Math.sin(i * Math.PI / 4), lon + b * Math.cos(i * Math.PI / 4)]); }

export async function packe(t, st, fotos, fortschritt) {
  const l = adressen(t, st, fotos), c = await caches.open(LAGER); let n = 0, bytes = 0, fehlt = 0; sp.dauerhaft();
  await nebeneinander(l, 8, async u => {
    try {
      let a = await c.match(u); if (!a) { const r = await fetch(u); if (!r.ok) throw Error(r.status); a = new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || 'image/png' } }); await c.put(u, a.clone()); }
      bytes += (await a.blob()).size;
    } catch (e) { if (e?.name === 'QuotaExceededError') throw Error('Auf dem Gerät ist zu wenig Platz frei.'); fehlt++; }
    fortschritt?.(++n / l.length);
  });
  if (fehlt > l.length * .05) throw Error('Die Verbindung ist abgebrochen. Noch einmal tippen, es geht dort weiter.');
  packen[t.id] = { zeit: new Date().toISOString(), bytes, adressen: l }; await sp.leg('packen', t.id, packen[t.id]); return packen[t.id];
}
export async function entpacke(id) {
  const p = packen[id]; if (!p) return; delete packen[id]; await sp.weg('packen', id);
  const noch = new Set(Object.values(packen).flatMap(x => x.adressen)), c = await caches.open(LAGER); for (const u of p.adressen) if (!noch.has(u)) await c.delete(u);
}
// Haben Platzmangel oder eine andere App unter derselben Adresse den Speicher geleert, wird mit Netz nachgeladen
export async function pruefePacken(touren, strecke, fotos) {
  if (navigator.onLine === false || !window.caches) return 0; const c = await caches.open(LAGER); let n = 0;
  for (const [id, p] of Object.entries(packen)) {
    const probe = [p.adressen[0], p.adressen[p.adressen.length >> 1], p.adressen.at(-1)]; if ((await Promise.all(probe.map(u => c.match(u)))).every(Boolean)) continue;
    const t = touren.find(x => x.id === id); if (t) try { await packe(t, strecke(t), fotos(t)); n++; } catch { /* beim nächsten Start wieder */ }
  }
  return n;
}
