// beschriftung.js – Beschriftungen, die an einem Objekt hängen, und der einfache Formelsatz (rein, ohne DOM).
//   Feld am Objekt: beschriftung { text, lage?: [dx, dy] (mm relativ zum Ankerpunkt), groesse? (mm), farbe? }
//   ankerPunkt(o)        → [x, y] Bezugspunkt am Objekt (Punkt: der Punkt; Strecke: Mitte; Winkel: auf der
//                          Winkelhalbierenden; Kreis: Rand oben rechts …); null = Typ wird nicht beschriftet
//   standardLage(o)      → [dx, dy] Lage einer neuen Beschriftung (neben dem Objekt, nicht darauf; Linien:
//                          um halbe Kastenausdehnung + Rand senkrecht versetzt, oben bzw. links)
//   beschriftungsOrt(o)  → [x, y] Mitte der Beschriftung; beschriftungsKasten(o) → { x, y, b, h } (Mitte, Größe)
//   beschriftungBei(objekte, x, y, tol) → oberstes Objekt, dessen Beschriftung den Punkt trifft (oder null)
//   registriereAnker(typ, { anker(o), lage?(o) }) für spätere Typen (Vektor, Zeiger, Kurve)
// Textbreiten: textBreite(text, groesse, fett, kursiv) in mm – ohne Darstellung geschätzt, im Browser setzt die
// Darstellung mit setzeMesser(fn) eine genaue Messung (Canvas measureText); die Werte werden zwischengespeichert.
// Formelsatz: zerlegeFormel(text) → Läufe { text, kursiv, lage: 'normal' | 'tief' | 'hoch' }. Regel: einzelne
// Buchstaben (auch griechische) und Buchstabe mit Index (U_1, X_L, U_{AB}, A1) kursiv mit tiefgestelltem,
// aufrechtem Index; Zahlen, Einheiten nach einer Zahl (5 V, 3 cm, 10 Ω), Wörter und Zeichen aufrecht; Dezimalpunkt
// zwischen Ziffern wird zum Komma (opt.komma, Standard wahr); ^2 bzw. ^{…} hochgestellt.
import { winkelBei } from './geometrie.js';
import { winkelVon, punktBeiWinkel } from './schnitt.js';

export const BESCHRIFTUNG_GROESSE = 4.5;   // Schrifthöhe einer Beschriftung in mm
export const INDEX_FAKTOR = 0.7;           // Schriftgröße von Index und Exponent relativ zur Grundschrift
const ABSTAND = 4;                         // mm zwischen Objekt und Beschriftung (Mitte)
const WINKEL_RADIUS = 9;                   // wie typen-geo.js
const WINKEL_TEXT = 4;

// ---------- Textbreite ----------

let messer = null;
const speicher = new Map();

/// setzt die genaue Messung: fn(text, fett, kursiv) → Breite bei Schrifthöhe 1 (mm je mm Schrift)
export function setzeMesser(fn) {
  messer = fn;
  speicher.clear();
}

const SCHMAL = new Set('iIl.,:;|!\'’`()[]{}fjtr ');
const BREIT = new Set('mwMWÆŒ@%');

/// geschätzte Breite bei Schrifthöhe 1 (serifenlose Systemschrift)
export function schaetzeBreite(text, fett = false) {
  let b = 0;
  for (const z of String(text)) {
    if (SCHMAL.has(z)) b += 0.3;
    else if (BREIT.has(z)) b += 0.85;
    else if (z >= '0' && z <= '9') b += 0.56;
    else if (z !== z.toLowerCase()) b += 0.68;
    else b += 0.55;
  }
  return b * (fett ? 1.06 : 1);
}

/// Breite einer Zeile in mm bei Schrifthöhe groesse
export function textBreite(text, groesse, fett = false, kursiv = false) {
  const s = String(text || '');
  if (!s) return 0;
  const schluessel = (fett ? 'f' : '-') + (kursiv ? 'k' : '-') + s;
  let b = speicher.get(schluessel);
  if (b === undefined) {
    b = messer ? messer(s, fett, kursiv) : schaetzeBreite(s, fett);
    if (speicher.size > 4000) speicher.clear();
    speicher.set(schluessel, b);
  }
  return b * groesse;
}

// ---------- Formelsatz ----------

const BUCHSTABE = /[A-Za-zÀ-ÖØ-öø-ÿΑ-Ωα-ωϑϕϖϱϵ]/;
const ZIFFER = /[0-9]/;

/// zerlegt eine Beschriftung in Läufe gleicher Schrift; opt: { komma: Dezimalkomma (Standard wahr) }
export function zerlegeFormel(text, opt = {}) {
  const komma = opt.komma !== false;
  const s = String(text || '');
  const laeufe = [];
  let vorher = null;       // Art des letzten sichtbaren Bausteins: 'zahl' | 'wort' | 'zeichen'
  const dazu = (t, kursiv, lage = 'normal') => {
    if (!t) return;
    const l = laeufe[laeufe.length - 1];
    if (l && l.kursiv === kursiv && l.lage === lage) l.text += t;
    else laeufe.push({ text: t, kursiv, lage });
  };
  /// liest einen Index bzw. Exponenten ab i (nach _ oder ^): {…} oder eine Folge aus Buchstaben und Ziffern
  const klammer = (i) => {
    if (s[i] === '{') {
      const e = s.indexOf('}', i + 1);
      const ende = e < 0 ? s.length : e;
      return { t: s.slice(i + 1, ende), weiter: Math.min(s.length, ende + 1) };
    }
    let j = i;
    while (j < s.length && (BUCHSTABE.test(s[j]) || ZIFFER.test(s[j]) || s[j] === '-' && j === i)) j++;
    return { t: s.slice(i, j), weiter: j };
  };
  let i = 0;
  while (i < s.length) {
    const z = s[i];
    if (/\s/.test(z)) {
      let j = i;
      while (j < s.length && /\s/.test(s[j])) j++;
      dazu(s.slice(i, j), false);
      i = j;
      continue;
    }
    if (ZIFFER.test(z)) {
      let j = i;
      while (j < s.length && (ZIFFER.test(s[j]) || ((s[j] === '.' || s[j] === ',') && ZIFFER.test(s[j + 1] || '')))) j++;
      let t = s.slice(i, j);
      if (komma) t = t.replace('.', ',');
      dazu(t, false);
      vorher = 'zahl';
      i = j;
      continue;
    }
    if (BUCHSTABE.test(z)) {
      let j = i;
      while (j < s.length && BUCHSTABE.test(s[j])) j++;
      const wort = s.slice(i, j);
      const einheit = vorher === 'zahl';
      if (wort.length === 1 && !einheit) {
        // Formelzeichen, wahlweise mit Index: U_1, X_L, U_{AB} oder direkt folgende Ziffern (A1)
        dazu(wort, true);
        if (s[j] === '_' && j + 1 < s.length) {
          const k = klammer(j + 1);
          dazu(k.t, false, 'tief');
          j = k.weiter;
        } else if (ZIFFER.test(s[j] || '')) {
          let e = j;
          while (e < s.length && ZIFFER.test(s[e])) e++;
          dazu(s.slice(j, e), false, 'tief');
          j = e;
        }
      } else {
        dazu(wort, false);
        if (s[j] === '_' && j + 1 < s.length) {
          const k = klammer(j + 1);
          dazu(k.t, false, 'tief');
          j = k.weiter;
        }
      }
      vorher = einheit ? 'zahl' : 'wort';   // „5 kV“: weitere Einheiten (A·s) bleiben aufrecht
      i = j;
      continue;
    }
    if ((z === '^') && i + 1 < s.length) {
      const k = klammer(i + 1);
      dazu(k.t, false, 'hoch');
      i = k.weiter;
      continue;
    }
    // sonstige Zeichen (=, +, °, Klammern …) aufrecht; Einheitenzeichen wie ° oder · lassen die Zahl gelten
    dazu(z, false);
    if (!'°·/%'.includes(z)) vorher = 'zeichen';
    i++;
  }
  return laeufe;
}

/// Breite der Läufe in mm (Index und Exponent in kleinerer Schrift)
export function formelBreite(laeufe, groesse, fett = false) {
  let b = 0;
  for (const l of laeufe) {
    const g = l.lage === 'normal' ? groesse : groesse * INDEX_FAKTOR;
    b += textBreite(l.text, g, fett, l.kursiv);
  }
  return b;
}

// ---------- Anker je Typ ----------

const anker = new Map();

export function registriereAnker(typ, def) {
  anker.set(typ, def);
}

const mitte = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const RAND = 1.5;                          // mm Luft zwischen Linie und Textkasten

/// Breite und Höhe (mm) der Beschriftung eines Objekts (ohne Text: 0 × Zeilenhöhe)
export function beschriftungsMasse(o, opt = {}) {
  const b = (o && o.beschriftung) || {};
  const g = b.groesse || BESCHRIFTUNG_GROESSE;
  return { b: b.text ? formelBreite(zerlegeFormel(b.text, opt), g) : 0, h: g * 1.25 };
}

/// Lage (Mitte des Textkastens) neben einer Linie a–b: senkrecht zur Richtung so weit versetzt, dass der Kasten
/// (breite × hoehe) die Linie nicht berührt – auf der oberen Seite, bei senkrechten Linien links.
export function lageNebenStrecke(a, b, breite = 0, hoehe = BESCHRIFTUNG_GROESSE * 1.25, rand = RAND) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  let nx = 0, ny = -1;
  if (l >= 1e-9) {
    nx = -dy / l; ny = dx / l;
    if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }
  }
  // halbe Ausdehnung des Kastens in Richtung der Normalen
  const d = Math.abs(nx) * breite / 2 + Math.abs(ny) * hoehe / 2 + rand;
  return [nx * d, ny * d];
}

/// Lage neben der Linie a–b für die Beschriftung von o
const nebenLinie = (o, a, b) => { const m = beschriftungsMasse(o); return lageNebenStrecke(a, b, m.b, m.h); };

/// gezeigter Winkelbogen (wie winkelBogen in typen-geo.js): { start, ende } im Bogenmaß
function winkelBogen(o) {
  const w = winkelBei(o.scheitel, o.a, o.b);
  const klein = Math.min(w, 360 - w);
  const wert = o.ueberstumpf ? 360 - klein : klein;
  const vonA = o.ueberstumpf ? w >= 180 : w <= 180;
  const p = vonA ? o.a : o.b;
  const start = winkelVon(o.scheitel[0], o.scheitel[1], p[0], p[1]);
  return { start, ende: start + wert * Math.PI / 180 };
}

const winkelMitte = (o) => { const b = winkelBogen(o); return (b.start + b.ende) / 2; };

registriereAnker('punkt', {
  anker: (o) => [o.x, o.y],
  lage: () => [3, -3],
});

for (const typ of ['strecke', 'gerade', 'halbgerade']) {
  registriereAnker(typ, {
    anker: (o) => mitte(o.von, o.bis),
    lage: (o) => nebenLinie(o, o.von, o.bis),
  });
}

registriereAnker('winkel', {
  anker: (o) => punktBeiWinkel(o.scheitel, o.radius || WINKEL_RADIUS, winkelMitte(o)),
  // außerhalb des Bogens hinter dem Wert des Winkels (dessen Text steht auf der Halbierenden direkt am Bogen)
  lage: (o) => {
    const m = winkelMitte(o);
    const zeichen = (o.name ? String(o.name).length + 3 : 0) + (o.stellen === 0 ? 3 : 5);
    const b = o.ohneText ? 0 : zeichen * WINKEL_TEXT * 0.55, h = o.ohneText ? 0 : WINKEL_TEXT;
    const d = 1.5 + Math.abs(Math.cos(m)) * b + Math.abs(Math.sin(m)) * h + ABSTAND * 0.8;
    return [d * Math.cos(m), -d * Math.sin(m)];
  },
});

const RAND_OR = Math.PI / 4;

registriereAnker('kreis', {
  anker: (o) => punktBeiWinkel(o.mitte, o.r, RAND_OR),
  lage: () => [ABSTAND * 0.75, -ABSTAND * 0.75],
});

registriereAnker('ellipse', {
  anker: (o) => {
    const w = o.drehung || 0, c = Math.cos(w), s = Math.sin(w);
    const u = o.rx * Math.cos(RAND_OR), v = o.ry * Math.sin(RAND_OR);
    return [o.mitte[0] + u * c - v * s, o.mitte[1] - (u * s + v * c)];
  },
  lage: () => [ABSTAND * 0.75, -ABSTAND * 0.75],
});

registriereAnker('bogen', {
  anker: (o) => punktBeiWinkel(o.mitte, o.r, (o.start + o.ende) / 2),
  lage: (o) => { const m = (o.start + o.ende) / 2; return [ABSTAND * Math.cos(m), -ABSTAND * Math.sin(m)]; },
});

/// Mitte der Grenzen einer Punktliste [x0, y0, x1, y1, …]
function zugMitte(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

registriereAnker('polygon', {
  anker: (o) => zugMitte(o.punkte || []),
  lage: () => [0, 0],
});

registriereAnker('rechteck', {
  anker: (o) => {
    // Mitte der oberen Seite (vor der Drehung), gedreht um die Mitte wie drehe() in kern/geometrie.js
    const w = o.drehung || 0, mx = o.x + o.b / 2, my = o.y + o.h / 2, dy = -o.h / 2;
    return [mx + dy * Math.sin(w), my + dy * Math.cos(w)];
  },
  // über der oberen Seite (deren Richtung: von links oben nach rechts oben, gedreht)
  lage: (o) => { const w = o.drehung || 0; return nebenLinie(o, [0, 0], [Math.cos(w), -Math.sin(w)]); },
});

/// Ankerpunkt der Beschriftung; null, wenn der Typ keine Beschriftung trägt (Freihand, Text, Maß, Stempel …)
export function ankerPunkt(o) {
  if (!o) return null;
  const d = anker.get(o.typ);
  if (d) return d.anker(o);
  return null;
}

export function beschriftbar(o) {
  return !!o && anker.has(o.typ);
}

export function standardLage(o) {
  const d = anker.get(o && o.typ);
  return d && d.lage ? d.lage(o) : [ABSTAND * 0.75, -ABSTAND * 0.75];
}

/// Mitte der Beschriftung in Weltkoordinaten (oder null)
export function beschriftungsOrt(o) {
  const a = ankerPunkt(o);
  if (!a) return null;
  const l = (o.beschriftung && Array.isArray(o.beschriftung.lage)) ? o.beschriftung.lage : standardLage(o);
  return [a[0] + l[0], a[1] + l[1]];
}

/// Mitte, Breite und Höhe der Beschriftung (mm); null ohne Beschriftung
export function beschriftungsKasten(o, opt = {}) {
  const b = o && o.beschriftung;
  if (!b || !b.text) return null;
  const ort = beschriftungsOrt(o);
  if (!ort) return null;
  const g = b.groesse || BESCHRIFTUNG_GROESSE;
  const breite = formelBreite(zerlegeFormel(b.text, opt), g);
  return { x: ort[0], y: ort[1], b: breite, h: g * 1.25 };
}

/// oberstes sichtbares Objekt, dessen Beschriftung (x|y) trifft
export function beschriftungBei(objekte, x, y, tol = 0) {
  for (let i = objekte.length - 1; i >= 0; i--) {
    const o = objekte[i];
    if (o.versteckt || !o.beschriftung) continue;
    const k = beschriftungsKasten(o);
    if (k && Math.abs(x - k.x) <= k.b / 2 + tol && Math.abs(y - k.y) <= k.h / 2 + tol) return o;
  }
  return null;
}
