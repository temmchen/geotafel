// radierer-mass-stift.spec.js – Teilradierer entfernt berührte Maße und Punkte (Strecken bleiben), Stift: langes
// Halten öffnet bei Auswahl und Bemaßung das Kontextmenü, beim Zeichnen nicht; Drücken am Apple Pencil Pro
// (window.geotafelStiftMenue, von der App aufgerufen) öffnet das Menü an der Stiftlage.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll' };

async function lege(page, liste) {
  await page.evaluate(async (l) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const seite = k.seite().id;
    k.fuehreAus({ art: 'gruppe', ops: l.map((o) => ({ art: 'hinzufuegen', seite, objekt: o })) });
  }, liste);
}

async function werkzeug(page, id, einst = null) {
  await page.evaluate(async ({ id: w, einst: e }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeWerkzeug(w);
    if (e) for (const [s, v] of Object.entries(e)) k.setzeEinstellung(s, v);
  }, { id, einst });
}

/// Fensterpunkt zu einem Weltpunkt
async function schirm(page, x, y) {
  return page.evaluate(async ([wx, wy]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const [sx, sy] = k.kamera.zuSchirm(wx, wy);
    const r = document.getElementById('flaeche').getBoundingClientRect();
    return [r.left + sx, r.top + sy];
  }, [x, y]);
}

/// Stift aufsetzen, ms halten, abheben
async function halteStift(page, x, y, ms) {
  const [cx, cy] = await schirm(page, x, y);
  await page.evaluate(async ({ cx: px, cy: py, ms: d }) => {
    const el = document.getElementById('flaeche');
    const sende = (name, tasten) => el.dispatchEvent(new PointerEvent(name, {
      pointerId: 11, pointerType: 'pen', isPrimary: true, clientX: px, clientY: py, bubbles: true, cancelable: true,
      button: name === 'pointermove' ? -1 : 0, buttons: tasten, pressure: tasten ? 0.5 : 0, width: 1, height: 1,
    }));
    sende('pointerdown', 1);
    await new Promise((r) => setTimeout(r, d));
    sende('pointerup', 0);
  }, { cx, cy, ms });
}

const menue = (page) => page.locator('.menue');

test.beforeEach(async ({ page }) => {
  await oeffne(page, '?lang=de&papier=leer');
});

test('Teilradierer entfernt berührte Maße und Punkte, die Strecke bleibt; ein Rückgängig-Schritt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [10, 40, 60, 40], versatz: 8, einheit: 'cm', stellen: 1, stil: STIL },
    { id: 'p', typ: 'punkt', x: 90, y: 40, name: 'A', stil: STIL },
  ]);
  await werkzeug(page, 'radierer', { radierer: 'teil' });
  // quer über die Maßlinie (8 mm über der Strecke), ohne die Strecke zu berühren
  await zieheWelt(page, [[35, 26], [35, 34]], 'stift');
  let ids = (await objekte(page)).map((o) => o.id);
  expect(ids).toEqual(['s', 'p']);
  // über den Punkt
  await zieheWelt(page, [[85, 40], [95, 40]], 'maus');
  ids = (await objekte(page)).map((o) => o.id);
  expect(ids).toEqual(['s']);
  await zustand(page, (z) => z.rueckgaengig());
  expect((await objekte(page)).map((o) => o.id)).toEqual(['s', 'p']);
  expect(fehler).toEqual([]);
});

test('Stift: langes Halten öffnet bei der Auswahl das Menü, beim Stift-Werkzeug nicht', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [{ id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL }]);
  await werkzeug(page, 'auswahl');
  await halteStift(page, 35, 40, 900);
  await expect(menue(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menue(page)).toHaveCount(0);
  // kurzes Aufsetzen: kein Menü
  await halteStift(page, 35, 40, 200);
  await page.waitForTimeout(800);
  await expect(menue(page)).toHaveCount(0);
  // beim Zeichnen bleibt der Stift ruhig: kein Menü
  await werkzeug(page, 'stift');
  await halteStift(page, 35, 80, 900);
  await page.waitForTimeout(100);
  await expect(menue(page)).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test('Apple Pencil Pro drücken (Aufruf der App): Menü an der Stiftlage, auch während des Zeichnens', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [{ id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL }]);
  await werkzeug(page, 'stift');
  const [cx, cy] = await schirm(page, 35, 40);
  const offen = await page.evaluate(([x, y]) => window.geotafelStiftMenue(x, y), [cx, cy]);
  expect(offen).toBe(true);
  await expect(menue(page)).toBeVisible();
  await expect(page.locator('.menue .menue-punkt').getByText('Verschieben', { exact: true })).toHaveCount(1);
  await page.keyboard.press('Escape');
  // ohne Lage: letzte Stiftlage (schwebend)
  await page.evaluate(([x, y]) => {
    document.getElementById('flaeche').dispatchEvent(new PointerEvent('pointermove', {
      pointerId: 12, pointerType: 'pen', clientX: x, clientY: y, bubbles: true, buttons: 0, button: -1,
    }));
  }, [cx, cy]);
  expect(await page.evaluate(() => window.geotafelStiftMenue(null, null))).toBe(true);
  await expect(page.locator('.menue .menue-punkt').getByText('Verschieben', { exact: true })).toHaveCount(1);
  expect(fehler).toEqual([]);
});
