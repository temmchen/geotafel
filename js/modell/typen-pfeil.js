// typen-pfeil.js – Typ Pfeil (rein, ohne DOM).
//   pfeil: { art, von: [x, y], bis: [x, y], mitte?: [x, y], spitzen: { anfang, ende }, beschriftung?, text?, groesse? }
//   art:     'einfach' | 'doppel' | 'mass' (mit Begrenzungsstrichen) | 'gebogen' (quadratische Kurve, die durch
//            `mitte` läuft) | 'spannung' (Zählpfeil U, von + nach −) | 'strom' (Zählpfeil I, kurz auf der Leitung)
//            | 'callout' (Hinweis: Textkasten mit der Mitte in `von`, die Spitze zeigt auf `bis`)
//   spitzen: je Ende 'keine' | 'pfeil' | 'offen' | 'punkt' | 'strich'
//   text, groesse: Inhalt und Schrifthöhe (mm) des Kastens beim Callout
import { registriereTyp, abbilde, zerlege, fangLinien } from './objekte.js';
import { abstandPunktZug } from '../kern/geometrie.js';
import { registriereAnker, lageNebenStrecke, beschriftungsMasse, textBreite } from '../kern/beschriftung.js';

export const PFEIL_ARTEN = ['einfach', 'doppel', 'mass', 'gebogen', 'spannung', 'strom', 'callout'];
export const CALLOUT_GROESSE = 4.5;

/// Spitzen, die eine neue Pfeilart bekommt
export function standardSpitzen(art) {
  switch (art) {
    case 'doppel': case 'mass': return { anfang: 'pfeil', ende: 'pfeil' };
    default: return { anfang: 'keine', ende: 'pfeil' };
  }
}

/// Vorgabefarbe der Zählpfeile (Spannung blau, Strom rot); sonst null
export function standardFarbe(art) {
  return art === 'spannung' ? 'blau' : art === 'strom' ? 'rot' : null;
}

/// Länge einer Pfeilspitze in mm zur Strichstärke
export function spitzenGroesse(staerke = 0.5) {
  return 2.2 + 3 * staerke;
}

const gebogen = (o) => o.art === 'gebogen' && Array.isArray(o.mitte);

/// Kontrollpunkt der quadratischen Kurve, die bei t = ½ durch `mitte` läuft
export function kontrollPunkt(o) {
  return [2 * o.mitte[0] - (o.von[0] + o.bis[0]) / 2, 2 * o.mitte[1] - (o.von[1] + o.bis[1]) / 2];
}

/// Punkt bei t ∈ [0, 1]
export function pfeilPunkt(o, t) {
  if (!gebogen(o)) return [o.von[0] + (o.bis[0] - o.von[0]) * t, o.von[1] + (o.bis[1] - o.von[1]) * t];
  const c = kontrollPunkt(o), s = 1 - t;
  return [s * s * o.von[0] + 2 * s * t * c[0] + t * t * o.bis[0], s * s * o.von[1] + 2 * s * t * c[1] + t * t * o.bis[1]];
}

/// Richtung (Bildschirmwinkel atan2(dy, dx), y nach unten), in die die Spitze am Ende zeigt (nach außen)
export function endRichtung(o, ende) {
  let a, b;
  if (gebogen(o)) {
    const c = kontrollPunkt(o);
    [a, b] = ende === 'ende' ? [c, o.bis] : [c, o.von];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) [a, b] = ende === 'ende' ? [o.von, o.bis] : [o.bis, o.von];
  } else {
    [a, b] = ende === 'ende' ? [o.von, o.bis] : [o.bis, o.von];
  }
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// ---------- Callout ----------

export function calloutZeilen(o) {
  return String(o.text || '').split('\n');
}

/// Textkasten des Callouts: { x0, y0, x1, y1, rand (Innenabstand) } mit der Mitte in von
export function calloutKasten(o) {
  const g = o.groesse || CALLOUT_GROESSE;
  const z = calloutZeilen(o);
  let b = 0;
  for (const s of z) b = Math.max(b, textBreite(s, g));
  const rand = g * 0.55;
  const w = Math.max(b, g * 1.5) + 2 * rand, h = z.length * g * 1.25 + 2 * rand * 0.8;
  return { x0: o.von[0] - w / 2, y0: o.von[1] - h / 2, x1: o.von[0] + w / 2, y1: o.von[1] + h / 2, rand };
}

/// Punkt auf dem Rand des Kastens in Richtung ziel (von der Mitte aus)
export function kastenRand(k, ziel) {
  const mx = (k.x0 + k.x1) / 2, my = (k.y0 + k.y1) / 2;
  const dx = ziel[0] - mx, dy = ziel[1] - my;
  const hx = (k.x1 - k.x0) / 2, hy = (k.y1 - k.y0) / 2;
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return [mx, my];
  const f = Math.min(Math.abs(dx) > 1e-9 ? hx / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-9 ? hy / Math.abs(dy) : Infinity);
  return f >= 1 ? [mx, my] : [mx + dx * f, my + dy * f];
}

/// liegt die Spitze außerhalb des Kastens?
export function spitzeDraussen(o) {
  const k = calloutKasten(o);
  return o.bis[0] < k.x0 || o.bis[0] > k.x1 || o.bis[1] < k.y0 || o.bis[1] > k.y1;
}

// ---------- Linienzug, Grenzen, Treffer ----------

/// Linienzug des Schafts [x0, y0, x1, y1, …] (Kurve abgetastet; Callout: vom Kastenrand zur Spitze)
export function pfeilZug(o, n = 24) {
  if (o.art === 'callout') {
    const a = kastenRand(calloutKasten(o), o.bis);
    return [a[0], a[1], o.bis[0], o.bis[1]];
  }
  if (!gebogen(o)) return [o.von[0], o.von[1], o.bis[0], o.bis[1]];
  const p = [];
  for (let i = 0; i <= n; i++) { const q = pfeilPunkt(o, i / n); p.push(q[0], q[1]); }
  return p;
}

/// Griffe zum Bearbeiten: [{ name: 'von' | 'bis' | 'mitte', p: [x, y] }]
export function pfeilGriffe(o) {
  const g = [{ name: 'von', p: o.von }, { name: 'bis', p: o.bis }];
  if (gebogen(o)) g.push({ name: 'mitte', p: o.mitte });
  return g;
}

function pfeilGrenzen(o) {
  const p = pfeilZug(o);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  // Spitzen und Begrenzungsstriche ragen seitlich über den Schaft
  const r = spitzenGroesse((o.stil && o.stil.staerke) || 0.5) * (o.art === 'mass' ? 1 : 0.5);
  let g = [x0 - r, y0 - r, x1 + r, y1 + r];
  if (o.art === 'callout') {
    const k = calloutKasten(o);
    g = [Math.min(g[0], k.x0), Math.min(g[1], k.y0), Math.max(g[2], k.x1), Math.max(g[3], k.y1)];
  }
  return g;
}

const verschiebe = (p, dx, dy) => [p[0] + dx, p[1] + dy];

registriereTyp('pfeil', {
  doppeltipp: (o) => o.art === 'callout',  // der Hinweiskasten öffnet seinen Text
  grenzen: pfeilGrenzen,
  treffer: (o, x, y, tol) => {
    if (o.art === 'callout') {
      const k = calloutKasten(o);
      if (x >= k.x0 - tol && x <= k.x1 + tol && y >= k.y0 - tol && y <= k.y1 + tol) return true;
    }
    return abstandPunktZug(x, y, pfeilZug(o)) <= tol;
  },
  verschoben: (o, dx, dy) => {
    const f = { von: verschiebe(o.von, dx, dy), bis: verschiebe(o.bis, dx, dy) };
    if (Array.isArray(o.mitte)) f.mitte = verschiebe(o.mitte, dx, dy);
    return f;
  },
  transformiert: (o, m) => {
    const f = { von: abbilde(m, o.von[0], o.von[1]), bis: abbilde(m, o.bis[0], o.bis[1]) };
    if (Array.isArray(o.mitte)) f.mitte = abbilde(m, o.mitte[0], o.mitte[1]);
    if (o.art === 'callout') f.groesse = (o.groesse || CALLOUT_GROESSE) * zerlege(m).faktor;
    return f;
  },
  fangPunkte: (o) => {
    if (o.art === 'callout') return [];
    const erg = [[o.von[0], o.von[1], 'ende'], [o.bis[0], o.bis[1], 'ende']];
    const m = pfeilPunkt(o, 0.5);
    erg.push([m[0], m[1], 'mitte']);
    return erg;
  },
});

// Beschriftung (Zählpfeile U₁, I₁ …): Mitte des Pfeils, daneben auf der Seite, zu der die Kurve sich wölbt
registriereAnker('pfeil', {
  anker: (o) => pfeilPunkt(o, 0.5),
  lage: (o) => {
    if (gebogen(o)) {
      const s = [(o.von[0] + o.bis[0]) / 2, (o.von[1] + o.bis[1]) / 2];
      const dx = o.mitte[0] - s[0], dy = o.mitte[1] - s[1], l = Math.hypot(dx, dy);
      const m = beschriftungsMasse(o);
      const d = Math.abs(dx / l) * m.b / 2 + Math.abs(dy / l) * m.h / 2 + 1.5;
      if (l > 0.5) return [dx / l * d, dy / l * d];
    }
    const m = beschriftungsMasse(o);
    return lageNebenStrecke(o.von, o.bis, m.b, m.h);
  },
});

/// nächster freier Index eines Zählpfeils (U₁, U₂ … bzw. I₁, I₂ …) auf der Seite
export function naechsterZaehlIndex(objekte, art) {
  const buchstabe = art === 'strom' ? 'I' : 'U';
  const muster = new RegExp('^' + buchstabe + '_?\\{?(\\d+)');
  let n = 0;
  for (const o of objekte) {
    if (o.typ !== 'pfeil' || o.art !== art || !o.beschriftung) continue;
    const m = muster.exec(o.beschriftung.text || '');
    if (m && +m[1] > n) n = +m[1];
  }
  return n + 1;
}

/// gerade Linie am Ort eines Fang-Ergebnisses f (k.fang): die gefangene Linie, sonst die erste gerade Fanglinie
/// eines der gefangenen Objekte (Endpunkt, Mitte, Schnittpunkt); { a, b } oder null
export function fangGerade(f, objekte) {
  const gerade = (l) => l && Array.isArray(l.a) && Array.isArray(l.b) && Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) > 1e-9;
  if (f && gerade(f.linie)) return f.linie;
  for (const id of (f && f.objekte) || []) {
    const o = objekte.find((x) => x.id === id);
    if (!o) continue;
    const l = fangLinien(o).find(gerade);
    if (l) return l;
  }
  return null;
}
