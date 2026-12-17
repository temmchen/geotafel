// start-gesperrt.spec.js – die Tafel startet auch auf einem PC mit gesperrtem Seitenspeicher (alle Cookies blockiert,
// Schul- und Firmenrechner, privates Fenster) und bei einer Datenbank, die nicht antwortet; scheitert der Start
// wirklich, zeigt die Startseite einen Hinweis statt einer leeren Seite.
import { test, expect } from '@playwright/test';
import { zieheWelt, objekte, sammleFehler } from './hilfen.js';

const SPERREN = {
  'localStorage wirft': () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
  },
  'aller Speicher gesperrt': () => {
    const wirf = { get() { throw new DOMException('denied', 'SecurityError'); } };
    for (const n of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) Object.defineProperty(window, n, wirf);
    Object.defineProperty(navigator, 'serviceWorker', wirf);
    Object.defineProperty(navigator, 'storage', wirf);
  },
  'Datenbank antwortet nicht': () => { IDBFactory.prototype.open = function () { return {}; }; },
};

for (const [name, sperre] of Object.entries(SPERREN)) {
  test(`Start: ${name} – die Tafel läuft trotzdem`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await page.addInitScript(sperre);
    await page.goto('./?lang=de');
    await page.waitForFunction(() => window.geotafelBereit === true, null, { timeout: 15000 });
    await zieheWelt(page, [[40, 40], [60, 50], [80, 40]], 'maus');
    expect((await objekte(page)).length).toBe(1);
    await expect(page.locator('#starthilfe')).toHaveCount(0);
    expect(fehler).toEqual([]);
  });
}

test('Start scheitert (app.js nicht ladbar): Hinweis statt leerer Seite, mit Knopf „Neu laden“', async ({ page }) => {
  await page.route('**/js/app.js', (r) => r.abort());
  await page.goto('./?lang=de');
  const hilfe = page.locator('#starthilfe');
  await expect(hilfe).toBeVisible({ timeout: 15000 });
  await expect(hilfe).toContainText('aktuellen Browser');
  await expect(hilfe.getByRole('button')).toBeVisible();
});

test('Normaler Start: kein Hinweis', async ({ page }) => {
  await page.goto('./?lang=de');
  await page.waitForFunction(() => window.geotafelBereit === true);
  await page.waitForTimeout(600);
  await expect(page.locator('#starthilfe')).toHaveCount(0);
});
