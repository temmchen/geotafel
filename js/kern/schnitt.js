// schnitt.js – Schnittpunkte, nächster Punkt und Grenzen der Fang-Linien (reine Funktionen, ohne DOM).
// Linien (Welt in mm, y nach unten; Winkel im Bogenmaß, gegen den Uhrzeigersinn wie am Bildschirm gesehen):
//   { art: 'strecke' | 'gerade' | 'halbgerade', a: [x, y], b: [x, y] }   – die Halbgerade beginnt in a
//   { art: 'kreis', m: [x, y], r }
//   { art: 'bogen', m: [x, y], r, start, ende }   – von start gegen den Uhrzeigersinn bis ende (start < ende ≤ start + 2π)
// Richtung von M nach P: atan2(-(P.y − M.y), P.x − M.x); Punkt beim Winkel w: (M.x + r·cos w, M.y − r·sin w).
// Toleranzen sind relativ zur Größe der beteiligten Koordinaten (1e-9 · Größe), damit kleine und große Zeichnungen
// gleich sicher rechnen. Gerade–Kreis und Kreis–Kreis werden geschlossen nach Formel gerechnet.
import { TAU } from './geometrie.js';

const REL = 1e-9;

export function istGeradenArt(l) {
  return l.art === 'strecke' || l.art === 'gerade' || l.art === 'halbgerade';
}

/// Richtung von M nach (x|y) im Bogenmaß (−π…π)
export function winkelVon(mx, my, x, y) {
  return Math.atan2(-(y - my), x - mx);
}

/// Punkt auf dem Kreis um m mit Radius r beim Winkel w
export function punktBeiWinkel(m, r, w) {
  return [m[0] + r * Math.cos(w), m[1] - r * Math.sin(w)];
}

/// liegt die Richtung `winkel` (Bogenmaß) im Bogen? tol: Spielraum im Bogenmaß
export function bogenEnthaelt(bogen, winkel, tol = 0) {
  const spanne = bogen.ende - bogen.start;
  if (spanne >= TAU - tol) return true;
  let d = (winkel - bogen.start) % TAU;
  if (d < 0) d += TAU;
  return d <= spanne + tol || d >= TAU - tol;
}

/// Größenmaß einer Linie für relative Toleranzen
function groesse(l) {
  if (istGeradenArt(l)) {
    return Math.max(1, Math.abs(l.a[0]), Math.abs(l.a[1]), Math.abs(l.b[0]), Math.abs(l.b[1]),
      Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]));
  }
  return Math.max(1, Math.abs(l.m[0]) + l.r, Math.abs(l.m[1]) + l.r);
}

/// Parameterbereich einer geraden Linie (0 = a, 1 = b)
function bereich(l) {
  if (l.art === 'strecke') return [0, 1];
  if (l.art === 'halbgerade') return [0, Infinity];
  return [-Infinity, Infinity];
}

function imBereich(l, t, tol) {
  const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  const [lo, hi] = bereich(l);
  const tt = tol / len;
  return t >= lo - tt && t <= hi + tt;
}

/// liegt (x|y) – ein Punkt auf dem Vollkreis – auch auf dem Bogen?
function imBogen(k, x, y, tol) {
  if (k.art !== 'bogen') return true;
  return bogenEnthaelt(k, winkelVon(k.m[0], k.m[1], x, y), tol / k.r);
}

function schnittGeradeGerade(g1, g2, tol) {
  const d1x = g1.b[0] - g1.a[0], d1y = g1.b[1] - g1.a[1];
  const d2x = g2.b[0] - g2.a[0], d2y = g2.b[1] - g2.a[1];
  const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
  if (l1 === 0 || l2 === 0) return [];
  const kreuz = d1x * d2y - d1y * d2x;
  if (Math.abs(kreuz) <= 1e-12 * l1 * l2) return [];   // parallel oder deckungsgleich
  const ex = g2.a[0] - g1.a[0], ey = g2.a[1] - g1.a[1];
  const t = (ex * d2y - ey * d2x) / kreuz;
  const u = (ex * d1y - ey * d1x) / kreuz;
  if (!imBereich(g1, t, tol) || !imBereich(g2, u, tol)) return [];
  return [[g1.a[0] + t * d1x, g1.a[1] + t * d1y]];
}

function schnittGeradeKreis(g, k, tol) {
  const ax = g.a[0], ay = g.a[1];
  const dx = g.b[0] - ax, dy = g.b[1] - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0 || !(k.r > 0)) return [];
  const len = Math.sqrt(l2);
  const mx = k.m[0], my = k.m[1], r = k.r;
  const t0 = ((mx - ax) * dx + (my - ay) * dy) / l2;      // Fußpunkt des Mittelpunkts
  const fx = ax + t0 * dx, fy = ay + t0 * dy;
  const h = Math.abs(dx * (my - ay) - dy * (mx - ax)) / len; // Abstand Mittelpunkt – Gerade
  if (h > r + tol) return [];
  let kandidaten;
  if (Math.abs(h - r) <= tol) kandidaten = [[fx, fy, t0]];  // Berührung
  else {
    const s = Math.sqrt((r - h) * (r + h)) / len;           // halbe Sehne als Parameter
    kandidaten = [[fx - s * dx, fy - s * dy, t0 - s], [fx + s * dx, fy + s * dy, t0 + s]];
  }
  const erg = [];
  for (const [x, y, t] of kandidaten) if (imBereich(g, t, tol) && imBogen(k, x, y, tol)) erg.push([x, y]);
  return erg;
}

function schnittKreisKreis(k1, k2, tol) {
  const r1 = k1.r, r2 = k2.r;
  if (!(r1 > 0) || !(r2 > 0)) return [];
  const dx = k2.m[0] - k1.m[0], dy = k2.m[1] - k1.m[1];
  const d = Math.hypot(dx, dy);
  if (d <= tol) return [];                                   // konzentrisch oder deckungsgleich
  if (d > r1 + r2 + tol || d < Math.abs(r1 - r2) - tol) return [];
  const a = (d * d + r1 * r1 - r2 * r2) / (2 * d);           // Abstand von M1 zur Sehne
  const ex = dx / d, ey = dy / d;
  const px = k1.m[0] + a * ex, py = k1.m[1] + a * ey;
  let kandidaten;
  const h2 = r1 * r1 - a * a;
  if (Math.abs(d - (r1 + r2)) <= tol || Math.abs(d - Math.abs(r1 - r2)) <= tol || h2 <= 0) {
    kandidaten = [[px, py]];                                 // Berührung
  } else {
    const h = Math.sqrt(h2);
    kandidaten = [[px - h * ey, py + h * ex], [px + h * ey, py - h * ex]];
  }
  return kandidaten.filter(([x, y]) => imBogen(k1, x, y, tol) && imBogen(k2, x, y, tol));
}

/// Schnittpunkte zweier Linien → [[x, y], …] (0, 1 oder 2; Berührung = 1; parallel/deckungsgleich = [])
export function schnitt(l1, l2) {
  const tol = REL * Math.max(groesse(l1), groesse(l2));
  const g1 = istGeradenArt(l1), g2 = istGeradenArt(l2);
  if (g1 && g2) return schnittGeradeGerade(l1, l2, tol);
  if (g1) return schnittGeradeKreis(l1, l2, tol);
  if (g2) return schnittGeradeKreis(l2, l1, tol);
  return schnittKreisKreis(l1, l2, tol);
}

/// nächster Punkt auf der Linie (innerhalb ihrer Ausdehnung) → { x, y, abstand }
export function naechsterPunkt(l, x, y) {
  if (istGeradenArt(l)) {
    const ax = l.a[0], ay = l.a[1], dx = l.b[0] - ax, dy = l.b[1] - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / l2;
    const [lo, hi] = bereich(l);
    if (t < lo) t = lo;
    if (t > hi) t = hi;
    const px = ax + t * dx, py = ay + t * dy;
    return { x: px, y: py, abstand: Math.hypot(x - px, y - py) };
  }
  const mx = l.m[0], my = l.m[1], r = l.r;
  const vx = x - mx, vy = y - my, d = Math.hypot(vx, vy);
  if (l.art === 'bogen' && !bogenEnthaelt(l, winkelVon(mx, my, x, y))) {
    const [sx, sy] = punktBeiWinkel(l.m, r, l.start), [ex, ey] = punktBeiWinkel(l.m, r, l.ende);
    const ds = Math.hypot(x - sx, y - sy), de = Math.hypot(x - ex, y - ey);
    return ds <= de ? { x: sx, y: sy, abstand: ds } : { x: ex, y: ey, abstand: de };
  }
  if (d === 0) {
    const [px, py] = punktBeiWinkel(l.m, r, l.art === 'bogen' ? l.start : 0);
    return { x: px, y: py, abstand: r };
  }
  return { x: mx + vx * r / d, y: my + vy * r / d, abstand: Math.abs(d - r) };
}

/// liegt (x|y) höchstens tol (mm) neben der Linie?
export function aufLinie(l, x, y, tol) {
  return naechsterPunkt(l, x, y).abstand <= tol;
}

/// Grenzen [x0, y0, x1, y1] einer Linie; unbegrenzte Richtungen als ±Infinity
export function linienGrenzen(l) {
  if (l.art === 'strecke') {
    return [Math.min(l.a[0], l.b[0]), Math.min(l.a[1], l.b[1]), Math.max(l.a[0], l.b[0]), Math.max(l.a[1], l.b[1])];
  }
  if (l.art === 'gerade' || l.art === 'halbgerade') {
    const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1];
    if (dx === 0 && dy === 0) return [l.a[0], l.a[1], l.a[0], l.a[1]];
    const achse = (a, d) => {
      if (d === 0) return [a, a];
      if (l.art === 'gerade') return [-Infinity, Infinity];
      return d > 0 ? [a, Infinity] : [-Infinity, a];
    };
    const [x0, x1] = achse(l.a[0], dx), [y0, y1] = achse(l.a[1], dy);
    return [x0, y0, x1, y1];
  }
  const mx = l.m[0], my = l.m[1], r = l.r;
  if (l.art !== 'bogen' || l.ende - l.start >= TAU) return [mx - r, my - r, mx + r, my + r];
  const [sx, sy] = punktBeiWinkel(l.m, r, l.start), [ex, ey] = punktBeiWinkel(l.m, r, l.ende);
  let x0 = Math.min(sx, ex), x1 = Math.max(sx, ex), y0 = Math.min(sy, ey), y1 = Math.max(sy, ey);
  // Scheitel des Kreises, die im Bogen liegen: 0 = rechts, π/2 = oben (kleines y), π = links, 3π/2 = unten
  if (bogenEnthaelt(l, 0)) x1 = mx + r;
  if (bogenEnthaelt(l, Math.PI / 2)) y0 = my - r;
  if (bogenEnthaelt(l, Math.PI)) x0 = mx - r;
  if (bogenEnthaelt(l, 3 * Math.PI / 2)) y1 = my + r;
  return [x0, y0, x1, y1];
}
