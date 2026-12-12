// graph.test.mjs – Tests des Pakets Funktionsgraph (F10): Rechenkern (js/kern/graph.js) und Typ Graph.
// Abnahme: für zehn Testfunktionen (tests/graph-faelle.mjs) stimmen Nullstellen, Extrema, Wendepunkte, Schnittpunkte,
// Tangente, Normale, Integral und Fläche zwischen Kurven mit den Ergebnissen der ORIGINAL-Werkzeuge von RPN42 überein
// (tests/graph-referenz.mjs, erzeugt mit tests/graph-referenz-rpn42.mjs aus rpn42/js/graph.js, analysis.js, numerics.js).
import { run, check, near } from './harness.mjs';
import { FAELLE } from './graph-faelle.mjs';
import REFERENZ from './graph-referenz.mjs';
import {
  neuerGraph, kompiliere, funktionNamens, merkmale, schnitte, tangenteBei, flaecheZwischen, bestimmtesIntegral,
  parameterNamen, ergaenzeParameter, bereichFelder, abbildung, anwende, erneuereMarken, berechneAuto, wertetabelle,
  tabellenText, markeKurz, markeText, geradenText, termRumpf, achsenSchritt, striche, kurvenLinien, freierName,
  legeBeschriftungen, streckeSchneidetBox,
} from '../js/kern/graph.js';
import { grenzen, treffer, verschoben, transformiert, fangPunkte } from '../js/modell/objekte.js';
import '../js/modell/typen-graph.js';

const TOL = 1e-12;          // relativ; die Algorithmen sind dieselben, nur die Ableitungstexte können in der letzten Stelle abweichen

/// Graph mit den beiden Termen f und g und dem Bereich des Falls
function graphVon(c) {
  const o = neuerGraph(0, 0, 100, 100);
  o.funktionen = [{ name: 'f', term: c.f, farbe: 'blau' }, { name: 'g', term: c.g, farbe: 'rot' }];
  const [xMin, xMax, yMin, yMax] = c.bereich;
  o.bereich = { xMin, xMax, yMin, yMax };
  o.parameter = ergaenzeParameter(o);
  for (const [n, v] of Object.entries(c.parameter || {})) o.parameter[n] = { ...o.parameter[n], wert: v };
  return o;
}

function vergleiche(name, a, b, tol = TOL) {
  if (a === null || b === null || a === undefined || b === undefined) { check(a === b, `${name}: ${a} ≠ ${b}`); return; }
  near(a, b, tol, name);
}

for (const c of FAELLE) {
  run(`RPN42-Abgleich ${c.id}: f = ${c.f}`, () => {
    const ref = REFERENZ[c.id];
    const o = graphVon(c);
    const k = kompiliere(o);
    const zf = funktionNamens(k, 'f'), zg = funktionNamens(k, 'g');
    check(zf && zg, 'beide Funktionen übersetzt');
    const [xMin, xMax, yMin, yMax] = c.bereich;
    const b = { xMin, xMax, yMin, yMax };

    // Nullstellen, y-Achsenabschnitt, Hoch-, Tief-, Wende- und Sattelpunkte
    const m = merkmale(zf, b, true);
    check(m.length === ref.merkmale.length, `Zahl der Merkmale ${m.length} = ${ref.merkmale.length}`);
    m.forEach((p, i) => {
      const r = ref.merkmale[i];
      if (!r) return;
      check(p.art === r.art && p.index === r.index, `Merkmal ${i}: ${p.art}${p.index} = ${r.art}${r.index}`);
      vergleiche(`${p.art} x`, p.x, r.x);
      vergleiche(`${p.art} y`, p.y, r.y);
    });

    // Schnittpunkte f / g
    const s = schnitte(zf, zg, b);
    check(s.length === ref.schnitt.length, `Zahl der Schnittpunkte ${s.length} = ${ref.schnitt.length}`);
    s.forEach((p, i) => { if (ref.schnitt[i]) { vergleiche('Schnitt x', p[0], ref.schnitt[i][0]); vergleiche('Schnitt y', p[1], ref.schnitt[i][1]); } });

    // Tangente und Normale
    const t = tangenteBei(zf, c.x0);
    vergleiche('f(x0)', t.werte[0], ref.werte[0]);
    vergleiche('f′(x0)', t.werte[1], ref.werte[1]);
    vergleiche('f″(x0)', t.werte[2], ref.werte[2]);
    vergleiche('Tangente m', t.m, ref.tangente[0]);
    vergleiche('Tangente b', t.b, ref.tangente[1]);
    if (ref.normale) { vergleiche('Normale m', t.normale.m, ref.normale[0]); vergleiche('Normale b', t.normale.b, ref.normale[1]); }
    else check(t.normale === null, 'Normale lotrecht');

    // Integral von f und Fläche zwischen f und g
    vergleiche('Integral', bestimmtesIntegral(zf, c.a, c.b), ref.integral, 1e-10);
    const fl = flaecheZwischen(zf, zg, c.a, c.b);
    vergleiche('Fläche', fl.flaeche, ref.flaeche, 1e-10);
    check(fl.stuecke.length === ref.stuecke.length, `Teilstücke ${fl.stuecke.length} = ${ref.stuecke.length}`);
    fl.stuecke.forEach((p, i) => { const r = ref.stuecke[i]; if (r) { vergleiche('Stück von', p[0], r[0]); vergleiche('Stück bis', p[1], r[1]); vergleiche('Stück Wert', p[2], r[2], 1e-10); } });
    check(fl.nullstellen.length === ref.nullstellen.length, 'Nullstellen von f − g');
    // ohne zweite Funktion: Fläche zwischen f und x-Achse (RPN42 ohne Feld g) hat dasselbe Integral wie ref.integral
    const fx = flaecheZwischen(zf, null, c.a, c.b);
    vergleiche('Integral gegen x-Achse', fx.integral, ref.integral, 1e-10);
  });
}

run('Graph: Terme, Parameter, Verweise', () => {
  const o = neuerGraph(0, 0, 100, 80, { start: 'parameter' });
  check(parameterNamen(o).join() === 'a,b,c', 'Parameter a, b, c erkannt');
  check(o.parameter.a.wert === 1 && o.parameter.a.min === -10 && o.parameter.a.max === 10, 'Standardregler');
  o.parameter.a.wert = 2; o.parameter.b.wert = 3; o.parameter.c.wert = 0.5;
  let z = funktionNamens(kompiliere(o), 'f');
  near(z.f(0.25), 2 * Math.sin(3 * 0.25 + 0.5), 1e-14, 'a·sin(b·x + c) mit Reglerwerten');
  near(z.d1(0.25), 6 * Math.cos(3 * 0.25 + 0.5), 1e-14, 'exakte Ableitung');
  check(z.exakt, 'Ableitungen exakt');
  o.parameter.a.wert = -1;
  z = funktionNamens(kompiliere(o), 'f');
  near(z.f(0.25), -Math.sin(3 * 0.25 + 0.5), 1e-14, 'neuer Reglerwert ohne Neuübersetzung der Terme');
  // Verweise: g(x) = f(x) + 1 und h(x) = f′(x)
  const p = neuerGraph(0, 0, 100, 80);
  p.funktionen = [{ name: 'f', term: 'x^2' }, { name: 'g', term: 'f(x) + 1' }, { name: 'h', term: "f'(x)" }];
  const k = kompiliere(p);
  near(funktionNamens(k, 'g').f(3), 10, 1e-14, 'g = f + 1');
  near(funktionNamens(k, 'h').f(3), 6, 1e-14, 'h = f′');
  near(funktionNamens(k, 'g').d1(3), 6, 1e-14, 'Ableitung von g über den Verweis');
  // Zirkelbezug und Fehler
  p.funktionen = [{ name: 'f', term: 'g(x)' }, { name: 'g', term: 'f(x)' }];
  const kz = kompiliere(p);
  check(kz.fns[0].fehler && kz.fns[0].fehler.schluessel === 'graph.fehler.zirkel', 'Zirkelbezug erkannt');
  p.funktionen = [{ name: 'f', term: '2*(x' }, { name: 'g', term: 'f(x)' }];
  const kf = kompiliere(p);
  check(kf.fns[0].fehler && kf.fns[0].f === null, 'Klammerfehler: keine Funktion');
  check(kf.fns[1].fehler && kf.fns[1].fehler.schluessel === 'graph.fehler.bezug', 'Verweis auf fehlerhafte Funktion');
  check(termRumpf('f(x) = 2x') === '2x' && termRumpf('y=x') === 'x' && termRumpf('x==1') === 'x==1', 'Kopf „f(x) =“ abschneiden');
  p.funktionen = [{ name: 'f', term: 'sin(x)' }];
  p.winkel = 'grad';
  near(funktionNamens(kompiliere(p), 'f').f(30), 0.5, 1e-14, 'Gradmaß: sin(30) = 0,5');
  check(freierName({ funktionen: [{ name: 'f' }, { name: 'g' }] }) === 'h', 'nächster freier Name');
});

run('Graph: Bereich, Einheit, Abbildung', () => {
  const o = neuerGraph(10, 20, 120, 80);
  check(o.b === 120 && o.h === 80 && o.bereich.xMin === -6 && o.bereich.xMax === 6 && o.bereich.yMin === -4 && o.bereich.yMax === 4, 'Standardbereich ±6 × ±4 bei 1 cm je Einheit');
  const a = abbildung(o);
  check(a.zuMm(0, 0)[0] === 70 && a.zuMm(0, 0)[1] === 60, 'Ursprung in der Mitte');
  near(a.zuWert(...a.zuMm(2.5, -1.5))[0], 2.5, 1e-14, 'Rückrechnung x');
  near(a.zuWert(...a.zuMm(2.5, -1.5))[1], -1.5, 1e-14, 'Rückrechnung y');
  const f = bereichFelder(o, { einheit: { x: 5, y: 5 } });
  check(f.b === 60 && f.h === 40, '1 Einheit ≙ 5 mm: halbe Fläche');
  check(bereichFelder(o, { bereich: { xMax: -9 } }) === null, 'umgekehrter Bereich abgelehnt');
  check(bereichFelder(o, { einheit: { x: 0 } }) === null, 'Einheit 0 abgelehnt');
  const g = bereichFelder(o, { bereich: { xMax: 10 } });
  check(g.b === 160 && g.h === 80, 'Bereich erweitert die Breite');
  check(achsenSchritt(10) === 1 && achsenSchritt(5) === 2 && achsenSchritt(2) === 5, 'Teilung nach Einheit');
  check(striche(-2.5, 2.5, 1).join() === '-2,-1,0,1,2', 'Teilstriche');
});

run('Graph: Markierungen und Rechnen nach Änderungen', () => {
  const o = neuerGraph(0, 0, 100, 80);
  o.funktionen = [{ name: 'f', term: 'x^2 - 2' }, { name: 'g', term: 'x' }];
  o.bereich = { xMin: -4, xMax: 4, yMin: -4, yMax: 4 };
  o.untersuchung = { nullstellen: true, extrema: true, wendepunkte: false, schnittpunkte: true };
  const auto = berechneAuto(o);
  check(auto.some((m) => m.art === 'nullstelle' && m.f === 'f' && Math.abs(Math.abs(m.x) - Math.SQRT2) < 1e-9), 'Nullstellen ±√2');
  check(auto.some((m) => m.art === 'minimum' && Math.abs(m.x) < 1e-9 && Math.abs(m.y + 2) < 1e-12), 'Tiefpunkt (0 | −2)');
  check(auto.filter((m) => m.art === 'schnittpunkt').length === 2, 'zwei Schnittpunkte f/g (x = −1 und 2)');
  check(auto.every((m) => m.auto && Number.isFinite(m.x) && Number.isFinite(m.y)), 'nur endliche Zahlen');
  check(markeKurz({ art: 'nullstelle', index: 2 }) === 'N₂' && markeKurz({ art: 'maximum', index: 0 }) === 'H', 'Kurznamen');
  // Tangente und Fläche folgen den Änderungen am Term
  const t = anwende(o, { markierungen: [{ art: 'tangente', f: 'f', x: 1, y: 0, m: 0 }, { art: 'flaeche', f: 'f', f2: 'g', von: -1, bis: 2, wert: 0, flaeche: 0, stuecke: [] }] });
  const tang = t.markierungen.find((m) => m.art === 'tangente');
  check(tang && tang.m === 2 && tang.y === -1, 'Tangente in x = 1 an x² − 2: m = 2, y = −1');
  const fl = t.markierungen.find((m) => m.art === 'flaeche');
  near(fl.flaeche, 4.5, 1e-9, 'Fläche zwischen x² − 2 und x von −1 bis 2 = 9/2');
  const o2 = { ...o, ...t };
  const neu = anwende(o2, { funktionen: [{ name: 'f', term: 'x^2 - 4' }, { name: 'g', term: 'x' }] });
  check(neu.markierungen.find((m) => m.art === 'tangente').y === -3, 'Tangente rechnet mit dem neuen Term (y = −3)');
  check(neu.markierungen.some((m) => m.art === 'nullstelle' && Math.abs(m.x - 2) < 1e-9), 'Nullstellen neu gerechnet (x = 2)');
  // gelöschte Funktion nimmt ihre Tangente mit
  const ohneF = anwende({ ...o2 }, { funktionen: [{ name: 'g', term: 'x' }] });
  check(!ohneF.markierungen.some((m) => m.f === 'f'), 'Markierungen der gelöschten Funktion entfallen');
  check(geradenText({ x: 1, y: -1, m: 2 }) === 'y = 2·x − 3' && geradenText({ x: 2, y: 0, m: 0, senkrecht: true }) === 'x = 2'
    && geradenText({ x: 0, y: 1, m: -1 }) === 'y = −x + 1', 'Geradengleichungen');
  check(markeText({ art: 'maximum', index: 0, x: -1.4142135623730951, y: 3.8284271247461903 }) === 'H(−1,41 | 3,83)', 'Markentext im Format H(x | y)');
});

run('Graph: Wertetabelle', () => {
  const o = neuerGraph(0, 0, 100, 80);
  o.funktionen = [{ name: 'f', term: 'x^2' }, { name: 'g', term: '1/x' }];
  const t = wertetabelle(o, { von: -1, bis: 1, schritt: 0.5 });
  check(t.kopf.join() === 'x,f(x),g(x)' && t.zeilen.length === 5, 'Kopf und fünf Zeilen');
  check(t.zeilen[0].join() === '-1,1,-1' && t.zeilen[2][2] === null && t.zeilen[2][1] === 0, 'f(0) = 0, g(0) nicht definiert');
  const text = tabellenText(t, 2).split('\n');
  check(text[0] === 'x\tf(x)\tg(x)' && text[1] === '−1\t1\t−1' && text[3] === '0\t0\t–' && text[4] === '0,5\t0,25\t2', 'Text mit Tabulator und Dezimalkomma');
  const v = wertetabelle(o, { von: 0, bis: 1000, schritt: 0.01 });
  check(v.zeilen.length === 500, 'höchstens 500 Zeilen');
  check(wertetabelle(o, { von: 0, bis: 2, schritt: 1, namen: ['g'] }).kopf.join() === 'x,g(x)', 'Auswahl der Spalten');
});

run('Graph: Kurvenlinien und Lücken', () => {
  const o = neuerGraph(0, 0, 120, 80);
  o.funktionen = [{ name: 'f', term: 'tan(x)' }];
  const l = kurvenLinien(o, funktionNamens(kompiliere(o), 'f').f);
  check(l.length >= 3, 'tan zerfällt an den Polen in mehrere Linien: ' + l.length);
  const s = kurvenLinien(o, (x) => Math.sqrt(x));
  check(s.length === 1 && s[0][0] >= 60 - 1e-9, 'Wurzel: Linie beginnt erst bei x = 0');
  check(kurvenLinien(o, () => NaN).length === 0, 'nirgends definiert: keine Linie');
});

run('Typ graph: Grenzen, Treffer, Verschieben, Skalieren', () => {
  const o = neuerGraph(10, 20, 120, 80);
  o.id = 'g1';
  const g = grenzen(o);
  check(g[0] <= 10 - 4 && g[2] >= 130 && g[1] <= 20 && g[3] >= 100, 'Grenzen umfassen Zeichenfläche und Beschriftung');
  check(treffer(o, 10, 60, 1) && treffer(o, 70, 30, 1) && !treffer(o, 40, 40, 1), 'Treffer: Rand und Achse, nicht das Innere');
  const p = abbildung(o).zuMm(1, Math.sin(1));
  check(treffer(o, p[0], p[1], 1), 'Treffer auf der Kurve');
  const v = verschoben(o, 5, -5);
  check(v.x === 15 && v.y === 15, 'Verschieben');
  const t = transformiert(o, [2, 0, 0, 2, 0, 0]);
  check(t && t.b === 240 && t.h === 160 && t.einheit.x === 20 && t.x === 20, 'Skalieren: Einheit wächst mit');
  check(transformiert(o, [0, 1, -1, 0, 0, 0]) === null, 'Drehen nicht möglich');
  check(fangPunkte(o).length >= 5, 'Fangpunkte: Ecken und Ursprung');
});

// MARK: Beschriftungen ohne Kollision

const ueber = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

run('Beschriftung: Strecke gegen Kasten', () => {
  check(streckeSchneidetBox(0, 0, 10, 10, [4, 4, 6, 6]), 'Diagonale trifft');
  check(!streckeSchneidetBox(0, 0, 10, 0, [4, 4, 6, 6]), 'Waagerechte darüber trifft nicht');
  check(streckeSchneidetBox(5, -5, 5, 5, [4, 0, 6, 2]), 'Senkrechte quer trifft');
  check(!streckeSchneidetBox(0, 0, 3, 3, [4, 4, 6, 6]), 'zu kurz');
});

run('Beschriftung: ein freier Punkt bekommt die nächste Lage ohne Führungslinie', () => {
  const r = legeBeschriftungen({ punkte: [{ x: 50, y: 50, w: 10, h: 3.3 }] });
  check(r.length === 1 && r[0].frei && r[0].fuehrung === null, 'frei, ohne Führung');
  check(Math.abs(r[0].box[0] - 51.7) < 1e-9 && Math.abs(r[0].box[3] - 49.6) < 1e-9 || r[0].box[2] - r[0].box[0] === 10, 'Kasten in Textgröße');
});

run('Beschriftung: mehrere Punkte am Ursprung (N, Sy, S, W, E) überlappen weder sich noch Achsen noch Kurve', () => {
  const punkte = ['N(0 | 0)', 'Sy(0 | 0)', 'S₂(0,29 | 0,14)', 'W(0 | 1)', 'E(0 | 0)', 'T(0,1 | 0)'].map((s, i) => ({ x: 60 + i * 0.8, y: 40 - i * 0.5, w: 3.3 * s.length * 0.5, h: 3.3 }));
  const achsen = [[20, 40, 100, 40], [60, 10, 60, 70]];
  const kurve = [20, 70, 40, 52, 60, 40, 80, 28, 100, 10];
  const zahlen = [[56, 41.5, 59, 44.7], [61, 41.5, 64, 44.7], [56.5, 20, 59, 23]];
  const punktKaesten = punkte.map((p) => [p.x - 0.9, p.y - 0.9, p.x + 0.9, p.y + 0.9]);
  const r = legeBeschriftungen({
    punkte, fest: zahlen.concat(punktKaesten), linien: achsen.concat([kurve]), flaeche: { x0: 16, y0: 6, x1: 106, y1: 74 },
  });
  check(r.length === punkte.length, 'je Punkt eine Lage');
  r.forEach((l, i) => {
    check(l.frei, `Punkt ${i} frei gelegt`);
    for (const z of zahlen.concat(punktKaesten)) check(!ueber(l.box, z), `Punkt ${i} überdeckt keine Zahl und keinen Punkt`);
    for (const ln of achsen.concat([kurve])) for (let j = 0; j + 3 < ln.length; j += 2) check(!streckeSchneidetBox(ln[j], ln[j + 1], ln[j + 2], ln[j + 3], l.box), `Punkt ${i} schneidet keine Linie`);
    for (let j = 0; j < i; j++) check(!ueber(l.box, r[j].box), `Punkt ${i} und ${j} überlappen nicht`);
    near(l.box[2] - l.box[0], punkte[i].w, 1e-9, 'Breite bleibt');
  });
});

run('Beschriftung: ist nichts frei, steht der Text mit Führungslinie weiter weg oder mit geringsten Kosten', () => {
  // Punkt in einem engen Käfig aus Linien: ringsum Strecken im Abstand 3 mm
  const k = [[47, 47, 53, 47], [53, 47, 53, 53], [53, 53, 47, 53], [47, 53, 47, 47]];
  const r = legeBeschriftungen({ punkte: [{ x: 50, y: 50, w: 8, h: 3.3 }], linien: k, flaeche: { x0: 0, y0: 0, x1: 100, y1: 100 } });
  check(r[0].fuehrung !== null, 'Führungslinie vorhanden');
  check(r[0].frei, 'weiter außen frei');
  const [x1, y1, x2, y2] = r[0].fuehrung;
  check(x1 === 50 && y1 === 50, 'Führung beginnt am Punkt');
  check(x2 >= r[0].box[0] - 1e-9 && x2 <= r[0].box[2] + 1e-9 && y2 >= r[0].box[1] - 1e-9 && y2 <= r[0].box[3] + 1e-9, 'Führung endet am Kasten');
  // Völlig zugestellt: Ergebnis trotzdem vorhanden, frei = false
  const dicht = [];
  for (let y = 0; y <= 100; y += 2) dicht.push([0, y, 100, y]);
  const r2 = legeBeschriftungen({ punkte: [{ x: 50, y: 50, w: 8, h: 3.3 }], linien: dicht, flaeche: { x0: 0, y0: 0, x1: 100, y1: 100 } });
  check(r2.length === 1 && r2[0].frei === false, 'nichts frei gemeldet');
});

run('Beschriftung: Kästen innerhalb der Fläche, Reihenfolge der Punkte entscheidet', () => {
  const r = legeBeschriftungen({ punkte: [{ x: 99, y: 5, w: 12, h: 3.3 }, { x: 99.5, y: 5.5, w: 12, h: 3.3 }], flaeche: { x0: 0, y0: 0, x1: 110, y1: 60 } });
  for (const l of r) check(l.box[0] >= 0 && l.box[2] <= 110 && l.box[1] >= 0 && l.box[3] <= 60, 'in der Fläche');
  check(!ueber(r[0].box, r[1].box), 'getrennt');
});

run('Beschriftung: Flächentext steht mittig, wenn frei; sonst daneben, nie auf Kurve, Tangente oder Zahlen', () => {
  const kurve = [20, 60, 60, 20, 100, 60];                 // Parabelähnlich: Dach
  const tangente = [20, 40, 100, 40];
  const zahlen = [[58, 41, 62, 44.5]];
  const frei = legeBeschriftungen({ punkte: [{ x: 60, y: 55, w: 22, h: 3.3, mitte: true }], linien: [kurve, tangente], fest: zahlen });
  check(Math.abs((frei[0].box[0] + frei[0].box[2]) / 2 - 60) < 1e-9 && Math.abs((frei[0].box[1] + frei[0].box[3]) / 2 - 55) < 1e-9, 'mittig');
  // Mitte auf der Tangente: weicht aus
  const r = legeBeschriftungen({ punkte: [{ x: 60, y: 40, w: 22, h: 3.3, mitte: true }, { x: 98, y: 40, w: 20, h: 3.3 }], linien: [kurve, tangente], fest: zahlen });
  r.forEach((l, i) => {
    check(l.frei, `Text ${i} frei`);
    for (const ln of [kurve, tangente]) for (let j = 0; j + 3 < ln.length; j += 2) check(!streckeSchneidetBox(ln[j], ln[j + 1], ln[j + 2], ln[j + 3], l.box), `Text ${i} schneidet keine Linie`);
    for (const z of zahlen) check(!ueber(l.box, z), `Text ${i} überdeckt keine Zahl`);
  });
  check(!ueber(r[0].box, r[1].box), 'Texte getrennt');
});
