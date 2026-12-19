// symbole.js – Einstieg des Pakets „Zeichnen wie im CAD“: Polar-Eingabe (Länge und Winkel eintippen), regelmäßiges
// Vieleck, Winkel zeichnen, Schraffur, das Werkzeug Mechanik und die Symbolbibliothek (Elektrotechnik und Mechanik).
//   Rechenkern js/kern/symbolbib.js, js/kern/flaeche.js     Typ js/modell/typen-mechanik.js
//   Zeichner js/ansicht/zeichner-mechanik.js                 Werkzeuge js/werkzeuge/vieleck.js, js/werkzeuge/mechanik.js
//   Eingabe js/eingabe/polar.js                              Fenster js/panels/symbolbib.js
import { registriereAktion } from '../werkzeuge/register.js';
import '../werkzeuge/vieleck.js';
import '../werkzeuge/mechanik.js';
import { einrichten as polarEinrichten } from '../eingabe/polar.js';
import { einrichten as bibEinrichten, oeffneSymbolbib, symbolbibOffen } from '../panels/symbolbib.js';

registriereAktion({
  id: 'symbolbib',
  gruppe: 'einfuegen',
  symbol: 'bibliothek',
  einfach: false,
  ausfuehren: (k) => oeffneSymbolbib(k),
  aktiv: () => symbolbibOffen(),
});

export function einrichten(k) {
  polarEinrichten(k);
  bibEinrichten(k);
}
