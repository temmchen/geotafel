// raster.js – Papier der Seite: Karo, Kästchen, Millimeter, Linien, Punkte, leer, Koordinaten, Polar, isometrisch.
// zeichneRaster(ctx, seite, a): ctx in Pixeln (die Skalierung mit devicePixelRatio darf schon gesetzt sein);
// a = { x, y (Weltpunkt links oben), massstab (Pixel je mm), breite, hoehe (Pixel) }.
// Gezeichnet wird in Gerätepixeln: waagrechte und senkrechte Linien liegen genau auf dem Pixelraster und bleiben bei
// jedem Zoom scharf. Zu dichte Stufen werden weich ausgeblendet, gezeichnet wird nur der sichtbare Bereich.
// Die Hilfsrechnungen (Stufen, Deckkraft, Indizes, Beschriftungsschritt) sind rein und mit JavaScriptCore testbar.
import { tafel } from './stile.js';
import { zahl } from '../kern/zahlformat.js';

export const PAPIERE = ['karo5', 'kaestchen10', 'mm', 'linien', 'punkte', 'leer', 'koordinaten', 'polar', 'iso'];
export const LINEATUREN = [6, 8, 10];
export const LINEATUR_STANDARD = 8;

const SCHRIFT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MAX_LINIEN = 4000;   // Schutz gegen entgleiste Ausschnitte

// Verkleinerte Abbildung (z. B. externer Monitor an der App: die Ansicht wird größer gelegt und verkleinert gezeigt).
// abbild = Bildpunkte des Ausgabegeräts je CSS-Pixel; unter 1 wären Rasterlinien dünner als ein Bildpunkt und verschwänden.
let abbild = 1;
export function setzeAbbild(f) {
  abbild = (Number.isFinite(f) && f > 0 && f < 1) ? Math.max(0.1, f) : 1;
  return abbild;
}
export const abbildFaktor = () => abbild;

/// Mindestbreite einer Linie in Gerätepixeln, damit sie nach der Verkleinerung noch einen Bildpunkt breit ist
export function mindestBreite(d = 1, f = 1) {
  return f < 1 ? Math.max(1, Math.round(d / f)) : 1;
}

// MARK: reine Hilfsrechnungen

/// Deckkraft einer Stufe nach dem Linienabstand in Pixeln: unter `ab` unsichtbar, ab `voll` ganz da, dazwischen weich
export function deckkraft(px, ab = 3, voll = 7) {
  if (!(px > ab)) return 0;
  if (px >= voll) return 1;
  const s = (px - ab) / (voll - ab);
  return s * s * (3 - 2 * s);
}

/// erster und letzter Index k mit k · schritt im Bereich [start, start + laenge]
export function sichtbareIndizes(start, laenge, schritt) {
  return [Math.ceil(start / schritt - 1e-9), Math.floor((start + laenge) / schritt + 1e-9)];
}

/// Rest, auch für negative Zahlen positiv
export function rest(k, r) {
  return ((k % r) + r) % r;
}

/// Lage einer Linie auf dem Gerätepixelraster: ungerade Breiten auf die Pixelmitte, gerade auf die Pixelkante
export function scharf(v, breite = 1) {
  return (Math.round(breite) % 2) ? Math.floor(v) + 0.5 : Math.round(v);
}

/// Linienbreite in Gerätepixeln (mindestens 1) zu einer Breite in CSS-Pixeln
export function geraeteBreite(css, d = 1) {
  return Math.max(1, Math.round(css * d));
}

/// Stufen einer Papierart von fein nach grob: { schritt (mm), farbe ('raster' | 'rasterStark'), alpha, breite
/// (CSS-Pixel), ab, voll (Pixel für das Ausblenden), fest (grobste Stufe, wird nicht ausgeblendet) }.
/// Jede Stufe ist ein ganzzahliges Vielfaches der feineren; Linien einer gröberen Stufe zeichnet nur diese.
export function stufen(papier, lineatur = LINEATUR_STANDARD) {
  const st = (schritt, farbe, alpha, breite, ab = 3, voll = 7, fest = false) => ({ schritt, farbe, alpha, breite, ab, voll, fest });
  switch (papier) {
    case 'kaestchen10':
      return [st(10, 'raster', 1, 0.6), st(50, 'raster', 1, 0.6, 0, 0, true)];
    case 'mm':
      return [st(1, 'raster', 0.55, 0.5, 2, 5), st(5, 'raster', 1, 0.6), st(10, 'rasterStark', 1, 0.8),
        st(50, 'rasterStark', 1, 0.8, 0, 0, true)];
    case 'linien': {
      const l = LINEATUREN.includes(lineatur) ? lineatur : LINEATUR_STANDARD;
      return [st(l, 'rasterStark', 0.8, 0.8), st(l * 5, 'rasterStark', 0.8, 0.8, 0, 0, true)];
    }
    case 'punkte':
      return [st(5, 'rasterStark', 1, 1.6, 11, 17), st(25, 'rasterStark', 1, 1.6, 11, 17),
        st(125, 'rasterStark', 1, 1.6, 0, 0, true)];
    case 'leer':
    case 'polar':
      return [];
    default: // karo5, koordinaten, iso
      return [st(5, 'raster', 1, 0.6), st(10, 'rasterStark', 0.7, 0.6), st(50, 'rasterStark', 0.7, 0.6, 0, 0, true)];
  }
}

/// Stufen mit der Deckkraft beim gegebenen Maßstab (Pixel je mm); feste Stufen erst ab 2 Pixel Abstand
export function sichtbareStufen(liste, massstab) {
  return liste.map((s) => {
    const px = s.schritt * massstab;
    const f = s.fest ? (px >= 2 ? 1 : 0) : deckkraft(px, s.ab, s.voll);
    return { ...s, px, deckkraft: s.alpha * f };
  });
}

/// Schritt der Zahlen an den Achsen (in Einheiten 1, 2, 5, 10, 20 …), damit sie mindestens minPx auseinander stehen
export function beschriftungsSchritt(pxProEinheit, minPx = 32) {
  if (!(pxProEinheit > 0)) return Infinity;
  for (let e = 1; e < 1e7; e *= 10) {
    for (const m of [1, 2, 5]) if (m * e * pxProEinheit >= minPx) return m * e;
  }
  return Infinity;
}

/// kleinster und größter Abstand des Rechtecks [x0, y0, x1, y1] vom Ursprung (für die Kreise des Polarpapiers)
export function abstandsBereich(x0, y0, x1, y1) {
  const nx = Math.max(x0, Math.min(0, x1)), ny = Math.max(y0, Math.min(0, y1));
  const rMin = Math.hypot(nx, ny);
  const rMax = Math.max(Math.hypot(x0, y0), Math.hypot(x1, y0), Math.hypot(x0, y1), Math.hypot(x1, y1));
  return [rMin, rMax];
}

// MARK: Zeichnen

/// Gerätepixel-Umrechnung aus der Transformation des Kontexts (nur Skalierung und Verschiebung)
function geraet(ctx, a) {
  const m = ctx.getTransform ? ctx.getTransform() : null;
  const d = (m && m.a) || 1;
  const g = { d, ox: m ? m.e : 0, oy: m ? m.f : 0, f: a.massstab * d, b: a.breite * d, h: a.hoehe * d };
  g.mind = mindestBreite(d, abbild);
  g.klein = abbild < 1;
  g.X = (wx) => g.ox + (wx - a.x) * g.f;
  g.Y = (wy) => g.oy + (wy - a.y) * g.f;
  return g;
}

function sicht(a) {
  return [a.x, a.y, a.x + a.breite / a.massstab, a.y + a.hoehe / a.massstab];
}

/// eine Schar paralleler Linien n · p = k · s (n Einheitsvektor); r > 0: jede r-te Linie gehört einer gröberen Stufe
function schar(ctx, g, a, nx, ny, s, r, lw) {
  const [x0, y0, x1, y1] = sicht(a);
  const dx = -ny, dy = nx;
  let pmin = Infinity, pmax = -Infinity, tmin = Infinity, tmax = -Infinity;
  for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const p = cx * nx + cy * ny, t = cx * dx + cy * dy;
    if (p < pmin) pmin = p;
    if (p > pmax) pmax = p;
    if (t < tmin) tmin = t;
    if (t > tmax) tmax = t;
  }
  const [k0, k1] = sichtbareIndizes(pmin, pmax - pmin, s);
  if (k1 - k0 > MAX_LINIEN) return;
  for (let k = k0; k <= k1; k++) {
    if (r && rest(k, r) === 0) continue;
    const bx = nx * k * s, by = ny * k * s;
    if (ny === 0) {
      const x = scharf(g.X(bx), lw);
      ctx.moveTo(x, g.oy);
      ctx.lineTo(x, g.oy + g.h);
    } else if (nx === 0) {
      const y = scharf(g.Y(by), lw);
      ctx.moveTo(g.ox, y);
      ctx.lineTo(g.ox + g.b, y);
    } else {
      ctx.moveTo(g.X(bx + dx * tmin), g.Y(by + dy * tmin));
      ctx.lineTo(g.X(bx + dx * tmax), g.Y(by + dy * tmax));
    }
  }
}

/// alle Stufen einer Papierart als Linienscharen mit den gegebenen Normalen
function linienStufen(ctx, g, a, t, liste, normalen) {
  const sichtbar = sichtbareStufen(liste, a.massstab * abbild);
  for (let i = 0; i < sichtbar.length; i++) {
    const st = sichtbar[i];
    if (st.deckkraft < 0.02) continue;
    const grob = sichtbar[i + 1];
    const r = grob ? Math.round(grob.schritt / st.schritt) : 0;
    const lw = Math.max(g.mind, geraeteBreite(st.breite, g.d));
    ctx.globalAlpha = Math.min(1, st.deckkraft * (g.klein ? 1.3 : a.beamer ? 1.6 : 1));   // Beamer: kräftigeres Raster
    ctx.strokeStyle = t[st.farbe];
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const [nx, ny] of normalen) schar(ctx, g, a, nx, ny, st.schritt, r, lw);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function punkteStufen(ctx, g, a, t, liste) {
  const [x0, y0, x1, y1] = sicht(a);
  const sichtbar = sichtbareStufen(liste, a.massstab * abbild);
  for (let i = 0; i < sichtbar.length; i++) {
    const st = sichtbar[i];
    if (st.deckkraft < 0.02) continue;
    const grob = sichtbar[i + 1];
    const r = grob ? Math.round(grob.schritt / st.schritt) : 0;
    const [i0, i1] = sichtbareIndizes(x0, x1 - x0, st.schritt);
    const [j0, j1] = sichtbareIndizes(y0, y1 - y0, st.schritt);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 80000) continue;
    const gr = Math.max(g.mind, geraeteBreite(st.breite, g.d));
    ctx.globalAlpha = Math.min(1, st.deckkraft * (g.klein ? 1.3 : a.beamer ? 1.6 : 1));   // Beamer: kräftigeres Raster
    ctx.fillStyle = t[st.farbe];
    ctx.beginPath();                                  // alle Punkte einer Stufe in einem Pfad: eine Füllung
    for (let j = j0; j <= j1; j++) {
      const y = Math.round(g.Y(j * st.schritt) - gr / 2);
      const jg = r && rest(j, r) === 0;
      for (let k = i0; k <= i1; k++) {
        if (jg && rest(k, r) === 0) continue;
        ctx.rect(Math.round(g.X(k * st.schritt) - gr / 2), y, gr, gr);
      }
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/// Pfeilspitze an (x|y) in Richtung (rx|ry), Größe in Gerätepixeln
function pfeil(ctx, x, y, rx, ry, l, w) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - rx * l - ry * w, y - ry * l + rx * w);
  ctx.lineTo(x - rx * l + ry * w, y - ry * l - rx * w);
  ctx.closePath();
  ctx.fill();
}

/// Text mit einem schmalen Rand in der Tafelfarbe, damit er auf den Linien lesbar bleibt
function schrift(ctx, text, x, y, t, d) {
  ctx.lineWidth = 3 * d;
  ctx.strokeStyle = t.grund;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

/// Achsenkreuz durch den Weltursprung mit Pfeilen; namen = [waagrecht, senkrecht]
function achsenkreuz(ctx, g, t, namen) {
  const d = g.d, ax = g.X(0), ay = g.Y(0);
  const lw = Math.max(g.mind, geraeteBreite(1.4, d));
  const sx = scharf(ax, lw), sy = scharf(ay, lw);
  const l = 9 * d, w = 4 * d, rand = 2 * d;
  ctx.strokeStyle = t.achse;
  ctx.fillStyle = t.achse;
  ctx.lineWidth = lw;
  ctx.beginPath();
  const xSichtbar = ay >= g.oy && ay <= g.oy + g.h, ySichtbar = ax >= g.ox && ax <= g.ox + g.b;
  if (xSichtbar) { ctx.moveTo(g.ox, sy); ctx.lineTo(g.ox + g.b - rand - l / 2, sy); }
  if (ySichtbar) { ctx.moveTo(sx, g.oy + g.h); ctx.lineTo(sx, g.oy + rand + l / 2); }
  ctx.stroke();
  ctx.font = `italic ${Math.round(13 * d)}px ${SCHRIFT}`;
  if (xSichtbar) {
    pfeil(ctx, g.ox + g.b - rand, sy, 1, 0, l, w);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    schrift(ctx, namen[0], g.ox + g.b - rand - 2 * d, sy - 6 * d, t, d);
  }
  if (ySichtbar) {
    pfeil(ctx, sx, g.oy + rand, 0, -1, l, w);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    schrift(ctx, namen[1], sx + 7 * d, g.oy + rand, t, d);
  }
  return { ax, ay, sx, sy, xSichtbar, ySichtbar };
}

/// Koordinatensystem: Karo dahinter, Achsen, Teilstriche und Zahlen je 1 cm = 1 Einheit, y nach oben positiv
function koordinaten(ctx, g, a, t) {
  linienStufen(ctx, g, a, t, stufen('karo5'), [[1, 0], [0, 1]]);
  const k = achsenkreuz(ctx, g, t, ['x', 'y']);
  const d = g.d, pxCm = 10 * a.massstab;              // Pixel je Einheit (CSS bzw. wie a)
  const teilung = pxCm >= 5 ? 1 : beschriftungsSchritt(pxCm, 5);
  const zahlen = (g.b >= 240 && g.h >= 160) ? beschriftungsSchritt(pxCm, 34) : Infinity;
  const [x0, y0, x1, y1] = sicht(a);
  const lw = Math.max(g.mind, geraeteBreite(1, d)), lt = 4 * d;
  // Teilstriche
  ctx.lineWidth = lw;
  ctx.beginPath();
  if (k.xSichtbar && Number.isFinite(teilung)) {
    const [i0, i1] = sichtbareIndizes(x0 / 10, (x1 - x0) / 10, teilung);
    if (i1 - i0 < MAX_LINIEN) for (let i = i0; i <= i1; i++) {
      if (i === 0) continue;
      const x = scharf(g.X(i * teilung * 10), lw);
      ctx.moveTo(x, k.sy - lt);
      ctx.lineTo(x, k.sy + lt);
    }
  }
  if (k.ySichtbar && Number.isFinite(teilung)) {
    const [j0, j1] = sichtbareIndizes(y0 / 10, (y1 - y0) / 10, teilung);
    if (j1 - j0 < MAX_LINIEN) for (let j = j0; j <= j1; j++) {
      if (j === 0) continue;
      const y = scharf(g.Y(j * teilung * 10), lw);
      ctx.moveTo(k.sx - lt, y);
      ctx.lineTo(k.sx + lt, y);
    }
  }
  ctx.stroke();
  if (!Number.isFinite(zahlen)) return;
  // Zahlen; liegt eine Achse außerhalb, bleiben die Zahlen am Rand stehen
  ctx.font = `${Math.round(11 * d)}px ${SCHRIFT}`;
  const frei = 30 * d;                                  // Platz für Pfeil und Achsennamen
  const ly = Math.min(Math.max(k.ay, g.oy), g.oy + g.h - 18 * d);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  {
    const [i0, i1] = sichtbareIndizes(x0 / 10, (x1 - x0) / 10, zahlen);
    for (let i = i0; i <= i1; i++) {
      if (i === 0) continue;
      const x = g.X(i * zahlen * 10);
      if (x > g.ox + g.b - frei || x < g.ox + 8 * d) continue;
      schrift(ctx, zahl(i * zahlen, 0), x, ly + 6 * d, t, d);
    }
  }
  const lx = Math.min(Math.max(k.ax, g.ox + 34 * d), g.ox + g.b);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  {
    const [j0, j1] = sichtbareIndizes(y0 / 10, (y1 - y0) / 10, zahlen);
    for (let j = j0; j <= j1; j++) {
      if (j === 0) continue;
      const y = g.Y(j * zahlen * 10);
      if (y < g.oy + frei || y > g.oy + g.h - 8 * d) continue;
      schrift(ctx, zahl(-j * zahlen, 0), lx - 7 * d, y, t, d);
    }
  }
  if (k.xSichtbar && k.ySichtbar) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    schrift(ctx, '0', k.ax - 5 * d, k.ay + 5 * d, t, d);
  }
}

/// Polarpapier: Kreise je 1 cm, Strahlen je 15° (kräftiger je 30°), Re/Im-Achsenkreuz
function polar(ctx, g, a, t) {
  const d = g.d, cx = g.X(0), cy = g.Y(0);
  const [x0, y0, x1, y1] = sicht(a);
  const [rMin, rMax] = abstandsBereich(x0, y0, x1, y1);
  // Kreise
  const kreise = sichtbareStufen([
    { schritt: 10, farbe: 'raster', alpha: 1, breite: 0.6, ab: 3, voll: 7 },
    { schritt: 50, farbe: 'rasterStark', alpha: 0.8, breite: 0.6, fest: true },
  ], a.massstab * abbild);
  for (let i = 0; i < kreise.length; i++) {
    const st = kreise[i];
    if (st.deckkraft < 0.02) continue;
    const r = kreise[i + 1] ? Math.round(kreise[i + 1].schritt / st.schritt) : 0;
    const [k0, k1] = sichtbareIndizes(rMin, rMax - rMin, st.schritt);
    if (k1 - k0 > MAX_LINIEN) continue;
    ctx.globalAlpha = Math.min(1, st.deckkraft * (g.klein ? 1.3 : a.beamer ? 1.6 : 1));   // Beamer: kräftigeres Raster
    ctx.strokeStyle = t[st.farbe];
    ctx.lineWidth = Math.max(g.mind, geraeteBreite(st.breite, d));
    ctx.beginPath();
    for (let k = Math.max(1, k0); k <= k1; k++) {
      if (r && k % r === 0) continue;
      const R = k * st.schritt * g.f;
      ctx.moveTo(cx + R, cy);
      ctx.arc(cx, cy, R, 0, 2 * Math.PI);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Strahlen: erst dort, wo benachbarte Strahlen mindestens 8 Pixel auseinander liegen
  const ende = rMax * g.f + 2;
  const strahlen = (grad, farbe, alpha, ausser) => {
    const anfang = Math.max(rMin * g.f, 8 * d / (grad * Math.PI / 180));
    if (anfang >= ende) return;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = t[farbe];
    ctx.lineWidth = Math.max(g.mind, geraeteBreite(0.6, d));
    ctx.beginPath();
    for (let w = 0; w < 360; w += grad) {
      if (w % ausser === 0) continue;
      const c = Math.cos(w * Math.PI / 180), s = -Math.sin(w * Math.PI / 180);
      ctx.moveTo(cx + c * anfang, cy + s * anfang);
      ctx.lineTo(cx + c * ende, cy + s * ende);
    }
    ctx.stroke();
  };
  strahlen(15, 'raster', 1, 30);
  strahlen(30, 'rasterStark', 0.9, 90);
  ctx.globalAlpha = 1;
  achsenkreuz(ctx, g, t, ['Re', 'Im']);
}

/// zeichnet das Papier der Seite in den sichtbaren Bereich
export function zeichneRaster(ctx, seite, a) {
  const papier = PAPIERE.includes(seite.papier) ? seite.papier : 'karo5';
  if (papier === 'leer' || !(a.massstab > 0)) return;
  const t = tafel(seite.tafel);
  ctx.save();
  const g = geraet(ctx, a);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(g.ox, g.oy, g.b, g.h);
  ctx.clip();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  switch (papier) {
    case 'linien':
      linienStufen(ctx, g, a, t, stufen('linien', seite.lineatur), [[0, 1]]);
      break;
    case 'punkte':
      punkteStufen(ctx, g, a, t, stufen('punkte'));
      break;
    case 'koordinaten':
      koordinaten(ctx, g, a, t);
      break;
    case 'polar':
      polar(ctx, g, a, t);
      break;
    case 'iso': {
      const w = Math.sqrt(3) / 2;
      linienStufen(ctx, g, a, t, stufen('iso'), [[1, 0], [-0.5, w], [0.5, w]]);
      break;
    }
    default:
      linienStufen(ctx, g, a, t, stufen(papier), [[1, 0], [0, 1]]);
  }
  ctx.restore();
}
