/* Freiwilliger Abgleich mit einem privaten GitHub-Bereich („trail-finder-daten“ im selben Konto). So bleiben Sterne,
   Notizen, GPX und Bilder erhalten und auf mehreren Geräten gleich. Der Zugangsschlüssel bleibt auf dem Gerät.
     eintraege.json   {eintraege, gpx, bilder, geloescht}, je Eintrag gilt der mit dem jüngeren „stand“
     bilder/<key>.jpg */
import { zeitpunkt, warte } from './hilfe.js';
import { $, h, icon, link, hinweis } from './dom.js';
import * as sp from './speicher.js';
import { fuehreZusammen, gleich } from './mischen.js';

const LOKAL = /^(localhost|127\.)/.test(location.hostname), KONTO = LOKAL ? 'beispiel' : location.hostname.split('.')[0], BEREICH = 'trail-finder-daten';
const API = LOKAL ? location.origin + '/api' : 'https://api.github.com', R = `/repos/${KONTO}/${BEREICH}`;
let X = null, zugang = null, zuletzt = '', zustand = '', lauf = null, nochmal = false, uhr = 0, box = null;

const GRUND = {
  netz: 'Keine Verbindung zu GitHub.', schluessel: 'GitHub kennt diesen Schlüssel nicht oder er ist abgelaufen.', weg: `Der Schlüssel darf nicht auf ${BEREICH} zugreifen, oder es gibt den Bereich noch nicht.`,
  recht: 'Der Schlüssel darf nur lesen. „Contents“ muss auf „Read and write“ stehen.', offen: `${BEREICH} ist öffentlich. Stellt den Bereich bei GitHub erst auf privat.`, warten: 'GitHub bremst gerade. Später noch einmal.', server: 'GitHub antwortet gerade nicht richtig.'
};
class Fehler extends Error { constructor(art) { super(art); this.art = art; } }
async function ruf(weg, { art = 'GET', daten, roh, erlaubt = [], key = zugang?.key } = {}) {
  let a; const ab = new AbortController(), t = setTimeout(() => ab.abort(), 30e3);
  try { a = await fetch(API + weg, { method: art, signal: ab.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + key, Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...daten && { 'Content-Type': 'application/json' } }, body: daten && JSON.stringify(daten) }); }
  catch { throw new Fehler('netz'); } finally { clearTimeout(t); }
  if (a.ok) return { ok: true, status: a.status, j: roh ? await a.blob() : await a.json().catch(() => null) }; if (erlaubt.includes(a.status)) return { ok: false, status: a.status };
  throw new Fehler(a.status === 401 ? 'schluessel' : a.status === 404 ? 'weg' : a.status === 429 || a.headers.get('retry-after') || a.headers.get('x-ratelimit-remaining') === '0' ? 'warten' : a.status === 403 ? 'recht' : 'server');
}
const b64 = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const ausB64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function runde() {
  const [eintraege, gpx, bilder, geloescht] = await Promise.all([sp.alle('eintraege'), sp.alle('gpx'), sp.alle('bilder'), sp.hol('werte', 'geloescht')]);
  const hier = { eintraege, gpx, bilder: Object.fromEntries(Object.entries(bilder).map(([k, b]) => [k, { tour: b.tour, zeit: b.zeit }])), geloescht: geloescht || {} };
  const a = await ruf(`${R}/contents/eintraege.json`, { erlaubt: [404] }); let dort = {}, sha; if (a.ok) { sha = a.j.sha; try { dort = JSON.parse(a.j.encoding === 'base64' ? ausB64(a.j.content) : await (await ruf(`${R}/contents/eintraege.json`, { roh: true })).j.text()); } catch { throw new Fehler('server'); } } else await ruf(R);
  const neu = fuehreZusammen(hier, dort); let geaendert = false;
  for (const k of Object.keys(neu.bilder)) { // erst die Bilder, dann das Verzeichnis
    if (!dort.bilder?.[k]) { const r = await ruf(`${R}/contents/bilder/${k}.jpg`, { art: 'PUT', daten: { message: 'Bild ' + k, content: (await sp.alsText(bilder[k].blob)).split(',')[1] }, erlaubt: [409, 422] }); if (r.status === 409) return false; }
    else if (!bilder[k]) { const r = await ruf(`${R}/contents/bilder/${k}.jpg`, { roh: true, erlaubt: [404] }); if (r.ok) { await sp.leg('bilder', k, { ...neu.bilder[k], blob: new Blob([r.j], { type: 'image/jpeg' }) }, true); geaendert = true; } }
  }
  if (!gleich(neu, { eintraege: {}, gpx: {}, bilder: {}, geloescht: {}, ...dort })) {
    const r = await ruf(`${R}/contents/eintraege.json`, { art: 'PUT', daten: { message: 'Einträge aus der App', content: b64(JSON.stringify(neu, null, 1) + '\n'), sha }, erlaubt: [409, 422] }); if (!r.ok) return false; // inzwischen kam etwas dazu
  }
  for (const l of ['eintraege', 'gpx']) for (const [k, v] of Object.entries(neu[l])) if (!gleich(v, hier[l][k])) { const jetzt = await sp.hol(l, k); if ((jetzt?.stand || '') <= (v.stand || '')) { await sp.leg(l, k, v, true); geaendert = true; } }
  for (const l of ['eintraege', 'gpx', 'bilder']) for (const k of Object.keys(hier[l])) if (!neu[l][k]) { await sp.weg(l, k, true); geaendert = true; }
  await sp.leg('werte', 'geloescht', neu.geloescht); if (geaendert) await X.eigenesNeu(); return true;
}
export function gleicheAb() {
  clearTimeout(uhr); if (!zugang || navigator.onLine === false) return Promise.resolve(); if (lauf) { nochmal = true; return lauf; }
  zustand = 'laeuft'; zeig(); lauf = (async () => {
    try { for (let i = 0; i < 5; i++) { if (await runde()) { zustand = 'ok'; zuletzt = new Date().toISOString(); sp.leg('werte', 'abgleich', { ...zugang, zuletzt }); break; } await warte(400 * (i + 1)); if (i === 4) zustand = 'server'; } }
    catch (e) { zustand = e instanceof Fehler ? e.art : 'server'; if (!(e instanceof Fehler)) console.error(e); }
    lauf = null; zeig(); if (nochmal) { nochmal = false; plane(2000); }
  })(); return lauf;
}
const plane = ms => { clearTimeout(uhr); uhr = setTimeout(gleicheAb, ms); };
export async function beginneAbgleich(x) {
  X = x; const a = await sp.hol('werte', 'abgleich').catch(() => null); if (a?.key) { zugang = { key: a.key }; zuletzt = a.zuletzt || ''; plane(2500); }
  sp.beiSchreiben(() => zugang && plane(4000)); addEventListener('online', () => zugang && plane(1500)); document.addEventListener('visibilitychange', () => zugang && !document.hidden && plane(1500));
}

/* ---------- Oberfläche im Blatt „Mehr“ ---------- */
const BEREICHNEU = `https://github.com/new?${new URLSearchParams({ owner: KONTO, name: BEREICH, visibility: 'private', description: 'Einträge aus dem Trail-Finder' })}`;
const SCHLUESSEL = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Trail-Finder', description: `Liest und schreibt nur ${BEREICH}`, target_name: KONTO, expires_in: '366', contents: 'write' })}`;
async function verbinde(feld, m, k) {
  const key = feld.value.replace(/\s+/g, ''); if (!/^(github_pat_|gh[a-z]_)\w{20,}$/.test(key)) { m.textContent = key ? 'Das ist kein vollständiger Schlüssel. Er beginnt mit github_pat_.' : 'Erst den Schlüssel einfügen.'; return; }
  k.disabled = true; m.textContent = 'Wird geprüft …';
  try { const a = await ruf(R, { key }); if (a.j?.private !== true) throw new Fehler('offen'); zugang = { key }; await sp.leg('werte', 'abgleich', { ...zugang }); sp.dauerhaft(); zeig(); await gleicheAb(); } catch (e) { m.textContent = GRUND[e.art] || GRUND.server; k.disabled = false; }
}
export function abgleichTeil() { box = h('section', { id: 'm-abgleich' }); zeig(); return box; }
function zeig() {
  if (!box) return; const m = h('p', { class: 'meldung', role: 'status' });
  if (zugang) { box.replaceChildren(h('h3', {}, 'Abgleich über GitHub'), h('p', {}, zustand === 'laeuft' ? 'Wird abgeglichen …' : GRUND[zustand] ? GRUND[zustand] + ' Eure Einträge sind auf dem Gerät sicher.' : `Verbunden mit ${BEREICH}. ${zuletzt ? 'Abgeglichen ' + zeitpunkt(zuletzt) + '.' : ''}`), h('div', { class: 'taten' }, h('button', { type: 'button', class: 'tat', disabled: zustand === 'laeuft', onclick: gleicheAb }, icon('neu'), 'Jetzt abgleichen'), h('button', { type: 'button', class: 'tat', async onclick() { zugang = null; zustand = ''; await sp.weg('werte', 'abgleich'); zeig(); hinweis('Getrennt. Eure Einträge bleiben auf dem Gerät.'); } }, icon('x'), 'Trennen'))); return; }
  const feld = h('input', { type: 'password', id: 'a-key', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'github_pat_…' }), los = h('button', { type: 'button', class: 'tat haupt breit', onclick() { verbinde(feld, m, los); } }, 'Verbinden');
  box.replaceChildren(h('h3', {}, 'Abgleich über GitHub'), h('p', {}, 'Freiwillig: Eure Einträge landen in einem privaten Bereich bei GitHub und sind auf jedem verbundenen Gerät gleich.'), h('details', {}, h('summary', {}, 'Einrichten'), h('ol', {},
    h('li', {}, link('Privaten Bereich anlegen', BEREICHNEU), '. Name und „Private“ sind ausgefüllt, ganz unten auf „Create repository“ tippen.'),
    h('li', {}, link('Schlüssel erstellen', SCHLUESSEL), `. Bei „Repository access“ nur ${BEREICH} auswählen, unten auf „Generate token“ tippen und den Schlüssel kopieren.`),
    h('li', {}, h('label', { class: 'feld', for: 'a-key' }, 'Schlüssel hier einfügen'), feld)), h('div', { class: 'taten' }, los), m, h('p', { class: 'klein' }, 'Der Schlüssel bleibt auf diesem Gerät. Gebt ihn niemandem weiter, auch nicht im Chat.')));
}
