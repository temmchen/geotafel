// pdfimport.js – Einstieg des Pakets PDF-Import (F16): PDF-Arbeitsblätter importieren.
// Aktion „PDF importieren“ (Gruppe „einfuegen“, Dateiauswahl) und Ziehen einer PDF auf die Tafel: jede PDF-Seite
// wird eine neue Tafelseite hinter der aktuellen, das Blatt liegt als gesperrtes Hintergrundbild (A4 = 210 × 297 mm,
// 200 dpi) darauf – darauf schreiben, zeichnen, messen. Alle Seiten einer PDF sind EIN Rückgängig-Schritt.
// pdf.js wird erst bei Bedarf geladen (js/speicher/pdf-import.js). In der Stick-Fassung (eine HTML-Datei ohne Server,
// file://) gibt es weder Worker noch Modulimport: dort erscheint nur der freundliche Hinweis.
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol, symbol } from '../oberflaeche/symbole.js';
import { fenster } from '../oberflaeche/fenster.js';
import { meldung, frage } from '../oberflaeche/meldung.js';
import { istStick } from '../kern/umgebung.js';
import { istPdf, importOperation, fehlerArt } from '../kern/pdfseiten.js';
import { lade } from '../speicher/bilder.js';

// Pfad als Zeichenkette (nicht als Literal): die Stick-Fassung bündelt nur Module mit festem Importpfad, und
// pdf-import.js lädt mit import.meta.url Dateien neben dem Quelltext – das gibt es in einem gebündelten Skript nicht.
const IMPORT_MODUL = '../speicher/pdf-import.js';
const FRAGE_AB_SEITEN = 40;     // ab so vielen Seiten erst fragen (Speicher, Dauer)

let k = null;
let feldEl = null;
let fen = null;
let teile = null;
let laeuft = false;
let steuerung = null;           // AbortController des laufenden Imports

registriereSymbol('pdfImport',
  '<path d="M6.5 3.5h7l4.5 4.5v12.5h-11.5z"/><path d="M13.5 3.5v4.5H18"/>' +
  '<path d="M12 11.5v5.5M9.5 14.5L12 17l2.5-2.5"/>');

registriereSymbol('pdfAbbrechen', '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>');

registriereAktion({
  id: 'pdfImport',
  gruppe: 'einfuegen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  /// opt.dateien: schon gewählte PDF-Dateien (aus „Bild / PDF einfügen“ oder der Zwischenablage)
  ausfuehren: (kk, opt) => { k = k || kk; if (opt && opt.dateien) importiereDateien(k, opt.dateien); else waehleDatei(); },
});

// MARK: Dateiauswahl und Ziehen

function waehleDatei() {
  if (istStick()) { meldung(k.t('pdfimport.stick'), { dauer: 7000 }); return; }
  if (!feldEl || !feldEl.isConnected) {
    feldEl = document.createElement('input');
    feldEl.type = 'file';
    feldEl.accept = 'application/pdf,.pdf';
    feldEl.multiple = true;
    feldEl.className = 'pdfimport-feld';
    feldEl.hidden = true;
    feldEl.tabIndex = -1;
    feldEl.setAttribute('aria-hidden', 'true');
    feldEl.addEventListener('change', () => {
      const liste = Array.from(feldEl.files || []);
      feldEl.value = '';
      if (liste.length) importiereDateien(k, liste);
    });
    k.app.appendChild(feldEl);
  }
  feldEl.click();
}

function pdfsAus(dt) {
  if (!dt) return [];
  const aus = [];
  for (const f of Array.from(dt.files || [])) if (istPdf(f)) aus.push(f);
  if (!aus.length) {
    for (const it of Array.from(dt.items || [])) {
      if (it.kind === 'file' && it.type === 'application/pdf') { const f = it.getAsFile(); if (f) aus.push(f); }
    }
  }
  return aus;
}

function richteZiehenEin() {
  const ziel = k.flaeche;
  ziel.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  ziel.addEventListener('drop', (e) => {
    const pdfs = pdfsAus(e.dataTransfer);
    if (!pdfs.length) return;
    e.preventDefault();
    importiereDateien(k, pdfs);
  });
}

// MARK: Fortschrittsfenster

function baueFenster() {
  if (fen) return;
  const inhalt = document.createElement('div');
  inhalt.className = 'pdfimport-inhalt';
  const text = document.createElement('p');
  text.className = 'pdfimport-text';
  text.setAttribute('role', 'status');
  text.setAttribute('aria-live', 'polite');
  const balken = document.createElement('progress');
  balken.className = 'pdfimport-balken';
  balken.max = 1;
  balken.value = 0;
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'knopf pdfimport-abbrechen';
  knopf.addEventListener('click', () => { if (steuerung) steuerung.abort(); });
  inhalt.append(text, balken, knopf);
  fen = fenster({ id: 'pdfimport', titel: 'pdfimport.titel', inhalt, breite: 340, hoehe: 200, klasse: 'pdfimport-fenster' });
  teile = { text, balken, knopf };
  beschrifte();
  // Fenster zu (Kreuz oder Esc) = abbrechen
  new MutationObserver(() => { if (!fen.offen && steuerung) steuerung.abort(); })
    .observe(fen.el, { attributes: true, attributeFilter: ['hidden'] });
}

function beschrifte() {
  if (!teile) return;
  teile.knopf.innerHTML = symbol('pdfAbbrechen');
  const beschriftung = document.createElement('span');
  beschriftung.textContent = k.t('pdfimport.abbrechen');
  teile.knopf.append(beschriftung);
  teile.knopf.setAttribute('aria-label', k.t('pdfimport.abbrechen'));
}

function zeigeFortschritt(datei, nr, gesamt) {
  teile.text.textContent = k.t('pdfimport.seite', nr, gesamt, datei.name || '');
  teile.balken.max = gesamt;
  teile.balken.value = nr - 1;
}

// MARK: Import

/// importiert die PDF-Dateien nacheinander; jede wird ein Rückgängig-Schritt. Liefert die Zahl der neuen Seiten.
export async function importiereDateien(kk, dateien) {
  k = k || kk;
  if (istStick()) { meldung(k.t('pdfimport.stick'), { dauer: 7000 }); return 0; }
  const pdfs = Array.from(dateien || []).filter(istPdf);
  if (!pdfs.length) return 0;
  if (laeuft) { meldung(k.t('pdfimport.laeuft'), { dauer: 4000 }); return 0; }
  laeuft = true;
  let neu = 0;
  try {
    for (const datei of pdfs) {
      const n = await importiereEine(datei);
      if (n < 0) break;       // abgebrochen: die übrigen Dateien auch nicht
      neu += n;
    }
  } finally {
    laeuft = false;
  }
  return neu;
}

/// liefert die Zahl der neuen Seiten, bei Abbruch −1, bei Fehler 0
async function importiereEine(datei) {
  baueFenster();
  steuerung = new AbortController();
  const signal = steuerung.signal;
  zeigeFortschritt(datei, 1, 1);
  fen.oeffnen();
  try {
    const { importierePdf } = await import(IMPORT_MODUL);
    const blaetter = await importierePdf(datei, {
      signal,
      fortschritt: (nr, gesamt) => zeigeFortschritt(datei, nr, gesamt),
      bestaetige: async (gesamt) => {
        if (gesamt < FRAGE_AB_SEITEN) return true;
        return frage({ titel: k.t('pdfimport.titel'), text: k.t('pdfimport.viele', gesamt), ja: k.t('pdfimport.ja'), nein: k.t('pdfimport.nein') });
      },
    });
    if (signal.aborted) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });
    if (!blaetter.length) throw new Error('keine Seiten');
    await lade(blaetter[0].kennung);
    fuegeEin(blaetter, datei.name);
    meldung(k.t('pdfimport.fertig', blaetter.length), { dauer: 4000 });
    return blaetter.length;
  } catch (e) {
    const art = fehlerArt(e);
    if (art === 'abbruch') { meldung(k.t('pdfimport.abgebrochen'), { dauer: 3500 }); return -1; }
    if (typeof console !== 'undefined' && art === 'sonst') console.warn(e);
    meldung(k.t('pdfimport.fehler.' + art, datei.name || ''), { dauer: 8000, art: 'fehler' });
    return 0;
  } finally {
    steuerung = null;
    if (fen && fen.offen) fen.schliessen();
  }
}

/// alle Blätter als neue Seiten hinter der aktuellen – EIN Rückgängig-Schritt; Ansicht je Seite auf das Blatt
function fuegeEin(blaetter, dateiname) {
  const dok = k.zustand.dok;
  const aktuell = k.seite();
  // eine leere Seite (z. B. die Startseite einer neuen Tafel) ersetzt der Import, statt sie stehen zu lassen
  const leer = !aktuell.objekte.length && !aktuell.name;
  let nach = dok.seiten.findIndex((s) => s.id === aktuell.id) + 1;
  const { seiten, op } = importOperation(blaetter, nach, dateiname);
  if (leer) {
    op.ops.push({ art: 'seite_entfernen', id: aktuell.id });   // im selben Rückgängig-Schritt
    nach -= 1;
  }
  k.fuehreAus(op);
  for (let i = seiten.length - 1; i >= 0; i--) {
    k.geheZuSeite(nach + i);
    k.ansicht.einpassen();
  }
  k.setzeAuswahl([]);
}

export function einrichten(kontext) {
  k = kontext;
  richteZiehenEin();
  k.an('sprache', beschrifte);
}
