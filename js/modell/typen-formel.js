// typen-formel.js – Objekttyp Formel (reine Funktionen, ohne DOM).
//   formel: { x, y, latex, groesse (Schriftgröße in mm = 1 em), masse?: [b, h] (Kasten in em, beim Setzen gemessen),
//             drehung? (Bogenmaß, mathematisch positiv wie am Bildschirm gesehen), stil: { farbe } }
// (x|y) ist die linke obere Ecke des ungedrehten Kastens; gedreht wird um diese Ecke.
// Fehlt `masse` (ältere Datei, fremde Quelle), fragt der Typ den Messer der Darstellung (setzeFormelMesser) und
// schätzt sonst aus der Länge des Textes.
import { registriereTyp, abbilde, zerlege } from './objekte.js';

export const FORMEL_GROESSE = 7;     // mm

let messer = null;

/// die Darstellung meldet hier, wie sie den Kasten einer Formel (in em) kennt: fn(o) → [b, h] | null
export function setzeFormelMesser(fn) { messer = fn; }

/// Kasten in em: gemessen, vom Messer oder geschätzt
export function formelEm(o) {
  if (Array.isArray(o.masse) && o.masse.length === 2 && o.masse[0] > 0 && o.masse[1] > 0) return o.masse;
  const m = messer ? messer(o) : null;
  if (m) return m;
  const n = String(o.latex || '').replace(/\\[A-Za-z]+/g, 'x').replace(/[{}_^\s]/g, '').length;
  return [Math.max(1, n * 0.6), 1.25];
}

/// Breite und Höhe in mm
export function formelMasse(o) {
  const g = o.groesse || FORMEL_GROESSE;
  const m = formelEm(o);
  return { b: m[0] * g, h: m[1] * g };
}

/// Weltpunkt eines Punktes (lx|ly) im Kasten (mm, ungedreht ab der linken oberen Ecke)
export function formelPunkt(o, lx, ly) {
  const d = o.drehung || 0;
  if (!d) return [o.x + lx, o.y + ly];
  const c = Math.cos(d), s = Math.sin(d);
  return [o.x + lx * c + ly * s, o.y - lx * s + ly * c];
}

/// Weltpunkt (x|y) → Punkt im Kasten
export function formelLokal(o, x, y) {
  const d = o.drehung || 0;
  const dx = x - o.x, dy = y - o.y;
  if (!d) return [dx, dy];
  const c = Math.cos(d), s = Math.sin(d);
  return [dx * c - dy * s, dx * s + dy * c];
}

/// die vier Ecken des (gedrehten) Kastens
export function formelEcken(o) {
  const m = formelMasse(o);
  return [formelPunkt(o, 0, 0), formelPunkt(o, m.b, 0), formelPunkt(o, m.b, m.h), formelPunkt(o, 0, m.h)];
}

function winkelNormal(w) {
  const z = Math.PI * 2;
  let r = ((w % z) + z) % z;
  if (r > Math.PI) r -= z;
  return Math.abs(r) < 1e-9 ? 0 : r;
}

registriereTyp('formel', {
  doppeltipp: true,         // Doppeltipp öffnet die eigene Bearbeitung statt der Eigenschaften
  grenzen: (o) => {
    const e = formelEcken(o);
    const xs = e.map((p) => p[0]), ys = e.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  },
  treffer: (o, x, y, tol) => {
    const m = formelMasse(o);
    const [lx, ly] = formelLokal(o, x, y);
    return lx >= -tol && lx <= m.b + tol && ly >= -tol && ly <= m.h + tol;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  // Verschieben, Drehen und gleichmäßiges Skalieren (→ groesse); Spiegeln kann eine Formel nicht
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || !(z.faktor > 0)) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    const d = winkelNormal((o.drehung || 0) + z.drehung);
    return { x, y, groesse: (o.groesse || FORMEL_GROESSE) * z.faktor, drehung: d || null };
  },
});
