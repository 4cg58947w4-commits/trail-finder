// GPX bauen und lesen. Ohne Zugriff auf die Seite, bis auf gpxLesen (DOMParser).
import { ascii } from './hilfe.js';
import { weg, hoehe, abstand, alsPolylinie, ausduennen } from './strecke.js';

const xml = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
export const gpxName = t => ascii(t.id + ' ' + t.name) + '.gpx';
export const gpxAdresse = t => 'gpx/' + t.id.toLowerCase() + '-' + ascii(t.name).toLowerCase().replace(/[ .]+/g, '-') + '.gpx'; // fertige Datei im Repository

export function gpxDatei(t, strecke) {
  const st = weg(strecke), art = { wandern: 'hiking', trail: 'running', bike: 'mountain_biking' }[t.sport];
  const pk = st.p.map((q, i) => { const e = hoehe(st, st.m[i]); return `<trkpt lat="${q[0].toFixed(6)}" lon="${q[1].toFixed(6)}">${e == null ? '' : `<ele>${e.toFixed(1)}</ele>`}</trkpt>`; });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Trail-Finder" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${xml(t.name)}</name><desc>${xml(t.kurz)}</desc>${st.art === 'eigen' ? '' : '<copyright author="OpenStreetMap-Mitwirkende"><year>2026</year><license>https://www.openstreetmap.org/copyright</license></copyright>'}</metadata>\n<trk><name>${xml(ascii(t.id + ' ' + t.name))}</name><type>${art}</type><trkseg>\n${pk.join('\n')}\n</trkseg></trk>\n</gpx>\n`;
}

export async function gpxLesen(f) { // eigene Datei aus Komoot, Outdooractive, Garmin …
  const x = new DOMParser().parseFromString(await f.text(), 'application/xml');
  let q = [...x.getElementsByTagNameNS('*', 'trkpt')]; if (!q.length) q = [...x.getElementsByTagNameNS('*', 'rtept')];
  const p = q.map(e => [+e.getAttribute('lat'), +e.getAttribute('lon'), parseFloat(e.getElementsByTagNameNS('*', 'ele')[0]?.textContent)]).filter(e => isFinite(e[0]) && isFinite(e[1]) && Math.abs(e[0]) <= 90);
  if (p.length < 2) throw Error('In der Datei steckt kein Track.');
  const m = [0]; for (let i = 1; i < p.length; i++) m.push(m[i - 1] + abstand(p[i - 1], p[i]));
  const L = m.at(-1), sch = Math.max(50, Math.ceil(L / 200)), h = [];
  if (p.filter(e => isFinite(e[2])).length > p.length * .9) { let i = 0; for (let d = 0; d < L + sch; d += sch) { const z = Math.min(d, L); while (i < m.length - 2 && m[i + 1] < z) i++; h.push(Math.round(isFinite(p[i + 1][2]) ? p[i + 1][2] : p[i][2])); } }
  return { name: f.name.slice(0, 80), linie: alsPolylinie(ausduennen(p, 3)), km: Math.round(L / 10) / 100, schritt: sch, h: h.every(isFinite) ? h : [], rund: abstand(p[0], p.at(-1)) < 150, art: 'eigen' };
}

// ZIP ohne Kompression, für alle Tracks auf einmal
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function zip(dateien) {
  const enc = new TextEncoder, teile = [], zentral = [], d = new Date; let ort = 0;
  const zeit = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, tag = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  const kopf = (sig, felder) => { const a = new Uint8Array(felder.reduce((x, [n]) => x + n, 4)), v = new DataView(a.buffer); v.setUint32(0, sig, true); let o = 4; for (const [n, w] of felder) { if (n === 2) v.setUint16(o, w, true); else v.setUint32(o, w, true); o += n; } return a; };
  for (const [name, text] of dateien) {
    const n = enc.encode(name), b = enc.encode(text); let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const f = [[2, 20], [2, 0x800], [2, 0], [2, zeit], [2, tag], [4, c], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    teile.push(kopf(0x04034b50, f), n, b); zentral.push(kopf(0x02014b50, [[2, 20], ...f, [2, 0], [2, 0], [2, 0], [4, 0], [4, ort]]), n); ort += 30 + n.length + b.length;
  }
  const lang = zentral.reduce((x, a) => x + a.length, 0), z = dateien.length;
  return new Blob([...teile, ...zentral, kopf(0x06054b50, [[2, 0], [2, 0], [2, z], [2, z], [4, lang], [4, ort], [2, 0]])], { type: 'application/zip' });
}
