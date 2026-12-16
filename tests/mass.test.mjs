// mass.test.mjs – Bemaßung: Werte und Texte, Maß wandert mit dem Bezug, Rückfall nach dem Löschen, Lage der Teile.
import { run, check, near } from './harness.mjs';
import '../js/modell/typen-basis.js';
import '../js/modell/typen-geo.js';
import { setzeNachschlag, mitNachschlag, massTextVon, massPunkte, loesenOps } from '../js/modell/typen-mass.js';
import { grenzen, treffer, verschoben } from '../js/modell/objekte.js';
import { anwenden } from '../js/modell/operationen.js';
import { massWert, massText, massTextGanz, massLage, lesbarerWinkel, lageGrenzen, naechsterMassName, massAnzeige } from '../js/kern/mass.js';
import { zerlegeFormel } from '../js/kern/beschriftung.js';
import { winkelText } from '../js/ansicht/zeichner-geo.js';
import { teileGriechisch, ersetzeLatexGriechisch, griechSchrift, LATEX_GRIECHISCH } from '../js/ansicht/griechisch.js';
import { mitEinheit, winkelGrad } from '../js/kern/zahlformat.js';

const stil = { farbe: 'tinte', staerke: 0.25, art: 'voll' };
const ganz = (t) => (t.zeichen ? `${t.zeichen} = ${t.wert}` : t.wert);

function dokMit(objekte) {
  return { format: 1, app: 'geotafel', seiten: [{ id: 's1', papier: 'leer', tafel: 'weiss', objekte }], massstaebe: {}, papierkorb: [] };
}

run('Maß: Werte und Texte', () => {
  check(massWert('laenge', [0, 0, 30, 40]) === 50, 'Länge 50 mm');
  check(massWert('radius', [0, 0, 43]) === 43 && massWert('durchmesser', [0, 0, 43]) === 86, 'Radius, Durchmesser');
  near(massWert('winkel', [0, 0, 10, 0, 0, -10]), 90, 1e-9, 'Winkel 90°');
  near(massWert('winkel', [0, 0, 0, -10, 10, 0]), 90, 1e-9, 'Winkel 90° (andere Reihenfolge, nie über 180°)');
  const o = { art: 'laenge', einheit: 'cm', stellen: 1 };
  check(massTextGanz(o, [0, 0, 50, 0], { sprache: 'de' }) === mitEinheit(5, 1, 'cm', { sprache: 'de' }), 'Länge 5,0 cm');
  check(massTextGanz({ ...o, einheit: 'mm', stellen: 0 }, [0, 0, 50, 0], { sprache: 'de' }) === mitEinheit(50, 0, 'mm', { sprache: 'de' }), 'Länge 50 mm');
  const r = massText({ art: 'radius', einheit: 'cm', stellen: 1 }, [0, 0, 43], { sprache: 'de' });
  check(r.zeichen === 'r' && r.wert === mitEinheit(4.3, 1, 'cm', { sprache: 'de' }), 'r = 4,3 cm');
  const d = massText({ art: 'durchmesser', einheit: 'cm', stellen: 1 }, [0, 0, 43], { sprache: 'de' });
  check(d.zeichen === 'd' && d.wert === mitEinheit(8.6, 1, 'cm', { sprache: 'de' }), 'd = 8,6 cm');
  check(massTextGanz({ art: 'winkel', stellen: 0 }, [0, 0, 10, 0, 0, -10]) === winkelGrad(90, 0), 'Winkel 90°');
  check(massTextGanz({ art: 'laenge', einheit: 'cm', stellen: 2 }, [0, 0, 73, 0], { sprache: 'en' }) === mitEinheit(7.3, 2, 'cm', { sprache: 'en' }), 'Stellen 2, englisch');
});

run('Maß: wandert mit (Strecke per aendern verlängert)', () => {
  const s = { id: 's', typ: 'strecke', von: [0, 0], bis: [50, 0], stil };
  const m = { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [0, 0, 50, 0], versatz: 8, einheit: 'cm', stellen: 1, stil };
  const dok = dokMit([s, m]);
  const seite = dok.seiten[0];
  setzeNachschlag((id) => seite.objekte.find((o) => o.id === id) || null);
  const vorher = ganz(massTextVon(seite.objekte[1], { sprache: 'de' }));
  check(vorher === mitEinheit(5, 1, 'cm', { sprache: 'de' }), `vorher 5,0 cm (${vorher})`);
  anwenden(dok, { art: 'aendern', seite: 's1', id: 's', felder: { bis: [73, 0] } });
  const nachher = ganz(massTextVon(seite.objekte[1], { sprache: 'de' }));
  check(nachher === mitEinheit(7.3, 1, 'cm', { sprache: 'de' }), `nachher 7,3 cm (${nachher})`);
  // Verschieben der Strecke: die Grenzen des Maßes folgen
  const g0 = grenzen(seite.objekte[1]);
  anwenden(dok, { art: 'aendern', seite: 's1', id: 's', felder: { von: [0, 100], bis: [73, 100] } });
  const g1 = grenzen(seite.objekte[1]);
  near(g1[1] - g0[1], 100, 1e-9, 'Maß wandert mit der Strecke');
  check(treffer(seite.objekte[1], 36.5, 92, 0.5), 'Treffer auf der Maßlinie (Versatz 8 mm nach oben)');
  check(Object.keys(verschoben(seite.objekte[1], 5, 5)).length === 0, 'Maß mit Bezug verschiebt sich nicht selbst');
  // Rückfall: Bezug gelöscht → letzter Stand
  anwenden(dok, { art: 'entfernen', seite: 's1', id: 's' });
  const p = massPunkte(seite.objekte[0]);
  check(p && p[1] === 100 && p[2] === 73, 'nach dem Löschen: letzter bekannter Stand');
  setzeNachschlag(null);
});

run('Maß: Polygonseite, Kreis, Winkel zwischen zwei Linien, mitNachschlag', () => {
  const poly = { id: 'p', typ: 'polygon', punkte: [0, 0, 40, 0, 40, 30], geschlossen: true, stil };
  const k = { id: 'k', typ: 'kreis', mitte: [100, 100], r: 43, stil };
  const g1 = { id: 'g1', typ: 'strecke', von: [0, 200], bis: [50, 200], stil };
  const g2 = { id: 'g2', typ: 'strecke', von: [0, 200], bis: [30, 170], stil };
  const objekte = [poly, k, g1, g2];
  mitNachschlag(objekte, () => {
    const seite2 = { typ: 'mass', art: 'laenge', an: 'p', seite: 2, punkte: [0, 0, 1, 0], versatz: 5, einheit: 'cm', stellen: 1, stil };
    check(ganz(massTextVon(seite2, { sprache: 'de' })) === mitEinheit(5, 1, 'cm', { sprache: 'de' }), 'Hypotenuse 5,0 cm');
    const r = { typ: 'mass', art: 'durchmesser', an: 'k', punkte: [0, 0, 1], winkel: 0, einheit: 'cm', stellen: 1, stil };
    check(ganz(massTextVon(r, { sprache: 'de' })) === 'd = ' + mitEinheit(8.6, 1, 'cm', { sprache: 'de' }), 'Durchmesser am Kreis');
    const w = { typ: 'mass', art: 'winkel', an: 'g1', an2: 'g2', richtung: [1, 1], punkte: [0, 0, 1, 0, 0, 1], versatz: 12, stellen: 1, stil };
    check(massTextVon(w).wert === winkelGrad(45, 1), 'Winkel 45,0° zwischen den Strecken');
  });
  const ohne = { typ: 'mass', art: 'laenge', an: 'p', seite: 2, punkte: [0, 0, 10, 0], versatz: 5, einheit: 'cm', stellen: 1, stil };
  check(ganz(massTextVon(ohne, { sprache: 'de' })) === mitEinheit(1, 1, 'cm', { sprache: 'de' }), 'ohne Quelle: eigene Punkte');
});

run('Maß: loesenOps macht abhängige Maße frei', () => {
  const s = { id: 's', typ: 'strecke', von: [0, 0], bis: [20, 0], stil };
  const m = { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [0, 0, 1, 0], versatz: 8, einheit: 'cm', stellen: 1, stil };
  const frei = { id: 'f', typ: 'mass', art: 'laenge', punkte: [0, 0, 1, 0], versatz: 8, einheit: 'cm', stellen: 1, stil };
  const seite = { id: 's1', objekte: [s, m, frei] };
  const ops = loesenOps(seite, ['s']);
  check(ops.length === 1 && ops[0].id === 'm', 'nur das abhängige Maß');
  check(ops[0].felder.an === null && ops[0].felder.punkte[2] === 20, 'frei mit aktuellem Stand');
});

run('Maß: Lage – lesbare Maßzahl, Pfeile, Grenzen', () => {
  near(lesbarerWinkel([0, 1]), -Math.PI / 2, 1e-12, 'senkrecht nach unten → von rechts lesbar');
  near(lesbarerWinkel([-1, 0]), 0, 1e-12, 'nach links → waagrecht lesbar');
  near(lesbarerWinkel([0, -1]), -Math.PI / 2, 1e-12, 'senkrecht nach oben bleibt');
  const o = { art: 'laenge', versatz: 8, einheit: 'cm', stellen: 1 };
  const l = massLage(o, [0, 0, 50, 0]);
  check(l.pfeile.length === 2 && l.linien.length === 3, 'Maßlinie, zwei Hilfslinien, zwei Pfeile');
  near(l.linien[2][1], -8, 1e-12, 'Maßlinie 8 mm über der Strecke');
  check(l.text.y < -8, 'Maßzahl über der Linie');
  const kurz = massLage(o, [0, 0, 4, 0]);
  check(kurz.pfeile[0].richtung[0] > 0, 'kurze Strecke: Pfeile außen');
  const g = lageGrenzen(massLage({ art: 'radius', winkel: 0, einheit: 'cm', stellen: 1 }, [0, 0, 20]));
  check(g[0] <= 0 && g[2] >= 20, 'Radius: Grenzen');
  const w = massLage({ art: 'winkel', versatz: 10, stellen: 1 }, [0, 0, 20, 0, 0, -20]);
  check(w.boegen.length === 1 && w.pfeile.length === 2, 'Winkel: Bogen mit zwei Pfeilen');
});

run('Maß: Name statt Wert (Variable, griechische Buchstaben)', () => {
  const o = { art: 'laenge', einheit: 'cm', stellen: 1 };
  const wert = mitEinheit(5, 1, 'cm', { sprache: 'de' });
  check(massAnzeige(o) === 'wert' && massAnzeige({ anzeige: 'name' }) === 'name' && massAnzeige({ anzeige: 'quatsch' }) === 'wert', 'Anzeige');
  check(massTextGanz({ ...o, name: 'a' }, [0, 0, 50, 0], { sprache: 'de' }) === wert, 'Name ohne Anzeige: Wert wie bisher');
  check(massTextGanz({ ...o, name: 'a', anzeige: 'name' }, [0, 0, 50, 0]) === 'a', 'nur Name');
  check(massTextGanz({ ...o, name: ' x_1 ', anzeige: 'beides' }, [0, 0, 50, 0], { sprache: 'de' }) === `x_1 = ${wert}`, 'Name = Wert');
  check(massTextGanz({ ...o, name: '', anzeige: 'name' }, [0, 0, 50, 0], { sprache: 'de' }) === wert, 'leerer Name: Wert');
  const phi = massText({ art: 'winkel', stellen: 1, name: 'φ', anzeige: 'name' }, [0, 0, 10, 0, 0, -10]);
  check(phi.zeichen === 'φ' && phi.wert === '', 'Winkelmaß nur φ');
  const r = massText({ art: 'radius', einheit: 'cm', stellen: 1, name: 'R', anzeige: 'beides' }, [0, 0, 43], { sprache: 'de' });
  check(r.zeichen === 'R' && r.wert === mitEinheit(4.3, 1, 'cm', { sprache: 'de' }), 'Radius mit eigenem Namen');
  const l = zerlegeFormel('φ', { komma: false });
  check(l.length === 1 && l[0].kursiv, 'φ kursiv gesetzt');
  const x1 = zerlegeFormel('x_1', { komma: false });
  check(x1.length === 2 && x1[0].kursiv && x1[1].lage === 'tief', 'x_1 mit tiefgestelltem Index');
});

run('Maß: Namensvorschlag', () => {
  check(naechsterMassName('laenge', []) === 'a', 'Länge: a');
  check(naechsterMassName('laenge', [{ typ: 'mass', name: 'a' }, { typ: 'mass', name: 'b' }]) === 'c', 'Länge: c');
  check(naechsterMassName('winkel', [{ typ: 'winkel', name: 'α' }]) === 'β', 'Winkel: β nach α (auch Winkelobjekte zählen)');
  check(naechsterMassName('radius', []) === 'r' && naechsterMassName('radius', [{ typ: 'mass', name: 'r' }]) === 'r_1', 'Radius r, r_1');
  check(naechsterMassName('durchmesser', []) === 'd', 'Durchmesser d');
});

run('Winkel: Anzeige nur Name', () => {
  const w = { typ: 'winkel', scheitel: [0, 0], a: [10, 0], b: [0, -10], stellen: 0 };
  const g = winkelGrad(90, 0);
  check(winkelText(w) === g, 'ohne Namen: Wert');
  check(winkelText({ ...w, name: 'α' }) === `α = ${g}`, 'Name = Wert (Standard)');
  check(winkelText({ ...w, name: 'φ', anzeige: 'name' }) === 'φ', 'nur φ');
  check(winkelText({ ...w, name: 'α', anzeige: 'wert' }) === g, 'nur Wert');
});

run('Griechisch wie in LaTeX', () => {
  check(LATEX_GRIECHISCH.phi === 'ϕ' && LATEX_GRIECHISCH.varphi === 'φ', '\\phi ϕ, \\varphi φ');
  check(ersetzeLatexGriechisch('\\varphi_1 + \\alpha') === 'φ_1 + α', 'Befehle werden Zeichen');
  check(ersetzeLatexGriechisch('\\foo') === '\\foo', 'unbekannter Befehl bleibt');
  const t = teileGriechisch('U_φ = Δϕ');
  check(t.map((x) => x.art).join(',') === 'text,klein,text,gross,klein', 'Teile: ' + t.map((x) => x.art).join(','));
  check(/italic/.test(griechSchrift('klein', 10)) && /KaTeX_Math/.test(griechSchrift('klein', 10)), 'klein: KaTeX_Math kursiv');
  check(!/italic/.test(griechSchrift('gross', 10)) && /KaTeX_Main/.test(griechSchrift('gross', 10)), 'groß: KaTeX_Main aufrecht');
  const l = zerlegeFormel('ϕ_1', { komma: false });
  check(l.length === 2 && l[0].kursiv && l[1].lage === 'tief', 'ϕ_1 als Formelzeichen mit Index');
});
