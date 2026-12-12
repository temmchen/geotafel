// zeichner-basis.js – Darstellung der Grundtypen Freihandstrich, Strecke und Text.
import { registriereZeichner } from './zeichner.js';
import { strichmuster } from './stile.js';

/// setzt Farbe, Stärke, Strichart und runde Enden aus dem Stil des Objekts
export function setzeStrich(ctx, o, u) {
  const st = o.stil || {};
  const s = st.staerke || 0.5;
  ctx.strokeStyle = u.farbe(st.farbe);
  ctx.lineWidth = s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(strichmuster(st.art, s));
}

/// Pfad eines Streckenzugs mit weichen Übergängen (Kurven durch die Streckenmitten)
export function zugPfad(ctx, p) {
  const n = p.length;
  ctx.moveTo(p[0], p[1]);
  if (n === 2) { ctx.lineTo(p[0] + 0.001, p[1]); return; }
  if (n === 4) { ctx.lineTo(p[2], p[3]); return; }
  for (let i = 2; i + 3 < n; i += 2) {
    ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  }
  ctx.lineTo(p[n - 2], p[n - 1]);
}

export function zeichneStrich(ctx, o, u) {
  const p = o.punkte;
  if (!p || p.length < 2) return;
  setzeStrich(ctx, o, u);
  const s = (o.stil && o.stil.staerke) || 0.5;
  if (o.marker) {
    ctx.globalAlpha *= 0.38;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
  }
  const d = o.druck;
  if (d && d.length * 2 === p.length && p.length > 2 && !o.marker) {
    // Druckstärke: jedes Teilstück mit eigener Breite
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = d[i / 2], b = d[i / 2 + 1];
      ctx.lineWidth = s * (0.35 + 1.3 * (a + b) / 2);
      ctx.beginPath();
      ctx.moveTo(p[i], p[i + 1]);
      ctx.lineTo(p[i + 2], p[i + 3]);
      ctx.stroke();
    }
    return;
  }
  ctx.beginPath();
  zugPfad(ctx, p);
  ctx.stroke();
}

registriereZeichner('strich', zeichneStrich);

registriereZeichner('strecke', (ctx, o, u) => {
  setzeStrich(ctx, o, u);
  ctx.beginPath();
  ctx.moveTo(o.von[0], o.von[1]);
  ctx.lineTo(o.bis[0], o.bis[1]);
  ctx.stroke();
});

export const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

registriereZeichner('text', (ctx, o, u) => {
  const g = o.groesse || 5;
  ctx.fillStyle = u.farbe(o.stil && o.stil.farbe);
  ctx.font = `${o.kursiv ? 'italic ' : ''}${o.fett ? '600 ' : ''}${g}px ${SCHRIFT}`;
  ctx.textBaseline = 'top';
  const zeilen = String(o.text || '').split('\n');
  for (let i = 0; i < zeilen.length; i++) ctx.fillText(zeilen[i], o.x, o.y + i * g * 1.25 + g * 0.12);
});
