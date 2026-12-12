// auswahl.spec.js – Tipp wählt, Rechteck wählt, Ziehen verschiebt (ein Rückgängig-Schritt), Entf löscht,
// Strg/⌘+D dupliziert, Strg/⌘+Z; gesperrte Objekte lassen sich nicht wählen/verschieben/radieren; P/M/E/V.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, ziehe, objekte, dokJson, ort, sammleFehler } from './hilfen.js';

/// zwei Striche a (y = 40) und b (y = 80), dazu optional ein gesperrter c (y = 120)
async function lege(page, mitGesperrt = false) {
  await zustand(page, (m, g) => {
    const s = m.aktuelleSeite().id;
    const strich = (id, y, extra = {}) => ({ id, typ: 'strich', punkte: [30, y, 60, y + 4, 90, y], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' }, ...extra });
    const liste = [strich('a', 40), strich('b', 80)];
    if (g) liste.push(strich('c', 120, { gesperrt: true }));
    for (const o of liste) m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: o });
  }, mitGesperrt);
}

const auswahl = (page) => zustand(page, (m) => [...m.zustand.auswahl].sort());

async function tippe(page, x, y, art = 'maus') {
  const p = await ort(page, x, y);
  await ziehe(page, [p, p], art, { schritte: 1 });
}

for (const art of ['maus', 'finger', 'stift']) {
  test(`Tipp wählt, Tipp daneben hebt auf (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page);
    await page.keyboard.press('v');
    expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('auswahl');
    await tippe(page, 60, 44, art);
    expect(await auswahl(page)).toEqual(['a']);
    await page.waitForTimeout(400);   // kein Doppeltipp
    await tippe(page, 150, 150, art);
    expect(await auswahl(page)).toEqual([]);
    expect(fehler).toEqual([]);
  });
}

test('Rechteck wählt; Ziehen verschiebt als EIN Rückgängig-Schritt', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page);
  const vorher = await dokJson(page);
  await page.keyboard.press('v');
  await zieheWelt(page, [[20, 30], [100, 95]], 'maus');
  expect(await auswahl(page)).toEqual(['a', 'b']);
  // Ziehen an a verschiebt beide um (+20 | +10) mm
  await zieheWelt(page, [[60, 44], [70, 49], [80, 54]], 'maus');
  const liste = await objekte(page);
  expect(liste[0].punkte[0]).toBeCloseTo(50, 0);
  expect(liste[0].punkte[1]).toBeCloseTo(50, 0);
  expect(liste[1].punkte[1]).toBeCloseTo(90, 0);
  expect(await auswahl(page)).toEqual(['a', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(vorher);
});

test('Entf löscht, Strg/⌘+D dupliziert, Strg/⌘+Z nimmt zurück', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page);
  await page.keyboard.press('v');
  await tippe(page, 60, 84);
  expect(await auswahl(page)).toEqual(['b']);
  await page.keyboard.press('ControlOrMeta+d');
  let liste = await objekte(page);
  expect(liste).toHaveLength(3);
  expect(liste[2].punkte[0]).toBeCloseTo(35, 5);
  expect(await auswahl(page)).toEqual([liste[2].id]);
  await page.keyboard.press('Delete');
  expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'b']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekte(page)).toHaveLength(3);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'b']);
  // Rücktaste löscht ebenfalls
  await tippe(page, 60, 44);
  await page.keyboard.press('Backspace');
  expect((await objekte(page)).map((o) => o.id)).toEqual(['b']);
});

test('gesperrtes Objekt: nicht wählbar, nicht verschiebbar, nicht radierbar', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, true);
  const vorher = await dokJson(page);
  await page.keyboard.press('v');
  await tippe(page, 60, 124);
  expect(await auswahl(page)).toEqual([]);
  // Ziehen auf dem gesperrten Objekt: Rechteck statt Verschieben, nichts bewegt sich
  await zieheWelt(page, [[60, 124], [80, 134]], 'maus');
  expect(await dokJson(page)).toBe(vorher);
  // Rechteck über alles: gesperrtes bleibt außen vor
  await zieheWelt(page, [[10, 20], [110, 140]], 'maus');
  expect(await auswahl(page)).toEqual(['a', 'b']);
  // Strg/⌘+A wählt nur Freies
  await page.keyboard.press('ControlOrMeta+a');
  expect(await auswahl(page)).toEqual(['a', 'b']);
  await page.keyboard.press('Escape');
  // radieren über c
  await page.keyboard.press('e');
  await zieheWelt(page, [[60, 110], [60, 130]], 'maus');
  expect((await objekte(page)).find((o) => o.id === 'c').punkte).toEqual([30, 120, 60, 124, 90, 120]);
});

test('Tastenkürzel P, M, E, V wechseln das Werkzeug', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tastatur nur am Rechner');
  await oeffne(page, '?lang=de');
  const werkzeug = () => zustand(page, (m) => m.zustand.werkzeug);
  for (const [taste, id] of [['m', 'marker'], ['e', 'radierer'], ['v', 'auswahl'], ['p', 'stift']]) {
    await page.keyboard.press(taste);
    expect(await werkzeug()).toBe(id);
    await expect(page.getByRole('button', { name: new RegExp(`\\(${taste.toUpperCase()}\\)$`) }).filter({ visible: true }).first()).toHaveAttribute('aria-pressed', 'true');
  }
  // Großbuchstabe (Umschalt) wechselt nicht
  await page.keyboard.press('Shift+E');
  expect(await werkzeug()).toBe('stift');
});

test('Lasso: Schleife um ein Objekt wählt nur dieses; Strich von Ecke zu Ecke bleibt ein Rechteck', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page);
  await page.keyboard.press('v');
  // Schleife um a (y = 40), nicht um b (y = 80)
  const schleife = [];
  for (let i = 0; i <= 16; i++) { const w = i / 16 * 2 * Math.PI; schleife.push([60 + 40 * Math.cos(w), 42 + 14 * Math.sin(w)]); }
  await zieheWelt(page, schleife, 'finger');
  expect(await auswahl(page)).toEqual(['a']);
  await zieheWelt(page, [[20, 30], [60, 60], [100, 95]], 'stift');
  expect(await auswahl(page)).toEqual(['a', 'b']);
  expect(fehler).toEqual([]);
});

test('Schalter „Hinzufügen“: zweiter Tipp ergänzt die Auswahl (Finger)', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page);
  await page.keyboard.press('v');
  await tippe(page, 60, 44, 'finger');
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).filter({ visible: true }).first().click();
  await page.waitForTimeout(400);
  await tippe(page, 60, 84, 'finger');
  expect(await auswahl(page)).toEqual(['a', 'b']);
});

test('Pfeiltasten: 1 mm, mit Umschalt 10 mm; Vorrang vor Instrumenten', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tastatur nur am Rechner');
  await oeffne(page, '?lang=de');
  await lege(page);
  await page.keyboard.press('v');
  await tippe(page, 60, 44);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const a = (await objekte(page)).find((o) => o.id === 'a');
  expect(a.punkte[0]).toBeCloseTo(31, 6);
  expect(a.punkte[1]).toBeCloseTo(50, 6);
});

test('einfache Ansicht: Tipp wählt, Ziehen verschiebt, kein Rahmen, keine Griffe, nur Löschen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de&einfach=1');
  await lege(page);
  await zustand(page, (m) => m.setzeWerkzeug('auswahl'));
  await zieheWelt(page, [[20, 30], [100, 95]], 'maus');
  expect(await auswahl(page)).toEqual([]);
  await tippe(page, 60, 44);
  expect(await auswahl(page)).toEqual(['a']);
  const griffe = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const w = await import(new URL('js/werkzeuge/auswahl.js', document.baseURI).href);
    return w.auswahlGriffe(k);
  });
  expect(griffe).toEqual([]);
  await zieheWelt(page, [[60, 44], [70, 54]], 'maus');
  expect((await objekte(page))[0].punkte[1]).toBeCloseTo(50, 0);
  await expect(page.getByRole('button', { name: 'Gruppieren', exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Löschen', exact: true }).filter({ visible: true }).first().click();
  expect((await objekte(page)).map((o) => o.id)).toEqual(['b']);
  expect(fehler).toEqual([]);
});
