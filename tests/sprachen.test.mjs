// sprachen.test.mjs – jeder Schlüssel steht in allen drei Sprachen, kein Text ist leer; jedes Werkzeug hat Name und Hilfe.
import { run, check } from './harness.mjs';
import { BEREICHE } from '../js/sprachen/liste.js';

run('Sprachen vollständig', () => {
  check(BEREICHE.length > 0, 'Sprachdateien vorhanden');
  const gesehen = new Map();
  for (const b of BEREICHE) {
    const de = Object.keys(b.de || {});
    for (const s of ['fr', 'en']) {
      for (const k of de) check(typeof (b[s] || {})[k] === 'string' && b[s][k].trim() !== '', `${s}: ${k} fehlt`);
      for (const k of Object.keys(b[s] || {})) check(k in b.de, `${s}: ${k} ohne deutschen Text`);
    }
    for (const k of de) {
      check(b.de[k].trim() !== '', `de: ${k} leer`);
      check(!gesehen.has(k), `Schlüssel doppelt: ${k}`);
      gesehen.set(k, true);
    }
  }
  for (const k of gesehen.keys()) {
    const m = /^werkzeug\.([A-Za-z0-9]+)$/.exec(k);
    if (m) check(gesehen.has(`werkzeug.${m[1]}.hilfe`), `Hilfe fehlt: ${k}`);
  }
});
