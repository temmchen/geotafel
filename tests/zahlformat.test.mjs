// zahlformat.test.mjs – Zahlen für die Anzeige: Komma/Punkt, schmales Leerzeichen, Grad, −0, Einlesen.
import { run, check } from './harness.mjs';
import { zahl, mitEinheit, laengeCm, winkelGrad, liesZahl, SCHMAL, MINUS } from '../js/kern/zahlformat.js';

run('Zahlformat: Komma und Punkt', () => {
  check(zahl(4.25, 1, { sprache: 'de' }) === '4,3', 'de: Komma');
  check(zahl(4.25, 1, { sprache: 'fr' }) === '4,3', 'fr: Komma');
  check(zahl(4.25, 1, { sprache: 'en' }) === '4.3', 'en: Punkt');
  check(zahl(3, 2, { sprache: 'de' }) === '3,00', 'feste Stellen');
  check(zahl(3.10, 2, { sprache: 'de', kuerzen: true }) === '3,1', 'kuerzen');
  check(zahl(3, 2, { sprache: 'de', kuerzen: true }) === '3', 'kuerzen bis ganz');
  check(zahl(12, 0, { sprache: 'de' }) === '12', '0 Stellen');
  check(zahl(Infinity) === '–' && zahl(NaN) === '–', 'keine Zahl → Strich');
});

run('Zahlformat: Einheiten', () => {
  check(SCHMAL === ' ', 'schmales geschütztes Leerzeichen');
  check(mitEinheit(230, 0, 'V', { sprache: 'de' }) === '230 V', '230 V');
  check(laengeCm(43, 1, { sprache: 'de' }) === '4,3 cm', 'mm → cm');
  check(laengeCm(43, 1, { sprache: 'en' }) === '4.3 cm', 'mm → cm (en)');
  check(winkelGrad(37, 0, { sprache: 'de' }) === '37°', '37° ohne Leerzeichen');
  check(winkelGrad(37.25, 1, { sprache: 'fr' }) === '37,3°', '37,3°');
  check(mitEinheit(5, 0, '', { sprache: 'de' }) === '5', 'ohne Einheit');
});

run('Zahlformat: Vorzeichen und −0', () => {
  check(zahl(-0.04, 1, { sprache: 'de' }) === '0,0', '−0,04 → 0,0 ohne Minus');
  check(zahl(-0, 2, { sprache: 'de' }) === '0,00', '−0 → 0,00');
  check(zahl(-1.5, 1, { sprache: 'de' }) === MINUS + '1,5', 'echtes Minuszeichen');
  check(MINUS === '−', 'Minus ist U+2212');
  check(winkelGrad(-12, 0, { sprache: 'en' }) === '−12°', 'negativer Winkel');
});

run('Zahlformat: liesZahl', () => {
  check(liesZahl('3,5') === 3.5, 'Komma');
  check(liesZahl('3.5') === 3.5, 'Punkt');
  check(liesZahl(' 12 ') === 12, 'Leerzeichen außen');
  check(liesZahl('1 000,5') === 1000.5, 'Leerzeichen innen');
  check(liesZahl('−2,25') === -2.25, 'Minuszeichen U+2212');
  check(liesZahl('-7') === -7 && liesZahl('+7') === 7, 'Vorzeichen');
  check(liesZahl(',5') === 0.5, 'ohne führende Null');
  check(liesZahl('2e3') === 2000, 'Exponent');
  check(Number.isNaN(liesZahl('abc')), 'Text → NaN');
  check(Number.isNaN(liesZahl('')), 'leer → NaN');
  check(Number.isNaN(liesZahl('1,2,3')), 'zwei Kommas → NaN');
  check(liesZahl(zahl(-3.75, 2, { sprache: 'de' })) === -3.75, 'Anzeige wieder lesbar');
});
