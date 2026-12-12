// transformation.test.mjs – Drehen und Skalieren aller Typen, Gruppen, Lasso, Griffe.
import { run, check, near } from './harness.mjs';
import '../js/modell/typen-basis.js';
import '../js/modell/typen-geo.js';
import '../js/modell/typen-mass.js';
import '../js/modell/typen-gruppe.js';
import { transformiert, grenzen } from '../js/modell/objekte.js';
import { winkelWert, rechteckEcken } from '../js/modell/typen-geo.js';
import {
  drehung, skalierung, verschiebung, verkette, abgebildet, transformOps, faehigkeiten, griffe, griffBei,
  drehWinkel, rasteDrehung, skalierAbbildung, istAehnlich,
} from '../js/kern/transformation.js';
import { istLasso, objekteImLasso, imLasso } from '../js/kern/lasso.js';
import { gruppiereOps, loeseOps, duplikate, stilOps } from '../js/kern/auswahl.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { anwenden } from '../js/modell/operationen.js';

const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const GRAD = Math.PI / 180;
const laenge = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const D90 = drehung(90 * GRAD, 10, 10);
const S2 = skalierung(2, 2, 0, 0);

run('Transformation: Matrizen', () => {
  const p = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  // 90° gegen den Uhrzeigersinn (am Bildschirm): Punkt rechts der Mitte wandert nach oben (y kleiner)
  const q = p(drehung(90 * GRAD, 0, 0), 10, 0);
  near(q[0], 0, 1e-12, 'x nach Drehung'); near(q[1], -10, 1e-12, 'y nach Drehung (oben)');
  const r = p(D90, 20, 10);
  near(r[0], 10, 1e-12, 'Drehung um (10|10) x'); near(r[1], 0, 1e-12, 'Drehung um (10|10) y');
  const v = verkette(verschiebung(5, 0), S2);
  const w = p(v, 3, 4);
  check(w[0] === 11 && w[1] === 8, 'erst skalieren, dann verschieben');
  check(istAehnlich(D90) && istAehnlich(S2) && !istAehnlich(skalierung(2, 1)), 'Ähnlichkeit erkannt');
  near(rasteDrehung(44 * GRAD) / GRAD, 45, 1e-9, 'rastet bei 44° auf 45°');
  near(rasteDrehung(40 * GRAD) / GRAD, 40, 1e-9, '40° bleibt');
  near(rasteDrehung(40 * GRAD, true) / GRAD, 45, 1e-9, 'streng: 15°-Schritte');
  near(drehWinkel(0, 0, 0, -10, -10, 0) / GRAD, 90, 1e-9, 'Drehgriff von oben nach links = +90°');
});

run('Transformation: Drehung um 90° erhält Längen', () => {
  const s = { id: 's', typ: 'strecke', von: [0, 0], bis: [30, 40], stil };
  const t = abgebildet(s, D90);
  near(laenge(t.von, t.bis), 50, 1e-9, 'Strecke 50 mm');
  check(t.stil === s.stil, 'Stärke unverändert bei Drehung');
  const st = { id: 'f', typ: 'strich', punkte: [0, 0, 10, 0, 10, 10], druck: [0.2, 0.5, 0.9], stil };
  const tf = abgebildet(st, D90);
  near(Math.hypot(tf.punkte[2] - tf.punkte[0], tf.punkte[3] - tf.punkte[1]), 10, 1e-9, 'Strich: Teilstück 10 mm');
  check(JSON.stringify(tf.druck) === JSON.stringify(st.druck), 'Druck bleibt');
  const pol = { id: 'p', typ: 'polygon', punkte: [0, 0, 40, 0, 40, 30], geschlossen: true, stil };
  const tp = abgebildet(pol, D90);
  near(Math.hypot(tp.punkte[4] - tp.punkte[0], tp.punkte[5] - tp.punkte[1]), 50, 1e-9, 'Polygon: Hypotenuse 50');
  const k = abgebildet({ id: 'k', typ: 'kreis', mitte: [20, 10], r: 7, stil }, D90);
  near(k.r, 7, 1e-12, 'Kreis: Radius'); near(k.mitte[0], 10, 1e-9, 'Kreis: Mitte x'); near(k.mitte[1], 0, 1e-9, 'Kreis: Mitte y');
  const b = abgebildet({ id: 'b', typ: 'bogen', mitte: [10, 10], r: 5, start: 0, ende: Math.PI / 2, stil }, D90);
  near(b.start, Math.PI / 2, 1e-9, 'Bogen: Anfang +90°'); near(b.ende - b.start, Math.PI / 2, 1e-12, 'Bogen: Spanne');
  const r = abgebildet({ id: 'r', typ: 'rechteck', x: 0, y: 0, b: 40, h: 20, stil }, D90);
  near(r.b, 40, 1e-9, 'Rechteck: Breite'); near(r.h, 20, 1e-9, 'Rechteck: Höhe'); near(r.drehung, Math.PI / 2, 1e-9, 'Rechteck: Feld drehung');
  const e = rechteckEcken(r);
  near(e[0], 0, 1e-9, 'Rechteck: Ecke links oben → x'); near(e[1], 20, 1e-9, 'Rechteck: Ecke links oben → y');
  const el = abgebildet({ id: 'e', typ: 'ellipse', mitte: [10, 10], rx: 8, ry: 3, drehung: 0, stil }, D90);
  near(el.rx, 8, 1e-9, 'Ellipse: rx'); near(el.ry, 3, 1e-9, 'Ellipse: ry');
  near(Math.abs(Math.cos(el.drehung)), 0, 1e-9, 'Ellipse: Hauptachse senkrecht');
  const w = { id: 'w', typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [10, -10], stil };
  near(winkelWert(abgebildet(w, D90)), 45, 1e-9, 'Winkel: 45° bleibt');
  const pk = abgebildet({ id: 'q', typ: 'punkt', x: 20, y: 10, form: 'kreuz', stil }, D90);
  near(pk.x, 10, 1e-9, 'Punkt x'); near(pk.y, 0, 1e-9, 'Punkt y');
  const g = abgebildet({ id: 'g', typ: 'gerade', von: [0, 0], bis: [10, 0], stil }, D90);
  near(laenge(g.von, g.bis), 10, 1e-9, 'Gerade: Stützpunkte');
});

run('Transformation: Skalierung ×2 verdoppelt Radius und Längen', () => {
  const k = abgebildet({ id: 'k', typ: 'kreis', mitte: [5, 5], r: 7, stil }, S2);
  near(k.r, 14, 1e-12, 'Kreis: Radius ×2'); near(k.mitte[0], 10, 1e-12, 'Kreis: Mitte');
  near(k.stil.staerke, 1, 1e-12, 'Strichstärke ×2');
  const s = abgebildet({ id: 's', typ: 'strecke', von: [0, 0], bis: [30, 40], stil }, S2);
  near(laenge(s.von, s.bis), 100, 1e-9, 'Strecke ×2');
  const r = abgebildet({ id: 'r', typ: 'rechteck', x: 10, y: 10, b: 40, h: 20, stil }, S2);
  near(r.b, 80, 1e-9, 'Rechteck b'); near(r.h, 40, 1e-9, 'Rechteck h'); near(r.x, 20, 1e-9, 'Rechteck x');
  const b = abgebildet({ id: 'b', typ: 'bogen', mitte: [0, 0], r: 5, start: 0.2, ende: 1.2, stil }, S2);
  near(b.r, 10, 1e-12, 'Bogen r'); near(b.start, 0.2, 1e-12, 'Bogen Anfang');
  const w = abgebildet({ id: 'w', typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [0, -10], stil }, S2);
  near(w.radius, 18, 1e-12, 'Winkel: Bogenradius ×2'); near(winkelWert(w), 90, 1e-9, 'Winkel bleibt 90°');
  const m = abgebildet({ id: 'm', typ: 'mass', art: 'laenge', punkte: [0, 0, 20, 0], versatz: 8, einheit: 'cm', stellen: 1, stil }, S2);
  near(laenge([m.punkte[0], m.punkte[1]], [m.punkte[2], m.punkte[3]]), 40, 1e-9, 'freies Maß: Länge ×2');
  near(m.versatz, 16, 1e-12, 'freies Maß: Versatz ×2');
  const mr = abgebildet({ id: 'n', typ: 'mass', art: 'radius', punkte: [0, 0, 5], winkel: 0, versatz: 0, einheit: 'cm', stellen: 1, stil }, S2);
  near(mr.punkte[2], 10, 1e-12, 'Radiusmaß ×2');
});

run('Transformation: ungleichmäßig', () => {
  const sx = skalierung(2, 1, 0, 0);
  check(transformiert({ id: 'k', typ: 'kreis', mitte: [0, 0], r: 5, stil }, sx) === null, 'Kreis kann es nicht (bleibt Kreis)');
  check(transformiert({ id: 'b', typ: 'bogen', mitte: [0, 0], r: 5, start: 0, ende: 1, stil }, sx) === null, 'Bogen auch nicht');
  const r = abgebildet({ id: 'r', typ: 'rechteck', x: 0, y: 0, b: 10, h: 10, stil }, sx);
  check(r && Math.abs(r.b - 20) < 1e-9 && Math.abs(r.h - 10) < 1e-9, 'achsparalleles Rechteck: Breite ×2');
  check(transformiert({ id: 'r', typ: 'rechteck', x: 0, y: 0, b: 10, h: 10, drehung: 0.5, stil }, sx) === null, 'gedrehtes Rechteck: Scherung → null');
  const e = abgebildet({ id: 'e', typ: 'ellipse', mitte: [0, 0], rx: 5, ry: 5, drehung: 0, stil }, sx);
  near(e.rx, 10, 1e-9, 'Ellipse aus Kreisform: rx'); near(e.ry, 5, 1e-9, 'Ellipse: ry');
  // Ellipse gedreht und gestreckt: Punkte des Bildes liegen auf der Bild-Ellipse
  const o = { id: 'e', typ: 'ellipse', mitte: [3, 4], rx: 6, ry: 2, drehung: 0.7, stil };
  const m = verkette(skalierung(1.7, 0.6, 1, 1), drehung(0.4, 2, 2));
  const b = abgebildet(o, m);
  let maxF = 0;
  for (let i = 0; i < 16; i++) {
    const t = i / 16 * 2 * Math.PI, c = Math.cos(o.drehung), s = Math.sin(o.drehung);
    const u = o.rx * Math.cos(t), v = o.ry * Math.sin(t);
    const x = o.mitte[0] + u * c - v * s, y = o.mitte[1] - (u * s + v * c);
    const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
    const cb = Math.cos(b.drehung), sb = Math.sin(b.drehung);
    const dx = X - b.mitte[0], dy = -(Y - b.mitte[1]);
    const lu = dx * cb + dy * sb, lv = -dx * sb + dy * cb;
    maxF = Math.max(maxF, Math.abs((lu / b.rx) ** 2 + (lv / b.ry) ** 2 - 1));
  }
  check(maxF < 1e-9, 'allgemeine Abbildung einer Ellipse exakt (' + maxF + ')');
  const w = { id: 'w', typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [0, -10], stil };
  const sp = abgebildet(w, skalierung(-1, 1, 0, 0));
  near(winkelWert(sp), 90, 1e-9, 'gespiegelter Winkel: 90°');
});

run('Transformation: Maß mit Bezug, Operationen, gesperrt', () => {
  const dok = neuesDokument();
  const seite = dok.seiten[0];
  seite.objekte = [
    { id: 'a', typ: 'strecke', von: [0, 0], bis: [10, 0], stil },
    { id: 'b', typ: 'strecke', von: [0, 5], bis: [10, 5], stil, gesperrt: true },
    { id: 'k', typ: 'kreis', mitte: [0, 0], r: 3, stil },
  ];
  const { op, nicht } = transformOps(seite.id, seite.objekte, skalierung(2, 1, 0, 0));
  check(op.ops.length === 1 && op.ops[0].id === 'a', 'nur die freie Strecke ändert sich');
  check(nicht.length === 1 && nicht[0] === 'k', 'Kreis bleibt unverändert und wird gemeldet');
  anwenden(dok, op);
  check(seite.objekte[0].bis[0] === 20 && seite.objekte[1].bis[0] === 10, 'gesperrte Strecke unverändert');
  const f = faehigkeiten(seite.objekte);
  check(f.drehen && f.ecken && !f.seiten, 'Fähigkeiten: Kreis verhindert Seitengriffe');
  check(faehigkeiten([seite.objekte[1]]).ecken === false, 'nur Gesperrtes: keine Griffe');
});

run('Transformation: Griffe', () => {
  const g = [0, 0, 100, 50];
  const liste = griffe(g, [2, 2], 10, { drehen: true, ecken: true, seiten: false });
  check(liste.length === 5, 'Drehgriff und vier Ecken');
  const d = liste.find((x) => x.art === 'drehen');
  check(d.x === 50 && d.y === -12, 'Drehgriff über der Mitte');
  check(griffBei(liste, 101, 51, 4).id === 'so', 'Ecke rechts unten getroffen');
  check(griffBei(liste, 50, 25, 4) === null, 'Mitte: kein Griff');
  const s = skalierAbbildung({ art: 'ecke', id: 'so' }, g, [2, 2], 206, 106);
  near(s.fx, 2, 1e-9, 'Eckgriff: Faktor 2'); check(s.fx === s.fy, 'gleichmäßig');
  const p = [s.m[0] * 0 + s.m[4], s.m[3] * 0 + s.m[5]];
  check(p[0] === 0 && p[1] === 0, 'Anker: gegenüberliegende Ecke bleibt');
  const t = skalierAbbildung({ art: 'seite', id: 'o' }, g, [2, 2], 50, 20);
  near(t.fx, 0.5, 1e-9, 'Seitengriff rechts: halbe Breite'); check(t.fy === 1, 'Höhe bleibt');
  const u = skalierAbbildung({ art: 'ecke', id: 'nw' }, g, [2, 2], 300, 300);
  check(u.fx === 0.05, 'nie gespiegelt: kleinster Faktor');
});

run('Transformation: Gruppe transformiert alle Kinder', () => {
  const dok = neuesDokument();
  const seite = dok.seiten[0];
  seite.objekte = [
    { id: 'a', typ: 'strecke', von: [0, 0], bis: [10, 0], stil },
    { id: 'k', typ: 'kreis', mitte: [20, 0], r: 4, stil },
    { id: 'm', typ: 'mass', art: 'laenge', an: 'a', punkte: [0, 0, 1, 0], versatz: 8, einheit: 'cm', stellen: 1, stil },
    { id: 'z', typ: 'punkt', x: 50, y: 50, form: 'kreuz', stil },
  ];
  const r = gruppiereOps(seite, ['a', 'k', 'm']);
  anwenden(dok, r.op);
  check(seite.objekte.length === 2 && seite.objekte[0].typ === 'gruppe' && seite.objekte[1].id === 'z', 'Gruppe an der Stelle des obersten Glieds');
  const gr = seite.objekte[0];
  check(gr.objekte.map((o) => o.id).join() === 'a,k,m', 'Kinder in Reihenfolge');
  const mm = gr.objekte[2];
  check(mm.an === undefined && mm.punkte.join() === '0,0,10,0', 'Maß in der Gruppe wird frei mit aktuellem Stand');
  const t = abgebildet(gr, S2);
  near(t.objekte[1].r, 8, 1e-12, 'Kind Kreis: Radius ×2');
  near(t.objekte[0].bis[0], 20, 1e-12, 'Kind Strecke ×2');
  near(t.objekte[2].punkte[2], 20, 1e-12, 'Kind Maß ×2');
  const gg = grenzen(gr);
  check(gg[0] <= 0 && gg[2] >= 24, 'Grenzen umfassen die Kinder');
  check(transformiert(gr, skalierung(2, 1)) === null, 'Kreis in der Gruppe: ungleichmäßig nicht');
  // Stil an die Kinder, Deckkraft an die Gruppe
  const so = stilOps(seite.id, [gr], { farbe: 'rot', deckkraft: 0.5 });
  anwenden(dok, so);
  check(seite.objekte[0].objekte.every((o) => o.stil.farbe === 'rot') && seite.objekte[0].stil.deckkraft === 0.5, 'Stil: Kinder rot, Gruppe halb durchsichtig');
  // Duplikat bekommt neue Kennungen auch für die Kinder; Lösen ohne doppelte Kennungen
  const [kopie] = duplikate([seite.objekte[0]], 5, 5);
  check(kopie.objekte.every((o) => !['a', 'k', 'm'].includes(o.id)), 'Duplikat: neue Kennungen der Kinder');
  const l = loeseOps(seite, [seite.objekte[0]]);
  anwenden(dok, l.op);
  check(seite.objekte.map((o) => o.id).join() === 'a,k,m,z', 'Lösen: Kinder an alter Stelle');
  check(seite.objekte[0].stil.deckkraft === 0.5, 'Deckkraft der Gruppe geht auf die Kinder über');
});

run('Lasso: Schleife erkennen und Enthaltensein', () => {
  const kreis = [];
  for (let i = 0; i <= 24; i++) { const w = i / 24 * 2 * Math.PI; kreis.push(100 + 80 * Math.cos(w), 100 + 80 * Math.sin(w)); }
  check(istLasso(kreis), 'geschlossene Schleife = Lasso');
  check(!istLasso([0, 0, 50, 30, 100, 60, 150, 90]), 'Strich von Ecke zu Ecke = Rechteck');
  check(!istLasso([0, 0, 100, 0, 0, 0, 100, 0.5]), 'hin und zurück ohne Fläche = kein Lasso');
  const lasso = [0, 0, 100, 0, 100, 100, 0, 100];
  const innen = { id: 'i', typ: 'strich', punkte: [10, 10, 50, 50, 90, 20], stil };
  const halb = { id: 'h', typ: 'strecke', von: [50, 50], bis: [150, 50], stil };
  const k = { id: 'k', typ: 'kreis', mitte: [50, 50], r: 20, stil };
  const gross = { id: 'g', typ: 'kreis', mitte: [50, 50], r: 60, stil };
  check(imLasso(innen, lasso) && imLasso(k, lasso), 'ganz innen');
  check(!imLasso(halb, lasso) && !imLasso(gross, lasso), 'halb draußen zählt nicht');
  // L-förmiges Lasso: Objekt in der Einbuchtung liegt nicht darin, obwohl es in den Grenzen liegt
  const L = [0, 0, 40, 0, 40, 60, 100, 60, 100, 100, 0, 100];
  check(!imLasso({ id: 'p', typ: 'punkt', x: 70, y: 30, stil }, L), 'Einbuchtung');
  check(imLasso({ id: 'p', typ: 'punkt', x: 20, y: 30, stil }, L), 'im Schenkel');
  const liste = [innen, halb, k, { ...k, id: 'x', gesperrt: true }, { ...k, id: 'y', versteckt: true }];
  check(objekteImLasso(liste, lasso).map((o) => o.id).join() === 'i,k', 'gesperrte und versteckte bleiben außen vor');
});
