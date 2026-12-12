// typen-text.js – Typ Text (rein, ohne DOM).
//   text: { x, y, text, groesse (Schrifthöhe in mm), fett?, kursiv?, stil.farbe, drehung? (Bogenmaß, mathematisch
//           positiv wie am Bildschirm, um den Ankerpunkt), anker?: 'lo' (Standard: (x|y) ist die linke obere Ecke)
//           | 'mitte' ((x|y) ist die Mitte), formel? (Quelltext einer Formel – vorgesehen für den Formelsatz; solange
//           er fehlt, zeigt die Darstellung `text`) }
// Mehrere Zeilen sind durch \n getrennt, Zeilenhöhe 1,25 × Schrifthöhe. Die Breite misst kern/beschriftung.js
// (im Browser genau, sonst geschätzt).
import { registriereTyp, abbilde, zerlege } from './objekte.js';
import { textBreite } from '../kern/beschriftung.js';

export const ZEILENHOEHE = 1.25;
export const TEXT_STUFEN = [3, 4, 5, 7, 10, 14];   // Schrifthöhen der Kontextleiste in mm
export const TEXT_GROESSE = 5;

export function zeilen(o) {
  return String((o && o.text) || '').split('\n');
}

/// Breite und Höhe in mm
export function textMasse(o) {
  const z = zeilen(o);
  const g = o.groesse || TEXT_GROESSE;
  let breite = 0;
  for (const s of z) breite = Math.max(breite, textBreite(s, g, !!o.fett, !!o.kursiv));
  return { breite, hoehe: z.length * g * ZEILENHOEHE };
}

/// linke obere Ecke relativ zum Ankerpunkt (vor der Drehung)
export function textVersatz(o, m = textMasse(o)) {
  return o.anker === 'mitte' ? [-m.breite / 2, -m.hoehe / 2] : [0, 0];
}

/// Weltpunkt zu einem Punkt (lx|ly) im Textsystem (Ursprung im Anker, gedreht um drehung)
function zuWelt(o, lx, ly) {
  const w = o.drehung || 0;
  if (!w) return [o.x + lx, o.y + ly];
  const c = Math.cos(w), s = Math.sin(w);
  return [o.x + lx * c + ly * s, o.y - lx * s + ly * c];
}

function zuLokal(o, x, y) {
  const w = o.drehung || 0, dx = x - o.x, dy = y - o.y;
  if (!w) return [dx, dy];
  const c = Math.cos(w), s = Math.sin(w);
  return [dx * c - dy * s, dx * s + dy * c];
}

/// die vier Ecken des Textkastens in Weltkoordinaten
export function textEcken(o) {
  const m = textMasse(o);
  const [vx, vy] = textVersatz(o, m);
  return [[vx, vy], [vx + m.breite, vy], [vx + m.breite, vy + m.hoehe], [vx, vy + m.hoehe]].map(([a, b]) => zuWelt(o, a, b));
}

registriereTyp('text', {
  doppeltipp: true,         // Doppeltipp öffnet die eigene Bearbeitung statt der Eigenschaften
  grenzen: (o) => {
    const e = textEcken(o);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  },
  treffer: (o, x, y, tol) => {
    const m = textMasse(o);
    const [vx, vy] = textVersatz(o, m);
    const [lx, ly] = zuLokal(o, x, y);
    return lx >= vx - tol && lx <= vx + m.breite + tol && ly >= vy - tol && ly <= vy + m.hoehe + tol;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    let w = (o.drehung || 0) + z.drehung;
    w = Math.atan2(Math.sin(w), Math.cos(w));
    return { x, y, groesse: (o.groesse || TEXT_GROESSE) * z.faktor, drehung: Math.abs(w) < 1e-9 ? null : w };
  },
});
