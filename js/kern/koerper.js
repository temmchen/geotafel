// koerper.js (Kern) – Rechenkern des Pakets Körper (F12), rein (ohne DOM), mit JavaScriptCore testbar.
//   Körpermodelle: Würfel, Quader, dreiseitiges und sechsseitiges Prisma, quadratische Pyramide, Tetraeder
//   (Vielflächner mit Ecken, Flächen, Kanten) sowie Zylinder, Kegel, Kegelstumpf und Kugel (Rotationskörper).
//   Weltkoordinaten des Körpers in cm: x nach rechts, y in die Tiefe (nach hinten), z nach oben; der Boden liegt bei
//   z = 0 (Kugel: Mitte bei 0). Flächen sind von außen gesehen gegen den Uhrzeigersinn geordnet (Normalen zeigen
//   nach außen).
//   Projektionen (Parallelprojektion, `er`/`eu` = Bild von x- und y-Achse des Bildschirms, `v` = Richtung zum
//   Betrachter): frei gedreht (Drehung ψ um die senkrechte Achse, Neigung ε) und Schrägbild in Kavalierperspektive
//   (Tiefenkanten unter 45° auf die Hälfte verkürzt).
//   Sichtbarkeit: Alle Körper sind konvex. Eine Fläche mit Normale N ist vorn, wenn N·v > 0, hinten, wenn N·v < 0.
//   Eine Kante liegt zwischen zwei Flächen und ist VERDECKT, wenn beide Flächen hinten liegen (beide N·v < 0), sonst
//   sichtbar (liegt eine Fläche genau in Blickrichtung, N·v = 0, ist die Kante Umriss und sichtbar).
//   Rotationskörper: Randkreise und Umrisslinien folgen aus der Normale der Mantelfläche N = (A cos θ, A sin θ, B).
//   Körpernetz: Entfaltung über einen Baum von Flächen und Gelenken (Kanten); bei Rotationskörpern ersetzt ein
//   regelmäßiger Vielflächner mit STUFEN Seiten den Mantel.
//   zeichenplan(o) liefert alle Linien, Flächen und Texte der Darstellung in mm (y nach unten) bezogen auf die
//   Bildlage der Körpermitte (= Ort x|y des Tafelobjekts).
import { mitEinheit } from './zahlformat.js';
import { textBreite } from './beschriftung.js';

const GRAD = Math.PI / 180;
const EPS = 1e-9;
const ZWEI_PI = 2 * Math.PI;

export const ARTEN = ['wuerfel', 'quader', 'prisma3', 'prisma6', 'pyramide', 'tetraeder', 'zylinder', 'kegel', 'kugel', 'stumpf'];
export const MASS_FELDER = {
  wuerfel: ['a'], quader: ['a', 'b', 'c'], prisma3: ['a', 'h'], prisma6: ['a', 'h'], pyramide: ['a', 'h'],
  tetraeder: ['a'], zylinder: ['r', 'h'], kegel: ['r', 'h'], kugel: ['r'], stumpf: ['R', 'r', 'h'],
};
export const STANDARD_MASSE = {
  wuerfel: { a: 4 }, quader: { a: 5, b: 3, c: 4 }, prisma3: { a: 4, h: 5 }, prisma6: { a: 2.5, h: 5 },
  pyramide: { a: 5, h: 6 }, tetraeder: { a: 5 }, zylinder: { r: 2, h: 5 }, kegel: { r: 2.5, h: 5 },
  kugel: { r: 3 }, stumpf: { R: 3, r: 1.5, h: 4 },
};
export const MASS_MAX = 1000;
export const SCHRAEG = { winkel: 45, verkuerzung: 0.5 };      // Kavalierperspektive
export const STANDARD_DREH = [30, 22];                          // Drehung ψ und Neigung ε in Grad
// Ausgangsstellung je Art: so, dass keine Seitenfläche genau in Blickrichtung liegt (Dreiecks- und Sechseckprisma)
export const DREH_JE_ART = { prisma3: [50, 22], tetraeder: [50, 22], prisma6: [20, 22] };
export const standardDreh = (art) => (DREH_JE_ART[art] || STANDARD_DREH).slice();
export const KANTEN_ARTEN = ['aus', 'name', 'wert', 'beides'];
export const STUFEN = 40;                                       // Seitenflächen der Näherung eines Rotationskörpers (Netz)
export const SCHRIFT_MM = 4.2;                                  // Schrifthöhe der Beschriftung
export const MASSSTAB_STANDARD = 10;                            // mm je cm (Tafel in mm, Maße in cm)
export const HAT = {
  wuerfel: { diagonale: true, netz: true }, quader: { diagonale: true, netz: true },
  prisma3: { diagonale: false, netz: true }, prisma6: { diagonale: true, netz: true },
  pyramide: { diagonale: false, netz: true }, tetraeder: { diagonale: false, netz: true },
  zylinder: { diagonale: true, netz: true }, kegel: { diagonale: false, netz: true },
  kugel: { diagonale: false, netz: false }, stumpf: { diagonale: false, netz: true },
};

// ---------- kleine Vektorrechnung ----------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const laenge = (a) => Math.hypot(a[0], a[1], a[2]);
const einheit = (a) => { const l = laenge(a); return l < EPS ? [0, 0, 0] : mul(a, 1 / l); };
const klemme = (w, lo, hi) => Math.min(hi, Math.max(lo, w));
const zahlOk = (w) => typeof w === 'number' && Number.isFinite(w);

export const vektor3 = { sub, add, mul, dot, cross, laenge, einheit };

// ---------- Objekt mit Standardwerten ----------

/// ergänzt fehlende Felder eines Körperobjekts (nur lesend, liefert eine neue Struktur)
export function normalisiere(o = {}) {
  const art = ARTEN.includes(o.art) ? o.art : 'wuerfel';
  const masse = {};
  for (const f of MASS_FELDER[art]) {
    const w = o.masse ? Number(o.masse[f]) : NaN;
    masse[f] = Number.isFinite(w) && w > 0 ? Math.min(w, MASS_MAX) : STANDARD_MASSE[art][f];
  }
  const dreh = Array.isArray(o.dreh) && o.dreh.length === 2 && o.dreh.every(zahlOk)
    ? [o.dreh[0], klemme(o.dreh[1], -90, 90)] : standardDreh(art);
  return {
    x: zahlOk(o.x) ? o.x : 0,
    y: zahlOk(o.y) ? o.y : 0,
    art,
    masse,
    ansicht: o.ansicht === 'schraeg' ? 'schraeg' : 'frei',
    dreh,
    roll: zahlOk(o.roll) ? o.roll : 0,
    massstab: zahlOk(o.massstab) && o.massstab > 0 ? o.massstab : MASSSTAB_STANDARD,
    verdeckt: o.verdeckt !== false,
    ecken: !!o.ecken,
    eckenNamen: Array.isArray(o.eckenNamen) ? o.eckenNamen.map(String) : null,
    kanten: KANTEN_ARTEN.includes(o.kanten) ? o.kanten : 'aus',
    diagonale: !!o.diagonale,
    schnitt: o.schnitt ? { h: klemme(zahlOk(o.schnitt.h) ? o.schnitt.h : 0.5, 0.05, 0.95) } : null,
    netz: o.netz ? { auf: klemme(zahlOk(o.netz.auf) ? o.netz.auf : 1, 0, 1) } : null,
    stil: o.stil || {},
  };
}

// ---------- Körpermodelle ----------

/// Flächennormale (Newell), nach außen, Länge 1
export function flaechenNormale(punkte, flaeche) {
  let n = [0, 0, 0];
  for (let i = 0; i < flaeche.length; i++) {
    const p = punkte[flaeche[i]], q = punkte[flaeche[(i + 1) % flaeche.length]];
    n[0] += (p[1] - q[1]) * (p[2] + q[2]);
    n[1] += (p[2] - q[2]) * (p[0] + q[0]);
    n[2] += (p[0] - q[0]) * (p[1] + q[1]);
  }
  return einheit(n);
}

/// Kanten aus den Flächen: [{ a, b, f: [Fläche, Fläche] }] mit a < b
export function kantenListe(flaechen) {
  const karte = new Map();
  flaechen.forEach((f, i) => {
    for (let j = 0; j < f.length; j++) {
      const a = f[j], b = f[(j + 1) % f.length];
      const s = a < b ? a + ',' + b : b + ',' + a;
      if (!karte.has(s)) karte.set(s, { a: Math.min(a, b), b: Math.max(a, b), f: [] });
      karte.get(s).f.push(i);
    }
  });
  return Array.from(karte.values());
}

const BUCHSTABEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/// kettet die n Seitenflächen s0 … s0+n−1 (zyklisch benachbart) an: die erste hängt an `eltern`, rechts und links
/// folgt je eine Kette (so entsteht ein Streifen)
function kette(baum, s0, n, eltern) {
  baum.push({ f: s0, eltern });
  const rechts = Math.ceil((n - 1) / 2), links = n - 1 - rechts;
  for (let i = 1; i <= rechts; i++) baum.push({ f: s0 + i, eltern: s0 + i - 1 });
  for (let i = 1; i <= links; i++) baum.push({ f: s0 + n - i, eltern: i === 1 ? s0 : s0 + n - i + 1 });
}

function prismaModell(grund, hoeheOben, opt = {}) {
  const n = grund.length;
  const rOben = opt.oben || grund;
  const punkte = grund.map((p) => [p[0], p[1], 0]).concat(rOben.map((p) => [p[0], p[1], hoeheOben]));
  const flaechen = [Array.from({ length: n }, (_, i) => n - 1 - i), Array.from({ length: n }, (_, i) => n + i)];
  for (let i = 0; i < n; i++) flaechen.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
  const baum = [{ f: 0, eltern: -1 }];
  if (opt.kreuz) {
    for (let i = 0; i < 4; i++) baum.push({ f: 2 + i, eltern: 0 });
    baum.push({ f: 1, eltern: 4 });
  } else {
    kette(baum, 2, n, 0);
    baum.push({ f: 1, eltern: 2 });
  }
  const namen = Array.from({ length: 2 * n }, (_, i) => BUCHSTABEN[i] || ('P' + i));
  const art = ['boden', 'deckel'].concat(Array(n).fill('mantel'));
  return { punkte, flaechen, namen, baum, flaechenArt: art, n };
}

function pyramideModell(grund, spitze, opt = {}) {
  const n = grund.length;
  const punkte = grund.map((p) => [p[0], p[1], 0]).concat([spitze]);
  const flaechen = [Array.from({ length: n }, (_, i) => n - 1 - i)];
  for (let i = 0; i < n; i++) flaechen.push([i, (i + 1) % n, n]);
  const baum = [{ f: 0, eltern: -1 }];
  if (opt.fach) kette(baum, 1, n, 0);
  else for (let i = 0; i < n; i++) baum.push({ f: 1 + i, eltern: 0 });
  const namen = grund.map((_, i) => BUCHSTABEN[i]).concat([opt.spitzenName || 'S']);
  return { punkte, flaechen, namen, baum, flaechenArt: ['boden'].concat(Array(n).fill('mantel')), n };
}

const regelmaessig = (n, radius, start = -90) => Array.from({ length: n }, (_, i) => {
  const w = (start + 360 * i / n) * GRAD;
  return [radius * Math.cos(w), radius * Math.sin(w)];
});

/// Modell eines Körpers: Vielflächner { rund: false, punkte, flaechen, normalen, kanten, namen, masskanten, … } oder
/// Rotationskörper { rund: true, … }; masse in cm
export function modell(artIn, masseIn) {
  const art = ARTEN.includes(artIn) ? artIn : 'wuerfel';
  const m = { ...STANDARD_MASSE[art], ...(masseIn || {}) };
  let k;
  switch (art) {
    case 'wuerfel':
    case 'quader': {
      const a = m.a, b = art === 'wuerfel' ? m.a : m.b, c = art === 'wuerfel' ? m.a : m.c;
      k = prismaModell([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]], c, { kreuz: true });
      k.masskanten = art === 'wuerfel'
        ? [{ key: 'a', a: 0, b: 1, wert: a }]
        : [{ key: 'a', a: 0, b: 1, wert: a }, { key: 'b', a: 1, b: 2, wert: b }, { key: 'c', a: 1, b: 5, wert: c }];
      k.diagonale = [0, 6];
      break;
    }
    case 'prisma3': {
      const R = m.a / Math.sqrt(3);
      k = prismaModell([[-m.a / 2, -R / 2], [m.a / 2, -R / 2], [0, R]], m.h);
      k.masskanten = [{ key: 'a', a: 0, b: 1, wert: m.a }, { key: 'h', a: 1, b: 4, wert: m.h }];
      k.diagonale = null;
      break;
    }
    case 'prisma6': {
      k = prismaModell(regelmaessig(6, m.a, -120), m.h);
      k.masskanten = [{ key: 'a', a: 0, b: 1, wert: m.a }, { key: 'h', a: 1, b: 7, wert: m.h }];
      k.diagonale = [0, 9];
      break;
    }
    case 'pyramide': {
      k = pyramideModell([[-m.a / 2, -m.a / 2], [m.a / 2, -m.a / 2], [m.a / 2, m.a / 2], [-m.a / 2, m.a / 2]], [0, 0, m.h]);
      k.masskanten = [{ key: 'a', a: 0, b: 1, wert: m.a }];
      k.hoehenlinie = { key: 'h', von: [0, 0, m.h], bis: [0, 0, 0], wert: m.h };
      k.diagonale = null;
      break;
    }
    case 'tetraeder': {
      const R = m.a / Math.sqrt(3), h = m.a * Math.sqrt(2 / 3);
      k = pyramideModell([[-m.a / 2, -R / 2], [m.a / 2, -R / 2], [0, R]], [0, 0, h], { spitzenName: 'D' });
      k.masskanten = [{ key: 'a', a: 0, b: 1, wert: m.a }];
      k.hoehenlinie = { key: 'h', von: [0, 0, h], bis: [0, 0, 0], wert: h };
      k.diagonale = null;
      break;
    }
    case 'zylinder':
      return { rund: true, kugel: false, art, r1: m.r, r2: m.r, h: m.h, z0: 0, z1: m.h, hoehe: m.h };
    case 'kegel':
      return { rund: true, kugel: false, art, r1: m.r, r2: 0, h: m.h, z0: 0, z1: m.h, hoehe: m.h };
    case 'stumpf':
      return { rund: true, kugel: false, art, r1: m.R, r2: m.r, h: m.h, z0: 0, z1: m.h, hoehe: m.h };
    default:
      return { rund: true, kugel: true, art, r: m.r, r1: m.r, r2: m.r, h: 2 * m.r, z0: -m.r, z1: m.r, hoehe: 2 * m.r };
  }
  k.art = art;
  k.rund = false;
  k.normalen = k.flaechen.map((f) => flaechenNormale(k.punkte, f));
  k.kanten = kantenListe(k.flaechen);
  k.z0 = 0;
  k.z1 = Math.max(...k.punkte.map((p) => p[2]));
  k.hoehe = k.z1;
  return k;
}

/// Vielflächner, der einen Rotationskörper annähert (Netz); null bei der Kugel
export function naeherung(rm, n = STUFEN) {
  if (!rm.rund) return rm;
  if (rm.kugel) return null;
  const unten = regelmaessig(n, rm.r1), oben = regelmaessig(n, rm.r2);
  let k;
  if (rm.r2 > EPS) {
    k = prismaModell(unten, rm.h, { oben });
    k.flaechenArt = ['boden', 'deckel'].concat(Array(n).fill('mantel'));
  } else {
    k = pyramideModell(unten, [0, 0, rm.h], { fach: true });
  }
  k.art = rm.art;
  k.rund = false;
  k.normalen = k.flaechen.map((f) => flaechenNormale(k.punkte, f));
  k.kanten = kantenListe(k.flaechen);
  k.z0 = 0; k.z1 = rm.h; k.hoehe = rm.h;
  return k;
}

// ---------- Projektion ----------

/// Projektion eines Körperobjekts: { er, eu, v } – Bildpunkt = (er·p, eu·p), v = Richtung zum Betrachter (Länge 1)
export function projektion(oIn) {
  const o = normalisiere(oIn);
  let er, eu, v;
  if (o.ansicht === 'schraeg') {
    const w = SCHRAEG.winkel * GRAD, k = SCHRAEG.verkuerzung;
    er = [1, k * Math.cos(w), 0];
    eu = [0, k * Math.sin(w), 1];
    v = einheit([k * Math.cos(w), -1, k * Math.sin(w)]);
  } else {
    const psi = o.dreh[0] * GRAD, eps = o.dreh[1] * GRAD;
    v = [Math.sin(psi) * Math.cos(eps), -Math.cos(psi) * Math.cos(eps), Math.sin(eps)];
    er = [Math.cos(psi), Math.sin(psi), 0];
    eu = cross(v, er);
  }
  if (o.roll) {
    const c = Math.cos(o.roll), s = Math.sin(o.roll);
    const er2 = sub(mul(er, c), mul(eu, s)), eu2 = add(mul(er, s), mul(eu, c));
    er = er2; eu = eu2;
  }
  return { er, eu, v };
}

/// Bildpunkt (cm, y nach oben) eines Raumpunkts
export const bild = (proj, p) => [dot(proj.er, p), dot(proj.eu, p)];

// ---------- Sichtbarkeit der Kanten eines Vielflächners ----------

const flaechenName = (m, i) => m.flaechen[i].map((j) => m.namen[j]).join('');
const zeigeZahl = (w) => (Math.round(w * 1000) / 1000).toFixed(3).replace('-0.000', '0.000');

/// Sichtbarkeit von Flächen, Kanten und Ecken bei Blickrichtung proj.v (zum Betrachter)
///   flaechen[i] = { n (Normale), nv (= N·v), vorn (nv > 0), hinten (nv < 0) }
///   kanten[i]   = { a, b, f: [f1, f2], nv: [nv1, nv2], sichtbar, grund }  – grund: Text mit den Normalenvektoren
///   ecken[i]    = sichtbar (mindestens eine anliegende Fläche nicht hinten)
export function sichtbarkeit(m, proj) {
  const v = proj.v;
  const flaechen = m.normalen.map((n) => {
    let nv = dot(n, v);
    if (Math.abs(nv) < 1e-9) nv = 0;
    return { n, nv, vorn: nv > 0, hinten: nv < 0 };
  });
  const kanten = m.kanten.map((k) => {
    const nv = k.f.map((i) => flaechen[i].nv);
    const sichtbar = !(nv.length === 2 && nv[0] < 0 && nv[1] < 0);
    return { a: k.a, b: k.b, f: k.f, nv, sichtbar, grund: begruendeKante(m, flaechen, k, nv, sichtbar) };
  });
  const ecken = m.punkte.map((_, i) => {
    let sicht = false;
    m.flaechen.forEach((f, j) => { if (f.includes(i) && !flaechen[j].hinten) sicht = true; });
    return sicht;
  });
  return { v, flaechen, kanten, ecken };
}

/// Begründung einer Kante mit den Normalenvektoren ihrer beiden Flächen und dem Skalarprodukt N·v
function begruendeKante(m, flaechen, k, nv, sichtbar) {
  const teil = k.f.map((i, j) => {
    const n = flaechen[i].n.map((w) => zeigeZahl(w)).join('; ');
    return `Fläche ${flaechenName(m, i)} (N = (${n}), N·v = ${zeigeZahl(nv[j])} ${nv[j] > 0 ? 'vorn' : nv[j] < 0 ? 'hinten' : 'in Blickrichtung'})`;
  });
  const kante = `Kante ${m.namen[k.a]}${m.namen[k.b]}`;
  if (sichtbar) {
    const j = nv.findIndex((w) => w >= 0);
    return `${kante}: ${teil.join(' und ')} → sichtbar, weil Fläche ${flaechenName(m, k.f[j])} nicht nach hinten zeigt (N·v ≥ 0)`;
  }
  return `${kante}: ${teil.join(' und ')} → verdeckt, weil beide Flächen nach hinten zeigen (N·v < 0)`;
}

// ---------- Rotationskörper ----------

/// Teilbogen eines Kreises (Höhe zz, Radius rho) nach Sichtbarkeit: sichtbar, wo cos(θ − φ) > q (oder ganz, wenn vorn)
function kreisStuecke(zz, rho, vorn, q, phi, schritte = 96) {
  const stuecke = [];
  const bogen = (t0, t1, sichtbar) => {
    const n = Math.max(2, Math.ceil(schritte * (t1 - t0) / ZWEI_PI) + 1);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = t0 + (t1 - t0) * i / (n - 1);
      pts.push([rho * Math.cos(t), rho * Math.sin(t), zz]);
    }
    stuecke.push({ pts, sichtbar });
  };
  if (vorn || q <= -1) bogen(0, ZWEI_PI, true);
  else if (q >= 1) bogen(0, ZWEI_PI, false);
  else {
    const d = Math.acos(q);
    bogen(phi - d, phi + d, true);
    bogen(phi + d, phi - d + ZWEI_PI, false);
  }
  return stuecke;
}

/// Schwellwert q der Mantelnormale N = (A cos θ, A sin θ, B): vorn, wo cos(θ − φ) > q
function mantelQ(A, B, v) {
  const w = Math.hypot(v[0], v[1]);
  if (w * Math.abs(A) < 1e-9) return B * v[2] >= -1e-9 ? -2 : 2;
  return -B * v[2] / (A * w);
}

/// Radius der Mantelfläche in der Höhe z und Normalenanteile (A, B)
function mantelAt(rm, z) {
  if (rm.kugel) {
    const rho = Math.sqrt(Math.max(0, rm.r * rm.r - z * z));
    return { rho, A: rho, B: z };
  }
  const rho = rm.r1 + (rm.r2 - rm.r1) * (z - rm.z0) / rm.h;
  return { rho, A: rm.h, B: rm.r1 - rm.r2 };
}

// ---------- Netz ----------

const MATRIX_EINS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const matVek = (R, p) => [dot(R[0], p), dot(R[1], p), dot(R[2], p)];
const matMat = (A, B) => A.map((z) => [0, 1, 2].map((j) => z[0] * B[0][j] + z[1] * B[1][j] + z[2] * B[2][j]));

function rodrigues(k, w) {
  const s = Math.sin(w), c = 1 - Math.cos(w);
  const K = [[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]];
  const K2 = matMat(K, K);
  return MATRIX_EINS.map((z, i) => z.map((e, j) => e + s * K[i][j] + c * K2[i][j]));
}

/// legt alle Flächen flach in die Ebene des Bodens (z = 0, Normale −z) und liefert die Gelenke:
/// { flach[f] = Punkte der Fläche f (parallel zu flaechen[f]), gelenk[f] = { eltern, punkt, richtung, winkel } }.
/// Das Gelenk f dreht die Fläche um die gemeinsame Kante mit dem Elternflächen um `winkel` (Außenwinkel des Körpers).
export function entfalte(m) {
  const flach = new Array(m.flaechen.length);
  const gelenk = new Array(m.flaechen.length).fill(null);
  for (const { f, eltern } of m.baum) {
    const F = m.flaechen[f];
    if (eltern < 0) { flach[f] = F.map((i) => m.punkte[i].slice()); continue; }
    const P = m.flaechen[eltern];
    let a = -1, b = -1;
    for (let i = 0; i < F.length && a < 0; i++) {
      const ai = F[i], bi = F[(i + 1) % F.length];
      const j = P.indexOf(bi);
      if (j >= 0 && P[(j + 1) % P.length] === ai) { a = ai; b = bi; }
    }
    if (a < 0) throw new Error(`Netz: Flächen ${f} und ${eltern} haben keine gemeinsame Kante`);
    const pa = flach[eltern][P.indexOf(a)], pb = flach[eltern][P.indexOf(b)];
    const eh = einheit(sub(pb, pa));
    const wd = cross([0, 0, -1], eh);
    const ua = m.punkte[a];
    const u = einheit(sub(m.punkte[b], ua));
    const w = cross(m.normalen[f], u);
    flach[f] = F.map((i) => {
      const d = sub(m.punkte[i], ua);
      return add(pa, add(mul(eh, dot(d, u)), mul(wd, dot(d, w))));
    });
    const nP = m.normalen[eltern], nF = m.normalen[f];
    gelenk[f] = { eltern, punkt: pa, richtung: eh, winkel: Math.atan2(dot(cross(nP, nF), u), dot(nP, nF)), a, b };
  }
  return { flach, gelenk };
}

/// Flächen des Netzes bei Öffnungsgrad auf (0 = geschlossener Körper, 1 = flach):
/// [{ f, punkte: [[x, y, z]], art }] in der Reihenfolge des Baums
export function netzFlaechen(m, auf) {
  if (!m.entfaltet) m.entfaltet = entfalte(m);
  const { flach, gelenk } = m.entfaltet;
  const T = new Array(m.flaechen.length);
  const aus = [];
  for (const { f, eltern } of m.baum) {
    if (eltern < 0) T[f] = { R: MATRIX_EINS, t: [0, 0, 0] };
    else {
      const g = gelenk[f];
      const Q = rodrigues(g.richtung, g.winkel * (1 - auf));
      const P = T[eltern];
      const R = matMat(P.R, Q);
      const t = add(matVek(P.R, sub(g.punkt, matVek(Q, g.punkt))), P.t);
      T[f] = { R, t };
    }
    aus.push({ f, punkte: flach[f].map((p) => add(matVek(T[f].R, p), T[f].t)), art: m.flaechenArt ? m.flaechenArt[f] : 'mantel' });
  }
  return aus;
}

// ---------- Beschriftung ----------

/// Text einer Kante: Name, Wert oder beides (kanten: 'name' | 'wert' | 'beides')
export function kantenText(key, wert, kanten) {
  const w = mitEinheit(wert, 2, 'cm', { kuerzen: true }).replace(/\u202f/g, '\u00a0');
  if (kanten === 'name') return key;
  if (kanten === 'wert') return w;
  return `${key} = ${w}`;
}

/// Länge der Raumdiagonale in cm (null, wenn der Körper keine hat)
export function raumdiagonaleLaenge(artIn, masseIn) {
  const m = modell(artIn, masseIn);
  if (m.rund) {
    if (m.art !== 'zylinder') return null;
    return Math.hypot(2 * m.r1, m.h);
  }
  return m.diagonale ? laenge(sub(m.punkte[m.diagonale[0]], m.punkte[m.diagonale[1]])) : null;
}

/// Volumen in cm³ und Oberfläche in cm² (für das Fenster)
export function volumenUndOberflaeche(artIn, masseIn) {
  const art = ARTEN.includes(artIn) ? artIn : 'wuerfel';
  const m = { ...STANDARD_MASSE[art], ...(masseIn || {}) };
  const PI = Math.PI;
  switch (art) {
    case 'wuerfel': return { v: m.a ** 3, o: 6 * m.a * m.a };
    case 'quader': return { v: m.a * m.b * m.c, o: 2 * (m.a * m.b + m.a * m.c + m.b * m.c) };
    case 'prisma3': { const g = Math.sqrt(3) / 4 * m.a * m.a; return { v: g * m.h, o: 2 * g + 3 * m.a * m.h }; }
    case 'prisma6': { const g = 3 * Math.sqrt(3) / 2 * m.a * m.a; return { v: g * m.h, o: 2 * g + 6 * m.a * m.h }; }
    case 'pyramide': {
      const s = Math.hypot(m.h, m.a / 2);
      return { v: m.a * m.a * m.h / 3, o: m.a * m.a + 2 * m.a * s };
    }
    case 'tetraeder': return { v: m.a ** 3 / (6 * Math.SQRT2), o: Math.sqrt(3) * m.a * m.a };
    case 'zylinder': return { v: PI * m.r * m.r * m.h, o: 2 * PI * m.r * (m.r + m.h) };
    case 'kegel': { const s = Math.hypot(m.r, m.h); return { v: PI * m.r * m.r * m.h / 3, o: PI * m.r * (m.r + s) }; }
    case 'kugel': return { v: 4 / 3 * PI * m.r ** 3, o: 4 * PI * m.r * m.r };
    default: {
      const s = Math.hypot(m.R - m.r, m.h);
      return { v: PI * m.h / 3 * (m.R * m.R + m.R * m.r + m.r * m.r), o: PI * (m.R * m.R + m.r * m.r + (m.R + m.r) * s) };
    }
  }
}

// ---------- Zeichenplan ----------

/// zentrales Ergebnis: alle Elemente der Darstellung in mm (y nach unten), Ursprung = Bild der Körpermitte
///   flaechen: [{ pts, art: 'koerper' | 'schnitt' | 'netz', fein?: [Wahrheitswerte je Kante] }]
///   linien:   [{ pts, stil: 'verdeckt' | 'kante' | 'diagonale' | 'schnitt' | 'schnittverdeckt' | 'hilfe' }]
///   punkte:   [{ text, x, y, dx, dy, verdeckt }]  Eckpunkte mit Namen (x|y = Ecke, (dx|dy) = Richtung nach außen)
///   marken:   [{ x, y }]  kleine Punkte (Mittelpunkte, Fußpunkt der Höhe)
///   texte:    [{ text, x, y, art: 'mass' | 'hilfe' | 'diagonale' | 'schnitt', kursiv }]
///   grenzen:  [x0, y0, x1, y1] ohne Beschriftung; netz: true im Netzmodus; sichtbarkeit: Ergebnis von sichtbarkeit()
const planSpeicher = new Map();

export function zeichenplan(oIn) {
  const o = normalisiere(oIn);
  const schluessel = JSON.stringify([o.art, o.masse, o.ansicht, o.dreh, o.roll, o.massstab, o.verdeckt, o.ecken, o.eckenNamen,
    o.kanten, o.diagonale, o.schnitt, o.netz]);
  const alt = planSpeicher.get(schluessel);
  if (alt) return alt;
  const plan = baueZeichenplan(o);
  if (planSpeicher.size > 96) planSpeicher.clear();
  planSpeicher.set(schluessel, plan);
  return plan;
}

function baueZeichenplan(o) {
  const rm = modell(o.art, o.masse);
  const proj = projektion(o);
  const s = o.massstab;
  const mitte = [0, 0, (rm.z0 + rm.z1) / 2];
  const P = (p) => {
    const q = sub(p, mitte);
    return [dot(proj.er, q) * s, -dot(proj.eu, q) * s];
  };
  const plan = { flaechen: [], linien: [], punkte: [], marken: [], texte: [], netz: false, sichtbarkeit: null };
  if (o.netz && o.netz.auf > EPS && HAT[o.art].netz) {
    planNetz(o, rm, proj, mitte, plan);
  } else if (rm.rund) {
    planRund(o, rm, proj, P, plan);
  } else {
    planVielflaechner(o, rm, proj, P, plan);
  }
  plan.grenzen = planGrenzen(plan);
  return plan;
}

function planGrenzen(plan) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const nimm = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const f of plan.flaechen) for (const p of f.pts) nimm(p[0], p[1]);
  for (const l of plan.linien) for (const p of l.pts) nimm(p[0], p[1]);
  for (const p of plan.punkte) nimm(p.x, p.y);
  for (const p of plan.marken) nimm(p.x, p.y);
  if (!Number.isFinite(x0)) return [0, 0, 0, 0];
  return [x0, y0, x1, y1];
}

/// Beschriftung einer Strecke a→b (2D): Text seitlich der Mitte, weg von der Bildmitte (0|0)
function streckenText(plan, a, b, text, art, kursiv = true) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  let dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy);
  let nx, ny;
  if (l < 1e-6) { nx = 0; ny = -1; } else { dx /= l; dy /= l; nx = -dy; ny = dx; }
  // zur Außenseite (weg vom Bildmittelpunkt); Hilfslinien nach rechts
  const aussen = art === 'hilfe' ? nx : nx * mx + ny * my;
  if (aussen < 0 || (aussen === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  // Abstand so, dass der Text die Linie nicht berührt (Breite des Textes in Richtung der Normale)
  const breite = textBreite(text, SCHRIFT_MM, false, kursiv && text.length === 1);
  const abstand = 1.2 + Math.abs(nx) * breite / 2 + Math.abs(ny) * SCHRIFT_MM * 0.5;
  plan.texte.push({ text, x: mx + nx * abstand, y: my + ny * abstand, art, kursiv });
}

/// Richtung (Einheitsvektor) in der Mitte der besten Lücke zwischen den Linien, die am Punkt p beginnen oder enden;
/// aussen = Richtung weg von der Bildmitte (bevorzugt). null, wenn keine Linie am Punkt liegt.
export function freieRichtung(linien, p, aussen) {
  const eps = 1e-6, winkel = [];
  for (const l of linien) {
    const pts = l.pts;
    for (let i = 0; i < pts.length; i++) {
      if (Math.abs(pts[i][0] - p[0]) > eps || Math.abs(pts[i][1] - p[1]) > eps) continue;
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= pts.length) continue;
        const vx = pts[j][0] - p[0], vy = pts[j][1] - p[1];
        if (Math.hypot(vx, vy) > eps) winkel.push(Math.atan2(vy, vx));
      }
    }
  }
  if (!winkel.length) return null;
  winkel.sort((a, b) => a - b);
  const wa = Math.atan2(aussen[1], aussen[0]);
  let best = null;
  for (let i = 0; i < winkel.length; i++) {
    const a = winkel[i], b = i + 1 < winkel.length ? winkel[i + 1] : winkel[0] + 2 * Math.PI;
    const luecke = b - a;
    if (luecke < 1e-6) continue;
    const mitte = a + luecke / 2;
    const nachAussen = Math.cos(mitte - wa);           // 1 = genau nach außen
    const wert = Math.min(luecke, Math.PI) + 0.35 * nachAussen;
    if (!best || wert > best.wert) best = { wert, mitte };
  }
  return best ? [Math.cos(best.mitte), Math.sin(best.mitte)] : null;
}

function eckenAnzeigen(o, plan, namen, lage) {
  if (!o.ecken) return;
  let sx = 0, sy = 0;
  for (const l of lage) { sx += l.p[0]; sy += l.p[1]; }
  const cx = sx / Math.max(1, lage.length), cy = sy / Math.max(1, lage.length);
  lage.forEach((l, i) => {
    const text = o.eckenNamen && o.eckenNamen[i] !== undefined ? o.eckenNamen[i] : namen[i];
    if (!text) return;
    let dx = l.p[0] - cx, dy = l.p[1] - cy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
    // Name in die größte Lücke zwischen den Kanten an dieser Ecke (bevorzugt nach außen), damit er keine Kante berührt
    const r = freieRichtung(plan.linien, l.p, [dx, dy]);
    if (r) { dx = r[0]; dy = r[1]; }
    plan.punkte.push({ text, x: l.p[0], y: l.p[1], dx, dy, verdeckt: !l.sichtbar });
  });
}

// ----- Vielflächner -----

function planVielflaechner(o, m, proj, P, plan) {
  const sicht = sichtbarkeit(m, proj);
  plan.sichtbarkeit = sicht;
  m.flaechen.forEach((f, i) => {
    if (sicht.flaechen[i].vorn) plan.flaechen.push({ pts: f.map((j) => P(m.punkte[j])), art: 'koerper' });
  });
  m.kanten.forEach((k, i) => {
    const sk = sicht.kanten[i];
    if (!sk.sichtbar && !o.verdeckt) return;
    plan.linien.push({ pts: [P(m.punkte[k.a]), P(m.punkte[k.b])], stil: sk.sichtbar ? 'kante' : 'verdeckt' });
  });
  // Raumdiagonale
  if (o.diagonale && m.diagonale) {
    const [i, j] = m.diagonale;
    const a = P(m.punkte[i]), b = P(m.punkte[j]);
    plan.linien.push({ pts: [a, b], stil: 'diagonale' });
    if (o.kanten !== 'aus') streckenText(plan, a, b, kantenText('d', laenge(sub(m.punkte[i], m.punkte[j])), o.kanten), 'diagonale');
  }
  // Schnittfläche (waagrecht)
  if (o.schnitt) schnittVielflaechner(o, m, sicht, P, plan);
  // Beschriftung der Kanten
  if (o.kanten !== 'aus') {
    for (const k of m.masskanten) streckenText(plan, P(m.punkte[k.a]), P(m.punkte[k.b]), kantenText(k.key, k.wert, o.kanten), 'mass');
    if (m.hoehenlinie) {
      const h = m.hoehenlinie;
      const a = P(h.von), b = P(h.bis);
      plan.linien.push({ pts: [a, b], stil: 'hilfe' });
      plan.marken.push({ x: b[0], y: b[1] });
      streckenText(plan, a, b, kantenText(h.key, h.wert, o.kanten), 'hilfe');
    }
  }
  eckenAnzeigen(o, plan, m.namen, m.punkte.map((p, i) => ({ p: P(p), sichtbar: sicht.ecken[i] })));
}

/// waagrechter Schnitt in der Höhe h·Körperhöhe: Vieleck aus den Schnittstrecken der Flächen
function schnittVielflaechner(o, m, sicht, P, plan) {
  const zc = m.z0 + o.schnitt.h * (m.z1 - m.z0);
  const segmente = [];
  m.flaechen.forEach((f, fi) => {
    const pts = [];
    for (let i = 0; i < f.length; i++) {
      const p = m.punkte[f[i]], q = m.punkte[f[(i + 1) % f.length]];
      if (Math.abs(p[2] - zc) < EPS) pts.push(p);
      else if ((p[2] - zc) * (q[2] - zc) < 0) {
        const t = (zc - p[2]) / (q[2] - p[2]);
        pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, zc]);
      }
    }
    const eind = [];
    for (const p of pts) if (!eind.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1e-7)) eind.push(p);
    if (eind.length === 2) segmente.push({ a: eind[0], b: eind[1], f: fi });
  });
  if (segmente.length < 3) return;
  const alle = [];
  for (const sg of segmente) for (const p of [sg.a, sg.b]) if (!alle.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1e-7)) alle.push(p);
  const cx = alle.reduce((a, p) => a + p[0], 0) / alle.length, cy = alle.reduce((a, p) => a + p[1], 0) / alle.length;
  alle.sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
  plan.flaechen.push({ pts: alle.map(P), art: 'schnitt' });
  for (const sg of segmente) {
    const sichtbar = !sicht.flaechen[sg.f].hinten;
    if (!sichtbar && !o.verdeckt) continue;
    plan.linien.push({ pts: [P(sg.a), P(sg.b)], stil: sichtbar ? 'schnitt' : 'schnittverdeckt' });
  }
}

// ----- Rotationskörper -----

function planRund(o, rm, proj, P, plan) {
  const v = proj.v;
  const w = Math.hypot(v[0], v[1]);
  const phi = Math.atan2(v[1], v[0]);
  const alle = [];                      // alle Punkte für die Hülle (Füllung)
  const zeichneStuecke = (stuecke, sichtbarStil, verdecktStil) => {
    for (const st of stuecke) {
      const pts = st.pts.map(P);
      alle.push(...pts);
      if (!st.sichtbar && !o.verdeckt) continue;
      plan.linien.push({ pts, stil: st.sichtbar ? sichtbarStil : verdecktStil });
    }
  };
  const rechtester = (zz, rho) => {
    let best = null;
    for (let i = 0; i < 144; i++) {
      const t = ZWEI_PI * i / 144;
      const p = [rho * Math.cos(t), rho * Math.sin(t), zz];
      const q = P(p);
      if (!best || q[0] > best.q[0]) best = { p, q };
    }
    return best;
  };

  if (rm.kugel) {
    // Umriss: Großkreis senkrecht zu v
    let a = cross(v, [0, 0, 1]);
    if (laenge(a) < 1e-6) a = [1, 0, 0];
    a = einheit(a);
    const b = cross(v, a);
    const umriss = [];
    for (let i = 0; i <= 120; i++) {
      const t = ZWEI_PI * i / 120;
      umriss.push(P(add(mul(a, rm.r * Math.cos(t)), mul(b, rm.r * Math.sin(t)))));
    }
    alle.push(...umriss);
    plan.linien.push({ pts: umriss, stil: 'kante' });
    // Äquator
    zeichneStuecke(kreisStuecke(0, rm.r, false, mantelQ(rm.r, 0, v), phi), 'kante', 'verdeckt');
    if (o.diagonale) { /* Kugel ohne Raumdiagonale */ }
    const mz = P([0, 0, 0]);
    plan.marken.push({ x: mz[0], y: mz[1] });
    if (o.kanten !== 'aus') {
      // Radius zum rechten Umrisspunkt
      let best = umriss[0];
      for (const q of umriss) if (q[0] > best[0]) best = q;
      plan.linien.push({ pts: [mz, best], stil: 'hilfe' });
      streckenText(plan, mz, best, kantenText('r', rm.r, o.kanten), 'hilfe');
    }
    if (o.schnitt) schnittRund(o, rm, v, phi, P, plan, zeichneStuecke);
    eckenAnzeigen(o, plan, ['M'], [{ p: mz, sichtbar: true }]);
    plan.flaechen.unshift({ pts: huelle(alle), art: 'koerper' });
    return;
  }

  const q = mantelQ(rm.h, rm.r1 - rm.r2, v);
  const hatDeckel = rm.r2 > EPS;
  // Randkreise
  zeichneStuecke(kreisStuecke(rm.z0, rm.r1, v[2] < -EPS, q, phi), 'kante', 'verdeckt');
  if (hatDeckel) zeichneStuecke(kreisStuecke(rm.z1, rm.r2, v[2] > EPS, q, phi), 'kante', 'verdeckt');
  else alle.push(P([0, 0, rm.z1]));
  // Umrisslinien (Mantelnormale ⟂ v)
  if (w * rm.h > 1e-9 && Math.abs(q) < 1) {
    const d = Math.acos(q);
    for (const t of [phi - d, phi + d]) {
      plan.linien.push({
        pts: [P([rm.r1 * Math.cos(t), rm.r1 * Math.sin(t), rm.z0]), P([rm.r2 * Math.cos(t), rm.r2 * Math.sin(t), rm.z1])],
        stil: 'kante',
      });
    }
  }
  // Raumdiagonale des Zylinders
  if (o.diagonale && rm.art === 'zylinder') {
    const a = P([-rm.r1, 0, rm.z0]), b = P([rm.r2, 0, rm.z1]);
    plan.linien.push({ pts: [a, b], stil: 'diagonale' });
    if (o.kanten !== 'aus') streckenText(plan, a, b, kantenText('d', Math.hypot(2 * rm.r1, rm.h), o.kanten), 'diagonale');
  }
  // Schnittfläche
  if (o.schnitt) schnittRund(o, rm, v, phi, P, plan, zeichneStuecke);
  // Höhe und Radien
  const fuss = P([0, 0, rm.z0]), kopf = P([0, 0, rm.z1]);
  if (o.kanten !== 'aus') {
    plan.linien.push({ pts: [fuss, kopf], stil: 'hilfe' });
    plan.marken.push({ x: fuss[0], y: fuss[1] });
    if (hatDeckel) plan.marken.push({ x: kopf[0], y: kopf[1] });
    streckenText(plan, fuss, kopf, kantenText('h', rm.h, o.kanten), 'hilfe');
    const radien = [];
    if (rm.art === 'zylinder') radien.push({ key: 'r', z: rm.z1, rho: rm.r1 });
    else if (rm.art === 'kegel') radien.push({ key: 'r', z: rm.z0, rho: rm.r1 });
    else { radien.push({ key: 'R', z: rm.z0, rho: rm.r1 }); radien.push({ key: 'r', z: rm.z1, rho: rm.r2 }); }
    for (const rd of radien) {
      const mp = P([0, 0, rd.z]);
      const rp = rechtester(rd.z, rd.rho).q;
      plan.linien.push({ pts: [mp, rp], stil: 'hilfe' });
      streckenText(plan, mp, rp, kantenText(rd.key, rd.rho, o.kanten), 'hilfe');
    }
  }
  // Eckpunkte: Mittelpunkte (Spitze beim Kegel)
  const punkte3 = rm.art === 'kegel' ? [{ n: 'M', p: [0, 0, rm.z0] }, { n: 'S', p: [0, 0, rm.z1] }]
    : [{ n: 'M1', p: [0, 0, rm.z0] }, { n: 'M2', p: [0, 0, rm.z1] }];
  eckenAnzeigen(o, plan, punkte3.map((e) => e.n), punkte3.map((e) => ({ p: P(e.p), sichtbar: true })));
  plan.flaechen.unshift({ pts: huelle(alle), art: 'koerper' });
}

/// waagrechter Schnitt eines Rotationskörpers: Kreis in der Höhe z (Füllung und sichtbare/verdeckte Bögen)
function schnittRund(o, rm, v, phi, P, plan, zeichneStuecke) {
  const z = rm.z0 + o.schnitt.h * (rm.z1 - rm.z0);
  const { rho, A, B } = mantelAt(rm, z);
  if (rho < 1e-6) return;
  const voll = [];
  for (let i = 0; i < 96; i++) {
    const t = ZWEI_PI * i / 96;
    voll.push(P([rho * Math.cos(t), rho * Math.sin(t), z]));
  }
  plan.flaechen.push({ pts: voll, art: 'schnitt' });
  const st = kreisStuecke(z, rho, false, mantelQ(A, B, v), phi);
  for (const s of st) {
    if (!s.sichtbar && !o.verdeckt) continue;
    plan.linien.push({ pts: s.pts.map(P), stil: s.sichtbar ? 'schnitt' : 'schnittverdeckt' });
  }
  void zeichneStuecke;
}

/// konvexe Hülle (Andrew) – Umriss eines konvexen Körpers im Bild
export function huelle(punkte) {
  const p = punkte.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const unten = [];
  for (const q of p) { while (unten.length >= 2 && kreuz(unten[unten.length - 2], unten[unten.length - 1], q) <= 0) unten.pop(); unten.push(q); }
  const oben = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (oben.length >= 2 && kreuz(oben[oben.length - 2], oben[oben.length - 1], q) <= 0) oben.pop(); oben.push(q); }
  unten.pop(); oben.pop();
  return unten.concat(oben);
}

// ----- Netz -----

function planNetz(o, rm, proj, mitte, plan) {
  const m = rm.rund ? naeherung(rm) : rm;
  if (!m) return;
  const a = o.netz.auf;
  const oben = { er: [1, 0, 0], eu: [0, 1, 0], v: [0, 0, 1] };
  const mix = (p, q) => add(mul(p, 1 - a), mul(q, a));
  const er = mix(proj.er, oben.er), eu = mix(proj.eu, oben.eu), v = mix(proj.v, oben.v);
  const s = o.massstab;
  const P = (p) => { const q = sub(p, mitte); return [dot(er, q) * s, -dot(eu, q) * s]; };
  const flaechen = netzFlaechen(m, a).map((f) => {
    const z = f.punkte.reduce((acc, p) => add(acc, p), [0, 0, 0]);
    return { ...f, tiefe: dot(mul(z, 1 / f.punkte.length), v) };
  });
  flaechen.sort((p, q) => p.tiefe - q.tiefe);
  const rundMantel = !!rm.rund;
  // Kanten zwischen zwei Mantelflächen eines Rotationskörpers sind keine Falzkanten
  const nachbar = new Map();
  m.kanten.forEach((k) => {
    const mantel = k.f.length === 2 && k.f.every((i) => m.flaechenArt[i] === 'mantel');
    nachbar.set(k.a + ',' + k.b, rundMantel && mantel);
  });
  for (const f of flaechen) {
    const idx = m.flaechen[f.f];
    const fein = idx.map((i, j) => {
      const k = idx[(j + 1) % idx.length];
      return !!nachbar.get(Math.min(i, k) + ',' + Math.max(i, k));
    });
    plan.flaechen.push({ pts: f.punkte.map(P), art: 'netz', fein, tiefe: f.tiefe });
  }
  plan.netz = true;
}
