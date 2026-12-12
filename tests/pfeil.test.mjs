// pfeil.test.mjs – Typ Pfeil: Spitzen je Art, gebogener Pfeil durch die Mitte, Endrichtungen, Callout-Kasten und
// Randpunkt, Grenzen, Treffer, verschoben, transformiert, Fangpunkte, Zählpfeil-Nummern, Beschriftungs-Anker.
import { run, check, near } from './harness.mjs';
import { grenzen, treffer, verschoben, transformiert, fangPunkte } from '../js/modell/objekte.js';
import {
  standardSpitzen, standardFarbe, kontrollPunkt, pfeilPunkt, endRichtung, calloutKasten, kastenRand, spitzeDraussen,
  pfeilZug, pfeilGriffe, naechsterZaehlIndex, PFEIL_ARTEN,
} from '../js/modell/typen-pfeil.js';
import { ankerPunkt, standardLage, beschriftungsOrt } from '../js/kern/beschriftung.js';

const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const nahe = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const gleich = (a, b, t = 1e-6) => a.length === b.length && a.every((x, i) => nahe(x, b[i], t));
const pfeil = (art, von, bis, mehr = {}) => ({ id: 'p', typ: 'pfeil', art, von, bis, spitzen: standardSpitzen(art), stil, ...mehr });

run('Pfeil: Arten und Spitzen', () => {
  check(PFEIL_ARTEN.length === 7, 'sieben Arten');
  check(standardSpitzen('einfach').anfang === 'keine' && standardSpitzen('einfach').ende === 'pfeil', 'einfach: Spitze am Ende');
  check(standardSpitzen('doppel').anfang === 'pfeil' && standardSpitzen('mass').anfang === 'pfeil', 'Doppel- und Maßpfeil: beide Enden');
  check(standardFarbe('spannung') === 'blau' && standardFarbe('strom') === 'rot' && standardFarbe('einfach') === null, 'Zählpfeile: Vorgabefarben');
});

run('Pfeil: gerade Geometrie', () => {
  const p = pfeil('einfach', [0, 0], [30, 40]);
  check(gleich(pfeilPunkt(p, 0.5), [15, 20]), 'Mitte');
  near(endRichtung(p, 'ende'), Math.atan2(40, 30), 1e-12, 'Richtung am Ende');
  near(endRichtung(p, 'anfang'), Math.atan2(-40, -30), 1e-12, 'Richtung am Anfang nach außen');
  check(treffer(p, 15.3, 20, 0.5) && !treffer(p, 20, 10, 0.5), 'Treffer auf dem Schaft');
  const g = grenzen(p);
  check(g[0] < 0 && g[2] > 30 && g[3] > 40, 'Grenzen mit Spitzenrand');
  const v = verschoben(p, 5, -5);
  check(gleich(v.von, [5, -5]) && gleich(v.bis, [35, 35]) && v.mitte === undefined, 'verschoben');
  const f = fangPunkte(p);
  check(f.length === 3 && f[2][2] === 'mitte' && nahe(f[2][0], 15) && nahe(f[2][1], 20), 'Fangpunkte: Enden und Mitte');
});

run('Pfeil: gebogen läuft durch die Mitte', () => {
  const p = pfeil('gebogen', [0, 0], [40, 0], { mitte: [20, -10] });
  check(gleich(kontrollPunkt(p), [20, -20]), 'Kontrollpunkt');
  check(gleich(pfeilPunkt(p, 0.5), [20, -10]), 'Kurve durch den Griff in der Mitte');
  check(gleich(pfeilPunkt(p, 0), [0, 0]) && gleich(pfeilPunkt(p, 1), [40, 0]), 'Enden');
  near(endRichtung(p, 'ende'), Math.atan2(20, 20), 1e-12, 'Tangente am Ende (nach rechts unten)');
  near(endRichtung(p, 'anfang'), Math.atan2(20, -20), 1e-12, 'Tangente am Anfang nach außen (links unten)');
  check(treffer(p, 20, -10.2, 0.5) && !treffer(p, 20, 0, 0.5), 'Treffer auf der Kurve, nicht auf der Sehne');
  check(grenzen(p)[1] < -10, 'Grenzen umfassen die Wölbung');
  check(pfeilGriffe(p).some((g) => g.name === 'mitte'), 'Griff in der Mitte');
  check(pfeilZug(p).length > 4, 'Kurve abgetastet');
  const l = standardLage(p);
  check(l[1] < 0 && nahe(l[0], 0), 'Beschriftung auf der Seite der Wölbung');
});

run('Pfeil: transformiert erhält die Form', () => {
  const p = pfeil('gebogen', [0, 0], [40, 0], { mitte: [20, -10] });
  const m = [0, -2, 2, 0, 3, 4];     // Drehung um 90° (am Bildschirm gegen den Uhrzeigersinn), Faktor 2, verschoben
  const n = { ...p, ...transformiert(p, m) };
  const bild = (q) => [2 * q[1] + 3, -2 * q[0] + 4];
  check(gleich(n.von, bild(p.von)) && gleich(n.bis, bild(p.bis)) && gleich(n.mitte, bild(p.mitte)), 'Punkte abgebildet');
  for (const t of [0.25, 0.5, 0.8]) check(gleich(pfeilPunkt(n, t), bild(pfeilPunkt(p, t))), 'Kurvenpunkt bei t = ' + t);
  const c = pfeil('callout', [0, 0], [30, 0], { text: 'Hinweis', groesse: 4 });
  const cn = transformiert(c, [3, 0, 0, 3, 0, 0]);
  near(cn.groesse, 12, 1e-9, 'Callout: Schrift mit dem Faktor');
});

run('Pfeil: Callout', () => {
  const c = pfeil('callout', [50, 50], [10, 50], { text: 'Hier ist\nder Fehler', groesse: 4 });
  const k = calloutKasten(c);
  near((k.x0 + k.x1) / 2, 50, 1e-9, 'Kasten mittig um von');
  check(k.y1 - k.y0 > 2 * 4 * 1.25, 'zwei Zeilen hoch');
  const r = kastenRand(k, c.bis);
  check(nahe(r[0], k.x0) && nahe(r[1], 50), 'Pfeil beginnt am linken Rand: ' + r);
  check(spitzeDraussen(c), 'Spitze außerhalb');
  check(!spitzeDraussen({ ...c, bis: [50, 50] }), 'Spitze im Kasten: kein Pfeil');
  check(treffer(c, 50, 50, 0), 'Treffer im Kasten');
  check(treffer(c, 20, 50, 0.3), 'Treffer auf dem Pfeil');
  check(fangPunkte(c).length === 0, 'Callout fängt nicht');
  const g = grenzen(c);
  check(g[0] < 10 && g[2] >= k.x1, 'Grenzen umfassen Kasten und Spitze');
  const v = { ...c, ...verschoben(c, 0, 10) };
  check(gleich(v.von, [50, 60]) && gleich(v.bis, [10, 60]), 'Kasten und Spitze gemeinsam verschoben');
});

run('Zählpfeile: Nummern und Beschriftung', () => {
  const u1 = pfeil('spannung', [0, 0], [0, 20], { beschriftung: { text: 'U_1' } });
  const u3 = pfeil('spannung', [0, 0], [0, 20], { beschriftung: { text: 'U_{3}' } });
  const i1 = pfeil('strom', [0, 0], [8, 0], { beschriftung: { text: 'I_1' } });
  check(naechsterZaehlIndex([], 'spannung') === 1, 'erste Spannung U_1');
  check(naechsterZaehlIndex([u1, i1], 'spannung') === 2 && naechsterZaehlIndex([u1, u3], 'spannung') === 4, 'fortlaufend');
  check(naechsterZaehlIndex([u1, i1], 'strom') === 2, 'Strom zählt getrennt');
  check(gleich(ankerPunkt(u1), [0, 10]), 'Anker in der Mitte des Pfeils');
  const ort = beschriftungsOrt(u1);
  check(ort[0] < -1.5 && nahe(ort[1], 10), 'senkrechter Spannungspfeil: Beschriftung links daneben, nicht auf dem Pfeil');
});
