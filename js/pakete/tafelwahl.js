// tafelwahl.js – Einstieg „Tafel wählen“: fester Knopf in der Leiste (dazu Menü und Kontextmenü auf freier Fläche),
// der die Kacheln der Notizblätter, Tafeln und Papiere öffnet (js/panels/tafel-wahl.js).
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { oeffneTafelWahl, tafelWahlOffen } from '../panels/tafel-wahl.js';

// Tafel auf einem Gestell, darauf ein Schriftzug
registriereSymbol('tafelWahl', '<rect x="3" y="4" width="18" height="12.5" rx="1.5"/>' +
  '<path d="M6.5 11.5c1.2-3 2.2-3 2.8 0s1.6 3 2.8 0 2-2.4 3.4-.6"/><path d="M8 20l1.5-3.5M16 20l-1.5-3.5M12 16.5V19"/>');

registriereAktion({
  id: 'tafelWahl',
  gruppe: 'zeichnen',
  symbol: 'tafelWahl',
  fest: true,
  ausfuehren: (k) => oeffneTafelWahl(k),
  aktiv: () => tafelWahlOffen(),
});

export function einrichten() { /* die Aktion ist angemeldet; das Fenster entsteht beim ersten Öffnen */ }
