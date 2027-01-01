// Geometrie der Strecken: Verlauf, Entfernungen, Höhen, Kartenkacheln. Ohne Zugriff auf die Seite.
import { grenze } from './hilfe.js';

// Google-Polyline mit Genauigkeit 5
export function polylinie(txt) {
  const o = []; let i = 0, a = 0, b = 0;
  const zug = () => { let n = 0, k = 0, c; do { c = txt.charCodeAt(i++) - 63; n |= (c & 31) << k; k += 5; } while (c >= 32); return n & 1 ? ~(n >> 1) : n >> 1; };
  while (i < txt.length) { a += zug(); b += zug(); o.push([a / 1e5, b / 1e5]); }
  return o;
}
export function alsPolylinie(p) {
  let o = '', x = 0, y = 0;
  const zug = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); };
  for (const [a, b] of p) { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); zug(A - x); zug(B - y); x = A; y = B; }
  return o;
}

export const abstand = (p, q) => Math.hypot((q[1] - p[1]) * 111320 * Math.cos(p[0] * Math.PI / 180), (q[0] - p[0]) * 111200);

// ergänzt Punkte (p) und laufende Entfernung in Metern (m), einmal berechnet
export function weg(st) {
  if (!st.p) { st.p = polylinie(st.linie); st.m = [0]; for (let i = 1; i < st.p.length; i++) st.m.push(st.m[i - 1] + abstand(st.p[i - 1], st.p[i])); }
  return st;
}
export const laenge = st => weg(st).m.at(-1);
export function hoehe(st, m) {
  if (!st.h?.length) return null;
  const L = laenge(st), n = st.h.length - 1, i = Math.min(n - 1, Math.floor(m / st.schritt)), a = i * st.schritt, b = Math.min(L, a + st.schritt);
  return st.h[i] + (st.h[i + 1] - st.h[i]) * grenze((m - a) / Math.max(1, b - a), 0, 1);
}
export function ort(st, m) {
  const { p, m: w } = weg(st); let i = w.findIndex(x => x >= m); if (i < 0) i = w.length - 1; if (i < 1) return p[0];
  const f = (m - w[i - 1]) / Math.max(.01, w[i] - w[i - 1]); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f];
}

// nächster Punkt auf der Strecke: {m: Entfernung vom Start, ab: Abstand zur Strecke}. Liegen zwei Stellen
// gleich nah (Hin- und Rückweg), zählt die, die zur letzten bekannten Stelle passt.
export function naechster(st, ll, zuletzt = null) {
  const { p, m } = weg(st), c = Math.cos(ll[0] * Math.PI / 180), X = q => [(q[1] - ll[1]) * 111320 * c, (q[0] - ll[0]) * 111200]; let best = null;
  const treffer = [];
  for (let i = 1; i < p.length; i++) {
    const a = X(p[i - 1]), b = X(p[i]), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, f = l ? grenze(-(a[0] * dx + a[1] * dy) / l, 0, 1) : 0;
    const t = { ab: Math.hypot(a[0] + f * dx, a[1] + f * dy), m: m[i - 1] + (m[i] - m[i - 1]) * f };
    if (!best || t.ab < best.ab) best = t; treffer.push(t);
  }
  if (zuletzt == null) return best;
  return treffer.filter(t => t.ab < best.ab + 15).reduce((a, b) => Math.abs(b.m - zuletzt) < Math.abs(a.m - zuletzt) ? b : a, best);
}
// Höhenmeter im Aufstieg zwischen zwei Stellen
export function aufstieg(st, von = 0, bis = Infinity) {
  if (!st.h?.length) return null; let s = 0;
  for (let i = 1; i < st.h.length; i++) if (i * st.schritt > von && (i - 1) * st.schritt < bis) s += Math.max(0, st.h[i] - st.h[i - 1]);
  return s;
}

// Douglas-Peucker, tol in Metern
export function ausduennen(p, tol) {
  const da = new Uint8Array(p.length); da[0] = da[p.length - 1] = 1; const st = [[0, p.length - 1]], c = Math.cos(p[0][0] * Math.PI / 180);
  while (st.length) {
    const [a, b] = st.pop(), ax = p[a][1] * 111320 * c, ay = p[a][0] * 111200, dx = p[b][1] * 111320 * c - ax, dy = p[b][0] * 111200 - ay, l = dx * dx + dy * dy; let w = tol * tol, k = 0;
    for (let i = a + 1; i < b; i++) { const x = p[i][1] * 111320 * c - ax, y = p[i][0] * 111200 - ay, f = l ? grenze((x * dx + y * dy) / l, 0, 1) : 0, q = (x - f * dx) ** 2 + (y - f * dy) ** 2; if (q > w) { w = q; k = i; } }
    if (k) { da[k] = 1; st.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => da[i]);
}

// Kachelnummern [z,x,y] entlang einer Strecke, mit Rand, für die Karte ohne Netz
export const kachel = ([lat, lon], z) => { const n = 2 ** z, s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * n, (1 - Math.log((1 + s) / (1 - s)) / (2 * Math.PI)) / 2 * n]; };
export function kachelnEntlang(p, zvon, zbis, rand = .45) {
  const aus = new Set();
  for (let z = zvon; z <= zbis; z++) {
    let alt = null;
    for (const q of p) {
      const k = kachel(q, z), n = alt ? Math.max(1, Math.ceil(Math.hypot(k[0] - alt[0], k[1] - alt[1]) / .3)) : 1;
      for (let i = 1; i <= n; i++) {
        const x = alt ? alt[0] + (k[0] - alt[0]) * i / n : k[0], y = alt ? alt[1] + (k[1] - alt[1]) * i / n : k[1];
        for (const dx of [-rand, 0, rand]) for (const dy of [-rand, 0, rand]) aus.add(z + '/' + Math.floor(x + dx) + '/' + Math.floor(y + dy));
      }
      alt = k;
    }
  }
  return [...aus].map(t => t.split('/').map(Number));
}
