// typen-diagramm.js – Objekttyp Diagramm (reine Funktionen, ohne DOM). Felder siehe js/kern/diagramm.js und
// docs/ARCHITEKTUR.md; (x|y) ist die linke obere Ecke des äußeren Rahmens b × h (mm). Der Inhalt (Achsen, Quellen,
// Markierungen) steht in Achseneinheiten und wandert beim Verschieben ohne Umrechnung mit.
// Doppeltipp öffnet das eigene Einstellungsfenster (js/panels/diagramm-eingabe.js).
import { registriereTyp, zerlege, abbilde } from './objekte.js';
import { flaeche, abbildung } from '../kern/diagramm.js';

export const MIN_GROESSE = 30;    // mm, kleinster Rahmen

registriereTyp('diagramm', {
  doppeltipp: true,
  // unter dem Rahmen ist Platz für Gleichungen der Ausgleichskurven, die in der Fläche keine freie Ecke finden
  grenzen: (o) => [o.x, o.y, o.x + o.b, o.y + o.h + (o.quellen || []).filter((q) => q.art === 'werte' && q.ausgleich).length * 9],
  treffer: (o, x, y, tol) => x >= o.x - tol && x <= o.x + o.b + tol && y >= o.y - tol && y <= o.y + o.h + tol,
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  // Ecken der Achsenfläche und der Ursprung der Achsen fangen
  fangPunkte: (o) => {
    if (!o.achsen || !o.achsen.x || !o.achsen.y) return [];
    const f = flaeche(o);
    const a = abbildung(o);
    return [[f.x0, f.y0, 'ende'], [f.x1, f.y0, 'ende'], [f.x1, f.y1, 'ende'], [f.x0, f.y1, 'ende'], [a.yAchseX, a.xAchseY, 'zentrum']];
  },
  // Verschieben und gleichmäßiges Skalieren; Drehen und Spiegeln kann ein Diagramm nicht (Achsen bleiben waagerecht)
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.drehung) > 1e-9 || !(z.faktor > 0)) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    return { x, y, b: Math.max(MIN_GROESSE, o.b * z.faktor), h: Math.max(MIN_GROESSE, o.h * z.faktor) };
  },
});
