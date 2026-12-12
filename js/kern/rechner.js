// rechner.js (Kern) – wissenschaftlicher Rechner mit komplexen Zahlen (rein, ohne DOM, testbar mit JavaScriptCore).
// Rechenregeln und Testfälle nach der eigenen App temmchen/fx991 (js/parser.js, js/rechner.js, js/komplex.js, MIT,
// © Tom Bleyer), hier mit Gleitkommazahlen statt exakter Arithmetik: Rangfolge wie am fx-991DE X (Multiplikation ohne
// Zeichen bindet stärker als × und ÷: 6÷2(1+2) = 1; ∠, nCr, nPr binden stärker als × und ÷; −2² = −4), fehlende
// schließende Klammern am Ende sind erlaubt, Winkel in Grad oder Bogenmaß, exakte Werte bei Vielfachen von 90°.
//
// Eingabe: Text. Zahlen mit Komma oder Punkt (3,5), E-Schreibweise nur mit großem E (1,5E3). Operatoren + − × · * ÷ / :
//   ^ ∠ (auch „<“) nCr nPr; nachgestellt ² ³ ⁻¹ ! % °; Klammern; Funktionen sin cos tan asin acos atan (arc…), sinh cosh
//   tanh asinh acosh atanh, ln log (log(x) zur Basis 10, log(b; x)) lg exp sqrt √ root(n; x) abs arg conj re im;
//   Konstanten π (pi), e, j (auch i), Ans. Argumente trennt „;“. Funktion ohne Klammer nimmt den nächsten Faktor
//   (sin30°, √2).
//
// Schnittstelle:
//   liesAusdruck(text) → Syntaxbaum (wirft RechenFehler 'syntax')
//   rechne(text, { winkel: 'grad' | 'rad', ans: Komplex }) → { wert: Komplex, baum }  (wirft RechenFehler 'math' | 'syntax')
//   saeubere(z) → Komplex ohne Rundungsrauschen
//   formatZahl(v, opt), formatiereErgebnis(z, opt) → { art, text, latex, text2, latex2, rel, gerundet }
//   alsLatex(baum, sprache) → LaTeX der Rechnung; rechnungLatex(eingabe, z, opt) → „Rechnung = Ergebnis (= Ergebnis)“
//   bruchVon(v) → { p, q, text, latex } | null; zahlFuerFeld(v, sprache) → Text für ein Eingabefeld;
//   bestandteile(z, winkel) → { re, im, betrag, winkel }
import { Komplex, GRAD } from './komplex.js';
import { sprache as aktuelleSprache } from '../i18n.js';

export class RechenFehler extends Error {
  /// art: 'syntax' | 'math'; info: kurzer Hinweis (deutsch, für Fehlersuche)
  constructor(art, info = '') {
    super(art + (info ? ': ' + info : ''));
    this.name = 'RechenFehler';
    this.art = art;
    this.info = info;
    this.schluessel = 'rechner.fehler.' + art;
  }
}
const syntax = (info) => new RechenFehler('syntax', info);
const mathe = (info) => new RechenFehler('math', info);

const MINUS = '−';
const HOCH = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '' };

// MARK: Zerlegen

/// Wörter (klein geschrieben, längste zuerst), Wert = Namen im Syntaxbaum
const WOERTER = {
  asinh: 'asinh', arsinh: 'asinh', acosh: 'acosh', arcosh: 'acosh', atanh: 'atanh', artanh: 'atanh',
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', asin: 'asin', acos: 'acos', atan: 'atan',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', sqrt: 'sqrt', wurzel: 'sqrt', nroot: 'root', root: 'root',
  conj: 'conj', sin: 'sin', cos: 'cos', tan: 'tan', exp: 'exp', abs: 'abs', arg: 'arg', log: 'log', ln: 'ln', lg: 'lg',
  re: 're', im: 'im', ans: 'ans', pi: 'pi', ncr: 'ncr', npr: 'npr', e: 'e', j: 'j', i: 'j',
};
const WORT_LISTE = Object.keys(WOERTER).sort((a, b) => b.length - a.length);

/// Funktionen und erlaubte Argumentzahl [min, max]
const FUNKTIONEN = {
  sin: [1, 1], cos: [1, 1], tan: [1, 1], asin: [1, 1], acos: [1, 1], atan: [1, 1],
  sinh: [1, 1], cosh: [1, 1], tanh: [1, 1], asinh: [1, 1], acosh: [1, 1], atanh: [1, 1],
  ln: [1, 1], log: [1, 2], lg: [1, 1], exp: [1, 1], sqrt: [1, 1], root: [2, 2],
  abs: [1, 1], arg: [1, 1], conj: [1, 1], re: [1, 1], im: [1, 1],
};
const KONSTANTEN = new Set(['pi', 'e', 'j', 'ans']);

const NACHGESTELLT = new Set(['²', '³', '!', '%', '°', '⁻¹']);

/// Eingabetext → Lexeme { t: 'num' | 'wort' | 'op' | 'nach', … }
export function lexe(text) {
  const s = String(text).replace(/[\s   ]/g, '');
  const aus = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const rest = s.slice(i);
    let m;
    if ((m = /^(\d+(?:[.,]\d*)?|[.,]\d+)(?:E([+\-−–]?\d+))?/.exec(rest))) {
      const mant = m[1].replace(',', '.');
      const ex = m[2] === undefined ? undefined : m[2].replace(/[−–]/, '-');
      aus.push({ t: 'num', text: m[1] + (ex !== undefined ? 'E' + ex : ''), v: parseFloat(mant + (ex !== undefined ? 'e' + ex : '')) });
      i += m[0].length;
    } else if (/^[A-Za-z]/.test(c)) {
      const klein = rest.toLowerCase();
      const w = WORT_LISTE.find((x) => klein.startsWith(x));
      if (!w) throw syntax(`Unbekanntes Wort bei „${rest.slice(0, 4)}“`);
      aus.push({ t: 'wort', w: WOERTER[w] });
      i += w.length;
    } else if (c === 'π') { aus.push({ t: 'wort', w: 'pi' }); i++; }
    else if (rest.startsWith('⁻¹')) { aus.push({ t: 'nach', v: '⁻¹' }); i += 2; }
    else if (NACHGESTELLT.has(c)) { aus.push({ t: 'nach', v: c }); i++; }
    else if (c === '+') { aus.push({ t: 'op', v: '+' }); i++; }
    else if (c === '-' || c === '−' || c === '–') { aus.push({ t: 'op', v: '-' }); i++; }
    else if (c === '×' || c === '*' || c === '·' || c === '⋅') { aus.push({ t: 'op', v: '×' }); i++; }
    else if (c === '÷' || c === '/' || c === ':' || c === '⁄') { aus.push({ t: 'op', v: '÷' }); i++; }
    else if (c === '∠' || c === '<') { aus.push({ t: 'op', v: '∠' }); i++; }
    else if (c === '^' || c === '(' || c === ')' || c === ';' || c === '√') { aus.push({ t: 'op', v: c }); i++; }
    else if (c === '=') { i++; if (i < s.length) throw syntax('„=“ nur am Ende'); }
    else throw syntax(`Unbekanntes Zeichen „${c}“`);
  }
  return aus;
}

// MARK: Lesen (Rangfolge von schwach nach stark: + − | × ÷ | ∠ nCr nPr | Multiplikation ohne Zeichen | Vorzeichen |
// nachgestellt und ^)

/// Syntaxbaum: { k: 'num', text, v } { k: 'const', n } { k: 'neg', a } { k: 'bin', op, a, b } { k: 'imp', a, b }
/// { k: 'pow', a, b } { k: 'post', op, a } { k: 'fn', f, args } { k: 'wurzel', a } { k: 'klammer', a }
export function liesAusdruck(text) {
  const tok = lexe(text);
  if (!tok.length) throw syntax('leer');
  let p = 0;
  const peek = () => tok[p];
  const istOp = (v) => { const t = tok[p]; return !!t && t.t === 'op' && t.v === v; };
  const istWort = (w) => { const t = tok[p]; return !!t && t.t === 'wort' && t.w === w; };

  function summe() {
    let a = produkt();
    while (istOp('+') || istOp('-')) {
      const op = tok[p++].v;
      a = { k: 'bin', op, a, b: produkt() };
    }
    return a;
  }
  function produkt() {
    let a = winkelStufe();
    while (istOp('×') || istOp('÷')) {
      const op = tok[p++].v;
      a = { k: 'bin', op, a, b: winkelStufe() };
    }
    return a;
  }
  function winkelStufe() {
    let a = implizit(true);
    while (istOp('∠') || istWort('ncr') || istWort('npr')) {
      const t = tok[p++];
      const op = t.t === 'op' ? '∠' : (t.w === 'ncr' ? 'nCr' : 'nPr');
      a = { k: 'bin', op, a, b: implizit(true) };
    }
    return a;
  }
  function beginntFaktor() {
    const t = tok[p];
    if (!t) return false;
    if (t.t === 'num') return true;
    if (t.t === 'wort') return t.w !== 'ncr' && t.w !== 'npr';
    return t.t === 'op' && (t.v === '(' || t.v === '√');
  }
  function implizit(mitVorzeichen) {
    let a = vorzeichen(mitVorzeichen);
    while (beginntFaktor()) a = { k: 'imp', a, b: vorzeichen(false) };
    return a;
  }
  function vorzeichen(erlaubt) {
    if (erlaubt && istOp('-')) { p++; return { k: 'neg', a: vorzeichen(true) }; }
    if (erlaubt && istOp('+')) { p++; return vorzeichen(true); }
    return potenz();
  }
  function potenz() {
    const a = nachgestellt();
    if (istOp('^')) {
      p++;
      return { k: 'pow', a, b: exponent() };
    }
    return a;
  }
  function exponent() {
    if (istOp('-')) { p++; return { k: 'neg', a: exponent() }; }
    if (istOp('+')) { p++; return exponent(); }
    return potenz();
  }
  function nachgestellt() {
    let a = primaer();
    while (tok[p] && tok[p].t === 'nach') a = { k: 'post', op: tok[p++].v, a };
    return a;
  }
  function primaer() {
    const t = tok[p];
    if (!t) throw syntax('Ausdruck unvollständig');
    if (t.t === 'num') { p++; return { k: 'num', text: t.text, v: t.v }; }
    if (t.t === 'wort') {
      p++;
      if (KONSTANTEN.has(t.w)) return { k: 'const', n: t.w };
      const grenzen = FUNKTIONEN[t.w];
      if (!grenzen) throw syntax(`„${t.w}“ steht an falscher Stelle`);
      if (istOp('(')) {
        p++;
        const args = [summe()];
        while (istOp(';')) { p++; args.push(summe()); }
        if (istOp(')')) p++;
        else if (p < tok.length) throw syntax('„)“ erwartet');
        if (args.length < grenzen[0] || args.length > grenzen[1]) throw syntax(`${t.w}: falsche Zahl von Argumenten`);
        return { k: 'fn', f: t.w, args };
      }
      if (grenzen[0] !== 1) throw syntax(`${t.w} braucht Klammern`);
      return { k: 'fn', f: t.w, args: [vorzeichen(true)] };
    }
    if (t.t === 'op' && t.v === '(') {
      p++;
      const a = summe();
      if (istOp(')')) p++;
      else if (p < tok.length) throw syntax('„)“ erwartet');
      return { k: 'klammer', a };
    }
    if (t.t === 'op' && t.v === '√') { p++; return { k: 'wurzel', a: vorzeichen(true) }; }
    throw syntax(`Unerwartet: „${t.t === 'op' ? t.v : t.t === 'nach' ? t.v : t.t}“`);
  }

  const baum = summe();
  if (p < tok.length) throw syntax('Rest nach dem Ausdruck');
  return baum;
}

// MARK: Rechnen

const K = (re, im = 0) => new Komplex(re, im);
const NULL = K(0, 0);
const istReell = (z) => z.im === 0;
const r14 = (v) => (Number.isFinite(v) ? Number(v.toPrecision(14)) : v);

/// Rundungsrauschen entfernen: 14 gültige Stellen, winzige Teile neben einem großen Teil werden 0
export function saeubere(z) {
  let re = r14(z.re), im = r14(z.im);
  const m = Math.max(Math.abs(re), Math.abs(im));
  if (m > 0) {
    if (Math.abs(im) <= 1e-13 * m) im = 0;
    if (Math.abs(re) <= 1e-13 * m) re = 0;
  }
  return K(re + 0, im + 0);
}

const pruefe = (z) => { if (!z.endlich()) throw mathe('Wert zu groß oder undefiniert'); return z; };
const realWert = (z) => { if (!istReell(z)) throw mathe('nur für reelle Zahlen'); return z.re; };
const ganzWert = (z, max = 1e6) => {
  const v = realWert(z);
  if (!Number.isInteger(v) || v < 0 || v > max) throw mathe('ganze Zahl erwartet');
  return v;
};

function zuBogen(x, wk) { return wk === 'grad' ? x * GRAD : x; }
function ausBogen(x, wk) { return wk === 'grad' ? x / GRAD : x; }

/// Vielfache von 90° (π/2) erkennen: ganze Zahl Viertelumdrehungen oder null
function viertel(x, wk) {
  const q = wk === 'grad' ? x / 90 : x / (Math.PI / 2);
  const r = Math.round(q);
  return Math.abs(q - r) <= 1e-12 * Math.max(1, Math.abs(q)) ? r : null;
}
const mod4 = (n) => ((n % 4) + 4) % 4;

function sinW(x, wk) {
  const v = viertel(x, wk);
  return v !== null ? [0, 1, 0, -1][mod4(v)] : Math.sin(zuBogen(x, wk));
}
function cosW(x, wk) {
  const v = viertel(x, wk);
  return v !== null ? [1, 0, -1, 0][mod4(v)] : Math.cos(zuBogen(x, wk));
}
function tanW(x, wk) {
  const v = viertel(x, wk);
  if (v !== null) { if (mod4(v) % 2) throw mathe('tan an einer Polstelle'); return 0; }
  return Math.tan(zuBogen(x, wk));
}

/// Einheitszeiger zum Winkel (in der gewählten Einheit)
function einheitsZeiger(winkel, wk) { return K(cosW(winkel, wk), sinW(winkel, wk)); }

function ganzePotenz(z, n) {
  let ergebnis = K(1, 0), basis = z, e = Math.abs(n);
  while (e > 0) {
    if (e & 1) ergebnis = ergebnis.mal(basis);
    basis = basis.mal(basis);
    e = Math.floor(e / 2);
  }
  return n < 0 ? K(1, 0).durch(ergebnis) : ergebnis;
}

function lnK(z) {
  if (z.istNull()) throw mathe('ln 0');
  if (istReell(z) && z.re > 0) return K(Math.log(z.re), 0);
  return K(Math.log(z.betrag), z.im === 0 ? Math.PI : Math.atan2(z.im, z.re));
}

/// a^b: ganze Exponenten exakt, negative Basis mit ungeradem Nenner reell (wie am fx-991: (−8)^(1/3) = −2)
function potenzK(a, b) {
  if (istReell(b)) {
    const e = b.re;
    if (Number.isInteger(e) && Math.abs(e) <= 4096) {
      if (a.istNull() && e < 0) throw mathe('0 hoch negativ');
      return pruefe(ganzePotenz(a, e));
    }
    if (istReell(a)) {
      if (a.re >= 0) {
        if (a.re === 0) { if (e > 0) return NULL; throw mathe('0 hoch negativ'); }
        return pruefe(K(Math.pow(a.re, e), 0));
      }
      const br = bruchVon(e);
      if (br && br.q % 2 === 1) return pruefe(K((br.p % 2 === 0 ? 1 : -1) * Math.pow(-a.re, e), 0));
    }
  }
  if (a.istNull()) { if (istReell(b) && b.re > 0) return NULL; throw mathe('0 hoch …'); }
  return pruefe(lnK(a).mal(b).exp());
}

const sinK = (z, wk) => {
  if (istReell(z)) return K(sinW(z.re, wk), 0);
  const x = zuBogen(z.re, wk), y = zuBogen(z.im, wk);
  return K(Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y));
};
const cosK = (z, wk) => {
  if (istReell(z)) return K(cosW(z.re, wk), 0);
  const x = zuBogen(z.re, wk), y = zuBogen(z.im, wk);
  return K(Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y));
};

function log10Snap(x) {
  const r = Math.log10(x);
  const n = Math.round(r);
  return Math.pow(10, n) === x ? n : r;
}

function logBasis(b, x) {
  if (!istReell(b) || !istReell(x)) return pruefe(lnK(x).durch(lnK(b)));
  if (b.re <= 0 || b.re === 1 || x.re <= 0) {
    if (x.re < 0 && b.re > 0 && b.re !== 1) return pruefe(lnK(x).durch(lnK(b)));
    throw mathe('Logarithmus nicht definiert');
  }
  const r = Math.log(x.re) / Math.log(b.re);
  const n = Math.round(r);
  return K(Math.abs(r - n) <= 1e-12 * Math.max(1, Math.abs(n)) && Math.pow(b.re, n) === x.re ? n : r, 0);
}

function fakultaet(n) {
  if (n > 170) throw mathe('Fakultät zu groß');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}
function nPr(n, r) {
  if (r > n) throw mathe('r > n');
  let v = 1;
  for (let i = 0; i < r; i++) v *= n - i;
  if (!Number.isFinite(v)) throw mathe('zu groß');
  return v;
}
function nCr(n, r) {
  if (r > n) throw mathe('r > n');
  const s = Math.min(r, n - r);
  let v = 1;
  for (let i = 1; i <= s; i++) v = (v * (n - s + i)) / i;
  if (!Number.isFinite(v)) throw mathe('zu groß');
  return Math.round(v);
}

function funktion(f, a, ctx) {
  const wk = ctx.winkel;
  const x = a[0];
  const rein = (v) => K(r14(v), 0);
  switch (f) {
    case 'sin': return saeubere(sinK(x, wk));
    case 'cos': return saeubere(cosK(x, wk));
    case 'tan': {
      if (!istReell(x)) return saeubere(pruefe(sinK(x, wk).durch(cosK(x, wk))));
      return rein(tanW(x.re, wk));
    }
    case 'asin': { const v = realWert(x); if (Math.abs(v) > 1) throw mathe('asin'); return rein(ausBogen(Math.asin(v), wk)); }
    case 'acos': { const v = realWert(x); if (Math.abs(v) > 1) throw mathe('acos'); return rein(ausBogen(Math.acos(v), wk)); }
    case 'atan': return rein(ausBogen(Math.atan(realWert(x)), wk));
    case 'sinh': return rein(Math.sinh(realWert(x)));
    case 'cosh': return rein(Math.cosh(realWert(x)));
    case 'tanh': return rein(Math.tanh(realWert(x)));
    case 'asinh': return rein(Math.asinh(realWert(x)));
    case 'acosh': { const v = realWert(x); if (v < 1) throw mathe('acosh'); return rein(Math.acosh(v)); }
    case 'atanh': { const v = realWert(x); if (Math.abs(v) >= 1) throw mathe('atanh'); return rein(Math.atanh(v)); }
    case 'ln': return saeubere(lnK(x));
    case 'lg': {
      if (istReell(x) && x.re > 0) return K(log10Snap(x.re), 0);
      return saeubere(logBasis(K(10, 0), x));
    }
    case 'log': return a.length === 2 ? saeubere(logBasis(a[0], a[1])) : funktion('lg', a, ctx);
    case 'exp': return saeubere(pruefe(x.exp()));
    case 'sqrt': return wurzelK(x);
    case 'root': {
      const n = realWert(a[0]);
      if (!Number.isInteger(n) || n < 1) throw mathe('Wurzelexponent');
      return n === 1 ? a[1] : (n === 2 ? wurzelK(a[1]) : saeubere(potenzK(a[1], K(1 / n, 0))));
    }
    case 'abs': return rein(x.betrag);
    case 'arg': {
      if (x.istNull()) throw mathe('arg 0');
      const w = (x.im === 0 && x.re < 0) ? Math.PI : Math.atan2(x.im, x.re);
      return rein(ausBogen(w, wk));
    }
    case 'conj': return x.konj();
    case 're': return K(x.re, 0);
    case 'im': return K(x.im, 0);
    default: throw syntax('Funktion ' + f);
  }
}

function wurzelK(z) {
  if (istReell(z)) {
    if (z.re >= 0) return K(Math.sqrt(z.re), 0);
    return K(0, Math.sqrt(-z.re));
  }
  return saeubere(z.wurzel());
}

function werte(n, ctx) {
  switch (n.k) {
    case 'num': return K(n.v, 0);
    case 'const':
      if (n.n === 'pi') return K(Math.PI, 0);
      if (n.n === 'e') return K(Math.E, 0);
      if (n.n === 'j') return K(0, 1);
      return ctx.ans ? Komplex.von(ctx.ans) : NULL;
    case 'klammer': return werte(n.a, ctx);
    case 'neg': { const w = werte(n.a, ctx); return K(-w.re + 0, -w.im + 0); }
    case 'bin': {
      const a = werte(n.a, ctx), b = werte(n.b, ctx);
      switch (n.op) {
        case '+': return pruefe(a.plus(b));
        case '-': return pruefe(a.minus(b));
        case '×': return pruefe(a.mal(b));
        case '÷': if (b.istNull()) throw mathe('Division durch 0'); return pruefe(a.durch(b));
        case '∠': return pruefe(a.mal(einheitsZeiger(realWert(b), ctx.winkel)));
        case 'nCr': return K(nCr(ganzWert(a), ganzWert(b)), 0);
        case 'nPr': return K(nPr(ganzWert(a), ganzWert(b)), 0);
        default: throw syntax('Operator');
      }
    }
    case 'imp': return pruefe(werte(n.a, ctx).mal(werte(n.b, ctx)));
    case 'pow': return potenzK(werte(n.a, ctx), werte(n.b, ctx));
    case 'post': {
      const a = werte(n.a, ctx);
      switch (n.op) {
        case '²': return pruefe(a.mal(a));
        case '³': return pruefe(a.mal(a).mal(a));
        case '!': return K(fakultaet(ganzWert(a, 170)), 0);
        case '%': return a.mal(0.01);
        case '°': return ctx.winkel === 'grad' ? a : a.mal(GRAD);
        case '⁻¹': if (a.istNull()) throw mathe('1/0'); return pruefe(K(1, 0).durch(a));
        default: throw syntax('nachgestellt');
      }
    }
    case 'fn': return funktion(n.f, n.args.map((x) => werte(x, ctx)), ctx);
    case 'wurzel': return wurzelK(werte(n.a, ctx));
    default: throw syntax('Knoten');
  }
}

/// rechnet einen Ausdruck aus (Text oder fertiger Baum); opt: { winkel: 'grad' | 'rad', ans: Komplex }
export function rechne(eingabe, opt = {}) {
  const baum = typeof eingabe === 'string' ? liesAusdruck(eingabe) : eingabe;
  const ctx = { winkel: opt.winkel === 'rad' ? 'rad' : 'grad', ans: opt.ans || NULL };
  const wert = saeubere(pruefe(werte(baum, ctx)));
  return { wert, baum };
}

// MARK: Brüche

/// Kettenbruch: p/q mit q ≤ 100000, wenn v damit auf 1e-12 übereinstimmt (ganze Zahlen: null)
export function bruchVon(v) {
  if (!Number.isFinite(v) || Number.isInteger(v) || Math.abs(v) > 1e9) return null;
  const vz = v < 0 ? -1 : 1;
  const a = Math.abs(v);
  let h0 = 1, h1 = Math.floor(a), k0 = 0, k1 = 1, x = a;
  for (let n = 0; n < 40; n++) {
    const frac = x - Math.floor(x);
    if (frac < 1e-14) break;
    x = 1 / frac;
    const c = Math.floor(x);
    const h2 = c * h1 + h0, k2 = c * k1 + k0;
    if (k2 > 100000) return null;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (Math.abs(a - h1 / k1) <= 1e-12 * Math.max(1, a)) break;
  }
  if (k1 === 1 || Math.abs(a - h1 / k1) > 1e-12 * Math.max(1, a)) return null;
  const p = vz * h1;
  return {
    p, q: k1,
    text: `${p < 0 ? MINUS : ''}${Math.abs(p)}/${k1}`,
    latex: `${p < 0 ? '-' : ''}\\frac{${Math.abs(p)}}{${k1}}`,
  };
}

/// bricht der Bruch p/q dezimal ab (Nenner nur 2 und 5)?
function endlich(q) {
  let n = q;
  while (n % 2 === 0) n /= 2;
  while (n % 5 === 0) n /= 5;
  return n === 1;
}

// MARK: Anzeige

const hochzahl = (e) => String(e).split('').map((c) => HOCH[c] || c).join('');

/// Zahl für die Anzeige: opt { stellen: 'auto' | 0…12, sprache }; auto = 10 gültige Stellen, ab 1e10 und unter 1e-6
/// Zehnerpotenz. → { text, latex, gerundet }
export function formatZahl(v, opt = {}) {
  const sp = opt.sprache || aktuelleSprache();
  const stellen = opt.stellen === undefined || opt.stellen === 'auto' ? 'auto' : Number(opt.stellen);
  if (!Number.isFinite(v)) return { text: '–', latex: '-', gerundet: false };
  if (v === 0) return { text: '0', latex: '0', gerundet: false };
  const a = Math.abs(v);
  const vorz = v < 0;
  let mant, exp = null;
  const potenz = a >= 1e10 || a < 1e-6 || (stellen !== 'auto' && Math.round(a * Math.pow(10, stellen)) === 0);
  if (potenz) {
    const [m, e] = a.toExponential(stellen === 'auto' ? 9 : Math.min(12, stellen + 1)).split('e');
    mant = m.includes('.') ? m.replace(/0+$/, '').replace(/\.$/, '') : m;
    exp = Number(e);
  } else if (stellen === 'auto') {
    mant = String(Number(a.toPrecision(10)));
  } else {
    mant = a.toFixed(stellen);
    if (mant.includes('.')) mant = mant.replace(/0+$/, '').replace(/\.$/, '');
  }
  const wert = Number(mant) * (exp === null ? 1 : Math.pow(10, exp));
  const gerundet = Math.abs(wert - a) > 1e-12 * a;
  const komma = sp !== 'en';
  const ziffern = komma ? mant.replace('.', ',') : mant;
  const ziffernLatex = komma ? mant.replace('.', '{,}') : mant;
  const text = (vorz ? MINUS : '') + ziffern + (exp === null ? '' : `×10${hochzahl(exp)}`);
  const latex = (vorz ? '-' : '') + ziffernLatex + (exp === null ? '' : `\\cdot 10^{${exp}}`);
  return { text, latex, gerundet };
}

function formatWinkel(z, opt) {
  const wk = opt.winkel === 'rad' ? 'rad' : 'grad';
  const bogen = (z.im === 0 && z.re < 0) ? Math.PI : Math.atan2(z.im, z.re);
  let w = wk === 'grad' ? bogen / GRAD : bogen;
  w = r14(w);
  if (wk === 'grad' && w === -180) w = 180;
  const f = formatZahl(w, opt);
  return wk === 'grad'
    ? { text: f.text + '°', latex: `${f.latex}^{\\circ}`, gerundet: f.gerundet }
    : { text: f.text + ' rad', latex: `${f.latex}\\,\\mathrm{rad}`, gerundet: f.gerundet };
}

function formatPolar(z, opt) {
  const r = formatZahl(r14(z.betrag), opt);
  if (z.istNull()) return { text: '0∠0' + (opt.winkel === 'rad' ? ' rad' : '°'), latex: '0', gerundet: false };
  const w = formatWinkel(z, opt);
  return { text: `${r.text}∠${w.text}`, latex: `${r.latex}\\angle{${w.latex}}`, gerundet: r.gerundet || w.gerundet };
}

function formatKomponenten(z, opt) {
  const re = formatZahl(z.re, opt), im = formatZahl(Math.abs(z.im), opt);
  const neg = z.im < 0;
  const jText = Math.abs(z.im) === 1 ? 'j' : `j·${im.text}`;
  const jLatex = Math.abs(z.im) === 1 ? '\\mathrm{j}' : `\\mathrm{j}\\cdot ${im.latex}`;
  const gerundet = re.gerundet || im.gerundet;
  if (z.re === 0) return { text: (neg ? MINUS : '') + jText, latex: (neg ? '-' : '') + jLatex, gerundet };
  return {
    text: `${re.text} ${neg ? MINUS : '+'} ${jText}`,
    latex: `${re.latex} ${neg ? '-' : '+'} ${jLatex}`,
    gerundet,
  };
}

/// Ergebnis für die Anzeige. opt: { winkel, stellen, form: 'komponenten' | 'polar', bruch, sprache }
/// → { art: 'reell' | 'komplex', text, latex, gerundet, text2, latex2, rel2 }; text2 = die andere Form (bei komplexen
/// Zahlen Polar ↔ Komponenten, bei reellen mit Bruch die Dezimalzahl), rel2 = '=' oder '\\approx' (Haupt → Nebenform)
export function formatiereErgebnis(z, opt = {}) {
  const o = { winkel: 'grad', stellen: 'auto', form: 'komponenten', bruch: false, ...opt, sprache: opt.sprache || aktuelleSprache() };
  if (istReell(z)) {
    const d = formatZahl(z.re, o);
    const b = o.bruch ? bruchVon(z.re) : null;
    if (b) {
      return {
        art: 'reell', text: b.text, latex: b.latex, gerundet: false, text2: d.text, latex2: d.latex,
        rel2: endlich(b.q) ? '=' : '\\approx',
      };
    }
    return { art: 'reell', text: d.text, latex: d.latex, gerundet: d.gerundet, text2: null, latex2: null, rel2: '=' };
  }
  const komp = formatKomponenten(z, o), polar = formatPolar(z, o);
  const haupt = o.form === 'polar' ? polar : komp;
  const neben = o.form === 'polar' ? komp : polar;
  return {
    art: 'komplex', text: haupt.text, latex: haupt.latex, gerundet: haupt.gerundet,
    text2: neben.text, latex2: neben.latex, rel2: haupt.gerundet || neben.gerundet ? '\\approx' : '=',
  };
}

/// Bestandteile einer Zahl für Eingabefelder: { re, im, betrag, winkel (in der gewählten Einheit, (−180°, 180°]) }
export function bestandteile(z, wk = 'grad') {
  const bogen = z.istNull() ? 0 : ((z.im === 0 && z.re < 0) ? Math.PI : Math.atan2(z.im, z.re));
  const w = r14(wk === 'rad' ? bogen : bogen / GRAD);
  return { re: z.re, im: z.im, betrag: r14(z.betrag), winkel: w === -180 ? 180 : w };
}

/// Wert für ein Eingabefeld: Dezimalkomma oder -punkt je Sprache, bis 10 gültige Stellen, ohne Zehnerpotenz
export function zahlFuerFeld(v, sp = aktuelleSprache()) {
  if (!Number.isFinite(v)) return '';
  const r = Number(v.toPrecision(10));
  let s = Math.abs(r) < 1e-6 && r !== 0 ? r.toFixed(14).replace(/0+$/, '') : (Math.abs(r) >= 1e21 ? r.toPrecision(10) : String(r));
  if (s === '-0') s = '0';
  return sp === 'en' ? s : s.replace('.', ',');
}

// MARK: Rechnung als LaTeX

const FN_LATEX = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan',
  sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', asinh: '\\operatorname{arsinh}', acosh: '\\operatorname{arcosh}',
  atanh: '\\operatorname{artanh}', ln: '\\ln', lg: '\\lg', arg: '\\arg',
  re: '\\operatorname{Re}', im: '\\operatorname{Im}',
};

/// Syntaxbaum → LaTeX (Dezimalkomma als {,} in Deutsch und Französisch)
export function alsLatex(baum, sp = aktuelleSprache()) {
  const komma = sp !== 'en';
  const ohne = (n) => (n.k === 'klammer' ? ohne(n.a) : n);
  const a = (n) => alsLatex(n, sp);
  switch (baum.k) {
    case 'num': return komma ? baum.text.replace(',', '{,}').replace('.', '{,}').replace(/E([+-]?\d+)$/, '\\cdot 10^{$1}') : baum.text.replace(',', '.').replace(/E([+-]?\d+)$/, '\\cdot 10^{$1}');
    case 'const': return { pi: '\\pi', e: '\\mathrm{e}', j: '\\mathrm{j}', ans: '\\mathrm{Ans}' }[baum.n];
    case 'klammer': return `\\left(${a(baum.a)}\\right)`;
    case 'neg': return `-${a(baum.a)}`;
    case 'bin': {
      const l = a(baum.a), r = a(baum.b);
      switch (baum.op) {
        case '+': return `${l} + ${r}`;
        case '-': return `${l} - ${r}`;
        case '×': return `${l} \\cdot ${r}`;
        case '÷': return `\\frac{${a(ohne(baum.a))}}{${a(ohne(baum.b))}}`;
        case '∠': return `${l}\\angle{${r}}`;
        case 'nCr': return `${l}\\,\\mathrm{nCr}\\,${r}`;
        case 'nPr': return `${l}\\,\\mathrm{nPr}\\,${r}`;
        default: return `${l} ${r}`;
      }
    }
    case 'imp': return `${a(baum.a)}${baum.b.k === 'num' ? '\\cdot ' : (baum.a.k === 'num' ? '' : '\\,')}${a(baum.b)}`;
    case 'pow': return `${a(baum.a)}^{${a(ohne(baum.b))}}`;
    case 'post': {
      const x = a(baum.a);
      switch (baum.op) {
        case '²': return `${x}^{2}`;
        case '³': return `${x}^{3}`;
        case '!': return `${x}!`;
        case '%': return `${x}\\,\\%`;
        case '°': return `${x}^{\\circ}`;
        default: return `${x}^{-1}`;
      }
    }
    case 'wurzel': return `\\sqrt{${a(ohne(baum.a))}}`;
    case 'fn': {
      const [x, y] = baum.args.map((n) => a(ohne(n)));
      switch (baum.f) {
        case 'sqrt': return `\\sqrt{${x}}`;
        case 'root': return `\\sqrt[${x}]{${y}}`;
        case 'exp': return `\\mathrm{e}^{${x}}`;
        case 'abs': return `\\left|${x}\\right|`;
        case 'conj': return `\\overline{${x}}`;
        case 'log': return y === undefined ? `\\log\\left(${x}\\right)` : `\\log_{${x}}\\left(${y}\\right)`;
        default: return `${FN_LATEX[baum.f]}\\left(${x}\\right)`;
      }
    }
    default: return '';
  }
}

/// „Rechnung = Ergebnis (= andere Form)“ als LaTeX für die Tafel
export function rechnungLatex(eingabe, z, opt = {}) {
  const sp = opt.sprache || aktuelleSprache();
  const baum = typeof eingabe === 'string' ? liesAusdruck(eingabe) : eingabe;
  const e = formatiereErgebnis(z, { ...opt, sprache: sp });
  const rel1 = e.gerundet ? '\\approx' : '=';
  let s = `${alsLatex(baum, sp)} ${rel1} ${e.latex}`;
  if (e.latex2 !== null) s += ` ${e.rel2} ${e.latex2}`;
  return s;
}
