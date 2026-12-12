// zeigen.js – Zeigewerkzeuge als vorübergehende Markierung: Zeigehand, Zeigepfeil und Kreis-Hervorhebung.
//   Zeigehand:  Finger an die Stelle tippen oder ziehen; die Hand folgt, bleibt kurz stehen und verblasst.
//   Zeigepfeil: vom Schwanz zur Spitze ziehen (Tipp = Pfeil von links oben auf die Stelle); verblasst.
//   Kreis:      Mitte antippen (Standardgröße) oder vom Mittelpunkt nach außen ziehen; verblasst.
// Die Markierungen leben nur in der aktiven Ebene: nie im Dokument, nie im Export. Dauer 2 … 20 s einstellbar;
// bei reduzierter Bewegung verschwinden sie ohne Verblassen.
//   zeigeMarke(art, daten) legt eine Markierung an (für Tests und Fernsteuerung): art 'hand' | 'pfeil' | 'kreis',
//   daten { x, y, x2?, y2?, r?, farbe?, dauer? } in Weltkoordinaten (mm)
import { registriereWerkzeug } from './register.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { markeAlpha } from '../kern/praesentieren.js';
import { jetzt, reduziert, beamerFaktor, animator } from './lebendig.js';

export const ZEIGEN_STIL = { farbe: 'rot', staerke: 0.5, art: 'voll', modus: 'hand', dauer: 5 };
export const ZEIGEN_ARTEN = ['hand', 'pfeil', 'kreis'];
const TIPP_PX = 8;
const KREIS_TIPP_PX = 46;       // Radius eines angetippten Kreises (Bildschirmpixel)
const PFEIL_TIPP_PX = 84;       // Länge eines angetippten Pfeils

const P = (d) => `<path d="${d}"/>`;
const SYM = {
  zeigen: P('M10 3.5a1.5 1.5 0 0 1 3 0V11') + P('M13 11l5.2 1.7a2 2 0 0 1 1.3 2.5l-1.4 4.3H10.5l-4-4.8a1.5 1.5 0 0 1 2.2-2L10 13.5V3.5'),
  'zeigen-hand': P('M10 3.5a1.5 1.5 0 0 1 3 0V11') + P('M13 11l5.2 1.7a2 2 0 0 1 1.3 2.5l-1.4 4.3H10.5l-4-4.8a1.5 1.5 0 0 1 2.2-2L10 13.5V3.5'),
  'zeigen-pfeil': P('M4 20L17 7') + P('M10 6.5h7.5V14'),
  'zeigen-kreis': '<circle cx="12" cy="12" r="8" stroke-dasharray="3 2.4"/><circle cx="12" cy="12" r="2.2"/>',
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

const marken = [];            // { art, x, y, x2, y2, r, farbe, dauer (ms), t0 (null = noch in der Hand) }
let kk = null;
let los = null;

export function markenAnzahl() { return marken.length; }
export function markenLoeschen() { marken.length = 0; if (kk) kk.plane('aktiv'); }

/// legt eine Markierung an; Dauer in Sekunden
export function zeigeMarke(art, d) {
  if (!ZEIGEN_ARTEN.includes(art) || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return null;
  const m = {
    art, x: d.x, y: d.y, x2: d.x2 ?? d.x, y2: d.y2 ?? d.y, r: d.r || 0, farbe: d.farbe || 'rot',
    dauer: (d.dauer || 5) * 1000, t0: d.live ? null : jetzt(),
  };
  marken.push(m);
  if (los) los();
  return m;
}

function lebt(t) {
  return marken.some((m) => m.t0 === null || t - m.t0 < m.dauer);
}

// ---------- Zeichnen (Bildschirmkoordinaten) ----------

function halo(ctx, u, breite) {
  ctx.strokeStyle = u.dunkel ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.9)';
  ctx.lineWidth = breite;
}

function zeichneKreisMarke(ctx, u, k, m, f) {
  const [x, y] = k.kamera.zuSchirm(m.x, m.y);
  const r = Math.max(6, m.r * k.kamera.massstab);
  const farbe = u.farbe(m.farbe);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  halo(ctx, u, 9 * f);
  ctx.stroke();
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 5 * f;
  ctx.stroke();
}

function zeichnePfeilMarke(ctx, u, k, m, f) {
  const [x0, y0] = k.kamera.zuSchirm(m.x, m.y);       // Schwanz
  const [x1, y1] = k.kamera.zuSchirm(m.x2, m.y2);     // Spitze
  const L = Math.hypot(x1 - x0, y1 - y0);
  if (L < 4) return;
  const dx = (x1 - x0) / L, dy = (y1 - y0) / L;
  const kopf = Math.min(L * 0.6, 26 * f), br = 12 * f;
  const bx = x1 - dx * kopf, by = y1 - dy * kopf;
  const farbe = u.farbe(m.farbe);
  const pfad = () => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(bx, by);
    ctx.stroke();
  };
  const spitze = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(bx - dy * br, by + dx * br);
    ctx.lineTo(bx + dy * br, by - dx * br);
    ctx.closePath();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  halo(ctx, u, 12 * f);
  pfad();
  spitze();
  ctx.stroke();
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = 6 * f;
  pfad();
  spitze();
  ctx.fill();
}

/// abgerundetes Rechteck als Pfad (ohne roundRect, das ältere Browser nicht kennen)
function abgerundet(ctx, x, y, b, h, r) {
  r = Math.min(r, b / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + b - r, y);
  ctx.arc(x + b - r, y + r, r, -Math.PI / 2, 0);
  ctx.lineTo(x + b, y + h - r);
  ctx.arc(x + b - r, y + h - r, r, 0, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

/// Zeigehand: Fingerspitze an (x2|y2), der Zeigefinger zeigt nach oben, daneben Daumen und die eingerollten Finger
function zeichneHandMarke(ctx, u, k, m, f) {
  const [x, y] = k.kamera.zuSchirm(m.x2, m.y2);
  const S = 70 * f;
  const w = S * 0.28;                         // Breite des Zeigefingers
  const yb = S * 0.52;                        // Unterkante des Zeigefingers (liegt auf der Faust)
  const farbe = u.farbe(m.farbe);
  const kontur = u.dunkel ? '#F2F4F7' : '#14171C';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.3);                           // leicht geneigt wie ein Zeigerzeiger: die Fingerspitze bleibt am Punkt
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const koerper = () => { ctx.beginPath(); abgerundet(ctx, -S * 0.38, S * 0.4, S * 0.82, S * 0.6, S * 0.2); };
  const daumen = () => { ctx.beginPath(); abgerundet(ctx, -S * 0.54, S * 0.58, S * 0.3, S * 0.24, S * 0.12); };
  const finger = (nurRand) => {
    ctx.beginPath();
    ctx.moveTo(-w / 2, nurRand ? yb : yb);
    ctx.lineTo(-w / 2, w / 2);
    ctx.arc(0, w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(w / 2, yb);
    if (!nurRand) ctx.closePath();
  };
  // heller Rand für Lesbarkeit, dann Füllung und Kontur von hinten nach vorn
  for (const zeichne of [koerper, daumen]) { zeichne(); halo(ctx, u, 10 * f); ctx.stroke(); }
  finger(false);
  halo(ctx, u, 10 * f);
  ctx.stroke();
  ctx.lineWidth = 2.5 * f;
  for (const zeichne of [koerper, daumen]) {
    zeichne();
    ctx.fillStyle = farbe;
    ctx.fill();
    ctx.strokeStyle = kontur;
    ctx.stroke();
  }
  finger(false);
  ctx.fillStyle = farbe;
  ctx.fill();
  finger(true);
  ctx.strokeStyle = kontur;
  ctx.stroke();
  // Fugen der eingerollten Finger
  ctx.beginPath();
  for (const dx of [0.2, 0.31]) { ctx.moveTo(S * dx, S * 0.4); ctx.lineTo(S * dx, S * 0.58); }
  ctx.stroke();
  ctx.restore();
}

function zeichneMarken(ctx, u, k) {
  const t = jetzt();
  for (let i = marken.length - 1; i >= 0; i--) {
    const m = marken[i];
    if (m.t0 !== null && t - m.t0 >= m.dauer) marken.splice(i, 1);
  }
  if (!marken.length) return;
  const f = beamerFaktor(k);
  const weich = reduziert() ? 0 : 0.35;
  for (const m of marken) {
    const a = m.t0 === null ? 1 : markeAlpha(t - m.t0, m.dauer, weich);
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    if (m.art === 'kreis') zeichneKreisMarke(ctx, u, k, m, f);
    else if (m.art === 'pfeil') zeichnePfeilMarke(ctx, u, k, m, f);
    else zeichneHandMarke(ctx, u, k, m, f);
    ctx.restore();
  }
}

export function zeigenEinrichten(k) {
  if (kk) return;
  kk = k;
  los = animator(k, () => lebt(jetzt()));
  k.zeichner.aktivOben.push((ctx, u) => zeichneMarken(ctx, u, k));
}

// ---------- Werkzeug ----------

let aktuell = null;      // { m, sx, sy, art } während des Ziehens

const stilVon = (k) => k.stil('zeigen', ZEIGEN_STIL);
const artVon = (k) => (ZEIGEN_ARTEN.includes(stilVon(k).modus) ? stilVon(k).modus : 'hand');

function beende(k) {
  if (!aktuell) return;
  aktuell.m.t0 = jetzt();
  aktuell = null;
  if (los) los();
  k.plane('aktiv');
}

registriereWerkzeug({
  id: 'zeigen',
  gruppe: 'praesentieren',
  symbol: 'zeigen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  optionen: ['farbe'],
  stil: ZEIGEN_STIL,

  beginn(e, k) {
    zeigenEinrichten(k);
    const st = stilVon(k), art = artVon(k);
    const m = zeigeMarke(art, { x: e.x, y: e.y, farbe: st.farbe, dauer: st.dauer, live: true });
    aktuell = { m, sx: e.sx, sy: e.sy, art };
    k.plane('aktiv');
  },
  zug(e, k) {
    if (!aktuell) return;
    const { m, art } = aktuell;
    if (art === 'hand') { m.x = m.x2 = e.x; m.y = m.y2 = e.y; }
    else if (art === 'pfeil') { m.x2 = e.x; m.y2 = e.y; }
    else m.r = Math.hypot(e.x - m.x, e.y - m.y);
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!aktuell) return;
    const { m, art, sx, sy } = aktuell;
    const kurz = Math.hypot(e.sx - sx, e.sy - sy) < TIPP_PX;
    const mm = 1 / k.kamera.massstab;
    const f = beamerFaktor(k);
    if (kurz) {
      // Tipp: Standardform an dieser Stelle
      if (art === 'kreis') m.r = KREIS_TIPP_PX * f * mm;
      else if (art === 'pfeil') {
        m.x = e.x - PFEIL_TIPP_PX * f * mm * 0.7;
        m.y = e.y - PFEIL_TIPP_PX * f * mm * 0.7;
        m.x2 = e.x; m.y2 = e.y;
      }
    } else if (art === 'kreis') m.r = Math.hypot(e.x - m.x, e.y - m.y);
    else if (art === 'pfeil') { m.x2 = e.x; m.y2 = e.y; }
    else { m.x = m.x2 = e.x; m.y = m.y2 = e.y; }
    beende(k);
  },
  abbruch(k) {
    if (!aktuell) return;
    const i = marken.indexOf(aktuell.m);
    if (i >= 0) marken.splice(i, 1);
    aktuell = null;
    k.plane('aktiv');
  },
  deaktiviert(k) { beende(k); },

  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'modus', text: 'zeigen.art',
      werte: [
        { wert: 'hand', text: 'zeigen.hand', symbol: 'zeigen-hand' },
        { wert: 'pfeil', text: 'zeigen.pfeil', symbol: 'zeigen-pfeil' },
        { wert: 'kreis', text: 'zeigen.kreis', symbol: 'zeigen-kreis' },
      ],
      lies: (k) => artVon(k),
      setze: (k, w) => k.setzeStil('zeigen', { modus: w }),
    },
    {
      art: 'regler', id: 'dauer', text: 'zeigen.dauer', min: 2, max: 20, schritt: 1, einheit: 's',
      lies: (k) => stilVon(k).dauer || 5,
      setze: (k, v) => k.setzeStil('zeigen', { dauer: v }),
    },
  ],
});
