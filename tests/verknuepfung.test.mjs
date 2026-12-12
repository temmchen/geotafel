// verknuepfung.test.mjs – verknüpfte Repräsentanten: Parallelverschieben lässt Betrag und Winkel exakt gleich,
// eine Änderung an einem Repräsentanten ändert alle in EINER Operation (ein Rückgängig-Schritt), Vorstufe für fremde
// Änderungen (Drehen mit der Auswahl), Lösen; Zeiger mit Betrag und Winkel.
import { run, check } from './harness.mjs';
import {
  verknuepfteOps, ergaenzeVerknuepfung, partner, gruppeVon, neueVerknuepfung, komponentenVon, gleicheKomponenten,
  registriereVerknuepfbar, istVerknuepfbar,
} from '../js/kern/verknuepfung.js';
import { betrag, richtung, verschiebung, komponenten, repraesentant, versatzDaneben, plus } from '../js/kern/vektor.js';
import { Verlauf } from '../js/modell/verlauf.js';
import { neuesDokument } from '../js/modell/dokument.js';
import '../js/modell/typen-vektor.js';
import { verschoben, transformiert } from '../js/modell/objekte.js';

const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const gleich = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function dok(objekte) {
  const d = neuesDokument();
  d.seiten[0].objekte = objekte;
  return d;
}

run('Verknüpfung: Parallelverschieben exakt', () => {
  const a = { id: 'a', typ: 'vektor', von: [10, 20], bis: [40, -20], stil };
  for (const versatz of [versatzDaneben(a, 10), [70, -30], [-120, 250], [5, 5]]) {
    const r = repraesentant(plus(a.von, versatz), verschiebung(a));
    const b = { ...a, id: 'b', ...r };
    check(gleich(verschiebung(b), verschiebung(a)), `Komponenten identisch (Versatz ${versatz})`);
    check(betrag(b) === betrag(a), 'Betrag identisch (nicht gerundet)');
    check(richtung(b) === richtung(a), 'Richtungswinkel identisch (nicht gerundet)');
  }
  // auch schräge Vektoren mit nicht ganzzahligem Betrag
  const c = { id: 'c', typ: 'vektor', von: [0, 0], bis: [10, -30], stil };
  const r = repraesentant([35, 5], verschiebung(c));
  check(betrag({ ...c, ...r }) === Math.sqrt(10) && richtung({ ...c, ...r }) === richtung(c), '√10 und Winkel bleiben bitgenau');
});

run('Verknüpfung: ein Repräsentant ändert alle in einer Operation', () => {
  const g = neueVerknuepfung();
  const a = { id: 'a', typ: 'vektor', von: [0, 0], bis: [30, -10], verknuepft: g, stil };
  const b = { id: 'b', typ: 'vektor', von: [50, 50], bis: [80, 40], verknuepft: g, stil };
  const c = { id: 'c', typ: 'vektor', von: [-40, 10], bis: [-10, 0], verknuepft: g, stil };
  const fremd = { id: 'x', typ: 'vektor', von: [0, 0], bis: [30, -10], stil };
  const d = dok([a, b, c, fremd]);
  const seite = d.seiten[0];
  check(partner(seite.objekte, a).length === 2 && gruppeVon(seite.objekte, fremd).length === 1, 'Partner gefunden, Fremder nicht');
  const op = verknuepfteOps(seite, a, [20, -40]);
  check(op && op.art === 'gruppe' && op.ops.length === 3, 'eine Gruppe mit drei Änderungen');
  const v = new Verlauf(d);
  v.ausfuehren(op);
  const o = (id) => seite.objekte.find((q) => q.id === id);
  for (const id of ['a', 'b', 'c']) check(gleich(verschiebung(o(id)), [20, -40]), `${id}: neue Komponenten (2 | 4)`);
  check(gleich(o('b').von, [50, 50]) && gleich(o('c').von, [-40, 10]), 'die Füße der Partner bleiben');
  check(gleich(verschiebung(o('x')), [30, -10]), 'nicht verknüpfter Vektor bleibt');
  check(gleich(komponenten(o('b')), [2, 4]), 'Komponenten im Raster');
  check(v.rueckgaengig(seite.id) && ['a', 'b', 'c'].every((id) => gleich(verschiebung(o(id)), [30, -10])), 'EIN Rückgängig-Schritt stellt alle wieder her');
  check(!v.kannRueck(seite.id), 'genau ein Schritt im Verlauf');
  // Fuß verschoben: Komponenten aus dem neuen Fuß, Spitze bleibt
  const op2 = verknuepfteOps({ seite: () => seite }, a, [40, -10], { von: [-10, 0] });
  v.ausfuehren(op2);
  check(gleich(o('a').von, [-10, 0]) && gleich(o('a').bis, [30, -10]) && gleich(verschiebung(o('b')), [40, -10]), 'Fuß ziehen: alle gleich lang (Quelle k)');
  check(verknuepfteOps(seite, a, verschiebung(o('a'))) === null || verknuepfteOps(seite, o('a'), verschiebung(o('a'))) === null, 'ohne Änderung: keine Operation');
});

run('Verknüpfung: Vorstufe für fremde Änderungen', () => {
  const g = 'vG';
  const a = { id: 'a', typ: 'vektor', von: [0, 0], bis: [30, 0], verknuepft: g, stil };
  const b = { id: 'b', typ: 'vektor', von: [0, 50], bis: [30, 50], verknuepft: g, stil };
  const d = dok([a, b]);
  const seite = d.seiten[0];
  // Drehen mit der Auswahl ändert nur a – die Vorstufe nimmt b mit
  const dreh = { art: 'aendern', seite: seite.id, id: 'a', felder: { von: [0, 0], bis: [0, -30] } };
  const op = ergaenzeVerknuepfung(seite, dreh);
  check(op.art === 'gruppe' && op.ops.length === 2 && op.ops[1].id === 'b' && gleich(op.ops[1].felder.bis, [0, 20]), 'Partner ergänzt');
  // reines Verschieben ändert keine Komponenten: nichts ergänzen
  const schieb = { art: 'aendern', seite: seite.id, id: 'a', felder: { von: [10, 10], bis: [40, 10] } };
  check(ergaenzeVerknuepfung(seite, schieb) === schieb, 'Verschieben: unverändert');
  // schon vollständig (Werkzeug): nichts doppelt
  const voll = verknuepfteOps(seite, a, [0, -30]);
  check(ergaenzeVerknuepfung(seite, voll) === voll, 'bereits vollständige Gruppe unverändert');
  // Lösen ändert nichts an den Partnern
  const loes = { art: 'aendern', seite: seite.id, id: 'a', felder: { verknuepft: null, bis: [0, -30] } };
  check(ergaenzeVerknuepfung(seite, loes) === loes, 'beim Lösen keine Ergänzung');
  check(ergaenzeVerknuepfung(seite, { art: 'hinzufuegen', seite: seite.id, objekt: { id: 'n', typ: 'punkt', x: 0, y: 0 } }).art === 'hinzufuegen', 'andere Operationen unverändert');
});

run('Verknüpfung: typunabhängig (Zeiger)', () => {
  check(istVerknuepfbar({ typ: 'zeiger' }) && istVerknuepfbar({ typ: 'vektor' }) && !istVerknuepfbar({ typ: 'punkt' }), 'Vektor und Zeiger angemeldet');
  const z1 = { id: 'z1', typ: 'zeiger', ursprung: [0, 0], betrag: 230, winkel: 0, verknuepft: 'g', stil };
  const z2 = { id: 'z2', typ: 'zeiger', ursprung: [40, 0], betrag: 230, winkel: 0, verknuepft: 'g', stil };
  const seite = dok([z1, z2]).seiten[0];
  const op = verknuepfteOps(seite, z1, [325, Math.PI / 6]);
  check(op.ops.length === 2 && op.ops[1].felder.betrag === 325 && op.ops[1].felder.winkel === Math.PI / 6 && !('ursprung' in op.ops[1].felder), 'Zeiger: Betrag und Winkel für alle, Ursprung bleibt');
  check(gleicheKomponenten(komponentenVon(z1), [230, 0]), 'Komponenten des Zeigers');
  registriereVerknuepfbar('probe', { komponenten: (o) => [o.r], mitKomponenten: (o, k) => ({ r: k[0] }) });
  const p1 = { id: 'p1', typ: 'probe', r: 1, verknuepft: 'q' }, p2 = { id: 'p2', typ: 'probe', r: 1, verknuepft: 'q' };
  const op2 = verknuepfteOps(dok([p1, p2]).seiten[0], p1, [3]);
  check(op2.ops.length === 2 && op2.ops[1].felder.r === 3, 'eigener Typ angemeldet');
  check(neueVerknuepfung() !== neueVerknuepfung(), 'frische Kennungen');
});

run('Verknüpfung: freie Koordinaten bleiben bitgenau', () => {
  const frei = [[1 / 3, 0.1], [0.1, 1e5], [1e5 + 1 / 3, -0.7], [-123.456789, 2 / 7]];
  const versaetze = [[0.1, 0.2], [1 / 3, -1e5], [1e5, 0.3], [-7.77, 1 / 9], [12.5, 0]];
  for (const von of frei) {
    for (const bis of frei) {
      if (von === bis) continue;
      const a = { id: 'a', typ: 'vektor', von, bis, stil };
      const d0 = verschiebung(a), b0 = betrag(a), w0 = richtung(a);
      // mehrfach hintereinander verschieben (Schaft ziehen, Auswahl verschieben)
      let o = a;
      for (const [dx, dy] of versaetze) o = { ...o, ...verschoben(o, dx, dy) };
      check(gleich(verschiebung(o), d0) && betrag(o) === b0 && richtung(o) === w0, `verschoben ${von} → ${bis}: Betrag und Winkel bitgenau`);
      // Parallelverschieben (Repräsentant) und verknüpfte Änderung
      const r = { ...a, id: 'r', ...repraesentant(plus(a.von, [0.1, 1 / 3]), d0) };
      check(betrag(r) === b0 && richtung(r) === w0, 'Repräsentant bitgenau');
      const seite = dok([{ ...a, verknuepft: 'g' }, { ...r, verknuepft: 'g' }]).seiten[0];
      const neu = [d0[0] * 0.7, d0[1] / 3];
      const op = verknuepfteOps(seite, seite.objekte[0], neu);
      const nachher = op.ops.map((x) => ({ ...seite.objekte.find((q) => q.id === x.id), ...x.felder }));
      check(nachher.length === 2 && nachher.every((q) => gleich(verschiebung(q), neu)), 'verknüpfte Änderung bitgenau für alle');
    }
  }
  // ein anderes Werkzeug ändert von/bis (Drehen): die gespeicherte Verschiebung gilt dann nicht mehr
  const g = { id: 'g', typ: 'vektor', von: [0, 0], bis: [30, 0], d: [30, 0], stil };
  check(gleich(verschiebung({ ...g, bis: [0, -30] }), [0, -30]), 'veraltetes d wird nicht benutzt');
  check(transformiert(g, [0, -1, 1, 0, 0, 0]).d === null, 'Drehen entfernt d');
});
