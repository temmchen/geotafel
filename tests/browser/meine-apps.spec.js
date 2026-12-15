// meine-apps.spec.js – F18: Fenster „Meine Apps“ mit Kacheln aus js/meine-apps.json, App im Fenster, Laser über der
// App, Knopf „Neuer Tab“. Die fremden Seiten werden im Test durch eine Platzhalterseite ersetzt (kein Netz nötig).
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler } from './hilfen.js';

const SOLL = ['fx991', 'rpn42', 'oscilloscope-virtuel', 'dephasage', 'diagramme-potentiel', 'digitaltechnik'];

async function platzhalter(page) {
  await page.context().route('https://temmchen.github.io/**', (r) => r.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: '<!doctype html><title>Platzhalter</title><body style="font:20px sans-serif"><h1 id="wo"></h1><button id="b" onclick="this.textContent=\'geklickt\'">drück mich</button><script>wo.textContent=location.pathname</script>',
  }));
}

async function zustandApps(page) {
  return page.evaluate(async () => (await import(new URL('js/panels/meine-apps.js', document.baseURI).href)).appsZustand());
}

async function oeffneFenster(page) {
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('meine-apps', {}); });
  await expect(page.locator('.fenster-meine-apps')).toBeVisible();
}

test('Meine Apps: Menüeintrag öffnet das Fenster mit allen sechs Kacheln, nichts ist abgeschnitten', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await platzhalter(page);
  await oeffne(page, '?lang=de');
  await page.locator('.gt-dauerleiste button[aria-haspopup="true"]').filter({ visible: true }).last().click();
  await page.locator('.gt-menuepunkt', { hasText: 'Meine Apps' }).click();
  const f = page.locator('.fenster-meine-apps');
  await expect(f).toBeVisible();
  await expect(f.locator('.ma-kachel')).toHaveCount(SOLL.length);
  expect((await zustandApps(page)).apps).toEqual(SOLL);
  await page.waitForTimeout(350);
  await page.screenshot({ path: info.outputPath('kacheln.png') });
  // Texte in den Kacheln laufen nicht über
  const eng = await f.locator('.ma-kachel').evaluateAll((ks) => ks.filter((k) => k.scrollWidth > k.clientWidth + 1 || k.scrollHeight > k.clientHeight + 1).map((k) => k.dataset.app));
  expect(eng).toEqual([]);
  expect(fehler).toEqual([]);
});

test('Meine Apps: jede Kachel öffnet die richtige App im Fenster; „Alle Apps“ führt zurück', async ({ page }) => {
  await platzhalter(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const f = page.locator('.fenster-meine-apps');
  for (const id of SOLL) {
    await f.locator(`.ma-kachel[data-app="${id}"]`).click();
    await expect(f.locator('.ma-rahmen')).toHaveAttribute('src', `https://temmchen.github.io/${id}/`);
    await expect(page.frameLocator('.ma-rahmen').locator('#wo')).toHaveText(`/${id}/`);
    expect((await zustandApps(page)).app).toBe(id);
    await f.locator('[data-name="zurueck"]').click();
    await expect(f.locator('.ma-kacheln')).toBeVisible();
  }
});

test('Meine Apps: ohne Laser ist die App bedienbar, mit Laser folgt ein Leuchtpunkt dem Zeiger über der App', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Zeigerbewegung ohne Drücken gibt es nur mit der Maus');
  const fehler = sammleFehler(page);
  await platzhalter(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const f = page.locator('.fenster-meine-apps');
  await f.locator('.ma-kachel[data-app="fx991"]').click();
  const innen = page.frameLocator('.ma-rahmen');
  await innen.locator('#b').click();
  await expect(innen.locator('#b')).toHaveText('geklickt');
  // Laser im Fenster einschalten
  await f.locator('[data-name="laser"]').click();
  await expect(f.locator('[data-name="laser"]')).toHaveAttribute('aria-pressed', 'true');
  const r = await f.locator('.ma-buehne').boundingBox();
  for (let i = 0; i <= 12; i++) await page.mouse.move(r.x + 40 + i * 14, r.y + 60 + i * 6);
  const z = await zustandApps(page);
  expect(z.laser).toBe(true);
  expect(z.spur).toBeGreaterThan(5);
  // roter Punkt auf der Leinwand an der letzten Zeigerstelle
  const rot = await f.locator('.ma-leinwand').evaluate((c, [x, y]) => {
    const dpr = c.width / c.clientWidth;
    const d = c.getContext('2d').getImageData(Math.round(x * dpr) + 4 * dpr, Math.round(y * dpr), 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  }, [40 + 12 * 14, 60 + 12 * 6]);
  expect(rot[0]).toBeGreaterThan(180);
  expect(rot[3]).toBeGreaterThan(100);
  await page.screenshot({ path: info.outputPath('laser.png') });
  // die Spur verblasst von selbst
  await page.waitForTimeout(1300);
  expect((await zustandApps(page)).spur).toBeLessThanOrEqual(1);
  // Laser aus: die App ist wieder bedienbar
  await f.locator('[data-name="laser"]').click();
  await expect(f.locator('.ma-schicht')).toBeHidden();
  // das Werkzeug Laser der Tafel schaltet die Schicht ebenfalls ein
  await page.evaluate(async () => { const m = await import(new URL('js/zustand.js', document.baseURI).href); m.setzeWerkzeug('laser'); });
  await expect(f.locator('.ma-schicht')).toBeVisible();
  expect(fehler).toEqual([]);
});

test('Meine Apps: „Neuer Tab“ öffnet die App in einem neuen Tab; der Rechner öffnet den fx-991-Trainer im Fenster', async ({ page, context }) => {
  await platzhalter(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const f = page.locator('.fenster-meine-apps');
  await f.locator('.ma-kachel[data-app="digitaltechnik"]').click();
  const [neu] = await Promise.all([context.waitForEvent('page'), f.locator('[data-name="tab"]').click()]);
  await neu.waitForLoadState();
  expect(neu.url()).toBe('https://temmchen.github.io/digitaltechnik/');
  await neu.close();
  await f.locator('[data-name="zurueck"]').click();
  await page.keyboard.press('Escape');
  // Rechner → Trainer
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); const r = await import(new URL('js/werkzeuge/register.js', document.baseURI).href); r.aktion('rechner').ausfuehren(k); });
  await page.locator('[data-name="trainer"]').filter({ visible: true }).first().click();
  await expect(f.locator('.ma-rahmen')).toHaveAttribute('src', 'https://temmchen.github.io/fx991/');
});

test('Meine Apps: Liste lässt nur eigene, öffentliche Adressen zu', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const aus = await page.evaluate(async () => {
    const m = await import(new URL('js/panels/meine-apps.js', document.baseURI).href);
    return m.pruefeListe({ apps: [
      { id: 'gut', name: 'Gut', url: 'https://temmchen.github.io/gut/' },
      { id: 'fremd', name: 'Fremd', url: 'https://example.org/' },
      { id: 'trick', name: 'Trick', url: 'https://temmchen.github.io.example.org/' },
      { id: 'gut', name: 'Doppelt', url: 'https://temmchen.github.io/doppelt/' },
      { id: 'leer', name: ' ', url: 'https://temmchen.github.io/leer/' },
      { id: 'skript', name: 'Skript', url: 'javascript:alert(1)' },
    ] }).map((a) => a.id);
  });
  expect(aus).toEqual(['gut']);
});
