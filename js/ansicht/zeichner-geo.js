// zeichner-geo.js – Darstellung der geometrischen Objekte (Punkt, Gerade, Halbgerade, Polygon, Kreis, Bogen, Ellipse,
// Rechteck, Winkel). Kontext in Weltkoordinaten (mm); Winkel im Modell gegen den Uhrzeigersinn wie am Bildschirm
// gesehen – der Canvas misst im Uhrzeigersinn, darum stehen die Winkel hier mit umgekehrtem Vorzeichen.
// Die Funktionen zeichneX(ctx, o, u) dienen auch den Werkzeugen für ihre Vorschau (o darf ein vorläufiges Objekt sein).
import { registriereZeichner } from './zeichner.js';
import { setzeStrich, SCHRIFT } from './zeichner-basis.js';
import {
  rechteckEcken, winkelWert, winkelBogen, winkelBeschriftung, istRechterWinkel, WINKEL_RADIUS, WINKEL_TEXT,
} from '../modell/typen-geo.js';
import { punktBeiWinkel } from '../kern/schnitt.js';
import { winkelGrad } from '../kern/zahlformat.js';
import { schraffiere } from './schraffur.js';
import { misst, schreibe } from './griechisch.js';

export const TEXT_GROESSE = WINKEL_TEXT;   // mm
const FUELL_DECKKRAFT = 0.22;
const OHNE_SICHT = 2000;             // mm, Länge von Geraden ohne bekannten Ausschnitt

/// Länge in mm, die am Bildschirm mindestens px Pixel misst (höchstens das Dreifache des Grundmaßes)
function mindestens(mm, px, u) {
  const m = u && u.massstab > 0 ? px / u.massstab : 0;
  return Math.min(Math.max(mm, m), mm * 3);
}

/// füllt den aktuellen Pfad halbtransparent mit stil.fuellung (falls gesetzt) und schraffiert ihn nach
/// stil.schraffur (siehe schraffur.js; der Pfad bleibt danach für die Umrandung erhalten)
export function fuelle(ctx, o, u, deckkraft = FUELL_DECKKRAFT) {
  const f = o.stil && o.stil.fuellung;
  if (f) {
    ctx.save();
    ctx.fillStyle = u.farbe(f);
    ctx.globalAlpha *= deckkraft;
    ctx.fill();
    ctx.restore();
  }
  if (o.stil && o.stil.schraffur && o.stil.schraffur !== 'keine') schraffiere(ctx, o, u);
}

function schrift(ctx, groesse, fett = false) {
  ctx.font = `${fett ? '600 ' : ''}${groesse}px ${SCHRIFT}`;
}

// ---------- Punkt ----------

export function zeichnePunkt(ctx, o, u) {
  const st = o.stil || {};
  const farbe = u.farbe(st.farbe);
  const s = st.staerke || 0.5;
  if (o.form === 'punkt') {
    ctx.fillStyle = farbe;
    ctx.beginPath();
    ctx.arc(o.x, o.y, mindestens(Math.max(0.8, s * 1.4), 4, u), 0, Math.PI * 2);
    ctx.fill();
  } else {
    const h = mindestens(1.3, 6, u);
    ctx.strokeStyle = farbe;
    ctx.lineWidth = mindestens(Math.max(0.3, s * 0.7), 1.5, u);
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(o.x - h, o.y - h);
    ctx.lineTo(o.x + h, o.y + h);
    ctx.moveTo(o.x + h, o.y - h);
    ctx.lineTo(o.x - h, o.y + h);
    ctx.stroke();
  }
  if (o.name && !o.beschriftung) {
    const d = mindestens(1.3, 6, u);
    ctx.fillStyle = farbe;
    schrift(ctx, TEXT_GROESSE);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    schreibe(ctx, o.name, o.x + d + 0.6, o.y - d * 0.5, ctx.font);
  }
}

// ---------- Gerade und Halbgerade ----------

/// Endpunkte, bis zu denen eine Gerade (halb = false) oder Halbgerade (halb = true) durch a, b gezeichnet wird:
/// über den sichtbaren Bereich u.sicht hinaus, ohne u.sicht 2 000 mm
export function geradenEnden(a, b, u, halb = false) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  if (l === 0) return [a, a];
  const ex = dx / l, ey = dy / l;
  let mitte = a, weite = OHNE_SICHT;
  const s = u && u.sicht;
  if (s) {
    const cx = (s[0] + s[2]) / 2, cy = (s[1] + s[3]) / 2;
    const diag = Math.hypot(s[2] - s[0], s[3] - s[1]);
    if (halb) weite = Math.hypot(cx - a[0], cy - a[1]) + diag;
    else {
      const t = (cx - a[0]) * ex + (cy - a[1]) * ey;   // Fußpunkt der Bildmitte
      mitte = [a[0] + t * ex, a[1] + t * ey];
      weite = diag;
    }
  }
  if (halb) return [a, [a[0] + ex * weite, a[1] + ey * weite]];
  return [[mitte[0] - ex * weite, mitte[1] - ey * weite], [mitte[0] + ex * weite, mitte[1] + ey * weite]];
}

function zeichneGeradenArt(ctx, o, u, halb) {
  const [p, q] = geradenEnden(o.von, o.bis, u, halb);
  setzeStrich(ctx, o, u);
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  ctx.lineTo(q[0], q[1]);
  ctx.stroke();
}

export function zeichneGerade(ctx, o, u) { zeichneGeradenArt(ctx, o, u, false); }
export function zeichneHalbgerade(ctx, o, u) { zeichneGeradenArt(ctx, o, u, true); }

// ---------- Vielecke ----------

function zugZeichnen(ctx, o, u, p, geschlossen) {
  const n = p.length - (p.length % 2);
  if (n < 4) return;
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1]);
  if (geschlossen) {
    ctx.closePath();
    fuelle(ctx, o, u);
    // reine Schraffurfläche (Werkzeug Schraffur ohne Rand): kein Umriss
    if (o.stil && o.stil.rand === false && (o.stil.schraffur || o.stil.fuellung)) return;
  }
  setzeStrich(ctx, o, u);
  ctx.stroke();
}

export function zeichnePolygon(ctx, o, u) { zugZeichnen(ctx, o, u, o.punkte, !!o.geschlossen); }
export function zeichneRechteck(ctx, o, u) { zugZeichnen(ctx, o, u, rechteckEcken(o), true); }

// ---------- Kreis, Bogen, Ellipse ----------

export function zeichneKreis(ctx, o, u) {
  if (!(o.r > 0)) return;
  ctx.beginPath();
  ctx.arc(o.mitte[0], o.mitte[1], o.r, 0, Math.PI * 2);
  fuelle(ctx, o, u);
  setzeStrich(ctx, o, u);
  ctx.stroke();
}

export function zeichneBogen(ctx, o, u) {
  if (!(o.r > 0)) return;
  setzeStrich(ctx, o, u);
  ctx.beginPath();
  ctx.arc(o.mitte[0], o.mitte[1], o.r, -o.start, -o.ende, true);
  ctx.stroke();
}

export function zeichneEllipse(ctx, o, u) {
  if (!(o.rx > 0) || !(o.ry > 0)) return;
  ctx.beginPath();
  ctx.ellipse(o.mitte[0], o.mitte[1], o.rx, o.ry, -(o.drehung || 0), 0, Math.PI * 2);
  fuelle(ctx, o, u);
  setzeStrich(ctx, o, u);
  ctx.stroke();
}

// ---------- Winkel ----------

/// Beschriftung eines Winkels („α = 37,0°“ oder „37,0°“); anzeige 'name' → nur „α“, 'wert' → nur „37,0°“
export function winkelText(o) {
  const st = o.stellen === 0 ? 0 : 1;
  const wert = winkelGrad(winkelWert(o), st);
  if (!o.name || o.anzeige === 'wert') return wert;
  return o.anzeige === 'name' ? o.name : `${o.name} = ${wert}`;
}

export function zeichneWinkel(ctx, o, u) {
  const st = o.stil || {};
  const farbe = u.farbe(st.farbe);
  const r = o.radius || WINKEL_RADIUS;
  const [sx, sy] = o.scheitel;
  const { start, ende } = winkelBogen(o);
  if (ende - start <= 0) return;
  const recht = istRechterWinkel(o);
  // Fläche (Kreissektor) mit leichter Füllung
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.arc(sx, sy, r, -start, -ende, true);
  ctx.closePath();
  ctx.save();
  ctx.fillStyle = u.farbe(st.fuellung || st.farbe);
  ctx.globalAlpha *= 0.16;
  ctx.fill();
  ctx.restore();
  // Bogen
  ctx.strokeStyle = farbe;
  ctx.lineWidth = Math.max(0.3, (st.staerke || 0.5) * 0.8);
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(sx, sy, r, -start, -ende, true);
  ctx.stroke();
  const mitte = (start + ende) / 2;
  if (recht) {
    const [px, py] = punktBeiWinkel(o.scheitel, r * 0.45, mitte);
    ctx.fillStyle = farbe;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.55, r * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  if (o.ohneText) return;
  // Beschriftung auf der Winkelhalbierenden außerhalb des Bogens
  const text = winkelText(o);
  schrift(ctx, TEXT_GROESSE);
  const { x: tx, y: ty } = winkelBeschriftung(o, misst(ctx, text, ctx.font));
  ctx.fillStyle = farbe;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  schreibe(ctx, text, tx, ty, ctx.font);
}

registriereZeichner('punkt', zeichnePunkt);
registriereZeichner('gerade', zeichneGerade);
registriereZeichner('halbgerade', zeichneHalbgerade);
registriereZeichner('polygon', zeichnePolygon);
registriereZeichner('rechteck', zeichneRechteck);
registriereZeichner('kreis', zeichneKreis);
registriereZeichner('bogen', zeichneBogen);
registriereZeichner('ellipse', zeichneEllipse);
registriereZeichner('winkel', zeichneWinkel);
