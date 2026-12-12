// hilfskonstruktion.test.mjs – Lot senkrecht, Mittelsenkrechte gleich weit, Winkelhalbierende halbiert, Tangenten
// berühren, Parallele parallel, freie Namen.
import { run, check, near } from './harness.mjs';
import '../js/modell/typen-basis.js';
import '../js/modell/typen-geo.js';
import {
  lot, parallele, mittelsenkrechte, winkelhalbierende, tangenten, winkelAusLinien, mitte, freierName, abstandGerade,
  linieBei, schnittGeraden,
} from '../js/kern/hilfskonstruktion.js';
import { winkelBei } from '../js/kern/geometrie.js';

const T = 1e-9;
const skalar = (u, v) => u[0] * v[0] + u[1] * v[1];
const kreuz = (u, v) => u[0] * v[1] - u[1] * v[0];
const d = (p, q) => [q[0] - p[0], q[1] - p[1]];

run('Hilfen: Lot', () => {
  const a = [3, 7], b = [41, -12], p = [10, 30];
  const r = lot(p, a, b);
  check(!r.aufLinie, 'Punkt neben der Linie');
  near(skalar(d(r.von, r.bis), d(a, b)) / 1000, 0, T, 'Lot steht senkrecht (Skalarprodukt 0)');
  near(abstandGerade(r.fuss, a, b), 0, T, 'Fußpunkt liegt auf der Linie');
  const auf = lot([22, -2.5], a, b, 0.01);
  check(auf.aufLinie, 'Punkt auf der Linie → Senkrechte');
  near(skalar(d(auf.von, auf.bis), d(a, b)) / 1000, 0, T, 'Senkrechte steht senkrecht');
  check(lot(p, a, a) === null, 'entartete Linie');
});

run('Hilfen: Parallele', () => {
  const a = [0, 0], b = [17, 5], p = [4, 20];
  const r = parallele(p, a, b);
  near(kreuz(d(r.von, r.bis), d(a, b)), 0, T, 'Kreuzprodukt 0');
  check(r.von[0] === 4 && r.von[1] === 20, 'durch den Punkt');
});

run('Hilfen: Mittelpunkt und Mittelsenkrechte', () => {
  const a = [2, 9], b = [30, -4];
  const m = mitte(a, b);
  near(m[0], 16, T, 'Mitte x');
  near(m[1], 2.5, T, 'Mitte y');
  const r = mittelsenkrechte(a, b);
  for (const t of [-3, 0.5, 7]) {
    const q = [r.von[0] + t * (r.bis[0] - r.von[0]), r.von[1] + t * (r.bis[1] - r.von[1])];
    near(Math.hypot(q[0] - a[0], q[1] - a[1]), Math.hypot(q[0] - b[0], q[1] - b[1]), 1e-9, `gleicher Abstand (t = ${t})`);
  }
  near(skalar(d(r.von, r.bis), d(a, b)), 0, T, 'senkrecht');
  check(mittelsenkrechte(a, a) === null, 'gleiche Punkte');
});

run('Hilfen: Winkelhalbierende', () => {
  const s = [5, 5], a = [25, 5], b = [5 + 10 * Math.cos(1), 5 - 10 * Math.sin(1)];
  const r = winkelhalbierende(s, a, b);
  near(winkelBei(s, a, r.bis), winkelBei(s, r.bis, b), 1e-9, 'halbiert');
  near(winkelBei(s, a, r.bis), 0.5 * 180 / Math.PI, 1e-9, 'halber Winkel');
  const gestreckt = winkelhalbierende([0, 0], [10, 0], [-10, 0]);
  near(skalar(d(gestreckt.von, gestreckt.bis), [1, 0]), 0, T, 'gestreckter Winkel: senkrecht');
  // aus zwei Linien mit Tippstellen
  const l1 = { art: 'strecke', a: [0, 0], b: [40, 0] }, l2 = { art: 'strecke', a: [0, 0], b: [20, -20] };
  const w = winkelAusLinien(l1, l2, [30, 0], [15, -15]);
  near(winkelBei(w.s, w.a, w.b), 45, 1e-9, 'Linien: 45°');
  const w2 = winkelAusLinien(l1, l2, [-30, 0], [15, -15]);
  near(winkelBei(w2.s, w2.b, w2.a), 135, 1e-9, 'andere Seite: 135°');
  check(winkelAusLinien(l1, { art: 'gerade', a: [0, 5], b: [10, 5] }, null, null) === null, 'parallel → null');
  const sg = schnittGeraden([0, 0], [1, 1], [10, 0], [10, 1]);
  near(sg[0], 10, T, 'Schnitt x');
  near(sg[1], 10, T, 'Schnitt y');
});

run('Hilfen: Tangenten', () => {
  const m = [10, 20], r = 7;
  const aussen = tangenten(m, r, [40, -5]);
  check(aussen.lage === 'aussen' && aussen.geraden.length === 2 && aussen.beruehr.length === 2, 'zwei Tangenten');
  for (const g of aussen.geraden) near(abstandGerade(m, g.von, g.bis), r, 1e-9, 'Abstand Mittelpunkt–Gerade = r');
  for (const t of aussen.beruehr) near(Math.hypot(t[0] - m[0], t[1] - m[1]), r, 1e-9, 'Berührpunkt auf dem Kreis');
  const p = [m[0] + r * Math.cos(0.7), m[1] - r * Math.sin(0.7)];
  const auf = tangenten(m, r, p, 0.01);
  check(auf.lage === 'auf' && auf.geraden.length === 1, 'auf dem Kreis: eine Tangente');
  near(abstandGerade(m, auf.geraden[0].von, auf.geraden[0].bis), r, 1e-9, 'berührt');
  check(tangenten(m, r, [11, 21]).lage === 'innen', 'innen: keine');
});

run('Hilfen: Namen und Linie am Zeiger', () => {
  check(freierName([], 'M') === 'M' && freierName(['M'], 'M') === 'M1' && freierName(['M', 'M1'], 'M') === 'M2', 'M, M1, M2');
  const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
  const objekte = [
    { id: 's', typ: 'strecke', von: [0, 0], bis: [40, 0], stil },
    { id: 'r', typ: 'rechteck', x: 0, y: 10, b: 20, h: 10, stil },
    { id: 'k', typ: 'kreis', mitte: [100, 0], r: 10, stil },
  ];
  const l = linieBei(objekte, 20, 0.5, 1, new Set(['strecke']));
  check(l && l.o.id === 's', 'Strecke getroffen');
  const sr = linieBei(objekte, 20.3, 15, 1, new Set(['strecke']));
  check(sr && sr.o.id === 'r' && sr.index === 1, 'Rechteckseite mit Index');
  check(linieBei(objekte, 100, 10.2, 1, new Set(['strecke'])) === null, 'Kreis zählt nicht als Strecke');
  check(linieBei(objekte, 100, 10.2, 1, new Set(['kreis'])).o.id === 'k', 'Kreis');
});
