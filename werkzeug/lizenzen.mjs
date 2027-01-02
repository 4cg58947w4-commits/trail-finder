// Schreibt LIZENZEN.md mit allen Fotos aus daten/fotos.json. Aufruf: node werkzeug/lizenzen.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const F = JSON.parse(readFileSync('daten/fotos.json', 'utf8')), adresse = l => l === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : (m => m && `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/${m[3] ? 'de/' : ''}`)(/^CC (BY(?:-SA)?) (\d\.\d)( DE)?$/.exec(l));
const sauber = t => String(t).replace(/\|/g, '/').replace(/([*_[\]<>])/g, '\\$1');
writeFileSync('LIZENZEN.md', `# Quellen und Lizenzen

## Strecken, Parkplätze und Höhen

Verläufe in \`daten/strecken.json\` und \`gpx/\`, Parkplätze in \`daten/touren.json\`: © OpenStreetMap-Mitwirkende, [Open Database License 1.0](https://www.openstreetmap.org/copyright). Ein Teil ist entlang beschriebener Wegpunkte mit Valhalla auf OpenStreetMap-Daten nachgebaut. Höhen aus einem Geländemodell. Keine Strecke ist abgelaufen.

## Karten (werden beim Ansehen geladen)

- TopPlusOpen: © Bundesamt für Kartographie und Geodäsie (Jahr des Abrufs), [Datenlizenz Deutschland Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0), [Datenquellen](https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_topplusopen.html)
- OpenTopoMap: Kartendaten © OpenStreetMap-Mitwirkende, SRTM. Kartendarstellung © [OpenTopoMap](https://opentopomap.org/), CC-BY-SA
- Markierte Wege: [Waymarked Trails](https://hiking.waymarkedtrails.org/), CC-BY-SA 3.0

## Wetter (wird beim Öffnen geladen)

- [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0, kostenlos für nicht kommerzielle Nutzung
- Deutscher Wetterdienst, bereitgestellt über [Bright Sky](https://brightsky.dev/)

## Programmteile

- [Leaflet](https://leafletjs.com/) 1.9.4, BSD-2-Clause, Text in \`lib/leaflet-LICENSE.txt\`
- Symbole: [Lucide](https://lucide.dev/), ISC, Copyright (c) Lucide Contributors. Das Symbol für Trailrunning, App-Symbol und Startbild sind eigene Zeichnungen
- Schriften Barlow und Barlow Condensed: Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow), SIL Open Font License 1.1, Text in \`schrift/OFL.txt\`

## Fotos

Alle aus Wikimedia Commons, verkleinert und zugeschnitten. Bearbeitete Fassungen von Bildern unter CC BY-SA stehen unter derselben Lizenz.

| Datei | Titel in der App | Foto | Lizenz | Original |
| --- | --- | --- | --- | --- |
${F.map(f => `| \`${f.f}\` | ${sauber(f.t)} | ${sauber(f.a)} | ${adresse(f.l) ? `[${f.l}](${adresse(f.l)})` : f.l} | [Commons](${f.u.replace(/\(/g, '%28').replace(/\)/g, '%29')}) |`).join('\n')}
`); console.log(F.length + ' Fotos');
