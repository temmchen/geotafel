// typen-geo.js – geometrische Objekte (reine Funktionen, ohne DOM). Welt in mm, y nach unten; Winkel und Drehungen
// im Bogenmaß, gegen den Uhrzeigersinn wie am Bildschirm gesehen.
//   punkt:      { x, y, name?, form: 'kreuz' | 'punkt' }
//   gerade:     { von: [x, y], bis: [x, y] }                    – unbegrenzt
//   halbgerade: { von: [x, y], bis: [x, y] }                    – unbegrenzt, beginnt in von
//   polygon:    { punkte: [x0, y0, x1, y1, …], geschlossen }
//   kreis:      { mitte: [x, y], r }
//   bogen:      { mitte: [x, y], r, start, ende }               – von start gegen den Uhrzeigersinn bis ende
//   ellipse:    { mitte: [x, y], rx, ry, drehung }
//   rechteck:   { x, y, b, h, drehung? }                        – (x|y) linke obere Ecke vor der Drehung um die Mitte
//   winkel:     { scheitel, a, b, ueberstumpf?, name?, stellen? (0 | 1), radius? (mm, Standard 9) }
// Geschlossene Formen (Polygon mit geschlossen, Kreis, Ellipse, Rechteck) mit stil.fuellung treffen auch im Inneren.
// Zusätzlich zu objekte.js: fangGrenzen(o) – Grenzen, in denen alle Fangpunkte liegen (Bogen: mit Mittelpunkt).
import { registriereTyp, zerlege } from './objekte.js';
import { abbildeListe, abbildePunkt, mitStil, istAehnlich, linear, richtungNach } from '../kern/transformation.js';
import {
  abstandPunktStrecke, grenzenZug, winkelBei, drehe, polygonEnthaelt, TAU,
} from '../kern/geometrie.js';
import { naechsterPunkt, linienGrenzen, punktBeiWinkel, winkelVon, bogenEnthaelt } from '../kern/schnitt.js';

const gefuellt = (o) => !!(o.stil && (o.stil.fuellung || o.stil.rand === false));   // rand false: Schraffurfläche ohne Umriss
const verschiebe = (p, dx, dy) => [p[0] + dx, p[1] + dy];

// ---------- Punkt ----------

registriereTyp('punkt', {
  grenzen: (o) => [o.x, o.y, o.x, o.y],
  treffer: (o, x, y, tol) => Math.hypot(x - o.x, y - o.y) <= tol + 1,
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  fangPunkte: (o) => [[o.x, o.y, 'punkt']],
  transformiert: (o, m) => { const [x, y] = abbildePunkt(m, [o.x, o.y]); return mitStil(o, m, { x, y }); },
});

// ---------- Gerade und Halbgerade ----------

function geradenTyp(art) {
  return {
    unbegrenzt: true,
    grenzen: (o) => [Math.min(o.von[0], o.bis[0]), Math.min(o.von[1], o.bis[1]),
      Math.max(o.von[0], o.bis[0]), Math.max(o.von[1], o.bis[1])],
    treffer: (o, x, y, tol) => naechsterPunkt({ art, a: o.von, b: o.bis }, x, y).abstand <= tol,
    verschoben: (o, dx, dy) => ({ von: verschiebe(o.von, dx, dy), bis: verschiebe(o.bis, dx, dy) }),
    fangPunkte: (o) => (art === 'halbgerade' ? [[o.von[0], o.von[1], 'ende']] : []),
    fangLinien: (o) => [{ art, a: o.von, b: o.bis }],
    transformiert: (o, m) => mitStil(o, m, { von: abbildePunkt(m, o.von), bis: abbildePunkt(m, o.bis) }),
  };
}

registriereTyp('gerade', geradenTyp('gerade'));
registriereTyp('halbgerade', geradenTyp('halbgerade'));

// ---------- Vielecke (Polygon, Rechteck) ----------

function zugTreffer(p, geschlossen, fuellung, x, y, tol) {
  const n = p.length - (p.length % 2);
  if (n < 2) return false;
  if (n === 2) return Math.hypot(x - p[0], y - p[1]) <= tol;
  if (geschlossen && fuellung && n >= 6 && polygonEnthaelt(p, x, y)) return true;
  for (let i = 0; i + 3 < n; i += 2) {
    if (abstandPunktStrecke(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= tol) return true;
  }
  return geschlossen && n >= 6 && abstandPunktStrecke(x, y, p[n - 2], p[n - 1], p[0], p[1]) <= tol;
}

function zugFangPunkte(p, geschlossen) {
  const n = p.length - (p.length % 2);
  const erg = [];
  for (let i = 0; i < n; i += 2) erg.push([p[i], p[i + 1], 'ende']);
  const seiten = geschlossen && n >= 6 ? n / 2 : n / 2 - 1;
  for (let s = 0; s < seiten; s++) {
    const i = 2 * s, j = (i + 2) % n;
    erg.push([(p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2, 'mitte']);
  }
  return erg;
}

function zugFangLinien(p, geschlossen) {
  const n = p.length - (p.length % 2);
  const erg = [];
  const seiten = geschlossen && n >= 6 ? n / 2 : n / 2 - 1;
  for (let s = 0; s < seiten; s++) {
    const i = 2 * s, j = (i + 2) % n;
    erg.push({ art: 'strecke', a: [p[i], p[i + 1]], b: [p[j], p[j + 1]] });
  }
  return erg;
}

registriereTyp('polygon', {
  grenzen: (o) => grenzenZug(o.punkte),
  treffer: (o, x, y, tol) => zugTreffer(o.punkte, o.geschlossen, gefuellt(o), x, y, tol),
  verschoben: (o, dx, dy) => {
    const p = o.punkte.slice();
    for (let i = 0; i + 1 < p.length; i += 2) { p[i] += dx; p[i + 1] += dy; }
    return { punkte: p };
  },
  fangPunkte: (o) => zugFangPunkte(o.punkte, o.geschlossen),
  fangLinien: (o) => zugFangLinien(o.punkte, o.geschlossen),
  transformiert: (o, m) => mitStil(o, m, { punkte: abbildeListe(m, o.punkte) }),
});

/// Ecken eines Rechtecks [x0, y0, …, x3, y3] (links oben, rechts oben, rechts unten, links unten vor der Drehung)
export function rechteckEcken(o) {
  const e = [o.x, o.y, o.x + o.b, o.y, o.x + o.b, o.y + o.h, o.x, o.y + o.h];
  const w = o.drehung || 0;
  if (!w) return e;
  const mx = o.x + o.b / 2, my = o.y + o.h / 2;
  for (let i = 0; i < 8; i += 2) {
    const [x, y] = drehe(e[i], e[i + 1], mx, my, w);
    e[i] = x;
    e[i + 1] = y;
  }
  return e;
}

registriereTyp('rechteck', {
  grenzen: (o) => grenzenZug(rechteckEcken(o)),
  treffer: (o, x, y, tol) => zugTreffer(rechteckEcken(o), true, gefuellt(o), x, y, tol),
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  fangPunkte: (o) => zugFangPunkte(rechteckEcken(o), true),
  fangLinien: (o) => zugFangLinien(rechteckEcken(o), true),
  // bleibt ein Rechteck, solange die Bilder seiner Achsen senkrecht aufeinander stehen (Drehung, Streckung
  // längs der Achsen); sonst (Scherung) null
  transformiert: (o, m) => {
    const w = o.drehung || 0;
    const u = linear(m, Math.cos(w), -Math.sin(w)), v = linear(m, Math.sin(w), Math.cos(w));
    const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
    if (!(lu > 0) || !(lv > 0) || Math.abs(u[0] * v[0] + u[1] * v[1]) > 1e-9 * lu * lv) return null;
    const b = o.b * lu, h = o.h * lv;
    const [mx, my] = abbildePunkt(m, [o.x + o.b / 2, o.y + o.h / 2]);
    const d = Math.atan2(-u[1], u[0]);
    return mitStil(o, m, { x: mx - b / 2, y: my - h / 2, b, h, drehung: Math.abs(d) < 1e-12 ? null : d });
  },
});

// ---------- Kreis und Bogen ----------

registriereTyp('kreis', {
  grenzen: (o) => [o.mitte[0] - o.r, o.mitte[1] - o.r, o.mitte[0] + o.r, o.mitte[1] + o.r],
  treffer: (o, x, y, tol) => {
    const d = Math.hypot(x - o.mitte[0], y - o.mitte[1]);
    return Math.abs(d - o.r) <= tol || (gefuellt(o) && d <= o.r);
  },
  verschoben: (o, dx, dy) => ({ mitte: verschiebe(o.mitte, dx, dy) }),
  fangPunkte: (o) => [[o.mitte[0], o.mitte[1], 'zentrum']],
  fangLinien: (o) => [{ art: 'kreis', m: o.mitte, r: o.r }],
  // ein Kreis bleibt ein Kreis (Maße und Fang hängen an ihm): ungleichmäßige Streckung kann er nicht
  transformiert: (o, m) => {
    if (!istAehnlich(m)) return null;
    return mitStil(o, m, { mitte: abbildePunkt(m, o.mitte), r: o.r * zerlege(m).faktor });
  },
});

const bogenLinie = (o) => ({ art: 'bogen', m: o.mitte, r: o.r, start: o.start, ende: o.ende });

registriereTyp('bogen', {
  grenzen: (o) => linienGrenzen(bogenLinie(o)),
  fangGrenzen: (o) => {
    const g = linienGrenzen(bogenLinie(o));
    return [Math.min(g[0], o.mitte[0]), Math.min(g[1], o.mitte[1]), Math.max(g[2], o.mitte[0]), Math.max(g[3], o.mitte[1])];
  },
  treffer: (o, x, y, tol) => naechsterPunkt(bogenLinie(o), x, y).abstand <= tol,
  verschoben: (o, dx, dy) => ({ mitte: verschiebe(o.mitte, dx, dy) }),
  fangPunkte: (o) => {
    const s = punktBeiWinkel(o.mitte, o.r, o.start), e = punktBeiWinkel(o.mitte, o.r, o.ende);
    const m = punktBeiWinkel(o.mitte, o.r, (o.start + o.ende) / 2);
    const erg = [[o.mitte[0], o.mitte[1], 'zentrum']];
    if (o.ende - o.start < TAU - 1e-9) erg.push([s[0], s[1], 'ende'], [e[0], e[1], 'ende'], [m[0], m[1], 'mitte']);
    return erg;
  },
  fangLinien: (o) => [bogenLinie(o)],
  // nur Ähnlichkeiten; gespiegelt läuft der Bogen vom Bild des Endes aus
  transformiert: (o, m) => {
    if (!istAehnlich(m)) return null;
    const z = zerlege(m), spanne = o.ende - o.start;
    const w = z.spiegel ? o.ende : o.start;
    const start = richtungNach(m, Math.cos(w), -Math.sin(w));
    return mitStil(o, m, { mitte: abbildePunkt(m, o.mitte), r: o.r * z.faktor, start, ende: start + spanne });
  },
});

// ---------- Ellipse ----------

/// Scheitel der Ellipse (Hauptachse, dann Nebenachse) als [[x, y], …]
export function ellipsenScheitel(o) {
  const [mx, my] = o.mitte, w = o.drehung || 0;
  return [[mx + o.rx, my], [mx - o.rx, my], [mx, my - o.ry], [mx, my + o.ry]]
    .map(([x, y]) => drehe(x, y, mx, my, w));
}

/// Lage von (x|y) im Achsensystem der Ellipse (u nach rechts, v nach oben)
function ellipsenLokal(o, x, y) {
  const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
  const dx = x - o.mitte[0], dy = -(y - o.mitte[1]);
  return [dx * c + dy * s, -dx * s + dy * c];
}

registriereTyp('ellipse', {
  grenzen: (o) => {
    const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
    const hx = Math.hypot(o.rx * c, o.ry * s), hy = Math.hypot(o.rx * s, o.ry * c);
    return [o.mitte[0] - hx, o.mitte[1] - hy, o.mitte[0] + hx, o.mitte[1] + hy];
  },
  treffer: (o, x, y, tol) => {
    const [u, v] = ellipsenLokal(o, x, y);
    const rx = Math.max(o.rx, 1e-9), ry = Math.max(o.ry, 1e-9);
    const f = (u / rx) ** 2 + (v / ry) ** 2 - 1;
    if (f <= 0 && gefuellt(o)) return true;
    const gx = 2 * u / (rx * rx), gy = 2 * v / (ry * ry), gl = Math.hypot(gx, gy);
    // Abstand näherungsweise |f| / |∇f| (genau genug für den Spielraum eines Treffers)
    const d = gl === 0 ? Math.min(rx, ry) : Math.abs(f) / gl;
    return d <= tol;
  },
  verschoben: (o, dx, dy) => ({ mitte: verschiebe(o.mitte, dx, dy) }),
  fangPunkte: (o) => [[o.mitte[0], o.mitte[1], 'zentrum'], ...ellipsenScheitel(o).map(([x, y]) => [x, y, 'punkt'])],
  // das Bild einer Ellipse ist wieder eine Ellipse: Halbachsen und Lage aus den Eigenwerten von A·Aᵀ
  transformiert: (o, m) => {
    const w = o.drehung || 0;
    const p = linear(m, o.rx * Math.cos(w), -o.rx * Math.sin(w));      // Bild der Hauptachse
    const q = linear(m, o.ry * Math.sin(w), o.ry * Math.cos(w));       // Bild der Nebenachse
    const s00 = p[0] * p[0] + q[0] * q[0], s11 = p[1] * p[1] + q[1] * q[1], s01 = p[0] * p[1] + q[0] * q[1];
    const spur = (s00 + s11) / 2, diff = Math.hypot((s00 - s11) / 2, s01);
    const rx = Math.sqrt(Math.max(0, spur + diff)), ry = Math.sqrt(Math.max(0, spur - diff));
    if (!(rx > 0) || !(ry > 0)) return null;
    const theta = 0.5 * Math.atan2(2 * s01, s00 - s11);                 // Richtung der Hauptachse am Bildschirm
    const d = -theta;
    return mitStil(o, m, { mitte: abbildePunkt(m, o.mitte), rx, ry, drehung: Math.abs(d) < 1e-12 ? 0 : d });
  },
});

// ---------- Winkel ----------

/// Wert des Winkels in Grad (ohne ueberstumpf ≤ 180°, mit ueberstumpf ≥ 180°)
export function winkelWert(o) {
  const w = winkelBei(o.scheitel, o.a, o.b);
  const klein = Math.min(w, 360 - w);
  return o.ueberstumpf ? 360 - klein : klein;
}

/// gezeigter Bogen im Bogenmaß: von start gegen den Uhrzeigersinn bis ende
export function winkelBogen(o) {
  const w = winkelBei(o.scheitel, o.a, o.b);
  const vonA = o.ueberstumpf ? w >= 180 : w <= 180;   // läuft der gezeigte Winkel von a nach b?
  const p = vonA ? o.a : o.b;
  const start = winkelVon(o.scheitel[0], o.scheitel[1], p[0], p[1]);
  return { start, ende: start + winkelWert(o) * Math.PI / 180 };
}

export function istRechterWinkel(o) {
  return Math.abs(winkelWert(o) - 90) < 0.05;
}

export const WINKEL_RADIUS = 9;
export const WINKEL_TEXT = 4;        // Schrifthöhe der Beschriftung in mm

/// Lage der Beschriftung: Mitte { x, y } auf der Winkelhalbierenden außerhalb des Bogens, Breite b und Höhe h (mm).
/// breite: gemessene Textbreite (die Darstellung kennt sie); ohne Angabe geschätzt
export function winkelBeschriftung(o, breite) {
  const r = o.radius || WINKEL_RADIUS, h = WINKEL_TEXT;
  const zeichen = (o.name ? String(o.name).length + 3 : 0) + (o.stellen === 0 ? 3 : 5);
  const b = breite > 0 ? breite : zeichen * h * 0.55;
  const { start, ende } = winkelBogen(o);
  const mitte = (start + ende) / 2;
  const abstand = r + 1.5 + Math.abs(Math.cos(mitte)) * b / 2 + Math.abs(Math.sin(mitte)) * h / 2;
  const [x, y] = punktBeiWinkel(o.scheitel, abstand, mitte);
  return { x, y, b, h };
}

registriereTyp('winkel', {
  // Bogen samt Beschriftung (großzügig, die gemessene Textbreite kann von der Schätzung abweichen)
  grenzen: (o) => {
    const r = o.radius || WINKEL_RADIUS, l = winkelBeschriftung(o);
    const [sx, sy] = o.scheitel, rb = l.b * 0.65, rh = l.h * 0.65;
    return [Math.min(sx - r, l.x - rb), Math.min(sy - r, l.y - rh), Math.max(sx + r, l.x + rb), Math.max(sy + r, l.y + rh)];
  },
  treffer: (o, x, y, tol) => {
    const r = o.radius || WINKEL_RADIUS;
    const d = Math.hypot(x - o.scheitel[0], y - o.scheitel[1]);
    if (d <= r + tol && bogenEnthaelt(winkelBogen(o), winkelVon(o.scheitel[0], o.scheitel[1], x, y))) return true;
    const l = winkelBeschriftung(o);
    return Math.abs(x - l.x) <= l.b / 2 + tol && Math.abs(y - l.y) <= l.h / 2 + tol;
  },
  verschoben: (o, dx, dy) => ({
    scheitel: verschiebe(o.scheitel, dx, dy), a: verschiebe(o.a, dx, dy), b: verschiebe(o.b, dx, dy),
  }),
  // Punkte abbilden; gespiegelt tauschen die Schenkel, damit derselbe Winkel gezeigt wird
  transformiert: (o, m) => {
    const z = zerlege(m);
    const a = abbildePunkt(m, o.a), b = abbildePunkt(m, o.b);
    const felder = { scheitel: abbildePunkt(m, o.scheitel), a: z.spiegel ? b : a, b: z.spiegel ? a : b };
    if (Math.abs(z.faktor - 1) > 1e-9) felder.radius = (o.radius || WINKEL_RADIUS) * z.faktor;
    return mitStil(o, m, felder);
  },
});

// ---------- Namen ----------

/// erster noch nicht vergebener Punktname: A … Z, dann A1 … Z1, A2 …
export function naechsterPunktName(objekte) {
  const belegt = new Set();
  for (const o of objekte) if (o.typ === 'punkt' && o.name) belegt.add(o.name);
  for (let runde = 0; ; runde++) {
    for (let i = 0; i < 26; i++) {
      const n = String.fromCharCode(65 + i) + (runde ? runde : '');
      if (!belegt.has(n)) return n;
    }
  }
}

export const WINKEL_NAMEN = ['α', 'β', 'γ', 'δ', 'ε', 'φ', 'ψ', 'ω', 'μ', 'ν', 'ρ', 'σ', 'τ'];

/// erster noch nicht vergebener Winkelname: α, β, γ, δ, ε, φ, …, dann α1, β1 …
export function naechsterWinkelName(objekte) {
  const belegt = new Set();
  for (const o of objekte) if (o.typ === 'winkel' && o.name) belegt.add(o.name);
  for (let runde = 0; ; runde++) {
    for (const g of WINKEL_NAMEN) {
      const n = g + (runde ? runde : '');
      if (!belegt.has(n)) return n;
    }
  }
}
