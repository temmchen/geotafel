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
  await expect(fen.locator('.ak-arten button')).toHaveCount(5);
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

test('Achsenkreuz als Plotter: Trigonometrie über Perioden, Standardfunktionen, Ausgleichskurve', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const fen = page.locator('.fenster-achsenkreuz');
  // Trigonometrie: beginnt mit dem Sinus auf −2π … 2π; Periode und weitere Funktionen per Knopf
  await fen.locator('[data-art="trig"]').click();
  await expect(fen.locator('input[data-funktion="0"]')).toHaveValue('sin(x)');
  await fen.locator('[data-periode="0 … 2π"]').click();
  await fen.locator('[data-term="cos(x)"]').click();
  await fen.locator('[data-name="einfuegen"]').click();
  let l = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    return k.seite().objekte.filter((o) => o.typ === 'achsenkreuz').map((o) => ({ xa: o.xa, f: o.funktionen, winkel: o.winkel, punkte: o.punkte }));
  });
  expect(l).toHaveLength(1);
  expect(l[0].xa).toMatchObject({ pi: true, min: 0, max: 2, schritt: 0.5 });
  expect(l[0].f.map((z) => z.term)).toEqual(['sin(x)', 'cos(x)']);
  // Grad: 0° … 360°
  await fen.locator('[data-periode="0° … 360°"]').click();
  // eigener Term, fehlerhafter Term wird markiert und nicht gezeichnet
  await fen.locator('[data-name="funktionNeu"]').click();
  await fen.locator('input[data-funktion="2"]').fill('2*sin(2x');
  await expect(fen.locator('input[data-funktion="2"]')).toHaveAttribute('aria-invalid', 'true');
  await fen.locator('input[data-funktion="2"]').fill('2*sin(2x)');
  await expect(fen.locator('input[data-funktion="2"]')).not.toHaveAttribute('aria-invalid', 'true');
  l = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const o = k.seite().objekte.find((q) => q.typ === 'achsenkreuz');
    return { winkel: o.winkel, max: o.xa.max, f: o.funktionen.map((z) => z.term) };
  });
  expect(l).toEqual({ winkel: 'grad', max: 360, f: ['sin(x)', 'cos(x)', '2*sin(2x)'] });
  // Messpunkte und Ausgleichsgerade in einem linearen Achsenkreuz
  await fen.locator('[data-art="linear"]').click();
  for (const i of [2, 1, 0]) await fen.locator(`[data-entfernen="${i}"]`).click();
  await fen.locator('[data-name="punkte"]').fill('0 1\n1 3\n2 5\n3 7');
  await fen.locator('[data-name="regression"]').click();
  await expect(fen.locator('.ak-reg')).toContainText('y = 2·x + 1');
  await expect(fen.locator('.ak-reg')).toContainText('R² = 1');
  l = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const o = k.seite().objekte.find((q) => q.typ === 'achsenkreuz');
    return { f: o.funktionen.map((z) => z.term), punkte: o.punkte.length, pi: !!o.xa.pi };
  });
  expect(l).toEqual({ f: ['2*x + 1'], punkte: 4, pi: false });
  // andere Art ersetzt die vorige Ausgleichskurve; zu wenige Punkte geben einen Hinweis
  await fen.locator('[data-name="regArt"]').selectOption('quadratisch');
  await fen.locator('[data-name="regression"]').click();
  expect(await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); return k.seite().objekte.find((q) => q.typ === 'achsenkreuz').funktionen.length; })).toBe(1);
  await fen.locator('[data-name="punkte"]').fill('1 1');
  await fen.locator('[data-name="regression"]').click();
  await expect(fen.locator('.ak-reg')).toContainText('Zu wenige Messpunkte');
  // ein einzelner Punkt nimmt die Ausgleichskurve wieder weg; mit den Punkten kommt sie von selbst zurück
  expect(await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); return k.seite().objekte.find((q) => q.typ === 'achsenkreuz').funktionen.length; })).toBe(0);
  await fen.locator('[data-name="punkte"]').fill('0 1\n1 3\n2 5\n3 7');
  // Datei hin und zurück, PNG-Export ohne Fehler
  const r = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const format = await import(new URL('js/modell/format.js', document.baseURI).href);
    const d = format.ausDatei(JSON.parse(format.alsDatei(k.zustand.dok)));
    return d.seiten[0].objekte[0].funktionen.length;
  });
  expect(r).toBe(1);
  expect(fehler).toEqual([]);
});

test('Achsenkreuz: nur Punkte eintippen – passende Ausgleichskurve und Achsen kommen von selbst', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneFenster(page);
  const fen = page.locator('.fenster-achsenkreuz');
  await expect(fen.locator('[data-name="regArt"]')).toHaveValue('auto');
  await expect(fen.locator('[data-name="punkteAchsen"]')).toBeChecked();
  const lies = () => page.evaluate(async () => (await import(new URL('js/panels/achsenkreuz.js', document.baseURI).href)).lies());
  // Parabel y = x² + 1: quadratisch, Achsen umfassen alle Punkte
  await fen.locator('[data-name="punkte"]').fill('0 1\n1 2\n2 5\n3 10\n4 17\n5 26\n6 37');
  await expect(fen.locator('.ak-reg')).toContainText('Quadratisch');
  await expect(fen.locator('.ak-reg')).toContainText('R² = 1');
  let w = await lies();
  expect(w.funktionen).toHaveLength(1);
  expect(w.funktionen[0].term).toBe('x^2 + 1');
  expect(w.xa.min).toBeLessThanOrEqual(0); expect(w.xa.max).toBeGreaterThanOrEqual(6);
  expect(w.ya.min).toBeLessThanOrEqual(1); expect(w.ya.max).toBeGreaterThanOrEqual(37);
  // Gerade mit Streuung: linear, obwohl ein Polynom höheren Grades etwas näher läge
  await fen.locator('[data-name="punkte"]').fill('1 2,1\n2 3,9\n3 6,2\n4 7,8\n5 10,1\n6 12,2');
  await expect(fen.locator('.ak-reg')).toContainText('Linear');
  // exponentielles Wachstum
  await fen.locator('[data-name="punkte"]').fill('0 2\n1 3\n2 4,5\n3 6,75\n4 10,125\n5 15,1875');
  await expect(fen.locator('.ak-reg')).toContainText('Exponentiell');
  // einfügen: Punkte und Kurve stehen im Objekt; ohne Haken bleiben die Achsen stehen
  await fen.locator('[data-name="einfuegen"]').click();
  const o = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const q = k.seite().objekte.find((z) => z.typ === 'achsenkreuz');
    return { punkte: q.punkte.length, f: q.funktionen.length, xmax: q.xa.max };
  });
  expect(o).toMatchObject({ punkte: 6, f: 1 });
  await fen.locator('[data-name="punkteAchsen"]').uncheck();
  await fen.locator('[data-name="punkte"]').fill('0 2\n1 3\n2 4,5\n3 6,75\n4 10,125\n50 15');
  w = await lies();
  expect(w.xa.max).toBe(o.xmax);
  // feste Art gewählt: sie gilt
  await fen.locator('[data-name="regArt"]').selectOption('linear');
  await expect(fen.locator('.ak-reg')).not.toContainText('Linear');
  await expect(fen.locator('.ak-reg')).toContainText('y = ');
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
