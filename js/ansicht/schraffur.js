// schraffur.js – Schraffur geschlossener Formen (Polygon, Rechteck, Kreis, Ellipse) wie im CAD: Muster, Winkel, Abstand.
//   stil.schraffur = 'linien' (45°) | 'gegen' (135°) | 'waagrecht' | 'senkrecht' | 'kreuz' (45° und 135°) | 'karo'
//                    | 'doppel' (Doppellinien) | 'strich' (Strichlinien) | 'ziegel' (Mauerwerk) | 'punkte'
//   stil.schraffurWinkel  zusätzliche Drehung des Musters in Grad (gegen den Uhrzeigersinn), Vorgabe 0
//   stil.schraffurAbstand Abstand der Linien in mm, Vorgabe 1,8
//   Farbe stil.schraffurFarbe, sonst stil.fuellung, sonst die Strichfarbe. musterSvg(art) liefert das Bild für Knöpfe.
// Wird von fuelle() in zeichner-geo.js mit dem Pfad der Form als aktuellem Pfad aufgerufen und stellt diesen Pfad
// danach wieder her (die Form wird anschließend umrandet). Nur Pfad- und Transformationsbefehle (auch für den Export).
import { grenzen } from '../modell/objekte.js';
import { rechteckEcken } from '../modell/typen-geo.js';

export const SCHRAFFUREN = ['keine', 'linien', 'gegen', 'waagrecht', 'senkrecht', 'kreuz', 'karo', 'doppel', 'strich', 'ziegel', 'punkte'];
export const SCHRAFFUR_ABSTAND = 1.8;   // mm zwischen den Linien (senkrecht gemessen)
const PUNKT_ABSTAND = 2.5;             // mm zwischen den Punkten
const MAX_LINIEN = 3000;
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

/// Grundrichtungen der Linienscharen je Muster (Grad, gegen den Uhrzeigersinn wie am Bildschirm gesehen)
const RICHTUNGEN = {
  linien: [45], gegen: [135], waagrecht: [0], senkrecht: [90], kreuz: [45, 135], karo: [0, 90], doppel: [45], strich: [45], ziegel: [0],
};

/// Abstand der Linien in mm (am Bildschirm mindestens 3,5 Pixel)
export function schraffurAbstand(stil, u) {
  const a = stil && stil.schraffurAbstand > 0 ? stil.schraffurAbstand : SCHRAFFUR_ABSTAND;
  return Math.max(a, u && u.massstab > 0 ? 3.5 / u.massstab : 0);
}

/// zeichnet eine Schar paralleler Linien in Richtung w (Grad) über die Grenzen g; art bestimmt die Feinheiten
function schar(ctx, g, w, a, art) {
  const r = w * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  // Grenzen im gedrehten System (x entlang der Linien)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of [[g[0], g[1]], [g[2], g[1]], [g[2], g[3]], [g[0], g[3]]]) {
    const lx = x * c - y * s, ly = x * s + y * c;
    if (lx < x0) x0 = lx; if (lx > x1) x1 = lx; if (ly < y0) y0 = ly; if (ly > y1) y1 = ly;
  }
  let schritt = art === 'doppel' ? a * 2.4 : (art === 'ziegel' ? a * 1.7 : a);
  if ((y1 - y0) / schritt > MAX_LINIEN) schritt = (y1 - y0) / MAX_LINIEN;
  ctx.save();
  ctx.rotate(-r);
  ctx.beginPath();
  const k0 = Math.floor(y0 / schritt), k1 = Math.ceil(y1 / schritt);
  for (let k = k0; k <= k1; k++) {
    const y = k * schritt;
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    if (art === 'doppel') { ctx.moveTo(x0, y + a * 0.5); ctx.lineTo(x1, y + a * 0.5); }
    if (art === 'ziegel') {
      // Stoßfugen, von Schicht zu Schicht um einen halben Stein versetzt
      const lang = schritt * 2.4, versatz = (((k % 2) + 2) % 2) * lang / 2;
      const j0 = Math.floor((x0 - versatz) / lang), j1 = Math.ceil((x1 - versatz) / lang);
      if (j1 - j0 <= MAX_LINIEN) for (let j = j0; j <= j1; j++) { const x = j * lang + versatz; ctx.moveTo(x, y); ctx.lineTo(x, y + schritt); }
    }
  }
  if (art === 'strich') ctx.setLineDash([a * 1.7, a * 0.9]);
  ctx.stroke();
  ctx.restore();
}

/// schraffiert die Fläche des aktuellen Pfads (der Pfad gehört zur Form o) und stellt den Pfad wieder her
export function schraffiere(ctx, o, u) {
  const st = o.stil || {};
  const art = st.schraffur;
  if (!art || art === 'keine' || !SCHRAFFUREN.includes(art)) return;
  const g = grenzen(o);
  const lw = Math.max(STAERKE, u && u.massstab > 0 ? 1 / u.massstab : 0);
  ctx.save();
  ctx.clip();
  const farbe = u.farbe(st.schraffurFarbe || st.fuellung || st.farbe || 'tinte');
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = lw;
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  if (art === 'punkte') {
    const a = Math.max(st.schraffurAbstand > 0 ? st.schraffurAbstand : PUNKT_ABSTAND, u && u.massstab > 0 ? 5 / u.massstab : 0);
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
    const a = schraffurAbstand(st, u);
    const dreh = Number.isFinite(st.schraffurWinkel) ? st.schraffurWinkel : 0;
    for (const w of RICHTUNGEN[art] || [45]) schar(ctx, g, w + dreh, a, art);
  }
  ctx.restore();
  formPfad(ctx, o);
}

/// Bild eines Musters für Knöpfe (ganzes <svg>)
export function musterSvg(art) {
  const L = (d) => `<path d="${d}"/>`;
  const AUF = 'M4 12l8-8M4 20L20 4M12 20l8-8', AB = 'M4 12l8 8M4 4l16 16M12 4l8 8';
  let innen = '';
  switch (art) {
    case 'linien': innen = L(AUF); break;
    case 'gegen': innen = L(AB); break;
    case 'kreuz': innen = L(AUF) + L(AB); break;
    case 'waagrecht': innen = L('M4 8h16M4 12h16M4 16h16'); break;
    case 'senkrecht': innen = L('M8 4v16M12 4v16M16 4v16'); break;
    case 'karo': innen = L('M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16'); break;
    case 'doppel': innen = L('M4 11l7-7M4 14L14 4M10 20L20 10M13 20l7-7'); break;
    case 'strich': innen = `<path d="${AUF}" stroke-dasharray="3 2"/>`; break;
    case 'ziegel': innen = L('M4 9.3h16M4 14.7h16M12 4v5.3M8 9.3v5.4M16 9.3v5.4M12 14.7V20'); break;
    case 'punkte': innen = [[8, 8], [14, 8], [11, 12], [8, 16], [14, 16], [17, 12]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.2" fill="currentColor" stroke="none"/>`).join(''); break;
    default: break;
  }
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" ' +
    `stroke-width="1.4" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="1.5"/>${innen}</svg>`;
}
