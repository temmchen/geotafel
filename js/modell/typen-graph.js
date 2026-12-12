// typen-graph.js – Objekttyp Graph (Funktionsgraph, F10; rein, ohne DOM). Felder siehe js/kern/graph.js.
// (x|y) ist die linke obere Ecke der Zeichenfläche b × h (mm); Bereich und Einheit liegen im Objekt, der Inhalt
// (Funktionen, Parameter, Markierungen) steht in Werten und wandert beim Verschieben ohne Umrechnung mit.
// Treffer: Rand, Achsen, Kurven und Markierungen – das Innere bleibt frei, damit man darüber schreiben und
// radieren kann, ohne den Graphen zu erwischen (Antippen eines Rands, einer Achse oder Kurve wählt ihn, der Doppeltipp
// öffnet das Fenster „Funktionsgraph“ auch im Inneren).
// Verschieben und gleichmäßiges Skalieren (die Einheit wächst mit, die Werte bleiben); Drehen und Spiegeln nicht.
import { registriereTyp, zerlege, abbilde } from './objekte.js';
import { abstandPunktStrecke } from '../kern/geometrie.js';
import {
  abbildung, kompiliere, legendenHoehe, markenPunkte, abstandZurKurve, RAND, MIN_ZEICHENFLAECHE, MAX_ZEICHENFLAECHE,
} from '../kern/graph.js';

function graphGrenzen(o) {
  return [o.x - RAND.links, o.y - RAND.oben - (o.titel ? 2 : 0), o.x + o.b + RAND.rechts, o.y + o.h + RAND.unten + legendenHoehe(o)];
}

/// liegt (x|y) in der Zeichenfläche (mit Rand tol)?
export function imGraph(o, x, y, tol = 0) {
  return x >= o.x - tol && x <= o.x + o.b + tol && y >= o.y - tol && y <= o.y + o.h + tol;
}

function graphTreffer(o, x, y, tol) {
  const x1 = o.x + o.b, y1 = o.y + o.h;
  // Rahmen
  if (imGraph(o, x, y, tol) && (Math.abs(x - o.x) <= tol || Math.abs(x - x1) <= tol || Math.abs(y - o.y) <= tol || Math.abs(y - y1) <= tol)) return true;
  if (imGraph(o, x, y, tol)) {
    const a = abbildung(o), r = o.bereich;
    if (o.achsen !== false) {
      const ax = a.zuMm(0, 0);
      if (r.yMin <= 0 && r.yMax >= 0 && Math.abs(y - ax[1]) <= tol) return true;
      if (r.xMin <= 0 && r.xMax >= 0 && Math.abs(x - ax[0]) <= tol) return true;
    }
    for (const p of markenPunkte(o)) if (Math.hypot(x - p[0], y - p[1]) <= tol * 1.5) return true;
    let k;
    try { k = kompiliere(o); } catch (e) { k = null; }
    if (k) {
      for (const z of k.fns) {
        if (!z.f || !z.sichtbar) continue;
        if (abstandZurKurve(o, z.f, x, y, tol) <= tol) return true;
      }
    }
  }
  return false;
}

registriereTyp('graph', {
  doppeltipp: true,
  grenzen: graphGrenzen,
  treffer: graphTreffer,
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  // Ecken der Zeichenfläche, Ursprung und die Punkte der Markierungen (Nullstellen, Extrema, Schnittpunkte …)
  fangPunkte: (o) => {
    const a = abbildung(o);
    const aus = [[o.x, o.y, 'ende'], [o.x + o.b, o.y, 'ende'], [o.x + o.b, o.y + o.h, 'ende'], [o.x, o.y + o.h, 'ende']];
    const r = o.bereich;
    if (r.xMin <= 0 && r.xMax >= 0 && r.yMin <= 0 && r.yMax >= 0) aus.push([...a.zuMm(0, 0), 'zentrum']);
    for (const p of markenPunkte(o)) if (imGraph(o, p[0], p[1], 0.01)) aus.push([p[0], p[1], 'punkt']);
    return aus;
  },
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.drehung) > 1e-9 || !(z.faktor > 0)) return null;
    const b = o.b * z.faktor, h = o.h * z.faktor;
    if (b < MIN_ZEICHENFLAECHE || h < MIN_ZEICHENFLAECHE || b > MAX_ZEICHENFLAECHE || h > MAX_ZEICHENFLAECHE) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    const e = o.einheit || { x: o.b / (o.bereich.xMax - o.bereich.xMin), y: o.h / (o.bereich.yMax - o.bereich.yMin) };
    return { x, y, b, h, einheit: { x: e.x * z.faktor, y: e.y * z.faktor } };
  },
});
