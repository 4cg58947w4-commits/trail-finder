/* Ablage auf dem Gerät (IndexedDB „trail-finder“). Eigene Einträge verlassen das Gerät nur auf Wunsch:
   als Sicherungsdatei oder über den Abgleich mit einem privaten GitHub-Bereich.
     werte     Einstellungen, letzte Vorhersage
     eintraege je Tour: sterne, notiz, datum, fav, stand
     gpx       je Tour: eigener Track, stand
     bilder    je Bild: tour, zeit, bytes, typ (nach außen: blob)
     packen    je Tour: für unterwegs gespeicherte Adressen und Größe */
const NAME = 'trail-finder', FASSUNG = 1, LAGER = ['werte', 'eintraege', 'gpx', 'bilder', 'packen'];
let offen = null;
function db() {
  return offen ??= new Promise((ok, nein) => {
    const a = indexedDB.open(NAME, FASSUNG);
    a.onupgradeneeded = () => LAGER.forEach(l => a.result.objectStoreNames.contains(l) || a.result.createObjectStore(l));
    a.onsuccess = () => { const d = a.result; d.onversionchange = () => { d.close(); offen = null; }; d.onclose = () => offen = null; ok(d); };
    a.onerror = () => { offen = null; nein(a.error); };
  });
}
async function tu(lager, art, f, nochmal = true) {
  try {
    const d = await db();
    return await new Promise((ok, nein) => { const t = d.transaction(lager, art), a = f(t.objectStore(lager)); t.oncomplete = () => ok(a?.result); t.onerror = t.onabort = () => nein(t.error || a?.error || Error('Speichern abgebrochen')); });
  } catch (e) { // iOS kappt die Verbindung manchmal im Hintergrund: einmal neu öffnen
    if (nochmal && (e?.name === 'InvalidStateError' || e?.name === 'UnknownError' || /connection/i.test(e?.message || ''))) { offen = null; return tu(lager, art, f, false); } throw e;
  }
}
// Bilder liegen als Bytes in der Datenbank. Mit Blobs darin gibt es in Safari immer wieder Ärger, im privaten Modus gehen sie gar nicht
const hinein = async v => v?.blob ? { tour: v.tour, zeit: v.zeit, bytes: await v.blob.arrayBuffer(), typ: v.blob.type || 'image/jpeg' } : v;
const heraus = v => v?.bytes ? { tour: v.tour, zeit: v.zeit, blob: new Blob([v.bytes], { type: v.typ }) } : v;
export const hol = (lager, k) => tu(lager, 'readonly', s => s.get(k));
const EIGEN = ['eintraege', 'gpx', 'bilder'], hoerer = new Set(); // eigene Einträge: Änderungen interessieren den Abgleich
export const beiSchreiben = f => hoerer.add(f);
export async function leg(lager, k, v, still) { if (lager === 'bilder') v = await hinein(v); await tu(lager, 'readwrite', s => s.put(v, k)); if (!still && EIGEN.includes(lager)) hoerer.forEach(f => f()); }
export async function weg(lager, k, still) {
  await tu(lager, 'readwrite', s => s.delete(k)); if (still || !EIGEN.includes(lager)) return;
  const g = (await hol('werte', 'geloescht')) || {}; g[lager + '/' + k] = new Date().toISOString(); await tu('werte', 'readwrite', s => s.put(g, 'geloescht')); hoerer.forEach(f => f());
}
export async function alle(lager) { // {Schlüssel: Wert}
  const d = await db(); return new Promise((ok, nein) => { const o = {}, a = d.transaction(lager).objectStore(lager).openCursor(); a.onsuccess = () => { const c = a.result; if (!c) return ok(o); o[c.key] = lager === 'bilder' ? heraus(c.value) : c.value; c.continue(); }; a.onerror = () => nein(a.error); });
}
export const werte = { lies: k => hol('werte', k), schreib: (k, v) => leg('werte', k, v) };

// bittet das Gerät einmal, die Daten nicht von selbst zu löschen
let gebeten = false;
export function dauerhaft() { if (gebeten) return; gebeten = true; navigator.storage?.persist?.().catch(() => { }); }

/* ---------- Sicherung ---------- */
export const alsText = b => new Promise((ok, nein) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => nein(l.error); l.readAsDataURL(b); });
export const alsBlob = t => { const [kopf, daten] = t.split(','), b = atob(daten), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: /data:([^;]+)/.exec(kopf)?.[1] || 'image/jpeg' }); };
export async function sicherung() {
  const [eintraege, gpx, bilder] = await Promise.all(['eintraege', 'gpx', 'bilder'].map(alle)), fotos = {};
  for (const [k, b] of Object.entries(bilder)) fotos[k] = { tour: b.tour, zeit: b.zeit, daten: await alsText(b.blob) };
  return { app: 'Trail-Finder', art: 'sicherung', fassung: 1, zeit: new Date().toISOString(), eintraege, gpx, bilder: fotos };
}
export async function einspielen(s) { // vorhandene Einträge bleiben, wenn sie neuer sind
  if (s?.app !== 'Trail-Finder' || s.art !== 'sicherung') throw Error('Das ist keine Sicherung aus dem Trail-Finder.');
  let n = 0; const objekt = x => x && typeof x === 'object' ? x : {};
  for (const lager of ['eintraege', 'gpx']) { const da = await alle(lager); for (const [k, v] of Object.entries(objekt(s[lager]))) if (/^[WTM]\d{1,3}$/.test(k) && (!da[k] || (v.stand || '') > (da[k].stand || ''))) { await leg(lager, k, v); n++; } }
  const da = await alle('bilder'); for (const [k, v] of Object.entries(objekt(s.bilder))) if (!da[k] && /^data:image\//.test(v.daten || '')) { await leg('bilder', k, { tour: v.tour, zeit: v.zeit, blob: alsBlob(v.daten) }); n++; }
  return n;
}
