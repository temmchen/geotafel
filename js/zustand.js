// zustand.js – der gemeinsame Zustand der App und die Ereignisse zwischen den Modulen.
// Ereignisse (an/melde):
//   'dokument'      neues Dokument geladen
//   'operation'     { op, umkehr, quelle }  nach jeder ausgeführten Operation ('lokal', 'rueck', 'vor', 'fern')
//   'objekte'       { seite }               Objekte einer Seite geändert
//   'seiten'        Seitenliste oder Seiteneigenschaften geändert
//   'seite'         andere Seite gewählt
//   'werkzeug'      aktives Werkzeug gewechselt
//   'stil'          Stil des aktiven Werkzeugs geändert
//   'auswahl'       Auswahl geändert
//   'einstellungen' { name, wert }
//   'kamera'        Ausschnitt geändert
import { neuesDokument, findeSeite } from './modell/dokument.js';
import { Verlauf } from './modell/verlauf.js';
import { betroffen } from './modell/operationen.js';

const hoerer = new Map();

export function an(name, fn) {
  if (!hoerer.has(name)) hoerer.set(name, new Set());
  hoerer.get(name).add(fn);
  return () => hoerer.get(name).delete(fn);
}

export function melde(name, daten) {
  const h = hoerer.get(name);
  if (!h) return;
  for (const fn of Array.from(h)) {
    try { fn(daten); } catch (e) { if (typeof console !== 'undefined') console.error(e); }
  }
}

export const STANDARD_EINSTELLUNGEN = {
  sprache: null,            // null = wie der Browser
  thema: 'system',          // system | hell | dunkel
  leiste: 'unten',          // oben | unten | links | rechts
  leisteEingeklappt: false,
  einfach: false,           // einfache Ansicht
  beamer: false,
  nurStift: false,          // nur der Stift zeichnet, der Finger verschiebt
  handballen: true,         // große Kontaktflächen ignorieren
  glaettung: 0.5,           // 0 … 1
  formerkennung: false,     // Stift: am Ende kurz halten → Strecke, Kreis, Ellipse, Rechteck, Dreieck, Pfeil
  rasterFang: true,
  rasterImmer: true,        // auf Raster- und Punktpapier immer am nächsten Rasterpunkt einrasten (auch vergrößert)
  winkelFang: true,
  objektFang: true,         // Einrasten beim Verschieben und Kopieren (Punkt auf Punkt, Kopf an Fuß, Raster)
  fangRadius: 14,           // Bildschirmpixel
  mmFang: true,             // an Instrumentkanten auf Millimeter einrasten
  drehRasten: true,         // Instrumente rasten beim Drehen auf 15°-Schritte ein
  instrumentGroesse: 'normal', // normal | gross
  palette: 'standard',      // standard | farbenblind
  pxProMm: null,            // Kalibrierung der Echtgröße; null = 96 dpi
  tafel: 'kreide',          // Vorgabe für neue Seiten: grüne Tafel mit Punktraster (bis 1.5.1: weiß, kariert)
  papier: 'punkte',
  tafelVorgabe: 3,          // Stand der Vorgabe; ältere gemerkte Einstellungen stellt ladeEinstellungen einmal um
  startLeer: true,          // beim Start immer eine leere Tafel (die letzte bleibt in „Meine Tafeln“); Vorgabe seit 1.6.2
  radierer: 'teil',         // teil | objekt
  radierGroesse: 6,         // mm
  wischRadierer: false,     // Handfläche radiert
};

export const zustand = {
  dok: neuesDokument(),
  verlauf: null,
  seitenIndex: 0,
  werkzeug: 'stift',
  stile: {},                // je Werkzeug gemerkter Stil
  auswahl: new Set(),
  einstellungen: { ...STANDARD_EINSTELLUNGEN },
  tafelId: null,            // Kennung der gespeicherten Tafel
};
zustand.verlauf = new Verlauf(zustand.dok);
zustand.seitenId = zustand.dok.seiten[0].id;

const SCHLUESSEL = 'geotafel.einstellungen';
// Ist der Speicher der Seite gesperrt (PC mit „alle Cookies blockieren“, Schul- und Firmenrechner), wirft schon der
// Zugriff auf localStorage – dann läuft die Tafel ohne gemerkte Einstellungen.
let speicher = null;
try { speicher = (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { speicher = null; }

// true, wenn dieser Start die Vorgabe der Tafel einmalig umgestellt hat (siehe ladeEinstellungen)
let umgestellt = false;
export const tafelUmgestellt = () => umgestellt;

export function ladeEinstellungen() {
  if (!speicher) return;
  try {
    const roh = JSON.parse(speicher.getItem(SCHLUESSEL) || '{}');
    for (const k of Object.keys(STANDARD_EINSTELLUNGEN)) if (k in roh) zustand.einstellungen[k] = roh[k];
    if (roh.stile) zustand.stile = roh.stile;
    // einmalig: wer die Geotafel schon benutzt hat, startet neue Tafeln jetzt auch auf der grünen Punkttafel (Stand 2,
    // seit 1.6.0) und beginnt jeden Start mit einer frischen Tafel (Stand 3, seit 1.6.2)
    if (Object.keys(roh).length && roh.tafelVorgabe !== 3) {
      const neu = { ...roh, startLeer: true, tafelVorgabe: 3 };
      if (roh.tafelVorgabe !== 2) {
        neu.tafel = 'kreide';
        neu.papier = 'punkte';
        umgestellt = true;
      }
      zustand.einstellungen.tafel = neu.tafel || zustand.einstellungen.tafel;
      zustand.einstellungen.papier = neu.papier || zustand.einstellungen.papier;
      zustand.einstellungen.startLeer = true;
      zustand.einstellungen.tafelVorgabe = 3;
      // sofort merken: die Umstellung gilt genau einmal, danach zählt wieder, was man selbst wählt
      try { speicher.setItem(SCHLUESSEL, JSON.stringify(neu)); } catch (e) { /* voll oder gesperrt */ }
    }
  } catch (e) { /* unlesbar → Standard */ }
}

// Werte aus der Adresse (?beamer=1 …) gelten nur für diesen Aufruf: gespeichert bleibt der Wert von vorher
const fluechtig = {};

export function setzeFluechtig(name, wert) {
  if (!(name in fluechtig)) fluechtig[name] = zustand.einstellungen[name];
  zustand.einstellungen[name] = wert;
}

function sichereEinstellungen() {
  if (!speicher) return;
  try { speicher.setItem(SCHLUESSEL, JSON.stringify({ ...zustand.einstellungen, ...fluechtig, stile: zustand.stile })); } catch (e) { /* voll */ }
}

export function setzeEinstellung(name, wert) {
  if (zustand.einstellungen[name] === wert) return;
  zustand.einstellungen[name] = wert;
  delete fluechtig[name];
  sichereEinstellungen();
  melde('einstellungen', { name, wert });
}

export function aktuelleSeite() {
  return zustand.dok.seiten[zustand.seitenIndex];
}

export function setzeDokument(dok, tafelId = null) {
  zustand.dok = dok;
  zustand.verlauf = new Verlauf(dok);
  zustand.seitenIndex = 0;
  zustand.seitenId = dok.seiten[0].id;
  zustand.tafelId = tafelId;
  zustand.auswahl.clear();
  melde('dokument');
  melde('seiten');
  melde('seite');
  melde('auswahl');
}

function nachOperation(op, umkehr, quelle) {
  const b = betroffen(op);
  // die geöffnete Seite über ihre Kennung festhalten (Seiten können verschoben oder entfernt worden sein)
  const wo = zustand.dok.seiten.findIndex((x) => x.id === zustand.seitenId);
  if (wo >= 0) zustand.seitenIndex = wo;
  else if (zustand.seitenIndex >= zustand.dok.seiten.length) zustand.seitenIndex = zustand.dok.seiten.length - 1;
  zustand.seitenId = zustand.dok.seiten[zustand.seitenIndex].id;
  const seite = aktuelleSeite();
  // Auswahl bereinigen (entfernte Objekte)
  if (zustand.auswahl.size) {
    const da = new Set(seite.objekte.map((o) => o.id));
    let geaendert = false;
    for (const id of Array.from(zustand.auswahl)) if (!da.has(id)) { zustand.auswahl.delete(id); geaendert = true; }
    if (geaendert) melde('auswahl');
  }
  melde('operation', { op, umkehr, quelle });
  for (const s of b.seiten) melde('objekte', { seite: s });
  if (b.struktur || b.dok) melde('seiten');
  if (b.struktur) melde('seite');
}

/// führt eine Operation aus (mit Verlauf) – der einzige Weg, das Dokument zu ändern
/// kette: gleiche Kennung bei aufeinanderfolgenden Aufrufen = ein gemeinsamer Rückgängig-Schritt
let vorstufe = null;
/// meldet eine Vorstufe an: fn(op) → op; sie darf eine Operation vor dem Ausführen ergänzen (z. B. Maße lösen,
/// deren Bezugsobjekt gelöscht wird)
export function setzeVorstufe(fn) { vorstufe = fn; }

export function fuehreAus(op, kette = null) {
  if (vorstufe) op = vorstufe(op);
  const umkehr = zustand.verlauf.ausfuehren(op, kette);
  nachOperation(op, umkehr, 'lokal');
  return umkehr;
}

/// Änderung eines anderen Geräts: ausführen, ohne den eigenen Verlauf zu berühren
export function fuehreFernAus(op) {
  const umkehr = zustand.verlauf.ausfuehrenOhneVerlauf(op);
  nachOperation(op, umkehr, 'fern');
}

export function rueckgaengig() {
  const op = zustand.verlauf.rueckgaengig(aktuelleSeite().id);
  if (op) nachOperation(op, null, 'rueck');
  return !!op;
}

export function wiederholen() {
  const op = zustand.verlauf.wiederholen(aktuelleSeite().id);
  if (op) nachOperation(op, null, 'vor');
  return !!op;
}

export function kannRueck() { return zustand.verlauf.kannRueck(aktuelleSeite().id); }
export function kannVor() { return zustand.verlauf.kannVor(aktuelleSeite().id); }

export function geheZuSeite(index) {
  const i = Math.max(0, Math.min(zustand.dok.seiten.length - 1, index));
  if (i === zustand.seitenIndex) return;
  zustand.seitenIndex = i;
  zustand.seitenId = zustand.dok.seiten[i].id;
  zustand.auswahl.clear();
  melde('seite');
  melde('auswahl');
}

export function geheZuSeiteId(id) {
  const i = zustand.dok.seiten.findIndex((s) => s.id === id);
  if (i >= 0) geheZuSeite(i);
}

export function setzeWerkzeug(id) {
  if (zustand.werkzeug === id) return;
  const alt = zustand.werkzeug;
  zustand.werkzeug = id;
  melde('werkzeug', { alt, neu: id });
}

/// Stil des Werkzeugs (Farbe, Stärke, Strichart …); fehlt einer, gilt der Standard des Werkzeugs
export function stilVon(werkzeugId, standard = {}) {
  return { ...standard, ...(zustand.stile[werkzeugId] || {}) };
}

export function setzeStil(werkzeugId, felder) {
  zustand.stile[werkzeugId] = { ...(zustand.stile[werkzeugId] || {}), ...felder };
  sichereEinstellungen();
  melde('stil', { werkzeug: werkzeugId });
}

export function setzeAuswahl(ids) {
  zustand.auswahl = new Set(ids);
  melde('auswahl');
}

export { findeSeite };
