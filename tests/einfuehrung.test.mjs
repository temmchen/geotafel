// einfuehrung.test.mjs – Tests des Pakets Einfache Ansicht, Hilfe mit Animation, Tour (Abschnitt 5):
// Bildmotive und Zuordnung, Liste der Tastenkürzel (Anhang A), Schritte und Zeitgrenze der Tour, Texte.
import { run, check } from './harness.mjs';
import { MOTIVE, motivFuer } from '../js/kern/hilfe-motive.js';
import { tastenZeilen, festeTasten, TOUR_SCHRITTE, TOUR_MAX_MS, TOUR_SCHLUESSEL, tourDauer, sollTourZeigen } from '../js/kern/hilfe-daten.js';
import einfuehrung from '../js/sprachen/einfuehrung.js';

run('einfuehrung: jedes Motiv ist in sich stimmig', () => {
  for (const [name, m] of Object.entries(MOTIVE)) {
    check(typeof m.svg === 'string' && m.svg.length > 0, name + ': Standbild fehlt');
    check(!/<(script|image|foreignObject)|href=|url\(/i.test(m.svg), name + ': nur eigene Formen, nichts Fremdes');
    check(!/id="/.test(m.svg), name + ': keine festen Kennungen (mehrfach auf einer Seite)');
    for (const s of m.spuren) {
      check(m.svg.includes(`data-s="${s.w}"`), `${name}: Element ${s.w} fehlt im Standbild`);
      check(typeof s.e === 'string' && s.k.length >= 2, `${name}: Spur ${s.w} unvollständig`);
      check(s.k[0][0] === 0 && s.k[s.k.length - 1][0] === 1, `${name}: Spur ${s.w} läuft nicht von 0 bis 1`);
      for (let i = 1; i < s.k.length; i++) check(s.k[i][0] >= s.k[i - 1][0], `${name}: Spur ${s.w} nicht aufsteigend`);
    }
    // zeichnende Pfade brauchen die normierte Länge
    for (const m2 of m.svg.matchAll(/<path[^>]*ha-zug[^>]*>/g)) check(/pathLength="1"/.test(m2[0]), name + ': pathLength fehlt');
  }
  check(MOTIVE.allgemein.spuren.length === 0, 'allgemeines Bild steht still');
});

run('einfuehrung: Zuordnung Werkzeug → Motiv', () => {
  const grund = ['stift', 'marker', 'radierer', 'auswahl', 'hand', 'geodreieck', 'lineal', 'winkelmesser', 'zirkel', 'punkt', 'strecke',
    'gerade', 'halbgerade', 'polygon', 'kreis', 'bogen', 'ellipse', 'rechteck', 'winkel', 'mittelpunkt', 'mittelsenkrechte', 'lot',
    'parallele', 'winkelhalbierende', 'tangente', 'masse', 'hilfslinienAus', 'text', 'formel', 'pfeil', 'stempel', 'bildEinfuegen',
    'vektor', 'zeiger', 'rotation', 'diagramm', 'dateiSichern', 'dateiOeffnen', 'exportieren'];
  for (const id of grund) check(motivFuer({ id }) !== 'allgemein', id + ' hat ein eigenes Bild');
  check(motivFuer({ id: 'marker' }) === 'marker' && motivFuer({ id: 'zirkel' }) === 'zirkel', 'direkte Zuordnung');
  // Werkzeuge anderer Pakete über Muster im Namen
  const fremd = { graph: 'graph', funktionsgraph: 'graph', rechner: 'rechner', koerper: 'koerper', laser: 'laser', spotlight: 'spotlight',
    abdecken: 'abdecken', stoppuhr: 'stoppuhr', lupe: 'lupe', zeigen: 'zeigen', pdfImport: 'pdf', pdfEinfuegen: 'pdf' };
  for (const [id, soll] of Object.entries(fremd)) check(motivFuer({ id }) === soll, `${id} → ${soll}, ist ${motivFuer({ id })}`);
  check(motivFuer({ id: 'etwasNeues' }) === 'allgemein', 'unbekannt → allgemeines Standbild');
  check(motivFuer({ id: 'etwasNeues', hilfeAnimation: 'laser' }) === 'laser', 'ausdrückliche Wahl hat Vorrang');
  check(motivFuer({ id: 'etwasNeues', hilfeAnimation: 'gibtEsNicht' }) === 'allgemein', 'unbekanntes Motiv → allgemein');
  check(motivFuer(null) === 'allgemein' && motivFuer({}) === 'allgemein', 'ohne Angaben → allgemein');
});

run('einfuehrung: Tastenliste enthält Anhang A vollständig', () => {
  const defs = [
    ['stift', 'P'], ['marker', 'M'], ['radierer', 'E'], ['auswahl', 'V'], ['strecke', 'L'], ['kreis', 'K'], ['winkel', 'W'], ['text', 'T'],
    ['formel', 'F'], ['vektor', 'A'], ['zeiger', 'Z'], ['geodreieck', 'G'], ['zirkel', 'C'], ['lineal', 'R'], ['laser', 'X'], ['spotlight', 'S'],
  ].map(([id, taste]) => ({ id, taste, gruppe: 'zeichnen' }));
  defs.push({ id: 'ohneTaste', gruppe: 'zeichnen' });
  const zeilen = tastenZeilen(defs, { apple: false, stick: false });
  const tasten = zeilen.flatMap((z) => z.tasten);
  for (const b of 'PMEVLKWTFAZGCRXS') check(tasten.includes(b), 'Taste ' + b + ' fehlt');
  check(zeilen.filter((z) => z.wirkung.werkzeug).length === 16, 'ohne taste: keine Zeile');
  for (const fest of ['rueck', 'vor', 'loeschen', 'duplizieren', 'seite', 'ansicht', 'schieben', 'pfeile', 'koppeln', 'esc']) {
    check(zeilen.some((z) => z.wirkung.fest === fest), 'festes Kürzel fehlt: ' + fest);
  }
  check(tasten.includes('Q'), 'Q (Handy koppeln)');
  const vor = zeilen.find((z) => z.wirkung.fest === 'vor');
  check(vor.tasten.length === 2 && vor.tasten[1] === '{strg} Y', 'Wiederholen: Strg Y außerhalb von Apple');
  check(tastenZeilen(defs, { apple: true }).find((z) => z.wirkung.fest === 'vor').tasten.length === 1, 'Apple: nur ⌘ ⇧ Z');
  check(!festeTasten({ stick: true }).some((z) => z.wirkung.fest === 'koppeln'), 'Stick: kein Q');
  // Reihenfolge: Gruppen wie in der Leiste
  const z2 = tastenZeilen([{ id: 'a', taste: 'a', gruppe: 'darstellen' }, { id: 'b', taste: 'b', gruppe: 'zeichnen' }]);
  check(z2[0].wirkung.werkzeug === 'b' && z2[1].wirkung.werkzeug === 'a', 'sortiert nach Gruppe');
});

run('einfuehrung: Tour höchstens 30 Sekunden', () => {
  check(TOUR_SCHRITTE.length >= 3 && TOUR_SCHRITTE.length <= 8, 'Anzahl der Schritte');
  check(tourDauer() <= TOUR_MAX_MS && TOUR_MAX_MS === 30000, 'Gesamtdauer ' + tourDauer() + ' ms');
  for (const s of TOUR_SCHRITTE) check(s.ms >= 3000 && s.ms <= 8000, s.id + ': Dauer lesbar');
  check(new Set(TOUR_SCHRITTE.map((s) => s.id)).size === TOUR_SCHRITTE.length, 'Schritte eindeutig');
  check(/^geotafel-/.test(TOUR_SCHLUESSEL), 'eigener Schlüssel mit Präfix geotafel-');
});

run('einfuehrung: Tour erscheint nur einmal und stört keine Prüfungen', () => {
  check(sollTourZeigen({}) === true, 'erster Start');
  check(sollTourZeigen({ gesehen: true }) === false, 'schon gesehen');
  check(sollTourZeigen({ automatisiert: true }) === false, 'ferngesteuerter Browser: keine Tour');
  check(sollTourZeigen({ gesehen: true, parameter: '1' }) === true, '?tour=1 erzwingt');
  check(sollTourZeigen({ automatisiert: true, parameter: '1' }) === true, '?tour=1 auch ferngesteuert');
  check(sollTourZeigen({ parameter: '0' }) === false, '?tour=0 unterdrückt');
});

// Namen von KI-Werkzeugen dürfen in keinem Text stehen (hier stückweise geschrieben, damit auch diese Datei sauber bleibt)
const KI_NAMEN = new RegExp(['cla' + 'ude', 'anthro' + 'pic', 'qw' + 'en', 'olla' + 'ma', 'chat' + 'gpt'].join('|'), 'i');

run('einfuehrung: Texte der Tour und Hilfe in allen Sprachen', () => {
  const noetig = ['einfuehrung.animation', 'einfuehrung.standbild', 'einfuehrung.hilfe.allgemein', 'einfuehrung.tk.koppeln',
    'einfuehrung.ansicht.titel', 'einfuehrung.ansicht.text', 'einfuehrung.ansicht.knopf', 'einfuehrung.tour.knopf', 'einfuehrung.tour.titel',
    'einfuehrung.tour.schritt', 'einfuehrung.tour.weiter', 'einfuehrung.tour.fertig', 'einfuehrung.tour.ueberspringen'];
  for (const s of TOUR_SCHRITTE) noetig.push(`einfuehrung.tour.${s.id}.titel`, `einfuehrung.tour.${s.id}.text`);
  for (const sp of ['de', 'fr', 'en']) for (const k of noetig) check(typeof einfuehrung[sp][k] === 'string' && einfuehrung[sp][k] !== '', `${sp}: ${k}`);
  for (const sp of ['de', 'fr', 'en']) for (const [k, v] of Object.entries(einfuehrung[sp])) {
    check(!KI_NAMEN.test(v + k), 'kein KI-Name: ' + k);
  }
});
