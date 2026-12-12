// zirkel.test.mjs – Rechenteil des Zirkels: Winkel aufsummieren, Bogen und Kreis, Lage der Teile, Dreieck 3-4-5.
import { run, check, near } from './harness.mjs';
import {
  winkelDifferenz, neueDrehung, drehe, ueberstrichen, bogenAusDrehung, zirkelLage, zirkelTreffer, schenkelLaenge,
  rasteRadius, SCHENKEL, SCHENKEL_MAX, RADIUS_MAX,
} from '../js/kern/zirkel.js';
import { schnitt } from '../js/kern/schnitt.js';
import { winkelBei, TAU } from '../js/kern/geometrie.js';

const GRAD = Math.PI / 180;

/// simuliert das Drehen am Griff von a nach b (Grad) in kleinen Schritten
function drehung(von, nach, schritt = 3) {
  const d = neueDrehung(von * GRAD);
  const n = Math.ceil(Math.abs(nach - von) / schritt);
  for (let i = 1; i <= n; i++) drehe(d, (von + (nach - von) * i / n) * GRAD);
  return d;
}

/// Richtungen wie atan2 sie liefert (−π … π)
const wie = (w) => Math.atan2(Math.sin(w), Math.cos(w));

run('Zirkel: Winkel aufsummieren', () => {
  near(winkelDifferenz(170 * GRAD, -170 * GRAD), 20 * GRAD, 1e-12, '170° → −170° ist +20°');
  near(winkelDifferenz(-170 * GRAD, 170 * GRAD), -20 * GRAD, 1e-12, '−170° → 170° ist −20°');
  // über die ±π-Grenze gegen den Uhrzeigersinn: 150° → 210°, gemeldet als atan2-Werte
  const d = neueDrehung(wie(150 * GRAD));
  for (let g = 155; g <= 210; g += 5) drehe(d, wie(g * GRAD));
  near(d.summe, 60 * GRAD, 1e-9, 'über ±π: +60°');
  near(ueberstrichen(d), 60 * GRAD, 1e-9, 'überstrichen 60°');
  // im Uhrzeigersinn über die Grenze zurück: 210° → 120°
  for (let g = 205; g >= 120; g -= 5) drehe(d, wie(g * GRAD));
  near(d.summe, -30 * GRAD, 1e-9, 'zurück: −30°');
  near(d.min, -30 * GRAD, 1e-9, 'min −30°');
  near(d.max, 60 * GRAD, 1e-9, 'max bleibt 60°');
});

run('Zirkel: Bogen 0° → 90°', () => {
  const g = drehung(0, 90);
  const b = bogenAusDrehung(0, g);
  check(b && !b.voll, 'gegen den Uhrzeigersinn: Bogen');
  near(b.start, 0, 1e-9, 'start 0');
  near(b.ende, Math.PI / 2, 1e-9, 'ende π/2');
  check(b.ende > b.start, 'ende > start');
  const u = drehung(0, -90);
  const c = bogenAusDrehung(0, u);
  check(c && !c.voll, 'im Uhrzeigersinn: Bogen');
  near(c.start, 1.5 * Math.PI, 1e-9, 'start 270°');
  near(c.ende, TAU, 1e-9, 'ende 360°');
  check(c.ende > c.start, 'ende > start (im Uhrzeigersinn)');
  // Stift steht bei 30°, Griff dreht um 90° gegen den Uhrzeigersinn
  const v = bogenAusDrehung(30 * GRAD, drehung(200, 290));
  near(v.start, 30 * GRAD, 1e-9, 'Bogen beginnt an der Stiftrichtung');
  near(v.ende, 120 * GRAD, 1e-9, 'und endet 90° weiter');
});

run('Zirkel: hin und zurück behält den größten Bereich', () => {
  const d = drehung(0, 120);
  for (let g = 117; g >= 40; g -= 3) drehe(d, g * GRAD);
  const b = bogenAusDrehung(0, d);
  near(b.start, 0, 1e-9, 'start bleibt 0');
  near(b.ende, 120 * GRAD, 1e-9, 'ende bleibt 120°');
  // weiter zurück über den Anfang hinaus vergrößert nach der anderen Seite
  for (let g = 39; g >= -45; g -= 3) drehe(d, g * GRAD);
  const c = bogenAusDrehung(0, d);
  near(c.start, TAU - 45 * GRAD, 1e-9, 'start −45° (315°)');
  near(c.ende - c.start, 165 * GRAD, 1e-9, 'Spanne 165°');
});

run('Zirkel: ab 360° Kreis, unter 1° nichts', () => {
  check(bogenAusDrehung(0, drehung(0, 360)).voll === true, '360° → Kreis');
  check(bogenAusDrehung(0, drehung(10, -400)).voll === true, '−410° → Kreis');
  check(!bogenAusDrehung(0, drehung(10, 359)).voll, '349° → noch Bogen');
  check(bogenAusDrehung(0, drehung(0, 0.5, 0.1)) === null, '0,5° → verworfen');
});

run('Zirkel: Lage von Gelenk und Griff', () => {
  const l = zirkelLage(40, { griffAbstand: 10 });
  near(Math.hypot(l.gelenk[0], l.gelenk[1]), SCHENKEL, 1e-9, 'Nadelschenkel = Schenkellänge');
  near(Math.hypot(l.gelenk[0] - 40, l.gelenk[1]), SCHENKEL, 1e-9, 'Bleistiftschenkel = Schenkellänge');
  check(l.gelenk[1] < 0 && !l.verlaengert, 'Gelenk oben, ohne Verlängerung');
  near(l.griff[1], l.gelenk[1] - 10, 1e-9, 'Griff über dem Gelenk');
  const g = zirkelLage(300);
  check(g.verlaengert && g.schenkel > SCHENKEL, 'großer Radius: Schenkel wachsen mit');
  near(Math.hypot(g.gelenk[0] - 300, g.gelenk[1]), g.schenkel, 1e-9, 'Schenkel weiterhin gleich lang');
  check(schenkelLaenge(RADIUS_MAX) <= SCHENKEL_MAX, 'Schenkel höchstens 600 mm');
  check(zirkelTreffer(l, 0.5, 0.5, { griff: 8, spitze: 4, schenkel: 3 }) === 'nadel', 'Treffer Nadel');
  check(zirkelTreffer(l, 39, 1, { griff: 8, spitze: 4, schenkel: 3 }) === 'stift', 'Treffer Stift');
  check(zirkelTreffer(l, l.griff[0] + 3, l.griff[1], { griff: 8, spitze: 4, schenkel: 3 }) === 'griff', 'Treffer Griff');
  const m = [(l.gelenk[0] + 40) / 2, l.gelenk[1] / 2];
  check(zirkelTreffer(l, m[0], m[1], { griff: 8, spitze: 4, schenkel: 3 }) === 'stiftschenkel', 'Treffer Bleistiftschenkel');
  check(zirkelTreffer(l, 20, 30, { griff: 8, spitze: 4, schenkel: 3 }) === null, 'daneben');
  check(rasteRadius(43.4) === 43 && rasteRadius(43.4, false) === 43.4, 'Radius auf ganze mm');
});

run('Zirkel: Dreieck 30/40/50 mm mit rechtem Winkel', () => {
  // Strecke AB = 30 mm; Bogen um A mit r = 40 mm, Bogen um B mit r = 50 mm, beide oberhalb gezeichnet
  const A = [100, 200], B = [130, 200];
  const bA = bogenAusDrehung(60 * GRAD, drehung(60, 120));
  const bB = bogenAusDrehung(100 * GRAD, drehung(100, 150));
  const lA = { art: 'bogen', m: A, r: 40, start: bA.start, ende: bA.ende };
  const lB = { art: 'bogen', m: B, r: 50, start: bB.start, ende: bB.ende };
  const s = schnitt(lA, lB);
  check(s.length === 1, 'genau ein Schnittpunkt der Bögen');
  const C = s[0];
  near(Math.hypot(C[0] - A[0], C[1] - A[1]), 40, 1e-9, 'AC = 40 mm');
  near(Math.hypot(C[0] - B[0], C[1] - B[1]), 50, 1e-9, 'BC = 50 mm');
  const w = winkelBei(A, B, C);
  near(w, 90, 1e-9, 'Winkel bei A');
  check(w.toFixed(1) === '90.0', 'Anzeige 90,0°');
});
