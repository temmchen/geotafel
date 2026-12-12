// spotlight.js – Spotlight (Taste J) und Lupe.
//   Spotlight: alles ist abgedunkelt außer einem Kreis oder Rechteck, das sich verschieben lässt (hineinziehen oder an
//              eine Stelle tippen/ziehen; Griff unten rechts ändert die Größe). Abdunklung und Form in der Kontextleiste.
//   Lupe:      ein runder Ausschnitt zeigt die Tafel darunter vergrößert (Vektoren neu gezeichnet, also scharf).
// Beides gibt es nur, solange das Werkzeug gewählt ist; es liegt in der aktiven Ebene und wird nie gespeichert
// und nie exportiert.
//   spotZustand() / lupeZustand()   Kopie des Zustands (für Tests)
import { registriereWerkzeug } from './register.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { imSpot, spotGriff, spotGroesse, lupeMassstab } from '../kern/praesentieren.js';
import { zeichneRaster } from '../ansicht/raster.js';
import { tafel } from '../ansicht/stile.js';
import { zeichneObjekte, umgebung } from '../ansicht/zeichner.js';
import { beamerFaktor } from './lebendig.js';

export const SPOT_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', form: 'kreis', dunkel: 0.8 };
export const LUPE_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', faktor: 2 };

const P = (d) => `<path d="${d}"/>`;
const SYM = {
  lupe: '<circle cx="10.5" cy="10.5" r="6.5"/>' + P('M15.3 15.3L21 21') + P('M8 10.5h5M10.5 8v5'),
  'spot-kreis': '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4.5"/>',
  'spot-rechteck': '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="7.5" y="8.5" width="9" height="7" rx="1"/>',
  mitte: '<circle cx="12" cy="12" r="3"/>' + P('M12 3v4M12 17v4M3 12h4M17 12h4'),
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

const spot = { an: false, gesetzt: false, form: 'kreis', mx: 0, my: 0, r: 40, b: 100, h: 60 };
const lupe = { an: false, gesetzt: false, mx: 0, my: 0, r: 30 };
let kk = null;

export const spotZustand = () => ({ ...spot });
export const lupeZustand = () => ({ ...lupe });

const bildschirmMitte = (k) => k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);

/// Platz in der Tafel finden: gemerkte Lage behalten, solange ihre Mitte im Bild liegt
function platziere(z, k, neuGroesse) {
  const sicht = k.kamera.sicht(k.zeichner.breite, k.zeichner.hoehe);
  const drin = z.gesetzt && z.mx >= sicht[0] && z.mx <= sicht[2] && z.my >= sicht[1] && z.my <= sicht[3];
  if (!drin) {
    const [x, y] = bildschirmMitte(k);
    z.mx = x;
    z.my = y;
  }
  if (!z.gesetzt || !drin) neuGroesse(z);
  z.gesetzt = true;
}

const mmJe = (k, px) => px / k.kamera.massstab;

// ---------- Zeichnen ----------

function griffZeichnen(ctx, u, x, y, f) {
  const r = 13 * f;
  ctx.save();
  ctx.fillStyle = u.dunkel ? '#FFFFFF' : '#1B1F27';
  ctx.strokeStyle = u.dunkel ? '#14171C' : '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = u.dunkel ? '#14171C' : '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  const a = r * 0.45;
  ctx.moveTo(x - a, y - a);
  ctx.lineTo(x + a, y + a);
  ctx.moveTo(x + a, y + a - a * 0.9);
  ctx.lineTo(x + a, y + a);
  ctx.lineTo(x + a - a * 0.9, y + a);
  ctx.moveTo(x - a, y - a + a * 0.9);
  ctx.lineTo(x - a, y - a);
  ctx.lineTo(x - a + a * 0.9, y - a);
  ctx.stroke();
  ctx.restore();
}

function zeichneSpot(ctx, u, k) {
  if (!spot.an) return;
  const st = k.stil('spotlight', SPOT_STIL);
  const m = k.kamera.massstab, f = beamerFaktor(k);
  const [sx, sy] = k.kamera.zuSchirm(spot.mx, spot.my);
  const w = u.breite, h = u.hoehe;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  if (spot.form === 'rechteck') ctx.rect(sx - spot.b * m / 2, sy - spot.h * m / 2, spot.b * m, spot.h * m);
  else ctx.arc(sx, sy, spot.r * m, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0.1, Math.min(0.97, st.dunkel ?? 0.8))})`;
  ctx.fill('evenodd');
  // Rand
  ctx.beginPath();
  if (spot.form === 'rechteck') ctx.rect(sx - spot.b * m / 2, sy - spot.h * m / 2, spot.b * m, spot.h * m);
  else ctx.arc(sx, sy, spot.r * m, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5 * f;
  ctx.stroke();
  const [gx, gy] = k.kamera.zuSchirm(...spotGriff(spot));
  griffZeichnen(ctx, u, gx, gy, f);
  ctx.restore();
}

function zeichneLupe(ctx, u, k) {
  if (!lupe.an) return;
  const st = k.stil('lupe', LUPE_STIL);
  const faktor = Math.max(1.2, Math.min(8, st.faktor || 2));
  const m = k.kamera.massstab, f = beamerFaktor(k);
  const [sx, sy] = k.kamera.zuSchirm(lupe.mx, lupe.my);
  const R = lupe.r * m;
  const seite = k.seite();
  const m2 = lupeMassstab(m, faktor);
  const x0 = lupe.mx - sx / m2, y0 = lupe.my - sy / m2;     // virtuelle Kamera: (mx|my) bleibt bei (sx|sy)
  const dpr = k.zeichner.dpr || 1;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = tafel(seite.tafel).grund;
  ctx.beginPath();
  ctx.arc(sx, sy, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = tafel(seite.tafel).grund;
  ctx.fillRect(sx - R, sy - R, 2 * R, 2 * R);
  try {
    zeichneRaster(ctx, seite, { x: x0, y: y0, massstab: m2, breite: u.breite, hoehe: u.hoehe });
    ctx.save();
    ctx.setTransform(dpr * m2, 0, 0, dpr * m2, -x0 * m2 * dpr, -y0 * m2 * dpr);
    const u2 = umgebung(seite.tafel, k.einstellungen.palette, m2, [x0 + (sx - R) / m2, y0 + (sy - R) / m2, x0 + (sx + R) / m2, y0 + (sy + R) / m2]);
    zeichneObjekte(ctx, seite.objekte, u2);
    ctx.restore();
  } catch (err) { console.error(err); }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, R, 0, Math.PI * 2);
  ctx.strokeStyle = u.dunkel ? '#F2F4F7' : '#14171C';
  ctx.lineWidth = 5 * f;
  ctx.stroke();
  ctx.strokeStyle = u.dunkel ? '#14171C' : '#F2F4F7';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const w = Math.PI / 4;
  griffZeichnen(ctx, u, sx + R * Math.cos(w), sy + R * Math.sin(w), f);
  ctx.restore();
}

export function spotlightEinrichten(k) {
  if (kk) return;
  kk = k;
  k.zeichner.aktivOben.push((ctx, u) => { zeichneSpot(ctx, u, k); zeichneLupe(ctx, u, k); });
}

// ---------- Bedienung (beide Werkzeuge gleich) ----------

/// Griff: Größe ändern; innen oder außen: verschieben (außen springt die Mitte an den Zeiger)
function bedienung(z, imInnern, griffWelt, setzeGroesse) {
  let zug = null;
  return {
    beginn(e, k) {
      const f = beamerFaktor(k);
      const [gx, gy] = k.kamera.zuSchirm(...griffWelt());
      if (Math.hypot(e.sx - gx, e.sy - gy) <= 26 * f) zug = { art: 'groesse' };
      else if (imInnern(e.x, e.y)) zug = { art: 'schieben', dx: z.mx - e.x, dy: z.my - e.y };
      else { z.mx = e.x; z.my = e.y; zug = { art: 'schieben', dx: 0, dy: 0 }; }
      k.plane('aktiv');
    },
    zug(e, k) {
      if (!zug) return;
      if (zug.art === 'groesse') setzeGroesse(e.x, e.y);
      else { z.mx = e.x + zug.dx; z.my = e.y + zug.dy; }
      k.plane('aktiv');
    },
    ende() { zug = null; },
    abbruch() { zug = null; },
  };
}

const spotBedienung = bedienung(
  spot,
  (x, y) => imSpot(spot, x, y),
  () => spotGriff(spot),
  (x, y) => Object.assign(spot, spotGroesse(spot, x, y)),
);

const lupeBedienung = bedienung(
  lupe,
  (x, y) => Math.hypot(x - lupe.mx, y - lupe.my) <= lupe.r,
  () => [lupe.mx + lupe.r * Math.SQRT1_2, lupe.my + lupe.r * Math.SQRT1_2],
  (x, y) => { lupe.r = Math.max(8, Math.hypot(x - lupe.mx, y - lupe.my)); },
);

function setzeSpotGroesse(k) {
  const px = Math.min(k.zeichner.breite, k.zeichner.hoehe);
  spot.r = mmJe(k, px * 0.2);
  spot.b = mmJe(k, px * 0.55);
  spot.h = mmJe(k, px * 0.34);
}

registriereWerkzeug({
  id: 'spotlight',
  gruppe: 'praesentieren',
  taste: 'S',   // wie Anhang A
  symbol: 'spotlight',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'move',
  stil: SPOT_STIL,
  aktiviert(k) {
    spotlightEinrichten(k);
    spot.form = k.stil('spotlight', SPOT_STIL).form === 'rechteck' ? 'rechteck' : 'kreis';
    platziere(spot, k, () => setzeSpotGroesse(k));
    spot.an = true;
    k.plane('aktiv');
  },
  deaktiviert(k) { spot.an = false; k.plane('aktiv'); },
  ...spotBedienung,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'form', text: 'spotlight.form',
      werte: [
        { wert: 'kreis', text: 'spotlight.kreis', symbol: 'spot-kreis' },
        { wert: 'rechteck', text: 'spotlight.rechteck', symbol: 'spot-rechteck' },
      ],
      lies: (k) => (k.stil('spotlight', SPOT_STIL).form === 'rechteck' ? 'rechteck' : 'kreis'),
      setze: (k, w) => { k.setzeStil('spotlight', { form: w }); spot.form = w; k.plane('aktiv'); },
    },
    {
      art: 'regler', id: 'dunkel', text: 'spotlight.dunkel', min: 0.3, max: 0.95, schritt: 0.05,
      lies: (k) => k.stil('spotlight', SPOT_STIL).dunkel ?? 0.8,
      setze: (k, v) => { k.setzeStil('spotlight', { dunkel: v }); k.plane('aktiv'); },
    },
    {
      art: 'knopf', id: 'mitte', text: 'spotlight.mitte', symbol: 'mitte',
      setze: (k) => { const [x, y] = bildschirmMitte(k); spot.mx = x; spot.my = y; k.plane('aktiv'); },
    },
  ],
});

registriereWerkzeug({
  id: 'lupe',
  gruppe: 'praesentieren',
  symbol: 'lupe',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'move',
  stil: LUPE_STIL,
  aktiviert(k) {
    spotlightEinrichten(k);
    platziere(lupe, k, () => { lupe.r = mmJe(k, Math.min(k.zeichner.breite, k.zeichner.hoehe) * 0.2); });
    lupe.an = true;
    k.plane('aktiv');
  },
  deaktiviert(k) { lupe.an = false; k.plane('aktiv'); },
  ...lupeBedienung,
  eigeneOptionen: () => [{
    art: 'regler', id: 'faktor', text: 'lupe.faktor', min: 1.5, max: 6, schritt: 0.5, einheit: '×',
    lies: (k) => k.stil('lupe', LUPE_STIL).faktor || 2,
    setze: (k, v) => { k.setzeStil('lupe', { faktor: v }); k.plane('aktiv'); },
  }],
});
