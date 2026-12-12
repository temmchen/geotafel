// nativ.test.mjs – Brücke zur App (js/speicher/nativ.js): Stempel, Entscheidung, Änderungserkennung, Hülle und der
// Abgleich zweier Geräte mit echtem Dateiformat. Läuft mit JavaScriptCore (jsc -m) und im Browser; auch allein:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/nativ.test.mjs
// (Zeile für tests/run.mjs: './nativ.test.mjs',   // Brücke zur App: Abgleich der Tafeln)
import { section, check, results, report } from './harness.mjs';
import {
  ABGLEICH, TAGE30, stempelVon, unterschrift, istLeereTafel, entscheide, erkenneAenderungen, baueHuelle, pruefeHuelle, Abgleich,
} from '../js/speicher/nativ.js';
import * as format from '../js/modell/format.js';
import * as echteDb from '../js/speicher/indexeddb.js';
import { neuesDokument, neueSeite } from '../js/modell/dokument.js';
import { klon } from '../js/modell/objekte.js';

const allein = results.sections.length === 0;     // direkt gestartet (nicht über tests/run.mjs): selbst berichten

// MARK: Ersatz für Speicher, Bilder und Anzeige

/// Tafelspeicher eines Geräts (gleiche Schnittstelle und gleiches Ergänzen wie js/speicher/indexeddb.js)
class Db {
  constructor(uhr) { this.m = new Map(); this.uhr = uhr; }
  async liste() { return Array.from(this.m.values()).map(({ dok, ...r }) => ({ ...r })).sort((a, b) => (b.geaendert || 0) - (a.geaendert || 0)); }
  async lade(id) { return this.m.has(id) ? klon(this.m.get(id)) : null; }
  async sichere(eintrag) {
    const alt = this.m.get(eintrag.id);
    const e = { ...(alt || {}), ...eintrag };
    for (const k of Object.keys(eintrag)) if (eintrag[k] === undefined && alt && k in alt) e[k] = alt[k];
    if (!e.erstellt) e.erstellt = this.uhr();
    if (!e.geaendert) e.geaendert = this.uhr();
    if (e.geloescht === undefined) e.geloescht = null;
    if (typeof e.titel !== 'string') e.titel = e.dok.titel || '';
    if (!e.seitenzahl) e.seitenzahl = e.dok.seiten.length;
    this.m.set(e.id, klon(e));
    return true;
  }
  async loesche(id) { const e = this.m.get(id); if (e) e.geloescht = this.uhr(); }
  async stelleWiederHer(id) { const e = this.m.get(id); if (e) e.geloescht = null; }
  async loescheEndgueltig(id) { this.m.delete(id); }
}

/// ein Gerät: Uhr, Speicher, Kontext, Abgleich, gesendete Nachrichten
function geraet(name, uhr) {
  const db = new Db(() => uhr.t);
  const gesendet = [];
  const k = {
    zustand: { tafelId: null, dok: neuesDokument(), seitenId: null },
    gesetzt: [],
    seiteGeoeffnet: [],
    setzeDokument(dok, id) { this.zustand.dok = dok; this.zustand.tafelId = id; this.zustand.seitenId = dok.seiten[0].id; this.gesetzt.push(id); },
    geheZuSeite(i) { this.seiteGeoeffnet.push(i); this.zustand.seitenId = this.zustand.dok.seiten[i].id; },
  };
  const bilder = { geladen: [], uebernommen: [], async ladeAlle(l) { this.geladen.push(...l); }, async uebernimm(b) { this.uebernommen.push(Object.keys(b)); } };
  const hinweise = [];
  let gespeichert = {};
  const a = new Abgleich({
    k, db, format, bilder, senden: (o) => gesendet.push(o), jetzt: () => uhr.t, hinweis: (t) => hinweise.push(t), von: name,
    speicher: { lade: () => klon(gespeichert), sichere: (o) => { gespeichert = klon(o); } },
  });
  return { name, db, k, a, bilder, gesendet, hinweise, speicherstand: () => gespeichert };
}

/// legt eine Tafel an (wie autospeichern.legeAn)
async function tafel(g, id, titel, objekte, zeit) {
  const dok = neuesDokument(titel);
  dok.seiten[0].objekte.push(...objekte);
  await g.db.sichere({ id, titel, erstellt: zeit, geaendert: zeit, geloescht: null, seitenzahl: 1, dok });
  return dok;
}

const strecke = (id) => ({ id, typ: 'strecke', von: [0, 0], bis: [10, 0], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } });
const schreibe = (g) => g.gesendet.filter((m) => m.art === 'schreibe');
const letzte = (g) => schreibe(g)[schreibe(g).length - 1];
const quittungen = (g) => g.gesendet.filter((m) => m.art === 'quittung');

// MARK: reine Funktionen

section('Nativ: Stempel und Unterschrift');
check(stempelVon({ geaendert: 100, geloescht: null }) === 100, 'Stempel = geändert');
check(stempelVon({ geaendert: 100, geloescht: 250 }) === 250, 'Stempel = gelöscht, wenn jünger');
check(stempelVon({}) === 0 && stempelVon(null) === 0, 'Stempel ohne Angaben');
check(unterschrift({ geaendert: 1, geloescht: null, titel: 'A', seitenzahl: 2 }) !== unterschrift({ geaendert: 1, geloescht: 5, titel: 'A', seitenzahl: 2 }), 'Unterschrift sieht Papierkorb');
check(unterschrift({ geaendert: 1, titel: 'A' }) !== unterschrift({ geaendert: 1, titel: 'B' }), 'Unterschrift sieht Titel');
check(istLeereTafel(neuesDokument('')), 'neue Tafel ist leer');
check(!istLeereTafel(neuesDokument('Titel')), 'Titel = nicht leer');
{
  const d = neuesDokument('');
  d.seiten[0].objekte.push(strecke('a'));
  check(!istLeereTafel(d), 'Objekt = nicht leer');
  const e = neuesDokument('');
  e.seiten.push(neueSeite());
  check(!istLeereTafel(e), 'zwei Seiten = nicht leer');
  const p = neuesDokument('');
  p.papierkorb.push({ seite: neueSeite(), index: 0, zeit: 1 });
  check(!istLeereTafel(p), 'Seite im Papierkorb = nicht leer');
}

section('Nativ: entscheide');
const J = 1_000_000_000_000;
check(entscheide(null, { stempel: J }, J) === 'neu', 'unbekannte Tafel → neu');
check(entscheide({ stempel: 100 }, { stempel: 200 }, J) === 'uebernehmen', 'jünger → übernehmen');
check(entscheide({ stempel: 300 }, { stempel: 200 }, J) === 'behalten', 'älter → behalten');
check(entscheide({ stempel: 200 }, { stempel: 200 }, J) === 'gleich', 'gleich → gleich');
check(entscheide(null, { stempel: J, geloescht: J - TAGE30 - 1 }, J) === 'ignorieren', 'seit über 30 Tagen gelöscht, hier unbekannt → ignorieren');
check(entscheide(null, { stempel: J, geloescht: J - 1000 }, J) === 'neu', 'frisch gelöscht, hier unbekannt → neu (im Papierkorb)');
check(entscheide({ stempel: 100 }, { stempel: 200, entfernt: true }, J) === 'entfernen', 'Löschmarke jünger → entfernen');
check(entscheide({ stempel: 300 }, { stempel: 200, entfernt: true }, J) === 'behalten', 'Löschmarke älter → behalten');
check(entscheide(null, { stempel: 200, entfernt: true }, J) === 'ignorieren', 'Löschmarke ohne Tafel → ignorieren');
check(entscheide({ entfernt: true, stempel: 100 }, { stempel: 200, entfernt: true }, J) === 'ignorieren', 'Löschmarke bei Löschmarke → ignorieren');
check(entscheide({ entfernt: true, stempel: 100 }, { stempel: 200 }, J) === 'neu', 'nach dem Entfernen später bearbeitet → neu');
check(entscheide({ entfernt: true, stempel: 300 }, { stempel: 200 }, J) === 'behalten', 'nach dem Entfernen älter → behalten');

section('Nativ: erkenneAenderungen');
{
  const liste = [{ id: 'aaaa1', geaendert: 100, geloescht: null, titel: 'A', seitenzahl: 1 }];
  let r = erkenneAenderungen(liste, {}, 500);
  check(r.aenderungen.length === 1 && r.aenderungen[0].stempel === 100, 'erster Lauf meldet alles (Stempel = geändert)');
  const bekannt = { aaaa1: { sig: r.aenderungen[0].sig, stempel: 100 } };
  r = erkenneAenderungen(liste, bekannt, 500);
  check(r.aenderungen.length === 0 && r.entfernt.length === 0, 'unverändert → nichts');
  liste[0].geaendert = 200;
  r = erkenneAenderungen(liste, bekannt, 500);
  check(r.aenderungen.length === 1 && r.aenderungen[0].stempel === 200, 'geändert → Stempel = neues geändert');
  // Papierkorb und Wiederherstellen
  const k2 = { aaaa1: { sig: unterschrift({ ...liste[0], geloescht: 300 }), stempel: 300 } };
  r = erkenneAenderungen(liste, k2, 900);
  check(r.aenderungen.length === 1 && r.aenderungen[0].stempel === 900, 'Wiederherstellen (gelöscht → null) bekommt die Zeit von jetzt');
  // verschwunden
  r = erkenneAenderungen([], { aaaa1: { sig: 'x', stempel: 300 } }, 900);
  check(r.entfernt.length === 1 && r.entfernt[0].id === 'aaaa1' && r.entfernt[0].stempel === 900, 'verschwundene Tafel → Löschmarke');
  r = erkenneAenderungen([], { aaaa1: { entfernt: true, stempel: 900 } }, 950);
  check(r.entfernt.length === 0, 'Löschmarke wird nur einmal gemeldet');
  // Uhr läuft zurück
  r = erkenneAenderungen([{ id: 'bbbb1', geaendert: 50, geloescht: null, titel: '', seitenzahl: 1 }], { bbbb1: { sig: 'alt', stempel: 400 } }, 60);
  check(r.aenderungen[0].stempel > 400, 'Stempel wird nie kleiner als der letzte gemeldete');
}

section('Nativ: Hülle');
{
  const tafelText = format.alsDatei(neuesDokument('T'));
  const text = baueHuelle({ id: 'abcd1', stempel: 42, titel: 'T', erstellt: 1, geaendert: 2, seitenzahl: 1, von: 'iPhone' }, tafelText);
  const h = pruefeHuelle(JSON.parse(text));
  check(!!h && h.id === 'abcd1' && h.stempel === 42 && h.titel === 'T' && h.von === 'iPhone', 'Hülle lesbar');
  check(h.tafel && h.tafel.app === 'geotafel' && h.tafel.titel === 'T', 'Tafel steckt unverändert in der Hülle');
  check(h.geloescht === null && h.entfernt === false, 'Standardwerte');
  const m = pruefeHuelle(JSON.parse(baueHuelle({ id: 'abcd1', stempel: 43, entfernt: true })));
  check(!!m && m.entfernt && m.tafel === null, 'Löschmarke ohne Tafel');
  check(pruefeHuelle(null) === null && pruefeHuelle([]) === null && pruefeHuelle('x') === null, 'kein Objekt → null');
  check(pruefeHuelle({ abgleich: 99, id: 'abcd1', stempel: 1, tafel: {} }) === null, 'neuere Fassung → null');
  check(pruefeHuelle({ abgleich: ABGLEICH, id: '../x', stempel: 1, tafel: {} }) === null, 'Kennung mit Pfadzeichen → null');
  check(pruefeHuelle({ abgleich: ABGLEICH, id: 'abcd1', stempel: 0, tafel: {} }) === null, 'ohne Stempel → null');
  check(pruefeHuelle({ abgleich: ABGLEICH, id: 'abcd1', stempel: 5 }) === null, 'ohne Tafel → null');
}

// MARK: Abgleich zweier Geräte

const uhr = { t: 1_000_000 };
const A = geraet('iPhone', uhr);
const B = geraet('Mac', uhr);

section('Nativ: neue Tafel wandert von A nach B');
{
  await tafel(A, 'tafel00001', 'Zeiger', [strecke('s1')], 1_000_100);
  await tafel(A, 'leer000001', '', [], 1_000_101);                       // unberührte Tafel
  uhr.t = 1_000_200;
  const n = await A.a.pruefeLokal();
  check(n === 1 && schreibe(A).length === 1, 'nur die beschriebene Tafel wird gemeldet (leere nicht)');
  const m = letzte(A);
  check(m.id === 'tafel00001' && m.stempel === 1_000_100, 'Nachricht nennt Tafel und Stempel');
  check(await A.a.pruefeLokal() === 0, 'zweiter Lauf meldet nichts mehr');
  const erg = await B.a.uebernehme(m.text, 'tafel00001.A.json');
  check(erg === 'uebernommen', 'B übernimmt die neue Tafel');
  const e = await B.db.lade('tafel00001');
  check(!!e && e.titel === 'Zeiger' && e.geaendert === 1_000_100 && e.geloescht === null, 'Kopf der Tafel stimmt');
  check(e.dok.seiten[0].objekte.length === 1 && e.dok.seiten[0].objekte[0].id === 's1', 'Inhalt der Tafel stimmt');
  check(quittungen(B).length === 1 && quittungen(B)[0].ergebnis === 'uebernommen' && quittungen(B)[0].datei === 'tafel00001.A.json', 'Quittung an die App');
  check(await B.a.pruefeLokal() === 0 && schreibe(B).length === 0, 'B schickt die übernommene Tafel nicht zurück (kein Echo)');
  check(await B.a.uebernehme(m.text, 'noch einmal') === 'gleich', 'dieselbe Fassung noch einmal → gleich');
  check((await B.a.liste()).length === 1 && (await B.a.liste())[0].stempel === 1_000_100, 'liste() nennt Tafel und Stempel');
}

section('Nativ: jüngste Angabe gewinnt');
{
  // B ändert später, A noch später (aber A kennt B nicht)
  uhr.t = 1_000_300;
  const eb = await B.db.lade('tafel00001');
  eb.dok.seiten[0].objekte.push(strecke('s2'));
  await B.db.sichere({ ...eb, geaendert: 1_000_300 });
  await B.a.pruefeLokal();
  const mB = letzte(B);
  check(mB.stempel === 1_000_300, 'B meldet seine Änderung');
  const ea = await A.db.lade('tafel00001');
  ea.dok.seiten[0].objekte.push(strecke('s3'));
  await A.db.sichere({ ...ea, geaendert: 1_000_250 });                    // älter als B
  uhr.t = 1_000_400;
  const erg = await A.a.uebernehme(mB.text, 'b.json');
  check(erg === 'uebernommen', 'A übernimmt die jüngere Fassung von B');
  const e = await A.db.lade('tafel00001');
  check(e.dok.seiten[0].objekte.map((o) => o.id).join() === 's1,s2', 'jüngere Fassung gewinnt ganz (A-Änderung 1 Min. vorher geht verloren)');
  // umgekehrt: A mit jüngerer Fassung gegen älteren Eingang
  const ea2 = await A.db.lade('tafel00001');
  ea2.dok.seiten[0].objekte.push(strecke('s4'));
  await A.db.sichere({ ...ea2, geaendert: 1_000_500 });
  uhr.t = 1_000_600;
  check(await A.a.uebernehme(mB.text, 'b.json') === 'behalten', 'ältere Fassung von B wird nicht übernommen');
  check((await A.db.lade('tafel00001')).dok.seiten[0].objekte.length === 3, 'A behält seine Fassung');
  check(quittungen(A).filter((q) => q.ergebnis === 'behalten').length === 1, 'Quittung „behalten“');
  await A.a.pruefeLokal();
  check(letzte(A).stempel === 1_000_500, 'A meldet seine jüngere Fassung');
}

section('Nativ: Papierkorb, Wiederherstellen, endgültig löschen');
{
  uhr.t = 1_001_000;
  await B.db.loesche('tafel00001');
  await B.a.pruefeLokal();
  const m = letzte(B);
  check(m.stempel === 1_001_000 && JSON.parse(m.text).geloescht === 1_001_000, 'B meldet den Papierkorb mit Löschzeit');
  uhr.t = 1_001_100;
  await A.a.uebernehme(m.text, 'b.json');
  const e = await A.db.lade('tafel00001');
  check(e.geloescht === 1_001_000, 'A legt die Tafel ebenfalls in den Papierkorb');
  // Wiederherstellen an A (ändert „geändert“ nicht)
  uhr.t = 1_002_000;
  await A.db.stelleWiederHer('tafel00001');
  await A.a.pruefeLokal();
  const w = letzte(A);
  check(w.stempel === 1_002_000 && JSON.parse(w.text).geloescht === null, 'Wiederherstellen bekommt einen jüngeren Stempel');
  uhr.t = 1_002_100;
  await B.a.uebernehme(w.text, 'a.json');
  check((await B.db.lade('tafel00001')).geloescht === null, 'B holt die Tafel aus dem Papierkorb');
  // endgültig löschen an B
  uhr.t = 1_003_000;
  await B.db.loescheEndgueltig('tafel00001');
  await B.a.pruefeLokal();
  const x = letzte(B);
  check(JSON.parse(x.text).entfernt === true && x.stempel === 1_003_000, 'B meldet eine Löschmarke');
  uhr.t = 1_003_100;
  await A.a.uebernehme(x.text, 'b.json');
  check(!(await A.db.lade('tafel00001')), 'A entfernt die Tafel endgültig');
  check(await A.a.pruefeLokal() === 0, 'A meldet danach nichts weiter');
  // eine alte Fassung darf die Tafel nicht wieder beleben
  check(await A.a.uebernehme(w.text, 'a-alt.json') === 'behalten' && !(await A.db.lade('tafel00001')), 'ältere Fassung belebt die entfernte Tafel nicht');
}

section('Nativ: offene Tafel wird nicht gestört');
{
  uhr.t = 1_010_000;
  await tafel(A, 'offen00001', 'Offen', [strecke('o1')], 1_010_000);
  await A.a.pruefeLokal();
  await B.a.uebernehme(letzte(A).text, 'a.json');
  // A öffnet die Tafel, mit zwei Seiten und eigenem Ausschnitt
  const ea = await A.db.lade('offen00001');
  ea.dok.seiten.push(neueSeite());
  ea.dok.seiten[1].ansicht = { x: 5, y: 6, z: 2 };
  await A.db.sichere({ ...ea, geaendert: 1_010_050 });
  await A.a.pruefeLokal();
  uhr.t = 1_010_100;
  const dokA = format.ausDatei(ea.dok);
  A.k.setzeDokument(dokA, 'offen00001');
  A.k.zustand.seitenId = dokA.seiten[1].id;
  A.k.gesetzt.length = 0;
  A.a.letzteOperation = 1_010_090;
  // B bearbeitet danach
  await B.a.uebernehme(letzte(A).text, 'a.json');
  const eb = await B.db.lade('offen00001');
  eb.dok.seiten[0].objekte.push(strecke('o2'));
  uhr.t = 1_010_200;
  await B.db.sichere({ ...eb, geaendert: 1_010_200 });
  await B.a.pruefeLokal();
  const mB = letzte(B);
  const erg = await A.a.uebernehme(mB.text, 'bw.json');
  check(erg === 'wartend' && A.k.gesetzt.length === 0, 'Eingang bei offener Tafel (eben bedient) wartet');
  check(!quittungen(A).some((q) => q.datei === 'bw.json'), 'ohne Quittung, solange sie wartet');
  uhr.t = 1_011_000;
  A.a.zeigerUnten = true;
  A.a.ungesichert = false;
  await A.a.versucheWartende();
  check(A.k.gesetzt.length === 0, 'Stift liegt auf → nichts');
  A.a.zeigerUnten = false;
  A.a.ungesichert = true;
  await A.a.versucheWartende();
  check(A.k.gesetzt.length === 0, 'noch nicht gesichert → nichts');
  A.a.ungesichert = false;
  uhr.t = 1_015_000;
  const n = await A.a.versucheWartende();
  check(n === 1 && A.k.gesetzt.length === 1 && A.k.gesetzt[0] === 'offen00001', 'nach der Ruhezeit wird die offene Tafel ersetzt');
  check(A.k.zustand.dok.seiten[0].objekte.length === 2, 'neuer Inhalt ist zu sehen');
  check(A.k.zustand.seitenId === A.k.zustand.dok.seiten[1].id && A.k.seiteGeoeffnet.join() === '1', 'dieselbe Seite bleibt offen');
  const ans = A.k.zustand.dok.seiten[1].ansicht;
  check(ans && ans.x === 5 && ans.y === 6 && ans.z === 2, 'Ausschnitt der Seite bleibt erhalten');
  check(quittungen(A).some((q) => q.datei === 'bw.json' && q.ergebnis === 'uebernommen'), 'jetzt Quittung „übernommen“');
  check(A.hinweise.length === 1, 'kurzer Hinweis an den Nutzer');
  check(await A.a.pruefeLokal() === 0, 'kein Echo nach dem Ersetzen');

  // Seitenwechsel ist auch ein guter Moment (trotz frischer Operation)
  uhr.t = 1_020_000;
  const eb2 = await B.db.lade('offen00001');
  eb2.dok.seiten[0].objekte.push(strecke('o3'));
  uhr.t = 1_020_100;
  await B.db.sichere({ ...eb2, geaendert: 1_020_100 });
  await B.a.pruefeLokal();
  A.a.letzteOperation = 1_020_100;
  uhr.t = 1_020_200;
  check(await A.a.uebernehme(letzte(B).text, 'b2.json') === 'wartend', 'wieder wartend');
  A.a.seitenwechsel = true;
  A.k.gesetzt.length = 0;
  await A.a.versucheWartende();
  A.a.seitenwechsel = false;
  check(A.k.gesetzt.length === 1 && A.k.zustand.dok.seiten[0].objekte.length === 3, 'beim Seitenwechsel wird angewendet');

  // eigene jüngere Änderung während des Wartens: die wartende Fassung verfällt
  uhr.t = 1_030_000;
  const eb3 = await B.db.lade('offen00001');
  eb3.dok.seiten[0].objekte.push(strecke('o4'));
  uhr.t = 1_030_100;
  await B.db.sichere({ ...eb3, geaendert: 1_030_100 });
  await B.a.pruefeLokal();
  A.a.letzteOperation = 1_030_150;
  uhr.t = 1_030_200;
  check(await A.a.uebernehme(letzte(B).text, 'b3.json') === 'wartend', 'noch eine wartende Fassung');
  const ea3 = await A.db.lade('offen00001');
  ea3.dok.seiten[0].objekte.push(strecke('a9'));
  await A.db.sichere({ ...ea3, geaendert: 1_030_300 });                   // lokal jünger
  uhr.t = 1_040_000;
  A.k.gesetzt.length = 0;
  await A.a.versucheWartende();
  check(A.k.gesetzt.length === 0 && Object.keys(A.a.wartend).length === 0, 'lokal jüngere Fassung gewinnt, Wartendes verfällt');
  check((await A.db.lade('offen00001')).dok.seiten[0].objekte.some((o) => o.id === 'a9'), 'eigene Änderung bleibt');

  // eine Löschmarke trifft die offene Tafel: nie unter den Händen löschen
  const m = baueHuelle({ id: 'offen00001', stempel: 9_000_000, entfernt: true });
  check(await A.a.uebernehme(m, 'x.json') === 'behalten' && !!(await A.db.lade('offen00001')), 'offene Tafel wird nicht entfernt');
}

section('Nativ: Bilder und Fehlerfälle');
{
  uhr.t = 1_050_000;
  const dok = neuesDokument('Mit Bild');
  dok.seiten[0].objekte.push({ id: 'bi1', typ: 'bild', quelle: 'b0123456789abcdef0123456789abcdef', x: 0, y: 0, b: 10, h: 10, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } });
  await A.db.sichere({ id: 'bild000001', titel: 'Mit Bild', erstellt: 1_050_000, geaendert: 1_050_000, geloescht: null, seitenzahl: 1, dok });
  await A.a.pruefeLokal();
  check(A.bilder.geladen.indexOf('b0123456789abcdef0123456789abcdef') >= 0, 'Bilder werden vor dem Melden geladen');
  const roh = JSON.parse(letzte(A).text);
  roh.tafel.bilder = { b0123456789abcdef0123456789abcdef: 'data:image/png;base64,AAAA' };   // wie alsDatei mit Bildquelle
  uhr.t = 1_050_100;
  check(await B.a.uebernehme(JSON.stringify(roh), 'bild.json') === 'uebernommen', 'Tafel mit Bild wird übernommen');
  check(B.bilder.uebernommen.length === 1 && B.bilder.uebernommen[0][0] === 'b0123456789abcdef0123456789abcdef', 'Bilddaten gehen in den Bildspeicher');
  check(!('bilder' in (await B.db.lade('bild000001')).dok), 'Bilddaten stehen nicht doppelt in der Tafel');

  const vor = quittungen(B).length;
  check(await B.a.uebernehme('{kaputt', 'k.json') === 'fehler', 'unlesbarer Text → fehler');
  check(await B.a.uebernehme(JSON.stringify({ abgleich: 1, id: 'abcd9', stempel: 5, tafel: { app: 'fremd' } }), 'f.json') === 'fehler', 'fremde Tafel → fehler');
  check(quittungen(B).length === vor + 2 && quittungen(B).every((q) => q.ergebnis), 'jede Eingabe wird quittiert');
  check(!(await B.db.lade('abcd9')), 'fremde Tafel wird nicht abgelegt');
  const alt = JSON.stringify({ abgleich: 1, id: 'alte00001', stempel: 1, geloescht: 1, erstellt: 1, geaendert: 1, tafel: JSON.parse(format.alsDatei(neuesDokument('Alt'))) });
  uhr.t = 1_050_000 + TAGE30 * 2;
  check(await B.a.uebernehme(alt, 'alt.json') === 'behalten' && !(await B.db.lade('alte00001')), 'seit über 30 Tagen gelöschte, unbekannte Tafel wird nicht angelegt');
}

section('Nativ: ohne iCloud-Bereich und gescheitertes Schreiben');
{
  const ohne = geraet('Ohne', uhr);
  ohne.a.aktiv = false;
  await tafel(ohne, 'ohne000001', 'Ohne', [strecke('x1')], uhr.t);
  check(await ohne.a.pruefeLokal() === 0 && schreibe(ohne).length === 0, 'ohne Bereich wird nichts gemeldet');
  check(Object.keys(ohne.speicherstand()).length === 0, 'und nichts als „gemeldet“ gemerkt');
  await ohne.a.setzeBereich(true);
  check(schreibe(ohne).length === 1, 'sobald der Bereich da ist, geht alles hinaus');
  ohne.a.vergiss('ohne000001');
  check(await ohne.a.pruefeLokal() === 1 && schreibe(ohne).length === 2, 'vergiss(): wird noch einmal gemeldet');
}

section('Nativ: gemeldeter Stand überlebt einen Neustart');
{
  const stand = A.speicherstand();
  check(stand.tafel00001 && stand.tafel00001.entfernt === true, 'entfernte Tafel steht als Löschmarke im gemeldeten Stand');
  const neu = new Abgleich({
    k: A.k, db: A.db, format, bilder: A.bilder, senden: () => {}, jetzt: () => uhr.t, speicher: { lade: () => klon(stand), sichere: () => {} },
  });
  check(Object.keys(neu.bekannt).length === Object.keys(stand).length && Object.keys(stand).length >= 2, 'bekannt wird aus dem Speicher gelesen');
  check(await neu.pruefeLokal() === 0, 'nach dem Neustart nichts Neues zu melden');
}

section('Nativ: Schnittstelle zum echten Tafelspeicher');
{
  for (const f of ['liste', 'lade', 'sichere', 'loesche', 'stelleWiederHer', 'loescheEndgueltig']) {
    check(typeof echteDb[f] === 'function', 'indexeddb.js bietet ' + f);
  }
  const echt = { k: { zustand: { tafelId: null, dok: neuesDokument(), seitenId: null }, setzeDokument() {}, geheZuSeite() {} } };
  const gesendet = [];
  const a = new Abgleich({ ...echt, db: echteDb, format, bilder: { ladeAlle: async () => {}, uebernimm: async () => {} }, senden: (o) => gesendet.push(o), speicher: { lade: () => ({}), sichere: () => {} } });
  const dok = neuesDokument('Echt');
  dok.seiten[0].objekte.push(strecke('e1'));
  await echteDb.sichere({ id: 'echt000001', titel: 'Echt', geaendert: 77, seitenzahl: 1, dok });
  check(await a.pruefeLokal() === 1 && gesendet[0].id === 'echt000001' && gesendet[0].stempel >= 1, 'läuft auch mit indexeddb.js (Arbeitsspeicher)');
  const h = pruefeHuelle(JSON.parse(gesendet[0].text));
  check(!!h && h.tafel.seiten[0].objekte[0].id === 'e1', 'Hülle trägt den Inhalt');
}

if (allein) report();
