// diagramm.js – Rechenkern der Diagramme (ohne DOM, testbar mit JavaScriptCore): Achsenteilung mit „schönen“ Zahlen,
// Umrechnung Achseneinheiten ↔ mm, Achsenbeschriftung nach DIN 461, Datenquellen als Funktionen, Regression
// (linear, quadratisch, exponentiell mit R²), Einlesen von Tabellen (CSV, Excel, Numbers: Tabulator, Semikolon,
// Komma, Leerraum; Dezimalkomma), automatische Markierungen (Maximum, Minimum, Nullstelle, Schnittpunkt),
// Maßpfeile (T, φ/Δt, Δu), Flächen, Ablesehilfe, Impuls-, Säulen-, Balken- und Kreisdiagramm.
//
// Objekt (docs/ARCHITEKTUR.md, „Vektoren, Zeiger, Diagramme“), Koordinaten der Quellen in Achseneinheiten:
//   diagramm { x, y, b, h (mm, äußerer Rahmen), achsen: { x: Achse, y: Achse, y2?: Achse (rechte Achse) },
//     gitter, quadranten: 1 | 4, quellen: [Quelle], markierungen?, legende?: 'aus' | 'kasten' | 'kurven',
//     art?: 'linie' | 'saeulen' | 'balken' | 'kreis', daten?: [{ name, wert, farbe? }] (Säulen, Balken, Kreis), stil }
//   Achse  { von, bis, teilung (0 = selbst wählen), formel, einheit, log?, stil?: 'in' | 'zwischen' }
//   Quelle { art: 'sinus', scheitel, f | T (s), phi (Bogenmaß), gleich, name, farbe, einheit, achse?: 'y2' }
//        | { art: 'funktion', term, name, farbe, achse? }
//        | { art: 'werte', punkte: [[x, y]], darstellung: 'punkte' | 'linie' | 'beides', ausgleich?: 'linear'
//            | 'quadratisch' | 'exponentiell', name, farbe, achse? }
//        | { art: 'kennlinie', vorlage: 'widerstand' | 'diode' | 'lampe', R?, IS?, n?, UN?, IN?, name, farbe }
//        | { art: 'impuls', signale: [{ name, werte: [0 | 1] }] }
//   markierungen { auto?: { max, min, null, schnitt }, punkte?: [{ x, y?, quelle?, text?, hilfslinien? }],
//     masse?: [{ art: 'T' | 'phi' | 'du' | 'frei', quelle?, quelle2?, von?, bis?, text? }],
//     flaechen?: [{ quelle, quelle2?, von, bis, name?, einheit? }], linien?: [{ y, achse?, text?, quelle? }] }
// Die x-Achse einer Sinusgröße: Einheit '°' oder 'rad' → ωt; 's', 'ms', 'µs' → Zeit t.
import { funktion, liesTerm, ableitung, uebersetze } from './ausdruck.js';
import { untersuche, schnittpunkte, integral } from './analyse.js';

export const TAU = Math.PI * 2;
export const RAND = { links: 15, rechts: 13, oben: 9, unten: 10 };   // mm zwischen Rahmen und Achsenfläche
export const RAND_Y2 = 15;                                           // rechts, wenn es eine rechte Achse gibt
export const SCHRIFT = 3.6;                                          // Schrifthöhe der Teilung in mm
export const FARBEN = ['blau', 'rot', 'gruen', 'orange', 'violett', 'tuerkis', 'grau', 'tinte'];
export const IN_WORT = { de: 'in', fr: 'en', en: 'in' };

const fin = Number.isFinite;

// MARK: Neues Diagramm

/// Standardachse
export function achse(felder = {}) {
  return { von: 0, bis: 10, teilung: 0, formel: 'x', einheit: '', ...felder };
}

/// neues Liniendiagramm mit dem äußeren Rahmen (x|y) b × h; opt: { vorlage: 'leer' | 'sinus' | 'kennlinie' | … }
export function neuesDiagramm(x, y, b = 120, h = 80, opt = {}) {
  const v = VORLAGEN[opt.vorlage || 'leer'] || VORLAGEN.leer;
  return { typ: 'diagramm', x, y, b, h, gitter: true, quadranten: 1, legende: 'kasten', ...klon(v), stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' } };
}

const klon = (v) => JSON.parse(JSON.stringify(v));

/// Vorlagen für neue Diagramme
export const VORLAGEN = {
  leer: { achsen: { x: achse(), y: achse({ formel: 'y' }) }, quellen: [] },
  sinus: {
    quadranten: 4,
    achsen: { x: achse({ von: 0, bis: 360, teilung: 90, formel: 'ωt', einheit: '°' }), y: achse({ von: -400, bis: 400, teilung: 100, formel: 'u', einheit: 'V' }) },
    quellen: [{ art: 'sinus', scheitel: 325, f: 50, phi: 0, gleich: 0, name: 'u', farbe: 'blau', einheit: 'V' }],
  },
  kennlinie: {
    achsen: { x: achse({ von: 0, bis: 1, teilung: 0.2, formel: 'U', einheit: 'V' }), y: achse({ von: 0, bis: 50, teilung: 10, formel: 'I', einheit: 'mA' }) },
    quellen: [{ art: 'kennlinie', vorlage: 'diode', name: 'Si-Diode', farbe: 'rot' }],
  },
  werte: {
    achsen: { x: achse({ formel: 'U', einheit: 'V' }), y: achse({ formel: 'I', einheit: 'mA' }) },
    quellen: [{ art: 'werte', punkte: [], darstellung: 'punkte', ausgleich: 'linear', name: 'Messung', farbe: 'blau' }],
  },
  impuls: {
    gitter: true,
    achsen: { x: achse({ von: 0, bis: 8, teilung: 1, formel: 't', einheit: '' }), y: achse({ von: 0, bis: 1, formel: '', einheit: '' }) },
    quellen: [{ art: 'impuls', signale: [{ name: 'Takt', werte: [1, 0, 1, 0, 1, 0, 1, 0] }, { name: 'Q', werte: [0, 0, 1, 1, 0, 0, 1, 1] }] }],
  },
  saeulen: {
    art: 'saeulen',
    achsen: { x: achse({ formel: '', einheit: '' }), y: achse({ von: 0, bis: 100, formel: 'P', einheit: 'W' }) },
    quellen: [],
    daten: [{ name: 'A', wert: 40 }, { name: 'B', wert: 75 }, { name: 'C', wert: 55 }],
  },
  kreis: {
    art: 'kreis', legende: 'kasten',
    achsen: { x: achse(), y: achse() },
    quellen: [],
    daten: [{ name: 'A', wert: 50 }, { name: 'B', wert: 30 }, { name: 'C', wert: 20 }],
  },
};

// MARK: Schöne Zahlen und Teilung

/// „schöne“ Zahl nahe v (1, 2, 2,5, 5 · 10ⁿ); runden: nächste statt nächstgrößere
export function schoeneZahl(v, runden = true) {
  if (!(v > 0) || !fin(v)) return 1;
  const e = Math.floor(Math.log10(v));
  const f = v / Math.pow(10, e);
  let n;
  if (runden) n = f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10;
  else n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * Math.pow(10, e);
}

/// Teilungsschritt für einen Bereich mit etwa ziel Teilstrichen
export function teilung(von, bis, ziel = 6) {
  const spanne = Math.abs(bis - von);
  if (!(spanne > 0)) return 1;
  return schoeneZahl(spanne / Math.max(1, ziel), true);
}

/// „schöner“ Bereich um [min, max] → { von, bis, teilung }
export function schoenerBereich(min, max, ziel = 6) {
  if (!fin(min) || !fin(max)) return { von: 0, bis: 10, teilung: 2 };
  if (min === max) { const d = Math.abs(min) || 1; min -= d / 2; max += d / 2; }
  const s = schoeneZahl((max - min) / ziel, true);
  return { von: Math.floor(min / s + 1e-9) * s, bis: Math.ceil(max / s - 1e-9) * s, teilung: s };
}

/// Stellen nach dem Komma für Zahlen im Abstand schritt
export function stellenFuer(schritt) {
  if (!(schritt > 0) || !fin(schritt)) return 0;
  let s = 0;
  while (s < 8 && Math.abs(Math.round(schritt * Math.pow(10, s)) - schritt * Math.pow(10, s)) > 1e-6 * Math.pow(10, s)) s++;
  return s;
}

/// Werte der Teilstriche einer Achse
export function teilstriche(a) {
  const von = Math.min(a.von, a.bis), bis = Math.max(a.von, a.bis);
  if (a.log) {
    if (!(von > 0)) return [];
    const aus = [];
    for (let e = Math.floor(Math.log10(von)); e <= Math.ceil(Math.log10(bis)); e++) {
      for (const m of [1, 2, 5]) {
        const v = m * Math.pow(10, e);
        if (v >= von * (1 - 1e-9) && v <= bis * (1 + 1e-9)) aus.push(v);
      }
    }
    return aus;
  }
  const s = a.teilung > 0 ? a.teilung : teilung(von, bis);
  if ((bis - von) / s > 400) return [];
  const aus = [];
  const start = Math.ceil(von / s - 1e-9);
  for (let i = start; i * s <= bis + s * 1e-9; i++) {
    let v = i * s;
    if (Math.abs(v) < s * 1e-9) v = 0;
    aus.push(Number(v.toPrecision(12)));
  }
  return aus;
}

/// Schritt der Teilung einer Achse (für die Stellenzahl)
export function schrittVon(a) { return a.teilung > 0 ? a.teilung : teilung(a.von, a.bis); }

// MARK: Umrechnung Achseneinheiten ↔ mm

/// Achsenfläche im Rahmen → { x0, y0, x1, y1 } (mm)
export function flaeche(o) {
  const r = RAND;
  const rechts = (o.achsen && o.achsen.y2) ? RAND_Y2 : r.rechts;
  const x0 = o.x + Math.min(r.links, o.b * 0.3), x1 = o.x + o.b - Math.min(rechts, o.b * 0.3);
  const y0 = o.y + Math.min(r.oben, o.h * 0.3), y1 = o.y + o.h - Math.min(r.unten, o.h * 0.3);
  return { x0, y0, x1: Math.max(x0 + 1, x1), y1: Math.max(y0 + 1, y1) };
}

/// äußerer Rahmen zu einer gewünschten Achsenfläche (b × h mm) mit linker oberer Ecke der Fläche in (x|y)
export function rahmenFuer(x, y, b, h, mitY2 = false) {
  const rechts = mitY2 ? RAND_Y2 : RAND.rechts;
  return { x: x - RAND.links, y: y - RAND.oben, b: b + RAND.links + rechts, h: h + RAND.oben + RAND.unten };
}

/// Anteil 0 … 1 eines Werts auf der Achse (log beachtet)
export function anteil(a, v) {
  if (a.log) {
    if (!(v > 0) || !(a.von > 0) || !(a.bis > 0)) return NaN;
    return (Math.log(v) - Math.log(a.von)) / (Math.log(a.bis) - Math.log(a.von));
  }
  return (v - a.von) / ((a.bis - a.von) || 1);
}

/// Wert zu einem Anteil 0 … 1
export function wertBei(a, t) {
  if (a.log) return Math.exp(Math.log(a.von) + t * (Math.log(a.bis) - Math.log(a.von)));
  return a.von + t * (a.bis - a.von);
}

/// Umrechnung für ein Diagramm: zuMm(x, y, achse = 'y') → [mx, my], zuWert(mx, my, achse) → [x, y]
export function abbildung(o) {
  const f = flaeche(o);
  const ax = o.achsen.x, ay = o.achsen.y;
  const ay2 = o.achsen.y2 || ay;
  const achseY = (n) => (n === 'y2' ? ay2 : ay);
  const kreuz = (a) => (a.log ? a.von : (a.von <= 0 && a.bis >= 0 ? 0 : a.von));
  return {
    ...f,
    ax, ay, ay2,
    zuMm(x, y, n = 'y') {
      return [f.x0 + anteil(ax, x) * (f.x1 - f.x0), f.y1 - anteil(achseY(n), y) * (f.y1 - f.y0)];
    },
    zuWert(mx, my, n = 'y') {
      return [wertBei(ax, (mx - f.x0) / (f.x1 - f.x0)), wertBei(achseY(n), (f.y1 - my) / (f.y1 - f.y0))];
    },
    /// Lage der x-Achse (mm, senkrecht) und der y-Achse (mm, waagerecht): Kreuzung bei 0, sonst am Rand
    get xAchseY() { return f.y1 - anteil(ay, kreuz(ay)) * (f.y1 - f.y0); },
    get yAchseX() { return f.x0 + anteil(ax, kreuz(ax)) * (f.x1 - f.x0); },
  };
}

// MARK: Beschriftung nach DIN 461

/// Formelzeichen in Läufe zerlegen: Buchstaben kursiv, Ziffern und Zeichen aufrecht, _ Index, ^ Exponent;
/// Funktionsnamen (sin, cos, ln …) und Wörter ab drei Buchstaben aufrecht → [{ text, kursiv, lage }]
export function symbolLaeufe(formel) {
  const s = String(formel || '');
  const aus = [];
  const dazu = (text, kursiv, lage = 'normal') => {
    if (!text) return;
    const l = aus[aus.length - 1];
    if (l && l.kursiv === kursiv && l.lage === lage) l.text += text;
    else aus.push({ text, kursiv, lage });
  };
  const BUCHST = /[A-Za-zÀ-ÖØ-öø-ÿΑ-Ωα-ω]/;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '_' || c === '^') {
      const lage = c === '_' ? 'tief' : 'hoch';
      let t;
      if (s[i + 1] === '{') { const e = s.indexOf('}', i + 2); t = s.slice(i + 2, e < 0 ? s.length : e); i = e < 0 ? s.length : e + 1; }
      else { let j = i + 1; while (j < s.length && /[A-Za-z0-9Α-Ωα-ω]/.test(s[j])) j++; t = s.slice(i + 1, j); i = j; }
      dazu(t, false, lage);
      continue;
    }
    if (BUCHST.test(c)) {
      let j = i;
      while (j < s.length && BUCHST.test(s[j])) j++;
      const wort = s.slice(i, j);
      const aufrecht = /^(sin|cos|tan|ln|lg|log|exp|max|min|eff|Re|Im)$/.test(wort) || wort.length >= 3;
      dazu(wort, !aufrecht);
      i = j;
      continue;
    }
    dazu(c, false);
    i++;
  }
  return aus;
}

/// Achsenbeschriftung: { symbol: Läufe, einheit, ganz: Läufe „u in V“ } für die Sprache ('de' | 'fr' | 'en')
export function achsenText(a, sprache = 'de') {
  const symbol = symbolLaeufe(a.formel);
  const einheit = String(a.einheit || '').trim();
  const ganz = symbol.map((l) => ({ ...l }));
  if (einheit) ganz.push({ text: ' ' + (IN_WORT[sprache] || 'in') + ' ', kursiv: false, lage: 'normal' }, { text: einheit, kursiv: false, lage: 'normal' });
  return { symbol, einheit, ganz };
}

/// Läufe als schlichter Text (für Tests und Bildschirmleser)
export function laeufeText(laeufe) {
  return laeufe.map((l) => (l.lage === 'tief' ? '_' + l.text : l.lage === 'hoch' ? '^' + l.text : l.text)).join('');
}

/// Zahl der Teilung in der Sprache (Komma in de/fr), Minuszeichen U+2212
export function zahlText(v, stellen, sprache = 'de') {
  if (!fin(v)) return '–';
  let r = Math.round(v * Math.pow(10, stellen)) / Math.pow(10, stellen);
  if (Object.is(r, -0)) r = 0;
  let s = Math.abs(r).toFixed(stellen);
  if (sprache !== 'en') s = s.replace('.', ',');
  return (r < 0 ? '−' : '') + s;
}

/// Zahl mit n gültigen Stellen (für Gleichungen und Werte)
export function gueltig(v, n = 4, sprache = 'de') {
  if (!fin(v)) return '–';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= 6 || e <= -5) {
    const m = v / Math.pow(10, e);
    return zahlText(m, n - 1, sprache).replace(/[,.]?0+$/, '') + '·10^{' + (e < 0 ? '−' : '') + Math.abs(e) + '}';
  }
  const st = Math.max(0, Math.min(8, n - 1 - e));
  let t = zahlText(v, st, sprache);
  if (st > 0) t = t.replace(/0+$/, '').replace(/[,.]$/, '');
  return t;
}

/// Vielfaches von π als Text („π/2“, „3π/2“, „2π“); null, wenn es keines mit Nenner 1, 2, 3, 4 oder 6 ist
export function piText(v) {
  const k = v / Math.PI;
  for (const d of [1, 2, 3, 4, 6]) {
    const n = Math.round(k * d);
    if (Math.abs(k * d - n) > 1e-6) continue;
    if (n === 0) return '0';
    const g = ggt(Math.abs(n), d), z = n / g, nn = d / g;
    const zaehler = (z < 0 ? '−' : '') + (Math.abs(z) === 1 ? '' : Math.abs(z)) + 'π';
    return nn === 1 ? zaehler : zaehler + '/' + nn;
  }
  return null;
}

function ggt(a, b) { return b ? ggt(b, a % b) : a; }

/// Beschriftungen der Teilstriche: [{ wert, text }] (Bogenmaß als Vielfache von π)
export function teilungsTexte(a, sprache = 'de') {
  const st = a.log ? 0 : stellenFuer(schrittVon(a));
  const rad = String(a.einheit || '').trim() === 'rad';
  return teilstriche(a).map((w) => ({
    wert: w,
    text: (rad && piText(w)) || (a.log ? gueltig(w, 3, sprache) : zahlText(w, st, sprache)),
  }));
}

// MARK: Einheiten

const VORSAETZE = { G: 1e-9, M: 1e-6, k: 1e-3, '': 1, m: 1e3, 'µ': 1e6, 'μ': 1e6, u: 1e6, n: 1e9, p: 1e12 };

/// Faktor von der Grundeinheit in die angezeigte Einheit („mA“ zu „A“ → 1000); unbekannt → 1
export function faktor(einheit, grund) {
  const e = String(einheit || '').trim();
  if (!e || e === grund) return 1;
  if (e.endsWith(grund)) {
    const v = VORSAETZE[e.slice(0, e.length - grund.length)];
    if (v !== undefined) return v;
  }
  return 1;
}

/// Art der x-Achse: 'grad' | 'rad' | 'zeit' (mit Sekunden je Einheit) | 'sonst'
export function xArt(a) {
  const e = String((a && a.einheit) || '').trim();
  if (e === '°') return { art: 'grad' };
  if (e === 'rad') return { art: 'rad' };
  if (/^(s|ms|µs|μs|us|ns|min)$/.test(e)) return { art: 'zeit', s: e === 'min' ? 60 : 1 / faktor(e, 's') };
  const f = String((a && a.formel) || '');
  if (/ω|omega/.test(f)) return { art: e ? 'grad' : 'rad' };
  return { art: 'sonst' };
}

/// Frequenz einer Sinusquelle in Hz (aus f oder T)
export function frequenz(q) {
  if (q.f > 0) return q.f;
  if (q.T > 0) return 1 / q.T;
  return 50;
}

// MARK: Quellen als Funktionen

const termSpeicher = new Map();

/// Funktion f(x) eines Terms (zwischengespeichert); wirft AusdruckFehler
export function termFunktion(term) {
  let e = termSpeicher.get(term);
  if (!e) {
    const knoten = liesTerm(term, 'graph');
    let d1 = null;
    try { d1 = uebersetze(ableitung(knoten, 'x')); } catch (err) { d1 = null; }
    e = { f: uebersetze(knoten), d1 };
    if (termSpeicher.size > 200) termSpeicher.clear();
    termSpeicher.set(term, e);
  }
  return e;
}

/// Wert einer Sinusgröße an der Stelle x der x-Achse ax
export function sinusWert(q, x, ax) {
  const w = TAU * frequenz(q);
  const xa = xArt(ax);
  let wt;
  if (xa.art === 'grad') wt = x * Math.PI / 180;
  else if (xa.art === 'rad') wt = x;
  else wt = w * x * (xa.art === 'zeit' ? xa.s : 1);
  return (q.gleich || 0) + (q.scheitel || 0) * Math.sin(wt + (q.phi || 0));
}

/// Kennlinie in SI-Einheiten: I(U) in A
export function kennlinieSI(q) {
  switch (q.vorlage) {
    case 'diode': {
      const IS = q.IS > 0 ? q.IS : 2.5e-9, n = q.n > 0 ? q.n : 1.9, UT = 0.02585;
      return (u) => IS * (Math.exp(Math.min(u, 3) / (n * UT)) - 1);
    }
    case 'lampe': {
      const UN = q.UN > 0 ? q.UN : 12, IN = q.IN > 0 ? q.IN : 0.5;
      return (u) => Math.sign(u) * IN * Math.pow(Math.abs(u) / UN, 0.55);
    }
    default: {
      const R = q.R > 0 ? q.R : 100;
      return (u) => u / R;
    }
  }
}

/// Funktion einer Quelle in Achseneinheiten → { f, d1? } oder null (Werte ohne Ausgleich, Impuls)
export function quellenFunktion(q, o) {
  const ax = o.achsen.x, ay = (q.achse === 'y2' && o.achsen.y2) ? o.achsen.y2 : o.achsen.y;
  switch (q.art) {
    case 'sinus': {
      const xa = xArt(ax);
      const w = TAU * frequenz(q);
      const k = xa.art === 'grad' ? Math.PI / 180 : xa.art === 'rad' ? 1 : w * (xa.art === 'zeit' ? xa.s : 1);
      const s = q.scheitel || 0, p = q.phi || 0, g = q.gleich || 0;
      return { f: (x) => g + s * Math.sin(k * x + p), d1: (x) => s * k * Math.cos(k * x + p) };
    }
    case 'funktion': {
      try { return termFunktion(String(q.term || '')); } catch (e) { return null; }
    }
    case 'kennlinie': {
      const si = kennlinieSI(q);
      const fx = faktor(ax.einheit, 'V'), fy = faktor(ay.einheit, 'A');
      return { f: (x) => si(x / fx) * fy };
    }
    case 'werte': {
      if (!q.ausgleich || !Array.isArray(q.punkte) || q.punkte.length < 2) return null;
      const r = regression(q.punkte, q.ausgleich);
      return r ? { f: r.f } : null;
    }
    default: return null;
  }
}

/// alle stetigen Quellen mit Funktion → [{ i, q, f, d1, achse }]
export function kurven(o) {
  const aus = [];
  (o.quellen || []).forEach((q, i) => {
    const fn = quellenFunktion(q, o);
    if (fn) aus.push({ i, q, f: fn.f, d1: fn.d1 || null, achse: q.achse === 'y2' && o.achsen.y2 ? 'y2' : 'y' });
  });
  return aus;
}

/// Farbe einer Quelle (eigene oder aus der Reihe)
export function quellenFarbe(o, i) {
  const q = o.quellen[i];
  return (q && q.farbe) || FARBEN[i % FARBEN.length];
}

/// Name für Legende und Beschriftung
export function quellenName(q, i) {
  if (q.name) return q.name;
  if (q.art === 'funktion') return 'f(x) = ' + (q.term || '');
  return String.fromCharCode(102 + (i % 20));   // f, g, h …
}

// MARK: Regression

/// Ausgleichskurve durch die Punkte [[x, y]] → { art, koeff, r2, f } oder null
///   linear:       y = a + b·x                     koeff [a, b]
///   quadratisch:  y = a + b·x + c·x²              koeff [a, b, c]
///   exponentiell: y = a·e^(b·x) (alle y > 0)      koeff [a, b]; R² wie in Tabellenkalkulationen über ln y
export function regression(punkte, art = 'linear') {
  const p = (punkte || []).filter((q) => Array.isArray(q) && fin(q[0]) && fin(q[1]));
  const n = p.length;
  if (art === 'exponentiell') {
    if (n < 2 || p.some((q) => !(q[1] > 0))) return null;
    const lin = regression(p.map((q) => [q[0], Math.log(q[1])]), 'linear');
    if (!lin) return null;
    const a = Math.exp(lin.koeff[0]), b = lin.koeff[1];
    return { art, koeff: [a, b], r2: lin.r2, f: (x) => a * Math.exp(b * x) };
  }
  if (art === 'quadratisch') {
    if (n < 3) return null;
    // zentriert rechnen (besser konditioniert), dann zurückrechnen
    const mx = p.reduce((s, q) => s + q[0], 0) / n;
    let s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
    for (const [x0, y] of p) {
      const x = x0 - mx, x2 = x * x;
      s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
      t0 += y; t1 += x * y; t2 += x2 * y;
    }
    const l = loese3([[n, s1, s2], [s1, s2, s3], [s2, s3, s4]], [t0, t1, t2]);
    if (!l) return null;
    const [A, B, C] = l;
    const a = A - B * mx + C * mx * mx, b = B - 2 * C * mx, c = C;
    const f = (x) => a + b * x + c * x * x;
    return { art, koeff: [a, b, c], r2: bestimmtheit(p, f), f };
  }
  if (n < 2) return null;
  let sx = 0, sy = 0;
  for (const [x, y] of p) { sx += x; sy += y; }
  const mx = sx / n, my = sy / n;
  let sxx = 0, sxy = 0;
  for (const [x, y] of p) { sxx += (x - mx) * (x - mx); sxy += (x - mx) * (y - my); }
  if (!(sxx > 0)) return null;
  const b = sxy / sxx, a = my - b * mx;
  const f = (x) => a + b * x;
  return { art: 'linear', koeff: [a, b], r2: bestimmtheit(p, f), f };
}

/// Bestimmtheitsmaß R² = 1 − SQ_Rest / SQ_Gesamt
export function bestimmtheit(p, f) {
  const my = p.reduce((s, q) => s + q[1], 0) / p.length;
  let rest = 0, ges = 0;
  for (const [x, y] of p) { rest += (y - f(x)) ** 2; ges += (y - my) ** 2; }
  return ges > 0 ? 1 - rest / ges : 1;
}

/// lineares Gleichungssystem 3 × 3 (Gauß mit Spaltenpivot) → Lösung oder null
function loese3(A, b) {
  const m = A.map((z, i) => [...z, b[i]]);
  for (let s = 0; s < 3; s++) {
    let p = s;
    for (let i = s + 1; i < 3; i++) if (Math.abs(m[i][s]) > Math.abs(m[p][s])) p = i;
    if (Math.abs(m[p][s]) < 1e-300) return null;
    [m[s], m[p]] = [m[p], m[s]];
    for (let i = s + 1; i < 3; i++) {
      const f = m[i][s] / m[s][s];
      for (let j = s; j < 4; j++) m[i][j] -= f * m[s][j];
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let s = m[i][3];
    for (let j = i + 1; j < 3; j++) s -= m[i][j] * x[j];
    x[i] = s / m[i][i];
  }
  return x;
}

/// Gleichung der Ausgleichskurve im einfachen Formelsatz („I = 0,0123·U + 0,45“)
export function gleichungText(r, ySym = 'y', xSym = 'x', sprache = 'de') {
  if (!r) return '';
  const z = (v) => gueltig(v, 4, sprache);
  const plus = (v) => (v < 0 ? ' − ' + z(-v) : ' + ' + z(v));
  const x = xSym || 'x', y = ySym || 'y';
  if (r.art === 'exponentiell') return `${y} = ${z(r.koeff[0])}·e^{${z(r.koeff[1])}·${x}}`;
  if (r.art === 'quadratisch') return `${y} = ${z(r.koeff[2])}·${x}^2${plus(r.koeff[1])}·${x}${plus(r.koeff[0])}`;
  return `${y} = ${z(r.koeff[1])}·${x}${plus(r.koeff[0])}`;
}

// MARK: Tabellen einlesen (CSV, Excel, Numbers)

/// Zahl aus einer Zelle; dezimalKomma: Komma ist das Dezimalzeichen; NaN, wenn keine Zahl
export function zellenZahl(text, dezimalKomma = true) {
  let s = String(text == null ? '' : text).trim().replace(/^"(.*)"$/, '$1').trim();
  s = s.replace(/[\s  ']/g, '').replace(/[−–]/g, '-');
  if (!s) return NaN;
  if (dezimalKomma) {
    if (/,/.test(s) && /\./.test(s)) s = s.replace(/\./g, '');   // 1.234,5
    s = s.replace(',', '.');
  } else if (/,/.test(s)) s = s.replace(/,/g, '');                // 1,234.5
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? parseFloat(s) : NaN;
}

/// Kopfzelle „U in V“, „U [V]“, „U/V“, „U (V)“ → { formel, einheit }
export function kopfZelle(text) {
  const s = String(text || '').trim().replace(/^"(.*)"$/, '$1').trim();
  let m = /^(.+?)\s+(?:in|en)\s+(.+)$/.exec(s);
  if (m) return { formel: m[1].trim(), einheit: m[2].trim() };
  m = /^(.+?)\s*[[(]\s*([^\])]*)\s*[\])]$/.exec(s);
  if (m) return { formel: m[1].trim(), einheit: m[2].trim() };
  m = /^([^/]+?)\s*\/\s*(.+)$/.exec(s);
  if (m) return { formel: m[1].trim(), einheit: m[2].trim() };
  return { formel: s, einheit: '' };
}

/// liest eine Tabelle aus Text → { trenner, kopf: [{ formel, einheit }] | null, zeilen: [[Zahl …]],
///   punkte: [[x, y]] (erste zwei Spalten), ungueltig: Zahl übersprungener Zeilen }
export function liesTabelle(text) {
  const zeilen = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((z) => z.trim()).filter((z) => z && !z.startsWith('#'));
  let trenner;
  if (zeilen.some((z) => z.includes('\t'))) trenner = '\t';
  else if (zeilen.some((z) => z.includes(';'))) trenner = ';';
  else {
    const leer = zeilen.filter((z) => z.split(/\s+/).filter(Boolean).length >= 2 && z.split(/\s+/).every((t) => fin(zellenZahl(t, true))));
    trenner = leer.length >= Math.max(1, zeilen.length * 0.6) ? ' ' : ',';
  }
  const dezimalKomma = trenner !== ',';
  const teile = (z) => (trenner === ' ' ? z.split(/\s+/) : z.split(trenner)).map((t) => t.trim());
  let kopf = null;
  const daten = [];
  let ungueltig = 0;
  for (const z of zeilen) {
    const t = teile(z);
    const w = t.map((c) => zellenZahl(c, dezimalKomma));
    const zahlen = w.filter(fin).length;
    if (zahlen >= 2 && fin(w[0]) && fin(w[1])) { daten.push(w); continue; }
    if (!daten.length && !kopf && zahlen === 0) { kopf = t.filter((c) => c !== '').map(kopfZelle); continue; }
    ungueltig++;
  }
  return { trenner, kopf, zeilen: daten, punkte: daten.map((w) => [w[0], w[1]]), ungueltig };
}

/// Punkte als Text für das Eingabefeld (eine Zeile je Punkt, Tabulator, Dezimalzeichen der Sprache)
export function punkteText(punkte, sprache = 'de') {
  const z = (v) => { const s = String(Number(v.toPrecision(10))); return sprache === 'en' ? s : s.replace('.', ','); };
  return (punkte || []).map((p) => z(p[0]) + '\t' + z(p[1])).join('\n');
}

/// passender Bereich der Achsen für Punkte (Ursprung einbeziehen, wenn nahe) → { x: {von, bis, teilung}, y: … }
export function bereichFuerPunkte(punkte) {
  const xs = punkte.map((p) => p[0]), ys = punkte.map((p) => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x0 > 0 && x0 < (x1 - x0)) x0 = 0;
  if (y0 > 0 && y0 < (y1 - y0)) y0 = 0;
  return { x: schoenerBereich(x0, x1), y: schoenerBereich(y0, y1) };
}

// MARK: Markierungen

/// automatische Markierungen → [{ art: 'max' | 'min' | 'null' | 'schnitt', x, y, quelle, quelle2?, achse }]
export function automatischeMarken(o, wahl = (o.markierungen && o.markierungen.auto) || {}) {
  const aus = [];
  if (!wahl.max && !wahl.min && !wahl.null && !wahl.schnitt) return aus;
  const ax = o.achsen.x;
  const liste = kurven(o);
  for (const k of liste) {
    const ay = k.achse === 'y2' ? o.achsen.y2 : o.achsen.y;
    const d1 = k.d1 || ((x) => { const h = 1e-4 * Math.max(1, Math.abs(ax.bis - ax.von)); return (k.f(x + h) - k.f(x - h)) / (2 * h); });
    const m = untersuche({ f: k.f, d1 }, ax.von, ax.bis, ay.von, ay.bis, 400, false);
    // Nullstellen genau am Rand (z. B. sin bei 360°) gehen in der Rasterung im Rundungsrauschen unter
    for (const xr of [ax.von, ax.bis]) {
      const yr = k.f(xr);
      if (fin(yr) && Math.abs(yr) <= 1e-9 * Math.abs(ay.bis - ay.von) && !m.some((p) => p.art === 'nullstelle' && Math.abs(p.x - xr) <= 1e-7 * Math.abs(ax.bis - ax.von))) {
        m.push({ art: 'nullstelle', x: xr, y: 0 });
      }
    }
    for (const p of m) {
      const art = p.art === 'maximum' ? 'max' : p.art === 'minimum' ? 'min' : p.art === 'nullstelle' ? 'null' : null;
      if (art && wahl[art] && p.y >= Math.min(ay.von, ay.bis) && p.y <= Math.max(ay.von, ay.bis)) aus.push({ art, x: p.x, y: p.y, quelle: k.i, achse: k.achse });
    }
  }
  // Messwerte ohne Ausgleichskurve: größter und kleinster Punkt
  (o.quellen || []).forEach((q, i) => {
    if (q.art !== 'werte' || q.ausgleich || !Array.isArray(q.punkte) || !q.punkte.length) return;
    let mx = q.punkte[0], mn = q.punkte[0];
    for (const p of q.punkte) { if (p[1] > mx[1]) mx = p; if (p[1] < mn[1]) mn = p; }
    if (wahl.max) aus.push({ art: 'max', x: mx[0], y: mx[1], quelle: i, achse: 'y' });
    if (wahl.min) aus.push({ art: 'min', x: mn[0], y: mn[1], quelle: i, achse: 'y' });
  });
  if (wahl.schnitt) {
    for (let a = 0; a < liste.length; a++) {
      for (let b = a + 1; b < liste.length; b++) {
        if (liste[a].achse !== liste[b].achse) continue;
        const ay = liste[a].achse === 'y2' ? o.achsen.y2 : o.achsen.y;
        for (const [x, y] of schnittpunkte(liste[a], liste[b], ax.von, ax.bis, ay.von, ay.bis, 400)) {
          aus.push({ art: 'schnitt', x, y, quelle: liste[a].i, quelle2: liste[b].i, achse: liste[a].achse });
        }
      }
    }
  }
  return aus.slice(0, 24);
}

/// Periodendauer einer Sinusquelle in Einheiten der x-Achse
export function periode(q, ax) {
  const xa = xArt(ax);
  if (xa.art === 'grad') return 360;
  if (xa.art === 'rad') return TAU;
  return 1 / frequenz(q) / (xa.art === 'zeit' ? xa.s : 1);
}

/// erster steigender Nulldurchgang (ohne Gleichanteil) einer Sinusquelle ab x = von, in x-Einheiten
export function steigenderNulldurchgang(q, ax, von = 0) {
  const T = periode(q, ax);
  let x = ((-(q.phi || 0)) / TAU) * T;
  x = x - Math.floor((x - von) / T + 1e-9) * T;
  return x;
}

/// Phasenverschiebung zwischen zwei Sinusquellen: { x1, x2 (steigende Nulldurchgänge, x2 nächst x1),
///   dx (x-Einheiten), phi (Bogenmaß, φ = φ1 − φ2, > 0: Quelle 1 eilt vor), dt (s) }
export function phasenVersatz(q1, q2, ax) {
  const T = periode(q1, ax);
  const x1 = steigenderNulldurchgang(q1, ax, Math.min(ax.von, ax.bis));
  let phi = (q1.phi || 0) - (q2.phi || 0);
  phi = Math.atan2(Math.sin(phi), Math.cos(phi));
  const dx = (phi / TAU) * T;
  return { x1, x2: x1 + dx, dx, phi, dt: phi / (TAU * frequenz(q1)) };
}

/// Geometrie der Maßpfeile in Achseneinheiten → [{ art, von: [x, y], bis: [x, y], text: [Zeilen], achse }]
export function massPfeile(o, sprache = 'de') {
  const m = (o.markierungen && o.markierungen.masse) || [];
  const ax = o.achsen.x, ay = o.achsen.y;
  const aus = [];
  const zeitText = (s) => {
    const a = Math.abs(s);
    if (a >= 1) return gueltig(s, 3, sprache) + ' s';
    if (a >= 1e-3) return gueltig(s * 1e3, 3, sprache) + ' ms';
    return gueltig(s * 1e6, 3, sprache) + ' µs';
  };
  const xText = (dx) => {
    const xa = xArt(ax);
    if (xa.art === 'grad') return gueltig(dx, 3, sprache) + '°';
    return gueltig(dx, 3, sprache) + (ax.einheit ? ' ' + ax.einheit : '');
  };
  for (const e of m) {
    const q = o.quellen[e.quelle];
    if (e.art === 'T' && q && q.art === 'sinus') {
      const T = periode(q, ax);
      // ganz im sichtbaren Bereich: ab dem ersten steigenden Nulldurchgang, sonst ab dem linken Rand
      const lo = Math.min(ax.von, ax.bis), hi = Math.max(ax.von, ax.bis);
      let x0 = steigenderNulldurchgang(q, ax, lo);
      if (x0 + T > hi + 1e-9 * T) x0 = lo;
      const y = Math.max(Math.min(ay.von, ay.bis), (q.gleich || 0) - Math.abs(q.scheitel) * 1.12);
      const zeile = 'T = ' + zeitText(1 / frequenz(q));
      aus.push({ art: 'T', von: [x0, y], bis: [x0 + T, y], text: [zeile], achse: q.achse || 'y' });
    } else if (e.art === 'phi' && q && q.art === 'sinus') {
      const q2 = o.quellen[e.quelle2];
      if (!q2 || q2.art !== 'sinus') continue;
      const p = phasenVersatz(q, q2, ax);
      // beide Nulldurchgänge in den sichtbaren Bereich schieben (um ganze, notfalls halbe Perioden)
      {
        const T = periode(q, ax), lo = Math.min(ax.von, ax.bis), hi = Math.max(ax.von, ax.bis);
        const a0 = Math.min(p.x1, p.x2), d = Math.abs(p.dx);
        let a = a0 - Math.floor((a0 - lo) / T + 1e-9) * T;
        if (a + d > hi + 1e-9 * T && a - T / 2 >= lo - 1e-9 * T) a -= T / 2;
        p.x1 += a - a0; p.x2 += a - a0;
      }
      const y = q.gleich || 0;     // auf der Nulllinie; der Zeichner legt den Pfeil knapp darunter
      const gr = Math.abs(p.phi * 180 / Math.PI);
      aus.push({ art: 'phi', von: [p.x1, y], bis: [p.x2, y], text: ['φ = ' + gueltig(gr, 3, sprache) + '°', 'Δt = ' + zeitText(Math.abs(p.dt))], achse: q.achse || 'y' });
    } else if (e.art === 'du' && q) {
      const fn = quellenFunktion(q, o);
      let xm, ymax, ymin;
      if (q.art === 'sinus') {
        xm = steigenderNulldurchgang(q, ax, ax.von) + periode(q, ax) / 4;
        ymax = (q.gleich || 0) + Math.abs(q.scheitel);
        ymin = (q.gleich || 0) - Math.abs(q.scheitel);
      } else if (fn) {
        const n = 200;
        ymax = -Infinity; ymin = Infinity;
        for (let i = 0; i <= n; i++) {
          const x = ax.von + (ax.bis - ax.von) * i / n, y = fn.f(x);
          if (!fin(y)) continue;
          if (y > ymax) { ymax = y; xm = x; }
          if (y < ymin) ymin = y;
        }
      } else continue;
      if (!fin(ymax) || !fin(ymin)) continue;
      const sym = String(o.achsen.y.formel || 'u');
      const ein = (q.achse === 'y2' && o.achsen.y2 ? o.achsen.y2 : ay).einheit;
      aus.push({ art: 'du', von: [xm, ymin], bis: [xm, ymax], text: ['Δ' + sym + ' = ' + gueltig(ymax - ymin, 3, sprache) + (ein ? ' ' + ein : '')], achse: q.achse || 'y' });
    } else if (e.art === 'frei' && Array.isArray(e.von) && Array.isArray(e.bis)) {
      const dx = e.bis[0] - e.von[0];
      aus.push({ art: 'frei', von: e.von, bis: e.bis, text: [e.text || ('Δ = ' + xText(dx))], achse: 'y' });
    }
  }
  return aus;
}

/// Wert einer Fläche unter einer Kurve (bzw. zwischen zwei Kurven) von a bis b
export function flaechenWert(o, f) {
  const q = o.quellen[f.quelle];
  if (!q) return NaN;
  const a = quellenFunktion(q, o);
  if (!a) return NaN;
  const b = (f.quelle2 !== undefined && o.quellen[f.quelle2]) ? quellenFunktion(o.quellen[f.quelle2], o) : null;
  const h = b ? (x) => a.f(x) - b.f(x) : a.f;
  // Zeitachse: Wert in Grundeinheiten (A · s), sonst in Achseneinheiten
  const xa = xArt(o.achsen.x);
  const k = xa.art === 'zeit' ? xa.s : 1;
  return integral(h, f.von, f.bis).wert * k;
}

/// waagerechte Bezugslinien (z. B. Effektivwert) → [{ y, achse, text, farbe }]
export function bezugsLinien(o) {
  const l = (o.markierungen && o.markierungen.linien) || [];
  return l.filter((e) => fin(e.y)).map((e) => ({
    y: e.y, achse: e.achse === 'y2' && o.achsen.y2 ? 'y2' : 'y', text: e.text || '',
    farbe: e.farbe || (e.quelle !== undefined && o.quellen[e.quelle] ? quellenFarbe(o, e.quelle) : 'grau'),
  }));
}

/// Hilfspunkte mit ergänzten y-Werten → [{ x, y, text, hilfslinien, achse }]
export function hilfsPunkte(o) {
  const p = (o.markierungen && o.markierungen.punkte) || [];
  const aus = [];
  for (const e of p) {
    let y = e.y;
    let achse = 'y';
    if ((y === undefined || y === null) && e.quelle !== undefined && o.quellen[e.quelle]) {
      const fn = quellenFunktion(o.quellen[e.quelle], o);
      if (fn) y = fn.f(e.x);
      if (o.quellen[e.quelle].achse === 'y2' && o.achsen.y2) achse = 'y2';
    }
    if (!fin(e.x) || !fin(y)) continue;
    aus.push({ x: e.x, y, text: e.text || '', hilfslinien: e.hilfslinien !== false, achse, quelle: e.quelle });
  }
  return aus;
}

// MARK: Ablesehilfe

/// nächster Kurvenpunkt zur Stelle (mx|my) in mm → { quelle, x, y, mm: [x, y], achse } oder null (weiter als tol mm)
export function ablesen(o, mx, my, tol = 6) {
  const ab = abbildung(o);
  if (mx < ab.x0 - tol || mx > ab.x1 + tol || my < ab.y0 - tol || my > ab.y1 + tol) return null;
  const xw = ab.zuWert(Math.max(ab.x0, Math.min(ab.x1, mx)), my)[0];
  let best = null;
  const pruefe = (i, x, y, achse) => {
    if (!fin(x) || !fin(y)) return;
    const [px, py] = ab.zuMm(x, y, achse);
    if (py < ab.y0 - 0.5 || py > ab.y1 + 0.5) return;
    const d = Math.hypot(px - mx, py - my);
    if (d <= tol && (!best || d < best.d)) best = { quelle: i, x, y, mm: [px, py], achse, d };
  };
  for (const k of kurven(o)) {
    // senkrecht über der Stelle und kleine Umgebung (steile Kurven)
    for (let s = -4; s <= 4; s++) {
      const x = ab.zuWert(Math.max(ab.x0, Math.min(ab.x1, mx + s * tol / 4)), my)[0];
      pruefe(k.i, x, k.f(x), k.achse);
    }
  }
  (o.quellen || []).forEach((q, i) => {
    if (q.art !== 'werte' || !Array.isArray(q.punkte)) return;
    for (const p of q.punkte) pruefe(i, p[0], p[1], q.achse === 'y2' && o.achsen.y2 ? 'y2' : 'y');
  });
  if (!best) return null;
  // auf der Kurve genau senkrecht über dem Finger
  if (best.quelle !== undefined) {
    const q = o.quellen[best.quelle];
    const fn = q.art === 'werte' && !q.ausgleich ? null : quellenFunktion(q, o);
    if (fn && fin(fn.f(xw))) {
      const [px, py] = ab.zuMm(xw, fn.f(xw), best.achse);
      if (Math.abs(py - my) <= tol * 2 && py >= ab.y0 && py <= ab.y1) best = { ...best, x: xw, y: fn.f(xw), mm: [px, py] };
    }
  }
  return best;
}

// MARK: Impuls-, Säulen-, Balken- und Kreisdiagramm

/// Spuren des Impulsdiagramms → [{ name, y0 (mm, Mitte der Spur), hoch (mm, Pegel 1), tief (mm, Pegel 0), stufen: [[x0, x1, w]] }]
export function impulsSpuren(o) {
  const q = (o.quellen || []).find((x) => x.art === 'impuls');
  if (!q || !Array.isArray(q.signale) || !q.signale.length) return [];
  const f = flaeche(o);
  const n = q.signale.length;
  const h = (f.y1 - f.y0) / n;
  const ax = o.achsen.x;
  const zuX = (i) => f.x0 + ((i - ax.von) / ((ax.bis - ax.von) || 1)) * (f.x1 - f.x0);
  return q.signale.map((s, k) => {
    const oben = f.y0 + k * h;
    const tief = oben + h * 0.82, hoch = oben + h * 0.28;
    const stufen = (s.werte || []).map((w, i) => [zuX(i), zuX(i + 1), w ? 1 : 0]);
    return { name: s.name || '', y0: oben + h / 2, hoch, tief, stufen };
  });
}

/// Säulen (senkrecht) oder Balken (waagerecht) → [{ name, wert, kasten: [x, y, b, h] (mm), mitte: [x, y], farbe }]
export function saeulen(o) {
  const d = o.daten || [];
  const f = flaeche(o);
  const n = Math.max(1, d.length);
  const waag = o.art === 'balken';
  const a = waag ? o.achsen.x : o.achsen.y;
  const null0 = anteil(a, Math.max(Math.min(0, a.bis), a.von));
  return d.map((e, i) => {
    const t = anteil(a, e.wert);
    const farbe = e.farbe || FARBEN[i % FARBEN.length];
    if (waag) {
      const slot = (f.y1 - f.y0) / n;
      const y = f.y0 + slot * (i + 0.2), h = slot * 0.6;
      const x0 = f.x0 + null0 * (f.x1 - f.x0), x1 = f.x0 + t * (f.x1 - f.x0);
      return { name: e.name, wert: e.wert, kasten: [Math.min(x0, x1), y, Math.abs(x1 - x0), h], mitte: [x1, y + h / 2], farbe };
    }
    const slot = (f.x1 - f.x0) / n;
    const x = f.x0 + slot * (i + 0.2), b = slot * 0.6;
    const y0 = f.y1 - null0 * (f.y1 - f.y0), y1 = f.y1 - t * (f.y1 - f.y0);
    return { name: e.name, wert: e.wert, kasten: [x, Math.min(y0, y1), b, Math.abs(y1 - y0)], mitte: [x + b / 2, y1], farbe };
  });
}

/// Kreisdiagramm → { m: [x, y], r, stuecke: [{ name, wert, anteil, start, ende (Bogenmaß, Bildschirm, im Uhrzeigersinn ab oben), farbe }] }
export function kreisStuecke(o) {
  const d = (o.daten || []).filter((e) => e.wert > 0);
  const f = flaeche(o);
  const summe = d.reduce((s, e) => s + e.wert, 0) || 1;
  const r = Math.min(f.x1 - f.x0, f.y1 - f.y0) / 2 * 0.86;
  const m = [f.x0 + r / 0.86 + 1, (f.y0 + f.y1) / 2];
  let w = -Math.PI / 2;
  const stuecke = d.map((e, i) => {
    const a = e.wert / summe;
    const s = { name: e.name, wert: e.wert, anteil: a, start: w, ende: w + a * TAU, farbe: e.farbe || FARBEN[i % FARBEN.length] };
    w += a * TAU;
    return s;
  });
  return { m, r, stuecke };
}
