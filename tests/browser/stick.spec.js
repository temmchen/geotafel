// stick.spec.js – Stick-Fassung (stick/Geotafel.html über file://, ohne Webserver) und „Tafel als Datei sichern /
// öffnen“ in beiden Fassungen. Nur Projekte mac (Chromium), safari (WebKit) und firefox.
// Erzeugen vorher: node werkzeug/stick.mjs --schreiben. Andere Datei: GEOTAFEL_STICK=/pfad/Geotafel.html
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { oeffne, ziehe, mitte, sammleFehler } from './hilfen.js';

const STICK = process.env.GEOTAFEL_STICK || fileURLToPath(new URL('../../stick/Geotafel.html', import.meta.url));
const stickUrl = (suche = '') => pathToFileURL(STICK).href + suche;

test.beforeEach(({}, info) => {
  test.skip(!['mac', 'safari', 'firefox'].includes(info.project.name), 'nur Projekte mac, safari und firefox');
});

/// öffnet die Stick-Fassung (jeder Test hat einen frischen Browserkontext, also leeren Speicher)
/// Menüpunkt (Datei-Befehle stehen nur im Menü, nicht in der Werkzeugleiste)
async function menuePunkt(page, name) {
  const b = page.getByRole('button', { name, exact: true }).filter({ visible: true });
  if (!(await b.count())) await page.getByRole('button', { name: 'Menü', exact: true }).filter({ visible: true }).first().click();
  return page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
}

async function oeffneStick(page, suche = '?lang=de') {
  await page.goto(stickUrl(suche));
  await page.waitForFunction(() => window.geotafelBereit === true);
}

/// Namensraum eines Moduls – Stick: aus dem Bündel, Internet-Fassung: über import()
async function imModul(page, id, fn, arg) {
  return page.evaluate(async ({ id: m, quelle, arg: a }) => {
    const ns = window.geotafelModule ? window.geotafelModule[m] : await import(new URL(m, document.baseURI).href);
    return (new Function('m', 'arg', `return (${quelle})(m, arg)`))(ns, a);
  }, { id, quelle: fn.toString(), arg });
}

const objektZahl = (page) => imModul(page, 'js/zustand.js', (m) => m.aktuelleSeite().objekte.length);
const seitenJson = (page) => imModul(page, 'js/zustand.js', (m) => JSON.stringify(m.zustand.dok.seiten.map(({ ansicht, ...s }) => s)));

async function strich(page, dy = 0) {
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy + dy], [cx, cy + 30 + dy], [cx + 60, cy + dy]], 'maus');
}

/// Dateiauswahl der Browser abschalten (Weg von Firefox und Safari: Herunterladen und Dateifeld)
async function ohneDateiauswahl(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true });
  });
}

/// nachgebaute Dateiauswahl mit beschreibbarer Datei (Weg von Edge und Chrome); window.__datei hält den Inhalt
async function mitDateiauswahl(page) {
  await page.addInitScript(() => {
    const d = { inhalt: null, schreibvorgaenge: 0, kaputt: false, name: 'Test.geotafel' };
    window.__datei = d;
    const griff = {
      kind: 'file',
      get name() { return d.name; },
      async queryPermission() { return 'granted'; },
      async requestPermission() { return 'granted'; },
      async getFile() { return new File([d.inhalt || ''], d.name); },
      async createWritable() {
        if (d.kaputt) throw new DOMException('Gerät nicht bereit', 'NotFoundError');
        let puffer = '';
        return {
          async write(x) { puffer += typeof x === 'string' ? x : await new Blob([x]).text(); },
          async close() { d.inhalt = puffer; d.schreibvorgaenge++; },
          async abort() {},
        };
      },
    };
    Object.defineProperty(window, 'showSaveFilePicker', { value: async () => griff, configurable: true });
    Object.defineProperty(window, 'showOpenFilePicker', { value: async () => [griff], configurable: true });
  });
}

/// prüft eine heruntergeladene Datei mit ausDatei gegen die Seiten der Tafel
async function pruefeDatei(page, text) {
  return imModul(page, 'js/modell/format.js', (m, t) => {
    const d = m.ausDatei(t);
    return JSON.stringify(d.seiten.map(({ ansicht, ...s }) => s));
  }, text);
}

// MARK: Stick-Fassung

test('Stick: startet ohne Fehler, ohne Service Worker, mit einmaligem Hinweis', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffneStick(page);
  expect(page.url().startsWith('file:')).toBe(true);
  expect(await page.evaluate(() => document.querySelectorAll('script[type="module"], link[rel="manifest"]').length)).toBe(0);
  const hinweis = page.getByText('Diese Tafel speichert im Browser dieses Rechners', { exact: false });
  await expect(hinweis).toBeVisible();
  expect(await page.evaluate(async () => !('serviceWorker' in navigator) || !(await navigator.serviceWorker.getRegistrations().catch(() => [])).length)).toBe(true);
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  await page.waitForTimeout(300);
  await expect(hinweis).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test('Stick: Strich bleibt nach dem Neuladen erhalten (IndexedDB)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffneStick(page);
  // hier zählt das Weiterarbeiten an der letzten Tafel; die Vorgabe „Immer mit leerer Tafel starten“ ist dafür aus
  await imModul(page, 'js/zustand.js', (m) => m.setzeEinstellung('startLeer', false));
  await strich(page);
  expect(await objektZahl(page)).toBe(1);
  await imModul(page, 'js/speicher/autospeichern.js', (m) => m.sofort());
  const vorher = await seitenJson(page);
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(await objektZahl(page)).toBe(1);
  expect(await seitenJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

for (const [lang, sichern, oeffnen] of [
  ['fr', 'Enregistrer le tableau dans un fichier …', 'Ouvrir un fichier de tableau …'],
  ['en', 'Save board as file …', 'Open board file …'],
]) {
  test(`Stick: Sprache ${lang} über ?lang=`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffneStick(page, '?lang=' + lang);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
    // Datei-Befehle stehen im Menü (der Menüknopf heißt in fr und en „Menu“)
    await page.getByRole('button', { name: 'Menu', exact: true }).filter({ visible: true }).first().click();
    await expect(page.getByRole('button', { name: sichern, exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: oeffnen, exact: true }).filter({ visible: true }).first()).toBeVisible();
    expect(fehler).toEqual([]);
  });
}

test('Stick: Menü zeigt Sichern und Öffnen, „Handy koppeln“ ist nicht da', async ({ page }) => {
  await oeffneStick(page);
  await page.getByRole('button', { name: 'Menü', exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: 'Tafel als Datei sichern …', exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tafel-Datei öffnen …', exact: true }).filter({ visible: true }).first()).toBeVisible();
  expect(await page.getByRole('button', { name: 'Handy koppeln', exact: true }).filter({ visible: true }).count()).toBe(0);
});

test('Stick: Sichern als Download liefert eine lesbare Datei mit demselben Inhalt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await ohneDateiauswahl(page);
  await oeffneStick(page);
  await strich(page);
  await strich(page, 40);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (await menuePunkt(page, 'Tafel als Datei sichern …')).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.geotafel$/);
  const text = readFileSync(await download.path(), 'utf8');
  expect(await pruefeDatei(page, text)).toBe(await seitenJson(page));
  expect(JSON.parse(text).app).toBe('geotafel');
  expect(fehler).toEqual([]);
});

test('Stick: Tafel-Datei über das Dateifeld öffnen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await ohneDateiauswahl(page);
  await oeffneStick(page);
  // Datei mit einem Strich vorbereiten (aus der laufenden App), dann eine leere Tafel daneben
  await strich(page);
  const datei = await imModul(page, 'js/modell/format.js', (m) => m.alsDatei(window.geotafelModule['js/zustand.js'].zustand.dok));
  const erwartet = await pruefeDatei(page, datei);
  await imModul(page, 'js/speicher/autospeichern.js', (m) => m.neueTafel(window.geotafelModule['js/app.js'].k));
  expect(await objektZahl(page)).toBe(0);

  const [wahl] = await Promise.all([
    page.waitForEvent('filechooser'),
    (await menuePunkt(page, 'Tafel-Datei öffnen …')).click(),
  ]);
  await wahl.setFiles({ name: 'Mitgebracht.geotafel', mimeType: 'application/octet-stream', buffer: Buffer.from(datei) });
  await page.waitForFunction(() => window.geotafelModule['js/zustand.js'].zustand.dok.titel === 'Mitgebracht');
  expect(await objektZahl(page)).toBe(1);
  expect(await seitenJson(page)).toBe(erwartet);
  const tafeln = await imModul(page, 'js/speicher/indexeddb.js', async (m) => (await m.liste()).filter((e) => !e.geloescht).length);
  expect(tafeln).toBe(3);
  expect(fehler).toEqual([]);
});

test('Stick: mit Dateiauswahl wird jede Änderung in dieselbe Datei gesichert, Fehler werden gemeldet', async ({ page }) => {
  await mitDateiauswahl(page);
  await oeffneStick(page);
  await strich(page);
  await (await menuePunkt(page, 'Tafel als Datei sichern …')).click();
  const anzeige = page.locator('.datei-anzeige');
  await expect(anzeige).toHaveText(/^gesichert in Test\.geotafel · \d\d:\d\d$/);
  expect(await pruefeDatei(page, await page.evaluate(() => window.__datei.inhalt))).toBe(await seitenJson(page));
  const n = await page.evaluate(() => window.__datei.schreibvorgaenge);

  // weitere Änderung: nach etwa 2 s automatisch in dieselbe Datei
  await strich(page, 40);
  await page.waitForFunction((alt) => window.__datei.schreibvorgaenge > alt, n, { timeout: 5000 });
  expect(await pruefeDatei(page, await page.evaluate(() => window.__datei.inhalt))).toBe(await seitenJson(page));

  // Stick abgezogen: deutliche Meldung, Anzeige rot
  await page.evaluate(() => { window.__datei.kaputt = true; });
  await strich(page, 80);
  await expect(page.getByText('konnte nicht in „Test.geotafel“ gesichert werden', { exact: false })).toBeVisible({ timeout: 5000 });
  await expect(anzeige).toHaveAttribute('data-art', 'fehler');
  // wieder eingesteckt: die nächste Änderung sichert alles
  await page.evaluate(() => { window.__datei.kaputt = false; });
  await strich(page, 120);
  await expect(anzeige).toHaveAttribute('data-art', 'gesichert', { timeout: 5000 });
  expect(await pruefeDatei(page, await page.evaluate(() => window.__datei.inhalt))).toBe(await seitenJson(page));
  expect(await objektZahl(page)).toBe(4);
});

// MARK: Internet-Fassung (http)

test('Internet: Sichern als Download und Öffnen über das Dateifeld', async ({ page }) => {
  const fehler = sammleFehler(page);
  await ohneDateiauswahl(page);
  await oeffne(page, '?lang=de');
  // kein Stick-Hinweis in der Internet-Fassung
  await expect(page.getByText('Diese Tafel speichert im Browser dieses Rechners', { exact: false })).toHaveCount(0);
  await strich(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (await menuePunkt(page, 'Tafel als Datei sichern …')).click(),
  ]);
  const text = readFileSync(await download.path(), 'utf8');
  const erwartet = await seitenJson(page);
  expect(await pruefeDatei(page, text)).toBe(erwartet);

  const [wahl] = await Promise.all([
    page.waitForEvent('filechooser'),
    (await menuePunkt(page, 'Tafel-Datei öffnen …')).click(),
  ]);
  await wahl.setFiles({ name: 'Zurueck.geotafel', mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
  await expect.poll(() => imModul(page, 'js/zustand.js', (m) => m.zustand.dok.titel)).toBe('Zurueck');
  expect(await seitenJson(page)).toBe(erwartet);
  // „Handy koppeln“ bleibt in der Internet-Fassung
  await page.getByRole('button', { name: 'Menü', exact: true }).filter({ visible: true }).first().click();
  expect(await page.getByRole('button', { name: 'Handy koppeln', exact: true }).count()).toBeGreaterThan(0);
  expect(fehler).toEqual([]);
});

test('Internet: mit Dateiauswahl geöffnete Datei wird weiter in dieselbe Datei gesichert', async ({ page }) => {
  await mitDateiauswahl(page);
  await oeffne(page, '?lang=de');
  await strich(page);
  const datei = await imModul(page, 'js/modell/format.js', async (m) => {
    const z = await import(new URL('js/zustand.js', document.baseURI).href);
    return m.alsDatei(z.zustand.dok);
  });
  await page.evaluate((t) => { window.__datei.inhalt = t; window.__datei.name = 'Vom Stick.geotafel'; }, datei);
  await (await menuePunkt(page, 'Tafel-Datei öffnen …')).click();
  await expect.poll(() => imModul(page, 'js/zustand.js', (m) => m.zustand.dok.titel)).toBe('Vom Stick');
  await expect(page.locator('.datei-anzeige')).toHaveText('sichert in Vom Stick.geotafel');
  await strich(page, 40);
  await expect(page.locator('.datei-anzeige')).toHaveAttribute('data-art', 'gesichert', { timeout: 5000 });
  expect(await pruefeDatei(page, await page.evaluate(() => window.__datei.inhalt))).toBe(await seitenJson(page));
  expect(await objektZahl(page)).toBe(2);
});

// MARK: P4 in der Stick-Fassung (Vektor, Zeiger-Vorlage, Diagramm)

const objekteStick = (page) => imModul(page, 'js/zustand.js', (m) => JSON.parse(JSON.stringify(m.aktuelleSeite().objekte)));

test('Stick: Vektor ziehen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffneStick(page);
  await imModul(page, 'js/zustand.js', (m) => m.setzeWerkzeug('vektor'));
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 60, cy], [cx, cy - 20], [cx + 60, cy - 40]], 'maus');
  const v = (await objekteStick(page)).filter((o) => o.typ === 'vektor');
  expect(v).toHaveLength(1);
  expect(v[0].name).toBe('a');
  expect(fehler).toEqual([]);
});

test('Stick: Zeiger-Vorlage RLC einfügen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffneStick(page);
  await imModul(page, 'js/panels/zeiger-vorlagen.js', (m) => m.oeffneZeigerVorlagen(window.geotafelModule['js/app.js'].k, { vorlage: 'rlc_reihe' }));
  await page.locator('.gt-zd-vorlagen').getByRole('button', { name: 'Einfügen', exact: true }).click();
  await expect.poll(async () => (await objekteStick(page)).filter((o) => o.typ === 'zeiger').length).toBeGreaterThan(2);
  expect(fehler).toEqual([]);
});

test('Stick: Diagramm anlegen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffneStick(page);
  await imModul(page, 'js/zustand.js', (m) => m.setzeWerkzeug('diagramm'));
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 150, cy - 100], [cx, cy], [cx + 150, cy + 80]], 'maus');
  await expect.poll(async () => (await objekteStick(page)).filter((o) => o.typ === 'diagramm').length).toBe(1);
  expect(fehler).toEqual([]);
});
