// rotation.test.mjs – rotierender Zeiger (js/kern/rotation.js): Projektion = Kurvenwert, Δt = φ/ω, Summe,
// Standbild als eine Operation mit gleichen Längen je Einheit auf der Tafel.
import { run, check, near } from './harness.mjs';
import {
  standardZustand, ausZeiger, winkelNach, projektion, spitze, zeitDifferenz, summe, nulldurchgaenge, skalen,
  zeitachse, aufZeitachse, standbild, normiere, scheitelName, augenblicksName, effektiv, GRAD,
} from '../js/kern/rotation.js';
import { abbildung, sinusWert, quellenFunktion, phasenVersatz } from '../js/kern/diagramm.js';
import { legendenZeilen } from '../js/kern/zeiger.js';

const u = { name: 'U', scheitel: 325, phi: 0, einheit: 'V', farbe: 'blau', groesse: 'spannung' };
const i = { name: 'I', scheitel: 10, phi: -30 * GRAD, einheit: 'A', farbe: 'rot', groesse: 'strom' };
const ZEITEN = [0, 37, 90, 211, 333].map((g) => g * GRAD);   // fünf Zeitpunkte ωt

run('Rotation: Projektion = Kurvenwert an 5 Zeitpunkten', () => {
  const z = { ...u, phi: 30 * GRAD };
  const st = standardZustand();
  const ax = zeitachse(st);
  const q = { art: 'sinus', scheitel: z.scheitel, f: 50, phi: z.phi, gleich: 0 };
  const s = 0.2;   // px je V
  for (const wt of ZEITEN) {
    const [, y] = spitze(z, wt, [100, 100], s);
    const kurve = sinusWert(q, aufZeitachse(wt, st), ax);
    near(100 - y, kurve * s, 1e-9, `Spitze = Kurve bei ωt = ${Math.round(wt / GRAD)}°`);
    near(projektion(z, wt), kurve, 1e-9, `Projektion = Kurvenwert bei ${Math.round(wt / GRAD)}°`);
  }
  for (const art of ['rad', 'ms']) {
    const st2 = { ...st, zeitachse: art };
    for (const wt of ZEITEN) near(sinusWert(q, aufZeitachse(wt, st2), zeitachse(st2)), projektion(z, wt), 1e-9, `${art}: Kurve = Projektion`);
  }
});

run('Rotation: Δt = φ/ω, Drehsinn, Nulldurchgänge', () => {
  near(zeitDifferenz(30 * GRAD, 50), 1 / 600, 1e-15, 'Δt = φ/ω = 1,667 ms bei 30° und 50 Hz');
  near(zeitDifferenz(Math.PI / 2, 1000), 0.00025, 1e-15, 'Δt bei 90° und 1 kHz');
  const p = phasenVersatz({ phi: 0, f: 50 }, { phi: -30 * GRAD, f: 50 }, zeitachse({ ...standardZustand(), zeitachse: 'ms' }));
  near(p.dx, 1000 / 600, 1e-9, 'Maßpfeil im Liniendiagramm: Δt in ms');
  near(p.dt, zeitDifferenz(30 * GRAD, 50), 1e-15, 'Diagramm und Zeiger rechnen dasselbe Δt');
  // mathematisch positiv: nach kurzer Zeit steht die Spitze von (1|0) aus oberhalb der Achse (Bildschirm: kleineres y)
  const st = standardZustand();
  const wt = winkelNach(st, 0.5);
  near(wt, 30 * GRAD, 1e-12, '60 °/s · 0,5 s = 30°');
  check(spitze({ scheitel: 1, phi: 0 }, wt, [0, 0], 10)[1] < 0, 'Drehung gegen den Uhrzeigersinn');
  const n = nulldurchgaenge({ phi: 30 * GRAD });
  near(n[0].wt, 150 * GRAD, 1e-12, 'fallender Nulldurchgang bei 150°');
  near(n[1].wt, 330 * GRAD, 1e-12, 'steigender Nulldurchgang bei 330°');
  check(n[1].steigend && !n[0].steigend, 'Richtung der Nulldurchgänge');
  near(effektiv({ scheitel: 325 }), 229.81, 1e-4, 'Effektivwert û/√2');
});

run('Rotation: Zeigeraddition und Skalen', () => {
  const s = summe({ scheitel: 3, phi: 0 }, { scheitel: 4, phi: Math.PI / 2 });
  near(s.scheitel, 5, 1e-12, '3 + j4 → 5');
  near(s.phi, Math.atan2(4, 3), 1e-12, 'Winkel der Summe');
  for (const wt of ZEITEN) {
    const a = { scheitel: 3, phi: 0.2 }, b = { scheitel: 4, phi: -1.1 };
    near(projektion(summe(a, b), wt), projektion(a, wt) + projektion(b, wt), 1e-12, 'Summe der Kurven = Kurve des Summenzeigers');
  }
  const k = skalen([u, i], 100);
  near(k.V * 325, 86, 1e-9, 'größte Spannung füllt 86 % des Radius');
  near(k.A * 10, 86, 1e-9, 'größter Strom ebenso (eigene Skala)');
  check(scheitelName('U') === 'û' && scheitelName('I_R') === 'î_R' && augenblicksName('U_1N') === 'u_1N', 'Namen û, î, u');
  near(normiere(370 * GRAD), 10 * GRAD, 1e-12, 'Winkel normiert');
});

run('Rotation: Zeiger von der Tafel (Vertrag)', () => {
  const z = ausZeiger({ id: 'z1', typ: 'zeiger', ursprung: [0, 0], betrag: 230, winkel: 0.5, groesse: 'spannung', name: 'U', einheit: 'V', wert: 'effektiv', massstab: 'spannung', stil: { farbe: 'rot' } });
  near(z.scheitel, 230 * Math.SQRT2, 1e-12, 'Effektivwertzeiger → Scheitelwert');
  check(z.phi === 0.5 && z.farbe === 'rot' && z.massstab === 'spannung' && z.id === 'z1', 'Felder übernommen');
  near(ausZeiger({ betrag: 10, winkel: 0, wert: 'scheitel' }).scheitel, 10, 1e-12, 'Scheitelwertzeiger bleibt');
});

run('Rotation: Standbild als eine Operation, synchron auf der Tafel', () => {
  let n = 0;
  const seite = { id: 's1', objekte: [], massstaebe: {} };
  const st = { ...standardZustand(), summe: true, anzeigen: { scheitel: true, periode: true, phase: true, effektiv: true, nulldurchgang: true } };
  for (const wt of ZEITEN) {
    const r = standbild([u, { ...u, name: 'U_2', scheitel: 200, phi: 60 * GRAD, farbe: 'gruen' }, i], st, { seite, wt, ort: [50, 80], neueId: () => 'id' + (n++) });
    check(r.op.art === 'gruppe', 'eine Gruppe = ein Rückgängig-Schritt');
    const arten = r.op.ops.map((o) => o.art + ':' + (o.objekt ? o.objekt.typ : ''));
    check(arten[0] === 'seite_aendern:' && arten.filter((a) => a === 'hinzufuegen:zeiger').length === 4 && arten[arten.length - 1] === 'hinzufuegen:diagramm', 'Maßstäbe, 3 Zeiger + Summe, Diagramm');
    const mst = r.op.ops[0].felder.massstaebe;
    check(mst.U && mst.U.einheit === 'V' && mst.I && mst.I.einheit === 'A', 'Maßstab je Größenart, benannt nach dem Formelzeichen');
    const zeilen = legendenZeilen(mst);
    check(zeilen.length === 2 && /^U: 1\scm ≙ \d/.test(zeilen[0]) && /^I: 1\scm ≙ \d/.test(zeilen[1]), 'Legende „U: 1 cm ≙ …“: ' + zeilen.join(' / '));
    const d = r.diagramm;
    const ab = abbildung(d);
    for (const z of r.zeiger.filter((o) => o.einheit !== undefined)) {
      const m = mst[z.massstab];
      const laenge = z.betrag / m.wert * m.mm;
      const spitzeY = z.ursprung[1] - laenge * Math.sin(z.winkel);
      const q = d.quellen.find((x) => x.name === augenblicksName(z.name) && x.scheitel === z.betrag);
      if (!q) continue;
      const x = aufZeitachse(wt, st);
      const y = quellenFunktion(q, d).f(x);
      const [, my] = ab.zuMm(x, y, q.achse || 'y');
      near(my, spitzeY, 1e-9, `Spitze ${z.name} und Kurvenpunkt gleich hoch bei ${Math.round(wt / GRAD)}°`);
    }
    check(d.quellen.length === 4 && d.achsen.y2 && d.achsen.y2.einheit === 'A', 'Strom an der rechten Achse, Summenkurve dabei');
    check(d.markierungen.masse.some((m) => m.art === 'T') && d.markierungen.masse.some((m) => m.art === 'phi'), 'Maßpfeile T und φ');
    check(d.markierungen.linien.length === 4 && d.markierungen.auto.null === true, 'Effektivwertlinien und Nulldurchgänge');
  }
  // vorhandener Maßstab der Seite wird benutzt, keine Änderung der Seite
  const mit = { id: 's2', objekte: [], massstaebe: { U: { mm: 10, wert: 50, einheit: 'V', groesse: 'spannung' } } };
  const r2 = standbild([{ ...u, massstab: 'U' }], standardZustand(), { seite: mit, wt: 0, ort: [0, 0], neueId: () => 'x' + (n++) });
  check(r2.op.ops.every((o) => o.art !== 'seite_aendern'), 'vorhandener Maßstab bleibt');
  check(r2.zeiger[0].massstab === 'U' && r2.zeiger[0].wert === 'scheitel', 'Zeiger mit Maßstab und Scheitelwert');
});
