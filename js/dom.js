// Helfer für die Oberfläche: Elemente bauen, Hinweise einblenden, Dateien teilen
export const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
export const gross = matchMedia('(min-width:860px)'), ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const alsApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const SVG = 'http://www.w3.org/2000/svg';
export function h(tag, eig, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k === 'css' ? 'style' : k, v === true ? '' : v);
  }
  e.append(...kinder.flat(9).filter(x => x != null && x !== false && x !== '')); return e;
}
export function s(tag, eig, ...kinder) {
  const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(eig || {})) if (v != null) e.setAttribute(k, v);
  e.append(...kinder.filter(x => x != null)); return e;
}
export const icon = (n, kl = '') => s('svg', { class: ('i ' + kl).trim(), 'aria-hidden': 'true' }, s('use', { href: '#i-' + n }));
export const link = (txt, url) => h('a', { href: url, target: '_blank', rel: 'noopener' }, txt);

// Einstellungen, die nur dieses Gerät betreffen. Alle Schlüssel beginnen mit tf-, weil sich mehrere Apps die Adresse teilen
export const merken = { lies(k) { try { return JSON.parse(localStorage.getItem('tf-' + k)); } catch { return null; } }, schreib(k, v) { try { localStorage.setItem('tf-' + k, JSON.stringify(v)); } catch { /* voll oder gesperrt */ } } };

let uhr = 0; const OFFEN = 'popover' in HTMLElement.prototype ? ':popover-open' : ':not(*)';
export function hinweis(text, { knopf, tu, dauer = 5000 } = {}) { // kurze Meldung am unteren Rand
  const e = $('#hinweis'), zu = () => { if (e.matches(OFFEN)) e.hidePopover(); e.hidden = true; }, oben = 'popover' in HTMLElement.prototype; clearTimeout(uhr);
  e.replaceChildren(h('span', {}, text), knopf ? h('button', { type: 'button', onclick() { zu(); tu(); } }, knopf) : ''); e.hidden = false;
  if (oben) { e.popover = 'manual'; if (e.matches(OFFEN)) e.hidePopover(); e.showPopover(); } // liegt so auch über offenen Blättern
  if (dauer) uhr = setTimeout(zu, dauer);
}

/* Datei weitergeben. In der App auf dem iPhone geht nur das Teilen-Menü: Ein Download würde das App-Fenster
   durch die Datei ersetzen. Muss direkt im Tippen aufgerufen werden, ohne vorher zu warten. */
export async function teileDatei(blob, name) {
  const datei = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [datei] }) && (apple || navigator.maxTouchPoints > 1)) {
    try { await navigator.share({ files: [datei] }); return 'geteilt'; } catch (e) { if (e.name === 'AbortError') return 'abgebrochen'; if (apple && alsApp) return 'fehler'; }
  } else if (apple && alsApp) return 'fehler';
  const a = h('a', { href: URL.createObjectURL(datei), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); return 'geladen';
}
export async function teileText(text) {
  if (navigator.share) try { await navigator.share({ text }); return 'geteilt'; } catch (e) { if (e.name === 'AbortError') return 'abgebrochen'; }
  try { await navigator.clipboard.writeText(text); return 'kopiert'; } catch { return 'fehler'; }
}
