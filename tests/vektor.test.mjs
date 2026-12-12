// vektor.test.mjs – Rechenkern der Vektoren: Komponenten und Betrag im Raster, Summe/Differenz/Vielfaches exakt,
// Linearkombination, Skalarprodukt, Winkel, Normale, Zerlegung, Namen; Typ Vektor (Grenzen, Treffer, Fang).
import { run, check, near } from './harness.mjs';
import {
  einheitMm, verschiebung, komponenten, betrag, richtung, ausKomponenten, ausPolar, summe, linearkombination,
  skalarprodukt, winkelZwischen, normale, zerlege, schiefeEbene, repraesentant, summeKopfAnFuss,
  summeParallelogramm, differenz, resultierende, zwischenstand, versatzDaneben, naechsterName, zerlegeName,
  nameLatex, ergebnisName, mal, KRAFT_MASSSTAB,
} from '../js/kern/vektor.js';
import { grenzen, treffer, verschoben, transformiert, fangPunkte } from '../js/modell/objekte.js';
import '../js/modell/typen-vektor.js';

const v = (von, bis, mehr = {}) => ({ id: 'v' + von.join() + bis.join(), typ: 'vektor', von, bis, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, ...mehr });
const gleich = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);   // exakt, ohne Toleranz
const kAus = (o) => komponenten(o);

run('Vektor: Einheit und Komponenten im Raster', () => {
  check(einheitMm('karo5') === 5 && einheitMm('punkte') === 5, 'Karo und Punkte: 5 mm');
  check(einheitMm('koordinaten') === 10 && einheitMm('leer') === 10 && einheitMm('mm') === 10, 'sonst 10 mm');
  // von (10|−20) nach (40|−60) mm: 3 Einheiten nach rechts, 4 nach oben (y am Bildschirm nach unten)
  const a = v([10, -20], [40, -60]);
  check(gleich(verschiebung(a), [30, -40]), 'Verschiebung in mm');
  check(gleich(kAus(a), [3, 4]), 'Komponenten (3 | 4), y nach oben');
  check(betrag(a) === 5, 'Betrag exakt 5');
  near(richtung(a), Math.atan2(4, 3), 1e-15, 'Richtungswinkel');
  // auf Karopapier (5 mm Raster) mit Maßstab 5 mm ≙ 1
  const b = v([0, 0], [15, 10], { massstab: { mm: 5, wert: 1, einheit: '' } });
  check(gleich(kAus(b), [3, -2]), 'Karo: (3 | −2)');
  check(Object.is(kAus(v([0, 0], [10, 0]))[1], 0), 'keine −0');
  check(richtung(v([0, 0], [0, 10])) === 3 * Math.PI / 2, 'nach unten: 270°');
  // Kraft: 1 cm ≙ 10 N
  const f = v([0, 0], [30, -40], { massstab: { ...KRAFT_MASSSTAB } });
  check(gleich(kAus(f), [30, 40]) && betrag(f) === 50, 'Kraft (30 N | 40 N), 50 N');
  check(gleich(ausKomponenten([3, 4]), [30, -40]), 'aus Komponenten zurück');
  check(gleich(ausKomponenten([30, 40], 10, KRAFT_MASSSTAB), [30, -40]), 'aus Kraftkomponenten zurück');
  const p = ausPolar(5, Math.atan2(4, 3));
  near(p[0], 30, 1e-12, 'aus Polar x'); near(p[1], -40, 1e-12, 'aus Polar y');
});

run('Vektor: Summe, Differenz, Vielfaches exakt', () => {
  const a = v([0, 0], [30, -10]);   // (3 | 1)
  const b = v([50, 20], [60, -20]); // (1 | 4)
  const s = summeKopfAnFuss(a, b);
  check(gleich(s.hilfen[0].von, a.bis) && gleich(verschiebung(s.hilfen[0]), verschiebung(b)), 'Kopf an Fuß: b′ am Kopf von a');
  check(gleich(kAus(v(s.ergebnis.von, s.ergebnis.bis)), [4, 5]), 'a + b = (4 | 5) exakt');
  const p = summeParallelogramm(a, b);
  check(gleich(p.ergebnis.bis, s.ergebnis.bis) && gleich(p.ergebnis.von, a.von), 'Parallelogramm: gleiche Diagonale');
  check(p.hilfen.length === 3, 'Parallelogramm: b′ an den Fuß von a und zwei Gegenseiten');
  const pg = summeParallelogramm(a, v([0, 0], [10, -40]));
  check(pg.hilfen.length === 2, 'gemeinsamer Fuß: nur die Gegenseiten');
  const d = differenz(a, b);
  check(gleich(kAus(v(d.ergebnis.von, d.ergebnis.bis)), [2, -3]), 'a − b = (2 | −3) exakt');
  const d2 = differenz(a, v([0, 0], [10, -40]));
  check(gleich(d2.ergebnis.von, [10, -40]) && gleich(d2.ergebnis.bis, a.bis), 'gemeinsamer Fuß: von Kopf b zu Kopf a');
  check(gleich(mal(3, verschiebung(a)), [90, -30]) && gleich(mal(-0.5, verschiebung(a)), [-15, 5]), 'k · a exakt');
  check(gleich(mal(0, verschiebung(a)), [0, 0]) && Object.is(mal(0, [-3, 2])[0], 0), '0 · a ohne −0');
  check(gleich(summe([verschiebung(a), verschiebung(b), mal(-1, verschiebung(b))]), verschiebung(a)), 'a + b − b = a');
  check(gleich(linearkombination([[2, verschiebung(a)], [-3, verschiebung(b)]]), [30, 100]), '2a − 3b exakt');
  const r = resultierende([a, b, v([0, 0], [-20, 0])]);
  check(r.hilfen.length === 2 && gleich(kAus(v(r.ergebnis.von, r.ergebnis.bis)), [2, 5]), 'Resultierende von drei Kräften');
  check(gleich(repraesentant([5, 5], [10, -20]).bis, [15, -15]), 'Repräsentant');
});

run('Vektor: Skalarprodukt, Winkel, Normale, Zerlegung', () => {
  const a = v([0, 0], [30, -40]), b = v([0, 0], [40, 30]);
  check(skalarprodukt(a, b) === 0, 'senkrecht: Skalarprodukt 0');
  near(winkelZwischen(a, b), Math.PI / 2, 1e-15, 'Winkel 90°');
  check(skalarprodukt(a, v([0, 0], [10, -10])) === 7, '(3|4)·(1|1) = 7');
  near(winkelZwischen(v([0, 0], [10, 0]), v([5, 5], [15, -5])), Math.PI / 4, 1e-15, 'Winkel 45° bei verschiedenem Fuß');
  check(Number.isNaN(winkelZwischen(a, v([1, 1], [1, 1]))), 'Nullvektor: kein Winkel');
  check(gleich(normale([30, -40]), [-40, -30]), 'Normale: um +90° gedreht');
  check(skalarprodukt(a, v([0, 0], normale(verschiebung(a)))) === 0, 'Normale steht senkrecht');
  const z = zerlege([30, -40], 0, Math.PI / 2);
  check(Math.abs(z[0][0] - 30) < 1e-12 && Math.abs(z[0][1]) < 1e-12 && Math.abs(z[1][0]) < 1e-12 && Math.abs(z[1][1] + 40) < 1e-12, 'Zerlegung längs der Achsen');
  // schiefe Ebene 30°: Gewichtskraft 50 N nach unten (5 cm)
  const se = schiefeEbene([0, 50], Math.PI / 6);
  near(Math.hypot(...se.hang), 25, 1e-12, 'Hangabtrieb = G · sin α');
  near(Math.hypot(...se.normal), 50 * Math.cos(Math.PI / 6), 1e-12, 'Normalanteil = G · cos α');
  near(se.hang[0] + se.normal[0], 0, 1e-12, 'Summe = G (x)');
  near(se.hang[1] + se.normal[1], 50, 1e-12, 'Summe = G (y)');
  check(se.hang[0] > 0 && se.hang[1] > 0, 'hangabwärts nach rechts unten');
});

run('Vektor: Versatz, Animation, Namen', () => {
  const a = v([0, 0], [30, 0]);
  check(gleich(versatzDaneben(a, 10), [0, -20]), 'Versatz links der Laufrichtung, 2 Einheiten');
  check(versatzDaneben(v([0, 0], [10, -10]), 5).every((x) => x % 5 === 0), 'Versatz auf dem Raster');
  check(gleich(zwischenstand([0, 0], [10, 20], 0), [0, 0]) && gleich(zwischenstand([0, 0], [10, 20], 1), [10, 20]), 'Animation: Anfang und Ende');
  check(naechsterName([]) === 'a', 'erster Name a');
  check(naechsterName([v([0, 0], [1, 1], { name: 'a' }), v([0, 0], [1, 2], { name: 'c' })]) === 'b', 'freier Name b');
  check(naechsterName([v([0, 0], [1, 1], { name: 'F_1' })], true) === 'F_2', 'Kräfte: F_2');
  const st = zerlegeName('F_R');
  check(st.length === 1 && st[0].text === 'F' && st[0].index === 'R' && st[0].pfeil, 'F_R: Pfeil über F, Index R');
  const ab = zerlegeName('AB');
  check(ab.length === 1 && ab[0].text === 'AB' && ab[0].pfeil, 'AB: ein Pfeil über beide');
  const lk = zerlegeName('2a-b');
  check(lk.length === 4 && lk[0].text === '2' && !lk[0].pfeil && lk[1].text === 'a' && lk[2].text === '−', '2a−b zerlegt');
  check(nameLatex('a+b') === '\\vec{a}+\\vec{b}' && nameLatex('AB') === '\\overrightarrow{AB}' && nameLatex('F_1') === '\\vec{F}_{1}', 'LaTeX der Namen');
  check(ergebnisName('summe', ['a', 'b']) === 'a+b' && ergebnisName('differenz', ['a', 'b']) === 'a-b', 'Namen Summe, Differenz');
  check(ergebnisName('gegen', ['a']) === '-a' && ergebnisName('vielfach', ['a'], [2]) === '2a' && ergebnisName('vielfach', ['a'], [-1]) === '-a', 'Namen Gegen, Vielfach');
  check(ergebnisName('linear', ['a', 'b'], [2, -3]) === '2a-3b' && ergebnisName('linear', ['a', 'b'], [1, 1]) === 'a+b', 'Name Linearkombination');
  check(ergebnisName('gegen', ['a+b']) === '-(a+b)', 'zusammengesetzt in Klammern');
});

run('Vektor: Typ (Grenzen, Treffer, Fang, Verschieben)', () => {
  const a = v([0, 0], [30, -40], { name: 'a' });
  const g = grenzen(a);
  check(g[0] < 0 && g[1] < -40 && g[2] > 30 && g[3] > 0, 'Grenzen mit Rand');
  check(treffer(a, 15, -20, 0.5) && !treffer(a, 20, 0, 0.5), 'Treffer auf dem Schaft');
  const f = fangPunkte(a);
  check(f.length === 2 && f.every((p) => p[2] === 'ende') && f[1][0] === 30 && f[1][1] === -40, 'Fang an Fuß und Spitze');
  const s = verschoben(a, 10, 20);
  check(gleich(s.von, [10, 20]) && gleich(s.bis, [40, -20]), 'verschoben');
  check(gleich(verschiebung({ ...a, ...s }), verschiebung(a)), 'Verschieben ändert die Komponenten nicht');
  const t = transformiert(a, [0, -1, 1, 0, 0, 0]);  // Drehung um 90°
  check(t && Math.abs(t.bis[0] + 40) < 1e-12 && Math.abs(t.bis[1] + 30) < 1e-12, 'gedreht');
  const o = grenzen({ ...a, von: [50, 50], bis: [60, 50], anzeige: { ortsvektor: true } });
  check(o[0] < 0 && o[1] < 0, 'Ortsvektor: Grenzen schließen den Ursprung ein');
});
