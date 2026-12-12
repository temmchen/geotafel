// graph.js – Einstieg des Pakets Funktionsgraph (F10): meldet Typ, Zeichner, Werkzeug (Taste Y) und Fenster an.
// Wird in js/app.js importiert; einrichten(k) läuft beim Start nach allen Grundmodulen.
//   Typ        js/modell/typen-graph.js      Zeichner  js/ansicht/zeichner-graph.js
//   Rechenkern js/kern/graph.js              Werkzeug  js/werkzeuge/graph.js      Fenster  js/panels/graph.js
import { ergaenze } from '../i18n.js';
import texte from '../sprachen/graph.js';
import '../modell/typen-graph.js';
import '../ansicht/zeichner-graph.js';
import { einrichten as werkzeugEinrichten } from '../werkzeuge/graph.js';

ergaenze(texte);

export function einrichten(k) {
  werkzeugEinrichten(k);
}
