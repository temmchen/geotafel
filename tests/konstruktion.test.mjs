// konstruktion.test.mjs – Hilfsrechnungen der Konstruktionswerkzeuge: Winkel-Differenz und Schwenk, Bogen aus Schwenk
// und aus drei Angaben, Rechteck/Ellipse aus zwei Ecken, Winkel aus zwei Linien, Streckenwinkel, Punkte und Namen.
import { run, check, near } from './harness.mjs';
import {
  winkelDifferenz, schwenkWeiter, bogenAusSchwenk, bogenAusDreiAngaben, rechteckAusEcken, ellipseAusEcken,
  quadratischeEcke, geradenSchnittpunkt, winkelAusLinien, streckenWinkel, gleicherPunkt, fehlendePunkte, freierName,
} from '../js/kern/konstruktion.js';
import { winkelBei, TAU } from '../js/kern/geometrie.js';
import { punktBeiWinkel } from '../js/kern/schnitt.js';
import { winkelWert } from '../js/modell/typen-geo.js';

const T = 1e-9;
const PI = Math.PI;

run('Konstruktion: Winkel-Differenz und Schwenk', () => {
  near(winkelDifferenz(0, PI / 2), PI / 2, T, '0 → 90°');
  near(winkelDifferenz(PI / 2, 0), -PI / 2, T, '90° → 0');
  near(winkelDifferenz(3 * PI / 4, -3 * PI / 4), PI / 2, T, 'über ±180° hinweg');
  near(winkelDifferenz(-3 * PI / 4, 3 * PI / 4), -PI / 2, T, 'rückwärts über ±180°');
  near(winkelDifferenz(0, PI), PI, T, 'genau 180° = +π');
  near(winkelDifferenz(0, 5 * TAU + 0.1), 0.1, T, 'Vielfache von 2π');
  // in 10°-Schritten eineinhalb Runden gegen den Uhrzeigersinn
  let s = 0, alt = 0;
  for (let i = 1; i <= 54; i++) {
    const w = Math.atan2(Math.sin(i * PI / 18), Math.cos(i * PI / 18));
    s = schwenkWeiter(s, alt, w);
    alt = w;
  }
  near(s, 3 * PI, 1e-9, 'Schwenk 540°');
  s = 0; alt = 0;
  for (let i = 1; i <= 9; i++) { const w = -i * PI / 18; s = schwenkWeiter(s, alt, w); alt = w; }
  near(s, -PI / 2, 1e-9, 'Schwenk im Uhrzeigersinn negativ');
});

run('Konstruktion: Bogen aus Schwenk', () => {
  const m = [10, 20];
  // Start rechts vom Mittelpunkt (Richtung 0), 90° gegen den Uhrzeigersinn → bis oben
  let b = bogenAusSchwenk(m, [15, 20], PI / 2);
  check(b.typ === 'bogen', 'Bogen');
  near(b.r, 5, T, 'Radius');
  near(b.start, 0, T, 'Start');
  near(b.ende, PI / 2, T, 'Ende');
  // 90° im Uhrzeigersinn: von rechts nach unten; das Modell läuft gegen den Uhrzeigersinn von unten nach rechts
  b = bogenAusSchwenk(m, [15, 20], -PI / 2);
  near(b.start, 3 * PI / 2, T, 'Uhrzeigersinn: Start = Endpunkt (unten)');
  near(b.ende, 2 * PI, T, 'Uhrzeigersinn: Ende = Startpunkt');
  const [ex, ey] = punktBeiWinkel(m, 5, b.start);
  near(ex, 10, 1e-9, 'Endpunkt unten x');
  near(ey, 25, 1e-9, 'Endpunkt unten y (y nach unten)');
  // mehr als eine volle Runde → Kreis
  b = bogenAusSchwenk(m, [10, 13], 2 * PI + 0.2);
  check(b.typ === 'kreis' && Math.abs(b.r - 7) < T && b.mitte[0] === 10, 'volle Runde = Kreis');
  b = bogenAusSchwenk(m, [10, 13], -2 * PI);
  check(b.typ === 'kreis', 'volle Runde rückwärts = Kreis');
  // Start oben (π/2), 270° gegen den Uhrzeigersinn
  b = bogenAusSchwenk(m, [10, 15], 1.5 * PI);
  near(b.start, PI / 2, T, 'Start oben');
  near(b.ende - b.start, 1.5 * PI, T, 'Spanne 270°');
  check(b.start >= 0 && b.start < TAU, 'Start normiert');
});

run('Konstruktion: Bogen aus drei Angaben', () => {
  const m = [0, 0];
  let b = bogenAusDreiAngaben(m, [4, 0], [0, -9]);       // rechts → oben, Radius vom ersten Punkt
  near(b.r, 4, T, 'Radius aus dem ersten Punkt');
  near(b.start, 0, T, 'Start rechts');
  near(b.ende, PI / 2, T, 'Ende oben (gegen den Uhrzeigersinn)');
  b = bogenAusDreiAngaben(m, [4, 0], [0, -9], false);    // im Uhrzeigersinn: der große Bogen über unten und links
  near(b.ende - b.start, 1.5 * PI, T, 'im Uhrzeigersinn 270°');
  near(b.start, PI / 2, T, 'im Uhrzeigersinn beginnt das Modell beim Endpunkt');
  b = bogenAusDreiAngaben(m, [4, 0], [8, 0]);
  check(b.typ === 'kreis', 'gleiche Richtung = Vollkreis');
});

run('Konstruktion: Rechteck und Ellipse aus zwei Ecken', () => {
  let r = rechteckAusEcken([10, 20], [4, 28]);
  check(r.x === 4 && r.y === 20 && r.b === 6 && r.h === 8, 'Rechteck aus beliebigen Ecken');
  r = rechteckAusEcken([10, 20], [4, 28], true);
  check(r.b === 8 && r.h === 8 && r.x === 2 && r.y === 20, 'Quadrat in Zugrichtung');
  const q = quadratischeEcke([0, 0], [3, -5]);
  check(q[0] === 5 && q[1] === -5, 'quadratische Ecke behält die Richtung');
  let e = ellipseAusEcken([0, 0], [10, 4]);
  check(e.mitte[0] === 5 && e.mitte[1] === 2 && e.rx === 5 && e.ry === 2, 'Ellipse');
  e = ellipseAusEcken([0, 0], [-10, 4], true);
  check(e.rx === 5 && e.ry === 5 && e.mitte[0] === -5 && e.mitte[1] === 5, 'Kreis mit Umschalt');
});

run('Konstruktion: Winkel aus zwei Linien', () => {
  const s1 = { art: 'strecke', a: [0, 0], b: [40, 0] };
  const s2 = { art: 'strecke', a: [10, 10], b: [30, -10] };   // schneidet s1 in (20|0) unter 45°
  const p = geradenSchnittpunkt(s1, s2);
  near(p[0], 20, 1e-9, 'Schnittpunkt x');
  near(p[1], 0, 1e-9, 'Schnittpunkt y');
  check(geradenSchnittpunkt(s1, { a: [0, 5], b: [10, 5] }) === null, 'parallel → null');
  // Strecken, die sich erst verlängert schneiden
  const s3 = { art: 'strecke', a: [0, 0], b: [10, 0] };
  const s4 = { art: 'strecke', a: [20, -5], b: [20, -15] };
  const w0 = winkelAusLinien(s3, [5, 0], s4, [20, -10]);
  check(w0 && gleicherPunkt(w0.scheitel, [20, 0], 1e-9), 'Scheitel auf den Verlängerungen');
  near(winkelWert(w0), 90, 1e-9, 'rechter Winkel');
  // die Tippstellen wählen den Winkel: links + rechts oben = 135°, rechts + rechts oben = 45°
  let w = winkelAusLinien(s1, [5, 0], s2, [28, -8]);
  near(winkelWert(w), 135, 1e-9, 'links und rechts oben: 135°');
  w = winkelAusLinien(s1, [35, 0], s2, [28, -8]);
  near(winkelWert(w), 45, 1e-9, 'rechts und rechts oben: 45°');
  // Tipp genau im Scheitel → Schenkel zum ferneren Ende
  w = winkelAusLinien(s1, [20, 0], s2, [28, -8]);
  check(gleicherPunkt(w.a, [0, 0], 1e-9), 'Tipp im Scheitel: fernes Ende als Schenkelpunkt');
  check(winkelAusLinien(s1, [5, 0], { art: 'kreis', m: [0, 0], r: 3 }, [3, 0]) === null, 'Kreis ist keine gerade Linie');
  check(winkelAusLinien(s1, [5, 0], { art: 'gerade', a: [0, 3], b: [9, 3] }, [5, 3]) === null, 'parallele Linien → null');
});

run('Konstruktion: Dreieckswinkel summieren sich auf 180°', () => {
  const A = [0, 0], B = [73, 0], C = [21, -48];
  const ab = { art: 'strecke', a: A, b: B }, bc = { art: 'strecke', a: B, b: C }, ca = { art: 'strecke', a: C, b: A };
  const mitte = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const wa = winkelAusLinien(ab, mitte(A, B), ca, mitte(C, A));
  const wb = winkelAusLinien(ab, mitte(A, B), bc, mitte(B, C));
  const wc = winkelAusLinien(bc, mitte(B, C), ca, mitte(C, A));
  const summe = winkelWert(wa) + winkelWert(wb) + winkelWert(wc);
  near(summe, 180, 1e-9, 'Summe 180°');
  check(Math.abs(winkelWert(wa) - winkelBei(A, B, C)) < 1e-9, 'Winkel bei A wie aus drei Punkten');
});

run('Konstruktion: Streckenwinkel', () => {
  near(streckenWinkel([0, 0], [10, 0]), 0, T, 'waagrecht');
  near(streckenWinkel([0, 0], [10, -10]), 45, T, 'steigend (y nach unten)');
  near(streckenWinkel([10, -10], [0, 0]), 45, T, 'Zugrichtung egal');
  near(streckenWinkel([0, 0], [10, 10]), -45, T, 'fallend negativ');
  near(streckenWinkel([0, 0], [0, -10]), 90, T, 'senkrecht 90°');
  near(streckenWinkel([0, 0], [0, 10]), 90, T, 'senkrecht nach unten auch 90°');
  check(streckenWinkel([3, 3], [3, 3]) === 0, 'ohne Länge 0');
});

run('Konstruktion: Punkte und Namen', () => {
  const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
  const objekte = [
    { id: 'a', typ: 'punkt', x: 0, y: 0, name: 'A', form: 'kreuz', stil },
    { id: 'm', typ: 'punkt', x: 50, y: 50, name: 'M', form: 'kreuz', stil },
    { id: 'v', typ: 'punkt', x: 9, y: 9, name: 'M1', form: 'kreuz', stil, versteckt: true },
    { id: 's', typ: 'strecke', von: [5, 5], bis: [9, 9], stil },
  ];
  const f = fehlendePunkte(objekte, [[0.001, 0], [5, 5], [5, 5], [9, 9]]);
  check(f.length === 2 && f[0][0] === 5 && f[1][0] === 9, 'vorhandene Punkte nicht doppeln, Endpunkt der Strecke schon');
  check(fehlendePunkte([], [[1, 1], [1.005, 1]]).length === 1, 'doppelte Stellen nur einmal');
  check(freierName([], 'M') === 'M', 'M frei');
  check(freierName(objekte, 'M') === 'M2', 'M und M1 belegt → M2');
  check(gleicherPunkt([1, 1], [1, 1.5], 0.6) && !gleicherPunkt([1, 1], [1, 1.5], 0.4), 'gleicher Punkt mit Toleranz');
});
