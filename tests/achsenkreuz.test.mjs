// achsenkreuz.test.mjs – Rechenkern des Achsenkreuzes: Achsen prüfen, Abbildung linear und logarithmisch, Linien,
// Zahlen, Lage der Achsen, Fangpunkte, Skalieren.
import { run, check } from './harness.mjs';
import {
  pruefeAchse, felder, vorgabe, neuesAchsenkreuz, abbildung, linien, zahlText, achsenLage, fangPunkte, skaliert, artVon, laenge,
  piText, uebersetzt, kurven, pruefeFunktionen, legendenHoehe, achsenFuerPunkte,
} from '../js/kern/achsenkreuz.js';
import { liesPunkte, regression, termZahl, besteRegression } from '../js/kern/regression.js';

const nah = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const gleichText = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const gleich = (a, b) => a.length === b.length && a.every((v, i) => nah(v, b[i]));

run('Achsenkreuz', () => {

// Achsen prüfen
check(pruefeAchse({ art: 'lin', min: 0, max: 10, schritt: 2, mm: 5, name: 't' }).mm === 5, 'lineare Achse bleibt');
check(pruefeAchse({ art: 'lin', min: 5, max: 5, schritt: 1, mm: 10 }) === null, 'leerer Bereich abgelehnt');
check(pruefeAchse({ art: 'lin', min: 0, max: 1, schritt: 1, mm: 10 }) === null, 'kürzer als 2 cm abgelehnt');
check(pruefeAchse({ art: 'lin', min: 0, max: 1000, schritt: 1, mm: 1 }) === null, 'zu viele Teilstriche abgelehnt');
check(pruefeAchse({ art: 'log', min: 0, max: 100, mm: 40 }) === null, 'log ab 0 abgelehnt');
check(pruefeAchse({ art: 'log', min: 100, max: 1, mm: 40 }) === null, 'log verkehrt herum abgelehnt');
check(pruefeAchse({ art: 'log', min: 0.1, max: 1000, mm: 30 }).min === 0.1, 'log 0,1 … 1000');
check(pruefeAchse({ art: 'lin', min: 0, max: 10, schritt: 0, mm: 10 }).schritt === 1, 'Teilung 0 → 1');

// Vorgaben und Arten
for (const art of ['linear', 'trig', 'halblogX', 'halblogY', 'doppeltlog']) {
  const o = neuesAchsenkreuz(100, 100, { art });
  check(!!o && artVon(o) === art, 'Vorgabe ' + art);
  check(nah(o.x + o.b / 2, 100) && nah(o.y + o.h / 2, 100), 'Mitte ' + art);
}

// lineare Abbildung: 1 cm ≙ 2 in x, 1 cm ≙ 1 in y
{
  const o = neuesAchsenkreuz(0, 0, { xa: { art: 'lin', min: -4, max: 6, schritt: 2, mm: 5, name: 'x' }, ya: { art: 'lin', min: 0, max: 5, schritt: 1, mm: 10, name: 'y' } });
  check(o.b === 50 && o.h === 50, 'Größe aus Bereich und Maßstab');
  const a = abbildung(o);
  check(gleich(a.zuMm(-4, 0), [o.x, o.y + o.h]), 'linke untere Ecke');
  check(gleich(a.zuMm(6, 5), [o.x + 50, o.y]), 'rechte obere Ecke');
  const w = a.zuWert(...a.zuMm(1.5, 2.5));
  check(nah(w[0], 1.5) && nah(w[1], 2.5), 'hin und zurück linear');
  check(gleich(linien(o.xa).map((q) => q.wert), [-4, -2, 0, 2, 4, 6]), 'Teilstriche x');
  const l = achsenLage(o);
  check(l.nullX && nah(l.ax, o.x + 20), 'y-Achse bei x = 0');
  check(l.nullY && nah(l.ay, o.y + o.h), 'x-Achse bei y = 0 (unterer Rand)');
  check(zahlText(o.xa, -2) === '−2' && zahlText(o.xa, 4) === '4', 'Zahlen linear');
}
check(zahlText({ art: 'lin', schritt: 0.5 }, 1.5).replace(',', '.') === '1.5', 'Zahl mit halber Teilung');

// logarithmische Abbildung
{
  const o = neuesAchsenkreuz(0, 0, { xa: { art: 'log', min: 1, max: 1000, mm: 40, name: 'f' }, ya: { art: 'lin', min: -40, max: 20, schritt: 20, mm: 1, name: 'A' } });
  check(o.b === 120 && o.h === 60, 'Größe halblog');
  const a = abbildung(o);
  check(nah(a.zuMm(10, -40)[0], o.x + 40) && nah(a.zuMm(100, -40)[0], o.x + 80), 'Dekaden gleich lang');
  check(nah(a.zuMm(2, 0)[0], o.x + 40 * Math.log10(2)), '2 liegt bei lg 2');
  const w = a.zuWert(...a.zuMm(37, 5));
  check(nah(w[0], 37, 1e-6) && nah(w[1], 5), 'hin und zurück log');
  const xs = linien(o.xa);
  check(xs.length === 3 * 9 + 1 && xs.filter((q) => q.haupt).length === 4, '28 Linien, 4 Hauptlinien');
  check(xs[1].wert === 2 && !xs[1].haupt && xs[9].wert === 10 && xs[9].haupt, 'Zwischenlinien 2 … 9');
  const l = achsenLage(o);
  check(!l.nullX && nah(l.ax, o.x), 'y-Achse am linken Rand (log)');
  check(l.nullY && nah(l.ay, o.y + 20), 'x-Achse bei A = 0');
  check(zahlText(o.xa, 100) === '100' && zahlText(o.xa, 0.01).replace(',', '.') === '0.01', 'Zahlen log ausgeschrieben');
  check(zahlText(o.xa, 1e6) === '10⁶' && zahlText(o.xa, 1e-5) === '10⁻⁵', 'Zehnerpotenz');
  const p = fangPunkte(o);
  check(p.length === 5 + 28 * 4, 'Fangpunkte: Ecken, Ursprung, Gitter');
  check(p.some((q) => nah(q[0], o.x + 40 * Math.log10(5)) && nah(q[1], a.zuMm(1, 0)[1])), 'Fang an der Linie 5');
}

// Trigonometrie: π-Achse
{
  const o = neuesAchsenkreuz(0, 0, { art: 'trig', funktionen: [{ term: 'sin(x)' }, { term: '2cos(x)' }, { term: '' }, { term: 'tan(x)' }] });
  check(o.b === 100 && o.h === 80 && o.xa.pi === true, 'Vorgabe Trigonometrie: −2π … 2π');
  const a = abbildung(o);
  check(nah(a.zuMm(Math.PI, 0)[0], o.x + 75) && nah(a.zuMm(-2 * Math.PI, 0)[0], o.x), 'π liegt bei 3/4 der Breite');
  check(nah(a.zuWert(o.x + 50, o.y)[0], 0) && nah(a.zuWert(o.x + 62.5, o.y)[0], Math.PI / 2), 'zurück ins Bogenmaß');
  const xs = linien(o.xa);
  check(xs.length === 9 && nah(xs[5].wert, Math.PI / 2) && xs[5].teil === 0.5, 'Teilstriche alle π/2');
  check(gleichText(xs.map((q) => zahlText(o.xa, q.wert, q.teil)), ['−2π', '−3π/2', '−π', '−π/2', '0', 'π/2', 'π', '3π/2', '2π']), 'Beschriftung in π');
  check(piText(0.25) === 'π/4' && piText(-1 / 3) === '−π/3' && piText(2.5) === '5π/2', 'Brüche von π');
  check(o.funktionen.length === 3 && o.funktionen[1].farbe === 'rot', 'leere Terme fallen weg, Farben der Reihe nach');
  const u = uebersetzt(o);
  check(u.length === 3 && u[0].name === 'f' && u[2].name === 'h', 'Namen f, g, h');
  check(nah(u[0].f(Math.PI / 2), 1) && nah(u[1].f(0), 2), 'sin und 2cos gerechnet');
  const l = kurven(o, u[0].f);
  check(l.length === 1 && l[0].length > 400, 'Sinus: eine durchgehende Linie');
  check(kurven(o, u[2].f).length >= 4, 'Tangens: an den Polen unterbrochen');
  check(legendenHoehe(o) > 14, 'Legende mit drei Zeilen');
  check(uebersetzt({ funktionen: [{ term: 'sin(' }] })[0].f === null, 'unlesbarer Term ohne Funktion');
  check(pruefeFunktionen(new Array(9).fill({ term: 'x' })).length === 6, 'höchstens sechs Funktionen');
}
// Grad
{
  const o = neuesAchsenkreuz(0, 0, { xa: { art: 'lin', min: 0, max: 360, schritt: 90, mm: 0.25, name: 'α' }, ya: { art: 'lin', min: -1, max: 1, schritt: 0.5, mm: 30, name: 'y' }, winkel: 'grad', funktionen: [{ term: 'sin(x)' }] });
  check(o.b === 90 && nah(uebersetzt(o)[0].f(90), 1) && nah(uebersetzt(o)[0].f(30), 0.5, 1e-9), 'Sinus in Grad');
}
// Kurven auf logarithmischen Achsen
{
  const o = neuesAchsenkreuz(0, 0, { art: 'doppeltlog', funktionen: [{ term: 'x^2' }, { term: 'x-10' }] });
  const u = uebersetzt(o);
  const l = kurven(o, u[0].f)[0];
  const a = abbildung(o);
  // x² ist im doppeltlogarithmischen Netz eine Gerade der Steigung 2
  const st = (l[l.length - 2 - 200] - l[0]) / 1, hoch = (l[1] - l[l.length - 1 - 200]);
  check(nah(hoch / st, 2, 1e-6), 'x² als Gerade der Steigung 2');
  check(nah(a.zuMm(10, 100)[1], o.y + o.h - 80), 'Punkt (10|100) im Netz');
  const l2 = kurven(o, u[1].f);
  check(l2.length === 1 && l2[0][0] > o.x + 39.9, 'y ≤ 0 wird auf der log-Achse ausgelassen');
}

// Regression
{
  check(gleichText(liesPunkte('1 2\n2;4,5\n\n3\t-1\nabc\n4 −2').map((p) => p.join('|')), ['1|2', '2|4.5', '3|-1', '4|-2']), 'Messpunkte lesen');
  let r = regression([[0, 1], [1, 3], [2, 5], [3, 7]], 'linear');
  check(nah(r.koeff[0], 1, 1e-9) && nah(r.koeff[1], 2, 1e-9) && nah(r.r2, 1, 1e-12) && r.term === '2*x + 1', 'Gerade 2x + 1');
  r = regression([[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8]], 'linear');
  check(nah(r.koeff[1], 1.94, 1e-9) && nah(r.koeff[0], 0.15, 1e-9) && r.r2 > 0.99 && r.r2 < 1, 'Ausgleichsgerade mit Streuung');
  r = regression([[-2, 9], [-1, 2], [0, -1], [1, 0], [2, 5]], 'quadratisch');
  check(nah(r.koeff[2], 2, 1e-9) && nah(r.koeff[1], -1, 1e-9) && nah(r.koeff[0], -1, 1e-9) && r.term === '2*x^2 - x - 1', 'Parabel 2x² − x − 1');
  r = regression([[0, 0], [1, 1], [2, 8], [3, 27], [4, 64]], 'kubisch');
  check(nah(r.koeff[3], 1, 1e-8) && Math.abs(r.koeff[0]) < 1e-8 && nah(r.f(5), 125, 1e-6), 'Kubik x³');
  r = regression([[0, 3], [1, 3 * Math.E ** 0.5], [2, 3 * Math.E], [4, 3 * Math.E ** 2]], 'exponentiell');
  check(nah(r.koeff[0], 3, 1e-9) && nah(r.koeff[1], 0.5, 1e-9) && r.term === '3*e^(0.5*x)', 'Exponential 3·e^(0,5x)');
  r = regression([[1, 2], [2, 16], [3, 54], [10, 2000]], 'potenz');
  check(nah(r.koeff[0], 2, 1e-9) && nah(r.koeff[1], 3, 1e-9) && r.term === '2*x^(3)', 'Potenz 2x³');
  r = regression([[1, 5], [Math.E, 3], [Math.E ** 2, 1]], 'logarithmisch');
  check(nah(r.koeff[0], 5, 1e-9) && nah(r.koeff[1], -2, 1e-9) && r.term === '5 - 2*ln(x)', 'Logarithmus 5 − 2 ln x');
  check(regression([[1, 1]], 'linear').fehler === 'punkte', 'zu wenige Punkte');
  check(regression([[1, 1], [2, -1]], 'exponentiell').fehler === 'positivY', 'Exponential braucht y > 0');
  check(regression([[0, 1], [2, 3]], 'potenz').fehler === 'positivX', 'Potenz braucht x > 0');
  check(regression([[1, 1], [1, 2]], 'linear').fehler === 'rechnung', 'gleiche x-Werte');
  check(termZahl(0.000012345) === '1.2345*10^(-5)' && termZahl(1234.5678) === '1234.57', 'Zahlen im Term');
  // der Term der Ausgleichskurve ist für den Plotter lesbar und ergibt dieselben Werte
  for (const [pkt, art] of [[[[1, 2.1], [2, 3.9], [3, 6.2]], 'linear'], [[[1, 2], [2, 16], [3, 54]], 'potenz'], [[[0, 3], [1, 5], [2, 8]], 'exponentiell'], [[[1, 5], [2, 3], [4, 1]], 'logarithmisch'], [[[0.001, 1e-5], [0.002, 2.1e-5], [0.003, 2.9e-5]], 'linear']]) {
    const q = regression(pkt, art);
    const z = uebersetzt({ funktionen: [{ term: q.term }] })[0];
    check(!!z.f && nah(z.f(2.5), q.f(2.5), 1e-4 * Math.max(1, Math.abs(q.f(2.5)))), 'Term lesbar: ' + art + ' ' + q.term);
  }
}

// automatische Wahl der Ausgleichskurve
{
  const reihe = (f, xs) => xs.map((x) => [x, f(x)]);
  const xs = [1, 2, 3, 4, 5, 6, 7];
  check(besteRegression(reihe((x) => 2 * x + 1, xs)).art === 'linear', 'beste: Gerade');
  check(besteRegression(reihe((x) => x * x + 1, [0, 1, 2, 3, 4, 5, 6])).art === 'quadratisch', 'beste: Parabel');
  check(besteRegression(reihe((x) => x ** 3 - 2 * x, [-3, -2, -1, 0, 1, 2, 3])).art === 'kubisch', 'beste: kubisch');
  check(besteRegression(reihe((x) => 2 * 1.5 ** x, [0, 1, 2, 3, 4, 5])).art === 'exponentiell', 'beste: exponentiell');
  check(besteRegression(reihe((x) => 3 * x ** 0.5, xs)).art === 'potenz', 'beste: Potenz');
  check(besteRegression(reihe((x) => 1 + 2 * Math.log(x), xs)).art === 'logarithmisch', 'beste: logarithmisch');
  // Gerade mit Streuung bleibt eine Gerade (kein Polynom dritten Grades durch das Rauschen)
  check(besteRegression([[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8], [5, 10.1], [6, 12.2]]).art === 'linear', 'beste: Streuung → Gerade');
  check(besteRegression([[1, 2], [3, 8]]).art === 'linear' && besteRegression([[1, 2]]).fehler === 'punkte', 'beste: zwei Punkte Gerade, einer Fehler');
  // drei Punkte: nur Kurven mit zwei Größen kommen in Frage, nie das Polynom genau durch die Punkte
  check(['linear', 'exponentiell', 'potenz', 'logarithmisch'].includes(besteRegression([[1, 1], [2, 4], [3, 9]]).art), 'beste: drei Punkte ohne Interpolation');
  check(besteRegression([[-2, -1], [0, 0], [1, 3], [4, 2]]).art === 'linear' || besteRegression([[-2, -1], [0, 0], [1, 3], [4, 2]]).art === 'quadratisch', 'beste: negative Werte ohne Log-Kurven');
  check(nah(besteRegression(reihe((x) => x * x + 1, [0, 1, 2, 3, 4, 5, 6])).r2k, 1, 1e-9), 'beste: korrigiertes R²');
}

// Achsen an die Punkte anpassen
{
  const a = achsenFuerPunkte([[0, 1], [6, 37]]);
  check(a.xa.min === 0 && a.xa.max === 6 && a.xa.schritt === 1, 'Achsen: x 0…6 Schritt 1');
  check(a.ya.min === 0 && a.ya.max === 40 && a.ya.schritt === 5, 'Achsen: y 0…40 Schritt 5');
  check(nah(laenge(a.xa), 120, 1) && nah(laenge(a.ya), 90, 1), 'Achsen: Länge 120 × 90 mm');
  const b = achsenFuerPunkte([[-3.2, 104], [4.7, 131]]);
  check(b.xa.min <= -3.2 && b.xa.max >= 4.7 && b.ya.min <= 104 && b.ya.min > 0 && b.ya.max >= 131, 'Achsen: negative x, y ohne Nullpunkt');
  const c = achsenFuerPunkte([[2, 5], [2, 5]]);
  check(!!c && c.xa.max > c.xa.min && c.ya.max > c.ya.min, 'Achsen: gleiche Punkte geben trotzdem ein Kreuz');
  const d = achsenFuerPunkte([[0.001, 2e6], [0.004, 9e6]]);
  check(!!d && d.xa.max >= 0.004 && d.ya.max >= 9e6, 'Achsen: sehr kleine und sehr große Werte');
  check(achsenFuerPunkte([]) === null, 'Achsen: ohne Punkte nichts');
}

// doppeltlog, Skalieren, Grenzen
{
  const o = neuesAchsenkreuz(0, 0, { art: 'doppeltlog' });
  const f = skaliert(o, 0.5);
  check(f.b === o.b / 2 && f.xa.mm === 20 && f.xa.max === 1000, 'Skalieren hält die Werte');
  check(skaliert(o, 0.01) === null, 'zu klein skaliert abgelehnt');
  check(fangPunkte(o).length === 5 + 16, 'zu viele Schnittpunkte → nur Hauptlinien');
  check(laenge(o.ya) === 120, 'Länge der log-Achse');
}
check(felder({ art: 'lin', min: 0, max: 0, schritt: 1, mm: 1 }, vorgabe('linear').ya) === null, 'felder lehnt ab');
check(neuesAchsenkreuz(0, 0, { xa: { art: 'log', min: -1, max: 10, mm: 40 } }) === null, 'kein Objekt aus falschen Werten');
});
