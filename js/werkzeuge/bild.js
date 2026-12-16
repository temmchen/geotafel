// bild.js – Bilder einfügen und bearbeiten.
// Einfügen: Aktion 'bildEinfuegen' (Dateiauswahl; Knopf in der Leiste, Menü, Kontextmenü „Bild hier einfügen …“), Zwischenablage (Strg/⌘ + V bzw. Einfügen-Ereignis, wenn ein Bild
// darin ist) und Ziehen einer Bilddatei auf die Tafel. Große Bilder werden auf höchstens 2 560 px Kantenlänge
// verkleinert (JPEG 0,9, bei Transparenz PNG); die Daten legt js/speicher/bilder.js ab, im Dokument steht nur die
// Kennung.
// Bearbeiten: Ist genau ein Bild gewählt, erscheint daneben eine kleine Bildleiste: Zuschneiden (Modus mit Griffen
// an Ecken und Kanten; Ziehen im Bild verschiebt den Ausschnitt; Enter/Fertig übernimmt, Esc bricht ab),
// 90° nach links / rechts drehen und „in den Hintergrund sperren“ (nach hinten und gesperrt). Freies Drehen und
// Skalieren macht die Auswahl über `transformiert` (modell/typen-bild.js). Doppeltipp auf ein Bild = Zuschneiden.
import { registriereAktion, aktion } from './register.js';
import { istPdf } from '../kern/pdfseiten.js';
import { registriereSymbol, symbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { neueId, STANDARD_STIL, treffer } from '../modell/objekte.js';
import {
  zuschnittVon, zugeschnitten, gedreht90, bildEcken, zuBildLokal, ausBildLokal, MIN_ZUSCHNITT,
} from '../modell/typen-bild.js';
import { bildKennungen } from '../modell/format.js';
import { legeAb, lade, ladeAlle, beiGeladen, uebernimm, bildFuer } from '../speicher/bilder.js';
import { sperrOps, ordneOps } from '../kern/auswahl.js';
import '../ansicht/zeichner-bild.js';

export const MAX_PX = 2560;
const JPEG_GUETE = 0.9;
const ANTEIL = 0.6;          // neues Bild höchstens so viel der sichtbaren Fläche
const GRIFF_PX = 9;          // halbe Griffgröße (CSS-Pixel)
const GRIFF_TREFFER = 16;    // Trefferradius Maus/Stift; Finger: doppelt

let k = null;
let feldEl = null;
let leisteEl = null;
let zuschnitt = null;        // { id, o (Stand beim Start), z: [x0, y0, x1, y1] }
let wahlOrt = null;          // Ort für das nächste Bild aus der Dateiauswahl ([x, y] in mm) oder null
let wartetAufEinfuegen = 0;  // Zeitgeber: Strg/⌘ + V ohne Einfügen-Ereignis (Safari) → interne Ablage

registriereSymbol('bildEinfuegen',
  '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 16l4.5-4.5 3.5 3.5 3-3 6 6"/>' +
  '<circle cx="15.5" cy="9.5" r="1.6"/>');
registriereSymbol('bildZuschneiden', '<path d="M6.5 2.5v15h15"/><path d="M2.5 6.5h15v15"/>');
registriereSymbol('bildLinks', '<path d="M4.5 9.5a8 8 0 1 1 1.6 7.6"/><path d="M4 4.5v5h5"/>');
registriereSymbol('bildRechts', '<path d="M19.5 9.5a8 8 0 1 0-1.6 7.6"/><path d="M20 4.5v5h-5"/>');
registriereSymbol('bildHintergrund',
  '<rect x="8.5" y="3.5" width="12" height="10" rx="1.5" stroke-dasharray="2.2 2.2"/>' +
  '<rect x="3.5" y="10.5" width="9" height="8" rx="1.5"/><path d="M6.5 10.5V9a2 2 0 0 1 4 0v1.5"/>');
registriereSymbol('bildFertig', '<path d="M5 12.5l4.5 4.5L19 7.5"/>');
registriereSymbol('bildGanz', '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M8 12h8M12 8v8"/>');

registriereSymbol('bildAblage',
  '<rect x="5.5" y="4.5" width="13" height="16" rx="2"/><path d="M9 4.5V3.5h6v1M9 4.5h6v2H9z"/>' +
  '<path d="M7.5 17l3-3 2 2 1.5-1.5 2.5 2.5"/>');

registriereAktion({
  id: 'bildAblage',
  leiste: false,    // nur im Menü und im Kontextmenü
  gruppe: 'einfuegen',
  einfach: false,
  ausfuehren: (kk, opt) => { k = k || kk; fuegeAusAblageEin(k, opt && opt.ort); },
});

registriereAktion({
  id: 'bildEinfuegen',
  gruppe: 'einfuegen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  fest: true,       // immer als eigener Knopf in der Leiste, nie im Aufklapper der Gruppe
  /// opt.ort = [x, y] in mm: Mitte des Bildes (Kontextmenü „Bild hier einfügen“); sonst Mitte der Ansicht
  ausfuehren: (kk, opt) => { k = k || kk; waehleDatei(opt && opt.ort); },
});

// MARK: Bilddaten vorbereiten

function liesAlsDataUrl(blob) {
  return new Promise((fertig, fehler) => {
    const r = new FileReader();
    r.onload = () => fertig(String(r.result));
    r.onerror = () => fehler(r.error || new Error('lesen'));
    r.readAsDataURL(blob);
  });
}

function dekodiere(daten) {
  return new Promise((fertig, fehler) => {
    const img = new Image();
    img.onload = () => fertig(img);
    img.onerror = () => fehler(new Error('kein Bild'));
    img.src = daten;
  });
}

/// EXIF-Ausrichtung eines JPEG (1 = normal); andere Werte zeigt der Browser gedreht, das PDF aber nicht
export function jpegAusrichtung(bytes) {
  const b = bytes;
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let p = 2;
  while (p + 4 < b.length) {
    if (b[p] !== 0xff) return 1;
    const marke = b[p + 1], len = (b[p + 2] << 8) | b[p + 3];
    if (marke === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) {
      const t = p + 10;
      const le = b[t] === 0x49;
      const u16 = (i) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
      const u32 = (i) => (le ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
      const ifd = t + u32(t + 4);
      const n = u16(ifd);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (u16(e) === 0x0112) return u16(e + 8) || 1;
      }
      return 1;
    }
    if (marke === 0xda) return 1;
    p += 2 + len;
  }
  return 1;
}

function hatTransparenz(ctx, b, h) {
  const px = ctx.getImageData(0, 0, b, h).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true;
  return false;
}

/// Datei → { daten (data:-URL), breite, hoehe (Pixel), verkleinert }
export async function bereiteVor(datei) {
  const roh = await liesAlsDataUrl(datei);
  const img = await dekodiere(roh);
  let b = img.naturalWidth || img.width || 800, h = img.naturalHeight || img.height || 600;
  const typ = (roh.match(/^data:([^;,]+)/) || [])[1] || '';
  let drehen = false;
  if (typ === 'image/jpeg') {
    const kopf = await datei.slice(0, 131072).arrayBuffer();
    drehen = jpegAusrichtung(new Uint8Array(kopf)) !== 1;
  }
  const gross = Math.max(b, h) > MAX_PX;
  if (!gross && !drehen && (typ === 'image/jpeg' || typ === 'image/png')) return { daten: roh, breite: b, hoehe: h, verkleinert: false };
  // neu kodieren: verkleinern, Ausrichtung festschreiben oder fremdes Format (GIF, WebP, SVG, BMP …) umwandeln
  const f = gross ? MAX_PX / Math.max(b, h) : 1;
  const nb = Math.max(1, Math.round(b * f)), nh = Math.max(1, Math.round(h * f));
  const c = document.createElement('canvas');
  c.width = nb;
  c.height = nh;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, nb, nh);
  const durchsichtig = typ !== 'image/jpeg' && hatTransparenz(ctx, nb, nh);
  const daten = durchsichtig ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', JPEG_GUETE);
  return { daten, breite: nb, hoehe: nh, verkleinert: gross };
}

// MARK: Einfügen

/// legt ein vorbereitetes Bild auf die aktuelle Seite; ort = [x, y] (mm) für die Mitte, sonst Mitte der Ansicht
export async function fuegeBildEin(kk, bild, ort = null) {
  k = k || kk;
  const quelle = await legeAb(bild.daten);
  await lade(quelle);
  const c = k.kamera;
  const sicht = c.sicht(k.zeichner.breite, k.zeichner.hoehe);
  const pxProMm = c.pxProMm || 96 / 25.4;
  let b = bild.breite / pxProMm, h = bild.hoehe / pxProMm;
  const maxB = (sicht[2] - sicht[0]) * ANTEIL, maxH = (sicht[3] - sicht[1]) * ANTEIL;
  const f = Math.min(1, maxB / b, maxH / h);
  b *= f;
  h *= f;
  const [mx, my] = ort || [(sicht[0] + sicht[2]) / 2, (sicht[1] + sicht[3]) / 2];
  const o = {
    id: neueId(), typ: 'bild', x: mx - b / 2, y: my - h / 2, b, h, quelle,
    stil: { ...STANDARD_STIL, staerke: 0.01 },
  };
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
  if (k.zustand.werkzeug !== 'auswahl') k.setzeWerkzeug('auswahl');
  k.setzeAuswahl([o.id]);
  return o;
}

/// mehrere Dateien einfügen (leicht versetzt); Nicht-Bilder werden übergangen
export async function fuegeDateienEin(kk, dateien, ort = null) {
  k = k || kk;
  const bilder = Array.from(dateien || []).filter((d) => d && /^image\//.test(d.type));
  let n = 0;
  for (const d of bilder) {
    try {
      const v = await bereiteVor(d);
      const p = ort ? [ort[0] + n * 6, ort[1] + n * 6] : null;
      await fuegeBildEin(k, v, p);
      if (v.verkleinert) meldung(k.t('bild.verkleinert', v.breite, v.hoehe), { dauer: 4000 });
      n++;
    } catch (e) {
      if (typeof console !== 'undefined') console.warn(e);
      meldung(k.t('bild.fehler.lesen', d.name || ''), { dauer: 6000, art: 'fehler' });
    }
  }
  return n;
}

function feld() {
  if (feldEl && feldEl.isConnected) return feldEl;
  feldEl = document.createElement('input');
  feldEl.type = 'file';
  feldEl.accept = 'image/*,application/pdf,.pdf';
  feldEl.multiple = true;
  feldEl.className = 'bild-feld';
  feldEl.hidden = true;
  feldEl.tabIndex = -1;
  feldEl.setAttribute('aria-hidden', 'true');
  feldEl.addEventListener('change', () => {
    const liste = Array.from(feldEl.files || []);
    feldEl.value = '';
    const ort = wahlOrt;
    wahlOrt = null;
    if (!liste.length) return;
    // PDF: jede Seite wird eine Tafelseite (Paket PDF-Import); Bilder kommen auf die aktuelle Seite
    const pdfs = liste.filter(istPdf);
    if (pdfs.length) importierePdfs(pdfs);
    fuegeDateienEin(k, liste, ort);
  });
  k.app.appendChild(feldEl);
  return feldEl;
}

function importierePdfs(pdfs) {
  const a = aktion('pdfImport');
  if (a) a.ausfuehren(k, { dateien: pdfs });
}

/// fügt ein Bild (Bildschirmfoto) oder eine PDF aus der System-Zwischenablage ein – für Menü und Kontextmenü, wo
/// kein Tastendruck ⌘/Strg + V möglich ist (iPad, iPhone). Der Browser fragt dabei gegebenenfalls nach („Einfügen“).
export async function fuegeAusAblageEin(kk, ort = null) {
  k = k || kk;
  const taste = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent || '') ? '⌘' : 'Strg';
  if (!navigator.clipboard || !navigator.clipboard.read) { meldung(k.t('bild.ablage.taste', taste), { dauer: 6000 }); return 0; }
  let eintraege;
  try { eintraege = await navigator.clipboard.read(); } catch (e) {
    meldung(k.t('bild.ablage.taste', taste), { dauer: 6000 });
    return 0;
  }
  const bilder = [], pdfs = [];
  for (const it of eintraege) {
    const typ = it.types.find((x) => /^image\//.test(x)) || it.types.find((x) => x === 'application/pdf');
    if (!typ) continue;
    try {
      const blob = await it.getType(typ);
      if (typ === 'application/pdf') pdfs.push(new File([blob], 'Zwischenablage.pdf', { type: typ }));
      else bilder.push(blob);
    } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
  }
  if (pdfs.length) importierePdfs(pdfs);
  if (!bilder.length && !pdfs.length) { meldung(k.t('bild.ablage.leer'), { dauer: 5000 }); return 0; }
  return (await fuegeDateienEin(k, bilder, ort)) + pdfs.length;
}

export function waehleDatei(ort = null) {
  wahlOrt = Array.isArray(ort) ? ort : null;
  feld().click();
}

// MARK: Zwischenablage und Ziehen

const istEingabefeld = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function bilderAus(dt) {
  if (!dt) return [];
  const aus = [];
  for (const it of Array.from(dt.items || [])) {
    if (it.kind === 'file' && /^image\//.test(it.type)) { const f = it.getAsFile(); if (f) aus.push(f); }
  }
  if (!aus.length) for (const f of Array.from(dt.files || [])) if (/^image\//.test(f.type)) aus.push(f);
  return aus;
}

async function interneAblage() {
  try {
    const m = await import('./auswahl.js');
    if (m.fuegeEin) m.fuegeEin(k);
  } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
}

function beimEinfuegen(e) {
  if (istEingabefeld(e.target)) return;
  const bilder = bilderAus(e.clipboardData);
  const warteteSchon = !!wartetAufEinfuegen;
  clearTimeout(wartetAufEinfuegen);
  wartetAufEinfuegen = 0;
  if (e.defaultPrevented) return;     // schon übernommen (z. B. Messwerte in ein gewähltes Diagramm)
  const pdfs = e.clipboardData ? Array.from(e.clipboardData.files || []).filter(istPdf) : [];
  if (bilder.length || pdfs.length) {
    e.preventDefault();
    if (pdfs.length) importierePdfs(pdfs);
    fuegeDateienEin(k, bilder);
    return;
  }
  // kein Bild: die Tafel fügt ihre eigene Ablage ein (wie bisher über die Tastatur)
  if (warteteSchon) { e.preventDefault(); interneAblage(); }
}

/// Strg/⌘ + V: das Einfügen-Ereignis des Browsers abwarten (es trägt das Bild); kommt keines, die interne Ablage
function beiTaste(ev) {
  if (zuschnitt) {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); beendeZuschnitt(false); return; }
    if (ev.key === 'Enter') { ev.preventDefault(); ev.stopImmediatePropagation(); beendeZuschnitt(true); return; }
  }
  const strg = ev.ctrlKey || ev.metaKey;
  if (!strg || ev.altKey || ev.shiftKey || (ev.key || '').toLowerCase() !== 'v') return;
  if (ev.defaultPrevented || ev.isComposing || istEingabefeld(ev.target)) return;
  if (k.eingabe && k.eingabe.modus !== null) return;
  ev.stopImmediatePropagation();      // nicht verhindern: sonst feuert der Browser kein „paste“
  clearTimeout(wartetAufEinfuegen);
  wartetAufEinfuegen = setTimeout(() => { wartetAufEinfuegen = 0; interneAblage(); }, 120);
}

function richteZiehenEin() {
  const ziel = k.flaeche;
  const hatDateien = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  ziel.addEventListener('dragover', (e) => {
    if (!hatDateien(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  ziel.addEventListener('drop', (e) => {
    const bilder = bilderAus(e.dataTransfer);
    if (!bilder.length) return;
    e.preventDefault();
    const r = ziel.getBoundingClientRect();
    fuegeDateienEin(k, bilder, k.kamera.zuWelt(e.clientX - r.left, e.clientY - r.top));
  });
}

// MARK: Bearbeiten

function gewaehltesBild() {
  const a = k.zustand.auswahl;
  if (a.size !== 1) return null;
  const o = k.seite().objekte.find((x) => a.has(x.id));
  return o && o.typ === 'bild' && !o.gesperrt ? o : null;
}

function aendere(o, felder) {
  k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder });
}

export function dreheBild(kk, o, schritte) {
  k = k || kk;
  aendere(o, gedreht90(o, schritte));
}

/// nach hinten legen und sperren (ein Rückgängig-Schritt)
export function inDenHintergrund(kk, o) {
  k = k || kk;
  const seite = k.seite();
  const ops = [ordneOps(seite, [o.id], false), sperrOps(seite.id, [o], true)].filter(Boolean)
    .flatMap((op) => (op.art === 'gruppe' ? op.ops : [op]));
  if (!ops.length) return;
  k.setzeAuswahl([]);
  k.fuehreAus(ops.length === 1 ? ops[0] : { art: 'gruppe', ops });
  meldung(k.t('bild.gesperrt'), { dauer: 4000 });
}

export function beginneZuschnitt(kk, o) {
  k = k || kk;
  if (!o || o.typ !== 'bild') return;
  zuschnitt = { id: o.id, o: JSON.parse(JSON.stringify(o)), z: zuschnittVon(o) };
  aktualisiereLeiste();
  k.plane('aktiv');
}

export function beendeZuschnitt(uebernehmen) {
  if (!zuschnitt) return;
  const { id, o, z } = zuschnitt;
  zuschnitt = null;
  const alt = zuschnittVon(o);
  if (uebernehmen && z.some((v, i) => Math.abs(v - alt[i]) > 1e-6) && k.seite().objekte.some((x) => x.id === id)) {
    aendere(o, zugeschnitten(o, z));
  }
  aktualisiereLeiste();
  k.plane('aktiv');
}

/// ganzes Bild in lokalen Koordinaten des Bildes zu Beginn des Zuschnitts: { gx, gy, W, H }
function ganzLokal(z) {
  const o = z.o, a = zuschnittVon(o);
  const W = o.b / (a[2] - a[0]), H = o.h / (a[3] - a[1]);
  return { gx: -o.b / 2 - a[0] * W, gy: -o.h / 2 - a[1] * H, W, H };
}

/// Weltpunkt → Bruchteil des ganzen Bildes
function zuBruch(x, y) {
  const g = ganzLokal(zuschnitt);
  const [lx, ly] = zuBildLokal(zuschnitt.o, x, y);
  return [(lx - g.gx) / g.W, (ly - g.gy) / g.H];
}

function ausBruch(fx, fy) {
  const g = ganzLokal(zuschnitt);
  return ausBildLokal(zuschnitt.o, g.gx + fx * g.W, g.gy + fy * g.H);
}

/// Griffe des Zuschnitts: [{ art: 'x0y0' …, fx, fy }]
function griffe(z) {
  const [x0, y0, x1, y1] = z;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  return [
    { kante: [0, 1], f: [x0, y0] }, { kante: [2, 1], f: [x1, y0] }, { kante: [2, 3], f: [x1, y1] }, { kante: [0, 3], f: [x0, y1] },
    { kante: [1], f: [mx, y0] }, { kante: [2], f: [x1, my] }, { kante: [3], f: [mx, y1] }, { kante: [0], f: [x0, my] },
  ];
}

function zuschnittGriff(e) {
  if (!zuschnitt) return null;
  const tol = (e.art === 'finger' ? GRIFF_TREFFER * 1.6 : GRIFF_TREFFER) / k.kamera.massstab;
  const z = zuschnitt.z;
  let best = null, abst = Infinity;
  for (const g of griffe(z)) {
    const [wx, wy] = ausBruch(g.f[0], g.f[1]);
    const d = Math.hypot(wx - e.x, wy - e.y);
    if (d <= tol && d < abst) { best = g; abst = d; }
  }
  const [fx0, fy0] = zuBruch(e.x, e.y);
  if (best) {
    const start = z.slice();
    return {
      zug(ev) {
        const [fx, fy] = zuBruch(ev.x, ev.y);
        const n = start.slice();
        for (const i of best.kante) {
          const v = (i % 2 === 0) ? fx : fy;
          n[i] = Math.max(0, Math.min(1, v));
        }
        // Mindestgröße und Reihenfolge
        if (n[2] - n[0] < MIN_ZUSCHNITT) { if (best.kante.includes(0)) n[0] = n[2] - MIN_ZUSCHNITT; else n[2] = n[0] + MIN_ZUSCHNITT; }
        if (n[3] - n[1] < MIN_ZUSCHNITT) { if (best.kante.includes(1)) n[1] = n[3] - MIN_ZUSCHNITT; else n[3] = n[1] + MIN_ZUSCHNITT; }
        zuschnitt.z = n.map((v) => Math.max(0, Math.min(1, v)));
        k.plane('aktiv');
      },
      ende() { k.plane('aktiv'); },
      abbruch() { zuschnitt.z = start; k.plane('aktiv'); },
    };
  }
  if (fx0 >= z[0] && fx0 <= z[2] && fy0 >= z[1] && fy0 <= z[3]) {
    // Ausschnitt verschieben
    const start = z.slice();
    return {
      zug(ev) {
        const [fx, fy] = zuBruch(ev.x, ev.y);
        let dx = fx - fx0, dy = fy - fy0;
        dx = Math.max(-start[0], Math.min(1 - start[2], dx));
        dy = Math.max(-start[1], Math.min(1 - start[3], dy));
        zuschnitt.z = [start[0] + dx, start[1] + dy, start[2] + dx, start[3] + dy];
        k.plane('aktiv');
      },
      ende() { k.plane('aktiv'); },
      abbruch() { zuschnitt.z = start; k.plane('aktiv'); },
    };
  }
  // daneben: übernehmen und den Tipp hier verbrauchen
  beendeZuschnitt(true);
  return { zug() {}, ende() {}, abbruch() {} };
}

/// Anzeige des Zuschnitts in der aktiven Ebene: ganzes Bild blass, Ausschnitt kräftig, Rahmen und Griffe
function zeichneZuschnitt(ctx, u) {
  if (!zuschnitt) return;
  const o = zuschnitt.o;
  const img = bildFuer(o.quelle);
  const g = ganzLokal(zuschnitt);
  const z = zuschnitt.z;
  const akzent = getComputedStyle(document.documentElement).getPropertyValue('--akzent').trim() || '#1f5cc6';
  u.inWelt(ctx);
  const [mx, my] = [o.x + o.b / 2, o.y + o.h / 2];
  ctx.translate(mx, my);
  if (o.drehung) ctx.rotate(-o.drehung);
  const px = 1 / k.kamera.massstab;
  if (img) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    ctx.globalAlpha = 0.35;
    ctx.drawImage(img, g.gx, g.gy, g.W, g.H);
    ctx.globalAlpha = 1;
    ctx.drawImage(img, z[0] * iw, z[1] * ih, (z[2] - z[0]) * iw, (z[3] - z[1]) * ih,
      g.gx + z[0] * g.W, g.gy + z[1] * g.H, (z[2] - z[0]) * g.W, (z[3] - z[1]) * g.H);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = px;
  ctx.strokeRect(g.gx, g.gy, g.W, g.H);
  const rx = g.gx + z[0] * g.W, ry = g.gy + z[1] * g.H, rb = (z[2] - z[0]) * g.W, rh = (z[3] - z[1]) * g.H;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4 * px;
  ctx.strokeRect(rx, ry, rb, rh);
  ctx.strokeStyle = akzent;
  ctx.lineWidth = 2 * px;
  ctx.strokeRect(rx, ry, rb, rh);
  const s = GRIFF_PX * px;
  for (const gr of griffe(z)) {
    const x = g.gx + gr.f[0] * g.W, y = g.gy + gr.f[1] * g.H;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - s, y - s, 2 * s, 2 * s);
    ctx.strokeStyle = akzent;
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(x - s, y - s, 2 * s, 2 * s);
  }
}

// MARK: Bildleiste

function leisteKnopf(sym, schluessel, fn) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'bild-knopf';
  b.dataset.schluessel = schluessel;
  b.innerHTML = symbol(sym) + '<span class="bild-text"></span>';
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  return b;
}

function baueLeiste() {
  leisteEl = document.createElement('div');
  leisteEl.className = 'bild-leiste';
  leisteEl.setAttribute('role', 'toolbar');
  leisteEl.hidden = true;
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'contextmenu', 'dblclick']) {
    leisteEl.addEventListener(art, (e) => { e.stopPropagation(); if (art === 'contextmenu') e.preventDefault(); }, { passive: art !== 'contextmenu' });
  }
  k.app.appendChild(leisteEl);
}

function fuelleLeiste() {
  leisteEl.textContent = '';
  if (zuschnitt) {
    leisteEl.append(
      leisteKnopf('bildFertig', 'bild.fertig', () => beendeZuschnitt(true)),
      leisteKnopf('bildGanz', 'bild.ganz', () => { if (zuschnitt) { zuschnitt.z = [0, 0, 1, 1]; k.plane('aktiv'); } }),
      leisteKnopf('schliessen', 'bild.abbrechen', () => beendeZuschnitt(false)),
    );
  } else {
    leisteEl.append(
      leisteKnopf('bildZuschneiden', 'bild.zuschneiden', () => beginneZuschnitt(k, gewaehltesBild())),
      leisteKnopf('bildLinks', 'bild.links', () => { const o = gewaehltesBild(); if (o) dreheBild(k, o, 1); }),
      leisteKnopf('bildRechts', 'bild.rechts', () => { const o = gewaehltesBild(); if (o) dreheBild(k, o, -1); }),
      leisteKnopf('bildHintergrund', 'bild.hintergrund', () => { const o = gewaehltesBild(); if (o) inDenHintergrund(k, o); }),
    );
  }
  for (const b of leisteEl.querySelectorAll('.bild-knopf')) {
    const text = k.t(b.dataset.schluessel);
    b.querySelector('.bild-text').textContent = text;
    b.setAttribute('aria-label', text);
    b.title = text;
  }
  leisteEl.setAttribute('aria-label', k.t('bild.leiste'));
}

let leisteArt = '';

function aktualisiereLeiste() {
  if (!leisteEl) return;
  const o = zuschnitt ? k.seite().objekte.find((x) => x.id === zuschnitt.id) || zuschnitt.o : gewaehltesBild();
  if (!o || (zuschnitt && zuschnitt.id !== o.id)) { leisteEl.hidden = true; return; }
  const art = zuschnitt ? 'zuschnitt' : 'bild';
  if (art !== leisteArt || !leisteEl.childElementCount) { leisteArt = art; fuelleLeiste(); }
  leisteEl.hidden = false;
  // über (oder unter) dem Bild, im Fenster gehalten
  const e = bildEcken(o);
  const r = k.flaeche.getBoundingClientRect(), a = k.app.getBoundingClientRect();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i += 2) {
    const [sx, sy] = k.kamera.zuSchirm(e[i], e[i + 1]);
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const b = leisteEl.offsetWidth, h = leisteEl.offsetHeight, rand = 8;
  let x = r.left - a.left + (x0 + x1) / 2 - b / 2;
  let y = r.top - a.top + y0 - h - 12;
  if (y < rand + 56) y = r.top - a.top + y1 + 12;
  x = Math.max(rand, Math.min(a.width - b - rand, x));
  y = Math.max(rand, Math.min(a.height - h - rand, y));
  leisteEl.style.left = Math.round(x) + 'px';
  leisteEl.style.top = Math.round(y) + 'px';
}

// MARK: Start

let eingerichtet = false;

/// übernimmt Bilder, die mit einer Datei gekommen sind, und lädt die Bilder des Dokuments vor
function dokumentGeladen() {
  const dok = k.zustand.dok;
  const mit = dok.bilder;
  if (mit && typeof mit === 'object') {
    delete dok.bilder;
    uebernimm(mit).then(() => ladeAlle(bildKennungen(dok)));
  } else {
    ladeAlle(bildKennungen(dok));
  }
}

export function einrichten(kontext) {
  k = kontext;
  if (eingerichtet) return;
  eingerichtet = true;
  baueLeiste();
  richteZiehenEin();
  document.addEventListener('paste', beimEinfuegen);
  window.addEventListener('keydown', beiTaste, true);
  k.eingabe.vorrang.push((e) => zuschnittGriff(e));
  k.zeichner.aktivOben.push(zeichneZuschnitt);
  beiGeladen((kennung) => {
    k.zeichner.plane('inhalt');
    for (const s of k.zustand.dok.seiten) {
      if (s.objekte.some((o) => o.typ === 'bild' && o.quelle === kennung)) k.melde('objekte', { seite: s.id });
    }
  });
  k.an('dokument', () => { if (zuschnitt) beendeZuschnitt(false); dokumentGeladen(); aktualisiereLeiste(); });
  k.an('auswahl', () => {
    if (zuschnitt && !(k.zustand.auswahl.size === 1 && k.zustand.auswahl.has(zuschnitt.id))) beendeZuschnitt(true);
    aktualisiereLeiste();
  });
  k.an('seite', () => { if (zuschnitt) beendeZuschnitt(false); aktualisiereLeiste(); });
  k.an('kamera', aktualisiereLeiste);
  k.an('objekte', aktualisiereLeiste);
  k.an('werkzeug', aktualisiereLeiste);
  k.an('sprache', () => { leisteArt = ''; aktualisiereLeiste(); });
  k.an('doppeltipp', (e) => {
    if (!e || zuschnitt) return;
    const tol = 4 / k.kamera.massstab;
    const liste = k.seite().objekte;
    for (let i = liste.length - 1; i >= 0; i--) {
      const o = liste[i];
      if (o.versteckt || o.gesperrt || !treffer(o, e.x, e.y, tol)) continue;
      if (o.typ === 'bild') { k.setzeAuswahl([o.id]); beginneZuschnitt(k, o); }
      return;
    }
  });
  window.addEventListener('resize', aktualisiereLeiste);
  dokumentGeladen();
}
