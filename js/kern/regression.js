// regression.js – Ausgleichskurven durch Messpunkte (rein, ohne DOM, mit JavaScriptCore testbar).
// Kleinste Quadrate: Polynome 1. bis 3. Grades direkt, Exponential-, Potenz- und Logarithmusfunktion über die übliche
// Linearisierung (ln y bzw. ln x). Ergebnis: Term für den Funktionsplotter (Punkt als Dezimalzeichen), die Funktion
// selbst und das Bestimmtheitsmaß R² (in den Originalwerten gerechnet).
//   ARTEN, liesPunkte(text) → [[x, y]], regression(punkte, art) → { art, koeff, term, f, r2 } | { fehler }
//   besteRegression(punkte) → dasselbe für die am besten passende Art (zusätzlich r2k = korrigiertes R²)

export const ARTEN = ['linear', 'quadratisch', 'kubisch', 'exponentiell', 'potenz', 'logarithmisch'];
export const MAX_PUNKTE = 500;

const fin = Number.isFinite;

/// Messpunkte aus Text: je Zeile „x y“ (Trenner Leerzeichen, Tab oder Strichpunkt; Dezimalkomma oder -punkt);
/// unlesbare Zeilen werden übersprungen
export function liesPunkte(text) {
  const aus = [];
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const z = zeile.trim().replace(/−/g, '-');
    if (!z) continue;
    // Strichpunkt, Tab oder Leerraum trennen; ein Komma zwischen zwei Ziffern ist das Dezimalzeichen
    const teile = z.split(/[;\t ]+/).filter(Boolean).map((t) => Number(t.replace(',', '.')));
    if (teile.length >= 2 && fin(teile[0]) && fin(teile[1])) aus.push([teile[0], teile[1]]);
    if (aus.length >= MAX_PUNKTE) break;
  }
  return aus;
}

/// Zahl für den Term: 6 gültige Stellen, ohne Exponentenschreibweise, wo es geht
export function termZahl(v) {
  if (!fin(v)) return '0';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-4 && a < 1e7) return String(Number(v.toPrecision(6)));
  const e = Math.floor(Math.log10(a));
  return `${Number((v / 10 ** e).toPrecision(6))}*10^(${e})`;
}

/// löst das lineare Gleichungssystem A·x = b (Gauß mit Spaltenpivot); null, wenn es nicht eindeutig lösbar ist
function loese(A, b) {
  const n = b.length;
  const M = A.map((z, i) => [...z, b[i]]);
  for (let s = 0; s < n; s++) {
    let p = s;
    for (let i = s + 1; i < n; i++) if (Math.abs(M[i][s]) > Math.abs(M[p][s])) p = i;
    if (Math.abs(M[p][s]) < 1e-12) return null;
    [M[s], M[p]] = [M[p], M[s]];
    for (let i = s + 1; i < n; i++) {
      const q = M[i][s] / M[s][s];
      for (let j = s; j <= n; j++) M[i][j] -= q * M[s][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = M[i][n];
    for (let j = i + 1; j < n; j++) v -= M[i][j] * x[j];
    x[i] = v / M[i][i];
  }
  return x.every(fin) ? x : null;
}

/// Polynom vom Grad g durch kleinste Quadrate: Koeffizienten [c0, c1, …] oder null. x wird auf Mittelwert 0 und
/// Spanne 1 gebracht (bessere Kondition) und das Ergebnis zurückgerechnet.
function polynom(xs, ys, g) {
  const n = xs.length;
  if (n < g + 1) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  let sp = 0;
  for (const x of xs) sp = Math.max(sp, Math.abs(x - mx));
  if (!(sp > 0)) return null;
  const t = xs.map((x) => (x - mx) / sp);
  const A = [], b = [];
  for (let i = 0; i <= g; i++) {
    A.push([]);
    for (let j = 0; j <= g; j++) A[i].push(t.reduce((s, v) => s + v ** (i + j), 0));
    b.push(t.reduce((s, v, k) => s + v ** i * ys[k], 0));
  }
  const c = loese(A, b);
  if (!c) return null;
  // p(t) mit t = (x − mx)/sp in Potenzen von x ausmultiplizieren
  const aus = new Array(g + 1).fill(0);
  for (let i = 0; i <= g; i++) {
    // (x − mx)^i / sp^i = Σ_k C(i,k) x^k (−mx)^(i−k) / sp^i
    let binom = 1;
    for (let k = 0; k <= i; k++) {
      aus[k] += c[i] * binom * (-mx) ** (i - k) / sp ** i;
      binom = binom * (i - k) / (k + 1);
    }
  }
  return aus.every(fin) ? aus : null;
}

/// xMax = größter Betrag der x-Werte: Glieder, die dort gegenüber dem größten Glied nur Rechenrauschen sind
/// (unter 10⁻⁹), fallen weg – so wird aus „1·x² + 1,8·10⁻¹⁵·x + 1“ wieder „x² + 1“
function polyTerm(c, xMax = 1) {
  const teile = [];
  const beitrag = c.map((v, i) => Math.abs(v) * Math.max(xMax, 1e-300) ** i);
  const groesster = Math.max(...beitrag);
  for (let i = c.length - 1; i >= 0; i--) {
    const v = Number(c[i].toPrecision(6));
    if ((v === 0 || beitrag[i] < 1e-9 * groesster) && c.length > 1) continue;
    const z = termZahl(Math.abs(v));
    const kern = i === 0 ? z : `${z === '1' ? '' : z + '*'}x${i > 1 ? '^' + i : ''}`;
    teile.push((v < 0 ? (teile.length ? ' - ' : '-') : (teile.length ? ' + ' : '')) + kern);
  }
  return teile.join('') || '0';
}

function bestimmtheit(xs, ys, f) {
  const m = ys.reduce((a, b) => a + b, 0) / ys.length;
  let rest = 0, ges = 0;
  for (let i = 0; i < xs.length; i++) { rest += (ys[i] - f(xs[i])) ** 2; ges += (ys[i] - m) ** 2; }
  if (!(ges > 0)) return rest < 1e-18 ? 1 : 0;
  return 1 - rest / ges;
}

/// Ausgleichskurve: { art, koeff, term, f, r2 } oder { fehler: 'punkte' | 'positivX' | 'positivY' | 'rechnung' }
export function regression(punkte, art = 'linear') {
  const p = (punkte || []).filter((q) => q && fin(q[0]) && fin(q[1]));
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const grad = { linear: 1, quadratisch: 2, kubisch: 3 }[art];
  let koeff, term, f;
  if (grad) {
    if (p.length < grad + 1) return { fehler: 'punkte' };
    koeff = polynom(xs, ys, grad);
    if (!koeff) return { fehler: 'rechnung' };
    term = polyTerm(koeff, Math.max(...xs.map(Math.abs)));
    f = (x) => koeff.reduce((s, c, i) => s + c * x ** i, 0);
  } else if (art === 'exponentiell') {
    if (p.length < 2) return { fehler: 'punkte' };
    if (ys.some((y) => !(y > 0))) return { fehler: 'positivY' };
    const c = polynom(xs, ys.map(Math.log), 1);
    if (!c) return { fehler: 'rechnung' };
    koeff = [Math.exp(c[0]), c[1]];
    term = `${termZahl(koeff[0])}*e^(${termZahl(koeff[1])}*x)`;
    f = (x) => koeff[0] * Math.exp(koeff[1] * x);
  } else if (art === 'potenz') {
    if (p.length < 2) return { fehler: 'punkte' };
    if (xs.some((x) => !(x > 0))) return { fehler: 'positivX' };
    if (ys.some((y) => !(y > 0))) return { fehler: 'positivY' };
    const c = polynom(xs.map(Math.log), ys.map(Math.log), 1);
    if (!c) return { fehler: 'rechnung' };
    koeff = [Math.exp(c[0]), c[1]];
    term = `${termZahl(koeff[0])}*x^(${termZahl(koeff[1])})`;
    f = (x) => koeff[0] * x ** koeff[1];
  } else if (art === 'logarithmisch') {
    if (p.length < 2) return { fehler: 'punkte' };
    if (xs.some((x) => !(x > 0))) return { fehler: 'positivX' };
    const c = polynom(xs.map(Math.log), ys, 1);
    if (!c) return { fehler: 'rechnung' };
    koeff = c;
    term = `${termZahl(c[0])}${c[1] < 0 ? ' - ' : ' + '}${termZahl(Math.abs(c[1]))}*ln(x)`;
    f = (x) => c[0] + c[1] * Math.log(x);
  } else return { fehler: 'rechnung' };
  if (!koeff.every(fin)) return { fehler: 'rechnung' };
  return { art, koeff, term, f, r2: bestimmtheit(xs, ys, f) };
}

// Reihenfolge „einfach vor aufwendig“ und Zahl der freien Größen je Art (für die automatische Wahl)
const EINFACH = [['linear', 2], ['exponentiell', 2], ['potenz', 2], ['logarithmisch', 2], ['quadratisch', 3], ['kubisch', 4]];
const TOLERANZ = 0.002;   // so viel schlechter darf die einfachere Kurve sein und gewinnt trotzdem

/// die am besten passende Ausgleichskurve: verglichen wird das korrigierte R² (bestraft zusätzliche Größen); eine Kurve
/// braucht mindestens einen Punkt mehr als freie Größen (sonst ginge jedes Polynom genau durch die Punkte). Unter den
/// praktisch gleich guten gewinnt die einfachste. Zwei Punkte geben immer die Gerade.
export function besteRegression(punkte) {
  const p = (punkte || []).filter((q) => q && fin(q[0]) && fin(q[1]));
  const n = p.length;
  if (n < 2) return { fehler: 'punkte' };
  if (n === 2) return regression(p, 'linear');
  const kandidaten = [];
  for (const [art, k] of EINFACH) {
    if (n < k + 1) continue;
    const r = regression(p, art);
    if (r.fehler || !fin(r.r2)) continue;
    kandidaten.push({ ...r, r2k: 1 - (1 - r.r2) * (n - 1) / (n - k) });
  }
  if (!kandidaten.length) return regression(p, 'linear');
  const best = Math.max(...kandidaten.map((r) => r.r2k));
  return kandidaten.find((r) => r.r2k >= best - TOLERANZ);
}
