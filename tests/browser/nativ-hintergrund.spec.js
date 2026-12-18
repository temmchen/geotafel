// nativ-hintergrund.spec.js – Brücke zur App im Hintergrund: Ist die Seite versteckt (App gewechselt, Fenster verdeckt),
// bremst der Browser Zeitgeber beliebig lange. Sichern und Melden dürfen dort an keinem Zeitgeber hängen – sonst kämen
// die letzten Striche erst beim nächsten Öffnen in den Bereich. Geprüft mit nachgestellter Brücke und Zeitgebern, die
// ab 500 ms nie feuern.
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler } from './hilfen.js';

const bruecke = () => {
  window.__gesendet = [];
  window.webkit = { messageHandlers: { geotafel: { postMessage: (o) => { window.__gesendet.push(o.art); } } } };
};
const zeichne = (page, id) => page.evaluate(async (id) => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id, typ: 'strecke', von: [0, 0], bis: [50, 0], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } } });
}, id);
const bremseZeitgeber = (page) => page.evaluate(() => {
  const echt = window.setTimeout;
  window.setTimeout = (f, ms, ...r) => (ms >= 500 ? 0 : echt(f, ms, ...r));
});
const verstecke = (page, melden) => page.evaluate((melden) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  if (melden) document.dispatchEvent(new Event('visibilitychange'));
}, melden);
const geschrieben = (page) => page.evaluate(() => window.__gesendet.filter((x) => x === 'schreibe').length);

test('versteckte Seite: Änderung wird ohne Zeitgeber gesichert und gemeldet', async ({ page }) => {
  const fehler = sammleFehler(page);
  await page.addInitScript(bruecke);
  await oeffne(page, '?lang=de');
  await expect.poll(() => page.evaluate(() => window.__gesendet.includes('bereit'))).toBe(true);
  await verstecke(page, false);
  await bremseZeitgeber(page);
  await zeichne(page, 'h1');
  await expect.poll(() => geschrieben(page), { timeout: 4000 }).toBeGreaterThan(0);
  expect(fehler).toEqual([]);
});

test('zeichnen und sofort wegwechseln: der letzte Strich wird noch gemeldet', async ({ page }) => {
  const fehler = sammleFehler(page);
  await page.addInitScript(bruecke);
  await oeffne(page, '?lang=de');
  await expect.poll(() => page.evaluate(() => window.__gesendet.includes('bereit'))).toBe(true);
  await bremseZeitgeber(page);
  await zeichne(page, 'h2');
  await verstecke(page, true);
  await expect.poll(() => geschrieben(page), { timeout: 4000 }).toBeGreaterThan(0);
  expect(fehler).toEqual([]);
});
