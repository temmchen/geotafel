// zeichner-schaltzeichen.js – zeichnet den Typ schaltzeichen (Schaltzeichen nach DIN EN 60617 und Mechanik-Symbole)
// aus den Formen der Bibliothek js/kern/symbolbib.js, mit Strichen in der Farbe des Objekts.
//   zeichneSchaltzeichen(ctx, o, u)      zeichneFormen(ctx, formen, g, staerke, drehung)
import { registriereZeichner } from './zeichner.js';
import { schrift } from './zeichner-text.js';
import { SCHALT_GROESSE } from '../modell/typen-schaltzeichen.js';
import { BIB } from '../kern/symbolbib.js';

const GRAD = Math.PI / 180;

/// zeichnet die Formen einer Bibliotheksart um den Ursprung (Strich- und Füllfarbe sind gesetzt); g = Größe in mm,
/// drehung = Drehung des Zeichens (Text bleibt aufrecht)
export function zeichneFormen(ctx, formen, g, staerke, drehung = 0) {
  const zug = (f, ab) => {
    ctx.beginPath();
    ctx.moveTo(f[ab] * g, f[ab + 1] * g);
    for (let i = ab + 2; i + 1 < f.length; i += 2) ctx.lineTo(f[i] * g, f[i + 1] * g);
  };
  for (const f of formen) {
    ctx.lineWidth = staerke;
    ctx.lineCap = 'round';
    switch (f[0]) {
      case 'l': zug(f, 1); ctx.stroke(); break;
      case 'd':
        ctx.setLineDash([0.07 * g, 0.06 * g]);
        zug(f, 1); ctx.stroke();
        ctx.setLineDash([]);
        break;
      case 'L':
        ctx.lineWidth = staerke * f[1];
        ctx.lineCap = 'butt';
        zug(f, 2); ctx.stroke();
        break;
      case 'g': zug(f, 1); ctx.closePath(); ctx.stroke(); break;
      case 'f': zug(f, 1); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'k': ctx.beginPath(); ctx.arc(f[1] * g, f[2] * g, f[3] * g, 0, Math.PI * 2); ctx.stroke(); break;
      case 'kf': ctx.beginPath(); ctx.arc(f[1] * g, f[2] * g, f[3] * g, 0, Math.PI * 2); ctx.fill(); break;
      case 'b': ctx.beginPath(); ctx.arc(f[1] * g, f[2] * g, f[3] * g, f[4] * GRAD, f[5] * GRAD, false); ctx.stroke(); break;
      case 't':
        ctx.save();
        ctx.translate(f[1] * g, f[2] * g);
        if (drehung) ctx.rotate(drehung);
        ctx.font = schrift(f[4] * g, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f[3], 0, 0);
        ctx.restore();
        break;
      default: break;
    }
  }
}

export function zeichneSchaltzeichen(ctx, o, u) {
  const d = BIB[o.art];
  if (!d) return;
  // der Knotenpunkt ist immer gleich groß (0,9 mm Radius), unabhängig von der gewählten Zeichengröße
  const g = o.art === 'knoten' ? 20 : (o.groesse || SCHALT_GROESSE);
  const farbe = u.farbe(o.stil && o.stil.farbe);
  ctx.translate(o.x, o.y);
  if (o.drehung) ctx.rotate(-o.drehung);
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  zeichneFormen(ctx, d.formen, g, (o.stil && o.stil.staerke) || 0.5, o.drehung || 0);
}

registriereZeichner('schaltzeichen', zeichneSchaltzeichen);
