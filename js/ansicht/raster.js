// raster.js – Papier der Seite (vorläufig nur Karo und Kästchen; alle Papierarten folgen in diesem Modul).
// zeichneRaster(ctx, seite, a): ctx in Pixeln; a = { x, y (Weltpunkt links oben), massstab (Pixel je mm), breite, hoehe }
import { tafel } from './stile.js';

function linien(ctx, a, schritt, farbe) {
  const px = schritt * a.massstab;
  if (px < 4) return;
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = Math.ceil(a.x / schritt); ; k++) {
    const sx = Math.round((k * schritt - a.x) * a.massstab) + 0.5;
    if (sx > a.breite) break;
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, a.hoehe);
  }
  for (let k = Math.ceil(a.y / schritt); ; k++) {
    const sy = Math.round((k * schritt - a.y) * a.massstab) + 0.5;
    if (sy > a.hoehe) break;
    ctx.moveTo(0, sy);
    ctx.lineTo(a.breite, sy);
  }
  ctx.stroke();
}

export function zeichneRaster(ctx, seite, a) {
  const t = tafel(seite.tafel);
  if (seite.papier === 'leer') return;
  linien(ctx, a, seite.papier === 'kaestchen10' ? 10 : 5, t.raster);
}
