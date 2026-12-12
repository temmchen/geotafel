// format.test.mjs – Dateiformat .geotafel: speichern → öffnen, Migration, Fehlerfälle, Reparaturen.
import { run, check } from './harness.mjs';
import { neuesDokument, neueSeite, FORMAT } from '../js/modell/dokument.js';
import { alsDatei, ausDatei, MIGRATIONEN } from '../js/modell/format.js';
import { VERSION } from '../js/version.js';

function beispiel() {
  const dok = neuesDokument('DP2ET – Zeigerdiagramm');
  const s = dok.seiten[0];
  s.ansicht = { x: -12, y: 4.5, z: 1.25 };
  s.objekte.push(
    { id: 'a1', typ: 'strecke', von: [40, 60], bis: [113, 60], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } },
    { id: 'st', typ: 'strich', punkte: [0, 0, 1, 2, 3, 5], druck: [0.5, 0.6, 0.7], stil: { farbe: 'rot', staerke: 0.5, art: 'voll' } },
    { id: 'z1', typ: 'zeiger', groesse: 'U', betrag: 230, winkel: 0, komplex: true, stil: { farbe: 'blau', staerke: 0.5, art: 'voll' } },
  );
  dok.seiten.push(neueSeite({ name: 'Zwei', tafel: 'gruen', papier: 'leer' }));
  dok.massstaebe = { U: { mm_je: 50, einheit: 'V' } };
  return dok;
}

function fehlerVon(fn) {
  try { fn(); } catch (e) { return e.schluessel || e.message; }
  return null;
}

run('Format: speichern → öffnen', () => {
  const dok = beispiel();
  const text = alsDatei(dok);
  const roh = JSON.parse(text);
  check(roh.format === FORMAT && roh.app === 'geotafel' && roh.version === VERSION, 'Kopffelder');
  const neu = ausDatei(text);
  check(JSON.stringify(neu) === JSON.stringify(dok), 'identisches Dokument');
  check(neu !== dok && neu.seiten[0] !== dok.seiten[0], 'eigene Kopie');
  check(neu.seiten[0].ansicht && neu.seiten[0].ansicht.z === 1.25, 'Ausschnitt bleibt');
  check(JSON.stringify(ausDatei(dok)) === JSON.stringify(dok), 'auch aus einem Objekt');
  check(alsDatei(ausDatei(alsDatei(dok))) === text, 'zweimal gleich');
});

run('Format: Migration 0 → 1', () => {
  check(typeof MIGRATIONEN[0] === 'function', 'Migration 0 vorhanden');
  const alt = {
    format: 0, name: 'Alt',
    blaetter: [{ id: 'b1', papier: 'karo5', tafel: 'weiss', objekte: [{ id: 'o', typ: 'strich', punkte: [0, 0, 1, 1], stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } }] }],
  };
  const d = ausDatei(JSON.stringify(alt));
  check(d.format === 1 && d.app === 'geotafel', 'Format 1');
  check(d.titel === 'Alt' && !('name' in d), 'name → titel');
  check(d.seiten.length === 1 && d.seiten[0].id === 'b1' && !('blaetter' in d), 'blaetter → seiten');
  check(d.seiten[0].objekte.length === 1, 'Objekt übernommen');
  const ohneFormat = ausDatei({ app: 'geotafel', seiten: [] });
  check(ohneFormat.format === 1 && ohneFormat.seiten.length === 1, 'fehlendes Format = 0');
});

run('Format: Fehlerfälle', () => {
  check(fehlerVon(() => ausDatei('{kaputt')) === 'speicher.fehler.unlesbar', 'kein JSON');
  check(fehlerVon(() => ausDatei('[1,2]')) === 'speicher.fehler.keineTafel', 'Liste statt Dokument');
  check(fehlerVon(() => ausDatei('{"hallo":1}')) === 'speicher.fehler.keineTafel', 'fremdes JSON');
  check(fehlerVon(() => ausDatei({ app: 'fx991', format: 1, seiten: [] })) === 'speicher.fehler.fremdeApp', 'fremde App');
  check(fehlerVon(() => ausDatei({ app: 'geotafel', format: FORMAT + 1, seiten: [] })) === 'speicher.fehler.zuNeu', 'zu neues Format');
  check(fehlerVon(() => ausDatei({ app: 'geotafel', format: 'x' })) === 'speicher.fehler.keineTafel', 'Format keine Zahl');
  let e = null;
  try { ausDatei('{kaputt'); } catch (x) { e = x; }
  check(e instanceof Error && e.message === 'speicher.fehler.unlesbar', 'Fehler mit Sprachschlüssel');
});

run('Format: Reparaturen', () => {
  const d = ausDatei({
    format: 1, app: 'geotafel',
    titel: 7,
    seiten: [
      {
        id: 's1',
        ansicht: { x: 0, y: 0, z: 0 },
        objekte: [
          { id: 'a', typ: 'strecke', von: [0, 0], bis: [1, 1], stil: { farbe: 'rot', staerke: 0.5, art: 'voll' } },
          { id: 'a', typ: 'strecke', von: [2, 2], bis: [3, 3], stil: { farbe: 'rot', staerke: 0.5, art: 'voll' } },
          { id: 'b', typ: 'gibtsnicht', irgendwas: { tief: [1, 'x'] }, stil: { farbe: 'blau', staerke: 1, art: 'strich' } },
          { id: 'c', typ: 'strich', punkte: [0, 0, null, 1] },
          { typ: 'strecke', von: [0, Infinity], bis: [1, 1] },
          { id: 'd', typ: 'strecke', von: [0, 0], bis: [1, NaN] },
          { id: 'e', von: [0, 0] },
          'unsinn',
          { id: 'f', typ: 'text', x: 1, y: 2, text: 'A' },
        ],
      },
      { id: 's1', objekte: 'falsch' },
      42,
    ],
    papierkorb: [{ seite: { id: 's1', objekte: [] } }, { seite: { id: 'alt', objekte: [] }, index: 1, zeit: 5 }, 'x'],
    massstaebe: null,
  });
  check(d.titel === '' && typeof d.id === 'string' && d.id.length > 0, 'Titel und id ergänzt');
  check(d.version === VERSION, 'Version ergänzt');
  check(d.seiten.length === 2, 'Seite ohne Objekt verworfen');
  check(d.seiten[0].id === 's1' && d.seiten[1].id !== 's1', 'doppelte Seiten-id neu vergeben');
  check(d.seiten[1].papier === 'karo5' && d.seiten[1].tafel === 'weiss' && Array.isArray(d.seiten[1].objekte), 'Seitenfelder ergänzt');
  check(!('ansicht' in d.seiten[0]), 'ungültiger Ausschnitt entfernt');
  const o = d.seiten[0].objekte;
  check(o.length === 4, 'kaputte Objekte verworfen (' + o.length + ')');
  check(o[0].id === 'a' && o[1].id !== 'a' && o[1].von[0] === 2, 'doppelte Objekt-id neu vergeben');
  check(o[2].typ === 'gibtsnicht' && o[2].irgendwas.tief[1] === 'x', 'unbekannter Typ bleibt erhalten');
  check(o[3].typ === 'text' && o[3].stil && o[3].stil.staerke > 0, 'fehlender Stil ergänzt');
  check(d.papierkorb.length === 1 && d.papierkorb[0].seite.id === 'alt', 'Papierkorb bereinigt');
  check(d.massstaebe && typeof d.massstaebe === 'object', 'Maßstäbe ergänzt');
  const leer = ausDatei({ app: 'geotafel', format: 1 });
  check(leer.seiten.length === 1 && leer.seiten[0].objekte.length === 0, 'leeres Dokument bekommt eine Seite');
  const gross = ausDatei('{"app":"geotafel","format":1,"seiten":[{"id":"s","objekte":[{"id":"x","typ":"strecke","von":[0,1e999],"bis":[1,1]}]}]}');
  check(gross.seiten[0].objekte.length === 0, '1e999 (unendlich) verworfen');
});
