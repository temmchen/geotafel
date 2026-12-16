// zeiger-vorlagen.js – Vorlagen für Zeigerdiagramme (rein, ohne DOM): Werte berechnen und die Zeichnung als normale
// Objekte (Zeiger, Phasenbogen, Ergebnistext, Legende) erzeugen.
//   VORLAGEN: [{ id, felder: [Feldname] }], FELDER: { name: { einheit, standard, art?: 'zahl' | 'wahl' | 'schalter',
//             werte? } }
//   berechne(id, werte) → { zeiger: [{ name, groesse, betrag, grad, an?: Index (Ursprung an dessen Spitze),
//             einheit?, art?: 'strich', anzeige? }], ergebnisse: [{ name, wert, einheit }], phase?: [iU, iI] }
//             oder { fehler: Sprachschlüssel }
//   vorlageObjekte(erg, opt) → { objekte, massstaebe } – opt: { mitte: [x, y], massstaebe (vorhandene),
//             mmZiel (Standard 90 mm), legende: true }
// Konventionen: Reihenschaltung mit dem Strom als Bezug (waagerecht), Parallelschaltung mit der Spannung;
// Blindwiderstände positiv eingeben; Drehstrom mit U_1N senkrecht nach oben (Startwinkel einstellbar),
// Phasenfolge L1 → L2 → L3 im Uhrzeigersinn (die Zeiger drehen mathematisch positiv).
import { Komplex, GRAD, normRad } from './komplex.js';
import {
  neuerZeiger, spitzeVon, massstabVorschlag, phasenObjekte, STANDARD_EINHEIT, STANDARD_MASSSTAB, formatBetrag,
  formatWinkel, formatZahl, laengeMm,
} from './zeiger.js';
import { neueId } from '../modell/objekte.js';
import { ordneBeschriftungen, textKaesten, zeigertextMasse, legendeMasse, mitMassstaeben } from '../modell/typen-zeiger.js';

export const FELDER = {
  U: { einheit: 'V', standard: 230 },
  R: { einheit: 'Ω', standard: 100 },
  XL: { einheit: 'Ω', standard: 150 },
  XC: { einheit: 'Ω', standard: 50 },
  P: { einheit: 'W', standard: 1000 },
  Q: { einheit: 'var', standard: 750 },
  S: { einheit: 'VA', standard: '' },
  cos: { einheit: '', standard: '' },
  kapazitiv: { art: 'schalter', standard: false },
  cos1: { einheit: '', standard: 0.7 },
  cos2: { einheit: '', standard: 0.95 },
  f: { einheit: 'Hz', standard: 50 },
  w0: { einheit: '°', standard: 90 },
  schaltung: { art: 'wahl', werte: ['stern', 'dreieck'], standard: 'stern' },
  aussen: { art: 'schalter', standard: true },
  I: { einheit: 'A', standard: 10 },
  phi: { einheit: '°', standard: 30 },
  unsym: { art: 'schalter', standard: false },
  I1: { einheit: 'A', standard: 10 },
  I2: { einheit: 'A', standard: 6 },
  I3: { einheit: 'A', standard: 4 },
  phi1: { einheit: '°', standard: 0 },
  phi2: { einheit: '°', standard: 30 },
  phi3: { einheit: '°', standard: -45 },
};

export const VORLAGEN = [
  { id: 'r', felder: ['U', 'R'] },
  { id: 'l', felder: ['U', 'XL'] },
  { id: 'c', felder: ['U', 'XC'] },
  { id: 'rl_reihe', felder: ['U', 'R', 'XL'] },
  { id: 'rc_reihe', felder: ['U', 'R', 'XC'] },
  { id: 'rlc_reihe', felder: ['U', 'R', 'XL', 'XC'] },
  { id: 'rl_parallel', felder: ['U', 'R', 'XL'] },
  { id: 'rc_parallel', felder: ['U', 'R', 'XC'] },
  { id: 'rlc_parallel', felder: ['U', 'R', 'XL', 'XC'] },
  { id: 'widerstand', felder: ['R', 'XL', 'XC'] },
  { id: 'leitwert', felder: ['R', 'XL', 'XC'] },
  { id: 'leistung', felder: ['P', 'Q', 'S', 'cos', 'kapazitiv'] },
  { id: 'kompensation', felder: ['P', 'cos1', 'cos2', 'U', 'f'] },
  { id: 'drehstrom', felder: ['U', 'w0', 'schaltung', 'aussen', 'I', 'phi', 'unsym', 'I1', 'I2', 'I3', 'phi1', 'phi2', 'phi3'] },
];

export function vorlage(id) {
  return VORLAGEN.find((v) => v.id === id) || null;
}

/// Standardwerte einer Vorlage
export function standardWerte(id) {
  const w = {};
  for (const f of (vorlage(id) || { felder: [] }).felder) w[f] = FELDER[f].standard;
  return w;
}

const zahlOk = (v) => typeof v === 'number' && Number.isFinite(v);
const pos = (v) => zahlOk(v) && v > 0;
const Z = (name, groesse, betrag, grad, extra = {}) => ({ name, groesse, betrag, grad, ...extra });
const E = (name, wert, einheit = '') => ({ name, wert, einheit });

// ---------- Rechnungen ----------

function einzeln(art, w) {
  const X = art === 'r' ? w.R : art === 'l' ? w.XL : w.XC;
  if (!pos(w.U) || !pos(X)) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const I = w.U / X;
  const grad = art === 'r' ? 0 : art === 'l' ? 90 : -90;
  const n = { r: 'U_R', l: 'U_L', c: 'U_C' }[art];
  return {
    zeiger: [Z('I', 'strom', I, 0), Z(n, 'spannung', w.U, grad)],
    ergebnisse: [E('I', I, 'A'), E('φ', grad, '°')],
    phase: art === 'r' ? null : [1, 0],
  };
}

function reihe(art, w) {
  const R = art === 'rl' || art === 'rc' || art === 'rlc' ? w.R : 0;
  const XL = art === 'rl' || art === 'rlc' ? w.XL : 0;
  const XC = art === 'rc' || art === 'rlc' ? w.XC : 0;
  if (!pos(w.U) || !pos(R) || (art !== 'rc' && !pos(XL)) || (art !== 'rl' && !pos(XC))) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const z = new Komplex(R, XL - XC);
  const I = w.U / z.betrag;
  const phi = z.winkelGrad;
  const zeiger = [Z('I', 'strom', I, 0), Z('U_R', 'spannung', I * R, 0)];
  let letzter = 1;
  if (XL) { zeiger.push(Z('U_L', 'spannung', I * XL, 90, { an: letzter })); letzter = zeiger.length - 1; }
  if (XC) { zeiger.push(Z('U_C', 'spannung', I * XC, -90, { an: letzter })); letzter = zeiger.length - 1; }
  zeiger.push(Z('U', 'spannung', w.U, phi, { anzeige: 'betrag' }));
  const erg = [E('Z', z.betrag, 'Ω'), E('φ', phi, '°'), E('cos φ', Math.cos(phi * GRAD)), E('I', I, 'A'), E('U_R', I * R, 'V')];
  if (XL) erg.push(E('U_L', I * XL, 'V'));
  if (XC) erg.push(E('U_C', I * XC, 'V'));
  return { zeiger, ergebnisse: erg, phase: [zeiger.length - 1, 0] };
}

function parallel(art, w) {
  const R = w.R;
  const XL = art === 'rl' || art === 'rlc' ? w.XL : 0;
  const XC = art === 'rc' || art === 'rlc' ? w.XC : 0;
  if (!pos(w.U) || !pos(R) || (art !== 'rc' && !pos(XL)) || (art !== 'rl' && !pos(XC))) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const IR = w.U / R, IL = XL ? w.U / XL : 0, IC = XC ? w.U / XC : 0;
  const i = new Komplex(IR, IC - IL);
  const phi = -i.winkelGrad;      // φ = φ_u − φ_i
  const zeiger = [Z('U', 'spannung', w.U, 0), Z('I_R', 'strom', IR, 0)];
  let letzter = 1;
  if (IL) { zeiger.push(Z('I_L', 'strom', IL, -90, { an: letzter })); letzter = zeiger.length - 1; }
  if (IC) { zeiger.push(Z('I_C', 'strom', IC, 90, { an: letzter })); letzter = zeiger.length - 1; }
  zeiger.push(Z('I', 'strom', i.betrag, i.winkelGrad, { anzeige: 'betrag' }));
  const erg = [E('I', i.betrag, 'A'), E('Z', w.U / i.betrag, 'Ω'), E('φ', phi, '°'), E('cos φ', Math.cos(phi * GRAD)), E('I_R', IR, 'A')];
  if (IL) erg.push(E('I_L', IL, 'A'));
  if (IC) erg.push(E('I_C', IC, 'A'));
  return { zeiger, ergebnisse: erg, phase: [0, zeiger.length - 1] };
}

function widerstand(w) {
  const XL = zahlOk(w.XL) ? w.XL : 0, XC = zahlOk(w.XC) ? w.XC : 0;
  if (!pos(w.R) || XL < 0 || XC < 0) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const z = new Komplex(w.R, XL - XC);
  const zeiger = [Z('R', 'impedanz', w.R, 0)];
  let letzter = 0;
  if (XL) { zeiger.push(Z('X_L', 'impedanz', XL, 90, { an: letzter })); letzter = zeiger.length - 1; }
  if (XC) { zeiger.push(Z('X_C', 'impedanz', XC, -90, { an: letzter })); letzter = zeiger.length - 1; }
  zeiger.push(Z('Z', 'impedanz', z.betrag, z.winkelGrad, { anzeige: 'betrag', komplex: true }));
  return {
    zeiger,
    ergebnisse: [E('Z', z.betrag, 'Ω'), E('X', XL - XC, 'Ω'), E('φ', z.winkelGrad, '°'), E('cos φ', Math.cos(z.winkel))],
    phase: [zeiger.length - 1, 0],
  };
}

function leitwert(w) {
  const XL = zahlOk(w.XL) ? w.XL : 0, XC = zahlOk(w.XC) ? w.XC : 0;
  if (!pos(w.R) || XL < 0 || XC < 0) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const G = 1 / w.R, BL = XL ? 1 / XL : 0, BC = XC ? 1 / XC : 0;
  const y = new Komplex(G, BC - BL);
  const zeiger = [Z('G', 'leitwert', G, 0)];
  let letzter = 0;
  if (BL) { zeiger.push(Z('B_L', 'leitwert', BL, -90, { an: letzter })); letzter = zeiger.length - 1; }
  if (BC) { zeiger.push(Z('B_C', 'leitwert', BC, 90, { an: letzter })); letzter = zeiger.length - 1; }
  zeiger.push(Z('Y', 'leitwert', y.betrag, y.winkelGrad, { anzeige: 'betrag', komplex: true }));
  return {
    zeiger,
    ergebnisse: [E('Y', y.betrag, 'S'), E('G', G, 'S'), E('B', BC - BL, 'S'), E('Z', 1 / y.betrag, 'Ω'), E('φ', -y.winkelGrad, '°')],
    phase: [0, zeiger.length - 1],
  };
}

/// Leistungsdreieck aus zwei beliebigen der Größen P, Q, S, cos φ (Q induktiv positiv)
export function leistungsDreieck(w) {
  const vz = w.kapazitiv ? -1 : 1;
  let { P, Q, S, cos } = w;
  const da = (v) => zahlOk(v) && v !== '';
  if (da(Q)) Q = Math.abs(Q) * (Q < 0 ? -1 : vz);
  if (da(cos) && (cos <= 0 || cos > 1)) return { fehler: 'zeiger.vorlage.fehler.cos' };
  if (da(P) && da(Q)) S = Math.hypot(P, Q);
  else if (da(P) && da(S)) Q = vz * Math.sqrt(Math.max(0, S * S - P * P));
  else if (da(P) && da(cos)) { S = P / cos; Q = vz * P * Math.tan(Math.acos(cos)); }
  else if (da(S) && da(cos)) { P = S * cos; Q = vz * S * Math.sin(Math.acos(cos)); }
  else if (da(Q) && da(S)) P = Math.sqrt(Math.max(0, S * S - Q * Q));
  else if (da(Q) && da(cos)) { const t = Math.tan(Math.acos(cos)); if (!(t > 0)) return { fehler: 'zeiger.vorlage.fehler.zwei' }; P = Math.abs(Q) / t; S = Math.hypot(P, Q); }
  else return { fehler: 'zeiger.vorlage.fehler.zwei' };
  if (!(P > 0) || !(S > 0) || S < P - 1e-9) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const phi = Math.atan2(Q, P);
  return { P, Q, S, phi, cos: Math.cos(phi) };
}

function leistung(w) {
  const r = leistungsDreieck(w);
  if (r.fehler) return r;
  const zeiger = [
    Z('P', 'leistung', r.P, 0, { einheit: 'W' }),
    Z('Q', 'leistung', Math.abs(r.Q), r.Q >= 0 ? 90 : -90, { an: 0, einheit: 'var' }),
    Z('S', 'leistung', r.S, r.phi / GRAD, { einheit: 'VA', anzeige: 'betrag' }),
  ];
  return {
    zeiger,
    ergebnisse: [E('P', r.P, 'W'), E('Q', r.Q, 'var'), E('S', r.S, 'VA'), E('φ', r.phi / GRAD, '°'), E('cos φ', r.cos)],
    phase: [2, 0],
  };
}

/// Blindleistungskompensation: P, cos φ₁ (vorher), cos φ₂ (nachher), U, f → Q_C und C
export function kompensationWerte(w) {
  if (!pos(w.P) || !pos(w.U) || !pos(w.f)) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  if (!(w.cos1 > 0 && w.cos1 <= 1 && w.cos2 > 0 && w.cos2 <= 1)) return { fehler: 'zeiger.vorlage.fehler.cos' };
  if (w.cos2 < w.cos1) return { fehler: 'zeiger.vorlage.fehler.kompensation' };
  const phi1 = Math.acos(w.cos1), phi2 = Math.acos(w.cos2);
  const Q1 = w.P * Math.tan(phi1), Q2 = w.P * Math.tan(phi2);
  const QC = Q1 - Q2;
  const C = QC / (w.U * w.U * 2 * Math.PI * w.f);
  return { phi1, phi2, Q1, Q2, QC, C, S1: w.P / w.cos1, S2: w.P / w.cos2, I1: w.P / w.cos1 / w.U, I2: w.P / w.cos2 / w.U };
}

function kompensation(w) {
  const r = kompensationWerte(w);
  if (r.fehler) return r;
  const zeiger = [
    Z('P', 'leistung', w.P, 0, { einheit: 'W' }),
    Z('Q_1', 'leistung', r.Q1, 90, { an: 0, einheit: 'var' }),
    Z('S_1', 'leistung', r.S1, r.phi1 / GRAD, { einheit: 'VA' }),
    Z('Q_C', 'leistung', r.QC, -90, { an: 1, einheit: 'var', farbe: 'orange' }),
    Z('S_2', 'leistung', r.S2, r.phi2 / GRAD, { einheit: 'VA', art: 'strich' }),
  ];
  return {
    zeiger,
    ergebnisse: [
      E('Q_1', r.Q1, 'var'), E('Q_2', r.Q2, 'var'), E('Q_C', r.QC, 'var'), E('S_1', r.S1, 'VA'), E('S_2', r.S2, 'VA'),
      E('I_1', r.I1, 'A'), E('I_2', r.I2, 'A'), E('C', r.C * 1e6, 'µF'),
    ],
    phase: [2, 0],
  };
}

/// Drehstrom: Stern- und Außenleiterspannungen, Ströme bei symmetrischer oder unsymmetrischer Last
export function drehstromWerte(w) {
  if (!pos(w.U)) return { fehler: 'zeiger.vorlage.fehler.positiv' };
  const w0 = zahlOk(w.w0) ? w.w0 : 90;
  const stern = [0, 1, 2].map((k) => Komplex.polarGrad(w.U, w0 - 120 * k));
  const aussen = [0, 1, 2].map((k) => stern[k].minus(stern[(k + 1) % 3]));    // U_12, U_23, U_31
  const r = { stern, aussen, w0 };
  const I = w.unsym ? [w.I1, w.I2, w.I3] : [w.I, w.I, w.I];
  const phi = w.unsym ? [w.phi1, w.phi2, w.phi3] : [w.phi, w.phi, w.phi];
  const mitStrom = I.every((x) => zahlOk(x) && x >= 0) && I.some((x) => x > 0) && phi.every(zahlOk);
  if (mitStrom) {
    const bezug = w.schaltung === 'dreieck' ? aussen : stern;
    const strang = bezug.map((u, k) => Komplex.polar(I[k], u.winkel - phi[k] * GRAD));
    r.strang = strang;
    if (w.schaltung === 'dreieck') {
      r.leiter = [0, 1, 2].map((k) => strang[k].minus(strang[(k + 2) % 3]));   // I_1 = I_12 − I_31 …
    } else {
      r.leiter = strang;
      r.neutral = Komplex.summe(strang);
    }
    let P = 0, Q = 0;
    for (let k = 0; k < 3; k++) {
      const s = bezug[k].mal(strang[k].konj());
      P += s.re; Q += s.im;
    }
    r.P = P; r.Q = Q; r.S = Math.hypot(P, Q);
  }
  return r;
}

function drehstrom(w) {
  const r = drehstromWerte(w);
  if (r.fehler) return r;
  const zeiger = [];
  const grad = (z) => z.winkelGrad;
  ['U_1N', 'U_2N', 'U_3N'].forEach((n, k) => zeiger.push(Z(n, 'spannung', r.stern[k].betrag, grad(r.stern[k]))));
  if (w.aussen !== false) {
    // Außenleiterspannungen bilden das Dreieck zwischen den Spitzen: U_12 von der Spitze U_2N zur Spitze U_1N …
    ['U_12', 'U_23', 'U_31'].forEach((n, k) => zeiger.push(Z(n, 'spannung', r.aussen[k].betrag, grad(r.aussen[k]), { an: (k + 1) % 3 })));
  }
  const erg = [E('U_12', r.aussen[0].betrag, 'V'), E('Δφ', grad(r.aussen[0]) - grad(r.stern[0]), '°')];
  if (r.leiter) {
    if (w.schaltung === 'dreieck') {
      ['I_12', 'I_23', 'I_31'].forEach((n, k) => zeiger.push(Z(n, 'strom', r.strang[k].betrag, grad(r.strang[k]), { art: 'strich' })));
    }
    ['I_1', 'I_2', 'I_3'].forEach((n, k) => zeiger.push(Z(n, 'strom', r.leiter[k].betrag, grad(r.leiter[k]))));
    if (r.neutral && r.neutral.betrag > 1e-9 * Math.max(1, w.I1 || 0, w.I || 0)) {
      zeiger.push(Z('I_N', 'strom', r.neutral.betrag, grad(r.neutral)));      // Wert im Ergebnisblock; der Sternpunkt ist eng
    }
    erg.push(E('I_1', r.leiter[0].betrag, 'A'));
    if (r.neutral) erg.push(E('I_N', r.neutral.betrag, 'A'));
    erg.push(E('P', r.P, 'W'), E('Q', r.Q, 'var'), E('S', r.S, 'VA'));
  }
  return { zeiger, ergebnisse: erg, phase: null };
}

export function berechne(id, werte = {}) {
  const w = { ...standardWerte(id), ...werte };
  switch (id) {
    case 'r': case 'l': case 'c': return einzeln(id, w);
    case 'rl_reihe': return reihe('rl', w);
    case 'rc_reihe': return reihe('rc', w);
    case 'rlc_reihe': return reihe('rlc', w);
    case 'rl_parallel': return parallel('rl', w);
    case 'rc_parallel': return parallel('rc', w);
    case 'rlc_parallel': return parallel('rlc', w);
    case 'widerstand': return widerstand(w);
    case 'leitwert': return leitwert(w);
    case 'leistung': return leistung(w);
    case 'kompensation': return kompensation(w);
    case 'drehstrom': return drehstrom(w);
    default: return { fehler: 'zeiger.vorlage.fehler.unbekannt' };
  }
}

/// Ergebniszeile „Z = 141,4 Ω“, „U_R = 162,6 V“ (Formelsatz: Index nach _; Winkel mit einer Nachkommastelle)
export function ergebnisText(e) {
  const n = e.name;
  if (e.einheit === '°') return `${n} = ${formatWinkel(e.wert * GRAD)}`;
  if (!e.einheit) return `${n} = ${formatZahl(e.wert)}`;
  return `${n} = ${formatBetrag(e.wert, e.einheit)}`;
}

// ---------- Zeichnung ----------

/// Objekte der Vorlage: Zeiger mit runden Maßstäben je Größenart, Phasenbogen, Ergebnistext und Legende,
/// zentriert um opt.mitte. Liefert { objekte, massstaebe } (massstaebe: vollständige neue Tabelle der Seite)
export function vorlageObjekte(erg, opt = {}) {
  erg = { ...erg };
  const massstaebe = { ...(opt.massstaebe || {}) };
  // größter Betrag je Maßstab → runder Maßstab
  const groesster = {};
  for (const z of erg.zeiger) {
    const m = STANDARD_MASSSTAB[z.groesse];
    groesster[m] = Math.max(groesster[m] || 0, z.betrag);
  }
  const bau = (faktorStrom) => {
    for (const [m, g] of Object.entries(groesster)) {
      const z = erg.zeiger.find((x) => STANDARD_MASSSTAB[x.groesse] === m);
      const v = massstabVorschlag(g, (opt.mmZiel || 90) * (z.groesse === 'strom' ? faktorStrom : 1));
      massstaebe[m] = { mm: v.mm, wert: v.wert, einheit: STANDARD_EINHEIT[z.groesse], groesse: z.groesse };
    }
    const liste = [];
    for (const z of erg.zeiger) {
      const felder = {
        name: z.name, groesse: z.groesse, betrag: z.betrag, winkel: z.grad * GRAD,
        einheit: z.einheit || STANDARD_EINHEIT[z.groesse], anzeige: z.anzeige || 'keine',
      };
      if (z.komplex) felder.komplex = true;
      const o = neuerZeiger(felder);
      if (z.art) o.stil.art = z.art;
      if (z.farbe) o.stil.farbe = z.farbe;
      o.ursprung = typeof z.an === 'number' ? spitzeVon(liste[z.an], massstaebe) : [0, 0];
      liste.push(o);
    }
    return liste;
  };
  // ein Strom, der deckungsgleich auf einer Spannung läge (Vorlage R), wird im eigenen Maßstab kürzer gezeichnet
  const deckt = (liste) => liste.some((i) => i.groesse === 'strom' && liste.some((u) => u !== i && u.groesse !== 'strom'
    && Math.abs(u.ursprung[0] - i.ursprung[0]) < 0.01 && Math.abs(u.ursprung[1] - i.ursprung[1]) < 0.01
    && Math.abs(normRad(u.winkel - i.winkel)) < 1e-6
    && Math.abs(laengeMm(u, massstaebe) - laengeMm(i, massstaebe)) < 0.25 * laengeMm(u, massstaebe)));
  let objekte = bau(1);
  const phasenPaar = erg.phase ? [erg.zeiger[erg.phase[0]], erg.zeiger[erg.phase[1]]] : null;
  if (deckt(objekte)) {
    for (const f of [0.7, 0.5, 0.35]) { objekte = bau(f); if (!deckt(objekte)) break; }
    // Ströme zuletzt zeichnen: der kürzere Strompfeil liegt sichtbar auf der Spannung
    const reihenfolge = objekte.map((o, n) => [o, n]).sort((a, b) => (a[0].groesse === 'strom') - (b[0].groesse === 'strom') || a[1] - b[1]);
    const zuZeiger = new Map(objekte.map((o, n) => [erg.zeiger[n], o]));
    objekte = reihenfolge.map(([o]) => o);
    if (phasenPaar) erg = { ...erg, phase: phasenPaar.map((z) => objekte.indexOf(zuZeiger.get(z))) };
  }
  // Grenzen der Zeiger (Ursprung und Spitze)
  let g = [0, 0, 0, 0];
  for (const o of objekte) {
    const s = spitzeVon(o, massstaebe);
    g = [Math.min(g[0], o.ursprung[0], s[0]), Math.min(g[1], o.ursprung[1], s[1]), Math.max(g[2], o.ursprung[0], s[0]), Math.max(g[3], o.ursprung[1], s[1])];
  }
  const extra = [];
  if (erg.phase) {
    const [iu, ii] = erg.phase;
    extra.push(...phasenObjekte(objekte[iu], objekte[ii], { massstaebe, regel: opt.regel, text: opt.phiText === 'name' ? 'φ' : undefined }).objekte);
  }
  // Beschriftungen kollisionsfrei legen; Ergebnis und Legende mit Abstand unter das Diagramm (samt Beschriftungen)
  ordneBeschriftungen(objekte.concat(extra), massstaebe);
  for (const t of textKaesten(objekte.concat(extra), massstaebe)) g = [Math.min(g[0], t.k[0]), Math.min(g[1], t.k[1]), Math.max(g[2], t.k[2]), Math.max(g[3], t.k[3])];
  for (const o of extra) if (o.typ === 'bogen') g[3] = Math.max(g[3], o.mitte[1] + o.r);
  const unten = g[3] + 12;
  let rechts = g[0];
  if (erg.ergebnisse && erg.ergebnisse.length) {
    const t = {
      id: neueId(), typ: 'zeigertext', x: g[0], y: unten, groesse: 4, rahmen: true,
      zeilen: erg.ergebnisse.map(ergebnisText),
      stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, zeigerHilfe: 'ergebnis',
    };
    extra.push(t);
    rechts = g[0] + zeigertextMasse(t).b + 8;
  }
  if (opt.legende !== false) {
    const l = { id: neueId(), typ: 'zeigerlegende', x: 0, y: unten, stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } };
    const b = mitMassstaeben(massstaebe, () => legendeMasse(l, massstaebe).b);
    l.x = Math.max(rechts, g[2] - b);
    extra.push(l);
  }
  const alle = objekte.concat(extra);
  const kennung = neueId();
  for (const o of alle) if (o.typ === 'zeiger' || o.zeigerHilfe === 'phase') o.diagramm = kennung;
  // um opt.mitte zentrieren (Mitte der Zeiger)
  if (opt.mitte) {
    const dx = opt.mitte[0] - (g[0] + g[2]) / 2, dy = opt.mitte[1] - (g[1] + g[3]) / 2;
    for (const o of alle) verschiebe(o, dx, dy);
  }
  return { objekte: alle, massstaebe };
}

function verschiebe(o, dx, dy) {
  if (o.ursprung) o.ursprung = [o.ursprung[0] + dx, o.ursprung[1] + dy];
  if (o.mitte) o.mitte = [o.mitte[0] + dx, o.mitte[1] + dy];
  if (typeof o.x === 'number') { o.x += dx; o.y += dy; }
}

