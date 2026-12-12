// radieren.js – Teilradierer: schneidet aus einem Freihandstrich heraus, was der Radierer überstreicht
// (reine Funktionen, ohne DOM). Der Radierer ist ein Kreis um jeden Punkt seines Weges; zwischen zwei Wegpunkten
// eine Kapsel (Strecke mit Radius). Schnittstellen werden exakt auf den Rand gelegt, der Druck wandert mit.

/// kürzestes Reststück in mm; kürzere fallen weg
export const MIN_LAENGE = 0.2;
// Abschnitte, die kürzer als diese Länge (mm) im Radierer liegen, zählen nicht (nur gestreift)
const STREIF = 1e-6;

/// Grenzen [x0, y0, x1, y1] des Radierweges einschließlich Radius
export function wegGrenzen(pfad, radius) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < pfad.length; i += 2) {
    const x = pfad[i], y = pfad[i + 1];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0 - radius, y0 - radius, x1 + radius, y1 + radius];
}

/// schneller Ausschluss: true, wenn sich die Grenzen g und der Radierweg überhaupt berühren können
export function beruehrtGrenzen(g, pfad, radius) {
  const w = wegGrenzen(pfad, radius);
  return g[0] <= w[2] && g[2] >= w[0] && g[1] <= w[3] && g[3] >= w[1];
}

/// Parameterbereich [t0, t1] der Geraden A + t·(dx, dy), der im Kreis (cx|cy, r) liegt; null, wenn keiner
function imKreis(ax, ay, dx, dy, cx, cy, r) {
  const fx = ax - cx, fy = ay - cy;
  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - r * r;
  if (a === 0) return c <= 0 ? [-Infinity, Infinity] : null;
  const b = 2 * (fx * dx + fy * dy);
  const disk = b * b - 4 * a * c;
  if (disk < 0) return null;
  const w = Math.sqrt(disk);
  return [(-b - w) / (2 * a), (-b + w) / (2 * a)];
}

/// schneidet [lo, hi] mit der Bedingung lo2 ≤ m·t + n ≤ hi2; liefert den neuen Bereich oder null
function streifen(lo, hi, m, n, lo2, hi2) {
  if (m === 0) return (n >= lo2 && n <= hi2) ? [lo, hi] : null;
  let a = (lo2 - n) / m, b = (hi2 - n) / m;
  if (a > b) { const h = a; a = b; b = h; }
  lo = Math.max(lo, a);
  hi = Math.min(hi, b);
  return lo <= hi ? [lo, hi] : null;
}

/// Parameterbereich der Geraden A + t·(dx, dy), der in der Kapsel um C→D mit Radius r liegt (konvex → ein Bereich)
function inKapsel(ax, ay, dx, dy, cx, cy, ex, ey, r) {
  let lo = Infinity, hi = -Infinity;
  const nimm = (b) => { if (b) { if (b[0] < lo) lo = b[0]; if (b[1] > hi) hi = b[1]; } };
  nimm(imKreis(ax, ay, dx, dy, cx, cy, r));
  const ux = ex - cx, uy = ey - cy;
  const l = Math.hypot(ux, uy);
  if (l > 0) {
    nimm(imKreis(ax, ay, dx, dy, ex, ey, r));
    // Rechteck: Längsanteil 0 … l, Querabstand −r … r
    const vx = ux / l, vy = uy / l;
    let b = streifen(-Infinity, Infinity, dx * vx + dy * vy, (ax - cx) * vx + (ay - cy) * vy, 0, l);
    if (b) b = streifen(b[0], b[1], dx * -vy + dy * vx, (ax - cx) * -vy + (ay - cy) * vx, -r, r);
    nimm(b);
  }
  return lo <= hi ? [lo, hi] : null;
}

/// Bereiche des Teilstücks A→B (t in 0 … 1), die der Radierweg überdeckt, sortiert und zusammengefasst
function geloeschteBereiche(ax, ay, bx, by, pfad, radius) {
  const dx = bx - ax, dy = by - ay;
  const laenge = Math.hypot(dx, dy);
  const roh = [];
  const n = pfad.length;
  const nimm = (b) => {
    if (!b) return;
    const t0 = Math.max(0, b[0]), t1 = Math.min(1, b[1]);
    if (t1 < t0) return;
    if (laenge > 0 && (t1 - t0) * laenge < STREIF) return;
    roh.push([t0, t1]);
  };
  if (n < 4) nimm(imKreis(ax, ay, dx, dy, pfad[0], pfad[1], radius));
  else {
    for (let j = 0; j + 3 < n; j += 2) {
      nimm(inKapsel(ax, ay, dx, dy, pfad[j], pfad[j + 1], pfad[j + 2], pfad[j + 3], radius));
    }
  }
  if (roh.length < 2) return roh;
  roh.sort((p, q) => p[0] - q[0]);
  const aus = [roh[0]];
  for (let i = 1; i < roh.length; i++) {
    const o = aus[aus.length - 1];
    if (roh[i][0] <= o[1]) { if (roh[i][1] > o[1]) o[1] = roh[i][1]; }
    else aus.push(roh[i]);
  }
  return aus;
}

function stueckLaenge(p) {
  let l = 0;
  for (let i = 0; i + 3 < p.length; i += 2) l += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
  return l;
}

/// Radiert den Weg `pfad` ([x, y, …], mindestens ein Punkt) mit Radius `radius` (mm) aus dem Strich
/// (`punkte` [x0, y0, …], `druck` je Punkt oder null). Liefert null, wenn der Strich unberührt bleibt, sonst die
/// Reststücke [{ punkte, druck }] (leeres Array = ganz wegradiert).
export function radiereStrich(punkte, druck, pfad, radius) {
  const n = punkte.length >> 1;
  if (!pfad || pfad.length < 2 || n === 0) return null;
  const mitDruck = !!(druck && druck.length === n);

  // einzelner Punkt
  if (n === 1) {
    const b = imKreis(punkte[0], punkte[1], 0, 0, pfad[0], pfad[1], radius);
    let drin = !!b;
    for (let j = 0; !drin && j + 3 < pfad.length; j += 2) {
      drin = !!inKapsel(punkte[0], punkte[1], 0, 0, pfad[j], pfad[j + 1], pfad[j + 2], pfad[j + 3], radius);
    }
    return drin ? [] : null;
  }

  const stuecke = [];
  let akt = null;            // offenes Reststück { punkte, druck }
  let beruehrt = false;
  const schliesse = () => { if (akt) stuecke.push(akt); akt = null; };
  const punkt = (i, t) => {
    const ax = punkte[2 * i], ay = punkte[2 * i + 1];
    const x = t === 0 ? ax : (t === 1 ? punkte[2 * i + 2] : ax + t * (punkte[2 * i + 2] - ax));
    const y = t === 0 ? ay : (t === 1 ? punkte[2 * i + 3] : ay + t * (punkte[2 * i + 3] - ay));
    akt.punkte.push(x, y);
    if (akt.druck) {
      const d0 = druck[i];
      akt.druck.push(t === 0 ? d0 : (t === 1 ? druck[i + 1] : d0 + t * (druck[i + 1] - d0)));
    }
  };

  for (let i = 0; i + 1 < n; i++) {
    const ax = punkte[2 * i], ay = punkte[2 * i + 1], bx = punkte[2 * i + 2], by = punkte[2 * i + 3];
    const weg = geloeschteBereiche(ax, ay, bx, by, pfad, radius);
    if (weg.length) beruehrt = true;
    // behaltene Bereiche = Ergänzung der gelöschten in 0 … 1
    let von = 0;
    const behalten = [];
    for (const [t0, t1] of weg) {
      if (t0 > von) behalten.push([von, t0]);
      von = Math.max(von, t1);
    }
    if (von < 1) behalten.push([von, 1]);
    for (const [a, b] of behalten) {
      if (a === 0 && akt) { /* setzt das offene Stück fort, Punkt A steht schon darin */ }
      else {
        schliesse();
        akt = { punkte: [], druck: mitDruck ? [] : null };
        punkt(i, a);
      }
      punkt(i, b);
      if (b < 1) schliesse();
    }
    if (!behalten.length || behalten[behalten.length - 1][1] < 1) schliesse();
  }
  schliesse();
  if (!beruehrt) return null;
  return stuecke.filter((s) => s.punkte.length >= 4 && stueckLaenge(s.punkte) >= MIN_LAENGE);
}
