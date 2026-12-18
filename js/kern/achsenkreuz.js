// achsenkreuz.js – Rechenkern des Achsenkreuzes (rein, ohne DOM, mit JavaScriptCore testbar).
// Ein leeres Koordinatenkreuz zum Hineinzeichnen: jede Achse linear oder logarithmisch – also linear, halblogarithmisch
// (x oder y logarithmisch) und doppeltlogarithmisch. Anders als der Funktionsgraph (kern/graph.js) trägt es keine Terme.
//
// Objekt (Weltkoordinaten in mm, y nach unten; (x|y) ist die linke obere Ecke der Zeichenfläche b × h):
//   achsenkreuz { x, y, b, h, xa: Achse, ya: Achse, gitter, funktionen?: [{ term, farbe }], punkte?: [[x, y]],
//     winkel?: 'rad' | 'grad', stil }
//   Achse { art: 'lin' | 'log', min, max, schritt, mm, name, pi? }
//     lin: min … max in Einheiten, schritt = Abstand der beschrifteten Teilstriche, mm = Länge einer Einheit
//     lin mit pi: true (Trigonometrie): min, max, schritt und mm zählen in Vielfachen von π (−2 … 2 heißt −2π … 2π,
//       schritt 0,5 heißt π/2); die Werte der Funktionen bleiben im Bogenmaß
//     log: min und max sind Zehnerpotenzen (0,01 … 1000), mm = Länge einer Dekade; schritt ohne Bedeutung
//   b und h folgen aus den Achsen (laenge) und stehen zur schnellen Prüfung der Grenzen mit im Objekt.
//   funktionen: Terme wie im Funktionsgraphen (kern/ausdruck.js; freie Buchstaben wie a, b zählen als 1), gezeichnet
//   als f, g, h, p, q, r; punkte: Messpunkte (Kreuze), aus denen das Fenster eine Ausgleichskurve rechnet.
import { zahl, MINUS } from './zahlformat.js';
import { kompiliere, NAMEN, FARBEN } from './graph.js';

export const RAND = { links: 13, rechts: 9, oben: 9, unten: 9 };   // mm um die Zeichenfläche: Zahlen, Pfeile, Namen
export const MIN_LAENGE = 20;      // mm
export const MAX_LAENGE = 3000;    // mm
export const MAX_STRICHE = 400;    // je Achse
export const ARTEN = ['linear', 'trig', 'halblogX', 'halblogY', 'doppeltlog'];
export const MAX_FUNKTIONEN = NAMEN.length;
export const MAX_PUNKTE = 500;
export const LEGENDE_ZEILE = 4.8;  // mm je Zeile der Legende unter der Zeichenfläche
export { NAMEN, FARBEN };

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
  if (roh.pi) achse.pi = true;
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
  if (art === 'trig') return { xa: { art: 'lin', pi: true, min: -2, max: 2, schritt: 0.5, mm: 25, name: 'x' }, ya: { art: 'lin', min: -2, max: 2, schritt: 1, mm: 20, name: 'y' } };
  if (art === 'halblogX') return { xa: log('x'), ya: linPos('y') };
  if (art === 'halblogY') return { xa: linPos('x'), ya: log('y') };
  if (art === 'doppeltlog') return { xa: log('x'), ya: log('y') };
  return { xa: lin('x'), ya: { ...lin('y'), min: -4, max: 4 } };
}

/// „runde“ Schrittweite (1, 2 oder 5 mal Zehnerpotenz) für etwa n Schritte über die Spanne
function runderSchritt(spanne, n) {
  const roh = spanne / n, e = Math.floor(Math.log10(roh)), m = roh / 10 ** e;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * 10 ** e;
}

/// eine lineare Achse, die die Werte umfasst: runde Grenzen und Schritte, etwa „ziel“ mm lang; der Nullpunkt kommt mit
/// aufs Blatt, wenn die Werte nahe bei ihm liegen
function achseFuer(werte, ziel, name) {
  let lo = Math.min(...werte), hi = Math.max(...werte);
  if (!(hi > lo)) { const d = Math.abs(lo) > 0 ? Math.abs(lo) * 0.5 : 1; lo -= d; hi += d; }
  if (lo > 0 && lo < 0.6 * hi) lo = 0;
  if (hi < 0 && hi > 0.6 * lo) hi = 0;
  const s = runderSchritt(hi - lo, 8);
  const glatt = (v) => Number(v.toPrecision(12));
  let min = glatt(Math.floor(lo / s + 1e-9) * s), max = glatt(Math.ceil(hi / s - 1e-9) * s);
  if (!(max > min)) max = glatt(min + s);
  return { art: 'lin', min, max, schritt: s, mm: Number((ziel / (max - min)).toPrecision(3)), name };
}

/// lineare Achsen { xa, ya }, die alle Messpunkte zeigen (für „Achsen an die Punkte anpassen“); null ohne Punkte
export function achsenFuerPunkte(punkte, namen = {}) {
  const p = pruefePunkte(punkte);
  if (!p.length) return null;
  const xa = pruefeAchse(achseFuer(p.map((q) => q[0]), 120, namen.x || 'x'));
  const ya = pruefeAchse(achseFuer(p.map((q) => q[1]), 90, namen.y || 'y'));
  return xa && ya ? { xa, ya } : null;
}

/// Art eines Achsenkreuzes aus seinen Achsen
export function artVon(o) {
  const lx = o.xa.art === 'log', ly = o.ya.art === 'log';
  return lx && ly ? 'doppeltlog' : lx ? 'halblogX' : ly ? 'halblogY' : (o.xa.pi ? 'trig' : 'linear');
}

/// bereinigte Funktionsliste [{ term, farbe }] (leere Terme fallen weg, höchstens MAX_FUNKTIONEN)
export function pruefeFunktionen(liste) {
  const aus = [];
  for (const z of Array.isArray(liste) ? liste : []) {
    const term = String((z && z.term) || '').trim().slice(0, 200);
    if (!term) continue;
    aus.push({ term, farbe: (z && FARBEN.includes(z.farbe)) ? z.farbe : FARBEN[aus.length % FARBEN.length] });
    if (aus.length >= MAX_FUNKTIONEN) break;
  }
  return aus;
}

/// bereinigte Messpunkte [[x, y]] (nur endliche Zahlen, höchstens MAX_PUNKTE)
export function pruefePunkte(liste) {
  const aus = [];
  for (const p of Array.isArray(liste) ? liste : []) {
    if (Array.isArray(p) && fin(p[0]) && fin(p[1])) aus.push([p[0], p[1]]);
    if (aus.length >= MAX_PUNKTE) break;
  }
  return aus;
}

/// neues Achsenkreuz, Mitte der Zeichenfläche bei (mx|my); opt: { art, xa, ya, gitter, funktionen, punkte, winkel };
/// null bei unbrauchbaren Achsen
export function neuesAchsenkreuz(mx, my, opt = {}) {
  const v = vorgabe(opt.art);
  const f = felder(opt.xa || v.xa, opt.ya || v.ya);
  if (!f) return null;
  return {
    typ: 'achsenkreuz', x: mx - f.b / 2, y: my - f.h / 2, ...f, gitter: opt.gitter !== false,
    funktionen: pruefeFunktionen(opt.funktionen), punkte: pruefePunkte(opt.punkte), winkel: opt.winkel === 'grad' ? 'grad' : 'rad',
    stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' },
  };
}

/// übersetzte Funktionen [{ name, term, farbe, f (x → Zahl oder null bei Fehler), fehler }]
export function uebersetzt(o) {
  const liste = pruefeFunktionen(o.funktionen);
  if (!liste.length) return [];
  const k = kompiliere({
    funktionen: liste.map((z, i) => ({ name: NAMEN[i], term: z.term, farbe: z.farbe, sichtbar: true })),
    winkel: o.winkel === 'grad' ? 'grad' : 'rad', parameter: {},
  });
  return k.fns.map((z, i) => ({ name: NAMEN[i], term: liste[i].term, farbe: liste[i].farbe, f: z.f, fehler: z.f ? null : (z.fehler || 'fehler') }));
}

/// Polylinien der Funktion f in mm: [[x0, y0, x1, y1, …], …]. Abgetastet wird gleichmäßig über die Breite (auf einer
/// logarithmischen Achse also gleichmäßig im Logarithmus); Lücken, Pole und nicht darstellbare Werte (y ≤ 0 auf einer
/// logarithmischen y-Achse) beenden eine Linie.
export function kurven(o, f, n = 0) {
  const a = abbildung(o);
  const m = n > 0 ? n : Math.max(240, Math.min(2000, Math.round(o.b * 4)));
  const aus = [];
  let akt = [], letzt = null;
  const schluss = () => { if (akt.length >= 4) aus.push(akt); akt = []; };
  const logY = o.ya.art === 'log';
  for (let i = 0; i <= m; i++) {
    const [x] = a.zuWert(o.x + o.b * i / m, o.y);
    let y;
    try { y = f(x); } catch (e) { y = NaN; }
    if (!fin(y) || (logY && !(y > 0))) { schluss(); letzt = null; continue; }
    const p = a.zuMm(x, y);
    if (!fin(p[1])) { schluss(); letzt = null; continue; }
    if (letzt && Math.abs(p[1] - letzt[1]) > 4 * o.h && (p[1] - o.y - o.h / 2) * (letzt[1] - o.y - o.h / 2) < 0) schluss();
    akt.push(p[0], Math.max(o.y - 2 * o.h, Math.min(o.y + 3 * o.h, p[1])));
    letzt = p;
  }
  schluss();
  return aus;
}

/// Höhe der Legende (mm): eine Zeile je Funktion
export function legendenHoehe(o) {
  const n = pruefeFunktionen(o.funktionen).length;
  return n ? n * LEGENDE_ZEILE + 1.5 : 0;
}

/// Umrechnung zwischen Werten und mm: zuMm(x, y) → [mx, my], zuWert(mx, my) → [x, y]; x0 … y1 = Rand der Fläche
export function abbildung(o) {
  const unten = o.y + o.h;
  const fk = (a) => (a.pi ? Math.PI : 1);
  const hin = (a, w) => (a.art === 'log' ? (Math.log10(w) - exponent(a.min)) * a.mm : (w / fk(a) - a.min) * a.mm);
  const her = (a, m) => (a.art === 'log' ? 10 ** (m / a.mm + exponent(a.min)) : (m / a.mm + a.min) * fk(a));
  return {
    x0: o.x, y0: o.y, x1: o.x + o.b, y1: unten,
    zuMm: (x, y) => [o.x + hin(o.xa, x), unten - hin(o.ya, y)],
    zuWert: (mx, my) => [her(o.xa, mx - o.x), her(o.ya, unten - my)],
  };
}

/// Linien einer Achse: [{ wert, haupt, teil? }] – haupt = beschrifteter Teilstrich (lin: jeder Schritt; log:
/// Zehnerpotenz); auf einer π-Achse ist wert das Bogenmaß und teil das Vielfache von π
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
    v = Number(v.toPrecision(12));
    aus.push(a.pi ? { wert: v * Math.PI, teil: v, haupt: true } : { wert: v, haupt: true });
  }
  return aus;
}

/// Zahl an einem Teilstrich: linear mit so vielen Stellen, wie der Schritt braucht; logarithmisch 0,01 … 10 000
/// ausgeschrieben, sonst als Zehnerpotenz (10⁵)
export function zahlText(a, wert, teil = null) {
  if (a.pi) return piText(teil === null ? wert / Math.PI : teil);
  if (a.art === 'log') {
    const e = exponent(wert);
    if (e >= -3 && e <= 4) return zahl(wert, Math.max(0, -e), { kuerzen: true });
    return '10' + String(e).split('').map((z) => HOCH[z] || '').join('');
  }
  const st = Math.max(0, Math.min(6, -Math.floor(Math.log10(a.schritt) + 1e-9)));
  const nach = (String(a.schritt).split('.')[1] || '').length;
  return zahl(wert, Math.max(st, Math.min(6, nach)), { kuerzen: true }).replace(/^-/, MINUS);
}

/// Vielfaches von π als Text: 0, π, 2π, π/2, 3π/2, −π/4 … (Nenner bis 12), sonst Dezimalzahl·π
export function piText(v) {
  if (Math.abs(v) < 1e-12) return '0';
  const vz = v < 0 ? MINUS : '';
  const b = Math.abs(v);
  for (let q = 1; q <= 12; q++) {
    const p = b * q;
    if (Math.abs(p - Math.round(p)) < 1e-9) {
      const z = Math.round(p);
      return vz + (z === 1 ? '' : String(z)) + 'π' + (q === 1 ? '' : '/' + q);
    }
  }
  return vz + zahl(b, 3, { kuerzen: true }) + 'π';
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
  // Messpunkte
  for (const p of pruefePunkte(o.punkte)) { const q = a.zuMm(p[0], p[1]); if (fin(q[0]) && fin(q[1])) aus.push([q[0], q[1], 'punkt']); }
  return aus;
}

/// Felder nach gleichmäßigem Skalieren um faktor (die Werte bleiben, die Längen wachsen) oder null
export function skaliert(o, faktor) {
  if (!(faktor > 0)) return null;
  const f = felder({ ...o.xa, mm: o.xa.mm * faktor }, { ...o.ya, mm: o.ya.mm * faktor });
  return f;
}
