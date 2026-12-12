// einfuehrung.js – Einstieg des Pakets Einfache Ansicht, Hilfe mit Animation, Tour (Abschnitt 5): bindet die Tour
// beim ersten Start (panels/tour.js) und das Kürzel Q für „Handy koppeln“ (Anhang A) ein.
// Die Hilfe selbst (panels/hilfe.js) liest alle angemeldeten Werkzeuge und Aktionen und baut Kurzanleitung, Bild
// (oberflaeche/hilfe-animation.js) und Tastenliste (kern/hilfe-daten.js) daraus.
// Wird in js/app.js importiert; einrichten(k) läuft beim Start nach allen Grundmodulen.
import { einrichten as tourEinrichten } from '../panels/tour.js';
import { istStick } from '../kern/umgebung.js';
import { istEingabefeld } from '../eingabe/zeiger-ereignisse.js';
import { alleWerkzeuge, alleAktionen } from '../werkzeuge/register.js';

export function einrichten(k) {
  const tour = tourEinrichten(k);

  // Q = Handy koppeln (nur dort, wo es die Kopplung gibt, und nur, wenn kein anderes Werkzeug Q belegt)
  if (!istStick()) {
    window.addEventListener('keydown', (ev) => {
      if (ev.defaultPrevented || ev.isComposing || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
      if (ev.key !== 'q' && ev.key !== 'Q') return;
      if (istEingabefeld(ev.target)) return;
      if ([...alleWerkzeuge(), ...alleAktionen()].some((d) => d.taste && String(d.taste).toUpperCase() === 'Q')) return;
      ev.preventDefault();
      k.melde('koppeln');
    });
  }
  return { tour };
}
