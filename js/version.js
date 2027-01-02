// Versionsanzeige und neue Versionen. Beim Öffnen, bei jeder Rückkehr und alle zehn Minuten fragt die App beim Server nach
// (fassung.json). Den grünen Haken gibt es nur nach einer Antwort, nie auf Verdacht. Dazu der Service Worker für den Start ohne Netz.
import { uhrzeit, neuer } from './hilfe.js';
import { $, h, icon, hinweis } from './dom.js';
import { FASSUNG } from './fassung.js';

export const stand = { art: 'prueft', neu: '', zeit: 0 }; // prueft, aktuell, laedt, bereit oder unklar
const sw = navigator.serviceWorker; let dienst = null, lauf = null, zuletzt = 0, melde = () => { };
export const beiWechsel = f => melde = f;

/* ---------- Anzeige ---------- */
export const zeichen = () => stand.art === 'aktuell' ? h('i', { class: 'haken' }, icon('ok')) : stand.art === 'unklar' ? icon('info') : icon('neu', stand.art === 'bereit' ? '' : 'dreht');
export const satz = () => ({
  prueft: 'Die App fragt gerade nach, ob es eine neuere gibt.', aktuell: `Das ist die neueste, geprüft um ${uhrzeit(stand.zeit)} Uhr.`, laedt: `Version ${stand.neu} wird gerade geladen.`,
  bereit: `${stand.neu ? `Version ${stand.neu}` : 'Eine neue Version'} ist geladen. Ein Neustart der App wechselt dorthin.`, unklar: 'Ob es eine neuere gibt, lässt sich gerade nicht prüfen. Dafür braucht die App Netz.'
})[stand.art];
function zeichne() {
  const k = $('#version'), a = stand.art; k.className = a; k.setAttribute('aria-label', a === 'bereit' ? 'Auf die neue Version wechseln' : `Version ${FASSUNG}. ${satz()}`);
  k.replaceChildren(zeichen(), h('span', {}, a === 'bereit' ? (stand.neu ? `Auf ${stand.neu} wechseln` : 'Neue Version starten') : a === 'laedt' ? `Version ${stand.neu} lädt` : `Version ${FASSUNG}`));
}
function setze(art, neu = '') { stand.art = art; stand.neu = neu; if (art === 'aktuell') stand.zeit = Date.now(); zeichne(); melde(); }

/* ---------- Nachfragen und wechseln ---------- */
const wartet = () => !!(dienst?.waiting && sw.controller);
function bereit() { if (stand.art === 'bereit') return; setze('bereit', stand.neu); hinweis('Eine neue Version ist da.', { knopf: 'Neu starten', dauer: 15e3, tu: wechsle }); }
function wechsle() { if (wartet()) dienst.waiting.postMessage('uebernehmen'); else location.reload(); }
export const pruefe = () => lauf ||= nachfragen().finally(() => { lauf = null; zuletzt = Date.now(); });
async function nachfragen() {
  if (stand.art === 'unklar') setze('prueft'); let neu;
  try { const a = await fetch('fassung.json?' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(10e3) }); if (!a.ok) throw Error(a.status); neu = (await a.json()).fassung; }
  catch { if (wartet()) bereit(); else if (stand.art !== 'laedt') setze('unklar'); return; }
  if (!neuer(neu, FASSUNG)) return setze('aktuell');
  if (stand.art === 'bereit') return setze('bereit', neu);
  setze('laedt', neu); if (!dienst) return bereit();
  try { await dienst.update(); } catch { /* der nächste Versuch kommt von selbst */ }
  if (wartet()) bereit(); else if (!dienst.installing) setTimeout(pruefe, 60e3); // die Auslieferung zieht manchmal etwas nach
}
export async function frage() { // Antippen: noch einmal prüfen und sagen, was herauskam
  if (stand.art === 'bereit') return wechsle();
  if (stand.art !== 'laedt') await pruefe(); if (stand.art !== 'bereit') hinweis(stand.art === 'aktuell' ? `Version ${FASSUNG} ist die neueste, geprüft um ${uhrzeit(stand.zeit)} Uhr.` : satz());
}

/* ---------- Service Worker ---------- */
export function beginneDienst() {
  zeichne(); $('#version').addEventListener('click', frage); addEventListener('online', pruefe); addEventListener('offline', pruefe);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - zuletzt > 60e3) pruefe(); }); setInterval(() => document.hidden || pruefe(), 10 * 60e3);
  if (!sw) { pruefe(); return; } const vorher = !!sw.controller; let laedt = false;
  sw.addEventListener('controllerchange', () => { if (!vorher || laedt) return; laedt = true; location.reload(); });
  const folge = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && (sw.controller || stand.art === 'laedt')) bereit(); else if (w.state === 'redundant' && stand.art === 'laedt') setze('unklar'); });
  sw.register('sw.js').then(r => { if (!r) return; dienst = r; r.active?.postMessage('pruefen'); folge(r.installing); r.addEventListener('updatefound', () => folge(r.installing)); }).catch(e => console.warn('Service Worker', e.message)).finally(pruefe);
}
