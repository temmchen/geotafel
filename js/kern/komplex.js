// komplex.js – komplexe Zahlen für Zeiger und Zeigerdiagramme (rein, ohne DOM).
// Übernommen aus temmchen/fx991 (js/werkzeuge/complex.js), MIT, © Tom Bleyer – auf das Nötige gekürzt, deutsch
// benannt und um Polarform in Grad sowie Vergleich mit Toleranz ergänzt. Werte sind unveränderlich gedacht: jede
// Rechnung liefert ein neues Objekt. Winkel im Bogenmaß, mathematisch positiv (gegen den Uhrzeigersinn).
//   new Komplex(re, im), Komplex.polar(betrag, winkel), Komplex.polarGrad(betrag, grad), Komplex.von(zahl | Komplex)
//   z.betrag, z.winkel, z.winkelGrad, z.konj(), z.neg(), z.plus(w), z.minus(w), z.mal(w), z.durch(w), z.wurzel(),
//   z.exp(), z.endlich(), z.nahe(w, tol), Komplex.summe(liste)

export const GRAD = Math.PI / 180;

export class Komplex {
  constructor(re, im = 0) {
    this.re = re;
    this.im = im;
  }

  /// aus Polarkoordinaten (Winkel im Bogenmaß)
  static polar(betrag, winkel) {
    return new Komplex(betrag * Math.cos(winkel), betrag * Math.sin(winkel));
  }

  /// aus Polarkoordinaten (Winkel in Grad); Vielfache von 90° exakt
  static polarGrad(betrag, grad) {
    const g = ((grad % 360) + 360) % 360;
    if (g === 0) return new Komplex(betrag, 0);
    if (g === 90) return new Komplex(0, betrag);
    if (g === 180) return new Komplex(-betrag, 0);
    if (g === 270) return new Komplex(0, -betrag);
    return Komplex.polar(betrag, grad * GRAD);
  }

  /// Zahl oder Komplex → Komplex (reelle Zahl mit Imaginärteil 0)
  static von(v) {
    return v instanceof Komplex ? v : new Komplex(v, 0);
  }

  /// Summe einer Liste (leer: 0)
  static summe(liste) {
    let re = 0, im = 0;
    for (const z of liste) { const w = Komplex.von(z); re += w.re; im += w.im; }
    return new Komplex(re, im);
  }

  get betrag() { return Math.hypot(this.re, this.im); }
  get winkel() { return Math.atan2(this.im, this.re); }
  get winkelGrad() { return this.winkel / GRAD; }
  konj() { return new Komplex(this.re, -this.im); }
  neg() { return new Komplex(-this.re, -this.im); }
  endlich() { return Number.isFinite(this.re) && Number.isFinite(this.im); }
  istNull() { return this.re === 0 && this.im === 0; }

  /// Gleichheit bis auf tol (relativ zum größeren Betrag, mindestens absolut)
  nahe(w0, tol = 1e-9) {
    const w = Komplex.von(w0);
    const s = Math.max(1, this.betrag, w.betrag);
    return Math.abs(this.re - w.re) <= tol * s && Math.abs(this.im - w.im) <= tol * s;
  }

  plus(b) {
    const w = Komplex.von(b);
    return new Komplex(this.re + w.re, this.im + w.im);
  }

  minus(b) {
    const w = Komplex.von(b);
    return new Komplex(this.re - w.re, this.im - w.im);
  }

  /// Produkt mit Komplex oder reeller Zahl
  mal(b) {
    if (typeof b === 'number') return new Komplex(this.re * b, this.im * b);
    return new Komplex(this.re * b.re - this.im * b.im, this.re * b.im + this.im * b.re);
  }

  /// Division nach Smith (numerisch stabil); durch eine reelle Zahl komponentenweise
  durch(b) {
    if (typeof b === 'number') return new Komplex(this.re / b, this.im / b);
    const a = this;
    if (Math.abs(b.re) >= Math.abs(b.im)) {
      if (b.re === 0 && b.im === 0) return new Komplex(NaN, NaN);
      const r = b.im / b.re;
      const d = b.re + b.im * r;
      return new Komplex((a.re + a.im * r) / d, (a.im - a.re * r) / d);
    }
    const r = b.re / b.im;
    const d = b.re * r + b.im;
    return new Komplex((a.re * r + a.im) / d, (a.im * r - a.re) / d);
  }

  /// Hauptwert der Quadratwurzel
  wurzel() {
    if (this.re === 0 && this.im === 0) return new Komplex(0, 0);
    const r = this.betrag;
    const t = Math.sqrt((r + Math.abs(this.re)) / 2);
    if (this.re >= 0) return new Komplex(t, this.im / (2 * t));
    return new Komplex(Math.abs(this.im) / (2 * t), this.im >= 0 ? t : -t);
  }

  exp() {
    const e = Math.exp(this.re);
    if (this.im === 0) return new Komplex(e, 0);
    return new Komplex(e * Math.cos(this.im), e * Math.sin(this.im));
  }

  toString() { return `(${this.re}, ${this.im})`; }
}

/// Winkel auf (−180°, 180°] bringen
export function normGrad(g) {
  let w = ((g % 360) + 360) % 360;
  if (w > 180) w -= 360;
  return w;
}

/// Winkel auf (−π, π] bringen
export function normRad(x) {
  const tau = 2 * Math.PI;
  let w = ((x % tau) + tau) % tau;
  if (w > Math.PI) w -= tau;
  return w;
}
