// stile.js – Tafelfarben, Farbpaletten und Stricharten. Farben stehen im Dokument als Name ('tinte', 'rot' …)
// oder als eigener Wert '#rrggbb'; der Name wird je Tafelfarbe in einen gut sichtbaren Farbton übersetzt.

/// Tafelfarben: Grund, hell/dunkel, Rasterlinien (fein, kräftig), Achsen
export const TAFELN = {
  weiss:   { grund: '#FFFFFF', dunkel: false, raster: 'rgba(40,90,160,0.20)', rasterStark: 'rgba(40,90,160,0.38)', achse: '#33415C' },
  papier:  { grund: '#F8F2E4', dunkel: false, raster: 'rgba(120,90,40,0.22)', rasterStark: 'rgba(120,90,40,0.42)', achse: '#4A3F2A' },
  kreide:  { grund: '#2C5545', dunkel: true,  raster: 'rgba(255,255,255,0.14)', rasterStark: 'rgba(255,255,255,0.28)', achse: '#E6EFE9' },
  grau:    { grund: '#3A3D44', dunkel: true,  raster: 'rgba(255,255,255,0.13)', rasterStark: 'rgba(255,255,255,0.26)', achse: '#E4E6EA' },
  schwarz: { grund: '#111214', dunkel: true,  raster: 'rgba(255,255,255,0.13)', rasterStark: 'rgba(255,255,255,0.26)', achse: '#E8E8E8' },
  // seit 1.3.0: dunkelblaue Tafel und gelber Notizblock (ältere Fassungen zeigen dafür Weiß)
  nachtblau: { grund: '#1B3355', dunkel: true,  raster: 'rgba(255,255,255,0.14)', rasterStark: 'rgba(255,255,255,0.28)', achse: '#E3EAF5' },
  notizgelb: { grund: '#FFF6BF', dunkel: false, raster: 'rgba(60,110,170,0.26)', rasterStark: 'rgba(60,110,170,0.46)', achse: '#4A4320' },
};

export const TAFEL_NAMEN = Object.keys(TAFELN);

export function tafel(name) {
  return TAFELN[name] || TAFELN.weiss;
}

/// Paletten: je Name ein Ton für helle und einer für dunkle Tafeln
const PALETTEN = {
  standard: {
    tinte:   ['#17181A', '#F5F4EF'],
    rot:     ['#D12B2B', '#FF7A70'],
    blau:    ['#1F5CC6', '#7DB4FF'],
    gruen:   ['#1E8A3C', '#7EE08F'],
    orange:  ['#B85C00', '#FFB057'],
    violett: ['#7B3FC4', '#C9A2FF'],
    tuerkis: ['#0E8C8C', '#5FE0DA'],
    grau:    ['#6E7076', '#B5B8BF'],
    gelb:    ['#F2C200', '#FFE45C'],
    rosa:    ['#E0559E', '#FF9FD0'],
  },
  // Farbtöne nach Okabe und Ito, auch bei Rot-Grün-Schwäche unterscheidbar
  farbenblind: {
    tinte:   ['#17181A', '#F5F4EF'],
    rot:     ['#C24E00', '#FF9A4D'],
    blau:    ['#0072B2', '#6CC3F5'],
    gruen:   ['#009E73', '#4FE0B5'],
    orange:  ['#9C6500', '#FFC64D'],
    violett: ['#A2467C', '#F2A9CF'],
    tuerkis: ['#1F7FB8', '#9AD6F7'],
    grau:    ['#6E7076', '#B5B8BF'],
    gelb:    ['#F0E442', '#FFF27A'],
    rosa:    ['#A2467C', '#F2A9CF'],
  },
};

/// die acht Farben der Kontextleiste und die Farben des Textmarkers
export const STIFT_FARBEN = ['tinte', 'rot', 'blau', 'gruen', 'orange', 'violett', 'tuerkis', 'grau'];
export const MARKER_FARBEN = ['gelb', 'gruen', 'tuerkis', 'rosa', 'orange'];

/// CSS-Farbe zu einem Farbnamen auf der gegebenen Tafel
export function farbe(name, tafelName = 'weiss', palette = 'standard') {
  if (!name) name = 'tinte';
  if (name[0] === '#' || name.startsWith('rgb')) return name;
  const p = PALETTEN[palette] || PALETTEN.standard;
  const e = p[name] || p.tinte;
  return e[tafel(tafelName).dunkel ? 1 : 0];
}

/// Stricharten als Vielfache der Strichstärke
export const STRICHARTEN = {
  voll: [],
  strich: [5, 3.5],
  punkt: [0.01, 2.6],
  strichpunkt: [7, 3, 0.01, 3],
};

/// Strichmuster in Welteinheiten für eine Stärke in mm
export function strichmuster(art, staerke) {
  const m = STRICHARTEN[art] || STRICHARTEN.voll;
  const s = Math.max(0.35, staerke || 0.5);
  return m.map((v) => v * s);
}

export const STAERKEN = { fein: 0.35, mittel: 0.7, dick: 1.4 };
