// Kleine Helfer ohne Zugriff auf die Seite. Laufen auch in den Tests unter Node.
export const zahl = (x, n = 0) => (+(+x).toFixed(n) || 0).toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n });
export const km = x => zahl(x, x % 1 ? 1 : 0) + ' km';
export const std = m => Math.floor(m / 60) + ':' + String(Math.round(m % 60)).padStart(2, '0');
export const uhr = m => std((Math.round(m) + 1440) % 1440);
export const grenze = (x, a, b) => Math.max(a, Math.min(b, x));

// Ist Version a neuer als b? „1.10.0“ kommt nach „1.9.2“
export const neuer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number), i = [0, 1, 2].find(i => x[i] !== y[i]); return i !== undefined && x[i] > y[i]; };

// Tage laufen als Text „2027-01-02“ durch die App, immer in Ortszeit
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const ausIso = t => { const [a, b, c] = t.split('-').map(Number); return new Date(a, b - 1, c); };
export const plusTage = (t, n) => { const d = ausIso(t); d.setDate(d.getDate() + n); return iso(d); };
export const tagKurz = t => ausIso(t).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '') + ' ' + ausIso(t).getDate() + '.';
export const tagLang = t => ausIso(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
export const uhrzeit = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
export const zeitpunkt = t => (iso(new Date(t)) === iso(new Date()) ? '' : new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ') + uhrzeit(t) + ' Uhr';

export const ascii = t => t.replace(/[äöüÄÖÜß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' })[c]).normalize('NFKD').replace(/[^\w .-]/g, '').replace(/\s+/g, ' ').trim();
export const gross1 = t => t ? t[0].toUpperCase() + t.slice(1) : t;
export const megabyte = b => b < 1e5 ? 'unter 0,1 MB' : zahl(b / 1e6, 1) + ' MB';
export const warte = ms => new Promise(r => setTimeout(r, ms));

// arbeitet eine Liste mit höchstens n gleichzeitigen Aufgaben ab
export async function nebeneinander(liste, n, f) {
  const rest = [...liste];
  await Promise.all(Array.from({ length: Math.min(n, rest.length) }, async () => { while (rest.length) await f(rest.shift()); }));
}

// holt eine Adresse mit Zeitlimit und liefert JSON
export async function holJson(url, { sek = 20, ...opt } = {}) {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), sek * 1000);
  try {
    const a = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', ...opt, signal: ab.signal });
    if (!a.ok) { const e = Error('Antwort ' + a.status); e.status = a.status; throw e; }
    return await a.json();
  } finally { clearTimeout(t); }
}
