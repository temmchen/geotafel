// zeichner-schaltzeichen.js – zeichnet den Typ schaltzeichen (DIN EN 60617) mit Strichen in der Farbe des Objekts.
//   zeichneSchaltzeichen(ctx, o, u)
import { registriereZeichner } from './zeichner.js';
import { schrift } from './zeichner-text.js';
import { SCHALT_GROESSE } from '../modell/typen-schaltzeichen.js';

export function zeichneSchaltzeichen(ctx, o, u) {
  const g = o.groesse || SCHALT_GROESSE;
  const farbe = u.farbe(o.stil && o.stil.farbe);
  const h = g / 2;
  ctx.translate(o.x, o.y);
  if (o.drehung) ctx.rotate(-o.drehung);
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = (o.stil && o.stil.staerke) || 0.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const linie = (...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke(); };
  const kreis = (r) => { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); };
  const zuleitung = (a) => { linie(-h, 0, -a, 0); linie(a, 0, h, 0); };
  const R = 0.2 * g;
  switch (o.art) {
    case 'widerstand':
      zuleitung(0.25 * g);
      ctx.strokeRect(-0.25 * g, -0.085 * g, 0.5 * g, 0.17 * g);
      break;
    case 'spule': {
      const r = 0.075 * g;
      zuleitung(4 * r);
      ctx.beginPath();
      for (let i = 0; i < 4; i++) ctx.arc(-3 * r + i * 2 * r, 0, r, Math.PI, 0, false);
      ctx.stroke();
      break;
    }
    case 'kondensator':
      zuleitung(0.04 * g);
      linie(-0.04 * g, -0.16 * g, -0.04 * g, 0.16 * g);
      linie(0.04 * g, -0.16 * g, 0.04 * g, 0.16 * g);
      break;
    case 'spannungsquelle':
      linie(-h, 0, h, 0);
      kreis(R);
      break;
    case 'stromquelle':
      zuleitung(R);
      kreis(R);
      linie(0, -R, 0, R);
      break;
    case 'lampe': {
      zuleitung(R);
      kreis(R);
      const d = R * Math.SQRT1_2;
      linie(-d, -d, d, d);
      linie(-d, d, d, -d);
      break;
    }
    case 'schalter':
      zuleitung(0.2 * g);
      linie(-0.2 * g, 0, 0.17 * g, -0.19 * g);
      break;
    case 'diode':
      linie(-h, 0, h, 0);
      ctx.beginPath();
      ctx.moveTo(-0.11 * g, -0.13 * g); ctx.lineTo(0.11 * g, 0); ctx.lineTo(-0.11 * g, 0.13 * g); ctx.closePath();
      ctx.stroke();
      linie(0.11 * g, -0.13 * g, 0.11 * g, 0.13 * g);
      break;
    case 'voltmeter':
    case 'amperemeter':
      zuleitung(R);
      kreis(R);
      // der Buchstabe steht immer aufrecht
      if (o.drehung) ctx.rotate(o.drehung);
      ctx.font = schrift(0.24 * g, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.art === 'voltmeter' ? 'V' : 'A', 0, 0.012 * g);
      break;
    case 'masse':
      linie(0, 0, 0, 0.25 * g);
      ctx.lineWidth *= 2.4;
      ctx.lineCap = 'butt';
      linie(-0.18 * g, 0.25 * g, 0.18 * g, 0.25 * g);
      break;
    case 'knoten':
      ctx.beginPath();
      ctx.arc(0, 0, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      break;
  }
}

registriereZeichner('schaltzeichen', zeichneSchaltzeichen);
