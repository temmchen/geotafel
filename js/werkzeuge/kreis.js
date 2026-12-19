// kreis.js – Konstruktionswerkzeuge Kreis (Taste K; Mittelpunkt + Radius oder durch drei Punkte), Kreisbogen,
// Ellipse und Rechteck. Der Radius fängt an Punkten – so lässt sich eine Strecke abgreifen.
// Bogen: Mittelpunkt antippen, dann vom Startpunkt zum Endpunkt ziehen (oder antippen); die Richtung folgt der
// Bewegung, ab einer vollen Umdrehung entsteht ein Kreis. Ellipse und Rechteck: über die Diagonale aufziehen,
// mit Umschalt Kreis bzw. Quadrat.
import { zeichneKreis, zeichneBogen, zeichneEllipse, zeichneRechteck } from '../ansicht/zeichner-geo.js';
import { laengeCm, winkelGrad } from '../kern/zahlformat.js';
import { kreisDurchDreiPunkte } from '../kern/geometrie.js';
import {
  bogenAusSchwenk, schwenkWeiter, rechteckAusEcken, ellipseAusEcken, fehlendePunkte, freierName, gleicherPunkt,
} from '../kern/konstruktion.js';
import { meldung } from '../oberflaeche/meldung.js';
import { neueId } from '../modell/objekte.js';
import {
  konstruktionsWerkzeug, punktAblauf, objektStil, neuerPunkt, punktForm, gummi, KONSTRUKTION_STIL,
} from './punkt.js';

const MIN = 0.3;     // mm
const abstand = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const richtung = (m, p) => Math.atan2(-(p[1] - m[1]), p[0] - m[0]);
const radiusMass = (r) => `r = ${laengeCm(r)}`;

// ---------- Kreis ----------

const KREIS_STIL = { ...KONSTRUKTION_STIL, modus: 'mitte', mittelpunkt: false };

function kreisWerkzeug() {
  const stilVon = (k) => k.stil('kreis', KREIS_STIL);

  /// Kreis samt (auf Wunsch) Mittelpunkt M
  function ergebnis(m, r, k) {
    if (!(r >= MIN)) return [];
    const st = stilVon(k);
    const o = { id: neueId(), typ: 'kreis', mitte: m, r, stil: objektStil(st) };
    if (!st.mittelpunkt || !fehlendePunkte(k.seite().objekte, [o.mitte]).length) return [o];
    return [o, neuerPunkt(o.mitte, o.stil, punktForm(k), freierName(k.seite().objekte, 'M'))];
  }

  const mitteRadius = punktAblauf({
    anzahl: 2,
    polar: true,
    polarRadius: true,
    ziehenBei: (i) => i === 0,
    fangOpt: (vor) => (vor.length ? { von: null } : {}),
    mass: (vor, z) => radiusMass(abstand(vor[0], z)),
    vorschau(ctx, u, vor, z, e, k) {
      if (!z) return;
      zeichneKreis(ctx, { mitte: vor[0], r: abstand(vor[0], z), stil: objektStil(stilVon(k)) }, u);
      gummi(ctx, u, vor[0], z);
    },
    fertig: (punkte, infos, e, k) => ergebnis(punkte[0], abstand(punkte[0], punkte[1]), k),
  });

  const dreiPunkte = punktAblauf({
    anzahl: 3,
    fangOpt: () => ({ von: null }),
    mass(vor, z) {
      if (vor.length < 2) return null;
      const c = kreisDurchDreiPunkte(vor[0], vor[1], z);
      return c ? radiusMass(c.r) : null;
    },
    vorschau(ctx, u, vor, z, e, k) {
      if (!z) return;
      const c = vor.length >= 2 ? kreisDurchDreiPunkte(vor[0], vor[1], z) : null;
      if (c) zeichneKreis(ctx, { mitte: c.m, r: c.r, stil: objektStil(stilVon(k)) }, u);
      gummi(ctx, u, vor[vor.length - 1], z);
    },
    fertig(punkte, infos, e, k) {
      const c = kreisDurchDreiPunkte(punkte[0], punkte[1], punkte[2]);
      if (!c) {
        meldung(k.t('konstruieren.kreis.gerade'));
        return [];
      }
      return ergebnis(c.m, c.r, k);
    },
  });

  const aktuell = (k) => (stilVon(k).modus === 'drei' ? dreiPunkte : mitteRadius);
  const beide = (fn) => { fn(mitteRadius); fn(dreiPunkte); };

  return konstruktionsWerkzeug({
    id: 'kreis',
    polar: true,
    taste: 'K',
    symbol: 'kreis',
    stil: KREIS_STIL,
    beginn: (e, k) => aktuell(k).beginn(e, k),
    zug: (e, k) => aktuell(k).zug(e, k),
    ende: (e, k) => aktuell(k).ende(e, k),
    schweben: (e, k) => aktuell(k).schweben(e, k),
    abbruch: (k) => aktuell(k).abbruch(k),
    zuruecksetzen: (k) => beide((a) => a.zuruecksetzen(k)),
    offen: () => mitteRadius.offen() || dreiPunkte.offen(),
    zeichneAktiv: (ctx, u, k) => aktuell(k).zeichneAktiv(ctx, u, k),
    eigeneOptionen: () => [
      {
        art: 'wahl', id: 'modus', text: 'konstruieren.kreis.modus',
        werte: [
          { wert: 'mitte', text: 'konstruieren.kreis.mitte', symbol: 'kreis' },
          { wert: 'drei', text: 'konstruieren.kreis.drei', symbol: 'kreis3' },
        ],
        lies: (k) => stilVon(k).modus || 'mitte',
        setze: (k, w) => { beide((a) => a.zuruecksetzen(k)); k.setzeStil('kreis', { modus: w }); },
      },
      {
        art: 'schalter', id: 'mittelpunkt', text: 'konstruieren.kreis.mittelpunkt',
        lies: (k) => !!stilVon(k).mittelpunkt,
        setze: (k, w) => k.setzeStil('kreis', { mittelpunkt: !!w }),
      },
    ],
  });
}

kreisWerkzeug();

// ---------- Kreisbogen ----------

function bogenWerkzeug() {
  const stilVon = (k) => k.stil('bogen', KONSTRUKTION_STIL);
  let basis = null;     // Startpunkt, ab dem der Schwenk gezählt wird
  let alt = 0;          // letzte Richtung (Bogenmaß)
  let schwenk = 0;      // aufsummierte Drehung seit dem Startpunkt

  const ablauf = punktAblauf({
    anzahl: 3,
    ziehenBei: (i) => i === 0 || i === 1,
    fangOpt: (vor) => (vor.length ? { von: null } : {}),
    verfolge(vor, z) {
      if (vor.length !== 2) { basis = null; return; }
      const [m, s] = vor;
      if (!basis || !gleicherPunkt(basis, s, 0)) { basis = [s[0], s[1]]; alt = richtung(m, s); schwenk = 0; }
      if (abstand(m, z) === 0) return;
      const w = richtung(m, z);
      schwenk = schwenkWeiter(schwenk, alt, w);
      alt = w;
    },
    zurueck: () => { basis = null; schwenk = 0; },
    mass(vor, z) {
      if (vor.length === 1) return radiusMass(abstand(vor[0], z));
      return `${radiusMass(abstand(vor[0], vor[1]))} · ${winkelGrad(Math.min(360, Math.abs(schwenk) * 180 / Math.PI), 0)}`;
    },
    vorschau(ctx, u, vor, z, e, k) {
      const stil = objektStil(stilVon(k));
      if (vor.length === 1) {
        if (z) gummi(ctx, u, vor[0], z);
        return;
      }
      const b = bogenAusSchwenk(vor[0], vor[1], schwenk);
      if (b.typ === 'kreis') zeichneKreis(ctx, { ...b, stil }, u);
      else if (b.ende > b.start) zeichneBogen(ctx, { ...b, stil }, u);
      gummi(ctx, u, vor[0], vor[1]);
      if (z) gummi(ctx, u, vor[0], z);
    },
    fertig(punkte, infos, e, k) {
      const [m, s] = punkte;
      const r = abstand(m, s);
      if (r < MIN || Math.abs(schwenk) < 1e-3) return [];
      const b = bogenAusSchwenk(m, s, schwenk);
      const stil = objektStil(stilVon(k));
      if (b.typ === 'kreis') return [{ id: neueId(), typ: 'kreis', mitte: m, r, stil }];
      return [{
        id: neueId(), typ: 'bogen', mitte: m, r,
        start: b.start, ende: b.ende, stil,
      }];
    },
  });

  return konstruktionsWerkzeug({ id: 'bogen', ...ablauf });
}

bogenWerkzeug();

// ---------- Ellipse und Rechteck ----------

function rahmenWerkzeug(id) {
  const stilVon = (k) => k.stil(id, KONSTRUKTION_STIL);
  const umschalt = (e) => !!(e && e.umschalt);

  function form(a, b, e) {
    if (id === 'rechteck') return { typ: 'rechteck', ...rechteckAusEcken(a, b, umschalt(e)) };
    const el = ellipseAusEcken(a, b, umschalt(e));
    if (umschalt(e)) return { typ: 'kreis', mitte: el.mitte, r: el.rx };
    return { typ: 'ellipse', mitte: el.mitte, rx: el.rx, ry: el.ry, drehung: 0 };
  }

  const ablauf = punktAblauf({
    anzahl: 2,
    ziehenBei: (i) => i === 0,
    fangOpt: (vor) => (vor.length ? { von: null } : {}),
    mass(vor, z, e) {
      const f = form(vor[0], z, e);
      if (f.typ === 'kreis') return radiusMass(f.r);
      const b = f.typ === 'rechteck' ? f.b : 2 * f.rx, h = f.typ === 'rechteck' ? f.h : 2 * f.ry;
      return `${laengeCm(b)} × ${laengeCm(h)}`;
    },
    vorschau(ctx, u, vor, z, e, k) {
      if (!z) return;
      const f = { ...form(vor[0], z, e), stil: objektStil(stilVon(k)) };
      if (f.typ === 'rechteck') zeichneRechteck(ctx, f, u);
      else if (f.typ === 'kreis') zeichneKreis(ctx, f, u);
      else zeichneEllipse(ctx, f, u);
      gummi(ctx, u, vor[0], z);
    },
    fertig(punkte, infos, e, k) {
      const f = form(punkte[0], punkte[1], e);
      const stil = objektStil(stilVon(k));
      if (f.typ === 'rechteck') {
        if (f.b < MIN || f.h < MIN) return [];
        return [{ id: neueId(), typ: 'rechteck', x: f.x, y: f.y, b: f.b, h: f.h, stil }];
      }
      if (f.typ === 'kreis') return f.r < MIN ? [] : [{ id: neueId(), typ: 'kreis', mitte: f.mitte, r: f.r, stil }];
      if (f.rx < MIN || f.ry < MIN) return [];
      return [{ id: neueId(), typ: 'ellipse', mitte: f.mitte, rx: f.rx, ry: f.ry, drehung: 0, stil }];
    },
  });

  return konstruktionsWerkzeug({ id, ...ablauf });
}

rahmenWerkzeug('ellipse');
rahmenWerkzeug('rechteck');
