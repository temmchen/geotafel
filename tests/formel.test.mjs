// formel.test.mjs – Formelsatz ohne DOM: Dezimalkomma, imaginäre Einheit, Einheiten, Indizes, Gerüste der Knöpfe,
// Makros, Fehlermeldungen, SVG-Pfade und Kappen, Grenzen einer Zeichenliste, Objekttyp formel (transformiert).
import { run, check, near } from './harness.mjs';
import {
  vorbereiteLatex, zerlegeLatex, MAKROS, katexOptionen, KNOEPFE, GRIECHISCH, fuegeGeruestEin, platzhalter,
  naechsterPlatzhalter, tabZiel, fehlerText, pfadBefehle, flachPfad, kappePolygon, kappePfad, grenzenListe, mitPlatzhaltern,
} from '../js/kern/formelsatz.js';
import '../js/modell/typen-formel.js';
import { formelMasse, formelEcken, setzeFormelMesser } from '../js/modell/typen-formel.js';
import { grenzen, treffer, transformiert, verschoben } from '../js/modell/objekte.js';
import sprachen from '../js/sprachen/formel.js';

run('Formel: Dezimalkomma', () => {
  check(vorbereiteLatex('2,5') === '2{,}5', '2,5 → 2{,}5');
  check(vorbereiteLatex('U = 230,25') === 'U = 230{,}25', 'mehrstellig');
  check(vorbereiteLatex('a, b') === 'a, b', 'Komma mit Leerzeichen bleibt Satzzeichen');
  check(vorbereiteLatex('x_1,x_2') === 'x_1,x_2', 'Komma nach Index-Ziffer vor Buchstabe bleibt');
  check(vorbereiteLatex('2{,}5') === '2{,}5', 'schon geschützt bleibt unverändert');
  check(vorbereiteLatex('1,2,3') === '1{,}2{,}3', 'Ziffernfolge');
  check(vorbereiteLatex('5\\,3') === '5\\,3', '\\, bleibt Abstand');
});

run('Formel: imaginäre Einheit j', () => {
  check(vorbereiteLatex('\\underline{Z} = R + j(X_L - X_C)') === '\\underline{Z} = R + \\j (X_L - X_C)', 'j( wird aufrecht');
  check(vorbereiteLatex('jX_L').startsWith('\\j X_L'), 'jX_L');
  check(vorbereiteLatex('j\\omega L') === '\\j \\omega L', 'jωL');
  check(vorbereiteLatex('e^{j\\varphi}') === 'e^{\\j \\varphi}', 'Exponent');
  check(vorbereiteLatex('x_j') === 'x_j', 'Index j bleibt kursiv');
  check(vorbereiteLatex('\\sum_j a_j') === '\\sum_j a_j', 'Laufindex bleibt');
  check(vorbereiteLatex('jk') === 'jk', 'Produkt jk bleibt');
  check(vorbereiteLatex('j5') === '\\j 5', 'j5');
  check(MAKROS['\\j'] === '\\mathrm{j}', 'Makro \\j aufrecht');
});

run('Formel: Einheiten aufrecht', () => {
  check(vorbereiteLatex('U = 230 V') === 'U = 230\\,\\mathrm{V}', '230 V');
  check(vorbereiteLatex('I = 2,5 mA') === 'I = 2{,}5\\,\\mathrm{mA}', '2,5 mA mit Dezimalkomma');
  check(vorbereiteLatex('R = 4,7 k\\Omega') === 'R = 4{,}7\\,\\mathrm{k\\Omega}', 'kΩ');
  check(vorbereiteLatex('f = 50 Hz') === 'f = 50\\,\\mathrm{Hz}', 'Hz');
  check(vorbereiteLatex('C = 10 µF') === 'C = 10\\,\\mathrm{\\mu F}', 'µF');
  check(vorbereiteLatex('20 °C') === '20\\,\\celsius', '°C');
  check(vorbereiteLatex('2R') === '2R', '2R ist ein Produkt');
  check(vorbereiteLatex('2 U_1') === '2 U_1', 'Größe mit Index ist keine Einheit');
  check(vorbereiteLatex('3 Rx') === '3 Rx', 'unbekanntes Zeichen bleibt');
  check(vorbereiteLatex('U_1 V') === 'U_1 V', 'Ziffer im Index ist keine Zahl mit Einheit');
  check(vorbereiteLatex('30°') === '30^{\\circ}', 'Grad ohne Abstand');
});

run('Formel: Indizes', () => {
  check(vorbereiteLatex('U_{eff}') === 'U_{\\mathrm{eff}}', 'eff aufrecht');
  check(vorbereiteLatex('R_{ges}') === 'R_{\\mathrm{ges}}', 'ges aufrecht');
  check(vorbereiteLatex('U_{L1}') === 'U_{\\mathrm{L1}}', 'L1 aufrecht');
  check(vorbereiteLatex('a_{ij}') === 'a_{ij}', 'Laufindizes bleiben kursiv');
  check(vorbereiteLatex('X_L') === 'X_L', 'einzelner Index bleibt wie getippt');
  check(vorbereiteLatex('x_{12}') === 'x_{12}', 'nur Ziffern bleiben');
});

run('Formel: Unicode-Eingabe', () => {
  check(vorbereiteLatex('α') === '\\alpha ', 'α');
  check(vorbereiteLatex('2·3') === '2\\cdot 3', '·');
  check(vorbereiteLatex('a ≙ b') === 'a \\entspricht  b', '≙');
  check(vorbereiteLatex('a − b') === 'a - b', 'Minuszeichen');
  check(zerlegeLatex('\\frac{a}{b}').join('|') === '\\frac|{|a|}|{|b|}', 'Zerlegen');
});

run('Formel: Gerüste der Knöpfe', () => {
  const bruch = KNOEPFE.find((k) => k.id === 'bruch');
  let r = fuegeGeruestEin('', 0, 0, bruch.geruest);
  check(r.text === '\\frac{}{}' && r.marke === 6, 'Bruch: Marke im Zähler');
  r = fuegeGeruestEin('U', 0, 1, bruch.geruest);
  check(r.text === '\\frac{U}{}' && r.marke === 9, 'Auswahl wandert in den Zähler, Marke in den Nenner');
  r = fuegeGeruestEin('x', 1, 1, '^{}');
  check(r.text === 'x^{}' && r.marke === 3, 'Hoch');
  r = fuegeGeruestEin('', 0, 0, '\\sqrt[]{}');
  check(r.text === '\\sqrt[]{}' && r.marke === 6, 'n-te Wurzel: Marke im Wurzelexponenten');
  r = fuegeGeruestEin('2R', 1, 1, '\\cdot');
  check(r.text === '2\\cdot R' && r.marke === 6, '\\cdot vor Buchstaben mit Leerzeichen');
  r = fuegeGeruestEin('\\alpha', 6, 6, '\\beta');
  check(r.text === '\\alpha\\beta', 'Befehl nach Befehl ohne Leerzeichen');
  r = fuegeGeruestEin('a', 1, 1, '\\vec{}');
  check(r.text === 'a\\vec{}' && r.marke === 6, 'Vektor');
  check(platzhalter('\\int_{}^{}').join(',') === '6,9', 'Platzhalter');
  check(naechsterPlatzhalter('\\int_{a}^{}', 6) === 10, 'nächster Platzhalter (Tab)');
  check(naechsterPlatzhalter('ab', 0) === -1, 'kein Platzhalter');
  check(tabZiel('\\frac{U}{}', 7) === 9, 'Tab: vom Zähler in den Nenner');
  check(tabZiel('\\frac{U}{I}', 10) === 11, 'Tab: aus dem Nenner heraus');
  check(tabZiel('x^{2}+', 4) === 5 && tabZiel('ab', 1) === -1, 'Tab: hinter die Klammer, sonst nichts');
  for (const k of KNOEPFE) check(typeof sprachen.de['formel.knopf.' + k.id] === 'string', 'Text für Knopf ' + k.id);
  const pflicht = ['bruch', 'wurzel', 'nwurzel', 'hoch', 'tief', 'griechisch', 'vektor', 'dach', 'unterstrich', 'grad', 'ohm',
    'mal', 'entspricht', 'ungefaehr', 'winkel', 'plusminus', 'unendlich', 'summe', 'integral'];
  for (const p of pflicht) check(KNOEPFE.some((k) => k.id === p), 'Knopf vorhanden: ' + p);
  check(GRIECHISCH.length === 34, '34 griechische Buchstaben');
  check(GRIECHISCH.some(([z, b]) => z === 'ϕ' && b === '\\phi') && GRIECHISCH.some(([z, b]) => z === 'φ' && b === '\\varphi'), '\\phi und \\varphi');
  check(new Set(GRIECHISCH.map(([z]) => z)).size === GRIECHISCH.length, 'jedes Zeichen nur einmal');
  check(vorbereiteLatex('ϕ').includes('\\phi') && !vorbereiteLatex('ϕ').includes('varphi'), 'ϕ → \\phi');
  check(vorbereiteLatex('φ').includes('\\varphi'), 'φ → \\varphi');
  check(vorbereiteLatex('θ').includes('\\theta') && vorbereiteLatex('ϑ').includes('\\vartheta'), 'θ und ϑ');
  check(mitPlatzhaltern('\\frac{}{b}').includes('\\square'), 'Vorschau zeigt leere Stellen');
});

run('Formel: Optionen und Fehler', () => {
  const o = katexOptionen();
  check(o.throwOnError === false && o.output === 'html', 'nie werfen, nur HTML');
  check(o.macros !== MAKROS && o.macros['\\j'] === MAKROS['\\j'], 'Makros als Kopie');
  check(fehlerText("KaTeX parse error: Expected '}', got 'EOF' at end of input: \\frac{a").schluessel === 'formel.fehler.klammerZu', 'Klammer fehlt');
  const b = fehlerText('KaTeX parse error: Undefined control sequence: \\frak at position 1: \\frak');
  check(b.schluessel === 'formel.fehler.befehl' && b.werte[0] === '\\frak', 'unbekannter Befehl');
  check(fehlerText("Expected group after '^' at end of input: x^").schluessel === 'formel.fehler.hoch', 'Hoch fehlt');
  check(fehlerText('Double subscript').schluessel === 'formel.fehler.doppeltief', 'doppelter Index');
  check(fehlerText('etwas Neues').schluessel === 'formel.fehler.allgemein', 'unbekannt → allgemein');
  for (const s of ['de', 'fr', 'en']) {
    for (const k of Object.keys(sprachen.de)) check(typeof sprachen[s][k] === 'string' && sprachen[s][k].trim(), `${s}: ${k}`);
  }
});

run('Formel: SVG-Pfade und Kappen', () => {
  const p = pfadBefehle('M10 20h5v5l-5 0zM0 0c1 1 2 2 3 3s4 4 5 5');
  check(p[0].join() === 'M,10,20' && p[1].join() === 'L,15,20' && p[2].join() === 'L,15,25' && p[3].join() === 'L,10,25', 'M h v l');
  check(p[4][0] === 'Z' && p[5].join() === 'M,0,0', 'Z und neuer Teilpfad');
  check(p[6].join() === 'C,1,1,2,2,3,3', 'relative Kurve');
  check(p[7].join() === 'C,4,4,7,7,8,8', 'S spiegelt den Kontrollpunkt');
  const q = pfadBefehle('M1 1 2 2 3 3');
  check(q.length === 3 && q[2].join() === 'L,3,3', 'weitere Paare nach M sind Linien');
  const z = flachPfad([['M', 0, 0], ['L', 10, 0], ['L', 10, 10], ['Z']]);
  check(z.length === 1 && z[0].length === 6, 'Dreieck als Streckenzug');
  const k = kappePolygon([0, 0, 10, 0, 10, 10, 0, 10], [5, -1, 20, 20]);
  const xs = k.filter((_, i) => i % 2 === 0);
  check(Math.min(...xs) === 5 && Math.max(...xs) === 10, 'Polygon am Rechteck gekappt');
  const lang = [['M', 0, 0], ['L', 400, 0], ['L', 400, 1], ['L', 0, 1], ['Z']];
  const g = kappePfad(lang, [0, -1, 3, 2]);
  check(g.every((b) => b[0] === 'Z' || b[1] <= 3), 'langer Wurzelstrich endet am Kasten');
  const drin = [['M', 1, 1], ['C', 1, 2, 2, 2, 2, 1], ['Z']];
  check(kappePfad(drin, [0, 0, 5, 5]) === drin, 'Pfad im Kasten bleibt mit Kurven');
  check(kappePfad(drin, [10, 10, 20, 20]).length === 0, 'Pfad außerhalb fällt weg');
});

run('Formel: Grenzen aus der Zeichenliste', () => {
  const liste = {
    b: 3, h: 1.2,
    teile: [
      { a: 't', t: 'Z', f: 'KaTeX_Math', s: 'italic', w: '400', g: 1, x: 0, y: 0.9, r: [0, 0.1, 0.7, 1.1] },
      { a: 'r', x: 0, y: 1.0, b: 0.7, h: 0.04 },
      { a: 'p', d: [['M', 1, 0], ['L', 3.2, 0.5], ['L', 1, 1.3], ['Z']] },
    ],
  };
  const g = grenzenListe(liste);
  check(g.join() === '0,0,3.2,1.3', 'Grenzen aller Teile: ' + g.join());
  check(grenzenListe({ b: 2, h: 1, teile: [] }).join() === '0,0,2,1', 'leer → Kasten');
});

run('Formel: Objekttyp', () => {
  const o = { id: 'f1', typ: 'formel', x: 10, y: 20, latex: 'a', groesse: 10, masse: [3, 1.5], stil: { farbe: 'tinte' } };
  const m = formelMasse(o);
  check(m.b === 30 && m.h === 15, 'Maße in mm aus masse (em) × groesse');
  check(grenzen(o).join() === '10,20,40,35', 'Grenzen ungedreht');
  check(treffer(o, 25, 30, 0) && !treffer(o, 45, 30, 1), 'Treffer im Kasten');
  check(verschoben(o, 5, -2).x === 15 && verschoben(o, 5, -2).y === 18, 'verschoben');
  // Drehung um 90° (mathematisch positiv): die Breite zeigt am Bildschirm nach oben
  const d = { ...o, drehung: Math.PI / 2 };
  const e = formelEcken(d);
  near(e[1][0], 10, 1e-9, 'gedrehte Ecke x');
  near(e[1][1], -10, 1e-9, 'gedrehte Ecke y');
  check(treffer(d, 15, 0, 0) && !treffer(d, 25, 30, 0), 'Treffer gedreht');
  // Abbildung: drehen um 90° und doppelt so groß um den Ursprung (Canvas-Drehung um −90°)
  const t = transformiert(o, [0, -2, 2, 0, 0, 0]);
  near(t.x, 40, 1e-9, 'x nach Abbildung');
  near(t.y, -20, 1e-9, 'y nach Abbildung');
  near(t.groesse, 20, 1e-9, 'groesse skaliert');
  near(t.drehung, Math.PI / 2, 1e-9, 'Drehung addiert');
  const nur = transformiert(o, [1, 0, 0, 1, 3, 4]);
  check(nur.x === 13 && nur.y === 24 && nur.groesse === 10 && nur.drehung === null, 'reine Verschiebung');
  check(transformiert(o, [-1, 0, 0, 1, 0, 0]) === null, 'Spiegeln geht nicht');
  const zurueck = transformiert(d, [0, 1, -1, 0, 0, 0]);
  check(zurueck.drehung === null, 'Drehung zurück auf 0 entfernt das Feld');
  // ohne masse: Messer der Darstellung, sonst Schätzung
  const ohne = { ...o, masse: undefined };
  check(formelMasse(ohne).b > 0, 'Schätzung ohne Maße');
  setzeFormelMesser(() => [2, 1]);
  check(formelMasse(ohne).b === 20, 'Messer der Darstellung');
  setzeFormelMesser(null);
});
