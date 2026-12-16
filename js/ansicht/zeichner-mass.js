// zeichner-mass.js – Darstellung der Bemaßung: Maßlinie bzw. Maßbogen, Maßhilfslinien, geschlossene schlanke
// Maßpfeile und Maßzahl (bei Radius und Durchmesser mit kursivem Formelzeichen; ein Name wie a, φ oder x_1 im
// Formelsatz: Buchstaben kursiv, Index tiefgestellt). Kontext in Weltkoordinaten (mm).
// zeichneMass(ctx, o, u) dient auch dem Werkzeug für seine Vorschau (o darf ein vorläufiges Objekt sein).
import { registriereZeichner } from './zeichner.js';
import { SCHRIFT } from './zeichner-basis.js';
import { massLageVon, massTextVon } from '../modell/typen-mass.js';
import { MASS_TEXT, PFEIL_LAENGE, PFEIL_BREITE } from '../kern/mass.js';
import { zerlegeFormel, INDEX_FAKTOR } from '../kern/beschriftung.js';
import { misst, schreibe } from './griechisch.js';

const LINIE = 0.25;      // mm, Stärke der Maß- und Maßhilfslinien

function schrift(ctx, kursiv = false, groesse = MASS_TEXT) {
  ctx.font = `${kursiv ? 'italic ' : ''}${groesse}px ${SCHRIFT}`;
}

/// Läufe des Formelzeichens samt Breiten: [{ text, kursiv, lage, g, b }]
function zeichenLaeufe(ctx, zeichen) {
  return zerlegeFormel(zeichen, { komma: false }).map((l) => {
    const g = l.lage === 'normal' ? MASS_TEXT : MASS_TEXT * INDEX_FAKTOR;
    schrift(ctx, l.kursiv, g);
    return { ...l, g, b: misst(ctx, l.text, ctx.font) };
  });
}

/// Breite der Maßzahl samt Formelzeichen und Teilbreiten
function textBreiten(ctx, t) {
  if (!t.zeichen) {
    schrift(ctx);
    return { ganz: ctx.measureText(t.wert).width, zeichen: 0, laeufe: [], rest: t.wert };
  }
  const laeufe = zeichenLaeufe(ctx, t.zeichen);
  const z = laeufe.reduce((s, l) => s + l.b, 0);
  schrift(ctx);
  const rest = t.wert ? ' = ' + t.wert : '';
  return { ganz: z + (rest ? ctx.measureText(rest).width : 0), zeichen: z, laeufe, rest };
}

export function zeichneMass(ctx, o, u) {
  const st = o.stil || {};
  const farbe = u.farbe(st.farbe);
  const t = massTextVon(o);
  const breiten = textBreiten(ctx, t);
  const lage = massLageVon(o, breiten.ganz);
  const staerke = Math.max(0.15, Math.min(st.staerke || LINIE, 0.6));
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = staerke;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const l of lage.linien) {
    ctx.moveTo(l[0], l[1]);
    ctx.lineTo(l[2], l[3]);
  }
  for (const b of lage.boegen) {
    const [sx, sy] = [b.m[0] + b.r * Math.cos(b.start), b.m[1] - b.r * Math.sin(b.start)];
    ctx.moveTo(sx, sy);
    ctx.arc(b.m[0], b.m[1], b.r, -b.start, -b.ende, true);
  }
  ctx.stroke();
  // Maßpfeile: geschlossene schlanke Spitzen
  ctx.beginPath();
  for (const p of lage.pfeile) {
    const [x, y] = p.spitze, [rx, ry] = p.richtung;
    const bx = x - rx * PFEIL_LAENGE, by = y - ry * PFEIL_LAENGE;
    ctx.moveTo(x, y);
    ctx.lineTo(bx - ry * PFEIL_BREITE, by + rx * PFEIL_BREITE);
    ctx.lineTo(bx + ry * PFEIL_BREITE, by - rx * PFEIL_BREITE);
    ctx.closePath();
  }
  ctx.fill();
  // Maßzahl
  const tx = lage.text;
  if (!tx) return;
  ctx.save();
  ctx.translate(tx.x, tx.y);
  if (tx.winkel) ctx.rotate(tx.winkel);
  ctx.textBaseline = tx.ausrichtung === 'unten' ? 'alphabetic' : 'middle';
  ctx.textAlign = 'left';
  const y0 = tx.ausrichtung === 'unten' ? -MASS_TEXT * 0.18 : 0;
  let x = -breiten.ganz / 2;
  for (const l of breiten.laeufe) {
    schrift(ctx, l.kursiv, l.g);
    const dy = l.lage === 'tief' ? MASS_TEXT * 0.28 : l.lage === 'hoch' ? -MASS_TEXT * 0.4 : 0;
    schreibe(ctx, l.text, x, y0 + dy, ctx.font);
    x += l.b;
  }
  if (breiten.rest) {
    schrift(ctx);
    ctx.fillText(breiten.rest, x, y0);
  }
  ctx.restore();
}

registriereZeichner('mass', zeichneMass);
