// offline.spec.js – nach dem ersten Laden ist der Service Worker aktiv; ohne Netz startet die App neu und zeigt
// die gespeicherte Tafel. Nur Projekt mac (Service Worker in dieser Datei erlaubt).
import { test, expect } from '@playwright/test';
import { oeffne, ziehe, mitte, dokJson, sammleFehler, warteGespeichert } from './hilfen.js';

test.use({ serviceWorkers: 'allow' });

test('offline: Neuladen ohne Netz startet die App mit der gespeicherten Tafel', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mac', 'nur Projekt mac');
  await oeffne(page, '?lang=de');
  // warten, bis der Service Worker aktiv ist und die Seite steuert
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true && !!navigator.serviceWorker.controller);
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy], [cx, cy + 30], [cx + 60, cy]], 'maus');
  expect(await warteGespeichert(page)).toBe(true);
  const vorher = await dokJson(page);

  await context.setOffline(true);
  const fehler = sammleFehler(page);
  const fehlend = [];
  page.on('requestfailed', (r) => fehlend.push(r.url().replace(/^https?:\/\/[^/]+\//, '')));
  await page.reload();
  const bereit = await page.waitForFunction(() => window.geotafelBereit === true, null, { timeout: 8000 }).then(() => true, () => false);
  expect(fehlend, 'Dateien, die offline fehlen (nicht im Service Worker vorgeladen)').toEqual([]);
  expect(bereit, 'App startet offline').toBe(true);
  const nachher = await dokJson(page);
  const ohne = (j) => JSON.stringify(JSON.parse(j).seiten.map(({ ansicht, ...s }) => s));
  expect(ohne(nachher)).toBe(ohne(vorher));
  // Leisten sind gestaltet (Stylesheet geladen): Knöpfe mindestens 48 px hoch
  const h = await page.getByRole('button', { name: 'Rückgängig', exact: true }).first().evaluate((b) => b.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(47.5);
  expect(fehler).toEqual([]);
  await context.setOffline(false);
});

test('offline nach dem allerersten Öffnen (ohne zweites Laden mit Netz)', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'mac', 'nur Projekt mac');
  await oeffne(page, '?lang=de');
  // nur warten, bis der Service Worker installiert und aktiv ist – die erste Seite wird von ihm nicht gesteuert
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // jede Datei, die die App geladen hat, muss im Zwischenspeicher des Service Workers liegen
  // (der Browser-Cache würde offline sonst einspringen und eine Lücke verdecken)
  const nichtVorgeladen = await page.evaluate(async () => {
    const namen = (await caches.keys()).filter((n) => n.startsWith('geotafel-'));
    const cache = await caches.open(namen[namen.length - 1]);
    const urls = performance.getEntriesByType('resource').map((e) => e.name)
      .filter((u) => u.startsWith(location.origin) && !u.includes('/sw.js'));
    const fehlt = [];
    for (const u of new Set(urls)) if (!(await cache.match(u, { ignoreSearch: true }))) fehlt.push(u.slice(location.origin.length + 1));
    return fehlt.sort();
  });
  expect.soft(nichtVorgeladen, 'geladene Dateien, die sw.js nicht vorlädt').toEqual([]);
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy], [cx + 60, cy]], 'maus');
  expect(await warteGespeichert(page)).toBe(true);
  const vorher = await dokJson(page);
  await context.setOffline(true);
  const fehlend = [];
  page.on('requestfailed', (r) => fehlend.push(r.url().replace(/^https?:\/\/[^/]+\//, '')));
  await page.reload();
  const bereit = await page.waitForFunction(() => window.geotafelBereit === true, null, { timeout: 8000 }).then(() => true, () => false);
  expect(fehlend, 'Dateien, die offline fehlen (nicht im Service Worker vorgeladen)').toEqual([]);
  expect(bereit, 'App startet offline').toBe(true);
  const ohne = (j) => JSON.stringify(JSON.parse(j).seiten.map(({ ansicht, ...s }) => s));
  expect(ohne(await dokJson(page))).toBe(ohne(vorher));
  await context.setOffline(false);
});
