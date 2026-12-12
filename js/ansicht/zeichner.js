// zeichner.js – Darstellung in drei Ebenen (Canvas 2D): Grund (Tafelfarbe, Raster), Inhalt (alle Objekte,
// zwischengespeichert) und Aktiv (entstehender Strich, Instrumente, Markierungen).
// Objekttypen melden ihre Zeichenfunktion mit registriereZeichner(typ, fn(ctx, o, u)) an. Der Kontext steht dabei
// in Weltkoordinaten (mm). Erlaubt sind nur die üblichen Pfad-, Text- und Transformationsbefehle des Canvas –
// dieselben Funktionen zeichnen auch Miniaturen und den Export.
// u (Umgebung): { massstab (Pixel je mm), tafel, dunkel, farbe(name) → CSS-Farbe, sicht [x0,y0,x1,y1], export }
import { grenzen, schneiden, gesamtGrenzen, unbegrenzt } from '../modell/objekte.js';
import { farbe, tafel } from './stile.js';
import { zeichneRaster } from './raster.js';

const zeichner = new Map();

export function registriereZeichner(typ, fn) {
  zeichner.set(typ, fn);
}

export function umgebung(tafelName, palette, massstab, sicht = null, exportieren = false) {
  return {
    massstab,
    tafel: tafelName,
    dunkel: tafel(tafelName).dunkel,
    farbe: (name) => farbe(name, tafelName, palette),
    sicht,
    export: exportieren,
  };
}

// Konstruktionsablauf abspielen: nur die ersten n Objekte einer Seite zeigen (reine Ansicht, das Dokument bleibt)
let ablauf = null;      // { seite: id, n }
export function setzeAblauf(wert) { ablauf = wert && Number.isFinite(wert.n) ? { seite: wert.seite, n: Math.max(0, Math.floor(wert.n)) } : null; }
export function ablaufStand() { return ablauf ? { ...ablauf } : null; }
function sichtbare(s) { return ablauf && ablauf.seite === s.id ? s.objekte.slice(0, ablauf.n) : s.objekte; }

/// zeichnet Objekte in den Kontext (Weltkoordinaten): zuerst Textmarker, dann alles andere in Reihenfolge
export function zeichneObjekte(ctx, objekte, u) {
  for (let lauf = 0; lauf < 2; lauf++) {
    for (const o of objekte) {
      if (o.versteckt || (lauf === 0) !== !!o.marker) continue;
      if (u.sicht && !unbegrenzt(o) && !schneiden(grenzen(o), u.sicht)) continue;
      zeichneObjekt(ctx, o, u);
    }
  }
}

export function zeichneObjekt(ctx, o, u) {
  const fn = zeichner.get(o.typ);
  if (!fn) return;
  ctx.save();
  if (o.stil && typeof o.stil.deckkraft === 'number') ctx.globalAlpha *= o.stil.deckkraft;
  // Beamer-Modus: am Bildschirm dickere Linien (nicht im Export, das Dokument bleibt unverändert)
  const f = u.linienFaktor;
  if (f && f !== 1 && o.stil && typeof o.stil.staerke === 'number') o = { ...o, stil: { ...o.stil, staerke: o.stil.staerke * f } };
  fn(ctx, o, u);
  // Zusätze, die an vielen Typen hängen können (Pfeilenden, Beschriftung am Objekt)
  for (const n of ['pfeile', 'beschriftung']) if (o[n]) { const z = zeichner.get(n); if (z) z(ctx, o, u); }
  ctx.restore();
}

/// Ausschnitt, der den Inhalt einer Seite zeigt (mindestens ein Blatt von 200 mm × 140 mm)
export function seitenAusschnitt(seite) {
  const g = gesamtGrenzen(seite.objekte) || [0, 0, 200, 140];
  const b = Math.max(200, g[2] - g[0]), h = Math.max(140, g[3] - g[1]);
  const mx = (g[0] + g[2]) / 2, my = (g[1] + g[3]) / 2;
  return [mx - b / 2 - 8, my - h / 2 - 8, mx + b / 2 + 8, my + h / 2 + 8];
}

/// zeichnet eine ganze Seite in einen Kontext der Größe breite × hoehe (Pixel) – für Miniaturen und Export.
/// opt: { palette, ausschnitt [x0,y0,x1,y1], raster (Standard true), export }
export function zeichneSeite(ctx, seite, breite, hoehe, opt = {}) {
  const a = opt.ausschnitt || seitenAusschnitt(seite);
  const m = Math.min(breite / (a[2] - a[0]), hoehe / (a[3] - a[1]));
  const x = a[0] - (breite / m - (a[2] - a[0])) / 2;
  const y = a[1] - (hoehe / m - (a[3] - a[1])) / 2;
  ctx.save();
  ctx.fillStyle = tafel(seite.tafel).grund;
  ctx.fillRect(0, 0, breite, hoehe);
  if (opt.raster !== false) zeichneRaster(ctx, seite, { x, y, massstab: m, breite, hoehe });
  ctx.setTransform(m, 0, 0, m, -x * m, -y * m);
  const u = umgebung(seite.tafel, opt.palette, m, [x, y, x + breite / m, y + hoehe / m], !!opt.export);
  zeichneObjekte(ctx, seite.objekte, u);
  ctx.restore();
}

export class Zeichner {
  /// k: { kamera, seite: () → Seite, palette: () → Name }
  constructor(behaelter, k) {
    this.k = k;
    this.behaelter = behaelter;
    this.ebenen = {};
    for (const name of ['grund', 'inhalt', 'aktiv']) {
      const c = document.createElement('canvas');
      c.className = 'ebene ebene-' + name;
      c.setAttribute('aria-hidden', 'true');
      behaelter.appendChild(c);
      this.ebenen[name] = { canvas: c, ctx: c.getContext('2d', { desynchronized: name === 'aktiv' }) };
    }
    this.aktiv = [];              // Zeichenfunktionen der aktiven Ebene: fn(ctx, u), ctx in CSS-Pixeln
    this.aktivOben = [];          // dasselbe, aber über allem (Fang-Markierung, Live-Maße)
    this.schmutz = { grund: true, inhalt: true, aktiv: true };
    this.rahmen = 0;
    this.dauer = 0;               // Dauer des letzten vollständigen Zeichnens der Inhaltsebene (ms)
    this.bild = null;             // Kamera, mit der die Inhaltsebene gezeichnet wurde
    this.nachzug = 0;
    this.bereich = null;          // Weltgrenzen eines Teilbereichs, der neu gezeichnet werden soll
    this.breite = 1;
    this.hoehe = 1;
    this.dpr = 1;
    new ResizeObserver(() => this.passeAn()).observe(behaelter);
    this.passeAn();
  }

  passeAn() {
    const dpr = window.devicePixelRatio || 1;
    const b = Math.max(1, this.behaelter.clientWidth), h = Math.max(1, this.behaelter.clientHeight);
    this.breite = b;
    this.hoehe = h;
    this.dpr = dpr;
    for (const e of Object.values(this.ebenen)) {
      e.canvas.width = Math.round(b * dpr);
      e.canvas.height = Math.round(h * dpr);
      e.canvas.style.width = b + 'px';
      e.canvas.style.height = h + 'px';
    }
    this.plane('alles');
  }

  /// merkt einen Teil der Inhaltsebene (Weltgrenzen [x0, y0, x1, y1]) zum Neuzeichnen vor – für kleine Änderungen
  /// bei viel Inhalt (Radieren, neuer Strich); mehrere Bereiche eines Bildes werden zusammengefasst
  planeBereich(g) {
    if (this.schmutz.inhalt || this.ebenen.inhalt.canvas.style.transform) { this.plane('inhalt'); return; }
    const b = this.bereich;
    this.bereich = b ? [Math.min(b[0], g[0]), Math.min(b[1], g[1]), Math.max(b[2], g[2]), Math.max(b[3], g[3])] : g.slice();
    if (!this.rahmen) this.rahmen = requestAnimationFrame(() => { this.rahmen = 0; this.rendern(); });
  }

  /// merkt eine Ebene ('grund' | 'inhalt' | 'aktiv' | 'alles') zum Neuzeichnen vor
  plane(was = 'alles') {
    if (was === 'alles') { this.schmutz.grund = this.schmutz.inhalt = this.schmutz.aktiv = true; }
    else this.schmutz[was] = true;
    if (!this.rahmen) this.rahmen = requestAnimationFrame(() => { this.rahmen = 0; this.rendern(); });
  }

  /// Die Kamera hat sich bewegt: Bei viel Inhalt wird das fertige Bild der Inhaltsebene nur verschoben und
  /// skaliert; scharf neu gezeichnet wird, sobald die Bewegung kurz ruht.
  kameraBewegt() {
    this.schmutz.grund = this.schmutz.aktiv = true;
    if ((this.dauer > 4 || this.k.seite().objekte.length > 400) && this.bild) {
      const c = this.k.kamera, b = this.bild;
      const f = c.massstab / b.m;
      const tx = (b.x - c.x) * c.massstab, ty = (b.y - c.y) * c.massstab;
      const st = this.ebenen.inhalt.canvas.style;
      st.transformOrigin = '0 0';
      st.transform = `translate(${tx}px, ${ty}px) scale(${f})`;
      clearTimeout(this.nachzug);
      this.nachzug = setTimeout(() => this.plane('inhalt'), 140);
    } else {
      this.schmutz.inhalt = true;
    }
    if (!this.rahmen) this.rahmen = requestAnimationFrame(() => { this.rahmen = 0; this.rendern(); });
  }

  umgebung() {
    const s = this.k.seite();
    const c = this.k.kamera;
    const u = umgebung(s.tafel, this.k.palette(), c.massstab, c.sicht(this.breite, this.hoehe));
    u.inWelt = (ctx) => this.inWelt(ctx);
    u.breite = this.breite;
    u.hoehe = this.hoehe;
    u.linienFaktor = this.beamer() ? 1.5 : 1;
    return u;
  }

  /// stellt den Kontext auf Weltkoordinaten (mm)
  /// Beamer-Modus an? (fehlt die Angabe, z. B. in Tests: nein)
  beamer() { return !!(this.k.beamer && this.k.beamer()); }

  inWelt(ctx) {
    const c = this.k.kamera, f = c.massstab * this.dpr;
    ctx.setTransform(f, 0, 0, f, -c.x * f, -c.y * f);
  }

  rendern() {
    const s = this.k.seite();
    const c = this.k.kamera;
    const dpr = this.dpr;
    if (this.schmutz.grund) {
      this.schmutz.grund = false;
      const ctx = this.ebenen.grund.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = tafel(s.tafel).grund;
      ctx.fillRect(0, 0, this.breite, this.hoehe);
      zeichneRaster(ctx, s, { x: c.x, y: c.y, massstab: c.massstab, breite: this.breite, hoehe: this.hoehe, beamer: this.beamer() });
    }
    if (this.bereich && !this.schmutz.inhalt) {
      // nur den geänderten Bereich neu zeichnen (auf ganze Gerätepixel gerundet, mit etwas Rand)
      const g = this.bereich, e = this.ebenen.inhalt, f = c.massstab * dpr;
      const x0 = Math.floor((g[0] - c.x) * f) - 3, y0 = Math.floor((g[1] - c.y) * f) - 3;
      const x1 = Math.ceil((g[2] - c.x) * f) + 3, y1 = Math.ceil((g[3] - c.y) * f) + 3;
      e.ctx.save();
      e.ctx.setTransform(1, 0, 0, 1, 0, 0);
      e.ctx.beginPath();
      e.ctx.rect(x0, y0, x1 - x0, y1 - y0);
      e.ctx.clip();
      e.ctx.clearRect(x0, y0, x1 - x0, y1 - y0);
      this.inWelt(e.ctx);
      const u = this.umgebung();
      u.sicht = [x0 / f + c.x, y0 / f + c.y, x1 / f + c.x, y1 / f + c.y];
      zeichneObjekte(e.ctx, sichtbare(s), u);
      e.ctx.restore();
    }
    this.bereich = null;
    if (this.schmutz.inhalt) {
      this.schmutz.inhalt = false;
      const t0 = performance.now();
      const e = this.ebenen.inhalt;
      e.ctx.setTransform(1, 0, 0, 1, 0, 0);
      e.ctx.clearRect(0, 0, e.canvas.width, e.canvas.height);
      this.inWelt(e.ctx);
      zeichneObjekte(e.ctx, sichtbare(s), this.umgebung());
      e.canvas.style.transform = '';
      clearTimeout(this.nachzug);
      this.bild = { x: c.x, y: c.y, m: c.massstab };
      this.dauer = performance.now() - t0;
    }
    if (this.schmutz.aktiv) {
      this.schmutz.aktiv = false;
      const e = this.ebenen.aktiv;
      e.ctx.setTransform(1, 0, 0, 1, 0, 0);
      e.ctx.clearRect(0, 0, e.canvas.width, e.canvas.height);
      const u = this.umgebung();
      for (const fn of this.aktiv.concat(this.aktivOben)) {
        e.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        e.ctx.save();
        try { fn(e.ctx, u); } catch (err) { console.error(err); }
        e.ctx.restore();
      }
    }
  }

  /// zeichnet ein eben hinzugefügtes, oben liegendes Objekt direkt auf die Inhaltsebene (ohne alles neu zu zeichnen)
  ergaenze(o) {
    if (this.schmutz.inhalt || o.marker || this.ebenen.inhalt.canvas.style.transform) { this.plane('inhalt'); return; }
    const ctx = this.ebenen.inhalt.ctx;
    this.inWelt(ctx);
    zeichneObjekt(ctx, o, this.umgebung());
  }
}
