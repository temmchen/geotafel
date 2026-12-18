// achsenkreuz.test.mjs – Rechenkern des Achsenkreuzes: Achsen prüfen, Abbildung linear und logarithmisch, Linien,
// Zahlen, Lage der Achsen, Fangpunkte, Skalieren.
import { run, check } from './harness.mjs';
import {
  pruefeAchse, felder, vorgabe, neuesAchsenkreuz, abbildung, linien, zahlText, achsenLage, fangPunkte, skaliert, artVon, laenge,
} from '../js/kern/achsenkreuz.js';

const nah = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const gleich = (a, b) => a.length === b.length && a.every((v, i) => nah(v, b[i]));

run('Achsenkreuz', () => {

// Achsen prüfen
check(pruefeAchse({ art: 'lin', min: 0, max: 10, schritt: 2, mm: 5, name: 't' }).mm === 5, 'lineare Achse bleibt');
check(pruefeAchse({ art: 'lin', min: 5, max: 5, schritt: 1, mm: 10 }) === null, 'leerer Bereich abgelehnt');
check(pruefeAchse({ art: 'lin', min: 0, max: 1, schritt: 1, mm: 10 }) === null, 'kürzer als 2 cm abgelehnt');
check(pruefeAchse({ art: 'lin', min: 0, max: 1000, schritt: 1, mm: 1 }) === null, 'zu viele Teilstriche abgelehnt');
check(pruefeAchse({ art: 'log', min: 0, max: 100, mm: 40 }) === null, 'log ab 0 abgelehnt');
check(pruefeAchse({ art: 'log', min: 100, max: 1, mm: 40 }) === null, 'log verkehrt herum abgelehnt');
check(pruefeAchse({ art: 'log', min: 0.1, max: 1000, mm: 30 }).min === 0.1, 'log 0,1 … 1000');
check(pruefeAchse({ art: 'lin', min: 0, max: 10, schritt: 0, mm: 10 }).schritt === 1, 'Teilung 0 → 1');

// Vorgaben und Arten
for (const art of ['linear', 'halblogX', 'halblogY', 'doppeltlog']) {
  const o = neuesAchsenkreuz(100, 100, { art });
  check(!!o && artVon(o) === art, 'Vorgabe ' + art);
  check(nah(o.x + o.b / 2, 100) && nah(o.y + o.h / 2, 100), 'Mitte ' + art);
}

// lineare Abbildung: 1 cm ≙ 2 in x, 1 cm ≙ 1 in y
{
  const o = neuesAchsenkreuz(0, 0, { xa: { art: 'lin', min: -4, max: 6, schritt: 2, mm: 5, name: 'x' }, ya: { art: 'lin', min: 0, max: 5, schritt: 1, mm: 10, name: 'y' } });
  check(o.b === 50 && o.h === 50, 'Größe aus Bereich und Maßstab');
  const a = abbildung(o);
  check(gleich(a.zuMm(-4, 0), [o.x, o.y + o.h]), 'linke untere Ecke');
  check(gleich(a.zuMm(6, 5), [o.x + 50, o.y]), 'rechte obere Ecke');
  const w = a.zuWert(...a.zuMm(1.5, 2.5));
  check(nah(w[0], 1.5) && nah(w[1], 2.5), 'hin und zurück linear');
  check(gleich(linien(o.xa).map((q) => q.wert), [-4, -2, 0, 2, 4, 6]), 'Teilstriche x');
  const l = achsenLage(o);
  check(l.nullX && nah(l.ax, o.x + 20), 'y-Achse bei x = 0');
  check(l.nullY && nah(l.ay, o.y + o.h), 'x-Achse bei y = 0 (unterer Rand)');
  check(zahlText(o.xa, -2) === '−2' && zahlText(o.xa, 4) === '4', 'Zahlen linear');
}
check(zahlText({ art: 'lin', schritt: 0.5 }, 1.5).replace(',', '.') === '1.5', 'Zahl mit halber Teilung');

// logarithmische Abbildung
{
  const o = neuesAchsenkreuz(0, 0, { xa: { art: 'log', min: 1, max: 1000, mm: 40, name: 'f' }, ya: { art: 'lin', min: -40, max: 20, schritt: 20, mm: 1, name: 'A' } });
  check(o.b === 120 && o.h === 60, 'Größe halblog');
  const a = abbildung(o);
  check(nah(a.zuMm(10, -40)[0], o.x + 40) && nah(a.zuMm(100, -40)[0], o.x + 80), 'Dekaden gleich lang');
  check(nah(a.zuMm(2, 0)[0], o.x + 40 * Math.log10(2)), '2 liegt bei lg 2');
  const w = a.zuWert(...a.zuMm(37, 5));
  check(nah(w[0], 37, 1e-6) && nah(w[1], 5), 'hin und zurück log');
  const xs = linien(o.xa);
  check(xs.length === 3 * 9 + 1 && xs.filter((q) => q.haupt).length === 4, '28 Linien, 4 Hauptlinien');
  check(xs[1].wert === 2 && !xs[1].haupt && xs[9].wert === 10 && xs[9].haupt, 'Zwischenlinien 2 … 9');
  const l = achsenLage(o);
  check(!l.nullX && nah(l.ax, o.x), 'y-Achse am linken Rand (log)');
  check(l.nullY && nah(l.ay, o.y + 20), 'x-Achse bei A = 0');
  check(zahlText(o.xa, 100) === '100' && zahlText(o.xa, 0.01).replace(',', '.') === '0.01', 'Zahlen log ausgeschrieben');
  check(zahlText(o.xa, 1e6) === '10⁶' && zahlText(o.xa, 1e-5) === '10⁻⁵', 'Zehnerpotenz');
  const p = fangPunkte(o);
  check(p.length === 5 + 28 * 4, 'Fangpunkte: Ecken, Ursprung, Gitter');
  check(p.some((q) => nah(q[0], o.x + 40 * Math.log10(5)) && nah(q[1], a.zuMm(1, 0)[1])), 'Fang an der Linie 5');
}

// doppeltlog, Skalieren, Grenzen
{
  const o = neuesAchsenkreuz(0, 0, { art: 'doppeltlog' });
  const f = skaliert(o, 0.5);
  check(f.b === o.b / 2 && f.xa.mm === 20 && f.xa.max === 1000, 'Skalieren hält die Werte');
  check(skaliert(o, 0.01) === null, 'zu klein skaliert abgelehnt');
  check(fangPunkte(o).length === 5 + 16, 'zu viele Schnittpunkte → nur Hauptlinien');
  check(laenge(o.ya) === 120, 'Länge der log-Achse');
}
check(felder({ art: 'lin', min: 0, max: 0, schritt: 1, mm: 1 }, vorgabe('linear').ya) === null, 'felder lehnt ab');
check(neuesAchsenkreuz(0, 0, { xa: { art: 'log', min: -1, max: 10, mm: 40 } }) === null, 'kein Objekt aus falschen Werten');
});
