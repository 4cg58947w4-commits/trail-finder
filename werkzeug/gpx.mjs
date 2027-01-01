// Schreibt für jede Tour mit Track eine fertige Datei nach gpx/. Aufruf: node werkzeug/gpx.mjs
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gpxDatei, gpxAdresse } from '../js/gpx.js';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const lies = n => JSON.parse(readFileSync(`daten/${n}.json`, 'utf8')), strecken = Object.fromEntries(lies('strecken').map(s => [s.id, s]));
for (const f of readdirSync('gpx')) if (f.endsWith('.gpx')) rmSync('gpx/' + f);
let n = 0; for (const t of lies('touren')) if (strecken[t.track]) { writeFileSync(gpxAdresse(t), gpxDatei(t, strecken[t.track])); n++; } console.log(n + ' GPX-Dateien');
