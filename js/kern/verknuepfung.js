// verknuepfung.js – verknüpfte Repräsentanten (rein, ohne DOM, typunabhängig).
//
// Objekte mit gleichem Feld `verknuepft` (Kennung der Gruppe) und gleichem Typ sind Repräsentanten derselben Größe:
// Sie haben stets dieselben „Komponenten“, nur ihr Ort ist verschieden. Wer einen ändert, ändert alle – in EINER
// Operation (Gruppe), also EIN Rückgängig-Schritt.
//
// Was „Komponenten“ sind, legt der Typ fest:
//   registriereVerknuepfbar(typ, {
//     komponenten(o)        → Zahlenliste (Vektor: [dx, dy] = gespeichertes d bzw. bis − von in mm; Zeiger: [betrag, winkel])
//     mitKomponenten(o, k)  → Felder für eine Operation „aendern“, die o diese Komponenten gibt und seinen Ort
//                             (Vektor: Fuß `von`; Zeiger: `ursprung`) behält
//   })
// Vektor und Zeiger sind schon angemeldet (Felder laut docs/ARCHITEKTUR.md); ein Typ darf sich neu anmelden.
//
// Schnittstelle:
//   verknuepfteOps(quelle, objekt, neueKomponenten, felder?) → Operation (gruppe) oder null
//       quelle = Kontext k (mit k.seite()) oder eine Seite { id, objekte }; ändert objekt (Komponenten plus weitere
//       felder, z. B. ein verschobener Fuß) und alle verknüpften Partner auf dieselben Komponenten.
//   partner(objekte, objekt)       → die anderen Repräsentanten derselben Gruppe
//   gruppeVon(objekte, objekt)     → alle Repräsentanten einschließlich objekt
//   ergaenzeVerknuepfung(seite, op) → op, ergänzt um die Änderungen der Partner: für jede „aendern“-Operation
//       (auch in Gruppen) auf dieser Seite, die die Komponenten eines verknüpften Objekts ändert, ohne dass
//       dessen Partner in derselben Operation vorkommen. Gedacht als Vorstufe (setzeVorstufe in zustand.js),
//       damit auch Drehen/Skalieren mit der Auswahl und das Eigenschaften-Fenster die Partner mitnehmen.
//   neueVerknuepfung()             → frische Kennung einer Gruppe
//   gleicheKomponenten(a, b)       → true, wenn beide Komponentenlisten exakt gleich sind
import { neueId, klon } from '../modell/objekte.js';
import { verschiebung } from './vektor.js';

const arten = new Map();

export function registriereVerknuepfbar(typ, def) {
  arten.set(typ, def);
}

export function istVerknuepfbar(o) {
  return !!(o && arten.has(o.typ));
}

registriereVerknuepfbar('vektor', {
  // Komponenten = gespeicherte Verschiebung d bzw. bis − von; d wird mitgeschrieben (bitgenau)
  komponenten: (o) => verschiebung(o),
  mitKomponenten: (o, k) => ({ bis: [o.von[0] + k[0], o.von[1] + k[1]], d: [k[0], k[1]] }),
});

registriereVerknuepfbar('zeiger', {
  komponenten: (o) => [o.betrag, o.winkel],
  mitKomponenten: (o, k) => ({ betrag: k[0], winkel: k[1] }),
});

export function neueVerknuepfung() {
  return 'v' + neueId();
}

export function komponentenVon(o) {
  const a = arten.get(o.typ);
  return a ? a.komponenten(o) : null;
}

export function gleicheKomponenten(a, b) {
  return !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
}

export function gruppeVon(objekte, o) {
  if (!o || !o.verknuepft) return o ? [o] : [];
  return objekte.filter((x) => x.typ === o.typ && x.verknuepft === o.verknuepft);
}

export function partner(objekte, o) {
  return gruppeVon(objekte, o).filter((x) => x.id !== o.id);
}

/// Felder für o mit neuen Komponenten (null, wenn sich nichts ändert)
function felderMit(o, komp, extra = {}) {
  const a = arten.get(o.typ);
  if (!a) return null;
  const basis = { ...o, ...extra };
  const f = { ...extra, ...a.mitKomponenten(basis, komp) };
  // unveränderte Felder weglassen
  for (const n of Object.keys(f)) if (JSON.stringify(f[n]) === JSON.stringify(o[n])) delete f[n];
  return Object.keys(f).length ? f : null;
}

export function verknuepfteOps(quelle, objekt, neueKomponenten, felder = {}) {
  const seite = quelle && typeof quelle.seite === 'function' ? quelle.seite() : quelle;
  if (!seite || !objekt || !istVerknuepfbar(objekt)) return null;
  const ops = [];
  const eigene = felderMit(objekt, neueKomponenten, felder);
  if (eigene) ops.push({ art: 'aendern', seite: seite.id, id: objekt.id, felder: eigene });
  for (const p of partner(seite.objekte, objekt)) {
    const f = felderMit(p, neueKomponenten);
    if (f) ops.push({ art: 'aendern', seite: seite.id, id: p.id, felder: f });
  }
  return ops.length ? { art: 'gruppe', ops } : null;
}

/// Vorstufe: ergänzt eine Operation um die Partner verknüpfter Objekte, deren Komponenten sie ändert
export function ergaenzeVerknuepfung(seite, op) {
  if (!seite || !op) return op;
  const liste = [];
  const sammle = (o) => {
    if (o.art === 'gruppe') o.ops.forEach(sammle);
    else if (o.art === 'aendern' && o.seite === seite.id) liste.push(o);
  };
  sammle(op);
  if (!liste.length) return op;
  const beruehrt = new Set(liste.map((o) => o.id));
  const zusatz = [];
  const erledigt = new Set();
  for (const a of liste) {
    const o = seite.objekte.find((x) => x.id === a.id);
    if (!o || !o.verknuepft || !istVerknuepfbar(o) || erledigt.has(o.verknuepft)) continue;
    // Stand nach der Änderung (null entfernt ein Feld)
    const nachher = klon(o);
    for (const [n, v] of Object.entries(a.felder || {})) { if (v === null || v === undefined) delete nachher[n]; else nachher[n] = v; }
    if (nachher.verknuepft !== o.verknuepft) continue;              // wird gerade gelöst
    const vor = komponentenVon(o), nach = komponentenVon(nachher);
    if (!nach || gleicheKomponenten(vor, nach)) continue;
    erledigt.add(o.verknuepft);
    for (const p of partner(seite.objekte, o)) {
      if (beruehrt.has(p.id)) continue;
      const f = felderMit(p, nach);
      if (f) zusatz.push({ art: 'aendern', seite: seite.id, id: p.id, felder: f });
    }
  }
  if (!zusatz.length) return op;
  return { art: 'gruppe', ops: [op, ...zusatz] };
}
