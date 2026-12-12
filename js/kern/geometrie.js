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
