// graph.js – Rechenkern des Funktionsgraphen (F10), rein, ohne DOM, mit JavaScriptCore testbar.
// Die Analyse (Nullstellen, Extrema, Wendepunkte, Schnittpunkte, Integral) steckt in kern/analyse.js, die Terme in
// kern/ausdruck.js; beide stammen aus temmchen/fx991 bzw. RPN42 (MIT, © Tom Bleyer) und liefern bitgleiche Ergebnisse
// wie die RPN42-Werkzeuge. Hier stehen das Objekt, die Übersetzung der Funktionsliste (mit Parametern und Verweisen
// auf andere Funktionen), die Untersuchungen mit denselben Stützstellenzahlen wie RPN42 (1600 für Merkmale und
// Schnittpunkte, 3000 für die Flächen), Tangente und Normale (Rechenweg von RPN42 „Analysis“), die Fläche zwischen
// zwei Kurven und die Wertetabelle.
//
// Objekt (Weltkoordinaten in mm, y nach unten; (x|y) ist die linke obere Ecke der Zeichenfläche b × h):
//   graph { x, y, b, h, bereich: { xMin, xMax, yMin, yMax }, einheit: { x, y } (mm je Einheit; b = Breite des Bereichs ·
//     einheit.x), funktionen: [{ name: 'f', term: 'a*sin(b*x+c)', farbe, sichtbar?, strich? }],
//     parameter: { a: { wert, min, max, schritt } }, gitter, achsen, winkel?: 'rad' | 'grad', titel?, legende?,
//     beschriftung?: 'werte' | 'kurz' | 'aus', untersuchung: { nullstellen, extrema, wendepunkte, schnittpunkte },
//     markierungen: [Markierung], stil }
//   Markierung (nur endliche Zahlen):
//     { art: 'nullstelle' | 'yAchse' | 'maximum' | 'minimum' | 'wendepunkt' | 'sattelpunkt', f, x, y, index, auto: true }
//     { art: 'schnittpunkt', f, f2, x, y, index, auto: true }
//     { art: 'tangente' | 'normale', f, x, y, m }       (m = Steigung der Geraden; senkrecht: true, wenn sie lotrecht ist)
//     { art: 'flaeche', f, f2?, von, bis, wert (Integral), flaeche (Betrag), stuecke: [[von, bis, Wert]] }
//   Automatische Markierungen (auto) folgen den Schaltern in `untersuchung`; tangente, normale und flaeche setzt der
//   Nutzer. Jede Änderung an Termen, Parametern, Bereich oder Winkelmodus rechnet alle Markierungen neu (anwende()).
import {
  liesTerm, mitWinkel, ableitung, uebersetze, variablen, Parameter, AusdruckFehler, N,
} from './ausdruck.js';
import { untersuche, schnittpunkte, integral, nullstellen } from './analyse.js';
import { schoeneZahl } from './diagramm.js';
import { zahl, MINUS } from './zahlformat.js';

export const NAMEN = ['f', 'g', 'h', 'p', 'q', 'r'];
export const FARBEN = ['blau', 'rot', 'gruen', 'orange', 'violett', 'tuerkis'];
export const MAX_FUNKTIONEN = NAMEN.length;
export const MAX_MARKIERUNGEN = 80;
export const STUETZSTELLEN = 1600;            // Merkmale und Schnittpunkte (wie RPN42)
export const STUETZSTELLEN_FLAECHE = 3000;    // Nullstellen für die Fläche (wie RPN42)
export const RAND = { links: 11, rechts: 8, oben: 8, unten: 9 };   // mm um die Zeichenfläche: Zahlen, Pfeile, Titel
export const LEGENDE_ZEILE = 4.8;             // mm je Zeile der Legende unter der Zeichenfläche
export const EINHEIT_STANDARD = 10;           // mm: 1 Einheit ≙ 1 cm
export const MIN_ZEICHENFLAECHE = 20;         // mm
export const MAX_ZEICHENFLAECHE = 3000;       // mm
export const PARAMETER_STANDARD = { wert: 1, min: -10, max: 10, schritt: 0.1 };
export const ARTEN_AUTO = ['nullstelle', 'yAchse', 'maximum', 'minimum', 'wendepunkt', 'sattelpunkt', 'schnittpunkt'];
export const KUERZEL = {
  nullstelle: 'N', yAchse: 'S', maximum: 'H', minimum: 'T', wendepunkt: 'W', sattelpunkt: 'SP', schnittpunkt: 'S',
};

const fin = Number.isFinite;
const smax = (x, y) => (y >= x ? y : x);
const smin = (x, y) => (y < x ? y : x);
const klemme = (v, a, b) => Math.min(b, Math.max(a, v));
const GRAD = Math.PI / 180;

// MARK: Neues Objekt

/// Standardfunktionen für neue Graphen: 'funktion' (sin x), 'parameter' (a·sin(b·x + c)), 'leer'
export const STARTARTEN = {
  leer: [],
  funktion: [{ name: 'f', term: 'sin(x)', farbe: 'blau', sichtbar: true }],
  parameter: [{ name: 'f', term: 'a*sin(b*x+c)', farbe: 'blau', sichtbar: true }],
};

/// neuer Graph; (x|y) linke obere Ecke, b × h mm; opt: { einheit (mm), start }
export function neuerGraph(x, y, b = 120, h = 80, opt = {}) {
  const e = opt.einheit > 0 ? opt.einheit : EINHEIT_STANDARD;
  const nx = klemme(Math.round(b / e), 2, 60), ny = klemme(Math.round(h / e), 2, 60);
  const xMin = -Math.floor(nx / 2), yMin = -Math.floor(ny / 2);
  const funktionen = JSON.parse(JSON.stringify(STARTARTEN[opt.start] || STARTARTEN.funktion));
  const o = {
    typ: 'graph', x, y, b: nx * e, h: ny * e,
    bereich: { xMin, xMax: xMin + nx, yMin, yMax: yMin + ny },
    einheit: { x: e, y: e },
    funktionen, parameter: {}, gitter: true, achsen: true, winkel: 'rad', legende: true, beschriftung: 'werte',
    untersuchung: { nullstellen: false, extrema: false, wendepunkte: false, schnittpunkte: false },
    markierungen: [],
    stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' },
  };
  o.parameter = ergaenzeParameter(o);
  return o;
}

/// freier Name für eine neue Funktion (null, wenn alle vergeben)
export function freierName(o) {
  const benutzt = new Set((o.funktionen || []).map((f) => f.name));
  return NAMEN.find((n) => !benutzt.has(n)) || null;
}

export function freieFarbe(o) {
  const benutzt = (o.funktionen || []).map((f) => f.farbe);
  return FARBEN.find((c) => !benutzt.includes(c)) || FARBEN[(o.funktionen || []).length % FARBEN.length];
}

// MARK: Bereich, Einheit, Abbildung

/// Felder { bereich, einheit, b, h } nach einer Änderung von Bereich und/oder Einheit (mm je Einheit) – die linke
/// obere Ecke bleibt; null bei unbrauchbaren Werten
export function bereichFelder(o, teil = {}) {
  const bereich = { ...o.bereich, ...(teil.bereich || {}) };
  const einheit = { ...(o.einheit || { x: EINHEIT_STANDARD, y: EINHEIT_STANDARD }), ...(teil.einheit || {}) };
  for (const v of [bereich.xMin, bereich.xMax, bereich.yMin, bereich.yMax, einheit.x, einheit.y]) if (!fin(v)) return null;
  if (!(bereich.xMax - bereich.xMin > 1e-9) || !(bereich.yMax - bereich.yMin > 1e-9)) return null;
  if (!(einheit.x > 0) || !(einheit.y > 0)) return null;
  const b = (bereich.xMax - bereich.xMin) * einheit.x, h = (bereich.yMax - bereich.yMin) * einheit.y;
  if (b < MIN_ZEICHENFLAECHE || h < MIN_ZEICHENFLAECHE || b > MAX_ZEICHENFLAECHE || h > MAX_ZEICHENFLAECHE) return null;
  return { bereich, einheit, b, h };
}

/// Umrechnung zwischen Werten und mm: zuMm(x, y) → [mx, my], zuWert(mx, my) → [x, y]
export function abbildung(o) {
  const r = o.bereich;
  const ex = o.b / (r.xMax - r.xMin), ey = o.h / (r.yMax - r.yMin);
  const unten = o.y + o.h;
  return {
    ex, ey, x0: o.x, y0: o.y, x1: o.x + o.b, y1: unten,
    zuMm: (x, y) => [o.x + (x - r.xMin) * ex, unten - (y - r.yMin) * ey],
    zuWert: (mx, my) => [r.xMin + (mx - o.x) / ex, r.yMin + (unten - my) / ey],
  };
}

/// Schritt der Beschriftung einer Achse: mindestens minMm Abstand (mm) zwischen zwei Teilstrichen
export function achsenSchritt(mmJeEinheit, minMm = 10) {
  return schoeneZahl(minMm / mmJeEinheit, false);
}

/// Werte der Teilstriche zwischen von und bis im Abstand s
export function striche(von, bis, s) {
  const aus = [];
  if (!(s > 0) || !fin(von) || !fin(bis) || (bis - von) / s > 400) return aus;
  for (let i = Math.ceil(von / s - 1e-9); i * s <= bis + s * 1e-9; i++) {
    let v = i * s;
    if (Math.abs(v) < s * 1e-9) v = 0;
    aus.push(Number(v.toPrecision(12)));
  }
  return aus;
}

// MARK: Terme übersetzen

/// Rumpf eines Terms: „f(x) = …“ und „y = …“ vorn werden abgeschnitten
export function termRumpf(text) {
  return String(text || '').replace(/^\s*(?:[A-Za-z](?:_?\d+)?\s*\(\s*x\s*\)|y)\s*=(?!=)/, '').trim();
}

function ersetzeVariable(n, name, neu) {
  const r = (a) => ersetzeVariable(a, name, neu);
  switch (n.k) {
    case 'v': return n.n === name ? neu : n;
    case 'neg': return N.neg(r(n.a));
    case 'add': return N.add(r(n.a), r(n.b));
    case 'sub': return N.sub(r(n.a), r(n.b));
    case 'mul': return N.mul(r(n.a), r(n.b));
    case 'div': return N.div(r(n.a), r(n.b));
    case 'pow': return N.pow(r(n.a), r(n.b));
    case 'fn': return N.fn(n.f, n.args.map(r));
    case 'user': return N.user(n.n, n.o, r(n.a));
    case 'nd': return N.nd(r(n.a));
    default: return n;
  }
}

/// Verweise auf andere Funktionen (g(x) = f(x) + 1, f′(x)) durch deren Terme ersetzen
function setzeEin(n, defs, kette) {
  const r = (a) => setzeEin(a, defs, kette);
  switch (n.k) {
    case 'user': {
      const arg = r(n.a);
      const def = defs.get(n.n);
      if (!def) throw new AusdruckFehler('graph.fehler.bezug', `Die Funktion „${n.n}“ ist fehlerhaft`, n.n);
      if (kette.includes(n.n)) throw new AusdruckFehler('graph.fehler.zirkel', `Zirkelbezug bei „${n.n}“`, n.n);
      let rumpf = setzeEin(def, defs, [...kette, n.n]);
      for (let i = 0; i < n.o; i++) rumpf = ableitung(rumpf, 'x');
      return ersetzeVariable(rumpf, 'x', arg);
    }
    case 'neg': return N.neg(r(n.a));
    case 'add': return N.add(r(n.a), r(n.b));
    case 'sub': return N.sub(r(n.a), r(n.b));
    case 'mul': return N.mul(r(n.a), r(n.b));
    case 'div': return N.div(r(n.a), r(n.b));
    case 'pow': return N.pow(r(n.a), r(n.b));
    case 'fn': return N.fn(n.f, n.args.map(r));
    case 'nd': return N.nd(r(n.a));
    default: return n;
  }
}

function hatNd(n) {
  switch (n.k) {
    case 'nd': return true;
    case 'neg': case 'user': return hatNd(n.a);
    case 'add': case 'sub': case 'mul': case 'div': case 'pow': return hatNd(n.a) || hatNd(n.b);
    case 'fn': return n.args.some(hatNd);
    default: return false;
  }
}

const meldungVon = (e) => (e instanceof AusdruckFehler
  ? { schluessel: e.schluessel, werte: e.werte, text: e.message }
  : { schluessel: 'ausdruck.ungueltig', werte: [], text: 'Ungültiger Term' });

const parseSpeicher = new Map();
const rechenSpeicher = new Map();

/// Terme lesen (ohne Parameterwerte): { zeilen: [{ name, term, farbe, sichtbar, strich, knoten, fehler }], namen: [Parameter] }
function lies(o) {
  const rows = Array.isArray(o.funktionen) ? o.funktionen : [];
  const schluessel = JSON.stringify([rows.map((r) => [r.name, r.term]), o.winkel || 'rad']);
  let e = parseSpeicher.get(schluessel);
  if (!e) {
    const namenMenge = new Set(rows.map((r) => r.name));
    const zeilen = rows.map((r) => {
      const z = { name: r.name, term: String(r.term || ''), knoten: null, fehler: null };
      try {
        const andere = new Set(namenMenge);
        andere.delete(r.name);
        let kn = liesTerm(termRumpf(z.term), 'graph', andere);
        if (o.winkel === 'grad') kn = mitWinkel(kn, GRAD);
        z.knoten = kn;
      } catch (err) { z.fehler = meldungVon(err); }
      return z;
    });
    // Verweise einsetzen
    const defs = new Map();
    for (const z of zeilen) if (z.knoten) defs.set(z.name, z.knoten);
    for (const z of zeilen) {
      if (!z.knoten) continue;
      try { z.eingesetzt = setzeEin(z.knoten, defs, [z.name]); } catch (err) { z.knoten = null; z.fehler = meldungVon(err); }
    }
    const namen = [];
    for (const z of zeilen) {
      if (!z.knoten) continue;
      for (const v of variablen(z.eingesetzt)) if (v !== 'x' && !namen.includes(v)) namen.push(v);
    }
    e = { zeilen, namen };
    if (parseSpeicher.size > 80) parseSpeicher.clear();
    parseSpeicher.set(schluessel, e);
  }
  return e;
}

/// Namen der Parameter (alle Buchstaben außer x in den Termen) in der Reihenfolge des Auftretens
export function parameterNamen(o) { return lies(o).namen.slice(); }

/// Parameter-Tabelle: bestehende Einträge bleiben, neue Namen bekommen Standardwerte (die Schieberegler)
export function ergaenzeParameter(o) {
  const alt = o.parameter || {};
  const neu = { ...alt };
  for (const n of lies(o).namen) if (!neu[n]) neu[n] = { ...PARAMETER_STANDARD };
  return neu;
}

const wertVon = (o, n) => {
  const p = o.parameter && o.parameter[n];
  return p && fin(p.wert) ? p.wert : PARAMETER_STANDARD.wert;
};

/// übersetzte Funktionen: { fns: [{ index, name, term, farbe, sichtbar, strich, f, d1, d2, exakt, fehler }], namen }
/// f, d1, d2 sind Funktionen (x) → Zahl; bei einem Fehler im Term stehen sie auf null
export function kompiliere(o) {
  const g = lies(o);
  const werte = g.namen.map((n) => wertVon(o, n));
  const schluessel = JSON.stringify([(o.funktionen || []).map((r) => [r.name, r.term]), o.winkel || 'rad', werte]);
  let e = rechenSpeicher.get(schluessel);
  if (!e) {
    const P = new Parameter();
    g.namen.forEach((n, i) => P.setze(n, werte[i]));
    const fns = g.zeilen.map((z, index) => {
      const r = { index, name: z.name, f: null, d1: null, d2: null, exakt: false, fehler: z.fehler };
      if (!z.knoten) return r;
      try {
        const kn = z.eingesetzt;
        const n1 = ableitung(kn, 'x'), n2 = ableitung(n1, 'x');
        r.f = uebersetze(kn, { parameter: P });
        try { r.d1 = uebersetze(n1, { parameter: P }); r.d2 = uebersetze(n2, { parameter: P }); } catch (err) { r.d1 = null; r.d2 = null; }
        r.exakt = !hatNd(n1) && !hatNd(n2);
      } catch (err) { r.f = null; r.fehler = meldungVon(err); }
      return r;
    });
    e = { fns, namen: g.namen };
    if (rechenSpeicher.size > 60) rechenSpeicher.clear();
    rechenSpeicher.set(schluessel, e);
  }
  // Darstellungsfelder gehören nicht in den Zwischenspeicher (Farbe und Sichtbarkeit ändern sich ohne Neuübersetzung)
  const zeilen = o.funktionen || [];
  return {
    namen: e.namen,
    fns: e.fns.map((r, i) => ({
      ...r, term: (zeilen[i] && zeilen[i].term) || '', farbe: (zeilen[i] && zeilen[i].farbe) || FARBEN[i % FARBEN.length],
      sichtbar: !zeilen[i] || zeilen[i].sichtbar !== false, strich: !!(zeilen[i] && zeilen[i].strich),
    })),
  };
}

/// Funktion mit dem Namen name (nur fehlerfreie) oder null
export function funktionNamens(k, name) { return k.fns.find((z) => z.name === name && z.f) || null; }

// MARK: Untersuchungen

const eingabe = (z) => ({ name: z.name, f: z.f, d1: z.d1, d2: z.d2, exakt: z.exakt });

/// Merkmale einer Funktion im Bereich (wie RPN42 CurveAnalysis.analyze): [{ art, x, y, index }]
export function merkmale(z, bereich, wendepunkte = true, n = STUETZSTELLEN) {
  return untersuche(eingabe(z), bereich.xMin, bereich.xMax, bereich.yMin, bereich.yMax, n, wendepunkte);
}

/// Schnittpunkte zweier Funktionen im Bereich (wie RPN42 CurveAnalysis.intersections): [[x, y]]
export function schnitte(za, zb, bereich, n = STUETZSTELLEN) {
  return schnittpunkte({ f: za.f, d1: za.d1 }, { f: zb.f, d1: zb.d1 }, bereich.xMin, bereich.xMax, bereich.yMin, bereich.yMax, n);
}

/// Tangente und Normale in x0 (Rechenweg der Analysis von RPN42: Rundungsrauschen am Scheitel wird 0)
/// → { x, y, m, b, werte: [f, f′, f″], normale: { m, b } | null (null bei waagerechter Tangente: die Normale ist lotrecht) }
export function tangenteBei(z, x0) {
  if (!z || !z.f || !fin(x0)) return null;
  const lokal = (g, x) => {
    if (!g) return NaN;
    const y = g(x);
    const h = 1e-3 * smax(Math.abs(x), 1e-9);
    const ref = smax(smax(Math.abs(g(x - h)), Math.abs(g(x + h))), Math.abs(y));
    return fin(y) && Math.abs(y) < 1e-9 * ref ? 0 : y;
  };
  const y0 = lokal(z.f, x0), m = lokal(z.d1, x0), m2 = lokal(z.d2, x0);
  if (!(fin(y0) && fin(m))) return null;
  return {
    x: x0, y: y0, m, b: y0 - m * x0, werte: [y0, m, m2],
    normale: m !== 0 ? { m: -1 / m, b: y0 + x0 / m } : null,
  };
}

/// Fläche zwischen f und g (oder der x-Achse, wenn zg null) von a bis b, wie die „Analysis“ von RPN42:
/// → { von, bis, integral, flaeche, stuecke: [[von, bis, Wert]], nullstellen, pol }
export function flaecheZwischen(zf, zg, a, b) {
  if (!zf || !zf.f || !fin(a) || !fin(b) || a === b) return null;
  const lo = smin(a, b), hi = smax(a, b);
  const f = zf.f, d1 = zf.d1;
  const g = zg && zg.f ? zg.f : null;
  const h = g ? (x) => f(x) - g(x) : f;
  const dh = g ? (zg.d1 && d1 ? (x) => d1(x) - zg.d1(x) : null) : d1;
  // Pole: Stichprobe wie RPN42
  let pol = false;
  const proben = [];
  for (let i = 0; i <= 600; i++) {
    const y = f(lo + (hi - lo) * i / 600);
    if (!fin(y)) pol = true; else proben.push(Math.abs(y));
  }
  proben.sort((p, q) => p - q);
  if (proben.length) {
    const med = proben[Math.floor(proben.length / 2)], mx = proben[proben.length - 1];
    if (mx > 1e7 * smax(med, 1e-12)) pol = true;
  }
  let lmax = null, lmin = null;
  for (let i = 0; i <= 300; i++) {
    const y = h(lo + (hi - lo) * i / 300);
    if (!fin(y)) continue;
    if (lmax === null || lmax < y) lmax = y;
    if (lmin === null || y < lmin) lmin = y;
  }
  const ySkala = smax((lmax === null ? 1 : lmax) - (lmin === null ? 0 : lmin), 1e-12);
  const zs = nullstellen(h, dh, lo, hi, STUETZSTELLEN_FLAECHE, ySkala).filter((z) => z > lo + 1e-12 * (hi - lo) && z < hi - 1e-12 * (hi - lo));
  const schnitt = [lo, ...zs, hi];
  const stuecke = [];
  let flaeche = 0;
  for (let i = 0; i < schnitt.length - 1; i++) {
    const p = integral(h, schnitt[i], schnitt[i + 1]).wert;
    stuecke.push([schnitt[i], schnitt[i + 1], p]);
    flaeche += Math.abs(p);
  }
  // ∫ (f − g) über [lo, hi] (ohne g: ∫ f); Rundungsreste bei symmetrischen Flächen (Sinus über eine Periode) werden 0
  let wert = integral(h, lo, hi).wert;
  if (fin(wert) && flaeche > 0 && Math.abs(wert) < 1e-12 * flaeche) wert = 0;
  return { von: lo, bis: hi, integral: wert, flaeche: fin(flaeche) ? flaeche : NaN, stuecke, nullstellen: zs, pol };
}

// MARK: Markierungen

const MARK_ZAHLEN = ['x', 'y', 'm', 'von', 'bis', 'wert', 'flaeche'];

function brauchbar(m) {
  for (const k of MARK_ZAHLEN) if (m[k] !== undefined && !fin(m[k])) return false;
  return !(m.stuecke && m.stuecke.some((p) => !p.every(fin)));
}

/// automatische Markierungen nach den Schaltern → [Markierung] (auto: true)
export function berechneAuto(o, k = kompiliere(o), flags = o.untersuchung || {}) {
  const aus = [];
  const zeilen = k.fns.filter((z) => z.sichtbar && z.f);
  if (flags.nullstellen || flags.extrema || flags.wendepunkte) {
    for (const z of zeilen) {
      for (const p of merkmale(z, o.bereich, !!flags.wendepunkte)) {
        const art = p.art;
        const an = (art === 'nullstelle' || art === 'yAchse') ? flags.nullstellen
          : (art === 'maximum' || art === 'minimum') ? flags.extrema : flags.wendepunkte;
        if (an) aus.push({ art, f: z.name, x: p.x, y: p.y, index: p.index, auto: true });
      }
    }
  }
  if (flags.schnittpunkte) {
    const s = [];
    for (let i = 0; i < zeilen.length; i++) {
      for (let j = i + 1; j < zeilen.length; j++) {
        for (const [x, y] of schnitte(zeilen[i], zeilen[j], o.bereich)) s.push({ art: 'schnittpunkt', f: zeilen[i].name, f2: zeilen[j].name, x, y, index: s.length + 1, auto: true });
      }
    }
    if (s.length === 1) s[0].index = 0;
    aus.push(...s);
  }
  return aus.filter(brauchbar);
}

/// Markierung des Nutzers (Tangente, Normale, Fläche) mit den Werten der aktuellen Funktionen neu rechnen; null, wenn
/// die Funktion fehlt oder die Stelle nicht berechenbar ist
function frisch(m, k) {
  const z = funktionNamens(k, m.f);
  if (!z) return null;
  if (m.art === 'tangente' || m.art === 'normale') {
    const t = tangenteBei(z, m.x);
    if (!t) return null;
    if (m.art === 'tangente') return { art: 'tangente', f: m.f, x: t.x, y: t.y, m: t.m };
    if (!t.normale) return { art: 'normale', f: m.f, x: t.x, y: t.y, m: 0, senkrecht: true };
    return { art: 'normale', f: m.f, x: t.x, y: t.y, m: t.normale.m };
  }
  if (m.art === 'flaeche') {
    const zg = m.f2 ? funktionNamens(k, m.f2) : null;
    if (m.f2 && !zg) return null;
    const r = flaecheZwischen(z, zg, m.von, m.bis);
    if (!r) return null;
    const aus = { art: 'flaeche', f: m.f, von: r.von, bis: r.bis, wert: r.integral, flaeche: r.flaeche, stuecke: r.stuecke };
    if (m.f2) aus.f2 = m.f2;
    return aus;
  }
  return null;
}

/// alle Markierungen neu rechnen: automatische nach den Schaltern, Tangenten, Normalen und Flächen aus ihrer
/// Definition (Funktion, Stelle bzw. Grenzen)
export function erneuereMarken(o) {
  const k = kompiliere(o);
  const hand = [];
  for (const m of o.markierungen || []) {
    if (m.auto) continue;
    const n = frisch(m, k);
    if (n && brauchbar(n)) hand.push(n);
  }
  return [...berechneAuto(o, k), ...hand].slice(0, MAX_MARKIERUNGEN);
}

/// Felder für eine Änderung des Graphen: rechnet Rahmen (bei geänderter Einheit oder geändertem Bereich), Parameter
/// (bei geänderten Termen) und alle Markierungen neu. teil: gewünschte Felder; `bereich` und `einheit` dürfen
/// Teilobjekte sein ({ xMax: 8 }). → Felder für die Operation 'aendern' oder null bei unbrauchbarem Bereich
export function anwende(o, teil) {
  const felder = { ...teil };
  if (teil.bereich || teil.einheit) {
    const f = bereichFelder(o, { bereich: teil.bereich, einheit: teil.einheit });
    if (!f) return null;
    Object.assign(felder, f);
  }
  const neu = { ...o, ...felder };
  if (teil.funktionen || teil.winkel) felder.parameter = ergaenzeParameter(neu);
  neu.parameter = felder.parameter || neu.parameter;
  if (teil.markierungen) neu.markierungen = teil.markierungen;
  if ((neu.markierungen || []).length || Object.values(neu.untersuchung || {}).some(Boolean)) felder.markierungen = erneuereMarken(neu);
  return felder;
}

/// bestimmtes Integral von f über [a, b] (wie RPN42; Rundungsreste bei symmetrischen Flächen → 0)
export function bestimmtesIntegral(z, a, b) {
  if (!z || !z.f) return NaN;
  return integral(z.f, a, b).wert;
}

// MARK: Texte

const TIEF = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
const tief = (n) => String(n).split('').map((c) => TIEF[+c] ?? c).join('');

/// Kurzname einer Markierung: „N₁“, „H“, „S₂“, „SP“
export function markeKurz(m) {
  return (KUERZEL[m.art] || '') + (m.index > 0 ? tief(m.index) : '') + (m.art === 'yAchse' ? 'y' : '');
}

/// Zahl für die Anzeige (Dezimalkomma in DE/FR) mit stellen Nachkommastellen, ohne Endnullen
export function wertText(v, stellen = 2) { return zahl(v, stellen, { kuerzen: true }); }

/// „(−1,41 | 3,83)“
export function punktText(x, y, stellen = 2) { return `(${wertText(x, stellen)} | ${wertText(y, stellen)})`; }

/// Markierung mit Namen und Koordinaten: „H(−1,41 | 3,83)“ (Tangente und Normale als Geradengleichung)
export function markeText(m, stellen = 2) {
  if (m.art === 'tangente' || m.art === 'normale') return geradenText(m, stellen);
  if (m.art === 'flaeche') return `A = ${wertText(m.flaeche, stellen + 1)} · ∫ = ${wertText(m.wert, stellen + 1)}`;
  return markeKurz(m) + punktText(m.x, m.y, stellen);
}

/// Gleichung der Geraden durch (x|y) mit Steigung m: „y = −1,5·x“, „y = 0,67·x − 2,17“, lotrecht: „x = 2“
export function geradenText(m, stellen = 2) {
  if (m.senkrecht) return 'x = ' + wertText(m.x, stellen);
  const b = m.y - m.m * m.x;
  const st = Math.abs(m.m) < 5e-13 ? '' : (Math.abs(Math.abs(m.m) - 1) < 5e-13 ? (m.m < 0 ? MINUS : '') : wertText(m.m, stellen) + '·') + (Math.abs(m.m) < 5e-13 ? '' : 'x');
  const bb = Math.abs(b) < 5e-13 ? 0 : b;
  if (!st) return 'y = ' + wertText(bb, stellen);
  if (bb === 0) return 'y = ' + st;
  return 'y = ' + st + (bb < 0 ? ' ' + MINUS + ' ' : ' + ') + wertText(Math.abs(bb), stellen);
}

/// „f(x) = a·sin(b·x + c)“ für die Legende (Malpunkte, Zeichen nach DIN)
export function legendenText(z, einheit = 'x') {
  const t = termRumpf(z.term).replace(/\*/g, '·').replace(/-/g, MINUS).replace(/\s+/g, ' ');
  return `${z.name}(${einheit}) = ${t}`;
}

// MARK: Wertetabelle

/// Wertetabelle der Funktionen namen (Standard: alle sichtbaren) von von bis bis im Abstand schritt (höchstens 500 Zeilen)
/// → { kopf: ['x', 'f(x)', …], namen, zeilen: [[x, y1, y2 …]] } (nicht endliche Werte als null)
export function wertetabelle(o, opt = {}) {
  const k = kompiliere(o);
  const r = o.bereich;
  const von = fin(opt.von) ? opt.von : r.xMin, bis = fin(opt.bis) ? opt.bis : r.xMax;
  const schritt = opt.schritt > 0 ? opt.schritt : schoeneZahl((bis - von) / 10, true);
  const fns = (opt.namen ? k.fns.filter((z) => opt.namen.includes(z.name)) : k.fns.filter((z) => z.sichtbar)).filter((z) => z.f);
  const n = Math.min(500, Math.floor((bis - von) / schritt + 1e-9) + 1);
  const zeilen = [];
  for (let i = 0; i < n; i++) {
    const x = Number((von + i * schritt).toPrecision(12));
    zeilen.push([x, ...fns.map((z) => { const y = z.f(x); return fin(y) ? (Math.abs(y) < 1e-12 ? 0 : y) : null; })]);
  }
  return { kopf: ['x', ...fns.map((z) => `${z.name}(x)`)], namen: fns.map((z) => z.name), zeilen };
}

/// Zahl der Nachkommastellen (0 … 3), mit der alle Werte der Tabelle gleich lang und ohne Verlust geschrieben werden
export function tabellenStellen(tab) {
  for (let st = 0; st <= 3; st++) {
    const f = Math.pow(10, st);
    if (tab.zeilen.every((z) => z.every((v) => v === null || Math.abs(Math.round(v * f) / f - v) < 1e-9 * Math.max(1, Math.abs(v))))) return st;
  }
  return 3;
}

/// Zeilen der Tabelle als Zeichenketten (erste Zeile = Kopf): Zahlen mit Dezimalkomma bzw. -punkt je Sprache,
/// nicht definierte Werte als „–“; fest = alle Werte mit derselben Stellenzahl (für die Tafel), sonst ohne Endnullen
export function tabellenZeilen(tab, stellen = 3, fest = false) {
  const fmt = (v) => (v === null ? '–' : zahl(v, stellen, { kuerzen: !fest }));
  return [tab.kopf, ...tab.zeilen.map((z) => z.map(fmt))];
}

/// Tabelle als Text: Spalten durch Tabulator (zum Einfügen in Tabellenkalkulationen)
export function tabellenText(tab, stellen = 3) {
  return tabellenZeilen(tab, stellen).map((z) => z.join('\t')).join('\n');
}

// MARK: Kurven für die Darstellung

/// Polylinien der Funktion f im Bereich, in mm: [[x0, y0, x1, y1, …], …]; Lücken (nicht definiert, Pole, Sprünge)
/// beenden eine Linie. n Stützstellen über die Breite, Ausreißer weit außerhalb der Fläche werden begrenzt.
export function kurvenLinien(o, f, n = 0) {
  const a = abbildung(o);
  const r = o.bereich;
  const m = n > 0 ? n : Math.max(240, Math.min(2000, Math.round(o.b * 4)));
  const aus = [];
  let akt = [];
  let letzt = null;
  const schluss = () => { if (akt.length >= 4) aus.push(akt); akt = []; };
  const hoehe = o.h;
  for (let i = 0; i <= m; i++) {
    const x = r.xMin + (r.xMax - r.xMin) * i / m;
    const y = f(x);
    if (!fin(y)) { schluss(); letzt = null; continue; }
    const p = a.zuMm(x, y);
    // weit außerhalb: auf einen Streifen begrenzen, aber die Linie nicht über einen Pol hinweg verbinden
    if (letzt && Math.abs(p[1] - letzt[1]) > 4 * hoehe && (p[1] - a.y0 - hoehe / 2) * (letzt[1] - a.y0 - hoehe / 2) < 0) { schluss(); }
    const py = Math.max(a.y0 - 2 * hoehe, Math.min(a.y1 + 2 * hoehe, p[1]));
    akt.push(p[0], py);
    letzt = p;
  }
  schluss();
  return aus;
}

/// Höhe der Legende (mm) unter der Zeichenfläche: eine Zeile je Funktion mit Term und eine für die Parameter
export function legendenHoehe(o) {
  if (o.legende === false) return 0;
  const n = (o.funktionen || []).filter((f) => String(f.term || '').trim() !== '').length;
  if (!n) return 0;
  return (n + (parameterNamen(o).length ? 1 : 0)) * LEGENDE_ZEILE + 1.5;
}

/// Weltpunkt (x|y) in mm von Markierungen, die einen Punkt haben (für Fang und Grenzen)
export function markenPunkte(o) {
  return (o.markierungen || []).filter((m) => m.art !== 'flaeche' && fin(m.x) && fin(m.y)).map((m) => abbildung(o).zuMm(m.x, m.y));
}

/// Abstand des Punkts (mx|my) (mm) von der Kurve von f – kleinste Entfernung zu Streckenstücken in der Umgebung
export function abstandZurKurve(o, f, mx, my, tol) {
  const a = abbildung(o);
  const [x] = a.zuWert(mx, my);
  const w = tol / a.ex;
  let best = Infinity, vor = null;
  for (let i = -4; i <= 4; i++) {
    const xi = x + i * w / 2;
    const y = f(xi);
    if (!fin(y)) { vor = null; continue; }
    const p = a.zuMm(xi, y);
    if (vor) {
      const dx = p[0] - vor[0], dy = p[1] - vor[1], l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((mx - vor[0]) * dx + (my - vor[1]) * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(mx - (vor[0] + t * dx), my - (vor[1] + t * dy)));
    }
    best = Math.min(best, Math.hypot(mx - p[0], my - p[1]));
    vor = p;
  }
  return best;
}

// MARK: Beschriftungen ohne Kollision

/// Schneidet die Strecke (x1|y1)–(x2|y2) das Rechteck b = [x0, y0, x1, y1]? (Liang-Barsky)
export function streckeSchneidetBox(x1, y1, x2, y2, b) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy], q = [x1 - b[0], b[2] - x1, y1 - b[1], b[3] - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

const boxenUeberlappen = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/// Kosten einer Lage: Zahl der Zusammenstöße mit Beschriftungen/Punkten (boxen) und Linien (Kurven, Achsen;
/// jede Linie flach [x0, y0, x1, y1, …]). 0 = frei.
function kollisionen(b, boxen, linien) {
  let n = 0;
  for (const c of boxen) if (boxenUeberlappen(b, c)) n++;
  for (const l of linien) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const x1 = l[i], y1 = l[i + 1], x2 = l[i + 2], y2 = l[i + 3];
      if (Math.max(x1, x2) < b[0] || Math.min(x1, x2) > b[2] || Math.max(y1, y2) < b[1] || Math.min(y1, y2) > b[3]) continue;
      if (streckeSchneidetBox(x1, y1, x2, y2, b)) { n++; break; }
    }
  }
  return n;
}

/// Die acht Richtungen (Ost zuerst, dann gegen den Uhrzeigersinn im Bild) als Einheitsvektoren
const RICHTUNGEN = [[1, -1], [1, 1], [-1, -1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]];
const ABSTAENDE = [1.7, 3.2, 5, 7.5, 10.5];

/// Legt die Beschriftungen der Punkte so, dass kein Text mit anderem Text, Achsenzahlen, Achsen, Kurven oder
/// Punkten kollidiert. Reine Funktion (Längen in mm).
///   punkte  [{ x, y, w, h }]  Ankerpunkt und Textgröße, in der Reihenfolge der Wichtigkeit
///   fest    [[x0, y0, x1, y1]] schon belegte Kästen (Achsenzahlen, Punkte, andere Texte)
///   linien  [[x0, y0, x1, y1, …]] Kurven und Achsen als Linienzüge
///   flaeche { x0, y0, x1, y1 } erlaubter Bereich (mit Toleranz)
/// Ergebnis je Punkt: { box, fuehrung } – fuehrung ist null oder [x1, y1, x2, y2] (kleine Linie vom Punkt zum Text),
/// wenn die freie Lage weiter als 4 mm vom Punkt liegt; frei: false, wenn gar nichts frei war (dann geringste Kosten).
export function legeBeschriftungen({ punkte, fest = [], linien = [], flaeche = null, rand = 0.35 }) {
  // Anker aller Texte: ihre Punkte stehen als Kästen im Weg der anderen
  const belegt = fest.map((b) => b.slice());
  const aus = [];
  const innen = (b) => !flaeche || (b[0] >= flaeche.x0 && b[2] <= flaeche.x1 && b[1] >= flaeche.y0 && b[3] <= flaeche.y1);
  for (const p of punkte) {
    const stufen = [];
    // mitte: Text zuerst genau um den Punkt zentriert (Flächenbeschriftung)
    if (p.mitte) stufen.push({ b: [p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2], r: 0, dx: 0, dy: 0 });
    for (const r of ABSTAENDE) {
      for (const [dx, dy] of RICHTUNGEN) {
        // nächste Ecke bzw. Kante des Kastens im Abstand r vom Punkt
        const lx = dx > 0 ? p.x + r : (dx < 0 ? p.x - r - p.w : p.x - p.w / 2);
        const ly = dy > 0 ? p.y + r : (dy < 0 ? p.y - r - p.h : p.y - p.h / 2);
        const b = [lx, ly, lx + p.w, ly + p.h];
        stufen.push({ b, r, dx, dy });
      }
    }
    let wahl = null, beste = null, besteKosten = Infinity;
    for (const s of stufen) {
      const gross = [s.b[0] - rand, s.b[1] - rand, s.b[2] + rand, s.b[3] + rand];
      if (!innen(s.b)) continue;
      const k = kollisionen(gross, belegt, linien);
      if (k === 0) { wahl = s; break; }
      const kosten = k * 100 + s.r;
      if (kosten < besteKosten) { besteKosten = kosten; beste = s; }
    }
    let frei = true;
    if (!wahl) {
      frei = false;
      wahl = beste || { b: [p.x + 1.7, p.y - p.h - 0.4, p.x + 1.7 + p.w, p.y - 0.4], r: 1.7, dx: 1, dy: -1 };
    }
    const box = wahl.b;
    let fuehrung = null;
    if (wahl.r > 4) {
      // Führungslinie vom Punkt zur nächsten Stelle des Kastens
      const nx = Math.max(box[0], Math.min(box[2], p.x)), ny = Math.max(box[1], Math.min(box[3], p.y));
      fuehrung = [p.x, p.y, nx, ny];
    }
    belegt.push(box);
    aus.push({ box, fuehrung, frei });
  }
  return aus;
}
