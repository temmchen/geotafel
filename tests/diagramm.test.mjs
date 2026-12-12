// diagramm.test.mjs – Rechenkern der Diagramme (js/kern/diagramm.js), Typ diagramm, Texte in de/fr/en.
// Referenzwerte der Regression vorab unabhängig in Python berechnet (Formeln der kleinsten Quadrate, double).
import { run, check, near } from './harness.mjs';
import {
  schoeneZahl, teilung, teilstriche, teilungsTexte, stellenFuer, flaeche, abbildung, achsenText, laeufeText,
  symbolLaeufe, regression, gleichungText, liesTabelle, zellenZahl, kopfZelle, sinusWert, quellenFunktion,
  automatischeMarken, phasenVersatz, periode, massPfeile, flaechenWert, ablesen, impulsSpuren, saeulen, kreisStuecke,
  neuesDiagramm, faktor, xArt, piText, schoenerBereich, bereichFuerPunkte, gueltig, rahmenFuer, achse, hilfsPunkte,
} from '../js/kern/diagramm.js';
import '../js/modell/typen-diagramm.js';
import { grenzen, treffer, verschoben, transformiert, fangPunkte } from '../js/modell/objekte.js';
import sprachen from '../js/sprachen/diagramm.js';

const MESSUNG = [];   // 200 Messwerte: y = 2,5·x + 1,2 + 0,3·sin(7i), x = 0,05·i
for (let i = 0; i < 200; i++) { const x = 0.05 * i; MESSUNG.push([x, 2.5 * x + 1.2 + 0.3 * Math.sin(7 * i)]); }

run('Diagramm: schöne Zahlen und Teilung', () => {
  check(schoeneZahl(0.37) === 0.5 && schoeneZahl(1.2) === 1 && schoeneZahl(3) === 2.5 && schoeneZahl(70) === 50, 'schöne Zahlen gerundet');
  check(schoeneZahl(1.2, false) === 2 && schoeneZahl(6, false) === 10, 'schöne Zahlen aufgerundet');
  check(teilung(0, 10) === 2 && teilung(-400, 400) === 100 && teilung(0, 360, 4) === 100, 'Teilungsschritt');
  check(teilstriche({ von: 0, bis: 1, teilung: 0.2 }).join(' ') === '0 0.2 0.4 0.6 0.8 1', 'Teilstriche ohne Rundungsfehler');
  check(teilstriche({ von: -400, bis: 400, teilung: 200 }).join(' ') === '-400 -200 0 200 400', 'vier Quadranten');
  check(teilstriche({ von: 1, bis: 1000, log: true }).join(' ') === '1 2 5 10 20 50 100 200 500 1000', 'logarithmische Teilung');
  check(stellenFuer(0.25) === 2 && stellenFuer(5) === 0 && stellenFuer(0.1) === 1, 'Stellen nach dem Komma');
  const b = schoenerBereich(0.3, 9.7);
  check(b.von === 0 && b.bis === 10 && b.teilung === 2, 'schöner Bereich');
  check(piText(Math.PI / 2) === 'π/2' && piText(3 * Math.PI / 2) === '3π/2' && piText(2 * Math.PI) === '2π' && piText(0) === '0' && piText(-Math.PI) === '−π', 'Vielfache von π');
});

run('Diagramm: Achsenbeschriftung nach DIN 461 in de, fr, en', () => {
  const a = { von: 0, bis: 1, teilung: 0.5, formel: 'u', einheit: 'V' };
  const de = achsenText(a, 'de'), fr = achsenText(a, 'fr'), en = achsenText(a, 'en');
  check(laeufeText(de.ganz) === 'u in V', 'de: „u in V“');
  check(laeufeText(fr.ganz) === 'u en V', 'fr: „u en V“');
  check(laeufeText(en.ganz) === 'u in V', 'en: „u in V“');
  check(de.ganz[0].kursiv === true && de.ganz[de.ganz.length - 1].kursiv === false, 'Formelzeichen kursiv, Einheit aufrecht');
  check(de.einheit === 'V' && laeufeText(de.symbol) === 'u', 'Einheit zwischen den Zahlen: Symbol und Einheit getrennt');
  check(teilungsTexte(a, 'de').map((x) => x.text).join(' ') === '0,0 0,5 1,0', 'de: Dezimalkomma');
  check(teilungsTexte(a, 'fr').map((x) => x.text).join(' ') === '0,0 0,5 1,0', 'fr: Dezimalkomma');
  check(teilungsTexte(a, 'en').map((x) => x.text).join(' ') === '0.0 0.5 1.0', 'en: Dezimalpunkt');
  check(teilungsTexte({ von: -2, bis: 0, teilung: 1 }, 'de')[0].text === '−2', 'echtes Minuszeichen');
  const w = achsenText({ formel: 'ωt', einheit: '°' }, 'de');
  check(laeufeText(w.ganz) === 'ωt in °' && w.ganz[0].kursiv, 'ωt kursiv');
  const r = symbolLaeufe('U_R');
  check(r.length === 2 && r[0].kursiv && r[1].lage === 'tief' && !r[1].kursiv, 'Index aufrecht und tiefgestellt');
  check(!symbolLaeufe('sin')[0].kursiv, 'Funktionsname aufrecht');
  check(laeufeText(achsenText({ formel: 'I', einheit: '' }, 'fr').ganz) === 'I', 'ohne Einheit nur das Formelzeichen');
  check(teilungsTexte({ von: 0, bis: 2 * Math.PI, teilung: Math.PI / 2, einheit: 'rad' }, 'de').map((x) => x.text).join(' ') === '0 π/2 π 3π/2 2π', 'Bogenmaß in Vielfachen von π');
});

run('Diagramm: Umrechnung Achseneinheiten ↔ mm', () => {
  const o = neuesDiagramm(10, 20, 120, 80);
  o.achsen.x = achse({ von: 0, bis: 10 });
  o.achsen.y = achse({ von: -5, bis: 5 });
  const f = flaeche(o);
  near(f.x0, 25, 1e-12, 'linker Rand der Fläche');
  near(f.y1, 90, 1e-12, 'unterer Rand der Fläche');
  const ab = abbildung(o);
  const [mx, my] = ab.zuMm(5, 0);
  near(mx, (f.x0 + f.x1) / 2, 1e-12, 'Mitte x');
  near(my, (f.y0 + f.y1) / 2, 1e-12, 'Mitte y (y nach oben)');
  const [x, y] = ab.zuWert(mx, my - (f.y1 - f.y0) / 4);
  near(x, 5, 1e-12, 'zurück x'); near(y, 2.5, 1e-12, 'zurück y');
  near(ab.xAchseY, my, 1e-12, 'x-Achse bei y = 0');
  near(ab.yAchseX, f.x0, 1e-12, 'y-Achse am linken Rand');
  o.achsen.x = achse({ von: 1, bis: 1000, log: true });
  near(abbildung(o).zuMm(Math.sqrt(1000), 0)[0], (f.x0 + f.x1) / 2, 1e-9, 'logarithmische Achse');
  const r = rahmenFuer(50, 40, 100, 60);
  const f2 = flaeche({ ...r, achsen: o.achsen });
  near(f2.x0, 50, 1e-12, 'Rahmen zur Fläche: x'); near(f2.y0, 40, 1e-12, 'Rahmen zur Fläche: y');
  near(f2.x1 - f2.x0, 100, 1e-12, 'Rahmen zur Fläche: b'); near(f2.y1 - f2.y0, 60, 1e-12, 'Rahmen zur Fläche: h');
});

run('Diagramm: Tabelle mit 200 Messwerten einlesen', () => {
  const zeilen = MESSUNG.map(([x, y]) => `${String(x).replace('.', ',')};${String(y).replace('.', ',')}`);
  const t = liesTabelle('U in V;I in mA\r\n' + zeilen.join('\r\n') + '\r\n');
  check(t.trenner === ';', 'Semikolon erkannt');
  check(t.punkte.length === 200, '200 Wertepaare gelesen (' + t.punkte.length + ')');
  check(t.ungueltig === 0, 'nichts übersprungen');
  let gleich = true;
  for (let i = 0; i < 200; i++) if (t.punkte[i][0] !== MESSUNG[i][0] || t.punkte[i][1] !== MESSUNG[i][1]) gleich = false;
  check(gleich, 'alle Werte bitgenau mit Dezimalkomma');
  check(t.kopf && t.kopf[0].formel === 'U' && t.kopf[0].einheit === 'V' && t.kopf[1].einheit === 'mA', 'Kopfzeile „U in V“');
  const excel = liesTabelle('x\ty\n' + MESSUNG.map(([x, y]) => `${x}\t${y}`).join('\n'));
  check(excel.trenner === '\t' && excel.punkte.length === 200 && excel.punkte[199][1] === MESSUNG[199][1], 'Tabulator (Excel, Numbers)');
  const csv = liesTabelle(MESSUNG.map(([x, y]) => `${x},${y}`).join('\n'));
  check(csv.trenner === ',' && csv.punkte.length === 200 && csv.punkte[57][0] === MESSUNG[57][0], 'Komma mit Dezimalpunkt');
  const leer = liesTabelle('1,5 2,5\n3 4,25\n\n# Kommentar\n5 6');
  check(leer.trenner === ' ' && leer.punkte.length === 3 && leer.punkte[1][1] === 4.25, 'Leerraum mit Dezimalkomma');
  const falsch = liesTabelle('1;2\nabc;def\n3;4');
  check(falsch.punkte.length === 2 && falsch.ungueltig === 1, 'ungültige Zeile übersprungen');
  check(zellenZahl('1.234,5') === 1234.5 && zellenZahl('−3,5') === -3.5 && zellenZahl('"2,5"') === 2.5 && Number.isNaN(zellenZahl('x')), 'Zellen');
  check(kopfZelle('U [V]').einheit === 'V' && kopfZelle('I/mA').einheit === 'mA' && kopfZelle('t (ms)').formel === 't', 'Kopfzellen [V], /mA, (ms)');
  const b = bereichFuerPunkte(t.punkte);
  check(b.x.von === 0 && b.x.bis >= 9.95 && b.y.von === 0 && b.y.bis >= 26, 'Achsen passend zu den Messwerten');
});

run('Diagramm: Regression gegen Referenzwerte', () => {
  const r = regression(MESSUNG, 'linear');
  near(r.koeff[0], 1.2082973607450178, 1e-12, 'Achsenabschnitt a');
  near(r.koeff[1], 2.498707987195847, 1e-12, 'Steigung b');
  near(r.r2, 0.9991379178127717, 1e-12, 'R²');
  const q = regression([0, 1, 2, 3, 4, 5].map((x) => [x, 0.5 * x * x - 2 * x + 3]), 'quadratisch');
  near(q.koeff[0], 3, 1e-10, 'quadratisch a'); near(q.koeff[1], -2, 1e-10, 'quadratisch b'); near(q.koeff[2], 0.5, 1e-10, 'quadratisch c');
  near(q.r2, 1, 1e-12, 'quadratisch R² = 1');
  const pe = []; for (let i = 0; i < 10; i++) pe.push([i, 2 * Math.exp(0.3 * i) * (1 + 0.01 * (i % 2 ? -1 : 1))]);
  const e = regression(pe, 'exponentiell');
  near(e.koeff[0], 2.005361896947614, 1e-10, 'exponentiell a');
  near(e.koeff[1], 0.29939391919070696, 1e-10, 'exponentiell b');
  near(e.r2, 0.9998688802401969, 1e-10, 'exponentiell R² (über ln y)');
  check(regression([[0, 1], [1, -1]], 'exponentiell') === null, 'exponentiell nur mit y > 0');
  check(regression([[1, 1]], 'linear') === null, 'ein Punkt reicht nicht');
  check(gleichungText(r, 'I', 'U', 'de') === 'I = 2,499·U + 1,208', 'Gleichung de: ' + gleichungText(r, 'I', 'U', 'de'));
  check(gleichungText(r, 'I', 'U', 'en') === 'I = 2.499·U + 1.208', 'Gleichung en');
  check(gleichungText(q, 'y', 'x', 'de') === 'y = 0,5·x^2 − 2·x + 3', 'Gleichung quadratisch: ' + gleichungText(q, 'y', 'x', 'de'));
  check(gueltig(0.00012345, 3, 'de') === '0,000123' && gueltig(1234567, 3, 'de').includes('10^{6}'), 'gültige Stellen');
});

run('Diagramm: Quellen als Funktionen', () => {
  const ax = achse({ von: 0, bis: 360, formel: 'ωt', einheit: '°' });
  const q = { art: 'sinus', scheitel: 325, f: 50, phi: Math.PI / 6, gleich: 0 };
  near(sinusWert(q, 60, ax), 325, 1e-9, 'Sinus in Grad: Maximum bei 60°');
  near(sinusWert(q, 60 * Math.PI / 180, { einheit: 'rad' }), 325, 1e-9, 'Sinus in rad');
  near(sinusWert(q, 10 / 3, { einheit: 'ms', formel: 't' }), 325, 1e-9, 'Sinus in ms (T = 20 ms)');
  near(sinusWert({ ...q, f: undefined, T: 0.02 }, 10 / 3, { einheit: 'ms' }), 325, 1e-9, 'Sinus mit T statt f');
  check(xArt({ einheit: 'µs' }).art === 'zeit' && Math.abs(xArt({ einheit: 'µs' }).s - 1e-6) < 1e-18, 'µs');
  check(faktor('mA', 'A') === 1000 && faktor('kV', 'V') === 0.001 && faktor('A', 'A') === 1, 'Vorsätze');
  const o = neuesDiagramm(0, 0, 120, 80, { vorlage: 'kennlinie' });
  const d = quellenFunktion(o.quellen[0], o);
  check(d.f(0) === 0 || Math.abs(d.f(0)) < 1e-9, 'Diode sperrt bei 0 V');
  check(d.f(0.7) > 2 && d.f(0.7) < 10, 'Diode bei 0,7 V einige mA (' + d.f(0.7) + ')');
  const w = quellenFunktion({ art: 'kennlinie', vorlage: 'widerstand', R: 100 }, { achsen: { x: achse({ einheit: 'V' }), y: achse({ einheit: 'mA' }) } });
  near(w.f(5), 50, 1e-12, 'Widerstand 100 Ω: 5 V → 50 mA');
  const l = quellenFunktion({ art: 'kennlinie', vorlage: 'lampe', UN: 12, IN: 0.5 }, { achsen: { x: achse({ einheit: 'V' }), y: achse({ einheit: 'A' }) } });
  near(l.f(12), 0.5, 1e-12, 'Lampe: Nennstrom bei Nennspannung');
  check(l.f(6) > 0.25, 'Lampe: nicht linear (Kaltwiderstand kleiner)');
  check(quellenFunktion({ art: 'funktion', term: '2x+' }, o) === null, 'fehlerhafter Term → keine Kurve');
  near(quellenFunktion({ art: 'funktion', term: 'x^2' }, o).f(3), 9, 1e-12, 'Funktionsterm');
});

run('Diagramm: Markierungen, Maßpfeile, Fläche, Ablesehilfe', () => {
  const o = neuesDiagramm(0, 0, 160, 100, { vorlage: 'sinus' });
  o.quellen.push({ art: 'sinus', scheitel: 200, f: 50, phi: -Math.PI / 6, gleich: 0, name: 'i', farbe: 'rot' });
  const m = automatischeMarken(o, { max: true, min: true, null: true, schnitt: true });
  const max0 = m.find((p) => p.art === 'max' && p.quelle === 0);
  near(max0.x, 90, 1e-6, 'Maximum von u bei 90°'); near(max0.y, 325, 1e-6, 'Maximum 325 V');
  check(m.filter((p) => p.art === 'null' && p.quelle === 0).length === 3, 'drei Nulldurchgänge von u in 0…360°');
  check(m.some((p) => p.art === 'schnitt'), 'Schnittpunkte von u und i');
  const p = phasenVersatz(o.quellen[0], o.quellen[1], o.achsen.x);
  near(p.phi, Math.PI / 6, 1e-12, 'φ = 30°');
  near(p.dx, 30, 1e-9, 'Versatz 30° auf der Achse');
  near(p.dt, (Math.PI / 6) / (2 * Math.PI * 50), 1e-15, 'Δt = φ/ω');
  check(periode(o.quellen[0], o.achsen.x) === 360, 'T ≙ 360°');
  o.markierungen = { masse: [{ art: 'T', quelle: 0 }, { art: 'phi', quelle: 0, quelle2: 1 }, { art: 'du', quelle: 0 }] };
  const mp = massPfeile(o, 'de');
  check(mp.length === 3, 'drei Maßpfeile');
  check(mp[0].text[0] === 'T = 20 ms', 'T = 20 ms: ' + mp[0].text[0]);
  check(mp[1].text[0] === 'φ = 30°' && mp[1].text[1] === 'Δt = 1,67 ms', 'φ und Δt: ' + mp[1].text.join(' / '));
  check(mp[2].text[0] === 'Δu = 650 V', 'Δu: ' + mp[2].text[0]);
  near(mp[1].bis[0] - mp[1].von[0], 30, 1e-9, 'Phasenpfeil 30° lang');
  // Fläche: ∫ i dt über eine halbe Periode (Zeitachse in ms) = 2·î/ω
  const z = neuesDiagramm(0, 0, 160, 100);
  z.achsen.x = achse({ von: 0, bis: 20, formel: 't', einheit: 'ms' });
  z.quellen = [{ art: 'sinus', scheitel: 2, f: 50, phi: 0, gleich: 0 }];
  near(flaechenWert(z, { quelle: 0, von: 0, bis: 10 }), 2 * 2 / (2 * Math.PI * 50), 1e-9, 'Ladung Q = 2î/ω in As');
  // Hilfspunkt aus der Kurve
  z.markierungen = { punkte: [{ x: 5, quelle: 0 }] };
  near(hilfsPunkte(z)[0].y, 2, 1e-12, 'Hilfspunkt liegt auf der Kurve');
  // Ablesehilfe: Finger 2 mm neben der Kurve bei 90°
  const ab = abbildung(o);
  const [mx, my] = ab.zuMm(90, 325);
  const a = ablesen(o, mx + 0.4, my + 2);
  check(a && a.quelle === 0, 'Ablesehilfe findet die Kurve');
  near(a.x, ab.zuWert(mx + 0.4, 0)[0], 1e-9, 'x senkrecht unter dem Finger');
  near(a.y, sinusWert(o.quellen[0], a.x, o.achsen.x), 1e-9, 'y auf der Kurve');
  check(ablesen(o, ab.x0 - 30, ab.y0) === null, 'außerhalb der Fläche nichts');
});

run('Diagramm: Impuls, Säulen, Kreis', () => {
  const o = neuesDiagramm(0, 0, 120, 80, { vorlage: 'impuls' });
  const s = impulsSpuren(o);
  check(s.length === 2 && s[0].stufen.length === 8, 'zwei Spuren mit acht Takten');
  check(s[0].hoch < s[0].tief && s[1].y0 > s[0].y0, 'Pegel 1 oben, zweite Spur darunter');
  const sa = saeulen(neuesDiagramm(0, 0, 120, 80, { vorlage: 'saeulen' }));
  check(sa.length === 3 && sa[1].kasten[3] > sa[0].kasten[3], 'höhere Säule für den größeren Wert');
  const k = kreisStuecke(neuesDiagramm(0, 0, 120, 80, { vorlage: 'kreis' }));
  near(k.stuecke.reduce((x, e) => x + e.anteil, 0), 1, 1e-12, 'Anteile ergeben 100 %');
  near(k.stuecke[0].ende - k.stuecke[0].start, Math.PI, 1e-12, '50 % = Halbkreis');
});

run('Diagramm: Objekttyp', () => {
  const o = { id: 'd1', ...neuesDiagramm(10, 20, 100, 60) };
  const g = grenzen(o);
  check(Math.abs(g[0] - 10) < 0.5 && Math.abs(g[2] - 110) < 0.5, 'Grenzen');
  check(treffer(o, 50, 50, 1) && !treffer(o, 200, 50, 1), 'Treffer innerhalb des Rahmens');
  const v = verschoben(o, 5, -3);
  check(v.x === 15 && v.y === 17, 'verschoben');
  const s = transformiert(o, [2, 0, 0, 2, 0, 0]);
  check(s && s.b === 200 && s.h === 120 && s.x === 20, 'gleichmäßig skaliert');
  check(transformiert(o, [0, 1, -1, 0, 0, 0]) === null, 'Drehen geht nicht');
  check(fangPunkte(o).length === 5, 'Fangpunkte: Ecken und Ursprung');
});

run('Diagramm: Texte in de, fr, en', () => {
  const de = Object.keys(sprachen.de);
  for (const s of ['fr', 'en']) {
    for (const k of de) check(typeof sprachen[s][k] === 'string' && sprachen[s][k].trim() !== '', `${s}: ${k} fehlt`);
    for (const k of Object.keys(sprachen[s])) check(k in sprachen.de, `${s}: ${k} ohne deutschen Text`);
  }
  for (const k of de) {
    const m = /^werkzeug\.([A-Za-z0-9]+)$/.exec(k);
    if (m) check(de.includes(`werkzeug.${m[1]}.hilfe`), 'Hilfe fehlt: ' + k);
  }
});
