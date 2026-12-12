// speicher.spec.js – Autospeichern (nach spätestens 1 s), Neuladen mitten im Zeichnen, „Meine Tafeln“:
// neu, umbenennen, wechseln, löschen und wiederherstellen.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, objekte, mitte, sammleFehler, knopf, beginneZug, dokJson } from './hilfen.js';

const ohneAnsicht = (json) => JSON.stringify(JSON.parse(json).seiten.map(({ ansicht, ...s }) => s));

async function neuLaden(page) {
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
}

test('Autospeichern: nach 1,2 s neu laden → Inhalt identisch', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy - 20], [cx, cy + 20], [cx + 60, cy - 20]], 'stift', { druck: 0.6 });
  await knopf(page, 'Rot').click();
  await ziehe(page, [[cx - 60, cy + 50], [cx + 60, cy + 50]], 'maus');
  const vorher = await dokJson(page);
  await page.waitForTimeout(1200);
  // ohne Hilfe von pagehide: die Seite wird hart verworfen (neuer Tab, alter geschlossen ohne Entladen)
  const neu = await page.context().newPage();
  await page.close({ runBeforeUnload: false });
  await neu.goto('./?lang=de');
  await neu.waitForFunction(() => window.geotafelBereit === true);
  const nachher = await dokJson(neu);
  expect(ohneAnsicht(nachher)).toBe(ohneAnsicht(vorher));
  expect(JSON.parse(nachher).id).toBe(JSON.parse(vorher).id);
  expect(fehler).toEqual([]);
});

test('Neuladen mitten im Zeichnen: der vorherige Stand ist da, keine Fehler', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy], [cx + 60, cy]], 'maus');
  await page.waitForTimeout(1200);
  const vorher = await dokJson(page);
  await beginneZug(page, [[cx - 60, cy + 40], [cx - 20, cy + 50], [cx + 20, cy + 60], [cx + 60, cy + 40]], 'stift');
  await neuLaden(page);
  const fehler2 = sammleFehler(page);
  const nachher = await dokJson(page);
  expect(ohneAnsicht(nachher)).toBe(ohneAnsicht(vorher));
  // die App ist danach bedienbar
  await ziehe(page, [[cx - 60, cy - 60], [cx + 60, cy - 60]], 'finger');
  expect(await objekte(page)).toHaveLength(2);
  expect(fehler).toEqual([]);
  expect(fehler2).toEqual([]);
});

test('Meine Tafeln: neu, umbenennen, wechseln, löschen und wiederherstellen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy], [cx + 60, cy]], 'maus');
  const ersteId = await zustand(page, (m) => m.zustand.tafelId);
  await knopf(page, 'Menü').click();
  await page.getByRole('button', { name: 'Meine Tafeln', exact: true }).filter({ visible: true }).last().click();
  const f = page.getByRole('dialog', { name: 'Meine Tafeln' });
  await expect(f).toBeVisible();
  // umbenennen der aktuellen Tafel
  await f.getByRole('button', { name: 'Umbenennen' }).first().click();
  const feld = f.getByRole('textbox', { name: 'Titel der Tafel' });
  await feld.fill('Mathe 7');
  await feld.press('Enter');
  await expect(f.getByRole('button', { name: 'Öffnen: Mathe 7' })).toBeVisible();
  expect(await zustand(page, (m) => m.zustand.dok.titel)).toBe('Mathe 7');
  // neue Tafel: leer, eigene Kennung
  await f.getByRole('button', { name: 'Neue Tafel' }).click();
  await expect.poll(() => zustand(page, (m) => m.zustand.tafelId)).not.toBe(ersteId);
  expect(await objekte(page)).toHaveLength(0);
  const zweiteId = await zustand(page, (m) => m.zustand.tafelId);
  await expect(f.getByRole('listitem')).toHaveCount(2);
  // zurück zur ersten
  await f.getByRole('button', { name: 'Öffnen: Mathe 7' }).click();
  await expect.poll(() => zustand(page, (m) => m.zustand.tafelId)).toBe(ersteId);
  expect(await objekte(page)).toHaveLength(1);
  // die erste löschen → Papierkorb; geöffnet wird die zweite
  const zeile = f.getByRole('listitem').filter({ hasText: 'Mathe 7' });
  await zeile.getByRole('button', { name: 'Löschen' }).click();
  await expect.poll(() => zustand(page, (m) => m.zustand.tafelId)).toBe(zweiteId);
  await expect(f.getByText('Papierkorb (1)')).toBeVisible();
  // wiederherstellen aus dem Papierkorb
  await f.getByText('Papierkorb (1)').click();
  await f.getByRole('button', { name: 'Zurückholen' }).click();
  await expect(f.getByRole('button', { name: 'Öffnen: Mathe 7' })).toBeVisible();
  await f.getByRole('button', { name: 'Öffnen: Mathe 7' }).click();
  await expect.poll(() => zustand(page, (m) => m.zustand.tafelId)).toBe(ersteId);
  expect(await objekte(page)).toHaveLength(1);
  // nach dem Neuladen ist die zuletzt geöffnete Tafel wieder da
  await page.waitForTimeout(300);
  await neuLaden(page);
  expect(await zustand(page, (m) => m.zustand.tafelId)).toBe(ersteId);
  expect(await zustand(page, (m) => m.zustand.dok.titel)).toBe('Mathe 7');
  expect(fehler).toEqual([]);
});
