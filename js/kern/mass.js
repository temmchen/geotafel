// mass.js – Rechnungen der Bemaßung (rein, ohne DOM): Geometrie aus dem Bezugsobjekt, Wert, Maßtext und Lage aller
// Teile (Maßlinie, Maßhilfslinien, Maßpfeile, Maßbogen, Maßzahl). Welt in mm, y nach unten.
// Kanonische Punkte je Art (so stehen sie auch als Rückfall im Objekt, Feld `punkte`):
//   'laenge'                  [x1, y1, x2, y2]               die bemaßte Strecke
//   'radius' | 'durchmesser'  [mx, my, r]                    Kreis (Richtung der Maßlinie: Feld `winkel`)
//   'winkel'                  [sx, sy, ax, ay, bx, by]       Scheitel, je ein Punkt auf den beiden Schenkeln
import { fangLinien } from '../modell/objekte.js';
import { istGeradenArt, punktBeiWinkel, winkelVon, linienGrenzen, naechsterPunkt } from './schnitt.js';
import { winkelBei, abstandPunktStrecke } from './geometrie.js';
import { winkelAusLinien } from './hilfskonstruktion.js';
import { mitEinheit, winkelGrad } from './zahlformat.js';

export const MASS_ARTEN = ['laenge', 'radius', 'durchmesser', 'winkel'];
export const MASS_TEXT = 3.5;        // Schrifthöhe der Maßzahl in mm
export const PFEIL_LAENGE = 3;       // mm
export const PFEIL_BREITE = 0.55;    // halbe Breite der Pfeilspitze in mm (schlank, etwa 1 : 3)
export const VERSATZ = 8;            // mm, Standardabstand der Maßlinie
export const WINKEL_RADIUS = 12;     // mm, Standardradius des Maßbogens
const UEBERSTAND = 1.5;              // mm, so weit ragt die Maßhilfslinie über die Maßlinie hinaus
const LUECKE = 0.8;                  // mm, Abstand der Maßhilfslinie vom Objekt und der Maßzahl von der Linie

// ---------- Geometrie aus dem Bezug ----------

/// Linie (schnitt.js) des Bezugsobjekts: seite = Index der Seite bei Polygon und Rechteck
export function bezugsLinie(bezug, seite = 0) {
  if (!bezug) return null;
  const l = fangLinien(bezug) || [];
  return l[seite || 0] || null;
}

/// kanonische Punkte aus den Bezugsobjekten; null, wenn der Bezug fehlt oder nicht passt
export function punkteAusBezug(o, bezug, bezug2 = null) {
  if (!bezug) return null;
  if (o.art === 'laenge') {
    const l = bezugsLinie(bezug, o.seite);
    if (!l || l.art !== 'strecke') return null;
    return [l.a[0], l.a[1], l.b[0], l.b[1]];
  }
  if (o.art === 'radius' || o.art === 'durchmesser') {
    const l = (fangLinien(bezug) || []).find((x) => x.art === 'kreis' || x.art === 'bogen');
    if (!l) return null;
    return [l.m[0], l.m[1], l.r];
  }
  if (o.art === 'winkel') {
    const l1 = bezugsLinie(bezug, o.seite), l2 = bezugsLinie(bezug2, o.seite2);
    if (!l1 || !l2 || !istGeradenArt(l1) || !istGeradenArt(l2)) return null;
    const w = winkelAusLinien(l1, l2, null, null, o.richtung || [1, 1]);
    if (!w) return null;
    // Schenkelpunkte so weit außen wie das Ende der Linie (für die Maßhilfslinien)
    const weit = (l, a) => {
      const u = [a[0] - w.s[0], a[1] - w.s[1]];
      let m = 1;
      for (const p of [l.a, l.b]) m = Math.max(m, (p[0] - w.s[0]) * u[0] + (p[1] - w.s[1]) * u[1]);
      if (l.art !== 'strecke') m = Math.max(m, 1e4);   // Gerade, Halbgerade: kein Ende
      return [w.s[0] + u[0] * m, w.s[1] + u[1] * m];
    };
    const a = weit(l1, w.a), b = weit(l2, w.b);
    return [w.s[0], w.s[1], a[0], a[1], b[0], b[1]];
  }
  return null;
}

// ---------- Wert und Text ----------

/// Spanne des Maßbogens im Bogenmaß: { start, ende } (gegen den Uhrzeigersinn, höchstens π)
export function winkelSpanne(p) {
  const s = [p[0], p[1]], a = [p[2], p[3]], b = [p[4], p[5]];
  const w = winkelBei(s, a, b);
  if (w <= 180) {
    const start = winkelVon(s[0], s[1], a[0], a[1]);
    return { start, ende: start + w * Math.PI / 180, grad: w };
  }
  const start = winkelVon(s[0], s[1], b[0], b[1]);
  return { start, ende: start + (360 - w) * Math.PI / 180, grad: 360 - w };
}

/// Wert des Maßes: Länge in mm (laenge, radius, durchmesser) bzw. Winkel in Grad
export function massWert(art, p) {
  if (!p) return NaN;
  if (art === 'laenge') return Math.hypot(p[2] - p[0], p[3] - p[1]);
  if (art === 'radius') return p[2];
  if (art === 'durchmesser') return 2 * p[2];
  if (art === 'winkel') return winkelSpanne(p).grad;
  return NaN;
}

/// Maßtext → { zeichen, wert }: zeichen = Formelzeichen ('r', 'd' oder ''), wert = Zahl mit Einheit („4,3 cm“)
export function massText(o, p, opt = {}) {
  const w = massWert(o.art, p);
  const stellen = [0, 1, 2].includes(o.stellen) ? o.stellen : 1;
  const wert = o.art === 'winkel' ? winkelGrad(w, stellen, opt)
    : o.einheit === 'mm' ? mitEinheit(w, stellen, 'mm', opt) : mitEinheit(w / 10, stellen, 'cm', opt);
  const name = massName(o);
  const anzeige = massAnzeige(o);
  if (name && anzeige === 'name') return { zeichen: name, wert: '' };
  if (name && anzeige === 'beides') return { zeichen: name, wert };
  const zeichen = o.art === 'radius' ? 'r' : o.art === 'durchmesser' ? 'd' : '';
  return { zeichen, wert };
}

/// Anzeige der Maßzahl: 'wert' (Standard: „4,3 cm“), 'beides' („a = 4,3 cm“) oder 'name' (nur „a“, „φ“, „x_1“)
export const MASS_ANZEIGEN = ['wert', 'beides', 'name'];
export function massAnzeige(o) {
  return o && MASS_ANZEIGEN.includes(o.anzeige) ? o.anzeige : 'wert';
}

/// Name (Variable) des Maßes, getrimmt; '' ohne Namen
export function massName(o) {
  return o && typeof o.name === 'string' ? o.name.trim() : '';
}

const LATEIN = 'abcdefghklmnpqstuvwxyz'.split('');
const GRIECHISCH = 'αβγδεθλμφψω'.split('');

/// Vorschlag für den Namen eines neuen Maßes: Radius r, Durchmesser d (mit Index, wenn schon vergeben),
/// Länge a, b, c …, Winkel α, β, γ … – jeweils der erste, den kein Maß und kein Winkel der Liste trägt
export function naechsterMassName(art, objekte = []) {
  const belegt = new Set();
  for (const o of objekte) if ((o.typ === 'mass' || o.typ === 'winkel') && typeof o.name === 'string') belegt.add(o.name.trim());
  if (art === 'radius' || art === 'durchmesser') {
    const z = art === 'radius' ? 'r' : 'd';
    if (!belegt.has(z)) return z;
    for (let i = 1; i < 100; i++) if (!belegt.has(`${z}_${i}`)) return `${z}_${i}`;
    return z;
  }
  const liste = art === 'winkel' ? GRIECHISCH : LATEIN;
  for (const n of liste) if (!belegt.has(n)) return n;
  for (let i = 1; i < 100; i++) if (!belegt.has(`${liste[0]}_${i}`)) return `${liste[0]}_${i}`;
  return liste[0];
}

/// ganzer Text in einer Zeile („r = 4,3 cm“, „a“)
export function massTextGanz(o, p, opt = {}) {
  const t = massText(o, p, opt);
  if (t.zeichen && t.wert) return `${t.zeichen} = ${t.wert}`;
  return t.zeichen || t.wert;
}

// ---------- Lage der Teile ----------

/// Drehung (Canvas, im Uhrzeigersinn) für Text entlang der Richtung u, immer von unten bzw. von rechts lesbar
export function lesbarerWinkel(u) {
  let w = Math.atan2(u[1], u[0]);
  const e = 1e-9;
  if (w >= Math.PI / 2 - e) w -= Math.PI;
  else if (w < -Math.PI / 2 - e) w += Math.PI;
  return w;
}

function pfeil(spitze, richtung) {
  return { spitze, richtung };
}

/// Lage aller Teile des Maßes:
/// { linien: [[x1, y1, x2, y2]…], boegen: [{ m, r, start, ende }…], pfeile: [{ spitze, richtung }…],
///   text: { x, y, winkel, b, h, ausrichtung: 'unten' | 'mitte' } }
/// text: Ankerpunkt (x|y) – bei 'unten' Mitte der Grundlinie, bei 'mitte' Mitte des Textes –, Drehung in rad (Canvas),
/// geschätzte Breite b und Höhe h; textBreite: gemessene Breite (die Darstellung kennt sie)
export function massLage(o, p, textBreite = 0) {
  const h = MASS_TEXT;
  const zeichen = massTextGanz(o, p).length;
  const b = textBreite > 0 ? textBreite : zeichen * h * 0.55;
  const erg = { linien: [], boegen: [], pfeile: [], text: null };
  if (!p) return erg;
  if (o.art === 'laenge') {
    const [x1, y1, x2, y2] = p;
    const l = Math.hypot(x2 - x1, y2 - y1);
    const u = l > 0 ? [(x2 - x1) / l, (y2 - y1) / l] : [1, 0];
    const n = [u[1], -u[0]];
    const v = Number.isFinite(o.versatz) ? o.versatz : VERSATZ;
    const sg = v < 0 ? -1 : 1;
    const pa = [x1 + n[0] * v, y1 + n[1] * v], pb = [x2 + n[0] * v, y2 + n[1] * v];
    if (Math.abs(v) > LUECKE) {
      for (const [q, r] of [[[x1, y1], pa], [[x2, y2], pb]]) {
        erg.linien.push([q[0] + n[0] * sg * LUECKE, q[1] + n[1] * sg * LUECKE,
          r[0] + n[0] * sg * UEBERSTAND, r[1] + n[1] * sg * UEBERSTAND]);
      }
    }
    if (l >= 2 * PFEIL_LAENGE + 1) {
      erg.linien.push([pa[0], pa[1], pb[0], pb[1]]);
      erg.pfeile.push(pfeil(pa, [-u[0], -u[1]]), pfeil(pb, u));
    } else {
      // zu kurz: Pfeile außen, von außen auf die Maßhilfslinien gerichtet
      const w = PFEIL_LAENGE + 2;
      erg.linien.push([pa[0] - u[0] * w, pa[1] - u[1] * w, pb[0] + u[0] * w, pb[1] + u[1] * w]);
      erg.pfeile.push(pfeil(pa, u), pfeil(pb, [-u[0], -u[1]]));
    }
    const winkel = lesbarerWinkel(u);
    const oben = [Math.sin(winkel), -Math.cos(winkel)];   // „oben“ im gedrehten Text
    const m = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    erg.text = { x: m[0] + oben[0] * LUECKE, y: m[1] + oben[1] * LUECKE, winkel, b, h, ausrichtung: 'unten' };
    return erg;
  }
  if (o.art === 'radius' || o.art === 'durchmesser') {
    const m = [p[0], p[1]], r = p[2];
    const w = Number.isFinite(o.winkel) ? o.winkel : Math.PI / 4;
    const P = punktBeiWinkel(m, r, w);
    const u = [Math.cos(w), -Math.sin(w)];
    let von = m;
    erg.pfeile.push(pfeil(P, u));
    if (o.art === 'durchmesser') {
      von = punktBeiWinkel(m, r, w + Math.PI);
      erg.pfeile.push(pfeil(von, [-u[0], -u[1]]));
    }
    erg.linien.push([von[0], von[1], P[0], P[1]]);
    const winkel = lesbarerWinkel(u);
    const oben = [Math.sin(winkel), -Math.cos(winkel)];
    const mm = o.art === 'radius' ? [(m[0] + P[0]) / 2, (m[1] + P[1]) / 2] : m;
    erg.text = { x: mm[0] + oben[0] * LUECKE, y: mm[1] + oben[1] * LUECKE, winkel, b, h, ausrichtung: 'unten' };
    return erg;
  }
  if (o.art === 'winkel') {
    const s = [p[0], p[1]];
    const r = Number.isFinite(o.versatz) && o.versatz > 0 ? o.versatz : WINKEL_RADIUS;
    const { start, ende } = winkelSpanne(p);
    erg.boegen.push({ m: s, r, start, ende });
    const ps = punktBeiWinkel(s, r, start), pe = punktBeiWinkel(s, r, ende);
    if ((ende - start) * r >= 2 * PFEIL_LAENGE + 0.5) {
      erg.pfeile.push(pfeil(ps, [Math.sin(start), Math.cos(start)]), pfeil(pe, [-Math.sin(ende), -Math.cos(ende)]));
    } else {
      erg.pfeile.push(pfeil(ps, [-Math.sin(start), -Math.cos(start)]), pfeil(pe, [Math.sin(ende), Math.cos(ende)]));
    }
    // Maßhilfslinien, wo der Bogen über das Ende eines Schenkels hinausreicht
    for (const [q, w] of [[[p[2], p[3]], start], [[p[4], p[5]], ende]]) {
      const lq = Math.hypot(q[0] - s[0], q[1] - s[1]);
      if (lq + LUECKE < r) {
        const a = punktBeiWinkel(s, lq + LUECKE, w), e = punktBeiWinkel(s, r + UEBERSTAND, w);
        erg.linien.push([a[0], a[1], e[0], e[1]]);
      }
    }
    const mitte = (start + ende) / 2;
    const abstand = r + 1.2 + Math.abs(Math.cos(mitte)) * b / 2 + Math.abs(Math.sin(mitte)) * h / 2;
    const [tx, ty] = punktBeiWinkel(s, abstand, mitte);
    erg.text = { x: tx, y: ty, winkel: 0, b, h, ausrichtung: 'mitte' };
    return erg;
  }
  return erg;
}

/// Ecken des Textkastens [[x, y] × 4]
export function textEcken(t) {
  const c = Math.cos(t.winkel), s = Math.sin(t.winkel);
  // lokaler Mittelpunkt: bei 'unten' liegt der Anker auf der Grundlinie
  const lx = 0, ly = t.ausrichtung === 'unten' ? -t.h / 2 : 0;
  const ecken = [[-t.b / 2, -t.h / 2], [t.b / 2, -t.h / 2], [t.b / 2, t.h / 2], [-t.b / 2, t.h / 2]];
  return ecken.map(([x, y]) => [t.x + (x + lx) * c - (y + ly) * s, t.y + (x + lx) * s + (y + ly) * c]);
}

/// Grenzen [x0, y0, x1, y1] einer Lage
export function lageGrenzen(lage) {
  let g = [Infinity, Infinity, -Infinity, -Infinity];
  const nimm = (x, y) => {
    if (x < g[0]) g[0] = x;
    if (y < g[1]) g[1] = y;
    if (x > g[2]) g[2] = x;
    if (y > g[3]) g[3] = y;
  };
  for (const l of lage.linien) { nimm(l[0], l[1]); nimm(l[2], l[3]); }
  for (const b of lage.boegen) {
    const q = linienGrenzen({ art: 'bogen', m: b.m, r: b.r, start: b.start, ende: b.ende });
    nimm(q[0], q[1]); nimm(q[2], q[3]);
  }
  for (const p of lage.pfeile) nimm(p.spitze[0], p.spitze[1]);
  if (lage.text) for (const [x, y] of textEcken(lage.text)) nimm(x, y);
  if (g[0] === Infinity) g = [0, 0, 0, 0];
  return g;
}

/// trifft (x|y) innerhalb tol ein Teil der Lage?
export function lageTreffer(lage, x, y, tol) {
  for (const l of lage.linien) if (abstandPunktStrecke(x, y, l[0], l[1], l[2], l[3]) <= tol) return true;
  for (const b of lage.boegen) {
    if (naechsterPunkt({ art: 'bogen', m: b.m, r: b.r, start: b.start, ende: b.ende }, x, y).abstand <= tol) return true;
  }
  for (const p of lage.pfeile) if (Math.hypot(x - p.spitze[0], y - p.spitze[1]) <= PFEIL_LAENGE + tol) return true;
  const t = lage.text;
  if (t) {
    const c = Math.cos(t.winkel), s = Math.sin(t.winkel);
    const dx = x - t.x, dy = y - t.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c + (t.ausrichtung === 'unten' ? t.h / 2 : 0);
    if (Math.abs(lx) <= t.b / 2 + tol && Math.abs(ly) <= t.h / 2 + tol) return true;
  }
  return false;
}

/// Punkte um (dx|dy) verschoben (kanonische Punkte je Art)
export function punkteVerschoben(art, p, dx, dy) {
  if (!p) return p;
  const q = p.slice();
  if (art === 'radius' || art === 'durchmesser') { q[0] += dx; q[1] += dy; return q; }
  for (let i = 0; i + 1 < q.length; i += 2) { q[i] += dx; q[i + 1] += dy; }
  return q;
}
