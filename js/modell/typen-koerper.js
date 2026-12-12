// typen-koerper.js – Typ Körper (F12), rein (ohne DOM).
//   koerper: { x, y (Bild der Körpermitte, mm), art: 'wuerfel' | 'quader' | 'prisma3' | 'prisma6' | 'pyramide' |
//              'tetraeder' | 'zylinder' | 'kegel' | 'kugel' | 'stumpf',
//              masse: { a, b, c, h, r, R } (cm, je nach Art), ansicht: 'frei' | 'schraeg', dreh: [ψ, ε] (Grad),
//              roll?: Drehung des Bildes in der Tafelebene (Bogenmaß), massstab?: mm je cm (Standard 10),
//              verdeckt?: false (verdeckte Kanten weglassen), ecken?: true, eckenNamen?: [Text],
//              kanten?: 'name' | 'wert' | 'beides', diagonale?: true, schnitt?: { h: 0–1 },
//              netz?: { auf: 0–1 } (Öffnungsgrad: 0 zu, 1 flach), stil: { farbe, staerke, art, fuellung? } }
// Alle Berechnungen stehen in kern/koerper.js. Fangpunkte: sichtbare Ecken (Art 'ende').
import { registriereTyp, abbilde, zerlege } from './objekte.js';
import { mitStil } from '../kern/transformation.js';
import { abstandPunktStrecke } from '../kern/geometrie.js';
import { zeichenplan, normalisiere } from '../kern/koerper.js';

const RAND = 0.6;           // mm
const RAND_TEXT = 6;        // mm: Eckennamen und Kantentexte ragen über das Bild

const mitTexten = (o) => !!o.ecken || (o.kanten && o.kanten !== 'aus') || !!o.diagonale;

function innen(pts, x, y) {
  let drin = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) drin = !drin;
  }
  return drin;
}

export function koerperGrenzen(o) {
  const p = zeichenplan(o);
  const r = mitTexten(o) ? RAND_TEXT : RAND;
  const g = p.grenzen;
  return [o.x + g[0] - r, o.y + g[1] - r, o.x + g[2] + r, o.y + g[3] + r];
}

registriereTyp('koerper', {
  grenzen: koerperGrenzen,
  // im Körper (Fläche des Bildes) oder an einer Linie
  treffer: (o, x, y, tol) => {
    const p = zeichenplan(o);
    const px = x - o.x, py = y - o.y;
    for (const f of p.flaechen) {
      if (f.art !== 'schnitt' && (innen(f.pts, px, py))) return true;
    }
    for (const l of p.linien) {
      for (let i = 0; i + 1 < l.pts.length; i++) {
        if (abstandPunktStrecke(px, py, l.pts[i][0], l.pts[i][1], l.pts[i + 1][0], l.pts[i + 1][1]) <= tol) return true;
      }
    }
    return false;
  },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  // Doppeltipp öffnet das Fenster „Körper“ (js/werkzeuge/koerper.js), nicht die Eigenschaften
  doppeltipp: true,
  fangPunkte: (o) => {
    const p = zeichenplan(o);
    const erg = [];
    for (const l of p.linien) {
      if (l.stil !== 'kante' || l.pts.length !== 2) continue;
      for (const q of l.pts) {
        const x = o.x + q[0], y = o.y + q[1];
        if (!erg.some((e) => Math.abs(e[0] - x) < 0.01 && Math.abs(e[1] - y) < 0.01)) erg.push([x, y, 'ende']);
      }
    }
    return erg;
  },
  fangLinien: (o) => zeichenplan(o).linien
    .filter((l) => l.stil === 'kante' && l.pts.length === 2)
    .map((l) => ({ art: 'strecke', a: [o.x + l.pts[0][0], o.y + l.pts[0][1]], b: [o.x + l.pts[1][0], o.y + l.pts[1][1]] })),
  // Verschieben, gleichmäßiges Skalieren (Maßstab) und Drehen des Bildes in der Tafelebene; Spiegeln nicht
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel) return null;
    const [x, y] = abbilde(m, o.x, o.y);
    const n = normalisiere(o);
    const f = { x, y };
    if (Math.abs(z.faktor - 1) > 1e-9) f.massstab = n.massstab * z.faktor;
    if (Math.abs(z.drehung) > 1e-9) f.roll = n.roll + z.drehung;
    return mitStil(o, m, f);
  },
});
