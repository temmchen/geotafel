// typen-achsenkreuz.js – Objekttyp Achsenkreuz (rein, ohne DOM). Felder siehe js/kern/achsenkreuz.js.
// Treffer: Rahmen und die beiden Achsen – das Innere bleibt frei, damit man hineinzeichnen und radieren kann, ohne das
// Achsenkreuz zu erwischen. Verschieben und gleichmäßiges Skalieren (die Werte bleiben); Drehen und Spiegeln nicht.
// Fangpunkte: Ecken, Ursprung und die Schnittpunkte der Gitterlinien (auch der logarithmischen Zwischenlinien).
import { registriereTyp, zerlege, abbilde } from './objekte.js';
import { RAND, achsenLage, fangPunkte, skaliert, legendenHoehe } from '../kern/achsenkreuz.js';

/// liegt (x|y) in der Zeichenfläche (mit Rand tol)?
export function imAchsenkreuz(o, x, y, tol = 0) {
  return x >= o.x - tol && x <= o.x + o.b + tol && y >= o.y - tol && y <= o.y + o.h + tol;
}

registriereTyp('achsenkreuz', {
  doppeltipp: true,
  grenzen: (o) => [o.x - RAND.links, o.y - RAND.oben, o.x + o.b + RAND.rechts, o.y + o.h + RAND.unten + legendenHoehe(o)],
  treffer: (o, x, y, tol) => {
    if (!imAchsenkreuz(o, x, y, tol)) return false;
    const x1 = o.x + o.b, y1 = o.y + o.h;
    if (Math.abs(x - o.x) <= tol || Math.abs(x - x1) <= tol || Math.abs(y - o.y) <= tol || Math.abs(y - y1) <= tol) return true;
    const l = achsenLage(o);
    return Math.abs(y - l.ay) <= tol || Math.abs(x - l.ax) <= tol;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  fangPunkte: (o) => fangPunkte(o),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.drehung) > 1e-9 || !(z.faktor > 0)) return null;
    const f = skaliert(o, z.faktor);
    if (!f) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    return { x, y, ...f };
  },
});
