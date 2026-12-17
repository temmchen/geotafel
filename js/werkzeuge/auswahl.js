// auswahl.js – Werkzeug Auswahl: Tipp, Umschalt+Tipp (oder Schalter „Hinzufügen“), Auswahlrechteck oder Lasso,
// Griffe zum Verschieben, Drehen und Skalieren; dazu das Kontextmenü (bei jedem Werkzeug), die Zwischenablage
// (im Speicher und als Text mit eigenem Präfix in der System-Zwischenablage) und die Befehle für Tastatur, Menü
// und Kontextleiste. Sind Objekte gewählt, wirken Farbe, Stärke und Strichart der Kontextleiste auf die Auswahl.
// Rechteck oder Lasso: Ein Zug im Leeren zieht ein Rechteck auf; wer eine Schleife zurück zum Anfang zieht, wählt
// mit dem Lasso (die Vorschau zeigt jeweils, was gilt).
// Während des Ziehens wird nur in der aktiven Ebene gezeichnet; am Ende folgt genau eine Operation.
// Aus dem Kontextmenü (Rechtsklick, am Mac auch ctrl + Klick, langes Drücken): „Verschieben“, „Drehen“ und „Kopie
// verschieben“ – die Auswahl folgt danach dem Zeiger (Maus) bzw. dem nächsten Zug (Finger); Klick oder Loslassen
// legt sie ab, Esc bricht ab (freier Zug, siehe beginneFrei).
// Einfache Ansicht: nur Tipp-Auswahl, Verschieben und Löschen.
import { registriereWerkzeug, aktion } from './register.js';
import { grenzen, gesamtGrenzen, klon, neueId, typDef } from '../modell/objekte.js';
import '../modell/typen-gruppe.js';
import '../ansicht/zeichner-gruppe.js';
import { flach } from '../modell/typen-gruppe.js';
import {
  objektBei, objekteImRechteck, verschiebeOps, duplikate, einfuegeOps, loeschOps, sperrOps, ordneOps,
  versteckOps, stilOps, gruppiereOps, loeseOps, gemeinsam, ablageText, liesAblageText,
} from '../kern/auswahl.js';
import {
  EINHEIT, drehung, abgebildet, transformOps, faehigkeiten, griffe, griffBei, drehWinkel, skalierAbbildung,
  abbildePunkt,
} from '../kern/transformation.js';
import { istLasso, objekteImLasso } from '../kern/lasso.js';
import { zahl } from '../kern/zahlformat.js';
import { istEingabefeld } from '../eingabe/zeiger-ereignisse.js';
import { zeichneObjekte } from '../ansicht/zeichner.js';
import { zeigeMenue } from '../oberflaeche/menue.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { zustand } from '../zustand.js';

const TREFFER_PX = 10;     // Trefferabstand mit Maus und Stift
const TREFFER_FINGER = 16; // mit dem Finger
const ZIEH_PX = 5;         // ab dieser Bewegung ist es kein Tipp mehr
const VERSATZ_MM = 5;      // Versatz beim Duplizieren und Einfügen
const GRIFF_PX = 9;        // sichtbarer Radius eines Griffs
const GRIFF_TREFFER = 22;  // Trefferradius mit Maus und Stift (44 px Durchmesser)
const GRIFF_FINGER = 28;   // Trefferradius mit dem Finger
const RAHMEN_PX = 10;      // Abstand des Auswahlrahmens vom Inhalt
const DREH_PX = 40;        // Abstand des Drehgriffs über dem Rahmen
const STIL_PAUSE_MS = 900; // Regler der Stärke: Änderungen innerhalb dieser Pause sind ein Rückgängig-Schritt
const EINFUEGEN_WARTEN_MS = 80;
const STIL_FELDER = ['farbe', 'staerke', 'art'];
const FREI_BEZUG_PX = 24;  // Drehen aus dem Menü: erst ab diesem Abstand von der Mitte zählt der Winkel

registriereSymbol('gruppieren', '<rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke-dasharray="2.4 2.6"/>' +
  '<rect x="6.5" y="6.5" width="6" height="6" rx="1"/><circle cx="15" cy="15" r="3"/>');
registriereSymbol('loesen', '<rect x="3" y="3" width="7" height="7" rx="1"/><circle cx="17" cy="17" r="3.5"/>' +
  '<path d="M13 6.5h4.5V11M6.5 13v4.5H11"/>');
registriereSymbol('eigenschaften', '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/>' +
  '<circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>');
registriereSymbol('ausblenden', '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>' +
  '<path d="M4 20L20 4"/>');
registriereSymbol('einblenden', '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>');
registriereSymbol('hinzufuegen', '<rect x="3.5" y="3.5" width="11" height="11" rx="1" stroke-dasharray="2.4 2.6"/>' +
  '<path d="M17.5 12.5v8M13.5 16.5h8"/>');
registriereSymbol('verschieben', '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5'
  + 'M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>');
registriereSymbol('drehen', '<path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7"/><path d="M17.5 2.5v4h-4"/>');
registriereSymbol('kopie-verschieben', '<rect x="3.5" y="3.5" width="9" height="9" rx="1.5" stroke-dasharray="2.4 2.6"/>'
  + '<rect x="11.5" y="11.5" width="9" height="9" rx="1.5"/><path d="M6.5 16v2.5a1.5 1.5 0 0 0 1.5 1.5h.5"/>');
registriereSymbol('ausschneiden', '<circle cx="6.5" cy="17.5" r="2.8"/><circle cx="17.5" cy="17.5" r="2.8"/>' +
  '<path d="M8.5 15.5L18 4M15.5 15.5L6 4"/>');

let ziehen = null;         // laufender Zug (siehe beginn); mit frei: true aus dem Kontextmenü (siehe beginneFrei)
let ablage = null;         // Zwischenablage { objekte, seite, kennung, zaehler: Map Seite → Anzahl Einfügungen }
let hinzufuegen = false;   // Schalter „Hinzufügen“ (Mehrfachauswahl mit Finger oder Stift)
let stand = 0;             // zählt Änderungen an Objekten und Auswahl (für den Zwischenspeicher der Fähigkeiten)
let faehig = { stand: -1, wert: null };
let stilSync = false;      // true, während die Kontextleiste den Stil der Auswahl anzeigt
let letzterStil = {};
let stilKette = { id: null, zeit: 0, feld: '' };
let kopiertZeit = 0;       // wann zuletzt kopiert wurde (für das Ereignis 'copy')
let warteEinfuegen = 0;    // Zeitgeber: Einfügen aus dem Speicher, falls kein Ereignis 'paste' kommt

// MARK: Helfer

function tol(e, k) {
  return (e.art === 'finger' ? TREFFER_FINGER : TREFFER_PX) / k.kamera.massstab;
}

const einfach = (k) => !!k.einstellungen.einfach;
const gross = (k) => (k.einstellungen.beamer ? 1.3 : 1);

/// gewählte Objekte der aktuellen Seite in Dokumentreihenfolge
export function gewaehlte(k) {
  const a = k.zustand.auswahl;
  if (!a.size) return [];
  return k.seite().objekte.filter((o) => a.has(o.id));
}

/// gewählte Objekte, die sich bewegen und ändern lassen (sichtbar, nicht gesperrt)
function beweglich(k) {
  return gewaehlte(k).filter((o) => !o.gesperrt && !o.versteckt);
}

function waehlbare(k) {
  return k.seite().objekte.filter((o) => !o.versteckt && !o.gesperrt);
}

function ausgeblendete(k) {
  return k.seite().objekte.filter((o) => o.versteckt);
}

/// Fähigkeiten der beweglichen Auswahl (zwischengespeichert bis zur nächsten Änderung)
function kann(k) {
  if (faehig.stand !== stand) faehig = { stand, wert: faehigkeiten(beweglich(k)) };
  return faehig.wert;
}

/// Rahmen und Griffe der Auswahl in Welt-mm: { g (Inhalt), pad [mm, mm], griffe } oder null
function rahmenLage(k, liste = beweglich(k)) {
  if (!liste.length) return null;
  const g = gesamtGrenzen(liste);
  if (!g) return null;
  const m = k.kamera.massstab, f = gross(k);
  // kleine Auswahl: Griffe weiter außen, damit das Objekt selbst greifbar bleibt
  const px = Math.max(RAHMEN_PX, (GRIFF_FINGER + 4) * f - (g[2] - g[0]) * m / 2);
  const py = Math.max(RAHMEN_PX, (GRIFF_FINGER + 4) * f - (g[3] - g[1]) * m / 2);
  const pad = [px / m, py / m];
  const dreh = DREH_PX * f / m;
  const k0 = einfach(k) ? { drehen: false, ecken: false, seiten: false } : kann(k);
  // Drehgriff unten, wenn oben kein Platz ist
  const obenSy = (g[1] - pad[1] - dreh - k.kamera.y) * m;
  // Grenzen ohne Strichstärke: Anker beim Skalieren (die Kante selbst bleibt stehen)
  let roh = null;
  for (const o of liste) {
    const b = typDef(o).grenzen(o);
    roh = roh ? [Math.min(roh[0], b[0]), Math.min(roh[1], b[1]), Math.max(roh[2], b[2]), Math.max(roh[3], b[3])] : b.slice();
  }
  return { g, roh, pad, griffe: griffe(g, pad, dreh, k0, obenSy < GRIFF_TREFFER * f) };
}

/// Griffe der aktuellen Auswahl in Welt-mm (leer ohne bewegliche Auswahl) – auch für die Szenarien
export function auswahlGriffe(k) {
  const l = rahmenLage(k);
  return l ? l.griffe : [];
}

function trefferGriff(e) {
  return e.art === 'finger' ? GRIFF_FINGER : GRIFF_TREFFER;
}

// MARK: Zwischenablage

function inSystemAblage(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
  } catch (e) { /* nicht erlaubt */ }
}

function merke(liste, seiteId) {
  ablage = { objekte: klon(liste), seite: seiteId, kennung: neueId(), zaehler: new Map() };
  kopiertZeit = performance.now();
  inSystemAblage(ablageText(ablage.objekte, ablage.kennung));
}

export function kopiere(k) {
  const liste = gewaehlte(k).filter((o) => !o.versteckt);
  if (!liste.length) return 0;
  merke(liste, k.seite().id);
  return liste.length;
}

export function schneideAus(k) {
  const liste = beweglich(k);
  if (!liste.length) return 0;
  merke(liste, k.seite().id);
  k.fuehreAus(loeschOps(k.seite().id, liste));
  return liste.length;
}

export function hatAblage() {
  return !!(ablage && ablage.objekte.length);
}

/// fügt die Zwischenablage ein; ort = [x, y] in mm setzt die Mitte dorthin, sonst leicht versetzt
/// (auf einer anderen Seite oder aus einer anderen Tafel zuerst an derselben Stelle)
export function fuegeEin(k, ort = null) {
  if (!hatAblage()) return 0;
  const seite = k.seite();
  let dx, dy;
  if (ort) {
    const g = gesamtGrenzen(ablage.objekte) || [0, 0, 0, 0];
    dx = ort[0] - (g[0] + g[2]) / 2;
    dy = ort[1] - (g[1] + g[3]) / 2;
  } else {
    const n = ablage.zaehler.get(seite.id) || 0;
    ablage.zaehler.set(seite.id, n + 1);
    dx = dy = (seite.id === ablage.seite ? n + 1 : n) * VERSATZ_MM;
  }
  const neu = duplikate(ablage.objekte, dx, dy);
  k.fuehreAus(einfuegeOps(seite.id, neu));
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(neu.map((o) => o.id));
  return neu.length;
}

/// übernimmt Text aus der System-Zwischenablage; true, wenn er von der Geotafel stammt (dann eingefügt)
export function fuegeTextEin(k, text, ort = null) {
  const d = liesAblageText(text);
  if (!d) return false;
  if (!ablage || ablage.kennung !== d.kennung || !d.kennung) {
    ablage = { objekte: d.objekte, seite: null, kennung: d.kennung, zaehler: new Map() };
  }
  fuegeEin(k, ort);
  return true;
}

/// Strg/⌘+V: das Ereignis 'paste' liefert die System-Zwischenablage; kommt es nicht (Browser ohne Ereignis),
/// wird kurz danach aus dem Speicher eingefügt
export function einfuegenPerTaste(k) {
  clearTimeout(warteEinfuegen);
  warteEinfuegen = setTimeout(() => { warteEinfuegen = 0; fuegeEin(k); }, EINFUEGEN_WARTEN_MS);
}

/// Einfügen aus Menü oder Knopf: Speicher, sonst (falls erlaubt) die System-Zwischenablage
export async function fuegeEinAusMenue(k, ort = null) {
  if (hatAblage()) return fuegeEin(k, ort);
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      const text = await navigator.clipboard.readText();
      if (fuegeTextEin(k, text, ort)) return 1;
    }
  } catch (e) { /* nicht erlaubt */ }
  return 0;
}

// MARK: Befehle (Tastatur, Kontextmenü, Kontextleiste)

export function dupliziere(k) {
  const liste = gewaehlte(k).filter((o) => !o.versteckt);
  if (!liste.length) return 0;
  const neu = duplikate(liste, VERSATZ_MM, VERSATZ_MM);
  k.fuehreAus(einfuegeOps(k.seite().id, neu));
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(neu.map((o) => o.id));
  return neu.length;
}

export function loescheAuswahl(k) {
  const op = loeschOps(k.seite().id, gewaehlte(k));
  if (!op) return 0;
  k.fuehreAus(op);
  return op.ops.length;
}

export function waehleAlles(k) {
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(waehlbare(k).map((o) => o.id));
}

/// verschiebt die Auswahl um (dx|dy) mm; gleiche kette = ein Rückgängig-Schritt
export function verschiebeAuswahl(k, dx, dy, kette = null) {
  const op = verschiebeOps(k.seite().id, beweglich(k), dx, dy);
  if (!op) return false;
  k.fuehreAus(op, kette);
  return true;
}

/// wendet die affine Abbildung m auf die Auswahl an (ein Rückgängig-Schritt); liefert die unveränderten Kennungen
export function transformiereAuswahl(k, m) {
  const { op, nicht } = transformOps(k.seite().id, beweglich(k), m);
  if (op) k.fuehreAus(op);
  return nicht;
}

export function sperreAuswahl(k, an) {
  const op = sperrOps(k.seite().id, gewaehlte(k), an);
  if (op) k.fuehreAus(op);
}

export function ordneAuswahl(k, vorne) {
  const op = ordneOps(k.seite(), beweglich(k).map((o) => o.id), vorne);
  if (op) k.fuehreAus(op);
}

export function gruppiereAuswahl(k) {
  const r = gruppiereOps(k.seite(), Array.from(k.zustand.auswahl));
  if (!r) return false;
  k.fuehreAus(r.op);
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl([r.gruppe.id]);
  return true;
}

export function loeseAuswahl(k) {
  const r = loeseOps(k.seite(), beweglich(k));
  if (!r) return false;
  const rest = beweglich(k).filter((o) => o.typ !== 'gruppe').map((o) => o.id);
  k.fuehreAus(r.op);
  k.setzeAuswahl([...rest, ...r.ids]);
  return true;
}

export function blendeAus(k) {
  const op = versteckOps(k.seite().id, beweglich(k), true);
  if (!op) return 0;
  k.fuehreAus(op);
  k.setzeAuswahl([]);
  return op.ops.length;
}

/// holt alle ausgeblendeten Objekte der Seite zurück und wählt sie
export function zeigeAusgeblendete(k) {
  const liste = ausgeblendete(k);
  const op = versteckOps(k.seite().id, liste, false);
  if (!op) return 0;
  k.fuehreAus(op);
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(liste.filter((o) => !o.gesperrt).map((o) => o.id));
  return liste.length;
}

/// ändert den Stil der Auswahl (Farbe, Stärke, Strichart, Füllung, Deckkraft …); kette wie bei fuehreAus
export function setzeAuswahlStil(k, felder, kette = null) {
  const op = stilOps(k.seite().id, beweglich(k), felder);
  if (op) k.fuehreAus(op, kette);
  return !!op;
}

export function oeffneEigenschaften(k) {
  k.melde('eigenschaften-oeffnen', { offen: true });
}

// MARK: Freier Zug aus dem Kontextmenü (Verschieben, Drehen, Kopie verschieben)

function zeigerForm(k) {
  if (k.zustand.werkzeug !== 'auswahl') return;
  k.flaeche.style.cursor = ziehen && ziehen.frei ? (ziehen.art === 'drehen' ? 'grabbing' : 'move') : (auswahl.zeiger || 'default');
}

/// läuft gerade ein freier Zug aus dem Kontextmenü?
export function freiAktiv() {
  return !!(ziehen && ziehen.frei);
}

/// beginnt einen freien Zug mit der Auswahl: art 'schieben' oder 'drehen'. Mit der Maus (und dem schwebenden Stift)
/// folgt die Auswahl sofort dem Zeiger, ein Klick legt sie ab; mit dem Finger verschiebt oder dreht der nächste Zug.
/// ort = [x, y] in mm: dieser Punkt der Auswahl kommt unter den Zeiger (Maus: Ort des Rechtsklicks); ohne ort zählt
/// die Bewegung ab dem ersten Zeigerort. kopie (nur 'schieben'): Die Auswahl bleibt liegen, am Zeiger hängt eine
/// Kopie; sie entsteht erst beim Ablegen (auch von gesperrten Objekten) und ist danach gewählt.
export function beginneFrei(k, art, ort = null, kopie = false) {
  if (einfach(k)) return false;
  if (k.zustand.werkzeug !== 'auswahl') {
    const ids = Array.from(k.zustand.auswahl);
    k.setzeWerkzeug('auswahl');
    k.setzeAuswahl(ids);
  }
  kopie = kopie && art === 'schieben';
  const quelle = kopie ? gewaehlte(k).filter((o) => !o.versteckt) : null;
  const lage = rahmenLage(k, quelle || beweglich(k));
  if (!lage || (art === 'drehen' && !kann(k).drehen)) return false;
  const bezug = art === 'schieben' && !!ort;
  ziehen = {
    art, frei: true, bezug, lage, quelle, x0: bezug ? ort[0] : 0, y0: bezug ? ort[1] : 0, x: bezug ? ort[0] : 0, y: bezug ? ort[1] : 0,
    m: EINHEIT, winkel: 0, fx: 1, fy: 1,
  };
  zeigerForm(k);
  k.plane();
  return true;
}

/// Verschieben mit Einrasten: setzt z.x, z.y so, dass Endpunkte, Ecken und Punkte der bewegten Objekte an anderen
/// Objekten oder am Raster einrasten (Einstellung „Einrasten beim Verschieben“; Alt gedrückt: frei)
function schiebeNach(z, e, k) {
  const liste = z.quelle || beweglich(k);
  const f = k.fangVersatz(liste, e.x - z.x0, e.y - z.y0, {
    finger: e.art === 'finger', aus: !!e.alt, ausser: z.quelle ? null : liste.map((o) => o.id),
  });
  z.x = z.x0 + f.dx;
  z.y = z.y0 + f.dy;
}

/// führt den freien Zug an den Zeigerort e
function freiNach(z, e, k) {
  if (z.art === 'drehen') {
    const { g } = z.lage;
    if (!z.bezug) {
      // die Bezugsrichtung gilt erst, wenn der Zeiger weit genug von der Drehmitte entfernt ist
      const d = Math.hypot(e.x - (g[0] + g[2]) / 2, e.y - (g[1] + g[3]) / 2) * k.kamera.massstab;
      if (d < FREI_BEZUG_PX) return;
      z.bezug = true;
      z.x0 = e.x;
      z.y0 = e.y;
    }
    z.x = e.x;
    z.y = e.y;
    z.m = abbildungVon(z, e);
    z.sxLetzt = e.sx;
    z.syLetzt = e.sy;
  } else {
    if (!z.bezug) { z.bezug = true; z.x0 = e.x; z.y0 = e.y; }
    schiebeNach(z, e, k);
  }
  k.plane();
}

/// legt die Auswahl am Ende des freien Zugs ab (eine Operation)
function freiFertig(k) {
  const z = ziehen;
  ziehen = null;
  zeigerForm(k);
  k.fangAus();
  if (z.bezug) {
    const dx = z.x - z.x0, dy = z.y - z.y0;
    if (z.quelle) {
      // Kopie: ohne Bewegung (Tipp) leicht versetzt wie beim Duplizieren – nie deckungsgleich auf dem Original
      const neu = (dx || dy) ? duplikate(z.quelle, dx, dy) : duplikate(z.quelle, VERSATZ_MM, VERSATZ_MM);
      k.fuehreAus(einfuegeOps(k.seite().id, neu));
      k.setzeAuswahl(neu.map((o) => o.id));
    } else if (z.art === 'schieben') {
      const op = verschiebeOps(k.seite().id, beweglich(k), dx, dy);
      if (op) k.fuehreAus(op);
    } else if (Math.abs(z.winkel) > 1e-12) {
      const { op } = transformOps(k.seite().id, beweglich(k), z.m);
      if (op) k.fuehreAus(op);
    }
  }
  k.plane();
}

/// bricht einen freien Zug ab (Esc, neues Kontextmenü, Änderung an Auswahl, Seite oder Objekten); true, wenn einer lief
export function brichFreiAb(k) {
  if (!freiAktiv()) return false;
  beendeZiehen(k);
  return true;
}

/// hängt eine Kopie der Auswahl an den Zeiger; sie entsteht beim Ablegen (ein Rückgängig-Schritt, Esc: nichts geschieht)
export function verschiebeKopie(k, ort = null) {
  return beginneFrei(k, 'schieben', ort, true);
}

// MARK: Stil der Kontextleiste ↔ Auswahl

/// zeigt in der Kontextleiste den gemeinsamen Stil der Auswahl (gemischte Werte: nichts gedrückt)
function stilAnzeigen(k) {
  const liste = flach(beweglich(k));
  if (!liste.length) return;
  const st = {};
  for (const f of STIL_FELDER) {
    const g = gemeinsam(liste, (o) => (o.stil || {})[f], f === 'staerke' ? (a, b) => Math.abs(a - b) < 1e-6 : undefined);
    st[f] = g.gemischt ? undefined : g.wert;
  }
  stilSync = true;
  try { k.setzeStil('auswahl', st); } finally { stilSync = false; }
  letzterStil = { ...k.stil('auswahl', auswahl.stil) };
}

/// die Kontextleiste hat den Stil des Werkzeugs geändert: geänderte Felder auf die Auswahl anwenden
function stilGeaendert(k) {
  const neu = k.stil('auswahl', auswahl.stil);
  const felder = {};
  for (const f of STIL_FELDER) if (neu[f] !== undefined && neu[f] !== letzterStil[f]) felder[f] = neu[f];
  letzterStil = { ...neu };
  if (!Object.keys(felder).length || !beweglich(k).length) return;
  // Regler: aufeinanderfolgende Änderungen derselben Größe sind ein Rückgängig-Schritt
  const jetzt = performance.now(), feld = Object.keys(felder).join();
  let kette = null;
  if (feld === 'staerke') {
    if (!stilKette.id || stilKette.feld !== feld || jetzt - stilKette.zeit > STIL_PAUSE_MS) stilKette = { id: neueId(), zeit: jetzt, feld };
    stilKette.zeit = jetzt;
    kette = stilKette.id;
  } else stilKette = { id: null, zeit: 0, feld: '' };
  setzeAuswahlStil(k, felder, kette);
}

// MARK: Zeichnen

function akzent(u) {
  return u.dunkel ? '#6FB6FF' : '#1A66D9';
}

/// gestrichelter Rahmen in Bildschirmpixeln mit Unterlage, damit er auf heller und dunkler Tafel sichtbar ist
function rahmen(ctx, u, k, g, dx, dy, farbe, rand) {
  const [ax, ay] = k.kamera.zuSchirm(g[0] + dx, g[1] + dy);
  const [bx, by] = k.kamera.zuSchirm(g[2] + dx, g[3] + dy);
  const rx = Array.isArray(rand) ? rand[0] : rand, ry = Array.isArray(rand) ? rand[1] : rand;
  const x = ax - rx, y = ay - ry, b = bx - ax + 2 * rx, h = by - ay + 2 * ry;
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = u.dunkel ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.85)';
  ctx.strokeRect(x, y, b, h);
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = farbe;
  ctx.strokeRect(x, y, b, h);
}

/// Umriss der abgebildeten Auswahl (Drehen, Skalieren) als Vieleck in Bildschirmpixeln
function umriss(ctx, u, k, lage, m) {
  const { g, pad } = lage;
  const ecken = [[g[0] - pad[0], g[1] - pad[1]], [g[2] + pad[0], g[1] - pad[1]], [g[2] + pad[0], g[3] + pad[1]], [g[0] - pad[0], g[3] + pad[1]]];
  ctx.beginPath();
  ecken.forEach((p, i) => {
    const [x, y] = abbildePunkt(m, p);
    const [sx, sy] = k.kamera.zuSchirm(x, y);
    if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
  });
  ctx.closePath();
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = u.dunkel ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.85)';
  ctx.stroke();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = akzent(u);
  ctx.stroke();
}

/// Rahmen um jedes gewählte Objekt und um die Gesamtauswahl (ctx in CSS-Pixeln)
function zeichneRahmen(ctx, u, k, mitGriffen) {
  const liste = gewaehlte(k).filter((o) => !o.versteckt);
  if (!liste.length) return;
  const schiebt = ziehen && ziehen.art === 'schieben';
  const d = schiebt ? [ziehen.x - ziehen.x0, ziehen.y - ziehen.y0] : [0, 0];
  const grau = u.dunkel ? '#B5B8BF' : '#6E7076';
  // „Kopie verschieben“: nur der Rahmen der Kopie am Zeiger (auch von gesperrten Objekten)
  const kopie = !!(ziehen && ziehen.quelle);
  const lage = kopie ? ziehen.lage : rahmenLage(k);
  ctx.save();
  for (const o of liste) {
    if (kopie) break;
    if (!o.gesperrt && lage && liste.length === 1) continue;   // der Gesamtrahmen genügt
    const v = !o.gesperrt;
    rahmen(ctx, u, k, grenzen(o), v ? d[0] : 0, v ? d[1] : 0, o.gesperrt ? grau : akzent(u), 4);
  }
  if (lage) {
    const m = k.kamera.massstab;
    if (ziehen && (ziehen.art === 'drehen' || ziehen.art === 'skalieren')) umriss(ctx, u, k, ziehen.lage, ziehen.m);
    else rahmen(ctx, u, k, lage.g, d[0], d[1], akzent(u), [lage.pad[0] * m, lage.pad[1] * m]);
    if (mitGriffen && !ziehen) zeichneGriffe(ctx, u, k, lage);
  }
  ctx.restore();
}

/// Griffe: runde Eckgriffe, längliche Seitengriffe, Drehgriff mit Pfeil über dem Rahmen
function zeichneGriffe(ctx, u, k, lage) {
  const f = gross(k), r = GRIFF_PX * f;
  const grund = u.dunkel ? '#22252B' : '#FFFFFF';
  const farbe = akzent(u);
  ctx.setLineDash([]);
  for (const g of lage.griffe) {
    const [sx, sy] = k.kamera.zuSchirm(g.x, g.y);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = farbe;
    ctx.fillStyle = grund;
    if (g.art === 'drehen') {
      const unten = g.y > lage.g[3];
      const [tx, ty] = k.kamera.zuSchirm(g.x, unten ? lage.g[3] + lage.pad[1] : lage.g[1] - lage.pad[1]);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sx, sy + (unten ? -r * 1.25 : r * 1.25));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pfeil im Kreis
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.62, -Math.PI * 0.9, Math.PI * 0.45);
      ctx.stroke();
      const ex = sx + r * 0.62 * Math.cos(Math.PI * 0.45), ey = sy + r * 0.62 * Math.sin(Math.PI * 0.45);
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.45, ey + r * 0.05);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex + r * 0.1, ey - r * 0.45);
      ctx.stroke();
    } else if (g.art === 'ecke') {
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const quer = g.id === 'n' || g.id === 's';
      const b = quer ? r * 2.4 : r * 1.2, h = quer ? r * 1.2 : r * 2.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sx - b / 2, sy - h / 2, b, h, r * 0.6);
      else ctx.rect(sx - b / 2, sy - h / 2, b, h);
      ctx.fill();
      ctx.stroke();
    }
  }
}

/// Plakette mit großem Text (Winkel, Faktor) in Bildschirmpixeln
function plakette(ctx, u, k, text, sx, sy) {
  const f = gross(k);
  ctx.save();
  ctx.font = `600 ${Math.round(17 * f)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const b = ctx.measureText(text).width + 18 * f, h = 30 * f;
  const x = Math.max(4, Math.min(u.breite - b - 4, sx - b / 2)), y = Math.max(4, sy - h - 22 * f);
  ctx.fillStyle = akzent(u);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, b, h, h / 2); else ctx.rect(x, y, b, h);
  ctx.fill();
  ctx.fillStyle = u.dunkel ? '#0B1A2E' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + b / 2, y + h / 2 + 1);
  ctx.restore();
}

// MARK: Werkzeug

function beendeZiehen(k) {
  ziehen = null;
  if (k.fangAus) k.fangAus();
  zeigerForm(k);
  k.plane();
}

function tippAuf(e, k) {
  const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
  const a = k.zustand.auswahl;
  const dazu = e.umschalt || (hinzufuegen && !einfach(k));
  if (!o) { if (!dazu && a.size) k.setzeAuswahl([]); return; }
  if (dazu) {
    const neu = new Set(a);
    if (neu.has(o.id)) neu.delete(o.id); else neu.add(o.id);
    k.setzeAuswahl(neu);
  } else k.setzeAuswahl([o.id]);
}

/// liegt (x|y) im Rahmen der Auswahl (mit Abstand)?
function imRahmen(lage, x, y) {
  if (!lage) return false;
  const { g, pad } = lage;
  return x >= g[0] - pad[0] && x <= g[2] + pad[0] && y >= g[1] - pad[1] && y <= g[3] + pad[1];
}

/// Abbildung des laufenden Drehens oder Skalierens
function abbildungVon(z, e) {
  const { g, pad } = z.lage;
  if (z.art === 'drehen') {
    const cx = (g[0] + g[2]) / 2, cy = (g[1] + g[3]) / 2;
    z.winkel = drehWinkel(cx, cy, z.x0, z.y0, e.x, e.y, e.umschalt);
    return drehung(z.winkel, cx, cy);
  }
  // Abstand zwischen Griffmitte und Ansatzpunkt herausrechnen
  const x = e.x - (z.x0 - z.griff.x), y = e.y - (z.y0 - z.griff.y);
  const s = skalierAbbildung(z.griff, g, pad, x, y, e.alt, z.lage.roh);
  z.fx = s.fx;
  z.fy = s.fy;
  return s.m;
}

export const auswahl = registriereWerkzeug({
  id: 'auswahl',
  gruppe: 'zeichnen',
  taste: 'V',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'default',
  stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' },
  // Farbe, Stärke und Strichart wirken auf die Auswahl (nicht in der einfachen Ansicht)
  get optionen() { return zustand.einstellungen.einfach ? [] : ['farbe', 'staerke', 'art']; },

  beginn(e, k) {
    const lage = rahmenLage(k);
    if (lage && !einfach(k)) {
      const g = griffBei(lage.griffe, e.x, e.y, trefferGriff(e) * gross(k) / k.kamera.massstab);
      if (g) {
        ziehen = { art: g.art === 'drehen' ? 'drehen' : 'skalieren', griff: g, lage, x0: e.x, y0: e.y, x: e.x, y: e.y, m: EINHEIT, winkel: 0, fx: 1, fy: 1 };
        k.plane();
        return;
      }
    }
    const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
    ziehen = {
      art: 'offen', sx: e.sx, sy: e.sy, x0: e.x, y0: e.y, x: e.x, y: e.y, ziel: o ? o.id : null,
      innen: !o && imRahmen(lage, e.x, e.y), umschalt: e.umschalt, spur: [e.sx, e.sy], welt: [e.x, e.y],
    };
  },

  zug(e, k) {
    if (!ziehen) return;
    ziehen.x = e.x;
    ziehen.y = e.y;
    if (ziehen.art === 'drehen' || ziehen.art === 'skalieren') {
      ziehen.m = abbildungVon(ziehen, e);
      ziehen.sxLetzt = e.sx;
      ziehen.syLetzt = e.sy;
      k.plane();
      return;
    }
    if (ziehen.art === 'offen') {
      ziehen.spur.push(e.sx, e.sy);
      ziehen.welt.push(e.x, e.y);
      const grenze = e.art === 'finger' ? ZIEH_PX * 2 : ZIEH_PX;
      if (Math.hypot(e.sx - ziehen.sx, e.sy - ziehen.sy) <= grenze) return;
      if (ziehen.ziel) {
        // das angetippte Objekt gehört ab jetzt zur Auswahl
        const a = k.zustand.auswahl;
        const dazu = ziehen.umschalt || (hinzufuegen && !einfach(k));
        if (!a.has(ziehen.ziel)) k.setzeAuswahl(dazu ? [...a, ziehen.ziel] : [ziehen.ziel]);
        ziehen.art = 'schieben';
      } else if (ziehen.innen) ziehen.art = 'schieben';
      else ziehen.art = einfach(k) ? 'leer' : 'rahmen';
    } else if (ziehen.art === 'rahmen') {
      ziehen.spur.push(e.sx, e.sy);
      ziehen.welt.push(e.x, e.y);
    }
    if (ziehen.art === 'schieben') schiebeNach(ziehen, e, k);
    k.plane();
  },

  ende(e, k) {
    if (!ziehen) return;
    const z = ziehen;
    ziehen = null;
    if (z.art === 'offen') tippAuf({ ...e, x: z.x0, y: z.y0, umschalt: z.umschalt }, k);
    else if (z.art === 'schieben') {
      schiebeNach(z, e, k);
      k.fangAus();
      const op = verschiebeOps(k.seite().id, beweglich(k), z.x - z.x0, z.y - z.y0);
      if (op) k.fuehreAus(op);
    } else if (z.art === 'drehen' || z.art === 'skalieren') {
      const m = abbildungVon(z, e);
      const { op } = transformOps(k.seite().id, beweglich(k), m);
      if (op) k.fuehreAus(op);
    } else if (z.art === 'rahmen') {
      z.spur.push(e.sx, e.sy);
      z.welt.push(e.x, e.y);
      const objekte = k.seite().objekte;
      const ids = (istLasso(z.spur) ? objekteImLasso(objekte, z.welt) : objekteImRechteck(objekte, [z.x0, z.y0, e.x, e.y], e.x >= z.x0)).map((o) => o.id);
      const dazu = z.umschalt || hinzufuegen;
      k.setzeAuswahl(dazu ? [...k.zustand.auswahl, ...ids] : ids);
    }
    k.plane();
  },

  abbruch(k) { beendeZiehen(k); },

  /// freier Zug aus dem Kontextmenü: Die Auswahl folgt der Maus (dem schwebenden Stift) ohne Tastendruck
  schweben(e, k) {
    if (ziehen && ziehen.frei) freiNach(ziehen, e, k);
  },

  deaktiviert(k) {
    ziehen = null;
    if (k.zustand.auswahl.size) k.setzeAuswahl([]);
  },

  zeichneAktiv(ctx, u, k) {
    // Vorschau der verschobenen, gedrehten oder skalierten Objekte
    if (ziehen && (ziehen.art === 'schieben' || ziehen.art === 'drehen' || ziehen.art === 'skalieren')) {
      const liste = ziehen.quelle || beweglich(k);
      ctx.save();
      u.inWelt(ctx);
      if (ziehen.art === 'schieben') {
        ctx.translate(ziehen.x - ziehen.x0, ziehen.y - ziehen.y0);
        zeichneObjekte(ctx, liste, { ...u, sicht: null });
      } else {
        zeichneObjekte(ctx, liste.map((o) => abgebildet(o, ziehen.m)).filter(Boolean), { ...u, sicht: null });
      }
      ctx.restore();
    }
    zeichneRahmen(ctx, u, k, true);
    if (ziehen && (ziehen.art === 'drehen' || ziehen.art === 'skalieren') && ziehen.sxLetzt !== undefined) {
      const grad = ziehen.winkel * 180 / Math.PI;
      const gerastet = Math.abs(grad / 15 - Math.round(grad / 15)) < 1e-6;
      const text = ziehen.art === 'drehen'
        ? zahl(grad, gerastet ? 0 : 1) + '°'
        : (ziehen.griff.art === 'ecke' || ziehen.griff.id === 'o' || ziehen.griff.id === 'w'
          ? zahl(ziehen.fx * 100, 0) : zahl(ziehen.fy * 100, 0)) + ' %';
      plakette(ctx, u, k, text, ziehen.sxLetzt, ziehen.syLetzt);
    }
    // Auswahlrechteck: durchgezogen = ganz enthalten (nach rechts), gestrichelt = berührt genügt (nach links);
    // eine Schleife zurück zum Anfang wird zum Lasso
    if (ziehen && ziehen.art === 'rahmen') {
      ctx.save();
      ctx.fillStyle = u.dunkel ? 'rgba(111,182,255,0.14)' : 'rgba(26,102,217,0.08)';
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = akzent(u);
      const p = ziehen.spur;
      if (istLasso(p)) {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        ctx.closePath();
        ctx.fill();
        ctx.setLineDash([]);
        ctx.stroke();
      } else {
        // Spur dünn, damit eine angefangene Schleife zu sehen ist
        if (p.length > 4) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(p[0], p[1]);
          for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
          ctx.stroke();
          ctx.restore();
        }
        const [ax, ay] = k.kamera.zuSchirm(ziehen.x0, ziehen.y0);
        const [bx, by] = k.kamera.zuSchirm(ziehen.x, ziehen.y);
        const x = Math.min(ax, bx), y = Math.min(ay, by), b = Math.abs(bx - ax), h = Math.abs(by - ay);
        ctx.fillRect(x, y, b, h);
        ctx.setLineDash(ziehen.x >= ziehen.x0 ? [] : [6, 4]);
        ctx.strokeRect(x, y, b, h);
      }
      ctx.restore();
    }
  },

  eigeneOptionen(k) {
    const leer = () => !beweglich(k).length;
    const loeschen = { art: 'knopf', id: 'auswahl-loeschen', text: 'auswahl.loeschen', symbol: 'loeschen', aus: (kk) => !gewaehlte(kk).some((o) => !o.gesperrt),
      lies: () => null, setze: (kk) => loescheAuswahl(kk) };
    if (einfach(k)) return [loeschen];
    return [
      { art: 'schalter', id: 'auswahl-hinzufuegen', text: 'auswahl.hinzufuegen', lies: () => hinzufuegen, setze: (kk, v) => { hinzufuegen = !!v; } },
      { art: 'knopf', id: 'auswahl-eigenschaften', text: 'auswahl.eigenschaften', symbol: 'eigenschaften',
        lies: () => null, setze: (kk) => kk.melde('eigenschaften-oeffnen') },
      { art: 'knopf', id: 'auswahl-duplizieren', text: 'auswahl.duplizieren', symbol: 'duplizieren', aus: leer,
        lies: () => null, setze: (kk) => dupliziere(kk) },
      { art: 'knopf', id: 'auswahl-gruppieren', text: 'auswahl.gruppieren', symbol: 'gruppieren', aus: () => beweglich(k).length < 2,
        lies: () => null, setze: (kk) => gruppiereAuswahl(kk) },
      { art: 'knopf', id: 'auswahl-loesen', text: 'auswahl.loesen', symbol: 'loesen', aus: () => !beweglich(k).some((o) => o.typ === 'gruppe'),
        lies: () => null, setze: (kk) => loeseAuswahl(kk) },
      { art: 'knopf', id: 'auswahl-ausblenden', text: 'auswahl.ausblenden', symbol: 'ausblenden', aus: leer,
        lies: () => null, setze: (kk) => blendeAus(kk) },
      { art: 'knopf', id: 'auswahl-einblenden', text: 'auswahl.einblenden', symbol: 'einblenden', aus: () => !ausgeblendete(k).length,
        lies: () => null, setze: (kk) => zeigeAusgeblendete(kk) },
      loeschen,
      { art: 'knopf', id: 'auswahl-alles', text: 'auswahl.alles', symbol: 'alles-waehlen',
        aus: (kk) => !waehlbare(kk).length, lies: () => null, setze: (kk) => waehleAlles(kk) },
    ];
  },
});

// MARK: Kontextmenü, Doppeltipp, Werkzeugwechsel, Zwischenablage

function zeigeKontextmenue(e, k) {
  brichFreiAb(k);
  const t = k.t;
  const seite = k.seite();
  const o = objektBei(seite.objekte, e.x, e.y, tol(e, k), true);
  // im Rahmen der Auswahl (auch zwischen den gewählten Objekten) gilt das Menü der Auswahl
  const inAuswahl = !o && k.zustand.werkzeug === 'auswahl' && !einfach(k) && imRahmen(rahmenLage(k), e.x, e.y);
  const r = k.flaeche.getBoundingClientRect();
  let punkte;
  if (o || inAuswahl) {
    if (o && !k.zustand.auswahl.has(o.id)) k.setzeAuswahl([o.id]);
    const liste = gewaehlte(k);
    const frei = liste.filter((x) => !x.gesperrt);
    const alleGesperrt = !frei.length;
    // Maus: der angeklickte Punkt kommt beim Verschieben unter den Zeiger; Finger: der nächste Zug zählt
    const ort = e.art === 'maus' ? [e.x, e.y] : null;
    if (einfach(k)) {
      punkte = [{ text: t('auswahl.loeschen'), symbol: 'loeschen', gefaehrlich: true, aus: alleGesperrt, fn: () => loescheAuswahl(k) }];
    } else {
      punkte = [
        { text: t('auswahl.verschieben'), symbol: 'verschieben', aus: alleGesperrt, fn: () => beginneFrei(k, 'schieben', ort) },
        { text: t('auswahl.drehen'), symbol: 'drehen', aus: alleGesperrt || !kann(k).drehen, fn: () => beginneFrei(k, 'drehen') },
        { text: t('auswahl.kopie-verschieben'), symbol: 'kopie-verschieben', fn: () => verschiebeKopie(k, ort) },
        { trenner: true },
        { text: t('auswahl.kopieren'), symbol: 'kopieren', fn: () => kopiere(k) },
        { text: t('auswahl.ausschneiden'), symbol: 'ausschneiden', aus: alleGesperrt, fn: () => schneideAus(k) },
        { trenner: true },
        { text: t('auswahl.eigenschaften'), symbol: 'eigenschaften', fn: () => oeffneEigenschaften(k) },
        frei.length >= 2
          ? { text: t('auswahl.gruppieren'), symbol: 'gruppieren', fn: () => gruppiereAuswahl(k) }
          : null,
        frei.some((x) => x.typ === 'gruppe')
          ? { text: t('auswahl.loesen'), symbol: 'loesen', fn: () => loeseAuswahl(k) }
          : null,
        o && o.gesperrt
          ? { text: t('auswahl.entsperren'), symbol: 'entsperren', fn: () => sperreAuswahl(k, false) }
          : { text: t('auswahl.sperren'), symbol: 'sperren', fn: () => sperreAuswahl(k, true) },
        { text: t('auswahl.vorne'), symbol: 'nach-vorne', aus: alleGesperrt, fn: () => ordneAuswahl(k, true) },
        { text: t('auswahl.hinten'), symbol: 'nach-hinten', aus: alleGesperrt, fn: () => ordneAuswahl(k, false) },
        { text: t('auswahl.ausblenden'), symbol: 'ausblenden', aus: alleGesperrt, fn: () => blendeAus(k) },
        { trenner: true },
        { text: t('auswahl.loeschen'), symbol: 'loeschen', gefaehrlich: true, aus: alleGesperrt, fn: () => loescheAuswahl(k) },
      ].filter(Boolean);
    }
  } else {
    if (k.zustand.auswahl.size) k.setzeAuswahl([]);
    punkte = [];
    if (!einfach(k)) {
      if (hatAblage()) punkte.push({ text: t('auswahl.einfuegen-hier'), symbol: 'einfuegen', fn: () => fuegeEin(k, [e.x, e.y]) });
      const bild = aktion('bildEinfuegen');
      if (bild) punkte.push({ text: t('auswahl.bild-hier'), symbol: 'bildEinfuegen', fn: () => bild.ausfuehren(k, { ort: [e.x, e.y] }) });
      const abl = aktion('bildAblage');
      if (abl) punkte.push({ text: t('werkzeug.bildAblage'), symbol: 'bildAblage', fn: () => abl.ausfuehren(k, { ort: [e.x, e.y] }) });
      const tw = aktion('tafelWahl');
      if (tw) punkte.push({ text: t('werkzeug.tafelWahl'), symbol: 'tafelWahl', fn: () => tw.ausfuehren(k) });
      punkte.push({ text: t('auswahl.alles'), symbol: 'alles-waehlen', aus: !waehlbare(k).length, fn: () => waehleAlles(k) });
      const n = ausgeblendete(k).length;
      if (n) punkte.push({ text: t('auswahl.einblenden-n', n), symbol: 'einblenden', fn: () => zeigeAusgeblendete(k) });
    }
  }
  // bei anderen Werkzeugen gilt die Auswahl nur für den gewählten Menüpunkt (Eigenschaften wechseln zur Auswahl)
  if (k.zustand.werkzeug !== 'auswahl') {
    for (const p of punkte) {
      if (p.trenner) continue;
      const fn = p.fn;
      if (p.symbol === 'eigenschaften') {
        p.fn = () => { const ids = Array.from(k.zustand.auswahl); k.setzeWerkzeug('auswahl'); k.setzeAuswahl(ids); fn(); };
        continue;
      }
      p.fn = () => { fn(); if (k.zustand.werkzeug !== 'auswahl' && k.zustand.auswahl.size) k.setzeAuswahl([]); };
    }
  }
  zeigeMenue(r.left + e.sx, r.top + e.sy, punkte);
}

/// Ereignisse der System-Zwischenablage: eigene Objekte als Text mit Präfix (zwischen Fenstern und Tafeln)
function zwischenablageEinrichten(k) {
  window.addEventListener('copy', (ev) => {
    if (istEingabefeld(ev.target) || !hatAblage() || performance.now() - kopiertZeit > 1000) return;
    if (!ev.clipboardData) return;
    ev.clipboardData.setData('text/plain', ablageText(ablage.objekte, ablage.kennung));
    ev.preventDefault();
  });
  window.addEventListener('cut', (ev) => {
    if (istEingabefeld(ev.target) || !hatAblage() || performance.now() - kopiertZeit > 1000 || !ev.clipboardData) return;
    ev.clipboardData.setData('text/plain', ablageText(ablage.objekte, ablage.kennung));
    ev.preventDefault();
  });
  window.addEventListener('paste', (ev) => {
    if (istEingabefeld(ev.target) || ev.defaultPrevented) return;
    const daten = ev.clipboardData;
    const text = daten ? daten.getData('text/plain') : '';
    const dateien = daten && daten.files ? daten.files.length : 0;
    const warte = warteEinfuegen;
    clearTimeout(warteEinfuegen);
    warteEinfuegen = 0;
    if (text && liesAblageText(text)) {
      ev.preventDefault();
      fuegeTextEin(k, text);
      return;
    }
    // anderer Inhalt (Bild, fremder Text) gehört anderen Modulen; leere Ablage: aus dem Speicher
    if (!text && !dateien && warte) fuegeEin(k);
  });
}

export function einrichten(k) {
  k.an('kontextmenue', (e) => zeigeKontextmenue(e, k));
  k.an('doppeltipp', (e) => {
    if (k.zustand.werkzeug !== 'auswahl' || einfach(k)) return;
    const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
    if (!o) return;
    k.setzeAuswahl([o.id]);
    // Typen mit eigener Bearbeitung beim Doppeltipp (z. B. Text) melden `doppeltipp: true` (oder fn(o) → true) bei registriereTyp
    const eigene = typDef(o).doppeltipp;   // true oder fn(o) → true
    if (!(typeof eigene === 'function' ? eigene(o) : eigene)) oeffneEigenschaften(k);
  });
  // bei jedem Werkzeugwechsel die Auswahl aufheben (auch eine aus dem Kontextmenü)
  k.an('werkzeug', () => { if (k.zustand.auswahl.size) k.setzeAuswahl([]); });
  // Stil der Auswahl in der Kontextleiste zeigen und von dort ändern
  // (ein freier Zug aus dem Kontextmenü endet, sobald sich Auswahl, Objekte oder Seite von anderer Stelle ändern)
  k.an('auswahl', () => { stand++; brichFreiAb(k); stilAnzeigen(k); });
  k.an('objekte', () => { stand++; brichFreiAb(k); if (k.zustand.auswahl.size) stilAnzeigen(k); });
  k.an('seite', () => { stand++; brichFreiAb(k); });
  // freier Zug: Das Aufsetzen gehört ihm – vor Instrumenten und anderen Griffen. Finger: Der Zug zählt ab dem
  // Aufsetzen; Maus: Klick (oder Loslassen nach dem Ziehen) legt ab.
  k.eingabe.vorrang.unshift((e) => {
    if (!freiAktiv() || k.zustand.werkzeug !== 'auswahl') return null;
    const z = ziehen;
    freiNach(z, e, k);
    return {
      zug: (ev) => { if (ziehen === z) freiNach(z, ev, k); },
      ende: (ev) => { if (ziehen === z) { freiNach(z, ev, k); freiFertig(k); } },
      abbruch: () => { if (ziehen === z) beendeZiehen(k); },
    };
  });
  k.an('stil', (d) => { if (!stilSync && d && d.werkzeug === 'auswahl') stilGeaendert(k); });
  letzterStil = { ...k.stil('auswahl', auswahl.stil) };
  zwischenablageEinrichten(k);
  // Rahmen auch bei anderen Werkzeugen zeigen (Auswahl aus dem Kontextmenü)
  k.zeichner.aktiv.push((ctx, u) => { if (k.zustand.werkzeug !== 'auswahl') zeichneRahmen(ctx, u, k, false); });
}
