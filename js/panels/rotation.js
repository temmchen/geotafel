// rotation.js – Fenster „Rotierender Zeiger“: links der Zeigerkreis, rechts das gekoppelte Liniendiagramm.
// Die Zeiger drehen sich mathematisch positiv mit ω; die Projektion jeder Spitze auf die senkrechte Achse
// (gestrichelte Verbindung) zeichnet die Sinuskurve in der Farbe des Zeigers. Abspielen, Pause, Einzelschritt,
// Geschwindigkeit, Startwinkel; Zeitachse ωt in ° oder rad oder t in ms (aus f); Scheitelwerte, T, φ mit Δt = φ/ω,
// Effektivwertlinien, Nulldurchgänge, Summenkurve der ersten zwei Zeiger. „Standbild auf die Tafel“ legt die
// Zeiger (Typ 'zeiger', Felder laut Vertrag) und ein Liniendiagramm in EINER Operation an.
// Zeichnen: der ruhende Teil (Achsen, Kurven, Maßpfeile) liegt in einem Hintergrundbild; je Bild werden nur die
// Zeiger, die Projektionen und die Punkte auf den Kurven gezeichnet. requestAnimationFrame läuft nur, solange
// das Fenster offen, die Seite sichtbar und die Animation eingeschaltet ist; die Tafel wird dabei nicht neu gezeichnet.
import { fenster } from '../oberflaeche/fenster.js';
import { legeInFreieFlaeche } from './diagramm-eingabe.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { meldung } from '../oberflaeche/meldung.js';
import { t, sprache } from '../i18n.js';
import { zahl, liesZahl, mitEinheit } from '../kern/zahlformat.js';
import { farbe as farbWert, STIFT_FARBEN } from '../ansicht/stile.js';
import { neueId, gesamtGrenzen } from '../modell/objekte.js';
import { zeichneLaeufe, laeufeBreite } from '../ansicht/zeichner-diagramm.js';
import { zeichneSpitze } from '../ansicht/zeichner-pfeile.js';
import { achsenText, teilungsTexte, anteil, symbolLaeufe } from '../kern/diagramm.js';
import {
  GRAD, standardZustand, ausZeiger, spitze, zeitDifferenz, summe, effektiv, nulldurchgaenge, zeitAnteil, skalen,
  scheitelName, effektivName, augenblicksName, zeitachse, standbild, normiere,
} from '../kern/rotation.js';

const TAU = Math.PI * 2;
const VORGABE = () => [
  { name: 'U', scheitel: 325, phi: 0, einheit: 'V', farbe: 'blau', groesse: 'spannung' },
  { name: 'I', scheitel: 10, phi: -30 * GRAD, einheit: 'A', farbe: 'rot', groesse: 'strom' },
];

let k = null;
let fen = null;
let schutz = null;
let teile = null;              // DOM-Teile
let liste = VORGABE();         // Zeiger der Animation { name, scheitel, phi, einheit, farbe, groesse, massstab? }
let zustand = standardZustand();
let wt = 0;                    // aktueller Winkel ωt (Bogenmaß)
let laeuft = false;
let rafId = 0;
let letzteZeit = 0;
let geo = null;                // Geometrie des Bildes (CSS-Pixel)
let grund = null;              // Hintergrundbild (Canvas)
let grundSchluessel = '';
const bildzeiten = [];         // Dauer der letzten Bilder in ms (Messung)

// MARK: Geometrie und Farben

const dunkel = () => document.documentElement.dataset.thema === 'dunkel';
const fw = (name) => farbWert(name || 'blau', dunkel() ? 'schwarz' : 'weiss');
const sw = () => (dunkel() ? '#E8E8E8' : '#22262E');
const leise = () => (dunkel() ? 'rgba(255,255,255,0.16)' : 'rgba(40,60,90,0.16)');
const hg = () => (dunkel() ? '#16181C' : '#FFFFFF');
const mitSumme = () => zustand.summe && liste.length >= 2 && liste[0].einheit === liste[1].einheit;

function berechneGeo(b, h) {
  const pad = 10;
  const r = Math.max(30, Math.min(h / 2 - pad - 20, b * 0.21));
  const mitte = [pad + r + 6, h / 2];
  const xd0 = mitte[0] + r + 34;
  const xd1 = b - 34;
  const sk = skalen(liste, r, 0.86, mitSumme());
  return { b, h, r, mitte, xd0, xd1, sk };
}

const xBei = (g, w) => g.xd0 + zeitAnteil(w) * (g.xd1 - g.xd0);
const yVon = (g, z, w) => g.mitte[1] - (g.sk[z.einheit] || 1) * z.scheitel * Math.sin(w + z.phi);
const summenZeiger = () => ({ ...liste[0], ...summe(liste[0], liste[1]), name: liste[0].name + ' + ' + liste[1].name, farbe: 'violett', summe: true });

// MARK: Hintergrund (ruhend)

function text(ctx, s, x, y, g, ausr = 'links') {
  return zeichneLaeufe(ctx, [{ text: String(s), kursiv: false, lage: 'normal' }], x, y, g, ausr);
}

function formel(ctx, s, x, y, g, ausr = 'links') {
  return zeichneLaeufe(ctx, symbolLaeufe(s), x, y, g, ausr);
}

function massPfeil(ctx, x0, x1, y, farbe) {
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  const r = x1 >= x0 ? 0 : Math.PI;
  zeichneSpitze(ctx, x1, y, r, 8);
  zeichneSpitze(ctx, x0, y, r + Math.PI, 8);
}

/// Beschriftungen ohne Überlappung: der erste freie Kandidat [x, y, ausrichtung] wird gezeichnet (sonst der letzte)
let belegt = [];
function setzeText(ctx, g, lauf, kandidaten, groesse = 11) {
  const w = laeufeBreite(lauf, groesse), h = groesse * 1.15;
  const kasten = ([x, y, a]) => { const x0 = a === 'mitte' ? x - w / 2 : a === 'rechts' ? x - w : x; return [x0 - 2, y - h / 2, x0 + w + 2, y + h / 2]; };
  const frei = (k) => k[0] >= 1 && k[2] <= g.b - 1 && k[1] >= 1 && k[3] <= g.h - 1 && !belegt.some((b) => k[0] < b[2] && b[0] < k[2] && k[1] < b[3] && b[1] < k[3]);
  const wahl = kandidaten.find((c) => frei(kasten(c))) || kandidaten[kandidaten.length - 1];
  belegt.push(kasten(wahl));
  zeichneLaeufe(ctx, lauf, wahl[0], wahl[1], groesse, wahl[2]);
}

function zeichneGrund(ctx, g) {
  belegt = [];
  const sp = sprache();
  ctx.fillStyle = hg();
  ctx.fillRect(0, 0, g.b, g.h);
  const [mx, my] = g.mitte;
  ctx.lineCap = 'round';
  // Zeigerkreis: Achsen und Bahnen der Spitzen
  ctx.strokeStyle = leise();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mx - g.r, my); ctx.lineTo(mx + g.r, my);
  ctx.moveTo(mx, my - g.r); ctx.lineTo(mx, my + g.r);
  ctx.stroke();
  const alle = mitSumme() ? [...liste, summenZeiger()] : liste;
  ctx.setLineDash([3, 4]);
  for (const z of alle) {
    ctx.strokeStyle = fw(z.farbe);
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(mx, my, (g.sk[z.einheit] || 1) * z.scheitel, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  // Liniendiagramm: Gitter, Achsen, Teilung, Beschriftung nach DIN 461
  const ax = zeitachse(zustand);
  const yo = my - g.r, yu = my + g.r;
  ctx.strokeStyle = leise();
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const tt of teilungsTexte(ax, sp)) {
    const x = g.xd0 + anteil(ax, tt.wert) * (g.xd1 - g.xd0);
    ctx.moveTo(x, yo); ctx.lineTo(x, yu);
  }
  ctx.stroke();
  ctx.strokeStyle = sw();
  ctx.fillStyle = sw();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(g.xd0, my); ctx.lineTo(g.xd1 + 18, my);
  ctx.moveTo(g.xd0, yu + 4); ctx.lineTo(g.xd0, yo - 14);
  ctx.stroke();
  zeichneSpitze(ctx, g.xd1 + 22, my, 0, 9);
  zeichneSpitze(ctx, g.xd0, yo - 18, -Math.PI / 2, 9);
  const gs = 12;
  for (const tt of teilungsTexte(ax, sp)) {
    if (tt.wert === 0) continue;
    const x = g.xd0 + anteil(ax, tt.wert) * (g.xd1 - g.xd0);
    ctx.beginPath(); ctx.moveTo(x, my - 3); ctx.lineTo(x, my + 3); ctx.stroke();
    text(ctx, tt.text, x, my + 12, gs * 0.92, 'mitte');
  }
  text(ctx, '0', g.xd0 - 5, my + 12, gs * 0.92, 'rechts');
  zeichneLaeufe(ctx, achsenText(ax, sp).ganz, g.xd1 + 22, my - 13, gs, 'rechts');
  const einheiten = [...new Set(liste.map((z) => z.einheit))];
  let lx = g.xd0 + 10;
  for (const e of einheiten.slice(0, 3)) {
    const z = liste.find((x) => x.einheit === e);
    ctx.fillStyle = fw(z.farbe);
    const lauf = [...symbolLaeufe(augenblicksName(z.name) || 'y'), ...(e ? [{ text: ' ' + ({ de: 'in', fr: 'en', en: 'in' }[sp] || 'in') + ' ' + e, kursiv: false, lage: 'normal' }] : [])];
    const bl = zeichneLaeufe(ctx, lauf, lx, yo - 16, gs, 'links');
    belegt.push([lx - 2, yo - 16 - gs * 0.6, lx + bl + 2, yo - 16 + gs * 0.6]);
    lx += bl + 16;
  }
  // Kurven
  const n = 240;
  for (const z of alle) {
    ctx.strokeStyle = fw(z.farbe);
    ctx.lineWidth = 2.2;
    ctx.setLineDash(z.summe ? [7, 5] : []);
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const w = (i / n) * TAU;
      const x = g.xd0 + (i / n) * (g.xd1 - g.xd0), y = yVon(g, z, w);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const an = zustand.anzeigen || {};
  const kurz = (v, e) => mitEinheit(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2, e, { kuerzen: true });
  // Scheitelwerte am Maximum
  if (an.scheitel) {
    // gleich hohe Scheitel (eigene Skala je Einheit): Beschriftung am Scheitel, sonst daneben oder gestaffelt
    for (const z of alle) {
      const w = ((Math.PI / 2 - z.phi) % TAU + TAU) % TAU;
      const x = xBei(g, w), y = yVon(g, z, w);
      ctx.strokeStyle = fw(z.farbe);
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(g.xd0, y); ctx.lineTo(x, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = fw(z.farbe);
      const s = z.summe ? '' : scheitelName(z.name);
      if (!s) continue;
      const lauf = [...symbolLaeufe(s), { text: ' = ' + kurz(z.scheitel, z.einheit), kursiv: false, lage: 'normal' }];
      const kandidaten = [];
      for (let stufe = 0; stufe < 5; stufe++) {
        const yy = y - 9 - stufe * 13;
        kandidaten.push([x, yy, 'mitte'], [x + 6, yy, 'links'], [x - 6, yy, 'rechts']);
      }
      setzeText(ctx, g, lauf, kandidaten);
    }
  }
  // Effektivwertlinien
  if (an.effektiv) {
    const rechts = g.xd1;     // Beschriftungen von rechts, bei gleich hohen Linien nebeneinander
    for (const z of liste) {
      const y = g.mitte[1] - (g.sk[z.einheit] || 1) * effektiv(z);
      ctx.strokeStyle = fw(z.farbe);
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 3, 2, 3]);
      ctx.beginPath(); ctx.moveTo(g.xd0, y); ctx.lineTo(g.xd1, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = fw(z.farbe);
      const lauf = [...symbolLaeufe(effektivName(z.name)), { text: ' = ' + kurz(effektiv(z), z.einheit), kursiv: false, lage: 'normal' }];
      const kandidaten = [];
      for (let n = 0; n < 6; n++) kandidaten.push([rechts - n * 70, y - 8, 'rechts'], [rechts - n * 70, y + 9, 'rechts']);
      setzeText(ctx, g, lauf, kandidaten);
    }
  }
  // Nulldurchgänge
  if (an.nulldurchgang) {
    for (const z of alle) {
      ctx.strokeStyle = fw(z.farbe);
      ctx.fillStyle = hg();
      ctx.lineWidth = 1.8;
      for (const nd of nulldurchgaenge(z)) {
        ctx.beginPath(); ctx.arc(xBei(g, nd.wt), my, 4, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }
  }
  // Periodendauer
  if (an.periode && liste.length) {
    const y = yu + 12;
    massPfeil(ctx, g.xd0, g.xd1, y, sw());
    ctx.fillStyle = sw();
    const T = 1000 / (zustand.f || 50);
    zeichneLaeufe(ctx, [{ text: 'T', kursiv: true, lage: 'normal' }, { text: ' = ' + kurz(T, 'ms') + (zustand.zeitachse === 'ms' ? '' : '  ≙ ' + (zustand.zeitachse === 'rad' ? '2π' : '360°')), kursiv: false, lage: 'normal' }], (g.xd0 + g.xd1) / 2, y - 9, 11, 'mitte');
  }
  // Phasenverschiebung φ und Δt = φ/ω zwischen den ersten zwei Zeigern
  if (an.phase && liste.length >= 2) {
    const [a, b] = liste;
    const dphi = normiere(a.phi - b.phi);
    if (Math.abs(dphi) > 1e-9) {
      const vor = dphi > 0 ? a : b;
      let x0 = zeitAnteil(-vor.phi);
      let x1 = x0 + Math.abs(dphi) / TAU;
      if (x1 > 1) { x0 -= 1; x1 -= 1; }
      if (x0 < 0) { x0 += 1; x1 += 1; }
      const px0 = g.xd0 + x0 * (g.xd1 - g.xd0), px1 = g.xd0 + Math.min(x1, 1) * (g.xd1 - g.xd0);
      const y = my + 26;
      massPfeil(ctx, px0, px1, y, sw());
      ctx.fillStyle = sw();
      const dt = zeitDifferenz(Math.abs(dphi), zustand.f || 50) * 1000;
      // kurzer Pfeil: Text rechts daneben, sonst darunter
      const kurzP = px1 - px0 < 70;
      // am rechten Rand ist daneben kein Platz: dann links vom Pfeil
      const eng = kurzP && px1 + 6 + 100 > g.b;
      const tx = kurzP ? (eng ? px0 - 6 : px1 + 6) : (px0 + px1) / 2, ausr = kurzP ? (eng ? 'rechts' : 'links') : 'mitte', ty0 = kurzP ? y : y + 12;
      zeichneLaeufe(ctx, [{ text: 'φ', kursiv: true, lage: 'normal' }, { text: ' = ' + zahl(Math.abs(dphi) / GRAD, 1, { kuerzen: true }) + '°', kursiv: false, lage: 'normal' }], tx, ty0, 11, ausr);
      zeichneLaeufe(ctx, [{ text: 'Δ', kursiv: false, lage: 'normal' }, { text: 't', kursiv: true, lage: 'normal' }, { text: ' = ' + kurz(dt, 'ms'), kursiv: false, lage: 'normal' }], tx, ty0 + 14, 11, ausr);
    }
  }
}

function sicherGrund(g, dpr) {
  const schluessel = JSON.stringify([g.b, g.h, dpr, liste, zustand, dunkel(), sprache()]);
  if (grund && schluessel === grundSchluessel) return;
  grundSchluessel = schluessel;
  if (!grund) grund = document.createElement('canvas');
  grund.width = Math.round(g.b * dpr);
  grund.height = Math.round(g.h * dpr);
  const c = grund.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  zeichneGrund(c, g);
}

// MARK: Bild

function zeichneBild() {
  if (!teile) return;
  const t0 = performance.now();
  const cv = teile.canvas;
  const dpr = window.devicePixelRatio || 1;
  const b = cv.clientWidth, h = cv.clientHeight;
  if (!b || !h) return;
  if (cv.width !== Math.round(b * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(b * dpr);
    cv.height = Math.round(h * dpr);
  }
  geo = berechneGeo(b, h);
  sicherGrund(geo, dpr);
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(grund, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = geo;
  const [mx, my] = g.mitte;
  const xc = xBei(g, wt);
  // senkrechte Zeitmarke
  ctx.strokeStyle = leise();
  ctx.lineWidth = 1.2;
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(xc, my - g.r); ctx.lineTo(xc, my + g.r); ctx.stroke();
  const alle = mitSumme() ? [...liste, summenZeiger()] : liste;
  // Projektionen und Punkte auf den Kurven
  for (const z of alle) {
    const [sx, sy] = spitze(z, wt, g.mitte, g.sk[z.einheit] || 1);
    const c = fw(z.farbe);
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(xc, sy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(xc, sy, 4.5, 0, TAU); ctx.fill();
  }
  // Zeiger
  for (const z of alle) {
    const [sx, sy] = spitze(z, wt, g.mitte, g.sk[z.einheit] || 1);
    const c = fw(z.farbe);
    ctx.strokeStyle = c;
    ctx.lineWidth = 2.6;
    ctx.setLineDash(z.summe ? [6, 4] : []);
    const rw = Math.atan2(sy - my, sx - mx);
    const l = Math.hypot(sx - mx, sy - my);
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(sx - Math.cos(rw) * Math.min(6, l), sy - Math.sin(rw) * Math.min(6, l)); ctx.stroke();
    ctx.setLineDash([]);
    if (l > 2) zeichneSpitze(ctx, sx, sy, rw, Math.min(11, l * 0.6));
  }
  // Namen an den Spitzen: so, dass sie weder einen Zeiger noch eine Projektionslinie noch einander berühren
  const strecken = [];
  for (const z of alle) {
    const [sx, sy] = spitze(z, wt, g.mitte, g.sk[z.einheit] || 1);
    strecken.push([mx, my, sx, sy], [sx, sy, xc, sy]);
  }
  const trifft = (k) => strecken.some(([x0, y0, x1, y1]) => {
    for (let i = 0; i <= 48; i++) { const x = x0 + (x1 - x0) * i / 48, y = y0 + (y1 - y0) * i / 48; if (x > k[0] && x < k[2] && y > k[1] && y < k[3]) return true; }
    return false;
  });
  const namen = [];
  for (const z of alle) {
    if (z.summe || !z.name) continue;
    const [sx, sy] = spitze(z, wt, g.mitte, g.sk[z.einheit] || 1);
    const rw = Math.atan2(sy - my, sx - mx);
    const bw = laeufeBreite(symbolLaeufe(z.name), 12) / 2 + 3, bh = 9;
    let best = null;
    for (const r of [13, 18, 24, 31]) {
      for (const dw of [0.6, -0.6, 1.1, -1.1, 0, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const w = rw + dw;
        const x = sx + Math.cos(w) * (r + Math.abs(Math.cos(w)) * (bw - 6)), y = sy + Math.sin(w) * r;
        const k = [x - bw, y - bh, x + bw, y + bh];
        const aussen = k[0] < 1 || k[1] < 1 || k[2] > g.b - 1 || k[3] > g.h - 1;
        const wert = (trifft(k) ? 100 : 0) + (namen.some((n) => k[0] < n[2] && n[0] < k[2] && k[1] < n[3] && n[1] < k[3]) ? 100 : 0)
          + (aussen ? 200 : 0) + (r - 13) + Math.abs(dw) * 2;
        if (!best || wert < best.wert) best = { wert, x, y, k };
      }
    }
    namen.push(best.k);
    ctx.fillStyle = fw(z.farbe);
    formel(ctx, z.name, best.x, best.y, 12, 'mitte');
  }
  ctx.fillStyle = hg();
  ctx.beginPath(); ctx.arc(mx, my, 2.5, 0, TAU); ctx.fill();
  ctx.fillStyle = sw();
  ctx.beginPath(); ctx.arc(mx, my, 2, 0, TAU); ctx.fill();
  // Winkel jetzt
  const ax = zeitachse(zustand);
  const wert = zustand.zeitachse === 'ms' ? mitEinheit(zeitAnteil(wt) * 1000 / (zustand.f || 50), 2, 'ms')
    : zustand.zeitachse === 'rad' ? zahl(zeitAnteil(wt) * TAU, 2) + ' rad' : zahl(zeitAnteil(wt) * 360, 0) + '°';
  ctx.fillStyle = sw();
  zeichneLaeufe(ctx, [...symbolLaeufe(ax.formel), { text: ' = ' + wert, kursiv: false, lage: 'normal' }], 8, 14, 12, 'links');
  if (teile.winkel) teile.winkel.textContent = t('rotation.winkelJetzt', wert.replace('ωt = ', ''));
  bildzeiten.push(performance.now() - t0);
  if (bildzeiten.length > 240) bildzeiten.shift();
}

// MARK: Ablauf

function schleife(jetzt) {
  rafId = 0;
  if (!laeuft || !fen || !fen.offen || document.visibilityState === 'hidden') { letzteZeit = 0; return; }
  const dt = letzteZeit ? Math.min(0.1, (jetzt - letzteZeit) / 1000) : 0;
  letzteZeit = jetzt;
  wt = (wt + zustand.geschwindigkeit * GRAD * dt) % TAU;
  zeichneBild();
  rafId = requestAnimationFrame(schleife);
}

function starte() {
  if (rafId || !laeuft) return;
  letzteZeit = 0;
  rafId = requestAnimationFrame(schleife);
}

function halte() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  letzteZeit = 0;
}

function setzeLaeuft(an) {
  laeuft = an;
  if (teile) {
    teile.spiel.setAttribute('aria-pressed', String(an));
    teile.spielText.textContent = t(an ? 'rotation.pause' : 'rotation.abspielen');
    teile.spiel.dataset.zustand = an ? 'laeuft' : 'pause';
  }
  if (an) starte(); else { halte(); zeichneBild(); }
}

function neuGezeichnet() { grundSchluessel = ''; zeichneBild(); }

// MARK: Bedienung

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function knopf(schluessel, fn, klasse = 'knopf klein', name = '') {
  const b = el('button', klasse);
  b.type = 'button';
  const s = el('span', '', t(schluessel));
  s.dataset.t = schluessel;
  b.append(s);
  if (name) b.dataset.name = name;
  b.addEventListener('click', fn);
  return b;
}

function zahlFeld(wert, setze, name, stellen = 6) {
  const f = el('input', 'gt-dg-feld');
  f.type = 'text';
  f.inputMode = 'decimal';
  f.autocomplete = 'off';
  f.dataset.name = name;
  f.value = zahl(wert, stellen, { kuerzen: true });
  const nimm = () => {
    const v = liesZahl(f.value);
    f.classList.toggle('fehler', !Number.isFinite(v));
    if (Number.isFinite(v)) setze(v);
  };
  f.addEventListener('change', nimm);
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nimm(); } });
  return f;
}

function umschalter(schluessel, an, setze, name) {
  const z = el('label', 'einst-zeile gt-dg-zeile');
  const s = el('span', 'einst-beschriftung', t(schluessel));
  const b = el('button', 'umschalter');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(!!an));
  b.dataset.name = name;
  b.append(el('span', 'umschalter-knopf'));
  b.addEventListener('click', (e) => {
    e.preventDefault();
    const neu = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(neu));
    setze(neu);
  });
  z.append(s, b);
  return z;
}

function zeigerZeilen() {
  const box = teile.zeiger;
  box.textContent = '';
  liste.forEach((z, i) => {
    const r = el('div', 'gt-rot-zeiger');
    r.dataset.zeiger = String(i);
    const farbe = el('button', 'gt-rot-farbe');
    farbe.type = 'button';
    farbe.style.background = fw(z.farbe);
    farbe.setAttribute('aria-label', t('diagramm.farbe'));
    farbe.addEventListener('click', () => {
      const n = STIFT_FARBEN[(STIFT_FARBEN.indexOf(z.farbe) + 1) % STIFT_FARBEN.length];
      z.farbe = n;
      farbe.style.background = fw(n);
      neuGezeichnet();
    });
    const name = el('input', 'gt-dg-feld');
    name.type = 'text';
    name.value = z.name;
    name.dataset.name = 'name';
    name.setAttribute('aria-label', t('rotation.name'));
    name.addEventListener('change', () => { z.name = name.value.trim(); neuGezeichnet(); });
    const betrag = zahlFeld(z.scheitel, (v) => { z.scheitel = Math.abs(v); neuGezeichnet(); }, 'betrag');
    betrag.setAttribute('aria-label', t('rotation.betrag'));
    const winkel = zahlFeld(z.phi / GRAD, (v) => { z.phi = normiere(v * GRAD); neuGezeichnet(); }, 'winkel', 2);
    winkel.setAttribute('aria-label', t('rotation.winkel'));
    const einheit = el('input', 'gt-dg-feld klein');
    einheit.type = 'text';
    einheit.value = z.einheit;
    einheit.dataset.name = 'einheit';
    einheit.setAttribute('aria-label', t('rotation.einheit'));
    einheit.addEventListener('change', () => { z.einheit = einheit.value.trim(); delete z.massstab; neuGezeichnet(); });
    const weg = el('button', 'knopf klein gt-dg-weg', '×');
    weg.type = 'button';
    weg.setAttribute('aria-label', t('rotation.entfernen'));
    weg.addEventListener('click', () => { liste.splice(i, 1); zeigerZeilen(); neuGezeichnet(); });
    r.append(farbe, name, betrag, el('span', 'gt-rot-einh', ''), winkel, einheit, weg);
    box.append(r);
  });
  const kopf = el('div', 'gt-rot-kopf');
  for (const s of ['rotation.name', 'rotation.betrag', 'rotation.winkel', 'rotation.einheit']) kopf.append(el('span', '', t(s)));
  box.prepend(kopf);
}

/// Zeiger aus der Auswahl der Tafel (Typ 'zeiger', Felder laut Vertrag); liefert die Zahl
function ausAuswahl(stumm = false) {
  if (!k) return 0;
  const ids = new Set(k.zustand.auswahl || []);
  const z = k.seite().objekte.filter((o) => ids.has(o.id) && o.typ === 'zeiger').map(ausZeiger);
  if (!z.length) { if (!stumm) meldung(t('rotation.ausAuswahl.keine'), { dauer: 3000 }); return 0; }
  liste = z;
  if (teile) zeigerZeilen();
  neuGezeichnet();
  if (!stumm) meldung(t('rotation.ausAuswahl.ok', z.length), { dauer: 2000 });
  return z.length;
}

function legeStandbild() {
  if (!k || !liste.length) return null;
  const s = k.seite();
  const [x0, y0, x1, y1] = k.kamera.sicht(k.zeichner.breite, k.zeichner.hoehe);
  const ort = [x0 + (x1 - x0) * 0.22, (y0 + y1) / 2];
  const r = standbild(liste, zustand, { seite: s, wt, ort, neueId, namen: { summe: liste.length >= 2 ? String(liste[0].name || 'X').charAt(0) + '_Σ' : '' } });
  k.fuehreAus(r.op);
  k.setzeAuswahl([...r.zeiger.map((o) => o.id), r.diagramm.id]);
  if (k.ansicht && k.ansicht.zeige) k.ansicht.zeige(gesamtGrenzen([...r.zeiger, r.diagramm]), { meide: fen && fen.el });
  meldung(t('rotation.standbild.ok'), { dauer: 2000 });
  return r;
}

function baue() {
  const w = el('div', 'gt-rot');
  const bild = el('div', 'gt-rot-bild');
  const canvas = el('canvas', 'gt-rot-canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('rotation.bild'));
  bild.append(canvas);
  const winkel = el('div', 'gt-rot-winkel');
  winkel.setAttribute('aria-live', 'off');

  const spiel = el('button', 'knopf haupt gt-rot-spiel');
  spiel.type = 'button';
  spiel.dataset.name = 'abspielen';
  const spielText = el('span', '', t('rotation.abspielen'));
  spiel.append(spielText);
  spiel.addEventListener('click', () => setzeLaeuft(!laeuft));
  const schritt = knopf('rotation.schritt', () => {
    setzeLaeuft(false);
    wt = (wt + zustand.schritt * GRAD) % TAU;
    zeichneBild();
  }, 'knopf klein', 'schritt');
  const zurueck = knopf('rotation.zurueck', () => { setzeLaeuft(false); wt = zustand.start; zeichneBild(); }, 'knopf klein', 'zurueck');
  const leiste = el('div', 'gt-rot-leiste');
  leiste.append(spiel, schritt, zurueck, winkel);

  const tempo = el('input', 'gt-rot-tempo');
  tempo.type = 'range';
  tempo.min = '5'; tempo.max = '360'; tempo.step = '5';
  tempo.value = String(zustand.geschwindigkeit);
  tempo.dataset.name = 'tempo';
  const tempoWert = el('span', 'gt-rot-wert', t('rotation.tempoWert', zustand.geschwindigkeit));
  tempo.addEventListener('input', () => {
    zustand.geschwindigkeit = Number(tempo.value);
    tempoWert.textContent = t('rotation.tempoWert', zustand.geschwindigkeit);
  });
  const zeileTempo = el('label', 'einst-zeile gt-dg-zeile');
  zeileTempo.append(el('span', 'einst-beschriftung', t('rotation.tempo')), tempo, tempoWert);

  const reihe = el('div', 'gt-dg-reihe');
  const zf = (s, f) => { const z = el('label', 'einst-zeile gt-dg-zeile'); z.append(el('span', 'einst-beschriftung', t(s)), f); return z; };
  reihe.append(
    zf('rotation.start', zahlFeld(zustand.start / GRAD, (v) => { zustand.start = v * GRAD; wt = zustand.start; neuGezeichnet(); }, 'start', 2)),
    zf('rotation.schrittweite', zahlFeld(zustand.schritt, (v) => { zustand.schritt = v; }, 'schrittweite', 2)),
    zf('rotation.f', zahlFeld(zustand.f, (v) => { if (v > 0) { zustand.f = v; neuGezeichnet(); } }, 'f', 4)),
  );

  const achseWahl = el('div', 'segment gt-dg-segment');
  achseWahl.setAttribute('role', 'radiogroup');
  achseWahl.dataset.name = 'zeitachse';
  for (const a of ['grad', 'rad', 'ms']) {
    const b = el('button', 'segment-knopf', t('rotation.zeitachse.' + a));
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.wert = a;
    b.setAttribute('aria-checked', String(zustand.zeitachse === a));
    b.addEventListener('click', () => {
      for (const x of achseWahl.children) x.setAttribute('aria-checked', String(x === b));
      zustand.zeitachse = a;
      neuGezeichnet();
    });
    achseWahl.append(b);
  }
  const zeileAchse = el('div', 'einst-zeile breit gt-dg-zeile');
  zeileAchse.append(el('span', 'einst-beschriftung', t('rotation.zeitachse')), achseWahl);

  const anzeigen = el('div', 'gt-rot-anzeigen');
  for (const s of ['scheitel', 'periode', 'phase', 'effektiv', 'nulldurchgang']) {
    anzeigen.append(umschalter('rotation.zeige.' + s, zustand.anzeigen[s], (v) => { zustand.anzeigen[s] = v; neuGezeichnet(); }, 'zeige-' + s));
  }
  anzeigen.append(umschalter('rotation.zeige.summe', zustand.summe, (v) => { zustand.summe = v; neuGezeichnet(); }, 'zeige-summe'));

  const zeigerBox = el('div', 'gt-rot-liste');
  const zeigerKnoepfe = el('div', 'gt-dg-knoepfe');
  zeigerKnoepfe.append(
    knopf('rotation.neu', () => {
      const n = liste.length;
      liste.push({ name: 'U_' + (n + 1), scheitel: liste[0] ? liste[0].scheitel * 0.6 : 100, phi: 60 * GRAD, einheit: liste[0] ? liste[0].einheit : 'V', farbe: STIFT_FARBEN[(n + 2) % STIFT_FARBEN.length], groesse: liste[0] ? liste[0].groesse : 'spannung' });
      zeigerZeilen();
      neuGezeichnet();
    }, 'knopf klein', 'neu'),
    knopf('rotation.ausAuswahl', () => ausAuswahl(false), 'knopf klein', 'ausAuswahl'),
  );
  const standbildKnopf = knopf('rotation.standbild', () => legeStandbild(), 'knopf haupt', 'standbild');

  const ab = (s) => { const a = el('div', 'einst-abschnitt'); a.append(el('h3', 'einst-ueberschrift', t(s))); return a; };
  const aZeiger = ab('rotation.zeiger'); aZeiger.append(zeigerBox, zeigerKnoepfe);
  const aZeit = ab('rotation.zeitachse'); aZeit.append(zeileTempo, reihe, zeileAchse);
  const aAnz = ab('rotation.anzeigen'); aAnz.append(anzeigen);
  const fuss = el('div', 'gt-dg-fuss');
  fuss.append(standbildKnopf);
  const unten = el('div', 'gt-rot-unten');
  unten.append(aZeiger, aZeit, aAnz, fuss);
  w.append(bild, leiste, unten);
  teile = { wurzel: w, canvas, winkel, spiel, spielText, zeiger: zeigerBox };
  return w;
}

function einrichtenFenster() {
  const inhalt = el('div');
  fen = fenster({ id: 'rotation', titel: 'rotation.titel', inhalt, breite: 720, hoehe: 640, klasse: 'gt-rot-fenster' });
  fen.inhalt.textContent = '';
  fen.inhalt.append(baue());
  zeigerZeilen();
  schutz = schuetzeKnoepfe(fen.el);
  // Bildgröße folgt dem Fenster
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (fen.offen) zeichneBild(); }).observe(teile.canvas);
  // Fenster zu oder Seite verborgen: Animation anhalten (rAF läuft nur, solange sichtbar)
  new MutationObserver(() => { if (!fen.offen) halte(); else starte(); }).observe(fen.el, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') halte(); else if (fen.offen) starte(); });
  k.an('sprache', () => {
    if (!fen) return;
    const offen = fen.offen;
    fen.inhalt.textContent = '';
    fen.inhalt.append(baue());
    zeigerZeilen();
    setzeLaeuft(laeuft);
    if (offen) neuGezeichnet();
  });
  const thema = new MutationObserver(() => { zeigerZeilen(); if (fen.offen) neuGezeichnet(); });
  thema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-thema'] });
}

/// öffnet das Fenster; gewählte Zeiger der Tafel werden übernommen
export function oeffneRotation(kk) {
  k = kk;
  if (!fen) einrichtenFenster();
  if (fen.offen) { fen.schliessen(); return; }
  ausAuswahl(true);
  fen.oeffnen();
  if (schutz) schutz.geoeffnet();
  requestAnimationFrame(() => { legeInFreieFlaeche(k, fen); neuGezeichnet(); starte(); });
}

export function schliesseRotation() { if (fen) fen.schliessen(); }

/// Stand für Prüfungen und Werkzeuge: Winkel, Zeiger, Geometrie des Bildes (CSS-Pixel relativ zum Canvas)
export function rotationStand() {
  return {
    offen: !!(fen && fen.offen), laeuft, schleifeAktiv: !!rafId, wt, zustand: JSON.parse(JSON.stringify(zustand)),
    liste: liste.map((z) => ({ ...z })), geo: geo ? { ...geo, sk: { ...geo.sk } } : null,
    bildzeiten: bildzeiten.slice(),
  };
}

export function einrichten(kk) {
  k = kk;
}
