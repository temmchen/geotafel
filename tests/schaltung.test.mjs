// schaltung.test.mjs – Tests des Pakets Schaltungen und Vorlagen (Wechselstrom): Ausdruck lesen, komplexe Rechnung
// von 14 Schaltungen gegen von Hand gerechnete Werte (4 gültige Stellen, Rechnung im Kommentar), Kirchhoff-Proben,
// Vergleich mit den Zeiger-Vorlagen, Farben (Spannungen blau, Ströme rot), Rechenweg (KaTeX-tauglich), Tafelobjekte,
// Ersetzen eines Satzes, Kacheln der Vorlagen-Übersicht.
import { run, check, near, section, results } from './harness.mjs';
import { Komplex, GRAD } from '../js/kern/komplex.js';
import {
  liesAusdruck, baumText, bauteileVon, fuegeHinzu, entferneLetztes, rechne, diagrammPlan, nameLatex,
} from '../js/kern/schaltung.js';
import { rechenweg, blockLatex, zahlLatex, komplexLatex, polarLatex } from '../js/kern/schaltung-rechenweg.js';
import { diagrammObjekte, rechenwegObjekte, schaltungSatz, einheitWahl } from '../js/kern/schaltung-objekte.js';
import { markiereSatz, satzObjekte, satzDefVon, ersetzeOps } from '../js/kern/satz.js';
import { alleKacheln, kachelZeiger, vorschauSvg, GRUPPEN } from '../js/kern/vorlagen-uebersicht.js';
import { berechne, vorlageObjekte, VORLAGEN, standardWerte, vorlage } from '../js/kern/zeiger-vorlagen.js';
import { spitzeVon, STANDARD_FARBE } from '../js/kern/zeiger.js';
import { anwenden } from '../js/modell/operationen.js';
import { standbild } from '../js/kern/rotation.js';
import { mitMassstaeben, textKaesten, linienVon, kaestenUeberlappen, spitzenLaenge } from '../js/modell/typen-zeiger.js';
import '../js/modell/typen-formel.js';
import { BEREICHE } from '../js/sprachen/liste.js';
import { vorbereiteLatex, katexOptionen, ladeKatex } from '../js/kern/formelsatz.js';

/// wie run, aber für asynchrone Prüfungen (nacheinander abwarten)
async function runA(name, fn) {
  section(name);
  try { await fn(); } catch (e) { results.fail.push(`[${name}] Ausnahme: ${e && e.stack ? e.stack.split('\n')[0] : e}`); }
}

const s4 = (x) => Number(x.toPrecision(4));
const U230 = { art: 'spannung', betrag: 230, winkel: 0 };
const bt = (R, XL, XC) => {
  const b = {};
  if (R !== undefined) b.R1 = { wert: R, einheit: 'Ω' };
  if (XL !== undefined) b.L1 = { wert: XL, einheit: 'Ω' };
  if (XC !== undefined) b.C1 = { wert: XC, einheit: 'Ω' };
  return b;
};
const def = (ausdruck, bauteile, extra = {}) => ({ ausdruck, bauteile, f: 50, quelle: U230, ...extra });

/// prüft Z, φ, I, P, Q, S, cos φ einer Schaltung (4 gültige Stellen)
function pruefe(name, d, soll) {
  const e = rechne(d);
  if (e.fehler) { check(false, `${name}: Fehler ${e.fehler}`); return e; }
  check(s4(e.Z.betrag) === soll.Z, `${name}: |Z| = ${soll.Z} Ω (${s4(e.Z.betrag)})`);
  near(e.phi / GRAD, soll.phi, 5e-4, `${name}: φ = ${soll.phi}°`);
  check(s4(e.I.betrag) === soll.I, `${name}: |I| = ${soll.I} A (${s4(e.I.betrag)})`);
  near(e.I.winkelGrad, soll.phiI, 5e-4, `${name}: φ_i = ${soll.phiI}°`);
  check(s4(e.P) === soll.P, `${name}: P = ${soll.P} W (${s4(e.P)})`);
  if (soll.Q === 0) near(e.Q, 0, 1e-9, `${name}: Q = 0`); else check(s4(e.Q) === soll.Q, `${name}: Q = ${soll.Q} var (${s4(e.Q)})`);
  check(s4(e.Sb) === soll.S, `${name}: S = ${soll.S} VA (${s4(e.Sb)})`);
  if (soll.cos === 0) near(e.cosPhi, 0, 1e-9, `${name}: cos φ = 0`); else check(s4(e.cosPhi) === soll.cos, `${name}: cos φ = ${soll.cos} (${s4(e.cosPhi)})`);
  for (const p of e.proben) check(p.abweichung < 1e-12, `${name}: Kirchhoff-Probe ${p.art} ${p.knoten} (${p.abweichung})`);
  return e;
}

// ---------- Ausdruck ----------

run('Schaltung: Ausdruck lesen', () => {
  const t = (s) => { const r = liesAusdruck(s); return r.fehler ? 'FEHLER ' + r.fehler : baumText(r.baum); };
  check(t('R1 + L1') === 'R1 + L1', 'Reihe');
  check(t('R1 + L1 + C1') === 'R1 + L1 + C1', 'Reihe mit drei Bauteilen');
  check(t('(R1 + L1) || C1') === '(R1 + L1) || C1', '(R1 + L1) || C1');
  check(t('R1 + (L1 || C1)') === 'R1 + (L1 || C1)', 'R1 + (L1 || C1)');
  check(t('R1 || L1 || C1') === 'R1 || L1 || C1', 'drei parallele Zweige');
  check(t('R1 + L1 || C1') === 'R1 + (L1 || C1)', 'parallel bindet stärker als Reihe');
  check(t('R1 — L1 – C1') === 'R1 + L1 + C1', 'Reihe auch mit Strich und Gedankenstrich');
  check(t('R1 ∥ L1 | C1') === 'R1 || L1 || C1', 'parallel auch mit ∥ und |');
  check(t('r_1+l_2') === 'R1 + L2', 'Kleinschreibung und Unterstrich: R_1 = R1');
  check(t('(R1 + L1) + C1') === 'R1 + L1 + C1', 'gleichartige Klammern werden aufgelöst');
  check(t('((R1))') === 'R1', 'doppelte Klammern');
  check(liesAusdruck('').fehler === 'schaltung.fehler.leer', 'leer');
  check(liesAusdruck('R1 +').fehler === 'schaltung.fehler.operand', 'Operand fehlt');
  check(liesAusdruck('R1 + (L1').fehler === 'schaltung.fehler.klammerZu', 'Klammer offen');
  check(liesAusdruck('R1 + L1)').fehler === 'schaltung.fehler.klammerAuf', 'Klammer zu viel');
  check(liesAusdruck('R1 + X1').fehler === 'schaltung.fehler.bauteil', 'unbekanntes Bauteil');
  check(liesAusdruck('R1 + R1').fehler === 'schaltung.fehler.doppelt', 'Name doppelt');
  check(liesAusdruck('R1 # L1').fehler === 'schaltung.fehler.zeichen', 'unerlaubtes Zeichen');
  check(liesAusdruck('R1 L1').fehler === 'schaltung.fehler.operator', 'Operator fehlt');
  const b = liesAusdruck('R1 + (L1 || C1) + (R2 || R3)').baum;
  check(b.id === 'ges' && b.kinder[1].id === 'P1' && b.kinder[2].id === 'P2', 'Kennungen der Zweige');
  check(bauteileVon(b).map((x) => x.name).join(',') === 'R1,L1,C1,R2,R3', 'Bauteile in Reihenfolge');
  check(nameLatex('R1') === 'R_{1}' && nameLatex('Rv') === 'R_{\\mathrm{v}}' && nameLatex('L') === 'L', 'Namen im Formelsatz');
});

run('Schaltung: Bauteilliste mit Knöpfen', () => {
  let s = '';
  s = fuegeHinzu(s, 'R', 'reihe'); check(s === 'R1', 'erstes Bauteil');
  s = fuegeHinzu(s, 'L', 'reihe'); check(s === 'R1 + L1', 'in Reihe');
  s = fuegeHinzu(s, 'C', 'parallelLetztes'); check(s === 'R1 + (L1 || C1)', 'parallel zum letzten Bauteil');
  s = fuegeHinzu(s, 'R', 'parallelAlles'); check(s === '(R1 + (L1 || C1)) || R2', 'parallel zu allem');
  check(entferneLetztes(s) === 'R1 + (L1 || C1)', 'letztes entfernen');
  check(entferneLetztes('R1 + L1') === 'R1' && entferneLetztes('R1') === '', 'bis leer entfernen');
  check(fuegeHinzu('R1 +', 'L', 'reihe') === 'L1', 'fehlerhafter Ausdruck: neu beginnen');
  check(fuegeHinzu('R1 || L1', 'C', 'parallelLetztes') === 'R1 || L1 || C1', 'parallel zum letzten verschmilzt');
  check(fuegeHinzu('R1 + L1', 'R', 'reihe') === 'R1 + L1 + R2', 'Namen zählen weiter');
});

// ---------- Rechnung ----------
// Alle Schaltungen mit U = 230 V ∠ 0°, f = 50 Hz; R = 100 Ω, X_L = 150 Ω, X_C = 50 Ω, wo nicht anders genannt.
// Hand-Rechnung: Z in Komponenten, |Z| = √(R² + X²), φ = arctan(X/R), I = U/|Z| mit φ_i = −φ, P = U·I·cos φ,
// Q = U·I·sin φ, S = U·I.

run('Schaltung 1: R einzeln', () => {
  // Z = 100 Ω, I = 230/100 = 2,3 A, P = 230 · 2,3 = 529 W, Q = 0
  pruefe('R', def('R1', bt(100)), { Z: 100, phi: 0, I: 2.3, phiI: 0, P: 529, Q: 0, S: 529, cos: 1 });
});

run('Schaltung 2: L einzeln (L = 0,1 H)', () => {
  // X_L = 2π·50·0,1 = 31,416 Ω; I = 230/31,416 = 7,321 A ∠ −90°; Q = 230 · 7,3211 = 1683,9 var
  const e = pruefe('L', def('L1', { L1: { wert: 0.1, einheit: 'H' } }), { Z: 31.42, phi: 90, I: 7.321, phiI: -90, P: 0, Q: 1684, S: 1684, cos: 0 });
  near(e.knoten.get('L1').werte.X, 2 * Math.PI * 50 * 0.1, 1e-12, 'X_L = ωL');
});

run('Schaltung 3: C einzeln (C = 100 µF)', () => {
  // X_C = 1/(2π·50·100·10⁻⁶) = 31,831 Ω; I = 230/31,831 = 7,226 A ∠ +90°; Q = −230 · 7,2257 = −1661,9 var
  const e = pruefe('C', def('C1', { C1: { wert: 100, einheit: 'µF' } }), { Z: 31.83, phi: -90, I: 7.226, phiI: 90, P: 0, Q: -1662, S: 1662, cos: 0 });
  near(e.knoten.get('C1').werte.X, 1 / (2 * Math.PI * 50 * 100e-6), 1e-12, 'X_C = 1/(ωC)');
});

run('Schaltung 4: RL in Reihe', () => {
  // Z = 100 + j150; |Z| = √(100² + 150²) = √32500 = 180,28 Ω; φ = arctan(1,5) = 56,31°
  // I = 230/180,28 = 1,2758 A ∠ −56,31°; P = 230 · 1,2758 · cos 56,31° = 162,77 W (= I²R = 1,6277 · 100)
  pruefe('RL', def('R1 + L1', bt(100, 150)), { Z: 180.3, phi: 56.3099, I: 1.276, phiI: -56.3099, P: 162.8, Q: 244.2, S: 293.4, cos: 0.5547 });
});

run('Schaltung 5: RC in Reihe (C = 20 µF)', () => {
  // X_C = 1/(2π·50·20·10⁻⁶) = 159,15 Ω; Z = 100 − j159,15; |Z| = √(10000 + 25329) = 187,96 Ω; φ = −arctan(1,5915) = −57,86°
  // I = 230/187,96 = 1,2236 A ∠ +57,86°; P = I²R = 1,4973 · 100 = 149,7 W; Q = −I²X_C = −238,3 var
  pruefe('RC', def('R1 + C1', { R1: { wert: 100, einheit: 'Ω' }, C1: { wert: 20, einheit: 'µF' } }), { Z: 188, phi: -57.8581, I: 1.224, phiI: 57.8581, P: 149.7, Q: -238.3, S: 281.4, cos: 0.532 });
});

run('Schaltung 6: RLC in Reihe (Abnahme F8)', () => {
  // Z = 100 + j(150 − 50) = 100 + j100; |Z| = 141,42 Ω; φ = 45°; I = 230/141,42 = 1,6263 A ∠ −45°
  // P = I²R = 2,645 · 100 = 264,5 W = Q (φ = 45°); S = 374,06 VA; cos φ = 0,7071
  const e = pruefe('RLC', def('R1 + L1 + C1', bt(100, 150, 50)), { Z: 141.4, phi: 45, I: 1.626, phiI: -45, P: 264.5, Q: 264.5, S: 374.1, cos: 0.7071 });
  // Teilspannungen: U_R = 162,6 V ∠ −45°, U_L = 243,95 V ≈ 244,0 V ∠ 45°, U_C = 81,32 V ∠ −135°
  check(s4(e.knoten.get('R1').u.betrag) === 162.6 && s4(e.knoten.get('L1').u.betrag) === 244.0 && s4(e.knoten.get('C1').u.betrag) === 81.32, 'Teilspannungen');
  near(e.knoten.get('C1').u.winkelGrad, -135, 1e-9, 'U_C eilt dem Strom um 90° nach');
});

run('Schaltung 7: RL parallel', () => {
  // Y = 1/100 − j/150 = 0,01 − j0,006667 S; |Y| = 0,012019 S; |Z| = 83,205 Ω; φ = arctan(0,6667) = 33,69°
  // I = 230 · 0,012019 = 2,7643 A ∠ −33,69°; I_R = 2,3 A, I_L = 1,5333 A ∠ −90°; P = 529 W; Q = 230 · 1,5333 = 352,7 var
  const e = pruefe('RL∥', def('R1 || L1', bt(100, 150)), { Z: 83.21, phi: 33.6901, I: 2.764, phiI: -33.6901, P: 529, Q: 352.7, S: 635.8, cos: 0.8321 });
  check(s4(e.knoten.get('L1').i.betrag) === 1.533, 'I_L = 1,533 A');
});

run('Schaltung 8: RC parallel', () => {
  // Y = 0,01 + j0,02 S; |Y| = 0,022361 S; |Z| = 44,721 Ω; φ = −arctan(2) = −63,43°
  // I = 230 · 0,022361 = 5,1430 A ∠ +63,43°; P = 529 W; Q = −230 · 4,6 = −1058 var; cos φ = 0,4472
  pruefe('RC∥', def('R1 || C1', bt(100, undefined, 50)), { Z: 44.72, phi: -63.4349, I: 5.143, phiI: 63.4349, P: 529, Q: -1058, S: 1183, cos: 0.4472 });
});

run('Schaltung 9: RLC parallel', () => {
  // Y = 0,01 + j(0,02 − 0,006667) = 0,01 + j0,013333 S; |Y| = 0,016667 S; |Z| = 60,00 Ω; φ = −53,13°
  // I = 230/60 = 3,8333 A ∠ +53,13°; P = 529 W; Q = −230 · 3,0667 = −705,3 var; S = 881,7 VA; cos φ = 0,6
  pruefe('RLC∥', def('R1 || L1 || C1', bt(100, 150, 50)), { Z: 60, phi: -53.1301, I: 3.833, phiI: 53.1301, P: 529, Q: -705.3, S: 881.7, cos: 0.6 });
});

run('Schaltung 10: R + (L ∥ C)', () => {
  // L ∥ C: jX_L · (−jX_C) / (j(X_L − X_C)) = X_L X_C / (j(X_L − X_C)) = 7500/(j100) = −j75 Ω
  // Z = 100 − j75; |Z| = 125,0 Ω; φ = −arctan(0,75) = −36,87°; I = 230/125 = 1,84 A ∠ +36,87°
  // P = I²R = 3,3856 · 100 = 338,6 W; Q = −I² · 75 = −253,9 var; S = 423,2 VA; cos φ = 0,8
  const e = pruefe('R+(L∥C)', def('R1 + (L1 || C1)', bt(100, 150, 50)), { Z: 125, phi: -36.8699, I: 1.84, phiI: 36.8699, P: 338.6, Q: -253.9, S: 423.2, cos: 0.8 });
  const p1 = e.knoten.get('P1');
  near(p1.z.re, 0, 1e-9, 'Re Z_{L∥C} = 0');
  near(p1.z.im, -75, 1e-9, 'Z_{L∥C} = −j75 Ω');
  // Zweigströme: U_P = 1,84 · 75 = 138 V ∠ 36,87° − 90°; I_L = 138/150 = 0,92 A, I_C = 138/50 = 2,76 A; I_C − I_L = 1,84 A
  near(e.knoten.get('L1').i.betrag, 0.92, 1e-9, 'I_L = 0,92 A');
  near(e.knoten.get('C1').i.betrag, 2.76, 1e-9, 'I_C = 2,76 A');
});

run('Schaltung 11: (R + L) ∥ C', () => {
  // Z₁ = 100 + j150, Z₂ = −j50: Z = Z₁Z₂/(Z₁ + Z₂) = (7500 − j5000)/(100 + j100) = (75 − j50)/(1 + j)
  //   = (75 − j50)(1 − j)/2 = (25 − j125)/2 = 12,5 − j62,5 Ω; |Z| = 63,74 Ω; φ = −arctan(5) = −78,69°
  // I = 230/63,738 = 3,6085 A ∠ +78,69°; P = I²·12,5 = 162,8 W; Q = −I²·62,5 = −813,8 var; S = 830,0 VA; cos φ = 0,1961
  const e = pruefe('(R+L)∥C', def('(R1 + L1) || C1', bt(100, 150, 50)), { Z: 63.74, phi: -78.6901, I: 3.609, phiI: 78.6901, P: 162.8, Q: -813.8, S: 830, cos: 0.1961 });
  near(e.Z.re, 12.5, 1e-9, 'Re Z = 12,5 Ω');
  near(e.Z.im, -62.5, 1e-9, 'Im Z = −62,5 Ω');
  // Zweig R + L: I = 230/180,28 = 1,2758 A (wie Schaltung 4), I_C = 230/50 = 4,6 A
  check(s4(e.knoten.get('S1').i.betrag) === 1.276 && near(e.knoten.get('C1').i.betrag, 4.6, 1e-9, 'I_C = 4,6 A') === undefined, 'Zweigströme');
});

run('Schaltung 12: Reihenresonanz', () => {
  // L = 0,1 H, C = 100 µF: f₀ = 1/(2π√(LC)) = 1/(2π · 0,0031623) = 50,329 Hz. Bei f₀ ist X_L = X_C = 31,62 Ω,
  // Z = R = 20 Ω, I = 230/20 = 11,5 A, φ = 0°, P = S = 2645 W, U_L = U_C = 11,5 · 31,623 = 363,7 V (> U)
  const f0 = 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-6));
  near(f0, 50.3292, 1e-6, 'f₀ von Hand');
  const d = def('R1 + L1 + C1', { R1: { wert: 20, einheit: 'Ω' }, L1: { wert: 0.1, einheit: 'H' }, C1: { wert: 100, einheit: 'µF' } }, { f: f0 });
  const e = pruefe('Resonanz', d, { Z: 20, phi: 0, I: 11.5, phiI: 0, P: 2645, Q: 0, S: 2645, cos: 1 });
  check(e.resonanz === true && e.art === 'ohmsch', 'Resonanz erkannt');
  near(e.f0, 50.3292, 1e-6, 'f₀ im Ergebnis');
  check(s4(e.knoten.get('L1').u.betrag) === 363.7, 'Spannungsüberhöhung U_L = 363,7 V');
  const e2 = rechne(def('R1 + L1 + C1', d.bauteile, { f: 60 }));
  check(e2.resonanz === false && e2.art === 'induktiv', 'bei 60 Hz keine Resonanz, induktiv');
});

run('Schaltung 13: Stromquelle (R ∥ L)', () => {
  // I = 2 A ∠ 30° speist R ∥ L (100 Ω, 150 Ω): Z = 83,205 Ω ∠ 33,69°; U = I·Z = 166,41 V ∠ 63,69°
  const e = rechne({ ausdruck: 'R1 || L1', bauteile: bt(100, 150), f: 50, quelle: { art: 'strom', betrag: 2, winkel: 30 } });
  check(!e.fehler, 'rechnet');
  check(s4(e.U.betrag) === 166.4, '|U| = 166,4 V');
  near(e.U.winkelGrad, 63.6901, 5e-5, 'φ_u = 63,69°');
  near(e.I.betrag, 2, 1e-12, 'Quellstrom unverändert');
  check(s4(e.knoten.get('R1').i.betrag) === 1.664, 'I_R = 166,41/100 = 1,664 A');
  for (const p of e.proben) check(p.abweichung < 1e-12, 'Probe ' + p.knoten);
});

run('Schaltung 14: verschachtelt (R₁ + L₁) ∥ (R₂ + C₁), drei Zweige', () => {
  // Z₁ = 100 + j150, Z₂ = 47 − j50: Z = Z₁Z₂/(Z₁ + Z₂); Z₁Z₂ = 4700 + 7500 + j(7050 − 5000) = 12200 + j2050;
  //   Z₁ + Z₂ = 147 + j100 → Z = (12200 + j2050)(147 − j100)/(147² + 100²) = (1798 400 − j1 220 000 + j301 350 + 205 000)/31609
  //   = (1 998 400 − j918 650)/31609 = 63,22 − j29,06 Ω; |Z| = 69,58 Ω; φ = −24,69°
  const e = rechne(def('(R1 + L1) || (R2 + C1)', { R1: { wert: 100, einheit: 'Ω' }, L1: { wert: 150, einheit: 'Ω' }, R2: { wert: 47, einheit: 'Ω' }, C1: { wert: 50, einheit: 'Ω' } }));
  check(s4(e.Z.betrag) === 69.58, '|Z| = 69,58 Ω');
  near(e.phi / GRAD, -24.6879, 5e-5, 'φ = −24,69°');
  for (const p of e.proben) check(p.abweichung < 1e-12, 'Probe ' + p.knoten);
  // drei Zweige (Leitwerte): R ∥ L ∥ C wie Schaltung 9 plus ein vierter Zweig
  const e3 = rechne(def('R1 || L1 || C1 || R2', { ...bt(100, 150, 50), R2: { wert: 100, einheit: 'Ω' } }));
  // Y = 0,02 + j0,013333; |Y| = 0,024037 S; |Z| = 41,60 Ω
  check(s4(e3.Z.betrag) === 41.60, 'vier parallele Zweige: |Z| = 41,60 Ω');
});

run('Schaltung: Einheiten und Frequenz', () => {
  const a = rechne(def('R1 + L1', { R1: { wert: 0.1, einheit: 'kΩ' }, L1: { wert: 500, einheit: 'mH' } }));
  const b = rechne(def('R1 + L1', { R1: { wert: 100, einheit: 'Ω' }, L1: { wert: 0.5, einheit: 'H' } }));
  near(a.Z.re, b.Z.re, 1e-12, 'kΩ und Ω');
  near(a.Z.im, b.Z.im, 1e-12, 'mH und H');
  const c = rechne(def('C1', { C1: { wert: 20, einheit: 'µF' } }));
  const d = rechne(def('C1', { C1: { wert: 0.02, einheit: 'mF' } }));
  near(c.Z.im, d.Z.im, 1e-12, 'µF und mF');
  // Frequenz verdoppelt: X_L doppelt, X_C halb
  const e1 = rechne(def('L1 + C1', { L1: { wert: 0.1, einheit: 'H' }, C1: { wert: 100, einheit: 'µF' } }, { f: 100 }));
  const e0 = rechne(def('L1 + C1', { L1: { wert: 0.1, einheit: 'H' }, C1: { wert: 100, einheit: 'µF' } }, { f: 50 }));
  near(e1.knoten.get('L1').werte.X, 2 * e0.knoten.get('L1').werte.X, 1e-12, 'X_L ∝ f');
  near(e1.knoten.get('C1').werte.X, e0.knoten.get('C1').werte.X / 2, 1e-12, 'X_C ∝ 1/f');
  // Winkel der Quelle: alle Winkel verschieben sich um denselben Betrag
  const w = rechne({ ...def('R1 + L1', bt(100, 150)), quelle: { art: 'spannung', betrag: 230, winkel: 30 } });
  near(w.U.winkelGrad, 30, 1e-12, 'U-Winkel 30°');
  near(w.I.winkelGrad, 30 - 56.3099, 5e-5, 'I-Winkel 30° − 56,31°');
  near(w.phi / GRAD, 56.3099, 5e-5, 'φ unabhängig vom Quellwinkel');
});

run('Schaltung: freundliche Fehler', () => {
  const f = (d) => rechne(d).fehler;
  check(f(def('R1 + L1', bt(undefined, 150))) === 'schaltung.fehler.wert', 'Wert fehlt');
  check(f(def('R1 + L1', { R1: { wert: '', einheit: 'Ω' }, L1: { wert: 1, einheit: 'H' } })) === 'schaltung.fehler.wert', 'leerer Wert');
  check(f(def('R1', { R1: { wert: -5, einheit: 'Ω' } })) === 'schaltung.fehler.positiv', 'negativer Wert');
  check(f(def('R1', { R1: { wert: 0, einheit: 'Ω' } })) === 'schaltung.fehler.positiv', 'Null');
  check(f(def('R1', { R1: { wert: NaN, einheit: 'Ω' } })) === 'schaltung.fehler.zahl', 'keine Zahl');
  check(f(def('L1', { L1: { wert: 0.1, einheit: 'H' } }, { f: '' })) === 'schaltung.fehler.frequenzFehlt', 'Frequenz fehlt');
  check(!f(def('L1', { L1: { wert: 100, einheit: 'Ω' } }, { f: '' })), 'Frequenz nicht nötig bei X_L in Ω');
  check(f(def('R1', bt(100), { quelle: { art: 'spannung', betrag: '', winkel: 0 } })) === 'schaltung.fehler.quelle', 'Quelle fehlt');
  check(f(def('R1', bt(100), { quelle: { art: 'spannung', betrag: 0, winkel: 0 } })) === 'schaltung.fehler.quellePositiv', 'Quelle null');
  // ideale Reihenresonanz ohne Widerstand: Z = 0 (Kurzschluss)
  check(f(def('L1 + C1', bt(undefined, 100, 100))) === 'schaltung.fehler.kurzschluss', 'Kurzschluss bei idealer Reihenresonanz');
  // ideale Parallelresonanz: Z → ∞
  check(f(def('L1 || C1', bt(undefined, 100, 100))) === 'schaltung.fehler.parallelResonanz', 'ideale Parallelresonanz');
  // Teilzweig mit Z = 0 parallel zu anderen Zweigen
  check(f(def('R1 || (L1 + C1)', bt(100, 100, 100))) === 'schaltung.fehler.kurzschluss', 'Kurzschlusszweig parallel');
  check(f(def('R1 + (L1 + ', bt(100, 100))) === 'schaltung.fehler.operand', 'Syntaxfehler wird gemeldet');
  // R + ideale Reihenresonanz im Zweig ist kein Fehler
  check(!f(def('R1 + (L1 + C1)', bt(100, 100, 100))), 'R + (L + C) in Resonanz rechnet');
});

// ---------- Zeiger und Vergleich mit den Vorlagen ----------

const plan0 = (ausdruck, b, extra) => diagrammPlan(rechne(def(ausdruck, b, extra))).diagramme[0].zeiger;

run('Schaltung: gleiche Eingabe wie die Vorlagen → gleiche Zeiger', () => {
  const gleich = (name, z, v, mitNamen = true) => {
    check(z.length === v.length, `${name}: gleich viele Zeiger (${z.length} / ${v.length})`);
    z.forEach((a, i) => {
      const b = v[i];
      if (!b) return;
      if (mitNamen) check(a.name === b.name, `${name}: Name ${a.name} = ${b.name}`);
      near(a.betrag, b.betrag, 1e-9, `${name}: ${b.name} Betrag`);
      near(a.grad, b.grad, 1e-9, `${name}: ${b.name} Winkel`);
      check(a.groesse === b.groesse, `${name}: ${b.name} Größe`);
      check(a.an === b.an, `${name}: ${b.name} Kopf an Fuß`);
    });
  };
  const bR = { R: { wert: 100, einheit: 'Ω' }, L: { wert: 150, einheit: 'Ω' }, C: { wert: 50, einheit: 'Ω' } };
  const sub = (...n) => Object.fromEntries(n.map((k) => [k, bR[k]]));
  const V = (id, w) => berechne(id, { U: 230, R: 100, XL: 150, XC: 50, ...w }).zeiger;
  gleich('r', plan0('R', sub('R')), V('r'), false);
  gleich('l', plan0('L', sub('L')), V('l'), false);
  gleich('c', plan0('C', sub('C')), V('c'), false);
  gleich('RL Reihe', plan0('R + L', sub('R', 'L')), V('rl_reihe'));
  gleich('RC Reihe', plan0('R + C', sub('R', 'C')), V('rc_reihe'));
  gleich('RLC Reihe', plan0('R + L + C', bR), V('rlc_reihe'));
  gleich('RL parallel', plan0('R || L', sub('R', 'L')), V('rl_parallel'));
  gleich('RC parallel', plan0('R || C', sub('R', 'C')), V('rc_parallel'));
  gleich('RLC parallel', plan0('R || L || C', bR), V('rlc_parallel'));
});

run('Schaltung: Farben – Spannungen blau, Ströme rot (Schaltung und alle Vorlagen)', () => {
  check(STANDARD_FARBE.spannung === 'blau' && STANDARD_FARBE.strom === 'rot', 'Standardfarben');
  for (const ausdruck of ['R1 + L1 + C1', 'R1 || L1 || C1', 'R1 + (L1 || C1)', '(R1 + L1) || C1', 'R1']) {
    const e = rechne(def(ausdruck, bt(100, 150, 50)));
    const o = diagrammObjekte(e).objekte.filter((x) => x.typ === 'zeiger');
    check(o.length >= 2, `${ausdruck}: Zeiger vorhanden`);
    check(o.filter((z) => z.groesse === 'spannung').every((z) => z.stil.farbe === 'blau'), `${ausdruck}: Spannungen blau`);
    check(o.filter((z) => z.groesse === 'strom').every((z) => z.stil.farbe === 'rot'), `${ausdruck}: Ströme rot`);
    check(o.some((z) => z.groesse === 'spannung') && o.some((z) => z.groesse === 'strom'), `${ausdruck}: Spannungen und Ströme`);
  }
  const alle = [
    ...VORLAGEN.map((v) => ({ id: v.id, w: {} })),
    { id: 'drehstrom', w: { schaltung: 'dreieck' } },
    { id: 'drehstrom', w: { schaltung: 'stern', I: '' } },
    { id: 'drehstrom', w: { unsym: true } },
  ];
  for (const { id, w } of alle) {
    const erg = berechne(id, w);
    check(!erg.fehler, `Vorlage ${id}: ohne Fehler`);
    const { objekte } = vorlageObjekte(erg, { mitte: [0, 0] });
    const z = objekte.filter((o) => o.typ === 'zeiger');
    check(z.filter((o) => o.groesse === 'spannung').every((o) => o.stil.farbe === 'blau'), `Vorlage ${id}: Spannungen blau`);
    check(z.filter((o) => o.groesse === 'strom').every((o) => o.stil.farbe === 'rot'), `Vorlage ${id}: Ströme rot`);
  }
  const d = vorlageObjekte(berechne('drehstrom', { schaltung: 'dreieck' }), { mitte: [0, 0] }).objekte.filter((o) => o.typ === 'zeiger');
  check(d.some((o) => o.groesse === 'strom') && d.some((o) => o.groesse === 'spannung'), 'Dreieck zeigt Ströme und Spannungen');
});

run('Schaltung: Tafelobjekte – Kette schließt sich (Maschenregel, Knotenregel)', () => {
  // Reihe: Spannungen Kopf an Fuß, Spitze der letzten = Spitze von U
  const e = rechne(def('R1 + L1 + C1', bt(100, 150, 50)));
  const { objekte, massstaebe } = diagrammObjekte(e);
  const z = objekte.filter((o) => o.typ === 'zeiger');
  const nm = (n) => z.find((o) => o.name === n);
  const sp = (o) => spitzeVon(o, massstaebe);
  const a = sp(nm('U_C1')), b = sp(nm('U'));
  near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 1e-9, 'Spitze U_C1 = Spitze U');
  near(nm('U_L1').ursprung[0], sp(nm('U_R1'))[0], 1e-9, 'U_L1 beginnt an der Spitze von U_R1');
  check(massstaebe.U && massstaebe.I && massstaebe.U.groesse === 'spannung' && massstaebe.I.groesse === 'strom', 'Maßstäbe U und I');
  check(objekte.some((o) => o.typ === 'bogen' && o.zeigerHilfe === 'phase'), 'Phasenbogen φ');
  check(objekte.some((o) => o.typ === 'zeigerlegende'), 'Legende');
  check(z.every((o) => o.komplex === true), 'komplexe Größen unterstrichen');
  // Parallel: Ströme Kopf an Fuß
  const p = diagrammObjekte(rechne(def('R1 || L1 || C1', bt(100, 150, 50))));
  const zp = p.objekte.filter((o) => o.typ === 'zeiger');
  const sp2 = (o) => spitzeVon(o, p.massstaebe);
  const c = sp2(zp.find((o) => o.name === 'I_C1')), d = sp2(zp.find((o) => o.name === 'I'));
  near(Math.hypot(c[0] - d[0], c[1] - d[1]), 0, 1e-9, 'Spitze I_C1 = Spitze I (Knotenregel)');
  // gemischt: R + (L || C) → zwei Diagramme; das zweite zeigt die Ströme des Parallelzweigs
  const m = diagrammObjekte(rechne(def('R1 + (L1 || C1)', bt(100, 150, 50))));
  check(m.plan.diagramme.length === 2, 'zwei Diagramme (Gesamt, Parallelzweig)');
  const kennungen = new Set(m.objekte.filter((o) => o.typ === 'zeiger').map((o) => o.diagramm));
  check(kennungen.size === 2, 'je Diagramm eine Kennung');
  const nm2 = (n) => m.objekte.find((o) => o.typ === 'zeiger' && o.name === n);
  check(nm2('I_P1').groesse === 'strom' && nm2('U_P1').groesse === 'spannung', 'Zweig P1 mit Strom und Spannung');
  // Spannungen im Gesamtdiagramm: U = U_R1 + U_P1
  const ge = m.objekte.filter((o) => o.typ === 'zeiger' && o.diagramm === nm2('U').diagramm);
  const sm = (o) => spitzeVon(o, m.massstaebe);
  const e1 = sm(ge.find((o) => o.name === 'U_P1')), e2 = sm(ge.find((o) => o.name === 'U'));
  near(Math.hypot(e1[0] - e2[0], e1[1] - e2[1]), 0, 1e-9, 'Spitze U_P1 = Spitze U');
  // Strom waagerecht bei Reihenschaltung (Bezug auto), Spannung bei Parallelschaltung
  near(nm('I').winkel, 0, 1e-12, 'Reihe: I waagerecht');
  near(zp.find((o) => o.name === 'U').winkel, 0, 1e-12, 'parallel: U waagerecht');
});

run('Schaltung: Einheiten der Maßstäbe', () => {
  check(einheitWahl(230, 'V').e === 'V' && einheitWahl(0.02, 'A').e === 'mA' && einheitWahl(20000, 'V').e === 'kV' && einheitWahl(2e-5, 'A').e === 'µA', 'Vorsätze');
  const e = rechne(def('R1', { R1: { wert: 100, einheit: 'kΩ' } }));
  const d = diagrammObjekte(e);
  const i = d.objekte.find((o) => o.typ === 'zeiger' && o.name === 'I');
  check(i.einheit === 'mA' && d.massstaebe.I.einheit === 'mA', 'Strom in mA');
  near(i.betrag, 2.3, 1e-9, 'I = 2,3 mA');
});

// ---------- Rechenweg ----------

const katex = await ladeKatex();

run('Schaltung: Rechenweg – Inhalt', () => {
  const e = rechne(def('R1 + L1 + C1', bt(100, 150, 50)));
  const rw = rechenweg(e);
  const text = rw.flatMap((a) => a.zeilen).join('\n');
  check(rw.map((a) => a.id).join() === 'gegeben,einzel,zweige,quelle,teilges,probeges,leistung,resonanz', 'Abschnitte: ' + rw.map((a) => a.id).join());
  check(text.includes('\\underline{Z}_{\\mathrm{L1}} &= \\j\\,X_{\\mathrm{L1}}'), 'Z_L = jX_L');
  check(text.includes('-\\j\\,X_{\\mathrm{C1}}'), 'Z_C = −jX_C');
  check(text.includes('(100 + \\j\\,100)\\,\\mathrm{\\Omega }') && text.includes('141,4\\,\\mathrm{\\Omega }\\,\\angle\\,45^{\\circ}'), 'Z = (100 + j100) Ω = 141,4 Ω ∠ 45°');
  check(text.includes('\\underline{I} &= \\frac{\\underline{U}}{\\underline{Z}}'), 'I = U/Z');
  check(text.includes('1,626\\,\\mathrm{A}\\,\\angle\\,{-45}^{\\circ}'), 'I = 1,626 A ∠ −45°');
  check(text.includes('\\underline{U}_{\\mathrm{R1}} &= \\underline{Z}_{\\mathrm{R1}}\\cdot \\underline{I}'), 'U_R = Z_R · I');
  check(text.includes('\\checkmark'), 'Probe nach Kirchhoff');
  check(text.includes('\\cos\\varphi'), 'cos φ');
  // Dezimalpunkt im Englischen
  const rwP = rechenweg(e);
  check(zahlLatex(141.4214) === '141,4' && zahlLatex(0.0123456) === '0,01235' && zahlLatex(-3.5) === '−3,5', 'vier gültige Ziffern, Dezimalkomma');
  check(komplexLatex(new Komplex(3, -4), 'Ω') === '(3 - \\j\\,4)\\,\\mathrm{\\Omega }', 'Komplexe Zahl a − jb');
  check(polarLatex(Komplex.polarGrad(5, -30), 'V') === '5\\,\\mathrm{V}\\,\\angle\\,{-30}^{\\circ}', 'Polarform');
  void rwP;
  // Parallelschaltung: Zähler/Nenner, Leitwerte ab drei Zweigen
  const e2 = rechne(def('R1 || L1', bt(100, 150)));
  check(rechenweg(e2).flatMap((a) => a.zeilen).join('').includes('\\frac{\\underline{Z}_{\\mathrm{R1}}\\cdot \\underline{Z}_{\\mathrm{L1}}}'), 'zwei Zweige: Z₁Z₂/(Z₁ + Z₂)');
  const e3 = rechne(def('R1 || L1 || C1', bt(100, 150, 50)));
  check(rechenweg(e3).flatMap((a) => a.zeilen).join('').includes('\\underline{Y}_{\\mathrm{R1}} &= \\frac{1}{\\underline{Z}_{\\mathrm{R1}}}'), 'drei Zweige: über Leitwerte');
  const e4 = rechne(def('R1 + L1', { R1: { wert: 100, einheit: 'Ω' }, L1: { wert: 0.5, einheit: 'H' } }));
  const t4 = rechenweg(e4).flatMap((a) => a.zeilen).join('\n');
  check(t4.includes('X_{\\mathrm{L1}} &= \\omega L_{1}') && t4.includes('157,1\\,\\mathrm{\\Omega }'), 'X_L = 2πfL = 157,1 Ω');
  check(t4.includes('\\omega &= 2\\pi f'), 'ω = 2πf');
  // Quellstrom: U = I · Z
  const e5 = rechne({ ausdruck: 'R1 || L1', bauteile: bt(100, 150), f: 50, quelle: { art: 'strom', betrag: 2, winkel: 30 } });
  check(rechenweg(e5).flatMap((a) => a.zeilen).join('\n').includes('\\underline{U} &= \\underline{I}\\cdot \\underline{Z}'), 'Quellstrom: U = I · Z');
  // Resonanz
  const f0 = 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-6));
  const e6 = rechne(def('R1 + L1 + C1', { R1: { wert: 20, einheit: 'Ω' }, L1: { wert: 0.1, einheit: 'H' }, C1: { wert: 100, einheit: 'µF' } }, { f: f0 }));
  const r6 = rechenweg(e6).find((a) => a.id === 'resonanz');
  check(r6 && r6.hinweis === 'schaltung.hinweis.resonanzReihe' && r6.zeilen[0].includes('50,33'), 'Resonanz: f₀ = 50,33 Hz und Hinweis');
});

const faelle = [
  ['R1', bt(100)], ['L1', { L1: { wert: 0.1, einheit: 'H' } }], ['C1', { C1: { wert: 100, einheit: 'µF' } }],
  ['R1 + L1', bt(100, 150)], ['R1 + C1', { R1: { wert: 100, einheit: 'Ω' }, C1: { wert: 20, einheit: 'µF' } }], ['R1 + L1 + C1', bt(100, 150, 50)],
  ['R1 || L1', bt(100, 150)], ['R1 || C1', bt(100, undefined, 50)], ['R1 || L1 || C1', bt(100, 150, 50)],
  ['R1 + (L1 || C1)', bt(100, 150, 50)], ['(R1 + L1) || C1', bt(100, 150, 50)],
  ['(R1 + L1) || (R2 + C1)', { R1: { wert: 100, einheit: 'Ω' }, L1: { wert: 150, einheit: 'Ω' }, R2: { wert: 47, einheit: 'Ω' }, C1: { wert: 50, einheit: 'Ω' } }],
  ['R1 || L1 || C1 || R2', { ...bt(100, 150, 50), R2: { wert: 100, einheit: 'Ω' } }],
  ['R1 + (L1 || C1) + (R2 || R3)', { ...bt(100, 150, 50), R2: { wert: 47, einheit: 'Ω' }, R3: { wert: 220, einheit: 'Ω' } }],
];

run('Schaltung: Rechenweg – alle Zeilen sind gültiges KaTeX', () => {
  let n = 0;
  for (const [ausdruck, b] of faelle) {
    for (const q of [U230, { art: 'strom', betrag: 2, winkel: -20 }]) {
      const e = rechne({ ausdruck, bauteile: b, f: 50, quelle: q });
      if (e.fehler) { check(false, `${ausdruck}: ${e.fehler}`); continue; }
      for (const a of rechenweg(e)) {
        const latex = blockLatex(a);
        let ok = true, msg = '';
        try { katex.renderToString(vorbereiteLatex(latex), katexOptionen({ throwOnError: true })); } catch (err) { ok = false; msg = err.message; }
        check(ok, `${ausdruck} / ${a.id}: ${msg}`);
        check(a.zeilen.length > 0 && a.titel.startsWith('schaltung.rw.'), `${ausdruck} / ${a.id}: Titel und Zeilen`);
        n++;
      }
    }
  }
  check(n > 100, 'viele Abschnitte geprüft: ' + n);
});

run('Schaltung: Texte der Abschnitte und Fehler in allen Sprachen', () => {
  const alle = {};
  for (const b of BEREICHE) for (const s of ['de', 'fr', 'en']) alle[s] = { ...(alle[s] || {}), ...(b[s] || {}) };
  const schluessel = new Set();
  for (const [ausdruck, b] of faelle) {
    const e = rechne(def(ausdruck, b, ausdruck.includes('+ L1 +') ? { f: 50.3292 } : {}));
    for (const a of rechenweg(e)) { schluessel.add(a.titel); if (a.hinweis) schluessel.add(a.hinweis); }
    for (const d of diagrammPlan(e).diagramme) schluessel.add(d.titel);
  }
  for (const k of ['schaltung.rw.resonanz', 'schaltung.hinweis.resonanzReihe', 'schaltung.hinweis.resonanzParallel', 'schaltung.hinweis.resonanz', 'schaltung.diagramm.gesamt',
    'schaltung.fehler.leer', 'schaltung.fehler.zeichen', 'schaltung.fehler.operand', 'schaltung.fehler.klammerZu', 'schaltung.fehler.klammerAuf', 'schaltung.fehler.operator',
    'schaltung.fehler.bauteil', 'schaltung.fehler.doppelt', 'schaltung.fehler.wert', 'schaltung.fehler.zahl', 'schaltung.fehler.positiv', 'schaltung.fehler.einheit',
    'schaltung.fehler.frequenz', 'schaltung.fehler.frequenzFehlt', 'schaltung.fehler.quelle', 'schaltung.fehler.quellePositiv', 'schaltung.fehler.kurzschluss', 'schaltung.fehler.parallelResonanz']) schluessel.add(k);
  for (const k of schluessel) for (const s of ['de', 'fr', 'en']) check(typeof alle[s][k] === 'string' && alle[s][k] !== '', `${s}: ${k} fehlt`);
});

await runA('Schaltung: Rechenweg-Objekte in Spalten ohne Überlappung', async () => {
  const e = rechne(def('R1 + (L1 || C1) + (R2 || R3)', { ...bt(100, 150, 50), R2: { wert: 47, einheit: 'Ω' }, R3: { wert: 220, einheit: 'Ω' } }));
  const aus = [];
  const r = await rechenwegObjekte(rechenweg(e), { t: (s) => s, maxHoehe: 150 });
  aus.push(r);
  const formeln = r.objekte.filter((o) => o.typ === 'formel');
  check(formeln.length === rechenweg(e).length, 'ein Block je Abschnitt');
  check(formeln.every((o) => o.masse[0] > 0 && o.masse[1] > 0 && o.groesse > 0 && o.stil.farbe === 'tinte'), 'Blöcke mit Maßen');
  // je Spalte (gleiches x) steigen die y-Werte ohne Überlappung
  const spalten = new Map();
  for (const o of r.objekte) { const k = Math.round(o.x); if (!spalten.has(k)) spalten.set(k, []); spalten.get(k).push(o); }
  check(spalten.size >= 2, 'mehr als eine Spalte bei niedriger Höhengrenze: ' + spalten.size);
  for (const liste of spalten.values()) {
    liste.sort((a, b) => a.y - b.y);
    for (let i = 1; i < liste.length; i++) {
      const v = liste[i - 1];
      const hv = v.typ === 'formel' ? v.masse[1] * v.groesse : 4;
      check(liste[i].y >= v.y + hv - 1e-9, 'keine Überlappung in der Spalte');
    }
  }
  void aus;
});

// ---------- Satz: Einfügen, Merken, Ersetzen ----------

await runA('Schaltung: Satz mit Beschreibung, Ersetzen in einer Operation', async () => {
  const e = rechne(def('R1 + L1 + C1', bt(100, 150, 50)));
  const s = await schaltungSatz(e, { t: (k) => k });
  check(s.objekte.every((o) => o.satz && o.satz === s.objekte[0].satz), 'alle Objekte tragen dieselbe Kennung');
  const kopf = s.objekte.filter((o) => o.satzDef);
  check(kopf.length === 2 && kopf.some((o) => o.typ === 'zeigerlegende') && kopf.some((o) => o.typ === 'formel'), 'Beschreibung an Legende und erstem Block');
  check(s.def.art === 'schaltung' && s.def.ausdruck === 'R1 + L1 + C1' && s.def.bauteile.L1.wert === 150 && s.def.f === 50, 'Beschreibung enthält Ausdruck, Werte, f');
  check(s.objekte.filter((o) => o.typ === 'formel').length >= 5, 'Rechenweg-Blöcke');
  check(s.objekte.filter((o) => o.typ === 'zeiger').length === 5, 'fünf Zeiger');
  check(s.objekte.every((o) => o.typ !== 'zeigertext'), 'kein Ergebnisblock des Zuweisers nötig');
  // Seite mit dem Satz und einem fremden Objekt
  const fremd = { id: 'fremd', typ: 'strecke', von: [0, 0], bis: [5, 5], stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } };
  const dok = { seiten: [{ id: 's1', objekte: [fremd, ...s.objekte], massstaebe: { ...s.massstaebe, X: { mm: 10, wert: 1, einheit: '', groesse: 'sonst' } } }] };
  const kennung = s.objekte[0].satz;
  check(satzObjekte(dok.seiten[0], kennung).length === s.objekte.length, 'Satz wird gefunden');
  check(satzDefVon(dok.seiten[0], kennung).ausdruck === 'R1 + L1 + C1', 'Beschreibung wird gefunden');
  // Ersetzen: andere Schaltung, linke obere Ecke bleibt
  const mitM = (fn) => mitMassstaeben(dok.seiten[0].massstaebe, fn);
  const { gesamtGrenzen } = await import('../js/modell/objekte.js');
  const vor = mitM(() => gesamtGrenzen(satzObjekte(dok.seiten[0], kennung)));
  const e2 = rechne(def('R1 || L1', bt(100, 150)));
  const s2 = await schaltungSatz(e2, { t: (k) => k });
  const op = ersetzeOps(dok.seiten[0], kennung, s2.objekte, s2.massstaebe);
  check(op && op.art === 'gruppe', 'eine Gruppe von Operationen');
  const umkehr = anwenden(dok, op);
  const neu = satzObjekte(dok.seiten[0], kennung);
  check(neu.length === s2.objekte.length && dok.seiten[0].objekte.some((o) => o.id === 'fremd'), 'Satz ersetzt, fremdes Objekt bleibt');
  check(satzDefVon(dok.seiten[0], kennung).ausdruck === 'R1 || L1', 'neue Beschreibung');
  const nach = mitMassstaeben(dok.seiten[0].massstaebe, () => gesamtGrenzen(neu));
  near(nach[0], vor[0], 1e-6, 'linke Kante bleibt');
  near(nach[1], vor[1], 1e-6, 'obere Kante bleibt');
  check(dok.seiten[0].massstaebe.X && dok.seiten[0].massstaebe.U, 'Maßstäbe der Seite bleiben erhalten und werden ergänzt');
  anwenden(dok, umkehr);
  check(satzDefVon(dok.seiten[0], kennung).ausdruck === 'R1 + L1 + C1' && dok.seiten[0].objekte.length === s.objekte.length + 1, 'Rückgängig stellt den alten Satz her');
  check(ersetzeOps({ id: 's1', objekte: [] }, 'x', [], {}) === null, 'ohne Satz kein Ersetzen');
  // markiereSatz auch für Vorlagen
  const v = vorlageObjekte(berechne('rlc_reihe', { U: 230 }), { mitte: [0, 0] });
  const k2 = markiereSatz(v.objekte, { art: 'vorlage', vorlage: 'rlc_reihe', werte: standardWerte('rlc_reihe') });
  check(v.objekte.every((o) => o.satz === k2) && v.objekte.some((o) => o.typ === 'zeigertext' && o.satzDef && o.satzDef.art === 'vorlage'), 'Vorlage markiert');
});

// ---------- Kacheln der Übersicht ----------

run('Vorlagen-Übersicht: Kacheln', () => {
  const k = alleKacheln();
  const ids = k.map((x) => x.id);
  for (const soll of ['sternU', 'sternUI', 'dreieckUI', 'sternUnsym', 'r', 'l', 'c', 'rl_reihe', 'rc_reihe', 'rlc_reihe', 'rl_parallel', 'rc_parallel', 'rlc_parallel',
    'widerstand', 'leitwert', 'leistung', 'kompensation', 'schaltung']) check(ids.includes(soll), 'Kachel ' + soll);
  check(new Set(ids).size === ids.length, 'Kennungen eindeutig');
  check(GRUPPEN.length === 6, 'sechs Gruppen');
  const alle = {};
  for (const b of BEREICHE) for (const s of ['de', 'fr', 'en']) alle[s] = { ...(alle[s] || {}), ...(b[s] || {}) };
  for (const x of k) {
    for (const s of ['de', 'fr', 'en']) check(typeof alle[s][x.name] === 'string' && alle[s][x.name], `${s}: Name der Kachel ${x.id}`);
    if (!x.schaltung) {
      check(!!vorlage(x.vorlage), 'Vorlage ' + x.vorlage);
      const erg = berechne(x.vorlage, x.werte || {});
      check(!erg.fehler, `Kachel ${x.id}: Vorlage rechnet`);
    }
    const z = kachelZeiger(x);
    check(z.length >= 2, `Kachel ${x.id}: Zeiger`);
    const svg = vorschauSvg(z);
    check(svg.startsWith('<svg') && svg.endsWith('</svg>') && svg.includes('<line'), `Kachel ${x.id}: Vorschau`);
  }
  for (const g of GRUPPEN) check(alle.de['schaltung.gruppe.' + g.id] && alle.fr['schaltung.gruppe.' + g.id] && alle.en['schaltung.gruppe.' + g.id], 'Gruppenname ' + g.id);
  // Drehstrom: Spannungen und Ströme
  const stern = kachelZeiger(k.find((x) => x.id === 'sternUI'));
  check(stern.some((z) => z.groesse === 'strom') && stern.some((z) => z.groesse === 'spannung'), 'Stern: Strom und Spannung');
  const nurU = kachelZeiger(k.find((x) => x.id === 'sternU'));
  check(nurU.every((z) => z.groesse === 'spannung'), 'Stern – Spannungen: keine Ströme');
  const dreieck = kachelZeiger(k.find((x) => x.id === 'dreieckUI'));
  check(dreieck.some((z) => z.name === 'I_12') && dreieck.some((z) => z.name === 'I_1'), 'Dreieck: Strang- und Leiterströme');
  const sv = vorschauSvg(stern);
  check(sv.includes('sch-u') && sv.includes('sch-i'), 'Vorschau: Klassen für Spannung (blau) und Strom (rot)');
  const unsym = kachelZeiger(k.find((x) => x.id === 'sternUnsym'));
  check(unsym.some((z) => z.name === 'I_N'), 'unsymmetrisch: Neutralleiterstrom');
  // Drehstrom 230 V: Außenleiterspannung 398,4 V mit 30° Versatz (Abnahme F8)
  near(stern.find((z) => z.name === 'U_12').betrag, 398.3717, 1e-6, 'U_12 = 398,4 V');
});

// ---------- keine Kollision von Text mit Text, Zeigerschäften oder Pfeilspitzen ----------

/// schneidet die Strecke a–b das Rechteck k? (einfaches Abtasten genügt für den Test)
function streckeTrifft(a, b, k) {
  for (let i = 0; i <= 40; i++) {
    const x = a[0] + (b[0] - a[0]) * i / 40, y = a[1] + (b[1] - a[1]) * i / 40;
    if (x > k[0] && x < k[2] && y > k[1] && y < k[3]) return true;
  }
  return false;
}

function kollisionen(objekte, ms) {
  const kaesten = textKaesten(objekte, ms).filter((t) => t.art !== 'legende');
  const linien = linienVon(objekte, ms);
  const spitzen = objekte.filter((o) => o.typ === 'zeiger').map((o) => { const s = spitzeVon(o, ms); return { id: o.id, k: [s[0] - 1.2, s[1] - 1.2, s[0] + 1.2, s[1] + 1.2] }; });
  const fehler = [];
  for (let i = 0; i < kaesten.length; i++) {
    for (let j = i + 1; j < kaesten.length; j++) if (kaestenUeberlappen(kaesten[i].k, kaesten[j].k)) fehler.push(`Text ${kaesten[i].id}/${kaesten[j].id}`);
    for (const [a, b, id] of linien) if (id !== kaesten[i].id && streckeTrifft(a, b, kaesten[i].k)) fehler.push(`Text ${kaesten[i].id} auf Linie ${id}`);
    for (const s of spitzen) if (s.id !== kaesten[i].id && kaestenUeberlappen(s.k, kaesten[i].k)) fehler.push(`Text ${kaesten[i].id} auf Spitze ${s.id}`);
    // ganzer Pfeilkopf (auch der eigene)
    for (const o of objekte) {
      if (o.typ !== 'zeiger') continue;
      const s = spitzeVon(o, ms), l = Math.hypot(s[0] - o.ursprung[0], s[1] - o.ursprung[1]), L = spitzenLaenge(o);
      if (l < 1e-6) continue;
      const hx = s[0] - (s[0] - o.ursprung[0]) / l * L * 0.6, hy = s[1] - (s[1] - o.ursprung[1]) / l * L * 0.6, r = L * 0.45;
      if (kaestenUeberlappen([hx - r, hy - r, hx + r, hy + r], kaesten[i].k)) fehler.push(`Text ${kaesten[i].id} auf Pfeilkopf ${o.id}`);
    }
  }
  return fehler;
}

run('Zeiger-Vorlagen und Standbild: kein Text auf einem Zeiger (auch bei sehr kurzen Zeigern)', () => {
  const varianten = { '': {}, res: { XL: 100, XC: 100 }, kap: { XL: 40, XC: 160 }, klein: { R: 300, XL: 20, XC: 10 }, dreieck: { schaltung: 'dreieck' }, phi0: { phi: 0 }, phiNeg: { phi: -60 }, phi90: { phi: 90 }, unsym: { unsym: true }, ohneAussen: { aussen: false }, w0: { w0: 0 }, dreieckUnsym: { schaltung: 'dreieck', unsym: true }, kapLeist: { kapazitiv: true }, cos: { cos1: 0.5, cos2: 1 } };
  for (const v of VORLAGEN) for (const [name, aend] of Object.entries(varianten)) {
    if (name && !Object.keys(aend).some((k) => v.felder.includes(k))) continue;
    let erg; erg = berechne(v.id, { ...standardWerte(v.id), ...aend });
    if (!erg || erg.fehler) continue;
    const { objekte, massstaebe } = vorlageObjekte(erg, { mitte: [100, 80], massstaebe: {} });
    const f = kollisionen(objekte, massstaebe);
    check(f.length === 0, `Vorlage ${v.id} (${name || 'Standard'}): ${f.length ? [...new Set(f)].slice(0, 3).join('; ') : 'frei'}`);
  }
  let nr = 0; const neueId = () => 's' + (++nr);
  const paare = [[0, -30], [0, 0], [0, 90], [0, -90], [30, 30.5], [0, 180], [45, 60], [0, 12], [-20, -160]];
  for (const [p1, p2] of paare) for (const summe of [false, true]) for (const wt of [0, 50, 135, 200, 300]) {
    const liste = [{ name: 'U', scheitel: 325, phi: p1, einheit: 'V', groesse: 'spannung', farbe: 'blau' }, summe ? { name: 'U_2', scheitel: 200, phi: p2, einheit: 'V', groesse: 'spannung', farbe: 'rot' } : { name: 'I', scheitel: 10, phi: p2, einheit: 'A', groesse: 'strom', farbe: 'rot' }];
    const seite = { id: 'S', massstaebe: {}, objekte: [] };
    const r = standbild(liste, { summe, f: 50, anzeigen: {} }, { seite, wt, ort: [60, 80], neueId, namen: {} });
    const ms = r.op.ops.find((o) => o.art === 'seite_aendern').felder.massstaebe;
    const f = kollisionen(r.zeiger, ms);
    check(f.length === 0, `Standbild φ ${p1}/${p2}${summe ? ' Summe' : ''} ωt ${wt}: ${f.length ? [...new Set(f)].join('; ') : 'frei'}`);
  }
});

run('Schaltung: Beschriftungen kollidieren nicht (auch bei φ ≈ 0)', () => {
  const XL = 2 * Math.PI * 50 * 0.5, XC = 1 / (2 * Math.PI * 50 * 20e-6);
  const faelle = [
    ['R1 + L1 + C1', bt(100, XL, XC)],
    ['R1 + L1 + C1', bt(100, 150, 50)],
    ['R1 + L1 + C1', bt(100, 100, 100)],
    ['R1 + L1', bt(100, 94.25)],
    ['R1 + C1', bt(100, undefined, 60)],
    ['R1 || L1 || C1', bt(100, 150, 50)],
    ['R1 + (L1 || C1)', bt(47, 150, 170)],
    ['(R1 + L1) || C1', bt(30, 80, 120)],
  ];
  for (const [a, b] of faelle) {
    const { objekte, massstaebe } = diagrammObjekte(rechne(def(a, b)));
    const f = kollisionen(objekte, massstaebe);
    check(f.length === 0, `${a} (${Object.values(b).map((x) => Math.round(x.wert)).join('/')}): ${f.length ? f.slice(0, 3).join('; ') : 'frei'}`);
  }
});
