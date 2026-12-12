// typen-bild.js – Objekttyp Bild (reine Funktionen, ohne DOM).
//   bild: { x, y, b, h, drehung?, quelle, zuschnitt?: [x0, y0, x1, y1], gesperrt? }
//   (x|y) linke obere Ecke vor der Drehung um die Mitte, b × h die gezeigte Größe in mm, drehung im Bogenmaß
//   (mathematisch positiv wie am Bildschirm gesehen), quelle = Kennung der Bilddaten (js/speicher/bilder.js),
//   zuschnitt = gezeigter Teil des Bildes in Bruchteilen der Bildgröße (0 … 1), fehlt = ganzes Bild.
import { registriereTyp } from './objekte.js';
import { grenzenZug, drehe, polygonEnthaelt, abstandPunktStrecke } from '../kern/geometrie.js';

export const GANZ = [0, 0, 1, 1];
export const MIN_ZUSCHNITT = 0.02;   // kleinster gezeigter Teil (Bruchteil)

/// Zuschnitt des Bildes, geprüft und geordnet
export function zuschnittVon(o) {
  const z = o && o.zuschnitt;
  if (!Array.isArray(z) || z.length !== 4 || !z.every(Number.isFinite)) return GANZ.slice();
  const x0 = Math.max(0, Math.min(1, Math.min(z[0], z[2]))), x1 = Math.max(0, Math.min(1, Math.max(z[0], z[2])));
  const y0 = Math.max(0, Math.min(1, Math.min(z[1], z[3]))), y1 = Math.max(0, Math.min(1, Math.max(z[1], z[3])));
  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return GANZ.slice();
  return [x0, y0, x1, y1];
}

/// Ecken im Uhrzeigersinn ab links oben (gedreht um die Mitte): [x0, y0, x1, y1, x2, y2, x3, y3]
export function bildEcken(o) {
  const e = [o.x, o.y, o.x + o.b, o.y, o.x + o.b, o.y + o.h, o.x, o.y + o.h];
  const w = o.drehung || 0;
  if (!w) return e;
  const mx = o.x + o.b / 2, my = o.y + o.h / 2;
  for (let i = 0; i < 8; i += 2) {
    const [x, y] = drehe(e[i], e[i + 1], mx, my, w);
    e[i] = x;
    e[i + 1] = y;
  }
  return e;
}

/// Mitte des Bildes
export function bildMitte(o) {
  return [o.x + o.b / 2, o.y + o.h / 2];
}

/// Weltpunkt → lokale Koordinaten des Bildes (ungedreht, Ursprung in der Mitte)
export function zuBildLokal(o, x, y) {
  const [mx, my] = bildMitte(o);
  return drehe(x, y, mx, my, -(o.drehung || 0)).map((v, i) => v - (i ? my : mx));
}

/// lokale Koordinaten (Ursprung Mitte, ungedreht) → Weltpunkt
export function ausBildLokal(o, lx, ly) {
  const [mx, my] = bildMitte(o);
  return drehe(mx + lx, my + ly, mx, my, o.drehung || 0);
}

/// Winkel auf (−π, π]
export function normiereDrehung(w) {
  let v = w % (2 * Math.PI);
  if (v <= -Math.PI) v += 2 * Math.PI;
  if (v > Math.PI) v -= 2 * Math.PI;
  return Math.abs(v) < 1e-12 ? 0 : v;
}

/// Felder für „aendern“ nach einem neuen Zuschnitt n (Bruchteile des ganzen Bildes): der gezeigte Ausschnitt
/// bleibt an seiner Stelle auf der Tafel, nur sein Rand wandert
export function zugeschnitten(o, n) {
  const z = zuschnittVon(o);
  const neu = zuschnittVon({ zuschnitt: n });
  // ganzes Bild in lokalen Koordinaten des aktuellen Bildes
  const W = o.b / (z[2] - z[0]), H = o.h / (z[3] - z[1]);
  const gx = -o.b / 2 - z[0] * W, gy = -o.h / 2 - z[1] * H;
  const lx0 = gx + neu[0] * W, ly0 = gy + neu[1] * H, lx1 = gx + neu[2] * W, ly1 = gy + neu[3] * H;
  const b = lx1 - lx0, h = ly1 - ly0;
  const [mx, my] = ausBildLokal(o, (lx0 + lx1) / 2, (ly0 + ly1) / 2);
  const ganz = neu[0] === 0 && neu[1] === 0 && neu[2] === 1 && neu[3] === 1;
  return { x: mx - b / 2, y: my - h / 2, b, h, zuschnitt: ganz ? null : neu };
}

/// Felder für „aendern“ nach einer Drehung um Vielfache von 90° (schritte > 0: gegen den Uhrzeigersinn)
export function gedreht90(o, schritte) {
  return { drehung: normiereDrehung((o.drehung || 0) + schritte * Math.PI / 2) || null };
}

registriereTyp('bild', {
  grenzen: (o) => grenzenZug(bildEcken(o)),
  treffer: (o, x, y, tol) => {
    const e = bildEcken(o);
    if (polygonEnthaelt(e, x, y)) return true;
    for (let i = 0; i < 8; i += 2) {
      const j = (i + 2) % 8;
      if (abstandPunktStrecke(x, y, e[i], e[i + 1], e[j], e[j + 1]) <= tol) return true;
    }
    return false;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  fangPunkte: (o) => {
    const e = bildEcken(o);
    const p = [];
    for (let i = 0; i < 8; i += 2) p.push([e[i], e[i + 1], 'ende']);
    const [mx, my] = bildMitte(o);
    p.push([mx, my, 'mitte']);
    return p;
  },
  /// affine Abbildung: Mitte abbilden, Seiten mit der Länge der abgebildeten Achsen strecken, Drehung mitnehmen
  transformiert: (o, m) => {
    if (m[0] * m[3] - m[1] * m[2] < 0) return null;
    const [mx, my] = bildMitte(o);
    const nx = m[0] * mx + m[2] * my + m[4], ny = m[1] * mx + m[3] * my + m[5];
    const w = o.drehung || 0;
    // Bildachsen am Bildschirm: x-Achse (cos w, −sin w), y-Achse (sin w, cos w)
    const ux = Math.cos(w), uy = -Math.sin(w), vx = Math.sin(w), vy = Math.cos(w);
    const ax = m[0] * ux + m[2] * uy, ay = m[1] * ux + m[3] * uy;
    const bx = m[0] * vx + m[2] * vy, by = m[1] * vx + m[3] * vy;
    const b = o.b * Math.hypot(ax, ay), h = o.h * Math.hypot(bx, by);
    if (!(b > 0) || !(h > 0)) return null;
    const drehung = normiereDrehung(Math.atan2(-ay, ax));
    return { x: nx - b / 2, y: ny - h / 2, b, h, drehung: drehung || null };
  },
});
