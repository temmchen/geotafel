// flaeche.js – geschlossene Flächen für die Schraffur (rein, ohne DOM).
//   istFlaeche(o)            → true für Vieleck (geschlossen, ab drei Ecken), Rechteck, Kreis, Ellipse
//   punktInFlaeche(o, x, y)  → liegt der Punkt in der Fläche?
//   flaecheBei(objekte, x, y) → oberste sichtbare, nicht gesperrte Fläche unter dem Punkt; bei mehreren die kleinste
//   flaechenInhalt(o)        → Inhalt in mm² (für die Wahl der kleinsten)
import { polygonEnthaelt } from './geometrie.js';
import { rechteckEcken } from '../modell/typen-geo.js';

export function istFlaeche(o) {
  if (!o) return false;
  if (o.typ === 'polygon') return !!o.geschlossen && Array.isArray(o.punkte) && o.punkte.length >= 6;
  if (o.typ === 'rechteck') return o.b > 0 && o.h > 0;
  if (o.typ === 'kreis') return o.r > 0;
  if (o.typ === 'ellipse') return o.rx > 0 && o.ry > 0;
  return false;
}

export function punktInFlaeche(o, x, y) {
  if (!istFlaeche(o)) return false;
  if (o.typ === 'polygon') return polygonEnthaelt(o.punkte, x, y);
  if (o.typ === 'rechteck') return polygonEnthaelt(rechteckEcken(o), x, y);
  if (o.typ === 'kreis') return Math.hypot(x - o.mitte[0], y - o.mitte[1]) <= o.r;
  // Ellipse: in ihr eigenes Achsensystem drehen (drehung mathematisch positiv wie am Bildschirm gesehen)
  const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
  const dx = x - o.mitte[0], dy = y - o.mitte[1];
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return (lx * lx) / (o.rx * o.rx) + (ly * ly) / (o.ry * o.ry) <= 1;
}

export function flaechenInhalt(o) {
  if (o.typ === 'kreis') return Math.PI * o.r * o.r;
  if (o.typ === 'ellipse') return Math.PI * o.rx * o.ry;
  if (o.typ === 'rechteck') return Math.abs(o.b * o.h);
  const p = o.punkte || [];
  let a = 0;
  for (let i = 0, n = p.length; i + 1 < n; i += 2) {
    const j = (i + 2) % n;
    a += p[i] * p[j + 1] - p[j] * p[i + 1];
  }
  return Math.abs(a) / 2;
}

export function flaecheBei(objekte, x, y) {
  let best = null, inhalt = Infinity;
  for (const o of objekte || []) {
    if (o.versteckt || o.gesperrt || !punktInFlaeche(o, x, y)) continue;
    const a = flaechenInhalt(o);
    if (a <= inhalt) { best = o; inhalt = a; }
  }
  return best;
}
