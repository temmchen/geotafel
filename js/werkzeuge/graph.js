// graph.js – Werkzeug Funktionsgraph (Gruppe 'darstellen', Taste Y).
// Rahmen aufziehen legt ein Koordinatensystem in dieser Größe an (Zeichenfläche rastet auf ganze Einheiten, 1 Einheit
// ≙ 1 cm), Antippen der leeren Tafel eines in Standardgröße (Startart in der Kontextleiste: sin x, a·sin(b·x + c) oder
// leer); danach öffnet sich das Fenster „Funktionsgraph“. Auf einem Graphen zeigt die Ablesehilfe: Finger, Stift oder Maus
// → senkrechte Linie mit den Werten aller Funktionen an dieser Stelle (bleibt kurz stehen); das Antippen wählt den Graphen.
// Doppeltipp auf einen Graphen (Werkzeug Funktionsgraph oder Auswahl) öffnet das Fenster. Verschieben, Skalieren,
// Beschriften und Darüberschreiben gehen mit den allgemeinen Werkzeugen. app.js ruft über pakete/graph.js einrichten(k) auf.
import { registriereWerkzeug } from './register.js';
import { neueId, treffer } from '../modell/objekte.js';
import '../modell/typen-graph.js';
import { imGraph } from '../modell/typen-graph.js';
import '../ansicht/zeichner-graph.js';
import { tafel } from '../ansicht/stile.js';
import { schreibeZeile } from '../ansicht/zeichner-text.js';
import { textBreite } from '../kern/beschriftung.js';
import { zahl } from '../kern/zahlformat.js';
import { neuerGraph, kompiliere, abbildung, STARTARTEN, RAND } from '../kern/graph.js';
import { oeffneGraph, graphFensterOffen, schliesseGraphFenster, bindeGraph, einrichten as fensterEinrichten } from '../panels/graph.js';

export const GRAPH_STIL = { start: 'funktion' };
const STANDARD = { b: 120, h: 80 };      // mm
const MIN_ZUG = 20;                        // mm: kleinere Rahmen gelten als Tipp
const STEHEN_MS = 2600;

const stilVon = (k) => k.stil('graph', GRAPH_STIL);

let zug = null;          // { art: 'rahmen', a, b } | { art: 'ablesen', id, x }
let ablesung = null;     // { id, x }
let stehTimer = 0;
let eingerichtet = false;

/// oberster Graph, dessen Zeichenfläche (mit Rand) den Punkt enthält; verdeckt: liegt ein anderes Objekt (ein darüber
/// geschriebener Strich, ein Text) an der Stelle weiter oben, gehört der Punkt diesem und nicht dem Graphen
export function graphBei(k, x, y, rand = 4, verdeckt = false) {
  const liste = k.seite().objekte;
  const tol = 3 / k.kamera.massstab;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.versteckt) continue;
    if (o.typ === 'graph') { if (imGraph(o, x, y, rand)) return o; continue; }
    if (verdeckt && !o.gesperrt && treffer(o, x, y, tol)) return null;
  }
  return null;
}

function lege(k, o) {
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
  k.setzeAuswahl([o.id]);
  oeffneGraph(k, o.id);
}

function neuesObjekt(k, x, y, b, h) {
  const start = STARTARTEN[stilVon(k).start] ? stilVon(k).start : 'funktion';
  return { id: neueId(), ...neuerGraph(x, y, b, h, { start }) };
}

function stehenLassen(k) {
  clearTimeout(stehTimer);
  stehTimer = setTimeout(() => { ablesung = null; k.plane('aktiv'); }, STEHEN_MS);
}

/// Ablesung zeichnen (Weltkoordinaten): senkrechte Linie, Punkte auf den Kurven, Kasten mit den Werten
function zeichneAblesung(ctx, u, k) {
  const o = k.seite().objekte.find((q) => q.id === ablesung.id);
  if (!o) return;
  const a = abbildung(o);
  const px = 1 / k.kamera.massstab;
  const x = Math.max(o.bereich.xMin, Math.min(o.bereich.xMax, ablesung.x));
  const [mx] = a.zuMm(x, 0);
  const kompiliert = kompiliere(o);
  const zeilen = [];
  ctx.save();
  ctx.strokeStyle = u.farbe('grau');
  ctx.lineWidth = 1.2 * px;
  ctx.setLineDash([5 * px, 4 * px]);
  ctx.beginPath(); ctx.moveTo(mx, a.y0); ctx.lineTo(mx, a.y1); ctx.stroke();
  ctx.setLineDash([]);
  const rand = tafel(u.tafel).grund;
  zeilen.push({ farbe: u.farbe('tinte'), text: 'x = ' + zahl(x, 3, { kuerzen: true }) });
  for (const z of kompiliert.fns) {
    if (!z.f || !z.sichtbar) continue;
    const y = z.f(x);
    zeilen.push({ farbe: u.farbe(z.farbe), text: `${z.name} = ${Number.isFinite(y) ? zahl(y, 3, { kuerzen: true }) : '–'}` });
    if (!Number.isFinite(y)) continue;
    const [, my] = a.zuMm(x, y);
    if (my < a.y0 - 2 || my > a.y1 + 2) continue;
    ctx.fillStyle = u.farbe(z.farbe);
    ctx.strokeStyle = rand;
    ctx.lineWidth = 2 * px;
    ctx.beginPath(); ctx.arc(mx, my, 5 * px, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
  }
  // Kasten rechts oben neben der Linie (innerhalb der Sicht)
  const g = 15 * px;
  const b = Math.max(...zeilen.map((z) => textBreite(z.text, g))) + 16 * px, h = zeilen.length * g * 1.35 + 8 * px;
  let bx = mx + 10 * px, by = a.y0 + 6 * px;
  if (bx + b > a.x1 + RAND.rechts * 0.5) bx = mx - b - 10 * px;
  const s = u.sicht;
  if (s) { if (bx + b > s[2]) bx = s[2] - b; if (bx < s[0]) bx = s[0]; if (by + h > s[3]) by = s[3] - h; }
  ctx.fillStyle = u.dunkel ? '#1D2026' : '#FFFFFF';
  ctx.strokeStyle = u.farbe('grau');
  ctx.lineWidth = 1.5 * px;
  ctx.beginPath(); ctx.rect(bx, by, b, h); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  zeilen.forEach((z, i) => {
    ctx.fillStyle = z.farbe;
    schreibeZeile(ctx, z.text, bx + 8 * px, by + 4 * px + g * 1.35 * (i + 0.5), g, i === 0, false, null);
  });
  ctx.restore();
}

registriereWerkzeug({
  id: 'graph',
  gruppe: 'darstellen',
  symbol: 'graph',
  taste: 'Y',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  stil: GRAPH_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'start', text: 'graph.start',
      werte: Object.keys(STARTARTEN).map((v) => ({ wert: v, text: 'graph.start.' + v })),
      lies: (k) => stilVon(k).start,
      setze: (k, w) => k.setzeStil('graph', { start: w }),
    },
    {
      art: 'knopf', id: 'graph-fenster', text: 'graph.fenster', symbol: 'graph',
      aus: (k) => !Array.from(k.zustand.auswahl).some((id) => k.seite().objekte.some((o) => o.id === id && o.typ === 'graph')),
      setze: (k) => {
        const g = k.seite().objekte.find((o) => o.typ === 'graph' && k.zustand.auswahl.has(o.id));
        if (g) oeffneGraph(k, g.id);
      },
    },
  ],
  aktiviert(k) { fensterEinrichten(k); },
  beginn(e, k) {
    clearTimeout(stehTimer);
    const o = graphBei(k, e.x, e.y);
    if (o) { zug = { art: 'ablesen', id: o.id }; ablesung = { id: o.id, x: abbildung(o).zuWert(e.x, e.y)[0] }; k.plane('aktiv'); return; }
    ablesung = null;
    zug = { art: 'rahmen', a: [e.x, e.y], b: [e.x, e.y] };
  },
  zug(e, k) {
    if (!zug) return;
    if (zug.art === 'ablesen') {
      const o = k.seite().objekte.find((q) => q.id === zug.id);
      if (o) { ablesung = { id: o.id, x: abbildung(o).zuWert(e.x, e.y)[0] }; k.plane('aktiv'); }
      return;
    }
    zug.b = [e.x, e.y];
    k.plane('aktiv');
  },
  ende(e, k) {
    const z = zug;
    zug = null;
    if (!z) return;
    if (z.art === 'ablesen') {
      stehenLassen(k);
      k.setzeAuswahl([z.id]);
      bindeGraph(k, z.id);            // ist das Fenster offen, zeigt es jetzt diesen Graphen
      return;
    }
    const b = Math.abs(z.b[0] - z.a[0]), h = Math.abs(z.b[1] - z.a[1]);
    k.plane('aktiv');
    if (b < MIN_ZUG || h < MIN_ZUG) return;     // der Tipp legt einen Graphen in Standardgröße an
    lege(k, neuesObjekt(k, Math.min(z.a[0], z.b[0]), Math.min(z.a[1], z.b[1]), b, h));
  },
  abbruch(k) { zug = null; k.plane('aktiv'); },
  tipp(e, k) {
    if (graphBei(k, e.x, e.y)) return;
    if (graphFensterOffen()) { schliesseGraphFenster(); return; }
    lege(k, neuesObjekt(k, e.x - STANDARD.b / 2, e.y - STANDARD.h / 2, STANDARD.b, STANDARD.h));
  },
  zeichneAktiv(ctx, u, k) {
    if (zug && zug.art === 'rahmen') {
      const b = Math.abs(zug.b[0] - zug.a[0]), h = Math.abs(zug.b[1] - zug.a[1]);
      if (b < 1 && h < 1) return;
      u.inWelt(ctx);
      const px = 1 / k.kamera.massstab;
      ctx.strokeStyle = u.farbe('blau');
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeRect(Math.min(zug.a[0], zug.b[0]), Math.min(zug.a[1], zug.b[1]), b, h);
      return;
    }
    if (ablesung) { u.inWelt(ctx); zeichneAblesung(ctx, u, k); }
  },
  deaktiviert(k) { zug = null; ablesung = null; clearTimeout(stehTimer); k.plane('aktiv'); },
});

/// Doppeltipp auf einen Graphen öffnet das Fenster (Werkzeug Funktionsgraph oder Auswahl)
export function einrichten(k) {
  if (eingerichtet) return;
  eingerichtet = true;
  fensterEinrichten(k);
  k.an('doppeltipp', (e) => {
    const w = k.zustand.werkzeug;
    if (w !== 'graph' && w !== 'auswahl') return;
    const o = graphBei(k, e.x, e.y, 2, true);
    if (!o) return;
    k.setzeAuswahl([o.id]);
    oeffneGraph(k, o.id);
  });
  k.an('seite', () => { ablesung = null; });
}
