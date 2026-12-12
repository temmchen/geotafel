// pdfimport.spec.js – PDF-Arbeitsblätter importieren (F16): Aktion „PDF importieren“ über die Dateiauswahl und
// Ziehen einer PDF auf die Tafel; jede Seite eine neue Tafelseite mit gesperrtem Blatt (A4 = 210 × 297 mm, Querformat
// 297 × 210 mm, 200 dpi); ein Rückgängig-Schritt; darauf schreiben; Datei speichern/öffnen und PNG-Export; Fehlermeldung
// bei beschädigter und passwortgeschützter PDF; Rückfrage bei vielen Seiten und Abbrechen; Stick-Fassung (nur mit
// GEOTAFEL_STICK, siehe unten). Test-PDFs: tests/browser/daten (erzeuge-pdf.mjs).
import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { oeffne, ziehe, ort, sammleFehler, objekte } from './hilfen.js';
import { pdf, seite1 } from './daten/erzeuge-pdf.mjs';
import { fotoOrdner } from './fotos.js';

const DATEN = fileURLToPath(new URL('./daten/', import.meta.url));
const FOTOS = fotoOrdner('pdfimport');
mkdirSync(FOTOS, { recursive: true });

const pdfDatei = (name) => ({ name, mimeType: 'application/pdf', buffer: readFileSync(DATEN + name) });

async function start(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await page.evaluate(async () => {
    const imp = (p) => import(new URL(p, document.baseURI).href);
    window.__k = (await imp('js/app.js')).k;
    window.__imp = imp;
  });
}

/// Aktion „PDF importieren“ auslösen und die Datei(en) im Dateidialog wählen
async function importiere(page, dateien) {
  const wahl = page.waitForEvent('filechooser');
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('pdfImport').ausfuehren(window.__k);
  });
  await (await wahl).setFiles(dateien);
}

const seiten = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__k.zustand.dok.seiten)));
const anzahl = (page) => page.evaluate(() => window.__k.zustand.dok.seiten.length);
const meldungen = (page) => page.locator('.meldung-text').allTextContents();
const warteAufSeiten = (page, n) => page.waitForFunction((x) => window.__k.zustand.dok.seiten.length === x, n, { timeout: 20000 });

test('PDF importieren: zwei Seiten, gesperrte Blätter in Originalgröße, ein Rückgängig-Schritt', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  expect(await anzahl(page)).toBe(1);
  await importiere(page, pdfDatei('arbeitsblatt-2seiten.pdf'));
  await warteAufSeiten(page, 2);

  const s = await seiten(page);
  // die leere Startseite wird ersetzt; das erste Blatt ist geöffnet
  const b1 = s[0].objekte, b2 = s[1].objekte;
  expect(b1).toHaveLength(1);
  expect(b1[0]).toMatchObject({ typ: 'bild', gesperrt: true, x: 0, y: 0, b: 210, h: 297 });
  expect(b2[0]).toMatchObject({ typ: 'bild', gesperrt: true, x: 0, y: 0, b: 297, h: 210 });
  expect(s[0].papier).toBe('leer');
  expect(s[0].name).toBe('arbeitsblatt-2seiten (1/2)');
  expect(s[1].name).toBe('arbeitsblatt-2seiten (2/2)');
  expect(await page.evaluate(() => window.__k.zustand.seitenIndex)).toBe(0);

  // 200 dpi: 595 × 842 pt = 1653 × 2339 Pixel (A4 genau wären 1654 × 2339), Querformat 2339 × 1653
  const masse = await page.evaluate(async ([q1, q2]) => {
    const m = await window.__imp('js/speicher/bilder.js');
    const a = await m.lade(q1), b = await m.lade(q2);
    return [[a.naturalWidth, a.naturalHeight], [b.naturalWidth, b.naturalHeight]];
  }, [b1[0].quelle, b2[0].quelle]);
  expect(masse).toEqual([[1653, 2339], [2339, 1653]]);

  // Fortschrittsfenster ist wieder zu, Erfolgsmeldung da
  await expect(page.locator('.pdfimport-fenster')).toBeHidden();
  expect((await meldungen(page)).some((t) => /2 Seiten importiert/.test(t))).toBe(true);

  // das Blatt ist sichtbar: auf der Tafel gibt es rote Tinte (Rechteck des Arbeitsblatts)
  await page.waitForTimeout(400);
  const rot = await page.evaluate(() => {
    const cs = Array.from(document.querySelectorAll('#flaeche canvas'));
    for (const c of cs) {
      const x = c.getContext('2d');
      const d = x.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 90 && d[i + 3] > 200) return true;
    }
    return false;
  });
  expect(rot).toBe(true);
  await page.screenshot({ path: `${FOTOS}/blatt-${info.project.name}.png` });

  // darauf schreiben: ein Strich auf dem gesperrten Blatt, das Blatt bleibt unverändert
  const [x0, y0] = await ort(page, 40, 150);
  const [x1, y1] = await ort(page, 120, 160);
  await page.evaluate(() => window.__k.setzeWerkzeug('stift'));
  await ziehe(page, [[x0, y0], [(x0 + x1) / 2, y0 + 12], [x1, y1]], 'maus');
  const lis = await objekte(page);
  expect(lis.filter((o) => o.typ === 'strich')).toHaveLength(1);
  expect(lis.find((o) => o.typ === 'bild')).toMatchObject({ gesperrt: true, x: 0, y: 0, b: 210, h: 297 });

  // Datei speichern → öffnen: Blätter samt Bilddaten kommen zurück
  const rund = await page.evaluate(async () => {
    const f = await window.__imp('js/modell/format.js');
    const text = f.alsDatei(window.__k.zustand.dok);
    const dok = f.ausDatei(text);
    const d = dok.dok || dok;
    return { seiten: d.seiten.length, bilder: Object.keys(JSON.parse(text).bilder || {}).length };
  });
  expect(rund).toEqual({ seiten: 2, bilder: 2 });

  // PNG-Export der Seite enthält das Blatt (hohe Auflösung, nicht leer)
  const png = await page.evaluate(async () => {
    const m = await window.__imp('js/export/png.js');
    const r = await m.pngErzeugen(window.__k, { art: 'seite', faktor: 1 });
    const blob = r.blob || r;
    return { groesse: blob.size, typ: blob.type };
  });
  expect(png.typ).toBe('image/png');
  expect(png.groesse).toBeGreaterThan(5000);

  // EIN Rückgängig nimmt beide importierten Seiten zurück (die leere Startseite kehrt zurück), Wiederholen bringt sie wieder
  await page.evaluate(() => window.__k.setzeAuswahl([]));
  await page.evaluate(() => window.__k.rueckgaengig());   // der Strich
  await page.evaluate(() => window.__k.rueckgaengig());   // der Import
  expect(await anzahl(page)).toBe(1);
  expect((await seiten(page))[0].objekte).toHaveLength(0);
  await page.evaluate(() => window.__k.wiederholen());
  expect(await anzahl(page)).toBe(2);
  expect(fehler).toEqual([]);
});

test('PDF auf die Tafel ziehen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  const d = pdfDatei('arbeitsblatt-2seiten.pdf');
  await page.evaluate(({ b64, name }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], name, { type: 'application/pdf' }));
    const el = document.getElementById('flaeche');
    const r = el.getBoundingClientRect();
    const opt = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 100, clientY: r.top + 100 };
    el.dispatchEvent(new DragEvent('dragover', opt));
    el.dispatchEvent(new DragEvent('drop', opt));
  }, { b64: d.buffer.toString('base64'), name: d.name });
  await warteAufSeiten(page, 2);
  const s = await seiten(page);
  expect(s[0].objekte[0]).toMatchObject({ typ: 'bild', gesperrt: true, b: 210, h: 297 });
  expect(fehler).toEqual([]);
});

test('beschädigte und passwortgeschützte PDF: freundliche Meldung, nichts eingefügt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  await importiere(page, pdfDatei('kaputt.pdf'));
  await expect(page.locator('.meldung-text', { hasText: 'lässt sich nicht lesen' })).toBeVisible({ timeout: 15000 });
  expect(await anzahl(page)).toBe(1);
  await expect(page.locator('.pdfimport-fenster')).toBeHidden();

  await importiere(page, pdfDatei('passwort.pdf'));
  await expect(page.locator('.meldung-text', { hasText: 'mit einem Passwort geschützt' })).toBeVisible({ timeout: 15000 });
  expect(await anzahl(page)).toBe(1);
  await expect(page.locator('.pdfimport-fenster')).toBeHidden();
  // danach geht ein Import wieder (kein hängengebliebener Zustand)
  await importiere(page, pdfDatei('arbeitsblatt-2seiten.pdf'));
  await warteAufSeiten(page, 2);
  // Fehler beim Laden der Datei sind erwartet (pdf.js meldet beschädigte Dateien als Warnung), aber keine Ausnahme
  expect(fehler.filter((f) => !/Invalid PDF|password|Password|Failed to load resource/i.test(f))).toEqual([]);
});

test('viele Seiten: Rückfrage, Abbrechen mitten im Import, nichts eingefügt', async ({ page }) => {
  await start(page);
  const viele = Buffer.from(pdf(Array.from({ length: 150 }, () => ({ b: 595, h: 842, inhalt: seite1.inhalt }))));
  await importiere(page, { name: 'viele.pdf', mimeType: 'application/pdf', buffer: viele });
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('150 Seiten', { timeout: 15000 });
  await dialog.getByRole('button', { name: 'Alle importieren' }).click();
  const fenster = page.locator('.pdfimport-fenster');
  await expect(fenster).toBeVisible();
  await expect(fenster.locator('.pdfimport-text')).toContainText(/Seite \d+ von 150/);
  await page.screenshot({ path: `${FOTOS}/fortschritt.png` });
  await fenster.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('.meldung-text', { hasText: 'Import abgebrochen' })).toBeVisible({ timeout: 15000 });
  await expect(fenster).toBeHidden();
  expect(await anzahl(page)).toBe(1);
  // nach dem Abbruch ist ein neuer Import möglich
  await importiere(page, pdfDatei('arbeitsblatt-2seiten.pdf'));
  await warteAufSeiten(page, 2);
});

test('Aktion „PDF importieren“ steht in der Werkzeugleiste, Texte in drei Sprachen', async ({ page }) => {
  for (const [sprache, name] of [['de', 'PDF importieren'], ['fr', 'Importer un PDF'], ['en', 'Import PDF']]) {
    await start(page, '?lang=' + sprache);
    const gruppe = await page.evaluate(() => window.__k.t('gruppe.einfuegen'));
    // schmale Leisten fassen die Gruppe in einen Aufklapper (breite zeigen die Knöpfe gleich)
    const gruppenKnopf = page.locator('.gt-gruppe').filter({ hasText: gruppe }).first();
    if (await gruppenKnopf.count()) await gruppenKnopf.click();
    const knopf = page.getByRole('button', { name, exact: true });
    await expect(knopf).toBeVisible();
    await expect(knopf).toContainText(name);
    await expect(knopf.locator('svg')).toHaveCount(1);
  }
});

// Stick-Fassung: nur mit einer frisch gebauten Datei (node werkzeug/stick.mjs, dann GEOTAFEL_STICK=<Pfad>)
test('Stick-Fassung: freundlich „im Stick nicht verfügbar“', async ({ page }) => {
  test.skip(!process.env.GEOTAFEL_STICK, 'nur mit GEOTAFEL_STICK (frisch gebaute Stick-Datei)');
  const fehler = sammleFehler(page);
  await page.goto(pathToFileURL(process.env.GEOTAFEL_STICK).href + '?lang=de');
  await page.waitForFunction(() => window.geotafelBereit === true);
  // Aktion in der Stick-Fassung: ohne Importmodul erreichbar über die Gruppe „Einfügen“ der Leiste
  const gruppe = await page.evaluate(() => (window.__k ? window.__k.t('gruppe.einfuegen') : 'Einfügen'));
  await page.locator('.gt-gruppe').filter({ hasText: gruppe }).first().click();
  await page.getByRole('button', { name: 'PDF importieren', exact: true }).click();
  await expect(page.locator('.meldung-text', { hasText: 'Im Stick nicht verfügbar' })).toBeVisible();
  expect(fehler).toEqual([]);
});

test('Seite mit Inhalt bleibt: die Blätter kommen dahinter', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [x0, y0] = await ort(page, 40, 150);
  const [x1, y1] = await ort(page, 120, 160);
  await page.evaluate(() => window.__k.setzeWerkzeug('stift'));
  await ziehe(page, [[x0, y0], [x1, y1]], 'maus');
  await importiere(page, pdfDatei('arbeitsblatt-2seiten.pdf'));
  await warteAufSeiten(page, 3);
  const s = await seiten(page);
  expect(s[0].objekte.filter((o) => o.typ === 'strich')).toHaveLength(1);
  expect(s[1].name).toBe('arbeitsblatt-2seiten (1/2)');
  expect(await page.evaluate(() => window.__k.zustand.seitenIndex)).toBe(1);
  expect(fehler).toEqual([]);
});
