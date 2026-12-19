// polar.js – reine Rechnung der Polar-Eingabe (Länge und Winkel), ohne DOM; Bedienung in js/eingabe/polar.js.
import { liesZahl } from './zahlformat.js';

const GRAD = Math.PI / 180;

/// Punkt im Abstand l (mm) von `von` unter dem Winkel w (Grad, gegen den Uhrzeigersinn wie am Bildschirm gesehen),
/// gezählt ab der Richtung bezug (Bogenmaß); uhr = true zählt im Uhrzeigersinn
export function polarPunkt(von, l, w, bezug = 0, uhr = false) {
  const r = (bezug || 0) + (uhr ? -1 : 1) * w * GRAD;
  const x = von[0] + l * Math.cos(r), y = von[1] - l * Math.sin(r);
  return [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6];
}

/// Länge (mm) und Winkel (Grad, 0 ≤ w < 360, ab bezug) der Strecke von → p
export function polarWerte(von, p, bezug = 0, uhr = false) {
  const l = Math.hypot(p[0] - von[0], p[1] - von[1]);
  if (l === 0) return { l: 0, w: 0 };
  let w = (Math.atan2(-(p[1] - von[1]), p[0] - von[0]) - (bezug || 0)) / GRAD;
  if (uhr) w = -w;
  w = ((w % 360) + 360) % 360;
  if (w > 359.9995) w = 0;
  return { l, w };
}

/// liest eine Eingabe: „5“, „5,2“, „5<30“, „@5<30“, „<30“ → { l (mm) | null, w (Grad) | null }; Länge in cm
export function liesPolar(text) {
  const s = String(text == null ? '' : text).replace(/@/g, '').trim();
  const erg = { l: null, w: null };
  if (!s) return erg;
  const teile = s.split('<');
  const a = teile[0].trim(), b = teile.length > 1 ? teile[1].replace(/°/g, '').trim() : '';
  // Länge in cm, höchstens 5 m
  if (a) { const v = liesZahl(a); if (Number.isFinite(v) && v >= 0 && v <= 500) erg.l = v * 10; }
  if (b) { const v = liesZahl(b); if (Number.isFinite(v)) erg.w = v; }
  return erg;
}
