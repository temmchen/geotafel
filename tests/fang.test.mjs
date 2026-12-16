// fang.test.mjs – Rangfolge, Radius, Schnittpunkte von Kreisbögen, Raster, Winkel-Fang, ausser, Tempo.
import { run, check, near } from './harness.mjs';
import { fange, fangeVersatz } from '../js/kern/fang.js';
import '../js/modell/typen-vektor.js';
import '../js/modell/typen-basis.js';
import '../js/modell/typen-geo.js';

const T = 1e-9;
const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const strecke = (id, von, bis) => ({ id, typ: 'strecke', von, bis, stil });

run('Fang: Rangfolge', () => {
  const objekte = [
    strecke('s1', [0, 0], [40, 0]),
    strecke('s2', [20, -20], [20, 20]),
    { id: 'p', typ: 'punkt', x: 50, y: 50, form: 'kreuz', stil },
    { id: 'k', typ: 'kreis', mitte: [100, 0], r: 10, stil },
  ];
  const q = { objekte };
  let f = fange(1, 1, q, { radius: 3 });
  check(f.art === 'ende' && f.x === 0 && f.y === 0 && f.objekte[0] === 's1', 'Endpunkt');
  f = fange(21, 1, q, { radius: 3 });
  check(f.art === 'schnitt' && Math.abs(f.x - 20) < T && Math.abs(f.y) < T, 'Schnittpunkt der Strecken');
  check(f.objekte.length === 2 && f.objekte.includes('s1') && f.objekte.includes('s2'), 'Schnitt: beide ids');
  // Mitte von s1 ist (20|0) = Schnittpunkt; Mitte von s2 ist ebenfalls (20|0) → Rang 1 gewinnt
  f = fange(49, 51, q, { radius: 3 });
  check(f.art === 'punkt' && f.objekte[0] === 'p', 'Punkt');
  f = fange(101, 1, q, { radius: 3 });
  check(f.art === 'zentrum' && f.x === 100, 'Kreiszentrum');
  f = fange(30, 1.5, q, { radius: 3 });
  check(f.art === 'linie' && f.x === 30 && f.y === 0 && f.objekte[0] === 's1' && f.linie.art === 'strecke', 'auf Linie');
  f = fange(100, 9, q, { radius: 3 });
  check(f.art === 'linie' && Math.abs(f.y - 10) < T, 'auf Kreis');
  // Endpunkt schlägt nähere Mitte nicht? Rang 1 vor Rang 2, auch wenn die Mitte näher liegt
  const o2 = [strecke('a', [0, 0], [4, 0])];
  f = fange(1.8, 0, { objekte: o2 }, { radius: 3 });
  check(f.art === 'ende' && f.x === 0, 'Endpunkt vor näherer Mitte');
  f = fange(1.8, 0, { objekte: o2 }, { radius: 1 });
  check(f.art === 'mitte' && f.x === 2, 'Mitte, wenn kein Endpunkt im Radius');
});

run('Fang: Radius, arten, ausser, versteckt, gesperrt', () => {
  const objekte = [strecke('s', [0, 0], [40, 0])];
  check(fange(5, 5, { objekte }, { radius: 3 }).art === 'frei', 'außerhalb des Radius frei');
  const f = fange(5, 5, { objekte }, { radius: 3 });
  check(f.x === 5 && f.y === 5 && f.objekte.length === 0, 'frei: Zeiger bleibt');
  check(fange(1, 1, { objekte }, { radius: 3, ausser: new Set(['s']) }).art === 'frei', 'ausser');
  check(fange(1, 1, { objekte: [{ ...objekte[0], versteckt: true }] }, { radius: 3 }).art === 'frei', 'versteckt');
  check(fange(1, 1, { objekte: [{ ...objekte[0], gesperrt: true }] }, { radius: 3 }).art === 'ende', 'gesperrt fängt');
  check(fange(1, 1, { objekte }, { radius: 3, arten: new Set(['linie']) }).art === 'linie', 'arten: nur Linie');
  // zusätzliche Linien (Instrumentkante) und Punkte
  const kante = { art: 'strecke', a: [0, 10], b: [100, 10], id: 'lineal' };
  let g = fange(50, 11, { objekte: [], linien: [kante] }, { radius: 2 });
  check(g.art === 'linie' && g.y === 10 && g.objekte[0] === 'lineal', 'Instrumentkante');
  g = fange(50, 11, { objekte: [], linien: [kante] }, { radius: 2, ausser: new Set(['lineal']) });
  check(g.art === 'frei', 'Kante ausgenommen');
  g = fange(60, 1, { objekte: [], punkte: [[60, 0, 'zentrum']] }, { radius: 2 });
  check(g.art === 'zentrum' && g.y === 0, 'zusätzlicher Punkt');
});

run('Fang: Schnittpunkt zweier Kreisbögen (Zirkel)', () => {
  // Mittelsenkrechte von A(0|0), B(60|0): Bögen r = 50 schneiden sich in (30|−40) und (30|40)
  const objekte = [
    { id: 'b1', typ: 'bogen', mitte: [0, 0], r: 50, start: 0.5, ende: 1.5, stil },
    { id: 'b2', typ: 'bogen', mitte: [60, 0], r: 50, start: 1.8, ende: 2.6, stil },
    { id: 'b3', typ: 'bogen', mitte: [0, 0], r: 50, start: -1.5, ende: -0.5, stil },
    { id: 'b4', typ: 'bogen', mitte: [60, 0], r: 50, start: -2.6, ende: -1.8, stil },
  ];
  let f = fange(31.5, -38.8, { objekte }, { radius: 3 });
  check(f.art === 'schnitt', 'oben: Schnitt');
  near(f.x, 30, T, 'oben x');
  near(f.y, -40, T, 'oben y');
  check(f.objekte.includes('b1') && f.objekte.includes('b2'), 'oben: Bögen b1, b2');
  f = fange(29, 41, { objekte }, { radius: 3 });
  check(f.art === 'schnitt' && Math.abs(f.x - 30) < T && Math.abs(f.y - 40) < T, 'unten: Schnitt');
  // Zentrum eines Bogens liegt außerhalb seiner Grenzen und wird trotzdem gefangen
  f = fange(1, 1, { objekte: [objekte[0]] }, { radius: 3 });
  check(f.art === 'zentrum' && f.x === 0 && f.y === 0, 'Bogenzentrum');
});

run('Fang: Raster und Winkel', () => {
  check(fange(10.8, 19.3, {}, { radius: 1.5, raster: 5 }).art === 'raster', 'Raster im Radius');
  const r = fange(10.8, 19.3, {}, { radius: 1.5, raster: 5 });
  check(r.x === 10 && r.y === 20, 'Rasterpunkt');
  check(fange(12.5, 17.5, {}, { radius: 1.5, raster: 5 }).art === 'frei', 'Raster zu weit');
  // Winkel-Fang 15°: Richtung 31° → 30°, Länge bleibt
  const w = 31 * Math.PI / 180;
  const f = fange(100 * Math.cos(w), -100 * Math.sin(w), {}, { radius: 1, von: [0, 0], winkelSchritt: 15 });
  check(f.art === 'winkel', 'Winkel-Fang');
  near(f.x, 100 * Math.cos(Math.PI / 6), T, 'Winkel x');
  near(f.y, -100 * Math.sin(Math.PI / 6), T, 'Winkel y');
  near(Math.hypot(f.x, f.y), 100, T, 'Länge bleibt');
  const w2 = 37 * Math.PI / 180;
  check(fange(100 * Math.cos(w2), -100 * Math.sin(w2), {}, { radius: 1, von: [0, 0], winkelSchritt: 15 }).art === 'frei',
    '37° bleibt frei');
  // Linie mit Winkelstrahl: waagrechte Strecke y = −50, Zeiger nahe dem 45°-Strahl
  const objekte = [strecke('s', [-100, -50], [300, -50])];
  const g = fange(51.5, -49, { objekte }, { radius: 3, von: [0, 0], winkelSchritt: 15 });
  check(g.art === 'linie' && Math.abs(g.x - 50) < T && Math.abs(g.y + 50) < T, 'Schnitt Winkelstrahl–Linie');
  const h = fange(51.5, -49, { objekte }, { radius: 3 });
  check(h.art === 'linie' && h.x === 51.5, 'ohne Winkel: Lotfußpunkt');
  // Raster nachrangig gegenüber Linie
  const l = fange(51, -49, { objekte }, { radius: 3, raster: 10 });
  check(l.art === 'linie', 'Linie vor Raster');
});

run('Fang: 5 000 Objekte', () => {
  let s = 12345;
  const zufall = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const objekte = [];
  for (let i = 0; i < 5000; i++) {
    const x = zufall() * 2000, y = zufall() * 2000;
    const art = i % 4;
    if (art === 0) objekte.push(strecke('o' + i, [x, y], [x + zufall() * 60 - 30, y + zufall() * 60 - 30]));
    else if (art === 1) objekte.push({ id: 'o' + i, typ: 'kreis', mitte: [x, y], r: 5 + zufall() * 30, stil });
    else if (art === 2) objekte.push({ id: 'o' + i, typ: 'punkt', x, y, form: 'punkt', stil });
    else objekte.push({ id: 'o' + i, typ: 'polygon', punkte: [x, y, x + 20, y, x + 10, y + 15], geschlossen: true, stil });
  }
  objekte.push({ id: 'g', typ: 'gerade', von: [0, 1000], bis: [1, 1001], stil });
  const q = { objekte };
  const n = 200;
  const t0 = Date.now();
  let gefangen = 0;
  for (let i = 0; i < n; i++) {
    const f = fange(zufall() * 2000, zufall() * 2000, q, { radius: 4, raster: 5, von: [1000, 1000], winkelSchritt: 15 });
    if (f.art !== 'frei') gefangen++;
  }
  const mittel = (Date.now() - t0) / n;
  check(mittel < 5, `im Mittel unter 5 ms (gemessen ${mittel.toFixed(2)} ms)`);
  check(gefangen > 0, 'es wird auch gefangen');
});

const nah = (a, b, tol) => Math.abs(a - b) <= tol;
run('Fang beim Verschieben: Kopf an Fuß, Linie, Raster, frei', () => {
  const vek = (id, von, bis) => ({ id, typ: 'vektor', von, bis, stil });
  const a = vek('a', [0, 0], [30, 0]);
  const b = vek('b', [3, 40], [13, 20]);
  // b so verschieben, dass sein Fuß fast an der Spitze von a liegt → Fuß genau auf (30|0)
  let f = fangeVersatz([b], [a, b], 26, -39, { radius: 3, ausser: new Set(['b']) });
  check(f.art === 'ende' && nah(f.dx, 27, T) && nah(f.dy, -40, T), 'Fuß von b rastet an der Spitze von a ein');
  check(f.x === 30 && f.y === 0 && f.objekte[0] === 'a', 'Markierung an der Spitze, Ziel a');
  // Spitze von b an den Fuß von a (Differenz): Spitze (13|20) → (0|0)
  f = fangeVersatz([b], [a, b], -12, -21, { radius: 3, ausser: new Set(['b']) });
  check(f.art === 'ende' && nah(f.dx, -13, T) && nah(f.dy, -20, T), 'Spitze von b an den Fuß von a');
  // außerhalb des Radius: frei, Versatz unverändert
  f = fangeVersatz([b], [a, b], 50, 50, { radius: 3, ausser: new Set(['b']) });
  check(f.art === 'frei' && f.dx === 50 && f.dy === 50, 'frei außerhalb des Radius');
  // Endpunkt auf eine Linie: Fuß von b nahe der Mitte des Schafts von a … die Mitte (Rang 2) geht vor der Linie
  f = fangeVersatz([b], [a, b], 7, -39, { radius: 3, ausser: new Set(['b']) });
  check(f.art === 'linie' && nah(f.dy, -40, T) && nah(f.dx, 7, T), 'Fuß rastet auf dem Schaft ein');
  // Raster: nur nahe am Rasterpunkt (höchstens 35 % der Rasterweite)
  f = fangeVersatz([b], [], 1.2, 0.8, { radius: 4, raster: 5 });
  check(f.art === 'raster' && nah(f.dx, 2, T) && nah(f.dy, 0, T), 'Raster: Fuß (3|40) → (5|40)');
  f = fangeVersatz([b], [], 0, 2.5, { radius: 4, raster: 5 });
  check(f.art === 'frei', 'Raster: zwischen den Rasterpunkten frei');
  // Kopie (ohne ausser): die Kopie von a rastet mit dem Fuß an der eigenen Spitze ein (2·a)
  f = fangeVersatz([a], [a], 29, 1, { radius: 3 });
  check(f.art === 'ende' && nah(f.dx, 30, T) && nah(f.dy, 0, T), 'Kopie Kopf an Fuß am Original');
  // ohne Radius, ohne Objekte, ohne Fangpunkte: frei
  check(fangeVersatz([b], [a], 26, -39, { radius: 0 }).art === 'frei', 'Radius 0');
  check(fangeVersatz([], [a], 1, 1, { radius: 3 }).art === 'frei', 'nichts bewegt');
  check(fangeVersatz([{ id: 't', typ: 'gibtsnicht' }], [a], 1, 1, { radius: 3, raster: 5 }).art === 'frei', 'ohne Fangpunkte');
  // versteckte Ziele fangen nicht
  f = fangeVersatz([b], [{ ...a, versteckt: true }], 26, -39, { radius: 3 });
  check(f.art === 'frei', 'verstecktes Ziel');
});
