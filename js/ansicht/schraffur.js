// schraffur.js – Schraffur geschlossener Formen (Polygon, Rechteck, Kreis, Ellipse): stil.schraffur =
// 'linien' (45°) | 'kreuz' (45° und 135°) | 'punkte'; Farbe stil.fuellung, sonst die Strichfarbe.
// Wird von fuelle() in zeichner-geo.js mit dem Pfad der Form als aktuellem Pfad aufgerufen und stellt diesen Pfad
// danach wieder her (die Form wird anschließend umrandet). Nur Pfad- und Transformationsbefehle (auch für den Export).
import { grenzen } from '../modell/objekte.js';
import { rechteckEcken } from '../modell/typen-geo.js';

export const SCHRAFFUREN = ['keine', 'linien', 'kreuz', 'punkte'];
const ABSTAND = 2.5;        // mm zwischen den Linien bzw. Punkten
const STAERKE = 0.25;       // mm

/// legt den Pfad der Form an (ohne beginPath des Aufrufers zu ersetzen)
export function formPfad(ctx, o) {
  ctx.beginPath();
  if (o.typ === 'kreis') ctx.arc(o.mitte[0], o.mitte[1], o.r, 0, Math.PI * 2);
  else if (o.typ === 'ellipse') ctx.ellipse(o.mitte[0], o.mitte[1], o.rx, o.ry, -(o.drehung || 0), 0, Math.PI * 2);
  else {
    const p = o.typ === 'rechteck' ? rechteckEcken(o) : (o.punkte || []);
    const n = p.length - (p.length % 2);
    if (n < 4) return;
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.closePath();
  }
}

/// schraffiert die Fläche des aktuellen Pfads (der Pfad gehört zur Form o) und stellt den Pfad wieder her
export function schraffiere(ctx, o, u) {
  const art = o.stil && o.stil.schraffur;
  if (!art || art === 'keine' || !SCHRAFFUREN.includes(art)) return;
  const g = grenzen(o);
  const lw = Math.max(STAERKE, u && u.massstab > 0 ? 1 / u.massstab : 0);
  const a = Math.max(ABSTAND, u && u.massstab > 0 ? 5 / u.massstab : 0);
  ctx.save();
  ctx.clip();
  const farbe = u.farbe((o.stil && (o.stil.fuellung || o.stil.farbe)) || 'tinte');
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = lw;
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  if (art === 'punkte') {
    const r = Math.max(0.3, lw * 1.2);
    ctx.beginPath();
    let zeile = 0;
    for (let y = Math.floor(g[1] / a) * a; y <= g[3] + a; y += a, zeile++) {
      const versatz = zeile % 2 ? a / 2 : 0;
      for (let x = Math.floor(g[0] / a) * a - versatz; x <= g[2] + a; x += a) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  } else {
    const h = g[3] - g[1];
    ctx.beginPath();
    // Linien von links unten nach rechts oben (45°), an einem festen Raster der Welt ausgerichtet
    const start = Math.floor((g[0] - h) / a) * a;
    for (let x = start; x <= g[2] + a; x += a) {
      ctx.moveTo(x, g[3]);
      ctx.lineTo(x + h, g[1]);
      if (art === 'kreuz') { ctx.moveTo(x, g[1]); ctx.lineTo(x + h, g[3]); }
    }
    ctx.stroke();
  }
  ctx.restore();
  formPfad(ctx, o);
}
