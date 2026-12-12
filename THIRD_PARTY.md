# Fremdbibliotheken

Fremdbibliotheken liegen ausschließlich im Ordner `vendor/`, jeweils mit ihrer Lizenzdatei.

## KaTeX 0.19.1

- Zweck: Formelsatz (Formel-Werkzeug, Live-Vorschau)
- Ordner: `vendor/katex/` – `katex.mjs`, `katex.min.css`, `fonts/*.woff2`, `LICENSE`
- Lizenz: MIT, © 2013–2020 Khan Academy and other contributors (`vendor/katex/LICENSE`)
- Quelle: npm-Paket `katex@0.19.1` (registry.npmjs.org), Prüfsumme
  `sha512-jG8uKntjSEcm2EpQOh0XturpPuuC9r3Sq5HLHdsFdWZT27E672SF19QEi+of0/YeOy15lDgRhKvr5614uRrEfA==`
- Änderung: In `katex.min.css` sind nur die Verweise auf die Schriftformate `.woff` und `.ttf` entfernt; es werden
  allein die mitgelieferten `.woff2`-Schriften benutzt. Sonst unverändert.

## pdf.js (pdfjs-dist 6.5.438)

- Zweck: PDF-Arbeitsblätter importieren (Aktion „PDF importieren“); wird erst beim ersten Import dynamisch geladen
- Ordner: `vendor/pdfjs/` – `pdf.min.mjs`, `pdf.worker.min.mjs` (Fassung „legacy“ für ältere Safari),
  `standard_fonts/` (Schriften für nicht eingebettete Standardschriften, Foxit und Liberation, jeweils mit Lizenz),
  `wasm/` (`jbig2.wasm`, `openjpeg.wasm`, `qcms_bg.wasm` mit Lizenzdateien), `LICENSE`
- Lizenz: Apache-2.0, © Mozilla Foundation und Mitwirkende (`vendor/pdfjs/LICENSE`)
- Quelle: npm-Paket `pdfjs-dist@6.5.438` (registry.npmjs.org), Prüfsumme
  `sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==`
- Änderung: keine (Dateien unverändert kopiert). Nicht mitgenommen: `cmaps/` (nur für Schriften asiatischer Sprachen
  ohne eingebettete Zeichentabelle), Quelltext-Fassungen, Sourcemaps, `quickjs` (PDF-Skripte bleiben aus).

## Vermittlungsserver (`server/`, nicht Teil der Web-App)

Die Web-App selbst lädt nichts davon; diese Pakete werden nur beim Einrichten des Servers über `npm install`
geholt (Fassungen laut `server/package-lock.json`) und liegen nicht im Repository.

- **@simplewebauthn/server** (^14.2.0) – prüft Passkey-Registrierung und -Anmeldung im Worker. Lizenz: MIT,
  © Matthew Miller. Quelle: npm (registry.npmjs.org).
- **wrangler** (4.173.1, nur Entwicklung) – lokaler Testlauf und Bereitstellen des Workers. Lizenz: MIT oder
  Apache-2.0, © Cloudflare, Inc. Quelle: npm.
- **ws** (^8.23.2, nur Entwicklung) – WebSocket-Gegenstelle für die Servertests. Lizenz: MIT, © Einar Otto Stangvik
  und Mitwirkende. Quelle: npm.
