// komplex.test.mjs – komplexe Zahlen: Grundrechenarten, Polarform, Normierung der Winkel.
import { run, check, near } from './harness.mjs';
import { Komplex, GRAD, normGrad, normRad } from '../js/kern/komplex.js';

run('Komplex: Grundrechenarten', () => {
  const a = new Komplex(3, 4), b = new Komplex(1, -2);
  near(a.betrag, 5, 1e-12, '|3 + j4| = 5');
  check(a.plus(b).re === 4 && a.plus(b).im === 2, 'Summe');
  check(a.minus(b).re === 2 && a.minus(b).im === 6, 'Differenz');
  const p = a.mal(b);
  check(p.re === 11 && p.im === -2, 'Produkt (3 + j4)(1 − j2) = 11 − j2');
  const q = p.durch(b);
  check(q.nahe(a, 1e-12), 'Quotient kehrt das Produkt um');
  check(a.mal(2).re === 6 && a.mal(2).im === 8, 'mal reelle Zahl');
  check(a.konj().im === -4 && a.neg().re === -3, 'konjugiert, negiert');
  check(Number.isNaN(a.durch(new Komplex(0, 0)).re), 'durch 0 → NaN');
  const w = new Komplex(-4, 0).wurzel();
  check(w.nahe(new Komplex(0, 2), 1e-12), '√(−4) = j2');
  check(Komplex.summe([1, new Komplex(0, 1), new Komplex(2, 2)]).nahe(new Komplex(3, 3)), 'Summe einer Liste');
});

run('Komplex: Polarform', () => {
  const z = Komplex.polarGrad(230, 30);
  near(z.betrag, 230, 1e-12, 'Betrag');
  near(z.winkelGrad, 30, 1e-12, 'Winkel in Grad');
  near(z.re, 199.18584287042088, 1e-12, 'Realteil 230·cos 30°');
  const j = Komplex.polarGrad(5, 90);
  check(j.re === 0 && j.im === 5, '90° exakt');
  check(Komplex.polarGrad(5, -90).im === -5 && Komplex.polarGrad(5, 270).re === 0, '−90° = 270° exakt');
  near(Komplex.polar(2, Math.PI / 4).winkel, Math.PI / 4, 1e-12, 'polar im Bogenmaß');
  near(new Komplex(0, 1).exp().re, Math.cos(1), 1e-12, 'e^(j1)');
});

run('Komplex: Winkel normieren', () => {
  check(normGrad(370) === 10 && normGrad(-190) === 170 && normGrad(180) === 180, 'Grad auf (−180°, 180°]');
  near(normRad(3 * Math.PI), Math.PI, 1e-12, 'Bogenmaß 3π → π');
  near(normRad(-Math.PI / 2 - 2 * Math.PI), -Math.PI / 2, 1e-12, 'Bogenmaß −5π/2 → −π/2');
  near(GRAD * 180, Math.PI, 1e-15, 'GRAD');
});
