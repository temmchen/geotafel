// rechner.js – Einstieg des Pakets Rechner (F11): meldet Fenster, Aktion (Taste N), Symbole und Texte an.
// Wird in js/app.js importiert; einrichten(k) läuft beim Start nach allen Grundmodulen.
//   Rechenkern js/kern/rechner.js (rein), Fenster js/panels/rechner.js, Texte js/sprachen/rechner.js, Stil css/rechner.css
import { einrichten as fensterEinrichten } from '../panels/rechner.js';

export function einrichten(k) {
  fensterEinrichten(k);
}
