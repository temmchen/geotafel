// graph-referenz-rpn42.mjs – rechnet die Referenzwerte für tests/graph.test.mjs mit den ORIGINAL-Werkzeugen von
// RPN42 (js/graph.js, js/analysis.js, js/numerics.js; MIT, © Tom Bleyer) und schreibt tests/graph-referenz.mjs.
// Nur mit Node, nicht Teil von tests/run.mjs:
//   node tests/graph-referenz-rpn42.mjs [Pfad zu rpn42/js] > tests/graph-referenz.mjs
// Je Testfunktion: Merkmale von f (Nullstellen, y-Achsenabschnitt, Hoch-, Tief-, Wende-, Sattelpunkte, 1600 Stützstellen
// im Bereich), Schnittpunkte f/g, Werte f(x0), f′(x0), f″(x0), Tangente und Normale in x0, bestimmtes Integral von f
// über [a, b], Fläche zwischen f und g über [a, b] mit den Teilstücken und Nullstellen von f − g.
import { FAELLE } from './graph-faelle.mjs';

const wurzel = process.argv[2] || '/Users/tbr/Documents/GitHub/rpn42/js';
const { GraphModel, functionRow } = await import(wurzel + '/graph.js');
const { AnalysisModel } = await import(wurzel + '/analysis.js');

const ART = { zero: 'nullstelle', yIntercept: 'yAchse', maximum: 'maximum', minimum: 'minimum', inflection: 'wendepunkt', saddle: 'sattelpunkt' };
const merkmal = (f) => ({ art: ART[f.kind], x: f.x, y: f.y, index: f.index });

const aus = {};
for (const c of FAELLE) {
  const g = new GraphModel();
  g.setRows([functionRow(`f(x) = ${c.f}`, 0), functionRow(`g(x) = ${c.g}`, 1)]);
  for (const [n, v] of Object.entries(c.parameter || {})) g.setParam(n, v);
  const [xMin, xMax, yMin, yMax] = c.bereich;
  g.view = { xMin, xMax, yMin, yMax };
  g.setSetting('inflections', true);
  const an = g.analysis();
  const zeileF = g.compiled.find((z) => z.name === 'f');
  const merkmale = an.perRow.get(zeileF.id).map(merkmal);
  const schnitt = an.intersections.map((f) => [f.x, f.y]);
  const am = new AnalysisModel();
  am.text = `f(x) = ${c.f}`;
  am.x0 = String(c.x0);
  am.a = String(c.a);
  am.b = String(c.b);
  am.g = `g(x) = ${c.g}`;
  const r = am.compute(g);
  if (!r.ok) throw new Error(c.id + ': ' + r.error);
  const o = r.out;
  aus[c.id] = {
    merkmale, schnitt,
    werte: o.values.map((w) => w[1]),
    tangente: o.tangent, normale: o.normal,
    integral: o.integral, pol: o.pole,
    flaeche: o.area, stuecke: o.pieces, nullstellen: o.zeros,
  };
}
console.log('// graph-referenz.mjs – ERZEUGT von tests/graph-referenz-rpn42.mjs mit den Original-Werkzeugen von RPN42 (nicht von Hand ändern).');
console.log('export default ' + JSON.stringify(aus, null, 1) + ';');
