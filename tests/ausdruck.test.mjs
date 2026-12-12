// ausdruck.test.mjs – Termleser (js/kern/ausdruck.js) und Kurvenuntersuchung (js/kern/analyse.js).
import { run, check, near } from './harness.mjs';
import {
  liesTerm, funktion, uebersetze, ableitung, wertVon, Parameter, alsText, variablen, AusdruckFehler, mitWinkel,
} from '../js/kern/ausdruck.js';
import { brent, integral, nullstellen, untersuche, schnittpunkte } from '../js/kern/analyse.js';

const fehlerSchluessel = (fn) => { try { fn(); return null; } catch (e) { return e instanceof AusdruckFehler ? e.schluessel : 'fremd: ' + e; } };

run('Ausdruck: Grundrechenarten und Vorrang', () => {
  near(funktion('2x+1')(3), 7, 1e-12, '2x+1 bei 3');
  near(funktion('2^3^2')(0), 512, 1e-12, 'Potenz rechtsassoziativ');
  near(funktion('-x^2')(3), -9, 1e-12, '−x² = −(x²)');
  near(funktion('3,5x')(2), 7, 1e-12, 'Dezimalkomma');
  near(funktion('1.5e-3*x')(1000), 1.5, 1e-12, 'Zehnerpotenz');
  near(funktion('(x+1)(x-1)')(3), 8, 1e-12, 'implizites Mal zwischen Klammern');
  near(funktion('x²+x³')(2), 12, 1e-12, 'hochgestellte Ziffern');
  near(funktion('6:3·x')(1), 2, 1e-12, 'Zeichen : und ·');
  near(funktion('|x-5|')(2), 3, 1e-12, 'Betragsstriche');
  near(funktion('max(1;x;3)')(7), 7, 1e-12, 'max mit drei Argumenten');
  near(funktion('mod(7;3)')(0), 1, 1e-12, 'mod');
});

run('Ausdruck: Funktionen und Konstanten', () => {
  near(funktion('sin2x')(Math.PI / 4), 1, 1e-12, 'sin2x = sin(2x)');
  near(funktion('ln x')(Math.E), 1, 1e-12, 'ln ohne Klammern');
  near(funktion('e^x')(1), Math.E, 1e-12, 'e^x');
  near(funktion('sqrt(x)+√x')(9), 6, 1e-12, 'Wurzel');
  near(funktion('root(x;3)')(-8), -2, 1e-12, 'ungerade Wurzel einer negativen Zahl');
  near(funktion('x^(1/3)')(-27), -3, 1e-12, 'reelle Potenz mit Bruch');
  near(funktion('2πx')(0.5), Math.PI, 1e-12, 'π');
  near(funktion('sin^-1(x)')(1), Math.PI / 2, 1e-12, 'sin^-1 = arcsin');
  near(funktion('log(2;x)')(8), 3, 1e-12, 'log zur Basis 2');
  near(funktion('sin(x)', { winkel: Math.PI / 180 })(30), 0.5, 1e-12, 'Gradmaß');
  near(wertVon('sin(30°)'), 0.5, 1e-12, 'Gradzeichen');
  near(wertVon('2π'), 2 * Math.PI, 1e-12, 'Konstante 2π');
  near(wertVon('sqrt(2)/2'), Math.SQRT1_2, 1e-12, 'Konstante √2/2');
});

run('Ausdruck: Parameter, Ableitung, Text', () => {
  const p = new Parameter();
  p.setze('a', 3);
  const f = uebersetze(liesTerm('2ax'), { parameter: p });
  near(f(1), 6, 1e-12, '2ax mit a = 3');
  p.setze('a', 0.5);
  near(f(4), 4, 1e-12, 'Schieberegler ändert die Funktion ohne neues Übersetzen');
  check(variablen(liesTerm('a*sin(b*x+c)')).join(',') === 'a,b,x,c', 'Variablen in Reihenfolge');
  const d = ableitung(liesTerm('x^3'));
  near(uebersetze(d)(2), 12, 1e-12, '(x³)′ = 3x² bei 2');
  near(uebersetze(ableitung(liesTerm('sin(x)*x')))(0), 0, 1e-12, 'Produktregel');
  near(uebersetze(ableitung(liesTerm('ln(x^2)')))(2), 1, 1e-12, 'Kettenregel');
  check(alsText(liesTerm('2x+1')) === '((2*x)+1)', 'Textform');
  check(alsText(mitWinkel(liesTerm('sin(x)', 'formel'), Math.PI / 180)).startsWith('sin((x*'), 'Winkelmodus');
  near(uebersetze(liesTerm('U_R*I', 'formel'), { variable: 'I', parameter: (() => { const q = new Parameter(); q.setze('U_R', 2); return q; })() })(3), 6, 1e-12, 'Formelmodus mit U_R');
});

run('Ausdruck: Fehler mit Sprachschlüssel', () => {
  check(fehlerSchluessel(() => liesTerm('2*(x')) === 'ausdruck.klammerZu', 'Klammer zu fehlt');
  check(fehlerSchluessel(() => liesTerm('2x)')) === 'ausdruck.klammerAuf', 'Klammer auf fehlt');
  check(fehlerSchluessel(() => liesTerm('')) === 'ausdruck.leer', 'leer');
  check(fehlerSchluessel(() => liesTerm('x=2')) === 'ausdruck.gleich', 'Gleichheitszeichen');
  check(fehlerSchluessel(() => liesTerm('2#x')) === 'ausdruck.zeichen', 'unbekanntes Zeichen');
  check(fehlerSchluessel(() => liesTerm('|x')) === 'ausdruck.betrag', 'Betragsstrich fehlt');
  check(fehlerSchluessel(() => funktion('a*x')) === 'ausdruck.variable', 'Parameter ohne Wert');
  check(fehlerSchluessel(() => liesTerm('root(8)')) === 'ausdruck.argumente', 'falsche Zahl der Argumente');
  check(fehlerSchluessel(() => liesTerm('2+')) === 'ausdruck.unvollstaendig', 'unvollständig');
});

run('Analyse: Nullstellen, Extrema, Schnittpunkte, Integral', () => {
  near(brent((x) => x * x - 2, 0, 2), Math.SQRT2, 1e-12, 'Brent √2');
  check(brent((x) => x * x + 1, -1, 1) === null, 'kein Vorzeichenwechsel → null');
  const z = nullstellen((x) => x * x - 4, (x) => 2 * x, -5, 5, 400, 10);
  check(z.length === 2, 'zwei Nullstellen');
  near(z[0], -2, 1e-10, 'x₁ = −2');
  near(z[1], 2, 1e-10, 'x₂ = 2');
  const dz = nullstellen((x) => (x - 1) * (x - 1), (x) => 2 * (x - 1), -3, 3, 400, 10);
  check(dz.length === 1 && Math.abs(dz[0] - 1) < 1e-6, 'doppelte Nullstelle (Berührpunkt)');
  const f = (x) => x * x * x - 3 * x, d1 = (x) => 3 * x * x - 3, d2 = (x) => 6 * x;
  const m = untersuche({ f, d1, d2, exakt: true }, -3, 3, -5, 5, 400, true);
  const hp = m.find((p) => p.art === 'maximum'), tp = m.find((p) => p.art === 'minimum'), wp = m.find((p) => p.art === 'wendepunkt');
  near(hp.x, -1, 1e-9, 'Hochpunkt x'); near(hp.y, 2, 1e-9, 'Hochpunkt y');
  near(tp.x, 1, 1e-9, 'Tiefpunkt x'); near(tp.y, -2, 1e-9, 'Tiefpunkt y');
  check(wp && wp.x === 0 && wp.y === 0, 'Wendepunkt im Ursprung (gerastet)');
  check(m.filter((p) => p.art === 'nullstelle').length === 3, 'drei Nullstellen');
  const s = schnittpunkte({ f: (x) => x * x, d1: (x) => 2 * x }, { f: (x) => x + 2, d1: () => 1 }, -5, 5, -1, 25);
  check(s.length === 2, 'zwei Schnittpunkte');
  near(s[0][0], -1, 1e-10, 'S₁ x'); near(s[0][1], 1, 1e-10, 'S₁ y');
  near(s[1][0], 2, 1e-10, 'S₂ x'); near(s[1][1], 4, 1e-10, 'S₂ y');
  near(integral((x) => x * x, 0, 3).wert, 9, 1e-12, '∫ x² von 0 bis 3');
  near(integral(Math.sin, 0, Math.PI).wert, 2, 1e-12, '∫ sin von 0 bis π');
  near(integral((x) => x, 2, 0).wert, -2, 1e-12, 'vertauschte Grenzen');
});
