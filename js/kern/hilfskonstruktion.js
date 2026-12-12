// hilfskonstruktion.js – Rechnungen der Konstruktionshilfen (rein, ohne DOM): Mittelpunkt, Lot, Parallele,
// Mittelsenkrechte, Winkelhalbierende, Tangenten an einen Kreis. Welt in mm, y nach unten; Punkte als [x, y].
// Geraden werden als { von, bis } geliefert (zwei Punkte im Abstand LAENGE), wie sie die Objekte gerade/halbgerade
// brauchen.
import { fangLinien } from '../modell/objekte.js';
import { naechsterPunkt } from './schnitt.js';

export const LAENGE = 20;          // mm, Abstand von und bis bei gelieferten Geraden
const REL = 1e-9;

const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, v, f = 1) => [p[0] + v[0] * f, p[1] + v[1] * f];
const laenge = (v) => Math.hypot(v[0], v[1]);

/// Einheitsvektor; null bei Länge 0
export function einheit(v) {
  const l = laenge(v);
  return l > 0 ? [v[0] / l, v[1] / l] : null;
}

/// Mitte der Strecke AB
export function mitte(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/// Fußpunkt des Lotes von P auf die Gerade AB (bei A = B: A)
export function lotFuss(p, a, b) {
  const d = sub(b, a);
  const l2 = d[0] * d[0] + d[1] * d[1];
  if (l2 === 0) return [a[0], a[1]];
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2;
  return [a[0] + t * d[0], a[1] + t * d[1]];
}

/// Abstand des Punktes P von der Geraden AB
export function abstandGerade(p, a, b) {
  const f = lotFuss(p, a, b);
  return Math.hypot(p[0] - f[0], p[1] - f[1]);
}

/// Lot von P auf die Gerade AB → { fuss, aufLinie, von, bis }
/// aufLinie (Abstand ≤ tol): von/bis = Senkrechte durch P; sonst von = P, bis = Fußpunkt (die Lotstrecke).
/// null, wenn A = B
export function lot(p, a, b, tol = 1e-6) {
  const u = einheit(sub(b, a));
  if (!u) return null;
  const fuss = lotFuss(p, a, b);
  if (Math.hypot(p[0] - fuss[0], p[1] - fuss[1]) <= tol) {
    const n = [u[1], -u[0]];
    return { fuss, aufLinie: true, von: [p[0], p[1]], bis: add(p, n, LAENGE) };
  }
  return { fuss, aufLinie: false, von: [p[0], p[1]], bis: fuss };
}

/// Parallele zu AB durch P → { von: P, bis } oder null, wenn A = B
export function parallele(p, a, b) {
  const u = einheit(sub(b, a));
  if (!u) return null;
  return { von: [p[0], p[1]], bis: add(p, u, LAENGE) };
}

/// Mittelsenkrechte der Strecke AB → { mitte, von, bis } oder null, wenn A = B
export function mittelsenkrechte(a, b) {
  const u = einheit(sub(b, a));
  if (!u) return null;
  const m = mitte(a, b);
  return { mitte: m, von: m, bis: add(m, [u[1], -u[0]], LAENGE) };
}

/// Winkelhalbierende am Scheitel S zwischen den Schenkeln durch A und B → { von: S, bis } (Halbgerade)
/// Bei einem gestreckten Winkel steht sie senkrecht; null, wenn A oder B auf S liegt
export function winkelhalbierende(s, a, b) {
  const ua = einheit(sub(a, s)), ub = einheit(sub(b, s));
  if (!ua || !ub) return null;
  let d = einheit([ua[0] + ub[0], ua[1] + ub[1]]);
  if (!d || Math.abs(ua[0] * ub[1] - ua[1] * ub[0]) < 1e-12 && ua[0] * ub[0] + ua[1] * ub[1] < 0) {
    // gestreckter Winkel: Senkrechte, gegen den Uhrzeigersinn (wie am Bildschirm gesehen) von A aus gedreht
    d = [ua[1], -ua[0]];
  }
  return { von: [s[0], s[1]], bis: add(s, d, LAENGE) };
}

/// Schnittpunkt der Geraden A1B1 und A2B2; null, wenn sie parallel sind
export function schnittGeraden(a1, b1, a2, b2) {
  const d1 = sub(b1, a1), d2 = sub(b2, a2);
  const l1 = laenge(d1), l2 = laenge(d2);
  if (l1 === 0 || l2 === 0) return null;
  const kreuz = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(kreuz) <= 1e-10 * l1 * l2) return null;
  const e = sub(a2, a1);
  const t = (e[0] * d2[1] - e[1] * d2[0]) / kreuz;
  return [a1[0] + t * d1[0], a1[1] + t * d1[1]];
}

/// Winkel zwischen zwei Linien l1 = { a, b }, l2 = { a, b }: Scheitel = Schnittpunkt, je Linie der Schenkel auf der
/// Seite des angetippten Punktes (t1, t2) → { s, a, b, r1, r2 } mit a, b als Punkte auf den Schenkeln (Abstand 1) und
/// r1, r2 = Richtung (+1 = wie von a nach b der Linie, −1 = entgegen). richtung: [r1, r2] statt der Tippstellen.
/// null, wenn die Linien parallel sind
export function winkelAusLinien(l1, l2, t1, t2, richtung = null) {
  const s = schnittGeraden(l1.a, l1.b, l2.a, l2.b);
  if (!s) return null;
  const u1 = einheit(sub(l1.b, l1.a)), u2 = einheit(sub(l2.b, l2.a));
  const seite = (u, t, l) => {
    if (!t) return 1;
    const p = (t[0] - s[0]) * u[0] + (t[1] - s[1]) * u[1];
    // Tippstelle (fast) im Scheitel: der längere Teil der Linie
    if (Math.abs(p) < 1e-6) {
      const pa = (l.a[0] - s[0]) * u[0] + (l.a[1] - s[1]) * u[1], pb = (l.b[0] - s[0]) * u[0] + (l.b[1] - s[1]) * u[1];
      return Math.max(pa, pb) >= -Math.min(pa, pb) ? 1 : -1;
    }
    return p >= 0 ? 1 : -1;
  };
  const r1 = richtung ? (richtung[0] < 0 ? -1 : 1) : seite(u1, t1, l1);
  const r2 = richtung ? (richtung[1] < 0 ? -1 : 1) : seite(u2, t2, l2);
  return { s, a: add(s, u1, r1), b: add(s, u2, r2), r1, r2 };
}

/// Tangenten vom Punkt P an den Kreis (M, r) → { lage: 'auf' | 'aussen' | 'innen', beruehr: [[x, y]…],
/// geraden: [{ von, bis }…] }. 'auf' (|PM − r| ≤ tol): eine Tangente durch P; 'aussen': zwei Tangenten durch P und
/// die Berührpunkte; 'innen': keine.
export function tangenten(m, r, p, tol = 1e-6) {
  const v = sub(p, m), d = laenge(v);
  if (!(r > 0)) return { lage: 'innen', beruehr: [], geraden: [] };
  if (Math.abs(d - r) <= Math.max(tol, REL * r)) {
    const u = einheit(v);
    const t = [-u[1], u[0]];
    return { lage: 'auf', beruehr: [[p[0], p[1]]], geraden: [{ von: [p[0], p[1]], bis: add(p, t, LAENGE) }] };
  }
  if (d < r) return { lage: 'innen', beruehr: [], geraden: [] };
  // Berührpunkte: vom Mittelpunkt aus unter dem Winkel ±acos(r/d) gegen die Richtung M→P
  const u = [v[0] / d, v[1] / d];
  const c = r / d, s = Math.sqrt(Math.max(0, 1 - c * c));
  const beruehr = [
    [m[0] + r * (c * u[0] - s * u[1]), m[1] + r * (c * u[1] + s * u[0])],
    [m[0] + r * (c * u[0] + s * u[1]), m[1] + r * (c * u[1] - s * u[0])],
  ];
  return { lage: 'aussen', beruehr, geraden: beruehr.map((t) => ({ von: [p[0], p[1]], bis: [t[0], t[1]] })) };
}

/// erster freier Name zur Grundform: M, M1, M2, … (namen: vergebene Namen)
export function freierName(namen, basis = 'M') {
  const belegt = new Set(namen);
  if (!belegt.has(basis)) return basis;
  for (let i = 1; ; i++) if (!belegt.has(basis + i)) return basis + i;
}

/// nächste Linie eines Objekts der Liste bei (x|y) innerhalb tol → { o, index, linie, abstand } oder null.
/// arten: Set erlaubter Linienarten ('strecke', 'gerade', 'halbgerade', 'kreis', 'bogen'); versteckte Objekte,
/// Maße und die Kennungen in `ausser` zählen nicht
export function linieBei(objekte, x, y, tol, arten, ausser = null) {
  let best = null;
  for (let i = objekte.length - 1; i >= 0; i--) {
    const o = objekte[i];
    if (o.versteckt || o.typ === 'mass' || (ausser && ausser.has(o.id))) continue;
    const linien = fangLinien(o) || [];
    for (let j = 0; j < linien.length; j++) {
      const l = linien[j];
      if (!arten.has(l.art)) continue;
      const d = naechsterPunkt(l, x, y).abstand;
      if (d <= tol && (!best || d < best.abstand - 1e-9)) best = { o, index: j, linie: l, abstand: d };
    }
  }
  return best;
}
