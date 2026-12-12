// hilfen.js – Konstruktionshilfen (Gruppe 'konstruieren', ohne Tasten): Mittelpunkt, Lot, Parallele,
// Mittelsenkrechte, Winkelhalbierende, Tangente an einen Kreis; dazu die Aktion „Hilfslinien aus“.
// Ablauf: Linien, Kreise und Punkte nacheinander antippen; ist alles beisammen, entsteht das Ergebnis als EINE
// Gruppe von Operationen. Linien des Ergebnisses sind gestrichelte graue Hilfslinien (Feld `hilfslinie: true`), die
// sich mit „Hilfslinien aus“ aus- und wieder einblenden lassen; Punkte (Mittelpunkt, Berührpunkte) bleiben sichtbar.
// Die Rechnungen stehen in kern/hilfskonstruktion.js. Gemeinsame Helfer (Einordnen eines Tipps, Hervorheben) nutzt
// auch werkzeuge/masse.js.
import { registriereWerkzeug, registriereAktion } from './register.js';
import { neueId } from '../modell/objekte.js';
import { zeichneObjekt } from '../ansicht/zeichner.js';
import { geradenEnden } from '../ansicht/zeichner-geo.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import {
  lot, parallele, mittelsenkrechte, winkelhalbierende, winkelAusLinien, tangenten, mitte, freierName, linieBei, einheit,
} from '../kern/hilfskonstruktion.js';

// ---------- gemeinsame Helfer ----------

export const STARKE_PUNKTE = new Set(['punkt', 'ende', 'schnitt']);
export const GERADEN_ARTEN = new Set(['strecke', 'gerade', 'halbgerade']);
export const STRECKEN_ARTEN = new Set(['strecke']);
export const KREIS_ARTEN = new Set(['kreis', 'bogen']);
const AUF_TOL = 0.01;        // mm: so nah liegt ein gefangener Punkt auf Linie oder Kreis

export const HILFS_STIL = { farbe: 'grau', staerke: 0.35, art: 'strich' };
const ZEICHEN_STIL = { farbe: 'grau', staerke: 0.35, art: 'voll' };

const r3 = (v) => Math.round(v * 1000) / 1000;
const rp = (p) => [r3(p[0]), r3(p[1])];

/// Fangradius in mm zum Ereignis (Finger: größer)
export function fangTol(e, k) {
  return (e.art === 'finger' ? 1.5 : 1) * k.einstellungen.fangRadius / k.kamera.massstab;
}

/// Punkt, Endpunkt oder Schnittpunkt nahe am Ereignis (ohne Raster) → [x, y] oder null
export function starkerPunkt(e, k) {
  const f = k.fang(e, { arten: STARKE_PUNKTE, raster: false, still: true });
  return f && STARKE_PUNKTE.has(f.art) ? [f.x, f.y] : null;
}

/// gefangener Punkt zum Ereignis (alle Fang-Arten) → [x, y]
export function gefangenerPunkt(e, k, opt = {}) {
  const f = k.fang(e, opt);
  return [f.x, f.y];
}

/// Linie eines Objekts der Seite am Ereignis → { o, index, linie, abstand } oder null
export function linieAm(e, k, arten) {
  return linieBei(k.seite().objekte, e.x, e.y, fangTol(e, k), arten);
}

const akzent = (u) => (u.dunkel ? '#FFD34D' : '#E8590C');

/// hebt eine Linie (schnitt.js) breit und halbtransparent hervor; Kontext in Weltkoordinaten
export function hebeHervor(ctx, u, l) {
  const m = u.massstab || 1;
  ctx.save();
  ctx.strokeStyle = akzent(u);
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 7 / m;
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  ctx.beginPath();
  if (l.art === 'kreis' || l.art === 'bogen') {
    if (l.art === 'kreis') ctx.arc(l.m[0], l.m[1], l.r, 0, Math.PI * 2);
    else ctx.arc(l.m[0], l.m[1], l.r, -l.start, -l.ende, true);
  } else {
    const [p, q] = l.art === 'strecke' ? [l.a, l.b] : geradenEnden(l.a, l.b, u, l.art === 'halbgerade');
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
  ctx.restore();
}

/// markiert gewählte Punkte (feste Größe am Bildschirm); Kontext in Weltkoordinaten
export function markierePunkte(ctx, u, punkte) {
  const m = u.massstab || 1;
  ctx.save();
  ctx.setLineDash([]);
  for (const p of punkte) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], 5.5 / m, 0, Math.PI * 2);
    ctx.fillStyle = akzent(u);
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 / m;
    ctx.strokeStyle = u.dunkel ? '#000000' : '#FFFFFF';
    ctx.stroke();
  }
  ctx.restore();
}

/// Esc zwischen zwei Tipps verwirft die begonnene Auswahl (vor der allgemeinen Tastatur)
const offeneWerkzeuge = new Map();     // id → { offen(), zuruecksetzen() }
let escEingerichtet = false;
export function meldeEsc(k, id, fns) {
  offeneWerkzeuge.set(id, fns);
  if (escEingerichtet || typeof window === 'undefined') return;
  escEingerichtet = true;
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || ev.defaultPrevented) return;
    const w = offeneWerkzeuge.get(k.zustand.werkzeug);
    if (!w || !w.offen() || (k.eingabe && k.eingabe.modus !== null)) return;
    w.zuruecksetzen();
    k.plane();
    ev.preventDefault();
  }, true);
}

// ---------- Ergebnisobjekte ----------

function hilfsObjekt(typ, felder) {
  return { id: neueId(), typ, ...felder, stil: { ...HILFS_STIL }, hilfslinie: true };
}

// ungerundet: Richtungen bleiben exakt (gerundete Endpunkte im Abstand von 20 mm kippen sie um bis zu 1e-4 rad)
const linienObjekt = (typ, von, bis) => hilfsObjekt(typ, { von: [von[0], von[1]], bis: [bis[0], bis[1]] });

/// Rechter-Winkel-Zeichen am Scheitel s zwischen den Richtungen ua und ub (Einheitsvektoren)
function rechterWinkel(s, ua, ub) {
  const l = 6;
  return {
    id: neueId(), typ: 'winkel', scheitel: rp(s), a: rp([s[0] + ua[0] * l, s[1] + ua[1] * l]),
    b: rp([s[0] + ub[0] * l, s[1] + ub[1] * l]), radius: 4, stellen: 0, ohneText: true,
    stil: { ...ZEICHEN_STIL }, hilfslinie: true,
  };
}

function punktObjekt(p, name = null) {
  const o = { id: neueId(), typ: 'punkt', x: r3(p[0]), y: r3(p[1]), form: 'kreuz', stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } };
  if (name) o.name = name;
  return o;
}

const punktNamen = (k) => k.seite().objekte.filter((o) => o.typ === 'punkt' && o.name).map((o) => o.name);

/// Richtung entlang der Linie l, die vom Punkt f zur Mitte des sichtbaren Teils zeigt (für das Winkelzeichen)
function richtungZurLinie(l, f) {
  const u = einheit([l.b[0] - l.a[0], l.b[1] - l.a[1]]);
  if (l.art !== 'strecke') return u;
  const m = mitte(l.a, l.b);
  return (m[0] - f[0]) * u[0] + (m[1] - f[1]) * u[1] >= 0 ? u : [-u[0], -u[1]];
}

// ---------- Ablauf der Hilfen ----------

// Auswahl je Schritt: 'punkt' | 'linie' | 'kreis' | 'punktOderStrecke' | 'punktOderLinie'
// Gewähltes: { art: 'punkt', p } | { art: 'linie' | 'kreis', linie, o, index, tipp: [x, y] }

function hilfe(def) {
  let gewaehlt = [];
  let druck = null;         // { sx, sy }
  let zeiger = null;        // [x, y] gefangener Zeigerpunkt für die Vorschau

  const zuruecksetzen = () => { gewaehlt = []; druck = null; zeiger = null; };

  function nimm(e, k) {
    const erw = def.erwartet(gewaehlt);
    const oder = erw.startsWith('punktOder');
    if (erw === 'punkt') return { art: 'punkt', p: gefangenerPunkt(e, k) };
    if (oder) {
      const p = starkerPunkt(e, k);
      if (p) return { art: 'punkt', p };
    }
    const arten = erw === 'kreis' ? KREIS_ARTEN : erw === 'punktOderStrecke' ? STRECKEN_ARTEN : GERADEN_ARTEN;
    const l = linieAm(e, k, arten);
    if (l) return { art: erw === 'kreis' ? 'kreis' : 'linie', linie: l.linie, o: l.o, index: l.index, tipp: [e.x, e.y] };
    if (oder) return { art: 'punkt', p: gefangenerPunkt(e, k) };
    meldung(k.t(erw === 'kreis' ? 'hilfen.erstKreis' : 'hilfen.erstLinie'));
    return null;
  }

  function fuehreAus(k) {
    const r = def.bauen(gewaehlt, k);
    gewaehlt = [];
    if (!r) return;
    if (r.meldung) { meldung(k.t(r.meldung)); return; }
    const seite = k.seite().id;
    k.fuehreAus({ art: 'gruppe', ops: r.objekte.map((o) => ({ art: 'hinzufuegen', seite, objekt: o })) });
  }

  return registriereWerkzeug({
    id: def.id,
    gruppe: 'konstruieren',
    zeiger: 'crosshair',
    ...(def.mehr || {}),

    aktiviert(k) { zuruecksetzen(); meldeEsc(k, def.id, { offen: () => gewaehlt.length > 0, zuruecksetzen }); },
    deaktiviert(k) { zuruecksetzen(); k.fangAus(); },

    beginn(e, k) {
      meldeEsc(k, def.id, { offen: () => gewaehlt.length > 0, zuruecksetzen });
      druck = { sx: e.sx, sy: e.sy };
      if (def.erwartet(gewaehlt) === 'punkt') zeiger = gefangenerPunkt(e, k);
      k.plane();
    },

    zug(e, k) {
      if (!druck) return;
      if (def.erwartet(gewaehlt) === 'punkt') zeiger = gefangenerPunkt(e, k);
      k.plane();
    },

    ende(e, k) {
      if (!druck) return;
      druck = null;
      const g = nimm(e, k);
      k.fangAus();
      zeiger = null;
      if (g) {
        gewaehlt.push(g);
        if (def.fertig(gewaehlt)) fuehreAus(k);
      }
      k.plane();
    },

    abbruch(k) {
      druck = null;
      zeiger = null;
      k.fangAus();
      k.plane();
    },

    schweben(e, k) {
      if (gewaehlt.length && def.erwartet(gewaehlt) === 'punkt') {
        zeiger = gefangenerPunkt(e, k);
        k.plane();
      } else if (zeiger) {
        zeiger = null;
        k.plane();
      }
    },

    zeichneAktiv(ctx, u, k) {
      if (!gewaehlt.length && !zeiger) return;
      u.inWelt(ctx);
      for (const g of gewaehlt) if (g.art !== 'punkt') hebeHervor(ctx, u, g.linie);
      markierePunkte(ctx, u, gewaehlt.filter((g) => g.art === 'punkt').map((g) => g.p));
      // Vorschau, wenn der nächste Punkt die Konstruktion vollendet
      if (zeiger && gewaehlt.length && def.erwartet(gewaehlt) === 'punkt') {
        const probe = gewaehlt.concat([{ art: 'punkt', p: zeiger }]);
        if (def.fertig(probe)) {
          const r = def.bauen(probe, k);
          if (r && r.objekte) for (const o of r.objekte) zeichneObjekt(ctx, o, u);
        }
      }
    },
  });
}

const punktVon = (g) => g.p;

/// Strecke aus dem Gewählten: eine Strecke oder zwei Punkte → [a, b]
function streckeVon(gewaehlt) {
  if (gewaehlt[0].art === 'linie') return [gewaehlt[0].linie.a, gewaehlt[0].linie.b];
  return [gewaehlt[0].p, gewaehlt[1].p];
}

const gleich = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;

export const mittelpunktWerkzeug = hilfe({
  id: 'mittelpunkt',
  erwartet: (g) => (g.length ? 'punkt' : 'punktOderStrecke'),
  fertig: (g) => (g[0] && g[0].art === 'linie') || g.length >= 2,
  bauen(g, k) {
    const [a, b] = streckeVon(g);
    if (gleich(a, b)) return { meldung: 'hilfen.gleich' };
    return { objekte: [punktObjekt(mitte(a, b), freierName(punktNamen(k), 'M'))] };
  },
});

export const mittelsenkrechteWerkzeug = hilfe({
  id: 'mittelsenkrechte',
  erwartet: (g) => (g.length ? 'punkt' : 'punktOderStrecke'),
  fertig: (g) => (g[0] && g[0].art === 'linie') || g.length >= 2,
  bauen(g, k) {
    const [a, b] = streckeVon(g);
    const r = gleich(a, b) ? null : mittelsenkrechte(a, b);
    if (!r) return { meldung: 'hilfen.gleich' };
    // Winkelzeichen links unten am Mittelpunkt – der Name M steht rechts oben
    let ua = einheit([b[0] - r.mitte[0], b[1] - r.mitte[1]]);
    let un = einheit([r.bis[0] - r.von[0], r.bis[1] - r.von[1]]);
    if (un[1] < 0 || (un[1] === 0 && un[0] > 0)) un = [-un[0], -un[1]];
    if (ua[0] > 0 || (ua[0] === 0 && ua[1] < 0)) ua = [-ua[0], -ua[1]];
    return {
      objekte: [
        linienObjekt('gerade', r.von, r.bis),
        rechterWinkel(r.mitte, ua, un),
        punktObjekt(r.mitte, freierName(punktNamen(k), 'M')),
      ],
    };
  },
});

export const lotWerkzeug = hilfe({
  id: 'lot',
  erwartet: (g) => (g.length ? 'punkt' : 'linie'),
  fertig: (g) => g.length >= 2,
  bauen(g) {
    const l = g[0].linie, p = punktVon(g[1]);
    const r = lot(p, l.a, l.b, AUF_TOL);
    if (!r) return null;
    const ul = richtungZurLinie(l, r.fuss);
    if (r.aufLinie) {
      const un = einheit([r.bis[0] - r.von[0], r.bis[1] - r.von[1]]);
      return { objekte: [linienObjekt('gerade', r.von, r.bis), rechterWinkel(p, ul, un)] };
    }
    const un = einheit([p[0] - r.fuss[0], p[1] - r.fuss[1]]);
    return { objekte: [linienObjekt('strecke', p, r.fuss), rechterWinkel(r.fuss, ul, un)] };
  },
});

export const paralleleWerkzeug = hilfe({
  id: 'parallele',
  erwartet: (g) => (g.length ? 'punkt' : 'linie'),
  fertig: (g) => g.length >= 2,
  bauen(g) {
    const l = g[0].linie;
    const r = parallele(punktVon(g[1]), l.a, l.b);
    return r ? { objekte: [linienObjekt('gerade', r.von, r.bis)] } : null;
  },
});

export const winkelhalbierendeWerkzeug = hilfe({
  id: 'winkelhalbierende',
  erwartet: (g) => (!g.length ? 'punktOderLinie' : g[0].art === 'linie' ? 'linie' : 'punkt'),
  fertig: (g) => (g[0] && g[0].art === 'linie' ? g.length >= 2 : g.length >= 3),
  bauen(g) {
    let s, a, b;
    if (g[0].art === 'linie') {
      const w = winkelAusLinien(g[0].linie, g[1].linie, g[0].tipp, g[1].tipp);
      if (!w) return { meldung: 'hilfen.parallel' };
      ({ s, a, b } = w);
    } else {
      [a, s, b] = g.map(punktVon);
    }
    const r = winkelhalbierende(s, a, b);
    if (!r) return { meldung: 'hilfen.gleich' };
    return { objekte: [linienObjekt('halbgerade', r.von, r.bis)] };
  },
});

export const tangenteWerkzeug = hilfe({
  id: 'tangente',
  erwartet: (g) => (g.length ? 'punkt' : 'kreis'),
  fertig: (g) => g.length >= 2,
  bauen(g) {
    const l = g[0].linie, p = punktVon(g[1]);
    const r = tangenten(l.m, l.r, p, AUF_TOL);
    if (r.lage === 'innen') return { meldung: 'hilfen.innen' };
    const objekte = r.geraden.map((x) => linienObjekt('gerade', x.von, x.bis));
    if (r.lage === 'aussen') for (const t of r.beruehr) objekte.push(punktObjekt(t));
    return { objekte };
  },
});

// ---------- Aktion „Hilfslinien aus“ ----------

const hilfslinien = (k) => k.seite().objekte.filter((o) => o.hilfslinie);

registriereAktion({
  id: 'hilfslinienAus',
  gruppe: 'konstruieren',
  // aktiv = gerade ausgeblendet
  aktiv: (k) => {
    const h = hilfslinien(k);
    return h.length > 0 && h.every((o) => o.versteckt);
  },
  ausfuehren(k) {
    const h = hilfslinien(k);
    if (!h.length) { meldung(k.t('hilfen.keine')); return; }
    const sichtbar = h.filter((o) => !o.versteckt);
    const ziel = sichtbar.length ? sichtbar : h;
    const wert = sichtbar.length ? true : null;
    const seite = k.seite().id;
    const ops = ziel.map((o) => ({ art: 'aendern', seite, id: o.id, felder: { versteckt: wert } }));
    if (sichtbar.length) k.setzeAuswahl(Array.from(k.zustand.auswahl).filter((id) => !ziel.some((o) => o.id === id)));
    k.fuehreAus({ art: 'gruppe', ops });
  },
});

// ---------- Symbole ----------

const P = (d) => `<path d="${d}"/>`;
const PUNKT = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const STRICH = (d) => `<path d="${d}" stroke-dasharray="2.2 2.4"/>`;
const ECKE = (d) => `<path d="${d}" stroke-width="1.3"/>`;

registriereSymbol('mittelpunkt', P('M3.5 16.5l17-9') + PUNKT(3.5, 16.5, 1.8) + PUNKT(20.5, 7.5, 1.8) + P('M10 9.5l4 5M14 9.5l-4 5'));
registriereSymbol('lot', P('M2.5 19.5h19') + STRICH('M12 19.5V5') + PUNKT(12, 4.5, 2) + ECKE('M12 15.5h4v4'));
registriereSymbol('parallele', P('M3 17.5L21 9.5') + STRICH('M3 11.5L21 3.5') + PUNKT(12, 7.5, 2));
registriereSymbol('mittelsenkrechte', P('M3.5 17.5h17') + PUNKT(3.5, 17.5, 1.8) + PUNKT(20.5, 17.5, 1.8) + STRICH('M12 21.5V2.5') + ECKE('M12 14h3.5v3.5'));
registriereSymbol('winkelhalbierende', P('M3.5 19.5h17M3.5 19.5L14 4.5') + STRICH('M3.5 19.5L21 10.5') + P('M10.5 19.5a7 7 0 0 0-1.2-4'));
registriereSymbol('tangente', '<circle cx="10" cy="13.5" r="7"/>' + PUNKT(10, 13.5, 1.3) + STRICH('M2.5 6.5h19') + PUNKT(10, 6.5, 1.8));
registriereSymbol('hilfslinienAus', STRICH('M3 18L21 6') + STRICH('M3 9.5h18') + P('M4 4l16 16'));
