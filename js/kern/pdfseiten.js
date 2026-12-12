// pdfseiten.js – Rechnung und Aufbau für den PDF-Import (F16), rein und ohne DOM (mit JavaScriptCore testbar).
// Eine PDF-Seite wird zu einer Tafelseite: das Blatt liegt als gesperrtes Hintergrundbild in Originalgröße
// (1 PDF-Punkt = 1/72 Zoll; auf der Tafel 1 Welteinheit = 1 mm), links oben bei (0 | 0), Papier „leer“.
import { neueId, STANDARD_STIL } from '../modell/objekte.js';
import { neueSeite } from '../modell/dokument.js';

export const DPI = 200;                // Auflösung des gerenderten Blattes (scharf auch am Beamer)
export const MAX_KANTE_PX = 4096;      // längste Kante des Bildes (Grenze vieler Mobilgeräte)
export const MAX_FLAECHE_PX = 12000000; // Pixel je Blatt (Safari erlaubt 16,7 Millionen)
export const MM_PRO_PUNKT = 25.4 / 72;
export const NORMBLAETTER = [[210, 297], [297, 420], [148, 210]];   // A4, A3, A5 (hoch)
export const NORM_TOLERANZ_MM = 1;

/// Blattgröße in mm: Normformate (A4, A3, A5 hoch oder quer) werden auf ihre genauen Maße gerundet
/// (595 × 842 pt ergibt sonst 209,8 × 297,0 mm), sonst auf 0,1 mm
export function blattMm(breitePt, hoehePt) {
  const b = breitePt * MM_PRO_PUNKT, h = hoehePt * MM_PRO_PUNKT;
  for (const [nb, nh] of NORMBLAETTER) {
    if (Math.abs(b - nb) <= NORM_TOLERANZ_MM && Math.abs(h - nh) <= NORM_TOLERANZ_MM) return [nb, nh];
    if (Math.abs(b - nh) <= NORM_TOLERANZ_MM && Math.abs(h - nb) <= NORM_TOLERANZ_MM) return [nh, nb];
  }
  return [Math.round(b * 10) / 10, Math.round(h * 10) / 10];
}

/// Größe des gerenderten Bildes: { skala (Pixel je PDF-Punkt), pxB, pxH, mmB, mmH }; bei sehr großen Blättern
/// sinkt die Auflösung, damit die Leinwand erlaubt bleibt
export function renderMasse(breitePt, hoehePt, dpi = DPI) {
  const [mmB, mmH] = blattMm(breitePt, hoehePt);
  let skala = dpi / 72;
  const lang = Math.max(breitePt, hoehePt) * skala;
  const flaeche = breitePt * hoehePt * skala * skala;
  const f = Math.min(1, MAX_KANTE_PX / lang, Math.sqrt(MAX_FLAECHE_PX / flaeche));
  skala *= f;
  return { skala, pxB: Math.max(1, Math.round(breitePt * skala)), pxH: Math.max(1, Math.round(hoehePt * skala)), mmB, mmH };
}

/// true, wenn die Datei nach Typ oder Endung eine PDF ist
export function istPdf(datei) {
  if (!datei) return false;
  if (datei.type === 'application/pdf') return true;
  return (!datei.type || datei.type === 'application/octet-stream') && /\.pdf$/i.test(datei.name || '');
}

/// Dateiname ohne Endung (für den Seitennamen)
export function grundname(name) {
  return String(name || '').replace(/\.pdf$/i, '').trim();
}

/// Seitenname: „Arbeitsblatt (2/5)“ bei mehreren Seiten, sonst nur der Dateiname; ohne Namen undefiniert
export function seitenName(name, nr, gesamt) {
  const g = grundname(name);
  if (!g) return undefined;
  return gesamt > 1 ? `${g} (${nr}/${gesamt})` : g;
}

/// Objekt „Blatt“: gesperrtes Bild in Originalgröße, links oben im Ursprung
export function blattObjekt(kennung, mmB, mmH) {
  return {
    id: neueId(), typ: 'bild', x: 0, y: 0, b: mmB, h: mmH, quelle: kennung, gesperrt: true,
    stil: { ...STANDARD_STIL, staerke: 0.01 },
  };
}

/// Tafelseite zu einem gerenderten Blatt { kennung, mmB, mmH }
export function blattSeite({ kennung, mmB, mmH }, name) {
  const felder = { papier: 'leer', tafel: 'weiss', objekte: [blattObjekt(kennung, mmB, mmH)] };
  if (name) felder.name = name;
  return neueSeite(felder);
}

/// EINE Operation (Gruppe), die alle Blätter als neue Seiten ab Platz `index` einfügt: ein Rückgängig-Schritt
export function importOperation(blaetter, index, name) {
  const seiten = blaetter.map((b, i) => blattSeite(b, seitenName(name, i + 1, blaetter.length)));
  return {
    seiten,
    op: { art: 'gruppe', ops: seiten.map((s, i) => ({ art: 'seite_neu', seiteObj: s, index: index + i })) },
  };
}

/// Fehlerart einer Ausnahme von pdf.js (nur über Name und Text, ohne die Bibliothek zu laden):
/// 'passwort' | 'kaputt' | 'abbruch' | 'sonst'
export function fehlerArt(e) {
  const name = (e && e.name) || '';
  const text = (e && e.message) || '';
  if (name === 'AbortError' || name === 'AbortException' || name === 'RenderingCancelledException') return 'abbruch';
  if (name === 'PasswordException' || /password/i.test(text)) return 'passwort';
  if (name === 'InvalidPDFException' || name === 'FormatError' || name === 'MissingPDFException' || /invalid pdf|no pdf header|xref|unexpected server response/i.test(text)) return 'kaputt';
  return 'sonst';
}
