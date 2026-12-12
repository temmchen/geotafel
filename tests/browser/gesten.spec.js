// gesten.spec.js – Mausrad zoomt um den Zeiger (10–800 %), Leertaste+Ziehen verschiebt, zwei Finger verschieben
// und zoomen und brechen den begonnenen Strich ab, „Nur Stift zeichnet“, Einpassen und 100 %.
import { test, expect } from '@playwright/test';
import {
  oeffne, zustand, ziehe, objekte, mitte, kamera, welt, zweiFinger, sammleFehler, dauerKnopf, ort,
} from './hilfen.js';

test('Mausrad zoomt um den Zeiger: der Weltpunkt unter dem Zeiger bleibt', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mausrad nur am Rechner');
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  const p = [cx - 200, cy + 80];
  await page.mouse.move(...p);
  const vorher = await welt(page, ...p);
  const z0 = (await kamera(page)).z;
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(50);
  const z1 = (await kamera(page)).z;
  expect(z1).toBeGreaterThan(z0);
  const nachher = await welt(page, ...p);
  expect(nachher[0]).toBeCloseTo(vorher[0], 2);
  expect(nachher[1]).toBeCloseTo(vorher[1], 2);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(50);
  expect((await kamera(page)).z).toBeCloseTo(z0, 5);
});

test('Zoomgrenzen 10 % und 800 % (Mausrad und Anzeige)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mausrad nur am Rechner');
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await page.mouse.move(cx, cy);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100);
  expect((await kamera(page)).z).toBeCloseTo(8, 5);
  await expect(page.getByRole('button', { name: /^Zoom 800 %/ }).filter({ visible: true })).toHaveCount(1);
  for (let i = 0; i < 60; i++) await page.mouse.wheel(0, 200);
  await page.waitForTimeout(100);
  expect((await kamera(page)).z).toBeCloseTo(0.1, 5);
  await expect(page.getByRole('button', { name: /^Zoom 10 %/ }).filter({ visible: true })).toHaveCount(1);
});

test('Leertaste + Ziehen verschiebt die Tafel, ohne zu zeichnen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tastatur nur am Rechner');
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  const k0 = await kamera(page);
  await page.locator('#flaeche').focus().catch(() => {});
  await page.keyboard.down('Space');
  await ziehe(page, [[cx, cy], [cx + 120, cy + 60]], 'maus');
  await page.keyboard.up('Space');
  const k1 = await kamera(page);
  expect(await objekte(page)).toHaveLength(0);
  expect((k0.x - k1.x) * k1.massstab).toBeCloseTo(120, 0);
  expect((k0.y - k1.y) * k1.massstab).toBeCloseTo(60, 0);
  // danach zeichnet die Maus wieder
  await ziehe(page, [[cx, cy], [cx + 60, cy]], 'maus');
  expect(await objekte(page)).toHaveLength(1);
});

test('zwei Finger verschieben und zoomen und brechen den begonnenen Strich ab', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  const k0 = await kamera(page);
  // A beginnt bei cx-60, B setzt bei cx+60 auf; beide gehen auseinander und nach unten
  await zweiFinger(page, [cx - 60, cy], [cx + 60, cy], [cx - 130, cy + 40], [cx + 130, cy + 40], { vorlauf: 30 });
  const k1 = await kamera(page);
  expect(await objekte(page), 'kein Strich nach Zwei-Finger-Geste').toHaveLength(0);
  expect(k1.z / k0.z).toBeGreaterThan(1.5);
  // Mitte der Finger wanderte 40 px nach unten → der Weltpunkt unter der neuen Mitte ist der alte Mittelpunkt
  expect(fehler).toEqual([]);
  // nach der Geste zeichnet ein Finger wieder
  await ziehe(page, [[cx - 40, cy - 80], [cx + 40, cy - 80]], 'finger');
  expect(await objekte(page)).toHaveLength(1);
});

test('zwei Finger: reines Verschieben ohne Zoom', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  const mitteVorher = await welt(page, cx + 15, cy);
  // A startet bei cx-60 und läuft zuerst 30 px (Strichbeginn), Mitte der beiden Finger danach: cx+15
  await zweiFinger(page, [cx - 60, cy], [cx + 60, cy], [cx - 30 + 50, cy + 70], [cx + 60 + 50, cy + 70], { vorlauf: 30 });
  expect(await objekte(page)).toHaveLength(0);
  const k1 = await kamera(page);
  expect(k1.z).toBeCloseTo(1, 1);
  const mitteNachher = await welt(page, cx + 15 + 50, cy + 70);
  expect(mitteNachher[0]).toBeCloseTo(mitteVorher[0], 0);
  expect(mitteNachher[1]).toBeCloseTo(mitteVorher[1], 0);
});

test('„Nur Stift zeichnet“: Finger verschiebt, Stift zeichnet', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await zustand(page, (m) => m.setzeEinstellung('nurStift', true));
  const [cx, cy] = await mitte(page);
  const k0 = await kamera(page);
  await ziehe(page, [[cx, cy], [cx + 80, cy + 40]], 'finger');
  const k1 = await kamera(page);
  expect(await objekte(page)).toHaveLength(0);
  expect((k0.x - k1.x) * k1.massstab).toBeCloseTo(80, 0);
  await ziehe(page, [[cx - 50, cy], [cx + 50, cy]], 'stift');
  expect(await objekte(page)).toHaveLength(1);
  // Maus zeichnet weiterhin
  await ziehe(page, [[cx - 50, cy + 40], [cx + 50, cy + 40]], 'maus');
  expect(await objekte(page)).toHaveLength(2);
});

test('Einpassen zeigt alle Inhalte, 100 % setzt den Zoom zurück', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await zustand(page, (m) => {
    const s = m.aktuelleSeite().id;
    const strich = (id, x, y) => ({ id, typ: 'strich', punkte: [x, y, x + 10, y + 5], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } });
    m.fuehreAus({ art: 'gruppe', ops: [strich('a', -150, -100), strich('b', 440, 300)].map((o) => ({ art: 'hinzufuegen', seite: s, objekt: o })) });
  });
  await dauerKnopf(page, 'Einpassen');
  await page.waitForTimeout(50);
  const k = await kamera(page);
  expect(k.z).toBeLessThan(1);
  const flaeche = await page.locator('#flaeche').boundingBox();
  for (const [x, y] of [[-150, -100], [450, 305]]) {
    const [sx, sy] = await ort(page, x, y);
    expect(sx).toBeGreaterThanOrEqual(flaeche.x);
    expect(sx).toBeLessThanOrEqual(flaeche.x + flaeche.width);
    expect(sy).toBeGreaterThanOrEqual(flaeche.y);
    expect(sy).toBeLessThanOrEqual(flaeche.y + flaeche.height);
  }
  const zoomKnopf = page.getByRole('button', { name: /^Zoom \d+ % – auf 100 % setzen$/ }).filter({ visible: true });
  if (await zoomKnopf.count()) await zoomKnopf.first().click();
  else await dauerKnopf(page, 'Zoom 100 %');
  await page.waitForTimeout(50);
  expect((await kamera(page)).z).toBeCloseTo(1, 5);
});
