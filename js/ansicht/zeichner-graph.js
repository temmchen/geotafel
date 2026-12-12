// zeichner-graph.js – Darstellung des Typs Graph (Funktionsgraph, F10) in Weltkoordinaten (mm); nur Pfad-, Text- und
// Transformationsbefehle des Canvas – dieselbe Funktion zeichnet Bildschirm, Miniatur und PDF.
// Reihenfolge: Gitter, Flächen (schraffiert), Kurven, Tangenten und Normalen, Achsen mit Pfeil und Zahlen, Punkte der
// Markierungen mit Beschriftung (ohne Überlappung), Titel und Legende unter der Zeichenfläche.
//   zeichneGraph(ctx, o, u)
import { registriereZeichner } from './zeichner.js';
import { tafel } from './stile.js';
import { schreibeZeile } from './zeichner-text.js';
import { textBreite } from '../kern/beschriftung.js';
import { zahl } from '../kern/zahlformat.js';
import {
  legeBeschriftungen, abbildung, kompiliere, kurvenLinien, achsenSchritt, striche, markeText, markeKurz, legendenText, wertText,
  RAND, LEGENDE_ZEILE, parameterNamen,
} from '../kern/graph.js';

const SCHRIFT_ZAHL = 3.2;      // mm: Zahlen an den Achsen
const SCHRIFT_MARKE = 3.3;     // mm: Beschriftung der Punkte
const SCHRIFT_LEGENDE = 3.6;   // mm
const KURVE = 0.55;            // mm: Kurvenstärke
const PFEIL = 3.6;             // mm: Verlängerung der Achse über die Fläche
const SPITZE = 2.2;            // mm
const STRICH = 1.1;            // mm: Teilstrich
const PUNKT = 1.05;            // mm: Radius der Markierungspunkte
const SCHRAFFUR_ABSTAND = 2.2; // mm

/// Text mit Ausrichtung 'links' | 'mitte' | 'rechts' (Mittellinie in y), Lichthof rand; liefert die Breite
function text(ctx, s, x, y, g, ausr = 'links', rand = null, kursiv = false) {
  const b = textBreite(s, g, false, kursiv);
  const x0 = ausr === 'mitte' ? x - b / 2 : ausr === 'rechts' ? x - b : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  schreibeZeile(ctx, s, x0, y, g, false, kursiv, rand);
  return b;
}

function pfeilSpitze(ctx, x, y, richtung) {
  ctx.beginPath();
  if (richtung === 'rechts') { ctx.moveTo(x + SPITZE, y); ctx.lineTo(x - 0.4, y - SPITZE * 0.42); ctx.lineTo(x - 0.4, y + SPITZE * 0.42); }
  else { ctx.moveTo(x, y - SPITZE); ctx.lineTo(x - SPITZE * 0.42, y + 0.4); ctx.lineTo(x + SPITZE * 0.42, y + 0.4); }
  ctx.closePath();
  ctx.fill();
}

function polylinie(ctx, l) {
  ctx.beginPath();
  ctx.moveTo(l[0], l[1]);
  for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
  ctx.stroke();
}

function farbeVon(o, k, name, u) {
  const z = k.fns.find((q) => q.name === name);
  return u.farbe(z ? z.farbe : 'tinte');
}

// MARK: Gitter und Achsen

function zeichneGitter(ctx, o, a, u) {
  const r = o.bereich;
  const sx = achsenSchritt(a.ex), sy = achsenSchritt(a.ey);
  ctx.save();
  ctx.strokeStyle = tafel(u.tafel).raster;
  ctx.lineWidth = 0.14;
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const x of striche(r.xMin, r.xMax, sx)) { const [mx] = a.zuMm(x, 0); ctx.moveTo(mx, a.y0); ctx.lineTo(mx, a.y1); }
  for (const y of striche(r.yMin, r.yMax, sy)) { const [, my] = a.zuMm(0, y); ctx.moveTo(a.x0, my); ctx.lineTo(a.x1, my); }
  ctx.stroke();
  ctx.restore();
}

/// Zeichnet die Achsen; liefert ihre Kästen (Zahlen, Namen) und Linien für die Kollisionsprüfung
function zeichneAchsen(ctx, o, a, u, rand) {
  const kasten = [], linien = [];
  const zahlKasten = (s, x, y, schrift, aus, hoch = 0) => {
    const w = textBreite(s, schrift), h = schrift;
    const x0 = aus === 'mitte' ? x - w / 2 : (aus === 'rechts' ? x - w : x);
    kasten.push([x0, y - h / 2 - hoch, x0 + w, y + h / 2]);
  };
  const r = o.bereich;
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  const nullX = r.xMin <= 0 && r.xMax >= 0, nullY = r.yMin <= 0 && r.yMax >= 0;
  const ay = nullY ? a.zuMm(0, 0)[1] : (r.yMin > 0 ? a.y1 : a.y0);          // Lage der x-Achse
  const ax = nullX ? a.zuMm(0, 0)[0] : (r.xMin > 0 ? a.x0 : a.x1);          // Lage der y-Achse
  const sx = achsenSchritt(a.ex), sy = achsenSchritt(a.ey);
  ctx.save();
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  ctx.lineWidth = 0.35;
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  // Achsen mit Pfeil
  ctx.beginPath();
  ctx.moveTo(a.x0 - 1.5, ay); ctx.lineTo(a.x1 + PFEIL, ay);
  ctx.moveTo(ax, a.y1 + 1.5); ctx.lineTo(ax, a.y0 - PFEIL);
  ctx.stroke();
  pfeilSpitze(ctx, a.x1 + PFEIL, ay, 'rechts');
  pfeilSpitze(ctx, ax, a.y0 - PFEIL, 'oben');
  // Teilstriche und Zahlen
  ctx.beginPath();
  const xs = striche(r.xMin, r.xMax, sx), ys = striche(r.yMin, r.yMax, sy);
  for (const x of xs) { const [mx] = a.zuMm(x, 0); ctx.moveTo(mx, ay - STRICH / 2); ctx.lineTo(mx, ay + STRICH / 2); }
  for (const y of ys) { const [, my] = a.zuMm(0, y); ctx.moveTo(ax - STRICH / 2, my); ctx.lineTo(ax + STRICH / 2, my); }
  ctx.stroke();
  const stX = Math.max(0, -Math.floor(Math.log10(sx) + 1e-9)), stY = Math.max(0, -Math.floor(Math.log10(sy) + 1e-9));
  const zahlText = (v, st) => zahl(v, Math.min(st, 6), { kuerzen: true });
  const untenX = ay + 3.2;                                 // Zahlen der x-Achse unter der Achse
  for (const x of xs) {
    if (x === 0 && nullX && nullY) continue;
    const [mx] = a.zuMm(x, 0);
    text(ctx, zahlText(x, stX), mx, untenX, SCHRIFT_ZAHL, 'mitte', rand);
    zahlKasten(zahlText(x, stX), mx, untenX, SCHRIFT_ZAHL, 'mitte');
  }
  for (const y of ys) {
    if (y === 0 && nullX && nullY) continue;
    const [, my] = a.zuMm(0, y);
    text(ctx, zahlText(y, stY), ax - 1.8, my, SCHRIFT_ZAHL, 'rechts', rand);
    zahlKasten(zahlText(y, stY), ax - 1.8, my, SCHRIFT_ZAHL, 'rechts');
  }
  if (nullX && nullY) { text(ctx, '0', ax - 1.4, ay + 3.2, SCHRIFT_ZAHL, 'rechts', rand); zahlKasten('0', ax - 1.4, ay + 3.2, SCHRIFT_ZAHL, 'rechts'); }
  linien.push([a.x0 - 1.5, ay, a.x1 + PFEIL, ay], [ax, a.y1 + 1.5, ax, a.y0 - PFEIL]);
  // Teilstriche gehören zu den Achsen
  for (const x of xs) { const [mx] = a.zuMm(x, 0); linien.push([mx, ay - STRICH / 2, mx, ay + STRICH / 2]); }
  for (const y of ys) { const [, my] = a.zuMm(0, y); linien.push([ax - STRICH / 2, my, ax + STRICH / 2, my]); }
  // Achsennamen am Pfeil
  text(ctx, 'x', a.x1 + PFEIL + 1, ay - 2.6, SCHRIFT_MARKE + 0.4, 'links', rand, true);
  text(ctx, 'y', ax + 2.4, a.y0 - PFEIL - 0.6, SCHRIFT_MARKE + 0.4, 'links', rand, true);
  ctx.restore();
  return { kasten, linien };
}

// MARK: Flächen, Tangenten

/// Teilstücke einer Flächenmarkierung als Polygone (mm) in der Farbe der Funktion f
function zeichneFlaeche(ctx, o, a, k, m, u) {
  const zf = k.fns.find((z) => z.name === m.f && z.f);
  if (!zf) return;
  const zg = m.f2 ? k.fns.find((z) => z.name === m.f2 && z.f) : null;
  if (m.f2 && !zg) return;
  const farbe = u.farbe(zf.farbe);
  const n = Math.max(16, Math.min(400, Math.round((m.bis - m.von) * a.ex * 1.5)));
  const oben = [], unten = [];
  const ok = (y) => Number.isFinite(y);
  for (let i = 0; i <= n; i++) {
    const x = m.von + (m.bis - m.von) * i / n;
    const y1 = zf.f(x), y2 = zg ? zg.f(x) : 0;
    if (!ok(y1) || !ok(y2)) continue;
    oben.push(a.zuMm(x, y1));
    unten.push(a.zuMm(x, y2));
  }
  if (oben.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(oben[0][0], oben[0][1]);
  for (const p of oben) ctx.lineTo(p[0], p[1]);
  for (let i = unten.length - 1; i >= 0; i--) ctx.lineTo(unten[i][0], unten[i][1]);
  ctx.closePath();
  ctx.save();
  ctx.globalAlpha *= 0.16;
  ctx.fillStyle = farbe;
  ctx.fill();
  ctx.restore();
  // Schraffur (45°) innerhalb des Polygons
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 0.22;
  ctx.setLineDash([]);
  const xs = oben.concat(unten).map((p) => p[0]), ys = oben.concat(unten).map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const hh = y1 - y0;
  ctx.beginPath();
  for (let x = x0 - hh; x <= x1; x += SCHRAFFUR_ABSTAND) { ctx.moveTo(x, y1); ctx.lineTo(x + hh, y0); }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/// Gerade durch (x|y) mit Steigung m (Werte) über den ganzen Bereich; lotrecht bei senkrecht
function zeichneGerade(ctx, o, a, m, farbe) {
  const r = o.bereich;
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
  ctx.clip();
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 0.42;
  ctx.setLineDash(m.art === 'normale' ? [1.6, 1.2] : [4, 1.6]);
  ctx.beginPath();
  if (m.senkrecht) { const [mx] = a.zuMm(m.x, 0); ctx.moveTo(mx, a.y0); ctx.lineTo(mx, a.y1); }
  else {
    const p = a.zuMm(r.xMin, m.y + m.m * (r.xMin - m.x)), q = a.zuMm(r.xMax, m.y + m.m * (r.xMax - m.x));
    ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
  ctx.restore();
}

// MARK: Beschriftung ohne Überlappung

// MARK: Legende

function zeichneLegende(ctx, o, k, u, rand) {
  const zeilen = k.fns.filter((z) => String(z.term).trim() !== '');
  if (!zeilen.length) return;
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  let y = o.y + o.h + RAND.unten + LEGENDE_ZEILE / 2 - 1;
  ctx.save();
  ctx.lineWidth = 0.7;
  for (const z of zeilen) {
    ctx.strokeStyle = u.farbe(z.farbe);
    ctx.setLineDash(z.strich ? [1.6, 1.1] : []);
    ctx.beginPath(); ctx.moveTo(o.x, y); ctx.lineTo(o.x + 6, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = z.fehler ? u.farbe('rot') : tinte;
    text(ctx, legendenText(z), o.x + 8, y, SCHRIFT_LEGENDE, 'links', rand);
    y += LEGENDE_ZEILE;
  }
  const namen = parameterNamen(o);
  if (namen.length) {
    ctx.fillStyle = u.farbe('grau');
    text(ctx, namen.map((n) => `${n} = ${wertText((o.parameter[n] || { wert: 1 }).wert, 3)}`).join('   '), o.x + 8, y, SCHRIFT_LEGENDE, 'links', rand);
  }
  ctx.restore();
}

// MARK: Graph

export function zeichneGraph(ctx, o, u) {
  if (!o.bereich || !(o.b > 0) || !(o.h > 0)) return;
  const a = abbildung(o);
  const k = kompiliere(o);
  const rand = tafel(u.tafel).grund;
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);

  // Rahmen der Zeichenfläche (zart)
  ctx.save();
  ctx.strokeStyle = tinte;
  ctx.globalAlpha *= 0.35;
  ctx.lineWidth = 0.22;
  ctx.strokeRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
  ctx.restore();

  if (o.gitter !== false) zeichneGitter(ctx, o, a, u);

  const marken = o.markierungen || [];
  for (const m of marken) if (m.art === 'flaeche') zeichneFlaeche(ctx, o, a, k, m, u);

  // Kurven, auf die Zeichenfläche beschnitten
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x0, a.y0 - 0.3, a.x1 - a.x0, a.y1 - a.y0 + 0.6);
  ctx.clip();
  for (const z of k.fns) {
    if (!z.f || !z.sichtbar) continue;
    ctx.strokeStyle = u.farbe(z.farbe);
    ctx.lineWidth = KURVE;
    ctx.setLineDash(z.strich ? [2.2, 1.4] : []);
    for (const l of kurvenLinien(o, z.f)) polylinie(ctx, l);
  }
  ctx.restore();

  for (const m of marken) if (m.art === 'tangente' || m.art === 'normale') zeichneGerade(ctx, o, a, m, farbeVon(o, k, m.f, u));

  const achsen = o.achsen !== false ? zeichneAchsen(ctx, o, a, u, rand) : { kasten: [], linien: [] };

  // Punkte der Markierungen mit Beschriftung
  const belegt = [];
  const extra = [];          // Texte von Flächen, Tangenten und Normalen
  const art = o.beschriftung || 'werte';
  const sichtbarInnen = (x, y) => x >= o.bereich.xMin - 1e-9 && x <= o.bereich.xMax + 1e-9 && y >= o.bereich.yMin - 1e-9 && y <= o.bereich.yMax + 1e-9;
  ctx.save();
  ctx.setLineDash([]);
  for (const m of marken) {
    if (m.art === 'flaeche') {
      const w = zahl(m.flaeche, 2, { kuerzen: true });
      const gleich = Math.abs(Math.abs(m.wert) - m.flaeche) <= 1e-9 * Math.max(1, m.flaeche);
      const s = 'A = ' + w + (gleich ? '' : ' · ∫ = ' + zahl(m.wert, 2, { kuerzen: true }));
      if (art === 'aus') continue;
      const zf = k.fns.find((z) => z.name === m.f && z.f);
      if (!zf) continue;
      const xm = (m.von + m.bis) / 2;
      const yf = zf.f(xm), yg = m.f2 ? (k.fns.find((z) => z.name === m.f2 && z.f) || { f: () => 0 }).f(xm) : 0;
      if (!Number.isFinite(yf) || !Number.isFinite(yg)) continue;
      const [px, py] = a.zuMm(xm, (yf + yg) / 2);
      extra.push({ x: px, y: py, w: textBreite(s, SCHRIFT_MARKE) + 0.8, h: SCHRIFT_MARKE, s, m, mitte: true });
      continue;
    }
    if (m.art === 'tangente' || m.art === 'normale') {
      const [px, py] = a.zuMm(m.x, m.y);
      ctx.fillStyle = farbeVon(o, k, m.f, u);
      ctx.beginPath(); ctx.arc(px, py, PUNKT, 0, Math.PI * 2); ctx.fill();
      belegt.push([px - PUNKT, py - PUNKT, px + PUNKT, py + PUNKT]);
      if (art === 'aus') continue;
      // Beschriftung nahe dem rechten Ende der Geraden (Lage wird unten kollisionsfrei gesucht)
      const sT = markeText(m, 2);
      let ex, ey;
      if (m.senkrecht) { ex = px; ey = a.y0 + 4; } else {
        const xe = o.bereich.xMax - (o.bereich.xMax - o.bereich.xMin) * 0.04;
        [ex, ey] = a.zuMm(xe, m.y + m.m * (xe - m.x));
        if (ey < a.y0 + 3 || ey > a.y1 - 3) { const xv = o.bereich.xMin + (o.bereich.xMax - o.bereich.xMin) * 0.7; [ex, ey] = a.zuMm(xv, m.y + m.m * (xv - m.x)); ey = Math.max(a.y0 + 3, Math.min(a.y1 - 3, ey)); }
      }
      extra.push({ x: ex, y: ey, w: textBreite(sT, SCHRIFT_MARKE), h: SCHRIFT_MARKE, s: sT, m });
      continue;
    }
    if (!sichtbarInnen(m.x, m.y)) continue;
    const [px, py] = a.zuMm(m.x, m.y);
    const farbe = farbeVon(o, k, m.f, u);
    ctx.fillStyle = farbe;
    ctx.strokeStyle = rand;
    ctx.lineWidth = 0.35;
    ctx.beginPath(); ctx.arc(px, py, PUNKT, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
    belegt.push([px - PUNKT, py - PUNKT, px + PUNKT, py + PUNKT]);
  }
  // Punktbeschriftungen kollisionsfrei legen: gegen Achsenzahlen, Achsen, Kurven, Punkte und bereits gesetzte Texte
  const linien = achsen.linien.slice();
  for (const z of k.fns) if (z.f && z.sichtbar) for (const l of kurvenLinien(o, z.f)) linien.push(l);
  for (const m of marken) {
    if (m.art !== 'tangente' && m.art !== 'normale') continue;
    if (m.senkrecht) { const [mx] = a.zuMm(m.x, 0); linien.push([mx, a.y0, mx, a.y1]); } else {
      const p = a.zuMm(o.bereich.xMin, m.y + m.m * (o.bereich.xMin - m.x)), q = a.zuMm(o.bereich.xMax, m.y + m.m * (o.bereich.xMax - m.x));
      linien.push([p[0], p[1], q[0], q[1]]);
    }
  }
  const zu = marken.filter((m) => m.art !== 'flaeche' && m.art !== 'tangente' && m.art !== 'normale' && art !== 'aus' && sichtbarInnen(m.x, m.y));
  const punkte = zu.map((m) => {
    const [px, py] = a.zuMm(m.x, m.y);
    const s = art === 'kurz' ? markeKurz(m) : markeText(m, 2);
    return { x: px, y: py, w: textBreite(s, SCHRIFT_MARKE), h: SCHRIFT_MARKE, s, m };
  });
  const alle = punkte.concat(extra);
  const lagen = legeBeschriftungen({
    punkte: alle, fest: belegt.concat(achsen.kasten), linien,
    flaeche: { x0: a.x0 - 4, y0: a.y0 - 4, x1: a.x1 + 6, y1: a.y1 + 4 },
  });
  lagen.forEach((l, i) => {
    const p = alle[i];
    ctx.fillStyle = farbeVon(o, k, p.m.f, u);
    if (l.fuehrung) {
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.18; ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(l.fuehrung[0], l.fuehrung[1]); ctx.lineTo(l.fuehrung[2], l.fuehrung[3]); ctx.stroke();
      ctx.restore();
    }
    text(ctx, p.s, l.box[0], (l.box[1] + l.box[3]) / 2, SCHRIFT_MARKE, 'links', rand);
  });
  ctx.restore();

  // Titel und Legende
  if (o.titel) { ctx.fillStyle = tinte; text(ctx, o.titel, o.x, o.y - RAND.oben - 0.5, 4.4, 'links', rand); }
  if (o.legende !== false) zeichneLegende(ctx, o, k, u, rand);
}

registriereZeichner('graph', zeichneGraph);
