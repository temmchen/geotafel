// praesentieren.test.mjs – Tests des Pakets Präsentieren (F15): Abdeckung (Rechnung, Typ, Operationen, Datei),
// Leuchtspur, Markierungen, Spotlight, Stoppuhr und Countdown.
import { run, check, near } from './harness.mjs';
import {
  laenge, schrittAnzahl, schrittLaenge, verdeckteTeile, kante, naechsterOffen, vorherigerOffen, offenAusZug, trifft,
  ausEcken, normiere, stufenLinien, anteil, schrittNummer, begrenzeOffen,
} from '../js/kern/abdeckung.js';
import {
  spurPunkt, spurBereinigen, spurAlpha, kopfAlpha, markeAlpha, imSpot, spotGriff, spotGroesse, SPUR_LEBEN_MS, KOPF_LEBEN_MS,
  neueUhr, startUhr, pausiereUhr, zuruecksetzenUhr, setzeZiel, aendereZiel, anzeigeSekunden, formatiereSekunden,
  istAbgelaufen, verstrichen, rest, lupeMassstab,
} from '../js/kern/praesentieren.js';
import { typDef, grenzen, treffer, verschoben, transformiert } from '../js/modell/objekte.js';
import '../js/modell/typen-abdeckung.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { anwenden } from '../js/modell/operationen.js';
import { alsDatei, ausDatei } from '../js/modell/format.js';
import { verschiebung, skalierung, drehung } from '../js/kern/transformation.js';

const rollo = (extra = {}) => ({
  id: 'r1', typ: 'abdeckung', x: 10, y: 20, b: 100, h: 60, art: 'rollo', ab: 'oben', offen: 0, schritte: 3,
  stil: { farbe: 'grau', staerke: 0.5, art: 'voll' }, ...extra,
});

run('Abdeckung: Längen und Schritte', () => {
  check(laenge(rollo()) === 60, 'Rollo von oben: Höhe');
  check(laenge(rollo({ ab: 'links' })) === 100, 'von links: Breite');
  check(laenge(rollo({ ab: 'mitte' })) === 100, 'Mitte: Breite');
  check(schrittAnzahl(rollo()) === 3 && schrittAnzahl(rollo({ schritte: 0 })) === 1 && schrittAnzahl(rollo({ schritte: 99 })) === 12, 'Schritte begrenzt');
  check(schrittAnzahl(rollo({ schritte: 'x' })) === 1, 'ungültige Schritte');
  near(schrittLaenge(rollo()), 20, 1e-9, 'Schrittlänge');
  check(begrenzeOffen(rollo(), -5) === 0 && begrenzeOffen(rollo(), 99) === 60 && begrenzeOffen(rollo(), NaN) === 0, 'offen begrenzt');
  near(anteil(rollo({ offen: 15 })), 0.25, 1e-9, 'Anteil');
});

run('Abdeckung: verdeckte Teile je Seite', () => {
  const g = (o) => JSON.stringify(verdeckteTeile(o));
  check(g(rollo()) === '[[10,20,110,80]]', 'ganz zu: alles');
  check(g(rollo({ offen: 20 })) === '[[10,40,110,80]]', 'oben 20 offen');
  check(g(rollo({ ab: 'unten', offen: 20 })) === '[[10,20,110,60]]', 'unten');
  check(g(rollo({ ab: 'links', offen: 30 })) === '[[40,20,110,80]]', 'links');
  check(g(rollo({ ab: 'rechts', offen: 30 })) === '[[10,20,80,80]]', 'rechts');
  check(g(rollo({ art: 'vorhang', ab: 'mitte', offen: 40 })) === '[[10,20,40,80],[80,20,110,80]]', 'Mitte zwei Teile');
  check(g(rollo({ offen: 60 })) === '[]', 'ganz offen: nichts');
});

run('Abdeckung: Schritte aufdecken und zurück', () => {
  let o = rollo();
  const zahlen = [];
  for (let i = 0; i < 5; i++) { o = { ...o, offen: naechsterOffen(o) }; zahlen.push(Math.round(o.offen)); }
  check(JSON.stringify(zahlen) === '[20,40,60,60,60]', 'drei Schritte, dann bleibt es offen: ' + zahlen);
  check(schrittNummer(rollo({ offen: 40 })) === 2, 'Schrittnummer');
  check(vorherigerOffen(rollo({ offen: 40 })) === 20 && vorherigerOffen(rollo({ offen: 25 })) === 20 && vorherigerOffen(rollo({ offen: 0 })) === 0, 'Schritt zurück');
  // ein Schritt: ein Tipp deckt ganz auf
  check(naechsterOffen(rollo({ schritte: 1 })) === 60, 'ein Schritt');
  // Mitte
  const m = rollo({ art: 'vorhang', ab: 'mitte', schritte: 4 });
  check(naechsterOffen(m) === 25, 'Mitte: Viertel der Breite');
});

run('Abdeckung: Ziehen der Kante', () => {
  const o = rollo({ offen: 10 });
  near(offenAusZug(o, 10, 50, 30, 60, 45), 25, 1e-9, 'oben: nach unten ziehen deckt auf');
  check(offenAusZug(o, 10, 50, 30, 50, 0) === 0, 'über den Anfang hinaus = 0');
  check(offenAusZug(o, 10, 50, 30, 50, 500) === 60, 'über das Ende hinaus = ganz offen');
  check(offenAusZug(o, 10, 50, 30, 50, 21, 2) === 0, 'rastet nahe 0 ein');
  check(offenAusZug(o, 10, 50, 30, 50, 79, 2) === 60, 'rastet nahe am Ende ein');
  near(offenAusZug(rollo({ ab: 'unten' }), 0, 0, 100, 0, 80), 20, 1e-9, 'unten: nach oben ziehen');
  near(offenAusZug(rollo({ ab: 'links' }), 0, 0, 0, 30, 0), 30, 1e-9, 'links');
  near(offenAusZug(rollo({ ab: 'rechts' }), 0, 0, 0, -30, 0), 30, 1e-9, 'rechts');
  near(offenAusZug(rollo({ art: 'vorhang', ab: 'mitte' }), 0, 0, 0, 15, 0), 30, 1e-9, 'Mitte: doppelte Strecke');
});

run('Abdeckung: Treffer und Kante', () => {
  check(trifft(rollo(), 50, 50, 0), 'zu: Mitte trifft');
  check(!trifft(rollo(), 200, 50, 0), 'außerhalb');
  check(!trifft(rollo({ offen: 30 }), 50, 25, 0), 'aufgedeckter Teil trifft nicht');
  check(trifft(rollo({ offen: 30 }), 50, 55, 0), 'verdeckter Teil trifft');
  check(trifft(rollo({ offen: 60 }), 50, 80, 2), 'ganz offen: die Kante lässt sich greifen');
  check(!trifft(rollo({ offen: 60 }), 50, 40, 2), 'ganz offen: innen nichts');
  const k = kante(rollo({ offen: 15 }));
  check(k.x === 60 && k.y === 35 && k.waag && k.laenge === 100 && k.richtung[1] === 1, 'Kante oben');
  const l = kante(rollo({ ab: 'links', offen: 10 }));
  check(l.x === 20 && l.y === 50 && !l.waag && l.richtung[0] === 1, 'Kante links');
  const s = stufenLinien(rollo());
  check(s.length === 2 && s[0].von[1] === 40 && s[1].von[1] === 60, 'Trennlinien');
  check(stufenLinien(rollo({ art: 'vorhang', ab: 'mitte', schritte: 2 })).length === 2, 'Mitte: beide Seiten');
});

run('Abdeckung: aus Ecken, normieren', () => {
  const o = ausEcken([50, 40], [10, 10], { art: 'rollo' });
  check(o.x === 10 && o.y === 10 && o.b === 40 && o.h === 30, 'Ecken in beliebiger Reihenfolge');
  check(ausEcken([0, 0], [1, 1]) === null, 'zu klein');
  const n = normiere({ x: 0, y: 0, b: 10, h: 10, art: 'xx', ab: 'mitte', offen: 99, schritte: 'a' });
  check(n.art === 'rollo' && n.ab === 'links' && n.schritte === 1 && n.offen === 10, 'ungültige Werte repariert');
  check(normiere({ x: 0, y: 0, b: 10, h: 10, art: 'vorhang', ab: 'mitte' }).ab === 'mitte', 'Vorhang darf Mitte');
});

run('Abdeckung: Typ im Modell', () => {
  const o = rollo({ offen: 20 });
  check(typDef(o) !== typDef({ typ: 'unbekannt' }), 'Typ angemeldet');
  const g = grenzen(o);
  check(g[0] <= 10 && g[1] <= 20 && g[2] >= 110 && g[3] >= 80, 'Grenzen = ganzes Rechteck');
  check(treffer(o, 50, 60, 1) && !treffer(o, 50, 25, 1), 'Treffer nur auf verdecktem Teil');
  const v = verschoben(o, 5, -5);
  check(v.x === 15 && v.y === 15, 'verschoben');
  const t = transformiert(o, skalierung(2, 0.5, 0, 0));
  check(t && t.x === 20 && t.y === 10 && t.b === 200 && t.h === 30 && t.offen === 10, 'Strecken skaliert offen mit der Aufdeckrichtung');
  check(transformiert(o, drehung(0.5, 0, 0)) === null, 'Drehung nicht möglich');
  const p = transformiert(o, verschiebung(3, 4));
  check(p && p.x === 13 && p.y === 24 && p.offen === 20, 'Verschiebung');
});

run('Abdeckung: Operationen und Datei', () => {
  const dok = neuesDokument('x');
  const seite = dok.seiten[0];
  const o = rollo();
  const u1 = anwenden(dok, { art: 'hinzufuegen', seite: seite.id, objekt: o });
  check(seite.objekte.length === 1, 'hinzugefügt');
  const u2 = anwenden(dok, { art: 'aendern', seite: seite.id, id: 'r1', felder: { offen: 20 } });
  check(seite.objekte[0].offen === 20, 'aufgedeckt');
  anwenden(dok, u2);
  check(seite.objekte[0].offen === 0, 'jeder Schritt rückgängig');
  anwenden(dok, { art: 'aendern', seite: seite.id, id: 'r1', felder: { offen: 40 } });
  const neu = ausDatei(alsDatei(dok));
  const r = neu.seiten[0].objekte[0];
  check(r.typ === 'abdeckung' && r.offen === 40 && r.schritte === 3 && r.b === 100, 'bleibt nach Speichern und Öffnen');
  check(u1 && u1.art === 'entfernen', 'Umkehr entfernt');
});

run('Laser: Leuchtspur', () => {
  const s = [];
  spurPunkt(s, 0, 0, 0);
  spurPunkt(s, 0.01, 0, 5);
  check(s.length === 1 && s[0].t === 5, 'Punkt ohne Bewegung ersetzt den letzten');
  spurPunkt(s, 10, 0, 100);
  spurPunkt(s, 20, 0, 200);
  check(s.length === 3, 'drei Punkte');
  spurBereinigen(s, 700);
  check(s.length === 2, 'der älteste Punkt der Spur ist verblasst: ' + s.length);
  spurBereinigen(s, 200 + SPUR_LEBEN_MS + 1);
  check(s.length === 1, 'nur der Kopf bleibt');
  spurBereinigen(s, 200 + KOPF_LEBEN_MS + 1);
  check(s.length === 0, 'später verschwindet auch der Kopf');
  for (let i = 0; i < 300; i++) spurPunkt(s, i, 0, i);
  check(s.length <= 90, 'Länge begrenzt');
  near(spurAlpha(0), 1, 1e-9, 'Alpha neu');
  near(spurAlpha(SPUR_LEBEN_MS / 2), 0.5, 1e-9, 'Alpha halb');
  check(spurAlpha(SPUR_LEBEN_MS * 2) === 0, 'Alpha aus');
  check(kopfAlpha(100) === 1 && kopfAlpha(KOPF_LEBEN_MS) === 0 && kopfAlpha(950) > 0 && kopfAlpha(950) < 1, 'Kopf verblasst spät');
});

run('Markierungen: Verblassen', () => {
  check(markeAlpha(0, 4000) === 1 && markeAlpha(2000, 4000) === 1, 'erst voll');
  check(markeAlpha(3500, 4000) > 0 && markeAlpha(3500, 4000) < 1, 'dann Verblassen');
  check(markeAlpha(4000, 4000) === 0 && markeAlpha(9999, 4000) === 0, 'danach weg');
  check(markeAlpha(3900, 4000, 0) === 1, 'ohne Verblassen bis zum Ende voll');
});

run('Spotlight: Lage und Größe', () => {
  const kr = { form: 'kreis', mx: 100, my: 100, r: 30, b: 80, h: 40 };
  check(imSpot(kr, 120, 100) && !imSpot(kr, 131, 100), 'Kreis');
  const re = { ...kr, form: 'rechteck' };
  check(imSpot(re, 139, 119) && !imSpot(re, 141, 100) && !imSpot(re, 100, 121), 'Rechteck');
  const g = spotGriff(kr);
  near(Math.hypot(g[0] - 100, g[1] - 100), 30, 1e-9, 'Griff liegt auf dem Kreis');
  check(g[0] > 100 && g[1] > 100, 'Griff unten rechts');
  const rg = spotGriff(re);
  check(rg[0] === 140 && rg[1] === 120, 'Griff an der Ecke');
  near(spotGroesse(kr, 160, 100).r, 60, 1e-9, 'Kreisradius');
  check(spotGroesse(kr, 100, 100).r === 5, 'Mindestradius');
  const sg = spotGroesse(re, 150, 130);
  check(sg.b === 100 && sg.h === 60, 'Rechteck symmetrisch');
  near(lupeMassstab(2, 3), 6, 1e-9, 'Lupenmaßstab');
  check(lupeMassstab(2, 0.5) === 2, 'nie kleiner');
});

run('Stoppuhr: Countdown', () => {
  const u = neueUhr('zeit', 10000);
  check(anzeigeSekunden(u, 0) === 10, 'zeigt das Ziel');
  startUhr(u, 1000);
  check(anzeigeSekunden(u, 1000) === 10 && anzeigeSekunden(u, 1400) === 10 && anzeigeSekunden(u, 2100) === 9, 'zählt abwärts (aufgerundet)');
  near(rest(u, 4000), 7000, 1e-9, 'Rest');
  pausiereUhr(u, 4000);
  check(!u.laeuft && anzeigeSekunden(u, 99999) === 7, 'Pause hält an');
  startUhr(u, 10000);
  check(anzeigeSekunden(u, 12000) === 5, 'weiter nach der Pause');
  check(!istAbgelaufen(u, 16999) && istAbgelaufen(u, 17000), 'abgelaufen nach genau 10 s Laufzeit');
  check(anzeigeSekunden(u, 99999) === 0, 'nie unter null');
  zuruecksetzenUhr(u);
  check(anzeigeSekunden(u, 0) === 10 && !u.laeuft, 'zurücksetzen');
  startUhr(u, 0);
  check(verstrichen(u, 2500) === 2500, 'verstrichen');
  pausiereUhr(u, 20000);
  startUhr(u, 30000);
  check(u.summe === 20000 || u.summe === 0, 'Start nach Ablauf beginnt neu');
});

run('Stoppuhr: Stoppuhr, Ziel und Format', () => {
  const u = neueUhr('stopp');
  startUhr(u, 100);
  check(anzeigeSekunden(u, 100) === 0 && anzeigeSekunden(u, 1099) === 0 && anzeigeSekunden(u, 1100) === 1 && anzeigeSekunden(u, 61100) === 61, 'zählt aufwärts (abgerundet)');
  check(!istAbgelaufen(u, 1e9), 'Stoppuhr läuft nie ab');
  check(formatiereSekunden(0) === '00:00' && formatiereSekunden(65) === '01:05' && formatiereSekunden(3599) === '59:59', 'mm:ss');
  check(formatiereSekunden(3600) === '1:00:00' && formatiereSekunden(3725) === '1:02:05', 'h:mm:ss');
  check(formatiereSekunden(-3) === '00:00', 'nie negativ');
  const z = neueUhr('zeit', 60000);
  aendereZiel(z, -90000);
  check(z.ziel === 1000, 'Ziel nie unter 1 s');
  aendereZiel(z, 59000);
  check(z.ziel === 60000, 'Ziel ändern');
  setzeZiel(z, 1e12);
  check(z.ziel <= 99 * 3600000 + 59 * 60000 + 59000, 'Ziel nach oben begrenzt');
});
