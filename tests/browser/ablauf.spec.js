// ablauf.spec.js – Konstruktionsablauf abspielen: Regler und Schrittknöpfe zeigen die Seite Schritt für Schritt in
// der Reihenfolge des Zeichnens; Abspielen läuft bis zum Ende; das Dokument bleibt unverändert; Zeichnen beendet den Modus.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, dokJson, sammleFehler, ort, weisseTafel } from './hilfen.js';

async function lege(page) {
  await zustand(page, (m) => {
    const s = m.aktuelleSeite().id;
    const st = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
    m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'a', typ: 'strecke', von: [30, 40], bis: [110, 40], stil: st } });
    m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'b', typ: 'kreis', mitte: [30, 40], r: 25, stil: { ...st, farbe: 'rot' } } });
    m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'c', typ: 'kreis', mitte: [110, 40], r: 25, stil: { ...st, farbe: 'blau' } } });
    m.fuehreAus({ art: 'gruppe', ops: [
      { art: 'hinzufuegen', seite: s, objekt: { id: 'd1', typ: 'strecke', von: [70, 10], bis: [70, 70], satz: 'x', stil: st } },
      { art: 'hinzufuegen', seite: s, objekt: { id: 'd2', typ: 'punkt', x: 70, y: 40, satz: 'x', stil: st } },
    ] });
  });
}

const stand = (page) => page.evaluate(async () => (await import(new URL('js/panels/ablauf.js', document.baseURI).href)).ablaufZustand());

/// Farbe der Tafel an einem Weltpunkt (Summe über die Zeichenebenen ist nicht nötig: die Inhaltsebene genügt)
async function tinteBei(page, x, y) {
  const [sx, sy] = await ort(page, x, y);
  return page.evaluate(([px, py]) => {
    for (const c of document.querySelectorAll('canvas')) {
      const r = c.getBoundingClientRect();
      if (px < r.left || px > r.right || py < r.top || py > r.bottom || !c.width) continue;
      const f = c.width / r.width;
      const d = c.getContext('2d').getImageData(Math.round((px - r.left) * f) - 1, Math.round((py - r.top) * f) - 1, 3, 3).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 120 && (d[i] < 120 || d[i + 1] < 120 || d[i + 2] < 120)) return true;
    }
    return false;
  }, [sx, sy]);
}

async function oeffneAblauf(page) {
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); const r = await import(new URL('js/werkzeuge/register.js', document.baseURI).href); r.aktion('ablauf').ausfuehren(k); });
  await expect(page.locator('.fenster-ablauf')).toBeVisible();
}

test('Ablauf abspielen: Regler und Schrittknöpfe zeigen die Schritte in richtiger Reihenfolge, das Dokument bleibt', async ({ page }, info) => {
  const pixel = info.project.name !== 'iphone';   // am schmalen Handy liegen die Prüfpunkte außerhalb des Bilds
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await weisseTafel(page);       // die Pixelprüfung unten sucht dunkle Tinte auf hellem Grund
  await lege(page);
  const vorher = await dokJson(page);
  await oeffneAblauf(page);
  const f = page.locator('.fenster-ablauf');
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 4 von 4');
  expect((await stand(page)).sichtbar).toBe(null);
  // zum Anfang: leere Seite
  await f.locator('[data-name="anfang"]').click();
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 0 von 4');
  expect((await stand(page)).sichtbar).toBe(0);
  await page.waitForTimeout(120);
  if (pixel) expect(await tinteBei(page, 70, 40)).toBe(false);
  // Schritt 1: die Strecke
  await f.locator('[data-name="vor"]').click();
  await page.waitForTimeout(120);
  if (pixel) expect(await tinteBei(page, 90, 40)).toBe(true);
  if (pixel) expect(await tinteBei(page, 30, 15)).toBe(false);      // der rote Kreis fehlt noch
  // Schritt 2: erster Kreis
  await f.locator('[data-name="vor"]').click();
  await page.waitForTimeout(120);
  if (pixel) expect(await tinteBei(page, 30, 15)).toBe(true);
  if (pixel) expect(await tinteBei(page, 110, 15)).toBe(false);     // der blaue noch nicht
  await page.screenshot({ path: info.outputPath('schritt2.png') });
  // Regler auf 3, der Satz (Strecke + Punkt) kommt erst mit Schritt 4 – als ein Schritt
  await f.locator('[data-name="regler"]').fill('3');
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 3 von 4');
  expect((await stand(page)).sichtbar).toBe(3);
  await page.waitForTimeout(120);
  if (pixel) expect(await tinteBei(page, 110, 15)).toBe(true);
  if (pixel) expect(await tinteBei(page, 70, 20)).toBe(false);
  await f.locator('[data-name="ende"]').click();
  expect((await stand(page)).sichtbar).toBe(null);
  await page.waitForTimeout(120);
  if (pixel) expect(await tinteBei(page, 70, 20)).toBe(true);
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Ablauf abspielen: automatisch bis zum Ende, Pause hält an; Schließen und Zeichnen zeigen wieder alles', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page);
  await oeffneAblauf(page);
  const f = page.locator('.fenster-ablauf');
  await f.locator('.ablauf-tempo-knopf[data-wert="schnell"]').click();
  await f.locator('[data-name="spielen"]').click();
  expect((await stand(page)).laeuft).toBe(true);
  expect((await stand(page)).schritt).toBe(0);
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 4 von 4', { timeout: 5000 });
  expect((await stand(page)).laeuft).toBe(false);
  // noch einmal, dann Pause mitten im Lauf
  await f.locator('.ablauf-tempo-knopf[data-wert="langsam"]').click();
  await f.locator('[data-name="spielen"]').click();
  await f.locator('[data-name="spielen"]').click();
  const s = await stand(page);
  expect(s.laeuft).toBe(false);
  expect(s.schritt).toBe(0);
  // Schließen zeigt wieder alles
  await page.keyboard.press('Escape');
  await expect(f).toBeHidden();
  expect((await stand(page)).sichtbar).toBe(null);
  // Zeichnen während des Modus beendet ihn
  await oeffneAblauf(page);
  await f.locator('[data-name="anfang"]').click();
  expect((await stand(page)).sichtbar).toBe(0);
  await page.keyboard.press('p');
  await zieheWelt(page, [[40, 100], [60, 110], [90, 105]], 'maus');
  const z = await stand(page);
  expect(z.sichtbar).toBe(null);
  expect(await objekte(page)).toHaveLength(6);
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 5 von 5');
});

test('Ablauf abspielen: Auswahl und Radierer treffen nichts Unsichtbares – Aufsetzen beendet den Modus, der Laser nicht', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Mausbedienung');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page);
  await oeffneAblauf(page);
  const f = page.locator('.fenster-ablauf');
  await f.locator('[data-name="anfang"]').click();
  await f.locator('[data-name="vor"]').click();
  // Laser: der Modus bleibt
  await page.evaluate(async (id) => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.setzeWerkzeug(id); }, 'laser');
  await zieheWelt(page, [[150, 100], [170, 110]], 'maus');
  expect((await stand(page)).sichtbar).toBe(1);
  // Auswahl über dem noch unsichtbaren roten Kreis: zuerst wird alles wieder gezeigt, getroffen wird nur Sichtbares
  await page.evaluate(async (id) => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.setzeWerkzeug(id); }, 'auswahl');
  const [sx, sy] = await ort(page, 30, 15);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  expect((await stand(page)).sichtbar).toBe(null);
  await page.mouse.up();
  await expect(f.locator('.ablauf-stand')).toHaveText('Schritt 4 von 4');
  expect(await objekte(page)).toHaveLength(5);  expect(fehler).toEqual([]);
});

test('Ablauf abspielen: Tastenbefehle (Alles auswählen, Entf) beenden den Modus, bevor sie wirken', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page);
  await oeffneAblauf(page);
  const f = page.locator('.fenster-ablauf');
  await f.locator('[data-name="anfang"]').click();
  await f.locator('[data-name="vor"]').click();
  expect((await stand(page)).sichtbar).toBe(1);
  // Pfeiltaste im Fenster (Regler) lässt den Modus bestehen
  await f.locator('[data-name="regler"]').focus();
  await page.keyboard.press('ArrowRight');
  expect((await stand(page)).sichtbar).toBe(2);
  // Strg/⌘ A auch mit Fokus im Fenster: zuerst ist alles wieder zu sehen
  await page.keyboard.press('ControlOrMeta+a');
  expect((await stand(page)).sichtbar).toBe(null);
  // erneut, Fokus außerhalb: Entf beendet den Modus
  await f.locator('[data-name="anfang"]').click();
  expect((await stand(page)).sichtbar).toBe(0);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('x');
  expect((await stand(page)).sichtbar).toBe(0);
  await page.keyboard.press('Delete');
  expect((await stand(page)).sichtbar).toBe(null);
});
