// typen-schaltzeichen.js – Typ Schaltzeichen (rein, ohne DOM): kleine Bibliothek nach DIN EN 60617.
//   schaltzeichen: { art, x, y, groesse (Länge von Anschluss zu Anschluss in mm), drehung? (Bogenmaß, mathematisch
//                    positiv wie am Bildschirm), stil }
// (x|y) ist die Mitte; die Anschlüsse liegen vor der Drehung links und rechts bei ±groesse/2. Bei 'masse' ist
// (x|y) der Anschluss (das Zeichen hängt nach unten), bei 'knoten' der Punkt selbst.
//   RASTER, aufRaster(v), anschluesse(o), leitungsPunkte(a, b) (rechtwinkliger Leitungszug im Raster)
import { registriereTyp, abbilde, zerlege } from './objekte.js';

export const SCHALT_ARTEN = ['widerstand', 'spule', 'kondensator', 'spannungsquelle', 'stromquelle', 'lampe', 'schalter', 'diode',
  'voltmeter', 'amperemeter', 'masse', 'knoten'];
export const SCHALT_GROESSE = 20;
export const SCHALT_STUFEN = [20, 30];
export const RASTER = 5;

export const aufRaster = (v) => { const r = Math.round(v / RASTER) * RASTER; return r === 0 ? 0 : r; };

function zuWelt(o, lx, ly) {
  const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
  return [o.x + lx * c + ly * s, o.y - lx * s + ly * c];
}

/// lokaler Kasten [x0, y0, x1, y1] in mm (vor der Drehung)
export function schaltKasten(o) {
  const g = o.groesse || SCHALT_GROESSE;
  if (o.art === 'knoten') return [-1.2, -1.2, 1.2, 1.2];
  if (o.art === 'masse') return [-0.2 * g, 0, 0.2 * g, 0.3 * g];
  return [-g / 2, -0.24 * g, g / 2, 0.24 * g];
}

/// Anschlusspunkte in Weltkoordinaten
export function anschluesse(o) {
  const g = o.groesse || SCHALT_GROESSE;
  if (o.art === 'knoten' || o.art === 'masse') return [[o.x, o.y]];
  return [zuWelt(o, -g / 2, 0), zuWelt(o, g / 2, 0)];
}

/// Leitung von a nach b im Raster: gerade oder mit einem rechten Winkel (zuerst die längere Richtung).
/// Liefert eine flache Punktliste; bei gleichem Anfang und Ende eine leere Liste.
export function leitungsPunkte(a, b) {
  const x0 = aufRaster(a[0]), y0 = aufRaster(a[1]), x1 = aufRaster(b[0]), y1 = aufRaster(b[1]);
  if (x0 === x1 && y0 === y1) return [];
  if (x0 === x1 || y0 === y1) return [x0, y0, x1, y1];
  return Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? [x0, y0, x1, y0, x1, y1] : [x0, y0, x0, y1, x1, y1];
}

registriereTyp('schaltzeichen', {
  grenzen: (o) => {
    const [a, b, c, d] = schaltKasten(o);
    const e = [[a, b], [c, b], [c, d], [a, d]].map(([x, y]) => zuWelt(o, x, y));
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  },
  treffer: (o, x, y, tol) => {
    const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
    const dx = x - o.x, dy = y - o.y;
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    const [a, b, cc, d] = schaltKasten(o);
    return lx >= a - tol && lx <= cc + tol && ly >= b - tol && ly <= d + tol;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    let w = (o.drehung || 0) + z.drehung;
    w = Math.atan2(Math.sin(w), Math.cos(w));
    return { x, y, groesse: (o.groesse || SCHALT_GROESSE) * z.faktor, drehung: Math.abs(w) < 1e-9 ? null : w };
  },
  fangPunkte: (o) => anschluesse(o).map(([x, y]) => [x, y, 'ende']),
});
