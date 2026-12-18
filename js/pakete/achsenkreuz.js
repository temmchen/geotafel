// achsenkreuz.js – Einstieg des Pakets Achsenkreuz: leeres Koordinatenkreuz zum Hineinzeichnen (linear,
// halblogarithmisch, doppeltlogarithmisch). Aktion „Achsenkreuz“ in der Gruppe Einfügen (auch im Menü); Doppeltipp auf
// ein Achsenkreuz öffnet das Fenster mit seinen Werten.
//   Typ js/modell/typen-achsenkreuz.js   Zeichner js/ansicht/zeichner-achsenkreuz.js
//   Rechenkern js/kern/achsenkreuz.js    Fenster js/panels/achsenkreuz.js
import { ergaenze } from '../i18n.js';
import texte from '../sprachen/achsenkreuz.js';
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { treffer } from '../modell/objekte.js';
import '../modell/typen-achsenkreuz.js';
import { imAchsenkreuz } from '../modell/typen-achsenkreuz.js';
import '../ansicht/zeichner-achsenkreuz.js';
import { oeffneAchsenkreuz, achsenkreuzOffen } from '../panels/achsenkreuz.js';

ergaenze(texte);

// zwei Achsen mit Pfeil, dazu Teilstriche
registriereSymbol('achsenkreuz', '<path d="M5 20V4M3.2 6 5 3.6 6.8 6M4 19h16M18 17.2l2.4 1.8-2.4 1.8"/>' +
  '<path d="M9 18v2M13 18v2M17 18v2M4 15h2M4 11h2M4 7h2"/>');

registriereAktion({
  id: 'achsenkreuz',
  gruppe: 'einfuegen',
  symbol: 'achsenkreuz',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel
  ausfuehren: (k) => oeffneAchsenkreuz(k),
  aktiv: () => achsenkreuzOffen(),
});

export function einrichten(k) {
  k.an('doppeltipp', (e) => {
    if (k.zustand.werkzeug !== 'auswahl') return;
    const liste = k.seite().objekte;
    const tol = 3 / k.kamera.massstab;
    for (let i = liste.length - 1; i >= 0; i--) {
      const o = liste[i];
      if (o.versteckt) continue;
      if (o.typ === 'achsenkreuz') { if (imAchsenkreuz(o, e.x, e.y, 2)) { oeffneAchsenkreuz(k, o.id); } return; }
      if (!o.gesperrt && treffer(o, e.x, e.y, tol)) return;
    }
  });
}
