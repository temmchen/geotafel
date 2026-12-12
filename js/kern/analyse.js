// analyse.js – Kurvenuntersuchung ohne DOM: Nullstellen (Brent), Extrema, Wendepunkte, Schnittpunkte zweier Kurven,
// bestimmtes Integral (Gauß-Kronrod 7/15). Übernommen aus temmchen/fx991 (js/werkzeuge/numerics.js, MIT,
// © Tom Bleyer), dort aus RPN42; angepasst: deutsche Namen, nur die Kurvenanalyse (ohne Gleichungslöser, Polynome,
// Gammafunktion). Die Algorithmen sind unverändert, damit die Ergebnisse denen der RPN42-Werkzeuge gleichen.
//
//   brent(f, a, b, fa?, fb?)                    Nullstelle bei Vorzeichenwechsel in [a, b] oder null
//   integral(f, a, b, tol?)                     → { wert, fehler }
//   nullstellen(h, dh, a, b, n, ySkala)         Nullstellen von h in [a, b] (n Stützstellen; dh darf null sein)
//   untersuche({ name?, f, d1?, d2?, exakt? }, xMin, xMax, yMin, yMax, n = 400, wendepunkte = false)
//                                               → [{ art, x, y, index }] mit art 'nullstelle' | 'yAchse' | 'maximum'
//                                                 | 'minimum' | 'wendepunkt' | 'sattelpunkt'
//   schnittpunkte(a, b, xMin, xMax, yMin, yMax, n = 400)  a, b = { f, d1? } → [[x, y]]

const fin = Number.isFinite;
function smin(x, y) { return y < x ? y : x; }
function smax(x, y) { return y >= x ? y : x; }
const nachWert = (a, b) => (a < b ? -1 : (b < a ? 1 : 0));

// MARK: Nullstellen einer Klammer

/// einfache Bisektion; bricht bei nicht endlichen Werten ab
function bisektion(f, a0, b0, fa0) {
  let a = a0, b = b0, fa = fa0;
  for (let i = 0; i < 200; i++) {
    const m = 0.5 * (a + b);
    if (m === a || m === b) return m;
    const fm = f(m);
    if (!fin(fm)) return null;
    if (fm === 0) return m;
    if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m;
  }
  return 0.5 * (a + b);
}

/// Brent (zeroin): Nullstelle in [a, b] bei Vorzeichenwechsel; null ohne Wechsel oder bei nicht endlichen Randwerten
export function brent(f, a0, b0, fa0 = null, fb0 = null, maxSchritte = 200) {
  let a = a0, b = b0;
  let fa = fa0 ?? f(a), fb = fb0 ?? f(b);
  if (!fin(fa) || !fin(fb)) return null;
  if (fa === 0) return a;
  if (fb === 0) return b;
  if ((fa < 0) === (fb < 0)) return null;
  let c = a, fc = fa;
  let d = b - a, e = d;
  for (let it = 0; it < maxSchritte; it++) {
    if ((fb < 0) === (fc < 0)) { c = a; fc = fa; d = b - a; e = d; }
    if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol1 = 2 * Number.EPSILON * Math.abs(b) + 1e-300;
    const xm = 0.5 * (c - b);
    if (Math.abs(xm) <= tol1 || fb === 0) return b;
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p, q;
      if (a === c) { p = 2 * xm * s; q = 1 - s; } else {
        const qq = fa / fc, r = fb / fc;
        p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1));
        q = (qq - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q; else p = -p;
      if (2 * p < smin(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) { e = d; d = p / q; } else { d = xm; e = d; }
    } else { d = xm; e = d; }
    a = b;
    fa = fb;
    b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1);
    fb = f(b);
    if (!fin(fb)) return bisektion(f, a, c, fa);   // Unstetigkeit in der Klammer
  }
  return b;
}

/// Grenze zwischen Definitionsbereich (endlicher Wert) und Lücke (NaN)
function definitionsRand(f, xf0, xn0) {
  let xf = xf0, xn = xn0;
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (xf + xn);
    if (m === xf || m === xn) break;
    if (fin(f(m))) xf = m; else xn = m;
  }
  return xf;
}

// MARK: Integral (adaptiv, Gauß-Kronrod 7/15)

const XGK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.586087235467691130294144845693013, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0.0];
const WGK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.169004726639267902826583426598550, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327];

function qk15(f, a, b) {
  const c = 0.5 * (a + b), h = 0.5 * (b - a);
  const fc = f(c);
  let resg = fc * WG[3], resk = fc * WGK[7];
  for (let j = 0; j < 3; j++) {
    const k = 2 * j + 1, dx = h * XGK[k];
    const s = f(c - dx) + f(c + dx);
    resg += WG[j] * s;
    resk += WGK[k] * s;
  }
  for (let j = 0; j < 4; j++) {
    const k = 2 * j, dx = h * XGK[k];
    resk += WGK[k] * (f(c - dx) + f(c + dx));
  }
  return [resk * h, Math.abs((resk - resg) * h)];
}

/// ∫ f von a bis b → { wert, fehler }
export function integral(f, a, b, tol = 1e-11) {
  if (a === b) return { wert: 0, fehler: 0 };
  if (a > b) { const r = integral(f, b, a, tol); return { wert: -r.wert, fehler: r.fehler }; }
  const ganz = qk15(f, a, b);
  if (!fin(ganz[0])) return { wert: NaN, fehler: Infinity };
  const absTol = smax(tol * Math.abs(ganz[0]), 1e-14);
  let aufrufe = 0, gesamtFehler = 0;
  const rek = (lo, hi, sch, tiefe, tl) => {
    aufrufe++;
    if (sch[1] <= tl || tiefe >= 48 || aufrufe > 40000) { gesamtFehler += sch[1]; return sch[0]; }
    const m = 0.5 * (lo + hi);
    const l = qk15(f, lo, m), r = qk15(f, m, hi);
    if (!fin(l[0] + r[0])) { gesamtFehler = Infinity; return NaN; }
    return rek(lo, m, l, tiefe + 1, tl / 2) + rek(m, hi, r, tiefe + 1, tl / 2);
  };
  const v = rek(a, b, ganz, 0, absTol);
  return { wert: v, fehler: gesamtFehler };
}

// MARK: Kurvenanalyse

/// Stellen mit Vorzeichenwechsel von g und die Richtung (true = von − nach +) → [[x, steigend]]
export function vorzeichenwechsel(g, xs) {
  const gs = xs.map((x) => g(x));
  let maxAbs = 0;
  for (const v of gs) if (fin(v)) maxAbs = smax(maxAbs, Math.abs(v));
  if (maxAbs === 0) return [];
  const boden = 1e-9 * maxAbs;
  const aus = [];
  let letzter = null;
  for (let i = 0; i < xs.length; i++) {
    const v = gs[i];
    if (!fin(v)) { letzter = null; continue; }
    if (Math.abs(v) <= boden) continue;
    if (letzter !== null && (gs[letzter] < 0) !== (v < 0)) {
      const r = brent(g, xs[letzter], xs[i], gs[letzter], v);
      if (r !== null) aus.push([r, gs[letzter] < 0]);
    }
    letzter = i;
  }
  return aus;
}

/// Minimum von f in [a, b] (Goldener Schnitt)
function goldenMin(f, a0, b0) {
  const gr = (Math.sqrt(5) - 1) / 2;
  let a = a0, b = b0;
  let c = b - gr * (b - a), d = a + gr * (b - a);
  let fc = f(c), fd = f(d);
  for (let it = 0; it < 100; it++) {
    if (Math.abs(b - a) <= 1e-15 * smax(1, Math.abs(a))) break;
    if (fc < fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = f(d); }
  }
  return 0.5 * (a + b);
}

/// Nullstellen von h in [a, b] (Vorzeichenwechsel, Berührpunkte, Ränder des Definitionsbereichs)
export function nullstellen(h, dh, a, b, n, ySkala) {
  if (!(a < b && n > 4)) return [];
  const dx = (b - a) / n;
  const xs = new Array(n + 1), ys = new Array(n + 1);
  let maxAbs = 0;
  for (let i = 0; i <= n; i++) {
    const x = a + i * dx;
    xs[i] = x;
    const y = h(x);
    ys[i] = y;
    if (fin(y)) maxAbs = smax(maxAbs, Math.abs(y));
  }
  const skala = smax(ySkala, 1e-300);
  if (maxAbs <= 1e-12 * skala) return [];          // identisch null: keine einzelnen Punkte
  const boden = 1e-11 * maxAbs;
  const wurzeln = [];
  for (let i = 0; i <= n; i++) {                   // exakte Nullen außerhalb von Nullplateaus
    if (ys[i] !== 0) continue;
    const l = i > 0 ? ys[i - 1] : 1, r = i < n ? ys[i + 1] : 1;
    if (l === 0 || r === 0) continue;
    wurzeln.push(xs[i]);
  }
  let letzter = null;
  for (let i = 0; i <= n; i++) {                   // Vorzeichenwechsel
    const v = ys[i];
    if (!fin(v)) { letzter = null; continue; }
    if (Math.abs(v) <= boden) continue;
    if (letzter !== null && (ys[letzter] < 0) !== (v < 0)) {
      const r = brent(h, xs[letzter], xs[i], ys[letzter], v);
      if (r !== null) {
        const fr = h(r);
        const ref = smax(Math.abs(ys[letzter]), Math.abs(v));
        if (fin(fr) && Math.abs(fr) <= 1e-6 * ref + 1e-12 * skala) wurzeln.push(r);
      }
    }
    letzter = i;
  }
  for (let i = 0; i < n; i++) {                    // Ränder des Definitionsbereichs (z. B. √x bei 0)
    const f0 = fin(ys[i]), f1 = fin(ys[i + 1]);
    if (f0 === f1) continue;
    const rand = f0 ? definitionsRand(h, xs[i], xs[i + 1]) : definitionsRand(h, xs[i + 1], xs[i]);
    const fe = h(rand);
    if (fin(fe) && Math.abs(fe) <= 1e-6 * skala) wurzeln.push(rand);
  }
  if (dh) {                                        // Berührpunkte (doppelte Nullstellen)
    for (const [x] of vorzeichenwechsel(dh, xs)) {
      const v = h(x);
      if (fin(v) && Math.abs(v) <= 1e-9 * skala) wurzeln.push(x);
    }
  } else {
    for (let i = 1; i < n; i++) {
      const y0 = ys[i - 1], y1 = ys[i], y2 = ys[i + 1];
      if (!(fin(y0) && fin(y1) && fin(y2))) continue;
      if (!(Math.abs(y1) < Math.abs(y0) && Math.abs(y1) <= Math.abs(y2) && (y0 < 0) === (y1 < 0) && (y1 < 0) === (y2 < 0))) continue;
      const xm = goldenMin((t) => Math.abs(h(t)), xs[i - 1], xs[i + 1]);
      if (Math.abs(h(xm)) <= 1e-9 * skala) wurzeln.push(xm);
    }
  }
  wurzeln.sort(nachWert);
  const aus = [];
  for (const r of wurzeln) {
    if (aus.length && Math.abs(r - aus[aus.length - 1]) <= 1e-7 * (b - a) + 1e-13) continue;
    aus.push(r);
  }
  return aus;
}

/// stetig an der Stelle x (keine Polstelle, kein Sprung)?
function stetig(f, x, y, spanne, ySkala) {
  const delta = 1e-6 * spanne;
  const yl = f(x - delta), yr = f(x + delta);
  if (!(fin(yl) && fin(yr))) return false;
  const tol = smax(1e-3 * ySkala, 1e-6 * Math.abs(y));
  return Math.abs(yl - y) < tol && Math.abs(yr - y) < tol;
}

/// Rundungsreste (z. B. 1e-16) auf 0 setzen
const rastet = (v, skala) => (Math.abs(v) < 1e-10 * smax(skala, 1e-300) ? 0 : v);

/// alle Merkmale einer Funktion im Bereich → [{ art, x, y, index }] (index 1, 2 … bei mehreren gleicher Art, sonst 0)
export function untersuche(inp, xMin, xMax, yMin, yMax, n = 400, mitWendepunkten = false) {
  const spanne = xMax - xMin;
  const ySkala = smax(yMax - yMin, 1e-300);
  const f = inp.f;
  const aus = [];
  const dazu = (art, liste) => liste.forEach((p, i) => aus.push({ art, x: p[0], y: p[1], index: liste.length > 1 ? i + 1 : 0 }));

  dazu('nullstelle', nullstellen(f, inp.d1 || null, xMin, xMax, n, ySkala).map((x) => [x, 0]));
  if (xMin <= 0 && xMax >= 0) {
    const y0 = f(0);
    if (fin(y0)) aus.push({ art: 'yAchse', x: 0, y: Math.abs(y0) < 1e-15 * ySkala ? 0 : y0, index: 0 });
  }
  const d1 = inp.d1;
  if (d1) {
    const xs = [];
    for (let i = 0; i <= n; i++) xs.push(xMin + i * spanne / n);
    const maxima = [], minima = [];
    for (const [x, steigend] of vorzeichenwechsel(d1, xs)) {
      const y = f(x);
      if (!(fin(y) && stetig(f, x, y, spanne, ySkala))) continue;
      (steigend ? minima : maxima).push([x, y]);
    }
    dazu('maximum', maxima);
    dazu('minimum', minima);
    const d2 = inp.d2;
    if (mitWendepunkten && inp.exakt && d2) {
      const ws = [], sps = [];
      const steigungsSkala = smax(ySkala / spanne, 1e-300);
      for (const [x] of vorzeichenwechsel(d2, xs)) {
        const y = f(x);
        if (!(fin(y) && stetig(f, x, y, spanne, ySkala))) continue;
        const s = d1(x);
        if (fin(s) && Math.abs(s) <= 1e-7 * smax(1, steigungsSkala)) sps.push([x, y]); else ws.push([x, y]);
      }
      dazu('wendepunkt', ws);
      dazu('sattelpunkt', sps);
    }
  }
  return aus.map((m) => ({ ...m, x: rastet(m.x, spanne), y: rastet(m.y, ySkala) }));
}

/// Schnittpunkte zweier Kurven a = { f, d1? }, b = { f, d1? } im Bereich → [[x, y]]
export function schnittpunkte(a, b, xMin, xMax, yMin, yMax, n = 400) {
  const fa = a.f, fb = b.f;
  const h = (x) => fa(x) - fb(x);
  const dh = (a.d1 && b.d1) ? (x) => a.d1(x) - b.d1(x) : null;
  const spanne = xMax - xMin;
  const ySkala = smax(yMax - yMin, 1e-300);
  const aus = [];
  for (const x of nullstellen(h, dh, xMin, xMax, n, ySkala)) {
    const y = fa(x);
    if (!(fin(y) && stetig(fa, x, y, spanne, ySkala) && stetig(fb, x, fb(x), spanne, ySkala))) continue;
    aus.push([rastet(x, spanne), rastet(y, ySkala)]);
  }
  return aus;
}
