// radierer.spec.js – Teilradierer zerschneidet, ein Rückgängig stellt exakt her; Objektradierer entfernt ganz;
// gesperrte Objekte bleiben; „Seite leeren“ mit Rückfrage.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, zieheWelt, objekte, dokJson, sammleFehler, knopf } from './hilfen.js';

/// legt einen waagrechten Strich (Welt-mm) über eine Operation an
async function legeStrich(page, id, y, extra = {}) {
  await zustand(page, (m, a) => {
    const p = [];
    for (let x = 20; x <= 120; x += 2) p.push(x, a.y);
    m.fuehreAus({ art: 'hinzufuegen', seite: m.aktuelleSeite().id, objekt: { id: a.id, typ: 'strich', punkte: p, stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' }, ...a.extra } });
  }, { id, y, extra });
}

for (const art of ['maus', 'finger', 'stift']) {
  test(`Teilradierer (${art}) durchtrennt einen Strich, ein Rückgängig stellt das Original exakt her`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await legeStrich(page, 'a', 50);
    const vorher = await dokJson(page);
    await page.keyboard.press('e');
    expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('radierer');
    expect(await zustand(page, (m) => m.zustand.einstellungen.radierer)).toBe('teil');
    // senkrecht durch die Mitte
    await zieheWelt(page, [[70, 35], [70, 50], [70, 65]], art);
    const liste = await objekte(page);
    expect(liste).toHaveLength(2);
    for (const o of liste) { expect(o.typ).toBe('strich'); expect(o.id).not.toBe('a'); }
    const xs = liste.map((o) => o.punkte.filter((_, i) => i % 2 === 0));
    // linkes Stück endet vor der Schnittstelle, rechtes beginnt danach; beide behalten den Stil
    const links = xs.find((x) => Math.min(...x) < 25), rechts = xs.find((x) => Math.max(...x) > 115);
    expect(links && rechts).toBeTruthy();
    expect(Math.max(...links)).toBeLessThan(70);
    expect(Math.min(...rechts)).toBeGreaterThan(70);
    expect(liste[0].stil).toEqual({ farbe: 'tinte', staerke: 0.7, art: 'voll' });
    await page.keyboard.press('ControlOrMeta+z');
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });
}

test('Teilradierer: langer Zug über mehrere Striche ist EIN Rückgängig-Schritt', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await legeStrich(page, 'a', 40);
  await legeStrich(page, 'b', 50);
  await legeStrich(page, 'c', 60);
  const vorher = await dokJson(page);
  await page.keyboard.press('e');
  await zieheWelt(page, [[40, 30], [40, 70], [80, 70], [80, 30]], 'maus');
  expect((await objekte(page)).length).toBeGreaterThanOrEqual(6);
  await knopf(page, 'Rückgängig').click();
  expect(await dokJson(page)).toBe(vorher);
  // der nächste Schritt nimmt den zuletzt angelegten Strich zurück
  await knopf(page, 'Rückgängig').click();
  expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'b']);
});

test('Objektradierer entfernt den ganzen Strich', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await legeStrich(page, 'a', 50);
  await legeStrich(page, 'b', 80);
  await page.keyboard.press('e');
  await knopf(page, 'Radierart: Objekt').click();
  expect(await zustand(page, (m) => m.zustand.einstellungen.radierer)).toBe('objekt');
  await zieheWelt(page, [[70, 45], [70, 55]], 'finger');
  const liste = await objekte(page);
  expect(liste.map((o) => o.id)).toEqual(['b']);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'b']);
});

test('gesperrte Objekte bleiben beim Teil- und Objektradierer', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await legeStrich(page, 'fest', 50, { gesperrt: true });
  const vorher = await dokJson(page);
  await page.keyboard.press('e');
  await zieheWelt(page, [[70, 35], [70, 65]], 'maus');
  expect(await dokJson(page)).toBe(vorher);
  await knopf(page, 'Radierart: Objekt').click();
  await zieheWelt(page, [[50, 35], [50, 65]], 'maus');
  expect(await dokJson(page)).toBe(vorher);
});

test('„Seite leeren“ fragt nach; Abbrechen lässt alles, Leeren entfernt alles außer Gesperrtem', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await legeStrich(page, 'a', 40);
  await legeStrich(page, 'b', 50);
  await legeStrich(page, 'fest', 60, { gesperrt: true });
  await page.keyboard.press('e');
  await knopf(page, 'Seite leeren').click();
  const dialog = page.getByRole('alertdialog', { name: 'Seite leeren?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('2 Objekte');
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toBeHidden();
  expect(await objekte(page)).toHaveLength(3);
  await knopf(page, 'Seite leeren').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Leeren' }).click();
  expect((await objekte(page)).map((o) => o.id)).toEqual(['fest']);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'b', 'fest']);
});

test('„Seite leeren“ ist auch im Menü und in der Seitenübersicht erreichbar (ohne den Radierer zu wählen)', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await legeStrich(page, 'a', 40);
  await legeStrich(page, 'b', 50);
  // Menü
  await page.locator('.gt-dauerleiste [data-id="menue"], .gt-dauerleiste button[aria-haspopup="true"]').filter({ visible: true }).last().click();
  await page.locator('.gt-menue-leeren').click();
  await page.getByRole('alertdialog', { name: 'Seite leeren?' }).getByRole('button', { name: 'Leeren' }).click();
  expect(await objekte(page)).toHaveLength(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekte(page)).toHaveLength(2);
  // Seitenübersicht
  await zustand(page, (m) => m.melde && m.melde('seiten-oeffnen'));
  const leeren = page.locator('.sl-knoepfe button').filter({ hasText: 'Leeren' });
  if (!(await leeren.isVisible())) await page.locator('.gt-dauerleiste button').filter({ hasText: /\d+\s*\/\s*\d+/ }).first().click();
  await expect(leeren).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: info.outputPath('seiten-leeren.png') });
  // die sechs Knöpfe passen ohne Überlauf in die Zeile
  const eng = await page.locator('.sl-knoepfe button').evaluateAll((bs) => bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  expect(eng).toEqual([]);
  await leeren.click();
  await page.getByRole('alertdialog', { name: 'Seite leeren?' }).getByRole('button', { name: 'Leeren' }).click();
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});
