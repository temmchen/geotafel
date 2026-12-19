// winkel.js – Konstruktionswerkzeug Winkel (Taste W): drei Punkte antippen (Schenkelpunkt – Scheitel – Schenkelpunkt)
// oder zwei Strecken/Geraden antippen (Scheitel = ihr Schnittpunkt, Schenkel in Richtung der Tippstellen).
// Ergebnis ist ein Objekt „winkel“ mit Bogen, Wert und (auf Wunsch) Namen α, β, γ …
import { zeichneWinkel } from '../ansicht/zeichner-geo.js';
import { winkelWert, naechsterWinkelName } from '../modell/typen-geo.js';
import { winkelGrad } from '../kern/zahlformat.js';
import { winkelAusLinien, gleicherPunkt } from '../kern/konstruktion.js';
import { istGeradenArt, naechsterPunkt } from '../kern/schnitt.js';
import { neueId, fangLinien } from '../modell/objekte.js';
import { konstruktionsWerkzeug, punktAblauf, objektStil, gummi, KONSTRUKTION_STIL } from './punkt.js';

const WINKEL_STIL = { ...KONSTRUKTION_STIL, stellen: 1, ueberstumpf: false, benennen: true };
const MIN_GRAD = 0.05;

const stilVon = (k) => k.stil('winkel', WINKEL_STIL);

/// gerade Linie, auf der die Tippstelle p liegt (oder null): Fang-Art 'linie' bringt sie mit; beim Mittelpunkt einer
/// Strecke oder Vieleckseite (Fang-Art 'mitte') ist es die Seite des Objekts durch diesen Punkt
function geradeLinie(p, info, k) {
  if (!info) return null;
  if (info.art === 'linie') return info.linie && istGeradenArt(info.linie) ? info.linie : null;
  if (info.art !== 'mitte' || !info.objekte || info.objekte.length !== 1) return null;
  const o = k.seite().objekte.find((x) => x.id === info.objekte[0]);
  if (!o) return null;
  for (const l of fangLinien(o)) if (istGeradenArt(l) && naechsterPunkt(l, p[0], p[1]).abstand < 1e-6) return l;
  return null;
}

function gleicheLinie(l1, l2) {
  return gleicherPunkt(l1.a, l2.a, 1e-9) && gleicherPunkt(l1.b, l2.b, 1e-9);
}

/// Winkel zu zwei Tippstellen auf zwei verschiedenen geraden Linien (oder null)
function ausLinien(p1, i1, p2, i2, k) {
  const l1 = geradeLinie(p1, i1, k), l2 = geradeLinie(p2, i2, k);
  if (!l1 || !l2 || gleicheLinie(l1, l2)) return null;
  return winkelAusLinien(l1, p1, l2, p2);
}

/// vorläufiges oder endgültiges Winkelobjekt aus { scheitel, a, b }
function winkelObjekt(w, k) {
  const st = stilVon(k);
  const o = { typ: 'winkel', scheitel: w.scheitel, a: w.a, b: w.b, stellen: st.stellen === 0 ? 0 : 1, stil: objektStil(st) };
  if (st.ueberstumpf) o.ueberstumpf = true;
  return o;
}

function fertigesObjekt(w, k) {
  const o = winkelObjekt({ scheitel: w.scheitel, a: w.a, b: w.b }, k);
  const wert = winkelWert(o);
  if (!(wert >= MIN_GRAD) || gleicherPunkt(o.a, o.scheitel, 1e-6) || gleicherPunkt(o.b, o.scheitel, 1e-6)) return [];
  o.id = neueId();
  const st = stilVon(k);
  if (st.benennen !== false || st.nurName) o.name = naechsterWinkelName(k.seite().objekte);
  if (st.nurName) o.anzeige = 'name';
  return [o];
}

/// vorläufiger Winkel zum Stand der Eingabe (oder null)
function vorlaeufig(vor, z, zInfo, infos, k) {
  if (!z) return null;
  if (vor.length === 1) {
    const w = ausLinien(vor[0], infos[0], z, zInfo, k);
    return w ? winkelObjekt(w, k) : null;
  }
  if (vor.length === 2 && !gleicherPunkt(z, vor[1], 1e-6)) return winkelObjekt({ scheitel: vor[1], a: vor[0], b: z }, k);
  return null;
}

const ablauf = punktAblauf({
  anzahl: 3,
  polar: true,
  // der zweite Schenkel wird vom Scheitel aus gemessen, sein Winkel auf Wunsch ab dem ersten Schenkel
  polarVon: (vor) => (vor.length === 2 ? vor[1] : vor[vor.length - 1]),
  polarBezug: (vor) => (vor.length === 2 ? Math.atan2(-(vor[0][1] - vor[1][1]), vor[0][0] - vor[1][0]) : null),
  fangOpt: () => ({ von: null }),
  nachPunkt(punkte, infos, e, k) {
    if (punkte.length !== 2) return undefined;
    const w = ausLinien(punkte[0], infos[0], punkte[1], infos[1], k);
    return w ? fertigesObjekt(w, k) : undefined;
  },
  mass(vor, z, e, k, zInfo, infos) {
    const o = vorlaeufig(vor, z, zInfo, infos, k);
    return o ? winkelGrad(winkelWert(o), o.stellen) : null;
  },
  vorschau(ctx, u, vor, z, e, k, zInfo, infos) {
    const o = vorlaeufig(vor, z, zInfo, infos, k);
    if (o) {
      gummi(ctx, u, o.scheitel, o.a);
      gummi(ctx, u, o.scheitel, o.b);
      zeichneWinkel(ctx, o, u);
    } else if (z) {
      gummi(ctx, u, vor[vor.length - 1], z);
    }
  },
  fertig(punkte, infos, e, k) {
    if (punkte.length < 3) return [];
    return fertigesObjekt({ scheitel: punkte[1], a: punkte[0], b: punkte[2] }, k);
  },
});

konstruktionsWerkzeug({
  id: 'winkel',
  taste: 'W',
  polar: true,
  optionen: ['farbe', 'staerke'],
  stil: WINKEL_STIL,
  ...ablauf,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'stellen', text: 'konstruieren.winkel.stellen',
      werte: [{ wert: 0, text: 'konstruieren.winkel.stellen0' }, { wert: 1, text: 'konstruieren.winkel.stellen1' }],
      lies: (k) => (stilVon(k).stellen === 0 ? 0 : 1),
      setze: (k, w) => k.setzeStil('winkel', { stellen: w === 0 ? 0 : 1 }),
    },
    {
      art: 'schalter', id: 'ueberstumpf', text: 'konstruieren.winkel.ueberstumpf',
      lies: (k) => !!stilVon(k).ueberstumpf,
      setze: (k, w) => k.setzeStil('winkel', { ueberstumpf: !!w }),
    },
    {
      art: 'schalter', id: 'benennen', text: 'konstruieren.benennen',
      lies: (k) => stilVon(k).benennen !== false,
      setze: (k, w) => k.setzeStil('winkel', { benennen: !!w }),
    },
    {
      art: 'schalter', id: 'nurName', text: 'konstruieren.winkel.nurName',
      lies: (k) => !!stilVon(k).nurName,
      setze: (k, w) => k.setzeStil('winkel', { nurName: !!w }),
    },
  ],
});
