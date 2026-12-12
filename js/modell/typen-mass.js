// typen-mass.js – Objekttyp Bemaßung (rein, ohne DOM).
//   mass: { art: 'laenge' | 'radius' | 'durchmesser' | 'winkel', an?, seite?, an2?, seite2?, richtung?: [±1, ±1],
//           punkte, versatz (mm), winkel? (rad, Richtung der Radius-/Durchmesserlinie), einheit: 'cm' | 'mm',
//           stellen: 0 | 1 | 2 }
//   an / an2: Kennung des bemaßten Objekts (Strecke, Polygon oder Rechteck mit `seite`, Kreis, Bogen; beim Winkel zwei
//   Linien). Die Geometrie eines Maßes mit Bezug wird bei jedem Zeichnen und Treffer neu aus dem Bezug berechnet
//   (das Maß wandert mit). `punkte` (Form siehe kern/mass.js) ist die eigene Geometrie eines freien Maßes und bei
//   einem Maß mit Bezug der Rückfall, falls der Bezug fehlt: Ein Maß, dessen Bezug gelöscht wird, bleibt mit dem
//   letzten bekannten Stand als freies Maß stehen.
// Nachschlagen: Typ-Funktionen bekommen nur das Objekt selbst. Die App meldet mit setzeNachschlag(fn) einen Dienst
// an, der zu einer Kennung das Objekt der aktuellen Seite liefert; für Miniaturen und den Export anderer Seiten
// setzt mitNachschlag(objekte, fn) für die Dauer von fn eine Liste als Quelle.
import { registriereTyp } from './objekte.js';
import { punkteAusBezug, massLage, lageGrenzen, lageTreffer, punkteVerschoben, massText } from '../kern/mass.js';

let dienst = null;          // fn(id) → Objekt oder null
let quelle = null;          // Map id → Objekt, solange mitNachschlag läuft
const zuletzt = new Map();  // Maß-Kennung → zuletzt aus dem Bezug berechnete Punkte (Rückfall in dieser Sitzung)

/// meldet den Nachschlage-Dienst an: fn(id) → Objekt der aktuellen Seite oder null
export function setzeNachschlag(fn) {
  dienst = typeof fn === 'function' ? fn : null;
}

/// führt fn aus, während die Objekte der Liste als Quelle für den Bezug gelten (Miniaturen, Export); liefert fn()
export function mitNachschlag(objekte, fn) {
  const alt = quelle;
  quelle = new Map();
  for (const o of objekte || []) quelle.set(o.id, o);
  try {
    return fn();
  } finally {
    quelle = alt;
  }
}

/// Objekt zur Kennung (aus der vorübergehenden Liste oder vom Dienst); null, wenn unbekannt
export function nachschlagen(id) {
  if (id === undefined || id === null) return null;
  if (quelle) return quelle.get(id) || null;
  try {
    return dienst ? dienst(id) || null : null;
  } catch (e) {
    return null;
  }
}

/// aktuelle Punkte des Maßes: aus dem Bezug, sonst der zuletzt bekannte Stand, sonst `punkte`
export function massPunkte(o) {
  if (o.an !== undefined && o.an !== null) {
    const p = punkteAusBezug(o, nachschlagen(o.an), o.art === 'winkel' ? nachschlagen(o.an2) : null);
    if (p) {
      if (o.id) zuletzt.set(o.id, p);
      return p;
    }
    if (o.id && zuletzt.has(o.id)) return zuletzt.get(o.id);
  }
  return Array.isArray(o.punkte) ? o.punkte : null;
}

/// hängt das Maß an einem Bezug, der gerade vorhanden ist?
export function hatBezug(o) {
  if (o.an === undefined || o.an === null) return false;
  return !!punkteAusBezug(o, nachschlagen(o.an), o.art === 'winkel' ? nachschlagen(o.an2) : null);
}

/// Lage aller Teile (siehe kern/mass.js); textBreite: gemessene Breite der Maßzahl
export function massLageVon(o, textBreite = 0) {
  return massLage(o, massPunkte(o), textBreite);
}

/// Text des Maßes → { zeichen, wert }
export function massTextVon(o, opt = {}) {
  return massText(o, massPunkte(o), opt);
}

/// Operationen, die die Maße der Seite, die an einem der Objekte mit den Kennungen `ids` hängen, zu freien Maßen
/// mit dem aktuellen Stand machen – zum Anhängen an eine Gruppe, die diese Objekte löscht (dann bleibt der Stand
/// auch nach dem Speichern erhalten). Die Seite dient zugleich als Quelle für den Bezug.
export function loesenOps(seite, ids) {
  const menge = new Set(ids);
  const ops = [];
  mitNachschlag(seite.objekte, () => {
    for (const o of seite.objekte) {
      if (o.typ !== 'mass' || menge.has(o.id)) continue;
      if (!menge.has(o.an) && !(o.art === 'winkel' && menge.has(o.an2))) continue;
      const p = massPunkte(o);
      if (!p) continue;
      ops.push({
        art: 'aendern', seite: seite.id, id: o.id,
        felder: { punkte: p.slice(), an: null, an2: null, seite: null, seite2: null, richtung: null },
      });
    }
  });
  return ops;
}

registriereTyp('mass', {
  grenzen: (o) => lageGrenzen(massLageVon(o)),
  treffer: (o, x, y, tol) => lageTreffer(massLageVon(o), x, y, tol),
  // ein Maß mit Bezug folgt seinem Objekt; ein freies Maß (auch eines, dessen Bezug fehlt) verschiebt seine Punkte
  verschoben: (o, dx, dy) => {
    if (hatBezug(o)) return {};
    const felder = { punkte: punkteVerschoben(o.art, massPunkte(o), dx, dy) };
    if (o.an !== undefined && o.an !== null) Object.assign(felder, { an: null, an2: null, seite: null, seite2: null, richtung: null });
    return felder;
  },
});
