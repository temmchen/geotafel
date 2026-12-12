// zeichner-abdeckung.js – Darstellung der Abdeckung (Rollo, Vorhang).
//   registriereZeichner('abdeckung'): zeichnet im Inhalt und in Miniaturen, im Export (u.export) NIE – der Export zeigt
//   die ganze Seite.
//   zeichneAbdeckungenOben(ctx, u, k): zeichnet alle Abdeckungen der Seite in der aktiven Ebene über allem anderen,
//   damit später gezeichnete Striche sie nicht durchbrechen (die aktive Ebene kommt nie in den Export).
//   vorschau: { id, offen } – wird die Kante gerade gezogen, gilt dieser Wert statt des gespeicherten.
import { registriereZeichner } from './zeichner.js';
import {
  verdeckteTeile, kante, stufenLinien, schrittAnzahl,
} from '../kern/abdeckung.js';

export const vorschau = { id: null, offen: 0 };

/// Größe des Griffs in Bildschirmpixeln (Länge × Breite)
const GRIFF_L = 40, GRIFF_B = 16;

function kapsel(ctx, cx, cy, w, h) {
  const r = Math.min(w, h) / 2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2 + r, cy - h / 2);
  ctx.lineTo(cx + w / 2 - r, cy - h / 2);
  ctx.arc(cx + w / 2 - r, cy, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(cx - w / 2 + r, cy + h / 2);
  ctx.arc(cx - w / 2 + r, cy, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

/// zeichnet die Abdeckung o (Weltkoordinaten); opt.stufen = false lässt die Trennlinien weg
export function zeichneAbdeckung(ctx, o, u, opt = {}) {
  if (u.export) return;
  const px = 1 / u.massstab;                        // ein Bildschirmpixel in mm
  const grund = u.farbe((o.stil && o.stil.farbe) || 'grau');
  const dunkel = !!u.dunkel;
  const teile = verdeckteTeile(o);
  ctx.save();
  ctx.lineJoin = 'round';

  // Fläche und Struktur: Rollo = Lamellen, Vorhang = Falten
  for (const [x0, y0, x1, y1] of teile) {
    ctx.fillStyle = grund;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    if (o.art === 'vorhang') {
      const s = 26 * px;
      for (let x = o.x, i = 0; x < o.x + o.b; x += s, i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(x, y0, s / 2, y1 - y0);
      }
    } else {
      ctx.strokeStyle = dunkel ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5 * px;
      const s = 16 * px;
      ctx.beginPath();
      for (let y = o.y + s; y < o.y + o.h; y += s) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = dunkel ? '#F2F4F7' : '#14171C';
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }

  // Trennlinien der Schritte (nur im noch verdeckten Teil, gestrichelt, blass)
  if (opt.stufen !== false && teile.length && schrittAnzahl(o) > 1) {
    ctx.save();
    ctx.beginPath();
    for (const [x0, y0, x1, y1] of teile) ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.strokeStyle = dunkel ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5 * px;
    ctx.setLineDash([6 * px, 5 * px]);
    ctx.beginPath();
    for (const l of stufenLinien(o)) { ctx.moveTo(l.von[0], l.von[1]); ctx.lineTo(l.bis[0], l.bis[1]); }
    ctx.stroke();
    ctx.restore();
  }

  // ganz offen: nur der blasse Rahmen, damit sie auffindbar bleibt
  if (!teile.length) {
    ctx.strokeStyle = dunkel ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1.5 * px;
    ctx.setLineDash([5 * px, 5 * px]);
    ctx.strokeRect(o.x, o.y, o.b, o.h);
  }

  // Griff an der wandernden Kante
  if (opt.griff !== false) {
    const k = kante(o);
    const kurz = Math.min(GRIFF_L * px, k.laenge * 0.8);
    const gw = k.waag ? kurz : GRIFF_B * px, gh = k.waag ? GRIFF_B * px : kurz;
    const [rx, ry] = k.richtung;
    // innen anliegen, bei ganz offener Abdeckung nach innen verschoben
    const ganz = teile.length === 0;
    const vx = ganz ? -rx : rx, vy = ganz ? -ry : ry;
    const cx = k.x + vx * (k.waag ? gh : gw) / 2, cy = k.y + vy * (k.waag ? gh : gw) / 2;
    ctx.setLineDash([]);
    ctx.fillStyle = dunkel ? '#FFFFFF' : '#1B1F27';
    ctx.strokeStyle = dunkel ? '#14171C' : '#FFFFFF';
    ctx.lineWidth = 1.5 * px;
    kapsel(ctx, cx, cy, gw, gh);
    ctx.fill();
    ctx.stroke();
    // Pfeilspitze in Aufdeckrichtung
    ctx.strokeStyle = dunkel ? '#14171C' : '#FFFFFF';
    ctx.lineWidth = 2 * px;
    const a = 4 * px, dx = (ganz ? -rx : rx), dy = (ganz ? -ry : ry);
    ctx.beginPath();
    ctx.moveTo(cx - dx * a - dy * a, cy - dy * a + dx * a);
    ctx.lineTo(cx + dx * a, cy + dy * a);
    ctx.lineTo(cx - dx * a + dy * a, cy - dy * a - dx * a);
    ctx.stroke();
  }
  ctx.restore();
}

registriereZeichner('abdeckung', (ctx, o, u) => zeichneAbdeckung(ctx, o, u));

/// alle Abdeckungen der aktuellen Seite in der aktiven Ebene (ctx in CSS-Pixeln)
export function zeichneAbdeckungenOben(ctx, u, k) {
  const liste = k.seite().objekte.filter((o) => o.typ === 'abdeckung' && !o.versteckt);
  if (!liste.length) return;
  ctx.save();
  u.inWelt(ctx);
  for (const o of liste) zeichneAbdeckung(ctx, vorschau.id === o.id ? { ...o, offen: vorschau.offen } : o, u);
  ctx.restore();
}
