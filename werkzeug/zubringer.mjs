// Hängt den Fußweg vom empfohlenen Parkplatz an die Strecken, damit jeder Track am Auto beginnt und endet.
// Die Zeilen liefert werkzeug/strecke.html?zubringer=W1,W6, hier kommen sie als Textdatei an:
// node werkzeug/zubringer.mjs zeilen.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { polylinie, alsPolylinie, abstand, weg, laenge, hoehe, ort } from '../js/strecke.js';
const DATEN = n => fileURLToPath(new URL(`../daten/${n}.json`, import.meta.url)), lies = n => JSON.parse(readFileSync(DATEN(n), 'utf8'));
const touren = lies('touren'), strecken = lies('strecken'), zeilen = Object.groupBy(readFileSync(process.argv[2], 'utf8').trim().split('\n').map(z => JSON.parse(z)), z => touren.find(t => t.id === z.id).track);

// Ein Stück Weg: Punkte und eine Funktion, die an jeder Stelle die Höhe kennt
const zuweg = z => { const s = weg({ linie: z.l, h: z.h, schritt: 60 }); return { p: s.p, m: laenge(s), h: m => hoehe(s, m) }; };
const umgekehrt = s => ({ p: [...s.p].reverse(), m: s.m, h: m => s.h(s.m - m) });
const stueck = (st, von, bis) => ({ p: [ort(st, von), ...weg(st).p.filter((_, i) => st.m[i] > von && st.m[i] < bis), ort(st, bis)], m: bis - von, h: m => hoehe(st, von + m) });

for (const [id, zs] of Object.entries(zeilen)) {
  const st = strecken.find(s => s.id === id), t = touren.find(t => t.id === zs[0].id), auto = t.parken[0].pos, L = laenge(weg(st)), runde = t.route !== 'strecke';
  if (abstand(st.p[0], auto) < 15) { console.log(id.padEnd(4), 'beginnt schon am Parkplatz'); continue; }
  const [hin, heim = hin] = [...zs].sort((a, b) => a.m - b.m).map(zuweg), mitte = zs.length > 1 || !runde || zs[0].m < 1 ? [stueck(st, 0, L)] : [stueck(st, zs[0].m, L), stueck(st, 0, zs[0].m)];
  const teile = [hin, ...mitte, ...(runde ? [umgekehrt(heim)] : [])], p = polylinie(alsPolylinie(teile.flatMap(x => x.p))).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]);
  const neu = weg({ linie: alsPolylinie(p) }), N = laenge(neu), h = [], ganz = teile.reduce((a, x) => a + x.m, 0);
  const bei = m => { let r = m / N * ganz; for (const x of teile) { if (r <= x.m) return x.h(r); r -= x.m; } return teile.at(-1).h(teile.at(-1).m); };
  for (let m = 0; m < N; m += st.schritt) h.push(Math.round(bei(m))); h.push(Math.round(bei(N)));
  const sprung = Math.max(...neu.p.slice(1).map((q, i) => abstand(neu.p[i], q)));
  console.log(id.padEnd(4), `${st.km} → ${(N / 1000).toFixed(2)} km, Zuweg ${Math.round(hin.m)} m${heim === hin ? '' : ' und ' + Math.round(heim.m) + ' m'}, Enden ${Math.round(abstand(neu.p[0], neu.p.at(-1)))} m auseinander, längste Gerade ${Math.round(sprung)} m, Höhe ${Math.min(...h)} bis ${Math.max(...h)}`);
  for (const k of ['p', 'm']) delete st[k]; Object.assign(st, { km: +(N / 1000).toFixed(2), n: neu.p.length, h, linie: neu.linie, rund: runde });
}
writeFileSync(DATEN('strecken'), '[\n' + strecken.map(({ p, m, ...s }) => JSON.stringify(s)).join(',\n') + '\n]\n');
