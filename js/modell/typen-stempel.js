// typen-stempel.js – Typ Stempel (rein, ohne DOM).
//   stempel: { art: 'haken' | 'kreuz' | 'frage' | 'ausruf' | 'nummer' | 'rechterwinkel', x, y, groesse (mm),
//              nummer? (bei art 'nummer'), drehung? (Bogenmaß, mathematisch positiv wie am Bildschirm) }
// (x|y) ist die Mitte; beim rechten Winkel der Scheitel (die Schenkel zeigen vor der Drehung nach rechts und oben).
import { registriereTyp, abbilde, zerlege } from './objekte.js';

export const STEMPEL_ARTEN = ['haken', 'kreuz', 'frage', 'ausruf', 'nummer', 'rechterwinkel'];
export const STEMPEL_GROESSE = 8;
export const STEMPEL_STUFEN = [5, 8, 12, 18];

/// linke obere Ecke des Einheitsquadrats relativ zu (x|y), in Vielfachen der Größe
export function stempelVersatz(o) {
  return o.art === 'rechterwinkel' ? [0, -1] : [-0.5, -0.5];
}

function zuWelt(o, lx, ly) {
  const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
  return [o.x + lx * c + ly * s, o.y - lx * s + ly * c];
}

/// Ecken in Weltkoordinaten
export function stempelEcken(o) {
  const g = o.groesse || STEMPEL_GROESSE;
  const [vx, vy] = stempelVersatz(o);
  return [[vx, vy], [vx + 1, vy], [vx + 1, vy + 1], [vx, vy + 1]].map(([a, b]) => zuWelt(o, a * g, b * g));
}

/// nächste freie Nummer auf der Seite (fortlaufend: größte vorhandene + 1)
export function naechsteNummer(objekte) {
  let n = 0;
  for (const o of objekte) if (o.typ === 'stempel' && o.art === 'nummer' && o.nummer > n) n = o.nummer;
  return n + 1;
}

registriereTyp('stempel', {
  grenzen: (o) => {
    const e = stempelEcken(o);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  },
  treffer: (o, x, y, tol) => {
    const g = o.groesse || STEMPEL_GROESSE;
    const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
    const dx = x - o.x, dy = y - o.y;
    const lx = (dx * c - dy * s) / g, ly = (dx * s + dy * c) / g, t = tol / g;
    const [vx, vy] = stempelVersatz(o);
    return lx >= vx - t && lx <= vx + 1 + t && ly >= vy - t && ly <= vy + 1 + t;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    let w = (o.drehung || 0) + z.drehung;
    w = Math.atan2(Math.sin(w), Math.cos(w));
    return { x, y, groesse: (o.groesse || STEMPEL_GROESSE) * z.faktor, drehung: Math.abs(w) < 1e-9 ? null : w };
  },
});
