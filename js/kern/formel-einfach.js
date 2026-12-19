// formel-einfach.js – einfache Formeleingabe ohne LaTeX (reine Funktionen, mit JavaScriptCore testbar).
// Man schreibt die Formel in einer Zeile, wie man sie spricht – so wie im Formel-Editor einer Textverarbeitung:
//   U/I                    Bruch (Zähler und Nenner sind die Stücke direkt neben dem Schrägstrich); Brüche der
//                          obersten Ebene stehen in voller Größe (\dfrac)
//   (a+b)/(c+d)            Bruch; die Klammern um Zähler und Nenner verschwinden
//   x^2   10^-3   e^(j phi)   hoch            R_1   U_eff   x_(1,2)   tief
//   sqrt(x)  wurzel(x)     Wurzel             wurzel(3; x)            dritte Wurzel
//   alpha beta phi omega Omega pi …            griechische Buchstaben (oder das Zeichen selbst: α, Ω)
//   *  <=  >=  !=  ~=  +-  ->  =>  <=>  ...    ·  ≤  ≥  ≠  ≈  ±  →  ⇒  ⇔  …
//   sin cos tan ln log lim …                   aufrecht gesetzte Funktionen
//   vec(a)  dach(u)  komplex(Z)  quer(x)  abs(x)  punkt(x)     Vektorpfeil, Scheitelwert, komplex, Überstrich, Betrag
//   sum_(i=1)^n   int_a^b   inf / unendlich    Summe, Integral, ∞
//   "Text"                                     gewöhnlicher Text
// LaTeX bleibt erlaubt: Befehle mit \ und Gruppen in { } werden unverändert übernommen.
//   einfachZuLatex(text) → LaTeX          EINFACH_KNOEPFE (id → Baustein mit ‸ für die Lücken)
//   fuegeEinfachEin(text, von, bis, baustein) → { text, marke }      einfachTabZiel(text, marke)

const GRIECHISCH = {
  alpha: '\\alpha', beta: '\\beta', gamma: '\\gamma', delta: '\\delta', epsilon: '\\varepsilon', zeta: '\\zeta', eta: '\\eta',
  theta: '\\vartheta', vartheta: '\\vartheta', iota: '\\iota', kappa: '\\kappa', lambda: '\\lambda', mu: '\\mu', my: '\\mu',
  nu: '\\nu', ny: '\\nu', xi: '\\xi', pi: '\\pi', rho: '\\rho', sigma: '\\sigma', tau: '\\tau', phi: '\\varphi',
  varphi: '\\varphi', chi: '\\chi', psi: '\\psi', omega: '\\omega',
  Gamma: '\\Gamma', Delta: '\\Delta', Theta: '\\Theta', Lambda: '\\Lambda', Xi: '\\Xi', Pi: '\\Pi', Sigma: '\\Sigma',
  Phi: '\\Phi', Psi: '\\Psi', Omega: '\\Omega', Ohm: '\\Omega', ohm: '\\Omega',
};
const ZEICHEN = {
  inf: '\\infty', unendlich: '\\infty', infini: '\\infty', infinity: '\\infty', oo: '\\infty',
  sum: '\\sum', summe: '\\sum', somme: '\\sum', int: '\\int', integral: '\\int', prod: '\\prod', produkt: '\\prod',
  grad: '^{\\circ}', partial: '\\partial', nabla: '\\nabla',
};
const FUNKTIONEN = new Set(['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'lg',
  'exp', 'lim', 'min', 'max', 'det', 'arg']);
// Funktionen mit Klammer: Name → (Argumente) → LaTeX
const MIT_KLAMMER = {
  sqrt: (a) => (a.length > 1 ? `\\sqrt[${a[0]}]{${a[1]}}` : `\\sqrt{${a[0]}}`),
  vec: (a) => `\\vec{${a[0]}}`,
  dach: (a) => `\\hat{${a[0]}}`,
  komplex: (a) => `\\underline{${a[0]}}`,
  quer: (a) => `\\overline{${a[0]}}`,
  abs: (a) => `\\left|${a[0]}\\right|`,
  punkt: (a) => `\\dot{${a[0]}}`,
};
const GLEICH = {
  wurzel: 'sqrt', Wurzel: 'sqrt', racine: 'sqrt', root: 'sqrt', nwurzel: 'sqrt', vektor: 'vec', Vektor: 'vec', vecteur: 'vec',
  hat: 'dach', scheitel: 'dach', unter: 'komplex', complex: 'komplex', complexe: 'komplex', bar: 'quer', strich: 'quer',
  betrag: 'abs', Betrag: 'abs', dot: 'punkt',
};
const OPERATOREN = [
  ['<=>', '\\Leftrightarrow'], ['...', '\\dots'], ['<=', '\\leq'], ['>=', '\\geq'], ['!=', '\\neq'], ['<>', '\\neq'],
  ['~=', '\\approx'], ['~~', '\\approx'], ['+-', '\\pm'], ['-+', '\\mp'], ['->', '\\rightarrow'], ['=>', '\\Rightarrow'],
  ['=^', '\\entspricht'], ['*', '\\cdot'], ['%', '\\%'], ['&', '\\&'], ['#', '\\#'], ['$', '\\$'],
];
// Namen, die auch ohne Klammer ihr Argument nehmen (sqrt 2); alle anderen (bar, hat, dot …) sind ohne Klammer gewöhnliche Namen
const OHNE_KLAMMER = new Set(['sqrt']);
// Vorsätze, die mit dem folgenden Stück zusammengehören, auch über ein Leerzeichen (Delta U/Delta t, sin alpha/cos alpha)
const VORSATZ = new Set(['Delta', 'Δ', 'partial', '∂', 'nabla']);
// Befehle, die ihr Begrenzungszeichen mitnehmen (\left( … \right))
const BEGRENZER = new Set(['\\left', '\\right', '\\big', '\\Big', '\\bigg', '\\Bigg', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr']);
const textSicher = (v) => v.replace(/([%&#$_{}])/g, '\\$1');
const HOCH = new Set(['\\frac', '\\sqrt', '\\sum', '\\int', '\\prod', '\\hat', '\\vec', '\\overline', '\\underline']);

const istBuchstabe = (c) => /[A-Za-z]/.test(c);
const istZiffer = (c) => /[0-9]/.test(c);
const istFremdBuchstabe = (c) => c.charCodeAt(0) > 127 && /\p{L}/u.test(c);

/// zerlegt den Text in Stücke { a: 'zahl' | 'name' | 'latex' | 'roh' | 'text' | 'auf' | 'zu' | 'leer' | 'op', v }
function zerlege(text) {
  const z = Array.from(String(text || ''));
  const t = [];
  for (let i = 0; i < z.length;) {
    const c = z[i];
    if (/\s/.test(c)) {
      while (i < z.length && /\s/.test(z[i])) i++;
      t.push({ a: 'leer', v: ' ' });
    } else if (istZiffer(c)) {
      let j = i;
      while (j < z.length && (istZiffer(z[j]) || ((z[j] === ',' || z[j] === '.') && istZiffer(z[j + 1] || '') && j > i))) j++;
      t.push({ a: 'zahl', v: z.slice(i, j).join('') });
      i = j;
    } else if (istBuchstabe(c)) {
      let j = i;
      while (j < z.length && istBuchstabe(z[j])) j++;
      t.push({ a: 'name', v: z.slice(i, j).join('') });
      i = j;
    } else if (c === '\\') {
      let j = i + 1;
      if (j < z.length && istBuchstabe(z[j])) { while (j < z.length && istBuchstabe(z[j])) j++; } else if (j < z.length) j++;
      let v = z.slice(i, j).join('');
      if (BEGRENZER.has(v) && j < z.length && !/\s/.test(z[j])) {
        // das Begrenzungszeichen gehört zum Befehl: \left(  \right]  \left\{  \left.
        if (z[j] === '\\') { let m = j + 1; if (m < z.length && istBuchstabe(z[m])) { while (m < z.length && istBuchstabe(z[m])) m++; } else if (m < z.length) m++; v += z.slice(j, m).join(''); j = m; }
        else { v += z[j]; j++; }
        t.push({ a: 'latex', v, fertig: true });
      } else t.push({ a: 'latex', v });
      i = j;
    } else if (c === '{') {
      // Gruppe in geschweiften Klammern: unverändert (LaTeX)
      let tiefe = 0, j = i;
      for (; j < z.length; j++) {
        if (z[j] === '\\') { j++; continue; }
        if (z[j] === '{') tiefe++;
        else if (z[j] === '}' && --tiefe === 0) { j++; break; }
      }
      t.push({ a: 'roh', v: z.slice(i, j).join('') });
      i = j;
    } else if (c === '"' || c === '„' || c === '“') {
      let j = i + 1;
      while (j < z.length && !/["“”]/.test(z[j])) j++;
      t.push({ a: 'text', v: z.slice(i + 1, j).join('') });
      i = Math.min(z.length, j + 1);
    } else if (c === '(' || c === '[') {
      t.push({ a: 'auf', v: c });
      i++;
    } else if (c === ')' || c === ']') {
      t.push({ a: 'zu', v: c });
      i++;
    } else if (c === '√') {
      t.push({ a: 'name', v: 'sqrt' });
      i++;
    } else if (istFremdBuchstabe(c)) {
      t.push({ a: 'name', v: c, fremd: true });
      i++;
    } else {
      const rest = z.slice(i, i + 3).join('');
      const op = OPERATOREN.find(([k]) => rest.startsWith(k));
      if (op) { t.push({ a: 'op', v: op[0], l: op[1] }); i += op[0].length; } else { t.push({ a: 'op', v: c, l: c }); i++; }
    }
  }
  return t;
}

/// hängt Stücke aneinander; nach einem Befehl aus Buchstaben trennt ein Leerzeichen den folgenden Buchstaben
function fuege(teile) {
  let s = '';
  for (const x of teile) {
    if (!x) continue;
    if (/\\[A-Za-z]+$/.test(s) && /^[A-Za-z0-9]/.test(x)) s += ' ';
    s += x;
  }
  return s;
}

const istHoch = (latex) => { for (const b of HOCH) if (latex.includes(b)) return true; return false; };

/// setzt den Text der einfachen Eingabe in LaTeX um
export function einfachZuLatex(text) {
  const t = zerlege(text);
  let i = 0;
  const schau = () => t[i];
  const beginntFaktor = (x) => !!x && (x.a === 'zahl' || x.a === 'name' || x.a === 'latex' || x.a === 'roh' || x.a === 'text' || x.a === 'auf');

  function name(v, fremd) {
    if (fremd) return v;
    if (GRIECHISCH[v]) return GRIECHISCH[v];
    if (ZEICHEN[v]) return ZEICHEN[v];
    if (FUNKTIONEN.has(v)) return '\\' + v;
    const m = /^([pnumkMGT]?)(Ohm|ohm)$/.exec(v);
    if (m) return (m[1] === 'u' ? '\\mu ' : m[1]) + '\\Omega';
    return v;
  }

  /// Inhalt einer Klammer bis zur schließenden; trenner ';' teilt in mehrere Stücke. → { teile: [latex], zu: boolean }
  function klammerInhalt() {
    const teile = [];
    for (;;) {
      teile.push(folge(true).trim());
      const x = schau();
      if (x && x.a === 'op' && x.v === ';') { i++; continue; }
      break;
    }
    const x = schau();
    const zu = !!x && x.a === 'zu';
    if (zu) i++;
    return { teile, zu, zeichen: zu ? x.v : '' };
  }

  /// Argument hinter ^ oder _ (ohne die Klammern einer Gruppe)
  function stellung(tief) {
    const x = schau();
    if (!x) return '';
    if (x.a === 'auf') {
      i++;
      const k = klammerInhalt();
      return k.teile.join(';');
    }
    if (x.a === 'roh') { i++; return x.v.slice(1, x.v.endsWith('}') ? -1 : undefined); }
    let vor = '';
    if (!tief && x.a === 'op' && (x.v === '-' || x.v === '+') && t[i + 1] && ['zahl', 'name', 'auf', 'latex', 'roh'].includes(t[i + 1].a)) { vor = x.v; i++; }
    const y = schau();
    if (!y) return vor;
    if (vor && y.a === 'auf') {
      // e^-(t/tau): die Klammer bleibt nur, wenn in ihr eine Summe steht
      i++;
      const k = klammerInhalt();
      const innen = k.teile.join(';');
      let flach = innen, davor;
      do { davor = flach; flach = flach.replace(/\{[^{}]*\}/g, ''); } while (flach !== davor);
      return vor + (/[+\-=<>;]/.test(flach) ? `(${innen})` : innen);
    }
    if (vor && y.a === 'roh') { i++; return vor + y.v.slice(1, y.v.endsWith('}') ? -1 : undefined); }
    if (tief) {
      // Index: alle Buchstaben und Ziffern direkt dahinter (U_eff, U_L1, x_12, U_alpha1); Summen- und Integralzeichen
      // gibt es im Index nicht (R_int, P_sum bleiben Buchstaben)
      const stuecke = [];
      while (schau() && (schau().a === 'zahl' || schau().a === 'name')) {
        const s = t[i++];
        const allein = stuecke.length === 0 && !(t[i] && (t[i].a === 'zahl' || t[i].a === 'name'));
        if (s.a !== 'name' || s.fremd) stuecke.push(s.v);
        else if (GRIECHISCH[s.v]) stuecke.push(GRIECHISCH[s.v]);
        else if (allein && !ZEICHEN[s.v]) stuecke.push(name(s.v, false));
        else stuecke.push(s.v);
      }
      if (stuecke.length) return fuege(stuecke);
    }
    if (y.a === 'zahl') { i++; return vor + y.v; }
    if (y.a === 'name') { i++; return vor + name(y.v, y.fremd); }
    if (y.a === 'latex') {
      // ein Befehl nimmt seine Argumente mit: U_\mathrm{eff}, x^\frac{1}{2}
      i++;
      let l = y.v;
      while (!y.fertig && schau() && schau().a === 'roh') l += t[i++].v;
      return vor + l;
    }
    return vor;
  }

  /// ein Faktor: Zahl, Name, Klammer, Befehl … samt Hoch- und Tiefstellung. → { l: LaTeX, gruppe: Inhalt einer reinen Klammer | null }
  function faktor() {
    const x = t[i++];
    let l = '', gruppe = null;
    if (x.a === 'zahl') l = x.v;
    else if (x.a === 'text') l = `\\text{${textSicher(x.v)}}`;
    else if (x.a === 'roh') l = x.v;
    else if (x.a === 'latex') {
      l = x.v;
      // Argumente des Befehls unverändert: [..] und {..}
      while (!x.fertig && schau() && (schau().a === 'roh' || (schau().a === 'auf' && schau().v === '[' && x.v === '\\sqrt'))) {
        const y = t[i++];
        if (y.a === 'roh') { l += y.v; continue; }
        const k = klammerInhalt();
        l += '[' + k.teile.join(';') + (k.zu ? ']' : '');
      }
    } else if (x.a === 'auf') {
      const k = klammerInhalt();
      const innen = k.teile.join(';');
      const zu = k.zeichen || (x.v === '(' ? ')' : ']');
      if (!k.zu) l = x.v + innen;
      else {
        l = istHoch(innen) ? `\\left${x.v}${innen}\\right${zu}` : x.v + innen + zu;
        if (x.v === '(' && zu === ')') gruppe = innen;
      }
    } else {
      // Name
      const kern = GLEICH[x.v] || x.v;
      const fn = !x.fremd && MIT_KLAMMER[kern];
      const y = schau();
      const mitKlammer = !!y && y.a === 'auf' && y.v === '(';
      if (fn && (mitKlammer || OHNE_KLAMMER.has(kern))) {
        if (mitKlammer) {
          i++;
          const k = klammerInhalt();
          l = fn(k.teile);
        } else {
          // ohne Klammer: das nächste Stück ist das Argument (sqrt 2)
          const merk = i;
          while (schau() && schau().a === 'leer') i++;
          if (beginntFaktor(schau())) l = fn([faktor().l]); else { i = merk; l = fn(['']); }
        }
      } else {
        l = name(x.v, x.fremd);
      }
    }
    // Hoch- und Tiefstellung; eine zweite derselben Art (x^2^3, x^2°) braucht eine Gruppe, sonst ist das LaTeX ungültig
    let hatGruppe = gruppe !== null;
    const benutzt = { '^': false, _: false };
    for (;;) {
      const y = schau();
      if (!y || y.a !== 'op') break;
      if (y.v === '°') {
        if (!benutzt['^']) break;
        i++;
        l = `{${l}}^{\\circ}`;
        benutzt._ = false;
        continue;
      }
      if (y.v !== '^' && y.v !== '_') break;
      i++;
      if (benutzt[y.v]) { l = `{${l}}`; benutzt['^'] = false; benutzt._ = false; }
      benutzt[y.v] = true;
      l += `${y.v}{${stellung(y.v === '_')}}`;
      hatGruppe = false;
    }
    const vorsatz = x.a === 'name' && !benutzt['^'] && !benutzt._ && (VORSATZ.has(x.v) || (!x.fremd && FUNKTIONEN.has(x.v)));
    return { l, gruppe: hatGruppe ? gruppe : null, vorsatz };
  }

  /// Operand eines Bruchs: alle Faktoren, die ohne Lücke aufeinander folgen
  function operand() {
    const f = [];
    while (beginntFaktor(schau())) {
      const g = faktor();
      f.push(g);
      // Delta U, sin alpha: der Vorsatz gehört zum nächsten Stück
      if (g.vorsatz && schau() && schau().a === 'leer' && beginntFaktor(t[i + 1])) { i++; f.push({ l: ' ', gruppe: null }); }
    }
    return { operand: true, l: fuege(f.map((x) => x.l)).replace(/ +/g, ' '), gruppe: f.length === 1 ? f[0].gruppe : null };
  }

  /// Folge bis zum Ende (oder in einer Klammer bis zur schließenden bzw. zum Strichpunkt)
  function folge(inKlammer) {
    const aus = [];        // Zeichenketten und Operanden
    for (;;) {
      const x = schau();
      if (!x) break;
      if (x.a === 'zu') { if (inKlammer) break; aus.push(x.v); i++; continue; }
      if (x.a === 'leer') { aus.push(' '); i++; continue; }
      if (x.a === 'op') {
        if (x.v === ';' && inKlammer) break;
        if (x.v === '/') {
          // Bruch: Zähler = Operand davor, Nenner = Operand danach (Leerzeichen um den Schrägstrich stören nicht)
          let n = aus.length - 1;
          while (n >= 0 && aus[n] === ' ') n--;
          const merk = i;
          i++;
          while (schau() && schau().a === 'leer') i++;
          if (n >= 0 && aus[n].operand && beginntFaktor(schau())) {
            const zaehler = aus[n], nenner = operand();
            aus.length = n;
            aus.push({ operand: true, l: `\\frac{${zaehler.gruppe !== null ? zaehler.gruppe : zaehler.l}}{${nenner.gruppe !== null ? nenner.gruppe : nenner.l}}`, gruppe: null });
            continue;
          }
          i = merk + 1;
          aus.push('/');
          continue;
        }
        if (x.v === '^' || x.v === '_') { i++; aus.push(`{}${x.v}{${stellung(x.v === '_')}}`); continue; }
        aus.push(x.l);
        i++;
        continue;
      }
      aus.push(operand());
    }
    return fuege(aus.map((x) => (typeof x === 'string' ? x : x.l)));
  }

  return grosseBrueche(folge(false).replace(/[ \t]+/g, ' ').trim());
}

/// Brüche der obersten Ebene in voller Größe (\dfrac), wie im Formel-Editor; in Exponenten, Indizes, Wurzeln und
/// innerhalb anderer Brüche bleiben sie klein (\frac)
function grosseBrueche(latex) {
  let aus = '', tiefe = 0;
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === '\\') {
      if (tiefe === 0 && latex.startsWith('\\frac{', i)) { aus += '\\dfrac'; i += 4; continue; }
      aus += c + (latex[i + 1] || '');
      i++;
      continue;
    }
    if (c === '{') tiefe++;
    else if (c === '}') tiefe = Math.max(0, tiefe - 1);
    aus += c;
  }
  return aus;
}

/// Bausteine der Knopfleiste für die einfache Eingabe; ‸ = Lücke (die erste nimmt die Auswahl auf)
export const EINFACH_KNOEPFE = {
  bruch: '(‸)/(‸)', wurzel: 'sqrt(‸)', nwurzel: 'wurzel(‸; ‸)', hoch: '^', tief: '_', vektor: 'vec(‸)', dach: 'dach(‸)',
  unterstrich: 'komplex(‸)', grad: '°', ohm: 'Ω', mal: '·', entspricht: '≙', ungefaehr: '≈', winkel: '∠', plusminus: '±',
  unendlich: '∞', summe: 'sum_(‸)^(‸) ', integral: 'int_(‸)^(‸) ',
};

/// fügt einen Baustein an der Schreibmarke (Auswahl von … bis) ein → { text, marke }
export function fuegeEinfachEin(text, von, bis, baustein) {
  text = String(text || '');
  von = Math.max(0, Math.min(text.length, von));
  bis = Math.max(von, Math.min(text.length, bis));
  const auswahl = text.slice(von, bis);
  const stuecke = String(baustein).split('‸');
  let g, marke;
  if (stuecke.length === 1) { g = auswahl + stuecke[0]; marke = g.length; }
  else {
    g = stuecke[0] + auswahl + stuecke[1];
    // mit Auswahl steht die Marke in der nächsten Lücke (sonst hinter dem Baustein), ohne Auswahl in der ersten
    marke = auswahl ? (stuecke.length > 2 ? g.length : stuecke[0].length + auswahl.length + stuecke[1].length) : stuecke[0].length;
    for (let n = 2; n < stuecke.length; n++) g += stuecke[n];
  }
  return { text: text.slice(0, von) + g + text.slice(bis), marke: von + marke };
}

/// Ziel der Tab-Taste: in die nächste leere Klammer hinter der Marke, sonst hinter die nächste schließende; -1 = nichts
export function einfachTabZiel(text, marke) {
  text = String(text || '');
  for (let p = marke; p + 1 < text.length; p++) {
    if ((text[p] === '(' && text[p + 1] === ')') || (text[p] === ';' && text[p + 1] === ' ' && text[p + 2] === ')')) {
      const ziel = text[p] === '(' ? p + 1 : p + 2;
      if (ziel > marke) return ziel;
    }
  }
  if (text[marke] === ')') return marke + 1;
  return -1;
}
