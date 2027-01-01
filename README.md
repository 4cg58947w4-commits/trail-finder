# Trail-Finder

Web-App für den Home-Bildschirm: technische und alpine Tagestouren zum Wandern, Trailrunning und Mountainbiken, Fahrzeiten ab Remscheid.
Karte, Filter, Live-Wetter je Tour, Tagesplan mit Abfahrtszeit, Fotos, Höhenprofil, GPX und Standort auf der Strecke. Startet auch ohne Netz.

Ohne Server, ohne Konto, ohne Auswertung. Eigene Sterne, Notizen, Bilder und GPX-Dateien bleiben auf dem Gerät. **Hier im Repository keine persönlichen Angaben ablegen, es ist öffentlich.**

## Auf das iPhone

Seite in Safari öffnen, „Teilen“, „Zum Home-Bildschirm“, „Als Web-App öffnen“ eingeschaltet lassen, „Hinzufügen“. Gebaut für iOS 17 und neuer.

## Wetter

Wird beim Öffnen geladen, höchstens einmal je Stunde. Wer die App nicht öffnet, löst keinen Abruf aus.

- **Open-Meteo**: stündliche Vorhersage für den höchsten bekannten Punkt jeder Tour, ein Abruf für alle
- **Deutscher Wetterdienst** über Bright Sky: zweite Quelle für die Kandidaten des gewählten Tages, Ersatz beim Ausfall, amtliche Warnungen
- `js/wetter.js` rechnet beides auf das Zeitfenster der Tour und urteilt „Passt“, „Mit Vorsicht“ oder „Eher nicht“. Der Start rückt im hellen Teil des Tages dorthin, wo das Wetter am besten ist. Reicht es nicht bis eine Stunde vor Sonnenuntergang zurück ans Auto, gilt „Mit Vorsicht“. Grenzwerte sind in der App einstellbar

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `index.html`, `stil.css` | Seite und Aussehen |
| `js/app.js` | Liste, Filter, Karte mit Touren, Tourblatt, eigene Einträge |
| `js/wetter.js` | Abrufe, Regeln, Fahrplan, Warnungen |
| `js/karte.js`, `js/strecke.js` | Kartenebenen und Standort, Geometrie der Strecken |
| `js/gpx.js`, `js/unterwegs.js` | GPX bauen, lesen und teilen, Karte für unterwegs |
| `js/speicher.js`, `js/abgleich.js` | Ablage auf dem Gerät, freiwilliger Abgleich mit dem privaten Repository `trail-finder-daten` |
| `js/mehr.js` | Blatt „Mehr“, Installation, neue Fassungen |
| `sw.js` | Start ohne Netz, Fotos und Kartenkacheln im Zwischenspeicher |
| `daten/` | `touren.json`, `strecken.json` (Polylines und Höhen), `fotos.json`, `wetterorte.json` |
| `gpx/`, `foto/` | fertige GPX-Dateien, Fotos mit Vorschaubildern in `foto/klein/` |
| `werkzeug/`, `test/` | Skripte und Prüfungen |

## Ändern und ausliefern

1. Ändern, zum Beispiel eine Tour in `daten/touren.json` (Felder wie bei den vorhandenen, `status` beginnt mit `offen`, `pruefen`, `umleitung` oder `gesperrt`)
2. Neue oder geänderte Strecke: `npm run gpx`. Neue Fotos: `npm run lizenzen`
3. `npm run fassung` zählt die Nummer hoch und schreibt die Dateiliste in `sw.js`. Ohne diesen Schritt bekommen Geräte die Änderung nicht
4. `npm test` prüft Rechnung und Bedienung in Chromium. `npm run test:safari` prüft dasselbe im Motor von Safari (WebKit), nur in einer Wegwerf-Umgebung mit Ubuntu und root
5. Auf `main` und `gh-pages` schieben. `gh-pages` wird ausgeliefert, beide Zweige sind immer gleich

Geräte laden eine neue Fassung im Hintergrund und bieten dann „Neu starten“ an.

Quellen und Lizenzen: [LIZENZEN.md](LIZENZEN.md). Änderungen: [CHANGELOG.md](CHANGELOG.md).
