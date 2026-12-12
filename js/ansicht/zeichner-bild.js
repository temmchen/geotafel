// zeichner-bild.js – Darstellung von Bildern: zugeschnitten, gedreht, mit Deckkraft aus dem Stil. Solange die
// Bilddaten noch laden (oder fehlen), steht an ihrer Stelle ein Platzhalter mit Bildsymbol.
// Kontext in Weltkoordinaten (mm); benutzt nur Transformationen, Pfade und drawImage – das bildet auch der
// PDF-Kontext (js/export/pdf-zeichner.js) nach.
import { registriereZeichner } from './zeichner.js';
import { zuschnittVon, bildMitte } from '../modell/typen-bild.js';
import { bildFuer, fehlt } from '../speicher/bilder.js';

/// Platzhalter: helle Fläche, gestrichelter Rand, Berg und Sonne; fehlende Daten mit Kreuz
export function zeichnePlatzhalter(ctx, o, u, verloren = false) {
  const b = o.b, h = o.h;
  const linie = Math.max(0.25, 1 / (u.massstab || 4));
  ctx.fillStyle = u.dunkel ? 'rgba(255,255,255,0.10)' : 'rgba(30,40,60,0.07)';
  ctx.fillRect(-b / 2, -h / 2, b, h);
  ctx.strokeStyle = u.dunkel ? 'rgba(255,255,255,0.45)' : 'rgba(30,40,60,0.35)';
  ctx.lineWidth = linie;
  ctx.setLineDash([linie * 4, linie * 3]);
  ctx.strokeRect(-b / 2, -h / 2, b, h);
  ctx.setLineDash([]);
  const s = Math.min(b, h) * 0.32;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(linie, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.6);
  ctx.lineTo(-s * 0.35, -s * 0.15);
  ctx.lineTo(s * 0.05, s * 0.3);
  ctx.lineTo(s * 0.4, -s * 0.05);
  ctx.lineTo(s, s * 0.6);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.45, -s * 0.5, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  if (verloren) {
    ctx.beginPath();
    ctx.moveTo(-b / 2, -h / 2);
    ctx.lineTo(b / 2, h / 2);
    ctx.moveTo(b / 2, -h / 2);
    ctx.lineTo(-b / 2, h / 2);
    ctx.stroke();
  }
}

export function zeichneBild(ctx, o, u) {
  if (!(o.b > 0) || !(o.h > 0)) return;
  const [mx, my] = bildMitte(o);
  ctx.translate(mx, my);
  if (o.drehung) ctx.rotate(-o.drehung);
  const img = bildFuer(o.quelle);
  if (!img) { zeichnePlatzhalter(ctx, o, u, fehlt(o.quelle)); return; }
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const z = zuschnittVon(o);
  ctx.drawImage(img, z[0] * iw, z[1] * ih, (z[2] - z[0]) * iw, (z[3] - z[1]) * ih, -o.b / 2, -o.h / 2, o.b, o.h);
}

registriereZeichner('bild', zeichneBild);
