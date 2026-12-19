// vieleck.js – Konstruktionswerkzeuge „Regelmäßiges Vieleck“ (n-Eck, 3 bis 60 Ecken), „Winkel zeichnen“ (Scheitel,
// erster Schenkel, zweiter Schenkel mit Winkel ab dem ersten) und „Schraffur“ (Fläche antippen oder umfahren).
// Alle drei nehmen Länge und Winkel auch getippt (eingabe/polar.js).
import { zeichnePolygon, zeichneWinkel } from '../ansicht/zeichner-geo.js';
import { zeichneObjekt } from '../ansicht/zeichner.js';
import { laengeCm, winkelGrad } from '../kern/zahlformat.js';
import { regelVieleck, vieleckSeite, gleicherPunkt } from '../kern/konstruktion.js';
import { flaecheBei } from '../kern/flaeche.js';
import { winkelWert, naechsterWinkelName } from '../modell/typen-geo.js';
import { neueId } from '../modell/objekte.js';
import { SCHRAFFUREN, SCHRAFFUR_ABSTAND, musterSvg } from '../ansicht/schraffur.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { konstruktionsWerkzeug, punktAblauf, objektStil, gummi, KONSTRUKTION_STIL } from './punkt.js';
import { streckenMass } from './strecke.js';

const P = (d) => `<path d="${d}"/>`;
const SYM = {
  vieleckn: P('M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z') + '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>' + P('M12 12l7.8-4.5" stroke-dasharray="1.6 1.8"'),
  winkelzeichnen: P('M4 19h16M4 19L16 5') + P('M12 19a8 8 0 0 0-2.8-6.1') + '<circle cx="4" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
  schraffur: '<rect x="4" y="4" width="16" height="16" rx="1.5"/>' + P('M4 12l8-8M4 20L20 4M12 20l8-8'),
  'vieleckn-umkreis': P('M12 4l6.9 4v8L12 20l-6.9-4V8z') + P('M12 12l6.9-4') + '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  'vieleckn-inkreis': P('M12 4l6.9 4v8L12 20l-6.9-4V8z') + P('M12 12h6.9') + '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  'vieleckn-seite': P('M12 4l6.9 4v8L12 20l-6.9-4V8z') + '<path d="M5.1 16L12 20" stroke-width="3"/>',
  'vieleckn-plus': P('M12 5v14M5 12h14'),
  'vieleckn-minus': P('M5 12h14'),
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);
for (const a of SCHRAFFUREN) if (!hatSymbol('muster-' + a)) registriereSymbol('muster-' + a, musterSvg(a).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''));

const abstand = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const flach = (liste) => liste.reduce((a, p) => { a.push(p[0], p[1]); return a; }, []);

// ---------- Regelmäßiges Vieleck ----------

const VIELECK_STIL = { ...KONSTRUKTION_STIL, ecken: 6, bezug: 'umkreis', gefuellt: false };
const MIN_ECKEN = 3, MAX_ECKEN = 60;

function regelmaessig() {
  const stilVon = (k) => k.stil('vieleckn', VIELECK_STIL);
  const ecken = (k) => Math.max(MIN_ECKEN, Math.min(MAX_ECKEN, Math.round(Number(stilVon(k).ecken)) || 6));
  const bezug = (k) => (['umkreis', 'inkreis', 'seite'].includes(stilVon(k).bezug) ? stilVon(k).bezug : 'umkreis');

  function objekt(a, b, k) {
    const punkte = regelVieleck(ecken(k), a, b, bezug(k));
    if (punkte.length < 6) return null;
    const st = stilVon(k);
    const stil = objektStil(st);
    if (st.gefuellt) stil.fuellung = stil.farbe;
    return { typ: 'polygon', punkte, geschlossen: true, stil };
  }

  const ablauf = punktAblauf({
    anzahl: 2,
    ziehenBei: (i) => i === 0,
    polar: true,
    mass(vor, z, e, k) {
      const d = abstand(vor[0], z);
      const text = bezug(k) === 'seite' ? streckenMass(vor[0], z)
        : `r = ${laengeCm(d)} · a = ${laengeCm(vieleckSeite(ecken(k), bezug(k) === 'inkreis' ? d / Math.cos(Math.PI / ecken(k)) : d))}`;
      return k.t('vieleckn.mass', ecken(k), text);
    },
    vorschau(ctx, u, vor, z, e, k) {
      if (!z) return;
      const o = objekt(vor[0], z, k);
      if (o) zeichnePolygon(ctx, o, u);
      gummi(ctx, u, vor[0], z);
    },
    fertig(punkte, infos, e, k) {
      if (abstand(punkte[0], punkte[1]) < 0.5) return [];
      const o = objekt(punkte[0], punkte[1], k);
      return o ? [{ id: neueId(), ...o }] : [];
    },
  });

  const setzeEcken = (k, n) => k.setzeStil('vieleckn', { ecken: Math.max(MIN_ECKEN, Math.min(MAX_ECKEN, Math.round(n))) });

  return konstruktionsWerkzeug({
    id: 'vieleckn',
    polar: true,
    stil: VIELECK_STIL,
    ...ablauf,
    eigeneOptionen: () => [
      {
        art: 'wahl', id: 'ecken', text: 'vieleckn.ecken',
        werte: [3, 4, 5, 6, 8, 10, 12].map((n) => ({ wert: n, text: 'vieleckn.n' + n })),
        lies: (k) => ecken(k),
        setze: (k, w) => setzeEcken(k, w),
      },
      { art: 'regler', id: 'eckenRegler', text: 'vieleckn.ecken', min: MIN_ECKEN, max: MAX_ECKEN, schritt: 1, lies: (k) => ecken(k), setze: (k, w) => setzeEcken(k, w) },
      { art: 'knopf', id: 'weniger', text: 'vieleckn.weniger', symbol: 'vieleckn-minus', aus: (k) => ecken(k) <= MIN_ECKEN, setze: (k) => setzeEcken(k, ecken(k) - 1) },
      { art: 'knopf', id: 'mehr', text: 'vieleckn.mehr', symbol: 'vieleckn-plus', aus: (k) => ecken(k) >= MAX_ECKEN, setze: (k) => setzeEcken(k, ecken(k) + 1) },
      {
        art: 'wahl', id: 'bezug', text: 'vieleckn.bezug', kompakt: true,
        werte: ['umkreis', 'inkreis', 'seite'].map((b) => ({ wert: b, text: 'vieleckn.bezug.' + b, symbol: 'vieleckn-' + b })),
        lies: (k) => bezug(k),
        setze: (k, w) => k.setzeStil('vieleckn', { bezug: w }),
      },
      {
        art: 'schalter', id: 'gefuellt', text: 'konstruieren.gefuellt',
        lies: (k) => !!stilVon(k).gefuellt,
        setze: (k, w) => k.setzeStil('vieleckn', { gefuellt: !!w }),
      },
    ],
  });
}

regelmaessig();

// ---------- Winkel zeichnen ----------

const WZ_STIL = { ...KONSTRUKTION_STIL, bogen: true, uhr: false, stellen: 1 };

function winkelZeichnen() {
  const stilVon = (k) => k.stil('winkelzeichnen', WZ_STIL);
  const richtung = (s, p) => Math.atan2(-(p[1] - s[1]), p[0] - s[0]);

  /// Winkelobjekt Scheitel s, vom ersten Schenkel a zum zweiten b (gegen den Uhrzeigersinn; mit „im Uhrzeigersinn“ getauscht)
  function winkelObjekt(s, a, b, k) {
    const st = stilVon(k);
    const o = { typ: 'winkel', scheitel: s, a: st.uhr ? b : a, b: st.uhr ? a : b, stellen: st.stellen === 0 ? 0 : 1, stil: objektStil(st) };
    if (winkelWert(o) > 180 + 1e-9) o.ueberstumpf = true;
    return o;
  }
  /// der Winkel vom ersten zum zweiten Schenkel in Zählrichtung (0 … 360)
  function gezaehlt(s, a, b, k) {
    let w = (richtung(s, b) - richtung(s, a)) * 180 / Math.PI;
    if (stilVon(k).uhr) w = -w;
    return ((w % 360) + 360) % 360;
  }
  // winkelWert misst von a nach b gegen den Uhrzeigersinn, höchstens 180° (sonst „überstumpf“): hier zählt die Richtung
  function fertigerWinkel(s, a, b, k) {
    const st = stilVon(k);
    const w = gezaehlt(s, a, b, k);
    if (w < 0.05 || w > 359.95) return null;
    const o = { typ: 'winkel', scheitel: s, a: st.uhr ? b : a, b: st.uhr ? a : b, stellen: st.stellen === 0 ? 0 : 1, stil: objektStil(st) };
    if (w > 180) o.ueberstumpf = true;
    // steht der kleinere Winkel auf der anderen Seite, die Schenkel tauschen (winkelWert misst den kleineren ohne „überstumpf“)
    if (Math.abs(winkelWert(o) - w) > 0.01) { const t = o.a; o.a = o.b; o.b = t; }
    return o;
  }

  const ablauf = punktAblauf({
    anzahl: 3,
    polar: true,
    ziehenBei: (i) => i === 0,
    polarVon: (vor) => vor[0],
    polarBezug: (vor) => (vor.length >= 2 ? richtung(vor[0], vor[1]) : null),
    polarUhr: (k) => !!stilVon(k).uhr,
    fangOpt: (vor) => (vor.length ? { von: vor[0] } : {}),
    mass(vor, z, e, k) {
      if (vor.length === 1) return streckenMass(vor[0], z);
      if (gleicherPunkt(z, vor[0], 1e-6)) return null;
      return `${laengeCm(abstand(vor[0], z))} · ∠ ${winkelGrad(gezaehlt(vor[0], vor[1], z, k), 1, { kuerzen: true })}`;
    },
    vorschau(ctx, u, vor, z, e, k) {
      const stil = objektStil(stilVon(k));
      if (vor.length >= 2) zeichneObjekt(ctx, { typ: 'strecke', von: vor[0], bis: vor[1], stil }, u);
      if (!z) return;
      if (abstand(vor[0], z) > 0) zeichneObjekt(ctx, { typ: 'strecke', von: vor[0], bis: z, stil }, u);
      if (vor.length >= 2 && stilVon(k).bogen) {
        const o = fertigerWinkel(vor[0], vor[1], z, k);
        if (o) zeichneWinkel(ctx, o, u);
      }
      gummi(ctx, u, vor[0], z);
    },
    fertig(punkte, infos, e, k) {
      if (punkte.length < 3) return [];
      const [s, a, b] = punkte;
      if (abstand(s, a) < 0.3 || abstand(s, b) < 0.3) return [];
      const st = stilVon(k);
      const stil = objektStil(st);
      const erg = [
        { id: neueId(), typ: 'strecke', von: s, bis: a, stil },
        { id: neueId(), typ: 'strecke', von: s, bis: b, stil: { ...stil } },
      ];
      if (st.bogen) {
        const o = fertigerWinkel(s, a, b, k);
        if (o) { o.id = neueId(); o.name = naechsterWinkelName(k.seite().objekte); erg.push(o); }
      }
      return erg;
    },
  });
  void winkelObjekt;

  return konstruktionsWerkzeug({
    id: 'winkelzeichnen',
    polar: true,
    stil: WZ_STIL,
    ...ablauf,
    eigeneOptionen: () => [
      {
        art: 'schalter', id: 'bogen', text: 'winkelzeichnen.bogen',
        lies: (k) => stilVon(k).bogen !== false,
        setze: (k, w) => k.setzeStil('winkelzeichnen', { bogen: !!w }),
      },
      {
        art: 'schalter', id: 'uhr', text: 'winkelzeichnen.uhr',
        lies: (k) => !!stilVon(k).uhr,
        setze: (k, w) => k.setzeStil('winkelzeichnen', { uhr: !!w }),
      },
    ],
  });
}

winkelZeichnen();

// ---------- Schraffur ----------

const SCHRAFFUR_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', muster: 'linien', winkel: 0, abstand: SCHRAFFUR_ABSTAND, rand: false };
const MUSTER = SCHRAFFUREN.filter((a) => a !== 'keine');

function schraffurWerkzeug() {
  const stilVon = (k) => k.stil('schraffur', SCHRAFFUR_STIL);
  const muster = (k) => (SCHRAFFUREN.includes(stilVon(k).muster) ? stilVon(k).muster : 'linien');

  /// Stilfelder der Schraffur aus den Einstellungen des Werkzeugs
  function felder(k) {
    const st = stilVon(k);
    const m = muster(k);
    const w = Number(st.winkel) || 0, a = Number(st.abstand) || SCHRAFFUR_ABSTAND;
    return {
      schraffur: m === 'keine' ? null : m,
      schraffurWinkel: w ? w : null,
      schraffurAbstand: Math.abs(a - SCHRAFFUR_ABSTAND) > 1e-9 ? a : null,
    };
  }
  function stilNeu(k) {
    const st = stilVon(k);
    const stil = objektStil(st);
    for (const [n, v] of Object.entries(felder(k))) if (v !== null) stil[n] = v;
    if (!st.rand) stil.rand = false;
    return stil;
  }

  let flaeche = null;       // Fläche unter dem Druck (wird beim Loslassen schraffiert)
  let schwebt = null;       // Fläche unter dem schwebenden Zeiger (Vorschau)

  const ablauf = punktAblauf({
    anzahl: Infinity,
    polar: true,
    fangOpt: (vor) => ({ punkte: vor.map((p) => [p[0], p[1], 'ende']) }),
    mass: (vor, z) => streckenMass(vor[vor.length - 1], z),
    nachPunkt(punkte, infos, e, k) {
      const n = punkte.length;
      if (n >= 4 && gleicherPunkt(punkte[0], punkte[n - 1], 2 / k.kamera.massstab)) {
        punkte.pop();
        infos.pop();
        return [{ id: neueId(), typ: 'polygon', punkte: flach(punkte), geschlossen: true, stil: stilNeu(k) }];
      }
      return undefined;
    },
    geaendert: (k) => k.melde('stil', { werkzeug: 'schraffur' }),
    zurueck: (k) => { if (k) k.melde('stil', { werkzeug: 'schraffur' }); },
    fertig(punkte, infos, e, k) {
      if (punkte.length < 3) return [];
      return [{ id: neueId(), typ: 'polygon', punkte: flach(punkte), geschlossen: true, stil: stilNeu(k) }];
    },
    vorschau(ctx, u, vor, z, e, k) {
      const liste = z ? vor.concat([z]) : vor;
      const stil = stilNeu(k);
      if (liste.length >= 3) zeichnePolygon(ctx, { typ: 'polygon', punkte: flach(liste), geschlossen: true, stil }, u);
      for (let i = 0; i + 1 < liste.length; i++) gummi(ctx, u, liste[i], liste[i + 1]);
      if (liste.length >= 3) gummi(ctx, u, liste[liste.length - 1], liste[0]);
    },
  });

  return konstruktionsWerkzeug({
    id: 'schraffur',
    polar: true,
    optionen: ['farbe'],
    stil: SCHRAFFUR_STIL,
    ...ablauf,
    beginn(e, k) {
      flaeche = ablauf.offen() ? null : flaecheBei(k.seite().objekte, e.x, e.y);
      if (flaeche) { flaeche = { o: flaeche, sx: e.sx, sy: e.sy }; return; }
      ablauf.beginn(e, k);
    },
    zug(e, k) { if (!flaeche) ablauf.zug(e, k); },
    ende(e, k) {
      if (!flaeche) { ablauf.ende(e, k); return; }
      const f = flaeche;
      flaeche = null;
      schwebt = null;
      if (Math.hypot(e.sx - f.sx, e.sy - f.sy) > 12) return;           // weggezogen: nichts tun
      const alt = f.o.stil || {};
      const neu = { ...alt };
      const st = stilVon(k);
      for (const [n, v] of Object.entries(felder(k))) { if (v === null) delete neu[n]; else neu[n] = v; }
      // die Schraffur bekommt die gewählte Farbe, wenn sie von der Strichfarbe der Figur abweicht; eine vorhandene
      // Füllung der Figur bleibt, wie sie ist
      if ((st.farbe || 'tinte') !== (alt.farbe || 'tinte')) neu.schraffurFarbe = st.farbe || 'tinte'; else delete neu.schraffurFarbe;
      k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: f.o.id, felder: { stil: neu } });
      k.plane();
    },
    abbruch(k) { if (flaeche) { flaeche = null; k.plane(); return; } ablauf.abbruch(k); },
    schweben(e, k) {
      if (ablauf.offen()) { schwebt = null; ablauf.schweben(e, k); return; }
      const o = flaecheBei(k.seite().objekte, e.x, e.y);
      if ((o && o.id) !== (schwebt && schwebt.id)) { schwebt = o; k.plane(); }
      if (o) k.fangAus(); else ablauf.schweben(e, k);
    },
    zuruecksetzen(k) { flaeche = null; schwebt = null; ablauf.zuruecksetzen(k); },
    doppeltipp(e, k) { if (ablauf.gesetzt().length >= 3) ablauf.beende(k); },
    zeichneAktiv(ctx, u, k) {
      if (schwebt && !ablauf.offen()) {
        // Vorschau: die Figur unter dem Zeiger mit dem gewählten Muster
        const st = stilVon(k);
        const stil = { ...(schwebt.stil || {}) };
        for (const [n, v] of Object.entries(felder(k))) { if (v === null) delete stil[n]; else stil[n] = v; }
        if ((st.farbe || 'tinte') !== (stil.farbe || 'tinte')) stil.schraffurFarbe = st.farbe || 'tinte'; else delete stil.schraffurFarbe;
        ctx.save();
        u.inWelt(ctx);
        ctx.globalAlpha = 0.55;
        zeichneObjekt(ctx, { ...schwebt, stil }, u);
        ctx.restore();
        return;
      }
      ablauf.zeichneAktiv(ctx, u, k);
    },
    eigeneOptionen: () => [
      {
        art: 'wahl', id: 'muster', text: 'schraffur.muster', kompakt: true,
        werte: [...MUSTER, 'keine'].map((a) => ({ wert: a, text: 'eig.schraffur.' + a, symbol: 'muster-' + a })),
        lies: (k) => muster(k),
        setze: (k, w) => k.setzeStil('schraffur', { muster: w }),
      },
      { art: 'regler', id: 'winkel', text: 'schraffur.winkel', min: -90, max: 90, schritt: 5, einheit: '°', lies: (k) => Number(stilVon(k).winkel) || 0, setze: (k, w) => k.setzeStil('schraffur', { winkel: w }) },
      { art: 'regler', id: 'abstand', text: 'schraffur.abstand', min: 0.8, max: 10, schritt: 0.2, einheit: 'mm', lies: (k) => Number(stilVon(k).abstand) || SCHRAFFUR_ABSTAND, setze: (k, w) => k.setzeStil('schraffur', { abstand: Math.round(w * 10) / 10 }) },
      {
        art: 'schalter', id: 'rand', text: 'schraffur.rand',
        lies: (k) => !!stilVon(k).rand,
        setze: (k, w) => k.setzeStil('schraffur', { rand: !!w }),
      },
      {
        art: 'knopf', id: 'fertig', text: 'konstruieren.fertig', symbol: 'haken',
        aus: () => ablauf.gesetzt().length < 3,
        setze: (k) => ablauf.beende(k),
      },
    ],
  });
}

schraffurWerkzeug();
