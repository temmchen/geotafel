// sprachen-zeiger.test.mjs – Texte der Zeiger: jeder Schlüssel in de, fr, en; jede Vorlage und jedes Feld benannt;
// keine Überschneidung mit den übrigen Bereichen.
import { run, check } from './harness.mjs';
import texte from '../js/sprachen/zeiger.js';
import { BEREICHE } from '../js/sprachen/liste.js';
import { VORLAGEN, FELDER } from '../js/kern/zeiger-vorlagen.js';
import { GROESSEN, ANZEIGEN, SPITZEN } from '../js/kern/zeiger.js';

run('Sprachen: Zeiger vollständig', () => {
  const de = Object.keys(texte.de);
  for (const s of ['fr', 'en']) {
    for (const k of de) check(typeof texte[s][k] === 'string' && texte[s][k].trim() !== '', `${s}: ${k} fehlt`);
    for (const k of Object.keys(texte[s])) check(k in texte.de, `${s}: ${k} ohne deutschen Text`);
  }
  for (const v of VORLAGEN) check(texte.de['zeiger.vorlage.' + v.id], 'Vorlage ohne Namen: ' + v.id);
  for (const f of Object.keys(FELDER)) check(texte.de['zeiger.vorlage.feld.' + f], 'Feld ohne Namen: ' + f);
  for (const g of GROESSEN) check(texte.de['zeiger.groesse.' + g], 'Größe ohne Namen: ' + g);
  for (const a of ANZEIGEN) check(texte.de['zeiger.anzeige.' + a], 'Anzeige ohne Namen: ' + a);
  for (const a of SPITZEN) check(texte.de['zeiger.einst.spitze.' + a], 'Pfeilform ohne Namen: ' + a);
  check(texte.fr['zeiger.diagramm'] === 'Diagramme de Fresnel' && texte.en['zeiger.diagramm'] === 'Phasor diagram', 'Fachbegriffe');
  const andere = new Set();
  for (const b of BEREICHE) if (b !== texte) for (const k of Object.keys(b.de || {})) andere.add(k);
  for (const k of de) check(!andere.has(k), 'Schlüssel doppelt: ' + k);
  check(!!texte.de['werkzeug.zeiger.hilfe'], 'Hilfe vorhanden');
});
