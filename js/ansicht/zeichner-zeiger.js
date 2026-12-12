// zeichner-zeiger.js – Darstellung der Zeiger (Pfeil mit Spitze je Größenart, Name im Formelsatz mit Unterstrich für
// komplexe Größen und Dach für Scheitelwerte, wahlweise Wert in Betrags-, Komponenten-, Polar- oder
// Exponentialform), der Zeiger-Legende und des Zeigertexts (Formelsatz). Kontext in Weltkoordinaten (mm).
//   zeichneZeiger(ctx, o, u), zeichneLegende(ctx, o, u), zeichneZeigertext(ctx, o, u)
import { registriereZeichner } from './zeichner.js';
import { strichmuster, tafel } from './stile.js';
import { schreibeZeile, istVerborgen } from './zeichner-text.js';
import { INDEX_FAKTOR, zerlegeFormel } from '../kern/beschriftung.js';
import { spitzeVon } from '../kern/zeiger.js';
import { massstaebe, zeigerBeschriftung, spitzenLaenge, NAME_GROESSE, WERT_GROESSE, legendeMasse, zeigertextMasse, sichtbar } from '../modell/typen-zeiger.js';
import { sprache } from '../i18n.js';

/// Pfeilspitze an der Stelle s mit Richtung (dx, dy) (Einheitsvektor); liefert den Punkt, bis zu dem der Schaft geht
function spitze(ctx, s, dx, dy, art, L, staerke) {
  const nx = -dy, ny = dx;
  if (art === 'offen') {
    const b = L * 0.42;
    ctx.beginPath();
    ctx.moveTo(s[0] - dx * L + nx * b, s[1] - dy * L + ny * b);
    ctx.lineTo(s[0], s[1]);
    ctx.lineTo(s[0] - dx * L - nx * b, s[1] - dy * L - ny * b);
    ctx.setLineDash([]);
    ctx.lineJoin = 'miter';
    ctx.stroke();
    return [s[0] - dx * staerke * 0.6, s[1] - dy * staerke * 0.6];
  }
  const lang = art === 'schmal' ? L * 1.25 : L;
  const b = art === 'schmal' ? L * 0.2 : L * 0.36;
  ctx.beginPath();
  ctx.moveTo(s[0], s[1]);
  ctx.lineTo(s[0] - dx * lang + nx * b, s[1] - dy * lang + ny * b);
  ctx.lineTo(s[0] - dx * lang - nx * b, s[1] - dy * lang - ny * b);
  ctx.closePath();
  ctx.fill();
  return [s[0] - dx * lang * 0.8, s[1] - dy * lang * 0.8];
}

export function zeichneZeiger(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const ms = massstaebe();
  const st = o.stil || {};
  const staerke = st.staerke || 0.6;
  const farbe = u.farbe(st.farbe);
  const s = spitzeVon(o, ms);
  const a = o.ursprung;
  const l = Math.hypot(s[0] - a[0], s[1] - a[1]);
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = staerke;
  ctx.lineCap = 'round';
  if (l > 1e-6) {
    const dx = (s[0] - a[0]) / l, dy = (s[1] - a[1]) / l;
    const L = Math.min(spitzenLaenge(o), l * 0.6);
    const ende = spitze(ctx, s, dx, dy, o.spitze || 'voll', L, staerke);
    ctx.setLineDash(strichmuster(st.art || 'voll', staerke));
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(ende[0], ende[1]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.beginPath();
    ctx.arc(a[0], a[1], staerke, 0, Math.PI * 2);
    ctx.fill();
  }
  zeichneZeigerName(ctx, o, u, ms, farbe);
}

/// Name (Formelsatz, Unterstrich, Dach) und Wert neben dem Pfeil
function zeichneZeigerName(ctx, o, u, ms, farbe) {
  if (!o.name && !(o.anzeige && o.anzeige !== 'keine')) return;
  const k = zeigerBeschriftung(o, ms, { komma: sprache() !== 'en' });
  const rand = tafel(u.tafel).grund;
  const G = NAME_GROESSE;
  let px = k.x - k.b / 2;
  const y = k.y;
  ctx.fillStyle = farbe;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let haupt = null;      // [x0, x1] des ersten Zeichens (Formelzeichen)
  for (const lauf of k.laeufe) {
    const klein = lauf.lage !== 'normal';
    const g = klein ? G * INDEX_FAKTOR : G;
    const py = lauf.lage === 'tief' ? y + G * 0.3 : lauf.lage === 'hoch' ? y - G * 0.36 : y;
    if (!haupt && lauf.text.trim()) {
      const erstes = Array.from(lauf.text)[0];
      const b0 = schreibeZeile(ctx, erstes, px, py, g, false, lauf.kursiv, rand);
      haupt = [px, px + b0];
      const rest = lauf.text.slice(erstes.length);
      px += b0;
      if (rest) px += schreibeZeile(ctx, rest, px, py, g, false, lauf.kursiv, rand);
      continue;
    }
    px += schreibeZeile(ctx, lauf.text, px, py, g, false, lauf.kursiv, rand);
  }
  if (haupt) {
    ctx.strokeStyle = farbe;
    ctx.lineWidth = G * 0.075;
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    const neig = G * 0.08;      // Kursivneigung: Striche oben leicht nach rechts
    if (o.komplex) {
      ctx.beginPath();
      ctx.moveTo(haupt[0] - G * 0.02, y + G * 0.52);
      ctx.lineTo(haupt[1] - G * 0.04, y + G * 0.52);
      ctx.stroke();
    }
    if (o.wert === 'scheitel') {
      const m = (haupt[0] + haupt[1]) / 2 + neig;
      const oben = o.komplex ? y - G * 0.66 : y - G * 0.48;
      ctx.beginPath();
      ctx.moveTo(m - G * 0.2, oben + G * 0.14);
      ctx.lineTo(m, oben - G * 0.04);
      ctx.lineTo(m + G * 0.2, oben + G * 0.14);
      ctx.stroke();
    }
  }
  if (k.teile.length) {
    ctx.fillStyle = farbe;
    px += schreibeZeile(ctx, ' = ', px, y, WERT_GROESSE, false, false, rand);
    for (const t of k.teile) {
      const g = t.hoch ? WERT_GROESSE * 0.7 : WERT_GROESSE;
      px += schreibeZeile(ctx, sichtbar(t.t), px, t.hoch ? y - WERT_GROESSE * 0.38 : y, g, false, false, rand);
    }
  }
}

export function zeichneLegende(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const m = legendeMasse(o);
  const farbe = u.farbe((o.stil && o.stil.farbe) || 'grau');
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 0.25;
  ctx.setLineDash([]);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(o.x, o.y, m.b, m.h, 1.2); else ctx.rect(o.x, o.y, m.b, m.h);
  ctx.stroke();
  ctx.fillStyle = u.farbe('tinte');
  m.zeilen.forEach((z, i) => formelZeile(ctx, z, o.x + m.g / 2, o.y + m.g * 0.4 + i * m.g * 1.3 + m.g / 2, m.g));
}

/// eine Zeile im Formelsatz, linke Kante x, Mitte der Zeile y
function formelZeile(ctx, text, x, y, g, rand = null) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let px = x;
  for (const l of zerlegeFormel(text, { komma: sprache() !== 'en' })) {
    const klein = l.lage !== 'normal';
    const gg = klein ? g * INDEX_FAKTOR : g;
    const py = l.lage === 'tief' ? y + g * 0.3 : l.lage === 'hoch' ? y - g * 0.36 : y;
    px += schreibeZeile(ctx, l.text, px, py, gg, false, l.kursiv, rand);
  }
}

export function zeichneZeigertext(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const m = zeigertextMasse(o, { komma: sprache() !== 'en' });
  if (o.rahmen) {
    ctx.strokeStyle = u.farbe('grau');
    ctx.lineWidth = 0.25;
    ctx.setLineDash([]);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(o.x, o.y, m.b, m.h, 1.2); else ctx.rect(o.x, o.y, m.b, m.h);
    ctx.stroke();
  }
  ctx.fillStyle = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  m.zeilen.forEach((z, i) => formelZeile(ctx, z, o.x + m.rand, o.y + m.rand + i * m.g * 1.3 + m.g / 2, m.g, o.rahmen ? null : tafel(u.tafel).grund));
}

registriereZeichner('zeiger', zeichneZeiger);
registriereZeichner('zeigerlegende', zeichneLegende);
registriereZeichner('zeigertext', zeichneZeigertext);
