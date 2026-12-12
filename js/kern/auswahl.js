// auswahl.js – reine Helfer der Auswahl: Treffer, Rechteck, Verschieben, Duplizieren, Löschen, Ordnen, Sperren,
// Ausblenden, Stil und Felder ändern, Gruppieren und Lösen, Zwischenablage als Text.
// Gesperrte Objekte (`gesperrt`) werden nur mit mitGesperrten = true gefunden und nie verschoben, geändert,
// gruppiert oder gelöscht.
import { grenzen, treffer, verschoben, klon, neueId } from '../modell/objekte.js';
import '../modell/typen-gruppe.js';
import { mitNachschlag, massPunkte } from '../modell/typen-mass.js';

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

/// neue Kennungen für ein Objekt und (bei Gruppen) alle Kinder
function neuKennen(o) {
  o.id = neueId();
  if (o.typ === 'gruppe' && Array.isArray(o.objekte)) o.objekte.forEach(neuKennen);
}

/// Kopien mit neuen Kennungen (auch der Kinder von Gruppen), um (dx|dy) versetzt; Kopien sind nie gesperrt
/// und nie ausgeblendet. Maße, deren Bezug mitkopiert wird, hängen an der Kopie des Bezugs.
export function duplikate(objekte, dx = 0, dy = 0) {
  const neu = new Map();
  const liste = objekte.map((o) => {
    const k = klon(o);
    const alt = k.id;
    neuKennen(k);
    neu.set(alt, k.id);
    delete k.gesperrt;
    delete k.versteckt;
    return (dx || dy) ? { ...k, ...klon(verschoben(k, dx, dy)) } : k;
  });
  for (const k of liste) {
    if (k.typ !== 'mass') continue;
    if (neu.has(k.an)) k.an = neu.get(k.an);
    if (neu.has(k.an2)) k.an2 = neu.get(k.an2);
  }
  return liste;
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

/// Gruppe aus „aendern“, die die Objekte aus- (an = true) oder einblendet
export function versteckOps(seiteId, objekte, an) {
  return gruppe(objekte.filter((o) => !!o.versteckt !== an && (!an || !o.gesperrt))
    .map((o) => ({ art: 'aendern', seite: seiteId, id: o.id, felder: { versteckt: an ? true : null } })));
}

/// Stil mit neuen Feldern (Wert null entfernt das Feld)
function stilMit(stil, felder) {
  const s = { ...(stil || {}) };
  for (const k of Object.keys(felder)) {
    if (felder[k] === null || felder[k] === undefined) delete s[k];
    else s[k] = felder[k];
  }
  return s;
}

/// Stilfelder, die bei Gruppen an der Gruppe selbst stehen (alle anderen gehen an die Kinder)
const GRUPPEN_STIL = ['deckkraft'];

/// Felder für „aendern“, die den Stil eines Objekts ändern; bei Gruppen gehen Farbe, Stärke, Strichart und
/// Füllung an die Kinder, die Deckkraft an die Gruppe. null, wenn sich nichts ändert.
export function stilFelder(o, felder) {
  const erg = {};
  const eigen = {}, fuerKinder = {};
  for (const k of Object.keys(felder)) {
    if (o.typ === 'gruppe' && !GRUPPEN_STIL.includes(k)) fuerKinder[k] = felder[k];
    else eigen[k] = felder[k];
  }
  if (Object.keys(eigen).length) {
    const s = stilMit(o.stil, eigen);
    if (JSON.stringify(s) !== JSON.stringify(o.stil || {})) erg.stil = s;
  }
  if (o.typ === 'gruppe' && Object.keys(fuerKinder).length) {
    let geaendert = false;
    const kinder = (o.objekte || []).map((kind) => {
      const f = stilFelder(kind, fuerKinder);
      if (!f) return kind;
      geaendert = true;
      return { ...kind, ...f };
    });
    if (geaendert) erg.objekte = kinder;
  }
  return Object.keys(erg).length ? erg : null;
}

/// Gruppe aus „aendern“, die den Stil der (nicht gesperrten) Objekte ändert; null, wenn sich nichts ändert
export function stilOps(seiteId, objekte, felder) {
  const ops = [];
  for (const o of objekte) {
    if (o.gesperrt) continue;
    const f = stilFelder(o, felder);
    if (f) ops.push({ art: 'aendern', seite: seiteId, id: o.id, felder: f });
  }
  return gruppe(ops);
}

/// Gruppe aus „aendern“ mit Feldern je Objekt: fn(o) → felder oder null (gesperrte bleiben außen vor)
export function feldOps(seiteId, objekte, fn) {
  const ops = [];
  for (const o of objekte) {
    if (o.gesperrt) continue;
    const f = fn(o);
    if (f && Object.keys(f).length) ops.push({ art: 'aendern', seite: seiteId, id: o.id, felder: f });
  }
  return gruppe(ops);
}

/// gemeinsamer Wert über alle Objekte: lies(o) → Wert; liefert { wert, gemischt } (undefined zählt mit)
export function gemeinsam(objekte, lies, gleich = (a, b) => a === b) {
  let erster = true, wert, gemischt = false;
  for (const o of objekte) {
    const v = lies(o);
    if (erster) { wert = v; erster = false; } else if (!gleich(v, wert)) { gemischt = true; break; }
  }
  return { wert: gemischt ? undefined : wert, gemischt };
}

/// Operation, die die nicht gesperrten Objekte mit den Kennungen ids zu einer Gruppe zusammenfasst (sie liegt dort,
/// wo das oberste Objekt lag); Maße in der Gruppe, deren Bezug mitgruppiert wird, werden zu freien Maßen.
/// → { op, gruppe } oder null (weniger als zwei Objekte)
export function gruppiereOps(seite, ids) {
  const menge = new Set(ids);
  const liste = seite.objekte;
  const glieder = liste.filter((o) => menge.has(o.id) && !o.gesperrt && !o.versteckt);
  if (glieder.length < 2) return null;
  const drin = new Set(glieder.map((o) => o.id));
  const oben = liste.findIndex((o) => o.id === glieder[glieder.length - 1].id);
  const kinder = mitNachschlag(liste, () => glieder.map((o) => {
    const k = klon(o);
    if (k.typ === 'mass' && (drin.has(k.an) || drin.has(k.an2))) {
      const p = massPunkte(o);
      if (p) k.punkte = p.slice();
      for (const f of ['an', 'an2', 'seite', 'seite2', 'richtung']) delete k[f];
    }
    return k;
  }));
  const neu = { id: neueId(), typ: 'gruppe', objekte: kinder, stil: { farbe: 'tinte', staerke: 0.01, art: 'voll' } };
  const ops = glieder.map((o) => ({ art: 'entfernen', seite: seite.id, id: o.id }));
  ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: neu, index: oben - (glieder.length - 1) });
  return { op: { art: 'gruppe', ops }, gruppe: neu };
}

/// Operation, die die (nicht gesperrten) Gruppen unter objekte in ihre Kinder auflöst (an derselben Stelle der
/// Reihenfolge); doppelte Kennungen bekommen neue. Die Deckkraft der Gruppe geht auf die Kinder über.
/// → { op, ids: Kennungen der Kinder } oder null
export function loeseOps(seite, objekte) {
  const gruppen = objekte.filter((o) => o.typ === 'gruppe' && !o.gesperrt);
  if (!gruppen.length) return null;
  const belegt = new Set(seite.objekte.map((o) => o.id));
  const ops = [], ids = [];
  // von oben nach unten, damit die Plätze der übrigen stimmen
  const plaetze = gruppen.map((g) => ({ g, i: seite.objekte.findIndex((o) => o.id === g.id) }))
    .filter((x) => x.i >= 0).sort((a, b) => b.i - a.i);
  for (const { g, i } of plaetze) {
    ops.push({ art: 'entfernen', seite: seite.id, id: g.id });
    belegt.delete(g.id);
    const d = g.stil && typeof g.stil.deckkraft === 'number' ? g.stil.deckkraft : null;
    (g.objekte || []).forEach((kind, n) => {
      const k = klon(kind);
      if (belegt.has(k.id)) neuKennen(k);
      belegt.add(k.id);
      if (d !== null) k.stil = { ...(k.stil || {}), deckkraft: Math.round(d * (typeof k.stil?.deckkraft === 'number' ? k.stil.deckkraft : 1) * 1000) / 1000 };
      ids.push(k.id);
      ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: k, index: i + n });
    });
  }
  return { op: { art: 'gruppe', ops }, ids };
}

// ---------- Zwischenablage als Text (auch zwischen Fenstern und Tafeln) ----------

export const ABLAGE_PRAEFIX = 'geotafel-objekte:';

/// Text für die System-Zwischenablage
export function ablageText(objekte, kennung = '') {
  return ABLAGE_PRAEFIX + JSON.stringify({ format: 1, kennung, objekte });
}

/// liest Text aus der Zwischenablage → { objekte, kennung } oder null, wenn er nicht von der Geotafel stammt
export function liesAblageText(text) {
  if (typeof text !== 'string' || !text.startsWith(ABLAGE_PRAEFIX)) return null;
  try {
    const d = JSON.parse(text.slice(ABLAGE_PRAEFIX.length));
    if (!d || !Array.isArray(d.objekte)) return null;
    const objekte = d.objekte.filter((o) => o && typeof o === 'object' && typeof o.typ === 'string');
    return objekte.length ? { objekte, kennung: typeof d.kennung === 'string' ? d.kennung : '' } : null;
  } catch (e) {
    return null;
  }
}
