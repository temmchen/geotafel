// freihand.spec.js – Stift und Textmarker mit Maus, Finger und Stift: ein Objekt `strich` mit plausiblen
// Weltkoordinaten, Stil aus der Kontextleiste, Textmarker unter der Schrift, Rückgängig/Wiederholen exakt.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, objekte, dokJson, mitte, sammleFehler, welt, knopf, ort } from './hilfen.js';

const MM_JE_100PX = 100 * 25.4 / 96;   // 26,46 mm bei 100 %

for (const art of ['maus', 'finger', 'stift']) {
  test(`Strich mit ${art} ergibt genau ein Objekt mit plausiblen Weltkoordinaten`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('stift');
    const [cx, cy] = await mitte(page);
    const a = [cx - 50, cy], b = [cx + 50, cy];
    const wa = await welt(page, ...a), wb = await welt(page, ...b);
    await ziehe(page, [a, [cx, cy + 0.01], b], art, { druck: art === 'stift' ? 0.8 : 0.5 });
    const liste = await objekte(page);
    expect(liste).toHaveLength(1);
    const o = liste[0];
    expect(o.typ).toBe('strich');
    expect(o.stil).toMatchObject({ farbe: 'tinte', art: 'voll' });
    const p = o.punkte;
    expect(p.length % 2).toBe(0);
    const xs = p.filter((_, i) => i % 2 === 0), ys = p.filter((_, i) => i % 2 === 1);
    // Länge 100 CSS-px ≙ 26,46 mm bei 100 %
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(MM_JE_100PX, 0);
    expect(Math.abs(p[0] - wa[0])).toBeLessThan(0.6);
    expect(Math.abs(p[p.length - 2] - wb[0])).toBeLessThan(0.3);
    for (const y of ys) expect(Math.abs(y - wa[1])).toBeLessThan(0.5);
    if (art === 'stift') expect(o.druck, 'Druckstärke des Stifts wird gespeichert').toBeTruthy();
    else expect(o.druck).toBeUndefined();
    expect(fehler).toEqual([]);
  });
}

test('echte Mausbewegung (Playwright-Maus) zeichnet ebenfalls genau einen Strich', async ({ page, isMobile }) => {
  test.skip(isMobile, 'nur mit Maus');
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await page.mouse.move(cx - 60, cy - 20);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cx - 60 + i * 10, cy - 20 + i * 3);
  await page.mouse.up();
  const liste = await objekte(page);
  expect(liste).toHaveLength(1);
  expect(liste[0].typ).toBe('strich');
});

test('Farbe, Stärke und Strichart aus der Kontextleiste landen im Stil', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await knopf(page, 'Rot').click();
  await knopf(page, /^Dick/, false).click();
  await knopf(page, 'Gestrichelt').click();
  expect(await zustand(page, (m) => m.stilVon('stift'))).toMatchObject({ farbe: 'rot', staerke: 1.4, art: 'strich' });
  await expect(knopf(page, 'Rot')).toHaveAttribute('aria-pressed', 'true');
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 40, cy + 30], [cx + 40, cy + 30]]);
  const [o] = await objekte(page);
  expect(o.stil).toEqual({ farbe: 'rot', staerke: 1.4, art: 'strich' });
  // Regler der Strichstärke
  const regler = page.getByRole('slider', { name: 'Strichstärke' }).filter({ visible: true }).first();
  await regler.fill('2.5');
  expect(await zustand(page, (m) => m.stilVon('stift').staerke)).toBeCloseTo(2.5, 5);
});

test('Textmarker: Objekt mit marker: true, liegt unter der Schrift', async ({ page }) => {
  await oeffne(page, '?lang=de&tafel=weiss');
  const [cx, cy] = await mitte(page);
  // erst Tinte, dann Textmarker darüber
  await knopf(page, /^Dick/, false).click();
  await ziehe(page, [[cx - 60, cy], [cx + 60, cy]]);
  await page.keyboard.press('m');
  expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('marker');
  await ziehe(page, [[cx, cy - 60], [cx, cy + 60]]);
  const liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[1].marker).toBe(true);
  expect(liste[1].stil.farbe).toBe('gelb');
  expect(liste[0].marker).toBeUndefined();
  // Kreuzungspunkt: die Tinte bleibt dunkel (der Marker liegt darunter), daneben ist der Marker gelblich
  await page.waitForTimeout(100);
  const [kreuz, nurMarker] = await page.evaluate(([x, y]) => {
    const c = document.querySelector('#flaeche canvas.ebene-inhalt');
    const r = c.getBoundingClientRect();
    const d = c.width / r.width;
    const px = (sx, sy) => Array.from(c.getContext('2d').getImageData(Math.round((sx - r.left) * d), Math.round((sy - r.top) * d), 1, 1).data);
    return [px(x, y), px(x, y + 30)];
  }, [cx, cy]);
  // Inhaltsebene: Tinte deckend und dunkel, nicht gelb übermalt
  expect(kreuz[3]).toBeGreaterThan(240);
  expect(Math.max(kreuz[0], kreuz[1], kreuz[2])).toBeLessThan(60);
  expect(nurMarker[3]).toBeGreaterThan(40);
  expect(nurMarker[3]).toBeLessThan(200);
});

test('Rückgängig und Wiederholen stellen exakt wieder her', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const leer = await dokJson(page);
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 50, cy - 40], [cx, cy], [cx + 50, cy - 40]], 'stift', { druck: 0.7 });
  const eins = await dokJson(page);
  await ziehe(page, [[cx - 50, cy + 40], [cx + 50, cy + 40]], 'finger');
  const zwei = await dokJson(page);
  expect(JSON.parse(zwei).seiten[0].objekte).toHaveLength(2);
  await knopf(page, 'Rückgängig').click();
  expect(await dokJson(page)).toBe(eins);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(leer);
  await expect(knopf(page, 'Rückgängig')).toBeDisabled();
  await knopf(page, 'Wiederholen').click();
  expect(await dokJson(page)).toBe(eins);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await dokJson(page)).toBe(zwei);
  await expect(knopf(page, 'Wiederholen')).toBeDisabled();
});

test('Strich bei 200 % Zoom: Weltlänge halbiert', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.kamera.setze({ z: 2 });
  });
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 50, cy], [cx + 50, cy]], 'maus');
  const [o] = await objekte(page);
  const xs = o.punkte.filter((_, i) => i % 2 === 0);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(MM_JE_100PX / 2, 0);
  // Gegenprobe: der Strich liegt dort, wo er gezeichnet wurde
  const [sx] = await ort(page, o.punkte[0], o.punkte[1]);
  expect(Math.abs(sx - (cx - 50))).toBeLessThan(3);
});

test('Finger mit echter Kontaktfläche zeichnet; Handballen nur verworfen, wenn mit dem Stift gearbeitet wird', async ({ page }) => {
  await oeffne(page);
  const [mx, my] = await mitte(page);
  // Finger wie am echten iPhone (60 px Kontaktfläche), noch kein Stift benutzt → zeichnet
  await ziehe(page, [[mx - 80, my - 40], [mx + 80, my - 40]], 'finger', { groesse: 60 });
  expect((await objekte(page)).length).toBe(1);
  // auch eine große Fläche zeichnet, solange kein Stift im Spiel ist
  await ziehe(page, [[mx - 80, my], [mx + 80, my]], 'finger', { groesse: 120, id: 8 });
  expect((await objekte(page)).length).toBe(2);
  // nach einem Stiftstrich gilt eine große Fläche als Handballen, ein normaler Finger zeichnet weiter
  await ziehe(page, [[mx - 80, my + 40], [mx + 80, my + 40]], 'stift', { id: 9 });
  expect((await objekte(page)).length).toBe(3);
  await ziehe(page, [[mx - 80, my + 80], [mx + 80, my + 80]], 'finger', { groesse: 120, id: 10 });
  expect((await objekte(page)).length).toBe(3);
  await ziehe(page, [[mx - 80, my + 120], [mx + 80, my + 120]], 'finger', { groesse: 60, id: 11 });
  expect((await objekte(page)).length).toBe(4);
});
