/* Wetter: wird beim Öffnen der App direkt bei den Wetterdiensten geholt und auf das Zeitfenster jeder Tour gerechnet.
   Hauptquelle ist Open-Meteo für den höchsten Punkt der Tour (ein Abruf für alle Touren). Die Vorhersage des
   Deutschen Wetterdienstes (über Bright Sky) prüft die Kandidaten des gewählten Tages gegen und springt ein,
   wenn Open-Meteo ausfällt. Ohne Netz gilt die zuletzt geladene Vorhersage. */
import { iso, plusTage, ausIso, zahl, grenze, holJson, nebeneinander } from './hilfe.js';

const OPENMETEO = 'https://api.open-meteo.com/v1/forecast', BRIGHTSKY = 'https://api.brightsky.dev/';
export const TAGE = 8, FRISCH = 60 * 60e3, ALT = 12 * 60 * 60e3;
const N = (TAGE + 1) * 24;                                     // gestern bis heute in einer Woche, stündlich
export const GRENZEN = { regen: 40, boe: 50 };                 // Regenrisiko in %, Böen in km/h
export const stand = { om: 0, dwd: 0, laedt: false, fehler: '', grund: '' }; // grund: letzte Fehlermeldung, steht im Blatt „Mehr“

let ORTE = {}, om = {}, dwd = {}, dwdZeit = {}, warnungen = {}, ablage = null;
const hoerer = new Set();
export const beiAenderung = f => hoerer.add(f);
const neu = () => { merk.clear(); hoerer.forEach(f => f()); };

/* ---------- Stundenreihen: t Grad, p Risiko %, mm Niederschlag, cm Neuschnee, sh Schneehöhe cm, k Wettercode, b Böen, s Sonne min ---------- */
const FELDER = ['t', 'p', 'mm', 'cm', 'sh', 'k', 'b', 's'];
export const leereReihe = von => ({ von, hoehe: null, ...Object.fromEntries(FELDER.map(f => [f, Array(N).fill(null)])) });
const tageAb = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);
const stelle = (r, stempel) => tageAb(r.von, stempel.slice(0, 10)) * 24 + +stempel.slice(11, 13);
const rund = (x, n = 0) => x == null ? null : +(+x).toFixed(n);

export function ausOpenMeteo(o, von) {
  const r = leereReihe(von), h = o.hourly || {}, w = (f, i) => h[f]?.[i] ?? null; r.hoehe = rund(o.elevation);
  (h.time || []).forEach((z, i) => {
    const j = stelle(r, z); if (j < 0 || j >= N) return;
    r.t[j] = rund(w('temperature_2m', i), 1); r.p[j] = rund(w('precipitation_probability', i)); r.mm[j] = rund(w('precipitation', i), 2); r.cm[j] = rund(w('snowfall', i), 2);
    const sh = w('snow_depth', i), s = w('sunshine_duration', i); r.sh[j] = sh == null ? null : rund(sh * 100, 1); r.k[j] = w('weather_code', i); r.b[j] = rund(w('wind_gusts_10m', i));
    r.s[j] = s == null ? null : rund(s / 60);
  });
  return r;
}
const DWDCODE = { snow: 71, sleet: 67, rain: 61, hail: 96, thunderstorm: 95, fog: 45 };
export function ausBrightSky(a, r) { // trägt eine Antwort in eine vorhandene Reihe ein
  const q = (a.sources || []).find(x => x.observation_type === 'forecast') || a.sources?.[0]; if (q) r.hoehe = rund(q.height);
  for (const w of a.weather || []) {
    const j = stelle(r, w.timestamp); if (j < 0 || j >= N) continue;
    const mm = w.precipitation ?? null, schnee = { snow: 1, sleet: .5 }[w.condition] || 0, wolken = w.cloud_cover;
    r.t[j] = rund(w.temperature, 1); r.p[j] = rund(w.precipitation_probability); r.mm[j] = rund(mm, 2); r.cm[j] = mm == null ? null : rund(mm * .7 * schnee, 2); r.b[j] = rund(w.wind_gust_speed); r.s[j] = rund(w.sunshine);
    r.k[j] = mm > 0 || w.condition === 'thunderstorm' || w.condition === 'fog' ? DWDCODE[w.condition] ?? 3 : wolken == null ? null : wolken < 20 ? 0 : wolken < 75 ? 2 : 3;
  }
  return r;
}
export const symbol = k => k == null ? 'wolkig' : k === 0 ? 'sonne' : k < 3 ? 'heiter' : k < 45 ? 'wolkig' : k < 51 ? 'nebel' : k < 58 ? 'niesel' : k === 66 || k === 67 ? 'schneeregen' : k < 70 ? 'regen' : k < 80 ? 'schnee' : k < 83 ? 'regen' : k < 90 ? 'schnee' : 'gewitter';

/* ---------- Ein Zeitfenster auswerten ---------- */
function auszug(r, i0, i1, korr) { // Stunden i0 bis i1. Regen, Böen und Sonne gelten jeweils für die Stunde davor
  const o = { p: 0, mm: 0, cm: 0, sh: 0, b: 0, s: 0, hi: -99, lo: 99, n: 0, nebel: 0, gewitter: false, sonneDa: false };
  for (let i = Math.max(0, i0); i <= i1 && i < N; i++) {
    if (r.t[i] == null) continue; const t = r.t[i] + korr; o.n++; o.hi = Math.max(o.hi, t); o.lo = Math.min(o.lo, t);
    o.p = Math.max(o.p, r.p[i] || 0); o.mm += r.mm[i] || 0; o.cm += r.cm[i] || 0; o.sh = Math.max(o.sh, r.sh[i] || 0); o.b = Math.max(o.b, r.b[i] || 0);
    if (r.s[i] != null) { o.s += r.s[i]; o.sonneDa = true; } if (r.k[i] >= 95) o.gewitter = true; if (r.k[i] === 45 || r.k[i] === 48) o.nebel++;
  }
  return o.n && o.n >= (i1 - i0 + 1) * .6 ? o : null;
}
export function fenster(r, d, von, bis, korr = 0) { // Wetter zwischen zwei Uhrzeiten (Minuten) an Tag d, dazu die Nacht davor
  const tag = tageAb(r.von, d), a = tag * 24 + Math.floor(von / 60); if (tag < 0 || tag > TAGE) return null;
  const w = auszug(r, a + 1, tag * 24 + Math.ceil(bis / 60), korr); if (!w) return null;
  w.nacht = auszug(r, (tag - 1) * 24 + 19, a, korr); w.vorher = auszug(r, (tag - 1) * 24 + 1, a, korr)?.mm || 0; // Regen seit dem Vortag
  // 7 cm Neuschnee entsprechen 10 mm Wasser. Ohne nennenswerte Menge entscheidet die Temperatur über die Art
  const anteil = w.mm >= .1 ? grenze(w.cm / .7 / w.mm, 0, 1) : (w.hi + w.lo) / 2 <= .5 ? 1 : (w.hi + w.lo) / 2 <= 2 ? .5 : 0;
  w.art = anteil >= .75 ? 'schnee' : anteil >= .25 ? 'schneeregen' : 'regen';
  const sonne = w.s / (w.n * 60);
  w.k = w.gewitter ? 'gewitter' : w.mm >= .3 || w.p >= 55 ? (w.art === 'regen' && w.mm < 1 ? 'niesel' : w.art) : sonne >= .6 ? 'sonne' : sonne >= .15 ? 'heiter' : w.nebel > w.n / 2 ? 'nebel' : 'wolkig';
  return w;
}

/* ---------- Regeln: n 0 passt, 1 mit Vorsicht, 2 eher nicht ---------- */
const RISIKO = { regen: 'Regenrisiko', schnee: 'Schneerisiko', schneeregen: 'Schneeregen' };
export const grad = w => zahl(w.lo) === zahl(w.hi) ? `${zahl(w.hi)}°` : `${zahl(w.lo)} bis ${zahl(w.hi)}°`;
export const risiko = w => `${RISIKO[w.art]} ${w.p} %`;
const LUFTIG = ['Grat', 'Gipfel', 'Klettersteig', 'Kletterstellen'];
export function bewerte(t, w, G = GRENZEN) {
  const g = [], sag = (k, n, txt) => g.push({ k, n, txt });
  const fels = t.regel === 'trocken' || t.regel === 'eis', heikel = fels || t.regel === 'grat', luftig = t.merkmale.some(m => LUFTIG.includes(m)), menge = w.mm >= 1 ? `, ${zahl(w.mm)} mm` : '';
  if (w.art === 'schnee') {
    if (w.p > G.regen) sag('regen', fels ? 2 : t.regel === 'normal' ? 0 : 1, 'Schneefall' + (w.cm >= .5 ? `, rund ${zahl(Math.max(1, w.cm))} cm` : ''));
    if (w.cm >= 10) sag('schnee', 1, 'viel Neuschnee, Anfahrt und Wege prüfen');
  } else if (w.p > G.regen) sag('regen', w.mm < .2 && w.p <= G.regen + 15 ? 1 : 2, risiko(w) + (w.mm < .2 && w.p <= G.regen + 15 ? ', aber kaum Menge' : menge));
  else if (w.p >= G.regen - 10 && heikel) sag('regen', 1, risiko(w));
  else if (w.mm >= 1) sag('regen', 1, `${zahl(w.mm)} mm ${w.art === 'regen' ? 'Regen' : 'Schneeregen'} möglich`);
  if (w.gewitter) sag('gewitter', luftig ? 2 : 1, 'Gewitter möglich');
  const warnB = t.regel === 'gipfel' ? G.boe - 15 : G.boe - 5;
  if (w.b > G.boe) sag('boe', luftig ? 2 : 1, `Böen ${w.b} km/h`); else if (w.b >= warnB && luftig) sag('boe', 1, `Böen ${w.b} km/h`);
  const v = w.nacht, tief = Math.min(w.lo, v ? v.lo : 99), frost = tief <= 0, nass = (v && (v.mm >= .3 || v.p >= 60)) || w.mm >= .5;
  if (w.sh >= 1) { if (fels || t.regel !== 'normal') sag('eis', fels ? 2 : 1, fels ? 'Schnee auf den Felsen' : 'Schnee am Grat'); }
  else if (frost && nass) { if (t.regel !== 'normal') sag('eis', fels ? 2 : 1, heikel ? 'Eis auf Fels wahrscheinlich' : 'Schnee oder Eis möglich'); else sag('eis', 0, 'stellenweise glatt'); }
  else if (tief <= 1.5 && heikel) sag('eis', 1, (frost ? 'Frost' : 'nahe null Grad') + ', Eis auf Fels möglich');
  else if (t.regel === 'trocken' && v && v.mm >= 1) sag('eis', 1, 'Fels nach der Nacht noch nass');
  if (w.vorher >= 15 && t.merkmale.some(m => m === 'Klamm' || m === 'Wasser')) sag('bach', 1, `${zahl(w.vorher)} mm Regen seit dem Vortag, der Bach kann hoch stehen`);
  if (t.sport === 'bike' && w.sh >= 5) sag('spur', 1, `${zahl(w.sh)} cm Schnee auf den Trails`);
  return g;
}
// Zwei Quellen: Beim Regen mildert die eine die andere, bei Wind, Eis und Gewitter zählt die vorsichtigere
export function zusammen(a, b) {
  const aus = [];
  for (const k of new Set([...a, ...b].map(x => x.k))) {
    const x = a.find(z => z.k === k), y = b.find(z => z.k === k), nx = x ? x.n : 0, ny = y ? y.n : 0, s = ny > nx || !x ? y : x;
    if (k === 'regen' && nx !== ny && Math.min(nx, ny) === 0) aus.push({ k, n: 1, txt: s.txt + (s === y ? ', nur laut DWD' : ', nur laut Open-Meteo') });
    else if (x || s.n) aus.push(s === y ? { ...s, txt: s.txt + ' laut DWD' } : s);
  }
  return aus.sort((p, q) => q.n - p.n);
}

/* ---------- Fahrplan ---------- */
const sonnen = new Map();
export function sonne([lat, lon], d) { // Auf- und Untergang in Minuten Ortszeit
  const key = lat.toFixed(1) + lon.toFixed(1) + d; if (sonnen.has(key)) return sonnen.get(key);
  const [y, m, t] = d.split('-').map(Number), n = (Date.UTC(y, m - 1, t) - Date.UTC(y, 0, 1)) / 864e5 + 1, g = 2 * Math.PI / 365 * (n - .5), r = Math.PI / 180;
  const eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const de = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const w = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(de)) - Math.tan(lat * r) * Math.tan(de)) / r;
  const aus = [720 - 4 * (lon + w) - eq, 720 - 4 * (lon - w) - eq].map(x => berlin(new Date(Date.UTC(y, m - 1, t, 0, Math.round(x)))));
  sonnen.set(key, aus); return aus;
}
const berlin = z => { const [a, b] = z.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).split(':'); return +a * 60 + +b; };
const auf5 = x => Math.round(x / 5) * 5, ab5 = x => Math.floor(x / 5) * 5;
export function rahmen(t, d, jetzt = new Date()) { // in welchem Rahmen kann man an der Tour starten? Minuten Ortszeit
  const [auf, unter] = sonne(t.start, d), dauer = t.dauer + t.pause, spaet = ab5(unter - 60 - dauer), heute = d === iso(jetzt), erste = f => zuLang ? auf5(auf) : Math.min(spaet, auf5(f));
  let frueh = Math.max(auf, t.wochenendeWinter ? 600 : 570); const zuLang = spaet < auf - 15;
  if (heute) { const los = berlin(jetzt) + 20 + t.fahrtMin + 10; if (los > (zuLang ? auf : spaet) + 5) return { auf, unter, dauer, spaet, zuLang, zuSpaet: true, erste: erste(frueh) }; frueh = Math.max(frueh, los); }
  return { auf, unter, dauer, spaet, zuLang, zuSpaet: false, erste: erste(frueh) };
}
function plane(t, d, r, korr) { // sucht im Rahmen die Startzeit mit dem besten Wetter
  const z = rahmen(t, d); let best = null;
  for (let s = z.erste; s <= Math.max(z.erste, z.zuLang || z.zuSpaet ? 0 : z.spaet) + .1; s += 30) {
    const w = r && fenster(r, d, s, s + z.dauer, korr), n = w ? Math.max(0, ...bewerte(t, w).map(x => x.n)) : 0;
    const kosten = (w ? n * 100 + Math.max(0, w.p - 20) + w.mm * 8 + Math.max(0, w.b - 35) - Math.min(w.s / 60, 5) * 3 : 0) + (s - z.erste) / 10;
    if (!best || kosten < best.kosten - .01) best = { s, w, kosten };
  }
  const start = best.s;
  return { ...z, start, w: best.w, los: start - t.fahrtMin - 10, auto: start + z.dauer, daheim: start + z.dauer + t.fahrtMin, spaetestens: z.spaet - t.fahrtMin - 10, verschoben: start - z.erste >= 30 };
}

/* ---------- Urteil je Tour und Tag ---------- */
const merk = new Map();
const punkt = t => t.wetter[0] + ',' + t.wetter[1];
export const reihe = t => om[punkt(t)] || null;
export const reiheDwd = t => dwd[t.dwd] || null;
export const stationsName = t => ORTE[t.dwd]?.[2] || 'DWD';
const hoeheVon = t => reihe(t)?.hoehe ?? t.wetter[2];
export const korrektur = t => { const h = hoeheVon(t), s = reiheDwd(t)?.hoehe; return h == null || s == null ? 0 : (s - h) * .0065; }; // Talstation auf Tourhöhe umrechnen
const DATUM = d => ausIso(d).getMonth() + 1;
export function urteil(t, d) {
  const key = t.id + d; if (merk.has(key)) return merk.get(key);
  const fest = [], mo = DATUM(d), haupt = reihe(t), zweit = reiheDwd(t), korr = korrektur(t);
  if (!t.monate.includes(mo)) fest.push({ k: 'saison', n: 2, txt: 'außerhalb der Saison' });
  if (t.wochenendeWinter && (mo < 4 || mo > 10) && ausIso(d).getDay() % 6) fest.push({ k: 'zeiten', n: 2, txt: 'im Winter nur Sa und So geöffnet' });
  let plan = haupt ? plane(t, d, haupt, 0) : plane(t, d, zweit, korr), w = haupt ? plan.w : null, wd = zweit && fenster(zweit, d, plan.start, plan.auto, korr);
  if (plan.zuSpaet) fest.push({ k: 'zeit', n: 2, txt: 'heute zu spät zum Losfahren' });
  else if (plan.zuLang) fest.push({ k: 'licht', n: 1, txt: plan.auto <= plan.unter ? 'Tageslicht wird knapp' : 'länger als das Tageslicht' }); // Regel: eine Stunde vor Sonnenuntergang am Auto
  const a = w && bewerte(t, w), b = wd && bewerte(t, wd), g = a && b ? zusammen(a, b) : a || b, alle = [...fest, ...(g || []), ...warnTexte(t, d, plan)].sort((x, y) => y.n - x.n);
  const regen = l => l?.find(x => x.k === 'regen')?.n || 0;
  const u = { n: alle.length ? Math.max(...alle.map(x => x.n)) : g ? 0 : null, g: alle, w: w || wd || null, wd: w ? wd : null, plan, nurDwd: !w && !!wd, einig: !!(a && b) && regen(a) === regen(b), zwei: !!(a && b) };
  if (!g) u.n = fest.some(x => x.n > 1) ? 2 : null; // ohne Vorhersage raten nur Saison, Öffnungszeit und Uhrzeit ab
  merk.set(key, u); return u;
}
export const hatTag = d => Object.values(om).some(r => { const i = tageAb(r.von, d); return i >= 0 && i <= TAGE && r.t[i * 24 + 12] != null; }) || Object.values(dwd).some(r => { const i = tageAb(r.von, d); return i >= 0 && i <= TAGE && r.t[i * 24 + 12] != null; });
export function stunden(t, d, von, bis) { // für den Stundenstreifen
  const r = reihe(t) || reiheDwd(t); if (!r) return []; const korr = reihe(t) ? 0 : korrektur(t), tag = tageAb(r.von, d) * 24, aus = [];
  for (let h = Math.max(0, Math.floor(von / 60)); h <= Math.min(23, Math.ceil(bis / 60)); h++) { const i = tag + h; if (i < 0 || i >= N || r.t[i] == null) continue; aus.push({ h, t: r.t[i] + korr, p: r.p[i], mm: r.mm[i], cm: r.cm[i], b: r.b[i], k: symbol(r.k[i]) }); }
  return aus;
}

/* ---------- Amtliche Warnungen des DWD ---------- */
const STUFE = { minor: 0, moderate: 1, severe: 2, extreme: 2 }, WIND = /BÖEN|STURM|ORKAN|WIND/;
const schoen = s => s.toLowerCase().replace(/(^|[\s-])(\S)/g, (_, a, b) => a + b.toUpperCase());
export function warnungenFuer(t, d, von, bis) { // die schwerste je Ereignis, die in das Zeitfenster und auf die Höhe der Tour fällt
  const l = warnungen[t.id]?.liste || [], a = ausIso(d).getTime(), h = hoeheVon(t), aus = new Map();
  for (const x of l) {
    const v = Date.parse(x.von), b = x.bis ? Date.parse(x.bis) : Infinity; if (v > a + bis * 6e4 || b < a + von * 6e4) continue;
    const ab = /oberhalb (?:von )?(\d+)/.exec(x.text || ''); if (ab && h != null && h < +ab[1]) continue;
    const wind = WIND.test(x.art), n = Math.min(2, STUFE[x.stufe] + (wind && t.merkmale.some(m => LUFTIG.includes(m)) ? 1 : 0)), da = aus.get(x.art); if (!da || da.n < n) aus.set(x.art, { ...x, n, titel: schoen(x.art), von: v, bis: b });
  }
  return [...aus.values()].sort((p, q) => q.n - p.n);
}
const warnTexte = (t, d, p) => warnungenFuer(t, d, p.start, p.auto).filter(x => x.n).map(x => ({ k: 'warnung', n: x.n, txt: 'Amtliche Warnung: ' + x.titel }));
export async function holeWarnungen(t) {
  const da = warnungen[t.id]; if (t.land !== 'DE' || da && Date.now() - da.zeit < FRISCH / 2) return;
  try {
    const a = await holJson(`${BRIGHTSKY}alerts?lat=${t.start[0]}&lon=${t.start[1]}&tz=Europe%2FBerlin`);
    warnungen[t.id] = { zeit: Date.now(), liste: (a.alerts || []).filter(x => x.status !== 'test').map(x => ({ art: x.event_de || '', stufe: x.severity, von: x.onset || x.effective, bis: x.expires, text: x.description_de || '' })) };
    neu(); sichern();
  } catch { /* ohne Netz bleibt die letzte Auskunft stehen */ }
}

/* ---------- Abrufe ---------- */
export async function beginne(orte, speicher) { // zuletzt geladene Vorhersage vom Gerät
  ORTE = orte; ablage = speicher; const a = await speicher.lies('wetter').catch(() => null);
  if (a) { om = a.om || {}; dwd = a.dwd || {}; dwdZeit = a.dwdZeit || {}; warnungen = a.warnungen || {}; stand.om = a.zeit || 0; stand.dwd = a.zeitDwd || 0; }
  merk.clear();
}
let sicherUhr = 0;
function sichern() { clearTimeout(sicherUhr); sicherUhr = setTimeout(() => ablage?.schreib('wetter', { om, dwd, dwdZeit, warnungen, zeit: stand.om, zeitDwd: stand.dwd }).catch(() => { }), 400); }

const VARIABLEN = ['temperature_2m', 'precipitation_probability', 'precipitation', 'snowfall', 'snow_depth', 'weather_code', 'wind_gusts_10m', 'sunshine_duration'];
async function holeOpenMeteo(touren) {
  const punkte = [...new Map(touren.map(t => [punkt(t), t.wetter])).entries()], von = plusTage(iso(new Date()), -1);
  const url = v => `${OPENMETEO}?latitude=${punkte.map(p => p[1][0]).join(',')}&longitude=${punkte.map(p => p[1][1]).join(',')}&hourly=${v.join(',')}&timezone=Europe%2FBerlin&past_days=1&forecast_days=${TAGE}`;
  let a; try { a = await holJson(url(VARIABLEN), { sek: 25 }); } catch (e) { if (e.status !== 400) throw e; a = await holJson(url(VARIABLEN.slice(0, -1)), { sek: 25 }); }
  const l = Array.isArray(a) ? a : [a]; if (l.length !== punkte.length) throw Error('unvollständig');
  const neue = {}; l.forEach((o, i) => neue[punkte[i][0]] = ausOpenMeteo(o, von)); om = neue; stand.om = Date.now();
}
let lauf = null;
export function lade(touren, tag, zwang = false) { // true, wenn neue Daten kamen
  if (lauf) return lauf; if (!zwang && Date.now() - stand.om < FRISCH) { pruefe(touren, tag); return Promise.resolve(false); }
  stand.laedt = true; neu();
  lauf = (async () => {
    let gut = false;
    try { await holeOpenMeteo(touren); stand.fehler = stand.grund = ''; gut = true; }
    catch (e) { stand.fehler = navigator.onLine === false || e instanceof TypeError || e.name === 'AbortError' ? 'netz' : 'dienst'; stand.grund = e.message || e.name; console.warn('Open-Meteo', e.message); }
    stand.laedt = false; lauf = null; neu(); sichern(); await pruefe(touren, tag, zwang); return gut;
  })();
  return lauf;
}
// Zweite Quelle: nur Stationen, deren Touren an diesem Tag überhaupt in Frage kommen
const frischDwd = (k, d) => Date.now() - Math.max(dwdZeit[k]?.[d] || 0, dwdZeit[k]?.alle || 0) < FRISCH;
let pruefLauf = 0;
export async function pruefe(touren, d, zwang = false) {
  if (!d || navigator.onLine === false) return; const nr = ++pruefLauf, ohneOm = Date.now() - stand.om > ALT;
  const holen = [...new Set(touren.filter(t => ohneOm || (urteil(t, d).n ?? 0) < 2).map(t => t.dwd))].filter(k => ORTE[k] && (zwang || !frischDwd(k, d)));
  if (!holen.length) { if (ohneOm) alleTage(touren, nr); return; } let gut = 0;
  await nebeneinander(holen, 6, async k => { if (nr !== pruefLauf) return; try { await holeStation(k, `${plusTage(d, -1)}T18:00`, `${d}T22:00`, d); gut++; } catch (e) { console.warn('DWD', k, e.message); } });
  if (gut) { stand.dwd = Date.now(); if (ohneOm) stand.fehler = ''; neu(); sichern(); } if (ohneOm && nr === pruefLauf) await alleTage(touren, nr);
}
const ganz = () => { const h = iso(new Date()); return [`${plusTage(h, -1)}T12:00`, `${plusTage(h, TAGE - 1)}T22:00`, 'alle']; };
async function alleTage(touren, nr) { // Open-Meteo ist ausgefallen: dann die ganze Woche vom DWD, nach dem gewählten Tag
  const holen = [...new Set(touren.map(t => t.dwd))].filter(k => ORTE[k] && Date.now() - (dwdZeit[k]?.alle || 0) > FRISCH); if (!holen.length) return; let gut = 0;
  await nebeneinander(holen, 4, async k => { if (nr !== pruefLauf) return; try { await holeStation(k, ...ganz()); gut++; } catch (e) { console.warn('DWD', k, e.message); } });
  if (gut) { stand.dwd = Date.now(); neu(); sichern(); }
}
export async function ganzeWoche(t) { // beim Öffnen einer Tour: DWD für alle Tage
  if (navigator.onLine === false || Date.now() - (dwdZeit[t.dwd]?.alle || 0) < FRISCH) return;
  try { await holeStation(t.dwd, ...ganz()); stand.dwd = Date.now(); neu(); sichern(); } catch (e) { console.warn('DWD', e.message); }
}
async function holeStation(k, von, bis, marke) {
  const [lat, lon] = ORTE[k], a = await holJson(`${BRIGHTSKY}weather?lat=${lat}&lon=${lon}&date=${von}&last_date=${bis}&tz=Europe%2FBerlin`), gestern = plusTage(iso(new Date()), -1);
  if (dwd[k]?.von !== gestern) { dwd[k] = leereReihe(gestern); dwdZeit[k] = {}; } ausBrightSky(a, dwd[k]); (dwdZeit[k] ??= {})[marke] = Date.now();
}
// nur für Tests
export const _setze = x => { if (x.orte) ORTE = x.orte; if (x.om) om = x.om; if (x.dwd) dwd = x.dwd; if (x.warnungen) warnungen = x.warnungen; merk.clear(); };
export const verwirf = () => merk.clear();
