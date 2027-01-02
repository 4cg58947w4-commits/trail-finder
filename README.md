# Trail-Finder

Web-App für den Home-Bildschirm: technische und alpine Tagestouren zum Wandern, Trailrunning und Mountainbiken, Fahrzeiten ab Remscheid.
Karte, Filter, Live-Wetter je Tour, Tagesplan mit Abfahrtszeit, Parkplatz, Fotos, Höhenprofil, GPX und Standort auf der Strecke. Startet auch ohne Netz.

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
| `js/mehr.js`, `js/version.js` | Blatt „Mehr“ und Installation, Versionsanzeige und neue Versionen |
| `sw.js` | Start ohne Netz, Fotos und Kartenkacheln im Zwischenspeicher |
| `daten/` | `touren.json`, `strecken.json` (Polylines und Höhen), `fotos.json`, `wetterorte.json` |
| `gpx/`, `foto/` | fertige GPX-Dateien, Fotos mit Vorschaubildern in `foto/klein/` |
| `werkzeug/`, `test/` | Skripte, Rechercheseiten für neue Touren und Prüfungen |

## Neue Tour aufnehmen

Diese Angaben sind Pflicht, `npm test` prüft sie:

1. **Runde zuerst.** Gesucht sind Touren, die am Auto beginnen und enden. `route` ist `runde`, `hinzurueck`, `park` (Trailpark) oder `strecke`. Nur `strecke` endet woanders und braucht `zurueck`, zum Beispiel „mit der Rurtalbahn“. Solche Touren zeigt die App erst mit „Alle Touren“
2. **Parkplatz.** `parken` nennt mindestens einen, der empfohlene steht vorn: `name`, `pos`, `preis` (leer, wenn nicht angegeben), `osm` (Objekt in OpenStreetMap), bei Bedarf `info`. `werkzeug/parken.html?punkt=50.515,6.987&um=700` findet Parkplätze samt Gebührenzeiten (`fee:conditional`), danach auf der Karte und mit der Tourenseite prüfen, ob der Platz für alle da ist und nicht zu einer Klinik oder einem Laden gehört
3. **Track.** `werkzeug/strecke.html` baut aus einer markierten Route (`?relation=7904347`) oder aus Wegpunkten (`?punkte=50.1,7.1|50.2,7.2`) den Eintrag für `daten/strecken.json` und sagt, ob es eine Runde ist
4. **Fußweg vom Auto.** `werkzeug/strecke.html?zubringer=W1` sucht ihn, `node werkzeug/zubringer.mjs zeilen.txt` hängt ihn an. So beginnt und endet jedes GPX am Parkplatz

Die beiden Seiten laufen im Browser auf der ausgelieferten Adresse und lesen die Daten von `main`. GitHub hält sie bis zu fünf Minuten zurück, `&stand=<Commit>` nimmt einen bestimmten Stand.

## Ändern und ausliefern

1. Ändern, zum Beispiel eine Tour in `daten/touren.json` (Felder wie bei den vorhandenen, `status` beginnt mit `offen`, `pruefen`, `umleitung` oder `gesperrt`)
2. Neue oder geänderte Strecke: `npm run gpx`. Neue Fotos: `npm run lizenzen`
3. `npm run fassung` zählt die Nummer hoch, schreibt die Dateiliste in `sw.js` und die Nummer in `fassung.json`. Ohne diesen Schritt bekommen Geräte die Änderung nicht
4. `npm test` prüft Rechnung und Bedienung in Chromium. `npm run test:safari` prüft dasselbe im Motor von Safari (WebKit), nur in einer Wegwerf-Umgebung mit Ubuntu und root
5. Auf `main` und `gh-pages` schieben. `gh-pages` wird ausgeliefert, beide Zweige sind immer gleich

Geräte laden eine neue Version im Hintergrund. Oben neben dem Wetterstand steht dann „Auf 1.3.0 wechseln“, nach dem Wechsel die neue Nummer mit grünem Haken. Der Haken erscheint nur, wenn die App ihre Nummer mit `fassung.json` auf dem Server verglichen hat.

Quellen und Lizenzen: [LIZENZEN.md](LIZENZEN.md). Änderungen: [CHANGELOG.md](CHANGELOG.md).
