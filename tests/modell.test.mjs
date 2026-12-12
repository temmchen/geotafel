// modell.test.mjs – Operationen hin und zurück, Fehlerfälle, Verlauf (Tiefe, Seitenstapel, '*', Kette), Objekte.
import { run, check } from './harness.mjs';
import { neuesDokument, neueSeite } from '../js/modell/dokument.js';
import { anwenden, betroffen, verlaufSeite } from '../js/modell/operationen.js';
import { Verlauf } from '../js/modell/verlauf.js';
import { grenzen, treffer, verschoben, neueId, gesamtGrenzen } from '../js/modell/objekte.js';
import '../js/modell/typen-basis.js';

/// JSON mit sortierten Schlüsseln (Inhalt zählt, nicht die Reihenfolge der Felder)
function json(v) {
  return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
    ? Object.keys(x).sort().reduce((o, s) => { o[s] = x[s]; return o; }, {}) : x);
}

/// Testdokument mit zwei Seiten und drei Objekten
function beispiel() {
  const dok = neuesDokument('Probe');
  dok.seiten.push(neueSeite({ name: 'Zwei' }));
  const s = dok.seiten[0];
  s.objekte.push(
    { id: 'a', typ: 'strich', punkte: [0, 0, 10, 0, 10, 10], druck: [0.5, 0.6, 0.7], stil: { farbe: 'tinte', staerke: 1, art: 'voll' } },
    { id: 'b', typ: 'strecke', von: [0, 0], bis: [30, 40], stil: { farbe: 'rot', staerke: 0.5, art: 'strich' } },
    { id: 'c', typ: 'text', x: 5, y: 5, text: 'Hallo', groesse: 4, stil: { farbe: 'blau', staerke: 0 } },
  );
  return dok;
}

/// wendet op an, dann die Umkehrung: das Dokument muss wieder genau gleich sein
/// ohnePapierkorb: die Umkehr von seite_neu legt die Seite in den Papierkorb (gewollt) – dann zählen nur die Seiten
function hinUndZurueck(name, opFn, ohnePapierkorb = false) {
  const dok = beispiel();
  const bild = (d) => json(ohnePapierkorb ? { ...d, papierkorb: null } : d);
  const vorher = bild(dok);
  const op = opFn(dok);
  const umkehr = anwenden(dok, op);
  check(bild(dok) !== vorher, name + ': ändert etwas');
  anwenden(dok, umkehr);
  check(bild(dok) === vorher, name + ': zurück identisch');
}

run('Operationen: hin und zurück', () => {
  const s0 = (d) => d.seiten[0].id;
  hinUndZurueck('hinzufuegen', (d) => ({ art: 'hinzufuegen', seite: s0(d), objekt: { id: 'n', typ: 'strecke', von: [1, 1], bis: [2, 2] } }));
  hinUndZurueck('hinzufuegen mit index', (d) => ({ art: 'hinzufuegen', seite: s0(d), objekt: { id: 'n', typ: 'strecke', von: [1, 1], bis: [2, 2] }, index: 1 }));
  hinUndZurueck('entfernen (Mitte)', (d) => ({ art: 'entfernen', seite: s0(d), id: 'b' }));
  hinUndZurueck('aendern', (d) => ({ art: 'aendern', seite: s0(d), id: 'a', felder: { punkte: [1, 2, 3, 4], neu: 7 } }));
  hinUndZurueck('aendern: Feld entfernen', (d) => ({ art: 'aendern', seite: s0(d), id: 'a', felder: { druck: null } }));
  hinUndZurueck('ordnen', (d) => ({ art: 'ordnen', seite: s0(d), id: 'a', index: 2 }));
  hinUndZurueck('seite_neu', () => ({ art: 'seite_neu', seiteObj: neueSeite({ name: 'Neu' }), index: 1 }), true);
  hinUndZurueck('seite_entfernen', (d) => ({ art: 'seite_entfernen', id: d.seiten[1].id }));
  hinUndZurueck('seite_aendern', (d) => ({ art: 'seite_aendern', id: s0(d), felder: { tafel: 'kreide', name: 'Eins' } }));
  hinUndZurueck('seite_verschieben', (d) => ({ art: 'seite_verschieben', id: s0(d), index: 1 }));
  hinUndZurueck('dok_aendern', () => ({ art: 'dok_aendern', felder: { titel: 'Anders', massstaebe: { m1: 2 } } }));
  hinUndZurueck('gruppe', (d) => ({ art: 'gruppe', ops: [
    { art: 'entfernen', seite: s0(d), id: 'a' },
    { art: 'hinzufuegen', seite: s0(d), objekt: { id: 'a1', typ: 'strich', punkte: [0, 0, 5, 0] }, index: 0 },
    { art: 'aendern', seite: s0(d), id: 'c', felder: { text: 'Neu' } },
    { art: 'seite_aendern', id: d.seiten[1].id, felder: { papier: 'leer' } },
  ] }));
});

run('Operationen: Fehlerfälle', () => {
  const wirft = (name, fn) => { let f = false; try { fn(); } catch (e) { f = true; } check(f, name); };
  const dok = beispiel();
  const s = dok.seiten[0].id;
  wirft('Seite fehlt', () => anwenden(dok, { art: 'entfernen', seite: 'gibtsnicht', id: 'a' }));
  wirft('Objekt fehlt (entfernen)', () => anwenden(dok, { art: 'entfernen', seite: s, id: 'x' }));
  wirft('Objekt fehlt (aendern)', () => anwenden(dok, { art: 'aendern', seite: s, id: 'x', felder: {} }));
  wirft('Objekt fehlt (ordnen)', () => anwenden(dok, { art: 'ordnen', seite: s, id: 'x', index: 0 }));
  wirft('Objekt doppelt', () => anwenden(dok, { art: 'hinzufuegen', seite: s, objekt: { id: 'a', typ: 'strich', punkte: [] } }));
  wirft('Seite fehlt (seite_entfernen)', () => anwenden(dok, { art: 'seite_entfernen', id: 'x' }));
  wirft('Seite fehlt (seite_verschieben)', () => anwenden(dok, { art: 'seite_verschieben', id: 'x', index: 0 }));
  wirft('unbekannte Operation', () => anwenden(dok, { art: 'zaubern' }));
  const eins = neuesDokument();
  wirft('letzte Seite bleibt', () => anwenden(eins, { art: 'seite_entfernen', id: eins.seiten[0].id }));
  check(eins.seiten.length === 1, 'letzte Seite noch da');
  // eine fehlerhafte Gruppe darf das Dokument nicht halb geändert zurücklassen
  const vorher = json(dok);
  wirft('Gruppe mit Fehler', () => anwenden(dok, { art: 'gruppe', ops: [
    { art: 'entfernen', seite: s, id: 'a' },
    { art: 'entfernen', seite: s, id: 'x' },
  ] }));
  check(json(dok) === vorher, 'Gruppe mit Fehler lässt das Dokument unverändert');
});

run('Operationen: betroffen, verlaufSeite', () => {
  const b = betroffen({ art: 'gruppe', ops: [
    { art: 'entfernen', seite: 'S1', id: 'a' },
    { art: 'aendern', seite: 'S2', id: 'b', felder: {} },
  ] });
  check(b.seiten.has('S1') && b.seiten.has('S2') && b.seiten.size === 2 && !b.struktur && !b.dok, 'zwei Seiten');
  check(betroffen({ art: 'seite_neu', seiteObj: {} }).struktur, 'seite_neu = Struktur');
  check(betroffen({ art: 'dok_aendern', felder: {} }).dok, 'dok_aendern = Dokument');
  check(verlaufSeite({ art: 'hinzufuegen', seite: 'S1' }) === 'S1', 'Objekt → Seite');
  check(verlaufSeite({ art: 'seite_aendern', id: 'S3' }) === 'S3', 'seite_aendern → diese Seite');
  check(verlaufSeite({ art: 'seite_neu', seiteObj: {} }) === '*', 'seite_neu → *');
  check(verlaufSeite({ art: 'seite_entfernen', id: 'S1' }) === '*', 'seite_entfernen → *');
  check(verlaufSeite({ art: 'seite_verschieben', id: 'S1', index: 0 }) === '*', 'seite_verschieben → *');
  check(verlaufSeite({ art: 'dok_aendern', felder: {} }) === '*', 'dok_aendern → *');
  check(verlaufSeite({ art: 'gruppe', ops: [{ art: 'entfernen', seite: 'S1' }, { art: 'aendern', seite: 'S1' }] }) === 'S1', 'Gruppe einer Seite');
  check(verlaufSeite({ art: 'gruppe', ops: [{ art: 'entfernen', seite: 'S1' }, { art: 'aendern', seite: 'S2' }] }) === '*', 'Gruppe zweier Seiten');
  check(verlaufSeite({ art: 'gruppe', ops: [] }) === '*', 'leere Gruppe');
});

const strich = (id) => ({ id, typ: 'strich', punkte: [0, 0, 1, 1] });

run('Verlauf: 250 Schritte, mindestens 200 zurück', () => {
  const dok = neuesDokument();
  const s = dok.seiten[0].id;
  const v = new Verlauf(dok);
  for (let i = 0; i < 250; i++) v.ausfuehren({ art: 'hinzufuegen', seite: s, objekt: strich('o' + i) });
  let n = 0;
  while (v.rueckgaengig(s)) n++;
  check(n >= 200, 'mindestens 200 rückgängig (' + n + ')');
  check(dok.seiten[0].objekte.length === 250 - n, 'Anzahl passt');
  let m = 0;
  while (v.wiederholen(s)) m++;
  check(m === n && dok.seiten[0].objekte.length === 250, 'alles wiederholt');
});

run('Verlauf: Stapel je Seite getrennt', () => {
  const dok = neuesDokument();
  dok.seiten.push(neueSeite());
  const [a, b] = dok.seiten.map((x) => x.id);
  const v = new Verlauf(dok);
  v.ausfuehren({ art: 'hinzufuegen', seite: a, objekt: strich('a1') });
  v.ausfuehren({ art: 'hinzufuegen', seite: b, objekt: strich('b1') });
  v.ausfuehren({ art: 'hinzufuegen', seite: a, objekt: strich('a2') });
  check(v.rueckgaengig(b) && dok.seiten[1].objekte.length === 0, 'B zurück, ohne A');
  check(dok.seiten[0].objekte.length === 2, 'A unberührt');
  check(!v.kannRueck(b) && v.kannVor(b), 'B leer, wiederholbar');
  v.rueckgaengig(a);
  check(dok.seiten[0].objekte.map((o) => o.id).join() === 'a1', 'A: jüngster zuerst');
  check(v.kannRueck(a), 'A hat noch einen Schritt');
});

run('Verlauf: *-Stapel in zeitlicher Reihenfolge', () => {
  const dok = neuesDokument();
  const a = dok.seiten[0].id;
  const v = new Verlauf(dok);
  v.ausfuehren({ art: 'hinzufuegen', seite: a, objekt: strich('x1') });              // 1 (Seite A)
  v.ausfuehren({ art: 'seite_neu', seiteObj: neueSeite({ name: 'N' }) });           // 2 (*)
  v.ausfuehren({ art: 'hinzufuegen', seite: a, objekt: strich('x2') });              // 3 (Seite A)
  v.rueckgaengig(a);
  check(dok.seiten[0].objekte.length === 1 && dok.seiten.length === 2, 'zuerst Schritt 3');
  v.rueckgaengig(a);
  check(dok.seiten.length === 1 && dok.seiten[0].objekte.length === 1, 'dann Schritt 2 (Seite)');
  v.rueckgaengig(a);
  check(dok.seiten[0].objekte.length === 0, 'dann Schritt 1');
  v.wiederholen(a);
  check(dok.seiten[0].objekte.length === 1 && dok.seiten.length === 1, 'Wiederholen: zuerst Schritt 1');
  v.wiederholen(a);
  check(dok.seiten.length === 2 && dok.seiten[0].objekte.length === 1, 'Wiederholen: dann Schritt 2');
  v.wiederholen(a);
  check(dok.seiten[0].objekte.length === 2, 'Wiederholen: dann Schritt 3');
});

run('Verlauf: Stapel gelöschter Seiten werden aufgeräumt, wiederherstellbare bleiben', () => {
  const dok = neuesDokument();
  const v = new Verlauf(dok);
  // 400 Seiten anlegen, beschriften und wieder entfernen: es bleiben nur die Stapel, die die letzten 200 Schritte der Seitenliste wiederherstellen
  for (let i = 0; i < 400; i++) {
    const q = neueSeite();
    v.ausfuehren({ art: 'seite_neu', seiteObj: q });
    v.ausfuehren({ art: 'hinzufuegen', seite: q.id, objekt: strich('s' + i) });
    v.ausfuehren({ art: 'seite_entfernen', id: q.id });
  }
  check(v.stapel.size < 150, 'Stapel gelöschter Seiten aufgeräumt (begrenzt durch die 200 Schritte der Seitenliste, nicht 400 (' + v.stapel.size + ')');
  // die zuletzt entfernte Seite ist über die Seitenliste weiter wiederherstellbar, samt ihrem Strich
  v.rueckgaengig(dok.seiten[0].id);
  check(dok.seiten.length === 2 && dok.seiten[1].objekte.length === 1, 'jüngste entfernte Seite wieder da');
  check(v.kannRueck(dok.seiten[1].id), 'ihr Verlauf ist erhalten');
});

run('Verlauf: Kette', () => {
  const dok = neuesDokument();
  const s = dok.seiten[0].id;
  const v = new Verlauf(dok);
  v.ausfuehren({ art: 'hinzufuegen', seite: s, objekt: strich('a') });
  const vorher = json(dok);
  v.ausfuehren({ art: 'hinzufuegen', seite: s, objekt: strich('b') }, 'k');
  v.ausfuehren({ art: 'entfernen', seite: s, id: 'a' }, 'k');
  v.ausfuehren({ art: 'aendern', seite: s, id: 'b', felder: { punkte: [5, 5, 6, 6] } }, 'k');
  v.rueckgaengig(s);
  check(json(dok) === vorher, 'ganze Kette ein Schritt, exakt zurück');
  v.wiederholen(s);
  check(dok.seiten[0].objekte.length === 1 && dok.seiten[0].objekte[0].punkte[0] === 5, 'Kette wieder da');
  // unterbrochene Kette: zwei Schritte
  const d2 = neuesDokument();
  const s2 = d2.seiten[0].id;
  const v2 = new Verlauf(d2);
  v2.ausfuehren({ art: 'hinzufuegen', seite: s2, objekt: strich('p') }, 'k');
  v2.ausfuehren({ art: 'hinzufuegen', seite: s2, objekt: strich('q') });
  v2.ausfuehren({ art: 'hinzufuegen', seite: s2, objekt: strich('r') }, 'k');
  v2.rueckgaengig(s2);
  check(d2.seiten[0].objekte.length === 2, 'unterbrochene Kette: eigener Schritt');
});

run('Objekte: grenzen, treffer, verschoben', () => {
  const st = { farbe: 'tinte', staerke: 2, art: 'voll' };
  const s = { id: 's', typ: 'strich', punkte: [0, 0, 10, 0, 10, 20], stil: st };
  const g = grenzen(s);
  check(json(g) === json([-1, -1, 11, 21]), 'Strich: Grenzen mit halber Stärke');
  check(treffer(s, 5, 1.5, 1), 'Strich: Treffer nahe');
  check(!treffer(s, 5, 5, 1), 'Strich: kein Treffer');
  check(json(verschoben(s, 1, 2)) === json({ punkte: [1, 2, 11, 2, 11, 22] }), 'Strich: verschoben');
  check(json(s.punkte) === json([0, 0, 10, 0, 10, 20]), 'Strich: Original unverändert');

  const k = { id: 'k', typ: 'strecke', von: [10, 10], bis: [0, 0], stil: { staerke: 0 } };
  check(json(grenzen(k)) === json([0, 0, 10, 10]), 'Strecke: Grenzen');
  check(treffer(k, 5, 5.5, 1) && !treffer(k, 5, 8, 1), 'Strecke: Treffer');
  check(json(verschoben(k, -1, 1)) === json({ von: [9, 11], bis: [-1, 1] }), 'Strecke: verschoben');

  const t = { id: 't', typ: 'text', x: 0, y: 0, text: 'ab\ncd', groesse: 10, stil: { staerke: 0 } };
  const gt = grenzen(t);
  check(gt[0] === 0 && gt[1] === 0 && Math.abs(gt[2] - 11) < 1e-9 && Math.abs(gt[3] - 25) < 1e-9, 'Text: Grenzen geschätzt');
  check(treffer(t, 5, 20, 0) && !treffer(t, 20, 5, 0), 'Text: Treffer');
  check(json(verschoben(t, 3, 4)) === json({ x: 3, y: 4 }), 'Text: verschoben');

  check(json(gesamtGrenzen([s, k])) === json([-1, -1, 11, 21]), 'gesamtGrenzen');
  check(gesamtGrenzen([]) === null, 'gesamtGrenzen leer');
});

run('Objekte: neueId eindeutig', () => {
  const ids = new Set();
  for (let i = 0; i < 5000; i++) ids.add(neueId());
  check(ids.size === 5000, '5000 verschiedene Kennungen');
  check(/^[a-z0-9]{10}$/.test(neueId()), 'Form: 10 Zeichen a–z, 0–9');
});
