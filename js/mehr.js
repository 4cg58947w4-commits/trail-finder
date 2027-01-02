// Blatt „Mehr“: Grenzwerte, Karten für unterwegs, Sicherung, Abgleich, Quellen. Dazu Installation und neue Fassungen.
import { zeitpunkt, iso, megabyte } from './hilfe.js';
import { $, h, icon, link, hinweis, merken, teileDatei, alsApp, apple } from './dom.js';
import { GRUND, DARUEBER, ebenen, zeigeEbenen } from './karte.js';
import { packen, entpacke } from './unterwegs.js';
import * as wetter from './wetter.js';
import * as sp from './speicher.js';
import { abgleichTeil, beginneAbgleich } from './abgleich.js';
import { FASSUNG, DATUM } from './fassung.js';

let X = null, installFrage = null;
const absatz = (...t) => h('p', {}, ...t), teil = (id, titel, ...inh) => h('section', { id: 'm-' + id }, h('h3', {}, titel), ...inh);
const knopf = (ic, txt, tu, kl = '') => h('button', { type: 'button', class: 'tat ' + kl, onclick: tu }, icon(ic), h('span', {}, txt));

export function beginneMehr(x) { X = x; beginneAbgleich(x); }
export function zeigeMehr(ziel) { zeichne(); const d = $('#mehr'); d.showModal(); $('.dinhalt', d).scrollTop = 0; if (ziel) $('#m-' + ziel)?.scrollIntoView(); }
function zeichne() { $('#mehr .dinhalt').replaceChildren(wetterTeil(), unterwegsTeil(), sicherungTeil(), abgleichTeil(), quellenTeil(), ueberTeil()); }

/* ---------- Grenzwerte und Stand ---------- */
function regler(k, name, einheit, von, bis) {
  const G = wetter.GRENZEN, o = h('output', {}, `${G[k]} ${einheit}`), i = h('input', { type: 'range', min: von, max: bis, step: 5, value: G[k], id: 'g-' + k, oninput() { G[k] = +i.value; o.textContent = `${G[k]} ${einheit}`; merken.schreib('grenzen', G); clearTimeout(regler.t); regler.t = setTimeout(X.neuZeichnen, 150); } });
  return h('div', { class: 'regler' }, h('label', { for: 'g-' + k }, name, o), i);
}
function wetterTeil() {
  const s = wetter.stand; return teil('wetter', 'Wetter', regler('regen', 'Regenrisiko höchstens', '%', 20, 70), regler('boe', 'Böen höchstens', 'km/h', 30, 80),
    absatz('Darüber rät die App ab, knapp darunter steht „Mit Vorsicht“. Schnee zählt nicht als Regen. Das Wetter wird beim Öffnen geladen, höchstens einmal je Stunde.'),
    absatz(`Open-Meteo: ${s.om ? zeitpunkt(s.om) : 'noch nicht geladen'}${s.grund ? ` (zuletzt nicht erreichbar: ${s.grund})` : ''}. DWD: ${s.dwd ? zeitpunkt(s.dwd) : 'noch nicht geladen'}.`));
}

/* ---------- Karten für unterwegs ---------- */
function unterwegsTeil() {
  const l = Object.entries(packen); return teil('unterwegs', 'Karten für unterwegs', l.length ? h('div', { class: 'liste' }, l.map(([id, p]) => h('div', {}, h('span', {}, X.touren.find(t => t.id === id)?.name || id, h('small', {}, megabyte(p.bytes))), h('button', { type: 'button', class: 'rund', 'aria-label': 'Entfernen', async onclick() { await entpacke(id); zeichne(); X.neuZeichnen(); } }, icon('weg-damit'))))) : absatz('Noch keine. In jeder Tour gibt es unter „GPX und Karte für unterwegs“ den Knopf dafür. Danach gehen Karte und Fotos auch ohne Netz.'));
}

/* ---------- Sicherung ---------- */
function sicherungTeil() {
  const m = h('p', { class: 'meldung', role: 'status' }); let fertig = null;
  const raus = knopf('sichern', 'Sicherung erstellen', async () => {
    if (fertig) { const r = await teileDatei(fertig, `Trail-Finder Sicherung ${iso(new Date())}.json`); m.textContent = { geteilt: 'Weitergegeben.', abgebrochen: '', geladen: 'Liegt bei den Downloads.', fehler: 'Teilen hat nicht geklappt.' }[r]; return; }
    m.textContent = 'Wird zusammengestellt …'; const s = await sp.sicherung(), n = Object.keys(s.eintraege).length, b = Object.keys(s.bilder).length; fertig = new Blob([JSON.stringify(s)], { type: 'application/json' });
    $('span', raus).textContent = 'Sicherung teilen'; m.textContent = `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}, ${b} ${b === 1 ? 'Bild' : 'Bilder'}, ${megabyte(fertig.size)}. Jetzt teilen und „In Dateien sichern“ wählen.`; raus.classList.add('haupt');
  });
  const rein = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Sicherung wählen', async onchange() { const f = rein.files[0]; if (!f) return; try { const n = await sp.einspielen(JSON.parse(await f.text())); m.textContent = n ? `${n} Einträge übernommen.` : 'Alles darin ist schon auf dem Gerät.'; await X.eigenesNeu(); } catch (e) { m.textContent = e instanceof SyntaxError ? 'Die Datei ließ sich nicht lesen.' : e.message; } rein.value = ''; } });
  return teil('sicherung', 'Eure Einträge', absatz('Sterne, Notizen, Bilder und eigene GPX-Dateien liegen nur auf diesem Gerät. Eine Sicherung schützt sie, wenn das Handy verloren geht, und bringt sie auf ein zweites Gerät.'),
    h('div', { class: 'taten' }, raus, h('label', { class: 'tat' }, icon('hoch-laden'), 'Sicherung einspielen', rein), knopf('laden', 'Alle GPX-Tracks (ZIP)', async () => { const r = await X.alleTracks(); if (r === 'fehler') m.textContent = 'Teilen hat nicht geklappt.'; }, 'breit')), m);
}

/* ---------- Quellen ---------- */
function quellenTeil() {
  const q = (t, ...p) => h('div', {}, h('h4', {}, t), absatz(...p)), jahr = new Date().getFullYear();
  return teil('quellen', 'Quellen und Hinweise',
    q('Wetter', link('Open-Meteo.com', 'https://open-meteo.com/'), ' (', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/deed.de'), ') für den höchsten bekannten Punkt jeder Tour und ', link('Deutscher Wetterdienst', 'https://www.dwd.de/'), ' über ', link('Bright Sky', 'https://brightsky.dev/'), ' für die nächste Station, dazu die amtlichen Warnungen in Deutschland. Die Einschätzung „Passt“, „Mit Vorsicht“ und „Eher nicht“ rechnet die App selbst aus.'),
    q('Karten', `TopPlusOpen, © Bundesamt für Kartographie und Geodäsie (${jahr}), `, link('dl-de/by-2-0', 'https://www.govdata.de/dl-de/by-2-0'), ', ', link('Datenquellen', 'https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_topplusopen.html'), '. Alpin: Kartendaten © ', link('OpenStreetMap-Mitwirkende', 'https://www.openstreetmap.org/copyright'), ', SRTM, Darstellung © ', link('OpenTopoMap', 'https://opentopomap.org/'), ' (CC-BY-SA). Markierungen: ', link('Waymarked Trails', 'https://hiking.waymarkedtrails.org/'), ' (CC-BY-SA 3.0).'),
    q('Strecken und Parkplätze', 'Verläufe, Zuwege und Parkplätze © ', link('OpenStreetMap-Mitwirkende', 'https://www.openstreetmap.org/copyright'), ', Lizenz ODbL. Höhen aus einem Geländemodell. „Nachgebaut“ heißt: entlang der beschriebenen Wegpunkte berechnet. Keine Strecke ist abgelaufen, vor Ort zählen Beschilderung und Sperrungen.'),
    q('Bewertungen', 'Von Komoot, Outdooractive, alpenvereinaktiv, AllTrails, HiiKER, Tourenseite und bikepark-online, abgerufen am 30.12.2026. Auf den Portalen ändern sie sich laufend. Wo die Bewertung für eine ähnliche Runde gilt, steht es dabei.'),
    q('Fahrzeit', 'Ab Remscheid, einfache Strecke, ohne Stau.'), q('Fotos', 'Aus Wikimedia Commons, Urheber und Lizenz stehen in der Großansicht. Die Bilder sind verkleinert und zugeschnitten.'));
}
function ueberTeil() {
  const wirt = location.hostname.endsWith('.github.io') && `https://github.com/${location.hostname.split('.')[0]}/${location.pathname.split('/')[1]}`;
  return teil('ueber', 'App', absatz(`Trail-Finder ${FASSUNG} vom ${DATUM}. `, wirt && link('Quelltext bei GitHub', wirt)), h('div', { class: 'taten' }, knopf('neu', 'Nach neuer Fassung suchen', async () => { const r = await navigator.serviceWorker?.getRegistration(); if (!r) { hinweis('Die App läuft hier ohne Zwischenspeicher.'); return; } try { await r.update(); } catch { hinweis('Keine Verbindung.'); return; } if (!r.installing && !r.waiting) hinweis('Ihr habt die neueste Fassung.'); }, 'breit'), !alsApp && (apple || installFrage) && knopf('handy', 'Auf den Home-Bildschirm legen', () => { $('#mehr').close(); if (installFrage) installFrage.prompt(); else anleitung(); }, 'breit')));
}

/* ---------- Kartenebenen ---------- */
$('#ebenen-knopf').addEventListener('click', () => {
  const reihe = (art, k, e, an) => h('label', { class: 'schalter' }, h('span', {}, e.name, e.zusatz && h('small', {}, e.zusatz)), h('input', { type: art, name: 'ebene', checked: an, onchange(ev) { if (art === 'radio') ebenen.grund = k; else ebenen.dazu = ev.target.checked ? [...ebenen.dazu, k] : ebenen.dazu.filter(x => x !== k); zeigeEbenen(); } }));
  $('#ebenen .dinhalt').replaceChildren(h('fieldset', {}, h('legend', {}, 'Karte'), Object.entries(GRUND).map(([k, e]) => reihe('radio', k, e, ebenen.grund === k))), h('fieldset', {}, h('legend', {}, 'Darüber zeigen'), Object.entries(DARUEBER).map(([k, e]) => reihe('checkbox', k, e, ebenen.dazu.includes(k))))); $('#ebenen').showModal();
});

/* ---------- Auf den Home-Bildschirm ---------- */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installFrage = e; });
function anleitung() {
  const schritt = (...t) => h('li', {}, ...t);
  $('#einrichten .dinhalt').replaceChildren(h('img', { src: 'symbol/icon-192.png', alt: '', width: 72, height: 72 }), absatz('Legt den Trail-Finder auf den Home-Bildschirm. Dann startet er wie jede andere App, im Vollbild und auch ohne Netz.'),
    h('ol', {}, schritt('Unten rechts auf ', icon('punkte'), ' tippen, dann auf „Teilen“. Seht ihr ', icon('teilen'), ' direkt in der Leiste, tippt darauf.'), schritt('Nach unten scrollen und „Zum Home-Bildschirm“ wählen.'), schritt('„Als Web-App öffnen“ eingeschaltet lassen und auf „Hinzufügen“ tippen.')),
    absatz('Das geht am besten in Safari. Öffnet sich die Seite in einer anderen App, kopiert den Link und fügt ihn in Safari ein.')); $('#einrichten').showModal();
}
export function installHinweis() { if (alsApp || !apple || Date.now() - (merken.lies('einrichten') || 0) < 7 * 864e5 || $('dialog[open]')) return; merken.schreib('einrichten', Date.now()); anleitung(); }

/* ---------- Service Worker: Start ohne Netz und neue Fassungen ---------- */
export function beginneDienst() {
  const sw = navigator.serviceWorker; if (!sw) return; const vorher = !!sw.controller; let laedt = false, geprueft = Date.now();
  sw.addEventListener('controllerchange', () => { if (!vorher || laedt) return; laedt = true; location.reload(); });
  sw.register('sw.js').then(r => {
    if (!r) return;
    const neu = () => { if (r.waiting && sw.controller) hinweis('Eine neue Fassung ist da.', { knopf: 'Neu starten', dauer: 0, tu() { r.waiting?.postMessage('uebernehmen'); } }); };
    neu(); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && neu()); }); r.active?.postMessage('pruefen');
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - geprueft > 36e5) { geprueft = Date.now(); r.update().catch(() => { }); } });
  }).catch(e => console.warn('Service Worker', e.message));
}
