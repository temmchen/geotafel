// formel.js – Werkzeug Formel (Gruppe 'einfuegen', Taste F): Tipp auf die Tafel öffnet das Eingabefenster an
// dieser Stelle, Tipp auf eine Formel bearbeitet sie; Doppeltipp auf eine Formel (Werkzeug Formel oder Auswahl)
// öffnet sie ebenfalls. Jede Übernahme ist EINE Operation (Rückgängig ein Schritt). Ein leeres Feld beim
// Bearbeiten löscht die Formel.
// Eingabe wahlweise einfach (U/I, sqrt(x), x^2 – wie im Formel-Editor) oder als LaTeX; gespeichert wird LaTeX, bei der
// einfachen Eingabe zusätzlich der getippte Text im Feld `einfach`.
// app.js ruft einrichten(k) auf: Neuzeichnen, sobald KaTeX eine Formel fertig gemessen hat, und der Doppeltipp.
import { registriereWerkzeug } from './register.js';
import { neueId, treffer } from '../modell/objekte.js';
import { FORMEL_GROESSE } from '../modell/typen-formel.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { formelBereit, beiBereit } from '../ansicht/zeichner-formel.js';
import { beiMatheSchrift } from '../ansicht/griechisch.js';
import {
  oeffneFormelEingabe, formelEingabeOffen, uebernimmFormelEingabe,
} from '../panels/formel-eingabe.js';

const STIL = { farbe: 'tinte', groesse: FORMEL_GROESSE };
const TREFFER_PX = 10;

/// oberste Formel an der Stelle des Ereignisses (oder null)
export function formelBei(k, x, y, px = TREFFER_PX) {
  const tol = px / k.kamera.massstab;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ === 'formel' && !o.versteckt && treffer(o, x, y, tol)) return o;
  }
  return null;
}

/// Fensterpunkt zu einem Punkt der Tafel (sx, sy relativ zur Tafel)
function fensterPunkt(k, sx, sy) {
  const r = k.flaeche.getBoundingClientRect();
  return { sx: r.left + sx, sy: r.top + sy };
}

/// öffnet das Eingabefenster für eine neue Formel an der Weltstelle (x|y)
export function neueFormel(k, x, y, sx, sy) {
  const st = k.stil('formel', STIL);
  oeffneFormelEingabe(k, {
    latex: '',
    ...fensterPunkt(k, sx, sy),
    uebernehmen: async (latex, einfach) => {
      if (!latex) return;
      const liste = await formelBereit(latex);
      const g = st.groesse || FORMEL_GROESSE;
      const o = {
        id: neueId(), typ: 'formel', x, y: y - (liste.h * g) / 2, latex, groesse: g,
        masse: [liste.b, liste.h], stil: { farbe: st.farbe || 'tinte' },
      };
      if (einfach) o.einfach = einfach;       // getippter Text der einfachen Eingabe (zum Weiterbearbeiten)
      k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
    },
  });
}

/// öffnet eine vorhandene Formel zum Bearbeiten (Übernehmen ändert latex und Maße, leer löscht sie)
export function bearbeiteFormel(k, o) {
  const seite = k.seite().id;
  const [sx, sy] = k.kamera.zuSchirm(o.x, o.y);
  oeffneFormelEingabe(k, {
    latex: o.latex || '',
    einfach: o.einfach || '',
    loeschen: true,
    ...fensterPunkt(k, sx, sy),
    uebernehmen: async (latex, einfach) => {
      if (!k.seite().objekte.some((x) => x.id === o.id)) return;
      if (!latex) { k.fuehreAus({ art: 'entfernen', seite, id: o.id }); return; }
      if (latex === o.latex && (einfach || null) === (o.einfach || null)) return;
      const liste = await formelBereit(latex);
      const felder = { latex, masse: [liste.b, liste.h] };
      if (einfach || o.einfach) felder.einfach = einfach || undefined;
      k.fuehreAus({ art: 'aendern', seite, id: o.id, felder });
    },
  });
}

registriereWerkzeug({
  id: 'formel',
  gruppe: 'einfuegen',
  symbol: 'formel',
  taste: 'F',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'text',
  optionen: ['farbe'],
  farben: STIFT_FARBEN,
  stil: STIL,
  eigeneOptionen: () => [{
    art: 'regler', id: 'groesse', text: 'formel.groesse', min: 3, max: 40, schritt: 0.5, einheit: 'mm',
    lies: (k) => k.stil('formel', STIL).groesse || FORMEL_GROESSE,
    setze: (k, v) => k.setzeStil('formel', { groesse: v }),
  }],
  tipp(e, k) {
    // ein offenes Fenster: Tipp daneben übernimmt die Eingabe
    if (formelEingabeOffen()) { uebernimmFormelEingabe(); return; }
    const o = formelBei(k, e.x, e.y);
    if (o) bearbeiteFormel(k, o);
    else neueFormel(k, e.x, e.y, e.sx, e.sy);
  },
});

let eingerichtet = false;

export function einrichten(k) {
  if (eingerichtet) return;
  eingerichtet = true;
  beiBereit(() => k.zeichner.plane('inhalt'));
  beiMatheSchrift(() => k.zeichner.plane('inhalt'));
  k.an('doppeltipp', (e) => {
    const w = k.zustand.werkzeug;
    if (w !== 'formel' && w !== 'auswahl') return;
    // der erste Tipp des Doppeltipps hat das Fenster schon geöffnet: nicht noch einmal (das Feld würde zurückgesetzt)
    if (formelEingabeOffen()) return;
    const o = formelBei(k, e.x, e.y);
    if (o) bearbeiteFormel(k, o);
  });
}
