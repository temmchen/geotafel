// koerper-hilfe.js – gemeinsame Hilfen von Werkzeug und Fenster „Körper“ (F12): Standardstil, gewählte Körper,
// Körper unter dem Zeiger, neues Körperobjekt.
import { neueId, treffer } from '../modell/objekte.js';
import '../modell/typen-koerper.js';
import { ARTEN, STANDARD_MASSE, standardDreh } from '../kern/koerper.js';

export const KOERPER_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', koerper: 'wuerfel', ansicht: 'frei' };
const TIPP_PX = 8;
const TIPP_FINGER_PX = 14;

export const stilVon = (k) => k.stil('koerper', KOERPER_STIL);

/// gewählte Körper in der Reihenfolge der Auswahl
export function gewaehlteKoerper(k) {
  const liste = k.seite().objekte;
  const erg = [];
  for (const id of k.zustand.auswahl) {
    const o = liste.find((x) => x.id === id);
    if (o && o.typ === 'koerper' && !o.versteckt) erg.push(o);
  }
  return erg;
}

/// oberster Körper unter dem Zeiger
export function koerperBei(k, e) {
  const tol = (e.art === 'finger' ? TIPP_FINGER_PX : TIPP_PX) / k.kamera.massstab;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ === 'koerper' && !o.versteckt && treffer(o, e.x, e.y, tol)) return o;
  }
  return null;
}

/// neues Körperobjekt mit Standardmaßen an der Stelle (x|y); felder überschreiben
export function neuerKoerper(k, x, y, felder = {}) {
  const st = stilVon(k);
  const art = ARTEN.includes(felder.art) ? felder.art : (ARTEN.includes(st.koerper) ? st.koerper : 'wuerfel');
  return {
    id: neueId(), typ: 'koerper', x, y, art, masse: { ...STANDARD_MASSE[art] },
    ansicht: st.ansicht === 'schraeg' ? 'schraeg' : 'frei', dreh: standardDreh(art),
    stil: { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: st.art || 'voll' },
    ...felder,
  };
}

const GRAD_JE_PIXEL = 0.5;
const rund1 = (w) => Math.round(w * 10) / 10;

/// Drehung [ψ, ε] nach dem Ziehen um (dx|dy) Pixel: nach rechts ziehen dreht den Körper nach rechts, nach unten
/// kippt seine Oberseite zum Betrachter; Neigung auf ±90° begrenzt, Drehung in (−180°, 180°]
export function gedreht(dreh0, dx, dy) {
  let psi = dreh0[0] - dx * GRAD_JE_PIXEL;
  psi = ((psi + 180) % 360 + 360) % 360 - 180;
  const eps = Math.min(90, Math.max(-90, dreh0[1] + dy * GRAD_JE_PIXEL));
  return [rund1(psi), rund1(eps)];
}
