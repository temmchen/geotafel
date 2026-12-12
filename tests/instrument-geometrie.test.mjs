// instrument-geometrie.test.mjs – Kanten des Geodreiecks, mm-Raster an der Hypotenuse, Winkel antragen,
// Einrasten des Drehwinkels, Anschmiegen an eine Linie, Lineal und Winkelmesser.
import { run, check, near } from './harness.mjs';
import {
  geoMasse, geoKanten, geoInnen, geoSchmiegKanten, geoBezifferung, weltPunkt, lokalPunkt, projiziereAufKante,
  rasteWinkel, schmiegeAn, gradAufSkala, gradZuLokal, lokalZuGrad, schenkelStrecke, skalenStriche, strichSchritt,
  richtung, richtungsDifferenz, linealKanten, rasteLaenge, winkelmesserMasse, winkelmesserInnen,
} from '../js/kern/instrument-geometrie.js';
import { winkelBei } from '../js/kern/geometrie.js';
import { winkelWert } from '../js/modell/typen-geo.js';

const T = 1e-9;
const m = geoMasse('normal');
const hyp = geoKanten(m)[0];

function kanteWelt(z, kante) {
  return {
    a: weltPunkt(z, kante.a[0], kante.a[1]),
    b: weltPunkt(z, kante.b[0], kante.b[1]),
    n: weltPunkt(z, (kante.null || kante.a)[0], (kante.null || kante.a)[1]),
  };
}

run('Geodreieck: Maße und Kanten', () => {
  check(m.H === 160 && m.h === 80, 'Hypotenuse 160 mm');
  check(geoMasse('gross').H === 240, 'groß: 240 mm');
  const k = geoKanten(m);
  check(k.length === 3, 'drei Kanten');
  check(k[0].id === 'hypotenuse' && k[0].null[0] === 0 && k[0].null[1] === 0, 'Nullpunkt der Hypotenuse in der Mitte');
  check(k[1].a[0] === 0 && k[1].a[1] === -80 && k[2].a[1] === -80, 'Katheten beginnen in der Spitze');
  near(Math.hypot(k[1].b[0] - k[1].a[0], k[1].b[1] - k[1].a[1]), 80 * Math.SQRT2, T, 'Kathetenlänge');
  check(geoInnen(m, 0, -10) && geoInnen(m, 70, -5) && !geoInnen(m, 70, -15) && !geoInnen(m, 0, 1), 'innen/außen');
  check(m.mmBis >= 70, 'mm-Skala reicht bis 7 cm');
});

run('Geodreieck: Kantenendpunkte bei 0°, 37°, 90°', () => {
  let z = { x: 100, y: 50, winkel: 0 };
  let w = kanteWelt(z, hyp);
  near(w.a[0], 20, T, '0°: a.x'); near(w.a[1], 50, T, '0°: a.y');
  near(w.b[0], 180, T, '0°: b.x'); near(w.b[1], 50, T, '0°: b.y');
  const spitze = weltPunkt(z, 0, -80);
  near(spitze[0], 100, T, '0°: Spitze x'); near(spitze[1], -30, T, '0°: Spitze oberhalb (y kleiner)');

  z = { x: 100, y: 50, winkel: 90 };
  w = kanteWelt(z, hyp);
  near(w.a[0], 100, T, '90°: a.x'); near(w.a[1], 130, T, '90°: a.y (unten)');
  near(w.b[0], 100, T, '90°: b.x'); near(w.b[1], -30, T, '90°: b.y (oben)');

  z = { x: 10, y: -20, winkel: 37 };
  w = kanteWelt(z, hyp);
  const c = Math.cos(37 * Math.PI / 180), s = Math.sin(37 * Math.PI / 180);
  near(w.b[0], 10 + 80 * c, T, '37°: b.x'); near(w.b[1], -20 - 80 * s, T, '37°: b.y');
  near(w.a[0], 10 - 80 * c, T, '37°: a.x'); near(w.a[1], -20 + 80 * s, T, '37°: a.y');
  near(richtung(w.a, w.b), 37, 1e-9, '37°: Richtung der Hypotenuse');
  const l = lokalPunkt(z, w.b[0], w.b[1]);
  near(l[0], 80, 1e-9, 'zurück ins Lokale x'); near(l[1], 0, 1e-9, 'zurück ins Lokale y');
});

run('Geodreieck: 7,3 cm an der Hypotenuse = 73,0 mm', () => {
  for (const winkel of [0, 37, 123.45, 271]) {
    const z = { x: 31.7, y: -12.3, winkel };
    const w = kanteWelt(z, hyp);
    // Stift beginnt bei ≈ −36,4 mm und endet bei ≈ +36,8 mm, etwas neben der Kante
    const p1 = weltPunkt(z, -36.38, 1.4), p2 = weltPunkt(z, 36.81, -0.9);
    const a = projiziereAufKante(w.a, w.b, w.n, p1[0], p1[1], true);
    const b = projiziereAufKante(w.a, w.b, w.n, p2[0], p2[1], true);
    near(Math.hypot(b[0] - a[0], b[1] - a[1]), 73, 1e-9, `${winkel}°: Länge 73,0 mm`);
    const la = lokalPunkt(z, a[0], a[1]), lb = lokalPunkt(z, b[0], b[1]);
    near(la[1], 0, 1e-9, `${winkel}°: Anfang liegt auf der Kante`);
    near(lb[1], 0, 1e-9, `${winkel}°: Ende liegt auf der Kante`);
    near(la[0], -36, 1e-9, `${winkel}°: Anfang auf dem mm-Strich −36`);
  }
});

run('Geodreieck: Winkel antragen', () => {
  for (const winkel of [0, 12.5, 37, 200]) {
    const z = { x: 40, y: 25, winkel };
    // Tipp knapp neben dem Strich 37° auf der Skala
    const p = gradZuLokal(37.3, m.rAussen - 3);
    const phi = gradAufSkala(p[0], p[1], m.band, false);
    check(phi === 37, `${winkel}°: Marke beim ganzen Grad 37`);
    const s = schenkelStrecke(z, phi, m.schenkel);
    const w = kanteWelt(z, hyp);
    const gemessen = winkelBei(s.von, w.b, s.bis);
    near(gemessen, 37, 1e-9, `${winkel}°: winkelBei = 37,0°`);
    const o = { typ: 'winkel', scheitel: s.von, a: w.b, b: s.bis };
    near(winkelWert(o), 37, 1e-9, `${winkel}°: winkelWert = 37,0°`);
    near(Math.hypot(s.bis[0] - s.von[0], s.bis[1] - s.von[1]), 60, 1e-9, 'Schenkellänge 60 mm');
  }
  check(gradAufSkala(0, -10, m.band, false) === null, 'außerhalb des Bandes keine Marke');
  check(gradAufSkala(...gradZuLokal(90, m.rAussen - 2), m.band, false) === 90, '90° oben');
  const b = geoBezifferung(37), bs = geoBezifferung(37, true);
  check(b.aussen === 37 && b.innen === 143 && bs.aussen === 143 && bs.innen === 37, 'zwei gegenläufige Bezifferungen');
  near(lokalZuGrad(...gradZuLokal(123, 30)), 123, 1e-9, 'Grad ↔ Punkt');
});

run('Drehwinkel einrasten', () => {
  near(rasteWinkel(14.2), 15, T, '14,2° → 15°');
  near(rasteWinkel(7), 7, T, '7° bleibt 7,0°');
  near(rasteWinkel(7.2), 7, T, '7,2° → 7,0° (0,5°-Schritte)');
  near(rasteWinkel(7.3), 7.5, T, '7,3° → 7,5°');
  near(rasteWinkel(-1.5), 0, T, '−1,5° → 0°');
  near(rasteWinkel(358.9), 0, T, '358,9° → 0°');
  near(rasteWinkel(14.2, { rasten: false }), 14, T, 'ohne Rasten: 14,2° → 14,0°');
  near(rasteWinkel(91.6), 90, T, '91,6° → 90°');
  near(rasteWinkel(92.4), 92.5, T, '92,4° → 92,5° (außerhalb der Fangbreite)');
  near(rasteWinkel(-30.2), 330, T, '−30,2° → 330°');
});

run('Anschmiegen an eine Linie', () => {
  const linie = { art: 'strecke', a: [0, 100], b: [200, 140] };     // Richtung ≈ −11,3°
  const wL = richtung(linie.a, linie.b);
  const z = { x: 100, y: 118.5, winkel: wL + 4 };                    // fast parallel, knapp daneben
  const s = schmiegeAn(z, geoSchmiegKanten(m), [linie], { abstand: 4 });
  check(!!s && s.kante === 'hypotenuse', 'Hypotenuse schmiegt sich an');
  const n = { x: s.x, y: s.y, winkel: s.winkel };
  const w = kanteWelt(n, hyp);
  const abst = (p) => Math.abs((p[0] - linie.a[0]) * (linie.b[1] - linie.a[1]) - (p[1] - linie.a[1]) * (linie.b[0] - linie.a[0])) / Math.hypot(200, 40);
  near(abst(w.a), 0, 1e-9, 'Anfang der Hypotenuse auf der Linie');
  near(abst(w.b), 0, 1e-9, 'Ende der Hypotenuse auf der Linie');
  near(abst(w.n), 0, 1e-9, 'Nullpunkt auf der Linie');
  near(richtungsDifferenz(richtung(w.a, w.b), wL), 0, 1e-9, 'Hypotenuse parallel');
  // zu schräg oder zu weit: nichts
  check(schmiegeAn({ ...z, winkel: wL + 9 }, geoSchmiegKanten(m), [linie], { abstand: 4 }) === null, '9° schräg: kein Anschmiegen');
  check(schmiegeAn({ ...z, y: z.y - 12 }, [geoSchmiegKanten(m)[0]], [linie], { abstand: 4 }) === null, 'zu weit: kein Anschmiegen');
  // Parallele des Geodreiecks auf der Linie: Hypotenuse im Abstand 15 mm
  const g = { art: 'gerade', a: [0, 0], b: [100, 0] };
  const z2 = { x: 50, y: 14.6, winkel: 2 };
  const s2 = schmiegeAn(z2, geoSchmiegKanten(m), [g], { abstand: 4, abstandParallele: 1.5 });
  check(!!s2 && s2.kante === 'parallele15', 'Parallele 15 mm rastet ein');
  near(s2.winkel, 0, 1e-9, 'Parallele: Winkel 0');
  near(s2.y, 15, 1e-9, 'Parallele: Hypotenuse 15 mm unter der Linie');
  // Nullpunkt fest (auf dem Scheitel eingerastet): nur Drehung
  const s3 = schmiegeAn({ x: 0, y: 0, winkel: 3 }, geoSchmiegKanten(m), [g], { drehpunkt: [0, 0] });
  check(!!s3 && s3.x === 0 && s3.y === 0 && Math.abs(s3.winkel) < 1e-9, 'Drehpunkt fest: nur gedreht');
});

run('Skalenstriche', () => {
  const st = skalenStriche(-12, 12, 1);
  check(st.length === 25 && st[0].wert === -12, 'Striche je mm');
  check(st.find((s) => s.wert === 10).stufe === 2 && st.find((s) => s.wert === -5).stufe === 1 && st.find((s) => s.wert === 3).stufe === 0, 'Stufen 1/5/10');
  check(strichSchritt(3.78) === 1 && strichSchritt(1) === 5 && strichSchritt(0.3) === 10, 'Ausdünnen bei kleinem Zoom');
});

run('Lineal und Winkelmesser', () => {
  const k = linealKanten(300);
  check(k.length === 2 && k[0].null[0] === 0 && k[0].a[0] === -5 && k[0].b[0] === 305 && k[1].a[1] === 30, 'Lineal: Kanten oben und unten');
  check(rasteLaenge(347) === 350 && rasteLaenge(20) === 100 && rasteLaenge(1200) === 1000, 'Lineal: Länge in cm bis 1 m');
  const wm = winkelmesserMasse(false), wv = winkelmesserMasse(true);
  check(wm.R === 60 && wm.kanten[0].null[0] === 0, 'Winkelmesser: Radius 60 mm, Kante = Grundlinie');
  check(winkelmesserInnen(wm, 0, -30) && !winkelmesserInnen(wm, 0, 30) && winkelmesserInnen(wv, 0, 30), 'Halbkreis/Vollkreis');
  const p = gradZuLokal(250, 50);
  check(gradAufSkala(p[0], p[1], wv.band, true) === 250 && gradAufSkala(p[0], p[1], wm.band, false) === null, 'Vollkreis: 250°');
  const z = { x: 5, y: 5, winkel: 18 };
  const s = schenkelStrecke(z, 125, wm.schenkel);
  const g = kanteWelt(z, wm.kanten[0]);
  near(winkelBei(s.von, g.b, s.bis), 125, 1e-9, 'Winkelmesser: 125° antragen');
});
