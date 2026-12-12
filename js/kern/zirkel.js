// zirkel.js – Rechenteil des Zirkels (reine Funktionen, ohne DOM).
// Winkel im Bogenmaß, gegen den Uhrzeigersinn wie am Bildschirm gesehen (wie typen-geo.js und schnitt.js).
// Lokale Koordinaten des Zirkels (wie instrumente/basis.js): Nadel im Ursprung, Stiftspitze bei (r|0),
// y nach unten; das Gelenk liegt auf der Seite negativer y („oben“ bei winkel = 0).
//
//   Drehung beim Zeichnen: neueDrehung(w) → d;  drehe(d, w) führt den gezeichneten Winkel fortlaufend nach
//   (auch über ±π hinweg); d.min / d.max halten den größten überstrichenen Bereich fest (der Bleistift hat dort
//   schon gezeichnet, ein Richtungswechsel nimmt nichts zurück).
//   bogenAusDrehung(w0, d) → null (zu kurz) | { voll: true } (ab 360°) | { voll: false, start, ende } (ende > start)
//   zirkelLage(r, opt) → Lage von Nadel, Stiftspitze, Gelenk und Griff (lokal, mm)
//   zirkelTreffer(lage, x, y, tol) → 'griff' | 'stift' | 'nadel' | 'stiftschenkel' | 'nadelschenkel' | null
import { TAU, normiereWinkel, abstandPunktStrecke } from './geometrie.js';

export const RADIUS_STANDARD = 40;         // mm
export const RADIUS_MIN = 1;               // mm
export const RADIUS_MAX = 1000;            // mm
export const SCHENKEL = 70;                // mm, feste Schenkellänge des Zirkels (passt auch aufs Telefon)
export const SCHENKEL_MAX = 600;           // mm, so weit wachsen die Schenkel (Verlängerung) höchstens
export const SPREIZUNG = 0.9;              // höchstens so weit (Anteil der doppelten Schenkellänge) öffnet das V
export const MIN_BOGEN = Math.PI / 180;    // Bögen unter 1° werden verworfen

/// Differenz b − a auf (−π, π]
export function winkelDifferenz(a, b) {
  let d = (b - a) % TAU;
  if (d <= -Math.PI) d += TAU;
  else if (d > Math.PI) d -= TAU;
  return d;
}

/// Beginn einer Drehung bei der Richtung w (Nadel → Zeiger)
export function neueDrehung(w) {
  return { letzter: w, summe: 0, min: 0, max: 0 };
}

/// führt die Drehung zur neuen Richtung w nach (kleinster Schritt; Sprünge über ±π werden richtig gezählt)
export function drehe(d, w) {
  d.summe += winkelDifferenz(d.letzter, w);
  d.letzter = w;
  if (d.summe < d.min) d.min = d.summe;
  if (d.summe > d.max) d.max = d.summe;
  return d;
}

/// überstrichener Bereich (Bogenmaß, ≥ 0)
export function ueberstrichen(d) {
  return d.max - d.min;
}

/// Bogen aus einer Drehung, die bei der Stiftrichtung w0 begonnen hat
export function bogenAusDrehung(w0, d, minSpanne = MIN_BOGEN) {
  const spanne = ueberstrichen(d);
  if (spanne < minSpanne) return null;
  if (spanne >= TAU - 1e-9) return { voll: true };
  const start = normiereWinkel(w0 + d.min);
  return { voll: false, start, ende: start + spanne };
}

/// Radius in den erlaubten Bereich
export function begrenzeRadius(r) {
  if (!Number.isFinite(r)) return RADIUS_STANDARD;
  return Math.max(RADIUS_MIN, Math.min(RADIUS_MAX, r));
}

/// Radius auf ganze Millimeter (mmFang) und in den erlaubten Bereich
export function rasteRadius(r, mmFang = true) {
  return begrenzeRadius(mmFang ? Math.round(r) : r);
}

/// Schenkellänge zum Radius: fest, bis das V zu weit offen wäre; dann wächst sie mit (Verlängerung)
export function schenkelLaenge(r, grund = SCHENKEL) {
  return Math.min(SCHENKEL_MAX, Math.max(grund, r / (2 * SPREIZUNG)));
}

/// Lage der Teile in lokalen Koordinaten (mm).
/// opt: { schenkel (Grundlänge), griffAbstand (Gelenk → Griffmitte) }
export function zirkelLage(r, opt = {}) {
  const grund = opt.schenkel || SCHENKEL;
  const L = schenkelLaenge(r, grund);
  const halb = r / 2;
  const h = Math.sqrt(Math.max(0, L * L - halb * halb));
  const a = opt.griffAbstand || 0;
  return {
    nadel: [0, 0],
    stift: [r, 0],
    gelenk: [halb, -h],
    griff: [halb, -h - a],
    schenkel: L,
    grund,
    verlaengert: L > grund + 1e-9,
  };
}

/// welcher Teil liegt bei (x|y) (lokal)? tol: { griff, spitze, schenkel } in mm
export function zirkelTreffer(lage, x, y, tol) {
  const d = (p) => Math.hypot(x - p[0], y - p[1]);
  if (d(lage.griff) <= tol.griff || d(lage.gelenk) <= tol.griff) return 'griff';
  const ds = d(lage.stift), dn = d(lage.nadel);
  if (ds <= tol.spitze || dn <= tol.spitze) return ds <= dn ? 'stift' : 'nadel';
  const ss = abstandPunktStrecke(x, y, lage.gelenk[0], lage.gelenk[1], lage.stift[0], lage.stift[1]);
  const sn = abstandPunktStrecke(x, y, lage.gelenk[0], lage.gelenk[1], lage.nadel[0], lage.nadel[1]);
  if (Math.min(ss, sn) <= tol.schenkel) return ss <= sn ? 'stiftschenkel' : 'nadelschenkel';
  return null;
}
