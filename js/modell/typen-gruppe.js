// typen-gruppe.js – Objekttyp Gruppe (rein, ohne DOM): mehrere Objekte, die gemeinsam gewählt, verschoben,
// gedreht und skaliert werden.
//   gruppe: { objekte: [Objekt, …] }   – Kinder in Zeichenreihenfolge; ihre Kennungen sind auf der Seite eindeutig
// Der eigene Stil der Gruppe zählt nur mit seiner Deckkraft (sie wirkt auf alle Kinder); Farbe, Stärke, Strichart
// und Füllung stehen bei den Kindern.
import {
  registriereTyp, grenzen, treffer, verschoben, transformiert, fangPunkte, fangLinien, typDef,
} from './objekte.js';

const kinder = (o) => (Array.isArray(o.objekte) ? o.objekte : []);

/// Kind mit geänderten Feldern (null entfernt ein Feld) – wie die Operation „aendern“
function mitFeldern(kind, felder) {
  const n = { ...kind };
  for (const k of Object.keys(felder)) {
    if (felder[k] === null || felder[k] === undefined) delete n[k];
    else n[k] = JSON.parse(JSON.stringify(felder[k]));
  }
  return n;
}

registriereTyp('gruppe', {
  grenzen: (o) => {
    let g = null;
    for (const k of kinder(o)) {
      const b = grenzen(k);
      g = g ? [Math.min(g[0], b[0]), Math.min(g[1], b[1]), Math.max(g[2], b[2]), Math.max(g[3], b[3])] : b;
    }
    return g || [0, 0, 0, 0];
  },
  fangGrenzen: (o) => {
    let g = null;
    for (const k of kinder(o)) {
      const d = typDef(k);
      const b = d.fangGrenzen ? d.fangGrenzen(k) : grenzen(k);
      g = g ? [Math.min(g[0], b[0]), Math.min(g[1], b[1]), Math.max(g[2], b[2]), Math.max(g[3], b[3])] : b;
    }
    return g || [0, 0, 0, 0];
  },
  treffer: (o, x, y, tol) => kinder(o).some((k) => treffer(k, x, y, tol)),
  verschoben: (o, dx, dy) => ({ objekte: kinder(o).map((k) => mitFeldern(k, verschoben(k, dx, dy))) }),
  // alle Kinder oder keines: kann ein Kind die Abbildung nicht, kann es die Gruppe nicht
  transformiert: (o, m) => {
    const neu = [];
    for (const k of kinder(o)) {
      const f = transformiert(k, m);
      if (!f) return null;
      neu.push(mitFeldern(k, f));
    }
    return { objekte: neu };
  },
  fangPunkte: (o) => kinder(o).flatMap((k) => fangPunkte(k)),
  fangLinien: (o) => kinder(o).flatMap((k) => fangLinien(k)),
});

/// alle Objekte einer Liste samt der Kinder von Gruppen (flach, Tiefe zuerst)
export function flach(objekte) {
  const erg = [];
  for (const o of objekte) {
    if (o.typ === 'gruppe') erg.push(...flach(kinder(o)));
    else erg.push(o);
  }
  return erg;
}
