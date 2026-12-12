// kern-start.test.mjs – Kette im Verlauf: mehrere Operationen eines Zuges sind ein Rückgängig-Schritt.
import { run, check } from './harness.mjs';
import { neuesDokument } from '../js/modell/dokument.js';
import { Verlauf } from '../js/modell/verlauf.js';

run('Verlauf: Kette', () => {
  const dok = neuesDokument();
  const s = dok.seiten[0].id;
  const v = new Verlauf(dok);
  const neu = (id) => ({ art: 'hinzufuegen', seite: s, objekt: { id, typ: 'strich', punkte: [0, 0, 1, 1] } });
  v.ausfuehren(neu('a'));
  v.ausfuehren(neu('b'), 'k1');
  v.ausfuehren(neu('c'), 'k1');
  v.ausfuehren(neu('d'), 'k1');
  check(dok.seiten[0].objekte.length === 4, 'vier Objekte');
  v.rueckgaengig(s);
  check(dok.seiten[0].objekte.length === 1 && dok.seiten[0].objekte[0].id === 'a', 'Kette in einem Schritt zurück');
  v.wiederholen(s);
  check(dok.seiten[0].objekte.map((o) => o.id).join('') === 'abcd', 'Kette in einem Schritt wieder da');
  v.rueckgaengig(s);
  v.rueckgaengig(s);
  check(dok.seiten[0].objekte.length === 0, 'alles zurück');
});
