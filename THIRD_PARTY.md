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
