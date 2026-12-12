// schaltzeichen.test.mjs – Typ Schaltzeichen: Raster, Anschlüsse, Grenzen, Treffer, Verschieben, Drehen, Leitungen.
import { run, check, near } from './harness.mjs';
import { grenzen, treffer, verschoben, fangPunkte } from '../js/modell/objekte.js';
import { SCHALT_ARTEN, aufRaster, anschluesse, leitungsPunkte, schaltKasten } from '../js/modell/typen-schaltzeichen.js';

run('Schaltzeichen: Raster und Anschlüsse', () => {
  check(aufRaster(12.4) === 10 && aufRaster(12.6) === 15 && aufRaster(-7.6) === -10 && Object.is(aufRaster(-1), 0), 'auf 5 mm');
  check(SCHALT_ARTEN.length === 12 && new Set(SCHALT_ARTEN).size === 12, 'zwölf Zeichen');
  const o = { typ: 'schaltzeichen', art: 'widerstand', x: 50, y: 40, groesse: 20 };
  check(JSON.stringify(anschluesse(o)) === '[[40,40],[60,40]]', 'Anschlüsse waagerecht');
  const s = anschluesse({ ...o, drehung: Math.PI / 2 });
  near(s[0][0], 50, 1e-9, 'gedreht: unten x'); near(s[0][1], 50, 1e-9, 'gedreht: Anfang unten'); near(s[1][1], 30, 1e-9, 'gedreht: Ende oben');
  check(anschluesse({ ...o, art: 'masse' }).length === 1 && anschluesse({ ...o, art: 'knoten' })[0][0] === 50, 'Masse und Knoten: ein Anschluss');
  const f = fangPunkte(o);
  check(f.length === 2 && f[0][2] === 'ende' && f[1][0] === 60, 'Anschlüsse sind Fangpunkte');
  for (const g of [20, 30]) for (const p of anschluesse({ ...o, groesse: g })) check(p[0] % 5 === 0 && p[1] % 5 === 0, 'Anschlüsse im Raster bei ' + g);
});

run('Schaltzeichen: Grenzen, Treffer, Verschieben', () => {
  for (const art of SCHALT_ARTEN) {
    const o = { typ: 'schaltzeichen', art, x: 50, y: 40, groesse: 20 };
    const g = grenzen(o);
    check(g[2] > g[0] && g[3] > g[1], art + ': Grenzen nicht leer');
    const k = schaltKasten(o);
    check(treffer(o, 50 + (k[0] + k[2]) / 2, 40 + (k[1] + k[3]) / 2, 1), art + ': Mitte getroffen');
    check(!treffer(o, 150, 140, 1), art + ': weit weg nicht getroffen');
    const v = verschoben(o, 5, -10);
    check(v.x === 55 && v.y === 30, art + ': verschoben');
  }
  const o = { typ: 'schaltzeichen', art: 'widerstand', x: 50, y: 40, groesse: 20, drehung: Math.PI / 2 };
  const g = grenzen(o);
  near(g[1], 30, 1e-9, 'senkrecht: oben'); near(g[3], 50, 1e-9, 'senkrecht: unten'); check(g[2] - g[0] < 10, 'senkrecht: schmal');
  check(treffer(o, 50, 32, 1) && !treffer(o, 58, 40, 1), 'Treffer folgt der Drehung');
});

run('Schaltzeichen: Leitungen im Raster', () => {
  check(JSON.stringify(leitungsPunkte([11, 9], [48, 11])) === '[10,10,50,10]', 'waagerecht gerade');
  check(JSON.stringify(leitungsPunkte([10, 10], [50, 30])) === '[10,10,50,10,50,30]', 'zuerst die längere Richtung (waagerecht)');
  check(JSON.stringify(leitungsPunkte([10, 10], [20, 60])) === '[10,10,10,60,20,60]', 'zuerst senkrecht');
  check(leitungsPunkte([10, 10], [11, 11]).length === 0, 'kein Weg: leer');
});
