// text.test.mjs – Typ Text (Grenzen, Treffer, Drehung, transformiert), Beschriftungs-Anker je Typ, Lage und
// Mitwandern, Formelsatz (kursiv/aufrecht, Index, Dezimalkomma), Textbreite mit Messung, Stempel und Nummern.
import { run, check, near } from './harness.mjs';
import { grenzen, treffer, verschoben, transformiert, typDef } from '../js/modell/objekte.js';
import '../js/modell/typen-basis.js';
import '../js/modell/typen-geo.js';
import { textMasse, textEcken } from '../js/modell/typen-text.js';
import { naechsteNummer, stempelEcken } from '../js/modell/typen-stempel.js';
import {
  ankerPunkt, standardLage, beschriftungsOrt, beschriftungsKasten, beschriftungBei, beschriftbar, zerlegeFormel,
  textBreite, schaetzeBreite, setzeMesser, lageNebenStrecke,
} from '../js/kern/beschriftung.js';

const stil = { farbe: 'tinte', staerke: 0, art: 'voll' };
const nahe = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
const gleich = (a, b, t = 1e-6) => a.length === b.length && a.every((x, i) => nahe(x, b[i], t));
/// Abbildung: Drehung um w (mathematisch positiv am Bildschirm), Faktor f, Verschiebung (e|f)
const dreh = (w, f = 1, e = 0, g = 0) => [f * Math.cos(w), -f * Math.sin(w), f * Math.sin(w), f * Math.cos(w), e, g];

run('Text: Typ in typen-text.js, von typen-basis.js mitgeladen', () => {
  const t = { id: 't', typ: 'text', x: 10, y: 20, text: 'AB\nC', groesse: 5, stil };
  const m = textMasse(t);
  near(m.hoehe, 2 * 5 * 1.25, 1e-9, 'Höhe zweier Zeilen');
  check(m.breite > 5 && m.breite < 10, 'Breite geschätzt: ' + m.breite);
  check(gleich(grenzen(t), [10, 20, 10 + m.breite, 20 + m.hoehe]), 'Grenzen ohne Drehung');
  check(treffer(t, 11, 21, 0) && !treffer(t, 9, 21, 0.5) && treffer(t, 9, 21, 1.1), 'Treffer mit Spielraum');
  const v = verschoben(t, 3, -2);
  check(v.x === 13 && v.y === 18, 'verschoben');
  // Anker Mitte
  const tm = { ...t, anker: 'mitte' };
  check(gleich(grenzen(tm), [10 - m.breite / 2, 20 - m.hoehe / 2, 10 + m.breite / 2, 20 + m.hoehe / 2]), 'Anker Mitte');
  // gedreht um 90°: der Kasten liegt über dem Anker (y nach oben = kleiner)
  const td = { ...t, drehung: Math.PI / 2 };
  const e = textEcken(td);
  check(gleich(e[1], [10, 20 - m.breite]), 'Ecke rechts oben nach 90° über dem Anker: ' + e[1]);
  check(treffer(td, 11, 20 - m.breite / 2, 0) && !treffer(td, 11 + m.breite / 2, 21, 0), 'Treffer gedreht');
});

run('Text: transformiert erhält die Form', () => {
  const t = { id: 't', typ: 'text', x: 10, y: 0, text: 'Hallo', groesse: 4, stil };
  const f = transformiert(t, dreh(Math.PI / 2, 2));
  check(nahe(f.x, 0) && nahe(f.y, -20), 'Anker gedreht und gestreckt: ' + f.x + ' ' + f.y);
  near(f.groesse, 8, 1e-9, 'Schrift mit dem Faktor');
  near(f.drehung, Math.PI / 2, 1e-9, 'Drehung addiert');
  const neu = { ...t, ...f };
  // Ecken des neuen Textes = abgebildete Ecken des alten; Drehung um 90° mit Faktor 2: (x, y) → (2y, −2x)
  const soll = textEcken(t).map(([x, y]) => [2 * y, -2 * x]);
  const ist = textEcken(neu);
  check(soll.every((p, i) => gleich(p, ist[i], 1e-6)), 'Ecken passen nach Drehung und Streckung');
  const r = transformiert({ ...neu }, dreh(-Math.PI / 2, 0.5));
  check(r.drehung === null && nahe(r.groesse, 4), 'zurück: Drehung entfernt, Größe wieder 4');
  check(transformiert(t, [-1, 0, 0, 1, 0, 0]) === null, 'Spiegelung: null');
});

run('Textbreite: Schätzung, Messung, Zwischenspeicher', () => {
  check(schaetzeBreite('mmm') > schaetzeBreite('iii'), 'breite Zeichen breiter');
  const b0 = textBreite('Wort', 10);
  near(b0, schaetzeBreite('Wort') * 10, 1e-9, 'ohne Messung geschätzt');
  let aufrufe = 0;
  setzeMesser((s) => { aufrufe++; return s.length * 0.5; });
  near(textBreite('Wort', 10), 20, 1e-9, 'mit Messung');
  textBreite('Wort', 4);
  check(aufrufe === 1, 'gleicher Text: nur einmal gemessen');
  setzeMesser(null);
  near(textBreite('Wort', 10), b0, 1e-9, 'Messung entfernt');
});

run('Formelsatz: kursiv, aufrecht, Index, Dezimalkomma', () => {
  const z = (s, opt) => zerlegeFormel(s, opt).map((l) => (l.kursiv ? '/' : '') + l.text + (l.lage === 'tief' ? '_' : l.lage === 'hoch' ? '^' : '')).join('|');
  check(z('U_1') === '/U|1_', 'U_1: ' + z('U_1'));
  check(z('X_L') === '/X|L_', 'X_L: ' + z('X_L'));
  check(z('U_{AB}') === '/U|AB_', 'U_{AB}: ' + z('U_{AB}'));
  check(z('A1') === '/A|1_', 'A1: ' + z('A1'));
  check(z('a = 5 cm') === '/a| = 5 cm', 'a = 5 cm: ' + z('a = 5 cm'));
  check(z('U = 230 V') === '/U| = 230 V', 'Einheit V nach Zahl aufrecht: ' + z('U = 230 V'));
  check(z('R = 4.7 kΩ') === '/R| = 4,7 kΩ', 'Dezimalkomma und kΩ: ' + z('R = 4.7 kΩ'));
  check(z('R = 4.7 kΩ', { komma: false }) === '/R| = 4.7 kΩ', 'Englisch: Punkt bleibt');
  check(z('α = 37°') === '/α| = 37°', 'griechisch kursiv, ° aufrecht: ' + z('α = 37°'));
  check(z('10 Ω') === '10 Ω', 'Ω nach Zahl aufrecht');
  check(z('I_1 = 2 A') === '/I|1_| = 2 A', 'I_1 = 2 A: ' + z('I_1 = 2 A'));
  check(z('A = 4 cm^2') === '/A| = 4 cm|2^', 'Exponent: ' + z('A = 4 cm^2'));
  check(z('sin x') === 'sin |/x', 'Wort aufrecht, x kursiv: ' + z('sin x'));
});

run('Beschriftung: Anker je Typ', () => {
  const p = { id: 'p', typ: 'punkt', x: 3, y: 4, stil };
  check(gleich(ankerPunkt(p), [3, 4]), 'Punkt: der Punkt');
  const s = { id: 's', typ: 'strecke', von: [0, 0], bis: [40, 0], stil };
  check(gleich(ankerPunkt(s), [20, 0]), 'Strecke: Mitte');
  const l = standardLage(s);
  check(nahe(l[0], 0) && l[1] < 0, 'waagrechte Strecke: Beschriftung oberhalb');
  const ls = lageNebenStrecke([0, 0], [0, 30], 10, 5);
  check(nahe(ls[0], -(5 + 1.5)) && nahe(ls[1], 0), 'senkrechte Strecke: links daneben, halbe Breite + Rand');
  const lw0 = lageNebenStrecke([0, 0], [30, 0], 10, 5);
  check(nahe(lw0[0], 0) && nahe(lw0[1], -(2.5 + 1.5)), 'waagrecht: oben, halbe Höhe + Rand');
  check(gleich(ankerPunkt({ typ: 'gerade', von: [0, 0], bis: [10, 4] }), [5, 2]) && beschriftbar({ typ: 'halbgerade' }), 'Gerade und Halbgerade beschriftbar');
  const w = { id: 'w', typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [0, -10], stil };
  const aw = ankerPunkt(w);
  check(nahe(aw[0], 9 * Math.SQRT1_2) && nahe(aw[1], -9 * Math.SQRT1_2), 'Winkel: auf der Halbierenden im Radius: ' + aw);
  const lw = standardLage(w);
  check(lw[0] > 0 && lw[1] < 0 && nahe(lw[0], -lw[1]), 'Winkel: weiter außen auf der Halbierenden');
  const k = { id: 'k', typ: 'kreis', mitte: [0, 0], r: 10, stil };
  const ak = ankerPunkt(k);
  check(nahe(ak[0], 10 * Math.SQRT1_2) && nahe(ak[1], -10 * Math.SQRT1_2), 'Kreis: Rand oben rechts');
  const b = { id: 'b', typ: 'bogen', mitte: [0, 0], r: 10, start: 0, ende: Math.PI, stil };
  check(gleich(ankerPunkt(b), [0, -10]), 'Bogen: Mitte des Bogens');
  const r = { id: 'r', typ: 'rechteck', x: 0, y: 0, b: 20, h: 10, stil };
  check(gleich(ankerPunkt(r), [10, 0]) && standardLage(r)[1] < 0, 'Rechteck: über der oberen Seite');
  const pg = { id: 'q', typ: 'polygon', punkte: [0, 0, 10, 0, 10, 10], geschlossen: true, stil };
  check(gleich(ankerPunkt(pg), [5, 5]), 'Polygon: Mitte');
  check(!beschriftbar({ typ: 'strich', punkte: [0, 0, 1, 1] }) && !beschriftbar({ typ: 'text' }), 'Freihand und Text tragen keine Beschriftung');
});

run('Beschriftung: Standardlage nie auf der Linie (jede Richtung)', () => {
  for (const typ of ['strecke', 'gerade', 'halbgerade']) {
    for (let grad = 0; grad < 360; grad += 15) {
      const w = grad * Math.PI / 180;
      const o = { id: 'x', typ, von: [0, 0], bis: [40 * Math.cos(w), -40 * Math.sin(w)], stil, beschriftung: { text: 'a = 4,5 cm' } };
      const k = beschriftungsKasten(o);
      // Abstand der vier Ecken von der Geraden durch die Linie: alle auf derselben Seite, mindestens 1,4 mm
      const ex = Math.cos(w), ey = -Math.sin(w);
      const ab = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
        const px = k.x + sx * k.b / 2, py = k.y + sy * k.h / 2;
        return px * ey - py * ex;
      });
      const alle = ab.every((d) => d >= 1.4) || ab.every((d) => d <= -1.4);
      check(alle, `${typ} ${grad}°: Kasten neben der Linie (${ab.map((d) => d.toFixed(2))})`);
      const l = standardLage(o);
      check(l[1] < -1e-9 || (Math.abs(l[1]) < 1e-9 && l[0] < 0), `${typ} ${grad}°: oben bzw. links`);
    }
  }
  const r = { id: 'r', typ: 'rechteck', x: 0, y: 0, b: 20, h: 10, stil, beschriftung: { text: 'A = 2 cm^2' } };
  const kr = beschriftungsKasten(r);
  check(kr.y + kr.h / 2 <= -1.4, 'Rechteck: Kasten ganz über der oberen Seite');
});

run('Beschriftung: Ort, Treffer, wandert mit', () => {
  const s = { id: 's', typ: 'strecke', von: [0, 0], bis: [40, 0], stil, beschriftung: { text: 'a = 5 cm', lage: [0, -5] } };
  check(gleich(beschriftungsOrt(s), [20, -5]), 'Ort = Anker + Lage');
  const kk = beschriftungsKasten(s);
  check(kk.b > 10 && kk.h > 4, 'Kasten aus der Textbreite');
  check(beschriftungBei([s], 20, -5, 0) === s && beschriftungBei([s], 20, 3, 0) === null, 'Treffer auf der Beschriftung');
  const v = { ...s, ...verschoben(s, 7, 3) };
  check(gleich(beschriftungsOrt(v), [27, -2]), 'Strecke verschoben → Beschriftung wandert mit');
  const p = { id: 'p', typ: 'punkt', x: 3, y: 4, stil, beschriftung: { text: 'A' } };
  check(gleich(beschriftungsOrt(p), [6, 1]), 'ohne Lage: Standardlage');
  check(beschriftungBei([{ ...p, versteckt: true }], 6, 1, 0) === null, 'versteckt: kein Treffer');
});

run('Stempel: Grenzen, Treffer, transformiert, Nummern', () => {
  const h = { id: 'h', typ: 'stempel', art: 'haken', x: 10, y: 10, groesse: 8, stil };
  check(gleich(grenzen(h), [6, 6, 14, 14]), 'Haken: Quadrat um die Mitte');
  check(treffer(h, 13, 13, 0) && !treffer(h, 15, 10, 0.5), 'Treffer');
  const r = { id: 'r', typ: 'stempel', art: 'rechterwinkel', x: 0, y: 0, groesse: 6, stil };
  check(gleich(grenzen(r), [0, -6, 6, 0]), 'rechter Winkel: Scheitel in (x|y), nach rechts oben');
  const f = transformiert(r, dreh(Math.PI / 2, 2, 5, 5));
  const n = { ...r, ...f };
  check(nahe(n.groesse, 12) && nahe(n.drehung, Math.PI / 2), 'Größe und Drehung');
  const soll = stempelEcken(r).map(([x, y]) => [2 * y + 5, -2 * x + 5]);
  check(soll.every((p, i) => gleich(p, stempelEcken(n)[i])), 'Ecken passen nach der Abbildung');
  const liste = [{ typ: 'stempel', art: 'nummer', nummer: 1 }, { typ: 'stempel', art: 'nummer', nummer: 2 }, h];
  check(naechsteNummer([]) === 1 && naechsteNummer(liste) === 3, 'Nummern fortlaufend je Seite');
  check(typeof typDef(h).transformiert === 'function', 'Stempel kann transformiert werden');
});
