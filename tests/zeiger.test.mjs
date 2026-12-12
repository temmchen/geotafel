// zeiger.test.mjs – Zeiger und Zeigerdiagramme: Vorlagen (Zahlen aus F8), Maßstab, Anzeigeformen, Phasenwinkel,
// Addition, Bezugszeiger, Parallelverschiebung (exakt) und verknüpfte Änderung als EINE Operation.
import { run, check, near } from './harness.mjs';
import { Komplex, GRAD } from '../js/kern/komplex.js';
import {
  neuerZeiger, laengeMm, spitzeVon, ausSpitze, massstabVon, komplexVon, momentanwert, scheitelwert, phasenwinkel,
  formatText, aendereZeigerOps, parallelVerschiebenOps, kopfAnFuss, additionObjekte, phasenObjekte,
  bezugOps, massstabVorschlag, legendenZeilen, liesName, wertUmschalten, ebeneObjekte, freierName, gedreht,
} from '../js/kern/zeiger.js';
import { berechne, vorlageObjekte, drehstromWerte, kompensationWerte, leistungsDreieck, VORLAGEN, standardWerte } from '../js/kern/zeiger-vorlagen.js';
import { anwenden } from '../js/modell/operationen.js';
import { ergaenzeVerknuepfung } from '../js/kern/verknuepfung.js';
import { grenzen, treffer, transformiert, fangPunkte } from '../js/modell/objekte.js';
import { mitMassstaeben, anzeigeName, textKaesten, linienVon, kaestenUeberlappen } from '../js/modell/typen-zeiger.js';
import '../js/modell/typen-geo.js';
import { drehung } from '../js/kern/transformation.js';

const DE = { sprache: 'de' };
/// Anzeige mit normalen Leerzeichen (statt des schmalen vor der Einheit)
const ft = (...a) => formatText(...a).replace(/[\u202F\u00A0]/g, ' ');
const dok = (objekte, massstaebe = {}) => ({ seiten: [{ id: 's1', objekte, massstaebe }] });

run('Zeiger: Drehstrom 230 V (Abnahme F8)', () => {
  const r = drehstromWerte({ U: 230, w0: 90 });
  near(r.aussen[0].betrag, 398.3717, 1e-6, 'U_12 = √3 · 230 V');
  check(Math.round(r.aussen[0].betrag * 10) / 10 === 398.4, 'U_12 gerundet 398,4 V');
  near(r.aussen[0].winkelGrad - r.stern[0].winkelGrad, 30, 1e-9, 'U_12 eilt U_1N um 30° vor');
  near(r.stern[1].winkelGrad, -30, 1e-9, 'U_2N 120° nach U_1N');
  near(r.aussen[1].betrag, r.aussen[2].betrag, 1e-9, 'alle Außenleiterspannungen gleich');
  const e = berechne('drehstrom', { U: 230, I: 10, phi: 30 });
  check(e.zeiger.filter((z) => z.groesse === 'spannung').length === 6, '3 Stern- und 3 Außenleiterspannungen');
  check(!e.zeiger.some((z) => z.name === 'I_N'), 'symmetrische Last: kein Neutralleiterstrom');
  near(e.ergebnisse.find((x) => x.name === 'P').wert, 3 * 230 * 10 * Math.cos(30 * GRAD), 1e-9, 'P = 3·U·I·cos φ');
  const u = berechne('drehstrom', { U: 230, unsym: true, I1: 10, I2: 6, I3: 4, phi1: 0, phi2: 0, phi3: 0 });
  const iN = u.zeiger.find((z) => z.name === 'I_N');
  check(!!iN, 'unsymmetrisch: I_N gezeichnet');
  // ohmsche Last: I_N = 10∠90° + 6∠−30° + 4∠−150°
  const soll = Komplex.polarGrad(10, 90).plus(Komplex.polarGrad(6, -30)).plus(Komplex.polarGrad(4, -150));
  near(iN.betrag, soll.betrag, 1e-9, 'I_N als Summe der Leiterströme');
  near(iN.betrag, Math.sqrt(28), 1e-9, 'I_N = √28 A ≈ 5,29 A');
  const d = berechne('drehstrom', { U: 230, schaltung: 'dreieck', I: 10, phi: 0 });
  near(d.zeiger.find((z) => z.name === 'I_1').betrag, 10 * Math.sqrt(3), 1e-9, 'Dreieck: Leiterstrom = √3 · Strangstrom');
});

run('Zeiger: RLC-Reihe (Abnahme F8)', () => {
  const e = berechne('rlc_reihe', { U: 230, R: 100, XL: 150, XC: 50 });
  const Z = e.ergebnisse.find((x) => x.name === 'Z').wert;
  const phi = e.ergebnisse.find((x) => x.name === 'φ').wert;
  near(Z, 141.42136, 1e-6, 'Z = 141,4 Ω');
  check(Math.round(Z * 10) / 10 === 141.4, 'Z gerundet');
  near(phi, 45, 1e-9, 'φ = 45,0°');
  const U = e.zeiger.find((z) => z.name === 'U');
  near(U.grad, 45, 1e-9, 'U-Zeiger unter 45°');
  // Spannungsdreieck geschlossen: U_R + U_L + U_C = U
  const summe = Komplex.summe(e.zeiger.filter((z) => z.name.startsWith('U_')).map((z) => Komplex.polarGrad(z.betrag, z.grad)));
  check(summe.nahe(Komplex.polarGrad(U.betrag, U.grad), 1e-9), 'Kettenzeiger schließt das Dreieck');
  const { objekte, massstaebe } = vorlageObjekte(e, { mitte: [100, 80] });
  const zeiger = objekte.filter((o) => o.typ === 'zeiger');
  const UL = zeiger.find((o) => o.name === 'U_L'), UR = zeiger.find((o) => o.name === 'U_R'), UC = zeiger.find((o) => o.name === 'U_C');
  const Uz = zeiger.find((o) => o.name === 'U');
  const s = spitzeVon(UR, massstaebe);
  near(UL.ursprung[0], s[0], 1e-9, 'U_L beginnt an der Spitze von U_R (x)');
  near(UL.ursprung[1], s[1], 1e-9, 'U_L beginnt an der Spitze von U_R (y)');
  const ende = spitzeVon(UC, massstaebe), ziel = spitzeVon(Uz, massstaebe);
  near(Math.hypot(ende[0] - ziel[0], ende[1] - ziel[1]), 0, 1e-9, 'Spitze U_C = Spitze U');
  check(massstaebe.U && massstaebe.U.wert === 50 && massstaebe.I.wert > 0, 'runde Maßstäbe U und I');
  check(objekte.some((o) => o.typ === 'bogen' && o.zeigerHilfe === 'phase'), 'Phasenbogen');
  check(objekte.some((o) => o.typ === 'zeigerlegende'), 'Legende');
  const erg = objekte.find((o) => o.typ === 'zeigertext');
  check(erg && erg.zeilen.some((z) => z === 'Z = 141,4\u202FΩ') && erg.zeilen.includes('U_R = 162,6\u202FV'), 'Ergebnistext Z = 141,4 Ω, U_R mit Index, schmales Leerzeichen');
  check(erg.rahmen === true && erg.y > Math.max(...objekte.filter((o) => o.typ === 'zeiger').map((o) => Math.max(o.ursprung[1], spitzeVon(o, massstaebe)[1]))) + 10, 'Ergebnis mit Rahmen und Abstand unter dem Diagramm');
  check(new Set(objekte.map((o) => o.id)).size === objekte.length, 'Kennungen eindeutig');
});

run('Zeiger: weitere Vorlagen', () => {
  for (const v of VORLAGEN) {
    const e = berechne(v.id, standardWerte(v.id));
    check(!e.fehler && e.zeiger.length >= 2, `Vorlage ${v.id} mit Standardwerten`);
  }
  const p = berechne('rlc_parallel', { U: 230, R: 100, XL: 150, XC: 50 });
  const I = p.zeiger.find((z) => z.name === 'I');
  near(I.betrag, Math.hypot(2.3, 230 / 50 - 230 / 150), 1e-9, 'Parallel: Stromdreieck I');
  near(p.ergebnisse.find((x) => x.name === 'φ').wert, -Math.atan2(4.6 - 230 / 150, 2.3) / GRAD, 1e-9, 'Parallel: φ = φ_u − φ_i');
  const l = leistungsDreieck({ P: 1000, Q: 750 });
  near(l.S, 1250, 1e-9, 'S = √(P² + Q²)');
  near(l.cos, 0.8, 1e-12, 'cos φ = 0,8');
  const l2 = leistungsDreieck({ S: 1250, cos: 0.8 });
  near(l2.P, 1000, 1e-9, 'P aus S und cos φ');
  near(l2.Q, 750, 1e-9, 'Q aus S und cos φ');
  check(!!leistungsDreieck({ P: 1000 }).fehler, 'eine Angabe genügt nicht');
  const w = berechne('widerstand', { R: 100, XL: 150, XC: 50 });
  near(w.ergebnisse[0].wert, 141.42136, 1e-6, 'Widerstandsdreieck Z');
  check(berechne('rlc_reihe', { U: 230, R: -1, XL: 1, XC: 1 }).fehler === 'zeiger.vorlage.fehler.positiv', 'negativer Widerstand → Fehler');
});

run('Zeiger: Blindleistungskompensation', () => {
  const r = kompensationWerte({ P: 10000, cos1: 0.7, cos2: 0.95, U: 400, f: 50 });
  near(r.Q1, 10000 * Math.tan(Math.acos(0.7)), 1e-9, 'Q_1 = P · tan φ₁');
  near(r.Q1, 10202.04, 1e-5, 'Q_1 ≈ 10 202 var');
  near(r.Q2, 3286.83, 1e-5, 'Q_2 ≈ 3 287 var');
  near(r.QC, r.Q1 - r.Q2, 1e-12, 'Q_C = Q_1 − Q_2');
  near(r.C * 1e6, 137.58, 1e-4, 'C ≈ 137,6 µF');
  near(r.S2, 10000 / 0.95, 1e-9, 'S_2 = P / cos φ₂');
  const e = berechne('kompensation', { P: 10000, cos1: 0.7, cos2: 0.95, U: 400, f: 50 });
  const { objekte, massstaebe } = vorlageObjekte(e, { mitte: [0, 0] });
  const S2 = objekte.find((o) => o.name === 'S_2'), QC = objekte.find((o) => o.name === 'Q_C');
  const a = spitzeVon(S2, massstaebe), b = spitzeVon(QC, massstaebe);
  near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 1e-9, 'S_2 endet an der Spitze von Q_C');
  check(!!kompensationWerte({ P: 1, cos1: 0.9, cos2: 0.8, U: 1, f: 1 }).fehler, 'cos φ₂ < cos φ₁ → Fehler');
});

run('Zeiger: Maßstab, Länge, Spitze', () => {
  const ms = { U: { mm: 10, wert: 50, einheit: 'V', groesse: 'spannung' } };
  const o = neuerZeiger({ betrag: 230, winkel: 0, ursprung: [10, 20] });
  near(laengeMm(o, ms), 46, 1e-12, '230 V bei 1 cm ≙ 50 V → 46 mm');
  const s = spitzeVon({ ...o, winkel: Math.PI / 2 }, ms);
  near(s[0], 10, 1e-12, 'senkrecht: x bleibt');
  near(s[1], 20 - 46, 1e-12, 'senkrecht nach oben (y nach unten)');
  const i = neuerZeiger({ groesse: 'strom', betrag: 2 });
  check(i.massstab === 'I' && i.einheit === 'A' && i.spitze === 'offen' && i.stil.farbe === 'rot', 'Strom: eigener Maßstab, Pfeilform und Farbe');
  near(laengeMm(i, ms), 20, 1e-12, 'ohne Maßstab: 10 mm ≙ 1 A');
  check(massstabVon(i, ms).wert === 1, 'Rückfall-Maßstab');
  const a = ausSpitze(o, [10, 20 - 23], ms);
  near(a.betrag, 115, 1e-12, 'Betrag aus der Spitze');
  near(a.winkel, Math.PI / 2, 1e-12, 'Winkel aus der Spitze');
  check(massstabVorschlag(230).wert === 50 && massstabVorschlag(1.626).wert === 0.25 && massstabVorschlag(398.4).wert === 100, 'runde Maßstäbe 1-2-2,5-5');
  const zeilen = legendenZeilen({ U: { mm: 10, wert: 50, einheit: 'V', groesse: 'spannung' }, I: { mm: 10, wert: 0.5, einheit: 'A', groesse: 'strom' } });
  check(zeilen.length === 2 && zeilen[0].startsWith('U: 1') && zeilen[0].includes('≙') && zeilen[1].includes('0,5'), 'Legende: U vor I, Dezimalkomma');
  // Typ: Grenzen und Treffer mit den Maßstäben der Seite
  mitMassstaeben(ms, () => {
    const g = grenzen(o);
    check(g[0] <= 10 && g[2] >= 56, 'Grenzen umfassen den Pfeil');
    check(treffer(o, 40, 20, 0.5), 'Treffer auf dem Schaft');
    check(!treffer(o, 40, 40, 0.5), 'kein Treffer daneben');
    const f = fangPunkte(o);
    check(f.length === 2 && Math.abs(f[1][0] - 56) < 1e-9, 'Fangpunkte Ursprung und Spitze');
  });
});

run('Zeiger: Anzeigeformen und Namen', () => {
  const o = neuerZeiger({ betrag: 230, winkel: 30 * GRAD, einheit: 'V' });
  check(ft(o, 'polar', DE) === '230 V ∠ 30,0°', 'Polarform: ' + ft(o, 'polar', DE));
  check(ft(o, 'komponenten', DE) === '(199,2 + j115) V', 'Komponentenform: ' + ft(o, 'komponenten', DE));
  check(ft(o, 'exponential', DE) === '230 V · e^(j30,0°)', 'Exponentialform: ' + ft(o, 'exponential', DE));
  check(ft({ ...o, winkel: -90 * GRAD }, 'komponenten', DE) === '(0 − j230) V', 'negative Imaginärteile');
  check(ft(o, 'polar', { sprache: 'en' }) === '230 V ∠ 30.0°', 'englisch mit Punkt');
  check(ft(o, 'keine', DE) === '', 'keine Anzeige');
  const n = liesName('U̲_1');
  check(n.name === 'U_1' && n.komplex, 'Unterstrich im Namen → komplex');
  check(anzeigeName({ name: 'U_R', wert: 'scheitel' }) === 'u_R' && anzeigeName({ name: 'U', wert: 'scheitel', komplex: true }) === 'U', 'Scheitelwert: û, komplex Û');
  const s = wertUmschalten(o);
  near(s.betrag, 230 * Math.SQRT2, 1e-12, 'effektiv → Scheitel × √2');
  near(scheitelwert(o), 325.269, 1e-5, 'û = 325,3 V');
  near(momentanwert(o, 60 * GRAD), 325.269 * Math.sin(90 * GRAD), 1e-5, 'Augenblickswert û · sin(ωt + φ)');
  near(gedreht(o, 10 * GRAD).winkel, 40 * GRAD, 1e-12, 'gedrehter Zeiger');
  check(freierName([o], 'U') === 'U_2' && freierName([o], 'I') === 'I', 'freier Name');
});

run('Zeiger: Phasenwinkel und Vorzeichenregel', () => {
  const u = neuerZeiger({ betrag: 230, winkel: 45 * GRAD });
  const i = neuerZeiger({ groesse: 'strom', betrag: 1.6, winkel: 0 });
  near(phasenwinkel(u, i) / GRAD, 45, 1e-9, 'φ = φ_u − φ_i = 45°');
  near(phasenwinkel(u, i, 'i-u') / GRAD, -45, 1e-9, 'umgekehrte Regel −45°');
  near(phasenwinkel({ winkel: 170 * GRAD }, { winkel: -170 * GRAD }) / GRAD, -20, 1e-9, 'über ±180° hinweg');
  const p = phasenObjekte(u, i, {});
  const b = p.objekte[0];
  near(b.ende - b.start, 45 * GRAD, 1e-12, 'Bogen über 45°');
  near(b.start, 0, 1e-12, 'Bogen beginnt beim Strom');
  check(b.pfeile.ende === 'pfeil' && b.beschriftung.text.startsWith('φ = 45'), 'Pfeil zur Spannung, Beschriftung φ');
  const q = phasenObjekte({ ...u, winkel: -30 * GRAD }, i, {});
  check(q.objekte[0].pfeile.anfang === 'pfeil' && Math.abs(q.phi / GRAD + 30) < 1e-9, 'nacheilend: Pfeil am Anfang, φ = −30°');
});

run('Zeiger: Addition (Kette, Parallelogramm) und Subtraktion', () => {
  const ms = { U: { mm: 10, wert: 10, einheit: 'V', groesse: 'spannung' } };
  const a = neuerZeiger({ name: 'U_R', betrag: 30, winkel: 0, ursprung: [0, 0] });
  const b = neuerZeiger({ name: 'U_L', betrag: 40, winkel: 90 * GRAD, ursprung: [0, 0] });
  const k = additionObjekte([{ o: a, faktor: 1 }, { o: b, faktor: 1 }], { massstaebe: ms, name: 'U' });
  near(k.ergebnis.betrag, 50, 1e-12, '|30 V + j40 V| = 50 V');
  const e = k.objekte[k.objekte.length - 1];
  check(e.name === 'U' && e.anzeige === 'polar', 'Ergebniszeiger mit Polarform');
  const rep = k.objekte[0];
  check(rep.betrag === b.betrag && rep.winkel === b.winkel && rep.stil.art === 'strich', 'Repräsentant exakt gleich, gestrichelt');
  near(rep.ursprung[0], 30, 1e-12, 'Repräsentant an der Spitze des ersten Zeigers');
  check(rep.verknuepft && k.aendern.length === 1 && k.aendern[0].verknuepft === rep.verknuepft, 'Repräsentant verknüpft');
  const p = additionObjekte([{ o: a, faktor: 1 }, { o: b, faktor: 1 }], { massstaebe: ms, art: 'parallelogramm' });
  check(p.objekte.length === 3, 'Parallelogramm: zwei Gegenseiten und Ergebnis');
  const d = additionObjekte([{ o: a, faktor: 1 }, { o: b, faktor: -1 }], { massstaebe: ms });
  check(d.ergebnis.nahe(new Komplex(30, -40), 1e-12), 'Differenz 30 − j40');
  check(d.objekte[0].name === '−U_L' && Math.abs(d.objekte[0].winkel + 90 * GRAD) < 1e-12, 'Gegenzeiger −U_L');
  check(additionObjekte([{ o: a, faktor: 1 }, { o: neuerZeiger({ groesse: 'strom' }), faktor: 1 }], {}) === null, 'ungleiche Einheiten → null');
});

run('Zeiger: Parallelverschiebung exakt', () => {
  const o = neuerZeiger({ betrag: 230.123456789, winkel: 0.7123456789, ursprung: [3.3, 4.4] });
  const d = dok([o]);
  const r = parallelVerschiebenOps(d.seiten[0], o.id, [12.5, -7.25], true);
  anwenden(d, r.op);
  const liste = d.seiten[0].objekte;
  check(liste.length === 2, 'Repräsentant hinzugefügt');
  const k = liste[1];
  check(k.betrag === o.betrag && k.winkel === o.winkel, 'Betrag und Winkel bit-gleich');
  check(k.ursprung[0] === 3.3 + 12.5 && k.ursprung[1] === 4.4 - 7.25, 'Ursprung verschoben');
  check(k.id !== o.id && k.verknuepft && liste[0].verknuepft === k.verknuepft, 'neue Kennung, gemeinsame Gruppe');
  check(r.op.art === 'gruppe' && r.op.ops.length === 2, 'EINE Operation (Gruppe)');
  const r2 = parallelVerschiebenOps(d.seiten[0], o.id, [1, 1], false);
  check(r2.op.art === 'hinzufuegen' && !r2.kopie.verknuepft, 'unverknüpfter Repräsentant');
  // Verschieben (auch mit dem Auswahlwerkzeug) ändert Betrag und Winkel nicht
  const t = transformiert(k, [1, 0, 0, 1, 5, 5]);
  check(Object.keys(t).length === 1 && t.ursprung[0] === k.ursprung[0] + 5, 'Verschieben ändert nur den Ursprung');
  mitMassstaeben({}, () => {
    const dreh = transformiert(k, drehung(90 * GRAD, 0, 0));
    near(dreh.winkel, k.winkel + 90 * GRAD, 1e-12, 'Drehen ändert den Winkel');
    check(transformiert(k, [2, 0, 0, 2, 0, 0]) === null, 'Strecken ist nicht erlaubt');
  });
  // Kopf-an-Fuß-Fang an der Spitze eines anderen Zeigers
  const ms = {};
  const s = spitzeVon(o, ms);
  const f = kopfAnFuss(liste, ms, [s[0] + 0.4, s[1] - 0.3], 1, k.id);
  check(f && f.art === 'spitze' && f.id === o.id && f.p[0] === s[0], 'Fang an der Spitze');
  check(kopfAnFuss(liste, ms, [500, 500], 1) === null, 'kein Fang weit weg');
});

run('Zeiger: verknüpfte Änderung in EINER Operation', () => {
  const o = neuerZeiger({ betrag: 100, winkel: 0, verknuepft: 'g1' });
  const a = neuerZeiger({ betrag: 100, winkel: 0, verknuepft: 'g1', ursprung: [20, 0] });
  const b = neuerZeiger({ betrag: 100, winkel: 0, verknuepft: 'g1', ursprung: [40, 0] });
  const frei = neuerZeiger({ betrag: 100, winkel: 0 });
  const d = dok([o, a, b, frei]);
  const op = aendereZeigerOps(d.seiten[0], o.id, { betrag: 150, winkel: 0.5, ursprung: [1, 1], name: 'U_2' });
  check(op.art === 'gruppe' && op.ops.length === 3, 'eine Gruppe mit drei Änderungen');
  const umkehr = anwenden(d, op);
  const [o2, a2, b2, f2] = d.seiten[0].objekte;
  check(o2.betrag === 150 && a2.betrag === 150 && b2.betrag === 150 && a2.winkel === 0.5, 'alle Repräsentanten geändert');
  check(a2.name === 'U_2' && b2.name === 'U_2' && f2.name !== 'U_2', 'Name gilt für die Gruppe');
  check(a2.ursprung[0] === 20 && o2.ursprung[0] === 1, 'Ursprung bleibt je Repräsentant');
  check(f2.betrag === 100, 'unverknüpfter Zeiger unverändert');
  anwenden(d, umkehr);
  check(d.seiten[0].objekte.every((x) => x.betrag === 100), 'ein Rückgängig stellt alle wieder her');
  // Vorstufe für fremde Änderungen (Eigenschaften, Drehen mit der Auswahl)
  const roh = { art: 'aendern', seite: 's1', id: a.id, felder: { winkel: 1 } };
  const v = ergaenzeVerknuepfung(d.seiten[0], roh);
  check(v.art === 'gruppe' && v.ops.length === 3, 'Vorstufe (kern/verknuepfung.js) ergänzt die übrigen Repräsentanten');
  check(ergaenzeVerknuepfung(d.seiten[0], { art: 'aendern', seite: 's1', id: a.id, felder: { ursprung: [0, 0] } }).art === 'aendern', 'reines Verschieben bleibt allein');
  check(ergaenzeVerknuepfung(d.seiten[0], op) === op, 'eigene Gruppe wird nicht doppelt ergänzt');
  // gesperrter Partner: Komponenten folgen, Ort bleibt
  const g = neuerZeiger({ betrag: 1, winkel: 0, verknuepft: 'g2', ursprung: [0, 0] });
  const h = neuerZeiger({ betrag: 1, winkel: 0, verknuepft: 'g2', ursprung: [9, 9], gesperrt: true });
  const d2 = dok([g, h]);
  anwenden(d2, aendereZeigerOps(d2.seiten[0], g.id, { betrag: 2, ursprung: [5, 5] }));
  check(d2.seiten[0].objekte[1].betrag === 2 && d2.seiten[0].objekte[1].ursprung[0] === 9, 'gesperrter Partner: Betrag folgt, Ort bleibt');
});

run('Zeiger: Bezugszeiger dreht das Diagramm', () => {
  const i = neuerZeiger({ groesse: 'strom', betrag: 2, winkel: 30 * GRAD, ursprung: [10, 10] });
  const u = neuerZeiger({ betrag: 230, winkel: 75 * GRAD, ursprung: [10, 10] });
  const kette = neuerZeiger({ betrag: 50, winkel: 120 * GRAD, ursprung: spitzeVon(u, {}) });
  const ebene = ebeneObjekte([10, 10], 30);
  const d = dok([i, u, kette, ...ebene]);
  const op = bezugOps(d.seiten[0], i.id);
  anwenden(d, op);
  const [i2, u2, k2] = d.seiten[0].objekte;
  check(i2.winkel === 0, 'Bezugszeiger waagerecht');
  near(u2.winkel, 45 * GRAD, 1e-12, 'Phasenlage bleibt (45° vor I)');
  near(phasenwinkel(u2, i2) / GRAD, 45, 1e-9, 'φ unverändert');
  const s = spitzeVon(u2, {});
  near(Math.hypot(k2.ursprung[0] - s[0], k2.ursprung[1] - s[1]), 0, 1e-9, 'Kettenzeiger hängt weiter an der Spitze');
  check(d.seiten[0].objekte.slice(3).every((x, n) => JSON.stringify(x) === JSON.stringify(ebene[n])), 'Zahlenebene bleibt stehen');
  check(bezugOps(d.seiten[0], i.id) === null, 'schon waagerecht → keine Operation');
});

run('Zeiger: Beschriftungen aller Vorlagen überlappen nicht', () => {
  const faelle = VORLAGEN.map((v) => [v.id, standardWerte(v.id)]);
  faelle.push(['drehstrom', { ...standardWerte('drehstrom'), unsym: true }]);
  faelle.push(['drehstrom', { ...standardWerte('drehstrom'), schaltung: 'dreieck' }]);
  faelle.push(['drehstrom', { ...standardWerte('drehstrom'), schaltung: 'dreieck', unsym: true }]);
  faelle.push(['rlc_reihe', { ...standardWerte('rlc_reihe'), R: 100, XL: 150, XC: 50 }]);
  for (const [id, w] of faelle) {
    const e = berechne(id, w);
    if (e.fehler) { check(false, id + ': ' + e.fehler); continue; }
    const { objekte, massstaebe } = vorlageObjekte(e, { mitte: [0, 0] });
    mitMassstaeben(massstaebe, () => {
      const k = textKaesten(objekte, massstaebe);
      const paare = [];
      for (let a = 0; a < k.length; a++) for (let b = a + 1; b < k.length; b++) if (kaestenUeberlappen(k[a].k, k[b].k)) paare.push(k[a].art + '/' + k[b].art);
      check(paare.length === 0, `${id}${w.unsym ? ' unsym' : ''}${w.schaltung === 'dreieck' ? ' dreieck' : ''}: Textkästen frei (${paare.join(', ')})`);
      // Zeigernamen und Bogentexte berühren keine fremden Linien
      const linien = linienVon(objekte, massstaebe);
      const getroffen = [];
      for (const t of k) {
        if (t.art !== 'zeiger' && t.art !== 'beschriftung') continue;
        for (const [p, q, lid] of linien) {
          if (lid === t.id) continue;
          for (let i = 0; i <= 20; i++) {
            const x = p[0] + (q[0] - p[0]) * i / 20, y = p[1] + (q[1] - p[1]) * i / 20;
            if (x > t.k[0] && x < t.k[2] && y > t.k[1] && y < t.k[3]) { getroffen.push(t.id); break; }
          }
        }
      }
      check(getroffen.length === 0, `${id}${w.unsym ? ' unsym' : ''}${w.schaltung === 'dreieck' ? ' dreieck' : ''}: Texte frei von Linien (${getroffen.length})`);
    });
  }
});
