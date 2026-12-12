// zeichner-koerper.js – Darstellung des Typs Körper (F12) aus dem Zeichenplan von kern/koerper.js:
// sichtbare Kanten voll, verdeckte Kanten gestrichelt (abschaltbar), Umrisse und verdeckte Ellipsenhälften der
// Rotationskörper, Raumdiagonale (rot), Schnittfläche (orange), Höhen und Radien (blau, gestrichelt), Eckpunkte und
// Kantentexte; im Netzmodus Flächen von hinten nach vorn (Papiermodell) mit Falzkanten.
//   zeichneKoerper(ctx, o, u) – auch für die Vorschau im Fenster und die Werkzeugvorschau
import { registriereZeichner } from './zeichner.js';
import { strichmuster, tafel } from './stile.js';
import { schreibeZeile, istVerborgen } from './zeichner-text.js';
import { textBreite } from '../kern/beschriftung.js';
import { zeichenplan, SCHRIFT_MM } from '../kern/koerper.js';

const REIHENFOLGE = { verdeckt: 0, schnittverdeckt: 1, hilfe: 2, kante: 3, schnitt: 4, diagonale: 5 };

function linienzug(ctx, pts, schliessen = false) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (schliessen) ctx.closePath();
}

function zeichneNetz(ctx, p, o, u, farbe, w) {
  const grund = tafel(u.tafel).grund;
  const tint = u.farbe((o.stil && o.stil.fuellung) || 'tuerkis');
  for (const f of p.flaechen) {
    linienzug(ctx, f.pts, true);
    ctx.globalAlpha *= 1;
    ctx.fillStyle = grund;
    ctx.fill();
    const alt = ctx.globalAlpha;
    ctx.globalAlpha = alt * 0.28;
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.globalAlpha = alt;
    ctx.strokeStyle = farbe;
    ctx.lineWidth = w;
    ctx.setLineDash([]);
    for (let i = 0; i < f.pts.length; i++) {
      if (f.fein && f.fein[i]) continue;
      const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  }
}

export function zeichneKoerper(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const p = zeichenplan(o);
  const st = o.stil || {};
  const farbe = u.farbe(st.farbe || 'tinte');
  const w = st.staerke || 0.5;
  const grund = tafel(u.tafel).grund;
  ctx.save();
  ctx.translate(o.x || 0, o.y || 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (p.netz) {
    zeichneNetz(ctx, p, o, u, farbe, w);
    ctx.restore();
    return;
  }
  // Flächen
  const alt = ctx.globalAlpha;
  for (const f of p.flaechen) {
    if (f.art === 'koerper' && !st.fuellung) continue;
    ctx.globalAlpha = alt * (f.art === 'schnitt' ? 0.3 : 0.2);
    ctx.fillStyle = f.art === 'schnitt' ? u.farbe('orange') : u.farbe(st.fuellung);
    linienzug(ctx, f.pts, true);
    ctx.fill();
  }
  ctx.globalAlpha = alt;
  // Linien: verdeckte zuerst, damit volle Linien darüber liegen
  const farbeVon = { verdeckt: farbe, kante: farbe, schnitt: u.farbe('orange'), schnittverdeckt: u.farbe('orange'), diagonale: u.farbe('rot'), hilfe: u.farbe('blau') };
  const linien = p.linien.slice().sort((a, b) => REIHENFOLGE[a.stil] - REIHENFOLGE[b.stil]);
  for (const l of linien) {
    const verdeckt = l.stil === 'verdeckt' || l.stil === 'schnittverdeckt';
    ctx.strokeStyle = farbeVon[l.stil] || farbe;
    ctx.lineWidth = w * (l.stil === 'diagonale' || l.stil === 'schnitt' ? 1.25 : (l.stil === 'hilfe' ? 0.85 : 1));
    if (verdeckt) ctx.setLineDash(strichmuster(st.art && st.art !== 'voll' ? 'punkt' : 'strich', w));
    else if (l.stil === 'hilfe') ctx.setLineDash(strichmuster('strichpunkt', w * 0.85));
    else ctx.setLineDash(l.stil === 'kante' ? strichmuster(st.art || 'voll', w) : []);
    linienzug(ctx, l.pts);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Mittelpunkte und Fußpunkte
  ctx.fillStyle = u.farbe('blau');
  for (const m of p.marken) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, Math.max(0.5, w * 1.1), 0, Math.PI * 2);
    ctx.fill();
  }
  // Texte
  const farbeText = { mass: farbe, hilfe: u.farbe('blau'), diagonale: u.farbe('rot'), schnitt: u.farbe('orange') };
  for (const t of p.texte) {
    ctx.fillStyle = farbeText[t.art] || farbe;
    const b = textBreite(t.text, SCHRIFT_MM, false, t.kursiv && t.text.length === 1);
    schreibeZeile(ctx, t.text, t.x - b / 2, t.y, SCHRIFT_MM, false, t.kursiv && t.text.length === 1, grund);
  }
  // Eckpunkte: kleiner Punkt und Name außerhalb
  for (const e of p.punkte) {
    ctx.fillStyle = farbe;
    ctx.globalAlpha = alt * (e.verdeckt ? 0.6 : 1);
    ctx.beginPath();
    ctx.arc(e.x, e.y, Math.max(0.55, w * 1.1), 0, Math.PI * 2);
    ctx.fill();
    const b = textBreite(e.text, SCHRIFT_MM, false, false);
    const ab = SCHRIFT_MM * 0.55;
    schreibeZeile(ctx, e.text, e.x + e.dx * (ab + b / 2) - b / 2, e.y + e.dy * ab * 1.15, SCHRIFT_MM, false, false, grund);
    ctx.globalAlpha = alt;
  }
  ctx.restore();
}

registriereZeichner('koerper', zeichneKoerper);
