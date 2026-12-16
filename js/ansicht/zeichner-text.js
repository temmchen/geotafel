// zeichner-text.js – Darstellung von Text, Beschriftungen und Stempeln; misst Textbreiten für den Rechenkern.
//   zeichneText(ctx, o, u)          Typ text (mehrzeilig, fett, kursiv, gedreht)
//   zeichneBeschriftung(ctx, o, u)  Feld beschriftung eines beliebigen Objekts im einfachen Formelsatz
//                                   (angemeldet als Zeichner 'beschriftung'; zeichner.js ruft ihn nach dem Objekt)
//   zeichneFormel(ctx, text, x, y, groesse, opt)  Formelsatz um die Mitte (x|y), auch für Pfeile
//   zeichneStempel(ctx, o, u)       Typ stempel (eigene Zeichnungen, keine Emoji-Schrift)
//   verberge(schluessel) / zeige(schluessel)  blendet ein Objekt ('id') oder seine Beschriftung ('id:b') aus,
//                                   solange es im Eingabefeld bearbeitet oder gezogen wird
import { registriereZeichner } from './zeichner.js';
import { tafel } from './stile.js';
import { misst, schreibe, beiMatheSchrift } from './griechisch.js';
import { sprache } from '../i18n.js';
import {
  setzeMesser, zerlegeFormel, formelBreite, beschriftungsOrt, BESCHRIFTUNG_GROESSE, INDEX_FAKTOR,
} from '../kern/beschriftung.js';
import { zeilen, textMasse, textVersatz, ZEILENHOEHE, TEXT_GROESSE } from '../modell/typen-text.js';
import { stempelVersatz, STEMPEL_GROESSE } from '../modell/typen-stempel.js';

export const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export function schrift(groesse, fett = false, kursiv = false) {
  return `${kursiv ? 'italic ' : ''}${fett ? '600 ' : ''}${groesse}px ${SCHRIFT}`;
}

// genaue Breiten im Browser (bei Schrifthöhe 100 px gemessen, je 1 mm Schrift umgerechnet)
if (typeof document !== 'undefined') {
  const c = document.createElement('canvas').getContext('2d');
  if (c) {
    const messer = (text, fett, kursiv) => misst(c, text, schrift(100, fett, kursiv)) / 100;
    setzeMesser(messer);
    // griechische Buchstaben (LaTeX-Schrift) erst nach dem Laden genau messbar: Zwischenspeicher leeren
    beiMatheSchrift(() => setzeMesser(messer));
  }
}

const verborgen = new Set();
export function verberge(schluessel) { verborgen.add(schluessel); }
export function zeige(schluessel) { verborgen.delete(schluessel); }
export function istVerborgen(schluessel) { return verborgen.has(schluessel); }

// ---------- Text ----------

const BEZUG = 100;    // Schrifthöhe, in der gezeichnet wird (kleine Schriften haben im Canvas abweichende Breiten)

/// schreibt eine Zeile mit linker Kante x und Grundlinienlage nach ctx.textBaseline; Schrifthöhe groesse (mm).
/// Gezeichnet wird in BEZUG px, verkleinert auf groesse – damit stimmen Breiten mit der Messung überein.
/// rand: Farbe eines Lichthofs; liefert die Breite in mm
export function schreibeZeile(ctx, text, x, y, groesse, fett = false, kursiv = false, rand = null) {
  const f = groesse / BEZUG;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f, f);
  const font = schrift(BEZUG, fett, kursiv);
  if (rand) {
    ctx.strokeStyle = rand;
    ctx.lineWidth = BEZUG * 0.28;
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
  }
  // griechische Buchstaben in der LaTeX-Schrift (js/ansicht/griechisch.js)
  const b = schreibe(ctx, text, 0, 0, font, rand) * f;
  ctx.restore();
  return b;
}

export function zeichneText(ctx, o, u) {
  if (verborgen.has(o.id)) return;
  const g = o.groesse || TEXT_GROESSE;
  const m = textMasse(o);
  const [vx, vy] = textVersatz(o, m);
  ctx.translate(o.x, o.y);
  if (o.drehung) ctx.rotate(-o.drehung);
  ctx.fillStyle = u.farbe(o.stil && o.stil.farbe);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const z = zeilen(o);
  for (let i = 0; i < z.length; i++) schreibeZeile(ctx, z[i], vx, vy + i * g * ZEILENHOEHE + g * 0.12, g, o.fett, o.kursiv);
}

// ---------- Formelsatz und Beschriftung ----------

/// zeichnet text im einfachen Formelsatz mit der Mitte in (x|y); opt: { fett, rand (Farbe eines Lichthofs) }
export function zeichneFormel(ctx, text, x, y, groesse, opt = {}) {
  const laeufe = zerlegeFormel(text, { komma: sprache() !== 'en' });
  const b = formelBreite(laeufe, groesse, !!opt.fett);
  let px = x - b / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const l of laeufe) {
    const klein = l.lage !== 'normal';
    const g = klein ? groesse * INDEX_FAKTOR : groesse;
    const py = l.lage === 'tief' ? y + groesse * 0.3 : l.lage === 'hoch' ? y - groesse * 0.36 : y;
    px += schreibeZeile(ctx, l.text, px, py, g, !!opt.fett, l.kursiv, opt.rand || null);
  }
}

export function zeichneBeschriftung(ctx, o, u) {
  const b = o.beschriftung;
  if (!b || !b.text || verborgen.has(o.id + ':b') || verborgen.has(o.id)) return;
  const ort = beschriftungsOrt(o);
  if (!ort) return;
  ctx.globalAlpha = 1 * (o.stil && typeof o.stil.deckkraft === 'number' ? o.stil.deckkraft : 1);
  ctx.fillStyle = u.farbe(b.farbe || (o.stil && o.stil.farbe));
  zeichneFormel(ctx, b.text, ort[0], ort[1], b.groesse || BESCHRIFTUNG_GROESSE, { rand: tafel(u.tafel).grund });
}

registriereZeichner('text', zeichneText);
registriereZeichner('beschriftung', zeichneBeschriftung);

// ---------- Stempel ----------

/// zeichnet die Form eines Stempels im Einheitsmaß (Mitte 0|0, Kantenlänge 1; rechter Winkel: Scheitel in 0|0)
function stempelForm(ctx, art, nummer, farbe) {
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const punkt = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  switch (art) {
    case 'haken':
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.moveTo(-0.36, 0.02);
      ctx.lineTo(-0.1, 0.3);
      ctx.lineTo(0.4, -0.34);
      ctx.stroke();
      break;
    case 'kreuz':
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.moveTo(-0.32, -0.32); ctx.lineTo(0.32, 0.32);
      ctx.moveTo(0.32, -0.32); ctx.lineTo(-0.32, 0.32);
      ctx.stroke();
      break;
    case 'frage':
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      ctx.arc(0, -0.17, 0.2, Math.PI * 1.05, Math.PI * 2.32);
      ctx.quadraticCurveTo(0, 0.02, 0, 0.13);
      ctx.stroke();
      punkt(0, 0.34, 0.075);
      break;
    case 'ausruf':
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.moveTo(0, -0.38);
      ctx.lineTo(0, 0.12);
      ctx.stroke();
      punkt(0, 0.34, 0.08);
      break;
    case 'nummer': {
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, 0.44, 0, Math.PI * 2);
      ctx.stroke();
      const t = String(nummer || 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      schreibeZeile(ctx, t, 0, 0.03, t.length > 1 ? 0.46 : 0.56, true);
      break;
    }
    case 'rechterwinkel':
      // Schenkel (dünn), Viertelquadrat und Punkt; Scheitel in (0|0), Schenkel nach rechts und nach oben
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(1, 0); ctx.lineTo(0, 0); ctx.lineTo(0, -1);
      ctx.stroke();
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.moveTo(0.42, 0); ctx.lineTo(0.42, -0.42); ctx.lineTo(0, -0.42);
      ctx.stroke();
      punkt(0.2, -0.2, 0.05);
      break;
    default:
      break;
  }
}

export function zeichneStempel(ctx, o, u) {
  const g = o.groesse || STEMPEL_GROESSE;
  ctx.translate(o.x, o.y);
  if (o.drehung) ctx.rotate(-o.drehung);
  ctx.scale(g, g);
  const [vx, vy] = stempelVersatz(o);
  ctx.translate(vx + 0.5, vy + 0.5);
  if (o.art === 'rechterwinkel') ctx.translate(-0.5, 0.5);
  stempelForm(ctx, o.art, o.nummer, u.farbe(o.stil && o.stil.farbe));
}

registriereZeichner('stempel', zeichneStempel);
