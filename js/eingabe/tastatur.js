// tastatur.js – Tastenkürzel (Anhang A): Buchstaben wählen Werkzeuge bzw. führen Aktionen aus; Strg/⌘ für
// Rückgängig, Zwischenablage, Duplizieren, Gruppieren (⇧ lösen), Alles wählen; Pfeile verschieben die Auswahl
// (1 mm, mit Umschalt 10 mm – sie haben Vorrang vor den Instrumenten, solange etwas gewählt ist); Seiten, Zoom, Esc.
// Strg/⌘+C, X, V lassen die Ereignisse 'copy', 'cut', 'paste' des Browsers zu (System-Zwischenablage).
// Die Leertaste behandelt die Eingabe (zeiger-ereignisse.js). In Eingabefeldern und während eines Zuges ruht alles.
import { istEingabefeld } from './zeiger-ereignisse.js';
import { alleWerkzeuge, alleAktionen, werkzeug } from '../werkzeuge/register.js';
import { neueId } from '../modell/objekte.js';
import {
  kopiere, schneideAus, einfuegenPerTaste, dupliziere, loescheAuswahl, waehleAlles, verschiebeAuswahl,
  gruppiereAuswahl, loeseAuswahl, brichFreiAb,
} from '../werkzeuge/auswahl.js';

const PFEIL_MM = 1;
const PFEIL_GROSS_MM = 10;
const PFEIL_PAUSE_MS = 1000;   // längere Pause = neuer Rückgängig-Schritt
const ZOOM_SCHRITT = 1.25;

const PFEILE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/// Esc: laufenden Zug abbrechen; liefert true, wenn etwas lief
function brichAb(k) {
  const ein = k.eingabe;
  if (!ein || (ein.modus !== 'werkzeug' && ein.modus !== 'griff')) return false;
  if (ein.modus === 'griff') { if (ein.griff && ein.griff.abbruch) ein.griff.abbruch(); }
  else {
    const w = werkzeug(k.zustand.werkzeug);
    if (w && w.abbruch) w.abbruch(k);
  }
  clearTimeout(ein.langTimer);
  ein.modus = 'rest';   // weitere Bewegungen dieses Zeigers gehen ins Leere
  return true;
}

/// Werkzeug oder Aktion zur Taste
function nachTaste(buchstabe, einfach) {
  const passt = (d) => d.taste && d.taste.toUpperCase() === buchstabe && (!einfach || d.einfach);
  const w = alleWerkzeuge().find(passt);
  if (w) return { werkzeug: w };
  const a = alleAktionen().find(passt);
  return a ? { aktion: a } : null;
}

export function einrichten(k) {
  let pfeilKette = null, pfeilZeit = 0;
  k.an('auswahl', () => { pfeilKette = null; });

  window.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.isComposing || istEingabefeld(ev.target) || ev.code === 'Space') return;
    const strg = ev.ctrlKey || ev.metaKey;
    const taste = ev.key;
    const klein = taste.length === 1 ? taste.toLowerCase() : taste;

    if (taste === 'Escape') {
      if (brichAb(k) || brichFreiAb(k)) { /* nur abbrechen (auch „Verschieben“/„Drehen“ aus dem Kontextmenü) */ }
      else if (k.zustand.auswahl.size) k.setzeAuswahl([]);
      else if (k.zustand.werkzeug !== 'stift') k.setzeWerkzeug('stift');
      else return;
      ev.preventDefault();
      return;
    }
    // während eines Zuges keine Änderungen am Dokument
    if (k.eingabe && k.eingabe.modus !== null) return;

    const tu = (fn) => { ev.preventDefault(); fn(); };

    if (strg && !ev.altKey) {
      if (klein === 'z') return tu(() => (ev.shiftKey ? k.wiederholen() : k.rueckgaengig()));
      if (klein === 'y' && ev.ctrlKey) return tu(() => k.wiederholen());
      if (klein === 'g') { if (k.zustand.auswahl.size) tu(() => (ev.shiftKey ? loeseAuswahl(k) : gruppiereAuswahl(k))); return; }
      if (ev.shiftKey) return;
      if (klein === 'd') return tu(() => dupliziere(k));
      if (klein === 'a') return tu(() => waehleAlles(k));
      // ohne preventDefault: der Browser schickt danach 'copy' / 'cut' / 'paste' (siehe werkzeuge/auswahl.js)
      if (klein === 'c') { if (k.zustand.auswahl.size) kopiere(k); return; }
      if (klein === 'x') { if (k.zustand.auswahl.size) schneideAus(k); return; }
      if (klein === 'v') { einfuegenPerTaste(k); return; }
      return;
    }
    if (strg || ev.altKey) return;

    // Pfeile verschieben die Auswahl (ohne Auswahl bleiben sie frei, z. B. für Instrumente)
    if (PFEILE[taste]) {
      if (!k.zustand.auswahl.size) return;
      const jetzt = performance.now();
      if (!pfeilKette || jetzt - pfeilZeit > PFEIL_PAUSE_MS) pfeilKette = neueId();
      pfeilZeit = jetzt;
      const s = ev.shiftKey ? PFEIL_GROSS_MM : PFEIL_MM;
      const [dx, dy] = PFEILE[taste];
      return tu(() => verschiebeAuswahl(k, dx * s, dy * s, pfeilKette));
    }
    if (taste === 'Delete' || taste === 'Backspace') {
      if (k.zustand.auswahl.size) tu(() => loescheAuswahl(k));
      return;
    }
    if (taste === 'PageUp') return tu(() => k.geheZuSeite(k.zustand.seitenIndex - 1));
    if (taste === 'PageDown') return tu(() => k.geheZuSeite(k.zustand.seitenIndex + 1));
    if (taste === '+' || taste === '=') return tu(() => k.ansicht.zoome(ZOOM_SCHRITT));
    if (taste === '-' || taste === '−' || taste === '_') return tu(() => k.ansicht.zoome(1 / ZOOM_SCHRITT));
    if (ev.shiftKey && taste.length === 1 && /[a-z]/i.test(taste)) return;
    // Ziffern auch nach Tastenplatz (französische Tastatur: 0 und 1 liegen auf der Umschaltebene)
    if (taste === '0' || ev.code === 'Digit0' || ev.code === 'Numpad0') return tu(() => k.ansicht.einpassen());
    if (taste === '1' || ev.code === 'Digit1' || ev.code === 'Numpad1') return tu(() => k.ansicht.hundert());

    if (ev.repeat || taste.length !== 1 || !/[a-z]/i.test(taste)) return;
    const ziel = nachTaste(taste.toUpperCase(), k.einstellungen.einfach);
    if (!ziel) return;
    if (ziel.werkzeug) tu(() => k.setzeWerkzeug(ziel.werkzeug.id));
    else tu(() => ziel.aktion.ausfuehren(k));
  });
}
