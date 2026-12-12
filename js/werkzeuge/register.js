// register.js – Verzeichnis der Werkzeuge und Aktionen der Werkzeugleiste.
// Werkzeug (ein Modus, genau eines ist aktiv):
//   { id, gruppe, symbol, taste?, einfach?, optionen?: ['farbe', 'staerke', 'art', …], stil?: Standardstil,
//     farben?: Liste der Farbnamen, zeiger?: CSS-Cursor, handflaeche?: true (nimmt große Kontaktflächen an),
//     beginn(e, k), zug(e, k), ende(e, k), abbruch(k), schweben(e, k), tipp(e, k),
//     zeichneAktiv(ctx, u, k), aktiviert(k), deaktiviert(k) }
// Aktion (ein Knopf, der sofort etwas tut, z. B. ein Instrument ein- und ausblenden):
//   { id, gruppe, symbol, taste?, einfach?, ausfuehren(k), aktiv?(k) → boolean }
// Gruppen: 'zeichnen' | 'konstruieren' | 'instrumente' | 'darstellen' | 'praesentieren' | 'einfuegen'
// Die Texte stehen in den Sprachdateien unter 'werkzeug.<id>' (Name) und 'werkzeug.<id>.hilfe' (Kurzanleitung).

const werkzeuge = new Map();
const aktionen = new Map();

export const GRUPPEN = ['zeichnen', 'konstruieren', 'messen', 'instrumente', 'darstellen', 'praesentieren', 'einfuegen'];

export function registriereWerkzeug(def) {
  werkzeuge.set(def.id, def);
  return def;
}

/// Aktion anmelden; `leiste: false` = nur im Menü, ohne Knopf in der Werkzeugleiste (Datei-Befehle)
export function registriereAktion(def) {
  aktionen.set(def.id, def);
  return def;
}

export function werkzeug(id) {
  return werkzeuge.get(id) || null;
}

export function aktion(id) {
  return aktionen.get(id) || null;
}

export function alleWerkzeuge() {
  return Array.from(werkzeuge.values());
}

export function alleAktionen() {
  return Array.from(aktionen.values());
}
