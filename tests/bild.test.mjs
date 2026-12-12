// bild.test.mjs – Bild-Prüfsumme (SHA-256, Kennung), Objekttyp Bild (Grenzen, Treffer, Abbildung, Zuschnitt,
// Drehung) und das Dateiformat mit Bildern hin und zurück.
import { run, check, near } from './harness.mjs';
import { sha256, kennungVon, utf8, istBildDaten, datenFuer } from '../js/speicher/bilder.js';
import { grenzen, treffer, transformiert } from '../js/modell/objekte.js';
import { zugeschnitten, zuschnittVon, gedreht90, bildEcken, normiereDrehung } from '../js/modell/typen-bild.js';
import { alsDatei, ausDatei, setzeBildQuelle, bildKennungen } from '../js/modell/format.js';
import { neuesDokument, neueSeite } from '../js/modell/dokument.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

run('Bild: SHA-256 und Kennung', () => {
  check(sha256('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'leer');
  check(sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'abc');
  check(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq') === '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1', 'zwei Blöcke');
  check(sha256('a'.repeat(1000)) === '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3', '1000 × a');
  check(sha256(new Uint8Array([0x61, 0x62, 0x63])) === sha256('abc'), 'Bytes wie Text');
  const u = utf8('ä€😀');
  check(Array.from(u).join(',') === '195,164,226,130,172,240,159,152,128', 'UTF-8');
  const a = kennungVon(PNG), b = kennungVon(JPG);
  check(/^b[0-9a-f]{32}$/.test(a), 'Form der Kennung');
  check(a === kennungVon(PNG) && a !== b, 'gleicher Inhalt = gleiche Kennung, anderer Inhalt = andere');
  check(istBildDaten(PNG) && istBildDaten(JPG) && !istBildDaten('data:text/html,x') && !istBildDaten(42), 'Bilddaten erkennen');
});

const bild = (felder = {}) => ({ id: 'i', typ: 'bild', x: 10, y: 20, b: 40, h: 20, quelle: 'bx', stil: { farbe: 'tinte', staerke: 0.01, art: 'voll' }, ...felder });

run('Bild: Grenzen, Treffer, Drehung', () => {
  const o = bild();
  const g = grenzen(o);
  near(g[0], 10 - 0.005, 1e-9, 'links');
  near(g[3], 40 + 0.005, 1e-9, 'unten');
  check(treffer(o, 30, 30, 0.1), 'innen getroffen');
  check(!treffer(o, 60, 30, 0.1), 'daneben');
  const d = bild({ drehung: Math.PI / 2 });
  const gd = grenzen(d);
  near(gd[2] - gd[0], 20 + 0.01, 1e-9, 'gedreht: Breite = Höhe');
  near(gd[3] - gd[1], 40 + 0.01, 1e-9, 'gedreht: Höhe = Breite');
  check(treffer(d, 30, 12, 0.1) && !treffer(d, 12, 30, 0.1), 'gedreht getroffen');
  // 90° gegen den Uhrzeigersinn: die linke obere Ecke wandert nach links unten
  const e = bildEcken(d);
  near(e[0], 20, 1e-9, 'Ecke x');
  near(e[1], 50, 1e-9, 'Ecke y');
  check(gedreht90(o, 1).drehung === Math.PI / 2 && gedreht90(d, -1).drehung === null, '90°-Schritte');
  near(normiereDrehung(3 * Math.PI), Math.PI, 1e-12, 'Drehung normiert');
});

run('Bild: affine Abbildung (Auswahl)', () => {
  const o = bild();
  // um die Mitte (30|30) verdoppeln
  const f = transformiert(o, [2, 0, 0, 2, -30, -30]);
  check(f.x === -10 && f.y === 10 && f.b === 80 && f.h === 40 && f.drehung === null, 'skaliert: ' + JSON.stringify(f));
  // 90° gegen den Uhrzeigersinn (am Bildschirm) um den Ursprung: x' = y, y' = −x
  const r = transformiert(o, [0, -1, 1, 0, 0, 0]);
  near(r.drehung, Math.PI / 2, 1e-12, 'Drehung mitgenommen');
  near(r.x + r.b / 2, 30, 1e-9, 'Mitte x');
  near(r.y + r.h / 2, -30, 1e-9, 'Mitte y');
  check(transformiert(o, [-1, 0, 0, 1, 0, 0]) === null, 'Spiegelung nicht');
  const v = transformiert(o, [1, 0, 0, 1, 5, -2]);
  check(v.x === 15 && v.y === 18, 'Verschiebung');
});

run('Bild: Zuschnitt bleibt an seiner Stelle', () => {
  const o = bild();
  check(JSON.stringify(zuschnittVon(o)) === '[0,0,1,1]' && JSON.stringify(zuschnittVon({ zuschnitt: [1, 1, 0.5, 0.5] })) === '[0.5,0.5,1,1]', 'Zuschnitt geordnet');
  const z = zugeschnitten(o, [0.5, 0, 1, 1]);
  check(z.x === 30 && z.y === 20 && z.b === 20 && z.h === 20 && JSON.stringify(z.zuschnitt) === '[0.5,0,1,1]', 'rechte Hälfte: ' + JSON.stringify(z));
  const o2 = { ...o, ...z };
  const zurueck = zugeschnitten(o2, [0, 0, 1, 1]);
  check(zurueck.x === 10 && zurueck.b === 40 && zurueck.zuschnitt === null, 'zurück zum ganzen Bild');
  // gedrehtes Bild: der verbleibende Teil liegt danach dort, wo er vorher lag
  const d = bild({ drehung: Math.PI / 2 });
  const zd = zugeschnitten(d, [0, 0, 0.5, 1]);
  const vorher = bildEcken(d), nachher = bildEcken({ ...d, ...zd });
  near(nachher[0], vorher[0], 1e-9, 'gedreht: Ecke bleibt x');
  near(nachher[1], vorher[1], 1e-9, 'gedreht: Ecke bleibt y');
  near(zd.b, 20, 1e-9, 'gedreht: halbe Breite');
});

run('Format: Bilder hin und zurück', () => {
  const dok = neuesDokument('Mit Bild');
  dok.seiten[0].objekte.push(bild({ id: 'b1', quelle: kennungVon(PNG) }));
  dok.seiten.push(neueSeite());
  dok.seiten[1].objekte.push(bild({ id: 'b2', quelle: kennungVon(JPG), zuschnitt: [0.1, 0.2, 0.9, 0.8], drehung: 0.5, gesperrt: true }));
  dok.papierkorb.push({ index: 2, zeit: 1, seite: { ...neueSeite(), objekte: [bild({ id: 'b3', quelle: 'bgeloescht' })] } });
  const tabelle = { [kennungVon(PNG)]: PNG, [kennungVon(JPG)]: JPG, bgeloescht: PNG, bunbenutzt: JPG };
  check(bildKennungen(dok).length === 3, 'Kennungen aus Seiten und Papierkorb');
  const mitGruppe = { seiten: [{ objekte: [{ typ: 'gruppe', objekte: [bild({ id: 'g1', quelle: 'bingruppe' })] }] }] };
  check(bildKennungen(mitGruppe).join() === 'bingruppe', 'Kennungen auch aus Gruppen');
  setzeBildQuelle((q) => tabelle[q] || null);
  try {
    const text = alsDatei(dok);
    const roh = JSON.parse(text);
    check(roh.bilder && Object.keys(roh.bilder).length === 3 && !('bunbenutzt' in roh.bilder), 'nur benutzte Bilder in der Datei');
    check(roh.seiten[0].objekte[0].quelle === kennungVon(PNG) && !('daten' in roh.seiten[0].objekte[0]), 'Objekt nennt nur die Kennung');
    const neu = ausDatei(text);
    check(neu.bilder[kennungVon(PNG)] === PNG && neu.bilder[kennungVon(JPG)] === JPG, 'Bilder zurück');
    const ohne = { ...neu };
    delete ohne.bilder;
    check(JSON.stringify(ohne) === JSON.stringify(dok), 'identischer Inhalt');
    check(alsDatei(ausDatei(text)) === text, 'zweimal gleich');
    // ohne Quelle: Daten aus dok.bilder (z. B. frisch geöffnete Datei)
    setzeBildQuelle(null);
    check(alsDatei(neu) === text, 'Daten aus dok.bilder');
    // ausdrücklich übergebene Tabelle
    check(JSON.parse(alsDatei(dok, tabelle)).bilder[kennungVon(JPG)] === JPG, 'übergebene Tabelle');
  } finally {
    setzeBildQuelle(datenFuer);
  }
  // kaputte Tabelle, unbenutzte und fremde Daten fallen weg; ältere Datei ohne Bilder bleibt ohne Feld
  const kaputt = ausDatei({ app: 'geotafel', format: 1, seiten: [{ id: 's', objekte: [bild({ quelle: 'bq' })] }], bilder: { bq: 'data:text/html,<b>', bx: PNG } });
  check(!('bilder' in kaputt), 'ungültige Bilddaten verworfen');
  const alt = ausDatei({ app: 'geotafel', format: 1, seiten: [{ id: 's', objekte: [] }], bilder: 'Unsinn' });
  check(!('bilder' in alt), 'Unsinn verworfen');
  const ohneBild = neuesDokument('x');
  check(!('bilder' in JSON.parse(alsDatei(ohneBild))), 'ohne Bilder kein Feld');
  const fehlt = neuesDokument('y');
  fehlt.seiten[0].objekte.push(bild({ quelle: 'bnirgends' }));
  const f = ausDatei(alsDatei(fehlt));
  check(f.seiten[0].objekte.length === 1 && !('bilder' in f), 'Bild ohne Daten bleibt als Objekt (Platzhalter)');
});
