/* Trail-Finder: Karte, Liste, Filter und Tourblatt. Daten liegen in daten/, eigene Einträge in speicher.js. */
import { zahl, km, std, uhr, grenze, iso, ausIso, plusTage, tagKurz, tagLang, zeitpunkt, uhrzeit, ascii, gross1, megabyte } from './hilfe.js';
import { weg, laenge, hoehe, ort, abstand, naechster, aufstieg } from './strecke.js';
import { $, $$, h, s, icon, link, gross, ruhig, alsApp, apple, merken, hinweis, teileDatei, teileText } from './dom.js';
import { karte, zeigeEbenen, standort, ortAus, ich } from './karte.js';
import * as wetter from './wetter.js';
import * as sp from './speicher.js';
import { gpxDatei, gpxName, gpxAdresse, gpxLesen, zip } from './gpx.js';
import { packen, beginnePacken, packe, entpacke, pruefePacken } from './unterwegs.js';
import { beginneMehr, zeigeMehr, installHinweis } from './mehr.js';
import { beginneDienst } from './version.js';

const L = window.L, app = $('#app'), { urteil } = wetter;
const SPERRSTAND = '29.12.2026', PARKSTAND = '01.01.2027';

/* ---------- Daten ---------- */
let T = [], FOTOS = []; const STRECKE = {}, EIGEN = {}, EIGENE_BILDER = {}, EIGENE_GPX = {};
const SPORT = { wandern: 'Wandern', trail: 'Trailrunning', bike: 'Mountainbike' };
const STUFE_ALPIN = { 5: 'Grat, Klettersteig oder Kletterstellen', 4: 'felsiger Steig mit Seilen, Leitern oder Blockwerk', 3: 'viele Felspfade', 2: 'teils felsig', 1: 'leichte Wege' };
const STUFE_BIKE = { 5: 'sehr schwer, S3 und mehr', 4: 'schwer, S2, ruppig oder mit Sprüngen', 3: 'mittel, technische Stellen', 2: 'leicht bis mittel, eher Flow', 1: 'leicht' };
const strecke = t => EIGENE_GPX[t.id] || STRECKE[t.track];
const fotos = t => [...FOTOS.filter(f => f.z[t.id]).sort((a, b) => a.z[t.id] - b.z[t.id]), ...(EIGENE_BILDER[t.id] || [])];
// wie die Tour läuft. Alles außer „strecke“ endet wieder am Auto
const ROUTE = { runde: 'Runde', hinzurueck: 'hin und zurück', park: 'Trailpark' }, rundtour = t => t.route !== 'strecke';
const auto = t => t.parken[0].pos, amAuto = t => { const p = strecke(t) && weg(strecke(t)).p; return p ? [p[0], p.at(-1)].map(q => abstand(q, auto(t)) < 60) : []; }; // beginnt, endet der Track am Parkplatz?
const fotoSrc = (f, klein) => f.eigen ? f.url : 'foto/' + (klein ? 'klein/' : '') + f.f;

/* ---------- Zustand ---------- */
const LEER = { rund: true, reise: 'alle', fahrt: 240, zeit: 16, laenge: [], stufe: 1, merk: [], wetter: false, schnee: false, saison: false, gpx: false, fav: false, neu: false, gepackt: false, suche: '' };
const Z = { sport: ['wandern', 'trail', 'bike'], ...structuredClone(LEER), sort: 'best', tag: '', wahl: '', detail: false, liste: false, nurKarte: false };
let liste = [], TAGE = [];
const merkeZustand = () => merken.schreib('zustand', Object.fromEntries(['sport', 'sort', 'liste', ...Object.keys(LEER).filter(k => k !== 'suche')].map(k => [k, Z[k]])));

const URTEIL = [['Passt', 'ok'], ['Mit Vorsicht', 'achtung'], ['Eher nicht', 'x']];
const urteilMarke = (u, kurz) => h('span', { class: 'urteil ' + (u.n == null ? 'ux' : 'u' + u.n) }, u.n == null ? (kurz ? '–' : 'Keine Prognose') : [icon(URTEIL[u.n][1]), !kurz && URTEIL[u.n][0]]);
const mitSchnee = u => !!u.w && (u.w.sh >= 1 || u.w.art === 'schnee' && u.w.cm >= .3);

/* ---------- Filter und Reihenfolge ---------- */
const LAENGE = { kurz: ['bis 8 km', 0, 8], mittel: ['8 bis 16 km', 8, 16], lang: ['über 16 km', 16, 999] };
const REISE = { alle: 'Alle', tag: 'Tagestour', nacht: 'Mit Übernachtung' };
const NUR = { wetter: 'passendem Wetter am gewählten Tag', schnee: 'Schnee am gewählten Tag', saison: 'offener Saison an diesem Tag', gpx: 'GPX-Track in der App', fav: 'Favoriten-Herz', neu: 'noch keinem Tourdatum', gepackt: 'Karte für unterwegs' };
function passt(t, ohneTag, auchStrecken) {
  if (!Z.sport.includes(t.sport) || Z.rund && !auchStrecken && !rundtour(t)) return false;
  if (Z.reise === 'tag' && !t.tagestour || Z.reise === 'nacht' && t.tagestour) return false;
  if (t.fahrtMin > Z.fahrt || (Z.zeit < 16 && t.gesamt > Z.zeit * 60) || t.stufe < Z.stufe) return false;
  if (Z.laenge.length && !Z.laenge.some(l => t.km != null && t.km >= LAENGE[l][1] && t.km < LAENGE[l][2])) return false;
  if (Z.merk.length && !Z.merk.some(m => t.merkmale.includes(m))) return false;
  if (Z.gpx && !strecke(t) || Z.fav && !EIGEN[t.id]?.fav || Z.neu && EIGEN[t.id]?.datum || Z.gepackt && !packen[t.id]) return false;
  if (Z.saison && !t.monate.includes(ausIso(Z.tag).getMonth() + 1)) return false;
  if (!ohneTag && (Z.wetter && urteil(t, Z.tag).n !== 0 || Z.schnee && !mitSchnee(urteil(t, Z.tag)))) return false;
  const q = Z.suche.trim().toLowerCase();
  return !q || [t.name, t.gebiet, t.region, t.startort, t.kurz, ...t.merkmale, ...t.parken.map(p => p.name)].join(' ').toLowerCase().includes(q);
}
// eigene Sterne zählen direkt, Portalnoten mit wenigen Stimmen werden zur Mitte gezogen
const rangNote = t => { const e = EIGEN[t.id]?.sterne, n = t.note, z = n && (n[1] || 6); return e ? e + 1 : n ? (n[0] * z + 4.3 * 15) / (z + 15) : 0; };
const RANG = { wandern: 0, trail: 1, bike: 2 }, schoen = t => { const w = urteil(t, Z.tag).w; return w ? Math.min(4, w.s / 60) + (w.sh >= 1 || w.art === 'schnee' && w.cm >= .3 ? 2 : 0) : 0; };
const zuKurz = t => t.sport === 'wandern' && t.km < 5 ? 1 : 0; // unter 5 km lohnt die Anfahrt selten, solche Wanderungen stehen hinten
const REIHE = {
  best: (a, b) => (urteil(a, Z.tag).n ?? 1.5) - (urteil(b, Z.tag).n ?? 1.5) || (a.tagestour ? 0 : 1) - (b.tagestour ? 0 : 1) || RANG[a.sport] - RANG[b.sport] || zuKurz(a) - zuKurz(b) || b.stufe - a.stufe || schoen(b) - schoen(a) || a.fahrtMin - b.fahrtMin,
  fahrt: (a, b) => a.fahrtMin - b.fahrtMin || b.stufe - a.stufe, alpin: (a, b) => b.stufe - a.stufe || a.fahrtMin - b.fahrtMin,
  lang: (a, b) => (b.km ?? 0) - (a.km ?? 0), kurz: (a, b) => (a.km ?? 999) - (b.km ?? 999), note: (a, b) => rangNote(b) - rangNote(a)
};
const filterZahl = () => ['reise', 'fahrt', 'zeit', 'stufe', ...Object.keys(NUR), 'suche'].filter(k => Z[k] !== LEER[k]).length + (Z.laenge.length ? 1 : 0) + (Z.merk.length ? 1 : 0);

/* ---------- Touren auf der Karte ---------- */
const FARBE = { wandern: '#c8201a', trail: '#0b57b0', bike: '#23282b' };
const linien = L.layerGroup().addTo(karte), stifte = L.layerGroup().addTo(karte); let zeigerPunkt = null;
function rand() { // freie Fläche der Karte, die nicht verdeckt ist
  if (gross.matches) return { paddingTopLeft: [46, 40], paddingBottomRight: [70, 46] };
  const b = $('#karte').clientHeight;
  if (Z.detail) return { paddingTopLeft: [34, 34], paddingBottomRight: [84, (Z.nurKarte ? $('.blattkopf')?.offsetHeight || 90 : b * .58) + 20] };
  return { paddingTopLeft: [30, $('#oben').offsetHeight + 24], paddingBottomRight: [64, $('#unten').offsetHeight + 24] };
}
const bewegen = { animate: !ruhig, duration: .6 };
function grenzen(l) { const b = L.latLngBounds(l.map(t => t.start)); l.forEach(t => { const st = strecke(t); if (st && l.length < 4) weg(st).p.forEach(p => b.extend(p)); }); return b; }
function zeigeAlle(l = liste, anim = true) { if (l.length) karte.fitBounds(grenzen(l), { ...rand(), maxZoom: 13, ...bewegen, animate: anim && !ruhig }); }
function zurTour(t, anim = true) {
  const st = strecke(t), r = { ...rand(), maxZoom: 15.5, ...bewegen, animate: anim && !ruhig };
  if (st) karte.fitBounds(L.latLngBounds([...weg(st).p, auto(t)]), r); else karte.fitBounds(L.latLng(t.start).toBounds(2500), r);
}
// die geöffnete Tour bleibt auf der Karte, auch wenn der Filter sie ausblendet
const aufKarte = () => { const t = Z.detail && T.find(x => x.id === Z.wahl); return t && !liste.includes(t) ? [...liste, t] : liste; };
function zeichneLinien() {
  linien.clearLayers(); const da = new Set(), alle = aufKarte();
  for (const t of [...alle].sort((a, b) => (a.id === Z.wahl) - (b.id === Z.wahl))) {
    const st = strecke(t); if (!st) continue;
    const wahl = t.id === Z.wahl, schl = EIGENE_GPX[t.id] ? t.id : t.track;
    if (!wahl && (da.has(schl) || alle.some(x => x.id === Z.wahl && x.track === t.track))) continue;
    da.add(schl); const p = weg(st).p;
    L.polyline(p, { color: '#fff', weight: wahl ? 9 : 5.5, opacity: wahl ? .95 : .8, interactive: false, smoothFactor: 1.2 }).addTo(linien);
    L.polyline(p, { color: FARBE[t.sport], weight: wahl ? 5.5 : 3, opacity: 1, interactive: false, smoothFactor: 1.2 }).addTo(linien);
    L.polyline(p, { color: '#000', weight: 24, opacity: 0, smoothFactor: 2 }).on('click', e => { L.DomEvent.stop(e); wahl ? Z.detail || oeffne(t.id) : waehle(t.id, 'karte'); }).addTo(linien);
  }
}
function stift(t, wahl, mitName) {
  const u = urteil(t, Z.tag), e = h('span', { class: 'stift' + (wahl ? ' wahl' : ''), css: `--f:var(--${t.sport})` }, h('span', { class: 'kreis' }, icon(t.sport)), u.n != null && h('span', { class: 'punkt p' + u.n }), mitName && h('span', { class: 'name' }, t.name)), n = wahl ? 46 : 34;
  return L.marker(t.start, { icon: L.divIcon({ html: e, className: '', iconSize: [n, n], iconAnchor: [n / 2, n / 2] }), zIndexOffset: wahl ? 2000 : 0, title: t.name, alt: t.name, keyboard: true }).on('click', () => wahl ? Z.detail || oeffne(t.id) : waehle(t.id, 'karte'));
}
function haufen(l) {
  const p = l.reduce((a, t) => { const q = karte.project(t.start); return [a[0] + q.x / l.length, a[1] + q.y / l.length]; }, [0, 0]), teile = []; let w = 0;
  for (const k in SPORT) { const n = l.filter(t => t.sport === k).length; if (n) { teile.push(`${FARBE[k]} ${w / l.length * 100}% ${(w + n) / l.length * 100}%`); w += n; } }
  const gut = l.some(t => urteil(t, Z.tag).n === 0), ll = karte.unproject(p), e = h('span', { class: 'haufen', css: `display:block;background:conic-gradient(${teile})` }, h('span', {}, String(l.length)), gut && h('span', { class: 'punkt' })), text = l.length + ' Touren: ' + l.map(t => t.name).join(', ');
  return L.marker(ll, { icon: L.divIcon({ html: e, className: '', iconSize: [42, 42], iconAnchor: [21, 21] }), title: text, alt: text }).on('click', () => {
    const b = grenzen(l), weit = karte.distance(b.getSouthWest(), b.getNorthEast());
    if (weit > 900 && karte.getZoom() < 13) karte.fitBounds(b, { ...rand(), maxZoom: 14, ...bewegen });
    else L.popup({ offset: [0, -14], minWidth: 210, maxWidth: 290, autoPanPaddingTopLeft: [10, 140], autoPanPaddingBottomRight: [10, 200] }).setLatLng(ll).setContent(h('div', {}, l.map(t => h('button', { type: 'button', class: 'auswahl', css: `--f:var(--${t.sport})`, onclick() { karte.closePopup(); waehle(t.id, 'karte'); } }, h('em', {}, icon(t.sport)), t.name)))).openOn(karte);
  });
}
function parkschild(q, i) { // der empfohlene Parkplatz groß, Ausweichplätze klein
  const n = i ? 24 : 34; return L.marker(q.pos, { icon: L.divIcon({ html: h('span', { class: 'parkschild' + (i ? ' zweit' : '') }, 'P'), className: '', iconSize: [n, n], iconAnchor: [n / 2, n / 2] }), zIndexOffset: 2500 - i, title: q.name, alt: q.name, keyboard: true }).on('click', () =>
    L.popup({ offset: [0, -10], minWidth: 210, maxWidth: 270, autoPanPaddingTopLeft: [10, 20], autoPanPaddingBottomRight: rand().paddingBottomRight }).setLatLng(q.pos).setContent(h('div', { class: 'parkinfo' }, h('b', {}, q.name), h('span', {}, [parkpreis(q), q.info].filter(Boolean).join(', ')), navi(q, 'Hinfahren'))).openOn(karte));
}
function zeichneStifte() {
  stifte.clearLayers(); const z = karte.getZoom(), nah = z < 9 ? 36 : 32, gr = [], alle = aufKarte(), wahl = alle.find(t => t.id === Z.wahl);
  for (const t of [...alle].sort((a, b) => a.id < b.id ? -1 : 1)) {
    if (t === wahl || Z.nurKarte) continue; const p = karte.project(t.start, z), g = gr.find(g => Math.hypot(g.x - p.x, g.y - p.y) < nah);
    if (g) { g.l.push(t); g.x += (p.x - g.x) / g.l.length; g.y += (p.y - g.y) / g.l.length; } else gr.push({ x: p.x, y: p.y, l: [t] });
  }
  const belegt = gr.map(g => [g.x - 20, g.y - 20, g.x + 20, g.y + 20]);
  const stiftDa = wahl && (!Z.detail || !strecke(wahl) && abstand(wahl.start, auto(wahl)) > 150); // im Tourblatt steht das Parkschild am Start
  if (stiftDa) { const p = karte.project(wahl.start, z); belegt.push([p.x - 26, p.y - 26, p.x + 40 + wahl.name.length * 7.6, p.y + 26]); }
  for (const g of gr) {
    if (g.l.length > 1) { haufen(g.l).addTo(stifte); continue; }
    const t = g.l[0], f = [g.x + 21, g.y - 9, g.x + 42 + t.name.length * 6.7, g.y + 9], frei = z >= 8.75 && (!Z.detail || gross.matches) && !belegt.some(b => b[0] < f[2] && b[2] > f[0] && b[1] < f[3] && b[3] > f[1]);
    if (frei) belegt.push(f); stift(t, false, frei).addTo(stifte);
  }
  if (stiftDa) stift(wahl, true, !Z.detail || gross.matches).addTo(stifte);
  if (wahl && Z.detail) wahl.parken.forEach((q, i) => parkschild(q, i).addTo(stifte));
}
L.marker([51.179, 7.189], { icon: L.divIcon({ html: h('span', { class: 'zuhause' }, icon('haus')), className: '', iconSize: [30, 30], iconAnchor: [15, 15] }), interactive: false, keyboard: false, zIndexOffset: -500 }).addTo(karte);
karte.on('zoomend', zeichneStifte);
karte.on('click', () => { if (Z.wahl && !Z.detail) { Z.wahl = ''; markiere(); } });

/* ---------- Standort und Fortschritt auf der Strecke ---------- */
let zuletztM = null;
function zeichneLage() {
  const k = $('#standort'), l = $('#lage'); k.setAttribute('aria-pressed', String(ich.an)); k.classList.toggle('folgt', ich.folgen); l.hidden = !ich.an || !Z.detail;
  if (l.hidden) return; const t = D?.t, st = t && strecke(t); if (!ich.ll) { l.textContent = 'Standort wird gesucht …'; return; }
  if (!st) { l.textContent = `${zahl(karte.distance(ich.ll, auto(t)) / 1000, 1)} km Luftlinie bis zum Parkplatz`; return; }
  const n = naechster(st, ich.ll, zuletztM), L0 = laenge(st);
  if (n.ab > Math.max(150, ich.genau * 1.5)) { const d = karte.distance(ich.ll, auto(t)); l.textContent = n.ab < 1500 ? `${zahl(n.ab, 0)} m neben der Strecke` : `${zahl(d / 1000, 1)} km Luftlinie bis zum Parkplatz`; zuletztM = null; return; }
  zuletztM = n.m; const auf = aufstieg(st, n.m); l.textContent = `km ${zahl(n.m / 1000, 1)} von ${zahl(L0 / 1000, 1)}, noch ${zahl((L0 - n.m) / 1000, 1)} km${auf == null ? '' : ` und rund ${zahl(Math.round(auf / 10) * 10)} Hm`}`;
}
$('#standort').addEventListener('click', () => standort(zeichneLage, t => hinweis(t)));
karte.on('losgelassen', zeichneLage);

/* ---------- Tourkarten in der Liste ---------- */
function umriss(t) {
  const st = strecke(t); if (!st) return icon(t.sport);
  const p = weg(st).p, y0 = Math.min(...p.map(a => a[0])), y1 = Math.max(...p.map(a => a[0])), x0 = Math.min(...p.map(a => a[1])), x1 = Math.max(...p.map(a => a[1])), c = Math.cos(y0 * Math.PI / 180), f = 100 / Math.max((x1 - x0) * c, y1 - y0), sch = Math.max(1, Math.floor(p.length / 160));
  return s('svg', { class: 'umriss', viewBox: `-3 -3 ${(x1 - x0) * c * f + 6} ${(y1 - y0) * f + 6}`, 'aria-hidden': 'true' }, s('path', { d: 'M' + p.filter((_, i) => i % sch === 0 || i === p.length - 1).map(a => ((a[1] - x0) * c * f).toFixed(1) + ' ' + ((y1 - a[0]) * f).toFixed(1)).join('L') }));
}
const gipfel = n => h('span', { class: 'gipfel', role: 'img', 'aria-label': n + ' von 5' }, [1, 2, 3, 4, 5].map(i => h('i', { class: i <= n && 'voll' })));
function baueKarte(t) {
  const f = fotos(t)[0];
  t.el = h('a', { class: 'tour', href: '#' + t.id.toLowerCase(), 'data-id': t.id, css: `--f:var(--${t.sport})`, onclick(e) { e.preventDefault(); oeffne(t.id); } },
    h('div', { class: 'bild' }, f ? h('img', { src: fotoSrc(f, true), alt: '', loading: 'lazy', decoding: 'async' }) : umriss(t), h('span', { class: 'art' }, icon(t.sport))),
    h('div', { class: 'txt' },
      h('div', {}, h('h3', {}, t.name), h('p', { class: 'ort' }, t.gebiet + (t.tagestour ? '' : ', mit Übernachtung'))),
      h('p', { class: 'werte' }, h('span', {}, icon('auto'), std(t.fahrtMin) + ' h'), t.km != null && h('span', {}, icon('weg'), km(t.km)), t.hm != null && h('span', {}, icon('hoch'), zahl(t.hm) + ' m')),
      h('p', { class: 'himmel' }), h('p', { class: 'fuss' })));
  return t.el;
}
function frischeKarte(t) {
  const u = urteil(t, Z.tag), e = EIGEN[t.id], w = u.w; $('.fuss', t.el).replaceChildren(gipfel(t.stufe), urteilMarke(u));
  $('.himmel', t.el).replaceChildren(...w ? [icon(w.k), h('span', {}, wetter.grad(w)), h('span', {}, icon(w.art === 'schnee' ? 'flocke' : 'tropfen'), w.p + ' %'), w.sh >= 1 ? h('span', {}, icon('flocke'), `${zahl(w.sh)} cm`) : h('span', {}, icon('wind'), String(w.b))] : []);
  $('.liebling', t.el)?.remove(); if (e?.fav) t.el.append(h('span', { class: 'liebling' }, icon('herz'))); t.el.classList.toggle('wahl', t.id === Z.wahl);
}

/* ---------- Zeichnen ---------- */
function zeichneTage() {
  TAGE = Array.from({ length: wetter.TAGE }, (_, i) => plusTage(iso(new Date()), i));
  if (!TAGE.includes(Z.tag)) Z.tag = TAGE.find((d, i) => ausIso(d).getDay() % 6 === 0 && (i || new Date().getHours() < 13)) || TAGE[0];
  const l = T.filter(t => passt(t, true));
  $('#tage').replaceChildren(...TAGE.map((d, i) => {
    const da = wetter.hatTag(d), n = l.filter(t => urteil(t, d).n === 0).length, tag = ausIso(d);
    return h('button', { type: 'button', 'aria-pressed': String(d === Z.tag), 'aria-label': `${tagLang(d)}, ${da ? n + ' Touren passen' : 'keine Prognose'}`, onclick() { setzeTag(d); } },
      h('strong', {}, tag.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')), i ? `${tag.getDate()}.${tag.getMonth() + 1}.` : 'heute', da ? h('span', { class: n ? '' : 'null' }, n ? icon('ok') : null, String(n)) : h('span', { class: 'null' }, 'offen'));
  }));
}
function setzeTag(d) { Z.tag = d; zeichne(); if (D) zeichneTagteil(); wetter.pruefe(liste.length ? liste : T, d); }
function zeichneStand() { // die Zeile unter den Tagen: wie frisch ist das Wetter?
  const st = wetter.stand, k = $('#wetter-stand'), alt = Date.now() - st.om > 3 * 60 * 60e3; k.classList.toggle('laeuft', st.laedt); k.classList.toggle('warnt', !st.laedt && (!!st.fehler || alt));
  const zeit = st.om ? zeitpunkt(st.om) : '', ohne = navigator.onLine === false, nurDwd = st.dwd > st.om && (!!st.fehler || Date.now() - st.om > wetter.ALT);
  const text = st.laedt ? (zeit ? `Wetter von ${zeit} wird aufgefrischt` : 'Wetter wird geladen') : nurDwd ? `Wetter nur vom DWD, ${zeitpunkt(st.dwd)}` : st.fehler || !zeit ? `${ohne ? 'Ohne Netz' : 'Wetterdienst antwortet nicht'}${zeit ? ', Stand ' + zeit : ''}` : `Wetter ${zeit}`;
  k.replaceChildren(icon('neu'), h('span', {}, text));
}
const anzahl = kurz => { const [ein, viele] = !Z.rund ? ['Tour', 'Touren'] : kurz ? ['Runde', 'Runden'] : ['Rundtour', 'Rundtouren']; return `${liste.length} ${liste.length === 1 ? ein : viele}`; };
// mitReihe=false lässt die Reihenfolge der Liste stehen, damit beim Blättern nichts springt
function zeichne(mitReihe = true) {
  zeichneTage(); const neu = T.filter(t => passt(t)); liste = mitReihe || !liste.length ? neu.sort(REIHE[Z.sort]) : [...liste.filter(t => neu.includes(t)), ...neu.filter(t => !liste.includes(t))];
  if (Z.wahl && !liste.some(t => t.id === Z.wahl) && !Z.detail) Z.wahl = '';
  liste.forEach(frischeKarte); const u = $('#touren'), el = liste.map(t => t.el);
  if (!el.length) {
    const auch = Z.rund && T.some(t => passt(t, false, true)); // nur die Auswahl „Nur Rundtouren“ blendet sie aus
    el.push(h('div', { class: 'leer' }, h('p', {}, auch ? 'Hierzu gibt es nur Touren, die nicht wieder am Auto enden.' : Z.wetter || Z.schnee ? `Am ${tagLang(Z.tag)} passt keine Tour zu diesen Filtern.` : 'Keine Tour passt zu diesen Filtern.'),
      h('button', { type: 'button', class: 'marke', onclick() { if (auch) Z.rund = false; else Object.assign(Z, structuredClone(LEER), { sport: Object.keys(SPORT) }); alles(); zeigeAlle(); } }, auch ? 'Alle Touren zeigen' : 'Filter zurücksetzen')));
  }
  if (el.length !== u.children.length || el.some((e, i) => u.children[i] !== e)) { const x = u.scrollLeft, y = u.scrollTop; u.replaceChildren(...el); if (!mitReihe) u.scrollTo(x, y); else if (!Z.wahl) u.scrollTo(0, 0); }
  $('#anzahl').textContent = anzahl(true); $('#filter-zahl').textContent = filterZahl() || '';
  $$('.sport button').forEach(b => b.setAttribute('aria-pressed', String(Z.sport.includes(b.dataset.sport)))); $('#sortierung').value = Z.sort;
  zeichneLinien(); zeichneStifte(); zeichneStand(); merkeZustand();
}
function markiere() { liste.forEach(t => t.el.classList.toggle('wahl', t.id === Z.wahl)); zeichneLinien(); zeichneStifte(); }
function alles() { zeichne(); zeichneFilter(); }
let vonHand = true, beruehrt = 0; // beruehrt: wann die Liste zuletzt angefasst wurde
$('#touren').addEventListener('pointerdown', () => beruehrt = Date.now(), { passive: true });
function zurKarte(t, sanft = true) {
  const u = $('#touren'); if (!t.el.isConnected) return; vonHand = false; const art = { behavior: sanft && !ruhig ? 'smooth' : 'auto' };
  if (gross.matches || Z.liste) u.scrollTo({ top: t.el.offsetTop - u.offsetTop - 60, ...art }); else u.scrollTo({ left: t.el.offsetLeft - 12, ...art });
  clearTimeout(zurKarte.t); zurKarte.t = setTimeout(() => vonHand = true, 700);
}
function waehle(id, woher) {
  const t = T.find(x => x.id === id); if (!t) return; if (Z.detail) { oeffne(id); return; }
  Z.wahl = id; markiere(); if (woher !== 'wischen') zurKarte(t); if (woher !== 'karte') karte.panInside(t.start, { ...rand(), ...bewegen });
}
let wischt;
$('#touren').addEventListener('scroll', () => {
  clearTimeout(wischt); if (gross.matches || Z.liste || Z.detail || !vonHand || !beruehrt) return;
  wischt = setTimeout(() => { if (Z.detail || !liste.length) return; const x = $('#touren').scrollLeft + 12, t = liste.reduce((a, b) => Math.abs(b.el.offsetLeft - x) < Math.abs(a.el.offsetLeft - x) ? b : a, liste[0]); if (t && t.id !== Z.wahl) waehle(t.id, 'wischen'); }, 140);
}, { passive: true });
function setzeListe(an) {
  Z.liste = an; app.classList.toggle('als-liste', an); const b = $('#liste-knopf'); b.replaceChildren(icon(an ? 'karte' : 'liste'), h('span', {}, an ? 'Karte' : 'Liste'));
  $('#touren').scrollTo(0, 0); merkeZustand(); if (!an && Z.wahl) zurKarte(T.find(t => t.id === Z.wahl), false);
}

/* ---------- Tourblatt ---------- */
let D = null, vorher = null;
function oeffne(id, anim = true) {
  const t = T.find(x => x.id === id); if (!t) return; if (!Z.detail) vorher = [karte.getCenter(), karte.getZoom()];
  Z.wahl = id; Z.detail = true; Z.nurKarte = false; zuletztM = null; karte.closePopup(); app.classList.add('im-detail'); app.classList.remove('nur-karte');
  const d = $('#detail'); d.replaceChildren(h('div', { class: 'luft' }), baueDetail(t)); d.hidden = false; d.scrollTop = 0; zeichneTagteil(); zeichneEigenes(); zeichneLage();
  if (location.hash.slice(1) !== id.toLowerCase()) location.replace('#' + id.toLowerCase());
  if (!liste.includes(t)) zeichne(); else markiere();
  requestAnimationFrame(() => zurTour(t, anim)); $('.blattkopf h2').focus({ preventScroll: true }); wetter.ganzeWoche(t); wetter.holeWarnungen(t);
}
function schliesse() {
  if (!Z.detail) return; const t = T.find(x => x.id === Z.wahl); Z.detail = Z.nurKarte = false; D = null; karte.closePopup(); app.classList.remove('im-detail', 'nur-karte'); $('#detail').hidden = true; $('#detail').replaceChildren(); zeigerWeg(); zeichneLage();
  if (location.hash.length > 1) location.replace('#karte'); zeichne(false); if (t?.el.isConnected) zurKarte(t, false); if (vorher) { karte.flyTo?.(vorher[0], vorher[1], bewegen); vorher = null; }
}
function grosseKarte(an) { // das Blatt klappt bis auf den Kopf zu
  if (!D) return; Z.nurKarte = an; app.style.setProperty('--kopf', $('.blattkopf').offsetHeight + 'px'); app.classList.toggle('nur-karte', an); $('#detail').scrollTop = 0; D.klapp.replaceChildren(icon(an ? 'auf' : 'karte')); D.klapp.setAttribute('aria-label', an ? 'Tourblatt zeigen' : 'Karte groß zeigen'); zeichneStifte(); if (!ich.folgen) zurTour(D.t);
}
function setzeZeiger(ll) { if (!zeigerPunkt) zeigerPunkt = L.circleMarker(ll, { radius: 8, color: '#111', weight: 3, fillColor: '#ffd21f', fillOpacity: 1, interactive: false }).addTo(karte); else zeigerPunkt.setLatLng(ll); }
function zeigerWeg() { zeigerPunkt?.remove(); zeigerPunkt = null; }
const teil = (titel, zusatz, ...inh) => h('section', { class: 'teil' }, titel && h('h3', {}, titel, zusatz && h('small', {}, zusatz)), ...inh);
const zeile = (a, b) => b && h('div', {}, h('dt', {}, a), h('dd', {}, b));
const tel = n => h('a', { href: 'tel:' + n.replace(/\D/g, ''), css: 'white-space:nowrap' }, n);
function galerie(t) {
  const l = fotos(t); if (!l.length) return h('div', { class: 'galerie', css: `--f:var(--${t.sport})` }, h('p', { class: 'ohnebild' }, icon('kamera'), 'Zu dieser Tour gibt es noch kein freies Foto. Unten könnt ihr eigene hinzufügen.'));
  const nr = h('span', {}, '1/' + l.length), film = h('div', { class: 'film' }, l.map((f, i) => h('button', { type: 'button', 'aria-label': 'Bild vergrößern: ' + f.t, onclick() { licht(l, i); } }, h('img', { src: fotoSrc(f), alt: f.t, loading: i > 1 ? 'lazy' : null, decoding: 'async' }), h('span', {}, f.t))));
  const str = l.length > 1 && h('div', { class: 'streifen' }, l.map((f, i) => h('button', { type: 'button', 'aria-label': 'Bild ' + (i + 1) + ': ' + f.t, 'aria-current': i ? null : 'true', onclick() { film.scrollTo({ left: i * film.clientWidth, behavior: ruhig ? 'auto' : 'smooth' }); } }, h('img', { src: fotoSrc(f, true), alt: '', loading: 'lazy', decoding: 'async' }))));
  film.addEventListener('scroll', () => {
    const i = Math.round(film.scrollLeft / Math.max(1, film.clientWidth)); nr.textContent = i + 1 + '/' + l.length;
    if (str) [...str.children].forEach((b, j) => { if (j === i) { if (!b.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'true'); str.scrollTo({ left: b.offsetLeft - str.offsetLeft - 90, behavior: ruhig ? 'auto' : 'smooth' }); } } else b.removeAttribute('aria-current'); });
  }, { passive: true });
  return h('div', {}, h('div', { class: 'galerie', css: `--f:var(--${t.sport})` }, film, h('span', { class: 'zaehler' }, icon('kamera'), nr)), str);
}
const STATUS = { pruefen: ['achtung', 'Vorher prüfen', 'u1'], umleitung: ['achtung', 'Umleitung', 'u1'], offen: ['ok', 'Offen', 'u0'], gesperrt: ['x', 'Gesperrt', 'u2'] };
function statusTeil(t) {
  const [art, txt, wer, nr] = t.status || [], [ic, kopf, kl] = STATUS[art] || ['info', 'Keine Sperrung bekannt', 'ux'];
  return h('div', { class: 'hinweis ' + kl }, icon(ic), h('div', {}, h('b', {}, kopf), txt || 'Vor der Tour kurz auf der Tourenseite nachsehen.', wer && h('span', {}, ' Auskunft: ', wer, nr ? ', ' : '.', nr && tel(nr)), ' ', h('span', { css: 'color:var(--matt)' }, `Stand ${SPERRSTAND}.`)));
}
/* ---------- Parken ---------- */
const parkpreis = q => gross1(q.preis || 'Gebühr nicht angegeben');
const navi = (q, text, google) => h('a', { class: 'tat', ...google ? { href: `https://www.google.com/maps/dir/?api=1&destination=${q.pos}&travelmode=driving`, target: '_blank', rel: 'noopener' } : apple ? { href: `maps://?daddr=${q.pos}&dirflg=d` } : { href: `https://maps.apple.com/?daddr=${q.pos}&dirflg=d`, target: '_blank', rel: 'noopener' } }, icon('navi'), text);
function parklage(t, q) { // wie der Parkplatz zur Strecke liegt, Entfernungen als Luftlinie
  const st = strecke(t), m = x => x < 950 ? `${Math.round(x / 50) * 50 || 50} m` : `${zahl(x / 1000, 1)} km`, [an, ab] = q === t.parken[0] ? amAuto(t) : [];
  if (an) return ab ? 'Hier beginnt und endet die Runde.' : `Hier geht es los${t.zurueck ? ', zurück kommt ihr ' + t.zurueck : ''}.`;
  if (!st) { const d = abstand(q.pos, t.start); return d < 120 ? 'Direkt am Start.' : `Bis zum Start rund ${m(d)} Luftlinie.`; }
  const n = naechster(st, q.pos), bei = t.route === 'park' ? '' : ` bei km ${zahl(n.m / 1000, 1)}`; return n.ab < 60 ? `Liegt an der Strecke${bei}.` : `Bis zur Strecke${bei} rund ${m(n.ab)} Luftlinie.`;
}
function parkTeil(t) {
  const [p, ...mehr] = t.parken, platz = (q, kl) => h('div', { class: 'parkplatz' }, h('span', { class: 'parkschild' + kl, 'aria-hidden': 'true' }, 'P'), h('div', {}, h('b', {}, q.name), h('em', {}, parkpreis(q)), (q.info ? gross1(q.info) + '. ' : '') + parklage(t, q)));
  return teil('Parken und Anfahrt', null, platz(p, ''), h('div', { class: 'taten' }, navi(p, 'Apple Karten'), navi(p, 'Google Maps', true)),
    mehr.length > 0 && h('div', { class: 'ausweichen' }, h('h4', {}, 'Falls voll'), mehr.map(q => h('div', {}, platz(q, ' zweit'), navi(q, 'Hinfahren')))),
    h('p', { class: 'klein' }, 'Parkplatz laut ', link('OpenStreetMap', 'https://www.openstreetmap.org/' + p.osm), `, Stand ${PARKSTAND}. Gebühren vor Ort prüfen.`));
}
function baueDetail(t) {
  const st = strecke(t), bike = t.sport === 'bike', hs = st?.h?.length ? [Math.min(...st.h), Math.max(...st.h)] : null;
  const fav = h('button', { type: 'button', class: 'rund', 'aria-label': 'Favorit', 'aria-pressed': String(!!EIGEN[t.id]?.fav), onclick() { eintragen(t.id, { fav: !EIGEN[t.id]?.fav }); fav.setAttribute('aria-pressed', String(EIGEN[t.id].fav)); frischeKarte(t); } }, icon('herz'));
  const klapp = h('button', { type: 'button', class: 'rund nur-klein', 'aria-label': 'Karte groß zeigen', onclick() { grosseKarte(!Z.nurKarte); } }, icon('karte'));
  D = { t, klapp, plan: h('section', { class: 'teil' }), woche: h('section', { class: 'teil' }), eigen: h('div', {}), gpx: h('div', {}), bilder: h('div', {}) }; D.bilder.append(galerie(t));
  const wert = (ic, dt, dd, kl) => h('div', {}, h('dt', {}, icon(ic), dt), h('dd', {}, dd, kl && h('small', {}, kl)));
  return h('article', { class: 'blatt', css: `--f:var(--${t.sport})` },
    h('header', { class: 'blattkopf' }, h('div', { css: 'flex:1', onclick() { if (Z.nurKarte) grosseKarte(false); } }, h('h2', { tabindex: -1 }, t.name), h('p', {}, SPORT[t.sport] + ', ' + t.gebiet)), klapp, fav, h('button', { type: 'button', class: 'rund', 'aria-label': 'Schließen', onclick: schliesse }, icon('x'))),
    D.bilder,
    h('section', { class: 'teil' }, h('p', { class: 'kurz' }, t.kurz),
      h('dl', { class: 'zahlen' },
        wert('auto', 'Fahrt', std(t.fahrtMin) + ' h', km(t.fahrtKm) + ' einfach'),
        t.km != null && wert('weg', 'Strecke', km(t.km), ROUTE[t.route] || 'zurück ' + t.zurueck),
        t.hm != null && wert('hoch', t.merkmale.includes('Lift') ? 'Je Abfahrt' : 'Aufstieg', zahl(t.hm) + ' m', hs && !bike ? `${hs[0]} bis ${hs[1]} m` : null),
        wert('uhr', bike && t.dauerArt === 'frei' ? 'Vor Ort' : 'Dauer', std(t.dauer) + ' h', t.dauerArt === 'frei' ? 'nach Lust' : t.dauerArt || 'laut Tour'),
        wert('haus', 'Von Tür zu Tür', std(t.gesamt) + ' h', t.tagestour ? `mit ${t.pause} min Pause` : 'besser mit Übernachtung'),
        t.note ? wert('stern', 'Bewertung', zahl(t.note[0], 1), t.note[2]) : EIGEN[t.id]?.sterne ? wert('stern', 'Bewertung', zahl(EIGEN[t.id].sterne, 1), 'eure') : null),
      h('p', { class: 'stufe' }, gipfel(t.stufe), h('span', {}, `${bike ? 'Technik' : 'Alpin'} ${t.stufe} von 5: ${(bike ? STUFE_BIKE : STUFE_ALPIN)[t.stufe]}`))),
    D.plan, parkTeil(t), D.woche,
    st && hs && teil('Höhenprofil', 'Finger darüber ziehen, der Punkt wandert auf der Karte mit', profil(t, st)),
    teil('Charakter', null, h('div', { class: 'chips' }, t.merkmale.map(m => h('span', {}, m))),
      h('dl', { class: 'angaben' }, zeile('Technik', t.technik), !amAuto(t)[0] && zeile('Start', t.startort), zeile('Saison', gross1(t.wann)), zeile('Mit Kind', t.kind), bike && zeile('E-Bike', t.ebike || 'keine Angabe'), zeile('Variante', t.mehr), t.einkehr && zeile('Einkehr', [t.einkehr[0] + ', ', tel(t.einkehr[1])]))),
    teil('Sperrungen', null, statusTeil(t)),
    teil('GPX und Karte für unterwegs', null, D.gpx),
    teil('Bewertung', null, t.note ? h('p', { class: 'note' }, h('b', {}, zahl(t.note[0], 1)), h('span', {}, h('span', { class: 'sterne' }, [1, 2, 3, 4, 5].map(i => icon('stern', i <= Math.round(t.note[0]) ? 'voll' : ''))), h('br'), t.note[4] === 'Redaktionstest' ? 'von 5 im Test von ' : t.note[1] ? zahl(t.note[1]) + (t.note[1] === 1 ? ' Bewertung bei ' : ' Bewertungen bei ') : 'bei ', t.note[3] ? link(t.note[2], t.note[3]) : t.note[2], t.note[4] && t.note[4] !== 'Redaktionstest' ? ', ' + t.note[4] : '')) : h('p', { css: 'color:var(--matt)' }, 'Noch keine Portalbewertung eingetragen. Vergebt hier eure eigene.'), D.eigen),
    teil('Mehr zur Tour', null, h('div', { class: 'verweise' }, t.links.map(([a, b]) => h('a', { href: b, target: '_blank', rel: 'noopener' }, icon('extern'), a)))));
}

/* ---------- Tagesplan und Wetter im Blatt ---------- */
function spanne(a, b) { // „Sa 9 bis 20 Uhr“
  const tag = z => ausIso(iso(new Date(z))).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', ''), std1 = z => uhrzeit(z).replace(/^0/, '').replace(':00', ''); if (!isFinite(b)) return `ab ${tag(a)} ${std1(a)} Uhr`;
  return iso(new Date(a)) === iso(new Date(b)) ? `${tag(a)} ${std1(a)} bis ${std1(b)} Uhr` : `${tag(a)} ${std1(a)} Uhr bis ${tag(b)} ${std1(b)} Uhr`;
}
function planText(t, u) {
  const p = u.plan, w = u.w; return [`${tagLang(Z.tag)}: ${t.name} (${t.gebiet})`, `Los um ${uhr(p.los)}, Start ${uhr(p.start)}, am Auto ${uhr(p.auto)}, zu Hause ${uhr(p.daheim)}`,
    [t.km != null && km(t.km), t.hm != null && zahl(t.hm) + ' Hm', `${t.sport === 'bike' ? 'Technik' : 'alpin'} ${t.stufe} von 5`].filter(Boolean).join(', '), w && `Wetter auf Tour: ${wetter.grad(w)}, ${wetter.risiko(w)}, Böen bis ${w.b} km/h${w.sh >= 1 ? `, ${zahl(w.sh)} cm Schnee` : ''}`, `Parken: ${t.parken[0].name} (${t.parken[0].preis || 'Gebühr nicht angegeben'}), https://maps.apple.com/?daddr=${auto(t)}`].filter(Boolean).join('\n');
}
function zeichneTagteil() {
  if (!D) return; const { t } = D, u = urteil(t, Z.tag), w = u.w, p = u.plan, kl = u.n == null ? 'ux' : 'u' + u.n, schritt = (ic, z, txt) => h('li', {}, h('em', {}, icon(ic)), h('b', {}, z), txt);
  const tafel = (ic, a, b) => h('li', {}, icon(ic), h('b', {}, a), b), sonneH = w && Math.round(w.s / 30) / 2, station = wetter.stationsName(t);
  const quelle = !w ? 'Für diesen Tag liegt keine Prognose vor.' : u.nurDwd ? `Vorhersage nur vom DWD, Station ${station}.` : !u.zwei ? 'Bisher nur Open-Meteo, der DWD wird noch gefragt.' : u.einig ? `Open-Meteo und DWD (${station}) sind sich beim Regen einig.` : `Beim Regen uneinig: Open-Meteo ${w.p} %, DWD (${station}) ${u.wd.p} %.`;
  D.plan.replaceChildren(h('div', { class: 'plan ' + kl },
    h('h3', {}, u.n != null && icon(URTEIL[u.n][1]), tagLang(Z.tag) + (u.n == null ? '' : ': ' + ['passt', 'mit Vorsicht', 'eher nicht'][u.n])),
    u.g.length ? h('p', {}, h('b', {}, gross1(u.g.map(x => x.txt).join(', ')) + '.')) : null,
    w && h('ul', { class: 'tafel' }, tafel(w.hi <= 0 ? 'kalt' : 'wetterfahne', wetter.grad(w), 'auf Tour'), tafel(w.art === 'schnee' ? 'flocke' : 'tropfen', w.p + ' %', w.mm >= .3 ? zahl(w.art === 'schnee' ? w.cm : w.mm, w.mm < 2 ? 1 : 0) + (w.art === 'schnee' ? ' cm' : ' mm') : { regen: 'Regen', schnee: 'Schnee', schneeregen: 'Schneeregen' }[w.art]), tafel('wind', String(w.b), 'km/h Böen'), w.sonneDa && tafel('sonne', zahl(sonneH, sonneH % 1 ? 1 : 0) + ' h', 'Sonne'), w.sh >= 1 && tafel('flocke', zahl(w.sh) + ' cm', 'Schnee liegt')),
    h('ul', { class: 'fahrplan' }, schritt('auto', uhr(p.los), 'losfahren'), schritt(t.sport, uhr(p.start), 'Start'), schritt('auto', uhr(p.auto), 'am Auto'), schritt('haus', uhr(p.daheim), 'zu Hause')),
    h('p', { class: 'klein', css: 'color:var(--tinte)' }, p.zuSpaet ? `Dafür hättet ihr bis ${uhr(p.zuLang ? p.los : p.spaetestens)} losfahren müssen. Sonnenuntergang ist um ${uhr(p.unter)}.` : p.zuLang ? p.auto <= p.unter ? `Auch mit Start bei Sonnenaufgang (${uhr(p.auf)}) seid ihr erst ${Math.round(p.unter - p.auto)} Minuten vor Sonnenuntergang (${uhr(p.unter)}) am Auto. Abkürzen oder auf längere Tage legen.` : `Die Sonne geht um ${uhr(p.auf)} auf und um ${uhr(p.unter)} unter. Abkürzen, Stirnlampen mitnehmen oder auf längere Tage legen.` : `${p.verschoben ? 'Der Start liegt später, weil das Wetter dann besser ist. ' : ''}Spätestens um ${uhr(p.spaetestens)} losfahren, dann seid ihr eine Stunde vor Sonnenuntergang (${uhr(p.unter)}) am Auto.`),
    h('button', { type: 'button', class: 'leise', async onclick() { const r = await teileText(planText(t, urteil(t, Z.tag))); if (r === 'kopiert') hinweis('Plan kopiert.'); if (r === 'fehler') hinweis('Teilen geht in diesem Browser nicht.'); } }, icon('teilen'), 'Plan teilen')));
  const warn = wetter.warnungenFuer(t, Z.tag, p.start, p.auto).map(x => h('div', { class: 'hinweis ' + (x.n ? 'u' + x.n : 'ux') }, icon('achtung'), h('div', {}, h('b', {}, `DWD-Warnung: ${x.titel}, ${spanne(x.von, x.bis)}`), x.text)));
  const pos = $('.woche', D.woche)?.scrollLeft || 0, st = wetter.stand, std1 = wetter.stunden(t, Z.tag, Math.min(p.start - 120, 8 * 60), Math.max(p.auto + 90, 17 * 60)), hoch = wetter.reihe(t)?.hoehe;
  const streifen = std1.length ? h('div', { class: 'stunden', role: 'list', 'aria-label': 'Wetter je Stunde' }, std1.map(x => { const auf = x.h * 60 > p.start && (x.h - 1) * 60 < p.auto; return h('div', { role: 'listitem', class: auf && 'auf-tour' }, h('span', {}, x.h + ' Uhr'), icon(x.k), h('b', {}, zahl(x.t) + '°'), h('span', { class: x.p > wetter.GRENZEN.regen && x.k !== 'schnee' && 'viel' }, x.p == null ? '–' : x.p + ' %'), h('span', {}, x.cm >= .1 ? zahl(x.cm, 1) + ' cm' : x.mm >= .1 ? zahl(x.mm, 1) + ' mm' : '–'), h('span', { class: x.b > wetter.GRENZEN.boe && 'viel' }, icon('wind'), x.b == null ? '–' : String(x.b))); })) : null;
  const neuerTag = D.tag !== Z.tag; D.tag = Z.tag;
  D.woche.replaceChildren(h('h3', {}, 'Wetter', h('small', {}, hoch != null ? `zur Tourzeit, auf ${zahl(hoch)} m Höhe` : 'zur Tourzeit')), ...warn,
    h('div', { class: 'woche' }, TAGE.map(d => {
      const v = urteil(t, d), x = v.w;
      return h('button', { type: 'button', 'aria-pressed': String(d === Z.tag), 'aria-label': tagLang(d) + (x ? `: ${zahl(x.hi)} Grad, ${wetter.risiko(x)}, Böen ${x.b}` : ', keine Prognose'), onclick() { setzeTag(d); } }, h('span', { css: 'color:inherit;font-weight:600' }, tagKurz(d)), x ? [icon(x.k), h('b', {}, zahl(x.hi) + '°'), h('span', {}, zahl(x.lo) + '°'), h('span', {}, icon(x.art === 'schnee' ? 'flocke' : 'tropfen'), x.p + ' %'), h('span', {}, icon('wind'), String(x.b))] : h('span', {}, 'offen'), urteilMarke(v, true));
    })),
    streifen && h('p', { class: 'zwischen' }, tagLang(Z.tag) + ', Stunde für Stunde'), streifen,
    h('p', { class: 'klein' }, quelle, st.om ? ` Stand ${zeitpunkt(st.om)}.` : '', ' ', link('Gegenprobe bei yr.no', `https://www.yr.no/en/forecast/daily-table/${t.start[0].toFixed(3)},${t.start[1].toFixed(3)}`)));
  if (pos) $('.woche', D.woche).scrollLeft = pos; const erst = streifen && $('.auf-tour', streifen); if (erst) streifen.scrollLeft = neuerTag || !D.stundenX ? erst.offsetLeft - streifen.offsetLeft - 16 : D.stundenX; streifen?.addEventListener('scroll', () => D && (D.stundenX = streifen.scrollLeft), { passive: true });
  zeichneGpx();
}
function profil(t, st) {
  const box = h('div', { class: 'profil' }), svg = s('svg', { role: 'img', 'aria-label': `Höhenprofil von ${Math.min(...st.h)} bis ${Math.max(...st.h)} Metern` }); box.append(svg);
  const L0 = laenge(st), lo = Math.floor((Math.min(...st.h) - 10) / 50) * 50, hi = Math.max(lo + 100, Math.ceil((Math.max(...st.h) + 10) / 50) * 50), U = 24, O = 16, H = 150; let B = 0, zeiger;
  const X = m => 38 + (B - 44) * m / L0, Y = e => O + (H - O - U) * (1 - (e - lo) / (hi - lo));
  const male = () => {
    B = box.clientWidth; if (!B) return; svg.setAttribute('viewBox', `0 0 ${B} ${H}`);
    const pk = st.h.map((e, i) => X(Math.min(L0, i * st.schritt)).toFixed(1) + ' ' + Y(e).toFixed(1)), mitte = Math.round((lo + hi) / 2 / 50) * 50, ks = L0 > 20000 ? 5000 : L0 > 9000 ? 2000 : L0 > 3000 ? 1000 : 200, xs = []; for (let m = 0; m <= L0; m += ks) xs.push(m);
    zeiger = s('g', { class: 'zeiger', visibility: 'hidden' }, s('line', { y1: O, y2: H - U }), s('circle', { r: 5.5 }), s('text', { y: 11 }));
    svg.replaceChildren(...[lo, mitte, hi].map(e => s('line', { class: 'gitter', x1: 38, x2: B - 6, y1: Y(e), y2: Y(e) })), s('path', { class: 'flaeche', d: `M${X(0)} ${Y(lo)}L${pk.join('L')}L${X(L0)} ${Y(lo)}Z` }), s('path', { class: 'linie', d: 'M' + pk.join('L') }),
      ...[lo, mitte, hi].map(e => s('text', { x: 33, y: Y(e) + 4, 'text-anchor': 'end' }, String(e))), ...xs.map((m, i) => s('text', { x: X(m), y: H - 6, 'text-anchor': i ? 'middle' : 'start' }, zahl(m / 1000, ks < 1000 ? 1 : 0) + (i ? '' : ' km'))), zeiger);
  };
  const zeig = e => {
    if (!B || !zeiger) return; const r = svg.getBoundingClientRect(), m = grenze((e.clientX - r.left - 38) / (B - 44) * L0, 0, L0), hh = hoehe(st, m), x = X(m);
    zeiger.setAttribute('visibility', 'visible'); const [l, c, x2] = zeiger.children; l.setAttribute('x1', x); l.setAttribute('x2', x); c.setAttribute('cx', x); c.setAttribute('cy', Y(hh)); x2.textContent = `km ${zahl(m / 1000, 1)}, ${zahl(hh)} m`; x2.setAttribute('x', grenze(x, 60, B - 60)); x2.setAttribute('text-anchor', 'middle'); setzeZeiger(ort(st, m));
  };
  svg.addEventListener('pointerdown', zeig); svg.addEventListener('pointermove', e => (e.pointerType !== 'touch' || e.buttons || e.pressure) && zeig(e)); svg.addEventListener('touchmove', e => zeig(e.touches[0]), { passive: true });
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { zeiger?.setAttribute('visibility', 'hidden'); zeigerWeg(); } });
  new ResizeObserver(male).observe(box); return box;
}

/* ---------- GPX und Karte für unterwegs ---------- */
const GPXART = 'application/gpx+xml', packt = {}; // packt: laufende Speicherungen mit Fortschritt
function zeichneGpx() {
  if (!D) return; const { t } = D, st = strecke(t), eig = EIGENE_GPX[t.id], m = D.meldung ??= h('p', { class: 'meldung', role: 'status' });
  const sag = x => m.textContent = x, datei = h('input', { type: 'file', accept: '.gpx,application/gpx+xml', id: 'gpx-datei', 'aria-label': 'Eigene GPX-Datei wählen', async onchange() { const f = datei.files[0]; if (!f) return; sag('Datei wird gelesen …'); try { await gpxSichern(t.id, await gpxLesen(f)); oeffne(t.id); } catch (e) { sag(e.message || 'Die Datei ließ sich nicht lesen.'); } datei.value = ''; } });
  const amP = amAuto(t).filter(Boolean).length, herkunft = eig ? `Eure Datei „${eig.name}“, ${km(eig.km)}.` : st ? [`Der Track ist ${km(Math.round(st.km * 10) / 10)} lang${['', ' und beginnt am Parkplatz', ', beginnt und endet am Parkplatz'][amP]}.`, t.gpxText, st.art === 'osm' ? 'Verlauf aus OpenStreetMap, nicht abgelaufen.' : 'Entlang der beschriebenen Wegpunkte nachgebaut, nicht abgelaufen.'].filter(Boolean).join(' ') : (t.gpxText || 'Für diese Tour liegt noch kein Track in der App. Das GPX gibt es meist auf der Tourenseite unten. Danach hier hinzufügen, dann liegt die Strecke auch auf der Karte.');
  const teilen = async () => { const r = await teileDatei(new Blob([gpxDatei(t, st)], { type: GPXART }), gpxName(t)); sag({ geteilt: '', abgebrochen: '', geladen: 'Die GPX-Datei liegt bei den Downloads.', fehler: 'Teilen hat nicht geklappt. Nehmt den Weg über Safari.' }[r]); };
  const safari = st && !eig && alsApp && apple && h('a', { class: 'leise', href: new URL(gpxAdresse(t), document.baseURI).href.replace(/^https:/, 'x-safari-https:') }, 'Oder über Safari laden');
  const p = packen[t.id], laeuft = packt[t.id] != null, text = f => `Wird gespeichert, ${Math.round(f * 100)} %`;
  const packKnopf = h('button', { type: 'button', class: 'tat breit', disabled: laeuft, async onclick() {
    if (packen[t.id]) { await entpacke(t.id); hinweis('Karte und Fotos sind vom Gerät gelöscht.'); zeichneGpx(); return; }
    packt[t.id] = 0; zeichneGpx();
    try { const x = await packe(t, st, fotos(t), f => { packt[t.id] = f; if (D?.t === t) D.packText.textContent = text(f); }); hinweis(`Gespeichert, ${megabyte(x.bytes)}. Karte und Fotos gehen jetzt auch ohne Netz.`); } catch (e) { hinweis(e.message, { dauer: 8000 }); }
    delete packt[t.id]; zeichneGpx();
  } }, icon(p ? 'ok' : 'einpacken'), D.packText = h('span', {}, laeuft ? text(packt[t.id]) : p ? `Für unterwegs gespeichert (${megabyte(p.bytes)}), entfernen` : 'Karte für unterwegs speichern'));
  D.gpx.replaceChildren(h('p', { css: 'margin-bottom:10px' }, herkunft), h('div', { class: 'taten' },
    st && h('button', { type: 'button', class: 'tat haupt breit', onclick: teilen }, icon('teilen'), 'GPX teilen'),
    packKnopf, h('label', { class: 'tat breit' }, icon('hoch-laden'), eig ? 'Andere GPX-Datei' : 'Eigene GPX hinzufügen', datei), eig && h('button', { type: 'button', class: 'tat breit', onclick() { gpxWeg(t.id); } }, icon('weg-damit'), 'Eigene GPX entfernen')),
    st && apple ? h('p', { class: 'klein' }, 'Auf die Garmin: „In Dateien sichern“ wählen, dann in der App Dateien die GPX antippen, teilen und Connect wählen. ', safari || '') : '', m);
}
export async function alleTracks() { const mit = T.filter(strecke); return teileDatei(zip(mit.map(t => [gpxName(t), gpxDatei(t, strecke(t))])), 'Trail-Finder GPX.zip'); }

/* ---------- Eigene Einträge ---------- */
const jetztIso = () => new Date().toISOString(), melde = (id, txt) => { if (D?.t.id === id && D.melde) D.melde.textContent = txt; }; let eintragUhr = {};
function eintragen(id, neu) {
  EIGEN[id] = { sterne: 0, notiz: '', datum: '', fav: false, ...EIGEN[id], ...neu, stand: jetztIso() }; sp.dauerhaft(); clearTimeout(eintragUhr[id]); melde(id, 'Speichert …');
  eintragUhr[id] = setTimeout(async () => { try { await sp.leg('eintraege', id, { ...EIGEN[id] }); melde(id, 'Auf diesem Gerät gespeichert.'); } catch { melde(id, 'Nicht gespeichert. Ist der Speicher voll?'); } }, 300);
}
function zeichneEigenes() {
  if (!D) return; const { t } = D, e = EIGEN[t.id] || {};
  if (!D.sterne) {
    D.melde = h('p', { class: 'meldung', role: 'status' });
    D.sterne = [1, 2, 3, 4, 5].map(i => h('button', { type: 'button', 'aria-label': i + (i === 1 ? ' Stern' : ' Sterne'), onclick() { eintragen(t.id, { sterne: EIGEN[t.id]?.sterne === i ? 0 : i }); zeichneEigenes(); } }, icon('stern')));
    D.datum = h('input', { type: 'date', id: 'e-datum', onchange() { eintragen(t.id, { datum: D.datum.value }); } });
    D.notiz = h('textarea', { id: 'e-notiz', placeholder: 'Wie war es? Schlüsselstelle, Highlight, gesperrt?', oninput() { eintragen(t.id, { notiz: D.notiz.value }); } });
    const bild = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'e-bild', 'aria-label': 'Eigene Bilder wählen', async onchange() { const l = [...bild.files]; bild.value = ''; await bilderSichern(t.id, l); } });
    D.eigen.replaceChildren(h('div', { class: 'meine' }, h('h3', {}, 'Eure Bewertung'), h('div', { class: 'sterne', role: 'group', 'aria-label': 'Eure Sterne' }, D.sterne), h('label', { class: 'feld' }, 'Gemacht am', D.datum), h('label', { class: 'feld' }, 'Notiz', D.notiz), h('label', { class: 'tat' }, icon('kamera'), 'Eigene Bilder hinzufügen', bild), D.melde));
  }
  D.sterne.forEach((b, i) => { b.classList.toggle('voll', i < (e.sterne || 0)); b.setAttribute('aria-pressed', String(i + 1 === e.sterne)); });
  if (document.activeElement !== D.datum) D.datum.value = e.datum || ''; if (document.activeElement !== D.notiz) D.notiz.value = e.notiz || '';
}
async function verkleinern(f) {
  const i = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f)), k = Math.min(1, 2000 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return new Promise((ok, nein) => c.toBlob(b => b ? ok(b) : nein(Error('Bild nicht lesbar')), 'image/jpeg', .86));
}
function setzeBilder(alle) {
  const alt = Object.values(EIGENE_BILDER).flat(); for (const k in EIGENE_BILDER) delete EIGENE_BILDER[k];
  for (const [key, b] of Object.entries(alle)) { const da = alt.find(x => x.eigen === key); (EIGENE_BILDER[b.tour] ??= []).push(da || { eigen: key, url: URL.createObjectURL(b.blob), t: 'Eigenes Bild', zeit: b.zeit || '' }); }
  for (const l of Object.values(EIGENE_BILDER)) l.sort((a, b) => a.zeit < b.zeit ? -1 : 1);
}
async function bilderNeu() { setzeBilder(await sp.alle('bilder')); T.forEach(baueKarte); zeichne(false); D?.bilder.replaceChildren(galerie(D.t)); }
async function bilderSichern(id, l) {
  let n = 0; sp.dauerhaft(); for (const f of l) { melde(id, `Bild ${n + 1} von ${l.length} wird gespeichert …`); try { await sp.leg('bilder', id + '-' + Date.now().toString(36) + n, { tour: id, zeit: jetztIso(), blob: await verkleinern(f) }); n++; } catch { melde(id, 'Ein Bild ließ sich nicht speichern.'); break; } }
  await bilderNeu(); if (n === l.length) melde(id, n + (n === 1 ? ' Bild' : ' Bilder') + ' auf diesem Gerät gespeichert.');
}
async function bildWeg(f) { await sp.weg('bilder', f.eigen); URL.revokeObjectURL(f.url); await bilderNeu(); }
async function gpxSichern(id, g) { g.stand = jetztIso(); EIGENE_GPX[id] = g; sp.dauerhaft(); const { p, m, ...rein } = g; await sp.leg('gpx', id, rein); }
async function gpxWeg(id) { delete EIGENE_GPX[id]; await sp.weg('gpx', id).catch(() => { }); zeichne(false); if (D) oeffne(id); }
async function ladeEigenes() {
  const [e, g, b] = await Promise.all(['eintraege', 'gpx', 'bilder'].map(l => sp.alle(l).catch(() => ({})))); for (const [ziel, neu] of [[EIGEN, e], [EIGENE_GPX, g]]) { for (const k in ziel) if (!(k in neu)) delete ziel[k]; Object.assign(ziel, neu); } setzeBilder(b);
}

/* ---------- Großansicht ---------- */
function LIZENZ(l) { // Adresse des Lizenztexts zu einem Kürzel wie „CC BY-SA 4.0“
  if (l === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/deed.de'; const m = /^CC (BY(?:-SA)?) (\d\.\d)( DE)?$/.exec(l); return m && `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/${m[3] ? 'de/' : 'deed.de'}`;
}
function licht(l, i) {
  const d = $('#licht'), band = h('div', { class: 'band', tabindex: 0 }), stand = h('span', { class: 'stand' }), geh = n => band.scrollTo({ left: grenze(Math.round(band.scrollLeft / band.clientWidth) + n, 0, l.length - 1) * band.clientWidth, behavior: ruhig ? 'auto' : 'smooth' });
  band.append(...l.map(f => {
    let sicher; const loeschen = f.eigen && h('button', { type: 'button', css: 'min-height:44px;text-decoration:underline', onclick() { if (sicher) { bildWeg(f); d.close(); } else { sicher = true; loeschen.textContent = 'Wirklich löschen?'; } } }, 'Bild löschen');
    return h('figure', {}, h('div', {}, h('img', { src: fotoSrc(f), alt: f.t, loading: 'lazy' })), h('figcaption', {}, h('b', {}, f.t), f.eigen ? loeschen : ['Foto: ', f.a, ', ', LIZENZ(f.l) ? link(f.l, LIZENZ(f.l)) : f.l, ', ', link('Original bei Wikimedia Commons', f.u), ' (verkleinert, zugeschnitten)']));
  }));
  band.addEventListener('scroll', () => { stand.textContent = Math.round(band.scrollLeft / Math.max(1, band.clientWidth)) + 1 + ' von ' + l.length; }, { passive: true });
  d.replaceChildren(band, stand, h('button', { type: 'button', class: 'rund zu', 'aria-label': 'Schließen', onclick() { d.close(); } }, icon('x')), l.length > 1 && h('button', { type: 'button', class: 'rund rueck', 'aria-label': 'Voriges Bild', onclick() { geh(-1); } }, icon('links')) || '', l.length > 1 && h('button', { type: 'button', class: 'rund vor', 'aria-label': 'Nächstes Bild', onclick() { geh(1); } }, icon('rechts')) || '');
  d.onkeydown = e => { if (e.key === 'ArrowRight') { e.preventDefault(); geh(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); geh(-1); } };
  d.showModal(); band.scrollLeft = i * band.clientWidth; stand.textContent = i + 1 + ' von ' + l.length; band.focus();
}

/* ---------- Filterblatt ---------- */
const knopfreihe = (ziel, l, an, tu) => $(ziel).replaceChildren(...l.map(([k, inh]) => h('button', { type: 'button', 'aria-pressed': String(an(k)), onclick() { tu(k); alles(); } }, inh)));
const dreh = (l, k) => l.includes(k) ? l.filter(x => x !== k) : [...l, k];
const FOLGE = ['Klettersteig', 'Grat', 'Kletterstellen', 'Leitern', 'Seile', 'Klamm', 'Blockwerk', 'Felsen', 'Gipfel', 'Höhle', 'Wasser', 'Aussicht', 'Burg', 'Singletrail', 'Wurzeln', 'Steinfelder', 'Sprünge', 'Drops', 'Flow', 'Lift', 'Höhenmeter', 'Rennen'];
function zeichneFilter() {
  knopfreihe('#f-rund', [[true, 'Nur Rundtouren'], [false, 'Alle Touren']], k => Z.rund === k, k => Z.rund = k);
  knopfreihe('#f-reise', Object.entries(REISE), k => Z.reise === k, k => Z.reise = k);
  knopfreihe('#f-laenge', Object.entries(LAENGE).map(([k, v]) => [k, v[0]]), k => Z.laenge.includes(k), k => Z.laenge = dreh(Z.laenge, k));
  knopfreihe('#f-stufe', [1, 2, 3, 4, 5].map(n => [n, n === 1 ? 'egal' : [gipfel(n)]]), k => Z.stufe === k, k => Z.stufe = k);
  const alle = {}; T.filter(t => Z.sport.includes(t.sport)).forEach(t => t.merkmale.forEach(m => alle[m] = (alle[m] || 0) + 1)); knopfreihe('#f-merk', FOLGE.filter(m => alle[m] || Z.merk.includes(m)).map(m => [m, m]), k => Z.merk.includes(k), k => Z.merk = dreh(Z.merk, k));
  $('#f-fahrt').value = Z.fahrt; $('#o-fahrt').textContent = Z.fahrt >= 240 ? 'egal' : std(Z.fahrt) + ' h'; $('#f-zeit').value = Z.zeit; $('#o-zeit').textContent = Z.zeit >= 16 ? 'egal' : Z.zeit + ' h'; if (document.activeElement !== $('#suche')) $('#suche').value = Z.suche;
  const f = $('#f-schalter'); if (!$('.schalter', f)) f.append(...Object.entries(NUR).map(([k, v]) => h('label', { class: 'schalter' }, gross1(v), h('input', { type: 'checkbox', id: 'n-' + k, onchange(e) { Z[k] = e.target.checked; alles(); } })))); Object.keys(NUR).forEach(k => $('#n-' + k).checked = Z[k]);
  $('#f-fertig').textContent = anzahl() + ' zeigen';
}
$('#f-fahrt').addEventListener('input', e => { Z.fahrt = +e.target.value; alles(); });
$('#f-zeit').addEventListener('input', e => { Z.zeit = +e.target.value; alles(); });
$('#suche').addEventListener('input', e => { Z.suche = e.target.value; alles(); });
$('#f-leer').addEventListener('click', () => { Object.assign(Z, structuredClone(LEER)); $('#suche').value = ''; alles(); });
$('#filter-knopf').addEventListener('click', () => { zeichneFilter(); $('#filter').showModal(); });
$('#mehr-knopf').addEventListener('click', () => zeigeMehr());
$('#quellen-knopf').addEventListener('click', () => zeigeMehr('quellen'));
$('#wetter-stand').addEventListener('click', () => { if (wetter.stand.laedt) return; if (!wetter.stand.fehler && Date.now() - wetter.stand.om < 5 * 60e3) hinweis(`Das Wetter ist frisch, geladen um ${uhrzeit(wetter.stand.om)} Uhr.`); else wetter.lade(T, Z.tag, true); });
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'licht' || e.target.closest('[data-zu]')) d.close(); }));
$('#filter').addEventListener('close', () => { if (!Z.detail && !Z.liste) zeigeAlle(); });
$$('.sport button').forEach(b => b.addEventListener('click', () => { const k = b.dataset.sport, alle = Object.keys(SPORT); Z.sport = Z.sport.length === alle.length ? [k] : dreh(Z.sport, k); if (!Z.sport.length) Z.sport = alle; alles(); if (!Z.liste) zeigeAlle(); }));
$('#sortierung').addEventListener('change', e => { Z.sort = e.target.value; zeichne(); $('#touren').scrollTo(0, 0); });
$('#liste-knopf').addEventListener('click', () => setzeListe(!Z.liste));
$('#alles').addEventListener('click', () => zeigeAlle());
$('#rein').addEventListener('click', () => karte.zoomIn(1)); $('#raus').addEventListener('click', () => karte.zoomOut(1));
addEventListener('keydown', e => { if (e.key === 'Escape' && Z.detail && !$('dialog[open]')) schliesse(); });
addEventListener('hashchange', ausAdresse);
function ausAdresse() { const id = location.hash.slice(1).toUpperCase(); if (T.some(t => t.id === id)) { if (!Z.detail || Z.wahl !== id) oeffne(id); } else if (Z.detail) schliesse(); }
const masse = new ResizeObserver(() => { app.style.setProperty('--oben', $('#oben').offsetHeight + 'px'); app.style.setProperty('--unten', $('#unten').offsetHeight + 'px'); }); masse.observe($('#oben')); masse.observe($('#unten'));
new ResizeObserver(() => karte.invalidateSize({ pan: false })).observe($('#karte'));

/* ---------- Wetter kommt an ---------- */
wetter.beiAenderung(() => { if (!T.length) return; zeichne(!Z.detail && Date.now() - beruehrt > 4000); if (Z.wahl && !Z.detail) zurKarte(T.find(t => t.id === Z.wahl), false); if ($('#filter').open) zeichneFilter(); if (D) zeichneTagteil(); });
function zurueck() { // App kommt wieder nach vorn
  if (document.hidden || !T.length) return; if (TAGE[0] !== iso(new Date())) { wetter.verwirf(); zeichne(); zeichneTagteil(); } wetter.lade(T, Z.tag);
}
document.addEventListener('visibilitychange', zurueck); addEventListener('online', () => wetter.lade(T, Z.tag)); addEventListener('offline', zeichneStand);
setInterval(() => { if (document.hidden || !T.length) return; wetter.verwirf(); if (!Z.detail) zeichne(false); zurueck(); }, 10 * 60e3); // die Uhr läuft weiter: „heute zu spät“
addEventListener('focusout', () => setTimeout(() => { if (!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) scrollTo(0, 0); }, 60)); // iOS lässt die Seite nach dem Tippen manchmal verschoben

/* ---------- Los ---------- */
async function start() {
  const hol = async n => { const r = await fetch('daten/' + n + '.json'); if (!r.ok) throw Error(n); return r.json(); }; let st, orte;
  try { [T, st, FOTOS, orte] = await Promise.all(['touren', 'strecken', 'fotos', 'wetterorte'].map(hol)); } catch { $('#auftakt p').textContent = 'Die Touren ließen sich nicht laden. Bitte mit Netz noch einmal öffnen.'; return; }
  st.forEach(x => STRECKE[x.id] = x); T.forEach(t => { t.pause = t.dauer >= 240 ? 60 : t.dauer >= 150 ? 30 : 15; t.gesamt = 2 * t.fahrtMin + t.dauer + t.pause; t.tagestour = !t.nacht && t.fahrtMin <= 160; });
  const alt = merken.lies('zustand'); if (alt) for (const k in alt) if (k in Z && typeof alt[k] === typeof Z[k] && Array.isArray(alt[k]) === Array.isArray(Z[k])) Z[k] = alt[k]; if (!Z.sport.length) Z.sport = Object.keys(SPORT); if (!REIHE[Z.sort]) Z.sort = 'best';
  Object.assign(wetter.GRENZEN, merken.lies('grenzen')); await Promise.all([ladeEigenes(), beginnePacken(), wetter.beginne(orte, sp.werte)]);
  zeigeEbenen(); T.forEach(baueKarte); zeichne(); zeigeAlle(liste.filter(t => t.tagestour), false); if (Z.liste) setzeListe(true);
  beginneMehr({ touren: T, strecke, fotos, alleTracks, neuZeichnen: () => { wetter.verwirf(); zeichne(); if (D) zeichneTagteil(); }, eigenesNeu: async () => { await ladeEigenes(); T.forEach(baueKarte); zeichne(); if (D) oeffne(D.t.id, false); }, wetterNeu: () => wetter.lade(T, Z.tag, true) });
  const a = $('#auftakt'); a.classList.add('weg'); setTimeout(() => a.remove(), 300); ausAdresse(); wetter.lade(T, Z.tag); beginneDienst(); installHinweis(); setTimeout(() => pruefePacken(T, strecke, fotos), 15e3);
}
start();
