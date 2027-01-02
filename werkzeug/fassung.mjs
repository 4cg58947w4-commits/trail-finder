// Neue Fassung ausliefern: schreibt Nummer und Dateiliste in sw.js, js/fassung.js und fassung.json.
// Aufruf: node werkzeug/fassung.mjs [1.2.0]   Ohne Nummer wird die letzte Stelle hochgezählt.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const paket = JSON.parse(readFileSync('package.json', 'utf8')), wunsch = process.argv[2];
const nr = wunsch || paket.version.replace(/\d+$/, n => +n + 1); if (!/^\d+\.\d+\.\d+$/.test(nr)) throw Error('Nummer bitte wie 1.2.0');
const datum = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' });
writeFileSync('js/fassung.js', `// Schreibt werkzeug/fassung.mjs, nicht von Hand ändern.\nexport const FASSUNG = '${nr}', DATUM = '${datum}';\n`);
writeFileSync('fassung.json', JSON.stringify({ fassung: nr, datum }) + '\n'); // fragt die App beim Server ab, liegt deshalb bewusst nicht in TEILE
const in_ = (ordner, muster) => readdirSync(ordner).filter(f => muster.test(f)).sort().map(f => ordner + '/' + f);
const touren = JSON.parse(readFileSync('daten/touren.json', 'utf8')), fotos = JSON.parse(readFileSync('daten/fotos.json', 'utf8'));
const erste = new Set(touren.map(t => fotos.filter(f => f.z[t.id]).sort((a, b) => a.z[t.id] - b.z[t.id])[0]).filter(Boolean).map(f => 'foto/klein/' + f.f));
const teile = ['./', 'stil.css', 'manifest.webmanifest', 'lib/leaflet.css', 'lib/leaflet.js', ...in_('js', /\.js$/), ...in_('daten', /\.json$/), ...in_('schrift', /\.woff2$/), ...in_('symbol', /\.(png|svg)$/), ...[...erste].sort()];
const sw = readFileSync('sw.js', 'utf8'), neu = sw.replace(/^const FASSUNG = .*$/m, `const FASSUNG = '${nr}', TEILE = ${JSON.stringify(teile)};`); if (neu === sw && !wunsch) throw Error('sw.js: Zeile mit FASSUNG nicht gefunden'); writeFileSync('sw.js', neu);
paket.version = nr; writeFileSync('package.json', JSON.stringify(paket, null, 2) + '\n'); console.log(`Fassung ${nr} vom ${datum}, ${teile.length} Dateien für den Start ohne Netz`);
