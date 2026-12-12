// radieren.test.mjs – Teilradierer: Schnittstellen, unberührt, ganz weg, Druck, Rückgängig über Operationen.
import { run, check, near } from './harness.mjs';
import { radiereStrich, beruehrtGrenzen, wegGrenzen } from '../js/kern/radieren.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { Verlauf } from '../js/modell/verlauf.js';
import { klon } from '../js/modell/objekte.js';

function json(v) {
  return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
    ? Object.keys(x).sort().reduce((o, s) => { o[s] = x[s]; return o; }, {}) : x);
}

/// Koordinaten gleich bis auf Rundungsrauschen (1e-9 mm)
function gleich(a, b) {
  return a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
}

run('Radieren: Strich mittig durchtrennt', () => {
  // waagrechter Strich 0 … 100, Radierer als Punkt bei 50 mit Radius 5
  const r = radiereStrich([0, 0, 100, 0], null, [50, 0], 5);
  check(r && r.length === 2, 'zwei Reststücke');
  check(gleich(r[0].punkte, [0, 0, 45, 0]), 'linkes Stück endet genau bei 45');
  check(gleich(r[1].punkte, [55, 0, 100, 0]), 'rechtes Stück beginnt genau bei 55');
  check(r[0].druck === null && r[1].druck === null, 'ohne Druck');
  // senkrechter Radierzug quer durch (Kapsel)
  const q = radiereStrich([0, 10, 50, 10, 100, 10], null, [30, -20, 30, 40], 2);
  check(q && q.length === 2, 'Kapsel: zwei Stücke');
  check(gleich(q[0].punkte, [0, 10, 28, 10]), 'Kapsel: links genau bis 28');
  check(gleich(q[1].punkte, [32, 10, 50, 10, 100, 10]), 'Kapsel: rechts ab 32, Eckpunkt bleibt');
  // schräger Schnitt: Schnittpunkte liegen genau auf dem Kreis
  const s = radiereStrich([0, 0, 10, 10], null, [5, 4], 3);
  check(s.length === 2, 'schräg: zwei Stücke');
  const e = s[0].punkte, f = s[1].punkte;
  near(Math.hypot(e[2] - 5, e[3] - 4), 3, 1e-12, 'Ende auf dem Kreis');
  near(Math.hypot(f[0] - 5, f[1] - 4), 3, 1e-12, 'Anfang auf dem Kreis');
});

run('Radieren: unberührt und ganz weg', () => {
  check(radiereStrich([0, 0, 100, 0], null, [50, 20], 5) === null, 'daneben → null');
  check(radiereStrich([0, 0, 100, 0], null, [50, 5], 5) === null, 'nur gestreift → null');
  check(radiereStrich([0, 0, 100, 0], null, [50, 20, 60, 30], 5) === null, 'Zug daneben → null');
  const w = radiereStrich([0, 0, 10, 0, 10, 5], [0.2, 0.4, 0.6], [5, 2], 20);
  check(Array.isArray(w) && w.length === 0, 'ganz überdeckt → []');
  check(json(radiereStrich([3, 3], null, [3.5, 3], 1)) === '[]', 'Punktstrich getroffen → []');
  check(radiereStrich([3, 3], null, [9, 3], 1) === null, 'Punktstrich daneben → null');
});

run('Radieren: Enden und kleine Reste', () => {
  const a = radiereStrich([0, 0, 100, 0], null, [0, 0], 10);
  check(a.length === 1 && gleich(a[0].punkte, [10, 0, 100, 0]), 'Anfang abgeschnitten');
  const b = radiereStrich([0, 0, 100, 0], null, [100, 0, 95, 0], 10);
  check(b.length === 1 && gleich(b[0].punkte, [0, 0, 85, 0]), 'Ende abgeschnitten (Zug)');
  const c = radiereStrich([0, 0, 100, 0], null, [50.1, 0], 50);
  check(c.length === 0, 'Rest kürzer als 0,2 mm fällt weg');
  const d = radiereStrich([0, 0, 100, 0], null, [20, 0, 80, 0], 1);
  check(d.length === 2 && gleich(d[0].punkte, [0, 0, 19, 0]) && gleich(d[1].punkte, [81, 0, 100, 0]), 'langer Zug längs');
  // mehrere Lücken in einem Teilstück
  const m = radiereStrich([0, 0, 100, 0], null, [20, -10, 20, 10, 60, 10, 60, -10], 2);
  check(m.length === 3, 'drei Stücke');
  check(gleich(m[1].punkte, [22, 0, 58, 0]), 'mittleres Stück exakt');
});

run('Radieren: Druck interpoliert', () => {
  const r = radiereStrich([0, 0, 100, 0], [0, 1], [50, 0], 10);
  check(r.length === 2 && r[0].druck.length === 2 && r[1].druck.length === 2, 'Druck je Punkt');
  near(r[0].druck[1], 0.4, 1e-12, 'Druck am Schnitt links');
  near(r[1].druck[0], 0.6, 1e-12, 'Druck am Schnitt rechts');
  check(r[0].druck[0] === 0 && r[1].druck[1] === 1, 'Enddruck unverändert');
  const p = radiereStrich([0, 0, 10, 0, 20, 0], [0.2, 0.8, 0.4], [20, 0], 5);
  check(p.length === 1 && gleich(p[0].punkte, [0, 0, 10, 0, 15, 0]), 'Eckpunkt bleibt erhalten');
  near(p[0].druck[2], 0.6, 1e-12, 'Druck am Schnitt 0,6');
  check(radiereStrich([0, 0, 10, 0], [1], [5, 0], 1)[0].druck === null, 'unpassender Druck → ohne Druck');
});

run('Radieren: Grenzen-Vortest', () => {
  const g = wegGrenzen([10, 20, 30, 5], 2);
  check(json(g) === json([8, 3, 32, 22]), 'Weg-Grenzen mit Radius');
  check(beruehrtGrenzen([0, 0, 9, 9], [10, 20, 30, 5], 2), 'überlappt');
  check(!beruehrtGrenzen([0, 0, 7, 9], [10, 20, 30, 5], 2), 'weit weg');
});

run('Radieren: Rückgängig stellt exakt wieder her', () => {
  const dok = neuesDokument();
  const s = dok.seiten[0];
  const stil = { farbe: 'rot', staerke: 1, art: 'voll' };
  s.objekte.push(
    { id: 'u', typ: 'strecke', von: [0, 0], bis: [1, 1], stil },
    { id: 'z', typ: 'strich', punkte: [0, 0, 40, 0, 40, 40], druck: [0.3, 0.5, 0.9], stil, marker: true },
    { id: 'o', typ: 'text', x: 0, y: 0, text: 'x', groesse: 4, stil },
  );
  const v = new Verlauf(dok);
  const vorher = json(dok);
  const kette = 'zug1';
  // zwei Abschnitte eines Zuges, jeweils wie im Werkzeug: entfernen + Reststücke an derselben Stelle
  const schritt = (pfad) => {
    const liste = s.objekte;
    for (let i = liste.length - 1; i >= 0; i--) {
      const o = liste[i];
      if (o.typ !== 'strich') continue;
      const rest = radiereStrich(o.punkte, o.druck || null, pfad, 2);
      if (!rest) continue;
      const ops = [{ art: 'entfernen', seite: s.id, id: o.id }];
      rest.forEach((r, j) => {
        const neu = klon(o);
        neu.id = o.id + '-' + pfad[0] + '-' + j;
        neu.punkte = r.punkte;
        neu.druck = r.druck;
        ops.push({ art: 'hinzufuegen', seite: s.id, objekt: neu, index: i + j });
      });
      v.ausfuehren({ art: 'gruppe', ops }, kette);
    }
  };
  schritt([20, -5, 20, 5]);
  check(s.objekte.length === 4, 'nach Schnitt 1: zwei Reststücke');
  check(s.objekte[1].marker === true && json(s.objekte[1].stil) === json(stil), 'Stil und marker bleiben');
  check(s.objekte[0].id === 'u' && s.objekte[3].id === 'o', 'Reihenfolge erhalten');
  schritt([35, 20, 45, 20]);
  check(s.objekte.length === 5, 'nach Schnitt 2: drei Reststücke');
  v.rueckgaengig(s.id);
  check(json(dok) === vorher, 'ein Rückgängig: exakt der Ausgangszustand');
  check(!v.kannRueck(s.id), 'der ganze Zug war ein Schritt');
  v.wiederholen(s.id);
  check(s.objekte.length === 5, 'Wiederholen: wieder drei Reststücke');
});

run('Radieren: 2000 Striche schnell', () => {
  // 2000 Striche mit je 50 Punkten; ein Radierabschnitt mit Grenzen-Vortest
  const striche = [];
  for (let i = 0; i < 2000; i++) {
    const p = [];
    for (let j = 0; j < 50; j++) p.push((i % 50) * 10 + j * 0.2, Math.floor(i / 50) * 10 + Math.sin(j) );
    striche.push({ p, g: wegGrenzen(p, 0) });
  }
  const t0 = Date.now();
  let n = 0;
  for (let z = 0; z < 60; z++) {
    const pfad = [z * 5, 50, z * 5 + 5, 52];
    for (const s of striche) {
      if (!beruehrtGrenzen(s.g, pfad, 3)) continue;
      if (radiereStrich(s.p, null, pfad, 3)) n++;
    }
  }
  const dt = Date.now() - t0;
  check(n > 0, 'einige Striche getroffen');
  check(dt < 600, '60 Abschnitte über 2000 Striche unter 600 ms (' + dt + ' ms)');
});
