// auswahl.test.mjs – Treffer, Rechteck, gesperrte Objekte, Verschieben, Duplizieren, Löschen und Ordnen.
import { run, check, near } from './harness.mjs';
import '../js/modell/typen-basis.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { anwenden } from '../js/modell/operationen.js';
import {
  objektBei, objekteImRechteck, verschiebeOps, duplikate, einfuegeOps, loeschOps, sperrOps, ordneOps,
} from '../js/kern/auswahl.js';

const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const strecke = (id, von, bis, extra = {}) => ({ id, typ: 'strecke', von, bis, stil, ...extra });

function seiteMit(objekte) {
  const dok = neuesDokument();
  dok.seiten[0].objekte = JSON.parse(JSON.stringify(objekte));
  return dok;
}

run('Auswahl: Treffer-Reihenfolge', () => {
  const marker = { id: 'm', typ: 'strich', punkte: [0, 10, 40, 10], marker: true, stil: { farbe: 'gelb', staerke: 5 } };
  const liste = [strecke('a', [0, 10], [40, 10]), strecke('b', [0, 10], [40, 10]), marker];
  check(objektBei(liste, 20, 10, 1).id === 'b', 'oberstes Objekt, Textmarker darunter');
  check(objektBei(liste, 20, 12, 1).id === 'm', 'nur der Textmarker getroffen');
  check(objektBei(liste, 20, 30, 1) === null, 'nichts getroffen');
  liste[1].versteckt = true;
  check(objektBei(liste, 20, 10, 1).id === 'a', 'versteckte übergangen');
  liste[0].gesperrt = true;
  check(objektBei(liste, 20, 10, 1).id === 'm', 'gesperrte übergangen');
  check(objektBei(liste, 20, 10, 1, true).id === 'a', 'gesperrte für das Kontextmenü');
  check(objektBei(liste, 20, 10.8, 0.2) !== null && objektBei(liste, 20, 11.5, 0.2, true).id === 'm', 'Strichstärke zählt');
});

run('Auswahl: Rechteck', () => {
  const liste = [strecke('a', [0, 0], [10, 0]), strecke('b', [5, 5], [30, 5]), strecke('c', [50, 50], [60, 60])];
  const ids = (l) => l.map((o) => o.id).join('');
  check(ids(objekteImRechteck(liste, [-1, -1, 20, 10], true)) === 'a', 'ganz enthalten');
  check(ids(objekteImRechteck(liste, [20, 10, -1, -1], true)) === 'a', 'Ecken vertauscht');
  check(ids(objekteImRechteck(liste, [-1, -1, 20, 10], false)) === 'ab', 'berührt genügt');
  check(ids(objekteImRechteck(liste, [70, 70, 80, 80], false)) === '', 'nichts');
  liste[1].gesperrt = true;
  check(ids(objekteImRechteck(liste, [-1, -1, 100, 100], false)) === 'ac', 'gesperrte nicht gewählt');
  check(ids(objekteImRechteck(liste, [-1, -1, 100, 100], false, true)) === 'abc', 'gesperrte auf Wunsch');
});

run('Auswahl: Verschieben hin und zurück', () => {
  const objekte = [
    { id: 's', typ: 'strich', punkte: [0, 0, 3.25, 4.5, 7, 1], druck: [0.2, 0.5, 0.7], stil },
    strecke('l', [1, 2], [9, 8]),
    { id: 't', typ: 'text', x: 4, y: 5, text: 'AB', groesse: 5, stil },
    strecke('g', [0, 0], [5, 5], { gesperrt: true }),
  ];
  const dok = seiteMit(objekte);
  const s = dok.seiten[0];
  const vorher = JSON.stringify(dok);
  const op = verschiebeOps(s.id, s.objekte, 2.5, -1.25);
  check(op.art === 'gruppe' && op.ops.length === 3 && op.ops.every((o) => o.art === 'aendern'), 'drei Änderungen, ohne gesperrte');
  const umkehr = anwenden(dok, op);
  check(s.objekte[0].punkte[2] === 5.75 && s.objekte[1].bis[1] === 6.75 && s.objekte[2].x === 6.5, 'verschoben');
  check(s.objekte[3].von[0] === 0, 'gesperrte bleiben');
  anwenden(dok, umkehr);
  check(JSON.stringify(dok) === vorher, 'Umkehr = identisch');
  anwenden(dok, verschiebeOps(s.id, s.objekte, 2.5, -1.25));
  anwenden(dok, verschiebeOps(s.id, s.objekte, -2.5, 1.25));
  check(JSON.stringify(dok) === vorher, 'hin und zurück = identisch');
  check(verschiebeOps(s.id, s.objekte, 0, 0) === null, 'ohne Weg keine Operation');
  check(verschiebeOps(s.id, [s.objekte[3]], 1, 1) === null, 'nur gesperrte: keine Operation');
});

run('Auswahl: Duplikate', () => {
  const orig = [strecke('a', [0, 0], [10, 0], { gesperrt: true }), { id: 't', typ: 'text', x: 1, y: 2, text: 'x', groesse: 5, stil }];
  const roh = JSON.stringify(orig);
  const d = duplikate(orig, 5, 5);
  check(d.length === 2 && d[0].id !== 'a' && d[1].id !== 't' && d[0].id !== d[1].id, 'neue Kennungen');
  check(d[0].von[0] === 5 && d[0].bis[1] === 5 && d[1].x === 6 && d[1].y === 7, 'versetzt');
  check(!d[0].gesperrt, 'Kopie nicht gesperrt');
  check(JSON.stringify(orig) === roh, 'Original unverändert');
  d[1].stil.farbe = 'rot';
  check(orig[1].stil.farbe === 'tinte', 'tiefe Kopie');
  const dok = seiteMit(orig);
  const s = dok.seiten[0];
  const u = anwenden(dok, einfuegeOps(s.id, d));
  check(s.objekte.length === 4 && s.objekte[3].id === d[1].id, 'eingefügt oben');
  anwenden(dok, u);
  check(s.objekte.length === 2, 'Einfügen rückgängig');
  check(einfuegeOps(s.id, []) === null, 'leere Liste');
});

run('Auswahl: Löschen, Sperren, Ordnen', () => {
  const dok = seiteMit([strecke('a', [0, 0], [1, 1]), strecke('b', [0, 0], [1, 1], { gesperrt: true }),
    strecke('c', [0, 0], [1, 1]), strecke('d', [0, 0], [1, 1]), strecke('e', [0, 0], [1, 1])]);
  const s = dok.seiten[0];
  const vorher = JSON.stringify(dok);
  const reihe = () => s.objekte.map((o) => o.id).join('');
  const op = loeschOps(s.id, s.objekte.slice(0, 3));
  check(op.ops.length === 2, 'gesperrte nicht gelöscht');
  const u = anwenden(dok, op);
  check(reihe() === 'bde', 'gelöscht');
  anwenden(dok, u);
  check(JSON.stringify(dok) === vorher, 'Löschen rückgängig, Reihenfolge wie vorher');
  check(loeschOps(s.id, [s.objekte[1]]) === null, 'nur gesperrte: nichts');

  const sp = sperrOps(s.id, s.objekte, true);
  check(sp.ops.length === 4, 'nur ungesperrte werden gesperrt');
  const su = anwenden(dok, sp);
  check(s.objekte.every((o) => o.gesperrt === true), 'alle gesperrt');
  anwenden(dok, su);
  check(JSON.stringify(dok) === vorher, 'Sperren rückgängig');
  anwenden(dok, sperrOps(s.id, [s.objekte[1]], false));
  check(!('gesperrt' in s.objekte[1]), 'Entsperren entfernt das Feld');
  anwenden(dok, sperrOps(s.id, [s.objekte[1]], true));

  const ov = ordneOps(s, ['b', 'd'], true);
  const ou = anwenden(dok, ov);
  check(reihe() === 'acebd', 'nach vorne, Reihenfolge bleibt');
  check(ordneOps(s, ['b', 'd'], true) === null, 'schon vorne');
  anwenden(dok, ou);
  check(reihe() === 'abcde', 'Ordnen rückgängig');
  anwenden(dok, ordneOps(s, ['b', 'd'], false));
  check(reihe() === 'bdace', 'nach hinten, Reihenfolge bleibt');
  check(ordneOps(s, ['x'], false) === null, 'unbekannte Kennung');
  near(s.objekte.length, 5, 0, 'Anzahl unverändert');
});
