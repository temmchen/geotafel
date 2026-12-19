// symbolbib.js – Bibliothek der Schaltzeichen (Elektrotechnik, DIN EN 60617) und der Mechanik-Symbole (rein, ohne DOM).
// Jedes Zeichen ist eine Liste einfacher Formen in Einheiten der Größe g (bei Schaltzeichen der Abstand von Anschluss
// zu Anschluss): Ursprung (0|0) ist die Mitte des Zeichens (Elektrotechnik) bzw. der Angriffspunkt (Mechanik, Masse,
// Erde), x nach rechts, y nach unten.
//   BIB[art] = { bereich: 'et' | 'mech', gruppe, formen, anschluesse: [[x, y], …], kasten: [x0, y0, x1, y1] }
//   Formen: ['l', x0, y0, x1, y1, …]        Linienzug
//           ['d', x0, y0, x1, y1, …]        gestrichelter Linienzug
//           ['L', faktor, x0, y0, x1, y1…]  dicker Linienzug (faktor × Strichstärke, stumpfe Enden)
//           ['g', x0, y0, …]                geschlossener Linienzug (nur Umriss)
//           ['f', x0, y0, …]                gefüllte Fläche
//           ['k', x, y, r]  ['kf', x, y, r] Kreis, gefüllter Kreis
//           ['b', x, y, r, a0, a1]          Kreisbogen, Winkel in Grad im Uhrzeigersinn ab der x-Achse (wie im Canvas),
//                                           gezeichnet von a0 nach a1 im Uhrzeigersinn
//           ['t', x, y, text, groesse]      Text, mittig, steht immer aufrecht
//   GRUPPEN = { et: [Gruppennamen], mech: [Gruppennamen] }, artenIn(bereich, gruppe), symbolSvg(art)
// Die zwölf Zeichen der ersten Fassung (Widerstand … Knoten) behalten Namen, Maße und Anschlüsse.

const R = 0.2;                 // Radius der Kreis-Zeichen (Quelle, Messgerät, Lampe)
const GRAD = Math.PI / 180;
const rund = (v) => Math.round(v * 1e4) / 1e4;

// ---------- Bausteine ----------

/// Zuleitungen von den Anschlüssen links und rechts bis zum Abstand a von der Mitte
const zu = (a) => [['l', -0.5, 0, -a, 0], ['l', a, 0, 0.5, 0]];
const durch = () => [['l', -0.5, 0, 0.5, 0]];
const kreis = (r = R) => [['k', 0, 0, r]];
const kasten = (b = 0.25, h = 0.085) => [['g', -b, -h, b, -h, b, h, -b, h]];

/// gefüllte Pfeilspitze mit der Spitze in (x|y), die in Richtung (dx|dy) zeigt
function spitze(x, y, dx, dy, l = 0.09, b = 0.035) {
  const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const bx = x - ux * l, by = y - uy * l;
  return ['f', rund(x), rund(y), rund(bx - uy * b), rund(by + ux * b), rund(bx + uy * b), rund(by - ux * b)];
}

/// Pfeil von (x0|y0) nach (x1|y1) mit gefüllter Spitze am Ende
function pfeil(x0, y0, x1, y1, l = 0.09, b = 0.035) {
  const n = Math.hypot(x1 - x0, y1 - y0) || 1;
  return [['l', x0, y0, rund(x1 - (x1 - x0) / n * l * 0.7), rund(y1 - (y1 - y0) / n * l * 0.7)], spitze(x1, y1, x1 - x0, y1 - y0, l, b)];
}

/// Sinuslinie von x0 bis x1 um die Höhe y
function sinus(x0, x1, y, amp, perioden = 1) {
  const f = ['l'];
  const n = 16 * perioden;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    f.push(rund(x0 + (x1 - x0) * t), rund(y - amp * Math.sin(t * perioden * 2 * Math.PI)));
  }
  return f;
}

/// kurze Schraffurstriche an einer Linie von (x0|y) bis (x1|y), nach unten (richtung = 1) oder oben (−1)
function bodenStriche(x0, x1, y, richtung = 1, schritt = 0.1, l = 0.08) {
  const f = [];
  for (let x = x0 + schritt; x <= x1 + 1e-9; x += schritt) f.push(['l', rund(x), y, rund(x - l), rund(y + richtung * l)]);
  return f;
}

/// Schraffurstriche an einer senkrechten Linie bei x von y0 bis y1, nach links (richtung = −1) oder rechts (1)
function wandStriche(x, y0, y1, richtung = -1, schritt = 0.1, l = 0.08) {
  const f = [];
  for (let y = y0; y <= y1 - schritt + 1e-9; y += schritt) f.push(['l', x, rund(y), rund(x + richtung * l), rund(y + l)]);
  return f;
}

/// gefüllter Kreissektor (Winkel in Grad im Uhrzeigersinn)
function sektor(x, y, r, a0, a1) {
  const f = ['f', x, y];
  for (let a = a0; a <= a1 + 1e-9; a += 15) f.push(rund(x + r * Math.cos(a * GRAD)), rund(y + r * Math.sin(a * GRAD)));
  return f;
}

/// Plus- und Minuszeichen aus Strichen (drehen sich mit dem Zeichen)
const plus = (x, y, s = 0.04) => [['l', x - s, y, x + s, y], ['l', x, y - s, x, y + s]];
const minus = (x, y, s = 0.04) => [['l', x - s, y, x + s, y]];

/// zwei schräge Lichtpfeile; aus = true: vom Zeichen weg nach rechts oben (LED), sonst von links oben zum Zeichen hin
function licht(x, y, aus) {
  const d = 0.13, v = 0.1;
  const eins = (ox, oy) => (aus ? pfeil(ox, oy, ox + d, oy - d, 0.07, 0.03) : pfeil(ox - d, oy - d, ox, oy, 0.07, 0.03));
  return [...eins(x, y), ...eins(x + v, y + 0.02)];
}

const diodenKoerper = () => [...durch(), ['g', -0.11, -0.13, 0.11, 0, -0.11, 0.13]];
const messgeraet = (text, gr = 0.24) => [...zu(R), ...kreis(), ['t', 0, 0.012, text, gr]];
const maschine = (buchstabe, zusatz) => (zusatz
  ? [...zu(R), ...kreis(), ['t', 0, -0.055, buchstabe, 0.19], ['t', 0, 0.105, zusatz, 0.13]]
  : [...zu(R), ...kreis(), ['t', 0, 0.012, buchstabe, 0.24]]);

/// Spule aus n Halbkreisen (Bögen nach oben)
function windungen(n = 4, r = 0.075) {
  const f = [];
  for (let i = 0; i < n; i++) f.push(['b', rund(-(n - 1) * r + i * 2 * r), 0, r, 180, 360]);
  return f;
}

/// Wicklung eines Transformators: senkrecht bei x, Bäuche zum Kern hin (seite = 1: nach rechts)
function wicklung(x, seite) {
  const r = 0.0625, f = [];
  for (let i = 0; i < 4; i++) f.push(seite > 0 ? ['b', x, rund(-0.1875 + i * 0.125), r, 270, 450] : ['b', x, rund(-0.1875 + i * 0.125), r, 90, 270]);
  return f;
}

/// Bipolartransistor; npn = true: Pfeil am Emitter nach außen
function transistor(npn) {
  const f = [['k', 0.08, 0, 0.3], ['l', -0.5, 0, -0.05, 0], ['L', 2.2, -0.05, -0.17, -0.05, 0.17],
    ['l', -0.05, -0.07, 0.25, -0.25, 0.25, -0.5], ['l', -0.05, 0.07, 0.25, 0.25, 0.25, 0.5]];
  // Emitter läuft von (−0,05|0,07) nach (0,25|0,25)
  if (npn) f.push(spitze(0.2, 0.22, 0.3, 0.18, 0.1, 0.04));
  else f.push(spitze(0.03, 0.118, -0.3, -0.18, 0.1, 0.04));
  return f;
}

/// MOSFET (Anreicherungstyp); n = true: n-Kanal (Pfeil zum Kanal)
function mosfet(n) {
  const f = [['k', 0.08, 0, 0.3], ['l', -0.5, 0, -0.1, 0], ['l', -0.1, -0.17, -0.1, 0.17],
    ['l', -0.04, -0.2, -0.04, -0.1], ['l', -0.04, -0.05, -0.04, 0.05], ['l', -0.04, 0.1, -0.04, 0.2],
    ['l', -0.04, -0.15, 0.25, -0.15, 0.25, -0.5], ['l', -0.04, 0.15, 0.25, 0.15, 0.25, 0.5], ['l', -0.04, 0, 0.25, 0, 0.25, 0.15]];
  f.push(n ? spitze(-0.03, 0, -1, 0, 0.09, 0.035) : spitze(0.12, 0, 1, 0, 0.09, 0.035));
  return f;
}

/// Logikglied (IEC-Rechteck): text, Anzahl Eingänge (1 oder 2), negierter Ausgang
function gatter(text, eingaenge, negiert) {
  const f = [['g', -0.25, -0.4, 0.25, -0.4, 0.25, 0.4, -0.25, 0.4], ['t', 0, -0.12, text, 0.17]];
  if (eingaenge === 1) f.push(['l', -0.5, 0, -0.25, 0]);
  else f.push(['l', -0.5, -0.25, -0.25, -0.25], ['l', -0.5, 0.25, -0.25, 0.25]);
  if (negiert) f.push(['k', 0.3, 0, 0.05], ['l', 0.35, 0, 0.5, 0]);
  else f.push(['l', 0.25, 0, 0.5, 0]);
  return f;
}
const A_GATTER = [[-0.5, -0.25], [-0.5, 0.25], [0.5, 0]];
const A_DREI = [[-0.5, 0], [0.25, -0.5], [0.25, 0.5]];
const A_VIER = [[-0.5, -0.25], [-0.5, 0.25], [0.5, -0.25], [0.5, 0.25]];
const A_EINS = [[0, 0]];

/// Drehmoment: Dreiviertelkreis mit Pfeil; links = true: gegen den Uhrzeigersinn
function moment(links) {
  const r = 0.3, w = (links ? 45 : 315) * GRAD;
  const px = r * Math.cos(w), py = r * Math.sin(w);
  const dx = links ? Math.sin(w) : -Math.sin(w), dy = links ? -Math.cos(w) : Math.cos(w);
  return [['b', 0, 0, r, 45, 315], spitze(rund(px + dx * 0.1), rund(py + dy * 0.1), dx, dy, 0.14, 0.055), ['kf', 0, 0, 0.025]];
}

const lagerDreieck = (h) => [['g', 0, 0, -0.2, h, 0.2, h], ['kf', 0, 0, 0.03]];
const boden = (y, b = 0.3) => [['l', -b, y, b, y], ...bodenStriche(-b, b, y)];

// ---------- Elektrotechnik ----------

const ET = {
  // Leitungen und Anschlüsse
  knoten: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['kf', 0, 0, 0.045]], kasten: [-0.06, -0.06, 0.06, 0.06] },
  klemme: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['k', 0, 0, 0.05]], kasten: [-0.08, -0.08, 0.08, 0.08] },
  masse: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['l', 0, 0, 0, 0.25], ['L', 2.4, -0.18, 0.25, 0.18, 0.25]], kasten: [-0.2, 0, 0.2, 0.3] },
  erde: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['l', 0, 0, 0, 0.2], ['l', -0.18, 0.2, 0.18, 0.2], ['l', -0.12, 0.26, 0.12, 0.26], ['l', -0.06, 0.32, 0.06, 0.32]] },
  signalmasse: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['l', 0, 0, 0, 0.15], ['g', -0.14, 0.15, 0.14, 0.15, 0, 0.32]] },
  schutzleiter: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['l', 0, 0, 0, 0.14], ['k', 0, 0.3, 0.16], ['l', 0, 0.14, 0, 0.24], ['l', -0.11, 0.24, 0.11, 0.24], ['l', -0.07, 0.3, 0.07, 0.3], ['l', -0.03, 0.36, 0.03, 0.36]] },
  sicherung: { gruppe: 'leitung', formen: [...durch(), ...kasten(0.2, 0.07)] },
  antenne: { gruppe: 'leitung', anschluesse: A_EINS, formen: [['l', 0, 0, 0, -0.45], ['l', -0.16, -0.45, 0, -0.25, 0.16, -0.45]] },

  // Quellen
  spannungsquelle: { gruppe: 'quellen', formen: [...durch(), ...kreis()] },
  stromquelle: { gruppe: 'quellen', formen: [...zu(R), ...kreis(), ['l', 0, -R, 0, R]] },
  gleichspannungsquelle: { gruppe: 'quellen', formen: [...zu(R), ...kreis(), ...plus(-0.1, 0, 0.045), ...minus(0.1, 0, 0.045)] },
  wechselspannungsquelle: { gruppe: 'quellen', formen: [...zu(R), ...kreis(), sinus(-0.12, 0.12, 0, 0.075)] },
  // die lange dünne Platte ist der Pluspol
  batterie: { gruppe: 'quellen', formen: [...zu(0.03), ['l', -0.03, -0.17, -0.03, 0.17], ['L', 2.4, 0.03, -0.085, 0.03, 0.085], ...plus(-0.15, -0.14), ...minus(0.15, -0.14)] },
  batterieMehr: {
    gruppe: 'quellen',
    formen: [['l', -0.5, 0, -0.14, 0], ['l', 0.14, 0, 0.5, 0], ['l', -0.14, -0.17, -0.14, 0.17], ['L', 2.4, -0.08, -0.085, -0.08, 0.085],
      ['d', -0.08, 0, 0.08, 0], ['l', 0.08, -0.17, 0.08, 0.17], ['L', 2.4, 0.14, -0.085, 0.14, 0.085], ...plus(-0.26, -0.14), ...minus(0.26, -0.14)],
  },
  solarzelle: { gruppe: 'quellen', formen: [...zu(0.03), ['l', -0.03, -0.17, -0.03, 0.17], ['L', 2.4, 0.03, -0.085, 0.03, 0.085], ...licht(-0.2, -0.16, false)] },
  generator: { gruppe: 'quellen', formen: maschine('G') },
  generatorDC: { gruppe: 'quellen', formen: maschine('G', '=') },
  generatorAC: { gruppe: 'quellen', formen: maschine('G', '~') },
  generator3: { gruppe: 'quellen', formen: maschine('G', '3~') },

  // Widerstände
  widerstand: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten()] },
  widerstandVar: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ...pfeil(-0.2, 0.2, 0.2, -0.2)] },
  trimmer: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ['l', -0.18, 0.18, 0.18, -0.18], ['l', 0.13, -0.23, 0.23, -0.13]] },
  potentiometer: { gruppe: 'widerstand', anschluesse: [[-0.5, 0], [0.5, 0], [0, -0.5]], formen: [...zu(0.25), ...kasten(), ...pfeil(0, -0.5, 0, -0.085)] },
  ntc: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ['l', -0.25, 0.2, -0.15, 0.2, 0.2, -0.2], ['t', -0.14, -0.2, '−ϑ', 0.13]] },
  ptc: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ['l', -0.25, 0.2, -0.15, 0.2, 0.2, -0.2], ['t', -0.14, -0.2, '+ϑ', 0.13]] },
  vdr: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ['l', -0.25, 0.2, -0.15, 0.2, 0.2, -0.2], ['t', -0.14, -0.2, 'U', 0.13]] },
  ldr: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ...licht(-0.2, -0.15, false)] },
  heizwiderstand: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(), ['l', -0.125, -0.085, -0.125, 0.085], ['l', 0, -0.085, 0, 0.085], ['l', 0.125, -0.085, 0.125, 0.085]] },
  impedanz: { gruppe: 'widerstand', formen: [...zu(0.25), ...kasten(0.25, 0.11), ['t', 0, 0.008, 'Z', 0.16]] },

  // Spulen und Kondensatoren
  spule: { gruppe: 'speicher', formen: [...zu(0.3), ...windungen()], kasten: [-0.5, -0.24, 0.5, 0.24] },
  spuleKern: { gruppe: 'speicher', formen: [...zu(0.3), ...windungen(), ['l', -0.3, -0.13, 0.3, -0.13]] },
  spuleVoll: { gruppe: 'speicher', formen: [...zu(0.25), ['f', -0.25, -0.06, 0.25, -0.06, 0.25, 0.06, -0.25, 0.06]] },
  transformator: {
    gruppe: 'speicher', anschluesse: A_VIER,
    formen: [['l', -0.5, -0.25, -0.12, -0.25], ['l', -0.5, 0.25, -0.12, 0.25], ['l', 0.5, -0.25, 0.12, -0.25], ['l', 0.5, 0.25, 0.12, 0.25],
      ...wicklung(-0.12, 1), ...wicklung(0.12, -1), ['l', -0.02, -0.25, -0.02, 0.25], ['l', 0.02, -0.25, 0.02, 0.25]],
  },
  kondensator: { gruppe: 'speicher', formen: [...zu(0.04), ['l', -0.04, -0.16, -0.04, 0.16], ['l', 0.04, -0.16, 0.04, 0.16]] },
  elko: { gruppe: 'speicher', formen: [...zu(0.05), ['g', -0.05, -0.16, -0.015, -0.16, -0.015, 0.16, -0.05, 0.16], ['L', 2, 0.04, -0.16, 0.04, 0.16], ...plus(-0.15, -0.13)] },
  kondensatorVar: { gruppe: 'speicher', formen: [...zu(0.04), ['l', -0.04, -0.16, -0.04, 0.16], ['l', 0.04, -0.16, 0.04, 0.16], ...pfeil(-0.2, 0.2, 0.2, -0.2)] },

  // Halbleiter
  diode: { gruppe: 'halbleiter', formen: [...diodenKoerper(), ['l', 0.11, -0.13, 0.11, 0.13]] },
  led: { gruppe: 'halbleiter', formen: [...diodenKoerper(), ['l', 0.11, -0.13, 0.11, 0.13], ...licht(0, -0.17, true)], },
  fotodiode: { gruppe: 'halbleiter', formen: [...diodenKoerper(), ['l', 0.11, -0.13, 0.11, 0.13], ...licht(-0.16, -0.17, false)] },
  zdiode: { gruppe: 'halbleiter', formen: [...diodenKoerper(), ['l', 0.11, -0.13, 0.11, 0.13, 0.05, 0.13]] },
  schottky: { gruppe: 'halbleiter', formen: [...diodenKoerper(), ['l', 0.06, -0.09, 0.06, -0.13, 0.11, -0.13, 0.11, 0.13, 0.16, 0.13, 0.16, 0.09]] },
  thyristor: { gruppe: 'halbleiter', anschluesse: [[-0.5, 0], [0.5, 0], [0.25, 0.25]], formen: [...diodenKoerper(), ['l', 0.11, -0.13, 0.11, 0.13], ['l', 0.11, 0.07, 0.25, 0.25]] },
  diac: {
    gruppe: 'halbleiter',
    formen: [['l', -0.5, 0, -0.11, 0], ['l', 0.11, 0, 0.5, 0], ['l', -0.11, -0.17, -0.11, 0.17], ['l', 0.11, -0.17, 0.11, 0.17],
      ['g', -0.11, -0.16, 0.11, -0.08, -0.11, 0], ['g', 0.11, 0, 0.11, 0.16, -0.11, 0.08]],
  },
  triac: {
    gruppe: 'halbleiter', anschluesse: [[-0.5, 0], [0.5, 0], [0.25, 0.25]],
    formen: [['l', -0.5, 0, -0.11, 0], ['l', 0.11, 0, 0.5, 0], ['l', -0.11, -0.17, -0.11, 0.17], ['l', 0.11, -0.17, 0.11, 0.17],
      ['g', -0.11, -0.16, 0.11, -0.08, -0.11, 0], ['g', 0.11, 0, 0.11, 0.16, -0.11, 0.08], ['l', 0.11, 0.12, 0.25, 0.25]],
  },
  npn: { gruppe: 'halbleiter', anschluesse: A_DREI, formen: transistor(true) },
  pnp: { gruppe: 'halbleiter', anschluesse: A_DREI, formen: transistor(false) },
  nmos: { gruppe: 'halbleiter', anschluesse: A_DREI, formen: mosfet(true) },
  pmos: { gruppe: 'halbleiter', anschluesse: A_DREI, formen: mosfet(false) },
  gleichrichter: {
    gruppe: 'halbleiter', anschluesse: [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]],
    formen: [['g', -0.32, 0, 0, -0.32, 0.32, 0, 0, 0.32], ['l', -0.5, 0, -0.32, 0], ['l', 0.32, 0, 0.5, 0], ['l', 0, -0.5, 0, -0.32], ['l', 0, 0.32, 0, 0.5],
      ['g', -0.07, -0.08, 0.07, 0, -0.07, 0.08], ['l', 0.07, -0.08, 0.07, 0.08], ['l', -0.14, 0, -0.07, 0], ['l', 0.07, 0, 0.14, 0],
      ['t', 0, -0.19, '~', 0.11], ['t', 0, 0.2, '~', 0.11], ['t', 0.21, 0.005, '+', 0.11], ['t', -0.21, 0, '−', 0.11]],
  },
  operationsverstaerker: {
    gruppe: 'halbleiter', anschluesse: [[-0.5, -0.25], [-0.5, 0.25], [0.5, 0]],
    formen: [['g', -0.3, -0.42, 0.36, 0, -0.3, 0.42], ['l', -0.5, -0.25, -0.3, -0.25], ['l', -0.5, 0.25, -0.3, 0.25], ['l', 0.36, 0, 0.5, 0],
      ...minus(-0.2, -0.25), ...plus(-0.2, 0.25)],
  },

  // Schalter und Relais
  schalter: { gruppe: 'schalter', formen: [...zu(0.2), ['l', -0.2, 0, 0.17, -0.19]] },
  // Öffner: der Schaltarm liegt auf der Gegenseite des Schließers am Haken des festen Kontakts an
  oeffner: { gruppe: 'schalter', formen: [...zu(0.2), ['l', -0.2, 0, 0.24, 0.11], ['l', 0.2, 0, 0.2, 0.14]] },
  wechsler: { gruppe: 'schalter', anschluesse: [[-0.5, 0], [0.5, -0.25], [0.5, 0.25]], formen: [['l', -0.5, 0, -0.2, 0], ['l', -0.2, 0, 0.2, -0.2], ['l', 0.5, -0.25, 0.2, -0.25], ['l', 0.5, 0.25, 0.2, 0.25]] },
  taster: { gruppe: 'schalter', formen: [...zu(0.2), ['l', -0.2, 0, 0.17, -0.19], ['d', -0.015, -0.1, -0.015, -0.32], ['l', -0.09, -0.27, -0.09, -0.32, 0.06, -0.32, 0.06, -0.27]] },
  tasterOeffner: { gruppe: 'schalter', formen: [...zu(0.2), ['l', -0.2, 0, 0.24, 0.11], ['l', 0.2, 0, 0.2, 0.14], ['d', 0, 0.05, 0, -0.32], ['l', -0.075, -0.27, -0.075, -0.32, 0.075, -0.32, 0.075, -0.27]] },
  relais: { gruppe: 'schalter', formen: [...zu(0.2), ...kasten(0.2, 0.13)] },

  // Messgeräte
  voltmeter: { gruppe: 'messen', formen: messgeraet('V') },
  amperemeter: { gruppe: 'messen', formen: messgeraet('A') },
  wattmeter: { gruppe: 'messen', formen: messgeraet('W') },
  // Leistungsmesser mit Strompfad (waagerecht) und Spannungspfad (senkrecht)
  wattmeterVier: { gruppe: 'messen', anschluesse: [[-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]], formen: [...messgeraet('W'), ['l', 0, -0.5, 0, -R], ['l', 0, R, 0, 0.5]] },
  ohmmeter: { gruppe: 'messen', formen: messgeraet('Ω') },
  frequenzmesser: { gruppe: 'messen', formen: messgeraet('Hz', 0.17) },
  leistungsfaktor: { gruppe: 'messen', formen: messgeraet('cos φ', 0.115) },
  galvanometer: { gruppe: 'messen', formen: [...zu(R), ...kreis(), ...pfeil(0, 0.12, 0, -0.14, 0.09, 0.035)] },
  oszilloskop: { gruppe: 'messen', formen: [...zu(R), ...kreis(), ['l', -0.11, 0.06, 0, -0.06, 0, 0.06, 0.11, -0.06]] },
  zaehler: { gruppe: 'messen', formen: [...zu(0.25), ['g', -0.25, -0.2, 0.25, -0.2, 0.25, 0.2, -0.25, 0.2], ['l', -0.25, -0.1, 0.25, -0.1], ['t', 0, 0.06, 'kWh', 0.13]] },

  // Verbraucher und Maschinen
  lampe: { gruppe: 'verbraucher', formen: [...zu(R), ...kreis(), ['l', -0.1414, -0.1414, 0.1414, 0.1414], ['l', -0.1414, 0.1414, 0.1414, -0.1414]] },
  motor: { gruppe: 'verbraucher', formen: maschine('M') },
  motorDC: { gruppe: 'verbraucher', formen: maschine('M', '=') },
  motorAC: { gruppe: 'verbraucher', formen: maschine('M', '~') },
  motor3: { gruppe: 'verbraucher', formen: maschine('M', '3~') },
  lautsprecher: {
    gruppe: 'verbraucher', anschluesse: [[-0.5, -0.25], [-0.5, 0.25]],
    formen: [['l', -0.5, -0.25, -0.1, -0.25, -0.1, -0.12], ['l', -0.5, 0.25, -0.1, 0.25, -0.1, 0.12], ['g', -0.2, -0.12, 0, -0.12, 0, 0.12, -0.2, 0.12], ['g', 0, -0.12, 0.25, -0.32, 0.25, 0.32, 0, 0.12]],
  },
  summer: { gruppe: 'verbraucher', anschluesse: [[-0.25, 0.25], [0.25, 0.25]], formen: [['b', 0, 0, 0.3, 180, 360], ['l', -0.3, 0, 0.3, 0], ['l', -0.25, 0, -0.25, 0.25], ['l', 0.25, 0, 0.25, 0.25]] },

  // Logik
  und: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('&', 2, false) },
  oder: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('≥1', 2, false) },
  nicht: { gruppe: 'logik', formen: gatter('1', 1, true) },
  nand: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('&', 2, true) },
  nor: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('≥1', 2, true) },
  xor: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('=1', 2, false) },
  xnor: { gruppe: 'logik', anschluesse: A_GATTER, formen: gatter('=1', 2, true) },
};

// ---------- Mechanik (Angriffspunkt im Ursprung) ----------

const MECH = {
  // Lager und Verbindungen
  festlager: { gruppe: 'lager', formen: [...lagerDreieck(0.35), ...boden(0.35)] },
  loslager: { gruppe: 'lager', formen: [...lagerDreieck(0.3), ['l', -0.3, 0.3, 0.3, 0.3], ...boden(0.36)] },
  loslagerRollen: { gruppe: 'lager', formen: [...lagerDreieck(0.27), ['k', -0.1, 0.31, 0.04], ['k', 0.1, 0.31, 0.04], ...boden(0.35)] },
  einspannung: { gruppe: 'lager', formen: [['L', 2.4, 0, -0.3, 0, 0.3], ...wandStriche(0, -0.3, 0.3)] },
  pendelstuetze: { gruppe: 'lager', formen: [['k', 0, 0, 0.04], ['l', 0, 0.04, 0, 0.4], ['k', 0, 0.44, 0.04], ...boden(0.48)] },
  federlager: { gruppe: 'lager', formen: [['kf', 0, 0, 0.03], ['l', 0, 0, 0, 0.06, -0.08, 0.09, 0.08, 0.15, -0.08, 0.21, 0.08, 0.27, -0.08, 0.33, 0, 0.36, 0, 0.42], ...boden(0.42)] },
  gelenk: { gruppe: 'lager', formen: [['k', 0, 0, 0.05]], kasten: [-0.1, -0.1, 0.1, 0.1] },
  bolzen: { gruppe: 'lager', formen: [['k', 0, 0, 0.13], ['k', 0, 0, 0.05], ['d', -0.2, 0, 0.2, 0], ['d', 0, -0.2, 0, 0.2]] },
  punkt: { gruppe: 'lager', formen: [['kf', 0, 0, 0.04]], kasten: [-0.08, -0.08, 0.08, 0.08] },

  // Lasten
  kraftpfeil: { gruppe: 'lasten', formen: [['L', 1.6, 0, -0.8, 0, -0.12], spitze(0, 0, 0, 1, 0.16, 0.06)] },
  momentLinks: { gruppe: 'lasten', formen: moment(true) },
  momentRechts: { gruppe: 'lasten', formen: moment(false) },
  kraeftepaar: { gruppe: 'lasten', formen: [['L', 1.6, -0.3, 0.3, -0.3, -0.18], spitze(-0.3, -0.3, 0, -1, 0.16, 0.06), ['L', 1.6, 0.3, -0.3, 0.3, 0.18], spitze(0.3, 0.3, 0, 1, 0.16, 0.06), ['kf', 0, 0, 0.025]] },
  schwerpunkt: { gruppe: 'lasten', formen: [['k', 0, 0, 0.09], sektor(0, 0, 0.09, 0, 90), sektor(0, 0, 0.09, 180, 270)], kasten: [-0.12, -0.12, 0.12, 0.12] },

  // Bauteile
  rolleFest: { gruppe: 'bauteile', formen: [['k', 0, 0, 0.25], ['kf', 0, 0, 0.03], ['l', 0, 0, 0, -0.42], ['l', -0.22, -0.42, 0.22, -0.42], ...bodenStriche(-0.22, 0.22, -0.42, -1)] },
  rolleLose: { gruppe: 'bauteile', formen: [['k', 0, 0, 0.25], ['kf', 0, 0, 0.03], ['l', 0, 0, 0, 0.38], ['b', 0, 0.42, 0.04, 270, 540]] },
  rad: { gruppe: 'bauteile', formen: [['k', 0, 0, 0.3], ['k', 0, 0, 0.06], ['d', -0.38, 0, 0.38, 0], ['d', 0, -0.38, 0, 0.38]] },
  kiste: { gruppe: 'bauteile', formen: [['g', -0.3, -0.2, 0.3, -0.2, 0.3, 0.2, -0.3, 0.2], ['t', 0, 0.01, 'm', 0.2]] },
  wagen: { gruppe: 'bauteile', formen: [['g', -0.4, -0.3, 0.4, -0.3, 0.4, 0, -0.4, 0], ['k', -0.25, 0.08, 0.08], ['k', 0.25, 0.08, 0.08], ['kf', -0.25, 0.08, 0.015], ['kf', 0.25, 0.08, 0.015]] },
  keil: { gruppe: 'bauteile', formen: [['g', -0.4, 0.2, 0.4, 0.2, 0.4, -0.2]] },

  // Achsen und Drehsinn
  achsenXY: { gruppe: 'achsen', formen: [...pfeil(0, 0, 0.6, 0, 0.1, 0.04), ...pfeil(0, 0, 0, -0.6, 0.1, 0.04), ['t', 0.62, 0.12, 'x', 0.15], ['t', -0.11, -0.6, 'y', 0.15]] },
  achsenXZ: { gruppe: 'achsen', formen: [...pfeil(0, 0, 0.6, 0, 0.1, 0.04), ...pfeil(0, 0, 0, 0.6, 0.1, 0.04), ['t', 0.62, -0.1, 'x', 0.15], ['t', -0.11, 0.6, 'z', 0.15]] },
  drehsinnPlus: { gruppe: 'achsen', formen: [...moment(true).slice(0, 2), ['t', 0, 0.01, '+', 0.24]] },
  rechterWinkel: { gruppe: 'achsen', formen: [['l', 0, -0.2, 0.2, -0.2, 0.2, 0], ['kf', 0.1, -0.1, 0.02], ['l', 0, 0, 0, -0.35], ['l', 0, 0, 0.35, 0]] },
};

// ---------- Verzeichnis ----------

export const GRUPPEN = {
  et: ['leitung', 'quellen', 'widerstand', 'speicher', 'halbleiter', 'schalter', 'messen', 'verbraucher', 'logik'],
  mech: ['lager', 'lasten', 'bauteile', 'achsen'],
};

const A_ZWEI = [[-0.5, 0], [0.5, 0]];

/// Kasten um alle Formen und Anschlüsse (Text grob nach Länge und Größe)
function kastenVon(formen, anschluesse) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const nimm = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const f of formen) {
    const a = f[0];
    if (a === 'k' || a === 'kf' || a === 'b') { nimm(f[1] - f[3], f[2] - f[3]); nimm(f[1] + f[3], f[2] + f[3]); }
    else if (a === 't') { const b = String(f[3]).length * f[4] * 0.32, h = f[4] * 0.55; nimm(f[1] - b, f[2] - h); nimm(f[1] + b, f[2] + h); }
    else for (let i = a === 'L' ? 2 : 1; i + 1 < f.length; i += 2) nimm(f[i], f[i + 1]);
  }
  for (const p of anschluesse) nimm(p[0], p[1]);
  // schmale Zeichen bleiben greifbar
  const min = 0.12;
  if (x1 - x0 < min) { const m = (x0 + x1) / 2; x0 = m - min / 2; x1 = m + min / 2; }
  if (y1 - y0 < min) { const m = (y0 + y1) / 2; y0 = m - min / 2; y1 = m + min / 2; }
  return [rund(x0), rund(y0), rund(x1), rund(y1)];
}

export const BIB = {};
for (const [bereich, liste] of [['et', ET], ['mech', MECH]]) {
  for (const [art, d] of Object.entries(liste)) {
    const anschluesse = d.anschluesse || (bereich === 'et' ? A_ZWEI : A_EINS);
    BIB[art] = { bereich, gruppe: d.gruppe, formen: d.formen, anschluesse, kasten: d.kasten || kastenVon(d.formen, anschluesse) };
  }
}

export const ALLE_ARTEN = Object.keys(BIB);

export function artenIn(bereich, gruppe = null) {
  return ALLE_ARTEN.filter((a) => BIB[a].bereich === bereich && (!gruppe || BIB[a].gruppe === gruppe));
}

export const hatArt = (art) => Object.prototype.hasOwnProperty.call(BIB, art);

// ---------- Bild für Kacheln (SVG) ----------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/// SVG-Bild eines Zeichens (ganzes <svg>, Strichfarbe currentColor), für Kacheln und Knöpfe
export function symbolSvg(art, klasse = 'symbol') {
  const d = BIB[art];
  if (!d) return '';
  const [x0, y0, x1, y1] = d.kasten;
  const b = Math.max(x1 - x0, y1 - y0, 0.3) * 1.12;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const s = 24 / b;
  const X = (x) => rund(12 + (x - mx) * s), Y = (y) => rund(12 + (y - my) * s);
  const zug = (f, ab) => { let p = ''; for (let i = ab; i + 1 < f.length; i += 2) p += (i === ab ? 'M' : 'L') + X(f[i]) + ' ' + Y(f[i + 1]); return p; };
  let innen = '';
  for (const f of d.formen) {
    switch (f[0]) {
      case 'l': innen += `<path d="${zug(f, 1)}"/>`; break;
      case 'd': innen += `<path d="${zug(f, 1)}" stroke-dasharray="1.6 1.6"/>`; break;
      case 'L': innen += `<path d="${zug(f, 2)}" stroke-width="${rund(1.3 * Math.min(f[1], 2))}" stroke-linecap="butt"/>`; break;
      case 'g': innen += `<path d="${zug(f, 1)}Z"/>`; break;
      case 'f': innen += `<path d="${zug(f, 1)}Z" fill="currentColor"/>`; break;
      case 'k': innen += `<circle cx="${X(f[1])}" cy="${Y(f[2])}" r="${rund(f[3] * s)}"/>`; break;
      case 'kf': innen += `<circle cx="${X(f[1])}" cy="${Y(f[2])}" r="${rund(f[3] * s)}" fill="currentColor"/>`; break;
      case 'b': {
        const r = f[3], a0 = f[4] * GRAD, a1 = f[5] * GRAD;
        const gross = (f[5] - f[4]) > 180 ? 1 : 0;
        innen += `<path d="M${X(f[1] + r * Math.cos(a0))} ${Y(f[2] + r * Math.sin(a0))}A${rund(r * s)} ${rund(r * s)} 0 ${gross} 1 ${X(f[1] + r * Math.cos(a1))} ${Y(f[2] + r * Math.sin(a1))}"/>`;
        break;
      }
      case 't':
        innen += `<text x="${X(f[1])}" y="${Y(f[2])}" font-size="${rund(f[4] * s)}" text-anchor="middle" dominant-baseline="central" fill="currentColor" stroke="none" font-weight="600">${esc(f[3])}</text>`;
        break;
      default: break;
    }
  }
  return `<svg class="${klasse}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${innen}</svg>`;
}
