# Geotafel

Digitale Tafel für Mathematik und Elektrotechnik – für das interaktive Display, den Beamer, iPad, Mac und iPhone.

👉 **https://temmchen.github.io/geotafel/**

> Im Aufbau (Version 0.2.0). Die Funktionen kommen Phase für Phase dazu, siehe `CHANGELOG.md`.

## Inhalt (geplant)

- unendliche Tafel mit Seiten und Papierarten (Karo, Kästchen, Millimeter, Linien, Punkte)
- Zeichnen, Radieren, Konstruieren mit Fang
- Geodreieck, Zirkel, Lineal, Winkelmesser
- Vektoren, Zeigerdiagramme mit rotierendem Zeiger und Liniendiagramm
- Liniendiagramme aus Funktion, Sinusgröße oder Messwerten
- Hell und Dunkel, Deutsch / Français / English, offline nutzbar

## Technik

Reine ES-Module ohne Build-Schritt und ohne Framework; lauffähig direkt von GitHub Pages oder lokal über einen
einfachen HTTP-Server.

## Tests

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs
node tests/sw-liste.mjs
npx playwright test
```

Die Einheitentests laufen mit JavaScriptCore (auf jedem Mac vorhanden). Die Browser-Szenarien unter `tests/browser/`
brauchen einmalig `npm install` und `npx playwright install chromium webkit`.

## Datenschutz

Keine Tracker, keine Werbung, keine fremden Dienste. Alle Tafeln bleiben im Browser des Geräts.

---

Ein Lernprojekt von **Tom Bleyer** (LTEtt) · Lizenz: MIT
