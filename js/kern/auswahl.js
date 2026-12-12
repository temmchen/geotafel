// auswahl.js – reine Helfer der Auswahl: Treffer, Rechteck, Verschieben, Duplizieren, Löschen, Ordnen, Sperren.
// Gesperrte Objekte (`gesperrt`) werden nur mit mitGesperrten = true gefunden und nie verschoben oder gelöscht.
import { grenzen, treffer, verschoben, klon, neueId } from '../modell/objekte.js';

/// oberstes getroffenes, sichtbares Objekt; Textmarker liegen unter allem anderen
export function objektBei(objekte, x, y, tol, mitGesperrten = false) {
  for (let lauf = 0; lauf < 2; lauf++) {
    for (let i = objekte.length - 1; i >= 0; i--) {
      const o = objekte[i];
      if (o.versteckt || (lauf === 0) === !!o.marker) continue;
      if (o.gesperrt && !mitGesperrten) continue;
      if (treffer(o, x, y, tol)) return o;
    }
  }
  return null;
}

/// Objekte im Rechteck [x0, y0, x1, y1] (Ecken in beliebiger Reihenfolge);
/// ganz = vollständig enthalten, sonst genügt die Berührung der Grenzen
export function objekteImRechteck(objekte, r, ganz, mitGesperrten = false) {
  const x0 = Math.min(r[0], r[2]), x1 = Math.max(r[0], r[2]);
  const y0 = Math.min(r[1], r[3]), y1 = Math.max(r[1], r[3]);
  const liste = [];
  for (const o of objekte) {
    if (o.versteckt || (o.gesperrt && !mitGesperrten)) continue;
    const g = grenzen(o);
    const drin = ganz
      ? g[0] >= x0 && g[1] >= y0 && g[2] <= x1 && g[3] <= y1
      : g[0] <= x1 && g[2] >= x0 && g[1] <= y1 && g[3] >= y0;
    if (drin) liste.push(o);
  }
  return liste;
}

function gruppe(ops) {
  return ops.length ? { art: 'gruppe', ops } : null;
}

/// Gruppe aus „aendern“, die die Objekte um (dx|dy) verschiebt; null, wenn nichts zu tun ist
export function verschiebeOps(seiteId, objekte, dx, dy) {
  if (!dx && !dy) return null;
  const ops = [];
  for (const o of objekte) {
    if (o.gesperrt) continue;
    const felder = verschoben(o, dx, dy);
    if (Object.keys(felder).length) ops.push({ art: 'aendern', seite: seiteId, id: o.id, felder });
  }
  return gruppe(ops);
}

/// Kopien mit neuen Kennungen, um (dx|dy) versetzt; Kopien sind nie gesperrt
export function duplikate(objekte, dx = 0, dy = 0) {
  return objekte.map((o) => {
    const k = klon(o);
    k.id = neueId();
    delete k.gesperrt;
    return (dx || dy) ? { ...k, ...klon(verschoben(k, dx, dy)) } : k;
  });
}

/// Gruppe aus „hinzufuegen“ (oben auf die Seite); null bei leerer Liste
export function einfuegeOps(seiteId, objekte) {
  return gruppe(objekte.map((o) => ({ art: 'hinzufuegen', seite: seiteId, objekt: o })));
}

/// Gruppe aus „entfernen“ (ohne gesperrte); null, wenn nichts zu löschen ist
export function loeschOps(seiteId, objekte) {
  return gruppe(objekte.filter((o) => !o.gesperrt).map((o) => ({ art: 'entfernen', seite: seiteId, id: o.id })));
}

/// Gruppe aus „aendern“, die die Objekte sperrt (an = true) oder entsperrt
export function sperrOps(seiteId, objekte, an) {
  return gruppe(objekte.filter((o) => !!o.gesperrt !== an)
    .map((o) => ({ art: 'aendern', seite: seiteId, id: o.id, felder: { gesperrt: an ? true : null } })));
}

/// Gruppe aus „ordnen“: die Objekte mit den Kennungen ids nach vorne (oben) oder nach hinten, ihre Reihenfolge
/// untereinander bleibt; null, wenn sie schon dort liegen
export function ordneOps(seite, ids, vorne) {
  const menge = new Set(ids);
  const liste = seite.objekte;
  const gewaehlt = liste.filter((o) => menge.has(o.id));
  if (!gewaehlt.length) return null;
  const rest = liste.filter((o) => !menge.has(o.id));
  const ziel = vorne ? rest.concat(gewaehlt) : gewaehlt.concat(rest);
  if (ziel.every((o, i) => o === liste[i])) return null;
  const n = liste.length;
  const ops = vorne
    ? gewaehlt.map((o) => ({ art: 'ordnen', seite: seite.id, id: o.id, index: n - 1 }))
    : gewaehlt.slice().reverse().map((o) => ({ art: 'ordnen', seite: seite.id, id: o.id, index: 0 }));
  return gruppe(ops);
}
