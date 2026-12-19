// symbole.js – eigene Symbole der Oberfläche als SVG (viewBox 24 × 24, Strich in currentColor, Stärke 1,8,
// runde Enden). symbol(name) → Zeichenkette, symbolEl(name) → Element. Unbekannter Name → leeres SVG gleicher Größe.
// Sonne und Mond: Muster aus eigener App temmchen/fx991.

const P = (d) => `<path d="${d}"/>`;
const PUNKT = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

const FORMEN = {
  // Zeichnen
  stift: P('M5 19l1.2-4.2L16.5 4.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L9.2 17.8z') + P('M14.5 6.5l3 3') + P('M5 19l4.2-1.2'),
  marker: P('M8.5 13.5l7-7 3 3-7 7z') + P('M8.5 13.5L6.5 17l1.5 1.5 3.5-2') + '<path d="M3.5 21h10" stroke-width="3" opacity=".45"/>',
  radierer: P('M4.5 14.5l8-8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 18H8z') + P('M9 10l5.5 5.5') + P('M13 18h7'),
  hand: P('M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 6.5-6 6.5-2.4 0-3.9-1.1-5.3-3.2l-2-3.2a1.4 1.4 0 0 1 2.3-1.6L8 14'),
  auswahl: '<rect x="3.5" y="3.5" width="12" height="12" rx="1" stroke-dasharray="2.4 2.6"/>' + P('M12 12l8.5 3-3.6 1.5L15.4 20.5z'),

  // Konstruieren
  strecke: P('M6.4 17.6L17.6 6.4') + '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>',
  kreis: '<circle cx="12" cy="12" r="8.5"/>' + P('M12 12l6-6') + PUNKT(12, 12),
  punkt: PUNKT(12, 12, 3) + P('M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4'),
  winkel: P('M4 19h16M4 19L15.5 5.5') + P('M10.5 19a6.5 6.5 0 0 0-2.3-5'),
  text: P('M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6'),
  formel: P('M2.5 13h2.6l2.6 6.5 4.2-15.5h9.6') + P('M14 9.5l5 6M19 9.5l-5 6'),

  // Darstellen
  vektor: P('M5 19L18.5 5.5') + P('M10.5 5h8.5v8.5'),
  zeiger: '<circle cx="9" cy="15" r="6" stroke-dasharray="1.6 2.6"/>' + P('M9 15L19.5 4.5M13.5 4.5h6v6'),
  diagramm: P('M4 3.5V20h16.5') + P('M7.5 15.5l3.5-5 3.5 3 5-7.5'),
  graph: P('M3 12h18M12 3v18') + P('M4.5 19.5c2-9 4.5-10.5 7.5-7.5s5.5 1.5 7.5-7.5'),
  koerper: P('M12 3l8 4.5v9L12 21l-8-4.5v-9z') + P('M4 7.5l8 4.5 8-4.5M12 12v9'),

  // Instrumente
  geodreieck: P('M2.5 18h19L12 8.5z') + P('M8 18a4 4 0 0 1 8 0') + P('M5.5 18v-1.6M18.5 18v-1.6M12 18v-2'),
  geodreieck2: P('M1.5 20.5h14L8.5 13.5z') + P('M8.5 11L15.5 4l7 7z') + P('M17 20.5h5.5M20 18.5l2.5 2-2.5 2'),
  zirkel: '<circle cx="12" cy="5" r="2"/>' + P('M12 1.5V3M11 6.8L6 20.5M13 6.8l4.4 11.7M17.4 18.5l.9 2.5.6-2.7'),
  lineal: '<rect x="2.5" y="8" width="19" height="8" rx="1.2"/>' + P('M6 8v3.2M9 8v2M12 8v3.2M15 8v2M18 8v3.2'),
  winkelmesser: P('M3 18a9 9 0 0 1 18 0z') + P('M8 18a4 4 0 0 1 8 0') + P('M12 9v2.2M5.6 11.6l1.5 1.5M18.4 11.6l-1.5 1.5'),
  rechner: '<rect x="5" y="2.5" width="14" height="19" rx="2"/>' + P('M8 6.5h8v3H8z') +
    P('M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.8h.01M12 16.8h.01M15.5 16.8h.01'),

  // Präsentieren
  laser: PUNKT(16, 8, 2.3) + P('M4 20l8.5-8.5') + P('M16 2.5V4M21.5 8H20M19.9 4.1l-1 1M19.9 11.9l-1-1'),
  spotlight: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4.5"/>' + PUNKT(6, 7, 1) + PUNKT(18, 17, 1) + PUNKT(18, 7, 1) + PUNKT(6, 17, 1),
  abdecken: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/>' + P('M3.5 12.5h17') + P('M12 15v3.5M10.3 16.8l1.7 1.7 1.7-1.7'),
  stoppuhr: '<circle cx="12" cy="13.5" r="7.5"/>' + P('M12 13.5V9.5M10 2.5h4M12 2.5V6M18.2 6.8l1.3-1.3'),

  // Einfügen
  bild: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/>' + P('M3.5 17l5-5 4 4 2.5-2.5 5.5 5'),

  // Dauerleiste und Allgemeines
  rueck: P('M9 14L4 9l5-5') + P('M4 9h10.5a5.5 5.5 0 0 1 0 11H11'),
  vor: P('M15 14l5-5-5-5') + P('M20 9H9.5a5.5 5.5 0 0 0 0 11H13'),
  links: P('M15 5l-7 7 7 7'),
  rechts: P('M9 5l7 7-7 7'),
  hoch: P('M5 15l7-7 7 7'),
  runter: P('M5 9l7 7 7-7'),
  plus: P('M12 5v14M5 12h14'),
  minus: P('M5 12h14'),
  einpassen: P('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5') + '<rect x="8.5" y="8.5" width="7" height="7" rx="1"/>',
  sonne: '<circle cx="12" cy="12" r="4"/>' + P('M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7'),
  mond: P('M19.6 14.6A8 8 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2z'),
  vollbild: P('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5') + P('M4 4l4.5 4.5M20 4l-4.5 4.5M20 20l-4.5-4.5M4 20l4.5-4.5'),
  vollbildAus: P('M9 3.5V9H3.5M15 3.5V9h5.5M20.5 15H15v5.5M3.5 15H9v5.5'),
  handy: '<rect x="3.5" y="2.5" width="10" height="19" rx="2"/>' + P('M7.5 18.5h2') + P('M16.5 9a4 4 0 0 1 0 6M19.2 6.5a7.5 7.5 0 0 1 0 11'),
  hilfe: '<circle cx="12" cy="12" r="9"/>' + P('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.6v.6') + P('M12 17h.01'),
  menue: P('M4 7h16M4 12h16M4 17h16'),
  mehr: PUNKT(6, 12) + PUNKT(12, 12) + PUNKT(18, 12),
  seiten: '<rect x="7.5" y="3" width="13" height="15" rx="1.5"/>' + P('M4 7v12.5A1.5 1.5 0 0 0 5.5 21H16'),
  einstellungen: P('M4 7h9M17 7h3M4 17h3M11 17h9') + '<circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  tafeln: '<rect x="3" y="4" width="8" height="6.5" rx="1.2"/><rect x="13" y="4" width="8" height="6.5" rx="1.2"/>' +
    '<rect x="3" y="13.5" width="8" height="6.5" rx="1.2"/><rect x="13" y="13.5" width="8" height="6.5" rx="1.2"/>' + P('M5.5 8l1.5-1.5 1.5 1'),
  schliessen: P('M6 6l12 12M18 6L6 18'),
  einklappen: P('M5 19.5h14') + P('M7.5 9.5l4.5 4.5 4.5-4.5'),
  ausklappen: P('M5 19.5h14') + P('M7.5 14l4.5-4.5 4.5 4.5'),
  papierkorb: P('M4 6.5h16M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6'),
  duplizieren: '<rect x="8" y="8" width="12" height="12" rx="2"/>' + P('M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8'),
  haken: P('M5 12.5l4.5 4.5L19 7'),
  sperren: '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + P('M8 10.5v-3a4 4 0 0 1 8 0v3'),
  entsperren: '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + P('M8 10.5v-3a4 4 0 0 1 7.7-1.5'),
  speichern: P('M12 4v11M7.5 10.5L12 15l4.5-4.5') + P('M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15'),
  oeffnen: P('M3.5 18.5V6A1.5 1.5 0 0 1 5 4.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5z'),
  export: P('M12 15V4M7.5 8.5L12 4l4.5 4.5') + P('M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15'),
  drucken: P('M7 9V3.5h10V9') + '<rect x="3.5" y="9" width="17" height="8" rx="1.5"/>' + P('M7 14h10v6.5H7z'),
  sprache: '<circle cx="12" cy="12" r="9"/>' + P('M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18'),
  palette: P('M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.8 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z') +
    '<circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',

  // Bearbeiten
  kopieren: '<rect x="8.5" y="8.5" width="11.5" height="12" rx="2"/>' + P('M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V15a1.5 1.5 0 0 0 1.5 1.5h3') + P('M11.5 12.5h5.5M11.5 16h4'),
  'nach-vorne': '<rect x="9" y="9" width="11" height="11" rx="1.5"/>' + P('M15 6V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H6') + P('M14.5 17.5v-6M12 14l2.5-2.5L17 14'),
  'nach-hinten': '<rect x="9" y="9" width="11" height="11" rx="1.5" stroke-dasharray="2.2 2.4"/>' + P('M15 6V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H6') + P('M9.5 6.5v6M7 10l2.5 2.5L12 10'),
  loeschen: P('M4 6.5h16M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5') + P('M10 11l4 5M14 11l-4 5'),
  'alles-waehlen': '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5" stroke-dasharray="2.4 2.6"/>' + P('M8 12.5l3 3 5-6.5'),
  griff: PUNKT(9, 6) + PUNKT(15, 6) + PUNKT(9, 12) + PUNKT(15, 12) + PUNKT(9, 18) + PUNKT(15, 18),
  vorlage: '<rect x="4.5" y="3" width="15" height="18" rx="1.5"/>' + P('M8 7.5h8M8 11h8') + '<rect x="8" y="14" width="8" height="3.5" rx=".5" stroke-dasharray="1.6 1.6"/>',

  // Gruppen der Werkzeugleiste
  zeichnen: P('M3 16c2.5-5 4.5-5.5 5.5-2.5s2.5 3.5 4.5-1 4-5 8-4'),
  konstruieren: P('M5 19L12 5l7 14z') + PUNKT(5, 19, 1.8) + PUNKT(12, 5, 1.8) + PUNKT(19, 19, 1.8),
  messen: P('M3 16h18M3 13v6M21 13v6') + P('M6 16l2-1.6M6 16l2 1.6M18 16l-2-1.6M18 16l-2 1.6') + P('M8 9a6 6 0 0 1 8 0'),
  instrumente: P('M3 19.5h11L3 8.5z') + P('M6 19.5v-1.8M9 19.5v-1.8') + '<circle cx="17.5" cy="5.5" r="1.5"/>' + P('M17 7l-2.2 12.5M18 7l2.5 12.5'),
  darstellen: P('M4 3.5V20h16.5') + P('M8 16l9-9M12.5 7H17v4.5'),
  praesentieren: '<rect x="3" y="3.5" width="18" height="11.5" rx="1.5"/>' + P('M12 15v4.5M8 20.5h8') + P('M7.5 11.5l3-3 2 2 3.5-3.5'),
  einfuegen: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/>' + P('M12 8v8M8 12h8'),
};

const KOPF = '<svg class="symbol" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" ' +
  'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';

/// SVG-Zeichenkette zum Namen (unbekannt → leer, gleiche Größe)
export function symbol(name) {
  return KOPF + (FORMEN[name] || '') + '</svg>';
}

/// SVG-Element zum Namen
export function symbolEl(name) {
  const h = document.createElement('span');
  h.innerHTML = symbol(name);
  return h.firstChild;
}

/// gibt es ein Symbol mit diesem Namen?
export function hatSymbol(name) {
  return Object.prototype.hasOwnProperty.call(FORMEN, name);
}

export const SYMBOL_NAMEN = Object.keys(FORMEN);

/// meldet ein weiteres Symbol an: inhalt = SVG-Elemente für die viewBox 24 × 24 (Strich currentColor, ohne <svg>).
/// Module mit eigenen Werkzeugen rufen das beim Laden auf.
export function registriereSymbol(name, inhalt) {
  FORMEN[name] = inhalt;
}
