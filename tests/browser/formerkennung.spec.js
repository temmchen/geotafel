// formerkennung.spec.js – Stift mit Formerkennung: am Ende kurz halten → saubere Form; ohne Halten oder ausgeschaltet
// bleibt es Freihand; ein Rückgängig entfernt die Form.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ort, objekte, sammleFehler, knopf } from './hilfen.js';

async function zeichne(page, weltpunkte, halten) {
  const p = [];
  for (const [x, y] of weltpunkte) p.push(await ort(page, x, y));
  await page.mouse.move(p[0][0], p[0][1]);
  await page.mouse.down();
  for (const q of p.slice(1)) await page.mouse.move(q[0], q[1]);
  if (halten) await page.waitForTimeout(halten);
  await page.mouse.up();
}

function kreis(mx, my, r, n = 40) {
  const aus = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2.05; aus.push([mx + r * Math.cos(t), my + r * Math.sin(t)]); }
  return aus;
}
function zug(ecken, je = 10) {
  const aus = [];
  for (let i = 0; i + 1 < ecken.length; i++) for (let j = 0; j < je; j++) aus.push([ecken[i][0] + (ecken[i + 1][0] - ecken[i][0]) * j / je, ecken[i][1] + (ecken[i + 1][1] - ecken[i][1]) * j / je]);
  aus.push(ecken[ecken.length - 1]);
  return aus;
}

test('Formerkennung: Schalter beim Stift; Kreis, Rechteck, Dreieck, Strecke und Pfeil entstehen nach kurzem Halten', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Mauszug; die Erkennung selbst ist geräteunabhängig (Einheitentests)');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.keyboard.press('p');
  expect(await zustand(page, (m) => m.zustand.einstellungen.formerkennung)).toBe(false);
  await knopf(page, 'Formerkennung').click();
  expect(await zustand(page, (m) => m.zustand.einstellungen.formerkennung)).toBe(true);

  await zeichne(page, kreis(60, 60, 18), 650);
  await zeichne(page, zug([[100, 40], [150, 40], [150, 75], [100, 75], [100, 40]]), 650);
  await zeichne(page, zug([[170, 80], [220, 80], [195, 40], [170, 80]]), 650);
  await zeichne(page, zug([[40, 100], [110, 112]]), 650);
  await zeichne(page, zug([[130, 110], [200, 110], [190, 103], [200, 110], [190, 117]], 8), 650);
  const o = await objekte(page);
  expect(o.map((x) => x.typ)).toEqual(['kreis', 'rechteck', 'polygon', 'strecke', 'pfeil']);
  expect(o[0].r).toBeGreaterThan(16);
  expect(o[0].r).toBeLessThan(20);
  expect(Math.abs(o[1].b - 50)).toBeLessThan(3);
  expect(o[2].punkte).toHaveLength(6);
  expect(o[4].spitzen).toEqual({ anfang: 'keine', ende: 'pfeil' });
  for (const x of o) expect(x.stil.farbe).toBe('tinte');
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('formen.png') });
  // ein Rückgängig nimmt genau die letzte Form
  await page.keyboard.press('ControlOrMeta+z');
  expect((await objekte(page)).map((x) => x.typ)).toEqual(['kreis', 'rechteck', 'polygon', 'strecke']);
  expect(fehler).toEqual([]);
});

test('Formerkennung: ohne Halten und bei ausgeschaltetem Schalter bleibt der Strich Freihand', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Mauszug');
  await oeffne(page, '?lang=de');
  await page.keyboard.press('p');
  // ausgeschaltet: auch mit Halten Freihand
  await zeichne(page, kreis(60, 60, 18), 650);
  expect((await objekte(page)).map((x) => x.typ)).toEqual(['strich']);
  await zustand(page, (m) => m.setzeEinstellung('formerkennung', true));
  // eingeschaltet, aber zügig abgesetzt: Freihand
  await zeichne(page, kreis(120, 60, 18), 0);
  expect((await objekte(page)).map((x) => x.typ)).toEqual(['strich', 'strich']);
  // gehalten, aber keine Form (Welle): Freihand
  const welle = [];
  for (let i = 0; i <= 60; i++) welle.push([40 + i, 110 + 7 * Math.sin(i / 4)]);
  await zeichne(page, welle, 650);
  expect((await objekte(page)).map((x) => x.typ)).toEqual(['strich', 'strich', 'strich']);
  // der Textmarker erkennt nie
  await page.keyboard.press('m');
  await zeichne(page, zug([[40, 140], [120, 140]]), 650);
  expect((await objekte(page)).map((x) => x.typ)).toEqual(['strich', 'strich', 'strich', 'strich']);
});
