# Änderungen

## 1.2.0 (02.01.2027)

- Versionsanzeige oben neben dem Wetterstand, mit grünem Haken, sobald der Server bestätigt, dass das Gerät die neueste Version hat. Ohne Netz gibt es keinen Haken
- Liegt eine neuere Version bereit, steht dort „Auf 1.3.0 wechseln“, ein Tippen genügt. Der Hinweis am unteren Rand verschwindet jetzt nach 15 Sekunden von selbst
- die App fragt beim Öffnen, bei jeder Rückkehr und alle zehn Minuten nach, dafür gibt es die kleine Datei `fassung.json`

## 1.1.1 (02.01.2027)

- Parkplätze nachgeprüft: Gebührenzeiten ergänzt, Namen genauer, bessere Plätze in Stavelot und St. Goarshausen

## 1.1.0 (02.01.2027)

- Auswahl „Nur Rundtouren“ oder „Alle Touren“ oben im Filter. Voreingestellt sind Rundtouren: am Auto los und wieder am Auto an
- jede Tour empfiehlt einen Parkplatz mit Gebühr und Navigation, oft auch einen Ausweichplatz. Auf der Karte stehen dafür Parkschilder
- die Tracks der Runden beginnen und enden am empfohlenen Parkplatz, der Fußweg zur Strecke ist enthalten
- neu: Felsenrunde Nideggen. Der Brocken-Track hat jetzt auch den Rückweg, die Streckentour bei Nideggen endet am Bahnhof Abenden
- `npm test` lässt keine Tour ohne Routenart und Parkplatz durch

## 1.0.2 (01.01.2027)

- Touren, die nicht ins Tageslicht passen, stehen auf „Mit Vorsicht“, mit dem Abstand zum Sonnenuntergang
- „Beste zuerst“ stellt Wanderungen unter 5 km hinter die längeren
- eigene Bilder liegen als Bytes statt als Blob auf dem Gerät, das hält in Safari zuverlässiger

## 1.0.1 (01.01.2027)

- fällt Open-Meteo aus, kommt die ganze Woche vom DWD, der Grund steht unter „Mehr“
- nahe null Grad gilt auf Klettersteigen, Graten und in Klammen als „Mit Vorsicht“
- keine hellen Fugen mehr zwischen den Kartenkacheln

## 1.0.0 (01.01.2027)

Erste Fassung als Web-App für den Home-Bildschirm, mit den 39 Touren der bisherigen Karte.

- Wetter lädt beim Öffnen direkt von Open-Meteo und vom Deutschen Wetterdienst, Stunde für Stunde und auf die Tourzeit gerechnet
- Abfahrtszeit weicht dem Regen aus, soweit das Tageslicht reicht
- amtliche DWD-Warnungen im Tourblatt, Filter „Schnee am gewählten Tag“
- scharfe Karten bis in die höchste Stufe, wahlweise OpenTopoMap, markierte Wanderwege und MTB-Strecken
- eigener Standort mit Fortschritt auf der Strecke, Karte und Fotos für unterwegs speicherbar
- GPX als echte Datei über das Teilen-Menü, Tagesplan als Nachricht
- Sicherung der eigenen Einträge und freiwilliger Abgleich über ein privates Repository
