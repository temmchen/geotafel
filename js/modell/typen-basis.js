// typen-basis.js – die Grundtypen Freihandstrich, Strecke und Text (reine Funktionen, ohne DOM).
//   strich:  { punkte: [x0, y0, x1, y1, …], druck?: [p0, p1, …], marker?: true }
//   strecke: { von: [x, y], bis: [x, y] }
//   text:    { x, y, text, groesse (Schrifthöhe in mm), fett?, kursiv? }  – (x|y) ist die linke obere Ecke
import { registriereTyp } from './objekte.js';
import { abstandPunktZug, abstandPunktStrecke, grenzenZug } from '../kern/geometrie.js';

registriereTyp('strich', {
  grenzen: (o) => grenzenZug(o.punkte),
  treffer: (o, x, y, tol) => abstandPunktZug(x, y, o.punkte) <= tol,
  verschoben: (o, dx, dy) => {
    const p = o.punkte.slice();
    for (let i = 0; i + 1 < p.length; i += 2) { p[i] += dx; p[i + 1] += dy; }
    return { punkte: p };
  },
});

registriereTyp('strecke', {
  grenzen: (o) => [Math.min(o.von[0], o.bis[0]), Math.min(o.von[1], o.bis[1]),
    Math.max(o.von[0], o.bis[0]), Math.max(o.von[1], o.bis[1])],
  treffer: (o, x, y, tol) => abstandPunktStrecke(x, y, o.von[0], o.von[1], o.bis[0], o.bis[1]) <= tol,
  verschoben: (o, dx, dy) => ({ von: [o.von[0] + dx, o.von[1] + dy], bis: [o.bis[0] + dx, o.bis[1] + dy] }),
  fangPunkte: (o) => [[o.von[0], o.von[1], 'ende'], [o.bis[0], o.bis[1], 'ende'],
    [(o.von[0] + o.bis[0]) / 2, (o.von[1] + o.bis[1]) / 2, 'mitte']],
  fangLinien: (o) => [{ art: 'strecke', a: o.von, b: o.bis }],
});

/// geschätzte Textgröße (die genaue Breite kennt nur die Darstellung; sie darf `o.breite` nachtragen)
export function textMasse(o) {
  const zeilen = String(o.text || '').split('\n');
  const g = o.groesse || 5;
  let breite = 0;
  for (const z of zeilen) breite = Math.max(breite, z.length * g * 0.55);
  return { breite: o.breite || breite, hoehe: zeilen.length * g * 1.25 };
}

registriereTyp('text', {
  grenzen: (o) => { const m = textMasse(o); return [o.x, o.y, o.x + m.breite, o.y + m.hoehe]; },
  treffer: (o, x, y, tol) => {
    const m = textMasse(o);
    return x >= o.x - tol && x <= o.x + m.breite + tol && y >= o.y - tol && y <= o.y + m.hoehe + tol;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
});
