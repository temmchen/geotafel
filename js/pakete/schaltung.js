// schaltung.js – Einstieg des Pakets Schaltungen und Vorlagen (Wechselstrom): Aktion „Vorlagen“ (Gruppe „Darstellen“)
// mit der Kachel-Übersicht aller Zeiger-Vorlagen, „Schaltung eingeben“ (Reihe „+“, parallel „||“, Klammern) mit
// komplexer Rechnung und ausführlichem Rechenweg, und nachträgliches Ändern per Doppeltipp auf Rechenweg, Legende
// oder Ergebnistext (ersetzt den früheren Satz in einem Schritt).
// Die Aktion trägt `fest: true` (nie in eine Gruppe zusammenklappen); die Leiste wertet das erst aus, wenn sie es kennt
// (siehe Bericht: js/oberflaeche/leiste.js).
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { oeffneVorlagen, vorlagenOffen, aendereVorlage } from '../panels/vorlagen-uebersicht.js';
import { oeffneSchaltung } from '../panels/schaltung.js';
import { satzUnterTipp, schliesseStoerer } from '../panels/schaltung-einfuegen.js';

const P = (d) => `<path d="${d}"/>`;

// Aktion: vier Kacheln, in einer ein Zeigerpaar
registriereSymbol('vorlagen',
  '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5"/>' +
  '<rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5"/>' +
  P('M5.5 9l3-3M7 6h1.5v1.5') + P('M15 18.5l3-3M16.5 15.5H18V17'));
// Bauteile
registriereSymbol('schR', P('M2.5 12h4') + '<rect x="6.5" y="8.5" width="11" height="7" rx="1"/>' + P('M17.5 12h4'));
registriereSymbol('schL', P('M2.5 14h3c0-5 4-5 4 0 0-5 4-5 4 0 0-5 4-5 4 0h4'));
registriereSymbol('schC', P('M2.5 12h7.5M14 12h7.5M10 6v12M14 6v12'));
// Verschaltung
registriereSymbol('schReihe', P('M2.5 12h5M16.5 12h5') + '<rect x="7.5" y="9" width="4" height="6" rx="1"/><rect x="12.5" y="9" width="4" height="6" rx="1" opacity=".55"/>');
registriereSymbol('schParallelLetztes', P('M2.5 12h4M17.5 12h4M6.5 6.5v11M17.5 6.5v11M6.5 6.5h11M6.5 17.5h11'));
registriereSymbol('schParallelAlle', P('M3.5 12h3M17.5 12h3M6.5 5v14M17.5 5v14M6.5 5h11M6.5 19h11M6.5 12h3') + '<rect x="9.5" y="9.5" width="3" height="5" rx="1"/>');
registriereSymbol('schZurueck', P('M9 6.5h11.5v11H9L3.5 12z') + P('M12.5 9.5l5 5M17.5 9.5l-5 5'));
registriereSymbol('schLeeren', P('M5.5 6.5h13M9.5 6.5V4.5h5v2M7 6.5l.8 13h8.4l.8-13') + P('M10.5 10.5v6M13.5 10.5v6'));
// große Schaltung für die Kachel „Schaltung eingeben“
registriereSymbol('schaltungGross',
  P('M2 13h3.5') + '<rect x="5.5" y="10.5" width="6" height="5" rx="1"/>' + P('M11.5 13h2M13.5 7v12M13.5 7h4.5M13.5 19h4.5')
  + P('M18 7v1.5M18 9.5c-1.2 0-1.2 1.6 0 1.6s1.2 1.6 0 1.6M18 16.5v2.5') + P('M20.5 5.5v13'));

registriereAktion({
  id: 'vorlagen',
  gruppe: 'darstellen',
  symbol: 'vorlagen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  fest: true,
  ausfuehren: (k) => oeffneVorlagen(k),
  aktiv: () => vorlagenOffen(),
});

export function einrichten(k) {
  // Doppeltipp auf einen Satz (Rechenweg, Legende, Ergebnistext, Überschrift): Eingabe mit den gemerkten Werten.
  // Dieser Hörer ist der letzte der Bearbeitungsfenster; er schließt, was sich beim selben Tipp schon geöffnet hat.
  k.an('doppeltipp', (e) => {
    const w = k.zustand.werkzeug;
    if (w !== 'auswahl' && w !== 'formel' && w !== 'text') return;
    const s = satzUnterTipp(k, e);
    if (!s) return;
    schliesseStoerer(k);
    if (s.def.art === 'schaltung') oeffneSchaltung(k, { def: s.def, kennung: s.kennung });
    else if (s.def.art === 'vorlage') aendereVorlage(k, { kennung: s.kennung, def: s.def });
  });
  k.an('vorlagen-fenster', () => oeffneVorlagen(k));
}
