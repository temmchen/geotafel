// glaetten.js – Glättung und Vereinfachung von Freihandstrichen (reine Funktionen).

/// Läuft beim Zeichnen mit: der geglättete Punkt folgt dem Stift mit etwas Abstand (0 = keine Glättung, 1 = stark)
export class Glaetter {
  constructor(staerke = 0.5) {
    this.a = 1 - Math.max(0, Math.min(0.9, staerke * 0.8));
    this.x = null;
    this.y = null;
  }

  punkt(x, y) {
    if (this.x === null) { this.x = x; this.y = y; }
    else { this.x += (x - this.x) * this.a; this.y += (y - this.y) * this.a; }
    return [this.x, this.y];
  }
}

/// Vereinfacht einen Streckenzug [x0, y0, …] (Verfahren von Ramer, Douglas und Peucker); der Druck je Punkt
/// wandert mit. Liefert { punkte, druck }.
export function vereinfache(punkte, druck, toleranz) {
  const n = punkte.length / 2;
  if (n <= 2 || !(toleranz > 0)) return { punkte: punkte.slice(), druck: druck ? druck.slice() : null };
  const behalten = new Uint8Array(n);
  behalten[0] = 1;
  behalten[n - 1] = 1;
  const stapel = [[0, n - 1]];
  while (stapel.length) {
    const [a, b] = stapel.pop();
    const ax = punkte[2 * a], ay = punkte[2 * a + 1], bx = punkte[2 * b], by = punkte[2 * b + 1];
    const dx = bx - ax, dy = by - ay;
    const l = Math.hypot(dx, dy);
    let max = 0, wo = -1;
    for (let i = a + 1; i < b; i++) {
      const px = punkte[2 * i], py = punkte[2 * i + 1];
      const d = l === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((px - ax) * dy - (py - ay) * dx) / l;
      if (d > max) { max = d; wo = i; }
    }
    if (max > toleranz && wo > 0) {
      behalten[wo] = 1;
      stapel.push([a, wo], [wo, b]);
    }
  }
  const p = [], d = druck ? [] : null;
  for (let i = 0; i < n; i++) {
    if (!behalten[i]) continue;
    p.push(punkte[2 * i], punkte[2 * i + 1]);
    if (d) d.push(druck[i]);
  }
  return { punkte: p, druck: d };
}

/// rundet Koordinaten auf Hundertstel Millimeter (kleinere Dateien)
export function runde(punkte) {
  return punkte.map((v) => Math.round(v * 100) / 100);
}
