// rechner.test.mjs – Tests des Pakets Rechner (F11): Rechenkern (js/kern/rechner.js).
// Testfälle nach temmchen/fx991 (tests/rechner.test.mjs, tests/kern.test.mjs, MIT, © Tom Bleyer), soweit sie den
// Funktionsumfang betreffen (ohne exakte Wurzel-/π-Darstellung und ohne Tastenfolgen des Original-Rechners).
import { run, check, near } from './harness.mjs';
import {
  rechne, liesAusdruck, formatZahl, formatiereErgebnis, rechnungLatex, alsLatex, bruchVon, zahlFuerFeld, saeubere,
  RechenFehler,
} from '../js/kern/rechner.js';
import { Komplex } from '../js/kern/komplex.js';

const grad = { winkel: 'grad' };
const bog = { winkel: 'rad' };
const re = (t, opt = grad) => rechne(t, opt).wert.re;
const z = (t, opt = grad) => rechne(t, opt).wert;
const fehlerArt = (t, opt = grad) => { try { rechne(t, opt); return ''; } catch (e) { return e instanceof RechenFehler ? e.art : 'anders:' + e; } };
const de = { sprache: 'de' };

run('rechner: Grundrechnen und Rangfolge', () => {
  near(re('6÷2(1+2)'), 1, 1e-12, 'Multiplikation ohne Zeichen bindet stärker: 6÷2(1+2) = 1');
  near(re('6/2*(1+2)'), 9, 1e-12, '6/2·(1+2) = 9');
  near(re('−2²'), -4, 1e-12, '−2² = −4');
  near(re('(−2)²'), 4, 1e-12, '(−2)² = 4');
  near(re('0,5+0,25'), 0.75, 1e-12, 'Dezimalkomma');
  near(re('0.1+0.2'), 0.3, 1e-15, 'Rauschen entfernt');
  near(re('2^10'), 1024, 1e-12, '2^10');
  near(re('2^3^2'), 512, 1e-12, 'Potenz rechtsassoziativ');
  near(re('2^-2'), 0.25, 1e-12, 'negativer Exponent');
  near(re('2×10^3'), 2000, 1e-12, '×10^n');
  near(re('1,5E3'), 1500, 1e-12, 'E-Schreibweise');
  near(re('8^(1/3)'), 2, 1e-12, 'gebrochener Exponent');
  near(re('(−8)^(1/3)'), -2, 1e-12, 'ungerade Wurzel aus negativer Zahl');
  near(re('root(3;8)'), 2, 1e-12, 'dritte Wurzel');
  near(re('root(4;81)'), 3, 1e-12, 'vierte Wurzel');
  near(re('√8×√2'), 4, 1e-12, '√8·√2');
  near(re('2√9'), 6, 1e-12, '2√9 (Multiplikation ohne Zeichen)');
  near(re('(1+2'), 3, 1e-12, 'fehlende schließende Klammer am Ende');
  near(re('5!'), 120, 1e-12, 'Fakultät');
  near(re('10 nCr 4'), 210, 1e-12, 'nCr');
  near(re('10 nPr 4'), 5040, 1e-12, 'nPr');
  near(re('49 nCr 6'), 13983816, 1e-12, '49 über 6');
  near(re('150×20%'), 30, 1e-12, 'Prozent');
  near(re('2⁻¹'), 0.5, 1e-12, 'x⁻¹');
  near(re('3²+4²'), 25, 1e-12, 'Quadrate');
  near(re('2π'), 2 * Math.PI, 1e-12, '2π');
  near(re('e^1'), Math.E, 1e-12, 'e');
  near(re('2*3+4', grad), 10, 1e-12, 'Punkt vor Strich');
  near(re('  1 + 2 '), 3, 1e-12, 'Leerzeichen');
});

run('rechner: Fehler wie am fx-991', () => {
  check(fehlerArt('1÷0') === 'math', '1÷0: Math ERROR');
  check(fehlerArt('2+×3') === 'syntax', '2+×3: Syntax ERROR');
  check(fehlerArt('70!') === 'math' || re('70!') > 1e100, '70! groß, aber endlich oder Fehler');
  check(fehlerArt('171!') === 'math', '171! zu groß');
  check(fehlerArt('tan(90)') === 'math', 'tan 90° ist nicht definiert');
  check(fehlerArt('asin(2)') === 'math', 'asin 2');
  check(fehlerArt('ln(0)') === 'math', 'ln 0');
  check(fehlerArt('0^(−1)') === 'math', '0 hoch −1');
  check(fehlerArt('') === 'syntax', 'leer');
  check(fehlerArt('3+') === 'syntax', 'unvollständig');
  check(fehlerArt('(3+4))') === 'syntax', 'zu viele Klammern');
  check(fehlerArt('3 $ 4') === 'syntax', 'unbekanntes Zeichen');
  check(fehlerArt('sin') === 'syntax', 'Funktion ohne Argument');
  check(fehlerArt('3 nCr 5') === 'math', 'r > n');
  check(fehlerArt('10^400') === 'math', 'Überlauf');
  check(new RechenFehler('math').schluessel === 'rechner.fehler.math', 'Sprachschlüssel');
});

run('rechner: Winkelfunktionen und Logarithmen', () => {
  near(re('sin(30)'), 0.5, 1e-14, 'sin 30°');
  near(re('sin30°'), 0.5, 1e-14, 'sin30° ohne Klammer');
  near(re('sin(150)'), 0.5, 1e-14, 'sin 150°');
  near(re('cos(225)'), -Math.SQRT1_2, 1e-14, 'cos 225°');
  near(re('sin(15)'), (Math.sqrt(6) - Math.sqrt(2)) / 4, 1e-14, 'sin 15°');
  near(re('tan(75)'), 2 + Math.sqrt(3), 1e-13, 'tan 75°');
  near(re('tan(−15)'), -2 + Math.sqrt(3), 1e-13, 'tan −15°');
  check(re('sin(180)') === 0, 'sin 180° genau 0');
  check(re('cos(90)') === 0, 'cos 90° genau 0');
  check(re('cos(270)') === 0, 'cos 270° genau 0');
  near(re('asin(0,5)'), 30, 1e-12, 'asin 0,5 = 30°');
  near(re('acos(√2/2)'), 45, 1e-12, 'acos √2/2 = 45°');
  near(re('atan(−1)'), -45, 1e-12, 'atan −1 = −45°');
  near(re('cos(π)', bog), -1, 1e-14, 'cos π im Bogenmaß');
  check(re('sin(π)', bog) === 0, 'sin π im Bogenmaß genau 0');
  near(re('asin(0,5)', bog), Math.PI / 6, 1e-12, 'asin 0,5 im Bogenmaß');
  near(re('sin(30°)', bog), 0.5, 1e-14, '° im Bogenmaß-Modus umgerechnet');
  near(re('cos(0)', bog), 1, 1e-14, 'cos 0');
  near(re('log(2;16)'), 4, 1e-12, 'log₂ 16');
  near(re('log(1000)'), 3, 1e-12, 'log 1000');
  check(re('log(1000)') === 3, 'log 1000 genau 3');
  near(re('lg(0,001)'), -3, 1e-12, 'lg 0,001');
  near(re('ln(1)'), 0, 1e-12, 'ln 1');
  near(re('ln(e)'), 1, 1e-12, 'ln e');
  near(re('log(4;8)'), 1.5, 1e-12, 'log₄ 8');
  near(re('exp(1)'), Math.E, 1e-12, 'exp');
  near(re('sinh(0)') + re('cosh(0)'), 1, 1e-12, 'sinh, cosh');
  near(re('abs(−7)'), 7, 1e-12, 'Betrag');
});

run('rechner: Ans', () => {
  const a = rechne('3+5').wert;
  near(rechne('Ans×10', { ans: a }).wert.re, 80, 1e-12, 'Ans verwenden');
  near(rechne('ans+1', { ans: a }).wert.re, 9, 1e-12, 'ans klein');
  near(rechne('Ans').wert.re, 0, 1e-12, 'Ans ohne Wert = 0');
  const c = rechne('2+3j').wert;
  near(rechne('Ans×j', { ans: c }).wert.re, -3, 1e-12, 'Ans komplex');
});

run('rechner: komplexe Zahlen (fx991, Modus Komplex)', () => {
  const a = z('(1+j)^4+(1−j)^2');
  near(a.re, -4, 1e-12, '(1+j)⁴ + (1−j)²: Realteil');
  near(a.im, -2, 1e-12, '(1+j)⁴ + (1−j)²: Imaginärteil');
  const p = z('2∠45');
  near(p.re, Math.SQRT2, 1e-12, '2∠45°: Realteil √2');
  near(p.im, Math.SQRT2, 1e-12, '2∠45°: Imaginärteil √2');
  near(z('√(−4)').im, 2, 1e-12, '√−4 = 2j');
  check(z('√(−4)').re === 0, '√−4 hat Realteil 0');
  near(z('abs(3+4j)').re, 5, 1e-12, 'Betrag 3+4j');
  const d = z('(3+4j)÷(1−2j)');
  near(d.re, -1, 1e-12, '(3+4j)÷(1−2j): Realteil');
  near(d.im, 2, 1e-12, '(3+4j)÷(1−2j): Imaginärteil');
  const q = z('j²');
  near(q.re, -1, 1e-12, 'j² = −1');
  check(q.im === 0, 'j² reell');
  near(z('e^(jπ)', bog).re, -1, 1e-12, 'Euler: e^(jπ) = −1');
  check(z('e^(jπ)', bog).im === 0, 'Euler: Imaginärteil 0');
  near(z('arg(1+j)').re, 45, 1e-12, 'arg(1+j) = 45°');
  near(z('arg(−1)').re, 180, 1e-12, 'arg(−1) = 180°');
  near(z('conj(2+3j)').im, -3, 1e-12, 'konjugiert');
  near(z('re(2+3j)').re, 2, 1e-12, 're');
  near(z('im(2+3j)').re, 3, 1e-12, 'im');
  near(z('ln(−1)').im, Math.PI, 1e-12, 'ln(−1) = jπ');
  near(z('100j').im, 100, 1e-12, '100j');
  near(z('j·100').im, 100, 1e-12, 'j·100');
  near(z('2∠90').im, 2, 1e-12, '2∠90°');
  check(z('2∠90').re === 0, '2∠90° exakt imaginär');
  near(z('2∠−90').im, -2, 1e-12, '2∠−90°');
  near(z('(−4)^(1/2)').im, 2, 1e-12, '(−4)^(1/2) komplex');
  near(z('2∠45°', bog).re, Math.SQRT2, 1e-12, '2∠45° im Bogenmaß-Modus');
});

run('rechner: Abnahme (230∠0°)/(100+j·100)', () => {
  const w = z('(230∠0°)/(100+j·100)');
  near(w.re, 1.15, 1e-12, 'Komponente re = 1,15');
  near(w.im, -1.15, 1e-12, 'Komponente im = −1,15');
  near(w.betrag, 1.6263455967290593, 1e-12, 'Betrag = 1,626');
  near(w.winkelGrad, -45, 1e-12, 'Winkel = −45°');
  const w2 = z('230∠0°/(100+j·100)');
  near(w2.re, 1.15, 1e-12, 'ohne Klammer um 230∠0°: ∠ bindet stärker als ÷');
  near(z('230∠0/(100+100j)').im, -1.15, 1e-12, 'ohne Gradzeichen und ohne Malpunkt');
  const pol = formatiereErgebnis(w, { winkel: 'grad', stellen: 3, form: 'polar', sprache: 'de' });
  check(pol.text === '1,626∠−45°', 'polar: ' + pol.text);
  check(pol.text2 === '1,15 − j·1,15', 'Komponenten daneben: ' + pol.text2);
  const kom = formatiereErgebnis(w, { winkel: 'grad', stellen: 3, form: 'komponenten', sprache: 'de' });
  check(kom.text === '1,15 − j·1,15', 'Komponentenform: ' + kom.text);
  check(kom.text2 === '1,626∠−45°', 'Polarform daneben: ' + kom.text2);
  const en = formatiereErgebnis(w, { stellen: 3, form: 'polar', sprache: 'en' });
  check(en.text === '1.626∠−45°', 'englisch mit Punkt: ' + en.text);
  const auto = formatiereErgebnis(w, { form: 'polar', sprache: 'de' });
  check(auto.text === '1,626345597∠−45°', 'automatisch 10 gültige Stellen: ' + auto.text);
  const bogen = formatiereErgebnis(w, { winkel: 'rad', stellen: 3, form: 'polar', sprache: 'de' });
  check(bogen.text === '1,626∠−0,785 rad', 'Bogenmaß: ' + bogen.text);
});

run('rechner: Anzeige von Zahlen', () => {
  const f = (v, o = {}) => formatZahl(v, { sprache: 'de', ...o }).text;
  check(f(1 / 3) === '0,3333333333', 'auto 10 Stellen: ' + f(1 / 3));
  check(f(2 ** 40) === '1,099511628×10¹²', 'große Zahl: ' + f(2 ** 40));
  check(f(0.0000005) === '5×10⁻⁷', 'kleine Zahl: ' + f(0.0000005));
  check(f(1234.5) === '1234,5', 'Dezimalzahl');
  check(f(-2.5) === '−2,5', 'Minuszeichen U+2212');
  check(f(0) === '0', 'null');
  check(f(-0) === '0', 'minus null');
  check(f(1e10) === '1×10¹⁰', 'ab 10^10');
  check(f(9999999999) === '9999999999', '10 Stellen');
  check(f(1 / 3, { stellen: 3 }) === '0,333', 'fest 3');
  check(f(2, { stellen: 3 }) === '2', 'Nullen am Ende entfallen');
  check(f(1.0005, { stellen: 3 }) === '1,001' || f(1.0005, { stellen: 3 }) === '1', 'Rundung fest 3: ' + f(1.0005, { stellen: 3 }));
  check(f(0.0004, { stellen: 2 }) === '4×10⁻⁴', 'zu klein für fest 2 → Zehnerpotenz: ' + f(0.0004, { stellen: 2 }));
  check(formatZahl(1.5, { sprache: 'en' }).text === '1.5', 'englisch Punkt');
  check(formatZahl(1.5, { sprache: 'fr' }).text === '1,5', 'französisch Komma');
  check(formatZahl(1.5, { sprache: 'de' }).latex === '1{,}5', 'LaTeX-Komma');
  check(formatZahl(2 ** 40, { sprache: 'de' }).latex === '1{,}099511628\\cdot 10^{12}', 'LaTeX Zehnerpotenz');
  check(formatZahl(1 / 3, { stellen: 2, sprache: 'de' }).gerundet === true, 'gerundet erkannt');
  check(formatZahl(0.25, { stellen: 2, sprache: 'de' }).gerundet === false, 'nicht gerundet');
  check(zahlFuerFeld(1.626345596729, 'de') === '1,626345597', 'Feldwert de: ' + zahlFuerFeld(1.626345596729, 'de'));
  check(zahlFuerFeld(-45, 'en') === '-45', 'Feldwert en');
  check(zahlFuerFeld(0.1 + 0.2, 'de') === '0,3', 'Feldwert ohne Rauschen');
  const k = (zz, o) => formatiereErgebnis(zz, { sprache: 'de', ...o }).text;
  check(k(new Komplex(0, 3)) === 'j·3', 'rein imaginär: ' + k(new Komplex(0, 3)));
  check(k(new Komplex(0, -1)) === '−j', 'minus j');
  check(k(new Komplex(2, 1)) === '2 + j', '2 + j');
  check(k(new Komplex(-1, -2)) === '−1 − j·2', '−1 − j·2');
  check(k(new Komplex(0, 0), { form: 'polar' }) === '0', 'Null reell');
  check(k(new Komplex(-3, 0)) === '−3', 'reell ohne j');
  check(k(new Komplex(-2, 0.0), { form: 'polar' }) === '−2', 'reelle Zahl bleibt reell');
  check(formatiereErgebnis(new Komplex(-2, 2), { form: 'polar', sprache: 'de', stellen: 4 }).text === '2,8284∠135°', 'Winkel im zweiten Quadranten');
  check(formatiereErgebnis(new Komplex(-5, 0), { form: 'polar', sprache: 'de' }).text === '−5', 'negative reelle Zahl');
  check(formatiereErgebnis(saeubere(new Komplex(-5, 1e-15)), { form: 'polar', sprache: 'de' }).text === '−5', 'Rauschen im Imaginärteil');
});

run('rechner: Brüche', () => {
  const b = bruchVon(7 / 12);
  check(b && b.p === 7 && b.q === 12, '7/12 erkannt');
  check(bruchVon(0.5).text === '1/2', '0,5 = 1/2');
  check(bruchVon(-0.75).text === '−3/4', '−3/4 mit Minuszeichen');
  check(bruchVon(0.1 + 0.2).text === '3/10', '0,1+0,2 = 3/10');
  check(bruchVon(4) === null, 'ganze Zahl ist kein Bruch');
  check(bruchVon(Math.PI) === null, 'π ist kein Bruch');
  check(bruchVon(1 / 3).text === '1/3', '1/3');
  near(re('1/3+1/4'), 7 / 12, 1e-14, '1/3+1/4');
  const e = formatiereErgebnis(z('1/3+1/4'), { bruch: true, sprache: 'de' });
  check(e.text === '7/12' && e.text2 === '0,5833333333' && e.rel2 === '\\approx', 'Bruch mit Dezimalzahl: ' + e.text + ' ' + e.text2);
  const g = formatiereErgebnis(z('1/4'), { bruch: true, sprache: 'de' });
  check(g.text === '1/4' && g.text2 === '0,25' && g.rel2 === '=', 'endlicher Bruch: =');
  check(formatiereErgebnis(z('1/4'), { bruch: false, sprache: 'de' }).text === '0,25', 'Dezimal ohne Bruchwunsch');
  check(formatiereErgebnis(z('3'), { bruch: true, sprache: 'de' }).text === '3', 'ganze Zahl bleibt');
});

run('rechner: LaTeX der Rechnung', () => {
  const l = (t) => alsLatex(liesAusdruck(t), 'de');
  check(l('1/3+1/4') === '\\frac{1}{3} + \\frac{1}{4}', 'Brüche: ' + l('1/3+1/4'));
  check(l('(1+2)/(3+4)') === '\\frac{1 + 2}{3 + 4}', 'Klammern im Bruch entfallen: ' + l('(1+2)/(3+4)'));
  check(l('2^3') === '2^{3}', 'Potenz');
  check(l('√(2)') === '\\sqrt{2}', 'Wurzel');
  check(l('root(3;8)') === '\\sqrt[3]{8}', 'n-te Wurzel');
  check(l('sin(30°)') === '\\sin\\left(30^{\\circ}\\right)', 'sin: ' + l('sin(30°)'));
  check(l('2π') === '2\\pi', 'Multiplikation ohne Zeichen: ' + l('2π'));
  check(l('230∠0°') === '230\\angle{0^{\\circ}}', 'Polarform: ' + l('230∠0°'));
  check(l('1,5×2') === '1{,}5 \\cdot 2', 'Dezimalkomma: ' + l('1,5×2'));
  check(alsLatex(liesAusdruck('1,5×2'), 'en') === '1.5 \\cdot 2', 'englisch');
  check(l('100+j·100') === '100 + \\mathrm{j} \\cdot 100', 'j: ' + l('100+j·100'));
  check(l('log(2;16)') === '\\log_{2}\\left(16\\right)', 'log mit Basis');
  check(l('5!') === '5!', 'Fakultät');
  const w = z('(230∠0°)/(100+j·100)');
  const s = rechnungLatex('(230∠0°)/(100+j·100)', w, { form: 'polar', stellen: 3, sprache: 'de' });
  check(s.startsWith('\\frac{230\\angle{0^{\\circ}}}{100 + \\mathrm{j} \\cdot 100}'), 'Rechnung als Bruch: ' + s);
  check(s.includes('1{,}626\\angle{-45^{\\circ}}'), 'Polarergebnis im LaTeX: ' + s);
  check(s.includes('1{,}15 - \\mathrm{j}\\cdot 1{,}15'), 'Komponentenform im LaTeX: ' + s);
  check(s.includes('\\approx'), 'Rundung mit ≈: ' + s);
  const r = rechnungLatex('1/4', z('1/4'), { sprache: 'de' });
  check(r === '\\frac{1}{4} = 0{,}25', 'reelle Rechnung: ' + r);
});

run('rechner: Eingabe-Schreibweisen', () => {
  near(re('3·4'), 12, 1e-12, 'Mittelpunkt');
  near(re('3*4'), 12, 1e-12, 'Stern');
  near(re('12:4'), 3, 1e-12, 'Doppelpunkt');
  near(re('12⁄4'), 3, 1e-12, 'Bruchstrich');
  near(re('3−1'), 2, 1e-12, 'Minuszeichen U+2212');
  near(re('3–1'), 2, 1e-12, 'Halbgeviertstrich');
  near(z('2<90').im, 2, 1e-12, '„<“ als Winkelzeichen');
  near(re('PI'), Math.PI, 1e-12, 'Großschreibung');
  near(re('SIN(30)'), 0.5, 1e-14, 'SIN');
  near(re('3+4='), 7, 1e-12, 'Gleichheitszeichen am Ende');
  near(re('(2)(3)'), 6, 1e-12, '(2)(3)');
  near(re('2 sin(30)'), 1, 1e-14, '2 sin(30)');
  near(re('−√4'), -2, 1e-12, '−√4');
  near(re('2^(−1)'), 0.5, 1e-12, '2^(−1)');
  near(re('sin(30)²'), 0.25, 1e-12, 'sin(30)²');
  near(re('4,5E−1'), 0.45, 1e-12, 'E mit Minus');
  check(liesAusdruck('1+2').k === 'bin', 'Syntaxbaum');
});
