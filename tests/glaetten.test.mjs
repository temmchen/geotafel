// glaetten.test.mjs – Glättung beim Zeichnen, Vereinfachung (Druck wandert mit), Runden.
import { run, check, near } from './harness.mjs';
import { Glaetter, vereinfache, runde } from '../js/kern/glaetten.js';

run('Glätten: Glaetter', () => {
  const g0 = new Glaetter(0);
  g0.punkt(0, 0);
  const p = g0.punkt(10, 5);
  check(p[0] === 10 && p[1] === 5, 'Stärke 0 folgt genau');
  const g = new Glaetter(0.5);
  const a = g.punkt(3, 4);
  check(a[0] === 3 && a[1] === 4, 'erster Punkt unverändert');
  const b = g.punkt(13, 4);
  check(b[0] > 3 && b[0] < 13, 'folgt mit Abstand');
  let q;
  for (let i = 0; i < 200; i++) q = g.punkt(13, 4);
  near(q[0], 13, 1e-6, 'nähert sich dem Ziel');
  const g9 = new Glaetter(5);
  g9.punkt(0, 0);
  check(g9.punkt(10, 0)[0] > 0, 'auch bei Übermaß bewegt er sich');
});

run('Glätten: vereinfache', () => {
  const gerade = [], druck = [];
  for (let i = 0; i <= 10; i++) { gerade.push(i, 2 * i); druck.push(i / 10); }
  const v = vereinfache(gerade, druck, 0.1);
  check(v.punkte.join() === '0,0,10,20', 'Gerade → zwei Punkte');
  check(v.druck.join() === '0,1', 'Druck der Endpunkte');
  const ecke = [0, 0, 5, 0.01, 10, 0, 10, 10];
  const w = vereinfache(ecke, null, 0.1);
  check(w.punkte.join() === '0,0,10,0,10,10', 'Ecke bleibt, kleine Delle fällt');
  check(w.druck === null, 'ohne Druck bleibt null');
  const z = vereinfache(ecke, [1, 2, 3, 4], 0);
  check(z.punkte.join() === ecke.join() && z.druck.join() === '1,2,3,4', 'Toleranz 0: Kopie');
  check(z.punkte !== ecke, 'Kopie, nicht dasselbe Array');
  const kurz = vereinfache([1, 1, 2, 2], [0.3, 0.4], 1);
  check(kurz.punkte.join() === '1,1,2,2', 'zwei Punkte bleiben');
  const zurueck = vereinfache([0, 0, 10, 0, 0, 0], null, 0.5);
  check(zurueck.punkte.join() === '0,0,10,0,0,0', 'Hin und zurück: Umkehrpunkt bleibt');
});

run('Glätten: runde', () => {
  check(runde([1.234, -5.678, 0.005]).join() === '1.23,-5.68,0.01', 'auf Hundertstel');
});
