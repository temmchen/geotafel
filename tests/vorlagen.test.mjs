// vorlagen.test.mjs – jede Vorlage liefert gültige, gesperrte Objekte mit frischen Kennungen.
import { run, check } from './harness.mjs';
import '../js/modell/typen-basis.js';
import { bekannteTypen, grenzen } from '../js/modell/objekte.js';
import { VORLAGEN, vorlage, MM_JE_GRAD } from '../js/modell/vorlagen.js';
import { PAPIERE } from '../js/ansicht/raster.js';
import { TAFEL_NAMEN } from '../js/ansicht/stile.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { anwenden } from '../js/modell/operationen.js';

const t = (s) => '«' + s + '»';
const zahl = (v) => typeof v === 'number' && Number.isFinite(v);

run('Vorlagen: Liste', () => {
  const ids = VORLAGEN.map((v) => v.id);
  check(ids.join() === 'koordinatensystem,zeigerdiagramm,liniendiagramm,drehstrom,arbeitsblatt', 'fünf Vorlagen');
  check(VORLAGEN.every((v) => v.name === 'vorlage.' + v.id), 'Sprachschlüssel vorlage.<id>');
  check(vorlage('drehstrom') === VORLAGEN[3] && vorlage('x') === null, 'Suche nach Kennung');
});

run('Vorlagen: gültige Objekte', () => {
  const typen = bekannteTypen();
  for (const v of VORLAGEN) {
    const e = v.erstelle(t);
    check(PAPIERE.includes(e.papier), v.id + ': Papier bekannt');
    check(e.tafel === undefined || TAFEL_NAMEN.includes(e.tafel), v.id + ': Tafel bekannt');
    check(Array.isArray(e.objekte), v.id + ': Objektliste');
    const ids = new Set();
    let ok = true;
    for (const o of e.objekte) {
      if (!['strecke', 'text'].includes(o.typ) || !typen.includes(o.typ)) ok = false;
      if (o.gesperrt !== true || typeof o.id !== 'string' || !o.stil || !o.stil.farbe) ok = false;
      if (o.typ === 'strecke' && !(o.von.every(zahl) && o.bis.every(zahl) && o.stil.staerke > 0)) ok = false;
      if (o.typ === 'text' && !(zahl(o.x) && zahl(o.y) && o.text && o.groesse > 0)) ok = false;
      if (!grenzen(o).every(zahl)) ok = false;
      ids.add(o.id);
    }
    check(ok, v.id + ': Typen, Felder, gesperrt');
    check(ids.size === e.objekte.length, v.id + ': Kennungen eindeutig');
    // als Gruppe auf eine Seite anwendbar
    const dok = neuesDokument();
    const s = dok.seiten[0].id;
    anwenden(dok, { art: 'gruppe', ops: e.objekte.map((o) => ({ art: 'hinzufuegen', seite: s, objekt: o })) });
    check(dok.seiten[0].objekte.length === e.objekte.length, v.id + ': als Gruppe anwendbar');
    // JSON-rein
    check(JSON.stringify(JSON.parse(JSON.stringify(e))) === JSON.stringify(e), v.id + ': reines JSON');
  }
});

run('Vorlagen: frische Kennungen je Aufruf', () => {
  for (const v of VORLAGEN) {
    const a = v.erstelle(t).objekte.map((o) => o.id), b = new Set(v.erstelle(t).objekte.map((o) => o.id));
    check(!a.some((id) => b.has(id)), v.id + ': neue Kennungen');
  }
});

run('Vorlagen: Liniendiagramm', () => {
  const o = vorlage('liniendiagramm').erstelle(t).objekte;
  const texte = o.filter((x) => x.typ === 'text').map((x) => x.text);
  for (const w of [0, 90, 180, 270, 360]) check(texte.includes(w + '°'), 'Beschriftung ' + w + '°');
  check(texte.includes('ωt'), 'Achse ωt');
  for (let w = 30; w <= 360; w += 30) {
    const x = w * MM_JE_GRAD;
    const marke = o.some((s) => s.typ === 'strecke' && s.von[0] === x && s.bis[0] === x && Math.abs(s.von[1] - s.bis[1]) <= 6);
    check(marke, 'Teilstrich bei ' + w + '°');
  }
  const gross = o.filter((s) => s.typ === 'strecke' && s.stil.art === 'strich').length;
  check(gross === 4, 'Hilfslinien bei 90°, 180°, 270°, 360°');
});

run('Vorlagen: Drehstrom und Arbeitsblatt', () => {
  const d = vorlage('drehstrom').erstelle(t).objekte;
  const achsen = d.filter((x) => x.typ === 'strecke');
  check(achsen.length === 3 && achsen.every((a) => a.stil.art === 'strich'), 'drei gestrichelte Achsen');
  const winkel = achsen.map((a) => Math.atan2(-(a.bis[1] - a.von[1]), a.bis[0] - a.von[0]) * 180 / Math.PI);
  const diff = (a, b) => ((a - b) % 360 + 360) % 360;
  check(Math.abs(diff(winkel[0], winkel[1]) - 120) < 1e-6 && Math.abs(diff(winkel[1], winkel[2]) - 120) < 1e-6, 'Abstand 120°');
  const texte = d.filter((x) => x.typ === 'text').map((x) => x.text);
  check(['1', '2', '3', 'U1N', 'U2N', 'U3N'].every((s) => texte.includes(s)), 'Beschriftung 1, 2, 3 und U1N …');
  const a = vorlage('arbeitsblatt').erstelle(t).objekte.filter((x) => x.typ === 'text').map((x) => x.text);
  check(['«vorlage.kopf.klasse»', '«vorlage.kopf.datum»', '«vorlage.kopf.thema»'].every((s) => a.includes(s)), 'Kopfzeile über t()');
});
