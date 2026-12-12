// png.js – Export als PNG und die gemeinsame Zeichenfunktion aller Exporte (PNG, PDF, Druck).
// Gezeichnet werden nur Papier und Inhalt: Laser, Spotlight, Fang-Markierungen, Instrumente und Live-Maße liegen in
// der aktiven Ebene und kommen hier nie vor.
//
//   zeichneBereich(ctx, seite, { bereich, massstab, faktor, papier, raster, objekte?, palette })
//     ctx steht in Gerätepixeln (Einheitsmatrix); bereich [x0, y0, x1, y1] in mm; massstab = CSS-Pixel je mm
//     (wie kamera.massstab), faktor = Gerätepixel je CSS-Pixel (wie devicePixelRatio), versatz = [x, y] Gerätepixel
//     der linken oberen Ecke (Standard 0, 0).
//   bereichAnsicht(k), bereichSeite(seite, rand), bereichAuswahl(k, rand) → { bereich, massstab, objekte? }
//   pngErzeugen(k, { art: 'ansicht' | 'seite' | 'auswahl', faktor, papier, raster }) → Promise<{ blob, breite, hoehe }>
import { zeichneRaster } from '../ansicht/raster.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';
import { tafel } from '../ansicht/stile.js';
import { zeichneObjekte, umgebung, seitenAusschnitt } from '../ansicht/zeichner.js';
import { gesamtGrenzen } from '../modell/objekte.js';
import { mitNachschlag } from '../modell/typen-mass.js';
import { bildKennungen } from '../modell/format.js';
import { ladeAlle } from '../speicher/bilder.js';

export const MAX_KANTE = 8192;          // Pixel
export const MAX_FLAECHE = 16777216;    // Pixel (Grenze von Safari auf iPhone und iPad)
export const RAND = 10;                 // mm um den Inhalt bei „Seite“ und „Auswahl“
const MM_PRO_ZOLL = 25.4;

export function zeichneBereich(ctx, seite, opt) {
  const [x0, y0, x1, y1] = opt.bereich;
  const m = opt.massstab, f = opt.faktor || 1;
  const [vx, vy] = opt.versatz || [0, 0];
  const breite = (x1 - x0) * m, hoehe = (y1 - y0) * m;
  ctx.save();
  ctx.setTransform(f, 0, 0, f, vx, vy);
  if (opt.papier !== false) {
    ctx.fillStyle = tafel(seite.tafel).grund;
    ctx.fillRect(0, 0, breite, hoehe);
  }
  if (opt.raster !== false) zeichneRaster(ctx, seite, { x: x0, y: y0, massstab: m, breite, hoehe });
  ctx.restore();
  ctx.save();
  if (opt.versatz) {
    // auf die Fläche begrenzen (in der Vorschau liegt sie auf einem größeren Blatt)
    ctx.beginPath();
    ctx.rect(vx, vy, breite * f, hoehe * f);
    ctx.clip();
  }
  ctx.setTransform(f * m, 0, 0, f * m, vx - x0 * f * m, vy - y0 * f * m);
  const u = umgebung(seite.tafel, opt.palette, m, [x0, y0, x1, y1], true);
  const liste = opt.objekte || seite.objekte;
  mitMassstaeben(seite.massstaebe, () => mitNachschlag(seite.objekte, () => zeichneObjekte(ctx, liste, u)));
  ctx.restore();
}

/// was gerade zu sehen ist
export function bereichAnsicht(k) {
  const c = k.kamera;
  const s = c.sicht(k.zeichner.breite, k.zeichner.hoehe);
  return { bereich: s, massstab: c.massstab };
}

/// Grenzen aller Objekte der Seite mit Rand (leere Seite: der Ausschnitt der Miniatur)
export function inhaltsGrenzen(seite, rand = RAND) {
  const g = mitMassstaeben(seite.massstaebe, () => gesamtGrenzen(seite.objekte.filter((o) => !o.versteckt && o.typ !== 'abdeckung')));   // Abdeckungen erscheinen nicht im Export
  if (!g) return seitenAusschnitt(seite);
  return [g[0] - rand, g[1] - rand, g[2] + rand, g[3] + rand];
}

/// ganze Seite in Echtgröße (100 %)
export function bereichSeite(k, seite, rand = RAND) {
  return { bereich: inhaltsGrenzen(seite, rand), massstab: k.kamera.pxProMm || 96 / MM_PRO_ZOLL };
}

/// nur die gewählten Objekte; null ohne Auswahl
export function bereichAuswahl(k, rand = RAND / 2) {
  const a = k.zustand.auswahl;
  const objekte = k.seite().objekte.filter((o) => a.has(o.id) && !o.versteckt);
  const g = gesamtGrenzen(objekte);
  if (!g) return null;
  return { bereich: [g[0] - rand, g[1] - rand, g[2] + rand, g[3] + rand], massstab: k.kamera.pxProMm || 96 / MM_PRO_ZOLL, objekte };
}

/// Faktor so begrenzen, dass keine Kante über MAX_KANTE und die Fläche nicht über MAX_FLAECHE wächst
export function begrenzterFaktor(bereich, massstab, faktor) {
  const b = (bereich[2] - bereich[0]) * massstab, h = (bereich[3] - bereich[1]) * massstab;
  let f = faktor;
  if (b * f > MAX_KANTE) f = MAX_KANTE / b;
  if (h * f > MAX_KANTE) f = MAX_KANTE / h;
  if (b * h * f * f > MAX_FLAECHE) f = Math.sqrt(MAX_FLAECHE / (b * h));
  return f;
}

/// wartet, bis die Formeln der Seiten gesetzt sind (KaTeX lädt nach); ohne Formel-Modul sofort
export async function formelnBereit(seiten) {
  const formeln = seiten.flatMap((s) => s.objekte.filter((o) => o.typ === 'formel'));
  if (!formeln.length) return;
  try {
    const m = await import('../ansicht/zeichner-formel.js');
    if (m.formelnBereit) await m.formelnBereit(formeln);
  } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
}

/// Bilder laden und Formeln setzen, bevor gezeichnet wird (sonst stünden Platzhalter im Export)
export async function bilderBereit(seiten) {
  await Promise.all([ladeAlle(bildKennungen({ seiten })), formelnBereit(seiten)]);
}

/// zeichnet in eine neue Leinwand; liefert die Leinwand
export function leinwand(seite, bereich, massstab, faktor, opt = {}) {
  const f = begrenzterFaktor(bereich, massstab, faktor);
  const b = Math.max(1, Math.round((bereich[2] - bereich[0]) * massstab * f));
  const h = Math.max(1, Math.round((bereich[3] - bereich[1]) * massstab * f));
  const c = document.createElement('canvas');
  c.width = b;
  c.height = h;
  const ctx = c.getContext('2d');
  // Faktor exakt auf die gerundete Pixelzahl abstimmen
  const fx = b / ((bereich[2] - bereich[0]) * massstab);
  zeichneBereich(ctx, seite, { ...opt, bereich, massstab, faktor: fx });
  return c;
}

export function alsBlob(canvas, typ = 'image/png', guete) {
  return new Promise((fertig, fehler) => {
    if (canvas.toBlob) canvas.toBlob((b) => (b ? fertig(b) : fehler(new Error('toBlob'))), typ, guete);
    else fehler(new Error('toBlob fehlt'));
  });
}

/// PNG der aktuellen Seite; art 'ansicht' | 'seite' | 'auswahl'; faktor 1, 2, 4 …
export async function pngErzeugen(k, { art = 'seite', faktor = 2, papier = true, raster = true } = {}) {
  const seite = k.seite();
  let b;
  if (art === 'ansicht') b = bereichAnsicht(k);
  else if (art === 'auswahl') b = bereichAuswahl(k) || bereichSeite(k, seite);
  else b = bereichSeite(k, seite);
  await bilderBereit([seite]);
  const c = leinwand(seite, b.bereich, b.massstab, faktor, {
    papier, raster: papier && raster, objekte: b.objekte, palette: k.einstellungen.palette,
  });
  const blob = await alsBlob(c);
  return { blob, breite: c.width, hoehe: c.height };
}

// MARK: Hilfen für Seitenwahl und Dateinamen

/// „1-3, 5“ → [0, 1, 2, 4] (Indizes, aufsteigend, ohne Doppelte; außerhalb 1 … anzahl fällt weg)
export function seitenAusText(text, anzahl) {
  const menge = new Set();
  for (const teil of String(text || '').split(/[,;\s]+/)) {
    if (!teil) continue;
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(teil);
    if (!m) continue;
    let a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
    if (a > b) [a, b] = [b, a];
    for (let i = Math.max(1, a); i <= Math.min(anzahl, b); i++) menge.add(i - 1);
  }
  return Array.from(menge).sort((x, y) => x - y);
}

/// Dateiname ohne Endung aus dem Titel (ohne Zeichen, die Windows oder macOS nicht erlauben)
export function dateiStamm(titel, ersatz = 'Tafel') {
  const s = String(titel || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim()
    .replace(/^[.\s-]+/, '').slice(0, 80).trim();
  return s || ersatz;
}

// MARK: Herunterladen

/// legt eine Datei ab: in Edge/Chrome wahlweise über die Dateiauswahl, sonst über einen Link mit Blob (geht auch
/// unter file://). Liefert true, wenn gesichert (false bei Abbruch in der Dateiauswahl).
export async function ablegen(blob, name, { waehlen = false, beschreibung = '', mime = blob.type, endung = '' } = {}) {
  if (waehlen && typeof window.showSaveFilePicker === 'function') {
    try {
      const griff = await window.showSaveFilePicker({
        suggestedName: name,
        types: endung ? [{ description: beschreibung || endung, accept: { [mime]: [endung] } }] : undefined,
      });
      const w = await griff.createWritable();
      await w.write(blob);
      await w.close();
      return true;
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      if (typeof console !== 'undefined') console.warn(e);
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  (document.getElementById('app') || document.body).appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
