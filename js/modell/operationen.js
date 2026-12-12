// operationen.js – jede Änderung am Dokument ist eine Operation (reines JSON). `anwenden` führt sie aus und
// liefert die Umkehr-Operation. Dasselbe Format dient für Rückgängig/Wiederholen und für die Synchronisation.
//
//   { art: 'hinzufuegen', seite, objekt, index? }      Objekt auf die Seite legen (index = Platz in der Reihenfolge)
//   { art: 'entfernen',   seite, id }
//   { art: 'aendern',     seite, id, felder }          Felder ersetzen; Wert null = Feld entfernen
//   { art: 'ordnen',      seite, id, index }           Reihenfolge (vorne/hinten)
//   { art: 'seite_neu',   seiteObj, index? }
//   { art: 'seite_entfernen', id }                     Seite wandert in den Papierkorb des Dokuments
//   { art: 'seite_aendern',   id, felder }             Papier, Tafelfarbe, Name …
//   { art: 'seite_verschieben', id, index }
//   { art: 'dok_aendern', felder }                     Titel, Maßstäbe
//   { art: 'gruppe', ops: […] }                        mehrere Operationen als ein Schritt
import { klon } from './objekte.js';

const PAPIERKORB_MAX = 30;

function seiteVon(dok, id) {
  const s = dok.seiten.find((x) => x.id === id);
  if (!s) throw new Error('Seite fehlt: ' + id);
  return s;
}

function setzeFelder(ziel, felder) {
  const alt = {};
  for (const k of Object.keys(felder)) {
    alt[k] = (k in ziel && ziel[k] !== undefined) ? klon(ziel[k]) : null;
    if (felder[k] === null || felder[k] === undefined) delete ziel[k];
    else ziel[k] = klon(felder[k]);
  }
  return alt;
}

export function anwenden(dok, op) {
  switch (op.art) {
    case 'gruppe': {
      const umkehr = [];
      try {
        for (const o of op.ops) umkehr.push(anwenden(dok, o));
      } catch (e) {
        // ganz oder gar nicht: bisherige Teilschritte zurücknehmen
        for (let i = umkehr.length - 1; i >= 0; i--) anwenden(dok, umkehr[i]);
        throw e;
      }
      return { art: 'gruppe', ops: umkehr.reverse() };
    }
    case 'hinzufuegen': {
      const s = seiteVon(dok, op.seite);
      if (s.objekte.some((o) => o.id === op.objekt.id)) throw new Error('Objekt doppelt: ' + op.objekt.id);
      const n = s.objekte.length;
      const i = (typeof op.index === 'number') ? Math.max(0, Math.min(n, op.index)) : n;
      s.objekte.splice(i, 0, klon(op.objekt));
      return { art: 'entfernen', seite: op.seite, id: op.objekt.id };
    }
    case 'entfernen': {
      const s = seiteVon(dok, op.seite);
      const i = s.objekte.findIndex((o) => o.id === op.id);
      if (i < 0) throw new Error('Objekt fehlt: ' + op.id);
      const [o] = s.objekte.splice(i, 1);
      return { art: 'hinzufuegen', seite: op.seite, objekt: o, index: i };
    }
    case 'aendern': {
      const s = seiteVon(dok, op.seite);
      const o = s.objekte.find((x) => x.id === op.id);
      if (!o) throw new Error('Objekt fehlt: ' + op.id);
      return { art: 'aendern', seite: op.seite, id: op.id, felder: setzeFelder(o, op.felder) };
    }
    case 'ordnen': {
      const s = seiteVon(dok, op.seite);
      const i = s.objekte.findIndex((o) => o.id === op.id);
      if (i < 0) throw new Error('Objekt fehlt: ' + op.id);
      const [o] = s.objekte.splice(i, 1);
      s.objekte.splice(Math.max(0, Math.min(s.objekte.length, op.index)), 0, o);
      return { art: 'ordnen', seite: op.seite, id: op.id, index: i };
    }
    case 'seite_neu': {
      const n = dok.seiten.length;
      const i = (typeof op.index === 'number') ? Math.max(0, Math.min(n, op.index)) : n;
      dok.seiten.splice(i, 0, klon(op.seiteObj));
      if (dok.papierkorb) dok.papierkorb = dok.papierkorb.filter((e) => e.seite.id !== op.seiteObj.id);
      return { art: 'seite_entfernen', id: op.seiteObj.id };
    }
    case 'seite_entfernen': {
      const i = dok.seiten.findIndex((s) => s.id === op.id);
      if (i < 0) throw new Error('Seite fehlt: ' + op.id);
      if (dok.seiten.length === 1) throw new Error('Die letzte Seite bleibt');
      const [s] = dok.seiten.splice(i, 1);
      if (!dok.papierkorb) dok.papierkorb = [];
      dok.papierkorb.push({ seite: klon(s), index: i, zeit: op.zeit || 0 });
      if (dok.papierkorb.length > PAPIERKORB_MAX) dok.papierkorb.shift();
      return { art: 'seite_neu', seiteObj: s, index: i };
    }
    case 'seite_aendern': {
      const s = seiteVon(dok, op.id);
      return { art: 'seite_aendern', id: op.id, felder: setzeFelder(s, op.felder) };
    }
    case 'seite_verschieben': {
      const i = dok.seiten.findIndex((s) => s.id === op.id);
      if (i < 0) throw new Error('Seite fehlt: ' + op.id);
      const [s] = dok.seiten.splice(i, 1);
      dok.seiten.splice(Math.max(0, Math.min(dok.seiten.length, op.index)), 0, s);
      return { art: 'seite_verschieben', id: op.id, index: i };
    }
    case 'dok_aendern':
      return { art: 'dok_aendern', felder: setzeFelder(dok, op.felder) };
    default:
      throw new Error('Unbekannte Operation: ' + op.art);
  }
}

/// Was eine Operation berührt: { seiten: Set der Seiten-IDs mit geänderten Objekten, struktur: Seitenliste/Seiteneigenschaften geändert, dok }
export function betroffen(op, ziel = { seiten: new Set(), struktur: false, dok: false }) {
  if (op.art === 'gruppe') { for (const o of op.ops) betroffen(o, ziel); return ziel; }
  if (op.art === 'dok_aendern') ziel.dok = true;
  else if (op.art.startsWith('seite_')) ziel.struktur = true;
  else ziel.seiten.add(op.seite);
  return ziel;
}

/// Seite, zu der eine Operation für den Verlauf gehört; '*' für Seitenliste und seitenübergreifende Gruppen
export function verlaufSeite(op) {
  if (op.art === 'gruppe') {
    let s = null;
    for (const o of op.ops) {
      const x = verlaufSeite(o);
      if (s === null) s = x;
      else if (s !== x) return '*';
    }
    return s === null ? '*' : s;
  }
  if (op.art === 'seite_aendern') return op.id;
  if (op.art.startsWith('seite_') || op.art === 'dok_aendern') return '*';
  return op.seite;
}
