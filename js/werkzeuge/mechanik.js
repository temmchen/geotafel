// mechanik.js – Werkzeug Mechanik (Gruppe Einfügen): Lager, Kräfte, Momente und Bauteile der Technischen Mechanik.
//   Zeichen fester Größe (Festlager, Loslager, Einspannung, Moment, Rolle …) setzt ein Tipp; sie rasten an Punkten,
//   Enden und am Raster ein und sind Objekte vom Typ schaltzeichen (Formen aus js/kern/symbolbib.js).
//   Elemente von Punkt zu Punkt (Balken, Träger, Stab, Seil, Feder, Dämpfer, Streckenlast, Dreieckslast, Boden,
//   Wirkungslinie, Mittellinie) zieht man oder tippt Länge und Winkel ein (Typ mechanik); „Kraft“ legt einen
//   Kraftvektor F₁, F₂ … mit Maßstab 1 cm ≙ 10 N an (Typ vektor, weiter bearbeitbar mit dem Werkzeug Vektor).
import { neueId } from '../modell/objekte.js';
import '../modell/typen-mechanik.js';
import { MECH_STRECKEN, MECH_HOEHE } from '../modell/typen-mechanik.js';
import { zeichneMechanik } from '../ansicht/zeichner-mechanik.js';
import { zeichneSchaltzeichen } from '../ansicht/zeichner-schaltzeichen.js';
import { zeichneVektor } from '../ansicht/zeichner-vektor.js';
import '../modell/typen-vektor.js';
import { naechsterName, KRAFT_MASSSTAB } from '../kern/vektor.js';
import { BIB, artenIn, symbolSvg } from '../kern/symbolbib.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { konstruktionsWerkzeug, punktAblauf, gummi } from './punkt.js';
import { streckenMass } from './strecke.js';

export const MECH_STIL = { farbe: 'tinte', staerke: 0.5, groesse: 20, mechart: 'festlager', richtung: 0, hoehe: 10 };
export const MECH_PUNKTE = artenIn('mech');
export const MECH_ZUG = [...MECH_STRECKEN, 'kraft'];
const SCHNELL = ['festlager', 'loslager', 'einspannung', 'balken', 'kraft', 'momentLinks', 'momentRechts', 'streckenlast', 'feder'];
const GROESSEN = [10, 20, 30, 40];

const P = (d) => `<path d="${d}"/>`;
const innen = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const ZUG_SYMBOLE = {
  balken: '<path d="M3 12h18" stroke-width="3.4" stroke-linecap="butt"/>',
  traeger: '<rect x="3" y="9" width="18" height="6"/>',
  stab: P('M6 12h12') + '<circle cx="4.5" cy="12" r="1.6"/><circle cx="19.5" cy="12" r="1.6"/>',
  seil: '<path d="M3 16L21 8" stroke-width="1"/>',
  feder: P('M2.5 12h3l1.5-4 3 8 3-8 3 8 1.5-4h4'),
  daempfer: P('M2.5 12h8.5M11 9v6M8 8h8v8H8M16 12h5.5'),
  streckenlast: P('M3 6h18M3 17h18') + P('M4.5 6v9M9.5 6v9M14.5 6v9M19.5 6v9') + '<path d="M4.5 17l-1.5-3h3zM9.5 17l-1.5-3h3zM14.5 17l-1.5-3h3zM19.5 17l-1.5-3h3z" fill="currentColor" stroke="none"/>',
  dreieckslast: P('M3 17h18M3 17L21 6') + P('M9.5 13v2M14.5 10v5M19.5 7v8') + '<path d="M14.5 17l-1.5-3h3zM19.5 17l-1.5-3h3z" fill="currentColor" stroke="none"/>',
  boden: '<path d="M3 10h18" stroke-width="2.2"/>' + P('M6 10l-3 4M10 10l-3 4M14 10l-3 4M18 10l-3 4M21 11.5l-2 2.5'),
  wirkungslinie: '<path d="M3 17L21 7" stroke-dasharray="3 2.4"/>',
  mittellinie: '<path d="M3 12h18" stroke-dasharray="6 2 1 2"/>',
  kraft: '<path d="M5 19L16 8" stroke-width="2"/><path d="M19.5 4.5l-6.3 2.2 4.1 4.1z" fill="currentColor" stroke="none"/><text x="7" y="10" font-size="8" text-anchor="middle" fill="currentColor" stroke="none" font-style="italic">F</text>',
};
/// Bild einer Mechanik-Art (ganzes <svg>) für Kacheln
export function mechSvg(art) {
  if (BIB[art]) return symbolSvg(art);
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (ZUG_SYMBOLE[art] || '') + '</svg>';
}
if (!hatSymbol('mechanik')) {
  registriereSymbol('mechanik', '<path d="M2.5 9h19" stroke-width="2.6" stroke-linecap="butt"/>' + P('M6 10.2l-3 5.3h6z') + P('M2.5 18.5h7M4.5 18.5l-1.5 2M7.5 18.5l-1.5 2')
    + P('M18 10.2l-3 5.3h6z') + P('M14.5 17.5h7') + P('M12 2.5v4') + '<path d="M12 8l-1.6-3h3.2z" fill="currentColor" stroke="none"/>');
}
for (const a of [...MECH_PUNKTE, ...MECH_ZUG]) if (!hatSymbol('mech-' + a)) registriereSymbol('mech-' + a, innen(mechSvg(a)));
for (const g of [0, 90, 180, 270]) {
  const d = { 0: 'M4 12h16M15 7l5 5-5 5', 90: 'M12 20V4M7 9l5-5 5 5', 180: 'M20 12H4M9 7l-5 5 5 5', 270: 'M12 4v16M7 15l5 5 5-5' }[g];
  if (!hatSymbol('schalt-richtung-' + g)) registriereSymbol('schalt-richtung-' + g, P(d));
}

const stilVon = (k) => k.stil('mechanik', MECH_STIL);
export const mechArt = (k) => { const a = stilVon(k).mechart; return BIB[a] && BIB[a].bereich === 'mech' ? a : (MECH_ZUG.includes(a) ? a : 'festlager'); };
const istZug = (k) => MECH_ZUG.includes(mechArt(k));
const linienStil = (k) => { const st = stilVon(k); return { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: 'voll' }; };

/// Zeichen fester Größe am Punkt p
function zeichen(k, p) {
  const st = stilVon(k);
  const o = { id: neueId(), typ: 'schaltzeichen', art: mechArt(k), x: p[0], y: p[1], groesse: st.groesse || 20, stil: linienStil(k) };
  const grad = Number(st.richtung) || 0;
  if (grad) o.drehung = grad * Math.PI / 180;
  return o;
}

/// Element von a nach b (oder null)
function zugObjekt(k, a, b, vorschau = false) {
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5) return null;
  const art = mechArt(k);
  if (art === 'kraft') {
    return {
      id: neueId(), typ: 'vektor', von: [a[0], a[1]], bis: [b[0], b[1]],
      name: vorschau ? 'F' : naechsterName(k.seite().objekte, true), massstab: { ...KRAFT_MASSSTAB }, stil: linienStil(k),
    };
  }
  const o = { id: neueId(), typ: 'mechanik', art, von: [a[0], a[1]], bis: [b[0], b[1]], stil: linienStil(k) };
  if (MECH_HOEHE[art]) {
    const h = Number(stilVon(k).hoehe) || MECH_HOEHE[art];
    o.hoehe = art === 'traeger' ? Math.max(2, h / 2.5) : h;
  }
  return o;
}

let lage = null;       // Vorschau eines Zeichens fester Größe [x, y]
let gedrueckt = false;

const ablauf = punktAblauf({
  anzahl: 2,
  ziehenBei: (i) => i === 0,
  polar: true,
  mass: (vor, z) => streckenMass(vor[0], z),
  vorschau(ctx, u, vor, z, e, k) {
    if (!z) return;
    const o = zugObjekt(k, vor[0], z, true);
    if (o) {
      ctx.save();
      ctx.globalAlpha *= 0.8;
      if (o.typ === 'vektor') zeichneVektor(ctx, { ...o, id: o.id + '~' }, u); else zeichneMechanik(ctx, o, u);
      ctx.restore();
    }
    gummi(ctx, u, vor[0], z);
  },
  fertig(punkte, infos, e, k) {
    const o = zugObjekt(k, punkte[0], punkte[1]);
    return o ? [o] : [];
  },
});

const ort = (e, k) => { const f = k.fang(e); return [f.x, f.y]; };

konstruktionsWerkzeug({
  id: 'mechanik',
  gruppe: 'einfuegen',
  einfach: false,
  polar: true,
  optionen: ['farbe', 'staerke'],
  farben: STIFT_FARBEN,
  stil: MECH_STIL,
  eigeneOptionen: (k) => {
    const liste = [
      { art: 'knopf', id: 'bibliothek', text: 'bib.oeffnen', symbol: 'bibliothek', setze: (kk) => kk.melde('symbolbib', { bereich: 'mech', offen: true }) },
      {
        art: 'wahl', id: 'mechart', text: 'mech.art', kompakt: true,
        // die Schnellwahl zeigt immer auch das gerade gewählte Zeichen
        werte: [...new Set([...SCHNELL, mechArt(k)])].map((a) => ({ wert: a, text: 'mech.' + a, symbol: 'mech-' + a })),
        lies: (kk) => mechArt(kk),
        setze: (kk, w) => { kk.setzeStil('mechanik', { mechart: w }); ablauf.zuruecksetzen(kk); kk.melde('kontextleiste'); },
      },
    ];
    if (istZug(k)) {
      if (MECH_HOEHE[mechArt(k)]) {
        liste.push({ art: 'regler', id: 'hoehe', text: 'mech.hoehe', min: 4, max: 40, schritt: 1, einheit: 'mm', lies: (kk) => Number(stilVon(kk).hoehe) || 10, setze: (kk, w) => kk.setzeStil('mechanik', { hoehe: w }) });
      }
    } else {
      liste.push({
        art: 'wahl', id: 'richtung', text: 'schalt.richtung', kompakt: true,
        werte: [0, 90, 180, 270].map((g) => ({ wert: g, text: 'schalt.richtung.' + g, symbol: 'schalt-richtung-' + g })),
        lies: (kk) => Number(stilVon(kk).richtung) || 0,
        setze: (kk, w) => kk.setzeStil('mechanik', { richtung: Number(w) || 0 }),
      }, {
        art: 'wahl', id: 'groesse', text: 'schalt.groesse',
        werte: GROESSEN.map((g) => ({ wert: g, text: 'schalt.groesse.' + g })),
        lies: (kk) => stilVon(kk).groesse || 20,
        setze: (kk, w) => kk.setzeStil('mechanik', { groesse: Number(w) || 20 }),
      });
    }
    return liste;
  },
  schweben(e, k) {
    if (istZug(k)) { lage = null; ablauf.schweben(e, k); return; }
    if (gedrueckt) return;
    lage = ort(e, k);
    k.plane('aktiv');
  },
  beginn(e, k) {
    if (istZug(k)) { ablauf.beginn(e, k); return; }
    gedrueckt = true;
    lage = ort(e, k);
    k.plane('aktiv');
  },
  zug(e, k) {
    if (istZug(k)) { ablauf.zug(e, k); return; }
    if (!gedrueckt) return;
    lage = ort(e, k);
    k.plane('aktiv');
  },
  ende(e, k) {
    if (istZug(k)) { ablauf.ende(e, k); return; }
    if (!gedrueckt) return;
    const p = ort(e, k);
    gedrueckt = false;
    k.fangAus();
    lage = e.art === 'maus' || e.art === 'stift' ? p : null;
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: zeichen(k, p) });
  },
  abbruch(k) {
    if (gedrueckt || lage) { gedrueckt = false; lage = null; k.fangAus(); k.plane('aktiv'); }
    ablauf.abbruch(k);
  },
  zuruecksetzen(k) { gedrueckt = false; lage = null; ablauf.zuruecksetzen(k); },
  offen: () => ablauf.offen(),
  zeichneAktiv(ctx, u, k) {
    if (istZug(k)) { ablauf.zeichneAktiv(ctx, u, k); return; }
    if (!lage) return;
    u.inWelt(ctx);
    ctx.globalAlpha = gedrueckt ? 0.7 : 0.35;
    zeichneSchaltzeichen(ctx, zeichen(k, lage), u);
  },
});
