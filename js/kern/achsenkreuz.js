// achsenkreuz.js – Rechenkern des Achsenkreuzes (rein, ohne DOM, mit JavaScriptCore testbar).
// Ein leeres Koordinatenkreuz zum Hineinzeichnen: jede Achse linear oder logarithmisch – also linear, halblogarithmisch
// (x oder y logarithmisch) und doppeltlogarithmisch. Anders als der Funktionsgraph (kern/graph.js) trägt es keine Terme.
//
// Objekt (Weltkoordinaten in mm, y nach unten; (x|y) ist die linke obere Ecke der Zeichenfläche b × h):
//   achsenkreuz { x, y, b, h, xa: Achse, ya: Achse, gitter, stil }
//   Achse { art: 'lin' | 'log', min, max, schritt, mm, name }
//     lin: min … max in Einheiten, schritt = Abstand der beschrifteten Teilstriche, mm = Länge einer Einheit
//     log: min und max sind Zehnerpotenzen (0,01 … 1000), mm = Länge einer Dekade; schritt ohne Bedeutung
//   b und h folgen aus den Achsen (laenge) und stehen zur schnellen Prüfung der Grenzen mit im Objekt.
import { zahl, MINUS } from './zahlformat.js';

export const RAND = { links: 13, rechts: 9, oben: 9, unten: 9 };   // mm um die Zeichenfläche: Zahlen, Pfeile, Namen
export const MIN_LAENGE = 20;      // mm
export const MAX_LAENGE = 3000;    // mm
export const MAX_STRICHE = 400;    // je Achse
export const ARTEN = ['linear', 'halblogX', 'halblogY', 'doppeltlog'];

const fin = Number.isFinite;
const HOCH = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

/// Exponent einer Zehnerpotenz (gerundet); NaN, wenn v nicht positiv ist
export function exponent(v) {
  return v > 0 && fin(v) ? Math.round(Math.log10(v)) : NaN;
}

/// Länge einer Achse in mm
export function laenge(a) {
  if (a.art === 'log') return (exponent(a.max) - exponent(a.min)) * a.mm;
  return (a.max - a.min) * a.mm;
}

/// geprüfte Achse (Zahlen bereinigt) oder null
export function pruefeAchse(roh, vorgabeName = '') {
  if (!roh) return null;
  const art = roh.art === 'log' ? 'log' : 'lin';
  const mm = Number(roh.mm);
  if (!(mm > 0) || !fin(mm)) return null;
  const name = typeof roh.name === 'string' ? roh.name.slice(0, 24) : vorgabeName;
  if (art === 'log') {
    const a = exponent(Number(roh.min)), b = exponent(Number(roh.max));
    if (!fin(a) || !fin(b) || !(b > a) || a < -12 || b > 12 || b - a > 12) return null;
    const achse = { art, min: 10 ** a, max: 10 ** b, schritt: 1, mm, name };
    const l = laenge(achse);
    return l >= MIN_LAENGE && l <= MAX_LAENGE ? achse : null;
  }
  const min = Number(roh.min), max = Number(roh.max);
  let schritt = Number(roh.schritt);
  if (!fin(min) || !fin(max) || !(max - min > 1e-9)) return null;
  if (!(schritt > 0) || !fin(schritt)) schritt = 1;
  if ((max - min) / schritt > MAX_STRICHE) return null;
  const achse = { art, min, max, schritt, mm, name };
  const l = laenge(achse);
  return l >= MIN_LAENGE && l <= MAX_LAENGE ? achse : null;
}

/// Felder { xa, ya, b, h } aus zwei Achsen oder null bei unbrauchbaren Werten
export function felder(xa, ya) {
  const x = pruefeAchse(xa, 'x'), y = pruefeAchse(ya, 'y');
  if (!x || !y) return null;
  return { xa: x, ya: y, b: laenge(x), h: laenge(y) };
}

/// Vorgaben je Art: linear (4 Quadranten, 1 Einheit ≙ 1 cm), halblogarithmisch, doppeltlogarithmisch
export function vorgabe(art = 'linear') {
  const lin = (name) => ({ art: 'lin', min: -5, max: 5, schritt: 1, mm: 10, name });
  const linPos = (name) => ({ art: 'lin', min: 0, max: 10, schritt: 1, mm: 10, name });
  const log = (name) => ({ art: 'log', min: 1, max: 1000, schritt: 1, mm: 40, name });
  if (art === 'halblogX') return { xa: log('x'), ya: linPos('y') };
  if (art === 'halblogY') return { xa: linPos('x'), ya: log('y') };
  if (art === 'doppeltlog') return { xa: log('x'), ya: log('y') };
  return { xa: lin('x'), ya: { ...lin('y'), min: -4, max: 4 } };
}

/// Art eines Achsenkreuzes aus seinen Achsen
export function artVon(o) {
  const lx = o.xa.art === 'log', ly = o.ya.art === 'log';
  return lx && ly ? 'doppeltlog' : lx ? 'halblogX' : ly ? 'halblogY' : 'linear';
}

/// neues Achsenkreuz, Mitte der Zeichenfläche bei (mx|my); opt: { art, xa, ya, gitter }; null bei unbrauchbaren Achsen
export function neuesAchsenkreuz(mx, my, opt = {}) {
  const v = vorgabe(opt.art);
  const f = felder(opt.xa || v.xa, opt.ya || v.ya);
  if (!f) return null;
  return {
    typ: 'achsenkreuz', x: mx - f.b / 2, y: my - f.h / 2, ...f, gitter: opt.gitter !== false,
    stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' },
  };
}

/// Umrechnung zwischen Werten und mm: zuMm(x, y) → [mx, my], zuWert(mx, my) → [x, y]; x0 … y1 = Rand der Fläche
export function abbildung(o) {
  const unten = o.y + o.h;
  const hin = (a, w) => (a.art === 'log' ? (Math.log10(w) - exponent(a.min)) * a.mm : (w - a.min) * a.mm);
  const her = (a, m) => (a.art === 'log' ? 10 ** (m / a.mm + exponent(a.min)) : m / a.mm + a.min);
  return {
    x0: o.x, y0: o.y, x1: o.x + o.b, y1: unten,
    zuMm: (x, y) => [o.x + hin(o.xa, x), unten - hin(o.ya, y)],
    zuWert: (mx, my) => [her(o.xa, mx - o.x), her(o.ya, unten - my)],
  };
}

/// Linien einer Achse: [{ wert, haupt }] – haupt = beschrifteter Teilstrich (lin: jeder Schritt; log: Zehnerpotenz)
export function linien(a) {
  const aus = [];
  if (a.art === 'log') {
    const e0 = exponent(a.min), e1 = exponent(a.max);
    for (let e = e0; e <= e1; e++) {
      aus.push({ wert: 10 ** e, haupt: true });
      if (e < e1) for (let m = 2; m <= 9; m++) aus.push({ wert: m * 10 ** e, haupt: false });
    }
    return aus;
  }
  const s = a.schritt;
  if (!(s > 0) || (a.max - a.min) / s > MAX_STRICHE) return aus;
  for (let i = Math.ceil(a.min / s - 1e-9); i * s <= a.max + s * 1e-9; i++) {
    let v = i * s;
    if (Math.abs(v) < s * 1e-9) v = 0;
    aus.push({ wert: Number(v.toPrecision(12)), haupt: true });
  }
  return aus;
}

/// Zahl an einem Teilstrich: linear mit so vielen Stellen, wie der Schritt braucht; logarithmisch 0,01 … 10 000
/// ausgeschrieben, sonst als Zehnerpotenz (10⁵)
export function zahlText(a, wert) {
  if (a.art === 'log') {
    const e = exponent(wert);
    if (e >= -3 && e <= 4) return zahl(wert, Math.max(0, -e), { kuerzen: true });
    return '10' + String(e).split('').map((z) => HOCH[z] || '').join('');
  }
  const st = Math.max(0, Math.min(6, -Math.floor(Math.log10(a.schritt) + 1e-9)));
  const nach = (String(a.schritt).split('.')[1] || '').length;
  return zahl(wert, Math.max(st, Math.min(6, nach)), { kuerzen: true }).replace(/^-/, MINUS);
}

/// Lage der Achsen in mm: { ay (y der x-Achse), ax (x der y-Achse), nullX, nullY } – durch die Null, wo sie im Bereich
/// liegt; sonst (und bei logarithmischer Gegenachse) am unteren bzw. linken Rand
export function achsenLage(o) {
  const a = abbildung(o);
  const nullY = o.ya.art === 'lin' && o.ya.min <= 0 && o.ya.max >= 0;   // die x-Achse liegt bei y = 0
  const nullX = o.xa.art === 'lin' && o.xa.min <= 0 && o.xa.max >= 0;   // die y-Achse liegt bei x = 0
  const ay = nullY ? o.y + o.h + o.ya.min * o.ya.mm : (o.ya.art === 'lin' && o.ya.max < 0 ? a.y0 : a.y1);
  const ax = nullX ? o.x - o.xa.min * o.xa.mm : (o.xa.art === 'lin' && o.xa.max < 0 ? a.x1 : a.x0);
  return { ax, ay, nullX, nullY };
}

/// Fangpunkte: Ecken, Ursprung und die Schnittpunkte der Gitterlinien (höchstens `max`, sonst nur die Hauptlinien)
export function fangPunkte(o, max = 600) {
  const a = abbildung(o);
  const aus = [[a.x0, a.y0, 'ende'], [a.x1, a.y0, 'ende'], [a.x1, a.y1, 'ende'], [a.x0, a.y1, 'ende']];
  const l = achsenLage(o);
  aus.push([l.ax, l.ay, 'zentrum']);
  let xs = linien(o.xa), ys = linien(o.ya);
  if (xs.length * ys.length > max) { xs = xs.filter((q) => q.haupt); ys = ys.filter((q) => q.haupt); }
  if (xs.length * ys.length > max) return aus;
  for (const px of xs) for (const py of ys) aus.push([...a.zuMm(px.wert, py.wert), 'punkt']);
  return aus;
}

/// Felder nach gleichmäßigem Skalieren um faktor (die Werte bleiben, die Längen wachsen) oder null
export function skaliert(o, faktor) {
  if (!(faktor > 0)) return null;
  const f = felder({ ...o.xa, mm: o.xa.mm * faktor }, { ...o.ya, mm: o.ya.mm * faktor });
  return f;
}
