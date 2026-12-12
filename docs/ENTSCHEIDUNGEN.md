# Entscheidungen

## Name „Geotafel“ (12.12.2026)

Geprüft am 12.12.2026: Auf GitHub gibt es kein Repository mit diesem Namen, die Websuche zeigt kein gleichnamiges
Produkt und keine gleichnamige Marke im Bildungsbereich. Der Name bleibt.

## Technik

- Reine ES-Module ohne Build-Schritt, ohne Framework (läuft direkt von GitHub Pages).
- Weltkoordinaten in Millimetern, y nach unten.
- Versionsnummer nur in `js/version.js`; `sw.js` und das Manifest führen dieselbe Nummer.

## Passkey-Domäne

`github.io` steht auf der Public Suffix List. Die Passkey-Domäne (RP-ID) ist deshalb `temmchen.github.io` und gilt
für alle Apps unter dieser Adresse. Ein späterer Wechsel auf eine eigene Domain bedeutet neue Passkeys.
