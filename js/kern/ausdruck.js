// ausdruck.js – Funktionsterme lesen, ableiten und in schnelle Funktionen übersetzen (ohne DOM, testbar mit
// JavaScriptCore). Übernommen aus temmchen/fx991 (js/werkzeuge/expression.js, MIT, © Tom Bleyer), dort aus RPN42;
// angepasst: deutsche Namen der Schnittstelle, Fehler mit Sprachschlüssel (Texte in js/sprachen/diagramm.js),
// ohne Gammafunktion und Fakultät, ohne Swift-Textausgabe.
//
// Zwei Modi:
//   'graph'  – einbuchstabige Variablen, implizite Multiplikation („2ax“ = 2·a·x, „sin2x“ = sin(2x), „ln|x|“),
//              Ableitungen f'(x) benutzerdefinierter Funktionen
//   'formel' – mehrbuchstabige Namen wie „U_R“ oder „X_L“ (für Eingabefelder und Formeln)
// Dezimalkomma zwischen Ziffern ist erlaubt („3,5“); mehrere Argumente trennt „;“ (max(1; 2)).
//
// Knoten: {k:'num', v} {k:'v', n} {k:'neg', a} {k:'add'|'sub'|'mul'|'div'|'pow', a, b}
//         {k:'fn', f, args:[…]} {k:'user', n, o (Ableitungsordnung), a} {k:'nd', a} (numerische Ableitung)
//
// Schnittstelle:
//   liesTerm(text, modus?, nutzerFunktionen?) → Knoten          (wirft AusdruckFehler)
//   funktion(text, { variable = 'x', parameter?, winkel = 1 }) → f(x)   (Term direkt als Funktion)
//   uebersetze(knoten, { variable, parameter, aufloeser }) → f(x)
//   ableitung(knoten, v), vereinfache(knoten), mitWinkel(knoten, faktor), variablen(knoten), alsText(knoten)
//   wertVon(text, winkel = 1) → Zahl                           (konstanter Ausdruck, z. B. „2π“, „sqrt(2)/2“)
//   Parameter (Werte von Schiebereglern), numerischeAbleitung(f, x), realPow, wurzelN

export class AusdruckFehler extends Error {
  /// schluessel: Sprachschlüssel 'ausdruck.…'; werte: Platzhalter {0}, {1}; text: deutscher Text (Ersatz)
  constructor(schluessel, text, ...werte) {
    super(text);
    this.name = 'AusdruckFehler';
    this.schluessel = schluessel;
    this.werte = werte;
  }
}

const fehler = {
  zahl: (s) => new AusdruckFehler('ausdruck.zahl', `Ungültige Zahl „${s}“`, s),
  zeichen: (c) => new AusdruckFehler('ausdruck.zeichen', `Unbekanntes Zeichen „${c}“`, c),
  klammerZu: () => new AusdruckFehler('ausdruck.klammerZu', 'Eine „)“ fehlt'),
  klammerAuf: () => new AusdruckFehler('ausdruck.klammerAuf', 'Eine „(“ fehlt'),
  erwartet: (c) => new AusdruckFehler('ausdruck.erwartet', `„${c}“ erwartet`, c),
  unvollstaendig: () => new AusdruckFehler('ausdruck.unvollstaendig', 'Ausdruck unvollständig'),
  betrag: () => new AusdruckFehler('ausdruck.betrag', 'Betragsstrich „|“ fehlt'),
  unerwartet: (c) => new AusdruckFehler('ausdruck.unerwartet', `Unerwartetes Zeichen „${c}“`, c),
  argumente: (f, n) => new AusdruckFehler('ausdruck.argumente', `${f} erwartet ${n} Argument(e)`, f, n),
  leer: () => new AusdruckFehler('ausdruck.leer', 'Leerer Ausdruck'),
  gleich: () => new AusdruckFehler('ausdruck.gleich', 'Kein „=“ im Term'),
  variable: (n) => new AusdruckFehler('ausdruck.variable', `Unbekannte Variable „${n}“`, n),
  funktion: (n) => new AusdruckFehler('ausdruck.funktion', `Unbekannte Funktion „${n}“`, n),
};

// MARK: Zahlverhalten wie im Original (C/Swift)

/// pow mit den Sonderfällen von C: pow(1, y) = 1 und pow(−1, ±∞) = 1 (JS liefert NaN)
function cPow(a, b) {
  if (a === 1) return 1;
  if (a === -1 && (b === Infinity || b === -Infinity)) return 1;
  return Math.pow(a, b);
}

/// Rundung halb von 0 weg
function rundeWeg(x) { return Math.sign(x) * Math.round(Math.abs(x)); }
function ganz(v) { return Math.trunc(v) === v; }
function smin(x, y) { return y < x ? y : x; }
function smax(x, y) { return y >= x ? y : x; }

// MARK: Eingebaute Funktionen

function ohneProto(obj) { return Object.freeze(Object.assign(Object.create(null), obj)); }

/// Name → eingebaute Funktion
const EINGEBAUT = ohneProto({
  sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot',
  asin: 'asin', arcsin: 'asin', acos: 'acos', arccos: 'acos',
  atan: 'atan', arctan: 'atan', acot: 'acot', arccot: 'acot',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
  asinh: 'asinh', arsinh: 'asinh', arcsinh: 'asinh',
  acosh: 'acosh', arcosh: 'acosh', arccosh: 'acosh',
  atanh: 'atanh', artanh: 'atanh', arctanh: 'atanh',
  ln: 'ln', log: 'log', lg: 'log', ld: 'ld', lb: 'ld', exp: 'exp',
  sqrt: 'sqrt', wurzel: 'sqrt', cbrt: 'cbrt', root: 'root', nroot: 'root',
  abs: 'abs', betrag: 'abs', sign: 'sign', sgn: 'sign', signum: 'sign',
  floor: 'floor', ceil: 'ceil', round: 'round', frac: 'frac', trunc: 'trunc',
  min: 'min', max: 'max', mod: 'mod', step: 'step', heaviside: 'step',
});

const NAMEN_NACH_LAENGE = Object.keys(EINGEBAUT).sort((x, y) => y.length - x.length).map((k) => [k, EINGEBAUT[k]]);
const UMKEHR = ohneProto({ sin: 'asin', cos: 'acos', tan: 'atan', cot: 'acot', sinh: 'asinh', cosh: 'acosh', tanh: 'atanh' });

// MARK: Knoten

export const N = {
  num: (v) => ({ k: 'num', v }),
  v: (n) => ({ k: 'v', n }),
  neg: (a) => ({ k: 'neg', a }),
  add: (a, b) => ({ k: 'add', a, b }),
  sub: (a, b) => ({ k: 'sub', a, b }),
  mul: (a, b) => ({ k: 'mul', a, b }),
  div: (a, b) => ({ k: 'div', a, b }),
  pow: (a, b) => ({ k: 'pow', a, b }),
  fn: (f, args) => ({ k: 'fn', f, args }),
  user: (n, o, a) => ({ k: 'user', n, o, a }),
  nd: (a) => ({ k: 'nd', a }),
};

const istNull = (n) => n.k === 'num' && n.v === 0;
const istEins = (n) => n.k === 'num' && n.v === 1;

/// voll geklammerte Textform (für Vergleiche und Fehlersuche)
export function alsText(n) {
  switch (n.k) {
    case 'num': return (n.v === rundeWeg(n.v) && Math.abs(n.v) < 1e15) ? String(Math.trunc(n.v) || 0) : String(n.v);
    case 'v': return n.n;
    case 'neg': return `(-${alsText(n.a)})`;
    case 'add': return `(${alsText(n.a)}+${alsText(n.b)})`;
    case 'sub': return `(${alsText(n.a)}-${alsText(n.b)})`;
    case 'mul': return `(${alsText(n.a)}*${alsText(n.b)})`;
    case 'div': return `(${alsText(n.a)}/${alsText(n.b)})`;
    case 'pow': return `(${alsText(n.a)}^${alsText(n.b)})`;
    case 'fn': return `${n.f}(${n.args.map(alsText).join(';')})`;
    case 'user': return `${n.n}${"'".repeat(n.o)}(${alsText(n.a)})`;
    case 'nd': return `nd(${alsText(n.a)})`;
    default: return '?';
  }
}

/// enthält der Term die Variable (eine numerische Ableitung hängt immer von ihr ab)?
export function enthaelt(n, v) {
  switch (n.k) {
    case 'num': return false;
    case 'v': return n.n === v;
    case 'neg': return enthaelt(n.a, v);
    case 'add': case 'sub': case 'mul': case 'div': case 'pow': return enthaelt(n.a, v) || enthaelt(n.b, v);
    case 'fn': return n.args.some((a) => enthaelt(a, v));
    case 'user': return enthaelt(n.a, v);
    case 'nd': return true;
    default: return false;
  }
}

/// alle Variablennamen in Reihenfolge des ersten Auftretens
export function variablen(knoten) {
  const aus = [];
  const geh = (n) => {
    switch (n.k) {
      case 'v': if (!aus.includes(n.n)) aus.push(n.n); break;
      case 'neg': case 'nd': case 'user': geh(n.a); break;
      case 'add': case 'sub': case 'mul': case 'div': case 'pow': geh(n.a); geh(n.b); break;
      case 'fn': n.args.forEach(geh); break;
      default: break;
    }
  };
  geh(knoten);
  return aus;
}

// MARK: Zerleger

const HOCH = ohneProto({ '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' });
const SEGMENTE = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function zeichenListe(s) {
  if (/^[\u0000-˿]*$/.test(s) && !s.includes('\r\n')) return Array.from(s);
  if (SEGMENTE) return Array.from(SEGMENTE.segment(s), (x) => x.segment);
  return Array.from(s);
}

const ALPHA = /^\p{Alphabetic}/u;
const SYMBOLE = new Set(Array.from("+-*/^()|;,='°"));
const istZiffer = (c) => c !== undefined && c >= '0' && c <= '9';
function istBuchstabe(c) {
  if (c === undefined || c === 'π' || c === '√' || c === '∛' || c === '°') return false;
  return ALPHA.test(c);
}

/// Sonderzeichen vereinheitlichen: − · × ÷ : ² ³ [ ] { } … → Zeichenliste
function normiere(s) {
  const aus = [];
  const z = zeichenListe(s);
  let i = 0;
  while (i < z.length) {
    const c = z[i];
    if (HOCH[c] !== undefined) {
      let h = '';
      while (i < z.length && HOCH[z[i]] !== undefined) { h += HOCH[z[i]]; i++; }
      aus.push(...Array.from('^(' + h + ')'));
      continue;
    }
    switch (c) {
      case '−': case '–': case '—': aus.push('-'); break;
      case '·': case '×': case '⋅': case '∙': case '•': aus.push('*'); break;
      case '÷': case ':': aus.push('/'); break;
      case '[': case '{': aus.push('('); break;
      case ']': case '}': aus.push(')'); break;
      case '’': case '′': case '`': case '´': aus.push("'"); break;
      case '*':
        if (i + 1 < z.length && z[i + 1] === '*') { aus.push('^'); i++; } else aus.push('*');
        break;
      default: aus.push(c);
    }
    i++;
  }
  return aus;
}

/// zerlegt den Text in Bausteine {t:'num',v} {t:'id',s} {t:'fn',b} {t:'user',s} {t:'const',v} {t:'sym',c}
export function zerlege(text, modus = 'graph', nutzerFunktionen = new Set()) {
  const ch = normiere(text === null || text === undefined ? '' : String(text));
  const n = ch.length;
  const toks = [];
  let i = 0;
  const nutzer = Array.from(nutzerFunktionen || [], (s) => [s, zeichenListe(s).length]).sort((x, y) => y[1] - x[1]);
  const naechstes = (j) => { let k = j; while (k < n && ch[k] === ' ') k++; return k < n ? ch[k] : null; };

  while (i < n) {
    const c = ch[i];
    if (c === ' ' || c === '\t' || c === '\n') { i++; continue; }

    // Zahl: 12  3.5  3,5  .5  1.2e-3  2E6
    if (istZiffer(c) || (c === '.' && i + 1 < n && istZiffer(ch[i + 1]))) {
      let s = '';
      while (i < n && istZiffer(ch[i])) { s += ch[i]; i++; }
      if (i < n && (ch[i] === '.' || (ch[i] === ',' && i + 1 < n && istZiffer(ch[i + 1]) && s !== ''))) {
        if (ch[i] === '.' || (i + 1 < n && istZiffer(ch[i + 1]))) {
          s += '.';
          i++;
          while (i < n && istZiffer(ch[i])) { s += ch[i]; i++; }
        }
      }
      if (i < n && (ch[i] === 'e' || ch[i] === 'E')) {
        let j = i + 1;
        let ex = 'e';
        if (j < n && (ch[j] === '+' || ch[j] === '-')) { ex += ch[j]; j++; }
        if (j < n && istZiffer(ch[j])) {
          while (j < n && istZiffer(ch[j])) { ex += ch[j]; j++; }
          s += ex;
          i = j;
        }
      }
      if (s.endsWith('.')) s += '0';
      if (s.startsWith('.')) s = '0' + s;
      const v = /^[0-9]+(\.[0-9]+)?(e[+-]?[0-9]+)?$/.test(s) ? Number(s) : NaN;
      if (Number.isNaN(v)) throw fehler.zahl(s);
      toks.push({ t: 'num', v });
      continue;
    }

    if (c === 'π') { toks.push({ t: 'const', v: Math.PI }); i++; continue; }
    if (c === '√') { toks.push({ t: 'fn', b: 'sqrt' }); i++; continue; }
    if (c === '∛') { toks.push({ t: 'fn', b: 'cbrt' }); i++; continue; }
    if (c === '∞') { toks.push({ t: 'num', v: Infinity }); i++; continue; }

    if (istBuchstabe(c) || (modus === 'formel' && c === '_')) {
      if (modus === 'formel') {
        let j = i;
        while (j < n && (istBuchstabe(ch[j]) || istZiffer(ch[j]) || ch[j] === '_')) j++;
        const wort = ch.slice(i, j).join('');
        i = j;
        const b = EINGEBAUT[wort.toLowerCase()];
        if (b !== undefined && naechstes(j) === '(') toks.push({ t: 'fn', b });
        else if (wort === 'pi' || wort === 'PI') toks.push({ t: 'const', v: Math.PI });
        else if (wort === 'e') toks.push({ t: 'const', v: Math.E });
        else toks.push({ t: 'id', s: wort });
        continue;
      }
      // Graph-Modus: 1) benutzerdefinierte Funktion vor ( oder '
      let gefunden = false;
      for (const [name, len] of nutzer) {
        if (i + len <= n && ch.slice(i, i + len).join('') === name) {
          const nach = naechstes(i + len);
          if (nach === '(' || nach === "'") { toks.push({ t: 'user', s: name }); i += len; gefunden = true; break; }
        }
      }
      if (gefunden) continue;
      // 2) längster eingebauter Funktionsname
      for (const [name, b] of NAMEN_NACH_LAENGE) {
        if (name.length < 2) continue;
        if (i + name.length <= n && ch.slice(i, i + name.length).join('').toLowerCase() === name) {
          toks.push({ t: 'fn', b });
          i += name.length;
          gefunden = true;
          break;
        }
      }
      if (gefunden) continue;
      if (i + 2 <= n && ch.slice(i, i + 2).join('').toLowerCase() === 'pi') { toks.push({ t: 'const', v: Math.PI }); i += 2; continue; }
      // 3) einzelner Buchstabe; „e“ = Eulersche Zahl
      if (c === 'e') toks.push({ t: 'const', v: Math.E }); else toks.push({ t: 'id', s: c });
      i++;
      continue;
    }

    if (SYMBOLE.has(c)) { toks.push({ t: 'sym', c }); i++; continue; }
    throw fehler.zeichen(c);
  }
  return toks;
}

function bausteinText(tok) {
  switch (tok.t) {
    case 'num': return String(tok.v);
    case 'id': case 'user': return tok.s;
    case 'fn': return tok.b;
    case 'const': return tok.v === Math.PI ? 'π' : 'e';
    case 'sym': return tok.c;
    default: return '?';
  }
}

// MARK: Parser (rekursiver Abstieg)

const istSym = (tok, c) => tok !== undefined && tok !== null && tok.t === 'sym' && tok.c === c;

class Leser {
  constructor(toks, modus) { this.t = toks; this.p = 0; this.betragTiefe = 0; this.modus = modus; }
  get blick() { return this.p < this.t.length ? this.t[this.p] : null; }
  sym(c) { return istSym(this.blick, c); }
  erwarte(c) {
    if (!this.sym(c)) throw (c === ')' ? fehler.klammerZu() : fehler.erwartet(c));
    this.p++;
  }

  ausdruck() {
    let l = this.term();
    for (;;) {
      if (this.sym('+')) { this.p++; l = N.add(l, this.term()); }
      else if (this.sym('-')) { this.p++; l = N.sub(l, this.term()); }
      else return l;
    }
  }

  beginntFaktor(mitFunktionen = true) {
    const tok = this.blick;
    if (tok === null) return false;
    switch (tok.t) {
      case 'num': case 'id': case 'const': return true;
      case 'fn': case 'user': return mitFunktionen;
      case 'sym': return tok.c === '(' || (tok.c === '|' && this.betragTiefe === 0);
      default: return false;
    }
  }

  term() {
    let l = this.vorzeichen();
    for (;;) {
      if (this.sym('*')) { this.p++; l = N.mul(l, this.vorzeichen()); }
      else if (this.sym('/')) { this.p++; l = N.div(l, this.vorzeichen()); }
      else if (this.beginntFaktor()) l = N.mul(l, this.potenz());
      else return l;
    }
  }

  vorzeichen() {
    if (this.sym('-')) {
      this.p++;
      const u = this.vorzeichen();
      return u.k === 'num' ? N.num(-u.v) : N.neg(u);
    }
    if (this.sym('+')) { this.p++; return this.vorzeichen(); }
    return this.potenz();
  }

  potenz() {
    const basis = this.nachgestellt();
    if (this.sym('^')) { this.p++; return N.pow(basis, this.vorzeichen()); }
    return basis;
  }

  nachgestellt() {
    let n = this.grund();
    while (this.sym('°')) { this.p++; n = N.fn('degsym', [n]); }
    return n;
  }

  grund() {
    if (this.p >= this.t.length) throw fehler.unvollstaendig();
    const tok = this.t[this.p];
    this.p++;
    switch (tok.t) {
      case 'num': case 'const': return N.num(tok.v);
      case 'id': return N.v(tok.s);
      case 'fn': return this.aufruf(tok.b);
      case 'user': {
        let ordnung = 0;
        while (this.sym("'")) { this.p++; ordnung++; }
        if (!this.sym('(')) throw fehler.erwartet('(');
        this.p++;
        const t = this.betragTiefe;
        this.betragTiefe = 0;
        const arg = this.ausdruck();
        this.betragTiefe = t;
        this.erwarte(')');
        return N.user(tok.s, ordnung, arg);
      }
      case 'sym': {
        if (tok.c === '(') {
          const t = this.betragTiefe;
          this.betragTiefe = 0;
          const e = this.ausdruck();
          this.betragTiefe = t;
          this.erwarte(')');
          return e;
        }
        if (tok.c === '|') {
          this.betragTiefe++;
          const e = this.ausdruck();
          if (!this.sym('|')) throw fehler.betrag();
          this.p++;
          this.betragTiefe--;
          return N.fn('abs', [e]);
        }
        if (tok.c === ')') throw fehler.klammerAuf();
        throw fehler.unerwartet(tok.c);
      }
      default: throw fehler.unerwartet(bausteinText(tok));
    }
  }

  aufruf(b) {
    // sin^2(x) oder sin^-1(x)
    let exponent = null;
    if (this.sym('^')) {
      this.p++;
      if (this.sym('-')) {
        this.p++;
        const a = this.grund();
        exponent = a.k === 'num' ? N.num(-a.v) : N.neg(a);
      } else exponent = this.grund();
    }
    let args;
    if (this.sym('(')) {
      this.p++;
      const t = this.betragTiefe;
      this.betragTiefe = 0;
      args = [this.ausdruck()];
      while (this.sym(';') || this.sym(',')) { this.p++; args.push(this.ausdruck()); }
      this.betragTiefe = t;
      this.erwarte(')');
    } else if (this.modus === 'formel') {
      if (this.p >= this.t.length) throw fehler.unvollstaendig();
      args = [this.potenz()];
    } else {
      // Argument ohne Klammern: sin 2x, ln x, sin x^2
      let arg;
      if (this.sym('-')) { this.p++; arg = N.neg(this.potenz()); } else arg = this.potenz();
      while (this.beginntFaktor(false)) arg = N.mul(arg, this.potenz());
      args = [arg];
    }
    let knoten = baueAufruf(b, args);
    if (exponent !== null) {
      const inv = UMKEHR[b];
      if (exponent.k === 'num' && exponent.v === -1 && inv !== undefined) knoten = baueAufruf(inv, args);
      else knoten = N.pow(knoten, exponent);
    }
    return knoten;
  }
}

function baueAufruf(b, args) {
  switch (b) {
    case 'log':
      if (args.length === 2) return N.div(N.fn('ln', [args[1]]), N.fn('ln', [args[0]]));   // log(b; x)
      if (args.length === 1) return N.fn('log', args);
      throw fehler.argumente('log', '1–2');
    case 'root':
      if (args.length === 2) return N.fn('root', args);   // root(x; n)
      throw fehler.argumente('root', 2);
    case 'min': case 'max': {
      if (args.length < 2) throw fehler.argumente(b, '≥ 2');
      let n = N.fn(b, [args[0], args[1]]);
      for (const a of args.slice(2)) n = N.fn(b, [n, a]);
      return n;
    }
    case 'mod':
      if (args.length !== 2) throw fehler.argumente('mod', 2);
      return N.fn('mod', args);
    default:
      if (args.length !== 1) throw fehler.argumente(b, 1);
      return N.fn(b, args);
  }
}

/// Term lesen → Knoten (wirft AusdruckFehler)
export function liesTerm(text, modus = 'graph', nutzerFunktionen = new Set()) {
  const toks = zerlege(text, modus, nutzerFunktionen);
  if (!toks.length) throw fehler.leer();
  const l = new Leser(toks, modus);
  const knoten = l.ausdruck();
  if (l.p < l.t.length) {
    const tok = l.t[l.p];
    if (istSym(tok, ')')) throw fehler.klammerAuf();
    if (istSym(tok, '=')) throw fehler.gleich();
    throw fehler.unerwartet(bausteinText(tok));
  }
  return knoten;
}

// MARK: Umformungen

/// Winkelmodus einarbeiten: faktor = 1 (Bogenmaß) oder π/180 (Grad)
export function mitWinkel(knoten, faktor) {
  const geh = (n) => {
    switch (n.k) {
      case 'num': case 'v': return n;
      case 'neg': return N.neg(geh(n.a));
      case 'add': case 'sub': case 'mul': case 'div': case 'pow': return { k: n.k, a: geh(n.a), b: geh(n.b) };
      case 'user': return N.user(n.n, n.o, geh(n.a));
      case 'nd': return N.nd(geh(n.a));
      case 'fn': {
        const a = n.args.map(geh);
        switch (n.f) {
          case 'degsym': return N.mul(a[0], N.num((Math.PI / 180) / faktor));
          case 'sin': case 'cos': case 'tan': case 'cot':
            return faktor === 1 ? N.fn(n.f, a) : N.fn(n.f, [N.mul(a[0], N.num(faktor))]);
          case 'asin': case 'acos': case 'atan': case 'acot':
            return faktor === 1 ? N.fn(n.f, a) : N.div(N.fn(n.f, a), N.num(faktor));
          default: return N.fn(n.f, a);
        }
      }
      default: return n;
    }
  };
  return geh(knoten);
}

export function vereinfache(n) {
  switch (n.k) {
    case 'num': case 'v': return n;
    case 'neg': {
      const s = vereinfache(n.a);
      if (s.k === 'num') return N.num(-s.v);
      if (s.k === 'neg') return s.a;
      return N.neg(s);
    }
    case 'add': {
      const x = vereinfache(n.a), y = vereinfache(n.b);
      if (x.k === 'num' && y.k === 'num') return N.num(x.v + y.v);
      if (istNull(x)) return y;
      if (istNull(y)) return x;
      if (y.k === 'neg') return N.sub(x, y.a);
      return N.add(x, y);
    }
    case 'sub': {
      const x = vereinfache(n.a), y = vereinfache(n.b);
      if (x.k === 'num' && y.k === 'num') return N.num(x.v - y.v);
      if (istNull(y)) return x;
      if (istNull(x)) return vereinfache(N.neg(y));
      if (y.k === 'neg') return N.add(x, y.a);
      return N.sub(x, y);
    }
    case 'mul': {
      const x = vereinfache(n.a), y = vereinfache(n.b);
      if (x.k === 'num' && y.k === 'num') return N.num(x.v * y.v);
      if (istNull(x) || istNull(y)) return N.num(0);
      if (istEins(x)) return y;
      if (istEins(y)) return x;
      if (x.k === 'num' && x.v === -1) return vereinfache(N.neg(y));
      if (y.k === 'num' && y.v === -1) return vereinfache(N.neg(x));
      if (x.k === 'num' && y.k === 'mul' && y.a.k === 'num') return N.mul(N.num(x.v * y.a.v), y.b);
      if (y.k === 'num' && x.k !== 'num') return N.mul(y, x);
      return N.mul(x, y);
    }
    case 'div': {
      const x = vereinfache(n.a), y = vereinfache(n.b);
      if (x.k === 'num' && y.k === 'num' && y.v !== 0) return N.num(x.v / y.v);
      if (istNull(x)) return N.num(0);
      if (istEins(y)) return x;
      return N.div(x, y);
    }
    case 'pow': {
      const x = vereinfache(n.a), y = vereinfache(n.b);
      if (x.k === 'num' && y.k === 'num') return N.num(cPow(x.v, y.v));
      if (istNull(y)) return N.num(1);
      if (istEins(y)) return x;
      if (istEins(x)) return N.num(1);
      return N.pow(x, y);
    }
    case 'fn': return N.fn(n.f, n.args.map(vereinfache));
    case 'user': return N.user(n.n, n.o, vereinfache(n.a));
    case 'nd': return N.nd(vereinfache(n.a));
    default: return n;
  }
}

function d(n, v) {
  switch (n.k) {
    case 'num': return N.num(0);
    case 'v': return N.num(n.n === v ? 1 : 0);
    case 'neg': return N.neg(d(n.a, v));
    case 'add': return N.add(d(n.a, v), d(n.b, v));
    case 'sub': return N.sub(d(n.a, v), d(n.b, v));
    case 'mul': {
      const a = n.a, b = n.b;
      if (!enthaelt(a, v)) return N.mul(a, d(b, v));
      if (!enthaelt(b, v)) return N.mul(d(a, v), b);
      return N.add(N.mul(d(a, v), b), N.mul(a, d(b, v)));
    }
    case 'div': {
      const a = n.a, b = n.b;
      if (!enthaelt(b, v)) return N.div(d(a, v), b);
      if (!enthaelt(a, v)) return N.neg(N.div(N.mul(a, d(b, v)), N.pow(b, N.num(2))));
      return N.div(N.sub(N.mul(d(a, v), b), N.mul(a, d(b, v))), N.pow(b, N.num(2)));
    }
    case 'pow': {
      const a = n.a, b = n.b;
      if (!enthaelt(b, v)) {
        if (!enthaelt(a, v)) return N.num(0);
        return N.mul(N.mul(b, N.pow(a, vereinfache(N.sub(b, N.num(1))))), d(a, v));
      }
      if (!enthaelt(a, v)) {
        if (a.k === 'num' && a.v === Math.E) return N.mul(n, d(b, v));
        return N.mul(N.mul(n, N.fn('ln', [a])), d(b, v));
      }
      return N.mul(n, N.add(N.mul(d(b, v), N.fn('ln', [a])), N.div(N.mul(b, d(a, v)), a)));
    }
    case 'user':
      if (!enthaelt(n.a, v)) return N.num(0);
      return N.mul(N.user(n.n, n.o + 1, n.a), d(n.a, v));
    case 'nd': return N.nd(n);
    case 'fn': {
      const args = n.args;
      if (!args.some((a) => enthaelt(a, v))) return N.num(0);
      const u = args[0];
      const du = d(u, v);
      const eins = N.num(1);
      let g;
      switch (n.f) {
        case 'sin': g = N.fn('cos', [u]); break;
        case 'cos': g = N.neg(N.fn('sin', [u])); break;
        case 'tan': g = N.div(eins, N.pow(N.fn('cos', [u]), N.num(2))); break;
        case 'cot': g = N.neg(N.div(eins, N.pow(N.fn('sin', [u]), N.num(2)))); break;
        case 'asin': g = N.div(eins, N.fn('sqrt', [N.sub(eins, N.pow(u, N.num(2)))])); break;
        case 'acos': g = N.neg(N.div(eins, N.fn('sqrt', [N.sub(eins, N.pow(u, N.num(2)))]))); break;
        case 'atan': g = N.div(eins, N.add(eins, N.pow(u, N.num(2)))); break;
        case 'acot': g = N.neg(N.div(eins, N.add(eins, N.pow(u, N.num(2))))); break;
        case 'sinh': g = N.fn('cosh', [u]); break;
        case 'cosh': g = N.fn('sinh', [u]); break;
        case 'tanh': g = N.div(eins, N.pow(N.fn('cosh', [u]), N.num(2))); break;
        case 'asinh': g = N.div(eins, N.fn('sqrt', [N.add(N.pow(u, N.num(2)), eins)])); break;
        case 'acosh': g = N.div(eins, N.fn('sqrt', [N.sub(N.pow(u, N.num(2)), eins)])); break;
        case 'atanh': g = N.div(eins, N.sub(eins, N.pow(u, N.num(2)))); break;
        case 'ln': g = N.div(eins, u); break;
        case 'log': g = N.div(eins, N.mul(u, N.num(Math.log(10)))); break;
        case 'ld': g = N.div(eins, N.mul(u, N.num(Math.log(2)))); break;
        case 'exp': g = N.fn('exp', [u]); break;
        case 'sqrt': g = N.div(eins, N.mul(N.num(2), N.fn('sqrt', [u]))); break;
        case 'cbrt': g = N.div(eins, N.mul(N.num(3), N.pow(N.fn('cbrt', [u]), N.num(2)))); break;
        case 'abs': g = N.fn('sign', [u]); break;
        case 'sign': case 'floor': case 'ceil': case 'round': case 'trunc': case 'step': return N.num(0);
        case 'frac': g = eins; break;
        case 'degsym': g = N.num(Math.PI / 180); break;
        case 'root':
          if (enthaelt(args[1], v)) return N.nd(n);
          g = N.div(n, N.mul(args[1], u));   // d/dx x^(1/n) = x^(1/n) / (n·x)
          break;
        case 'mod':
          return N.sub(du, N.mul(N.fn('floor', [N.div(args[0], args[1])]), d(args[1], v)));
        case 'min': case 'max': {
          const b = args[1], db = d(b, v);
          const s = N.mul(N.fn('sign', [N.sub(u, b)]), N.sub(du, db));
          return n.f === 'min' ? N.div(N.sub(N.add(du, db), s), N.num(2)) : N.div(N.add(N.add(du, db), s), N.num(2));
        }
        default: return N.nd(n);
      }
      return N.mul(g, du);
    }
    default: return N.num(0);
  }
}

/// symbolische Ableitung nach v (vereinfacht)
export function ableitung(knoten, v = 'x') { return vereinfache(d(knoten, v)); }

// MARK: Übersetzen in Funktionen

/// Werte von Parametern (Schieberegler); übersetzte Funktionen lesen über feste Plätze
export class Parameter {
  constructor() { this.plaetze = new Map(); this.werte = []; }
  platz(name, standard = 1) {
    const s = this.plaetze.get(name);
    if (s !== undefined) return s;
    this.plaetze.set(name, this.werte.length);
    this.werte.push(standard);
    return this.werte.length - 1;
  }
  setze(name, v) { this.werte[this.platz(name)] = v; }
  wert(name) { const s = this.plaetze.get(name); return s === undefined ? undefined : this.werte[s]; }
  namen() { return Array.from(this.plaetze.entries()).sort((a, b) => a[1] - b[1]).map((e) => e[0]); }
}

function eingebaut(b, fs) {
  const f = fs[0];
  switch (b) {
    case 'sin': return (x) => Math.sin(f(x));
    case 'cos': return (x) => Math.cos(f(x));
    case 'tan': return (x) => Math.tan(f(x));
    case 'cot': return (x) => 1 / Math.tan(f(x));
    case 'asin': return (x) => Math.asin(f(x));
    case 'acos': return (x) => Math.acos(f(x));
    case 'atan': return (x) => Math.atan(f(x));
    case 'acot': return (x) => Math.PI / 2 - Math.atan(f(x));
    case 'sinh': return (x) => Math.sinh(f(x));
    case 'cosh': return (x) => Math.cosh(f(x));
    case 'tanh': return (x) => Math.tanh(f(x));
    case 'asinh': return (x) => Math.asinh(f(x));
    case 'acosh': return (x) => Math.acosh(f(x));
    case 'atanh': return (x) => Math.atanh(f(x));
    case 'ln': return (x) => Math.log(f(x));
    case 'log': return (x) => Math.log10(f(x));
    case 'ld': return (x) => Math.log2(f(x));
    case 'exp': return (x) => Math.exp(f(x));
    case 'sqrt': return (x) => Math.sqrt(f(x));
    case 'cbrt': return (x) => Math.cbrt(f(x));
    case 'root': { const g = fs[1]; return (x) => wurzelN(f(x), g(x)); }
    case 'abs': return (x) => Math.abs(f(x));
    case 'sign': return (x) => { const v = f(x); return v > 0 ? 1 : (v < 0 ? -1 : (Number.isNaN(v) ? NaN : 0)); };
    case 'floor': return (x) => Math.floor(f(x));
    case 'ceil': return (x) => Math.ceil(f(x));
    case 'round': return (x) => rundeWeg(f(x));
    case 'trunc': return (x) => Math.trunc(f(x));
    case 'frac': return (x) => { const v = f(x); return v - Math.trunc(v); };
    case 'min': { const g = fs[1]; return (x) => { const a = f(x), c = g(x); return (Number.isNaN(a) || Number.isNaN(c)) ? NaN : smin(a, c); }; }
    case 'max': { const g = fs[1]; return (x) => { const a = f(x), c = g(x); return (Number.isNaN(a) || Number.isNaN(c)) ? NaN : smax(a, c); }; }
    case 'mod': { const g = fs[1]; return (x) => { const a = f(x), m = g(x); return a - m * Math.floor(a / m); }; }
    case 'step': return (x) => { const v = f(x); return Number.isNaN(v) ? NaN : (v >= 0 ? 1 : 0); };
    case 'degsym': return (x) => f(x) * Math.PI / 180;
    default: throw fehler.funktion(b);
  }
}

/// Knoten → Funktion f(x). opt: { variable = 'x', parameter: Parameter, aufloeser: { box(name, ordnung) → { f } } }
export function uebersetze(knoten, opt = {}) {
  const variable = opt.variable || 'x';
  const env = opt.parameter || null;
  const aufloeser = opt.aufloeser || null;
  const c = (n) => {
    switch (n.k) {
      case 'num': { const w = n.v; return () => w; }
      case 'v': {
        if (n.n === variable) return (x) => x;
        if (!env) throw fehler.variable(n.n);
        const s = env.platz(n.n);
        return () => env.werte[s];
      }
      case 'neg': { const fa = c(n.a); return (x) => -fa(x); }
      case 'add': { const fa = c(n.a), fb = c(n.b); return (x) => fa(x) + fb(x); }
      case 'sub': { const fa = c(n.a), fb = c(n.b); return (x) => fa(x) - fb(x); }
      case 'mul': {
        if (n.a.k === 'num') { const w = n.a.v, fb = c(n.b); return (x) => w * fb(x); }
        const fa = c(n.a), fb = c(n.b);
        return (x) => fa(x) * fb(x);
      }
      case 'div': { const fa = c(n.a), fb = c(n.b); return (x) => fa(x) / fb(x); }
      case 'pow': {
        if (n.b.k === 'num') {
          const e = n.b.v, fa = c(n.a);
          if (e === 2) return (x) => { const t = fa(x); return t * t; };
          if (e === 3) return (x) => { const t = fa(x); return t * t * t; };
          if (e === 0.5) return (x) => Math.sqrt(fa(x));
          if (ganz(e)) return (x) => cPow(fa(x), e);
          return (x) => realPow(fa(x), e);
        }
        if (n.a.k === 'num' && n.a.v === Math.E) { const fb = c(n.b); return (x) => Math.exp(fb(x)); }
        const fa = c(n.a), fb = c(n.b);
        return (x) => realPow(fa(x), fb(x));
      }
      case 'fn': return eingebaut(n.f, n.args.map(c));
      case 'user': {
        const box = aufloeser ? aufloeser.box(n.n, n.o) : null;
        if (!box) throw fehler.funktion(n.n);
        const fa = c(n.a);
        return (x) => box.f(fa(x));
      }
      case 'nd': { const fi = c(n.a); return (x) => numerischeAbleitung(fi, x); }
      default: throw new AusdruckFehler('ausdruck.ungueltig', 'Ungültiger Term');
    }
  };
  return c(knoten);
}

/// Term direkt als Funktion: opt { variable = 'x', parameter?, winkel = 1 (Bogenmaß) | π/180 (Grad) }
export function funktion(text, opt = {}) {
  let knoten = liesTerm(text, 'graph');
  if (opt.winkel && opt.winkel !== 1) knoten = mitWinkel(knoten, opt.winkel);
  return uebersetze(knoten, opt);
}

// MARK: Reelle Hilfen

/// Kettenbruch p/q (für reelle Wurzeln negativer Zahlen, z. B. x^(1/3)) → [p, q] | null
function kleinerBruch(x, maxNenner = 99) {
  if (!Number.isFinite(x) || !(Math.abs(x) < 1e9)) return null;
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0;
  let r = x;
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(r);
    const h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxNenner) break;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (Math.abs(h1 / k1 - x) < 1e-12 * smax(1, Math.abs(x))) return [Math.trunc(h1), Math.trunc(k1)];
    const rest = r - a;
    if (rest < 1e-15) break;
    r = 1 / rest;
  }
  return null;
}

export function realPow(a, b) {
  if (a >= 0 || ganz(b) || !Number.isFinite(a)) return cPow(a, b);
  const pq = kleinerBruch(b);
  if (pq !== null && pq[1] % 2 === 1) {
    const r = cPow(-a, b);
    return pq[0] % 2 === 0 ? r : -r;
  }
  return NaN;
}

/// n-te Wurzel (reell; ungerade n auch für negative x)
export function wurzelN(x, n) {
  if (n === 0 || !Number.isFinite(n)) return NaN;
  if (x >= 0) return cPow(x, 1 / n);
  if (ganz(n) && n % 2 !== 0) return -cPow(-x, 1 / n);
  return NaN;
}

/// Fünf-Punkte-Ableitung
export function numerischeAbleitung(f, x) {
  const h = 1e-3 * smax(1, Math.abs(x));
  return (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h);
}

/// konstanter Ausdruck („2π“, „sqrt(2)/2“, „1,5e-3“, „30°“) → Zahl; wirft AusdruckFehler
export function wertVon(text, winkel = 1) {
  const knoten = mitWinkel(liesTerm(text, 'formel'), winkel);
  const v = variablen(knoten);
  if (v.length) throw fehler.variable(v[0]);
  return uebersetze(knoten)(0);
}
