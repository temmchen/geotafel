// tafel-wahl.js (Panel) – Fenster „Tafel wählen“: große Kacheln mit Vorschau für Notizblätter (liniert, kariert,
// gelber Notizblock …), Tafeln (grün, schwarz, blau, Schiefer, Whiteboard) und Papiere für Mathematik und Technik.
// Tippen auf eine Kachel stellt Papier und Tafelfarbe der aktuellen Seite um (ein Rückgängig-Schritt) oder legt damit
// eine neue Seite an; die Wahl gilt auch als Vorgabe für weitere neue Seiten. Bei Notizen und Tafeln ist danach der
// Stift gewählt. Der Schalter „Nur der Stift schreibt“ ist die Einstellung nurStift (Finger verschiebt die Tafel).
//   oeffneTafelWahl(k), tafelWahlOffen(), KACHELN, wendeAn(k, kachel, { neueSeite })
import { beiSprachwechsel, uebersetze } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { zeichneRaster } from '../ansicht/raster.js';
import { TAFELN } from '../ansicht/stile.js';
import { neueSeite } from '../modell/dokument.js';

/// Gruppen und Kacheln: papier, tafel, wahlweise lineatur (mm); stift: danach den Stift wählen
export const GRUPPEN = [
  { id: 'notiz', stift: true, kacheln: [
    { id: 'notizLiniert', papier: 'linien', tafel: 'weiss', lineatur: 8 },
    { id: 'notizCreme', papier: 'linien', tafel: 'papier', lineatur: 8 },
    { id: 'notizGelb', papier: 'linien', tafel: 'notizgelb', lineatur: 8 },
    { id: 'notizKaro', papier: 'karo5', tafel: 'weiss' },
    { id: 'notizPunkte', papier: 'punkte', tafel: 'weiss' },
    { id: 'notizBlanko', papier: 'leer', tafel: 'papier' },
  ] },
  { id: 'tafel', stift: true, kacheln: [
    { id: 'tafelGruen', papier: 'leer', tafel: 'kreide' },
    { id: 'tafelGruenKaro', papier: 'kaestchen10', tafel: 'kreide' },
    { id: 'tafelGruenLinien', papier: 'linien', tafel: 'kreide', lineatur: 10 },
    { id: 'tafelGruenPunkte', papier: 'punkte', tafel: 'kreide' },
    { id: 'tafelSchwarz', papier: 'leer', tafel: 'schwarz' },
    { id: 'tafelBlau', papier: 'leer', tafel: 'nachtblau' },
    { id: 'tafelGrau', papier: 'leer', tafel: 'grau' },
    { id: 'whiteboard', papier: 'leer', tafel: 'weiss' },
  ] },
  { id: 'mathe', stift: false, kacheln: [
    { id: 'kaestchen', papier: 'kaestchen10', tafel: 'weiss' },
    { id: 'mm', papier: 'mm', tafel: 'weiss' },
    { id: 'koordinaten', papier: 'koordinaten', tafel: 'weiss' },
    { id: 'koordinatenTafel', papier: 'koordinaten', tafel: 'kreide' },
    { id: 'polar', papier: 'polar', tafel: 'weiss' },
    { id: 'iso', papier: 'iso', tafel: 'weiss' },
  ] },
];
export const KACHELN = GRUPPEN.flatMap((g) => g.kacheln.map((x) => ({ ...x, stift: g.stift })));

let fen = null;
let kontext = null;
let neuEl = null;
let stiftEl = null;
const bilder = [];   // { c, kachel }

function el(tag, klasse, t) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (t) e.dataset.t = t;
  return e;
}

/// stellt die aktuelle Seite auf die Kachel um oder legt mit ihr eine neue Seite an
export function wendeAn(k, kachel, opt = {}) {
  const felder = { papier: kachel.papier, tafel: kachel.tafel };
  if (kachel.lineatur) felder.lineatur = kachel.lineatur;
  if (opt.neueSeite) {
    const i = k.zustand.dok.seiten.findIndex((s) => s.id === k.seite().id);
    k.fuehreAus({ art: 'seite_neu', seiteObj: neueSeite(felder), index: i + 1 });
    k.geheZuSeite(i + 1);
  } else {
    const s = k.seite();
    const neu = {};
    for (const [f, w] of Object.entries(felder)) if (s[f] !== w) neu[f] = w;
    if (Object.keys(neu).length) k.fuehreAus({ art: 'seite_aendern', id: s.id, felder: neu });
  }
  // Vorgabe für weitere neue Seiten
  k.setzeEinstellung('papier', kachel.papier);
  k.setzeEinstellung('tafel', kachel.tafel);
  if (kachel.stift && !k.einstellungen.einfach) k.setzeWerkzeug('stift');
}

function male(c, kachel) {
  const d = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const b = c.clientWidth || 120, h = c.clientHeight || 84;
  c.width = Math.round(b * d);
  c.height = Math.round(h * d);
  const ctx = c.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = (TAFELN[kachel.tafel] || TAFELN.weiss).grund;
  ctx.fillRect(0, 0, b, h);
  const m = 2.6;
  zeichneRaster(ctx, { papier: kachel.papier, tafel: kachel.tafel, lineatur: kachel.lineatur },
    { x: -b / 2 / m, y: -h / 2 / m, massstab: m, breite: b, hoehe: h });
  // ein kleiner Schriftzug zeigt die Stiftfarbe auf diesem Grund
  if (kachel.stift) {
    ctx.strokeStyle = (TAFELN[kachel.tafel] || TAFELN.weiss).dunkel ? '#F5F4EF' : '#17181A';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const x0 = b * 0.2, y0 = h * 0.56, w = b * 0.6;
    ctx.moveTo(x0, y0);
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      ctx.lineTo(x0 + w * t, y0 - Math.sin(t * Math.PI * 5) * h * 0.09 * (1 - t * 0.5) - t * h * 0.04);
    }
    ctx.stroke();
  }
}

function maleAlle() {
  for (const { c, kachel } of bilder) male(c, kachel);
}

function markiere(k) {
  if (!fen) return;
  const s = k.seite();
  for (const b of fen.el.querySelectorAll('.tw-kachel')) {
    const x = KACHELN.find((q) => q.id === b.dataset.kachel);
    const an = !!x && x.papier === s.papier && x.tafel === s.tafel;
    b.classList.toggle('aktuell', an);
    b.setAttribute('aria-pressed', an ? 'true' : 'false');
  }
  if (stiftEl) stiftEl.checked = !!k.einstellungen.nurStift;
}

function baue(k) {
  const inhalt = el('div', 'tw');
  const kopf = el('div', 'tw-kopf');
  kopf.append(el('p', 'tw-hinweis', 'tafelwahl.hinweis'));
  const schalter = (t, fn) => {
    const l = el('label', 'tw-schalter');
    const i = el('input');
    i.type = 'checkbox';
    i.addEventListener('change', () => fn(i.checked));
    l.append(i, el('span', '', t));
    kopf.append(l);
    return i;
  };
  stiftEl = schalter('tafelwahl.nurStift', (an) => k.setzeEinstellung('nurStift', an));
  stiftEl.dataset.name = 'nurStift';
  neuEl = schalter('tafelwahl.neueSeite', () => {});
  neuEl.dataset.name = 'neueSeite';
  inhalt.append(kopf);
  for (const g of GRUPPEN) {
    const abschnitt = el('section', 'tw-gruppe');
    const h = el('h3', '', 'tafelwahl.gruppe.' + g.id);
    h.id = 'tw-g-' + g.id;
    abschnitt.setAttribute('aria-labelledby', h.id);
    const raster = el('div', 'tw-kacheln');
    for (const roh of g.kacheln) {
      const kachel = { ...roh, stift: g.stift };
      const b = el('button', 'tw-kachel');
      b.type = 'button';
      b.dataset.kachel = kachel.id;
      b.dataset.tTitel = 'tafelwahl.' + kachel.id;
      const c = el('canvas', 'tw-bild');
      c.setAttribute('aria-hidden', 'true');
      bilder.push({ c, kachel });
      b.append(c, el('span', 'tw-name', 'tafelwahl.' + kachel.id));
      b.addEventListener('click', () => {
        wendeAn(kontext, kachel, { neueSeite: neuEl.checked });
        neuEl.checked = false;
        markiere(kontext);
      });
      raster.append(b);
    }
    abschnitt.append(h, raster);
    inhalt.append(abschnitt);
  }
  schuetzeKnoepfe(inhalt);
  fen = fenster({ id: 'tafelwahl', titel: 'tafelwahl.titel', inhalt, breite: 520, hoehe: 640, klasse: 'fenster-tafelwahl' });
  beiSprachwechsel(() => uebersetze(fen.el));
  uebersetze(fen.el);
  for (const n of ['seite', 'einstellungen', 'dokument']) k.an(n, () => { if (fen.offen) markiere(k); });
}

export function tafelWahlOffen() {
  return !!(fen && fen.offen);
}

export function oeffneTafelWahl(k) {
  kontext = k;
  if (!fen) baue(k);
  if (fen.offen) { fen.schliessen(); return; }
  fen.oeffnen();
  requestAnimationFrame(() => { maleAlle(); markiere(k); });
}
