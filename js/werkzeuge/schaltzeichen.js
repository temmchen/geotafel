// schaltzeichen.js – Werkzeug Schaltzeichen: Tipp setzt das gewählte Zeichen (Mitte und Anschlüsse im 5-mm-Raster),
// mit der Art „Leitung“ zieht man rechtwinklige Leitungen von Rasterpunkt zu Rasterpunkt. Art, Richtung, Größe
// und Farbe in der Kontextleiste. Zählpfeile für Spannung und Strom setzt das Werkzeug Pfeil.
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import { SCHALT_ARTEN, SCHALT_GROESSE, SCHALT_STUFEN, aufRaster, leitungsPunkte, passendeGroesse } from '../modell/typen-schaltzeichen.js';
import { zeichneSchaltzeichen } from '../ansicht/zeichner-schaltzeichen.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { BIB, artenIn, symbolSvg } from '../kern/symbolbib.js';

export const SCHALT_STIL = { farbe: 'tinte', staerke: 0.5, groesse: SCHALT_GROESSE, schaltart: 'widerstand', richtung: 0 };
export const WAHL = ['leitung', ...SCHALT_ARTEN];

const P = (d) => `<path d="${d}"/>`;
const K = '<circle cx="12" cy="12" r="5"/>';
const SYMBOLE = {
  schaltzeichen: P('M2 12h4M18 12h4') + '<rect x="6" y="9" width="12" height="6"/>',
  'schalt-leitung': P('M4 7h12v11h4') + '<circle cx="4" cy="7" r="1.2" fill="currentColor"/><circle cx="20" cy="18" r="1.2" fill="currentColor"/>',
  'schalt-widerstand': P('M2 12h4M18 12h4') + '<rect x="6" y="9" width="12" height="6"/>',
  'schalt-spule': P('M2 12h3a2 2 0 0 1 4 0a2 2 0 0 1 4 0a2 2 0 0 1 4 0a2 2 0 0 1 4 0h1'),
  'schalt-kondensator': P('M2 12h8.5M13.5 12H22M10.5 6v12M13.5 6v12'),
  'schalt-spannungsquelle': K + P('M2 12h20'),
  'schalt-stromquelle': K + P('M2 12h5M17 12h5M12 7v10'),
  'schalt-lampe': K + P('M2 12h5M17 12h5M8.5 8.5l7 7M8.5 15.5l7-7'),
  'schalt-schalter': P('M2 12h5M17 12h5M7 12l9-5'),
  'schalt-diode': P('M2 12h20M9 8l6 4-6 4zM15 8v8'),
  'schalt-voltmeter': K + P('M2 12h5M17 12h5M10 10l2 4.5 2-4.5'),
  'schalt-amperemeter': K + P('M2 12h5M17 12h5M10 14.5l2-5 2 5M10.8 13h2.4'),
  'schalt-masse': P('M12 4v10') + '<path d="M6 14h12" stroke-width="3"/>',
  'schalt-knoten': P('M3 12h18M12 3v18') + '<circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
  'schalt-richtung-0': P('M4 12h16M15 7l5 5-5 5'),
  'schalt-richtung-90': P('M12 20V4M7 9l5-5 5 5'),
  'schalt-richtung-180': P('M20 12H4M9 7l-5 5 5 5'),
  'schalt-richtung-270': P('M12 4v16M7 15l5 5 5-5'),
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);
// alle weiteren Zeichen der Bibliothek bekommen ihr Bild aus den Formen
for (const a of artenIn('et')) if (!hatSymbol('schalt-' + a)) registriereSymbol('schalt-' + a, symbolSvg(a).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''));

const stilVon = (k) => k.stil('schaltzeichen', SCHALT_STIL);
const artVon = (k) => { const a = stilVon(k).schaltart; return WAHL.includes(a) || (BIB[a] && BIB[a].bereich === 'et') ? a : 'widerstand'; };

let lage = null;        // [x, y] der Vorschau (im Raster)
let start = null;       // Anfang einer Leitung
let gedrueckt = false;

/// Weltpunkt des Ereignisses im 5-mm-Raster
function rasterOrt(e, k) {
  const f = k.fang(e, { raster: false });
  return [aufRaster(f.x), aufRaster(f.y)];
}

function zeichen(k, p) {
  const st = stilVon(k);
  const o = {
    id: neueId(), typ: 'schaltzeichen', art: artVon(k), x: p[0], y: p[1], groesse: passendeGroesse(artVon(k), st.groesse || SCHALT_GROESSE),
    stil: { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: 'voll' },
  };
  const grad = Number(st.richtung) || 0;
  if (grad && o.art !== 'knoten') o.drehung = grad * Math.PI / 180;
  return o;
}

function leitung(k, a, b) {
  const punkte = leitungsPunkte(a, b);
  if (!punkte.length) return null;
  const st = stilVon(k);
  const stil = { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: 'voll' };
  if (punkte.length === 4) return { id: neueId(), typ: 'strecke', von: [punkte[0], punkte[1]], bis: [punkte[2], punkte[3]], stil };
  return { id: neueId(), typ: 'polygon', punkte, geschlossen: false, stil };
}

registriereWerkzeug({
  id: 'schaltzeichen',
  gruppe: 'einfuegen',
  einfach: false,
  zeiger: 'crosshair',
  optionen: ['farbe'],
  farben: STIFT_FARBEN,
  stil: SCHALT_STIL,
  eigeneOptionen: (k0) => [
    { art: 'knopf', id: 'bibliothek', text: 'bib.oeffnen', symbol: 'bibliothek', setze: (k) => k.melde('symbolbib', { bereich: 'et', offen: true }) },
    {
      art: 'wahl', id: 'schaltart', text: 'schalt.art', kompakt: true,
      // Schnellwahl; ein Zeichen aus der Bibliothek steht zusätzlich dabei, solange es gewählt ist
      werte: [...new Set([...WAHL, artVon(k0)])].map((a) => ({ wert: a, text: 'schalt.' + a, symbol: 'schalt-' + a })),
      lies: (k) => artVon(k),
      setze: (k, w) => { const alt = artVon(k); k.setzeStil('schaltzeichen', { schaltart: w }); if (!WAHL.includes(alt)) k.melde('kontextleiste'); },
    },
    {
      art: 'wahl', id: 'richtung', text: 'schalt.richtung', kompakt: true,
      werte: [0, 90, 180, 270].map((g) => ({ wert: g, text: 'schalt.richtung.' + g, symbol: 'schalt-richtung-' + g })),
      lies: (k) => Number(stilVon(k).richtung) || 0,
      setze: (k, w) => k.setzeStil('schaltzeichen', { richtung: Number(w) || 0 }),
    },
    {
      art: 'wahl', id: 'groesse', text: 'schalt.groesse',
      werte: SCHALT_STUFEN.map((g) => ({ wert: g, text: 'schalt.groesse.' + g })),
      lies: (k) => stilVon(k).groesse || SCHALT_GROESSE,
      setze: (k, w) => k.setzeStil('schaltzeichen', { groesse: Number(w) || SCHALT_GROESSE }),
    },
  ],
  deaktiviert(k) { lage = null; start = null; gedrueckt = false; k.fangAus(); k.plane('aktiv'); },
  schweben(e, k) {
    if (gedrueckt) return;
    lage = rasterOrt(e, k);
    k.fangAus();
    k.plane('aktiv');
  },
  beginn(e, k) {
    gedrueckt = true;
    lage = rasterOrt(e, k);
    start = artVon(k) === 'leitung' ? lage : null;
    k.fangAus();
    k.plane('aktiv');
  },
  zug(e, k) {
    if (!gedrueckt) return;
    lage = rasterOrt(e, k);
    k.fangAus();
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!gedrueckt) return;
    const p = rasterOrt(e, k);
    gedrueckt = false;
    k.fangAus();
    const o = start ? leitung(k, start, p) : zeichen(k, p);
    start = null;
    lage = e.art === 'maus' || e.art === 'stift' ? p : null;
    if (o) k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
    else k.plane('aktiv');
  },
  abbruch(k) { gedrueckt = false; lage = null; start = null; k.fangAus(); k.plane('aktiv'); },
  zeichneAktiv(ctx, u, k) {
    if (!lage) return;
    u.inWelt(ctx);
    const st = stilVon(k);
    if (artVon(k) === 'leitung') {
      const farbe = u.farbe(st.farbe || 'tinte');
      ctx.strokeStyle = farbe;
      ctx.fillStyle = farbe;
      ctx.lineWidth = st.staerke || 0.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const punkte = start ? leitungsPunkte(start, lage) : [];
      if (punkte.length) {
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(punkte[0], punkte[1]);
        for (let i = 2; i < punkte.length; i += 2) ctx.lineTo(punkte[i], punkte[i + 1]);
        ctx.stroke();
      }
      // Rasterpunkt unter dem Zeiger
      ctx.globalAlpha = gedrueckt ? 0.8 : 0.45;
      ctx.beginPath();
      ctx.arc(lage[0], lage[1], 0.9, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.globalAlpha = gedrueckt ? 0.7 : 0.35;
    zeichneSchaltzeichen(ctx, zeichen(k, lage), u);
  },
});
