// hilfe-motive.js – Bildmotive der Hilfe: je Werkzeug eine kleine, leichte Animation (reine Daten, ohne DOM).
// Ein Motiv besteht aus `svg` (Standbild in einer Fläche von 120 × 72; so sieht es auch bei „weniger Bewegung“ aus)
// und `spuren` (Zeitverläufe einzelner Elemente, die hilfe-animation.js mit der Web-Animations-Schnittstelle abspielt).
// Eine Spur: { w: Kennung (data-s), e: Eigenschaft, k: [[Zeitpunkt 0…1, Wert], …], leicht?: true }.
// Zuordnung: motivFuer(def) wählt das Motiv zu einem Werkzeug oder einer Aktion – erst `def.hilfeAnimation`,
// dann die Kennung, dann ein Muster im Namen (damit Werkzeuge anderer Pakete ohne Zutun ein Bild bekommen),
// sonst das allgemeine Standbild.
// Farben und Strichstärken stehen in css/einfuehrung.css (Klassen ha-…), nicht hier.

// MARK: Bausteine

const f = (z) => Math.round(z * 10) / 10;

/// Pfad, der sich zeichnen lässt (Länge auf 1 normiert; die Spur 'strokeDashoffset' fährt von 1 auf 0)
const zug = (w, d, klasse = 'ha-l') => `<path data-s="${w}" class="${klasse} ha-zug" pathLength="1" d="${d}"/>`;
/// einfacher Pfad
const pfad = (d, klasse = 'ha-l', ex = '') => `<path class="${klasse}" d="${d}" ${ex}/>`;
/// Kreis als Pfad (pathLength gilt dann überall gleich)
const kreisD = (cx, cy, r) => `M${f(cx + r)} ${cy}a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0`;
const punkt = (w, x, y, r = 2.6, klasse = 'ha-fa') =>
  `<circle data-s="${w}" class="${klasse}" cx="${x}" cy="${y}" r="${r}" style="transform-origin:${x}px ${y}px"/>`;
const text = (w, x, y, s, klasse = 'ha-text') => `<text data-s="${w}" class="${klasse}" x="${x}" y="${y}">${s}</text>`;
const gruppe = (w, inhalt, ex = '') => `<g data-s="${w}" ${ex}>${inhalt}</g>`;

/// Hand (Berührungspunkt) oder Stiftspitze, die auf einem Pfad läuft (CSS offset-path; Standbild am Ende)
const hand = (w, d) =>
  `<g data-s="${w}" class="ha-hand" style="offset-path:path('${d}');offset-distance:100%">` +
  '<circle class="ha-ring" r="6.5"/><circle class="ha-fa" r="2.4"/></g>';
const stiftSpitze = (w, d, marker = false) =>
  `<g data-s="${w}" class="ha-hand" style="offset-path:path('${d}');offset-distance:100%">` +
  (marker ? '<path class="ha-fa" d="M0 0L5-4 14-13 10-17 1-8Z"/>' : '<path class="ha-fa" d="M0 0L3.2-3.2 12-12 9-15 0-6Z"/>') +
  '</g>';

const S = (w, e, k) => ({ w, e, k });
/// zeichnen von a bis b
const zeich = (w, a, b) => [
  S(w, 'strokeDashoffset', [[0, 1], [a, 1], [b, 0], [1, 0]]),
  S(w, 'opacity', [[0, 0], [a, 0], [Math.round((a + 0.001) * 1000) / 1000, 1], [1, 1]]),
];
/// einblenden (a → b)
const ein = (w, a, b) => [S(w, 'opacity', [[0, 0], [a, 0], [b, 1], [1, 1]])];
/// ausblenden (a → b)
const aus = (w, a, b) => [S(w, 'opacity', [[0, 1], [a, 1], [b, 0], [1, 0]])];
/// aufpoppen: einblenden und von klein auf Größe
const pop = (w, a, b) => [
  S(w, 'opacity', [[0, 0], [a, 0], [b, 1], [1, 1]]),
  S(w, 'transform', [[0, 'scale(0.2)'], [a, 'scale(0.2)'], [b, 'scale(1)'], [1, 'scale(1)']]),
];
/// Hand oder Spitze läuft den Pfad entlang
const bahn = (w, a, b) => [
  S(w, 'offsetDistance', [[0, '0%'], [a, '0%'], [b, '100%'], [1, '100%']]),
  S(w, 'opacity', [[0, 0], [a, 0], [Math.round((a + 0.001) * 1000) / 1000, 1], [1, 1]]),
];
/// verschieben: Start versetzt, Ziel = Standbild
const schiebe = (w, a, b, dx, dy) => [S(w, 'transform', [[0, `translate(${dx}px,${dy}px)`], [a, `translate(${dx}px,${dy}px)`], [b, 'translate(0px,0px)'], [1, 'translate(0px,0px)']])];
/// drehen: Start gedreht, Ziel = Standbild (Drehpunkt steht im style des Elements)
const dreh = (w, a, b, grad) => [S(w, 'transform', [[0, `rotate(${grad}deg)`], [a, `rotate(${grad}deg)`], [b, 'rotate(0deg)'], [1, 'rotate(0deg)']])];
/// ganze Folge von Werten (Zeitpunkt, Wert) für eine Eigenschaft
const folge = (w, e, k) => [S(w, e, k)];

const mehr = (...listen) => listen.flat();

// MARK: Motive

function sinusD(x0, x1, y0, amp, perioden, schritte = 24) {
  let d = '';
  for (let i = 0; i <= schritte; i++) {
    const x = x0 + (x1 - x0) * i / schritte;
    const y = y0 - amp * Math.sin(2 * Math.PI * perioden * i / schritte);
    d += (i ? 'L' : 'M') + f(x) + ' ' + f(y);
  }
  return d;
}

function parabelD(x0, x1, yMitte, schritte = 20) {
  let d = '';
  for (let i = 0; i <= schritte; i++) {
    const x = x0 + (x1 - x0) * i / schritte;
    const u = (i / schritte) * 2 - 1;             // −1 … 1
    const y = yMitte + 24 - 40 * u * u;
    d += (i ? 'L' : 'M') + f(x) + ' ' + f(y);
  }
  return d;
}

function skala(x0, x1, y, schritt, hoehe, nachUnten = true) {
  let d = '';
  let n = 0;
  for (let x = x0; x <= x1 + 0.1; x += schritt, n++) {
    const h = n % 5 === 0 ? hoehe : hoehe * 0.6;
    d += `M${f(x)} ${y}v${nachUnten ? h : -h}`;
  }
  return d;
}

const KURVE = 'M12 50C26 14 44 62 62 34S96 22 108 30';
const MARKER = 'M14 38C40 32 70 44 106 36';
const LASER = 'M18 52C38 18 66 62 102 22';

export const MOTIVE = {
  // Zeichnen
  stift: {
    svg: zug('s1', KURVE, 'ha-l ha-dick') + stiftSpitze('h1', KURVE),
    spuren: mehr(zeich('s1', 0.05, 0.62), bahn('h1', 0.05, 0.62)),
  },
  marker: {
    svg: pfad('M14 56H106M14 62H80', 'ha-g') + zug('s1', MARKER, 'ha-marker') + stiftSpitze('h1', MARKER, true),
    spuren: mehr(zeich('s1', 0.05, 0.6), bahn('h1', 0.05, 0.6)),
  },
  radierer: {
    svg: pfad('M12 20q8-8 16 0t16 0t16 0t16 0t16 0', 'ha-l', 'data-s="z1"') +
      pfad('M12 36q8-8 16 0t16 0t16 0t16 0t16 0', 'ha-l', 'data-s="z2"') +
      pfad('M12 52q8-8 16 0t16 0t16 0t16 0t16 0', 'ha-l', 'data-s="z3"') +
      '<g data-s="r"><rect class="ha-gummi" x="10" y="8" width="22" height="16" rx="4"/><path class="ha-g" d="M10 17h22"/></g>',
    spuren: mehr(
      folge('r', 'transform', [[0, 'translate(0px,0px)'], [0.08, 'translate(0px,0px)'], [0.28, 'translate(78px,0px)'], [0.36, 'translate(78px,16px)'],
        [0.56, 'translate(0px,16px)'], [0.64, 'translate(0px,32px)'], [0.84, 'translate(78px,32px)'], [1, 'translate(78px,32px)']]),
      aus('z1', 0.12, 0.26), aus('z2', 0.4, 0.54), aus('z3', 0.68, 0.82)),
  },
  auswahl: {
    svg: gruppe('v', '<rect class="ha-l" x="22" y="26" width="34" height="24" rx="3"/>' +
      '<rect data-s="rahmen" class="ha-a ha-strich" x="17" y="21" width="44" height="34" rx="2"/>') +
      gruppe('c', '<path class="ha-zeiger" d="M0 0L11 4L6.5 6L5 11Z" transform="translate(44 36)"/>'),
    spuren: mehr(ein('rahmen', 0.14, 0.22),
      schiebe('v', 0.4, 0.72, -34, 0), schiebe('c', 0.4, 0.72, -34, 0)),
  },
  hand: {
    svg: gruppe('gitter', pfad('M-20 18H140M-20 36H140M-20 54H140M20 -20V92M50 -20V92M80 -20V92M110 -20V92', 'ha-g') +
      '<path class="ha-l" d="M44 46L62 22L80 46Z"/>') +
      '<g data-s="h" class="ha-hand" transform="translate(60 40)"><circle class="ha-ring" r="6.5"/><circle class="ha-fa" r="2.4"/></g>',
    spuren: mehr(schiebe('gitter', 0.1, 0.55, 24, 12), schiebe('h', 0.1, 0.55, 0, 0)),
  },

  // Instrumente
  geodreieck: {
    svg: gruppe('t', '<path class="ha-glas" d="M34 58H90L34 14Z"/>' + `<path class="ha-g" d="${skala(40, 86, 58, 6, 6, false)}"/>` +
      '<g class="ha-hand" transform="translate(52 40)"><circle class="ha-ring" r="6.5"/><circle class="ha-fa" r="2.4"/></g>',
      'style="transform-origin:34px 58px"') + zug('l1', 'M22 58H108', 'ha-a'),
    spuren: mehr(dreh('t', 0.05, 0.4, 34), zeich('l1', 0.5, 0.82)),
  },
  lineal: {
    svg: gruppe('t', '<rect class="ha-glas" x="8" y="30" width="104" height="14" rx="2"/>' + `<path class="ha-g" d="${skala(14, 106, 30, 6, 7)}"/>` +
      '<g class="ha-hand" transform="translate(30 37)"><circle class="ha-ring" r="6.5"/><circle class="ha-fa" r="2.4"/></g>',
      'style="transform-origin:60px 37px"') + zug('l1', 'M14 28H106', 'ha-a'),
    spuren: mehr(dreh('t', 0.05, 0.4, -16), zeich('l1', 0.5, 0.82)),
  },
  winkelmesser: {
    svg: gruppe('t', '<path class="ha-glas" d="M12 58a48 48 0 0 1 96 0Z"/>' +
      `<path class="ha-g" d="M60 58l-33-24M60 58l-17-37M60 58l0-42M60 58l17-37M60 58l33-24"/>` + '<circle class="ha-fa" cx="60" cy="58" r="2"/>',
      'style="transform-origin:60px 58px"') + zug('r1', 'M60 58L104 30', 'ha-a'),
    spuren: mehr(dreh('t', 0.05, 0.4, 28), zeich('r1', 0.5, 0.8)),
  },
  zirkel: {
    svg: zug('k1', kreisD(60, 38, 24), 'ha-a') +
      gruppe('arm', '<path class="ha-l" d="M60 38L84 38"/><circle class="ha-fa" cx="84" cy="38" r="3"/>', 'style="transform-origin:60px 38px"') +
      '<circle class="ha-l ha-fl" cx="60" cy="38" r="3.4"/>',
    spuren: mehr(zeich('k1', 0.1, 0.75),
      folge('arm', 'transform', [[0, 'rotate(0deg)'], [0.1, 'rotate(0deg)'], [0.75, 'rotate(360deg)'], [1, 'rotate(360deg)']])),
  },

  // Konstruieren
  punkt: {
    svg: punkt('p1', 28, 46, 3) + punkt('p2', 62, 20, 3) + punkt('p3', 94, 44, 3) +
      text('b1', 33, 58, 'A') + text('b2', 67, 16, 'B') + text('b3', 99, 58, 'C'),
    spuren: mehr(pop('p1', 0.1, 0.2), ein('b1', 0.18, 0.24), pop('p2', 0.34, 0.44), ein('b2', 0.42, 0.48),
      pop('p3', 0.58, 0.68), ein('b3', 0.66, 0.72)),
  },
  linie: {
    svg: zug('s1', 'M24 52L96 22') + punkt('p1', 24, 52, 3) + punkt('p2', 96, 22, 3) + hand('h1', 'M24 52L96 22'),
    spuren: mehr(ein('p1', 0.05, 0.1), zeich('s1', 0.14, 0.6), bahn('h1', 0.14, 0.6), pop('p2', 0.6, 0.68)),
  },
  gerade: {
    svg: zug('s1', 'M8 56L112 16') + punkt('p1', 36, 45.2, 3) + punkt('p2', 84, 26.8, 3) + hand('h1', 'M8 56L112 16'),
    spuren: mehr(ein('p1', 0.05, 0.1), pop('p2', 0.12, 0.2), zeich('s1', 0.28, 0.7), bahn('h1', 0.28, 0.7)),
  },
  halbgerade: {
    svg: zug('s1', 'M26 52L114 20') + pfad('M106.1 27.6L114 20L103.1 19.2') +
      punkt('p1', 26, 52, 3) + punkt('p2', 70, 36, 3) + hand('h1', 'M26 52L114 20'),
    spuren: mehr(ein('p1', 0.05, 0.1), pop('p2', 0.12, 0.2), zeich('s1', 0.28, 0.7), bahn('h1', 0.28, 0.7)),
  },
  polygon: {
    svg: zug('s1', 'M22 56L60 14L98 56Z') + punkt('p1', 22, 56) + punkt('p2', 60, 14) + punkt('p3', 98, 56) + hand('h1', 'M22 56L60 14L98 56Z'),
    spuren: mehr(zeich('s1', 0.08, 0.72), bahn('h1', 0.08, 0.72), pop('p1', 0.06, 0.12), pop('p2', 0.28, 0.34), pop('p3', 0.5, 0.56)),
  },
  kreis: {
    svg: zug('k1', kreisD(60, 38, 25), 'ha-l') + gruppe('arm', '<path class="ha-a" d="M60 38L85 38"/>', 'style="transform-origin:60px 38px"') + punkt('m', 60, 38, 3),
    spuren: mehr(zeich('k1', 0.12, 0.76),
      folge('arm', 'transform', [[0, 'rotate(0deg)'], [0.12, 'rotate(0deg)'], [0.76, 'rotate(360deg)'], [1, 'rotate(360deg)']])),
  },
  bogen: {
    svg: zug('k1', 'M26 52A38 38 0 0 1 94 52') + punkt('p1', 26, 52) + punkt('p2', 94, 52) + hand('h1', 'M26 52A38 38 0 0 1 94 52'),
    spuren: mehr(zeich('k1', 0.12, 0.7), bahn('h1', 0.12, 0.7)),
  },
  ellipse: {
    svg: zug('k1', 'M20 38a40 22 0 1 1 80 0a40 22 0 1 1 -80 0') + punkt('m', 60, 38, 2.4),
    spuren: mehr(zeich('k1', 0.1, 0.75), pop('m', 0.05, 0.1)),
  },
  rechteck: {
    svg: zug('s1', 'M24 18H96V54H24Z') + hand('h1', 'M24 18H96V54H24Z'),
    spuren: mehr(zeich('s1', 0.1, 0.7), bahn('h1', 0.1, 0.7)),
  },
  winkel: {
    svg: zug('r1', 'M30 56H104') + zug('r2', 'M30 56L88 16') + zug('b1', 'M60 56A30 30 0 0 0 54.7 38.9', 'ha-a') +
      punkt('m', 30, 56, 2.6) + text('b', 64, 49, 'α', 'ha-text ha-akzenttext'),
    spuren: mehr(zeich('r1', 0.06, 0.28), zeich('r2', 0.3, 0.52), zeich('b1', 0.58, 0.72), ein('b', 0.7, 0.78)),
  },
  mittelsenkrechte: {
    svg: zug('s1', 'M20 52H100') + zug('s2', 'M60 8V66', 'ha-a') + punkt('a', 20, 52, 2.4) + punkt('b', 100, 52, 2.4) + punkt('m', 60, 52, 2.4) +
      pfad('M60 46H54V52', 'ha-g'),
    spuren: mehr(zeich('s1', 0.05, 0.3), pop('m', 0.34, 0.42), zeich('s2', 0.46, 0.8)),
  },
  mittelpunkt: {
    svg: zug('s1', 'M20 46H100') + punkt('a', 20, 46, 2.4) + punkt('b', 100, 46, 2.4) + punkt('m', 60, 46, 3.4) + pfad('M40 40v12M80 40v12', 'ha-g'),
    spuren: mehr(zeich('s1', 0.05, 0.4), pop('m', 0.5, 0.62)),
  },
  lot: {
    svg: zug('s1', 'M12 52H108') + punkt('p', 78, 16, 3) + zug('s2', 'M78 16V52', 'ha-a') + pfad('M78 46H72V52', 'ha-g'),
    spuren: mehr(zeich('s1', 0.05, 0.3), pop('p', 0.34, 0.42), zeich('s2', 0.5, 0.8)),
  },
  parallele: {
    svg: zug('s1', 'M12 50L108 36') + punkt('p', 60, 22, 3) + zug('s2', 'M12 29L108 15', 'ha-a'),
    spuren: mehr(zeich('s1', 0.05, 0.3), pop('p', 0.34, 0.42), zeich('s2', 0.5, 0.82)),
  },
  winkelhalbierende: {
    svg: zug('r1', 'M30 56H104') + zug('r2', 'M30 56L88 16') + zug('h', 'M30 56L96.8 35.2', 'ha-a') +
      zug('b1', 'M60 56A30 30 0 0 0 54.7 38.9', 'ha-g'),
    spuren: mehr(zeich('r1', 0.05, 0.25), zeich('r2', 0.27, 0.47), zeich('b1', 0.5, 0.6), zeich('h', 0.64, 0.9)),
  },
  tangente: {
    svg: zug('k1', kreisD(60, 40, 22)) + punkt('p', 76.9, 25.9, 3) + zug('s1', 'M57.6 2.9L96.2 48.9', 'ha-a') + pfad('M60 40L76.9 25.9', 'ha-g'),
    spuren: mehr(zeich('k1', 0.05, 0.4), pop('p', 0.44, 0.52), zeich('s1', 0.58, 0.86)),
  },
  masse: {
    svg: zug('s1', 'M22 54H98') + pfad('M22 50v8M98 50v8', 'ha-l') + zug('m1', 'M22 30H98', 'ha-a') + pfad('M22 24v12M98 24v12', 'ha-a') +
      text('t', 46, 25, '5 cm', 'ha-text ha-akzenttext'),
    spuren: mehr(zeich('s1', 0.05, 0.3), zeich('m1', 0.36, 0.62), ein('t', 0.62, 0.72)),
  },
  hilfslinien: {
    svg: pfad('M12 20H108M12 40H108M12 58H108', 'ha-a ha-strich', 'data-s="h"') + '<path class="ha-l" d="M30 62L60 12L90 62Z"/>',
    spuren: aus('h', 0.3, 0.55),
  },

  // Beschriften
  text: {
    svg: text('w1', 18, 34, 'ABC', 'ha-text ha-gross') + text('w2', 62, 34, '123', 'ha-text ha-gross') +
      '<rect data-s="c" class="ha-fa" x="104" y="18" width="2.4" height="22"/>',
    spuren: mehr(ein('w1', 0.1, 0.2), ein('w2', 0.4, 0.5),
      folge('c', 'opacity', [[0, 1], [0.1, 0], [0.2, 1], [0.3, 0], [0.4, 1], [0.5, 0], [0.6, 1], [0.7, 0], [0.8, 1], [1, 1]])),
  },
  formel: {
    svg: text('w1', 14, 40, 'a² + b² = c²', 'ha-text ha-gross'),
    spuren: mehr(ein('w1', 0.1, 0.5)),
  },
  pfeil: {
    svg: zug('s1', 'M16 54L96 22', 'ha-l ha-dick') + pfad('M87.1 32L96 22L82.7 20.8', 'ha-l ha-dick', 'data-s="spitze"') + hand('h1', 'M16 54L96 22'),
    spuren: mehr(zeich('s1', 0.08, 0.6), bahn('h1', 0.08, 0.6), ein('spitze', 0.58, 0.66)),
  },
  stempel: {
    svg: '<g data-s="s" style="transform-origin:60px 38px"><circle class="ha-l ha-fl" cx="60" cy="38" r="17"/>' + text('n', 54.5, 44, '1', 'ha-text ha-gross') + '</g>',
    spuren: mehr(
      folge('s', 'transform', [[0, 'scale(1.8)'], [0.15, 'scale(1.8)'], [0.3, 'scale(1)'], [1, 'scale(1)']]),
      ein('s', 0.15, 0.3)),
  },
  bild: {
    svg: gruppe('b', '<rect class="ha-l ha-fl" x="26" y="14" width="68" height="44" rx="3"/><circle class="ha-fa" cx="44" cy="28" r="5"/>' +
      '<path class="ha-l" d="M26 52L50 36L64 46L76 38L94 52"/>'),
    spuren: mehr(schiebe('b', 0.1, 0.4, 0, -34), ein('b', 0.1, 0.25)),
  },

  // Darstellen
  vektor: {
    svg: zug('s1', 'M24 54L92 20', 'ha-l ha-dick') + pfad('M83.8 30.3L92 20L78.8 20.5', 'ha-l ha-dick', 'data-s="spitze"') +
      pfad('M24 54H92V20', 'ha-g ha-strich', 'data-s="k"') + text('b', 56, 32, 'a', 'ha-text ha-akzenttext'),
    spuren: mehr(zeich('s1', 0.08, 0.55), ein('spitze', 0.52, 0.6), ein('k', 0.62, 0.74), ein('b', 0.72, 0.8)),
  },
  zeiger: {
    svg: '<circle class="ha-g ha-strich" cx="60" cy="38" r="26"/>' +
      gruppe('arm', '<path class="ha-l ha-dick" d="M60 38L82 22"/><path class="ha-l ha-dick" d="M76 32.5L82 22L70.2 24.5"/>', 'style="transform-origin:60px 38px"') +
      '<circle class="ha-fa" cx="60" cy="38" r="3"/>',
    spuren: folge('arm', 'transform', [[0, 'rotate(0deg)'], [0.08, 'rotate(0deg)'], [0.8, 'rotate(-360deg)'], [1, 'rotate(-360deg)']]),
  },
  diagramm: {
    svg: pfad('M14 8V64H110M14 36H108', 'ha-l') + zug('s1', sinusD(14, 108, 36, 20, 1.5), 'ha-a ha-dick'),
    spuren: zeich('s1', 0.08, 0.7),
  },
  graph: {
    svg: pfad('M8 48H112M60 6V66', 'ha-l') + zug('s1', parabelD(24, 96, 22), 'ha-a ha-dick') + punkt('p', 60, 46, 3.2),
    spuren: mehr(zeich('s1', 0.08, 0.6), pop('p', 0.66, 0.76)),
  },
  rechner: {
    svg: '<rect class="ha-l ha-fl" x="38" y="8" width="44" height="58" rx="4"/><rect class="ha-g" x="43" y="13" width="34" height="11" rx="2"/>' +
      text('d', 62, 22, '42', 'ha-text ha-rechts') +
      [0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect data-s="t${r}${c}" class="ha-fa ha-taste" x="${44 + c * 11}" y="${30 + r * 11}" width="8" height="8" rx="2"/>`).join('')).join(''),
    spuren: mehr(ein('d', 0.55, 0.62),
      folge('t00', 'opacity', [[0, 0.35], [0.1, 0.35], [0.15, 1], [0.25, 0.35], [1, 0.35]]),
      folge('t12', 'opacity', [[0, 0.35], [0.25, 0.35], [0.3, 1], [0.4, 0.35], [1, 0.35]]),
      folge('t21', 'opacity', [[0, 0.35], [0.4, 0.35], [0.45, 1], [0.55, 0.35], [1, 0.35]])),
  },
  koerper: {
    svg: gruppe('w', '<path class="ha-l" d="M60 10L90 27V55L60 72 30 55V27Z" transform="translate(0 -6)"/>' +
      '<path class="ha-glas" d="M60 10L90 27L60 44L30 27Z" transform="translate(0 -6)"/><path class="ha-l" d="M60 38V66" />', 'style="transform-origin:60px 36px"'),
    spuren: folge('w', 'transform', [[0, 'rotate(0deg)'], [0.1, 'rotate(0deg)'], [0.8, 'rotate(120deg)'], [1, 'rotate(120deg)']]),
  },

  // Präsentieren und Weiteres
  laser: {
    svg: zug('s1', LASER, 'ha-laser') + '<g data-s="h1" class="ha-hand" style="offset-path:path(\'' + LASER + '\');offset-distance:100%"><circle class="ha-laserring" r="7"/><circle class="ha-laserpunkt" r="3"/></g>',
    spuren: mehr(zeich('s1', 0.05, 0.6), bahn('h1', 0.05, 0.6), aus('s1', 0.62, 0.9)),
  },
  spotlight: {
    svg: '<path class="ha-l" d="M20 20H100M20 36H100M20 52H72"/>' +
      '<path data-s="d" class="ha-dunkel" fill-rule="evenodd" d="M-200 -200H320V272H-200Z' + kreisD(60, 38, 22) + '"/>',
    spuren: folge('d', 'transform', [[0, 'translate(-34px,-8px)'], [0.1, 'translate(-34px,-8px)'], [0.45, 'translate(30px,6px)'], [0.8, 'translate(0px,0px)'], [1, 'translate(0px,0px)']]),
  },
  abdecken: {
    svg: '<path class="ha-l" d="M20 14H100M20 28H100M20 42H100M20 56H80"/>' +
      '<rect data-s="d" class="ha-deckel" x="10" y="35" width="100" height="34" rx="3"/>',
    spuren: folge('d', 'transform', [[0, 'translate(0px,-30px)'], [0.15, 'translate(0px,-30px)'], [0.4, 'translate(0px,0px)'], [0.6, 'translate(0px,0px)'], [0.85, 'translate(0px,36px)'], [1, 'translate(0px,36px)']]),
  },
  zeigen: {
    svg: pfad('M16 20H62M16 34H52M16 48H58', 'ha-g') + '<circle data-s="w" class="ha-ring" cx="84" cy="40" r="12" style="transform-origin:84px 40px"/>' +
      '<g data-s="h" class="ha-hand"><circle class="ha-fa" cx="84" cy="40" r="3.4"/></g>',
    spuren: mehr(
      folge('h', 'transform', [[0, 'translate(-52px,-8px)'], [0.1, 'translate(-52px,-8px)'], [0.4, 'translate(0px,0px)'], [1, 'translate(0px,0px)']]),
      folge('w', 'transform', [[0, 'scale(0.3)'], [0.4, 'scale(0.3)'], [0.65, 'scale(1.3)'], [0.9, 'scale(0.3)'], [1, 'scale(0.3)']]),
      folge('w', 'opacity', [[0, 0], [0.4, 0], [0.5, 1], [0.9, 0], [1, 0]])),
  },
  lupe: {
    svg: pfad('M14 22H106M14 36H106M14 50H106', 'ha-g') +
      gruppe('l', '<circle class="ha-glas" cx="60" cy="34" r="17"/><path class="ha-l ha-dick" d="M72 46L88 62"/><path class="ha-l" d="M52 34H68M60 26V42"/>'),
    spuren: schiebe('l', 0.15, 0.6, -36, 8),
  },
  stoppuhr: {
    svg: '<rect class="ha-l" x="54" y="4" width="12" height="6" rx="2"/><circle class="ha-l ha-fl" cx="60" cy="40" r="26"/>' +
      pfad('M60 18v5M82 40h-5M60 62v-5M38 40h5', 'ha-g') +
      gruppe('z', '<path class="ha-a ha-dick" d="M60 40V22"/>', 'style="transform-origin:60px 40px"') + '<circle class="ha-fa" cx="60" cy="40" r="3"/>',
    spuren: folge('z', 'transform', [[0, 'rotate(0deg)'], [0.1, 'rotate(0deg)'], [0.9, 'rotate(360deg)'], [1, 'rotate(360deg)']]),
  },
  pdf: {
    svg: gruppe('b', '<path class="ha-l ha-fl" d="M38 8H72L86 22V64H38Z"/><path class="ha-l" d="M72 8V22H86"/>' + text('t', 46, 46, 'PDF', 'ha-text ha-akzenttext')),
    spuren: mehr(schiebe('b', 0.1, 0.45, 0, -40), ein('b', 0.1, 0.25)),
  },
  datei: {
    svg: gruppe('b', '<path class="ha-l ha-fl" d="M38 8H72L86 22V64H38Z"/><path class="ha-l" d="M72 8V22H86"/>') +
      gruppe('p', '<path class="ha-a ha-dick" d="M62 30V52M53 44L62 53L71 44"/>'),
    spuren: schiebe('p', 0.15, 0.5, 0, -14),
  },

  // allgemeines Standbild: Tafel mit Linien; das Symbol des Werkzeugs setzt hilfe-animation.js darüber
  // Vorlagen: Kachel antippen → Drehstrom-Stern erscheint (drei Zeiger um 120° versetzt)
  vorlagen: {
    svg: [0, 1].map((r) => [0, 1].map((c) => `<rect class="ha-g ha-fl" x="${10 + c * 22}" y="${12 + r * 26}" width="18" height="22" rx="3"/>`).join('')).join('') +
      '<rect data-s="wahl" class="ha-a ha-strich" x="8" y="10" width="22" height="26" rx="4"/>' +
      zug('z1', 'M86 38L110 38', 'ha-a ha-dick') + zug('z2', 'M86 38L74 17.2', 'ha-a ha-dick') + zug('z3', 'M86 38L74 58.8', 'ha-a ha-dick') +
      '<circle class="ha-fa" cx="86" cy="38" r="2.6"/>',
    spuren: mehr(pop('wahl', 0.08, 0.2), zeich('z1', 0.28, 0.45), zeich('z2', 0.42, 0.59), zeich('z3', 0.56, 0.73)),
  },
  allgemein: {
    svg: pfad('M14 20H70M14 34H56M14 48H64', 'ha-g'),
    spuren: [],
  },
};

// MARK: Zuordnung

/// feste Zuordnung Kennung → Motiv (Werkzeuge und Aktionen der Grundausstattung)
const DIREKT = {
  stift: 'stift', marker: 'marker', radierer: 'radierer', auswahl: 'auswahl', hand: 'hand',
  geodreieck: 'geodreieck', geodreieck2: 'geodreieck', lineal: 'lineal', winkelmesser: 'winkelmesser', zirkel: 'zirkel',
  vieleckn: 'polygon', winkelzeichnen: 'winkel', schraffur: 'rechteck', mechanik: 'stempel', symbolbib: 'vorlagen',
  punkt: 'punkt', strecke: 'linie', gerade: 'gerade', halbgerade: 'halbgerade', polygon: 'polygon', kreis: 'kreis',
  bogen: 'bogen', ellipse: 'ellipse', rechteck: 'rechteck', winkel: 'winkel', mittelpunkt: 'mittelpunkt',
  mittelsenkrechte: 'mittelsenkrechte', lot: 'lot', parallele: 'parallele', winkelhalbierende: 'winkelhalbierende',
  tangente: 'tangente', masse: 'masse', hilfslinienAus: 'hilfslinien', text: 'text', formel: 'formel', pfeil: 'pfeil',
  stempel: 'stempel', schaltzeichen: 'stempel', bildEinfuegen: 'bild', vektor: 'vektor', zeiger: 'zeiger', rotation: 'zeiger', diagramm: 'diagramm',
  dateiSichern: 'datei', dateiOeffnen: 'datei', exportieren: 'datei', vorlagen: 'vorlagen', meineApps: 'vorlagen', tafelWahl: 'vorlagen', achsenkreuz: 'graph', ablauf: 'hilfslinien',
};

/// Muster im Namen für Werkzeuge anderer Pakete (Reihenfolge zählt)
const MUSTER = [
  [/laser/i, 'laser'],
  [/spot|scheinwerfer|fokus/i, 'spotlight'],
  [/abdeck|verdeck|vorhang|blende|aufdeck/i, 'abdecken'],
  [/stopp|uhr|timer|zeitgeber|countdown/i, 'stoppuhr'],
  [/pdf/i, 'pdf'],
  [/lupe|vergroesser|vergrößer/i, 'lupe'],
  [/zeigen|zeigefinger|pointer/i, 'zeigen'],
  [/rechner|taschenrechner/i, 'rechner'],
  [/koerper|körper|wuerfel|würfel|3d|raum/i, 'koerper'],
  [/graph|funktion/i, 'graph'],
  [/diagramm|kurve|plot/i, 'diagramm'],
  [/bild|foto|import|einfuegen/i, 'bild'],
];

/// Name des Motivs zu einem Werkzeug oder einer Aktion (`def.hilfeAnimation` hat Vorrang)
export function motivFuer(def) {
  if (!def) return 'allgemein';
  if (def.hilfeAnimation && MOTIVE[def.hilfeAnimation]) return def.hilfeAnimation;
  const id = String(def.id || '');
  if (Object.prototype.hasOwnProperty.call(DIREKT, id)) return DIREKT[id];
  for (const [re, name] of MUSTER) if (re.test(id)) return name;
  return 'allgemein';
}

/// Länge einer Schleife in Millisekunden
export const SCHLEIFE_MS = 4200;
