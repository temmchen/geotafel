// laser.js – Laserpointer (Taste X): ein leuchtender Punkt mit kurzer Leuchtspur, die verblasst. Mit der Maus folgt er
// dem Zeiger (auch ohne Drücken), mit Finger und Stift beim Berühren. Der Laser lebt nur in der aktiven Ebene: er wird
// nie im Dokument gespeichert und kommt nie in einen Export.
//   zeigeLaser(x, y)   setzt den Laserpunkt an die Weltkoordinate (mm) – auch für den Laser vom Handy (Kopplung);
//                      wirkt unabhängig vom gewählten Werkzeug
//   laserEinrichten(k) hängt die Zeichnung in die aktive Ebene (einmalig)
//   laserZustand()     { punkte } für Tests
import { registriereWerkzeug } from './register.js';
import { spurPunkt, spurBereinigen, spurAlpha, kopfAlpha, SPUR_LEBEN_MS } from '../kern/praesentieren.js';
import { jetzt, reduziert, beamerFaktor, animator } from './lebendig.js';

export const LASER_STIL = { farbe: 'rot', staerke: 0.5, art: 'voll', groesse: 11 };
export const LASER_FARBEN = ['rot', 'blau', 'gruen', 'orange', 'violett', 'tuerkis'];

const spur = [];
let kk = null;
let los = null;           // Animator

export function laserZustand() {
  return { punkte: spur.length, letzter: spur.length ? { x: spur[spur.length - 1].x, y: spur[spur.length - 1].y } : null };
}

/// Laserpunkt an die Weltkoordinate (x|y) in mm
export function zeigeLaser(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  spurPunkt(spur, x, y, jetzt());
  if (los) los();
}

/// löscht den Laser sofort
export function laserLoeschen() {
  spur.length = 0;
  if (kk) kk.plane('aktiv');
}

function zeichneLaser(ctx, u, k) {
  const t = jetzt();
  spurBereinigen(spur, t);
  const n = spur.length;
  if (!n) return;
  const st = k.stil('laser', LASER_STIL);
  const farbe = u.farbe(st.farbe || 'rot');
  const R = (st.groesse || LASER_STIL.groesse) * beamerFaktor(k);
  const still = reduziert();
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Leuchtspur: Stücke mit nachlassender Deckkraft und Breite
  if (!still && n > 1) {
    for (let i = 1; i < n; i++) {
      const a = spurAlpha(t - spur[i].t, SPUR_LEBEN_MS);
      if (a <= 0) continue;
      const [x0, y0] = k.kamera.zuSchirm(spur[i - 1].x, spur[i - 1].y);
      const [x1, y1] = k.kamera.zuSchirm(spur[i].x, spur[i].y);
      ctx.globalAlpha = a * 0.55;
      ctx.strokeStyle = farbe;
      ctx.lineWidth = Math.max(2, R * 1.3 * a);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  // Kopf: Glanz, Kern und heller Mittelpunkt
  const kopf = spur[n - 1];
  const a = still ? (t - kopf.t < 1400 ? 1 : 0) : kopfAlpha(t - kopf.t);
  if (a > 0) {
    const [x, y] = k.kamera.zuSchirm(kopf.x, kopf.y);
    ctx.globalAlpha = a;
    if (!still) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, R * 2.6);
      g.addColorStop(0, farbe);
      g.addColorStop(0.35, farbe);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, R * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
    }
    ctx.fillStyle = farbe;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = a * 0.9;
    ctx.beginPath();
    ctx.arc(x, y, R * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/// einmalig: Zeichnung in die aktive Ebene (über allem) und Animation
export function laserEinrichten(k) {
  if (kk) return;
  kk = k;
  los = animator(k, () => spur.length > 0);
  k.zeichner.aktivOben.push((ctx, u) => zeichneLaser(ctx, u, k));
}

function folge(e, k) {
  laserEinrichten(k);
  for (const p of e.punkte && e.punkte.length ? e.punkte : [e]) zeigeLaser(p.x, p.y);
}

registriereWerkzeug({
  id: 'laser',
  gruppe: 'praesentieren',
  taste: 'X',
  symbol: 'laser',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  optionen: ['farbe'],
  farben: LASER_FARBEN,
  stil: LASER_STIL,
  beginn: folge,
  zug: folge,
  schweben: folge,
  eigeneOptionen: () => [{
    art: 'regler', id: 'groesse', text: 'laser.groesse', min: 6, max: 30, schritt: 1, einheit: 'px',
    lies: (k) => k.stil('laser', LASER_STIL).groesse || LASER_STIL.groesse,
    setze: (k, v) => k.setzeStil('laser', { groesse: v }),
  }],
});
