// typen-geo.test.mjs – grenzen, treffer, verschoben je geometrischem Typ; Winkel (Summe 180,0°, rechter Winkel); Namen.
import { run, check, near } from './harness.mjs';
import { grenzen, treffer, verschoben, fangPunkte, fangLinien, unbegrenzt } from '../js/modell/objekte.js';
import {
  winkelWert, winkelBogen, istRechterWinkel, naechsterPunktName, naechsterWinkelName, rechteckEcken,
} from '../js/modell/typen-geo.js';
import { zahl } from '../js/kern/zahlformat.js';

const T = 1e-9;
const stil = { farbe: 'tinte', staerke: 0, art: 'voll' };   // Stärke 0: Grenzen ohne Strichzugabe
const gleich = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

run('Geo-Typen: Punkt, Gerade, Halbgerade', () => {
  const p = { id: 'p', typ: 'punkt', x: 3, y: 4, form: 'kreuz', stil };
  check(gleich(grenzen(p), [3, 4, 3, 4]), 'Punkt: Grenzen');
  check(treffer(p, 3.5, 4, 0.5) && !treffer(p, 10, 4, 0.5), 'Punkt: Treffer');
  check(verschoben(p, 1, 2).x === 4 && verschoben(p, 1, 2).y === 6, 'Punkt: verschoben');
  check(fangPunkte(p)[0][2] === 'punkt', 'Punkt: Fangpunkt');

  const g = { id: 'g', typ: 'gerade', von: [0, 0], bis: [10, 0], stil };
  check(unbegrenzt(g), 'Gerade unbegrenzt');
  check(treffer(g, 500, 0.2, 0.5), 'Gerade: weit außerhalb der Punkte getroffen');
  check(!treffer(g, 500, 2, 0.5), 'Gerade: daneben');
  check(gleich(verschoben(g, 1, 1).von, [1, 1]), 'Gerade: verschoben');
  check(fangLinien(g)[0].art === 'gerade', 'Gerade: Fanglinie');

  const h = { id: 'h', typ: 'halbgerade', von: [0, 0], bis: [10, 0], stil };
  check(treffer(h, 500, 0.2, 0.5) && !treffer(h, -500, 0, 0.5), 'Halbgerade: nur in eine Richtung');
  check(fangPunkte(h)[0][2] === 'ende' && fangLinien(h)[0].art === 'halbgerade', 'Halbgerade: Fang');
});

run('Geo-Typen: Polygon und Rechteck', () => {
  const d = { id: 'd', typ: 'polygon', punkte: [0, 0, 10, 0, 0, 10], geschlossen: true, stil };
  check(gleich(grenzen(d), [0, 0, 10, 10]), 'Polygon: Grenzen');
  check(treffer(d, 5, 5, 0.3), 'Polygon: Schlussseite getroffen');
  check(!treffer(d, 2, 2, 0.3), 'Polygon ungefüllt: Inneres trifft nicht');
  check(treffer({ ...d, stil: { ...stil, fuellung: 'blau' } }, 2, 2, 0.3), 'Polygon gefüllt: Inneres trifft');
  check(treffer(d, 0, 5, 0.3) && !treffer({ ...d, geschlossen: false }, 0, 5, 0.3), 'offener Zug: keine Schlussseite');
  check(gleich(verschoben(d, 1, 2).punkte, [1, 2, 11, 2, 1, 12]), 'Polygon: verschoben');
  const fp = fangPunkte(d);
  check(fp.filter((p) => p[2] === 'ende').length === 3 && fp.filter((p) => p[2] === 'mitte').length === 3, 'Polygon: Ecken, Seitenmitten');
  check(fangLinien(d).length === 3 && fangLinien({ ...d, geschlossen: false }).length === 2, 'Polygon: Seiten');

  const r = { id: 'r', typ: 'rechteck', x: 0, y: 0, b: 20, h: 10, stil };
  check(gleich(grenzen(r), [0, 0, 20, 10]), 'Rechteck: Grenzen');
  check(treffer(r, 10, 0.2, 0.3) && !treffer(r, 10, 5, 0.3), 'Rechteck: Rand, nicht Inneres');
  check(treffer({ ...r, stil: { ...stil, fuellung: 'gelb' } }, 10, 5, 0.3), 'Rechteck gefüllt');
  check(verschoben(r, 3, 4).x === 3 && verschoben(r, 3, 4).y === 4, 'Rechteck: verschoben');
  // um 90° gedreht: 20 × 10 wird zu 10 × 20 um die Mitte (10|5)
  const rg = { ...r, drehung: Math.PI / 2 };
  check(gleich(grenzen(rg), [5, -5, 15, 15]), 'Rechteck gedreht: Grenzen');
  check(rechteckEcken(rg).length === 8 && fangPunkte(rg).length === 8 && fangLinien(rg).length === 4, 'Rechteck: Fang');
});

run('Geo-Typen: Kreis, Bogen, Ellipse', () => {
  const k = { id: 'k', typ: 'kreis', mitte: [10, 10], r: 5, stil };
  check(gleich(grenzen(k), [5, 5, 15, 15]), 'Kreis: Grenzen');
  check(treffer(k, 15.2, 10, 0.3) && !treffer(k, 10, 10, 0.3), 'Kreis: Rand, nicht Mitte');
  check(treffer({ ...k, stil: { ...stil, fuellung: 'rot' } }, 10, 10, 0.3), 'Kreis gefüllt');
  check(gleich(verschoben(k, 1, 1).mitte, [11, 11]), 'Kreis: verschoben');
  check(fangPunkte(k)[0][2] === 'zentrum' && fangLinien(k)[0].art === 'kreis', 'Kreis: Fang');

  // Viertelbogen rechts oben (am Bildschirm): von 0 bis π/2
  const b = { id: 'b', typ: 'bogen', mitte: [0, 0], r: 10, start: 0, ende: Math.PI / 2, stil };
  check(gleich(grenzen(b), [0, -10, 10, 0]), 'Bogen: Grenzen');
  check(treffer(b, 7.07, -7.07, 0.3), 'Bogen: getroffen');
  check(!treffer(b, 7.07, 7.07, 0.3), 'Bogen: andere Kreishälfte nicht');
  check(gleich(verschoben(b, 2, 3).mitte, [2, 3]), 'Bogen: verschoben');
  const fb = fangPunkte(b);
  check(fb.some((p) => p[2] === 'zentrum') && fb.filter((p) => p[2] === 'ende').length === 2, 'Bogen: Zentrum und Enden');

  const e = { id: 'e', typ: 'ellipse', mitte: [0, 0], rx: 20, ry: 10, drehung: 0, stil };
  check(gleich(grenzen(e), [-20, -10, 20, 10]), 'Ellipse: Grenzen');
  check(treffer(e, 20.2, 0, 0.3) && treffer(e, 0, -10.1, 0.3), 'Ellipse: Scheitel getroffen');
  check(!treffer(e, 0, 0, 0.3) && !treffer(e, 15, 0, 0.3), 'Ellipse: Inneres nicht');
  check(treffer({ ...e, stil: { ...stil, fuellung: 'gruen' } }, 15, 0, 0.3), 'Ellipse gefüllt');
  const eg = { ...e, drehung: Math.PI / 2 };
  check(gleich(grenzen(eg), [-10, -20, 10, 20]), 'Ellipse gedreht: Grenzen');
  check(treffer(eg, 0, -20, 0.3), 'Ellipse gedreht: Scheitel');
  check(fangPunkte(e).length === 5 && fangLinien(e).length === 0, 'Ellipse: nur Zentrum und Scheitel');
  check(gleich(verschoben(e, 1, 1).mitte, [1, 1]), 'Ellipse: verschoben');
});

run('Geo-Typen: Winkel', () => {
  // a rechts, b oben: 90°
  const w = { id: 'w', typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [0, -10], stil };
  near(winkelWert(w), 90, T, 'rechter Winkel: 90°');
  check(istRechterWinkel(w), 'istRechterWinkel');
  // vertauschte Schenkel: ohne ueberstumpf trotzdem 90°, Bogen beginnt beim Schenkel durch a = (10|0)
  const v = { ...w, a: [0, -10], b: [10, 0] };
  near(winkelWert(v), 90, T, 'vertauscht: 90°');
  const bv = winkelBogen(v);
  near(bv.start, 0, T, 'vertauscht: Bogen beginnt rechts');
  near(bv.ende, Math.PI / 2, T, 'vertauscht: Bogen endet oben');
  near(winkelWert({ ...w, ueberstumpf: true }), 270, T, 'überstumpf: 270°');
  check(!istRechterWinkel({ ...w, b: [10, -10] }), '45° ist nicht recht');
  check(treffer(w, 3, -3, 0.3) && !treffer(w, 3, 3, 0.3), 'Winkel: Treffer im Sektor');
  check(gleich(verschoben(w, 1, 1).scheitel, [1, 1]) && gleich(verschoben(w, 1, 1).b, [1, -9]), 'Winkel: verschoben');
  const g = grenzen(w);
  check(g[0] <= -9 && g[2] >= 9 && g[1] <= -9 && g[3] >= 9, 'Winkel: Grenzen umfassen den Bogen');

  // beliebiges Dreieck: Summe der drei Innenwinkel 180,0°
  const A = [13.7, 82.1], B = [141.3, 95.6], C = [61.9, 7.4];
  const dreieck = (s, p, q, ueber) => ({ typ: 'winkel', scheitel: s, a: p, b: q, ueberstumpf: ueber, stil });
  const summe = winkelWert(dreieck(A, B, C)) + winkelWert(dreieck(B, A, C)) + winkelWert(dreieck(C, B, A));
  near(summe, 180, 1e-9, 'Winkelsumme');
  check(zahl(summe, 1, { sprache: 'de' }) === '180,0', 'angezeigt 180,0');
  // mit einem Winkel, dessen Schenkel gegen den Uhrzeigersinn > 180° auseinanderliegen
  const s2 = winkelWert(dreieck(A, C, B)) + winkelWert(dreieck(B, C, A)) + winkelWert(dreieck(C, A, B));
  near(s2, 180, 1e-9, 'Winkelsumme bei vertauschten Schenkeln');
});

run('Geo-Typen: Namen', () => {
  check(naechsterPunktName([]) === 'A', 'erster Punkt A');
  const p = (name) => ({ typ: 'punkt', name });
  check(naechsterPunktName([p('A'), p('B'), p('D')]) === 'C', 'Lücke wird gefüllt');
  const alle = [];
  for (let i = 0; i < 26; i++) alle.push(p(String.fromCharCode(65 + i)));
  check(naechsterPunktName(alle) === 'A1', 'nach Z: A1');
  check(naechsterPunktName([...alle, p('A1')]) === 'B1', 'dann B1');
  check(naechsterPunktName([{ typ: 'text', name: 'A' }]) === 'A', 'nur Punkte zählen');
  const w = (name) => ({ typ: 'winkel', name });
  check(naechsterWinkelName([]) === 'α', 'erster Winkel α');
  check(naechsterWinkelName([w('α'), w('β'), w('γ'), w('δ'), w('ε')]) === 'φ', 'nach ε: φ');
  const griechisch = ['α', 'β', 'γ', 'δ', 'ε', 'φ', 'ψ', 'ω', 'μ', 'ν', 'ρ', 'σ', 'τ'].map(w);
  check(naechsterWinkelName(griechisch) === 'α1', 'danach α1');
});
