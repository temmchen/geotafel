// graph-faelle.mjs – die zehn Testfunktionen der Abnahme von F10 (Funktionsgraph): Term f, zweiter Term g (für
// Schnittpunkte und die Fläche zwischen den Kurven), Parameter, Bereich, Stelle x0 der Tangente und Grenzen a, b.
// Dieselbe Liste benutzen tests/graph.test.mjs (Rechenkern der Geotafel) und tests/graph-referenz-rpn42.mjs
// (rechnet die Referenzwerte mit den Original-Werkzeugen von RPN42).
export const FAELLE = [
  { id: 'kubisch', f: '0.5x^3 - 3x + 1', g: 'x/2', bereich: [-4, 4, -6, 6], x0: 1, a: -2, b: 2 },
  { id: 'quartisch', f: 'x^4 - 2x^2', g: '0.5', bereich: [-2.5, 2.5, -2, 3], x0: 0.5, a: -1.5, b: 1.5 },
  { id: 'sinus', f: 'sin(x)', g: '0.5', bereich: [-7, 7, -2, 2], x0: 1, a: 0, b: 6.283185307179586 },
  { id: 'sattel', f: 'x^3', g: 'x', bereich: [-3, 3, -5, 5], x0: 1, a: -1, b: 1 },
  { id: 'doppelt', f: '(x-1)^2*(x+2)', g: 'x+2', bereich: [-4, 3, -5, 10], x0: 0, a: -2, b: 1 },
  { id: 'gauss', f: 'exp(-x^2)', g: '0.5', bereich: [-3, 3, -0.5, 1.5], x0: 0.5, a: -2, b: 2 },
  { id: 'pol', f: '1/x', g: 'x', bereich: [-5, 5, -5, 5], x0: 2, a: 1, b: 3 },
  { id: 'wurzel', f: 'sqrt(x)', g: 'x/3', bereich: [-1, 9, -1, 4], x0: 4, a: 0, b: 9 },
  { id: 'xsinx', f: 'x*sin(x)', g: 'x/2', bereich: [-10, 10, -10, 10], x0: 2, a: 0, b: 6 },
  { id: 'parameter', f: 'a*sin(b*x+c)', g: '0.5*x', parameter: { a: 2, b: 3, c: 0.5 }, bereich: [-4, 4, -3, 3], x0: 0.3, a: -1, b: 1 },
];
