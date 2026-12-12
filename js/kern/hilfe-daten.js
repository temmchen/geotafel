// hilfe-daten.js – Daten der Hilfe: Liste der Tastenkürzel (Anhang A) und Schritte der Tour (reine Funktionen, ohne DOM).
// tastenZeilen(defs, { apple, stick }) → [{ tasten: ['P'], wirkung: { werkzeug: 'stift' } | { fest: 'rueck' } }, …]
//   erst die Kürzel der angemeldeten Werkzeuge und Aktionen (`taste:`), dann die festen. Tasten mit geschweiften
//   Klammern ({strg} …) ersetzt die Hilfe durch den Text der Sprache.
// TOUR_SCHRITTE: Schritte der Tour beim ersten Start; die Summe der Zeiten bleibt unter 30 Sekunden.

/// feste Kürzel (Anhang A), unabhängig von den Werkzeugen
export function festeTasten({ apple = false, stick = false } = {}) {
  const liste = [
    { tasten: ['{strg} Z'], wirkung: { fest: 'rueck' } },
    { tasten: apple ? ['{strg} ⇧ Z'] : ['{strg} ⇧ Z', '{strg} Y'], wirkung: { fest: 'vor' } },
    { tasten: ['{entf}'], wirkung: { fest: 'loeschen' } },
    { tasten: ['{strg} D'], wirkung: { fest: 'duplizieren' } },
    { tasten: ['{bild}'], wirkung: { fest: 'seite' } },
    { tasten: ['0 / 1'], wirkung: { fest: 'ansicht' } },
    { tasten: ['{leer}'], wirkung: { fest: 'schieben' } },
    { tasten: ['{pfeile}'], wirkung: { fest: 'pfeile' } },
  ];
  if (!stick) liste.push({ tasten: ['Q'], wirkung: { fest: 'koppeln' } });
  liste.push({ tasten: ['Esc'], wirkung: { fest: 'esc' } });
  return liste;
}

const GRUPPEN = ['zeichnen', 'konstruieren', 'instrumente', 'darstellen', 'praesentieren', 'einfuegen'];

/// Zeilen der Tabelle: Kürzel aus den angemeldeten Werkzeugen und Aktionen, dann die festen
export function tastenZeilen(defs, opt = {}) {
  const rang = (d) => { const i = GRUPPEN.indexOf(d.gruppe); return i < 0 ? GRUPPEN.length : i; };
  const zeilen = [];
  for (const d of defs.map((x, i) => [x, i]).sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map((x) => x[0])) {
    if (!d.taste) continue;
    const taste = String(d.taste).toUpperCase();
    zeilen.push({ tasten: [taste], wirkung: { werkzeug: d.id } });
  }
  for (const z of festeTasten(opt)) zeilen.push(z);
  return zeilen;
}

// MARK: Tour

/// Schritte der Tour. ziel: Auswahlkriterien (erster sichtbarer Treffer wird eingerahmt, sonst nur der Text);
/// ms: Anzeigedauer, danach geht es von selbst weiter. Sprachschlüssel: einfuehrung.tour.<id> (Titel .titel).
export const TOUR_SCHRITTE = [
  { id: 'stift', ziel: ['[data-id="stift"]', '.gt-gruppe'], ms: 5000 },
  { id: 'instrumente', ziel: ['[data-id="geodreieck"]', '[data-id="zirkel"]'], ms: 5000 },
  { id: 'farben', ziel: ['.gt-farbe'], ms: 5000 },
  { id: 'immer', ziel: ['[data-id="seitenAnzeige"]', '[data-id="rueck"]'], ms: 5000 },
  { id: 'hilfe', ziel: ['[data-id="hilfe"]', '[data-id="menue"]'], ms: 5000 },
];

/// höchste erlaubte Gesamtdauer der Tour in Millisekunden
export const TOUR_MAX_MS = 30000;

/// Gesamtdauer der Schritte (ohne Zutun des Nutzers)
export function tourDauer(schritte = TOUR_SCHRITTE) {
  return schritte.reduce((s, x) => s + x.ms, 0);
}

/// soll die Tour jetzt von selbst erscheinen?
///   gesehen: bereits gezeigt (gemerkt); parameter: Wert von ?tour= (null | '0' | '1'); automatisiert: Browser wird
///   ferngesteuert (navigator.webdriver) – dann nur auf ausdrücklichen Wunsch (?tour=1)
export function sollTourZeigen({ gesehen = false, parameter = null, automatisiert = false } = {}) {
  if (parameter === '0') return false;
  if (parameter === '1') return true;
  if (automatisiert) return false;
  return !gesehen;
}

/// Schlüssel im localStorage (eigener Bereich, Präfix geotafel-)
export const TOUR_SCHLUESSEL = 'geotafel-tour-gesehen';
