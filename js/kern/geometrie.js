// geometrie.js – reine Geometrie-Funktionen in der Ebene (mm, y nach unten), ohne DOM.

export const TAU = Math.PI * 2;

export function abstand(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/// Fußpunkt-Parameter t des Punktes P auf der Geraden A→B (0 = A, 1 = B)
export function parameter(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  return l2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l2;
}

/// Abstand des Punktes P von der Strecke AB
export function abstandPunktStrecke(px, py, ax, ay, bx, by) {
  const t = Math.max(0, Math.min(1, parameter(px, py, ax, ay, bx, by)));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

/// Abstand des Punktes P vom Streckenzug [x0, y0, x1, y1, …]
export function abstandPunktZug(px, py, punkte) {
  const n = punkte.length;
  if (n < 2) return Infinity;
  if (n === 2) return Math.hypot(px - punkte[0], py - punkte[1]);
  let d = Infinity;
  for (let i = 0; i + 3 < n; i += 2) {
    const e = abstandPunktStrecke(px, py, punkte[i], punkte[i + 1], punkte[i + 2], punkte[i + 3]);
    if (e < d) d = e;
  }
  return d;
}

/// Grenzen eines Streckenzugs [x0, y0, x1, y1]
export function grenzenZug(punkte) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < punkte.length; i += 2) {
    const x = punkte[i], y = punkte[i + 1];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x0 === Infinity ? [0, 0, 0, 0] : [x0, y0, x1, y1];
}

/// Winkel in Grad, mathematisch positiv (gegen den Uhrzeigersinn, y nach unten berücksichtigt), 0…360
export function richtungGrad(ax, ay, bx, by) {
  const w = Math.atan2(-(by - ay), bx - ax) * 180 / Math.PI;
  return w < 0 ? w + 360 : w;
}

/// Winkel am Scheitel in Grad (0…360), gegen den Uhrzeigersinn (wie am Bildschirm gesehen) vom Schenkel durch a
/// zum Schenkel durch b; Punkte als [x, y]
export function winkelBei(scheitel, a, b) {
  const w = richtungGrad(scheitel[0], scheitel[1], b[0], b[1]) - richtungGrad(scheitel[0], scheitel[1], a[0], a[1]);
  return w < 0 ? w + 360 : w;
}

/// Umkreis durch drei Punkte → { m: [x, y], r }; null, wenn die Punkte (fast) auf einer Geraden liegen
export function kreisDurchDreiPunkte(a, b, c) {
  const bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1];
  const d = 2 * (bx * cy - by * cx);
  const s = Math.max(Math.hypot(bx, by), Math.hypot(cx, cy));
  if (s === 0 || Math.abs(d) <= 1e-12 * s * s) return null;
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ux = (cy * b2 - by * c2) / d, uy = (bx * c2 - cx * b2) / d;
  return { m: [a[0] + ux, a[1] + uy], r: Math.hypot(ux, uy) };
}

/// Mitte der Strecke AB
export function mittelpunkt(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/// Fußpunkt des Lotes von P auf die Gerade AB (bei A = B: A)
export function fusspunkt(p, a, b) {
  const t = parameter(p[0], p[1], a[0], a[1], b[0], b[1]);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

/// dreht P um M um den Winkel (Bogenmaß, gegen den Uhrzeigersinn, wie am Bildschirm gesehen) → [x, y]
export function drehe(px, py, mx, my, winkel) {
  const c = Math.cos(winkel), s = Math.sin(winkel);
  const dx = px - mx, dy = py - my;
  return [mx + dx * c + dy * s, my - dx * s + dy * c];
}

/// liegt (x|y) im Vieleck [x0, y0, x1, y1, …]? (gerade-ungerade-Regel)
export function polygonEnthaelt(punkte, x, y) {
  let innen = false;
  const n = punkte.length - (punkte.length % 2);
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = punkte[i], yi = punkte[i + 1], xj = punkte[j], yj = punkte[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}

/// Winkel im Bogenmaß auf 0 ≤ w < 2π
export function normiereWinkel(w) {
  let r = w % TAU;
  if (r < 0) r += TAU;
  return r >= TAU ? 0 : r;
}
