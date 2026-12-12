// zirkel.js – der Zirkel (F5): Nadel, Bleistiftschenkel, Gelenk und Griff, gestrichelte Radiuslinie mit Anzeige
// „r = 4,3 cm“. Zustand { sichtbar, x, y (Nadelspitze, mm), winkel (Richtung Nadel → Stiftspitze in Grad),
// radius (mm), radiusGesperrt, gesperrt }.
//   Nadel ziehen       → der ganze Zirkel wandert, die Nadel rastet ein (Punkte, Schnittpunkte, Mitten, Raster);
//                        der Radius bleibt dabei immer unverändert (Abtragen).
//   Bleistiftschenkel  → Radius und Richtung; rastet auf Punkten ein (Strecke abgreifen), sonst auf ganze mm.
//                        Mit gesperrtem Radius dreht das Ziehen den Zirkel nur.
//   Griff drehen       → Kreisbogen im Stil des Stifts (ab 360° ein Kreis); beim Loslassen eine Operation.
//   Radiusanzeige      → Tipp öffnet die Eingabe des Radius; das Schloss daneben sperrt den Radius.
//   Zwei Finger        → verschieben und um die Nadel drehen, ohne zu zeichnen.
//   Tasten + / −       → Radius um 1 mm.
// Gezeichnete Bögen und Kreise sind gewöhnliche Objekte; ihre Schnittpunkte fängt kern/fang.js.
import { registriereInstrument, zuWelt, zuLokal, normiere, instrumentKontext } from './basis.js';
import {
  RADIUS_STANDARD, RADIUS_MIN, RADIUS_MAX, SCHENKEL, zirkelLage, zirkelTreffer, neueDrehung, drehe,
  ueberstrichen, bogenAusDrehung, begrenzeRadius, rasteRadius,
} from '../kern/zirkel.js';
import { TAU } from '../kern/geometrie.js';
import { neueId } from '../modell/objekte.js';
import { zeichneBogen, zeichneKreis } from '../ansicht/zeichner-geo.js';
import { laengeCm, winkelGrad, zahl, liesZahl } from '../kern/zahlformat.js';
import { symbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';

const ID = 'zirkel';
const GRAD = 180 / Math.PI;
const STIFT_STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const NADEL_ARTEN = new Set(['punkt', 'ende', 'schnitt', 'mitte', 'zentrum', 'raster']);
const STIFT_ARTEN = new Set(['punkt', 'ende', 'schnitt', 'mitte', 'zentrum']);
const TIPP_PX = 10;

let vorschau = null;          // { w0, d } während des Zeichnens am Griff
let aktiv = null;             // 'nadel' | 'stift' | 'griff' – hervorgehobener Teil während des Ziehens
const breiten = new Map();    // gemessene Breite der Radiusanzeige (px) je Text und Schriftgröße
let eingabe = null;           // offenes Eingabefeld des Radius

// ---------- Aufbau ----------

function radiusText(k, r) {
  const ganz = Math.abs(r - Math.round(r)) < 1e-6;
  return k.t('zirkel.radius', laengeCm(r, ganz ? 1 : 2));
}

/// Maße und Lage aller Teile; Längen in mm (lokal), Bedienelemente der Anzeige in Bildschirmpixeln
function aufbau(z, k) {
  if (!(z.radius > 0)) z.radius = RADIUS_STANDARD;     // alter oder beschädigter Zustand
  const px = 1 / k.kamera.massstab;
  const e = k.einstellungen;
  const ziel = e.beamer ? 64 : 48;
  const griffR = Math.max(7, (ziel / 2 + 3) * px);
  const gelenkR = Math.max(3.5, 10 * px);
  const lage = zirkelLage(z.radius, {
    schenkel: SCHENKEL * (e.instrumentGroesse === 'gross' ? 1.3 : 1),
    griffAbstand: griffR + gelenkR * 0.6,
  });
  const knopfR = Math.max(4.5, ziel * 0.42 * px);
  const knopfAbst = griffR + knopfR + 10 * px;
  // Radiusanzeige mit Schloss: aufrecht, auf der vom Gelenk abgewandten Seite der Radiuslinie
  const schrift = e.beamer ? 32 : 26;
  const text = radiusText(k, z.radius);
  const bpx = breiten.get(text + '|' + schrift) || (schrift * 0.58 * text.length + 28);
  const hpx = schrift + 20;
  const schlossR = ziel * 0.42;
  const gesamt = bpx + 8 + 2 * schlossR;
  const w = z.winkel / GRAD;
  const ausdehnung = gesamt / 2 * Math.abs(Math.sin(w)) + Math.max(hpx, 2 * schlossR) / 2 * Math.abs(Math.cos(w));
  return {
    px, ziel, griffR, gelenkR, lage, knopfR,
    schliessen: [lage.griff[0] - knopfAbst, lage.griff[1]],
    sperren: [lage.griff[0] + knopfAbst, lage.griff[1]],
    breite: Math.max(5, 15 * px),
    anzeige: { text, schrift, bpx, hpx, schlossR, gesamt, ort: [z.radius / 2, (ausdehnung + 16) * px] },
  };
}

/// Bildschirmort (relativ zur Tafel) eines lokalen Punkts
function schirm(z, k, p) {
  const [x, y] = zuWelt(z, p[0], p[1]);
  return k.kamera.zuSchirm(x, y);
}

const richtung = (z, x, y) => Math.atan2(-(y - z.y), x - z.x);

function setze(k, felder) { k.instrumente.setze(ID, felder); }

// ---------- Darstellung ----------

function farben(u) {
  return u.dunkel
    ? { koerper: '#C3C9D2', kante: '#F2F4F7', stahl: '#E6E9EE', akzent: '#FFD34D', aufAkzent: '#1B1B1B',
      flaeche: 'rgba(22,24,28,0.94)', schrift: '#FFFFFF', holz: '#D9A35B', schatten: 'rgba(0,0,0,0.45)' }
    : { koerper: '#5B626D', kante: '#2B3037', stahl: '#8E959F', akzent: '#E8590C', aufAkzent: '#FFFFFF',
      flaeche: 'rgba(255,255,255,0.96)', schrift: '#111111', holz: '#C98A3E', schatten: 'rgba(0,0,0,0.18)' };
}

/// Viereck von a (Breite b0) nach b (Breite b1)
function schenkelPfad(ctx, a, b, b0, b1) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  ctx.beginPath();
  ctx.moveTo(a[0] + nx * b0 / 2, a[1] + ny * b0 / 2);
  ctx.lineTo(b[0] + nx * b1 / 2, b[1] + ny * b1 / 2);
  ctx.lineTo(b[0] - nx * b1 / 2, b[1] - ny * b1 / 2);
  ctx.lineTo(a[0] - nx * b0 / 2, a[1] - ny * b0 / 2);
  ctx.closePath();
}

/// Punkt auf der Strecke von a nach b im Abstand s von a
function entlang(a, b, s) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [a[0] + dx / l * s, a[1] + dy / l * s];
}

function zeichneSchenkel(ctx, a, f, lage, spitze, laengeSpitze, hervor) {
  const g = lage.gelenk;
  const l = Math.hypot(spitze[0] - g[0], spitze[1] - g[1]);
  const ansatz = entlang(g, spitze, Math.max(0, l - laengeSpitze));
  ctx.fillStyle = f.koerper;
  ctx.strokeStyle = hervor ? f.akzent : f.kante;
  ctx.lineWidth = hervor ? 2.5 * a.px : 1.2 * a.px;
  schenkelPfad(ctx, g, ansatz, a.breite, a.breite * 0.62);
  ctx.fill();
  ctx.stroke();
  // Verlängerungsstück: Fuge im Abstand der Grundlänge
  if (lage.verlaengert && lage.grund < l - laengeSpitze) {
    const p = entlang(g, spitze, lage.grund * 0.82);
    const q = entlang(g, spitze, lage.grund * 0.82 + a.breite * 0.5);
    ctx.lineWidth = 2 * a.px;
    schenkelPfad(ctx, p, q, a.breite * 1.25, a.breite * 1.2);
    ctx.fillStyle = f.kante;
    ctx.fill();
  }
  return ansatz;
}

/// Schloss (geschlossen oder offen), Mitte (0|0), Größe s (Einheiten des Kontexts)
function schlossSymbol(ctx, s, zu, farbe) {
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = s * 0.14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-s * 0.42, -s * 0.05, s * 0.84, s * 0.6, s * 0.1);
  else ctx.rect(-s * 0.42, -s * 0.05, s * 0.84, s * 0.6);
  ctx.fill();
  ctx.beginPath();
  if (zu) ctx.arc(0, -s * 0.05, s * 0.27, Math.PI, 0);
  else ctx.arc(s * 0.32, -s * 0.2, s * 0.27, Math.PI, 0);
  ctx.stroke();
}

/// zeichnet aufrecht (ohne die Drehung des Zirkels) in Bildschirmpixeln um den lokalen Punkt p
function aufrecht(ctx, z, a, p, fn) {
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(z.winkel / GRAD);
  ctx.scale(a.px, a.px);
  fn();
  ctx.restore();
}

function rundKnopf(ctx, z, a, f, p, r, zeichneInhalt, text = '') {
  aufrecht(ctx, z, a, p, () => {
    const rp = r / a.px;
    ctx.beginPath();
    ctx.arc(0, 0, rp, 0, TAU);
    ctx.fillStyle = f.flaeche;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = f.kante;
    ctx.stroke();
    ctx.save();
    zeichneInhalt(rp);
    ctx.restore();
    if (text) {
      // kurze Beschriftung unter dem Knopf (Symbol allein ist ohne Anleitung nicht eindeutig)
      ctx.font = `600 ${Math.max(11, rp * 0.5)}px ${SCHRIFT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = f.flaeche;
      ctx.strokeText(text, 0, rp + 3);
      ctx.fillStyle = f.schrift;
      ctx.fillText(text, 0, rp + 3);
    }
  });
}

function zeichne(ctx, z, u, k) {
  const a = aufbau(z, k);
  const f = farben(u);
  const { lage } = a;
  const r = z.radius;

  // entstehender Bogen (unter dem Zirkel)
  if (vorschau) {
    const st = k.stil('stift', STIFT_STIL);
    const stil = { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' };
    const w = z.winkel / GRAD;
    const b = bogenAusDrehung(vorschau.w0, vorschau.d, 0);
    if (b && b.voll) zeichneKreis(ctx, { mitte: [0, 0], r, stil }, u);
    else if (b) zeichneBogen(ctx, { mitte: [0, 0], r, start: b.start - w, ende: b.ende - w, stil }, u);
  }

  // gestrichelte Radiuslinie
  ctx.save();
  ctx.strokeStyle = f.akzent;
  ctx.lineWidth = 2 * a.px;
  ctx.setLineDash([7 * a.px, 6 * a.px]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.shadowColor = f.schatten;
  ctx.shadowBlur = 6;
  // Nadelschenkel mit Stahlnadel
  const nAnsatz = zeichneSchenkel(ctx, a, f, lage, lage.nadel, Math.max(7, 16 * a.px), aktiv === 'nadel');
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = f.stahl;
  ctx.strokeStyle = f.kante;
  ctx.lineWidth = 0.8 * a.px;
  schenkelPfad(ctx, nAnsatz, lage.nadel, a.breite * 0.32, 0);
  ctx.fill();
  ctx.stroke();
  // Bleistiftschenkel mit Bleistift (Mine in der Farbe des Stifts)
  ctx.shadowColor = f.schatten;
  const sAnsatz = zeichneSchenkel(ctx, a, f, lage, lage.stift, Math.max(9, 22 * a.px), aktiv === 'stift');
  ctx.shadowColor = 'transparent';
  const st = k.stil('stift', STIFT_STIL);
  const minenAnsatz = entlang(sAnsatz, lage.stift, Math.hypot(lage.stift[0] - sAnsatz[0], lage.stift[1] - sAnsatz[1]) * 0.6);
  ctx.fillStyle = f.holz;
  ctx.strokeStyle = f.kante;
  ctx.lineWidth = 0.8 * a.px;
  schenkelPfad(ctx, sAnsatz, minenAnsatz, a.breite * 0.5, a.breite * 0.45);
  ctx.fill();
  ctx.stroke();
  schenkelPfad(ctx, minenAnsatz, lage.stift, a.breite * 0.45, 0);
  ctx.fill();
  ctx.stroke();
  const mine = entlang(minenAnsatz, lage.stift, Math.hypot(lage.stift[0] - minenAnsatz[0], lage.stift[1] - minenAnsatz[1]) * 0.55);
  ctx.fillStyle = u.farbe(st.farbe);
  schenkelPfad(ctx, mine, lage.stift, a.breite * 0.2, 0);
  ctx.fill();
  // Klemmen an den Schenkelenden
  ctx.fillStyle = f.kante;
  for (const p of [nAnsatz, sAnsatz]) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], a.breite * 0.42, 0, TAU);
    ctx.fill();
  }
  // Stiel vom Gelenk zum Griff
  ctx.fillStyle = f.koerper;
  schenkelPfad(ctx, lage.gelenk, lage.griff, a.breite * 0.55, a.breite * 0.55);
  ctx.fill();
  // Gelenk
  ctx.shadowColor = f.schatten;
  ctx.beginPath();
  ctx.arc(lage.gelenk[0], lage.gelenk[1], a.gelenkR, 0, TAU);
  ctx.fillStyle = f.koerper;
  ctx.fill();
  ctx.strokeStyle = f.kante;
  ctx.lineWidth = 1.5 * a.px;
  ctx.stroke();
  // Griff: runder Knopf mit Drehsymbol
  ctx.beginPath();
  ctx.arc(lage.griff[0], lage.griff[1], a.griffR, 0, TAU);
  ctx.fillStyle = f.akzent;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = (aktiv === 'griff' ? 4 : 2) * a.px;
  ctx.strokeStyle = f.kante;
  ctx.stroke();
  aufrecht(ctx, z, a, lage.griff, () => {
    const s = a.griffR / a.px * 0.55;
    ctx.strokeStyle = f.aufAkzent;
    ctx.fillStyle = f.aufAkzent;
    ctx.lineWidth = Math.max(2.5, s * 0.16);
    ctx.lineCap = 'round';
    for (const grund of [0, Math.PI]) {
      ctx.beginPath();
      ctx.arc(0, 0, s, grund + 0.35, grund + 2.45);
      ctx.stroke();
      const ew = grund + 2.45;
      const ex = Math.cos(ew) * s, ey = Math.sin(ew) * s;
      const tx = -Math.sin(ew), ty = Math.cos(ew);      // Laufrichtung des Bogens
      const nx = Math.cos(ew), ny = Math.sin(ew);
      const p = s * 0.38;
      ctx.beginPath();
      ctx.moveTo(ex + tx * p, ey + ty * p);
      ctx.lineTo(ex + nx * p * 0.8, ey + ny * p * 0.8);
      ctx.lineTo(ex - nx * p * 0.8, ey - ny * p * 0.8);
      ctx.closePath();
      ctx.fill();
    }
  });
  ctx.restore();

  // Nadelspitze und Stiftspitze deutlich markieren
  const ringR = Math.max(1.6, 7 * a.px);
  ctx.strokeStyle = f.akzent;
  ctx.lineWidth = 2 * a.px;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, TAU);
  ctx.moveTo(-ringR * 1.6, 0); ctx.lineTo(-ringR * 0.5, 0);
  ctx.moveTo(0, -ringR * 1.6); ctx.lineTo(0, -ringR * 0.5);
  ctx.moveTo(0, ringR * 0.5); ctx.lineTo(0, ringR * 1.6);
  ctx.stroke();
  ctx.fillStyle = u.farbe(st.farbe);
  ctx.beginPath();
  ctx.arc(r, 0, Math.max(0.5, 2.5 * a.px), 0, TAU);
  ctx.fill();

  // Knöpfe „schließen“ und „sperren“
  rundKnopf(ctx, z, a, f, a.schliessen, a.knopfR, (rp) => {
    const s = rp * 0.42;
    ctx.strokeStyle = f.schrift;
    ctx.lineWidth = Math.max(2.5, rp * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s); ctx.lineTo(s, s);
    ctx.moveTo(s, -s); ctx.lineTo(-s, s);
    ctx.stroke();
  }, k.t('zirkel.knopf.schliessen'));
  rundKnopf(ctx, z, a, f, a.sperren, a.knopfR, (rp) => {
    if (z.gesperrt) {
      ctx.beginPath();
      ctx.arc(0, 0, rp - 1, 0, TAU);
      ctx.fillStyle = f.akzent;
      ctx.fill();
    }
    schlossSymbol(ctx, rp * 1.05, !!z.gesperrt, z.gesperrt ? f.aufAkzent : f.schrift);
  }, k.t(z.gesperrt ? 'zirkel.knopf.geloest' : 'zirkel.knopf.festhalten'));

  // Radiusanzeige „r = 4,3 cm“ mit Schloss, immer aufrecht
  const an = a.anzeige;
  aufrecht(ctx, z, a, an.ort, () => {
    ctx.font = `600 ${an.schrift}px ${SCHRIFT}`;
    const gemessen = ctx.measureText(an.text).width + 28;
    const schluessel = an.text + '|' + an.schrift;
    if (breiten.get(schluessel) !== gemessen) {
      if (breiten.size > 200) breiten.clear();
      breiten.set(schluessel, gemessen);
    }
    const x0 = -an.gesamt / 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x0, -an.hpx / 2, an.bpx, an.hpx, 10);
    else ctx.rect(x0, -an.hpx / 2, an.bpx, an.hpx);
    ctx.fillStyle = f.flaeche;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = f.akzent;
    ctx.stroke();
    ctx.fillStyle = f.schrift;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(an.text, x0 + an.bpx / 2, 1);
    // Schloss des Radius
    const sx = an.gesamt / 2 - an.schlossR;
    ctx.beginPath();
    ctx.arc(sx, 0, an.schlossR, 0, TAU);
    ctx.fillStyle = z.radiusGesperrt ? f.akzent : f.flaeche;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = z.radiusGesperrt ? f.akzent : f.kante;
    ctx.stroke();
    ctx.save();
    ctx.translate(sx, 0);
    schlossSymbol(ctx, an.schlossR * 1.05, !!z.radiusGesperrt, z.radiusGesperrt ? f.aufAkzent : f.schrift);
    ctx.restore();
  });
}

// ---------- Griffe ----------

/// gemeinsame Zwei-Finger-Geste: verschieben und um die Nadel drehen, ohne zu zeichnen
function zweiFinger(z, k, g) {
  if (z.gesperrt) return;
  const m = k.kamera.massstab;
  setze(k, { x: z.x + g.dx / m, y: z.y + g.dy / m, winkel: normiere(z.winkel - g.drehung * GRAD) });
}

function aufraeumen(k) {
  vorschau = null;
  aktiv = null;
  k.fangAus();
  k.massAus();
  k.plane('aktiv');
}

/// Griff für Knöpfe: löst beim Loslassen ohne Bewegung aus
function tippGriff(z, e, k, fn) {
  const sx0 = e.sx, sy0 = e.sy;
  let bewegt = false;
  return {
    art: 'griff',
    zug(e2) { if (Math.hypot(e2.sx - sx0, e2.sy - sy0) > TIPP_PX) bewegt = true; },
    ende() { if (!bewegt) fn(); },
    abbruch() { bewegt = true; },
    geste(g) { bewegt = true; zweiFinger(z, k, g); },
  };
}

/// Nadel (oder Nadelschenkel) ziehen: der ganze Zirkel wandert, der Radius bleibt
function nadelGriff(z, e, k) {
  const ox = e.x - z.x, oy = e.y - z.y;
  let zwei = false;
  aktiv = 'nadel';
  k.plane('aktiv');
  return {
    art: 'griff',
    zug(e2) {
      if (zwei) return;
      const f = k.fangBei(e2.x - ox, e2.y - oy, { finger: e2.art === 'finger', arten: NADEL_ARTEN });
      setze(k, { x: f.x, y: f.y });
    },
    ende() { aufraeumen(k); },
    abbruch() { aufraeumen(k); },
    geste(g) {
      if (!zwei) { zwei = true; aufraeumen(k); }
      zweiFinger(z, k, g);
    },
  };
}

/// Bleistiftschenkel ziehen: Radius und Richtung (mit gesperrtem Radius nur die Richtung)
function radiusGriff(z, e, k) {
  const rho0 = Math.hypot(e.x - z.x, e.y - z.y);
  const phi0 = richtung(z, e.x, e.y);
  const r0 = z.radius, w0 = z.winkel / GRAD;
  let zwei = false;
  aktiv = 'stift';
  k.plane('aktiv');
  return {
    art: 'griff',
    zug(e2) {
      if (zwei) return;
      const rho = Math.hypot(e2.x - z.x, e2.y - z.y);
      if (rho < 1e-6) return;
      let w = w0 + (richtung(z, e2.x, e2.y) - phi0);
      if (z.radiusGesperrt) {
        setze(k, { winkel: normiere(w * GRAD) });
        return;
      }
      let r = begrenzeRadius(r0 + rho - rho0);
      const sx = z.x + r * Math.cos(w), sy = z.y - r * Math.sin(w);
      const f = k.fangBei(sx, sy, { finger: e2.art === 'finger', raster: false, arten: STIFT_ARTEN });
      const df = Math.hypot(f.x - z.x, f.y - z.y);
      if (f.art !== 'frei' && df >= RADIUS_MIN && df <= RADIUS_MAX) {
        r = df;
        w = richtung(z, f.x, f.y);
      } else {
        if (f.art !== 'frei') k.fangAus();
        r = rasteRadius(r, k.einstellungen.mmFang);
      }
      // Richtung ungerundet setzen (normiere rundet auf Hundertstel Grad – beim Abgreifen zu grob)
      setze(k, { radius: r, winkel: ((w * GRAD) % 360 + 360) % 360 });
      k.zeigeMass(radiusText(k, r), z.x + r * Math.cos(w), z.y - r * Math.sin(w));
    },
    ende() { aufraeumen(k); },
    abbruch() { aufraeumen(k); },
    geste(g) {
      if (!zwei) { zwei = true; setze(k, { radius: r0, winkel: w0 * GRAD }); aufraeumen(k); }
      zweiFinger(z, k, g);
    },
  };
}

/// am Griff drehen: zeichnet einen Kreisbogen um die Nadel
function zeichnenGriff(z, e, k) {
  const w0 = z.winkel / GRAD;
  const minAbst = () => 10 / k.kamera.massstab;
  let d = null;
  let zwei = false;
  const folge = (e2) => {
    if (Math.hypot(e2.x - z.x, e2.y - z.y) < minAbst()) return;
    const w = richtung(z, e2.x, e2.y);
    if (!d) { d = neueDrehung(w); vorschau = { w0, d }; return; }
    drehe(d, w);
  };
  aktiv = 'griff';
  folge(e);
  k.plane('aktiv');
  return {
    art: 'griff',
    zug(e2) {
      if (zwei) return;
      const pts = e2.punkte && e2.punkte.length ? e2.punkte : [e2];
      for (const p of pts) folge(p);
      if (!d) return;
      const w = w0 + d.summe;
      setze(k, { winkel: ((w * GRAD) % 360 + 360) % 360 });
      const spanne = Math.min(360, ueberstrichen(d) * GRAD);
      k.zeigeMass(winkelGrad(spanne, 0), z.x + z.radius * Math.cos(w), z.y - z.radius * Math.sin(w));
    },
    ende() {
      const b = !zwei && d ? bogenAusDrehung(w0, d) : null;
      aufraeumen(k);
      if (!b) return;
      const st = k.stil('stift', STIFT_STIL);
      const stil = { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' };
      const mitte = [z.x, z.y];
      const objekt = b.voll
        ? { id: neueId(), typ: 'kreis', mitte, r: z.radius, stil }
        : { id: neueId(), typ: 'bogen', mitte, r: z.radius, start: b.start, ende: b.ende, stil };
      k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt });
    },
    abbruch() { aufraeumen(k); },
    geste(g) {
      if (!zwei) { zwei = true; setze(k, { winkel: w0 * GRAD }); aufraeumen(k); }
      zweiFinger(z, k, g);
    },
  };
}

function griff(z, e, k) {
  const a = aufbau(z, k);
  const finger = e.art === 'finger';
  const mehr = finger ? 1.25 : 1;

  // Radiusanzeige und ihr Schloss (Bildschirmpixel, aufrecht)
  const an = a.anzeige;
  const [ax, ay] = schirm(z, k, an.ort);
  const x0 = ax - an.gesamt / 2;
  const rand = finger ? 6 : 2;
  if (e.sx >= x0 - rand && e.sx <= x0 + an.bpx + rand && Math.abs(e.sy - ay) <= an.hpx / 2 + rand) {
    return tippGriff(z, e, k, () => oeffneEingabe(z, k));
  }
  if (Math.hypot(e.sx - (ax + an.gesamt / 2 - an.schlossR), e.sy - ay) <= an.schlossR + rand) {
    return tippGriff(z, e, k, () => setze(k, { radiusGesperrt: !z.radiusGesperrt }));
  }

  const [lx, ly] = zuLokal(z, e.x, e.y);
  const nah = (p, r) => Math.hypot(lx - p[0], ly - p[1]) <= r;
  if (nah(a.schliessen, a.knopfR * mehr)) return tippGriff(z, e, k, () => k.instrumente.schalte(ID, false));
  if (nah(a.sperren, a.knopfR * mehr)) return tippGriff(z, e, k, () => setze(k, { gesperrt: !z.gesperrt }));

  const teil = zirkelTreffer(a.lage, lx, ly, {
    griff: a.griffR * mehr,
    spitze: Math.max(3, (finger ? 30 : 24) * a.px),
    schenkel: Math.max(a.breite / 2 + 1, (finger ? 18 : 12) * a.px),
  });
  if (!teil) return null;
  if (teil === 'griff') return zeichnenGriff(z, e, k);
  if (z.gesperrt) return null;          // gesperrt: Spitzen und Schenkel lassen das Werkzeug darunter arbeiten
  if (teil === 'stift' || teil === 'stiftschenkel') return radiusGriff(z, e, k);
  return nadelGriff(z, e, k);
}

// ---------- Eingabe des Radius ----------

function schliesseEingabe() {
  if (!eingabe) return;
  const el = eingabe;
  eingabe = null;
  window.removeEventListener('pointerdown', el._aussen, true);
  el.remove();
}

function oeffneEingabe(z, k) {
  schliesseEingabe();
  const a = aufbau(z, k);
  const [ax, ay] = schirm(z, k, a.anzeige.ort);
  const rect = k.flaeche.getBoundingClientRect();
  const form = document.createElement('form');
  form.className = 'zirkel-eingabe';
  form.setAttribute('role', 'dialog');
  form.setAttribute('aria-label', k.t('zirkel.radius-eingeben'));
  Object.assign(form.style, {
    position: 'fixed', left: `${rect.left + ax}px`, top: `${rect.top + ay}px`, transform: 'translate(-50%, -50%)',
    zIndex: '60', display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px',
    background: 'var(--flaeche)', color: 'var(--schrift)', border: '2px solid var(--akzent)',
    borderRadius: 'var(--radius)', boxShadow: 'var(--schatten)', fontSize: '22px', fontWeight: '600',
  });
  const vor = document.createElement('span');
  vor.textContent = 'r =';
  const feld = document.createElement('input');
  feld.type = 'text';
  feld.inputMode = 'decimal';
  feld.autocomplete = 'off';
  feld.setAttribute('aria-label', k.t('zirkel.radius-eingeben'));
  feld.value = zahl(z.radius / 10, 2, { kuerzen: true });
  Object.assign(feld.style, { width: '5.5em', fontSize: '22px', minHeight: 'var(--ziel)', textAlign: 'right' });
  const nach = document.createElement('span');
  nach.textContent = 'cm';
  const knopf = (art, sym, text) => {
    const b = document.createElement('button');
    b.type = art;
    b.innerHTML = symbol(sym) + `<span>${text}</span>`;
    b.setAttribute('aria-label', text);
    b.style.minHeight = 'var(--ziel)';
    return b;
  };
  const ok = knopf('submit', 'haken', k.t('zirkel.uebernehmen'));
  const nein = knopf('button', 'schliessen', k.t('zirkel.abbrechen'));
  nein.addEventListener('click', schliesseEingabe);
  form.append(vor, feld, nach, ok, nein);
  schuetzeKnoepfe(form);        // Geisterklick des öffnenden Tipps trifft weder OK noch Abbrechen
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const cm = liesZahl(feld.value);
    const mm = cm * 10;
    if (!Number.isFinite(mm) || mm < RADIUS_MIN || mm > RADIUS_MAX) {
      meldung(k.t('zirkel.ungueltig', laengeCm(RADIUS_MIN, 1), laengeCm(RADIUS_MAX, 0)));
      feld.focus();
      feld.select();
      return;
    }
    setze(k, { radius: begrenzeRadius(mm) });
    schliesseEingabe();
  });
  form.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); schliesseEingabe(); }
    ev.stopPropagation();
  });
  form._aussen = (ev) => { if (!form.contains(ev.target)) schliesseEingabe(); };
  window.addEventListener('pointerdown', form._aussen, true);
  eingabe = form;
  k.app.appendChild(form);
  feld.focus();
  feld.select();
}

/// Umriss des ganzen Zirkels (lokal, mm) bei winkel = 0: Spitzen, Gelenk, Griff, Knöpfe und Radiusanzeige
function umriss(z, k) {
  const a = aufbau({ ...z, winkel: 0 }, k);
  const an = a.anzeige;
  const xs = [0, z.radius, a.schliessen[0] - a.knopfR, a.sperren[0] + a.knopfR,
    an.ort[0] - an.gesamt / 2 * a.px, an.ort[0] + an.gesamt / 2 * a.px];
  const ys = [a.lage.griff[1] - a.griffR, a.schliessen[1] - a.knopfR,
    an.ort[1] + Math.max(an.hpx / 2, an.schlossR) * a.px];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/// Bildschirmorte (relativ zur Tafel) der Teile – für Prüfungen und Hilfe-Animationen
export function zirkelTeile(z, k) {
  const a = aufbau(z, k);
  const p = (q) => schirm(z, k, q);
  const u = umriss({ ...z, winkel: 0 }, k);
  return {
    nadel: p(a.lage.nadel), stift: p(a.lage.stift), gelenk: p(a.lage.gelenk), griff: p(a.lage.griff),
    anzeige: [p(a.anzeige.ort)[0] - (a.anzeige.gesamt - a.anzeige.bpx) / 2, p(a.anzeige.ort)[1]],
    schliessen: p(a.schliessen), sperren: p(a.sperren),
    ecken: z.winkel === 0 ? [p([u[0], u[1]]), p([u[2], u[1]]), p([u[0], u[3]]), p([u[2], u[3]])] : [],
  };
}

/// Punkt, der beim Einblenden in die Bildmitte kommt: Mitte des ganzen Umrisses
function mitte(z) {
  const k = instrumentKontext();
  if (!k || !k.kamera) return [z.radius / 2, 0];
  const u = umriss(z, k);
  return [(u[0] + u[2]) / 2, (u[1] + u[3]) / 2];
}

// ---------- Anmeldung ----------

registriereInstrument({
  id: ID,
  taste: 'C',
  einfach: true,
  standard: () => ({ winkel: 0, radius: RADIUS_STANDARD, radiusGesperrt: false, gesperrt: false }),
  mitte,
  zeichne,
  griff,
  fangLinien: () => [],
  kanten: () => [],
  tastendruck(z, ev, k) {
    const schritt = (ev.key === '+' || ev.key === '=') ? 1 : ((ev.key === '-' || ev.key === '−' || ev.key === '_') ? -1 : 0);
    if (!schritt || z.radiusGesperrt || z.gesperrt) return false;
    setze(k, { radius: rasteRadius(z.radius + schritt, true) });
    return true;
  },
});
