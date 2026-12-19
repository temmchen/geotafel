// zeichner-mechanik.js – zeichnet den Typ mechanik (Balken, Träger, Stab, Seil, Feder, Dämpfer, Streckenlast,
// Dreieckslast, Boden, Wirkungslinie, Mittellinie) entlang der Achse von → bis.
//   zeichneMechanik(ctx, o, u)
import { registriereZeichner } from './zeichner.js';
import { mechanikAchse, mechanikHoehe } from '../modell/typen-mechanik.js';

function lastPfeil(ctx, x, h, kopf) {
  // Pfeil von (x|−h) zur Achse (x|0)
  ctx.beginPath();
  ctx.moveTo(x, -h);
  ctx.lineTo(x, -Math.min(kopf * 0.7, h));
  ctx.stroke();
  if (h < kopf * 0.6) return;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x - kopf * 0.36, -kopf);
  ctx.lineTo(x + kopf * 0.36, -kopf);
  ctx.closePath();
  ctx.fill();
}

export function zeichneMechanik(ctx, o, u) {
  const { l, ex, ey } = mechanikAchse(o);
  if (!(l > 0)) return;
  const st = o.stil || {};
  const s = st.staerke || 0.5;
  const farbe = u.farbe(st.farbe);
  ctx.translate(o.von[0], o.von[1]);
  ctx.transform(ex, ey, -ey, ex, 0, 0);       // x entlang der Achse, y rechts der Richtung
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const linie = (...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
  const h = mechanikHoehe(o);
  switch (o.art) {
    case 'balken':
      ctx.lineWidth = Math.max(1.6, s * 3.2);
      ctx.lineCap = 'butt';
      linie(0, 0, l, 0);
      break;
    case 'traeger':
      ctx.beginPath();
      ctx.rect(0, -h / 2, l, h);
      ctx.save();
      ctx.globalAlpha *= 0.14;
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      break;
    case 'stab': {
      const r = Math.min(1, l / 4);
      linie(r, 0, l - r, 0);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(l, 0, r, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'seil':
      ctx.lineWidth = Math.max(0.25, s * 0.7);
      linie(0, 0, l, 0);
      break;
    case 'wirkungslinie':
      ctx.lineWidth = Math.max(0.25, s * 0.7);
      ctx.setLineDash([2.4, 1.6]);
      ctx.lineCap = 'butt';
      linie(0, 0, l, 0);
      break;
    case 'mittellinie':
      ctx.lineWidth = Math.max(0.2, s * 0.6);
      ctx.setLineDash([5, 1.2, 0.6, 1.2]);
      ctx.lineCap = 'butt';
      linie(0, 0, l, 0);
      break;
    case 'feder': {
      const rand = Math.min(5, l * 0.15), a = 2.2;
      const n = Math.max(4, Math.round((l - 2 * rand) / 2.5));     // Anzahl der Zacken
      const t = (l - 2 * rand) / n;
      const p = [0, 0, rand, 0];
      for (let i = 0; i < n; i++) p.push(rand + (i + 0.5) * t, i % 2 ? a : -a);
      p.push(l - rand, 0, l, 0);
      linie(...p);
      break;
    }
    case 'daempfer': {
      const b = Math.min(7, l * 0.45), a = (l - b) / 2, q = 2.4;
      linie(0, 0, a + b * 0.45, 0);
      linie(a + b * 0.45, -q * 0.75, a + b * 0.45, q * 0.75);       // Kolben
      linie(a, -q, a + b, -q, a + b, q, a, q);                    // Zylinder, zum Anfang hin offen
      linie(a + b, 0, l, 0);
      break;
    }
    case 'streckenlast':
    case 'dreieckslast': {
      const dreieck = o.art === 'dreieckslast';
      const n = Math.max(2, Math.round(l / 5));
      const kopf = Math.min(2.2 + s * 1.6, h * 0.6);
      linie(0, dreieck ? 0 : -h, l, -h);
      for (let i = 0; i <= n; i++) {
        const x = l * i / n;
        const hi = dreieck ? h * i / n : h;
        if (hi > 0.4) lastPfeil(ctx, x, hi, kopf);
      }
      break;
    }
    case 'boden': {
      ctx.lineWidth = Math.max(0.5, s * 1.4);
      ctx.lineCap = 'butt';
      linie(0, 0, l, 0);
      ctx.lineWidth = Math.max(0.2, s * 0.6);
      ctx.beginPath();
      for (let x = 2; x <= l + 1e-9; x += 2.5) { ctx.moveTo(x, 0); ctx.lineTo(x - 2, 2.2); }
      ctx.stroke();
      break;
    }
    default:
      linie(0, 0, l, 0);
      break;
  }
}

registriereZeichner('mechanik', zeichneMechanik);
