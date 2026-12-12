// konstruktion.js – reine Hilfsrechnungen der Konstruktionswerkzeuge (ohne DOM). Welt in mm, y nach unten; Winkel im
// Bogenmaß, gegen den Uhrzeigersinn wie am Bildschirm gesehen: Richtung von M nach P = atan2(-(P.y − M.y), P.x − M.x).
//   winkelDifferenz(von, nach)            → kleinste vorzeichenbehaftete Drehung (−π, π]
//   schwenkWeiter(schwenk, alt, neu)      → aufsummierter Drehwinkel, wenn die Richtung von alt nach neu wandert
//   bogenAusSchwenk(m, p, schwenk)        → { typ: 'bogen', mitte, r, start, ende } oder { typ: 'kreis', mitte, r }
//   bogenAusDreiAngaben(m, a, b, gegenUhr) → Bogen um m vom Strahl durch a zum Strahl durch b
//   rechteckAusEcken(a, b, quadrat)       → { x, y, b, h }       (Umschalt: Quadrat in Zugrichtung)
//   ellipseAusEcken(a, b, kreis)          → { mitte, rx, ry }    (Umschalt: Kreis in Zugrichtung)
//   quadratischeEcke(a, b)                → b so verschoben, dass a–b die Diagonale eines Quadrats ist
//   geradenSchnittpunkt(l1, l2)           → [x, y] der unbegrenzten Geraden oder null (parallel)
//   winkelAusLinien(l1, p1, l2, p2)       → { scheitel, a, b } für zwei angetippte Linien oder null
//   streckenWinkel(a, b)                  → Winkel zur Waagrechten in Grad (−90 … 90], wie man ihn ablesen würde
//   gleicherPunkt(p, q, tol)              → liegen p und q höchstens tol auseinander?
//   fehlendePunkte(objekte, liste, tol)   → Punkte der liste ohne Objekt „punkt“ an derselben Stelle (ohne Doppelte)
//   freierName(objekte, basis)            → basis, basis1, basis2 … (erster freier Punktname)
import { TAU, normiereWinkel } from './geometrie.js';
import { schnitt, istGeradenArt } from './schnitt.js';

const richtung = (m, p) => Math.atan2(-(p[1] - m[1]), p[0] - m[0]);

/// kleinste Drehung von der Richtung `von` zur Richtung `nach` (Bogenmaß, −π < d ≤ π)
export function winkelDifferenz(von, nach) {
  let d = (nach - von) % TAU;
  if (d <= -Math.PI) d += TAU;
  if (d > Math.PI) d -= TAU;
  return d;
}

/// summiert die Drehung auf, wenn die Richtung von `alt` nach `neu` wandert (kleine Schritte, beliebig viele Runden)
export function schwenkWeiter(schwenk, alt, neu) {
  return schwenk + winkelDifferenz(alt, neu);
}

/// Bogen um m, beginnend beim Strahl durch p, um `schwenk` gedreht (positiv = gegen den Uhrzeigersinn).
/// Ab einer vollen Umdrehung entsteht ein Kreis. Der Bogen läuft im Modell immer gegen den Uhrzeigersinn:
/// bei negativem Schwenk wird der Endpunkt zum Anfang.
export function bogenAusSchwenk(m, p, schwenk) {
  const r = Math.hypot(p[0] - m[0], p[1] - m[1]);
  if (Math.abs(schwenk) >= TAU - 1e-9) return { typ: 'kreis', mitte: [m[0], m[1]], r };
  const w = richtung(m, p);
  const start = normiereWinkel(schwenk >= 0 ? w : w + schwenk);
  return { typ: 'bogen', mitte: [m[0], m[1]], r, start, ende: start + Math.abs(schwenk) };
}

/// Bogen um m vom Strahl durch a zum Strahl durch b (Radius = |m a|); gegenUhr = false: im Uhrzeigersinn
export function bogenAusDreiAngaben(m, a, b, gegenUhr = true) {
  const wa = richtung(m, a), wb = richtung(m, b);
  let spanne = normiereWinkel(gegenUhr ? wb - wa : wa - wb);
  if (spanne === 0) spanne = TAU;
  return bogenAusSchwenk(m, a, gegenUhr ? spanne : -spanne);
}

/// verschiebt b so, dass a–b die Diagonale eines Quadrats ist (Seite = längere Kante, Richtung bleibt)
export function quadratischeEcke(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const s = Math.max(Math.abs(dx), Math.abs(dy));
  return [a[0] + (dx < 0 ? -s : s), a[1] + (dy < 0 ? -s : s)];
}

/// Rechteck mit den gegenüberliegenden Ecken a und b (achsparallel); quadrat: gleich lange Seiten
export function rechteckAusEcken(a, b, quadrat = false) {
  const q = quadrat ? quadratischeEcke(a, b) : b;
  return {
    x: Math.min(a[0], q[0]), y: Math.min(a[1], q[1]),
    b: Math.abs(q[0] - a[0]), h: Math.abs(q[1] - a[1]),
  };
}

/// Ellipse im Rechteck mit den Ecken a und b; kreis: gleiche Halbachsen
export function ellipseAusEcken(a, b, kreis = false) {
  const q = kreis ? quadratischeEcke(a, b) : b;
  return {
    mitte: [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2],
    rx: Math.abs(q[0] - a[0]) / 2, ry: Math.abs(q[1] - a[1]) / 2,
  };
}

/// Schnittpunkt der unbegrenzten Geraden durch zwei gerade Linien ({ a, b }); null bei parallelen Linien
export function geradenSchnittpunkt(l1, l2) {
  const s = schnitt({ art: 'gerade', a: l1.a, b: l1.b }, { art: 'gerade', a: l2.a, b: l2.b });
  return s.length ? s[0] : null;
}

/// Punkt auf der Linie l in Richtung p, vom Scheitel s aus gesehen; liegt p (fast) im Scheitel, das fernere Ende
function schenkelPunkt(s, l, p, tol) {
  if (Math.hypot(p[0] - s[0], p[1] - s[1]) > tol) return [p[0], p[1]];
  const da = Math.hypot(l.a[0] - s[0], l.a[1] - s[1]), db = Math.hypot(l.b[0] - s[0], l.b[1] - s[1]);
  return da >= db ? [l.a[0], l.a[1]] : [l.b[0], l.b[1]];
}

/// Winkel zwischen zwei angetippten geraden Linien: Scheitel = ihr Schnittpunkt, Schenkel in Richtung der Tippstellen
/// p1 (auf l1) und p2 (auf l2). null, wenn eine Linie nicht gerade ist oder beide parallel laufen.
export function winkelAusLinien(l1, p1, l2, p2, tol = 0.5) {
  if (!l1 || !l2 || (l1.art && !istGeradenArt(l1)) || (l2.art && !istGeradenArt(l2))) return null;
  const s = geradenSchnittpunkt(l1, l2);
  if (!s) return null;
  return { scheitel: s, a: schenkelPunkt(s, l1, p1, tol), b: schenkelPunkt(s, l2, p2, tol) };
}

/// Winkel der Strecke a→b zur Waagrechten in Grad, so wie man ihn am Geodreieck abliest: −90 < w ≤ 90
/// (steigend positiv, wie am Bildschirm gesehen; die Zugrichtung spielt keine Rolle)
export function streckenWinkel(a, b) {
  if (a[0] === b[0] && a[1] === b[1]) return 0;
  let w = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / Math.PI;
  if (w > 90) w -= 180;
  if (w <= -90) w += 180;
  return w;
}

export function gleicherPunkt(p, q, tol = 1e-6) {
  return Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
}

/// Punkte der liste ([x, y]), an deren Stelle noch kein sichtbares Objekt „punkt“ liegt; doppelte nur einmal
export function fehlendePunkte(objekte, liste, tol = 0.01) {
  const da = [];
  for (const o of objekte || []) if (o.typ === 'punkt' && !o.versteckt) da.push([o.x, o.y]);
  const erg = [];
  for (const p of liste) {
    if (da.some((q) => gleicherPunkt(p, q, tol)) || erg.some((q) => gleicherPunkt(p, q, tol))) continue;
    erg.push([p[0], p[1]]);
  }
  return erg;
}

/// erster freier Punktname zur Basis: „M“, sonst „M1“, „M2“ …
export function freierName(objekte, basis) {
  const belegt = new Set();
  for (const o of objekte || []) if (o.typ === 'punkt' && o.name) belegt.add(o.name);
  if (!belegt.has(basis)) return basis;
  for (let i = 1; ; i++) if (!belegt.has(basis + i)) return basis + i;
}
