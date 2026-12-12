// pdf-import.js – PDF-Seiten als Bilder (F16). pdf.js (vendor/pdfjs, Apache-2.0, „legacy“-Fassung für ältere Safari)
// wird erst beim ersten Import dynamisch geladen; Schriften und Bildformate (JBIG2, JPEG 2000, ICC) holt es bei Bedarf
// aus vendor/pdfjs/standard_fonts bzw. wasm – alles lokal, offline über den Service Worker.
// Jede Seite wird mit 200 dpi auf eine weiße Leinwand gezeichnet, als PNG (bei Fotoseiten als JPEG) kodiert und über
// den Bildspeicher (js/speicher/bilder.js) abgelegt; zurück kommen nur Kennung und Blattgröße in mm.
import { legeAb } from './bilder.js';
import { renderMasse, DPI } from '../kern/pdfseiten.js';

const PNG_GRENZE = 2600000;      // Zeichen der data:-URL; größere PNG-Seiten (Fotos, Scans) werden JPEG
const JPEG_GUETE = 0.9;
const WURZEL = new URL('../../vendor/pdfjs/', import.meta.url).href;

let bibliothek = null;

/// lädt pdf.js einmal (dynamischer Import); schlägt das Laden fehl, kann ein späterer Versuch es wiederholen
export function ladePdfjs() {
  if (!bibliothek) {
    bibliothek = import(WURZEL + 'pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = WURZEL + 'pdf.worker.min.mjs';
      return m;
    }).catch((e) => { bibliothek = null; throw e; });
  }
  return bibliothek;
}

function abbruchFehler() {
  const e = new Error('abgebrochen');
  e.name = 'AbortError';
  return e;
}

function kodiere(canvas) {
  const png = canvas.toDataURL('image/png');
  return png.length <= PNG_GRENZE ? png : canvas.toDataURL('image/jpeg', JPEG_GUETE);
}

/// PDF-Datei → Blätter [{ kennung, mmB, mmH }], eines je Seite
///   opt.fortschritt(nr, gesamt)   vor jeder Seite (nr ab 1)
///   opt.bestaetige(gesamt)        → Promise<boolean>, vor dem Rendern (z. B. Rückfrage bei sehr vielen Seiten)
///   opt.signal                    AbortSignal; bricht ab (Ausnahme mit name 'AbortError')
export async function importierePdf(datei, opt = {}) {
  const { fortschritt = () => {}, bestaetige = null, signal = null, dpi = DPI } = opt;
  if (signal && signal.aborted) throw abbruchFehler();
  const lib = await ladePdfjs();
  const daten = new Uint8Array(await datei.arrayBuffer());
  const aufgabe = lib.getDocument({
    data: daten,
    standardFontDataUrl: WURZEL + 'standard_fonts/',
    wasmUrl: WURZEL + 'wasm/',
    isEvalSupported: false,
    enableXfa: false,
  });
  const beiAbbruch = () => { try { aufgabe.destroy(); } catch (e) { /* schon zu */ } };
  if (signal) signal.addEventListener('abort', beiAbbruch, { once: true });
  const blaetter = [];
  try {
    const pdf = await aufgabe.promise;
    const gesamt = pdf.numPages;
    if (bestaetige && !(await bestaetige(gesamt))) throw abbruchFehler();
    for (let nr = 1; nr <= gesamt; nr++) {
      if (signal && signal.aborted) throw abbruchFehler();
      fortschritt(nr, gesamt);
      const seite = await pdf.getPage(nr);
      const basis = seite.getViewport({ scale: 1 });
      const m = renderMasse(basis.width, basis.height, dpi);
      const viewport = seite.getViewport({ scale: m.skala });
      const canvas = document.createElement('canvas');
      canvas.width = m.pxB;
      canvas.height = m.pxH;
      const aufgabeSeite = seite.render({ canvas, viewport, background: '#ffffff' });
      const stopp = () => { try { aufgabeSeite.cancel(); } catch (e) { /* fertig */ } };
      if (signal) signal.addEventListener('abort', stopp, { once: true });
      try {
        await aufgabeSeite.promise;
      } finally {
        if (signal) signal.removeEventListener('abort', stopp);
      }
      if (signal && signal.aborted) throw abbruchFehler();
      const dataUrl = kodiere(canvas);
      canvas.width = canvas.height = 0;     // Speicher sofort freigeben (Safari)
      seite.cleanup();
      const kennung = await legeAb(dataUrl);
      blaetter.push({ kennung, mmB: m.mmB, mmH: m.mmH });
    }
    return blaetter;
  } catch (e) {
    if (signal && signal.aborted) throw abbruchFehler();
    throw e;
  } finally {
    if (signal) signal.removeEventListener('abort', beiAbbruch);
    beiAbbruch();
  }
}
