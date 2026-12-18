// zeichner-achsenkreuz.js – Darstellung des Typs Achsenkreuz in Weltkoordinaten (mm); nur Pfad- und Textbefehle des
// Canvas – dieselbe Funktion zeichnet Bildschirm, Miniatur, Vorschau im Fenster und PDF.
// Reihenfolge: Gitter (Zwischenlinien der Dekaden feiner), Rahmen, Achsen mit Pfeil, Teilstriche, Zahlen, Achsennamen.
//   zeichneAchsenkreuz(ctx, o, u)
import { registriereZeichner } from './zeichner.js';
import { tafel } from './stile.js';
import { schreibeZeile } from './zeichner-text.js';
import { textBreite } from '../kern/beschriftung.js';
import { abbildung, linien, zahlText, achsenLage } from '../kern/achsenkreuz.js';

const SCHRIFT_ZAHL = 3.2;   // mm
const SCHRIFT_NAME = 3.8;   // mm
const PFEIL = 3.6;          // mm: Verlängerung der Achse über die Fläche
const SPITZE = 2.2;         // mm
const STRICH = 1.2;         // mm: Teilstrich

function text(ctx, s, x, y, g, ausr, rand, kursiv = false) {
  const b = textBreite(s, g, false, kursiv);
  const x0 = ausr === 'mitte' ? x - b / 2 : ausr === 'rechts' ? x - b : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  schreibeZeile(ctx, s, x0, y, g, false, kursiv, rand);
}

export function zeichneAchsenkreuz(ctx, o, u) {
  const a = abbildung(o), l = achsenLage(o);
  const xs = linien(o.xa), ys = linien(o.ya);
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  const grund = tafel(u.tafel);
  const rand = grund.grund;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  if (o.gitter !== false) {
    for (const haupt of [false, true]) {
      ctx.strokeStyle = tinte;
      ctx.globalAlpha = haupt ? 0.42 : 0.2;
      ctx.lineWidth = haupt ? 0.16 : 0.11;
      ctx.beginPath();
      for (const p of xs) { if (p.haupt !== haupt) continue; const [mx] = a.zuMm(p.wert, o.ya.min); ctx.moveTo(mx, a.y0); ctx.lineTo(mx, a.y1); }
      for (const p of ys) { if (p.haupt !== haupt) continue; const [, my] = a.zuMm(o.xa.min, p.wert); ctx.moveTo(a.x0, my); ctx.lineTo(a.x1, my); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  // Rahmen bei logarithmischen Achsen (dort gibt es keine Null, die Fläche ist das Blatt)
  if (o.xa.art === 'log' || o.ya.art === 'log') {
    ctx.lineWidth = 0.2;
    ctx.beginPath();
    ctx.rect(a.x0, a.y0, o.b, o.h);
    ctx.stroke();
  }
  // Achsen mit Pfeil
  ctx.lineWidth = Math.max(0.3, (o.stil && o.stil.staerke) || 0.35);
  ctx.beginPath();
  ctx.moveTo(a.x0 - (l.nullX ? 1.5 : 0), l.ay); ctx.lineTo(a.x1 + PFEIL, l.ay);
  ctx.moveTo(l.ax, a.y1 + (l.nullY ? 1.5 : 0)); ctx.lineTo(l.ax, a.y0 - PFEIL);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x1 + PFEIL + SPITZE, l.ay); ctx.lineTo(a.x1 + PFEIL - 0.4, l.ay - SPITZE * 0.42); ctx.lineTo(a.x1 + PFEIL - 0.4, l.ay + SPITZE * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(l.ax, a.y0 - PFEIL - SPITZE); ctx.lineTo(l.ax - SPITZE * 0.42, a.y0 - PFEIL + 0.4); ctx.lineTo(l.ax + SPITZE * 0.42, a.y0 - PFEIL + 0.4);
  ctx.closePath(); ctx.fill();
  // Teilstriche
  ctx.beginPath();
  for (const p of xs) { const [mx] = a.zuMm(p.wert, o.ya.min); const s = p.haupt ? STRICH : STRICH * 0.55; ctx.moveTo(mx, l.ay - s / 2); ctx.lineTo(mx, l.ay + s / 2); }
  for (const p of ys) { const [, my] = a.zuMm(o.xa.min, p.wert); const s = p.haupt ? STRICH : STRICH * 0.55; ctx.moveTo(l.ax - s / 2, my); ctx.lineTo(l.ax + s / 2, my); }
  ctx.stroke();
  // Zahlen: zu enge Nachbarn überspringen
  const ursprung = l.nullX && l.nullY;
  let letzte = -Infinity;
  for (const p of xs) {
    if (!p.haupt || (ursprung && p.wert === 0)) continue;
    const [mx] = a.zuMm(p.wert, o.ya.min);
    const s = zahlText(o.xa, p.wert), w = textBreite(s, SCHRIFT_ZAHL);
    if (mx - w / 2 < letzte + 1) continue;
    letzte = mx + w / 2;
    text(ctx, s, mx, l.ay + 3.3, SCHRIFT_ZAHL, 'mitte', rand);
  }
  letzte = Infinity;
  for (const p of ys) {
    if (!p.haupt || (ursprung && p.wert === 0)) continue;
    const [, my] = a.zuMm(o.xa.min, p.wert);
    if (my + SCHRIFT_ZAHL / 2 > letzte - 0.6) continue;
    letzte = my - SCHRIFT_ZAHL / 2;
    text(ctx, zahlText(o.ya, p.wert), l.ax - 1.9, my, SCHRIFT_ZAHL, 'rechts', rand);
  }
  if (ursprung) text(ctx, '0', l.ax - 1.5, l.ay + 3.3, SCHRIFT_ZAHL, 'rechts', rand);
  // Achsennamen am Pfeil
  if (o.xa.name) text(ctx, o.xa.name, a.x1 + PFEIL + 1, l.ay - 3, SCHRIFT_NAME, 'rechts', rand, true);
  if (o.ya.name) text(ctx, o.ya.name, l.ax + 2.4, a.y0 - PFEIL - 0.6, SCHRIFT_NAME, 'links', rand, true);
  ctx.restore();
}

registriereZeichner('achsenkreuz', zeichneAchsenkreuz);
