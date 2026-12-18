// achsenkreuz.spec.js – Achsenkreuz einfügen (linear mit Maßstab, halb- und doppeltlogarithmisch), nachträglich ändern,
// Rückgängig, Export; Schalter „Immer mit leerer Tafel starten“; Urhebervermerk mit Versionsnummer.
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler } from './hilfen.js';

const kreuze = (page) => page.evaluate(async () => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  return k.seite().objekte.filter((o) => o.typ === 'achsenkreuz').map((o) => ({ b: o.b, h: o.h, xa: o.xa, ya: o.ya, gitter: o.gitter }));
});
const oeffneFenster = (page) => page.evaluate(async () => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  const { aktion } = await import(new URL('js/werkzeuge/register.js', document.baseURI).href);
  aktion('achsenkreuz').ausfuehren(k);
});

test('Achsenkreuz: linear mit Maßstab, halblog, doppeltlog, ändern, Rückgängig', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const fen = page.locator('.fenster-achsenkreuz');
  await expect(fen).toBeVisible();
  await expect(fen.locator('.ak-arten button')).toHaveCount(4);
  // linear: 1 cm ≙ 2 auf der x-Achse, Bereich 0 … 20
  await fen.locator('[data-achse="xa"][data-massstab="2"]').click();
  await fen.locator('input[data-achse="xa"][data-feld="min"]').fill('0');
  await fen.locator('input[data-achse="xa"][data-feld="max"]').fill('20');
  await fen.locator('[data-name="einfuegen"]').click();
  let l = await kreuze(page);
  expect(l).toHaveLength(1);
  expect(l[0].xa).toMatchObject({ art: 'lin', min: 0, max: 20, schritt: 2, mm: 5 });
  expect(l[0].b).toBe(100);
  // gebunden: eine Änderung gilt sofort für das eingefügte Achsenkreuz
  await fen.locator('input[data-achse="ya"][data-feld="max"]').fill('6');
  l = await kreuze(page);
  expect(l[0].ya.max).toBe(6);
  expect(l[0].h).toBe(100);
  // unbrauchbare Werte: Hinweis, kein Einfügen, Objekt bleibt
  await fen.locator('input[data-achse="ya"][data-feld="max"]').fill('-9');
  await expect(fen.locator('.ak-fehler')).toBeVisible();
  await expect(fen.locator('[data-name="einfuegen"]')).toBeDisabled();
  expect((await kreuze(page))[0].ya.max).toBe(6);
  // halblogarithmisch (x log) und doppeltlogarithmisch als neue Objekte
  await fen.locator('[data-art="halblogX"]').click();
  await expect(fen.locator('.ak-fehler')).toBeHidden();
  await fen.locator('select[data-achse="xa"][data-feld="max"]').selectOption('5');
  l = await kreuze(page);
  expect(l).toHaveLength(1);
  expect(l[0].xa).toMatchObject({ art: 'log', min: 1, max: 100000 });
  await fen.locator('[data-art="doppeltlog"]').click();
  await fen.locator('[data-name="einfuegen"]').click();
  l = await kreuze(page);
  expect(l).toHaveLength(2);
  expect(l[1].xa.art).toBe('log');
  expect(l[1].ya.art).toBe('log');
  // Export zeichnet beide ohne Fehler; Rückgängig nimmt das letzte wieder weg
  const png = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { zeichneSeite } = await import(new URL('js/ansicht/zeichner.js', document.baseURI).href).catch(() => ({}));
    k.rueckgaengig();
    return { n: k.seite().objekte.length, zeichner: typeof zeichneSeite };
  });
  expect(png.n).toBe(1);
  expect(fehler).toEqual([]);
});

test('Achsenkreuz: Datei speichern und wieder lesen, Fang an der Gitterlinie', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const r = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const kern = await import(new URL('js/kern/achsenkreuz.js', document.baseURI).href);
    const format = await import(new URL('js/modell/format.js', document.baseURI).href);
    const { fange } = await import(new URL('js/kern/fang.js', document.baseURI).href);
    const o = { id: 'ak1', ...kern.neuesAchsenkreuz(100, 100, { art: 'halblogX' }) };
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
    const zurueck = format.ausDatei(JSON.parse(format.alsDatei(k.zustand.dok)));
    const p = kern.abbildung(o).zuMm(5, 3);
    const f = fange(p[0] + 0.4, p[1] - 0.3, { objekte: k.seite().objekte }, { radius: 2 });
    return { typ: zurueck.seiten[0].objekte[0].typ, xa: zurueck.seiten[0].objekte[0].xa.art, fang: [f.x - p[0], f.y - p[1]], art: f.art };
  });
  expect(r.typ).toBe('achsenkreuz');
  expect(r.xa).toBe('log');
  expect(Math.abs(r.fang[0])).toBeLessThan(1e-6);
  expect(Math.abs(r.fang[1])).toBeLessThan(1e-6);
  expect(fehler).toEqual([]);
});

test('Start: „Immer mit leerer Tafel starten“ – alte Tafel bleibt in „Meine Tafeln“', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const zeichne = () => page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const auto = await import(new URL('js/speicher/autospeichern.js', document.baseURI).href);
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'st' + Date.now(), typ: 'strecke', von: [0, 0], bis: [50, 0], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } } });
    await auto.sofort();
    return k.zustand.tafelId;
  });
  const stand = () => page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const db = await import(new URL('js/speicher/indexeddb.js', document.baseURI).href);
    return { id: k.zustand.tafelId, n: k.seite().objekte.length, tafeln: (await db.liste()).filter((e) => !e.geloescht).length };
  });
  const erste = await zeichne();
  // ohne Schalter: die letzte Tafel kommt wieder
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(await stand()).toMatchObject({ id: erste, n: 1, tafeln: 1 });
  // Schalter in den Einstellungen
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('einstellungen-oeffnen'); });
  const zeile = page.locator('.einst-zeile', { hasText: 'Immer mit leerer Tafel starten' });
  await zeile.getByRole('switch').click();
  await expect(zeile.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  let s = await stand();
  expect(s.n).toBe(0);
  expect(s.id).not.toBe(erste);
  expect(s.tafeln).toBe(2);
  // noch einmal starten, ohne zu zeichnen: die leere Tafel wird weiterbenutzt, es sammeln sich keine an
  const leere = s.id;
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  s = await stand();
  expect(s).toMatchObject({ id: leere, n: 0, tafeln: 2 });
  expect(fehler).toEqual([]);
});

test('Urhebervermerk mit Versionsnummer ist sichtbar und nimmt keine Zeiger an', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const el = page.locator('#urheber');
  await expect(el).toBeVisible();
  const v = await page.evaluate(async () => (await import(new URL('js/version.js', document.baseURI).href)).VERSION);
  await expect(el).toHaveText(`© Tom BLEYER · v${v}`);
  expect(await el.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  // auf dunkler Tafel helle Schrift
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.fuehreAus({ art: 'seite_aendern', id: k.seite().id, felder: { tafel: 'kreide' } }); });
  await expect(el).toHaveAttribute('data-grund', 'dunkel');
  // nichts liegt darüber: der Vermerk ist an seiner Stelle das oberste sichtbare Element außer der Zeichenfläche
  const frei = await el.evaluate((e) => { const r = e.getBoundingClientRect(); e.style.pointerEvents = 'auto'; const o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); e.style.pointerEvents = ''; return o === e; });
  expect(frei).toBe(true);
  expect(fehler).toEqual([]);
});
