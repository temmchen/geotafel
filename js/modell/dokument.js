// dokument.js – Dokument → Seiten → Objekte (reines JSON, siehe docs/ARCHITEKTUR.md).
import { neueId } from './objekte.js';
import { VERSION } from '../version.js';

export const FORMAT = 1;

export function neueSeite(felder = {}) {
  return { id: neueId(), papier: 'karo5', tafel: 'weiss', objekte: [], ...felder };
}

export function neuesDokument(titel = '', seite = {}) {
  return {
    format: FORMAT,
    app: 'geotafel',
    version: VERSION,
    id: neueId(),
    titel,
    seiten: [neueSeite(seite)],
    massstaebe: {},
    papierkorb: [],
  };
}

export function findeSeite(dok, id) {
  return dok.seiten.find((s) => s.id === id) || null;
}

export function seitenIndex(dok, id) {
  return dok.seiten.findIndex((s) => s.id === id);
}

export function findeObjekt(seite, id) {
  return seite.objekte.find((o) => o.id === id) || null;
}
