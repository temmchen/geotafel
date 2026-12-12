// pdf-zeichner.js – Aufzeichnungs-Kontext für den PDF-Export: bildet die Befehle des Canvas 2D nach, die die
// Zeichner der Tafel benutzen, und schreibt sie als Vektorbefehle in eine PDF-Seite (js/export/pdf.js).
// Dieselben Zeichenfunktionen wie am Bildschirm (zeichneRaster, zeichneObjekte) zeichnen so direkt ins PDF.
//
//   const ctx = pdfKontext(pdf, seite, { basis, messen?, helvetica?, versal?, grundlinie?, textBild?, farbeAufloesen? });
//
// basis = [a, b, c, d, e, f]: Abbildung der Kontext-Einheit (Pixel) auf PDF-Punkte der Seite (mit Spiegelung der
// y-Achse, denn im PDF zeigt y nach oben). Alle Punkte werden schon beim Bauen des Pfads in Seitenkoordinaten
// umgerechnet; so gelten die Transformationen genau wie im Canvas zum Zeitpunkt des Pfadbefehls. Strichstärke und
// Strichmuster werden beim Zeichnen mit der aktuellen Transformation umgerechnet.
//
// Gedeckt: beginPath, moveTo, lineTo, bezierCurveTo, quadraticCurveTo, arc, arcTo, ellipse, rect, roundRect,
// closePath, stroke, fill (nonzero/evenodd), clip, fillRect, strokeRect, save/restore, setTransform, transform,
// translate, rotate, scale, resetTransform, getTransform, lineWidth, lineCap, lineJoin, miterLimit, setLineDash,
// lineDashOffset, strokeStyle/fillStyle als Farbe, globalAlpha, font, textAlign, textBaseline, fillText,
// strokeText, measureText, drawImage (3, 5 oder 9 Argumente).
// Text: Helvetica (Standardschrift, WinAnsi). Jedes Textstück wird mit Tz auf die Tintenbreite der Bildschirmschrift
// gestreckt, an deren linker Tintenkante ausgerichtet und senkrecht auf ihre Versalhöhe gestreckt, damit Größe, Ausrichtung und Abstände wie am Bildschirm
// stehen; gemessen wird bei der tatsächlichen Schriftgröße (optische Größen der Systemschrift). Zeichen außerhalb von WinAnsi
// (griechische Buchstaben, Ω, ①, √ …) und Text in Formelschriften (KaTeX) zeichnet textBild() als 1-Bit-Bildmaske
// in hoher Auflösung (600 dpi), die mit der
// Füllfarbe malt – Vektorumrisse sind im Browser nicht zugänglich (keine Schnittstelle für Glyphenpfade), und eine
// eingebettete Schrift wäre ein fremdes Paket.
// Alles andere (Verläufe, Muster, Filter, Schatten, Mischmodi, Path2D, Pixelzugriff, clearRect …) setzt
// `brauchtRaster`; der Export bettet diese Seite dann als Rasterbild ein, statt etwas wegzulassen.
import { zahl, kodiereWinAnsi, istWinAnsi } from './pdf.js';

const EINS = [1, 0, 0, 1, 0, 0];

/// Matrixprodukt p · q (beide [a, b, c, d, e, f] wie im Canvas)
export function mal(p, q) {
  return [
    p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
    p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
  ];
}

const NAMEN = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  gray: [128, 128, 128], grey: [128, 128, 128], yellow: [255, 255, 0], orange: [255, 165, 0],
};

/// CSS-Farbe → { r, g, b, a } (0 … 1) oder null, wenn unbekannt
export function leseFarbe(css) {
  if (typeof css !== 'string') return null;
  const s = css.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (NAMEN[s]) { const [r, g, b] = NAMEN[s]; return { r: r / 255, g: g / 255, b: b / 255, a: 1 }; }
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const v = (i) => parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: v(0), g: v(2), b: v(4), a: h.length === 8 ? v(6) : 1 };
  }
  m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const teile = m[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);
    if (teile.length < 3) return null;
    const kanal = (t) => (t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t) / 255);
    const a = teile.length > 3 ? (teile[3].endsWith('%') ? parseFloat(teile[3]) / 100 : parseFloat(teile[3])) : 1;
    const f = { r: kanal(teile[0]), g: kanal(teile[1]), b: kanal(teile[2]), a };
    if (![f.r, f.g, f.b, f.a].every(Number.isFinite)) return null;
    for (const k of ['r', 'g', 'b', 'a']) f[k] = Math.max(0, Math.min(1, f[k]));
    return f;
  }
  return null;
}

/// Schrift aus ctx.font: { groesse (Einheiten des Kontexts), art ('normal' | 'fett' | 'kursiv' | 'fettkursiv') }
export function leseSchrift(font) {
  const s = String(font || '10px sans-serif');
  const m = /(\d*\.?\d+)px/.exec(s);
  const groesse = m ? parseFloat(m[1]) : 10;
  const vor = m ? s.slice(0, m.index) : s;
  const fett = /\b(bold|bolder|[6-9]00)\b/.test(vor);
  const kursiv = /\b(italic|oblique)\b/.test(vor);
  return { groesse, art: fett ? (kursiv ? 'fettkursiv' : 'fett') : (kursiv ? 'kursiv' : 'normal') };
}

/// Text in Stücke mit und ohne WinAnsi-Platz: [{ text, ansi }]
export function textStuecke(text) {
  const stuecke = [];
  for (const z of String(text)) {
    const ansi = istWinAnsi(z);
    const letztes = stuecke[stuecke.length - 1];
    if (letztes && letztes.ansi === ansi) letztes.text += z;
    else stuecke.push({ text: z, ansi });
  }
  return stuecke;
}

/// Bézier-Stücke eines Bogens im Einheitskreis: Folge von [c1x, c1y, c2x, c2y, x, y] (je ≤ 90°)
function bogenStuecke(a0, sweep) {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9));
  const d = sweep / n;
  const k = (4 / 3) * Math.tan(d / 4);
  const aus = [];
  for (let i = 0; i < n; i++) {
    const t0 = a0 + i * d, t1 = t0 + d;
    const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
    aus.push([c0 - k * s0, s0 + k * c0, c1 + k * s1, s1 - k * c1, c1, s1]);
  }
  return aus;
}

/// Überstrichener Winkel wie im Canvas (arc/ellipse)
function ueberstrichen(a0, a1, gegen) {
  const TAU = Math.PI * 2;
  if (!gegen) {
    if (a1 - a0 >= TAU) return TAU;
    let s = (a1 - a0) % TAU;
    if (s < 0) s += TAU;
    return s;
  }
  if (a0 - a1 >= TAU) return -TAU;
  let s = (a0 - a1) % TAU;
  if (s < 0) s += TAU;
  return -s;
}

const ZUSTAND = () => ({
  m: EINS.slice(), lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, dash: [], dashOffset: 0,
  strokeStyle: '#000000', fillStyle: '#000000', globalAlpha: 1, font: '10px sans-serif', textAlign: 'start',
  textBaseline: 'alphabetic', direction: 'ltr',
});

const KAPPE = { butt: 0, round: 1, square: 2 };
const VERBINDUNG = { miter: 0, round: 1, bevel: 2 };

class Aufzeichner {
  constructor(pdf, seite, opt) {
    this.pdf = pdf;
    this.seite = seite;
    this.basis = opt.basis || EINS.slice();
    this.opt = opt;
    this.z = ZUSTAND();
    this.stapel = [];
    this.pfad = [];
    this.aktuell = null;       // aktueller Punkt in Seitenkoordinaten
    this.start = null;         // Anfang des Teilpfads
    this.brauchtRaster = false;
    this.gruende = [];
    this.bildNamen = new Map();
    this.canvas = { width: opt.breite || 0, height: opt.hoehe || 0 };
  }

  melde(grund) {
    this.brauchtRaster = true;
    if (!this.gruende.includes(grund)) this.gruende.push(grund);
  }

  aus(befehl) { this.seite.inhalt.push(befehl); }

  // MARK: Zustand

  get lineWidth() { return this.z.lineWidth; }
  set lineWidth(v) { if (Number.isFinite(v) && v > 0) this.z.lineWidth = v; }
  get lineCap() { return this.z.lineCap; }
  set lineCap(v) { if (v in KAPPE) this.z.lineCap = v; }
  get lineJoin() { return this.z.lineJoin; }
  set lineJoin(v) { if (v in VERBINDUNG) this.z.lineJoin = v; }
  get miterLimit() { return this.z.miterLimit; }
  set miterLimit(v) { if (Number.isFinite(v) && v > 0) this.z.miterLimit = v; }
  get lineDashOffset() { return this.z.dashOffset; }
  set lineDashOffset(v) { if (Number.isFinite(v)) this.z.dashOffset = v; }
  get strokeStyle() { return this.z.strokeStyle; }
  set strokeStyle(v) { if (typeof v === 'string') this.z.strokeStyle = v; else { this.melde('Verlauf oder Muster'); this.z.strokeStyle = v; } }
  get fillStyle() { return this.z.fillStyle; }
  set fillStyle(v) { if (typeof v === 'string') this.z.fillStyle = v; else { this.melde('Verlauf oder Muster'); this.z.fillStyle = v; } }
  get globalAlpha() { return this.z.globalAlpha; }
  set globalAlpha(v) { if (Number.isFinite(v) && v >= 0 && v <= 1) this.z.globalAlpha = v; }
  get font() { return this.z.font; }
  set font(v) { this.z.font = String(v); }
  get textAlign() { return this.z.textAlign; }
  set textAlign(v) { this.z.textAlign = String(v); }
  get textBaseline() { return this.z.textBaseline; }
  set textBaseline(v) { this.z.textBaseline = String(v); }
  get direction() { return this.z.direction; }
  set direction(v) { this.z.direction = String(v); }

  // harmlose Einstellungen; alles, was das Bild verändern würde, verlangt die Rasterseite
  get globalCompositeOperation() { return 'source-over'; }
  set globalCompositeOperation(v) { if (v !== 'source-over') this.melde('Mischmodus ' + v); }
  get filter() { return 'none'; }
  set filter(v) { if (v && v !== 'none') this.melde('Filter'); }
  get shadowBlur() { return 0; }
  set shadowBlur(v) { if (v > 0) this.melde('Schatten'); }
  get shadowOffsetX() { return 0; }
  set shadowOffsetX(v) { if (v) this.melde('Schatten'); }
  get shadowOffsetY() { return 0; }
  set shadowOffsetY(v) { if (v) this.melde('Schatten'); }
  get shadowColor() { return 'rgba(0, 0, 0, 0)'; }
  set shadowColor(v) { /* ohne Unschärfe und Versatz unsichtbar */ }
  get imageSmoothingEnabled() { return true; }
  set imageSmoothingEnabled(v) { /* PDF-Betrachter glätten selbst */ }
  get imageSmoothingQuality() { return 'high'; }
  set imageSmoothingQuality(v) { /* ebenso */ }
  get fontKerning() { return 'auto'; }
  set fontKerning(v) { /* ohne Wirkung */ }
  get letterSpacing() { return '0px'; }
  set letterSpacing(v) { if (v && parseFloat(v) !== 0) this.melde('Zeichenabstand'); }
  get wordSpacing() { return '0px'; }
  set wordSpacing(v) { if (v && parseFloat(v) !== 0) this.melde('Wortabstand'); }

  save() {
    this.stapel.push({ ...this.z, m: this.z.m.slice(), dash: this.z.dash.slice() });
    this.aus('q');
  }

  restore() {
    if (!this.stapel.length) return;
    this.z = this.stapel.pop();
    this.aus('Q');
  }

  // MARK: Transformation

  setTransform(a, b, c, d, e, f) {
    if (a && typeof a === 'object') { const m = a; this.z.m = [m.a, m.b, m.c, m.d, m.e, m.f].map((v) => (Number.isFinite(v) ? v : 0)); return; }
    if (a === undefined) { this.z.m = EINS.slice(); return; }
    if (![a, b, c, d, e, f].every(Number.isFinite)) return;
    this.z.m = [a, b, c, d, e, f];
  }
  resetTransform() { this.z.m = EINS.slice(); }
  getTransform() { const [a, b, c, d, e, f] = this.z.m; return { a, b, c, d, e, f, is2D: true }; }
  transform(a, b, c, d, e, f) { if ([a, b, c, d, e, f].every(Number.isFinite)) this.z.m = mal(this.z.m, [a, b, c, d, e, f]); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(w) { const c = Math.cos(w), s = Math.sin(w); this.transform(c, s, -s, c, 0, 0); }

  /// Gesamtabbildung Kontext → Seite
  gesamt() { return mal(this.basis, this.z.m); }
  punkt(x, y) {
    const t = this.gesamt();
    return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
  }
  faktor() { const t = this.gesamt(); return Math.sqrt(Math.abs(t[0] * t[3] - t[1] * t[2])); }

  // MARK: Pfad

  beginPath() { this.pfad = []; this.aktuell = null; this.start = null; }

  moveTo(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const p = this.punkt(x, y);
    this.pfad.push(`${zahl(p[0])} ${zahl(p[1])} m`);
    this.aktuell = p;
    this.start = p;
  }

  lineTo(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!this.aktuell) { this.moveTo(x, y); return; }
    const p = this.punkt(x, y);
    this.pfad.push(`${zahl(p[0])} ${zahl(p[1])} l`);
    this.aktuell = p;
  }

  /// Kurve mit Kontrollpunkten in Seitenkoordinaten
  kurve(c1, c2, p) {
    this.pfad.push(`${zahl(c1[0])} ${zahl(c1[1])} ${zahl(c2[0])} ${zahl(c2[1])} ${zahl(p[0])} ${zahl(p[1])} c`);
    this.aktuell = p;
  }

  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
    if (![c1x, c1y, c2x, c2y, x, y].every(Number.isFinite)) return;
    if (!this.aktuell) this.moveTo(c1x, c1y);
    this.kurve(this.punkt(c1x, c1y), this.punkt(c2x, c2y), this.punkt(x, y));
  }

  quadraticCurveTo(cx, cy, x, y) {
    if (![cx, cy, x, y].every(Number.isFinite)) return;
    if (!this.aktuell) this.moveTo(cx, cy);
    const p0 = this.aktuell, q = this.punkt(cx, cy), p = this.punkt(x, y);
    this.kurve([p0[0] + 2 / 3 * (q[0] - p0[0]), p0[1] + 2 / 3 * (q[1] - p0[1])],
      [p[0] + 2 / 3 * (q[0] - p[0]), p[1] + 2 / 3 * (q[1] - p[1])], p);
  }

  closePath() {
    if (!this.aktuell) return;
    this.pfad.push('h');
    this.aktuell = this.start;
  }

  rect(x, y, b, h) {
    if (![x, y, b, h].every(Number.isFinite)) return;
    this.moveTo(x, y);
    this.lineTo(x + b, y);
    this.lineTo(x + b, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  }

  /// Ellipsenbogen in Kontextkoordinaten (Mitte, Halbachsen, Drehung, Winkel wie im Canvas)
  ellipse(x, y, rx, ry, drehung, a0, a1, gegen = false) {
    if (![x, y, rx, ry, drehung, a0, a1].every(Number.isFinite) || rx < 0 || ry < 0) return;
    const sweep = ueberstrichen(a0, a1, !!gegen);
    const c = Math.cos(drehung), s = Math.sin(drehung);
    const ort = (ux, uy) => { const px = ux * rx, py = uy * ry; return this.punkt(x + px * c - py * s, y + px * s + py * c); };
    const anfang = ort(Math.cos(a0), Math.sin(a0));
    if (this.aktuell) this.pfad.push(`${zahl(anfang[0])} ${zahl(anfang[1])} l`);
    else { this.pfad.push(`${zahl(anfang[0])} ${zahl(anfang[1])} m`); this.start = anfang; }
    this.aktuell = anfang;
    if (sweep === 0) return;
    for (const k of bogenStuecke(a0, sweep)) this.kurve(ort(k[0], k[1]), ort(k[2], k[3]), ort(k[4], k[5]));
  }

  arc(x, y, r, a0, a1, gegen = false) { this.ellipse(x, y, r, r, 0, a0, a1, gegen); }

  /// Bogen tangential an zwei Linien (wie im Canvas); Rechnung im Kontext-Koordinatensystem
  arcTo(x1, y1, x2, y2, r) {
    if (![x1, y1, x2, y2, r].every(Number.isFinite) || r < 0) return;
    if (!this.aktuell) { this.moveTo(x1, y1); return; }
    // aktuellen Punkt zurück in Kontextkoordinaten
    const t = this.gesamt();
    const det = t[0] * t[3] - t[1] * t[2];
    if (!det) return;
    const px = this.aktuell[0] - t[4], py = this.aktuell[1] - t[5];
    const x0 = (t[3] * px - t[2] * py) / det, y0 = (-t[1] * px + t[0] * py) / det;
    const ax = x0 - x1, ay = y0 - y1, bx = x2 - x1, by = y2 - y1;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    const kreuz = ax * by - ay * bx;
    if (r === 0 || la === 0 || lb === 0 || Math.abs(kreuz) < 1e-12) { this.lineTo(x1, y1); return; }
    const winkel = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))));
    const d = r / Math.tan(winkel / 2);
    const t0 = [x1 + ax / la * d, y1 + ay / la * d], t1 = [x1 + bx / lb * d, y1 + by / lb * d];
    // Mitte: senkrecht zur ersten Linie im Abstand r, auf der Seite der zweiten
    const nx = -ay / la, ny = ax / la;
    const seite = (nx * bx + ny * by) > 0 ? 1 : -1;
    const mx = t0[0] + nx * r * seite, my = t0[1] + ny * r * seite;
    const s0 = Math.atan2(t0[1] - my, t0[0] - mx), s1 = Math.atan2(t1[1] - my, t1[0] - mx);
    this.lineTo(t0[0], t0[1]);
    this.arc(mx, my, r, s0, s1, kreuz > 0);
  }

  roundRect(x, y, b, h, radien = 0) {
    if (![x, y, b, h].every(Number.isFinite)) return;
    let r = Array.isArray(radien) ? radien : [radien];
    r = r.map((v) => (typeof v === 'number' ? v : (v && Number.isFinite(v.x) ? v.x : 0)));
    const [tl, tr, br, bl] = r.length === 1 ? [r[0], r[0], r[0], r[0]] : r.length === 2 ? [r[0], r[1], r[0], r[1]]
      : r.length === 3 ? [r[0], r[1], r[2], r[1]] : r.slice(0, 4);
    const f = Math.min(1, Math.abs(b) / Math.max(1e-9, tl + tr, bl + br), Math.abs(h) / Math.max(1e-9, tl + bl, tr + br));
    const [a, c, d, e] = [tl * f, tr * f, br * f, bl * f];
    this.moveTo(x + a, y);
    this.lineTo(x + b - c, y);
    if (c) this.arc(x + b - c, y + c, c, -Math.PI / 2, 0);
    this.lineTo(x + b, y + h - d);
    if (d) this.arc(x + b - d, y + h - d, d, 0, Math.PI / 2);
    this.lineTo(x + e, y + h);
    if (e) this.arc(x + e, y + h - e, e, Math.PI / 2, Math.PI);
    this.lineTo(x, y + a);
    if (a) this.arc(x + a, y + a, a, Math.PI, Math.PI * 1.5);
    this.closePath();
    this.moveTo(x, y);
  }

  // MARK: Malen

  farbe(css, wofuer) {
    if (typeof css !== 'string') return null;
    let f = leseFarbe(css);
    if (!f && this.opt.farbeAufloesen) f = leseFarbe(this.opt.farbeAufloesen(css));
    if (!f) { this.melde('Farbe ' + css); return null; }
    return f;
  }

  /// Befehle für Deckkraft und Farbe; null, wenn unsichtbar
  farbBefehle(css, strich) {
    const f = this.farbe(css);
    if (!f) return null;
    const a = f.a * this.z.globalAlpha;
    if (a <= 0.001) return null;
    let s = '';
    if (a < 0.999) s += `/${strich ? this.pdf.zustand(a, 1) : this.pdf.zustand(1, a)} gs `;
    s += `${zahl(f.r)} ${zahl(f.g)} ${zahl(f.b)} ${strich ? 'RG' : 'rg'}`;
    return s;
  }

  strichBefehle() {
    const k = this.faktor();
    let s = `${zahl(this.z.lineWidth * k)} w ${KAPPE[this.z.lineCap]} J ${VERBINDUNG[this.z.lineJoin]} j ${zahl(this.z.miterLimit)} M`;
    const d = this.z.dash;
    if (d.length) s += ` [${d.map((v) => zahl(Math.max(v * k, 0.001))).join(' ')}] ${zahl(this.z.dashOffset * k)} d`;
    return s;
  }

  stroke(pfad) {
    if (pfad !== undefined) { this.melde('Path2D'); return; }
    if (!this.pfad.length) return;
    const f = this.farbBefehle(this.z.strokeStyle, true);
    if (!f) return;
    this.aus(`q ${f} ${this.strichBefehle()}\n${this.pfad.join(' ')} S Q`);
  }

  fill(a, b) {
    if (a !== undefined && typeof a !== 'string') { this.melde('Path2D'); return; }
    if (!this.pfad.length) return;
    const f = this.farbBefehle(this.z.fillStyle, false);
    if (!f) return;
    this.aus(`q ${f}\n${this.pfad.join(' ')} ${a === 'evenodd' ? 'f*' : 'f'} Q`);
  }

  clip(a) {
    if (a !== undefined && typeof a !== 'string') { this.melde('Path2D'); return; }
    if (!this.pfad.length) { this.aus('0 0 m h W n'); return; }
    this.aus(`${this.pfad.join(' ')} ${a === 'evenodd' ? 'W*' : 'W'} n`);
  }

  /// führt fn mit einem eigenen Pfad aus, ohne den aktuellen zu verändern
  mitEigenemPfad(fn) {
    const alt = [this.pfad, this.aktuell, this.start];
    this.beginPath();
    fn();
    [this.pfad, this.aktuell, this.start] = alt;
  }

  fillRect(x, y, b, h) { this.mitEigenemPfad(() => { this.rect(x, y, b, h); this.fill(); }); }
  strokeRect(x, y, b, h) { this.mitEigenemPfad(() => { this.rect(x, y, b, h); this.stroke(); }); }
  clearRect() { this.melde('clearRect'); }

  setLineDash(liste) {
    if (!Array.isArray(liste) || !liste.every((v) => Number.isFinite(v) && v >= 0)) return;
    const l = liste.length % 2 ? liste.concat(liste) : liste.slice();
    this.z.dash = l.every((v) => v === 0) ? [] : l;
  }
  getLineDash() { return this.z.dash.slice(); }

  // MARK: Text

  messe(text) {
    if (this.opt.messen) return this.opt.messen(this.z.font, text);
    const { groesse } = leseSchrift(this.z.font);
    return { width: String(text).length * groesse * 0.55, actualBoundingBoxAscent: groesse * 0.72, actualBoundingBoxDescent: groesse * 0.2 };
  }

  measureText(text) { return this.messe(text); }

  /// Abstand von der gewählten Grundlinie zur alphabetischen (Kontexteinheiten, nach unten positiv)
  grundlinie() {
    if (this.opt.grundlinie) return this.opt.grundlinie(this.z.font, this.z.textBaseline);
    const g = leseSchrift(this.z.font).groesse;
    return { top: 0.8 * g, hanging: 0.75 * g, middle: 0.3 * g, alphabetic: 0, ideographic: -0.2 * g, bottom: -0.2 * g }[this.z.textBaseline] || 0;
  }

  text(text, x, y, strich) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const t = String(text);
    if (!t) return;
    const farbe = this.farbBefehle(strich ? this.z.strokeStyle : this.z.fillStyle, strich);
    if (!farbe) return;
    const { groesse, art } = leseSchrift(this.z.font);
    const breite = this.messe(t).width;
    const al = this.z.textAlign;
    const rechts = al === 'right' || (al === 'end' && this.z.direction !== 'rtl') || (al === 'start' && this.z.direction === 'rtl');
    let x0 = x - (al === 'center' ? breite / 2 : (rechts ? breite : 0));
    const yb = y + this.grundlinie();
    const schrift = this.pdf.schrift(art);
    const t0 = this.gesamt();
    let vor = '';
    // Formelschriften (KaTeX) haben kein Gegenstück unter den Standardschriften: ganz als Bildmaske
    const stuecke = /katex/i.test(this.z.font) ? [{ text: t, ansi: false }] : textStuecke(t);
    for (const st of stuecke) {
      const xs = x0 + (vor ? this.messe(vor).width : 0);
      const bs = this.messe(st.text).width;
      vor += st.text;
      if (st.ansi) {
        // waagrecht (Tz) auf die Tinte der Bildschirmschrift strecken und an ihrer linken Kante ausrichten (sonst auf
        // die Vorschubbreite), senkrecht auf ihre Versalhöhe
        let tz = 100, xa = xs;
        const ms = this.messe(st.text);
        let h = this.opt.helvetica ? this.opt.helvetica(groesse, art, st.text, true) : null;
        if (typeof h === 'number') h = { breite: h, links: 0, rechts: 0 };     // Messer ohne Tintenmaße
        const ts = (ms.actualBoundingBoxLeft || 0) + (ms.actualBoundingBoxRight || 0);
        const th = h ? h.links + h.rechts : 0;
        if (h && ts > 0 && th > 0 && /\S/.test(st.text)) {
          tz = Math.max(1, Math.min(1000, 100 * ts / th));
          xa = xs - (ms.actualBoundingBoxLeft || 0) + h.links * tz / 100;
        } else if (h && h.breite > 0) {
          tz = Math.max(1, Math.min(1000, 100 * bs / h.breite));
        }
        const sy = this.opt.versal ? this.opt.versal(this.z.font, art) : 1;
        const m = mal(t0, [groesse, 0, 0, -groesse * sy, xa, yb]);
        let s = `q ${farbe}`;
        if (strich) s += ` ${zahl(this.z.lineWidth * this.faktor())} w 1 j`;
        s += `\nBT /${schrift} 1 Tf ${zahl(tz)} Tz ${strich ? 1 : 0} Tr ${m.map(zahl).join(' ')} Tm ${kodiereWinAnsi(st.text)} Tj ET Q`;
        this.aus(s);
      } else if (!strich) {
        // Zeichen ohne WinAnsi-Platz als Bildmaske; der Rand (strokeText) entfällt dort
        const bild = this.opt.textBild ? this.opt.textBild(st.text, this.z.font, groesse * this.faktor()) : null;
        if (!bild) {
          const m = mal(t0, [groesse, 0, 0, -groesse, xs, yb]);
          this.aus(`q ${farbe}\nBT /${schrift} 1 Tf ${m.map(zahl).join(' ')} Tm ${kodiereWinAnsi(st.text)} Tj ET Q`);
          continue;
        }
        const name = this.pdf.bild(bild.def);
        const m = mal(t0, [bild.b, 0, 0, -bild.h, xs + bild.links, yb + bild.oben + bild.h]);
        this.aus(`q ${farbe} ${m.map(zahl).join(' ')} cm /${name} Do Q`);
      }
    }
    x0 = 0;
  }

  fillText(text, x, y) { this.text(text, x, y, false); }
  strokeText(text, x, y) { this.text(text, x, y, true); }

  // MARK: Bilder

  drawImage(img, ...a) {
    if (!img) return;
    const iw = img.naturalWidth || img.videoWidth || img.width || 0, ih = img.naturalHeight || img.videoHeight || img.height || 0;
    if (!(iw > 0) || !(ih > 0)) return;
    let sx = 0, sy = 0, sw = iw, sh = ih, dx, dy, dw, dh;
    if (a.length === 2) { [dx, dy] = a; dw = iw; dh = ih; }
    else if (a.length === 4) { [dx, dy, dw, dh] = a; }
    else if (a.length === 8) { [sx, sy, sw, sh, dx, dy, dw, dh] = a; }
    else { this.melde('drawImage mit ' + (a.length + 1) + ' Argumenten'); return; }
    if (![sx, sy, sw, sh, dx, dy, dw, dh].every(Number.isFinite) || !sw || !sh || !dw || !dh) return;
    let name = this.bildNamen.get(img);
    if (!name) {
      name = this.pdf.bild({ ausstehend: img });
      this.bildNamen.set(img, name);
    }
    const kx = dw / sw, ky = dh / sh;
    const X0 = dx - sx * kx, Y0 = dy - sy * ky, W = iw * kx, H = ih * ky;
    const m = mal(this.gesamt(), [W, 0, 0, -H, X0, Y0 + H]);
    let s = 'q';
    const a1 = this.z.globalAlpha;
    if (a1 <= 0.001) return;
    if (a1 < 0.999) s += ` /${this.pdf.zustand(1, a1)} gs`;
    const ganz = sx <= 0 && sy <= 0 && sx + sw >= iw && sy + sh >= ih;
    if (!ganz) {
      const e = [[dx, dy], [dx + dw, dy], [dx + dw, dy + dh], [dx, dy + dh]].map(([x, y]) => this.punkt(x, y));
      s += `\n${zahl(e[0][0])} ${zahl(e[0][1])} m ${e.slice(1).map((p) => `${zahl(p[0])} ${zahl(p[1])} l`).join(' ')} h W n`;
    }
    s += `\n${m.map(zahl).join(' ')} cm /${name} Do Q`;
    this.aus(s);
  }

  // Verläufe und Muster: Ersatz, der die Rasterseite verlangt
  createLinearGradient() { this.melde('Verlauf'); return { addColorStop() {} }; }
  createRadialGradient() { this.melde('Verlauf'); return { addColorStop() {} }; }
  createConicGradient() { this.melde('Verlauf'); return { addColorStop() {} }; }
  createPattern() { this.melde('Muster'); return {}; }
}

/// Aufzeichnungs-Kontext für eine Seite; unbekannte Befehle und Eigenschaften setzen brauchtRaster
export function pdfKontext(pdf, seite, opt = {}) {
  const ziel = new Aufzeichner(pdf, seite, opt);
  return new Proxy(ziel, {
    get(t, p) {
      if (p in t) {
        const v = t[p];
        return typeof v === 'function' ? v.bind(t) : v;
      }
      if (typeof p === 'symbol' || p === 'then' || p === 'toJSON') return undefined;
      t.melde('unbekannt: ' + String(p));
      return () => undefined;
    },
    set(t, p, v) {
      if (p in t) { t[p] = v; return true; }
      t.melde('unbekannte Eigenschaft: ' + String(p));
      return true;
    },
  });
}

// MARK: ganzes Dokument als PDF (im Browser)

const PT_PRO_MM = 72 / 25.4;
const PT_PRO_CSS = 0.75;          // 1 CSS-Pixel = 1/96 Zoll
const GERAET = 2;                 // Gerätepixel je CSS-Pixel im PDF (wie ein Retina-Bildschirm)
const RASTER_DPI = 200;           // Auflösung einer Seite, die als Bild eingebettet werden muss
const TEXT_DPI = 600;             // Auflösung der Zeichen ohne WinAnsi-Platz
export const FORMATE = { a4hoch: [210, 297], a4quer: [297, 210] };

/// Schrift mit dem Faktor f vergrößern („600 5px Arial“ → „600 500px Arial“)
export function skaliereSchrift(font, f) {
  return String(font).replace(/(\d*\.?\d+)px/, (_, g) => (parseFloat(g) * f) + 'px');
}

/// Lage einer Tafelseite auf einem PDF-Blatt: { breite, hoehe (pt), flaeche: [x, y, b, h] (pt, von links oben),
/// bereich (mm der Tafel), massstab (CSS-Pixel je mm), nummer: [x, y] (pt von links unten) | null }
export function blattLage(grenzen, { format = 'a4hoch', rand = 10, seitenzahl = true } = {}) {
  const gb = Math.max(1, grenzen[2] - grenzen[0]), gh = Math.max(1, grenzen[3] - grenzen[1]);
  const fuss = seitenzahl ? Math.max(0, 8 - rand) : 0;     // Platz für die Seitenzahl unter der Fläche
  let breite, hoehe, k;
  if (FORMATE[format]) {
    [breite, hoehe] = FORMATE[format].map((v) => v * PT_PRO_MM);
    const fb = breite - 2 * rand * PT_PRO_MM, fh = hoehe - (2 * rand + fuss) * PT_PRO_MM;
    k = Math.min(fb / gb, fh / gh, PT_PRO_MM);               // höchstens Echtgröße
  } else {
    k = Math.min(PT_PRO_MM, 14000 / Math.max(gb, gh));       // passend: Echtgröße, höchstens ~5 m
    breite = gb * k + 2 * rand * PT_PRO_MM;
    hoehe = gh * k + (2 * rand + fuss) * PT_PRO_MM;
  }
  const flaeche = [rand * PT_PRO_MM, rand * PT_PRO_MM, breite - 2 * rand * PT_PRO_MM, hoehe - (2 * rand + fuss) * PT_PRO_MM];
  // Tafelbereich, der die ganze Fläche füllt (Inhalt mittig)
  const wb = flaeche[2] / k, wh = flaeche[3] / k;
  const mx = (grenzen[0] + grenzen[2]) / 2, my = (grenzen[1] + grenzen[3]) / 2;
  const bereich = [mx - wb / 2, my - wh / 2, mx + wb / 2, my + wh / 2];
  const nummer = seitenzahl ? [breite / 2, Math.max(4, (rand + fuss) / 2) * PT_PRO_MM - 3] : null;
  return { breite, hoehe, flaeche, bereich, massstab: k / PT_PRO_CSS, k, nummer };
}

function base64Bytes(b64) {
  const s = atob(b64);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

/// JPEG-Kopf lesen: { breite, hoehe, komponenten } oder null
export function jpegInfo(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let p = 2;
  while (p + 9 < b.length) {
    if (b[p] !== 0xff) { p++; continue; }
    const marke = b[p + 1];
    if (marke === 0xd8 || marke === 0x01 || (marke >= 0xd0 && marke <= 0xd7)) { p += 2; continue; }
    const len = (b[p + 2] << 8) | b[p + 3];
    if ((marke >= 0xc0 && marke <= 0xcf) && marke !== 0xc4 && marke !== 0xc8 && marke !== 0xcc) {
      return { hoehe: (b[p + 5] << 8) | b[p + 6], breite: (b[p + 7] << 8) | b[p + 8], komponenten: b[p + 9] };
    }
    p += 2 + len;
  }
  return null;
}

/// zlib-Kompression über CompressionStream, wenn der Browser sie kennt (sonst null)
export function presser() {
  if (typeof CompressionStream !== 'function' || typeof Response !== 'function') return null;
  return async (bytes) => {
    const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  };
}

/// Bild → Bilddaten fürs PDF (JPEG direkt, sonst RGB mit Flate und weicher Maske bei Transparenz)
async function bildDef(img, quelle, pressen) {
  if (quelle && /^data:image\/jpeg;base64,/i.test(quelle)) {
    const daten = base64Bytes(quelle.slice(quelle.indexOf(',') + 1));
    const info = jpegInfo(daten);
    if (info && (info.komponenten === 3 || info.komponenten === 1)) {
      return { breite: info.breite, hoehe: info.hoehe, farbraum: info.komponenten === 1 ? 'DeviceGray' : 'DeviceRGB', bits: 8, filter: 'DCTDecode', daten };
    }
  }
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const f = Math.min(1, 4096 / Math.max(iw, ih));
  const b = Math.max(1, Math.round(iw * f)), h = Math.max(1, Math.round(ih * f));
  const c = document.createElement('canvas');
  c.width = b;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, b, h);
  const px = ctx.getImageData(0, 0, b, h).data;
  let transparent = false;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { transparent = true; break; }
  if (!pressen && !transparent) {
    const daten = base64Bytes(c.toDataURL('image/jpeg', 0.92).split(',')[1]);
    return { breite: b, hoehe: h, farbraum: 'DeviceRGB', bits: 8, filter: 'DCTDecode', daten };
  }
  const rgb = new Uint8Array(b * h * 3);
  const alpha = transparent ? new Uint8Array(b * h) : null;
  for (let i = 0, j = 0, n = 0; i < px.length; i += 4, j += 3, n++) {
    rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2];
    if (alpha) alpha[n] = px[i + 3];
  }
  const def = { breite: b, hoehe: h, farbraum: 'DeviceRGB', bits: 8, filter: pressen ? 'FlateDecode' : null, daten: pressen ? await pressen(rgb) : rgb };
  if (alpha) def.maske = { breite: b, hoehe: h, farbraum: 'DeviceGray', bits: 8, filter: pressen ? 'FlateDecode' : null, daten: pressen ? await pressen(alpha) : alpha };
  return def;
}

/// Hilfen, die echte Schriftmaße aus einer Leinwand holen (Layout wie am Bildschirm).
/// Gemessen wird immer mit der tatsächlich verwendeten Schriftangabe (z. B. 3,5px in Weltkoordinaten): Die
/// Systemschrift hat optische Größen und läuft bei kleinen Nenngrößen bis zu 18 % breiter als bei großen. Der
/// Browser richtet sich dabei nach der Nenngröße, nicht nach der Transformation – also auch die Messung.
function messHilfen() {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const mc = c.getContext('2d');
  const F = 100;               // nur für Helvetica (ohne optische Größen)
  const grundCache = new Map();
  const hoeheCache = new Map();
  return {
    messen(font, text) {
      mc.font = font;
      mc.textBaseline = 'alphabetic';
      mc.textAlign = 'start';
      const m = mc.measureText(text);
      return {
        width: m.width,
        actualBoundingBoxAscent: m.actualBoundingBoxAscent || 0,
        actualBoundingBoxDescent: m.actualBoundingBoxDescent || 0,
        actualBoundingBoxLeft: m.actualBoundingBoxLeft || 0,
        actualBoundingBoxRight: m.actualBoundingBoxRight || m.width,
        fontBoundingBoxAscent: m.fontBoundingBoxAscent || 0,
        fontBoundingBoxDescent: m.fontBoundingBoxDescent || 0,
      };
    },
    /// Breite (Zahl) bzw. mit tinte = true { breite, links, rechts } der Helvetica bei der Größe groesse
    helvetica(groesse, art, text, tinte = false) {
      mc.font = `${helveticaStil(art)}${groesse * F}px Helvetica, Arial, sans-serif`;
      mc.textBaseline = 'alphabetic';
      mc.textAlign = 'start';
      const m = mc.measureText(text);
      if (!tinte) return m.width / F;
      return { breite: m.width / F, links: (m.actualBoundingBoxLeft || 0) / F, rechts: (m.actualBoundingBoxRight || m.width) / F };
    },
    /// Verhältnis der Versalhöhe am Bildschirm zu der von Helvetica (für die senkrechte Streckung im PDF)
    versal(font, art) {
      const schluessel = font + '|' + art;
      if (hoeheCache.has(schluessel)) return hoeheCache.get(schluessel);
      mc.textBaseline = 'alphabetic';
      mc.font = font;
      const g = leseSchrift(font).groesse;
      const schirm = mc.measureText('HEX').actualBoundingBoxAscent / g;
      mc.font = `${helveticaStil(art)}${F}px Helvetica, Arial, sans-serif`;
      const helv = mc.measureText('HEX').actualBoundingBoxAscent / F;
      const v = schirm > 0 && helv > 0 ? Math.max(0.7, Math.min(1.4, schirm / helv)) : 1;
      hoeheCache.set(schluessel, v);
      return v;
    },
    grundlinie(font, baseline) {
      const schluessel = font + '|' + baseline;
      if (grundCache.has(schluessel)) return grundCache.get(schluessel);
      mc.font = font;
      mc.textBaseline = 'alphabetic';
      const a1 = mc.measureText('Hg').actualBoundingBoxAscent;
      mc.textBaseline = baseline;
      const a2 = mc.measureText('Hg').actualBoundingBoxAscent;
      mc.textBaseline = 'alphabetic';
      const d = a1 - a2;
      grundCache.set(schluessel, d);
      return d;
    },
    farbeAufloesen(css) {
      mc.fillStyle = '#000000';
      mc.fillStyle = css;
      return mc.fillStyle;
    },
    /// Text als 1-Bit-Bildmaske (0 = malen), Kasten in Kontexteinheiten relativ zur Grundlinie. Gezeichnet wird
    /// mit der Original-Schriftangabe unter einer Vergrößerung (gleiche optische Größe wie am Bildschirm).
    textBild(text, font, groessePt) {
      const { groesse } = leseSchrift(font);
      const fontPx = Math.max(24, Math.min(400, groessePt * TEXT_DPI / 72));
      const s = fontPx / groesse;
      const cv = document.createElement('canvas');
      const tc = cv.getContext('2d');
      tc.font = font;
      tc.textBaseline = 'alphabetic';
      const m = tc.measureText(text);
      const pad = 2;
      const links = Math.ceil((m.actualBoundingBoxLeft || 0) * s), rechts = Math.ceil((m.actualBoundingBoxRight || m.width) * s);
      const auf = Math.ceil((m.actualBoundingBoxAscent || groesse * 0.8) * s), ab = Math.ceil((m.actualBoundingBoxDescent || groesse * 0.2) * s);
      const b = Math.max(1, links + rechts + 2 * pad), h = Math.max(1, auf + ab + 2 * pad);
      cv.width = b;
      cv.height = h;
      tc.setTransform(s, 0, 0, s, pad + links, pad + auf);
      tc.font = font;
      tc.textBaseline = 'alphabetic';
      tc.fillStyle = '#000';
      tc.fillText(text, 0, 0);
      const px = tc.getImageData(0, 0, b, h).data;
      const zeile = Math.ceil(b / 8);
      const daten = new Uint8Array(zeile * h).fill(0xff);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < b; x++) {
          if (px[(y * b + x) * 4 + 3] >= 128) daten[y * zeile + (x >> 3)] &= ~(0x80 >> (x & 7));
        }
      }
      return {
        def: { breite: b, hoehe: h, bildmaske: true, daten },
        links: -(links + pad) / s, oben: -(auf + pad) / s, b: b / s, h: h / s,
      };
    },
  };
}

function helveticaStil(art) {
  return (art === 'kursiv' || art === 'fettkursiv' ? 'italic ' : '') + (art === 'fett' || art === 'fettkursiv' ? 'bold ' : '');
}

/// PDF aller (oder der gewählten) Seiten. opt: { format, rand (mm), seitenzahl, seiten: [Index], papier, raster }
/// Liefert { blob, bytes, seiten, gerastert: [{ seite, gruende }] }
export async function pdfErzeugen(k, opt = {}) {
  const { PdfDokument } = await import('./pdf.js');
  const { zeichneBereich, inhaltsGrenzen, bilderBereit, leinwand } = await import('./png.js');
  const { dataUrlVon } = await import('../speicher/bilder.js');
  const dok = k.zustand.dok;
  const indizes = (opt.seiten && opt.seiten.length ? opt.seiten : dok.seiten.map((s, i) => i)).filter((i) => dok.seiten[i]);
  const seiten = indizes.map((i) => dok.seiten[i]);
  const pdf = new PdfDokument({ titel: dok.titel || '', erzeuger: 'Geotafel ' + (k.version || '') });
  await bilderBereit(seiten);
  const hilfe = messHilfen();
  const pressen = presser();
  const gerastert = [];
  const papier = opt.papier !== false, raster = papier && opt.raster !== false;
  const palette = k.einstellungen.palette;
  for (let n = 0; n < seiten.length; n++) {
    const seite = seiten[n];
    const lage = blattLage(inhaltsGrenzen(seite, opt.format === 'passend' ? 10 : 5), opt);
    const blatt = pdf.neueSeite(lage.breite, lage.hoehe);
    const [fx, fy, fb, fh] = lage.flaeche;
    const s = PT_PRO_CSS / GERAET;
    const basis = [s, 0, 0, -s, fx, lage.hoehe - fy];
    blatt.inhalt.push(`q ${zahl(fx)} ${zahl(lage.hoehe - fy - fh)} ${zahl(fb)} ${zahl(fh)} re W n`);
    const ctx = pdfKontext(pdf, blatt, { basis, ...hilfe, breite: fb / s, hoehe: fh / s });
    zeichneBereich(ctx, seite, { bereich: lage.bereich, massstab: lage.massstab, faktor: GERAET, papier, raster, palette });
    if (ctx.brauchtRaster) {
      // Seite als Bild: nichts stillschweigend weglassen
      gerastert.push({ seite: indizes[n], gruende: ctx.gruende.slice() });
      blatt.inhalt.length = 0;
      blatt.inhalt.push(`q ${zahl(fx)} ${zahl(lage.hoehe - fy - fh)} ${zahl(fb)} ${zahl(fh)} re W n`);
      const c = leinwand(seite, lage.bereich, lage.massstab, (RASTER_DPI / 72) * PT_PRO_CSS, { papier, raster, palette });
      const daten = base64Bytes(c.toDataURL('image/jpeg', 0.92).split(',')[1]);
      const name = pdf.bild({ breite: c.width, hoehe: c.height, farbraum: 'DeviceRGB', bits: 8, filter: 'DCTDecode', daten });
      blatt.inhalt.push(`${zahl(fb)} 0 0 ${zahl(fh)} ${zahl(fx)} ${zahl(lage.hoehe - fy - fh)} cm /${name} Do`);
    }
    blatt.inhalt.push('Q');
    if (lage.nummer) {
      const text = `${n + 1} / ${seiten.length}`;
      const w = hilfe.helvetica(9, 'normal', text);
      blatt.inhalt.push(`q 0.45 g BT /${pdf.schrift('normal')} 9 Tf ${zahl(lage.nummer[0] - w / 2)} ${zahl(lage.nummer[1])} Td ${kodiereWinAnsi(text)} Tj ET Q`);
    }
  }
  // Bilder der Tafel umwandeln (JPEG direkt, sonst RGB + Maske)
  for (const b of pdf.bilder) {
    if (b.def && b.def.ausstehend) {
      const img = b.def.ausstehend;
      b.def = await bildDef(img, dataUrlVon(img), pressen);
    }
  }
  const bytes = await pdf.bytes({ pressen });
  return { blob: new Blob([bytes], { type: 'application/pdf' }), bytes, seiten: seiten.length, gerastert };
}
