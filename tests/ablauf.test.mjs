// ablauf.test.mjs – Konstruktionsablauf: Schritte in der Reihenfolge des Entstehens, Sätze zählen als ein Schritt.
import { run, check } from './harness.mjs';
import { schritte, anzahlBei, schrittVon, naechster, TEMPO } from '../js/kern/ablauf.js';

run('Ablauf: Schritte und Sätze', () => {
  const o = [{ id: 'a' }, { id: 'b' }, { id: 'c', satz: 's1' }, { id: 'd', satz: 's1' }, { id: 'e', satz: 's1' }, { id: 'f' }, { id: 'g', satz: 's2' }];
  check(JSON.stringify(schritte(o)) === '[1,2,5,6,7]', 'Satz zählt als ein Schritt: ' + JSON.stringify(schritte(o)));
  check(anzahlBei(o, 0) === 0 && anzahlBei(o, -3) === 0, 'Schritt 0 = leer');
  check(anzahlBei(o, 1) === 1 && anzahlBei(o, 3) === 5 && anzahlBei(o, 4) === 6, 'Anzahl je Schritt');
  check(anzahlBei(o, 5) === 7 && anzahlBei(o, 99) === 7, 'am Ende alle');
  check(schrittVon(o, 0) === 0 && schrittVon(o, 2) === 2 && schrittVon(o, 4) === 2 && schrittVon(o, 5) === 3 && schrittVon(o, 7) === 5, 'Schritt zu einer Anzahl');
  check(schritte([]).length === 0 && schritte(null).length === 0 && anzahlBei([], 3) === 0, 'leere Seite');
  // zwei Sätze direkt hintereinander bleiben zwei Schritte
  check(JSON.stringify(schritte([{ satz: 'x' }, { satz: 'x' }, { satz: 'y' }, { satz: 'y' }])) === '[2,4]', 'benachbarte Sätze getrennt');
});

run('Ablauf: Weiterschalten und Tempo', () => {
  check(naechster(0, 5, 1) === 1 && naechster(5, 5, 1) === 5 && naechster(0, 5, -1) === 0 && naechster(3, 5, -1) === 2, 'begrenzt auf 0 … Anzahl');
  check(TEMPO.langsam > TEMPO.normal && TEMPO.normal > TEMPO.schnell && TEMPO.schnell >= 200, 'drei Stufen');
});
