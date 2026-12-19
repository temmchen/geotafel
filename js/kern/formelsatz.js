// formelsatz.js – Anbindung an KaTeX (vendor/katex, lokal) und alle reinen Regeln des Formelsatzes (ohne DOM,
// mit JavaScriptCore testbar):
//   ladeKatex()                → Promise mit dem KaTeX-Modul (erst beim ersten Bedarf geladen)
//   katexOptionen(extra)       → Optionen für render/renderToString (throwOnError: false, Makros, nur HTML)
//   vorbereiteLatex(eingabe)   → Text, den KaTeX setzt: Unicode-Zeichen → Befehle, Dezimalkomma, imaginäre Einheit j,
//                                Einheiten nach Zahl + Leerzeichen und mehrbuchstabige Indizes aufrecht
//   mitPlatzhaltern(latex)     → leere Gerüst-Stellen als graues Kästchen (nur für die Vorschau)
//   KNOEPFE, GRIECHISCH        → Knopfleiste der Eingabe; fuegeGeruestEin(text, von, bis, geruest) → { text, marke }
//   naechsterPlatzhalter(text, ab), tabZiel(text, marke) → wohin die Tab-Taste die Schreibmarke setzt
//   fehlerText(meldung)        → { schluessel, werte } für eine freundliche, übersetzte Fehlermeldung
//   pfadBefehle(d)             → SVG-Pfad als Liste absoluter Befehle [['M', x, y], ['L', x, y], ['C', …], ['Z']]
//   flachPfad, kappePolygon    → Pfad in Streckenzüge zerlegen und an einem Rechteck abschneiden
//   grenzenListe(liste)        → Grenzen einer Zeichenliste [x0, y0, x1, y1] (in em)
//
// Zeichenliste (alles in em = Schriftgröße der Formel, Ursprung links oben, y nach unten):
//   { b, h, fehler?, teile: [
//       { a: 't', t: Text, f: Schriftfamilie, s: Schnitt ('normal' | 'italic'), w: Stärke ('400' | '700'), g: Größe,
//         x, y (Grundlinie), r: [x0, y0, x1, y1] (Kasten des Textes), c?: eigene Farbe },
//       { a: 'r', x, y, b, h, c? },                                    – Rechteck (Bruchstrich, Unterstrich)
//       { a: 'p', d: [['M', x, y], ['L', x, y], ['C', x1, y1, x2, y2, x, y], ['Q', x1, y1, x, y], ['Z']], c? } ] }

let katexVersprechen = null;

/// lädt KaTeX (ES-Modul aus vendor/katex) beim ersten Aufruf
export function ladeKatex() {
  if (!katexVersprechen) {
    katexVersprechen = import('../../vendor/katex/katex.mjs').then((m) => m.default || m);
    katexVersprechen.catch(() => { katexVersprechen = null; });
  }
  return katexVersprechen;
}

/// häufige Makros für Elektrotechnik und Mathematik (DIN 1302, DIN 1338, DIN 5483-3)
export const MAKROS = {
  '\\j': '\\mathrm{j}',                         // imaginäre Einheit, aufrecht
  '\\e': '\\mathrm{e}',                         // Eulersche Zahl, aufrecht
  '\\dif': '\\mathrm{d}',                       // Differential, aufrecht
  '\\entspricht': '\\mathrel{\\widehat{=}}',    // ≙
  '\\celsius': '{}^{\\circ}\\mathrm{C}',        // °C
  '\\grad': '{^{\\circ}}',                      // °
  '\\ohm': '\\Omega',
  '\\komplex': '\\underline{#1}',               // komplexe Größe Z̲
  '\\scheitel': '\\hat{#1}',                    // Scheitelwert û
};

/// Optionen für KaTeX (immer nur HTML, nie werfen, Makros als Kopie – KaTeX darf sie verändern)
export function katexOptionen(extra = {}) {
  return { throwOnError: false, output: 'html', strict: 'ignore', errorColor: '#cc0000', macros: { ...MAKROS }, ...extra };
}

// MARK: Unicode-Zeichen → Befehle

const UNICODE = {
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'ζ': '\\zeta', 'η': '\\eta',
  'θ': '\\theta', 'ϑ': '\\vartheta', 'ϵ': '\\epsilon', 'ϱ': '\\varrho', 'ϖ': '\\varpi', 'ς': '\\varsigma', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'µ': '\\mu', 'ν': '\\nu',
  'ξ': '\\xi', 'π': '\\pi', 'ρ': '\\rho', 'σ': '\\sigma', 'τ': '\\tau', 'υ': '\\upsilon', 'φ': '\\varphi', 'ϕ': '\\phi',
  'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega',
  'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi', 'Π': '\\Pi', 'Σ': '\\Sigma', 'Φ': '\\Phi',
  'Ψ': '\\Psi', 'Ω': '\\Omega', '\u2126': '\\Omega',
  '·': '\\cdot', '⋅': '\\cdot', '×': '\\times', '÷': '\\div', '±': '\\pm', '∓': '\\mp', '≈': '\\approx', '≙': '\\entspricht',
  '≠': '\\neq', '≤': '\\leq', '≥': '\\geq', '∞': '\\infty', '∠': '\\angle', '∑': '\\sum', '∫': '\\int', '√': '\\sqrt',
  '→': '\\rightarrow', '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow', '∼': '\\sim', '∝': '\\propto', '∂': '\\partial',
  '−': '-', '–': '-',
};

function ersetzeUnicode(s) {
  // °C zuerst (als Ganzes aufrecht), dann einzelne Zeichen
  s = s.replace(/°\s*C(?![A-Za-z])/g, '\\celsius');
  s = s.replace(/°/g, '^{\\circ}');
  let erg = '';
  for (const z of Array.from(s)) {
    const b = UNICODE[z];
    // nach einem Buchstaben-Befehl ein Leerzeichen, damit „αR“ nicht zu „\alphaR“ wird
    erg += b === undefined ? z : (/[A-Za-z]$/.test(b) ? b + ' ' : b);
  }
  return erg;
}

// MARK: Zerlegen in Zeichen und Befehle

/// zerlegt LaTeX in Stücke: Befehle (\name oder \Zeichen), Leerraum, sonst einzelne Zeichen
export function zerlegeLatex(s) {
  const t = [];
  const z = Array.from(s);
  for (let i = 0; i < z.length;) {
    const c = z[i];
    if (c === '\\') {
      let j = i + 1;
      if (j < z.length && /[A-Za-z]/.test(z[j])) { while (j < z.length && /[A-Za-z]/.test(z[j])) j++; }
      else if (j < z.length) j++;
      t.push(z.slice(i, j).join(''));
      i = j;
    } else if (/\s/.test(c)) {
      let j = i + 1;
      while (j < z.length && /\s/.test(z[j])) j++;
      t.push(z.slice(i, j).join(''));
      i = j;
    } else {
      t.push(c);
      i++;
    }
  }
  return t;
}

const istZiffer = (x) => typeof x === 'string' && /^[0-9]$/.test(x);
const istBuchstabe = (x) => typeof x === 'string' && /^[A-Za-z]$/.test(x);
const istLeer = (x) => typeof x === 'string' && /^\s+$/.test(x);
const ABSTAND = new Set(['\\,', '\\ ', '\\;', '\\:', '\\!', '~']);

// MARK: Regeln

/// Dezimalkomma: ein Komma zwischen zwei Ziffern wird zu {,} (kein Abstand wie nach einem Satzzeichen)
function dezimalkomma(t) {
  for (let i = 1; i + 1 < t.length; i++) {
    if (t[i] === ',' && istZiffer(t[i - 1]) && istZiffer(t[i + 1])) t[i] = '{,}';
  }
}

const J_DAVOR_NICHT = /^[A-Za-z_^]$/;
const J_DANACH = new Set(['\\omega', '\\varphi', '\\phi', '\\alpha', '\\beta', '\\vartheta', '\\theta', '\\psi', '\\cdot', '\\underline', '\\left']);

/// imaginäre Einheit: ein einzelnes j vor „(“, einer Ziffer, ω, φ, X oder B (j(…), j5, jωL, jX_L) wird aufrecht
function imaginaer(t) {
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== 'j') continue;
    const vor = i > 0 ? t[i - 1] : '';
    if (J_DAVOR_NICHT.test(vor)) continue;
    let n = i + 1;
    while (n < t.length && istLeer(t[n])) n++;
    const nach = t[n];
    if (nach === undefined) continue;
    const passt = nach === '(' || istZiffer(nach) || J_DANACH.has(nach) || ((nach === 'X' || nach === 'B') && n === i + 1);
    if (passt) t[i] = '\\j ';
  }
}

/// Einheitenzeichen (mit Vorsatz), die nach „Zahl Leerzeichen“ aufrecht gesetzt werden
const EINHEIT = /^(?:[pnµmcdkMGT]?(?:VAr|var|VA|Wh|Ah|Hz|Wb|Pa|lm|lx|cd|mol|rad|eV|bar|Nm|A|V|W|Ω|F|H|S|T|J|N|m|g|s|K|l)|h|min|dB|%)$/;

/// Einheiten: nach einer Zahl, einem Leerzeichen (oder \,) und einem bekannten Einheitenzeichen → \,\mathrm{…}
function einheiten(t) {
  for (let i = 0; i < t.length; i++) {
    if (!istZiffer(t[i]) && t[i] !== '{,}') continue;
    // Ende der Zahl
    let e = i;
    while (e + 1 < t.length && (istZiffer(t[e + 1]) || t[e + 1] === '{,}' || (t[e + 1] === '.' && istZiffer(t[e + 2])))) e++;
    // die Zahl steht nicht in einem Index (U_1 V) und nicht direkt hinter einem Buchstaben (R2)
    let a = i;
    const vor = a > 0 ? t[a - 1] : '';
    i = e;
    if (vor === '_' || vor === '^' || istBuchstabe(vor)) continue;
    let p = e + 1;
    let abstand = false;
    while (p < t.length && (istLeer(t[p]) || ABSTAND.has(t[p]))) { abstand = true; p++; }
    if (!abstand) continue;
    // Einheitenzeichen sammeln
    let text = '';
    let latex = '';
    let q = p;
    if (t[q] === '\\mu') { text += 'µ'; latex += '\\mu '; q++; while (q < t.length && istLeer(t[q])) q++; }
    if (t[q] === '\\celsius') { text = '°C'; latex = '\\celsius'; q++; }
    else {
      while (q < t.length && istBuchstabe(t[q])) { text += t[q]; latex += t[q]; q++; }
      if (t[q] === '\\Omega') { text += 'Ω'; latex += '\\Omega'; q++; }
      if (!text && t[q] === '%') { text = '%'; latex = '\\%'; q++; }
      if (!text && t[q] === '\\%') { text = '%'; latex = '\\%'; q++; }
    }
    if (!text || (text !== '°C' && !EINHEIT.test(text))) continue;
    // danach kein Buchstabe und kein Index (sonst ist es eine Größe: „2 U_1“, „3 Rx“)
    const nach = t[q];
    if (istBuchstabe(nach) || nach === '_' || nach === '(') continue;
    t.splice(e + 1, q - e - 1, '\\,', text === '°C' ? latex : `\\mathrm{${latex.trim()}}`);
    i = e + 2;
  }
}

const LAUFINDEX = /^[ijklmnxyz]+$/;

/// Indizes aus mehreren Zeichen (Abkürzungen wie eff, ges, max, zu, L1) aufrecht; Laufindizes (ij, mn) bleiben kursiv
function indizes(t) {
  for (let i = 0; i + 1 < t.length; i++) {
    if (t[i] !== '_' || t[i + 1] !== '{') continue;
    let j = i + 2;
    let inhalt = '';
    while (j < t.length && /^[A-Za-z0-9]$/.test(t[j])) { inhalt += t[j]; j++; }
    if (t[j] !== '}' || inhalt.length < 2 || !/[A-Za-z]/.test(inhalt) || LAUFINDEX.test(inhalt)) continue;
    t.splice(i + 2, j - i - 2, `\\mathrm{${inhalt}}`);
  }
}

/// Text, den KaTeX setzen soll (die Eingabe des Nutzers bleibt im Dokument unverändert)
export function vorbereiteLatex(eingabe) {
  const t = zerlegeLatex(ersetzeUnicode(String(eingabe || '')));
  dezimalkomma(t);
  imaginaer(t);
  einheiten(t);
  indizes(t);
  return t.join('');
}

/// leere Gerüst-Stellen ({} und [] nach \sqrt) als graues Kästchen – nur für die Vorschau
export function mitPlatzhaltern(latex) {
  return String(latex)
    .replace(/\\sqrt\[\]/g, '\\sqrt[\\color{#9aa0a6}{\\square}]')
    .replace(/\{\}(?!\^\{\\circ\})/g, '{\\color{#9aa0a6}{\\square}}');
}

// MARK: Knopfleiste

/// Knöpfe der Eingabe: id (Sprachschlüssel formel.knopf.<id>), Beschriftung, Gerüst
export const KNOEPFE = [
  { id: 'bruch', zeichen: 'a⁄b', geruest: '\\frac{}{}' },
  { id: 'wurzel', zeichen: '√', geruest: '\\sqrt{}' },
  { id: 'nwurzel', zeichen: 'ⁿ√', geruest: '\\sqrt[]{}' },
  { id: 'hoch', zeichen: 'x²', geruest: '^{}' },
  { id: 'tief', zeichen: 'x₂', geruest: '_{}' },
  { id: 'griechisch', zeichen: 'αβ', geruest: null },
  { id: 'vektor', zeichen: 'a⃗', geruest: '\\vec{}' },
  { id: 'dach', zeichen: 'û', geruest: '\\hat{}' },
  { id: 'unterstrich', zeichen: 'Z̲', geruest: '\\underline{}' },
  { id: 'grad', zeichen: '°', geruest: '^{\\circ}' },
  { id: 'ohm', zeichen: 'Ω', geruest: '\\Omega' },
  { id: 'mal', zeichen: '·', geruest: '\\cdot' },
  { id: 'entspricht', zeichen: '≙', geruest: '\\entspricht' },
  { id: 'ungefaehr', zeichen: '≈', geruest: '\\approx' },
  { id: 'winkel', zeichen: '∠', geruest: '\\angle' },
  { id: 'plusminus', zeichen: '±', geruest: '\\pm' },
  { id: 'unendlich', zeichen: '∞', geruest: '\\infty' },
  { id: 'summe', zeichen: 'Σ', geruest: '\\sum_{}^{}' },
  { id: 'integral', zeichen: '∫', geruest: '\\int_{}^{}' },
];

/// Auswahl griechischer Buchstaben
export const GRIECHISCH = [
  ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'], ['φ', '\\varphi'], ['ω', '\\omega'],
  ['Ω', '\\Omega'], ['π', '\\pi'], ['Δ', '\\Delta'], ['Σ', '\\Sigma'], ['μ', '\\mu'], ['ρ', '\\rho'],
  ['ε', '\\varepsilon'], ['ϑ', '\\vartheta'], ['λ', '\\lambda'], ['τ', '\\tau'],
  ['ϕ', '\\phi'], ['ϵ', '\\epsilon'], ['θ', '\\theta'], ['η', '\\eta'], ['σ', '\\sigma'], ['ψ', '\\psi'],
  ['κ', '\\kappa'], ['ν', '\\nu'], ['ξ', '\\xi'], ['χ', '\\chi'], ['ζ', '\\zeta'], ['ϱ', '\\varrho'],
  ['Φ', '\\Phi'], ['Ψ', '\\Psi'], ['Γ', '\\Gamma'], ['Λ', '\\Lambda'], ['Θ', '\\Theta'], ['Π', '\\Pi'],
];

/// Stellen leerer Platzhalter in einem Text (jeweils zwischen den Klammern von {} bzw. [])
export function platzhalter(text) {
  const p = [];
  for (let i = 0; i + 1 < text.length; i++) {
    if ((text[i] === '{' && text[i + 1] === '}') || (text[i] === '[' && text[i + 1] === ']')) p.push(i + 1);
  }
  return p;
}

/// nächster leerer Platzhalter ab der Stelle ab (sonst -1)
export function naechsterPlatzhalter(text, ab) {
  for (const p of platzhalter(text)) if (p > ab) return p;
  return -1;
}

/// Ziel der Tab-Taste: nächster leerer Platzhalter hinter der Marke, sonst hinter die nächste schließende Klammer
/// (aus dem Zähler, dem Exponenten … heraus); -1 = nichts zu tun
export function tabZiel(text, marke) {
  const p = naechsterPlatzhalter(text, marke);
  if (p >= 0) return p;
  if (text[marke] === '}' || text[marke] === ']') return marke + 1;
  return -1;
}

/// fügt ein Gerüst an der Schreibmarke (Auswahl von … bis) ein. Eine Auswahl wandert in den ersten Platzhalter,
/// die Marke steht danach im nächsten freien Platzhalter (sonst hinter dem Gerüst). → { text, marke }
export function fuegeGeruestEin(text, von, bis, geruest) {
  text = String(text || '');
  von = Math.max(0, Math.min(text.length, von));
  bis = Math.max(von, Math.min(text.length, bis));
  const auswahl = text.slice(von, bis);
  const vorText = text.slice(0, von);
  let nachText = text.slice(bis);
  let g = geruest;
  const stellen = platzhalter(g);
  let marke;
  if (auswahl && stellen.length) {
    g = g.slice(0, stellen[0]) + auswahl + g.slice(stellen[0]);
    const rest = platzhalter(g).filter((p) => p > stellen[0] + auswahl.length);
    marke = rest.length ? rest[0] : g.length;
  } else {
    if (auswahl) g += auswahl;
    marke = stellen.length && !auswahl ? stellen[0] : g.length;
  }
  // ein Befehl aus Buchstaben braucht vor einem folgenden Buchstaben ein Leerzeichen (\cdot R, nicht \cdotR)
  if (/\\[A-Za-z]+$/.test(g) && /^[A-Za-z]/.test(nachText)) nachText = ' ' + nachText;
  // direkt hinter einem Befehl aus Buchstaben trennt ein Leerzeichen (\alpha\beta geht, \alpha b braucht es)
  let vor = vorText;
  if (/\\[A-Za-z]+$/.test(vor) && /^[A-Za-z]/.test(g)) vor += ' ';
  return { text: vor + g + nachText, marke: vor.length + marke };
}

// MARK: Fehlermeldungen

/// Meldung von KaTeX → Sprachschlüssel und Werte (formel.fehler.*)
export function fehlerText(meldung) {
  const m = String(meldung || '').replace(/^KaTeX parse error:\s*/, '');
  let r;
  if ((r = /Undefined control sequence: (\\\S+)/.exec(m))) return { schluessel: 'formel.fehler.befehl', werte: [r[1]] };
  if ((r = /Expected group (?:after|as argument to) '([^']+)'/.exec(m))) {
    if (r[1] === '^') return { schluessel: 'formel.fehler.hoch', werte: [] };
    if (r[1] === '_') return { schluessel: 'formel.fehler.tief', werte: [] };
    return { schluessel: 'formel.fehler.argument', werte: [r[1]] };
  }
  if (/Double superscript/.test(m)) return { schluessel: 'formel.fehler.doppelhoch', werte: [] };
  if (/Double subscript/.test(m)) return { schluessel: 'formel.fehler.doppeltief', werte: [] };
  if (/expected '\}'/i.test(m)) return { schluessel: 'formel.fehler.klammerZu', werte: [] };
  if (/expected '\]'/i.test(m)) return { schluessel: 'formel.fehler.eckigZu', werte: [] };
  if (/Expected 'EOF', got '\}'/.test(m) || /Extra \}/.test(m)) return { schluessel: 'formel.fehler.klammerZuviel', werte: [] };
  if (/\\right/.test(m) || /\\left/.test(m)) return { schluessel: 'formel.fehler.leftRight', werte: [] };
  if (/Can't use function '([^']+)' in text mode/.test(m)) return { schluessel: 'formel.fehler.textmodus', werte: [] };
  if (/got 'EOF'|end of input/.test(m)) return { schluessel: 'formel.fehler.ende', werte: [] };
  return { schluessel: 'formel.fehler.allgemein', werte: [m.replace(/ at position \d+:.*$/, '')] };
}

// MARK: SVG-Pfade

/// SVG-Pfad (d) → absolute Befehle M, L, C, Q, Z (H, V, S, T und relative Befehle werden umgerechnet)
export function pfadBefehle(d) {
  const teile = String(d).match(/[MmLlHhVvCcSsQqTtZzAa]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const erg = [];
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, befehl = '', kx = null, ky = null, letzter = '';
  const zahl = () => parseFloat(teile[i++]);
  const hatZahl = () => i < teile.length && !/^[A-Za-z]$/.test(teile[i]);
  while (i < teile.length) {
    if (/^[A-Za-z]$/.test(teile[i])) befehl = teile[i++];
    else if (!befehl) { i++; continue; }
    const rel = befehl === befehl.toLowerCase();
    const B = befehl.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (B === 'Z') {
      erg.push(['Z']);
      x = sx; y = sy; kx = ky = null; letzter = 'Z';
      befehl = '';
      continue;
    }
    if (!hatZahl()) { befehl = ''; continue; }
    if (B === 'M') {
      x = ox + zahl(); y = oy + zahl(); sx = x; sy = y;
      erg.push(['M', x, y]);
      befehl = rel ? 'l' : 'L';        // weitere Zahlenpaare sind Linien
      kx = ky = null; letzter = 'M';
    } else if (B === 'L') {
      x = ox + zahl(); y = oy + zahl();
      erg.push(['L', x, y]); kx = ky = null; letzter = 'L';
    } else if (B === 'H') {
      x = ox + zahl();
      erg.push(['L', x, y]); kx = ky = null; letzter = 'L';
    } else if (B === 'V') {
      y = oy + zahl();
      erg.push(['L', x, y]); kx = ky = null; letzter = 'L';
    } else if (B === 'C' || B === 'S') {
      let x1, y1;
      if (B === 'C') { x1 = ox + zahl(); y1 = oy + zahl(); }
      else if (letzter === 'C' && kx !== null) { x1 = 2 * x - kx; y1 = 2 * y - ky; }
      else { x1 = x; y1 = y; }
      const x2 = ox + zahl(), y2 = oy + zahl();
      x = ox + zahl(); y = oy + zahl();
      erg.push(['C', x1, y1, x2, y2, x, y]);
      kx = x2; ky = y2; letzter = 'C';
    } else if (B === 'Q' || B === 'T') {
      let x1, y1;
      if (B === 'Q') { x1 = ox + zahl(); y1 = oy + zahl(); }
      else if (letzter === 'Q' && kx !== null) { x1 = 2 * x - kx; y1 = 2 * y - ky; }
      else { x1 = x; y1 = y; }
      x = ox + zahl(); y = oy + zahl();
      erg.push(['Q', x1, y1, x, y]);
      kx = x1; ky = y1; letzter = 'Q';
    } else if (B === 'A') {
      // Bögen kommen in KaTeX nicht vor: als Linie zum Endpunkt
      zahl(); zahl(); zahl(); zahl(); zahl();
      x = ox + zahl(); y = oy + zahl();
      erg.push(['L', x, y]); kx = ky = null; letzter = 'L';
    }
  }
  return erg;
}

/// wendet eine Abbildung fn([x, y]) → [x', y'] auf alle Punkte der Befehle an
export function bildePfad(befehle, fn) {
  return befehle.map((b) => {
    if (b[0] === 'Z') return ['Z'];
    const r = [b[0]];
    for (let i = 1; i + 1 < b.length; i += 2) { const p = fn(b[i], b[i + 1]); r.push(p[0], p[1]); }
    return r;
  });
}

/// Grenzen aller Punkte (auch Kontrollpunkte) → [x0, y0, x1, y1] oder null
export function pfadGrenzen(befehle) {
  let g = null;
  for (const b of befehle) {
    for (let i = 1; i + 1 < b.length; i += 2) {
      const x = b[i], y = b[i + 1];
      if (!g) g = [x, y, x, y];
      else { if (x < g[0]) g[0] = x; if (y < g[1]) g[1] = y; if (x > g[2]) g[2] = x; if (y > g[3]) g[3] = y; }
    }
  }
  return g;
}

/// zerlegt Befehle in geschlossene Streckenzüge [[x0, y0, x1, y1, …], …]; schritte je Kurve
export function flachPfad(befehle, schritte = 12) {
  const zuege = [];
  let z = null, x = 0, y = 0;
  for (const b of befehle) {
    if (b[0] === 'M') { if (z && z.length > 2) zuege.push(z); z = [b[1], b[2]]; x = b[1]; y = b[2]; continue; }
    if (!z) z = [x, y];
    if (b[0] === 'L') { z.push(b[1], b[2]); x = b[1]; y = b[2]; }
    else if (b[0] === 'C') {
      for (let s = 1; s <= schritte; s++) {
        const t = s / schritte, u = 1 - t;
        z.push(u * u * u * x + 3 * u * u * t * b[1] + 3 * u * t * t * b[3] + t * t * t * b[5],
          u * u * u * y + 3 * u * u * t * b[2] + 3 * u * t * t * b[4] + t * t * t * b[6]);
      }
      x = b[5]; y = b[6];
    } else if (b[0] === 'Q') {
      for (let s = 1; s <= schritte; s++) {
        const t = s / schritte, u = 1 - t;
        z.push(u * u * x + 2 * u * t * b[1] + t * t * b[3], u * u * y + 2 * u * t * b[2] + t * t * b[4]);
      }
      x = b[3]; y = b[4];
    } else if (b[0] === 'Z') {
      if (z.length > 2) zuege.push(z);
      z = null;
    }
  }
  if (z && z.length > 2) zuege.push(z);
  return zuege;
}

/// schneidet einen geschlossenen Streckenzug am Rechteck r = [x0, y0, x1, y1] ab (Sutherland-Hodgman)
export function kappePolygon(p, r) {
  const kanten = [
    (x, y) => x >= r[0], (x, y) => y >= r[1], (x, y) => x <= r[2], (x, y) => y <= r[3],
  ];
  const schnitt = [
    (ax, ay, bx, by) => [r[0], ay + (by - ay) * (r[0] - ax) / (bx - ax)],
    (ax, ay, bx, by) => [ax + (bx - ax) * (r[1] - ay) / (by - ay), r[1]],
    (ax, ay, bx, by) => [r[2], ay + (by - ay) * (r[2] - ax) / (bx - ax)],
    (ax, ay, bx, by) => [ax + (bx - ax) * (r[3] - ay) / (by - ay), r[3]],
  ];
  let ein = p;
  for (let k = 0; k < 4 && ein.length >= 6; k++) {
    const aus = [];
    const n = ein.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = ein[((i + n - 1) % n) * 2], ay = ein[((i + n - 1) % n) * 2 + 1];
      const bx = ein[i * 2], by = ein[i * 2 + 1];
      const aIn = kanten[k](ax, ay), bIn = kanten[k](bx, by);
      if (bIn) {
        if (!aIn) aus.push(...schnitt[k](ax, ay, bx, by));
        aus.push(bx, by);
      } else if (aIn) aus.push(...schnitt[k](ax, ay, bx, by));
    }
    ein = aus;
  }
  return ein.length >= 6 ? ein : [];
}

/// Pfad an einem Rechteck abschneiden: liegt er ganz darin, bleibt er unverändert (mit Kurven), sonst Streckenzüge
export function kappePfad(befehle, r, schritte = 12) {
  const g = pfadGrenzen(befehle);
  if (!g) return [];
  if (g[0] >= r[0] && g[1] >= r[1] && g[2] <= r[2] && g[3] <= r[3]) return befehle;
  if (g[2] < r[0] || g[0] > r[2] || g[3] < r[1] || g[1] > r[3]) return [];
  const erg = [];
  for (const z of flachPfad(befehle, schritte)) {
    const k = kappePolygon(z, r);
    if (!k.length) continue;
    erg.push(['M', k[0], k[1]]);
    for (let i = 2; i + 1 < k.length; i += 2) erg.push(['L', k[i], k[i + 1]]);
    erg.push(['Z']);
  }
  return erg;
}

// MARK: Zeichenliste

/// Grenzen der Zeichenliste [x0, y0, x1, y1] (em); ohne Teile der Kasten 0 … b, 0 … h
export function grenzenListe(liste) {
  let g = null;
  const nimm = (x0, y0, x1, y1) => {
    if (!g) g = [x0, y0, x1, y1];
    else { g[0] = Math.min(g[0], x0); g[1] = Math.min(g[1], y0); g[2] = Math.max(g[2], x1); g[3] = Math.max(g[3], y1); }
  };
  for (const t of (liste && liste.teile) || []) {
    if (t.a === 't' && t.r) nimm(t.r[0], t.r[1], t.r[2], t.r[3]);
    else if (t.a === 'r') nimm(t.x, t.y, t.x + t.b, t.y + t.h);
    else if (t.a === 'p') { const p = pfadGrenzen(t.d); if (p) nimm(p[0], p[1], p[2], p[3]); }
  }
  if (!g) return [0, 0, (liste && liste.b) || 0, (liste && liste.h) || 0];
  return g;
}

/// rundet eine Zahl auf 1/10000 em (Zeichenlisten bleiben klein und vergleichbar)
export function rund(v) {
  return Math.round(v * 10000) / 10000;
}
