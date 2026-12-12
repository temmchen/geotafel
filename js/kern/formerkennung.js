// formerkennung.js – erkennt in einem Freihandstrich eine saubere Form (ohne DOM, testbar mit JavaScriptCore).
//   erkenneForm(punkte) → null oder Felder eines Objekts:
//     { typ: 'strecke', von, bis }
//     { typ: 'pfeil', von, bis }                         (Schaft mit angesetzter Spitze in einem Zug)
//     { typ: 'kreis', mitte, r }
//     { typ: 'ellipse', mitte, rx, ry, drehung }
//     { typ: 'rechteck', x, y, b, h, drehung? }
//     { typ: 'polygon', punkte, geschlossen: true }      (Dreieck, schiefes Viereck)
//   punkte: flache Liste [x0, y0, x1, y1, …] in mm. Was zu keiner Form gut passt, bleibt Freihand (null).
// Verfahren: gleichmäßig neu abtasten; offen → Gerade oder Pfeil; geschlossen → Ecken (Douglas-Peucker) gegen
// Ellipse (Hauptachsen) abwägen, die kleinere mittlere Abweichung gewinnt.

const MIN_LAENGE = 8;        // mm: kürzere Striche sind Schrift oder Punkte
const RAST = 8 * Math.PI / 180;

const hyp = Math.hypot;

function paare(flach) {
  const p = [];
  for (let i = 0; i + 1 < flach.length; i += 2) if (Number.isFinite(flach[i]) && Number.isFinite(flach[i + 1])) p.push([flach[i], flach[i + 1]]);
  return p;
}

function laenge(p) {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return l;
}

/// n Punkte in gleichem Abstand entlang des Zugs
function abtasten(p, n) {
  const L = laenge(p);
  if (L <= 0) return p.slice(0, 1);
  const aus = [p[0].slice()];
  const schritt = L / (n - 1);
  let rest = schritt;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    const b = p[i];
    let d = hyp(b[0] - a[0], b[1] - a[1]);
    while (d >= rest && d > 0) {
      const t = rest / d;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      aus.push(a);
      d -= rest;
      rest = schritt;
    }
    rest -= d;
  }
  while (aus.length < n) aus.push(p[p.length - 1].slice());
  return aus;
}

function abstandStrecke(q, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
  return hyp(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
}

/// Douglas-Peucker auf einem offenen Zug: Indizes der Stützpunkte
function stuetzen(p, von, bis, tol, aus) {
  let max = 0, k = -1;
  for (let i = von + 1; i < bis; i++) {
    const d = abstandStrecke(p[i], p[von], p[bis]);
    if (d > max) { max = d; k = i; }
  }
  if (k >= 0 && max > tol) {
    stuetzen(p, von, k, tol, aus);
    aus.push(k);
    stuetzen(p, k, bis, tol, aus);
  }
}

function grenzen(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

const rund = (v) => Math.round(v * 100) / 100;

// ---------- offene Striche ----------

function gerade(p, L) {
  const a = p[0], b = p[p.length - 1];
  const sehne = hyp(b[0] - a[0], b[1] - a[1]);
  if (sehne < MIN_LAENGE || L > sehne * 1.12) return null;
  let max = 0;
  for (const q of p) max = Math.max(max, abstandStrecke(q, a, b));
  if (max > Math.max(1.2, sehne * 0.05)) return null;
  return { typ: 'strecke', von: [rund(a[0]), rund(a[1])], bis: [rund(b[0]), rund(b[1])] };
}

/// Schaft, dann die Spitze in einem Zug: vom Ende zurück zu einem Flügel, wieder zur Spitze, zum anderen Flügel
function pfeil(p) {
  const a = p[0];
  let k = 0, weit = 0;
  for (let i = 0; i < p.length; i++) {
    const d = hyp(p[i][0] - a[0], p[i][1] - a[1]);
    if (d > weit) { weit = d; k = i; }
  }
  // die Spitze wird zweimal besucht: der erste Besuch zählt
  for (let i = 0; i < k; i++) if (hyp(p[i][0] - a[0], p[i][1] - a[1]) >= weit - Math.max(1, weit * 0.03)) { k = i; break; }
  if (weit < MIN_LAENGE * 1.5 || k < p.length * 0.35 || k > p.length - 4) return null;
  const tip = p[k];
  let max = 0;
  for (let i = 0; i <= k; i++) max = Math.max(max, abstandStrecke(p[i], a, tip));
  if (max > Math.max(1.2, weit * 0.06)) return null;
  // der Rest bleibt in der Nähe der Spitze und weicht nach beiden Seiten vom Schaft ab
  const rest = p.slice(k);
  const restL = laenge(rest);
  if (restL < weit * 0.15 || restL > weit * 1.3) return null;
  const ux = (tip[0] - a[0]) / weit, uy = (tip[1] - a[1]) / weit;
  let links = 0, rechts = 0;
  for (const q of rest) {
    if (hyp(q[0] - tip[0], q[1] - tip[1]) > weit * 0.5) return null;
    const quer = (q[0] - tip[0]) * -uy + (q[1] - tip[1]) * ux;
    links = Math.max(links, quer);
    rechts = Math.max(rechts, -quer);
  }
  const klein = Math.max(1, weit * 0.04);
  if (links < klein || rechts < klein) return null;
  return { typ: 'pfeil', von: [rund(a[0]), rund(a[1])], bis: [rund(tip[0]), rund(tip[1])] };
}

// ---------- geschlossene Striche ----------

function ellipse(p) {
  const n = p.length;
  let mx = 0, my = 0;
  for (const [x, y] of p) { mx += x; my += y; }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of p) { sxx += (x - mx) * (x - mx); syy += (y - my) * (y - my); sxy += (x - mx) * (y - my); }
  let w = 0.5 * Math.atan2(2 * sxy, sxx - syy);          // Richtung der großen Achse
  const c = Math.cos(w), s = Math.sin(w);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of p) {
    const u = (x - mx) * c + (y - my) * s, v = -(x - mx) * s + (y - my) * c;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  const rx = (u1 - u0) / 2, ry = (v1 - v0) / 2;
  if (rx < 2 || ry < 2) return null;
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const zx = mx + cu * c - cv * s, zy = my + cu * s + cv * c;
  let fehler = 0;
  for (const [x, y] of p) {
    const u = ((x - zx) * c + (y - zy) * s) / rx, v = (-(x - zx) * s + (y - zy) * c) / ry;
    fehler += Math.abs(hyp(u, v) - 1) * Math.min(rx, ry);
  }
  fehler /= n;
  if (rx / ry < 1.18) return { fehler, form: { typ: 'kreis', mitte: [rund(zx), rund(zy)], r: rund((rx + ry) / 2) } };
  // fast waagerecht oder senkrecht: gerade stellen
  const viertel = Math.PI / 2;
  const nah = Math.round(w / viertel) * viertel;
  if (Math.abs(w - nah) < RAST) w = nah;
  let drehung = w, a = rx, b = ry;
  if (Math.abs(Math.abs(drehung) - viertel) < 1e-9) { drehung = 0; a = ry; b = rx; }
  return { fehler, form: { typ: 'ellipse', mitte: [rund(zx), rund(zy)], rx: rund(a), ry: rund(b), drehung: Math.abs(drehung) < 1e-9 ? 0 : drehung } };
}

function vieleck(p, diag) {
  // am Punkt beginnen, der am weitesten vom Schwerpunkt liegt (sicher eine Ecke), dann den geschlossenen Zug vereinfachen
  const n = p.length;
  let mx = 0, my = 0;
  for (const [x, y] of p) { mx += x; my += y; }
  mx /= n; my /= n;
  let start = 0, weit = 0;
  for (let i = 0; i < n; i++) { const d = hyp(p[i][0] - mx, p[i][1] - my); if (d > weit) { weit = d; start = i; } }
  const ring = p.slice(start).concat(p.slice(0, start));
  ring.push(ring[0].slice());
  const idx = [0];
  stuetzen(ring, 0, ring.length - 1, diag * 0.07, idx);
  idx.sort((a, b) => a - b);
  let ecken = idx.map((i) => ring[i]);
  // sehr stumpfe Ecken (fast gestreckt) und dicht beieinander liegende zusammenlegen
  let geaendert = true;
  while (geaendert && ecken.length > 3) {
    geaendert = false;
    for (let i = 0; i < ecken.length; i++) {
      const a = ecken[(i + ecken.length - 1) % ecken.length], b = ecken[i], c = ecken[(i + 1) % ecken.length];
      const w = Math.abs(winkel(a, b, c));
      if (w > 155 * Math.PI / 180 || hyp(b[0] - a[0], b[1] - a[1]) < diag * 0.12) { ecken.splice(i, 1); geaendert = true; break; }
    }
  }
  if (ecken.length !== 3 && ecken.length !== 4) return null;
  let fehler = 0;
  for (const q of p) {
    let d = Infinity;
    for (let i = 0; i < ecken.length; i++) d = Math.min(d, abstandStrecke(q, ecken[i], ecken[(i + 1) % ecken.length]));
    fehler += d;
  }
  fehler /= n;
  return { fehler, ecken };
}

function winkel(a, b, c) {
  const w = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(a[1] - b[1], a[0] - b[0]);
  return Math.atan2(Math.sin(w), Math.cos(w));
}

function alsVieleck(ecken) {
  if (ecken.length === 4) {
    // Rechteck, wenn alle Ecken nahe 90° sind
    let recht = true;
    for (let i = 0; i < 4; i++) {
      const w = Math.abs(winkel(ecken[(i + 3) % 4], ecken[i], ecken[(i + 1) % 4]));
      if (Math.abs(w - Math.PI / 2) > 16 * Math.PI / 180) recht = false;
    }
    if (recht) {
      const mx = (ecken[0][0] + ecken[1][0] + ecken[2][0] + ecken[3][0]) / 4, my = (ecken[0][1] + ecken[1][1] + ecken[2][1] + ecken[3][1]) / 4;
      const s1 = (hyp(ecken[1][0] - ecken[0][0], ecken[1][1] - ecken[0][1]) + hyp(ecken[3][0] - ecken[2][0], ecken[3][1] - ecken[2][1])) / 2;
      const s2 = (hyp(ecken[2][0] - ecken[1][0], ecken[2][1] - ecken[1][1]) + hyp(ecken[0][0] - ecken[3][0], ecken[0][1] - ecken[3][1])) / 2;
      // Richtung der ersten Seite (gemittelt mit der gegenüberliegenden)
      let w = Math.atan2((ecken[1][1] - ecken[0][1]) + (ecken[2][1] - ecken[3][1]), (ecken[1][0] - ecken[0][0]) + (ecken[2][0] - ecken[3][0]));
      let b = s1, h = s2;
      // auf den Bereich (−45°, 45°] bringen: die „Breite“ liegt dann eher waagerecht
      while (w > Math.PI / 4) { w -= Math.PI / 2; [b, h] = [h, b]; }
      while (w <= -Math.PI / 4) { w += Math.PI / 2; [b, h] = [h, b]; }
      if (Math.abs(w) < RAST) w = 0;
      const o = { typ: 'rechteck', x: rund(mx - b / 2), y: rund(my - h / 2), b: rund(b), h: rund(h) };
      if (w !== 0) o.drehung = w;
      return o;
    }
  }
  const flach = [];
  for (const e of ecken) flach.push(rund(e[0]), rund(e[1]));
  return { typ: 'polygon', punkte: flach, geschlossen: true };
}

export function erkenneForm(flach) {
  const roh = paare(flach || []);
  if (roh.length < 2) return null;
  const L = laenge(roh);
  if (L < MIN_LAENGE) return null;
  const p = abtasten(roh, 72);
  const [x0, y0, x1, y1] = grenzen(p);
  const diag = hyp(x1 - x0, y1 - y0);
  const luecke = hyp(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]);
  const geschlossen = luecke < Math.max(2.5, L * 0.12) && diag > MIN_LAENGE * 0.8;
  if (!geschlossen) return gerade(p, L) || pfeil(p);
  const el = ellipse(p);
  const ve = vieleck(p, diag);
  const grenze = diag * 0.045;
  const elOk = el && el.fehler <= grenze;
  const veOk = ve && ve.fehler <= grenze;
  if (veOk && (!elOk || ve.fehler <= el.fehler)) return alsVieleck(ve.ecken);
  if (elOk) return el.form;
  return null;
}
