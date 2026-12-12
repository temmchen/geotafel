// objekte.js – Verzeichnis der Objekttypen und gemeinsame Helfer (ohne DOM, testbar mit JavaScriptCore).
// Jeder Typ meldet sich mit reinen Funktionen an:
//   grenzen(o)            → [x0, y0, x1, y1] in mm (ohne Strichstärke)
//   treffer(o, x, y, tol) → true, wenn der Punkt (x|y) das Objekt innerhalb tol (mm) trifft
//   verschoben(o, dx, dy) → Felder für eine Operation „aendern“, die das Objekt verschiebt
//   fangPunkte(o)         → [[x, y, art]] mit art 'punkt' | 'ende' | 'mitte' | 'zentrum' (wahlweise)
//   fangLinien(o)         → Linien für Fang und Schnittpunkte (wahlweise), siehe js/kern/schnitt.js:
//                           { art: 'strecke' | 'gerade' | 'halbgerade', a: [x, y], b: [x, y] }
//                           { art: 'kreis', m: [x, y], r }  { art: 'bogen', m, r, start, ende }
//   unbegrenzt: true      → das Objekt reicht über seine Grenzen hinaus (Gerade): nie nach Grenzen aussortieren
//   transformiert(o, m)   → Felder für „aendern“ nach der affinen Abbildung m = [a, b, c, d, e, f]
//                           (x' = a·x + c·y + e, y' = b·x + d·y + f); null, wenn der Typ sie nicht kann
//                           (fehlt die Funktion, kann der Typ nur verschoben werden). Längen wie Radien und
//                           Strichstärken skalieren mit √|a·d − b·c|; Drehwinkel um atan2(−b, a) (mathematisch
//                           positiv wie am Bildschirm gesehen). Spiegelungen (Determinante < 0) dürfen null liefern.

const typen = new Map();

const UNBEKANNT = {
  grenzen: () => [0, 0, 0, 0],
  treffer: () => false,
  verschoben: () => ({}),
  fangPunkte: () => [],
  fangLinien: () => [],
  unbegrenzt: false,
};

export function registriereTyp(name, def) {
  typen.set(name, { ...UNBEKANNT, ...def });
}

export function typDef(o) {
  return typen.get(o && o.typ) || UNBEKANNT;
}

export function bekannteTypen() {
  return Array.from(typen.keys());
}

/// Standardstil neuer Objekte: Farbe als Palettenname, Stärke in mm, Strichart
export const STANDARD_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll' };

/// tiefe Kopie (alle Modell-Daten sind reines JSON)
export function klon(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

const ZEICHEN = 'abcdefghijklmnopqrstuvwxyz0123456789';

/// zufällige, eindeutige Kennung (10 Zeichen)
export function neueId() {
  let s = '';
  const c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null;
  if (c) {
    const b = new Uint8Array(10);
    c.getRandomValues(b);
    for (const x of b) s += ZEICHEN[x % 36];
  } else {
    for (let i = 0; i < 10; i++) s += ZEICHEN[Math.floor(Math.random() * 36)];
  }
  return s;
}

/// Grenzen einschließlich halber Strichstärke
export function grenzen(o) {
  const g = typDef(o).grenzen(o);
  const r = ((o.stil && o.stil.staerke) || 0) / 2;
  return [g[0] - r, g[1] - r, g[2] + r, g[3] + r];
}

export function treffer(o, x, y, tol) {
  const d = typDef(o);
  if (!d.unbegrenzt) {
    const g = grenzen(o);
    if (x < g[0] - tol || y < g[1] - tol || x > g[2] + tol || y > g[3] + tol) return false;
  }
  return d.treffer(o, x, y, tol + ((o.stil && o.stil.staerke) || 0) / 2);
}

export function verschoben(o, dx, dy) {
  return typDef(o).verschoben(o, dx, dy);
}

/// Felder nach einer affinen Abbildung; reine Verschiebungen gehen immer, sonst null, wenn der Typ es nicht kann
export function transformiert(o, m) {
  const d = typDef(o);
  if (d.transformiert) return d.transformiert(o, m);
  if (m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1) return d.verschoben(o, m[4], m[5]);
  return null;
}

/// wendet m auf einen Punkt an → [x, y]
export function abbilde(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/// Maßstab und Drehung (Bogenmaß, mathematisch positiv wie am Bildschirm) einer Abbildung
export function zerlege(m) {
  return { faktor: Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), drehung: Math.atan2(-m[1], m[0]), spiegel: m[0] * m[3] - m[1] * m[2] < 0 };
}

/// gemeinsame Grenzen mehrerer Objekte; null, wenn die Liste leer ist
export function gesamtGrenzen(objekte) {
  let g = null;
  for (const o of objekte) {
    if (o.versteckt) continue;
    const b = grenzen(o);
    if (!g) g = b.slice();
    else {
      if (b[0] < g[0]) g[0] = b[0];
      if (b[1] < g[1]) g[1] = b[1];
      if (b[2] > g[2]) g[2] = b[2];
      if (b[3] > g[3]) g[3] = b[3];
    }
  }
  return g;
}

export function schneiden(a, b) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

export function fangPunkte(o) { return typDef(o).fangPunkte(o); }
export function fangLinien(o) { return typDef(o).fangLinien(o); }
export function unbegrenzt(o) { return !!typDef(o).unbegrenzt; }
