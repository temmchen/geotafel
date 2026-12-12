// abdeckung.js – Rechnungen der Abdeckung (Rollo, Vorhang), rein und ohne DOM (testbar mit JavaScriptCore).
// Eine Abdeckung ist ein Rechteck { x, y, b, h } (mm), das Teile der Seite verdeckt. `ab` nennt die Seite, von der
// her aufgedeckt wird: 'oben' | 'unten' | 'links' | 'rechts' | 'mitte' (nur Vorhang: von der Mitte nach beiden
// Seiten). `offen` ist die aufgedeckte Länge in mm (0 = ganz zu, laenge(o) = ganz offen), `schritte` die Zahl der
// Streifen, in die ein Tipp die Länge teilt.

export const ARTEN = ['rollo', 'vorhang'];
export const SEITEN = ['oben', 'unten', 'links', 'rechts', 'mitte'];
export const MAX_SCHRITTE = 12;
const EPS = 1e-9;

const waagerecht = (o) => o.ab === 'links' || o.ab === 'rechts' || o.ab === 'mitte';

/// größte aufdeckbare Länge (mm) in Aufdeckrichtung
export function laenge(o) {
  return waagerecht(o) ? o.b : o.h;
}

export function schrittAnzahl(o) {
  const n = Math.round(Number(o.schritte));
  return Number.isFinite(n) ? Math.max(1, Math.min(MAX_SCHRITTE, n)) : 1;
}

/// Länge eines Schritts (mm)
export function schrittLaenge(o) {
  return laenge(o) / schrittAnzahl(o);
}

/// offen auf 0 … laenge(o) begrenzen
export function begrenzeOffen(o, v) {
  const l = laenge(o);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(l, v));
}

/// aufgedeckter Anteil 0 … 1
export function anteil(o) {
  const l = laenge(o);
  return l > 0 ? begrenzeOffen(o, o.offen || 0) / l : 1;
}

/// Zahl der schon aufgedeckten Schritte (gerundet)
export function schrittNummer(o) {
  return Math.round(begrenzeOffen(o, o.offen || 0) / schrittLaenge(o) - 1e-6);
}

/// aufgedeckter Wert nach dem nächsten Schritt (nach dem letzten: bleibt ganz offen)
export function naechsterOffen(o) {
  const s = schrittLaenge(o), l = laenge(o);
  const jetzt = begrenzeOffen(o, o.offen || 0);
  const n = Math.floor(jetzt / s + 1e-6) + 1;
  return n >= schrittAnzahl(o) ? l : Math.min(l, n * s);
}

/// aufgedeckter Wert eines Schritts weniger
export function vorherigerOffen(o) {
  const s = schrittLaenge(o);
  const jetzt = begrenzeOffen(o, o.offen || 0);
  const n = Math.ceil(jetzt / s - 1e-6) - 1;
  return Math.max(0, n * s);
}

/// noch verdeckte Teile als Rechtecke [x0, y0, x1, y1] (leer, wenn ganz offen)
export function verdeckteTeile(o) {
  const l = laenge(o);
  const off = begrenzeOffen(o, o.offen || 0);
  if (off >= l - EPS) return [];
  const x1 = o.x + o.b, y1 = o.y + o.h;
  switch (o.ab) {
    case 'unten': return [[o.x, o.y, x1, y1 - off]];
    case 'links': return [[o.x + off, o.y, x1, y1]];
    case 'rechts': return [[o.x, o.y, x1 - off, y1]];
    case 'mitte': {
      const m = o.x + o.b / 2, h = off / 2;
      return [[o.x, o.y, m - h, y1], [m + h, o.y, x1, y1]];
    }
    default: return [[o.x, o.y + off, x1, y1]];     // 'oben'
  }
}

/// die Kante, die beim Aufdecken wandert: Mitte [x, y], Länge (mm), Richtung in den verdeckten Teil [dx, dy]
export function kante(o) {
  const off = begrenzeOffen(o, o.offen || 0);
  const mx = o.x + o.b / 2, my = o.y + o.h / 2;
  switch (o.ab) {
    case 'unten': return { x: mx, y: o.y + o.h - off, laenge: o.b, waag: true, richtung: [0, -1] };
    case 'links': return { x: o.x + off, y: my, laenge: o.h, waag: false, richtung: [1, 0] };
    case 'rechts': return { x: o.x + o.b - off, y: my, laenge: o.h, waag: false, richtung: [-1, 0] };
    case 'mitte': return { x: mx + off / 2, y: my, laenge: o.h, waag: false, richtung: [1, 0] };
    default: return { x: mx, y: o.y + off, laenge: o.b, waag: true, richtung: [0, 1] };
  }
}

/// Weltpunkte der Trennlinien zwischen den Schritten: [{ von: [x, y], bis: [x, y] }]
export function stufenLinien(o) {
  const n = schrittAnzahl(o), s = schrittLaenge(o), liste = [];
  const x1 = o.x + o.b, y1 = o.y + o.h, m = o.x + o.b / 2;
  for (let i = 1; i < n; i++) {
    const d = i * s;
    if (o.ab === 'oben') liste.push({ von: [o.x, o.y + d], bis: [x1, o.y + d] });
    else if (o.ab === 'unten') liste.push({ von: [o.x, y1 - d], bis: [x1, y1 - d] });
    else if (o.ab === 'links') liste.push({ von: [o.x + d, o.y], bis: [o.x + d, y1] });
    else if (o.ab === 'rechts') liste.push({ von: [x1 - d, o.y], bis: [x1 - d, y1] });
    else {
      liste.push({ von: [m + d / 2, o.y], bis: [m + d / 2, y1] });
      liste.push({ von: [m - d / 2, o.y], bis: [m - d / 2, y1] });
    }
  }
  return liste;
}

/// neuer offen-Wert, wenn der Zeiger von (x0|y0) nach (x|y) gezogen wurde, ausgehend von offen0.
/// Beim Vorhang „mitte“ öffnet jede Seite um die halbe Strecke. Nahe an 0 oder ganz offen rastet er ein (snap, mm).
export function offenAusZug(o, offen0, x0, y0, x, y, snap = 0) {
  const dx = x - x0, dy = y - y0;
  let d;
  switch (o.ab) {
    case 'unten': d = -dy; break;
    case 'links': d = dx; break;
    case 'rechts': d = -dx; break;
    case 'mitte': d = 2 * dx; break;
    default: d = dy;
  }
  const l = laenge(o);
  let v = begrenzeOffen(o, offen0 + d);
  if (v < snap) v = 0;
  if (v > l - snap) v = l;
  return v;
}

/// trifft der Punkt den verdeckten Teil? Zusätzlich zählt ein schmaler Streifen an der wandernden Kante (auch bei
/// ganz offener Abdeckung), damit sie sich wieder zuziehen lässt.
export function trifft(o, x, y, tol = 0) {
  for (const r of verdeckteTeile(o)) {
    if (x >= r[0] - tol && x <= r[2] + tol && y >= r[1] - tol && y <= r[3] + tol) return true;
  }
  const k = kante(o);
  const w = 2 * tol;
  if (k.waag) return Math.abs(y - k.y) <= w && Math.abs(x - k.x) <= k.laenge / 2 + tol;
  return Math.abs(x - k.x) <= w && Math.abs(y - k.y) <= k.laenge / 2 + tol;
}

/// Abdeckung aus zwei Eckpunkten (beliebige Reihenfolge); null, wenn zu klein
export function ausEcken(a, b, felder = {}, minimum = 3) {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  const br = Math.abs(b[0] - a[0]), ho = Math.abs(b[1] - a[1]);
  if (br < minimum || ho < minimum) return null;
  return { x, y, b: br, h: ho, ...felder };
}

/// gültige Werte erzwingen (Datei von außen): Art, Seite, Schritte, offen
export function normiere(o) {
  const art = ARTEN.includes(o.art) ? o.art : 'rollo';
  let ab = SEITEN.includes(o.ab) ? o.ab : (art === 'vorhang' ? 'links' : 'oben');
  if (ab === 'mitte' && art !== 'vorhang') ab = 'links';
  const r = { ...o, art, ab, schritte: schrittAnzahl(o) };
  r.offen = begrenzeOffen(r, o.offen || 0);
  return r;
}
