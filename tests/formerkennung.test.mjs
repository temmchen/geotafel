// formerkennung.test.mjs – Freihandstriche werden zu Strecke, Pfeil, Kreis, Ellipse, Rechteck, Dreieck; Schrift bleibt.
import { run, check, near } from './harness.mjs';
import { erkenneForm } from '../js/kern/formerkennung.js';

// fester Zufall (Zittern der Hand), damit die Tests wiederholbar sind
function zufall(saat) { let s = saat; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 - 0.5; }; }
function zittern(p, staerke, saat = 7) {
  const z = zufall(saat);
  const aus = [];
  for (let i = 0; i < p.length; i += 2) aus.push(p[i] + z() * 2 * staerke, p[i + 1] + z() * 2 * staerke);
  return aus;
}
function zug(ecken, jeSeite = 20) {
  const aus = [];
  for (let i = 0; i + 1 < ecken.length; i++) {
    for (let j = 0; j < jeSeite; j++) {
      const t = j / jeSeite;
      aus.push(ecken[i][0] + (ecken[i + 1][0] - ecken[i][0]) * t, ecken[i][1] + (ecken[i + 1][1] - ecken[i][1]) * t);
    }
  }
  aus.push(...ecken[ecken.length - 1]);
  return aus;
}
function ellipsenZug(mx, my, rx, ry, w = 0, n = 60, ueber = 0.03) {
  const aus = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2 * (1 + ueber);
    const u = rx * Math.cos(t), v = ry * Math.sin(t);
    aus.push(mx + u * Math.cos(w) - v * Math.sin(w), my + u * Math.sin(w) + v * Math.cos(w));
  }
  return aus;
}

run('Formerkennung: Strecke', () => {
  for (const saat of [1, 2, 3]) {
    const f = erkenneForm(zittern(zug([[10, 10], [90, 40]]), 0.5, saat));
    check(f && f.typ === 'strecke', 'gerader Strich → Strecke');
    near(f.von[0], 10, 1.2, 'Anfang x'); near(f.bis[0], 90, 1.2, 'Ende x'); near(f.bis[1], 40, 1.2, 'Ende y');
  }
  check(erkenneForm(zug([[0, 0], [3, 2]])) === null, 'sehr kurzer Strich bleibt');
  check(erkenneForm([]) === null && erkenneForm(null) === null && erkenneForm([1, 2]) === null, 'leere Eingaben');
});

run('Formerkennung: Kreis und Ellipse', () => {
  for (const saat of [1, 2, 3, 4]) {
    const k = erkenneForm(zittern(ellipsenZug(50, 60, 20, 20), 0.6, saat));
    check(k && k.typ === 'kreis', 'Kreis erkannt (Saat ' + saat + '): ' + JSON.stringify(k));
    near(k.mitte[0], 50, 1.2, 'Mitte x'); near(k.mitte[1], 60, 1.2, 'Mitte y'); near(k.r, 20, 1.2, 'Radius');
  }
  const fast = erkenneForm(ellipsenZug(0, 0, 21, 19));
  check(fast && fast.typ === 'kreis', 'fast runder Zug wird ein Kreis');
  const e = erkenneForm(zittern(ellipsenZug(40, 40, 30, 14), 0.5));
  check(e && e.typ === 'ellipse', 'Ellipse erkannt: ' + JSON.stringify(e));
  near(e.rx, 30, 1.5, 'rx'); near(e.ry, 14, 1.5, 'ry'); check(e.drehung === 0, 'waagerecht gerade gestellt');
  const hoch = erkenneForm(ellipsenZug(40, 40, 12, 30));
  check(hoch && hoch.typ === 'ellipse' && hoch.drehung === 0, 'stehende Ellipse ohne Drehung');
  near(hoch.rx, 12, 1.5, 'stehend rx'); near(hoch.ry, 30, 1.5, 'stehend ry');
  const schraeg = erkenneForm(ellipsenZug(40, 40, 30, 12, Math.PI / 5));
  check(schraeg && schraeg.typ === 'ellipse', 'schräge Ellipse');
  near(schraeg.drehung, Math.PI / 5, 0.08, 'Drehung bleibt');
});

run('Formerkennung: Rechteck und Dreieck', () => {
  for (const saat of [1, 2, 3, 4]) {
    const r = erkenneForm(zittern(zug([[10, 10], [70, 10], [70, 45], [10, 45], [10, 10]]), 0.5, saat));
    check(r && r.typ === 'rechteck', 'Rechteck erkannt (Saat ' + saat + '): ' + JSON.stringify(r));
    near(r.x, 10, 1.5, 'x'); near(r.y, 10, 1.5, 'y'); near(r.b, 60, 2, 'Breite'); near(r.h, 35, 2, 'Höhe');
    check(!r.drehung, 'gerade gestellt');
  }
  // gedreht um 30°
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  const dreh = (x, y) => [50 + x * c - y * s, 50 + x * s + y * c];
  const g = erkenneForm(zug([dreh(-30, -15), dreh(30, -15), dreh(30, 15), dreh(-30, 15), dreh(-30, -15)]));
  check(g && g.typ === 'rechteck', 'gedrehtes Rechteck');
  near(g.drehung, Math.PI / 6, 0.05, 'Drehung 30°'); near(g.b, 60, 1.5, 'Breite gedreht'); near(g.h, 30, 1.5, 'Höhe gedreht');
  for (const saat of [1, 2, 3]) {
    const d = erkenneForm(zittern(zug([[10, 60], [80, 60], [40, 10], [10, 60]]), 0.5, saat));
    check(d && d.typ === 'polygon' && d.geschlossen && d.punkte.length === 6, 'Dreieck erkannt (Saat ' + saat + '): ' + JSON.stringify(d));
  }
  const v = erkenneForm(zug([[10, 10], [70, 10], [50, 50], [0, 40], [10, 10]]));
  check(v && v.typ === 'polygon' && v.punkte.length === 8, 'schiefes Viereck bleibt Vieleck: ' + JSON.stringify(v));
});

run('Formerkennung: Pfeil', () => {
  // Schaft von links nach rechts, dann Spitze: zurück nach oben links, zur Spitze, nach unten links
  const p = zug([[10, 50], [80, 50], [68, 42], [80, 50], [68, 58]], 14);
  const f = erkenneForm(zittern(p, 0.3));
  check(f && f.typ === 'pfeil', 'Pfeil erkannt: ' + JSON.stringify(f));
  near(f.von[0], 10, 1.2, 'Anfang'); near(f.bis[0], 80, 1.5, 'Spitze x'); near(f.bis[1], 50, 1.5, 'Spitze y');
});

run('Formerkennung: was keine Form ist, bleibt Freihand', () => {
  // Welle
  const welle = [];
  for (let i = 0; i <= 80; i++) welle.push(i, 20 + 8 * Math.sin(i / 5));
  check(erkenneForm(welle) === null, 'Welle bleibt');
  // Spirale
  const spirale = [];
  for (let i = 0; i <= 120; i++) { const t = i / 10; spirale.push(50 + (4 + 2 * t) * Math.cos(t), 50 + (4 + 2 * t) * Math.sin(t)); }
  check(erkenneForm(spirale) === null, 'Spirale bleibt');
  // Winkel (L) ist weder Gerade noch Pfeil
  check(erkenneForm(zug([[10, 10], [10, 60], [60, 60]])) === null, 'L-Form bleibt');
  // Stern (fünf Zacken) ist kein Kreis
  const stern = [];
  for (let i = 0; i <= 10; i++) { const r = i % 2 ? 10 : 26, t = (i / 10) * Math.PI * 2; stern.push([50 + r * Math.cos(t), 50 + r * Math.sin(t)]); }
  check(erkenneForm(zug(stern, 8)) === null, 'Stern bleibt');
});
