// vorlagen-uebersicht.js – Kacheln der Vorlagen-Übersicht und ihre Vorschaubilder (rein, ohne DOM).
//   GRUPPEN: [{ id, kacheln: [Kachel] }]        Kachel: { id, vorlage, werte?, name (Sprachschlüssel) } oder { …, schaltung: true }
//   alleKacheln(), kachel(id)
//   kachelZeiger(kachel)  → Zeiger der Vorschau [{ name, groesse, betrag, grad, an?, art?, farbe? }]
//   vorschauSvg(zeiger)   → SVG-Text (viewBox 100 × 100); Spannungen blau, Ströme rot (CSS-Klassen sch-u, sch-i, …)
// Die Vorschau zeigt die echten Zeiger der Vorlage mit ihren Standardwerten (kern/zeiger-vorlagen.js), Längen je
// Größenart auf den größten Zeiger bezogen.
import { berechne } from './zeiger-vorlagen.js';
import { rechne, diagrammPlan } from './schaltung.js';
import { GRAD } from './komplex.js';

const S = { schaltung: 'stern' };
export const GRUPPEN = [
  { id: 'drehstrom', kacheln: [
    { id: 'sternU', vorlage: 'drehstrom', werte: { ...S, I: '', unsym: false } },
    { id: 'sternUI', vorlage: 'drehstrom', werte: { ...S, I: 10, phi: 30, unsym: false } },
    { id: 'dreieckUI', vorlage: 'drehstrom', werte: { schaltung: 'dreieck', I: 10, phi: 30, unsym: false } },
    { id: 'sternUnsym', vorlage: 'drehstrom', werte: { ...S, unsym: true, I1: 10, I2: 6, I3: 4, phi1: 0, phi2: 30, phi3: -45 } },
  ] },
  { id: 'einzel', kacheln: [
    { id: 'r', vorlage: 'r' }, { id: 'l', vorlage: 'l' }, { id: 'c', vorlage: 'c' },
  ] },
  { id: 'reihe', kacheln: [
    { id: 'rl_reihe', vorlage: 'rl_reihe' }, { id: 'rc_reihe', vorlage: 'rc_reihe' }, { id: 'rlc_reihe', vorlage: 'rlc_reihe' },
  ] },
  { id: 'parallel', kacheln: [
    { id: 'rl_parallel', vorlage: 'rl_parallel' }, { id: 'rc_parallel', vorlage: 'rc_parallel' }, { id: 'rlc_parallel', vorlage: 'rlc_parallel' },
  ] },
  { id: 'dreiecke', kacheln: [
    { id: 'widerstand', vorlage: 'widerstand' }, { id: 'leitwert', vorlage: 'leitwert' },
    { id: 'leistung', vorlage: 'leistung' }, { id: 'kompensation', vorlage: 'kompensation' },
  ] },
  { id: 'eigene', kacheln: [
    { id: 'schaltung', schaltung: true },
  ] },
];

for (const g of GRUPPEN) for (const k of g.kacheln) { k.name = 'schaltung.kachel.' + k.id; k.gruppe = g.id; }

export const alleKacheln = () => GRUPPEN.flatMap((g) => g.kacheln);
export const kachel = (id) => alleKacheln().find((k) => k.id === id) || null;

/// Beispiel für die Kachel „Schaltung eingeben“
const BEISPIEL = {
  ausdruck: 'R1 + (L1 || C1)',
  bauteile: { R1: { wert: 100, einheit: 'Ω' }, L1: { wert: 150, einheit: 'Ω' }, C1: { wert: 50, einheit: 'Ω' } },
  f: 50, quelle: { art: 'spannung', betrag: 230, winkel: 0 },
};

/// Zeiger der Vorschau (mit Standardwerten)
export function kachelZeiger(k) {
  if (k.schaltung) {
    const erg = rechne(BEISPIEL);
    return erg.fehler ? [] : diagrammPlan(erg).diagramme[0].zeiger;
  }
  const erg = berechne(k.vorlage, k.werte || {});
  return erg.fehler ? [] : erg.zeiger;
}

const KLASSE = { spannung: 'u', strom: 'i', impedanz: 'z', leistung: 's', leitwert: 'y', sonst: 'z' };
const f2 = (v) => Math.round(v * 100) / 100;

/// SVG der Vorschau: Pfeile von (0|0) bzw. von der Spitze des Vorgängers
export function vorschauSvg(zeiger) {
  if (!zeiger.length) return '';
  const groesst = {};
  for (const z of zeiger) groesst[z.groesse] = Math.max(groesst[z.groesse] || 0, z.betrag);
  const faktor = (g) => (g === 'strom' ? 0.72 : 1) / (groesst[g] || 1);
  const lin = [];
  for (const z of zeiger) {
    const o = typeof z.an === 'number' ? lin[z.an].bis : [0, 0];
    const l = z.betrag * faktor(z.groesse);
    const w = z.grad * GRAD;
    lin.push({ z, von: o, bis: [o[0] + l * Math.cos(w), o[1] + l * Math.sin(w)], w });
  }
  let g = [0, 0, 0, 0];
  for (const e of lin) g = [Math.min(g[0], e.von[0], e.bis[0]), Math.min(g[1], e.von[1], e.bis[1]), Math.max(g[2], e.von[0], e.bis[0]), Math.max(g[3], e.von[1], e.bis[1])];
  const rand = 14;
  const m = Math.min((100 - 2 * rand) / Math.max(1e-9, g[2] - g[0]), (100 - 2 * rand) / Math.max(1e-9, g[3] - g[1]));
  const cx = (g[0] + g[2]) / 2, cy = (g[1] + g[3]) / 2;
  const px = (p) => [f2(50 + (p[0] - cx) * m), f2(50 - (p[1] - cy) * m)];
  let s = '<svg class="sch-vorschau" viewBox="0 0 100 100" aria-hidden="true" focusable="false">';
  for (const e of lin) {
    const a = px(e.von), b = px(e.bis);
    const klasse = e.z.farbe === 'orange' ? 'o' : KLASSE[e.z.groesse] || 'z';
    const strich = e.z.art === 'strich' ? ' stroke-dasharray="3 2.4"' : '';
    // Pfeilspitze: Dreieck am Ende, 7 Einheiten lang
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const ux = dx / len, uy = dy / len;
    const k = Math.min(7, len * 0.6);
    const sp = [f2(b[0] - ux * k), f2(b[1] - uy * k)];
    const p1 = [f2(sp[0] - uy * k * 0.42), f2(sp[1] + ux * k * 0.42)], p2 = [f2(sp[0] + uy * k * 0.42), f2(sp[1] - ux * k * 0.42)];
    s += `<line class="sch-${klasse}" x1="${a[0]}" y1="${a[1]}" x2="${sp[0]}" y2="${sp[1]}"${strich}/>`;
    s += `<path class="sch-k-${klasse}" d="M${b[0]} ${b[1]}L${p1[0]} ${p1[1]}L${p2[0]} ${p2[1]}Z"/>`;
  }
  return s + '</svg>';
}
