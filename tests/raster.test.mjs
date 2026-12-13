// raster.test.mjs – reine Hilfsrechnungen des Papiers: Deckkraft, sichtbare Indizes, Stufen, Beschriftungsschritt.
import { run, check, near } from './harness.mjs';
import {
  PAPIERE, LINEATUREN, deckkraft, sichtbareIndizes, rest, scharf, geraeteBreite, stufen, sichtbareStufen,
  beschriftungsSchritt, abstandsBereich,
} from '../js/ansicht/raster.js';

run('Raster: Kennungen', () => {
  for (const p of ['karo5', 'kaestchen10', 'mm', 'linien', 'punkte', 'leer', 'koordinaten', 'polar', 'iso']) {
    check(PAPIERE.includes(p), 'Papier ' + p);
  }
  check(LINEATUREN.join() === '6,8,10', 'Lineaturen 6, 8, 10');
});

run('Raster: Deckkraft', () => {
  check(deckkraft(2, 3, 7) === 0, 'zu dicht → unsichtbar');
  check(deckkraft(7, 3, 7) === 1 && deckkraft(40) === 1, 'weit genug → voll');
  near(deckkraft(5, 3, 7), 0.5, 1e-9, 'Mitte → halb');
  check(deckkraft(4, 3, 7) < deckkraft(4.5, 3, 7), 'steigt mit dem Abstand');
  check(deckkraft(NaN) === 0, 'NaN → 0');
});

run('Raster: sichtbare Indizes', () => {
  const [a, b] = sichtbareIndizes(-12, 30, 5);
  check(a === -2 && b === 3, 'Bereich −12 … 18 bei 5 mm: −2 … 3');
  const [c, d] = sichtbareIndizes(10, 10, 5);
  check(c === 2 && d === 4, 'Ränder eingeschlossen');
  check(rest(-3, 5) === 2 && rest(10, 5) === 0, 'Rest für negative Zahlen');
});

run('Raster: Pixelraster', () => {
  check(scharf(10.3, 1) === 10.5 && scharf(10.7, 1) === 10.5, 'ungerade Breite auf Pixelmitte');
  check(scharf(10.3, 2) === 10 && scharf(10.7, 2) === 11, 'gerade Breite auf Pixelkante');
  check(geraeteBreite(0.6, 1) === 1 && geraeteBreite(0.6, 2) === 1 && geraeteBreite(1, 2) === 2, 'Breite in Gerätepixeln');
});

run('Raster: Stufen', () => {
  for (const p of PAPIERE) {
    const l = stufen(p);
    for (let i = 1; i < l.length; i++) {
      const r = l[i].schritt / l[i - 1].schritt;
      check(Math.abs(r - Math.round(r)) < 1e-9 && r > 1, p + ': ganzzahliges Vielfaches');
    }
    if (l.length) check(l[l.length - 1].fest && !l.slice(0, -1).some((s) => s.fest), p + ': nur die gröbste Stufe fest');
  }
  check(stufen('mm').map((s) => s.schritt).slice(0, 3).join() === '1,5,10', 'Millimeter 1/5/10');
  check(new Set(stufen('mm').slice(0, 3).map((s) => s.farbe + s.alpha + s.breite)).size === 3, 'Millimeter: drei Stärken');
  check(stufen('karo5')[0].schritt === 5 && stufen('karo5')[1].schritt === 10, 'Karo 5 mm, 1 cm kräftiger');
  check(stufen('linien', 6)[0].schritt === 6 && stufen('linien', 10)[0].schritt === 10, 'Lineatur wählbar');
  check(stufen('linien')[0].schritt === 8 && stufen('linien', 7)[0].schritt === 8, 'Lineatur Standard 8');
  check(stufen('leer').length === 0, 'leer ohne Stufen');
});

run('Raster: Ausblenden je Zoom', () => {
  const pxMm = 96 / 25.4;
  const bei = (z) => sichtbareStufen(stufen('karo5'), z * pxMm);
  check(bei(1)[0].deckkraft === 1, '100 %: Karo voll sichtbar');
  check(bei(0.1)[0].deckkraft === 0 && bei(0.1)[1].deckkraft < 0.1, '10 %: 5-mm-Linien aus, 1-cm-Linien fast aus');
  check(bei(0.1)[2].deckkraft > 0, '10 %: grobe Linien bleiben');
  const mm = sichtbareStufen(stufen('mm'), pxMm);
  check(mm[0].deckkraft > 0 && mm[0].deckkraft < mm[0].alpha, '100 %: Millimeterlinien gedämpft');
  // weich: kleine Zoomänderung → kleine Änderung der Deckkraft
  let sprung = 0;
  for (let z = 0.1; z < 2; z *= 1.01) {
    const a = bei(z)[0].deckkraft, b = bei(z * 1.01)[0].deckkraft;
    sprung = Math.max(sprung, Math.abs(a - b));
  }
  check(sprung < 0.1, 'kein harter Sprung beim Zoomen');
});

run('Raster: Beschriftung', () => {
  check(beschriftungsSchritt(40) === 1, 'weit genug: jede Einheit');
  check(beschriftungsSchritt(20) === 2, '20 px: jede zweite');
  check(beschriftungsSchritt(10) === 5, '10 px: jede fünfte');
  check(beschriftungsSchritt(3.78) === 10, '10 %: jede zehnte');
  check(beschriftungsSchritt(0.5) === 100, 'sehr klein: 100');
  check(beschriftungsSchritt(0) === Infinity, 'ohne Maßstab keine Zahlen');
});

run('Raster: Abstand vom Ursprung', () => {
  const [a, b] = abstandsBereich(-10, -10, 10, 10);
  check(a === 0, 'Ursprung sichtbar → 0');
  near(b, Math.hypot(10, 10), 1e-9, 'größter Abstand an der Ecke');
  const [c, d] = abstandsBereich(30, 40, 60, 80);
  near(c, 50, 1e-9, 'kleinster Abstand an der nächsten Ecke');
  near(d, 100, 1e-9, 'größter Abstand an der fernsten Ecke');
  const [e] = abstandsBereich(20, -5, 40, 5);
  near(e, 20, 1e-9, 'Achse schneidet den Ausschnitt');
});

import { setzeAbbild, abbildFaktor, mindestBreite } from '../js/ansicht/raster.js';

run('Raster: verkleinerte Abbildung (externer Monitor)', () => {
  check(mindestBreite(3, 1) === 1 && mindestBreite(2, 1.5) === 1, 'ohne Verkleinerung bleibt es bei einem Gerätepixel');
  check(mindestBreite(3, 0.5) === 6, 'halbe Abbildung bei dreifacher Dichte → 6 Gerätepixel = 1 Bildpunkt');
  check(mindestBreite(1, 0.25) === 4, 'Viertel-Abbildung → 4 Gerätepixel');
  check(setzeAbbild(0.5) === 0.5 && abbildFaktor() === 0.5, 'Faktor wird übernommen');
  check(setzeAbbild(0.01) === 0.1, 'nach unten begrenzt');
  check(setzeAbbild(2) === 1 && setzeAbbild(NaN) === 1 && setzeAbbild(0) === 1, 'ungültig oder ≥ 1 → normal');
  check(abbildFaktor() === 1, 'am Ende wieder normal');
});
