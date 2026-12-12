// koerper.js – Einstieg des Pakets Körper (F12): meldet Typen, Zeichner, Werkzeug und Fenster an.
// Wird in js/app.js importiert; einrichten(k) läuft beim Start nach allen Grundmodulen.
import '../modell/typen-koerper.js';
import '../ansicht/zeichner-koerper.js';
import { einrichten as werkzeugEinrichten } from '../werkzeuge/koerper.js';
import { einrichten as fensterEinrichten } from '../panels/koerper.js';

export function einrichten(k) {
  werkzeugEinrichten(k);
  fensterEinrichten(k);
}
