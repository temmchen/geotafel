// typen-basis.js – die Grundtypen Freihandstrich und Strecke (reine Funktionen, ohne DOM); der Typ Text steht in
// typen-text.js und wird von hier mitgeladen.
//   strich:  { punkte: [x0, y0, x1, y1, …], druck?: [p0, p1, …], marker?: true }
//   strecke: { von: [x, y], bis: [x, y] }
import { registriereTyp, zerlege } from './objekte.js';
import { abbildeListe, abbildePunkt, mitStil, istAehnlich } from '../kern/transformation.js';
import './typen-text.js';
import { abstandPunktZug, abstandPunktStrecke, grenzenZug } from '../kern/geometrie.js';

registriereTyp('strich', {
  grenzen: (o) => grenzenZug(o.punkte),
  treffer: (o, x, y, tol) => abstandPunktZug(x, y, o.punkte) <= tol,
  verschoben: (o, dx, dy) => {
    const p = o.punkte.slice();
    for (let i = 0; i + 1 < p.length; i += 2) { p[i] += dx; p[i + 1] += dy; }
    return { punkte: p };
  },
  // Druckwerte bleiben, die Strichstärke skaliert mit
  transformiert: (o, m) => mitStil(o, m, { punkte: abbildeListe(m, o.punkte) }),
});

registriereTyp('strecke', {
  grenzen: (o) => [Math.min(o.von[0], o.bis[0]), Math.min(o.von[1], o.bis[1]),
    Math.max(o.von[0], o.bis[0]), Math.max(o.von[1], o.bis[1])],
  treffer: (o, x, y, tol) => abstandPunktStrecke(x, y, o.von[0], o.von[1], o.bis[0], o.bis[1]) <= tol,
  verschoben: (o, dx, dy) => ({ von: [o.von[0] + dx, o.von[1] + dy], bis: [o.bis[0] + dx, o.bis[1] + dy] }),
  fangPunkte: (o) => [[o.von[0], o.von[1], 'ende'], [o.bis[0], o.bis[1], 'ende'],
    [(o.von[0] + o.bis[0]) / 2, (o.von[1] + o.bis[1]) / 2, 'mitte']],
  fangLinien: (o) => [{ art: 'strecke', a: o.von, b: o.bis }],
  transformiert: (o, m) => mitStil(o, m, { von: abbildePunkt(m, o.von), bis: abbildePunkt(m, o.bis) }),
});

export { textMasse } from './typen-text.js';
