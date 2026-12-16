// masse.js – Werkzeug Bemaßung (Gruppe 'konstruieren', ohne Taste). Arten in der Kontextleiste: Länge, Radius,
// Durchmesser, Winkel; dazu Einheit (cm, mm), Nachkommastellen und Beschriftung (Wert, Name = Wert, nur Name).
//   Mit „Name = Wert“ oder „nur Name“ fragt nach dem Ablegen ein kleines Fenster nach dem Namen (Vorschlag a, b …,
//   α, β …, r, d; griechische Buchstaben per Knopf, Index mit _ wie x_1). Leerer Name: das Maß zeigt den Wert.
//   Länge:   Strecke oder Polygon-/Rechteckseite antippen → Maß am Objekt (wandert mit); beim Ziehen quer zur Strecke
//            stellt man den Abstand der Maßlinie ein. Oder zwei Punkte nacheinander antippen (gefangen) → freies Maß.
//   Radius, Durchmesser: Kreis oder Bogen antippen, die Tippstelle gibt die Richtung (Ziehen dreht die Maßlinie).
//   Winkel:  zwei Linien nacheinander antippen; gemessen wird der Winkel zwischen den angetippten Schenkeln, Ziehen
//            stellt den Radius des Maßbogens ein.
import { registriereWerkzeug } from './register.js';
import { neueId, fangPunkte } from '../modell/objekte.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { zeichneMass } from '../ansicht/zeichner-mass.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { punkteAusBezug, massTextGanz, naechsterMassName, VERSATZ, WINKEL_RADIUS } from '../kern/mass.js';
import { oeffneNamenEingabe, schliesseNamenEingabe } from '../panels/namen-eingabe.js';
import { winkelAusLinien } from '../kern/hilfskonstruktion.js';
import { winkelVon } from '../kern/schnitt.js';
import {
  starkerPunkt, gefangenerPunkt, linieAm, hebeHervor, markierePunkte, meldeEsc,
  STRECKEN_ARTEN, GERADEN_ARTEN, KREIS_ARTEN,
} from './hilfen.js';

const ID = 'masse';
const STIL = { farbe: 'tinte', staerke: 0.25, art: 'voll', modus: 'laenge', einheit: 'cm', stellen: 1, anzeige: 'wert' };
const TIPP_PX = 8;           // weiter bewegt = gezogen (wie in eingabe/zeiger-ereignisse.js)

const r3 = (v) => Math.round(v * 1000) / 1000;

let erster = null;           // Länge: { art: 'punkt', p }; Winkel: { art: 'linie', linie, o, index, tipp }
let entwurf = null;          // entstehendes Maß (vorläufiges Objekt mit punkte)
let wartet = null;           // beim Loslassen zu merken: { art: 'punkt', p } | { art: 'linie', … } | { meldung }
let druck = null;            // { sx, sy, weit }

function zuruecksetzen() {
  erster = null;
  entwurf = null;
  wartet = null;
  druck = null;
}

function stil(k) {
  return k.stil(ID, STIL);
}

/// Grundgerüst eines neuen Maßes aus dem Stil des Werkzeugs
function neuesMass(k, felder) {
  const st = stil(k);
  const anzeige = st.anzeige === 'beides' || st.anzeige === 'name' ? st.anzeige : null;
  return {
    ...(anzeige ? { anzeige } : {}),
    typ: 'mass',
    einheit: st.einheit === 'mm' ? 'mm' : 'cm',
    stellen: [0, 1, 2].includes(st.stellen) ? st.stellen : 1,
    stil: { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.25, art: 'voll' },
    ...felder,
  };
}

/// Normale (links der Richtung a → b, wie am Bildschirm gesehen) als Einheitsvektor
function normale(p) {
  const dx = p[2] - p[0], dy = p[3] - p[1], l = Math.hypot(dx, dy) || 1;
  return [dy / l, -dx / l];
}

/// Seite der Maßlinie beim Tippen: bei Vielecken außen, sonst oben bzw. links
function vorzugsSeite(o, p) {
  const n = normale(p);
  if (o && (o.typ === 'polygon' || o.typ === 'rechteck')) {
    const ecken = fangPunkte(o).filter((q) => q[2] === 'ende');
    if (ecken.length >= 3) {
      const cx = ecken.reduce((s, q) => s + q[0], 0) / ecken.length, cy = ecken.reduce((s, q) => s + q[1], 0) / ecken.length;
      const mx = (p[0] + p[2]) / 2, my = (p[1] + p[3]) / 2;
      return (mx - cx) * n[0] + (my - cy) * n[1] >= 0 ? 1 : -1;
    }
  }
  if (Math.abs(n[1]) > 1e-9) return n[1] < 0 ? 1 : -1;
  return n[0] < 0 ? 1 : -1;
}

/// aktuelle Punkte des Entwurfs (aus dem Bezug der Seite, sonst seine eigenen)
function entwurfPunkte(k, o) {
  if (o.an === undefined) return o.punkte;
  const finde = (id) => k.seite().objekte.find((x) => x.id === id) || null;
  return punkteAusBezug(o, finde(o.an), o.an2 !== undefined ? finde(o.an2) : null) || o.punkte;
}

function beginnLaenge(e, k) {
  if (erster) {
    const p = gefangenerPunkt(e, k, { von: erster.p });
    if (Math.hypot(p[0] - erster.p[0], p[1] - erster.p[1]) < 1e-6) { wartet = null; return; }
    const punkte = [...erster.p, ...p];
    entwurf = neuesMass(k, { art: 'laenge', punkte, versatz: VERSATZ * vorzugsSeite(null, punkte) });
    return;
  }
  const sp = starkerPunkt(e, k);
  if (sp) { wartet = { art: 'punkt', p: sp }; return; }
  const l = linieAm(e, k, STRECKEN_ARTEN);
  if (l) {
    const punkte = [l.linie.a[0], l.linie.a[1], l.linie.b[0], l.linie.b[1]];
    const felder = { art: 'laenge', an: l.o.id, punkte, versatz: VERSATZ * vorzugsSeite(l.o, punkte) };
    if (l.o.typ !== 'strecke') felder.seite = l.index;
    entwurf = neuesMass(k, felder);
    return;
  }
  wartet = { art: 'punkt', p: gefangenerPunkt(e, k) };
}

function beginnKreis(e, k, art) {
  const l = linieAm(e, k, KREIS_ARTEN);
  if (!l) { wartet = { meldung: 'masse.kreis' }; return; }
  const m = l.linie.m;
  entwurf = neuesMass(k, { art, an: l.o.id, punkte: [m[0], m[1], l.linie.r], winkel: winkelVon(m[0], m[1], e.x, e.y) });
}

function beginnWinkel(e, k) {
  const l = linieAm(e, k, GERADEN_ARTEN);
  if (!l) { wartet = { meldung: 'hilfen.erstLinie' }; return; }
  if (!erster) { wartet = { art: 'linie', linie: l.linie, o: l.o, index: l.index, tipp: [e.x, e.y] }; return; }
  if (l.o.id === erster.o.id && l.index === erster.index) { wartet = { meldung: 'masse.zweiteLinie' }; return; }
  const w = winkelAusLinien(erster.linie, l.linie, erster.tipp, [e.x, e.y]);
  if (!w) { wartet = { meldung: 'hilfen.parallel' }; return; }
  const felder = { art: 'winkel', an: erster.o.id, an2: l.o.id, richtung: [w.r1, w.r2], versatz: WINKEL_RADIUS };
  if (erster.o.typ === 'polygon' || erster.o.typ === 'rechteck') felder.seite = erster.index;
  if (l.o.typ === 'polygon' || l.o.typ === 'rechteck') felder.seite2 = l.index;
  const o = neuesMass(k, felder);
  o.punkte = entwurfPunkte(k, { ...o, punkte: null });
  if (!o.punkte) { wartet = { meldung: 'hilfen.parallel' }; return; }
  entwurf = o;
}

/// stellt beim Ziehen Abstand, Richtung oder Radius ein
function ziehe(e, k) {
  const o = entwurf;
  const p = entwurfPunkte(k, o);
  if (!p) return;
  if (o.art === 'laenge') {
    const n = normale(p);
    const v = (e.x - p[0]) * n[0] + (e.y - p[1]) * n[1];
    o.versatz = Math.round(v * 2) / 2;
  } else if (o.art === 'radius' || o.art === 'durchmesser') {
    const w = winkelVon(p[0], p[1], e.x, e.y);
    o.winkel = Math.round(w * 180 / Math.PI) * Math.PI / 180;
  } else if (o.art === 'winkel') {
    o.versatz = Math.max(4, Math.round(Math.hypot(e.x - p[0], e.y - p[1]) * 2) / 2);
  }
  k.zeigeMass(massTextGanz(o, p), e.x, e.y);
}

function lege(k, e) {
  const o = entwurf;
  entwurf = null;
  erster = null;
  const p = entwurfPunkte(k, o);
  if (!p) return;
  const objekt = { ...o, id: neueId(), punkte: p.map(r3) };
  if (Number.isFinite(objekt.versatz)) objekt.versatz = r3(objekt.versatz);
  if (Number.isFinite(objekt.winkel)) objekt.winkel = Math.round(objekt.winkel * 1e6) / 1e6;
  const seite = k.seite();
  if (!objekt.anzeige) { k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt }); return; }
  // mit Namen: erst nach der Eingabe ablegen (Abbrechen verwirft das Maß)
  const r = k.flaeche && k.flaeche.getBoundingClientRect ? k.flaeche.getBoundingClientRect() : { left: 0, top: 0 };
  oeffneNamenEingabe({
    name: naechsterMassName(objekt.art, seite.objekte),
    sx: r.left + (e ? e.sx : 0), sy: r.top + (e ? e.sy : 0),
    titel: 'namen.titel.mass',
    uebernehmen(name) {
      const neu = { ...objekt };
      if (name) neu.name = name;
      else delete neu.anzeige;
      if (k.seite().id !== seite.id) return;
      k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt: neu });
      k.plane();
    },
  });
}

export const masse = registriereWerkzeug({
  id: ID,
  // eigene Gruppe „Messen“: immer direkt in der Leiste sichtbar (nie in einer eingeklappten Gruppe)
  gruppe: 'messen',
  zeiger: 'crosshair',
  optionen: ['farbe'],
  farben: STIFT_FARBEN,
  stil: STIL,

  aktiviert(k) { zuruecksetzen(); meldeEsc(k, ID, { offen: () => !!erster, zuruecksetzen }); },
  deaktiviert(k) { zuruecksetzen(); schliesseNamenEingabe(); k.fangAus(); k.massAus(); },

  beginn(e, k) {
    meldeEsc(k, ID, { offen: () => !!erster, zuruecksetzen });
    druck = { sx: e.sx, sy: e.sy, weit: false };
    entwurf = null;
    wartet = null;
    const modus = stil(k).modus;
    if (modus === 'radius' || modus === 'durchmesser') beginnKreis(e, k, modus);
    else if (modus === 'winkel') beginnWinkel(e, k);
    else beginnLaenge(e, k);
    k.plane();
  },

  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) druck.weit = true;
    if (entwurf && druck.weit) ziehe(e, k);
    k.plane();
  },

  ende(e, k) {
    if (!druck) return;
    druck = null;
    k.fangAus();
    k.massAus();
    if (entwurf) lege(k, e);
    else if (wartet && wartet.meldung) meldung(k.t(wartet.meldung));
    else if (wartet) erster = wartet;
    wartet = null;
    k.plane();
  },

  abbruch(k) {
    druck = null;
    entwurf = null;
    wartet = null;
    k.fangAus();
    k.massAus();
    k.plane();
  },

  schweben(e, k) {
    // Fang-Markierung für den zweiten Punkt eines freien Maßes
    if (erster && erster.art === 'punkt') gefangenerPunkt(e, k, { von: erster.p });
  },

  zeichneAktiv(ctx, u, k) {
    if (!erster && !entwurf) return;
    u.inWelt(ctx);
    if (erster && erster.art === 'linie') hebeHervor(ctx, u, erster.linie);
    if (erster && erster.art === 'punkt') markierePunkte(ctx, u, [erster.p]);
    if (entwurf) {
      const p = entwurfPunkte(k, entwurf);
      if (p) zeichneMass(ctx, { ...entwurf, an: undefined, an2: undefined, punkte: p }, u);
    }
  },

  eigeneOptionen(k) {
    const setze = (felder) => { zuruecksetzen(); k.setzeStil(ID, felder); k.plane(); };
    return [
      {
        art: 'wahl', id: 'modus', text: 'masse.modus',
        werte: [
          { wert: 'laenge', text: 'masse.laenge', symbol: 'masse-laenge' },
          { wert: 'radius', text: 'masse.radius', symbol: 'masse-radius' },
          { wert: 'durchmesser', text: 'masse.durchmesser', symbol: 'masse-durchmesser' },
          { wert: 'winkel', text: 'masse.winkel', symbol: 'masse-winkel' },
        ],
        lies: (kk) => stil(kk).modus,
        setze: (kk, w) => setze({ modus: w }),
      },
      {
        art: 'wahl', id: 'einheit', text: 'masse.einheit',
        werte: [{ wert: 'cm', text: 'masse.cm' }, { wert: 'mm', text: 'masse.mm' }],
        lies: (kk) => stil(kk).einheit,
        setze: (kk, w) => setze({ einheit: w }),
      },
      {
        art: 'wahl', id: 'stellen', text: 'masse.stellen',
        werte: [{ wert: 0, text: 'masse.stellen0' }, { wert: 1, text: 'masse.stellen1' }, { wert: 2, text: 'masse.stellen2' }],
        lies: (kk) => stil(kk).stellen,
        setze: (kk, w) => setze({ stellen: w }),
      },
      {
        art: 'wahl', id: 'anzeige', text: 'masse.anzeige',
        werte: [
          { wert: 'wert', text: 'masse.anzeige.wert' },
          { wert: 'beides', text: 'masse.anzeige.beides' },
          { wert: 'name', text: 'masse.anzeige.name' },
        ],
        lies: (kk) => stil(kk).anzeige || 'wert',
        setze: (kk, w) => setze({ anzeige: w }),
      },
    ];
  },
});

// ---------- Symbole ----------

const P = (d) => `<path d="${d}"/>`;
const PUNKT = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const SPITZE = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;

const LAENGE = P('M3 19.5v-9M21 19.5v-9M4.5 13h15') + SPITZE('M3.6 13l3.4-1.6v3.2z') + SPITZE('M20.4 13L17 11.4v3.2z') +
  P('M9.5 8.5h5') + P('M3 19.5h18');
registriereSymbol('masse', LAENGE);
registriereSymbol('masse-laenge', LAENGE);
registriereSymbol('masse-radius', '<circle cx="12" cy="12" r="8.5"/>' + PUNKT(12, 12, 1.4) + P('M12 12l4.8-4.8') + SPITZE('M18 6l-3.6 1.3 2.3 2.3z'));
registriereSymbol('masse-durchmesser', '<circle cx="12" cy="12" r="8.5"/>' + P('M7.2 16.8l9.6-9.6') + SPITZE('M18 6l-3.6 1.3 2.3 2.3z') + SPITZE('M6 18l3.6-1.3-2.3-2.3z'));
registriereSymbol('masse-winkel', P('M3.5 19.5h17M3.5 19.5L15 5') + P('M14.5 19.3a11 11 0 0 0-2.6-7.1') + SPITZE('M14.5 19.5l-1.3-3.2 2.6-.3z') + SPITZE('M11.3 11.6l3 1.5-1.9 1.7z'));
