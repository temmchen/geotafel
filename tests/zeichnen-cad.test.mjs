// zeichnen-cad.test.mjs – Symbolbibliothek (Elektrotechnik, Mechanik), Polar-Eingabe, regelmäßiges Vieleck, Flächen
// für die Schraffur, Typ Mechanik, Führung für die Parallelverschiebung und die einfache Formeleingabe.
import { run, check, near } from './harness.mjs';
import { BIB, GRUPPEN, ALLE_ARTEN, artenIn, hatArt, symbolSvg } from '../js/kern/symbolbib.js';
import { polarPunkt, polarWerte, liesPolar } from '../js/kern/polar.js';
import { regelVieleck, vieleckSeite } from '../js/kern/konstruktion.js';
import { istFlaeche, punktInFlaeche, flaechenInhalt, flaecheBei } from '../js/kern/flaeche.js';
import { grenzen, treffer, verschoben, fangPunkte } from '../js/modell/objekte.js';
import '../js/modell/typen-geo.js';
import { SCHALT_STUFEN, anschluesse, schaltKasten, passendeGroesse } from '../js/modell/typen-schaltzeichen.js';
import { MECH_STRECKEN, mechanikHoehe } from '../js/modell/typen-mechanik.js';
import { fuehrung, geoKanten, geoMasse } from '../js/kern/instrument-geometrie.js';
import { einfachZuLatex, EINFACH_KNOEPFE, fuegeEinfachEin, einfachTabZiel } from '../js/kern/formel-einfach.js';
import { KNOEPFE, vorbereiteLatex } from '../js/kern/formelsatz.js';
import { BEREICHE } from '../js/sprachen/liste.js';

const texte = (sp) => Object.assign({}, ...BEREICHE.map((b) => b[sp]));

run('Symbolbibliothek: Vollständigkeit', () => {
  const noetig = ['batterie', 'batterieMehr', 'wattmeter', 'wattmeterVier', 'generator', 'generatorAC', 'generatorDC', 'generator3',
    'wechselspannungsquelle', 'gleichspannungsquelle', 'spannungsquelle', 'stromquelle', 'widerstand', 'potentiometer', 'spule',
    'kondensator', 'elko', 'transformator', 'diode', 'led', 'zdiode', 'npn', 'pnp', 'nmos', 'pmos', 'thyristor', 'triac',
    'operationsverstaerker', 'schalter', 'oeffner', 'wechsler', 'taster', 'relais', 'voltmeter', 'amperemeter', 'ohmmeter',
    'oszilloskop', 'lampe', 'motor', 'motor3', 'sicherung', 'erde', 'masse', 'und', 'oder', 'nicht', 'nand', 'nor', 'xor',
    'festlager', 'loslager', 'einspannung', 'gelenk', 'momentLinks', 'momentRechts', 'kraeftepaar', 'schwerpunkt',
    'rolleFest', 'rolleLose', 'kiste', 'wagen', 'keil', 'achsenXY'];
  for (const a of noetig) check(hatArt(a), a + ' vorhanden');
  check(artenIn('et').length >= 80 && artenIn('mech').length >= 24, 'mindestens 80 Schaltzeichen und 24 Mechanik-Zeichen');
  check(new Set(ALLE_ARTEN).size === ALLE_ARTEN.length, 'keine Art doppelt');
  let inGruppen = 0;
  for (const b of ['et', 'mech']) for (const g of GRUPPEN[b]) { const l = artenIn(b, g); check(l.length > 0, `Gruppe ${g} nicht leer`); inGruppen += l.length; }
  check(inGruppen === ALLE_ARTEN.length, 'jede Art steht in genau einer Gruppe');
  const de = texte('de'), fr = texte('fr'), en = texte('en');
  for (const a of ALLE_ARTEN) {
    const d = BIB[a];
    check(Array.isArray(d.formen) && d.formen.length > 0, a + ': Formen');
    check(Array.isArray(d.anschluesse) && d.anschluesse.length >= 1, a + ': Anschlüsse');
    check(Array.isArray(d.kasten) && d.kasten.length === 4 && d.kasten[2] > d.kasten[0] && d.kasten[3] > d.kasten[1], a + ': Kasten');
    for (const f of d.formen) {
      check('ldLgfkbt'.includes(f[0][0]) && ['l', 'd', 'L', 'g', 'f', 'k', 'kf', 'b', 't'].includes(f[0]), a + ': bekannte Form ' + f[0]);
      for (const v of f.slice(1)) if (typeof v === 'number') check(Number.isFinite(v), a + ': Zahl endlich');
    }
    const s = (d.bereich === 'et' ? 'schalt.' : 'mech.') + a;
    check(!!de[s] && !!fr[s] && !!en[s], a + ': Name in drei Sprachen');
    const svg = symbolSvg(a);
    check(svg.startsWith('<svg') && svg.endsWith('</svg>') && !svg.includes('NaN') && !svg.includes('undefined'), a + ': Bild');
  }
  for (const g of [...GRUPPEN.et, ...GRUPPEN.mech, 'strecken']) check(!!de['bib.gruppe.' + g] && !!fr['bib.gruppe.' + g] && !!en['bib.gruppe.' + g], 'Gruppenname ' + g);
  for (const a of [...MECH_STRECKEN, 'kraft']) check(!!de['mech.' + a] && !!fr['mech.' + a] && !!en['mech.' + a], 'Name ' + a);
});

run('Symbolbibliothek: Zeichen als Objekte', () => {
  check(JSON.stringify(SCHALT_STUFEN) === '[10,20,30,40]', 'vier Größen');
  for (const a of ALLE_ARTEN) {
    for (const g of SCHALT_STUFEN) {
      const o = { typ: 'schaltzeichen', art: a, x: 50, y: 40, groesse: g };
      const gr = grenzen(o);
      check(gr.every(Number.isFinite) && gr[2] > gr[0] && gr[3] > gr[1], `${a} ${g}: Grenzen`);
      const k = schaltKasten(o);
      check(treffer(o, 50 + (k[0] + k[2]) / 2, 40 + (k[1] + k[3]) / 2, 1), `${a} ${g}: Mitte getroffen`);
      check(!treffer(o, 400, 400, 1), `${a} ${g}: weit weg nicht`);
      // das Werkzeug setzt elektrische Zeichen in einer Größe, bei der alle Anschlüsse im 5-mm-Raster liegen
      if (BIB[a].bereich === 'et') {
        const pg = passendeGroesse(a, g);
        check(SCHALT_STUFEN.includes(pg), `${a} ${g}: passende Größe ist eine Stufe`);
        for (const p of anschluesse({ ...o, groesse: pg })) check(Math.abs(p[0] / 5 - Math.round(p[0] / 5)) < 1e-9 && Math.abs(p[1] / 5 - Math.round(p[1] / 5)) < 1e-9, `${a} ${g}→${pg}: Anschluss im Raster`);
      }
    }
    const o = { typ: 'schaltzeichen', art: a, x: 50, y: 40, groesse: 20, drehung: Math.PI / 2 };
    const v = verschoben(o, 5, -5);
    check(v.x === 55 && v.y === 35, a + ': verschoben');
    check(fangPunkte(o).length === BIB[a].anschluesse.length, a + ': Anschlüsse sind Fangpunkte');
  }
  // Batterie: zwei Anschlüsse, Plus (lange Platte) links, Plus- und Minuszeichen als Text
  const b = BIB.batterie;
  // zwei Zuleitungen, lange dünne Platte (+) links, kurze dicke Platte (−) rechts, Pluszeichen (zwei Striche), Minuszeichen (ein Strich)
  const dick = b.formen.find((f) => f[0] === 'L'), duenn = b.formen.find((f) => f[0] === 'l' && f[1] === f[3] && Math.abs(f[1]) < 0.1);
  check(b.anschluesse.length === 2 && b.formen.length === 7 && !!dick && !!duenn, 'Batterie: Platten, + und −');
  check(duenn[1] < dick[2] && Math.abs(duenn[4] - duenn[2]) > Math.abs(dick[5] - dick[3]), 'Batterie: lange Platte (Plus) links, kurze dicke (Minus) rechts');
  const zeichen = b.formen.slice(-3);
  check(zeichen.filter((f) => (f[1] + f[3]) / 2 < 0).length === 2 && zeichen.filter((f) => (f[1] + f[3]) / 2 > 0).length === 1, 'Batterie: Plus über der langen, Minus über der kurzen Platte');
  check(passendeGroesse('widerstand', 30) === 30 && passendeGroesse('npn', 30) === 40 && passendeGroesse('npn', 10) === 20 && passendeGroesse('batterie', 10) === 10, 'passende Größen');
  check(BIB.wattmeter.formen.some((f) => f[0] === 't' && f[3] === 'W') && BIB.wattmeterVier.anschluesse.length === 4, 'Wattmeter mit W; Strom- und Spannungspfad');
  check(BIB.transformator.anschluesse.length === 4 && BIB.potentiometer.anschluesse.length === 3 && BIB.npn.anschluesse.length === 3, 'Anschlusszahlen');
});

run('Polar-Eingabe', () => {
  const p = polarPunkt([10, 20], 50, 30);
  near(p[0], 10 + 50 * Math.cos(Math.PI / 6), 1e-7, 'x'); near(p[1], 20 - 25, 1e-7, 'y nach oben');
  const w = polarWerte([10, 20], p);
  near(w.l, 50, 1e-7, 'Länge zurück'); near(w.w, 30, 1e-6, 'Winkel zurück');
  near(polarWerte([0, 0], [0, 10]).w, 270, 1e-9, 'nach unten = 270°');
  near(polarWerte([0, 0], [0, 10], 0, true).w, 90, 1e-9, 'im Uhrzeigersinn = 90°');
  const q = polarPunkt([0, 0], 10, 90, Math.PI / 2);
  near(q[0], -10, 1e-9, 'ab Bezug 90°: nach links'); near(q[1], 0, 1e-9, 'ab Bezug 90°: y');
  near(polarWerte([0, 0], q, Math.PI / 2).w, 90, 1e-6, 'Winkel ab Bezug');
  check(polarWerte([1, 1], [1, 1]).l === 0, 'gleiche Punkte');
  let e = liesPolar('5');
  check(e.l === 50 && e.w === null, '5 → 5 cm');
  e = liesPolar('5,2<30');
  check(e.l === 52 && e.w === 30, '5,2<30');
  e = liesPolar('@4.5<-45°');
  check(e.l === 45 && e.w === -45, '@4.5<-45°');
  e = liesPolar('<120');
  check(e.l === null && e.w === 120, '<120');
  e = liesPolar('abc');
  check(e.l === null && e.w === null, 'Unsinn');
  check(liesPolar('').l === null && liesPolar(null).w === null, 'leer');
});

run('Regelmäßiges Vieleck', () => {
  for (const n of [3, 4, 5, 6, 8, 12, 17, 60]) {
    for (const bezug of ['umkreis', 'inkreis', 'seite']) {
      const p = regelVieleck(n, [10, 10], [40, 10], bezug);
      check(p.length === 2 * n, `${n} ${bezug}: ${n} Ecken`);
      // alle Seiten gleich lang, alle Ecken gleich weit vom Mittelpunkt
      let mx = 0, my = 0;
      for (let i = 0; i < n; i++) { mx += p[2 * i] / n; my += p[2 * i + 1] / n; }
      const r = Math.hypot(p[0] - mx, p[1] - my), s = Math.hypot(p[2] - p[0], p[3] - p[1]);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        near(Math.hypot(p[2 * i] - mx, p[2 * i + 1] - my), r, 1e-6, `${n} ${bezug}: Radius ${i}`);
        near(Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]), s, 1e-6, `${n} ${bezug}: Seite ${i}`);
      }
      near(s, vieleckSeite(n, r), 1e-6, `${n} ${bezug}: Seitenlänge aus Umkreis`);
      if (bezug === 'umkreis') { near(r, 30, 1e-6, 'Umkreisradius 30'); near(p[0], 40, 1e-9, 'erste Ecke = b'); }
      if (bezug === 'inkreis') near(r * Math.cos(Math.PI / n), 30, 1e-6, 'Inkreisradius 30');
      if (bezug === 'seite') { near(s, 30, 1e-6, 'Seite 30'); near(p[0], 10, 1e-9, 'a ist Ecke'); near(p[2], 40, 1e-9, 'b ist Ecke'); check(my < 10, 'liegt oberhalb der Seite'); }
    }
  }
  check(regelVieleck(2, [0, 0], [1, 0]).length === 0 && regelVieleck(5, [1, 1], [1, 1]).length === 0, 'ungültig → leer');
});

run('Flächen für die Schraffur', () => {
  const quad = { id: 'q', typ: 'polygon', punkte: [0, 0, 40, 0, 40, 40, 0, 40], geschlossen: true, stil: {} };
  const offen = { id: 'o', typ: 'polygon', punkte: [0, 0, 40, 0, 40, 40], geschlossen: false, stil: {} };
  const kreis = { id: 'k', typ: 'kreis', mitte: [20, 20], r: 5, stil: {} };
  const strecke = { id: 's', typ: 'strecke', von: [0, 0], bis: [10, 10], stil: {} };
  check(istFlaeche(quad) && istFlaeche(kreis) && !istFlaeche(offen) && !istFlaeche(strecke), 'was eine Fläche ist');
  check(punktInFlaeche(quad, 5, 5) && !punktInFlaeche(quad, 45, 5) && punktInFlaeche(kreis, 22, 21) && !punktInFlaeche(kreis, 30, 30), 'Punkt in Fläche');
  near(flaechenInhalt(quad), 1600, 1e-9, 'Inhalt Quadrat'); near(flaechenInhalt(kreis), Math.PI * 25, 1e-9, 'Inhalt Kreis');
  check(flaecheBei([quad, kreis, strecke], 20, 20).id === 'k', 'die kleinste Fläche unter dem Tipp');
  check(flaecheBei([quad, kreis], 5, 5).id === 'q' && flaecheBei([quad, kreis], 100, 100) === null, 'außen: nichts');
  check(flaecheBei([{ ...quad, versteckt: true }], 5, 5) === null, 'versteckte zählen nicht');
});

run('Typ Mechanik', () => {
  for (const art of MECH_STRECKEN) {
    const o = { id: 'm', typ: 'mechanik', art, von: [10, 50], bis: [110, 50], stil: { farbe: 'tinte', staerke: 0.5 } };
    const g = grenzen(o);
    check(g.every(Number.isFinite) && g[0] <= 10 && g[2] >= 110 && g[3] >= g[1], art + ': Grenzen');
    check(treffer(o, 60, 50, 1.5), art + ': auf der Achse getroffen');
    check(!treffer(o, 60, 150, 1.5), art + ': weit weg nicht');
    const v = verschoben(o, 5, 7);
    check(v.von[0] === 15 && v.von[1] === 57 && v.bis[0] === 115, art + ': verschoben');
    const f = fangPunkte(o);
    check(f.some((p) => p[0] === 10 && p[1] === 50) && f.some((p) => p[0] === 110 && p[1] === 50), art + ': Enden sind Fangpunkte');
    check(mechanikHoehe(o) >= 0, art + ': Höhe');
  }
  // die Streckenlast liegt links der Richtung (von links nach rechts gezogen: oben)
  const last = { id: 'l', typ: 'mechanik', art: 'streckenlast', von: [10, 50], bis: [110, 50], hoehe: 12, stil: {} };
  const g = grenzen(last);
  check(g[1] <= 38.5 && g[3] <= 52, 'Streckenlast oberhalb des Balkens');
  check(fangPunkte({ ...last, art: 'balken' }).some((p) => p[0] === 60 && p[1] === 50), 'Balkenmitte ist Fangpunkt');
});

run('Parallelverschiebung: Führung an der Kante', () => {
  const kanten = geoKanten(geoMasse('normal'));
  const h = geoMasse('normal').h;
  const z = { x: 100, y: 100, winkel: 0 };
  // Linie genau unter der Hypotenuse (z. B. Kante eines zweiten Geodreiecks)
  let f = fuehrung(z, kanten, [{ art: 'strecke', a: [50, 100], b: [200, 100] }]);
  check(f && f.kante === 'hypotenuse', 'Hypotenuse liegt an');
  near(Math.abs(f.richtung[0]), 1, 1e-9, 'Richtung waagerecht'); near(f.richtung[1], 0, 1e-9, 'Richtung waagerecht y');
  // Linie an der rechten Kathete (45° nach rechts unten von der Spitze)
  f = fuehrung(z, kanten, [{ art: 'strecke', a: [100, 100 - h], b: [100 + h, 100] }]);
  check(f && f.kante === 'rechts', 'Kathete liegt an');
  near(Math.abs(f.richtung[0]), Math.SQRT1_2, 1e-9, 'Richtung 45°');
  check(fuehrung(z, kanten, [{ art: 'strecke', a: [50, 103], b: [200, 103] }]) === null, '3 mm daneben: keine Führung');
  check(fuehrung(z, kanten, [{ art: 'strecke', a: [50, 100], b: [200, 104] }]) === null, 'schräg: keine Führung');
  check(fuehrung(z, kanten, [{ art: 'strecke', a: [300, 100], b: [400, 100] }]) === null, 'ohne gemeinsame Länge: keine Führung');
  check(fuehrung(z, kanten, []) === null, 'keine Linien');
  // gedrehtes Dreieck
  const zd = { x: 100, y: 100, winkel: 30 };
  const r = [Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6)];
  f = fuehrung(zd, kanten, [{ art: 'strecke', a: [100 - 60 * r[0], 100 - 60 * r[1]], b: [100 + 60 * r[0], 100 + 60 * r[1]] }]);
  check(f && f.kante === 'hypotenuse', 'gedreht: Hypotenuse liegt an');
});

run('Einfache Formeleingabe', () => {
  const f = einfachZuLatex;
  const faelle = [
    ['U/I', '\\dfrac{U}{I}'],
    ['(a+b)/(c+d)', '\\dfrac{a+b}{c+d}'],
    ['a / b', '\\dfrac{a}{b}'],
    ['a/b/c', '\\dfrac{\\frac{a}{b}}{c}'],
    ['1/2 x', '\\dfrac{1}{2} x'],
    ['R_ges = (R_1*R_2)/(R_1+R_2)', 'R_{ges} = \\dfrac{R_{1}\\cdot R_{2}}{R_{1}+R_{2}}'],
    ['sqrt(a^2+b^2)', '\\sqrt{a^{2}+b^{2}}'],
    ['wurzel(x)', '\\sqrt{x}'],
    ['wurzel(3; x)', '\\sqrt[3]{x}'],
    ['√2', '\\sqrt{2}'],
    ['f = 1/(2 pi sqrt(L C))', 'f = \\dfrac{1}{2 \\pi \\sqrt{L C}}'],
    ['10^-3', '10^{-3}'],
    ['e^(j phi)', 'e^{j \\varphi}'],
    ['x^2y', 'x^{2}y'],
    ['U_eff', 'U_{eff}'],
    ['U_L1', 'U_{L1}'],
    ['x_(1,2) = (-b +- sqrt(b^2-4ac))/(2a)', 'x_{1,2} = \\dfrac{-b \\pm \\sqrt{b^{2}-4ac}}{2a}'],
    ['sin(alpha)/cos(alpha) = tan alpha', '\\dfrac{\\sin(\\alpha)}{\\cos(\\alpha)} = \\tan \\alpha'],
    ['P = U*I*cos phi', 'P = U\\cdot I\\cdot\\cos \\varphi'],
    ['a <= b != c', 'a \\leq b \\neq c'],
    ['a >= b', 'a \\geq b'],
    ['x -> inf', 'x \\rightarrow \\infty'],
    ['(U/I)^2', '\\left(\\dfrac{U}{I}\\right)^{2}'],
    ['α/β', '\\dfrac{α}{β}'],
    ['3,5 kOhm', '3,5 k\\Omega'],
    ['vec(F) = m*vec(a)', '\\vec{F} = m\\cdot\\vec{a}'],
    ['dach(u)', '\\hat{u}'],
    ['komplex(Z) = R + j(X_L - X_C)', '\\underline{Z} = R + j(X_{L} - X_{C})'],
    ['abs(x)', '\\left|x\\right|'],
    ['sum_(i=1)^n i^2', '\\sum_{i=1}^{n} i^{2}'],
    ['int_0^inf e^-x dx', '\\int_{0}^{\\infty} e^{-x} dx'],
    ['"Leistung" P', '\\text{Leistung} P'],
    ['Omega', '\\Omega'],
    ['', ''],
    // LaTeX bleibt gültig
    ['\\frac{U}{I}', '\\dfrac{U}{I}'],
    // Befunde der Gegenprüfung (1.6.0)
    ['U_\\mathrm{eff}', 'U_{\\mathrm{eff}}'],
    ['x^\\frac{1}{2}', 'x^{\\frac{1}{2}}'],
    ['\\left(\\frac{a}{b}\\right)', '\\left(\\dfrac{a}{b}\\right)'],
    ['\\left[\\sqrt{x}\\right]^2', '\\left[\\sqrt{x}\\right]^{2}'],
    ['e^-(t/tau)', 'e^{-\\frac{t}{\\tau}}'],
    ['x^-(a+b)', 'x^{-(a+b)}'],
    ['p = 5 bar', 'p = 5 bar'],
    ['u hat', 'u hat'],
    ['bar(x)', '\\overline{x}'],
    ['Delta U/Delta t', '\\dfrac{\\Delta U}{\\Delta t}'],
    ['sin alpha/cos alpha', '\\dfrac{\\sin \\alpha}{\\cos \\alpha}'],
    ['partial f/partial x', '\\dfrac{\\partial f}{\\partial x}'],
    ['"Wirkungsgrad in %"', '\\text{Wirkungsgrad in \\%}'],
    ['a & b', 'a \\& b'],
    ['x^2°', '{x^{2}}^{\\circ}'],
    ['x^2^3', '{x^{2}}^{3}'],
    ['R_int', 'R_{int}'],
    ['P_sum', 'P_{sum}'],
    ['U_alpha1', 'U_{\\alpha 1}'],
    ['(a+b]', '(a+b]'],
    ['x^(a/b) + sqrt(1/2)', 'x^{\\frac{a}{b}} + \\sqrt{\\frac{1}{2}}'],
    ['\\sqrt[3]{x} + \\alpha', '\\sqrt[3]{x} + \\alpha'],
    // unvollständig: nichts geht verloren
    ['/2', '/2'],
    ['(a+b', '(a+b'],
    ['a)', 'a)'],
    ['x^', 'x^{}'],
  ];
  for (const [ein, aus] of faelle) check(f(ein) === aus, `${ein} → ${f(ein)} (erwartet ${aus})`);
  // die Regeln des Formelsatzes greifen danach wie bei LaTeX: Einheit aufrecht, j aufrecht
  check(vorbereiteLatex(f('3,5 kOhm')).includes('\\mathrm{k\\Omega}'), 'Einheit kΩ aufrecht');
  check(vorbereiteLatex(f('j(a/b)')).startsWith('\\j '), 'j vor großer Klammer aufrecht');
  check(vorbereiteLatex(f('U_eff')).includes('\\mathrm{eff}'), 'Index aufrecht');
  // jeder Knopf mit Gerüst hat einen Baustein für die einfache Schreibweise, der sich umsetzen lässt
  for (const k of KNOEPFE) if (k.geruest) {
    const b = EINFACH_KNOEPFE[k.id];
    check(typeof b === 'string' && b.length > 0, 'Baustein für ' + k.id);
    check(typeof f(b.replace(/‸/g, 'x')) === 'string', 'Baustein setzbar: ' + k.id);
  }
  let r = fuegeEinfachEin('', 0, 0, '(‸)/(‸)');
  check(r.text === '()/()' && r.marke === 1, 'Bruch: Marke im Zähler');
  r = fuegeEinfachEin('ab', 0, 2, '(‸)/(‸)');
  check(r.text === '(ab)/()' && r.marke === 6, 'Bruch um die Auswahl: Marke im Nenner');
  r = fuegeEinfachEin('x', 1, 1, '^');
  check(r.text === 'x^' && r.marke === 2, 'Hoch');
  r = fuegeEinfachEin('a+b', 0, 3, 'sqrt(‸)');
  check(r.text === 'sqrt(a+b)' && r.marke === 9, 'Wurzel um die Auswahl');
  check(einfachTabZiel('(a)/()', 2) === 5 && einfachTabZiel('(a)/(b)', 6) === 7 && einfachTabZiel('abc', 1) === -1, 'Tab-Ziele');
});
