// typen-abdeckung.js – Objekttyp „abdeckung“ (Rollo oder Vorhang), der Teile der Seite verdeckt und sich Schritt für
// Schritt aufdecken lässt. Das Objekt gehört zum Dokument (bleibt nach dem Neuladen), erscheint aber nie im Export.
//   abdeckung: { x, y, b, h, art: 'rollo' | 'vorhang', ab: 'oben' | 'unten' | 'links' | 'rechts' | 'mitte',
//                offen (mm aufgedeckt), schritte (Streifen), stil: { farbe, staerke, art } }
// Rechnungen: js/kern/abdeckung.js; Zeichner: js/ansicht/zeichner-abdeckung.js.
import { registriereTyp } from './objekte.js';
import { mitStil } from '../kern/transformation.js';
import { trifft, laenge } from '../kern/abdeckung.js';

registriereTyp('abdeckung', {
  grenzen: (o) => [o.x, o.y, o.x + o.b, o.y + o.h],
  // nur der noch verdeckte Teil und die wandernde Kante lassen sich treffen
  treffer: (o, x, y, tol) => trifft(o, x, y, tol),
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  // bleibt achsenparallel: Verschieben und Strecken längs der Achsen (keine Drehung, keine Scherung)
  transformiert: (o, m) => {
    if (Math.abs(m[1]) > 1e-9 || Math.abs(m[2]) > 1e-9 || !(m[0] > 0) || !(m[3] > 0)) return null;
    const waag = o.ab === 'links' || o.ab === 'rechts' || o.ab === 'mitte';
    const f = waag ? m[0] : m[3];
    const l = laenge(o);
    return mitStil(o, m, {
      x: m[0] * o.x + m[4], y: m[3] * o.y + m[5], b: o.b * m[0], h: o.h * m[3],
      offen: Math.min(l * f, (o.offen || 0) * f),
    });
  },
});
