// platte.js – gemeinsame Bedienung der flachen Instrumente (Geodreieck, Lineal, Winkelmesser).
//   Fläche ziehen      → verschieben; der Nullpunkt rastet auf Punkten, Endpunkten und Schnittpunkten ein, eine Kante
//                        (bzw. eine Parallele des Geodreiecks) schmiegt sich an eine fast parallele Linie an
//   Drehgriff ziehen   → um den Nullpunkt drehen (15°-Rasten nach Einstellung, sonst 0,5°-Schritte)
//   zwei Finger        → verschieben und drehen, ohne Größenänderung
//   Leiste             → Winkel-Plakette (Tipp: Winkel eingeben), Knöpfe des Instruments, sperren, schließen;
//                        sie steht aufrecht neben der Grundkante und weicht an den Bildrand aus
//   Tipp auf die Fläche → def.tippe (z. B. Marke auf der Winkelskala)
//   Parallelverschiebung → liegt beim Anfassen eine Kante an der Kante eines anderen Instruments (zweites Geodreieck,
//                        Lineal), gleitet das Instrument an ihr entlang und behält seinen Winkel; kräftig quer
//                        wegziehen löst es wieder
// Die Skala wird einmal in einen Zwischenspeicher gezeichnet (passend zu Maßstab × devicePixelRatio, Thema und Maßen)
// und bei jeder Bewegung nur eingeblendet.
//
// registrierePlatte({
//   id, taste?, einfach?, standard(k) → zusätzliche Felder des Zustands, mitte(z),
//   aufbau(z, k) → { grenzen: [x0, y0, x1, y1] (lokal, mm), schluessel (ändert sich mit der Gestalt),
//                    innen(lx, ly) → boolean, kanten: [{ id, a, b, null? }], schmiegKanten: [{ id, a, b, versatz }],
//                    drehgriff: { anker, normal } | null, leiste: [{ anker, normal, extra? }] (Vorzug zuerst), … },
//   skala(ctx, z, u, m, info)       zeichnet das Unveränderliche in lokalen mm; info = { massstab, dunkel, farben }
//   ueberlagerung?(ctx, z, u, m, k, h)  zeichnet Veränderliches (Marke …) in lokalen mm; h = Helfer (aufrechtText)
//   knoepfe?(z, k, m) → [{ id, symbol?, text?, schmal?, aus?, aktiv?, hinweis?, fn(k, z, zelle) }]
//   tippe?(z, lx, ly, k, m) → true, wenn der Tipp verarbeitet wurde
//   griffe?(z, e, k, m) → eigener Griff (z. B. Länge des Lineals) oder null
// })
import { registriereInstrument, zuWelt, zuLokal, instrumentKontext } from './basis.js';
import { aktion } from '../werkzeuge/register.js';
import { rasteWinkel, schmiegeAn, normiereGrad, richtung, fuehrung } from '../kern/instrument-geometrie.js';
import { fangLinien as objektLinien, neueId } from '../modell/objekte.js';
import { istGeradenArt } from '../kern/schnitt.js';
import { drehe } from '../kern/geometrie.js';
import { zahl, winkelGrad, liesZahl } from '../kern/zahlformat.js';
import { meldung } from '../oberflaeche/meldung.js';
import { sprache } from '../i18n.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';

const BOGEN = Math.PI / 180;
const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const TIPP_PX = 9;
const TIPP_MS = 550;
const MAX_PX = 4096;            // größter Zwischenspeicher je Seite; darüber wird die Skala direkt gezeichnet
const NACHZUG_MS = 140;         // während des Zoomens höchstens so oft neu erzeugen
const ABSTAND_LEISTE = 26;      // px zwischen Kante und Leiste (mehr als der Kantenfang)
const NULL_ARTEN = new Set(['punkt', 'ende', 'schnitt']);
const STIFT_STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };

let angelegt = null;            // { id, kante } während des Ziehens, wenn eine Kante an einer Linie liegt
let gezogen = null;             // id des Instruments, das gerade gezogen oder gedreht wird
let eingabeEl = null;           // offenes Eingabefeld
const teileJe = new Map();      // id → Funktion (z, k) → Lage der Bedienelemente (für Prüfungen)

// ---------- Farben ----------

/// Farben des Instruments je Tafel (helle Skala auf dunkler Tafel)
export function farben(dunkel) {
  return dunkel ? {
    koerper: 'rgba(170, 215, 255, 0.15)', rand: 'rgba(225, 242, 255, 0.9)', tinte: '#EEF6FF',
    leise: 'rgba(238, 246, 255, 0.62)', fein: 'rgba(238, 246, 255, 0.30)', akzent: '#FFD34D',
    bleistift: '#E2E2E2',
  } : {
    koerper: 'rgba(120, 180, 230, 0.20)', rand: 'rgba(22, 70, 120, 0.9)', tinte: '#12304E',
    leise: 'rgba(18, 48, 78, 0.62)', fein: 'rgba(18, 48, 78, 0.28)', akzent: '#E8590C',
    bleistift: '#505050',
  };
}

let ui = null;                  // Farben der Oberfläche (CSS-Variablen), je Thema gemerkt
function uiFarben() {
  const thema = document.documentElement.getAttribute('data-thema') || '';
  if (ui && ui.thema === thema) return ui;
  const s = getComputedStyle(document.documentElement);
  const v = (n, std) => (s.getPropertyValue(n) || '').trim() || std;
  ui = {
    thema,
    flaeche: v('--flaeche', thema === 'dunkel' ? '#1E2126' : '#FFFFFF'),
    flaeche2: v('--flaeche-2', thema === 'dunkel' ? '#2A2E35' : '#F1F3F5'),
    schrift: v('--schrift', thema === 'dunkel' ? '#F2F4F7' : '#15181D'),
    leise: v('--schrift-leise', thema === 'dunkel' ? '#A9B0BA' : '#5F6670'),
    rand: v('--rand', thema === 'dunkel' ? '#3A3F47' : '#D5D9DE'),
    akzent: v('--akzent', '#2F6FED'),
    akzentSchrift: v('--akzent-schrift', '#FFFFFF'),
  };
  return ui;
}

// ---------- Symbole der Leiste (Pfade im 24 × 24-Raster, Strich) ----------

const SYMBOLE = {
  senkrechte: 'M3 19.5h18M12 19.5V4M12 15.5h4v4',
  parallele: 'M3 14.5L15 4.5M9 20L21 10',
  schenkel: 'M4 19h16M4 19L16.5 6.5M10.5 19a6.5 6.5 0 0 0-1.9-4.6M15.5 4.5l3 3',
  spiegeln: 'M12 3v18M9 7.5L3.5 17H9zM15 7.5l5.5 9.5H15z',
  drehen90: 'M12 19.5a7.5 7.5 0 1 0-7.5-7.5M2 9.5L4.5 12 7 9.5',
  sperren: 'M5.5 10.5h13v10h-13zM8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3',
  entsperren: 'M5.5 10.5h13v10h-13zM8.5 10.5v-3a3.5 3.5 0 0 1 6.8-1.2',
  schliessen: 'M6 6l12 12M18 6L6 18',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  halbkreis: 'M3 17a9 9 0 0 1 18 0zM12 17v-2.5',
  vollkreis: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12h9',
  laenge: 'M3 12h18M6.5 8.5L3 12l3.5 3.5M17.5 8.5L21 12l-3.5 3.5',
  strich: 'M4 17.5L20 6.5M4 17.5m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M20 6.5m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0',
  winkelsegment: 'M4 19h16M4 19L15 5M11 19a7 7 0 0 0-2.7-5.5M13.5 13.5h.01',
  drehen: 'M19 12a7 7 0 0 1-12.4 4.4M5 12a7 7 0 0 1 12.4-4.4M17.6 3.4v4.3h-4.3M6.4 20.6v-4.3h4.3',
};
const pfade = new Map();
function pfad(name) {
  if (!pfade.has(name)) pfade.set(name, typeof Path2D === 'function' ? new Path2D(SYMBOLE[name] || '') : null);
  return pfade.get(name);
}

function zeichneSymbol(ctx, name, cx, cy, groesse, farbe) {
  const p = pfad(name);
  if (!p) return;
  ctx.save();
  ctx.translate(cx - groesse / 2, cy - groesse / 2);
  ctx.scale(groesse / 24, groesse / 24);
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);
  ctx.restore();
}

// ---------- Textbreiten ----------

let messCtx = null;
const breiten = new Map();
function textBreite(text, font) {
  const s = font + '|' + text;
  if (breiten.has(s)) return breiten.get(s);
  if (!messCtx) messCtx = document.createElement('canvas').getContext('2d');
  messCtx.font = font;
  const b = messCtx.measureText(text).width;
  if (breiten.size > 400) breiten.clear();
  breiten.set(s, b);
  return b;
}

// ---------- Hilfen ----------

function dpr(k) {
  return (k.zeichner && k.zeichner.dpr) || (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
}

/// lokaler Punkt → Bildschirm (CSS-Pixel der Tafel)
function schirm(z, k, lx, ly) {
  const [x, y] = zuWelt(z, lx, ly);
  return k.kamera.zuSchirm(x, y);
}

/// lokale Richtung → Richtung am Bildschirm (Einheitsvektor)
function schirmRichtung(z, nx, ny) {
  const w = z.winkel * BOGEN, c = Math.cos(w), s = Math.sin(w);
  const dx = nx * c + ny * s, dy = -nx * s + ny * c;
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

function masse(k) {
  const beamer = !!k.einstellungen.beamer;
  return {
    ziel: beamer ? 60 : 44,           // Höhe einer Zelle (Trefferfläche ≥ 40 px)
    schrift: beamer ? 14 : 11.5,
    gross: beamer ? 27 : 21,
    griffR: beamer ? 32 : 25,         // Drehgriff: Durchmesser ≥ 48 px
  };
}

/// Text aufrecht am lokalen Punkt (lx|ly) zeichnen, unabhängig von der Drehung des Instruments
function aufrechtText(ctx, z, k, lx, ly, text, { farbe = '#000', groesse = 14, fett = true, grund = null } = {}) {
  const [sx, sy] = schirm(z, k, lx, ly);
  const d = dpr(k);
  ctx.save();
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.font = `${fett ? 600 : 400} ${groesse}px ${SCHRIFT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (grund) {
    const b = ctx.measureText(text).width + 10, h = groesse + 8;
    ctx.fillStyle = grund;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(sx - b / 2, sy - h / 2, b, h, 6); else ctx.rect(sx - b / 2, sy - h / 2, b, h);
    ctx.fill();
  }
  ctx.fillStyle = farbe;
  ctx.fillText(text, sx, sy + 1);
  ctx.restore();
}

const HELFER = { aufrechtText, schirm, farben };

/// kleinster Abstand (mm) des lokalen Punktes zu den Kanten (Strecken)
function abstandZuKanten(kanten, lx, ly) {
  let d = Infinity;
  for (const { a, b } of kanten) {
    const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((lx - a[0]) * vx + (ly - a[1]) * vy) / l2)) : 0;
    d = Math.min(d, Math.hypot(lx - a[0] - t * vx, ly - a[1] - t * vy));
  }
  return d;
}

let frei = null;                // { zeit, r: [x0, y0, x1, y1] } – von keiner Leiste verdeckter Teil der Tafel
/// Teil der Tafel (CSS-Pixel der Tafel), den keine Leiste am Rand verdeckt (kurz gemerkt)
export function freieFlaecheNeu() { frei = null; }
export function freieFlaeche(k) {
  const jetzt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const B = k.zeichner.breite, H = k.zeichner.hoehe;
  if (frei && jetzt - frei.zeit < 400 && frei.B === B && frei.H === H) return frei.r;
  let x0 = 0, y0 = 0, x1 = B, y1 = H;
  const app = k.app, fl = k.flaeche;
  if (app && fl && fl.getBoundingClientRect) {
    const f = fl.getBoundingClientRect();
    // zwei Durchgänge: eine Leiste, die an einer Randleiste anliegt (Kontextleiste über der Werkzeugleiste), zählt mit
    for (const el of [...app.children, ...app.children]) {
      if (el === fl || el === eingabeEl || el.classList.contains('meldungen') || el.classList.contains('fenster')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden') continue;
      const l = r.left - f.left, o = r.top - f.top, re = r.right - f.left, u = r.bottom - f.top;
      if (re <= 0 || u <= 0 || l >= B || o >= H) continue;
      // Leisten am Rand: über mehr als ein Drittel der Kante; kleinere Inseln an einer Ecke zählen mit
      const breit = r.width > B / 3, hoch = r.height > H / 3;
      if (o <= y0 + 20 && (breit || r.width >= r.height)) y0 = Math.max(y0, u);
      else if (u >= y1 - 20 && (breit || r.width >= r.height)) y1 = Math.min(y1, o);
      else if (l <= 20 && (hoch || r.height > r.width)) x0 = Math.max(x0, re);
      else if (re >= B - 20 && (hoch || r.height > r.width)) x1 = Math.min(x1, l);
    }
  }
  if (x1 - x0 < B / 3) { x0 = 0; x1 = B; }
  if (y1 - y0 < H / 3) { y0 = 0; y1 = H; }
  frei = { zeit: jetzt, B, H, r: [x0, y0, x1, y1] };
  return frei.r;
}

/// Strecke im Stil des Stifts als Operation hinzufügen
export function zeichneStrecke(k, von, bis) {
  const st = k.stil('stift', STIFT_STIL);
  const r = (v) => Math.round(v * 1000) / 1000;
  const o = {
    id: neueId(), typ: 'strecke', von: [r(von[0]), r(von[1])], bis: [r(bis[0]), r(bis[1])],
    stil: { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' },
  };
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
}

/// Winkel als Segment: beide Schenkel (Scheitel → a, Scheitel → b) samt Winkelbogen und Gradzahl, ein Rückgängig-Schritt
export function zeichneWinkel(k, scheitel, a, b) {
  const st = k.stil('stift', STIFT_STIL);
  const r = (p) => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];
  const stil = () => ({ farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' });
  const s = r(scheitel), pa = r(a), pb = r(b);
  const seite = k.seite().id;
  // Winkel 0°: beide Schenkel fallen zusammen – nur einer wird gezeichnet
  if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 0.01) {
    k.fuehreAus({ art: 'hinzufuegen', seite, objekt: { id: neueId(), typ: 'strecke', von: s, bis: pa, stil: stil() } });
    return;
  }
  // a → b gegen den Uhrzeigersinn (am Bildschirm) gemessen; über 180° zeigt der Bogen den überstumpfen Winkel
  const w = (((Math.atan2(-(pb[1] - s[1]), pb[0] - s[0]) - Math.atan2(-(pa[1] - s[1]), pa[0] - s[0])) * 180 / Math.PI) % 360 + 360) % 360;
  const winkel = { id: neueId(), typ: 'winkel', scheitel: s, a: pa, b: pb, stellen: 0, stil: { farbe: st.farbe, staerke: Math.min(st.staerke, 0.5), art: 'voll' } };
  if (w > 180 + 1e-9) winkel.ueberstumpf = true;
  const ops = [
    { art: 'hinzufuegen', seite, objekt: { id: neueId(), typ: 'strecke', von: s, bis: pa, stil: stil() } },
    { art: 'hinzufuegen', seite, objekt: { id: neueId(), typ: 'strecke', von: s, bis: pb, stil: stil() } },
  ];
  if (w > 0.05 && w < 359.95) ops.push({ art: 'hinzufuegen', seite, objekt: winkel });
  k.fuehreAus({ art: 'gruppe', ops });
}

// ---------- Eingabefeld (Winkel, Abstand, Länge) ----------

export function schliesseEingabe() {
  if (eingabeEl) { eingabeEl.remove(); eingabeEl = null; }
}

/// kleines Eingabefeld über der Tafel bei (sx|sy) (CSS-Pixel der Tafel); bei(zahl) → true übernimmt und schließt
export function zahlEingabe(k, { sx, sy, wert, einheit, titel, bei }) {
  schliesseEingabe();
  const rect = k.flaeche.getBoundingClientRect();
  const form = document.createElement('form');
  form.setAttribute('role', 'dialog');
  form.setAttribute('aria-label', titel);
  const breite = Math.min(320, window.innerWidth - 16);
  const links = Math.max(8, Math.min(window.innerWidth - breite - 8, rect.left + sx - breite / 2));
  const oben = Math.max(8, Math.min(window.innerHeight - 80, rect.top + sy - 36));
  Object.assign(form.style, {
    position: 'fixed', left: `${links}px`, top: `${oben}px`, width: `${breite}px`, boxSizing: 'border-box',
    zIndex: '60', display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px',
    background: 'var(--flaeche)', color: 'var(--schrift)', border: '2px solid var(--akzent)',
    borderRadius: 'var(--radius)', boxShadow: 'var(--schatten)', fontSize: '22px', fontWeight: '600',
  });
  const feld = document.createElement('input');
  feld.type = 'text';
  feld.inputMode = 'decimal';
  feld.autocomplete = 'off';
  feld.enterKeyHint = 'done';
  feld.setAttribute('aria-label', titel);
  feld.value = wert;
  Object.assign(feld.style, {
    flex: '1 1 auto', minWidth: '0', fontSize: '22px', minHeight: 'var(--ziel)', textAlign: 'right',
    background: 'var(--flaeche-2)', color: 'var(--schrift)', border: '1px solid var(--rand)',
    borderRadius: 'calc(var(--radius) * 0.6)', padding: '0 8px',
  });
  const nach = document.createElement('span');
  nach.textContent = einheit;
  const ok = document.createElement('button');
  ok.type = 'submit';
  ok.textContent = k.t('instrumente.ok');
  ok.setAttribute('aria-label', k.t('instrumente.uebernehmen'));
  Object.assign(ok.style, {
    minHeight: 'var(--ziel)', minWidth: 'var(--ziel)', fontSize: '18px', fontWeight: '600',
    background: 'var(--akzent)', color: 'var(--akzent-schrift)', border: '0', borderRadius: 'var(--radius)',
  });
  form.append(feld, nach, ok);
  schuetzeKnoepfe(form);        // Geisterklick des öffnenden Tipps schickt nichts ab
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) {
    form.addEventListener(art, (ev) => ev.stopPropagation(), { passive: true });
  }
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const n = liesZahl(feld.value);
    if (Number.isFinite(n) && bei(n) !== false) { schliesseEingabe(); return; }
    meldung(k.t('instrumente.ungueltig'));
    feld.focus();
    feld.select();
  });
  feld.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); schliesseEingabe(); }
  });
  feld.addEventListener('blur', () => {
    // kurz warten: ein Tipp auf „OK“ nimmt zuerst den Fokus
    setTimeout(() => { if (eingabeEl === form && !form.contains(document.activeElement)) schliesseEingabe(); }, 200);
  });
  (k.app || document.body).append(form);
  eingabeEl = form;
  feld.focus();
  feld.select();
}

/// Lage der Leiste, ihrer Zellen und des Drehgriffs in Bildschirmpixeln der Tafel (für Prüfungen und die Hilfe)
export function plattenTeile(id, z, k) {
  const fn = teileJe.get(id);
  return fn ? fn(z, k || instrumentKontext()) : null;
}

// ---------- Registrierung ----------

export function registrierePlatte(def) {
  const id = def.id;
  const zwischen = { bild: null, schluessel: '', pxMm: 0, g: null, zeit: -1e9 };
  let nachzug = 0;

  const aufbau = (z, k) => def.aufbau(z, k || instrumentKontext());
  const setze = (k, felder) => k.instrumente.setze(id, felder);
  const eigene = (f) => typeof f.id === 'string' && f.id.startsWith(id + ':');

  // ---------- Zwischenspeicher der Skala ----------

  function skalaEinblenden(ctx, z, u, k, m) {
    const pxMm = u.massstab * dpr(k);
    const g = m.grenzen;
    const bw = Math.ceil((g[2] - g[0]) * pxMm), bh = Math.ceil((g[3] - g[1]) * pxMm);
    const info = { massstab: u.massstab, dunkel: !!u.dunkel, farben: farben(!!u.dunkel) };
    if (Math.max(bw, bh) > MAX_PX || bw < 1 || bh < 1) { def.skala(ctx, z, u, m, info); return; }
    const schluessel = `${u.dunkel ? 1 : 0}|${sprache()}|${m.schluessel}`;
    const jetzt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const passt = zwischen.bild && zwischen.schluessel === schluessel && Math.abs(zwischen.pxMm - pxMm) < 1e-6;
    if (!passt) {
      const nurMassstab = zwischen.bild && zwischen.schluessel === schluessel;
      if (nurMassstab && jetzt - zwischen.zeit < NACHZUG_MS) {
        // während des Zoomens: den alten Zwischenspeicher gestreckt zeigen und gleich danach neu erzeugen
        clearTimeout(nachzug);
        nachzug = setTimeout(() => k.plane('aktiv'), NACHZUG_MS);
      } else {
        let bild = zwischen.bild;
        if (!bild || bild.width !== bw || bild.height !== bh) {
          bild = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(bw, bh) : document.createElement('canvas');
          bild.width = bw;
          bild.height = bh;
        }
        const c = bild.getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, bw, bh);
        const fx = bw / (g[2] - g[0]), fy = bh / (g[3] - g[1]);
        c.setTransform(fx, 0, 0, fy, -g[0] * fx, -g[1] * fy);
        def.skala(c, z, u, m, info);
        Object.assign(zwischen, { bild, schluessel, pxMm, g: g.slice(), zeit: jetzt });
      }
    }
    const q = zwischen.g;
    ctx.drawImage(zwischen.bild, q[0], q[1], q[2] - q[0], q[3] - q[1]);
  }

  // ---------- Leiste und Drehgriff (Bildschirmpixel) ----------

  function knoepfe(z, k, m) {
    const liste = [{
      id: 'plakette', plakette: true, text: winkelGrad(z.winkel, 1),
      fn: (kk, zz, zelle) => zahlEingabe(kk, {
        sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: zahl(zz.winkel, 2, { kuerzen: true }), einheit: '°',
        titel: kk.t('instrumente.winkel.eingeben'),
        bei: (n) => { setze(kk, { winkel: normiereGrad(n) }); return true; },
      }),
    }];
    if (def.knoepfe) liste.push(...def.knoepfe(z, k, m));
    liste.push({
      id: 'sperren', symbol: z.gesperrt ? 'entsperren' : 'sperren', aktiv: !!z.gesperrt,
      text: k.t(z.gesperrt ? 'instrumente.entsperren' : 'instrumente.sperren'),
      fn: (kk, zz) => setze(kk, { gesperrt: !zz.gesperrt }),
    }, {
      id: 'schliessen', symbol: 'schliessen', text: k.t('instrumente.schliessen'),
      fn: (kk) => { schliesseEingabe(); kk.instrumente.schalte(id, false); },
    });
    return liste;
  }

  function drehgriffLage(z, k, m) {
    if (!m.drehgriff || z.gesperrt) return null;
    const M = masse(k);
    const [px, py] = schirm(z, k, m.drehgriff.anker[0], m.drehgriff.anker[1]);
    const [nx, ny] = schirmRichtung(z, m.drehgriff.normal[0], m.drehgriff.normal[1]);
    const a = 10 + M.griffR;
    return { x: px + nx * a, y: py + ny * a, r: M.griffR, px, py };
  }

  /// erste: nur die bevorzugte Lage, ohne Ausweichen und ohne Begrenzung auf den Bildschirm (zum Einpassen)
  function leisteLage(z, k, m, erste = false) {
    const M = masse(k);
    const liste = knoepfe(z, k, m);
    const F = freieFlaeche(k);
    // schmaler Bildschirm: Knöpfe nur mit Symbol (die Beschriftung bleibt im Sprachtext der Hilfe)
    const kompakt = F[2] - F[0] < 560;
    const fontKlein = `600 ${M.schrift}px ${SCHRIFT}`, fontGross = `700 ${M.gross}px ${SCHRIFT}`;
    for (const kn of liste) {
      kn.kompakt = kompakt;
      if (kn.plakette) kn.b = Math.max(M.ziel * 1.7, textBreite(kn.text, fontGross) + 22);
      else if (kn.schmal || (kompakt && kn.symbol)) kn.b = Math.max(40, M.ziel * 0.95);
      else if (!kn.symbol) kn.b = Math.max(M.ziel * 1.15, textBreite(kn.text, `700 ${M.schrift + 4}px ${SCHRIFT}`) + 16);
      else kn.b = Math.max(M.ziel * 1.1, textBreite(kn.text || '', fontKlein) + 12);
    }
    const pad = 4, luecke = 3;
    const maxB = Math.max(M.ziel * 3, Math.min(F[2] - F[0] - 24, 900));
    const reihen = [[]];
    let rb = 0;
    for (const kn of liste) {
      const r = reihen[reihen.length - 1];
      if (r.length && rb + luecke + kn.b > maxB) { reihen.push([kn]); rb = kn.b; } else { r.push(kn); rb += (r.length > 1 ? luecke : 0) + kn.b; }
    }
    const reihenB = reihen.map((r) => r.reduce((s, kn) => s + kn.b, 0) + luecke * (r.length - 1));
    const B = Math.max(...reihenB) + 2 * pad;
    const H = reihen.length * M.ziel + (reihen.length - 1) * luecke + 2 * pad;
    // Lage: neben der Grundkante; passt sie nicht ins Bild, die nächste Möglichkeit
    let beste = null;
    for (const l of erste ? m.leiste.slice(0, 1) : m.leiste) {
      const [px, py] = schirm(z, k, l.anker[0], l.anker[1]);
      const [nx, ny] = schirmRichtung(z, l.normal[0], l.normal[1]);
      const aus = Math.abs(nx) * B / 2 + Math.abs(ny) * H / 2;
      const a = ABSTAND_LEISTE + (l.extra ? l.extra(M) : 0) + aus;
      const cx = px + nx * a, cy = py + ny * a;
      const x = cx - B / 2, y = cy - H / 2;
      const ueber = Math.max(0, F[0] + 8 - x) + Math.max(0, x + B - F[2] + 8) + Math.max(0, F[1] + 8 - y) + Math.max(0, y + H - F[3] + 8);
      if (!beste || ueber < beste.ueber - 0.5) beste = { x, y, ueber };
      if (ueber === 0) break;
    }
    const x = erste ? beste.x : Math.max(F[0] + 8, Math.min(F[2] - B - 8, beste.x));
    const y = erste ? beste.y : Math.max(F[1] + 8, Math.min(F[3] - H - 8, beste.y));
    const zellen = [];
    reihen.forEach((r, i) => {
      let cx = x + pad + (B - 2 * pad - reihenB[i]) / 2;
      const cy = y + pad + i * (M.ziel + luecke);
      for (const kn of r) { zellen.push({ ...kn, x: cx, y: cy, b: kn.b, h: M.ziel }); cx += kn.b + luecke; }
    });
    return { x, y, b: B, h: H, zellen, M };
  }

  function zeichneBedienung(ctx, z, k, m) {
    const d = dpr(k);
    const f = uiFarben();
    ctx.save();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const halb = gezogen === id;
    // Drehgriff
    const G = drehgriffLage(z, k, m);
    if (G) {
      ctx.globalAlpha = halb ? 0.7 : 1;
      ctx.strokeStyle = f.akzent;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(G.px, G.py);
      ctx.lineTo(G.x, G.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(G.x, G.y, G.r, 0, 2 * Math.PI);
      ctx.fillStyle = f.flaeche;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
      zeichneSymbol(ctx, 'drehen', G.x, G.y, G.r * 1.15, f.akzent);
    }
    // Leiste
    const L = leisteLage(z, k, m);
    ctx.globalAlpha = halb ? 0.55 : 0.97;
    ctx.fillStyle = f.flaeche;
    ctx.strokeStyle = f.rand;
    ctx.lineWidth = 1;
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(L.x, L.y, L.b, L.h, 12); else ctx.rect(L.x, L.y, L.b, L.h);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of L.zellen) {
      ctx.globalAlpha = (halb ? 0.55 : 1) * (c.aus ? 0.42 : 1);
      if (c.plakette || c.aktiv) {
        ctx.fillStyle = c.aktiv ? f.akzent : f.flaeche2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(c.x, c.y, c.b, c.h, 8); else ctx.rect(c.x, c.y, c.b, c.h);
        ctx.fill();
      }
      const farbe = c.aktiv ? f.akzentSchrift : f.schrift;
      if (c.plakette) {
        ctx.fillStyle = farbe;
        ctx.font = `700 ${L.M.gross}px ${SCHRIFT}`;
        ctx.fillText(c.text, c.x + c.b / 2, c.y + c.h / 2 + 1);
      } else if (!c.symbol) {
        ctx.fillStyle = farbe;
        ctx.font = `700 ${L.M.schrift + 4}px ${SCHRIFT}`;
        ctx.fillText(c.text, c.x + c.b / 2, c.y + c.h / 2 + 1);
      } else if (c.text && !c.kompakt) {
        zeichneSymbol(ctx, c.symbol, c.x + c.b / 2, c.y + c.h * 0.36, c.h * 0.44, farbe);
        ctx.fillStyle = farbe;
        ctx.font = `600 ${L.M.schrift}px ${SCHRIFT}`;
        ctx.fillText(c.text, c.x + c.b / 2, c.y + c.h * 0.8);
      } else {
        zeichneSymbol(ctx, c.symbol, c.x + c.b / 2, c.y + c.h / 2, c.h * 0.5, farbe);
      }
    }
    ctx.restore();
  }

  // ---------- Anschmiegen und Einrasten ----------

  function sammleLinien(k) {
    const l = [];
    for (const o of k.seite().objekte) {
      if (o.versteckt) continue;
      for (const f of objektLinien(o)) if (istGeradenArt(f)) l.push(f);
    }
    for (const f of k.instrumente.fangLinien()) if (istGeradenArt(f) && !eigene(f)) l.push(f);
    return l;
  }

  function eigeneIds(z, k, m) {
    return new Set(m.kanten.map((kante) => id + ':' + kante.id));
  }

  /// neue Lage beim Verschieben: Nullpunkt einrasten, dann anschmiegen
  function lege(z, k, m, x, y, finger, linien) {
    let neu = { x, y, winkel: z.winkel };
    let fest = null;
    if (def.nullFang !== false) {
      const f = k.fangBei(x, y, { arten: NULL_ARTEN, raster: false, ausser: eigeneIds(z, k, m), finger });
      if (f.art !== 'frei') { neu.x = f.x; neu.y = f.y; fest = [f.x, f.y]; }
    }
    const tol = (finger ? 1.5 : 1) * k.einstellungen.fangRadius / k.kamera.massstab;
    const s = schmiegeAn(neu, m.schmiegKanten, linien, {
      abstand: tol, abstandParallele: Math.min(tol, 2), drehpunkt: fest, winkelTol: 6,
    });
    angelegt = s ? { id, kante: s.kante } : null;
    if (s) neu = { x: s.x, y: s.y, winkel: s.winkel };
    return neu;
  }

  // ---------- Griffe ----------

  function tippGriff(e, fn) {
    let bewegt = false;
    return {
      art: 'griff',
      zug(e2) { if (Math.hypot(e2.sx - e.sx, e2.sy - e.sy) > TIPP_PX) bewegt = true; },
      ende(e2) { if (!bewegt && e2.t - e.t < TIPP_MS * 2) fn(e2); },
      abbruch() { bewegt = true; },
    };
  }

  function drehGriff(z, k, m, e) {
    const p0 = [z.x, z.y];
    const versatz = z.winkel - richtung(p0, [e.x, e.y]);
    let linien = null;
    const hauptKanten = m.schmiegKanten.filter((s) => !s.versatz);
    gezogen = id;
    const fertig = () => { gezogen = null; angelegt = null; k.massAus(); k.plane('aktiv'); };
    return {
      art: 'griff',
      zug(e2) {
        if (Math.hypot(e2.x - p0[0], e2.y - p0[1]) * k.kamera.massstab < 6) return;
        const roh = richtung(p0, [e2.x, e2.y]) + versatz;
        let w = rasteWinkel(roh, { rasten: !!k.einstellungen.drehRasten });
        // fast parallel zu einer Linie durch den Drehpunkt → genau anlegen
        if (!linien) linien = sammleLinien(k);
        const s = schmiegeAn({ x: p0[0], y: p0[1], winkel: roh }, hauptKanten, linien, { drehpunkt: p0, winkelTol: 2 });
        angelegt = s ? { id, kante: s.kante } : null;
        if (s) w = s.winkel;
        setze(k, { winkel: w });
      },
      ende: fertig,
      abbruch: fertig,
    };
  }

  function flaechenGriff(z, k, m, e) {
    const start = { x: z.x, y: z.y, winkel: z.winkel, ex: e.x, ey: e.y };
    let bewegt = false, gemeldet = false, linien = null, roh = null;
    let fuehr;                    // undefined = noch nicht geprüft, null = keine Führung
    const fertig = () => { gezogen = null; angelegt = null; k.fangAus(); k.plane('aktiv'); };
    const g = {
      art: 'flaeche',
      zug(e2) {
        if (!bewegt && Math.hypot(e2.sx - e.sx, e2.sy - e.sy) > TIPP_PX) bewegt = true;
        if (!bewegt) return;
        if (z.gesperrt) {
          if (!gemeldet) { gemeldet = true; meldung(k.t('instrumente.gesperrt')); }
          return;
        }
        gezogen = id;
        if (!linien) linien = sammleLinien(k);
        const mm = aufbau(z, k);
        const dx = e2.x - start.ex, dy = e2.y - start.ey;
        if (fuehr === undefined) {
          // Parallelverschiebung: eine Kante liegt an der Kante eines anderen Instruments
          const fremd = k.instrumente.fangLinien().filter((f) => istGeradenArt(f) && !eigene(f));
          fuehr = fremd.length ? fuehrung(start, mm.kanten, fremd) : null;
        }
        if (fuehr) {
          const r = fuehr.richtung;
          const quer = Math.abs(dx * r[1] - dy * r[0]);
          if (quer <= Math.max(14, 60 / k.kamera.massstab)) {
            const t = dx * r[0] + dy * r[1];
            angelegt = { id, kante: fuehr.kante };
            k.fangAus();
            setze(k, { x: start.x + t * r[0], y: start.y + t * r[1] });
            return;
          }
          fuehr = null;             // quer weggezogen: frei weiter
        }
        setze(k, lege(z, k, mm, start.x + dx, start.y + dy, e2.art === 'finger', linien));
      },
      ende(e2) {
        if (!bewegt && e2.t - e.t < TIPP_MS && def.tippe) {
          const [lx, ly] = zuLokal(z, e2.x, e2.y);
          def.tippe(z, lx, ly, k, aufbau(z, k));
        }
        fertig();
      },
      abbruch: fertig,
    };
    if (!z.gesperrt) {
      g.geste = (q) => {
        bewegt = true;
        gezogen = id;
        k.fangAus();
        angelegt = null;
        if (!roh) roh = { x: z.x, y: z.y, winkel: z.winkel };
        const mm = k.kamera.massstab;
        roh.x += q.dx / mm;
        roh.y += q.dy / mm;
        const dw = -q.drehung / BOGEN;       // am Bildschirm im Uhrzeigersinn positiv → mathematisch negativ
        const p = k.kamera.zuWelt(q.sx, q.sy);
        [roh.x, roh.y] = drehe(roh.x, roh.y, p[0], p[1], dw * BOGEN);
        roh.winkel += dw;
        const w = rasteWinkel(roh.winkel, { rasten: !!k.einstellungen.drehRasten });
        const [x, y] = drehe(roh.x, roh.y, p[0], p[1], (w - roh.winkel) * BOGEN);
        setze(k, { x, y, winkel: w });
      };
    }
    return g;
  }

  function griff(z, e, k) {
    const m = aufbau(z, k);
    const L = leisteLage(z, k, m);
    if (e.sx >= L.x && e.sx <= L.x + L.b && e.sy >= L.y && e.sy <= L.y + L.h) {
      const c = L.zellen.find((q) => e.sx >= q.x - 1.5 && e.sx <= q.x + q.b + 1.5 && e.sy >= q.y - 2 && e.sy <= q.y + q.h + 2);
      return tippGriff(e, () => {
        if (!c) return;
        if (c.aus) { if (c.hinweis) meldung(c.hinweis); return; }
        c.fn(k, z, c);
      });
    }
    const G = drehgriffLage(z, k, m);
    if (G && Math.hypot(e.sx - G.x, e.sy - G.y) <= G.r + 6) return drehGriff(z, k, m, e);
    if (def.griffe) {
      const eigen = def.griffe(z, e, k, m);
      if (eigen) return eigen;
    }
    const [lx, ly] = zuLokal(z, e.x, e.y);
    if (!m.innen(lx, ly)) return null;
    const g = flaechenGriff(z, k, m, e);
    // Tippziel (z. B. Winkelskala) mehr als 3 mm von jeder Kante: Vorrang vor dem Kantenfang des Werkzeugs
    if (m.tippZiel && m.tippZiel(lx, ly) && abstandZuKanten(m.kanten, lx, ly) > 3) g.art = 'griff';
    return g;
  }

  // ---------- Darstellung ----------

  function zeichne(ctx, z, u, k) {
    const m = aufbau(z, k);
    skalaEinblenden(ctx, z, u, k, m);
    const fb = farben(!!u.dunkel);
    if (angelegt && angelegt.id === id) {
      const kante = m.schmiegKanten.find((s) => s.id === angelegt.kante) || m.kanten.find((s) => s.id === angelegt.kante);
      if (kante) {
        ctx.strokeStyle = fb.akzent;
        ctx.lineWidth = 3 / u.massstab;
        ctx.beginPath();
        ctx.moveTo(kante.a[0], kante.a[1]);
        ctx.lineTo(kante.b[0], kante.b[1]);
        ctx.stroke();
      }
    }
    if (def.ueberlagerung) def.ueberlagerung(ctx, z, u, m, k, HELFER);
    zeichneBedienung(ctx, z, k, m);
  }

  /// nach dem Einblenden: passt das Instrument samt Griff und Leiste nicht in den freien Teil der Tafel, wird die
  /// Tafel verkleinert; dann rückt das Instrument in die Mitte des freien Teils
  function einpassen(k) {
    const z = k.instrumente.zustand(id);
    if (!z || !z.sichtbar) return;
    frei = null;
    const F = freieFlaeche(k);
    const rahmen = () => {
      const m = aufbau(z, k);
      const g = m.grenzen;
      const p = [[g[0], g[1]], [g[2], g[1]], [g[2], g[3]], [g[0], g[3]]].map(([lx, ly]) => schirm(z, k, lx, ly));
      const G = drehgriffLage(z, k, m), L = leisteLage(z, k, m, true);
      if (G) p.push([G.x - G.r, G.y - G.r], [G.x + G.r, G.y + G.r]);
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      const koerper = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      return { koerper, alles: [Math.min(koerper[0], L.x), Math.min(koerper[1], L.y), Math.max(koerper[2], L.x + L.b), Math.max(koerper[3], L.y + L.h)] };
    };
    const rand = 12;
    let r = rahmen();
    const fw = F[2] - F[0] - 2 * rand, fh = F[3] - F[1] - 2 * rand;
    for (let lauf = 0; lauf < 3; lauf++) {
      const aw = r.alles[2] - r.alles[0], ah = r.alles[3] - r.alles[1];
      if (aw <= fw + 0.5 && ah <= fh + 0.5) break;
      // nur der Körper wächst mit dem Zoom; Griff und Leiste behalten ihre Größe
      const kw = r.koerper[2] - r.koerper[0], kh = r.koerper[3] - r.koerper[1];
      const f = Math.min((fw - (aw - kw)) / Math.max(1, kw), (fh - (ah - kh)) / Math.max(1, kh), 1);
      if (!(f > 0.05 && f < 1)) break;
      const c = schirm(z, k, 0, 0);
      k.kamera.zoome(f, c[0], c[1]);
      r = rahmen();
    }
    const a = r.alles;
    const dx = (F[0] + F[2]) / 2 - (a[0] + a[2]) / 2, dy = (F[1] + F[3]) / 2 - (a[1] + a[3]) / 2;
    const innen = a[0] >= F[0] + rand / 2 && a[1] >= F[1] + rand / 2 && a[2] <= F[2] - rand / 2 && a[3] <= F[3] - rand / 2;
    if (!innen) setze(k, { x: z.x + dx / k.kamera.massstab, y: z.y + dy / k.kamera.massstab });
  }

  teileJe.set(id, (z, k) => {
    const m = aufbau(z, k);
    const L = leisteLage(z, k, m);
    return {
      leiste: { x: L.x, y: L.y, b: L.b, h: L.h },
      zellen: L.zellen.map((c) => ({ id: c.id, x: c.x, y: c.y, b: c.b, h: c.h, aus: !!c.aus, text: c.text || '' })),
      drehgriff: drehgriffLage(z, k, m),
    };
  });

  const fertig = registriereInstrument({
    id,
    taste: def.taste,
    einfach: def.einfach,
    standard: (k) => ({ ...(def.standard ? def.standard(k) : {}) }),
    mitte: def.mitte,
    zeichne,
    griff,
    kanten: (z) => aufbau(z).kanten,
    fangLinien(z) {
      return aufbau(z).kanten.map((kante) => ({
        art: 'strecke', id: id + ':' + kante.id, a: zuWelt(z, kante.a[0], kante.a[1]), b: zuWelt(z, kante.b[0], kante.b[1]),
      }));
    },
    tastendruck(z, ev) {
      if (ev.key === 'Escape' && eingabeEl) { schliesseEingabe(); return true; }
      return false;
    },
  });
  // Knopf und Taste der Werkzeugleiste: nach dem Einblenden einpassen
  const knopf = aktion(id);
  if (knopf) {
    const umschalten = knopf.ausfuehren;
    knopf.ausfuehren = (k) => { umschalten(k); einpassen(k); };
  }
  return fertig;
}
