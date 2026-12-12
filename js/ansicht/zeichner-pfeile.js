// zeichner-pfeile.js – Pfeilspitzen und der Typ Pfeil.
//   zeichneSpitze(ctx, x, y, richtung, groesse, art)  Spitze mit der Spitze in (x|y); richtung = Bildschirmwinkel
//                       atan2(dy, dx) (y nach unten), in den sie zeigt; art 'pfeil' (gefüllt) | 'offen' | 'punkt' |
//                       'strich' | 'keine'; Farbe und Strichbreite aus ctx.strokeStyle / ctx.lineWidth
//   zeichnePfeilEnden(ctx, o, u)  Feld pfeile: { anfang, ende } an strecke, strich, bogen und offenem polygon
//                       (angemeldet als Zeichner 'pfeile'; zeichner.js ruft ihn nach dem Objekt)
//   zeichnePfeil(ctx, o, u)       Typ pfeil (auch für die Vorschau des Werkzeugs)
import { registriereZeichner } from './zeichner.js';
import { strichmuster, tafel } from './stile.js';
import { schreibeZeile, istVerborgen } from './zeichner-text.js';
import {
  pfeilZug, endRichtung, spitzenGroesse, calloutKasten, calloutZeilen, spitzeDraussen, CALLOUT_GROESSE,
} from '../modell/typen-pfeil.js';
import { punktBeiWinkel } from '../kern/schnitt.js';

const HALB = 0.36;          // halbe Breite einer gefüllten Spitze relativ zu ihrer Länge

export function zeichneSpitze(ctx, x, y, richtung, groesse, art = 'pfeil') {
  if (!art || art === 'keine') return;
  const c = Math.cos(richtung), s = Math.sin(richtung);
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (art === 'pfeil') {
    const bx = x - c * groesse, by = y - s * groesse, w = groesse * HALB;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(bx - s * w, by + c * w);
    ctx.lineTo(x - c * groesse * 0.82, y - s * groesse * 0.82);
    ctx.lineTo(bx + s * w, by - c * w);
    ctx.closePath();
    ctx.fill();
  } else if (art === 'offen') {
    const w = 0.5;   // halber Öffnungswinkel (rad)
    ctx.beginPath();
    ctx.moveTo(x - groesse * Math.cos(richtung - w), y - groesse * Math.sin(richtung - w));
    ctx.lineTo(x, y);
    ctx.lineTo(x - groesse * Math.cos(richtung + w), y - groesse * Math.sin(richtung + w));
    ctx.stroke();
  } else if (art === 'punkt') {
    ctx.beginPath();
    ctx.arc(x, y, groesse * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else if (art === 'strich') {
    const h = groesse * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - s * h, y + c * h);
    ctx.lineTo(x + s * h, y - c * h);
    ctx.stroke();
  }
  ctx.restore();
}

/// Spitze so setzen, dass das runde Linienende der Strichstärke s unter ihr verschwindet
function spitzeAm(ctx, p, richtung, g, art, s) {
  const vor = art === 'pfeil' ? s * 0.5 : 0;
  zeichneSpitze(ctx, p[0] + Math.cos(richtung) * vor, p[1] + Math.sin(richtung) * vor, richtung, g, art);
}

/// Richtung eines Freihand- oder Streckenzugs am Anfang (vorwärts = false) bzw. am Ende, aus einem Punkt, der
/// mindestens `min` mm entfernt liegt (Freihand zittert an den Enden)
function zugEnde(p, amEnde, min) {
  const n = p.length - (p.length % 2);
  if (n < 4) return null;
  const i0 = amEnde ? n - 2 : 0;
  const x = p[i0], y = p[i0 + 1];
  let qx = p[amEnde ? n - 4 : 2], qy = p[amEnde ? n - 3 : 3];
  for (let k = 1; k < n / 2; k++) {
    const j = amEnde ? n - 2 - 2 * k : 2 * k;
    qx = p[j]; qy = p[j + 1];
    if (Math.hypot(qx - x, qy - y) >= min) break;
  }
  if (Math.hypot(qx - x, qy - y) < 1e-9) return null;
  return { p: [x, y], richtung: Math.atan2(y - qy, x - qx) };
}

/// Enden eines Objekts mit Richtung nach außen: { anfang: { p, richtung }, ende: { p, richtung } }
function enden(o, g) {
  switch (o.typ) {
    case 'strecke': return {
      anfang: { p: o.von, richtung: Math.atan2(o.von[1] - o.bis[1], o.von[0] - o.bis[0]) },
      ende: { p: o.bis, richtung: Math.atan2(o.bis[1] - o.von[1], o.bis[0] - o.von[0]) },
    };
    case 'strich': case 'polygon': {
      if (o.typ === 'polygon' && o.geschlossen) return {};
      return { anfang: zugEnde(o.punkte || [], false, g), ende: zugEnde(o.punkte || [], true, g) };
    }
    case 'bogen': {
      if (!(o.r > 0)) return {};
      // der Bogen läuft gegen den Uhrzeigersinn (am Bildschirm): Laufrichtung bei θ ist (−sin θ, −cos θ)
      return {
        anfang: { p: punktBeiWinkel(o.mitte, o.r, o.start), richtung: Math.atan2(Math.cos(o.start), Math.sin(o.start)) },
        ende: { p: punktBeiWinkel(o.mitte, o.r, o.ende), richtung: Math.atan2(-Math.cos(o.ende), -Math.sin(o.ende)) },
      };
    }
    default: return {};
  }
}

export function zeichnePfeilEnden(ctx, o, u) {
  const pf = o.pfeile;
  if (!pf || (!pf.anfang && !pf.ende)) return;
  const st = o.stil || {};
  const s = st.staerke || 0.5;
  const g = spitzenGroesse(s);
  const e = enden(o, g);
  ctx.strokeStyle = u.farbe(st.farbe);
  ctx.lineWidth = s;
  for (const name of ['anfang', 'ende']) {
    const art = pf[name];
    if (art && art !== 'keine' && e[name]) spitzeAm(ctx, e[name].p, e[name].richtung, g, art, s);
  }
}

/// kürzt einen Linienzug am Anfang um a und am Ende um b (mm)
function kuerze(p, a, b) {
  const q = p.slice();
  const schneide = (vorne, rest) => {
    while (rest > 0 && q.length >= 4) {
      const [i, j] = vorne ? [0, 2] : [q.length - 2, q.length - 4];
      const l = Math.hypot(q[j] - q[i], q[j + 1] - q[i + 1]);
      if (l > rest || q.length === 4) {
        const f = Math.min(rest / Math.max(l, 1e-9), 0.9);
        q[i] += (q[j] - q[i]) * f;
        q[i + 1] += (q[j + 1] - q[i + 1]) * f;
        return;
      }
      rest -= l;
      if (vorne) q.splice(0, 2); else q.splice(q.length - 2, 2);
    }
  };
  schneide(true, a);
  schneide(false, b);
  return q;
}

function zeichneCalloutKasten(ctx, o, u, farbe) {
  const k = calloutKasten(o);
  const g = o.groesse || CALLOUT_GROESSE;
  const r = g * 0.35;
  ctx.save();
  ctx.setLineDash([]);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0, r);
  else ctx.rect(k.x0, k.y0, k.x1 - k.x0, k.y1 - k.y0);
  ctx.fillStyle = tafel(u.tafel).grund;
  ctx.globalAlpha *= 0.94;
  ctx.fill();
  ctx.globalAlpha /= 0.94;
  ctx.stroke();
  if (!istVerborgen(o.id + ':t')) {
    ctx.fillStyle = farbe;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const z = calloutZeilen(o);
    for (let i = 0; i < z.length; i++) schreibeZeile(ctx, z[i], k.x0 + k.rand, k.y0 + k.rand * 0.8 + i * g * 1.25 + g * 0.12, g);
  }
  ctx.restore();
}

export function zeichnePfeil(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const st = o.stil || {};
  const s = st.staerke || 0.5;
  const farbe = u.farbe(st.farbe);
  const sp = o.spitzen || {};
  const g = spitzenGroesse(s) * (o.art === 'strom' ? 1.25 : 1);
  ctx.strokeStyle = farbe;
  ctx.lineWidth = s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.art === 'callout') {
    zeichneCalloutKasten(ctx, o, u, farbe);
    if (!spitzeDraussen(o)) return;
  }
  const zug = pfeilZug(o);
  const n = zug.length;
  const laenge = Math.hypot(zug[n - 2] - zug[0], zug[n - 1] - zug[1]);
  // der Schaft endet unter der gefüllten Spitze
  const ab = (art) => (art === 'pfeil' ? Math.min(g * 0.7, laenge * 0.45) : 0);
  const p = kuerze(zug, o.art === 'callout' ? 0 : ab(sp.anfang), ab(sp.ende));
  ctx.setLineDash(strichmuster(st.art, s));
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (o.art === 'mass') {
    // Begrenzungsstriche senkrecht zur Maßlinie
    const w = Math.atan2(o.bis[1] - o.von[1], o.bis[0] - o.von[0]);
    const h = g * 0.9, nx = -Math.sin(w) * h, ny = Math.cos(w) * h;
    ctx.beginPath();
    for (const q of [o.von, o.bis]) { ctx.moveTo(q[0] - nx, q[1] - ny); ctx.lineTo(q[0] + nx, q[1] + ny); }
    ctx.stroke();
  }
  const kurz = laenge < g * 0.6;
  if (sp.ende && !kurz) spitzeAm(ctx, o.bis, endRichtung(o, 'ende'), g, sp.ende, s);
  if (sp.anfang && !kurz && o.art !== 'callout') spitzeAm(ctx, o.von, endRichtung(o, 'anfang'), g, sp.anfang, s);
}

registriereZeichner('pfeil', zeichnePfeil);
registriereZeichner('pfeile', zeichnePfeilEnden);
