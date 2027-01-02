// Prüft Wetterregeln, Fahrplan, Geometrie, GPX und Zusammenführen. Aufruf: node --test "test/*.test.js"
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as w from '../js/wetter.js';
import * as g from '../js/strecke.js';
import { gpxDatei, gpxAdresse, gpxName } from '../js/gpx.js';
import { fuehreZusammen } from '../js/mischen.js';
import { iso, plusTage, ascii, neuer } from '../js/hilfe.js';
process.env.TZ = 'Europe/Berlin';
mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-01T07:20:00+01:00') }); // sonst hängt das Ergebnis davon ab, wann die Prüfung läuft
const lies = n => JSON.parse(readFileSync(new URL(`../daten/${n}.json`, import.meta.url), 'utf8'));
const T = lies('touren'), S = Object.fromEntries(lies('strecken').map(s => [s.id, s])), ORTE = lies('wetterorte'), FOTOS = lies('fotos');
const VON = '2027-01-01', TAG = '2027-01-02', tour = o => ({ id: 'W99', merkmale: ['Felsen'], regel: 'normal', monate: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], start: [50.5, 7], wetter: [50.5, 7, 500], dwd: 'ahr', land: 'DE', fahrtMin: 75, dauer: 240, pause: 60, ...o });
// Reihe aus einer Funktion (Tag ab VON, Stunde) => {t,p,mm,cm,sh,b,s,k}
const reihe = f => { const r = w.leereReihe(VON); for (let i = 0; i < r.t.length; i++) { const x = { t: 5, p: 5, mm: 0, cm: 0, sh: 0, b: 20, s: 0, k: 2, ...f(Math.floor(i / 24), i % 24) }; for (const k in x) r[k][i] = x[k]; } return r; };
const stufe = l => Math.max(0, ...l.map(x => x.n)), fen = f => w.fenster(reihe(f), TAG, 570, 870);

test('Open-Meteo wird in Stundenreihen übersetzt', () => {
  const r = w.ausOpenMeteo({ elevation: 526.4, hourly: { time: ['2027-01-01T00:00', '2027-01-02T12:00'], temperature_2m: [1.04, -2.26], precipitation_probability: [null, 55], precipitation: [0, 1.2], snowfall: [0, .84], snow_depth: [0, .12], weather_code: [3, 73], wind_gusts_10m: [20.2, 41.6], sunshine_duration: [0, 1800] } }, VON);
  assert.equal(r.hoehe, 526); assert.equal(r.t[0], 1); assert.equal(r.p[0], null); assert.deepEqual([r.t[36], r.p[36], r.mm[36], r.cm[36], r.sh[36], r.k[36], r.b[36], r.s[36]], [-2.3, 55, 1.2, .84, 12, 73, 42, 30]);
});
test('Bright Sky (echte Antwort vom 01.01.2027) wird übersetzt', () => {
  const a = { weather: [{ timestamp: '2027-01-02T12:00:00+01:00', source_id: 5545, precipitation: .3, sunshine: 0, temperature: -2.6, wind_speed: 31.5, cloud_cover: 100, visibility: 400, wind_gust_speed: 51.8, condition: 'snow', precipitation_probability: 72, icon: 'cloudy' }, { timestamp: '2027-01-02T13:00:00+01:00', precipitation: 0, sunshine: 14, temperature: 2.9, cloud_cover: 15, wind_gust_speed: 33.3, condition: 'dry', precipitation_probability: 11 }], sources: [{ id: 5545, observation_type: 'forecast', height: 839, station_name: 'K.ASTEN', distance: 612 }] };
  const r = w.ausBrightSky(a, w.leereReihe(VON)); assert.equal(r.hoehe, 839); assert.deepEqual([r.t[36], r.p[36], r.mm[36], r.cm[36], r.b[36], r.k[36]], [-2.6, 72, .3, .21, 52, 71]); assert.equal(r.k[37], 0); assert.equal(w.symbol(r.k[36]), 'schnee');
});
test('Fenster: Regen vor dem Start zählt nicht, die Nacht wird getrennt geführt', () => {
  const f = fen((d, h) => d === 1 && h <= 9 ? { p: 90, mm: 1 } : d === 1 && h === 12 ? { s: 45 } : {}); assert.equal(f.p, 5); assert.equal(f.mm, 0); assert.equal(f.s, 45); assert.ok(f.nacht.mm >= 9); assert.equal(f.art, 'regen');
});
test('Niederschlagsart: Schnee, Schneeregen, Regen', () => {
  assert.equal(fen(() => ({ t: -1, p: 80, mm: 1, cm: .7 })).art, 'schnee'); assert.equal(fen(() => ({ t: 1, p: 80, mm: 1, cm: .35 })).art, 'schneeregen'); assert.equal(fen(() => ({ t: 6, p: 80, mm: 1 })).art, 'regen'); assert.equal(fen(() => ({ t: -3, p: 30 })).art, 'schnee');
});
test('Regeln: Regen und Wind raten ab, Schneefall auf normalen Wegen nicht', () => {
  const regen = fen(() => ({ p: 60, mm: .5 })), schnee = fen((d, h) => ({ t: -3, p: 90, mm: .5, cm: .35 })), wind = fen(() => ({ b: 62 })), kaum = fen(() => ({ p: 45 }));
  assert.equal(stufe(w.bewerte(tour(), regen)), 2); assert.equal(stufe(w.bewerte(tour(), schnee)), 0); assert.equal(stufe(w.bewerte(tour({ regel: 'trocken' }), schnee)), 2); assert.equal(stufe(w.bewerte(tour(), kaum)), 1);
  assert.equal(stufe(w.bewerte(tour(), wind)), 1); assert.equal(stufe(w.bewerte(tour({ merkmale: ['Grat'] }), wind)), 2); assert.equal(stufe(w.bewerte(tour({ regel: 'gipfel', merkmale: ['Gipfel'] }), fen(() => ({ b: 38 })))), 1);
});
test('Regeln: Nässe und Frost in der Nacht heißt Eis auf dem Klettersteig', () => {
  const eis = fen((d, h) => d === 0 && h > 19 ? { t: -1, mm: .4, p: 70 } : d === 1 && h < 8 ? { t: -3 } : { t: 2 }); assert.equal(stufe(w.bewerte(tour({ regel: 'eis' }), eis)), 2); assert.equal(stufe(w.bewerte(tour({ regel: 'grat' }), eis)), 1); assert.equal(stufe(w.bewerte(tour(), eis)), 0);
  const knapp = fen(() => ({ t: 1 })); assert.equal(stufe(w.bewerte(tour({ regel: 'eis' }), knapp)), 1); assert.equal(stufe(w.bewerte(tour(), knapp)), 0);
  const liegt = fen(() => ({ t: 1, sh: 6 })); assert.equal(stufe(w.bewerte(tour({ regel: 'trocken' }), liegt)), 2); assert.equal(stufe(w.bewerte(tour(), liegt)), 0);
});
test('Regeln: Bach nach viel Regen, Schnee auf Biketrails', () => {
  const viel = fen((d, h) => d === 0 ? { t: 8, mm: .8, p: 90 } : { t: 8 }); assert.equal(stufe(w.bewerte(tour({ merkmale: ['Klamm'] }), viel)), 1); assert.equal(stufe(w.bewerte(tour(), viel)), 0);
  const schnee = fen(() => ({ t: -2, sh: 9 })); assert.equal(stufe(w.bewerte(tour({ sport: 'bike' }), schnee)), 1); assert.equal(stufe(w.bewerte(tour({ sport: 'trail' }), schnee)), 0);
});
test('Zwei Quellen: Widerspruch beim Regen wird „mit Vorsicht“, beim Wind zählt der stärkere', () => {
  const regen = [{ k: 'regen', n: 2, txt: 'Regenrisiko 60 %' }]; assert.deepEqual(w.zusammen([], regen), [{ k: 'regen', n: 1, txt: 'Regenrisiko 60 %, nur laut DWD' }]); assert.equal(w.zusammen(regen, []).at(0).txt, 'Regenrisiko 60 %, nur laut Open-Meteo'); assert.equal(stufe(w.zusammen(regen, regen)), 2);
  assert.equal(stufe(w.zusammen([{ k: 'boe', n: 2, txt: 'x' }], [])), 2); assert.equal(w.zusammen([], [{ k: 'boe', n: 2, txt: 'Böen 60 km/h' }])[0].txt, 'Böen 60 km/h laut DWD');
});
test('Fahrplan: Start rückt hinter den Regen, bleibt aber vor Sonnenuntergang', () => {
  const t = tour({ dauer: 180, pause: 30, fahrtMin: 60 }); w._setze({ orte: ORTE, dwd: {}, warnungen: {}, om: { '50.5,7': reihe((d, h) => d === 1 && h <= 11 ? { p: 85, mm: 1 } : { s: h > 11 && h < 16 ? 40 : 0 }) } });
  const u = w.urteil(t, TAG); assert.equal(u.n, 0); assert.ok(u.plan.verschoben); assert.ok(u.plan.start >= 660 && u.plan.start <= 690, 'Start ' + u.plan.start); assert.ok(u.plan.auto <= u.plan.unter - 60 + 5); assert.equal(u.plan.daheim, u.plan.auto + 60); assert.ok(u.plan.los <= u.plan.spaetestens);
  const lang = w.urteil(tour({ id: 'W98', dauer: 420 }), TAG); assert.equal(lang.n, 2); // zu lang, um auszuweichen
});
test('Abfahrt nie nach der spätesten Abfahrt, für alle Touren und das ganze Jahr', () => { w._setze({ om: {}, dwd: {}, warnungen: {} }); for (const t of T) { t.pause = 30; for (let i = 0; i < 365; i += 9) { const p = w.urteil(t, plusTage('2028-01-01', i)).plan; if (!p.zuLang) assert.ok(p.los <= p.spaetestens, `${t.id} ${i}: ${p.los} ${p.spaetestens}`); } } });
test('Heute: zu spät zum Losfahren', () => {
  const t = tour({ dauer: 300 }), r = w.rahmen(t, '2027-01-02', new Date('2027-01-02T11:30:00+01:00')); assert.ok(r.zuSpaet); assert.ok(!w.rahmen(t, '2027-01-02', new Date('2027-01-02T07:00:00+01:00')).zuSpaet); assert.ok(!w.rahmen(t, '2027-01-03', new Date('2027-01-02T20:00:00+01:00')).zuSpaet);
  const lang = tour({ dauer: 390, pause: 60, fahrtMin: 60 }); assert.ok(w.rahmen(lang, TAG, new Date('2027-01-02T09:00:00+01:00')).zuSpaet); assert.ok(!w.rahmen(lang, TAG, new Date('2027-01-02T05:30:00+01:00')).zuSpaet); // zu lang für den Tag: dann zählt der Sonnenaufgang
});
test('Tageslicht: lange Touren sind im Winter „mit Vorsicht“, im Sommer nicht', () => {
  const t = tour({ id: 'W94', dauer: 390, pause: 60 }); w._setze({ orte: ORTE, om: { '50.5,7': reihe(() => ({ t: 5 })) }, dwd: {}, warnungen: {} }); const u = w.urteil(t, TAG), rest = u.plan.unter - u.plan.auto;
  assert.equal(u.n, 1); assert.equal(u.g[0].txt, 'Tageslicht wird knapp'); assert.ok(rest > 0 && rest < 60, 'Rest ' + rest); assert.equal(w.urteil(tour({ id: 'W93', dauer: 480, pause: 60 }), TAG).g[0].txt, 'länger als das Tageslicht'); assert.equal(w.urteil(tour({ id: 'W92', dauer: 240, pause: 60 }), TAG).n, 0);
  w._setze({ om: {} }); assert.equal(w.urteil(t, TAG).n, null); assert.equal(w.urteil(t, TAG).g.length, 1); assert.equal(w.urteil(t, '2027-06-12').g.length, 0);
});
test('Sonnenzeiten in Altenahr am 2. Januar stimmen auf wenige Minuten', () => { const [a, u] = w.sonne([50.515, 6.987], TAG); assert.ok(Math.abs(a - (8 * 60 + 33)) < 6, 'Aufgang ' + a); assert.ok(Math.abs(u - (16 * 60 + 40)) < 6, 'Untergang ' + u); });
test('Saison und Öffnungszeiten raten auch ohne Wetter ab', () => { w._setze({ om: {}, dwd: {}, warnungen: {} }); assert.equal(w.urteil(tour({ id: 'W97', monate: [5] }), TAG).n, 2); assert.equal(w.urteil(tour({ id: 'W96' }), TAG).n, null); });
test('Amtliche Warnung zählt nur im Zeitfenster und auf der Höhe der Tour', () => {
  const t = tour({ id: 'W95', merkmale: ['Grat'] }), x = { art: 'STURMBÖEN', stufe: 'moderate', von: '2027-01-02T10:00:00+01:00', bis: '2027-01-02T15:00:00+01:00', text: 'Es treten oberhalb 600 m Sturmböen auf.' };
  w._setze({ om: {}, warnungen: { W95: { zeit: 0, liste: [x] } } }); assert.equal(w.warnungenFuer(t, TAG, 570, 870).length, 0); // Tour liegt auf 500 m
  w._setze({ warnungen: { W95: { zeit: 0, liste: [{ ...x, text: 'Es treten Sturmböen auf.' }] } } }); const l = w.warnungenFuer(t, TAG, 570, 870); assert.equal(l[0].n, 2); assert.equal(l[0].titel, 'Sturmböen'); assert.equal(w.warnungenFuer(t, '2027-01-03', 570, 870).length, 0);
});

test('Strecken: Polyline hin und zurück, Länge passt zum Verzeichnis', () => { for (const s of Object.values(S)) { g.weg(s); assert.equal(g.alsPolylinie(s.p), s.linie); assert.ok(Math.abs(g.laenge(s) / 1000 - s.km) < s.km * .03, `${s.id}: ${g.laenge(s)} statt ${s.km}`); } });
test('Standort auf der Strecke', () => { const s = g.weg(S.W1), i = 300, n = g.naechster(s, s.p[i]); assert.ok(n.ab < 1); assert.ok(Math.abs(n.m - s.m[i]) < 200 || n.ab < 1); assert.ok(g.naechster(s, [s.p[i][0] + .01, s.p[i][1]]).ab > 50); assert.ok(g.aufstieg(s) > 300); assert.ok(g.aufstieg(s, g.laenge(s) / 2) < g.aufstieg(s)); });
test('Kartenkacheln: bekannte Kachel bei Köln-Sürth, Umfang je Tour überschaubar', () => { assert.deepEqual(g.kachel([50.862, 7.0], 13).map(Math.floor), [4255, 2747]); for (const s of Object.values(S)) assert.ok(g.kachelnEntlang(g.weg(s).p, 9, 15).length < 400, s.id); });
test('GPX-Dateien liegen fertig im Repository und sind aktuell', () => { for (const t of T) { const s = S[t.track]; if (!s) continue; const ort = new URL('../' + gpxAdresse(t), import.meta.url); assert.ok(existsSync(ort), gpxAdresse(t)); assert.equal(readFileSync(ort, 'utf8'), gpxDatei(t, s), t.id + ': node werkzeug/gpx.mjs laufen lassen'); assert.match(gpxName(t), /^[\w .-]+\.gpx$/); } });
test('Touren sind vollständig', () => {
  assert.equal(new Set(T.map(t => t.id)).size, T.length);
  for (const t of T) { for (const k of ['name', 'gebiet', 'kurz', 'technik', 'startort', 'regel', 'wann']) assert.ok(t[k], `${t.id}: ${k}`); assert.ok(ORTE[t.dwd], t.id); assert.ok(['trocken', 'eis', 'grat', 'gipfel', 'normal'].includes(t.regel)); assert.ok(t.start[0] > 47 && t.start[0] < 53 && t.start[1] > 4 && t.start[1] < 12); assert.ok(t.stufe >= 1 && t.stufe <= 5); if (t.track) assert.ok(S[t.track], t.id); for (const [, u] of t.links) assert.match(u, /^https:\/\//); }
  for (const f of FOTOS) { assert.ok(existsSync(new URL('../foto/' + f.f, import.meta.url)) && existsSync(new URL('../foto/klein/' + f.f, import.meta.url)), f.f); assert.ok(f.a && f.l && f.u); }
});
test('Versionen vergleichen', () => {
  assert.ok(neuer('1.2.0', '1.1.9')); assert.ok(neuer('1.10.0', '1.9.2')); assert.ok(neuer('2.0.0', '1.99.99')); assert.ok(!neuer('1.2.0', '1.2.0')); assert.ok(!neuer('1.1.9', '1.2.0')); assert.ok(!neuer('', '1.2.0'));
});
test('Jede Tour nennt Routenart und mindestens einen Parkplatz', () => { // Pflicht für jede neue Strecke, siehe README
  for (const t of T) {
    assert.ok(['runde', 'hinzurueck', 'park', 'strecke'].includes(t.route), `${t.id}: route`); assert.equal(t.route === 'strecke', !!t.zurueck, `${t.id}: zurueck gehört genau zu „strecke“`);
    assert.ok(t.parken?.length >= 1, `${t.id}: Parkplatz fehlt`);
    for (const p of t.parken) { assert.ok(p.name && typeof p.preis === 'string', `${t.id}: Name und Gebühr`); assert.match(p.osm, /^(way|node|relation)\/\d+$/, t.id); assert.ok(g.abstand(p.pos, t.start) < 12000, `${t.id}: ${p.name} liegt zu weit weg`); }
    assert.ok(g.abstand(t.parken[0].pos, t.start) < 1500, `${t.id}: empfohlener Parkplatz ${Math.round(g.abstand(t.parken[0].pos, t.start))} m vom Start`);
  }
});
test('Runden beginnen und enden mit dem Track am empfohlenen Parkplatz', () => {
  for (const t of T) { const s = S[t.track]; if (!s || t.route === 'park') continue; const p = g.weg(s).p, auto = t.parken[0].pos; assert.ok(g.abstand(p[0], auto) < 30, `${t.id}: Anfang`); assert.equal(g.abstand(p.at(-1), auto) < 30, t.route !== 'strecke', `${t.id}: Ende`); assert.equal(!!s.rund, t.route !== 'strecke', `${t.id}: rund`); }
});
test('Zusammenführen: der jüngere Eintrag gewinnt, Gelöschtes bleibt weg', () => {
  const a = { eintraege: { W1: { sterne: 5, stand: '2027-01-02T10' }, W2: { sterne: 1, stand: '2027-01-01T10' } }, bilder: { b1: { tour: 'W1', zeit: '2027-01-01T09' } }, geloescht: { 'gpx/W3': '2027-01-03T10' } }, b = { eintraege: { W1: { sterne: 3, stand: '2027-01-01T10' }, W2: { sterne: 4, stand: '2027-01-02T10' } }, gpx: { W3: { linie: 'x', stand: '2027-01-02T10' }, W4: { linie: 'y', stand: '2027-01-02T10' } } };
  const r = fuehreZusammen(a, b); assert.equal(r.eintraege.W1.sterne, 5); assert.equal(r.eintraege.W2.sterne, 4); assert.ok(!r.gpx.W3); assert.ok(r.gpx.W4); assert.ok(r.bilder.b1); assert.deepEqual(fuehreZusammen(b, a), fuehreZusammen(a, b));
});
test('Helfer', () => { assert.equal(plusTage('2027-02-28', 1), '2027-03-01'); assert.equal(iso(new Date(2027, 0, 1)), '2027-01-01'); assert.equal(ascii('Müllerthal – „Straße“'), 'Muellerthal Strasse'); });
