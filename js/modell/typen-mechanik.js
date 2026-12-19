// typen-mechanik.js – Typ Mechanik (rein, ohne DOM): Elemente der Technischen Mechanik, die von Punkt zu Punkt
// reichen. Lager, Momente und andere Zeichen fester Größe sind Schaltzeichen aus js/kern/symbolbib.js.
//   mechanik: { art, von: [x, y], bis: [x, y], hoehe? (mm), stil }
//   art: 'balken' (dicke Linie) | 'traeger' (Rechteck, hoehe = Bauhöhe) | 'stab' (Gelenke an beiden Enden) | 'seil'
//        | 'feder' | 'daempfer' | 'streckenlast' | 'dreieckslast' (wächst von 0 bei von auf hoehe bei bis)
//        | 'boden' (Linie mit Schraffur) | 'wirkungslinie' (gestrichelt) | 'mittellinie' (Strich-Punkt)
// Lasten stehen links der Richtung von → bis (von links nach rechts gezeichnet: über dem Balken, Pfeile nach unten);
// die Schraffur des Bodens liegt rechts der Richtung (von links nach rechts gezeichnet: darunter).
//   MECH_STRECKEN, mechanikBand(o) → [oben, unten] (mm quer zur Achse, oben negativ), mechanikHoehe(o)
import { registriereTyp, zerlege } from './objekte.js';
import { abbildePunkt, mitStil } from '../kern/transformation.js';

export const MECH_STRECKEN = ['balken', 'traeger', 'stab', 'seil', 'feder', 'daempfer', 'streckenlast', 'dreieckslast', 'boden', 'wirkungslinie', 'mittellinie'];
export const MECH_HOEHE = { traeger: 4, streckenlast: 10, dreieckslast: 10 };

export function mechanikHoehe(o) {
  return o.hoehe > 0 ? o.hoehe : (MECH_HOEHE[o.art] || 0);
}

/// Ausdehnung quer zur Achse: [links der Richtung (negativ), rechts der Richtung] in mm
export function mechanikBand(o) {
  const h = mechanikHoehe(o);
  switch (o.art) {
    case 'traeger': return [-h / 2, h / 2];
    case 'streckenlast': case 'dreieckslast': return [-h, 0];
    case 'feder': return [-2.4, 2.4];
    case 'daempfer': return [-2.6, 2.6];
    case 'boden': return [0, 2.4];
    case 'stab': return [-1.1, 1.1];
    case 'balken': return [-0.9, 0.9];
    default: return [0, 0];
  }
}

/// lokale Koordinaten: Länge l, Einheitsvektor (ex|ey) entlang der Achse; quer dazu (−ey|ex) (rechts der Richtung)
export function mechanikAchse(o) {
  const dx = o.bis[0] - o.von[0], dy = o.bis[1] - o.von[1];
  const l = Math.hypot(dx, dy);
  return l > 0 ? { l, ex: dx / l, ey: dy / l } : { l: 0, ex: 1, ey: 0 };
}

function ecken(o) {
  const { l, ex, ey } = mechanikAchse(o);
  const [a, b] = mechanikBand(o);
  const p = (s, q) => [o.von[0] + ex * s - ey * q, o.von[1] + ey * s + ex * q];
  return [p(0, a), p(l, a), p(l, b), p(0, b)];
}

registriereTyp('mechanik', {
  grenzen: (o) => {
    const e = ecken(o);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  },
  treffer: (o, x, y, tol) => {
    const { l, ex, ey } = mechanikAchse(o);
    const dx = x - o.von[0], dy = y - o.von[1];
    const s = dx * ex + dy * ey, q = -dx * ey + dy * ex;
    const [a, b] = mechanikBand(o);
    return s >= -tol && s <= l + tol && q >= a - tol && q <= b + tol;
  },
  verschoben: (o, dx, dy) => ({ von: [o.von[0] + dx, o.von[1] + dy], bis: [o.bis[0] + dx, o.bis[1] + dy] }),
  fangPunkte: (o) => [[o.von[0], o.von[1], 'ende'], [o.bis[0], o.bis[1], 'ende'],
    [(o.von[0] + o.bis[0]) / 2, (o.von[1] + o.bis[1]) / 2, 'mitte']],
  fangLinien: (o) => [{ art: 'strecke', a: o.von, b: o.bis }],
  transformiert: (o, m) => {
    const z = zerlege(m);
    // eine Spiegelung vertauscht die Seiten: Anfang und Ende tauschen, damit Last und Schraffur auf ihrer Seite bleiben
    const von = abbildePunkt(m, o.von), bis = abbildePunkt(m, o.bis);
    const felder = z.spiegel ? { von: bis, bis: von } : { von, bis };
    if (o.hoehe > 0) felder.hoehe = Math.round(o.hoehe * z.faktor * 1000) / 1000;
    return mitStil(o, m, felder);
  },
});
