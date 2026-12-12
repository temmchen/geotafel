// schnitt.test.mjs – Schnittpunkte (exakt gegen von Hand gerechnete Werte), Begrenzung, Berührung, nächster Punkt.
import { run, check, near } from './harness.mjs';
import { schnitt, naechsterPunkt, aufLinie, bogenEnthaelt, linienGrenzen } from '../js/kern/schnitt.js';
import {
  winkelBei, kreisDurchDreiPunkte, mittelpunkt, fusspunkt, drehe, polygonEnthaelt, normiereWinkel,
} from '../js/kern/geometrie.js';

const T = 1e-9;
const G = (a, b) => ({ art: 'gerade', a, b });
const S = (a, b) => ({ art: 'strecke', a, b });
const H = (a, b) => ({ art: 'halbgerade', a, b });
const K = (m, r) => ({ art: 'kreis', m, r });
const B = (m, r, start, ende) => ({ art: 'bogen', m, r, start, ende });

/// Punkte sortiert nach x, dann y
const sortiert = (p) => p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);

function punkte(ist, soll, name) {
  check(ist.length === soll.length, `${name}: ${soll.length} Punkt(e), nicht ${ist.length}`);
  if (ist.length !== soll.length) return;
  const a = sortiert(ist), b = sortiert(soll);
  for (let i = 0; i < a.length; i++) {
    near(a[i][0], b[i][0], T, `${name}: x${i}`);
    near(a[i][1], b[i][1], T, `${name}: y${i}`);
  }
}

run('Schnitt: Gerade–Gerade', () => {
  // y = x und y = −x + 10 → (5|5)
  punkte(schnitt(G([0, 0], [1, 1]), G([0, 10], [1, 9])), [[5, 5]], 'Diagonalen');
  // x = 3 und y = 7
  punkte(schnitt(G([3, 0], [3, 1]), G([0, 7], [1, 7])), [[3, 7]], 'achsparallel');
  // 2x + y = 7 durch (0|7),(3.5|0); x − y = −1 durch (0|1),(1|2) → x = 2, y = 3
  punkte(schnitt(G([0, 7], [3.5, 0]), G([0, 1], [1, 2])), [[2, 3]], 'schräg');
  punkte(schnitt(G([0, 0], [1, 2]), G([5, 0], [6, 2])), [], 'parallel');
  punkte(schnitt(G([0, 0], [1, 2]), G([2, 4], [3, 6])), [], 'deckungsgleich');
  // große und kleine Koordinaten
  punkte(schnitt(G([1e6, 1e6], [1e6 + 1, 1e6 + 1]), G([1e6, 1e6 + 10], [1e6 + 1, 1e6 + 9])), [[1e6 + 5, 1e6 + 5]], 'groß');
  punkte(schnitt(G([0, 0], [1e-4, 1e-4]), G([0, 1e-3], [1e-4, 0.9e-3])), [[5e-4, 5e-4]], 'klein');
});

run('Schnitt: Strecke und Halbgerade begrenzen', () => {
  punkte(schnitt(S([0, 0], [10, 10]), S([0, 10], [10, 0])), [[5, 5]], 'Strecken kreuzen');
  punkte(schnitt(S([0, 0], [4, 4]), S([0, 10], [10, 0])), [], 'Strecke zu kurz');
  punkte(schnitt(S([0, 0], [5, 5]), S([0, 10], [10, 0])), [[5, 5]], 'Endpunkt berührt');
  punkte(schnitt(S([0, 0], [4, 4]), G([0, 10], [10, 0])), [], 'Strecke vor Gerade');
  punkte(schnitt(H([0, 0], [1, 1]), G([0, 10], [1, 9])), [[5, 5]], 'Halbgerade vorwärts');
  punkte(schnitt(H([0, 0], [-1, -1]), G([0, 10], [1, 9])), [], 'Halbgerade rückwärts');
  punkte(schnitt(H([5, 5], [6, 6]), G([0, 10], [1, 9])), [[5, 5]], 'Halbgerade beginnt im Schnitt');
});

run('Schnitt: Gerade–Kreis', () => {
  // Kreis r = 5 um (0|0), Gerade y = 3 → x = ±4
  punkte(schnitt(G([-10, 3], [10, 3]), K([0, 0], 5)), [[-4, 3], [4, 3]], 'Sehne');
  punkte(schnitt(K([0, 0], 5), G([-10, 3], [10, 3])), [[-4, 3], [4, 3]], 'Reihenfolge egal');
  punkte(schnitt(G([-10, 5], [10, 5]), K([0, 0], 5)), [[0, 5]], 'Tangente');
  punkte(schnitt(G([-10, 6], [10, 6]), K([0, 0], 5)), [], 'vorbei');
  // schräg: Gerade y = x durch Kreis r = √2 um (0|0) → (±1|±1)
  punkte(schnitt(G([0, 0], [3, 3]), K([0, 0], Math.SQRT2)), [[-1, -1], [1, 1]], 'Diagonale');
  // verschoben: Kreis um (10|20) r = 13, Gerade x = 15 → y = 20 ± 12
  punkte(schnitt(G([15, 0], [15, 1]), K([10, 20], 13)), [[15, 8], [15, 32]], 'senkrecht');
  punkte(schnitt(S([0, 3], [10, 3]), K([0, 0], 5)), [[4, 3]], 'Strecke nur rechts');
  punkte(schnitt(H([0, 3], [1, 3]), K([0, 0], 5)), [[4, 3]], 'Halbgerade nur rechts');
  punkte(schnitt(S([-2, 3], [2, 3]), K([0, 0], 5)), [], 'Strecke ganz innen');
  // groß: Kreis um (1e6|1e6) r = 5
  punkte(schnitt(G([0, 1e6 + 3], [1, 1e6 + 3]), K([1e6, 1e6], 5)), [[1e6 - 4, 1e6 + 3], [1e6 + 4, 1e6 + 3]], 'groß');
  punkte(schnitt(G([-1, 3e-4], [1, 3e-4]), K([0, 0], 5e-4)), [[-4e-4, 3e-4], [4e-4, 3e-4]], 'klein');
});

run('Schnitt: Kreis–Kreis', () => {
  // r = 50 um (0|0) und (60|0): x = 30, y = ±40
  punkte(schnitt(K([0, 0], 50), K([60, 0], 50)), [[30, -40], [30, 40]], 'zwei Punkte');
  // r1 = 5 um (0|0), r2 = 3 um (4|0): a = (16 + 25 − 9)/8 = 4, h = 3 → (4|±3)
  punkte(schnitt(K([0, 0], 5), K([4, 0], 3)), [[4, -3], [4, 3]], 'ungleich');
  punkte(schnitt(K([0, 0], 5), K([10, 0], 5)), [[5, 0]], 'außen berührt');
  punkte(schnitt(K([0, 0], 5), K([2, 0], 3)), [[5, 0]], 'innen berührt');
  punkte(schnitt(K([0, 0], 5), K([20, 0], 5)), [], 'getrennt');
  punkte(schnitt(K([0, 0], 5), K([1, 0], 1)), [], 'innen liegend');
  punkte(schnitt(K([0, 0], 5), K([0, 0], 5)), [], 'deckungsgleich');
  punkte(schnitt(K([0, 0], 5), K([0, 0], 3)), [], 'konzentrisch');
  // schräg verschoben: Mittelpunkte (10|10) und (13|14), d = 5, r1 = 5, r2 = 5 → a = 2,5, h = √18,75
  const h = Math.sqrt(18.75), ex = 0.6, ey = 0.8;
  punkte(schnitt(K([10, 10], 5), K([13, 14], 5)),
    [[11.5 - h * ey, 12 + h * ex], [11.5 + h * ey, 12 - h * ex]], 'schräg');
  punkte(schnitt(K([1e6, 1e6], 50), K([1e6 + 60, 1e6], 50)), [[1e6 + 30, 1e6 - 40], [1e6 + 30, 1e6 + 40]], 'groß');
  punkte(schnitt(K([0, 0], 5e-3), K([6e-3, 0], 5e-3)), [[3e-3, -4e-3], [3e-3, 4e-3]], 'klein');
});

run('Schnitt: Bögen begrenzen', () => {
  // (30|−40) liegt am Bildschirm oben: Richtung von (0|0) atan2(40, 30) ≈ 0,927
  const o1 = B([0, 0], 50, 0.5, 1.5), u1 = B([0, 0], 50, -1.5, -0.5);
  punkte(schnitt(o1, K([60, 0], 50)), [[30, -40]], 'oberer Bogen');
  punkte(schnitt(u1, K([60, 0], 50)), [[30, 40]], 'unterer Bogen');
  // (30|−40) von (60|0) aus: atan2(40, −30) ≈ 2,214
  punkte(schnitt(o1, B([60, 0], 50, 1.8, 2.6)), [[30, -40]], 'zwei Bögen');
  punkte(schnitt(o1, B([60, 0], 50, 2.4, 3.0)), [], 'Bögen verfehlen sich');
  punkte(schnitt(G([-100, -40], [100, -40]), o1), [[30, -40]], 'Gerade–Bogen');
  // Bogen über 0 hinweg (start < 0)
  punkte(schnitt(B([0, 0], 5, -0.7, 0.7), G([4, -10], [4, 10])), [[4, -3], [4, 3]], 'Bogen über 0');
  punkte(schnitt(B([0, 0], 5, -0.3, 0.3), G([4, -10], [4, 10])), [], 'Bogen über 0 zu kurz');
  check(bogenEnthaelt(B([0, 0], 1, 5.5, 7), 0.2), 'über 2π hinaus');
  check(!bogenEnthaelt(B([0, 0], 1, 5.5, 7), 1), 'außerhalb');
  check(bogenEnthaelt(B([0, 0], 1, 0, 2 * Math.PI), 4), 'Vollbogen');
});

run('Schnitt: nächster Punkt, aufLinie, Grenzen', () => {
  let p = naechsterPunkt(S([0, 0], [10, 0]), 15, 3);
  check(p.x === 10 && p.y === 0, 'Strecke: Endpunkt');
  near(p.abstand, Math.hypot(5, 3), T, 'Strecke: Abstand');
  p = naechsterPunkt(G([0, 0], [10, 0]), 15, 3);
  check(p.x === 15 && p.y === 0 && p.abstand === 3, 'Gerade: Lot');
  p = naechsterPunkt(H([0, 0], [10, 0]), -5, 3);
  check(p.x === 0 && p.y === 0, 'Halbgerade: Anfang');
  p = naechsterPunkt(K([0, 0], 5), 0, -8);
  check(Math.abs(p.x) < T && Math.abs(p.y + 5) < T && Math.abs(p.abstand - 3) < T, 'Kreis');
  p = naechsterPunkt(B([0, 0], 5, 0, Math.PI / 2), 0, 8);       // unten, Bogen nur rechts oben
  near(p.x, 5, T, 'Bogen: nächstes Ende x');
  near(p.y, 0, T, 'Bogen: nächstes Ende y');
  check(aufLinie(K([0, 0], 5), 3, 4.1, 0.2), 'aufLinie: ja');
  check(!aufLinie(K([0, 0], 5), 3, 4.5, 0.2), 'aufLinie: nein');
  const g = linienGrenzen(B([0, 0], 10, 0, Math.PI / 2));
  check(Math.abs(g[0]) < T && Math.abs(g[1] + 10) < T && g[2] === 10 && Math.abs(g[3]) < T, 'Grenzen Viertelbogen');
  const h = linienGrenzen(H([0, 0], [1, -1]));
  check(h[0] === 0 && h[1] === -Infinity && h[2] === Infinity && h[3] === 0, 'Grenzen Halbgerade');
  check(linienGrenzen(G([0, 0], [1, 0]))[1] === 0, 'Grenzen waagrechte Gerade');
});

run('Geometrie: Ergänzungen', () => {
  near(winkelBei([0, 0], [10, 0], [0, -10]), 90, T, 'a rechts, b oben → 90°');
  near(winkelBei([0, 0], [0, -10], [10, 0]), 270, T, 'umgekehrt → 270°');
  const k = kreisDurchDreiPunkte([5, 0], [-5, 0], [0, 5]);
  check(k && Math.abs(k.m[0]) < T && Math.abs(k.m[1]) < T && Math.abs(k.r - 5) < T, 'Umkreis');
  check(kreisDurchDreiPunkte([0, 0], [1, 1], [2, 2]) === null, 'kollinear → null');
  const m = mittelpunkt([0, 0], [4, 6]);
  check(m[0] === 2 && m[1] === 3, 'Mittelpunkt');
  const f = fusspunkt([3, 5], [0, 0], [10, 0]);
  check(f[0] === 3 && f[1] === 0, 'Fußpunkt');
  const d = drehe(10, 0, 0, 0, Math.PI / 2);                    // gegen den Uhrzeigersinn → nach oben
  check(Math.abs(d[0]) < T && Math.abs(d[1] + 10) < T, 'drehen');
  check(polygonEnthaelt([0, 0, 10, 0, 10, 10, 0, 10], 5, 5), 'im Quadrat');
  check(!polygonEnthaelt([0, 0, 10, 0, 10, 10, 0, 10], 15, 5), 'außerhalb');
  near(normiereWinkel(-Math.PI / 2), 1.5 * Math.PI, T, 'normieren');
  check(normiereWinkel(-1e-17) === 0 || normiereWinkel(-1e-17) < 2 * Math.PI, 'normieren < 2π');
});
