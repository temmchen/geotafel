// tafelwahl.spec.js – „Tafel wählen“: Kacheln für Notizblätter, Tafeln und Papiere stellen die Seite um (ein
// Rückgängig-Schritt) oder legen eine neue Seite an; die Hand ist ein eigener Knopf und verschiebt die Tafel; mit
// „Nur der Stift schreibt“ verschiebt der Finger, der Stift schreibt; der Export nimmt das ganze beschriebene Blatt.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, kamera, sammleFehler } from './hilfen.js';

const seite = (page) => page.evaluate(async () => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  const s = k.seite();
  return { papier: s.papier, tafel: s.tafel, lineatur: s.lineatur || null, werkzeug: k.zustand.werkzeug, seiten: k.zustand.dok.seiten.length, nurStift: k.einstellungen.nurStift };
});
const oeffneWahl = (page) => page.evaluate(async () => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  const { aktion } = await import(new URL('js/werkzeuge/register.js', document.baseURI).href);
  aktion('tafelWahl').ausfuehren(k);
});

test('Tafel wählen: grüne Tafel, gelber Notizblock, Rückgängig', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneWahl(page);
  const fen = page.locator('.fenster-tafelwahl');
  await expect(fen).toBeVisible();
  await expect(fen.locator('.tw-kachel')).toHaveCount(19);
  await fen.locator('[data-kachel="tafelGruen"]').click();
  let s = await seite(page);
  expect([s.papier, s.tafel, s.werkzeug]).toEqual(['leer', 'kreide', 'stift']);
  await expect(fen.locator('[data-kachel="tafelGruen"]')).toHaveAttribute('aria-pressed', 'true');
  await fen.locator('[data-kachel="notizGelb"]').click();
  s = await seite(page);
  expect([s.papier, s.tafel, s.lineatur]).toEqual(['linien', 'notizgelb', 8]);
  await zustand(page, (m) => m.rueckgaengig());
  s = await seite(page);
  expect([s.papier, s.tafel]).toEqual(['leer', 'kreide']);
  expect(fehler).toEqual([]);
});

test('Tafel wählen: als neue Seite; neue Farben werden gezeichnet', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await oeffneWahl(page);
  const fen = page.locator('.fenster-tafelwahl');
  await fen.locator('input[data-name="neueSeite"]').check();
  await fen.locator('[data-kachel="tafelBlau"]').click();
  const s = await seite(page);
  expect([s.papier, s.tafel, s.seiten]).toEqual(['leer', 'nachtblau', 2]);
  await expect(fen.locator('input[data-name="neueSeite"]')).not.toBeChecked();
  // der Grund der Tafel ist wirklich dunkelblau
  const farbe = await page.evaluate(async () => {
    const { tafel } = await import(new URL('js/ansicht/stile.js', document.baseURI).href);
    return [tafel('nachtblau').grund, tafel('nachtblau').dunkel, tafel('notizgelb').dunkel, tafel('gibtsnicht').grund];
  });
  expect(farbe).toEqual(['#1B3355', true, false, '#FFFFFF']);
});

test('Hand: eigener Knopf in der Leiste, verschiebt die Tafel statt zu zeichnen', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const knopf = page.locator('.gt-wz[data-id="hand"], button[data-werkzeug="hand"]').first();
  if (await knopf.count()) await knopf.click();
  else await page.getByRole('button', { name: /^Hand/ }).first().click();
  expect((await seite(page)).werkzeug).toBe('hand');
  const vor = await kamera(page);
  await zieheWelt(page, [[60, 60], [90, 80]], 'maus');
  const nach = await kamera(page);
  expect(Math.hypot(nach.x - vor.x, nach.y - vor.y)).toBeGreaterThan(5);
  expect((await objekte(page)).length).toBe(0);
});

test('Nur der Stift schreibt: Finger verschiebt, Stift schreibt', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await oeffneWahl(page);
  const fen = page.locator('.fenster-tafelwahl');
  await fen.locator('input[data-name="nurStift"]').check();
  expect((await seite(page)).nurStift).toBe(true);
  await fen.locator('[data-kachel="notizLiniert"]').click();
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); const { aktion } = await import(new URL('js/werkzeuge/register.js', document.baseURI).href); aktion('tafelWahl').ausfuehren(k); });
  await expect(fen).toBeHidden();
  const vor = await kamera(page);
  await zieheWelt(page, [[30, 40], [50, 60]], 'finger');
  expect((await objekte(page)).length).toBe(0);
  const nach = await kamera(page);
  expect(Math.hypot(nach.x - vor.x, nach.y - vor.y)).toBeGreaterThan(5);
  await zieheWelt(page, [[30, 40], [45, 46], [60, 40]], 'stift');
  expect((await objekte(page)).map((o) => o.typ)).toEqual(['strich']);
});

test('Endloses Blatt: der Export nimmt alles Geschriebene, auch weit auseinander', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await zustand(page, (m) => {
    const s = m.aktuelleSeite().id;
    const stil = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
    m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'a', typ: 'strich', punkte: [0, 0, 10, 5, 20, 0], druck: [], stil } });
    m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'b', typ: 'strich', punkte: [1500, 900, 1510, 905, 1520, 900], druck: [], stil } });
  });
  const g = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { inhaltsGrenzen } = await import(new URL('js/export/png.js', document.baseURI).href);
    return inhaltsGrenzen(k.seite(), 0);
  });
  expect(g[0]).toBeLessThanOrEqual(0);
  expect(g[2]).toBeGreaterThanOrEqual(1520);
  expect(g[3]).toBeGreaterThanOrEqual(900);
});
