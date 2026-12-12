// bearbeiten.spec.js – Griffe (Drehen mit Rasten, Skalieren, Seitengriffe nur wenn alle es können), gesperrte
// Objekte, Gruppieren/Lösen, Kopieren/Einfügen zwischen Seiten und Tafeln (Speicher und System-Zwischenablage),
// Ausblenden, Farbe der Kontextleiste, Eigenschaften-Fenster mit exakter Eingabe; jeweils ein Rückgängig-Schritt.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, ziehe, objekte, dokJson, ort, sammleFehler, knopf } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };

/// Fenster „Eigenschaften“ und sein CSS verdrahten (bis app.js und index.html sie eintragen; mehrfach unschädlich)
async function verdrahte(page) {
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const m = await import(new URL('js/panels/eigenschaften.js', document.baseURI).href);
    m.einrichten(k);
    if (!document.querySelector('link[href$="css/eigenschaften.css"]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'css/eigenschaften.css';
      const geladen = new Promise((r) => { l.onload = r; l.onerror = r; });
      document.head.append(l);
      await geladen;
    }
  });
}

async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    for (const o of l) m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: o });
  }, liste);
}

const auswahl = (page) => zustand(page, (m) => [...m.zustand.auswahl].sort());
const waehle = (page, ids) => zustand(page, (m, a) => { m.setzeWerkzeug('auswahl'); m.setzeAuswahl(a); }, ids);

async function griffe(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const a = await import(new URL('js/werkzeuge/auswahl.js', document.baseURI).href);
    return a.auswahlGriffe(k);
  });
}

async function tippe(page, x, y, art = 'maus') {
  const p = await ort(page, x, y);
  await ziehe(page, [p, p], art, { schritte: 1 });
}

const laenge = (s) => Math.hypot(s.bis[0] - s.von[0], s.bis[1] - s.von[1]);

for (const art of ['maus', 'finger', 'stift']) {
  test(`Drehgriff dreht um 90° (rastet), Länge bleibt, ein Rückgängig-Schritt (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [{ id: 's', typ: 'strecke', von: [40, 70], bis: [100, 70], stil: STIL }]);
    const vorher = await dokJson(page);
    await page.keyboard.press('v');
    await tippe(page, 70, 70, art);
    expect(await auswahl(page)).toEqual(['s']);
    const g = await griffe(page);
    const d = g.find((x) => x.art === 'drehen');
    expect(d).toBeTruthy();
    expect(g.filter((x) => x.art === 'ecke')).toHaveLength(4);
    const cx = 70, cy = 70, r = cy - d.y;
    // vom Drehgriff (oben) im Bogen nach links: +90° (2° daneben rastet ein)
    const w = (90 + 92) * Math.PI / 180;
    await zieheWelt(page, [[d.x, d.y], [cx - r * 0.7, cy - r * 0.7], [cx + r * Math.cos(w), cy - r * Math.sin(w)]], art);
    const [s] = await objekte(page);
    expect(laenge(s)).toBeCloseTo(60, 6);
    expect(s.von[0]).toBeCloseTo(70, 6);
    expect(s.bis[0]).toBeCloseTo(70, 6);
    expect(Math.abs(s.bis[1] - s.von[1])).toBeCloseTo(60, 6);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });

  test(`Eckgriff skaliert gleichmäßig ×2; Kreis: keine Seitengriffe, Rechteck: mit Seitengriffen (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [
      { id: 'k', typ: 'kreis', mitte: [80, 80], r: 10, stil: STIL },
      { id: 'r', typ: 'rechteck', x: 140, y: 60, b: 30, h: 20, stil: STIL },
    ]);
    await page.keyboard.press('v');
    await tippe(page, 90, 80, art);
    expect(await auswahl(page)).toEqual(['k']);
    let g = await griffe(page);
    expect(g.some((x) => x.art === 'seite')).toBe(false);
    const so = g.find((x) => x.id === 'so');
    const nw = g.find((x) => x.id === 'nw');
    // Faktor 2: Griff doppelt so weit vom Gegengriff
    await zieheWelt(page, [[so.x, so.y], [so.x + 5, so.y + 5], [nw.x + 2 * (so.x - nw.x), nw.y + 2 * (so.y - nw.y)]], art);
    const k = (await objekte(page)).find((o) => o.id === 'k');
    expect(k.r).toBeCloseTo(20, 1);
    expect(k.stil.staerke).toBeCloseTo(1.4, 1);
    // Rechteck: Seitengriff rechts verdoppelt nur die Breite
    await waehle(page, ['r']);
    g = await griffe(page);
    const o = g.find((x) => x.id === 'o');
    const w = g.find((x) => x.id === 'w');
    expect(o).toBeTruthy();
    await zieheWelt(page, [[o.x, o.y], [o.x + 10, o.y], [w.x + 2 * (o.x - w.x), o.y]], art);
    const r = (await objekte(page)).find((x) => x.id === 'r');
    expect(r.b).toBeCloseTo(60, 0);
    expect(r.h).toBeCloseTo(20, 6);
    expect(r.x).toBeCloseTo(140, 6);
    expect(fehler).toEqual([]);
  });
}

test('gesperrte Objekte: weder verschieben noch drehen, skalieren, Pfeiltasten oder radieren', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [
    { id: 'a', typ: 'strecke', von: [40, 40], bis: [100, 40], stil: STIL },
    { id: 'c', typ: 'strecke', von: [40, 60], bis: [100, 60], stil: STIL, gesperrt: true },
  ]);
  const gesperrt = async () => (await objekte(page)).find((o) => o.id === 'c');
  const vorher = await gesperrt();
  // nur das Gesperrte gewählt (über das Kontextmenü möglich): keine Griffe, Ziehen bewegt nichts
  await waehle(page, ['c']);
  expect(await griffe(page)).toEqual([]);
  await zieheWelt(page, [[70, 60], [80, 70], [90, 80]], 'maus');
  expect(await gesperrt()).toEqual(vorher);
  await page.keyboard.press('ArrowRight');
  expect(await gesperrt()).toEqual(vorher);
  // gemischt: Drehen und Skalieren betreffen nur das freie Objekt
  await waehle(page, ['a', 'c']);
  let g = await griffe(page);
  const d = g.find((x) => x.art === 'drehen');
  await zieheWelt(page, [[d.x, d.y], [d.x - 20, d.y + 10], [d.x - 40, 40]], 'maus');
  expect(await gesperrt()).toEqual(vorher);
  const a = (await objekte(page)).find((o) => o.id === 'a');
  expect(a.von[0]).not.toBeCloseTo(40, 1);
  g = await griffe(page);
  const so = g.find((x) => x.id === 'so');
  await zieheWelt(page, [[so.x, so.y], [so.x + 20, so.y + 20]], 'maus');
  expect(await gesperrt()).toEqual(vorher);
  await page.keyboard.press('Shift+ArrowDown');
  expect(await gesperrt()).toEqual(vorher);
  // Radierer (ganzes Objekt) lässt es stehen
  await page.keyboard.press('Escape');
  await page.keyboard.press('e');
  await zieheWelt(page, [[70, 52], [70, 68]], 'maus');
  expect(await gesperrt()).toEqual(vorher);
  expect(fehler).toEqual([]);
});

for (const art of ['maus', 'finger']) {
  test(`Gruppieren mit Strg/⌘+G, verschieben, lösen mit Strg/⌘+⇧+G – je ein Schritt (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [
      { id: 'a', typ: 'strecke', von: [30, 40], bis: [90, 40], stil: STIL },
      { id: 'k', typ: 'kreis', mitte: [60, 70], r: 8, stil: STIL },
      { id: 'z', typ: 'punkt', x: 150, y: 150, form: 'kreuz', stil: STIL },
    ]);
    await waehle(page, ['a', 'k']);
    await page.keyboard.press('ControlOrMeta+g');
    let liste = await objekte(page);
    expect(liste.map((o) => o.typ)).toEqual(['gruppe', 'punkt']);
    expect(liste[0].objekte.map((o) => o.id)).toEqual(['a', 'k']);
    const gid = liste[0].id;
    expect(await auswahl(page)).toEqual([gid]);
    // Tipp auf ein Kind wählt die Gruppe; Ziehen verschiebt alle Kinder
    await tippe(page, 150, 120, art);
    await page.waitForTimeout(400);
    await tippe(page, 60, 40.2, art);
    expect(await auswahl(page)).toEqual([gid]);
    await zieheWelt(page, [[60, 40.2], [70, 45], [80, 50.2]], art);
    liste = await objekte(page);
    expect(liste[0].objekte[0].von[1]).toBeCloseTo(50, 0);
    expect(liste[0].objekte[1].mitte[1]).toBeCloseTo(80, 0);
    await page.keyboard.press('ControlOrMeta+Shift+g');
    liste = await objekte(page);
    expect(liste.map((o) => o.id)).toEqual(['a', 'k', 'z']);
    expect((await auswahl(page))).toEqual(['a', 'k']);
    // Rückgängig: lösen → verschieben → gruppieren
    await page.keyboard.press('ControlOrMeta+z');
    expect((await objekte(page))[0].typ).toBe('gruppe');
    await page.keyboard.press('ControlOrMeta+z');
    expect((await objekte(page))[0].objekte[0].von[1]).toBeCloseTo(40, 6);
    await page.keyboard.press('ControlOrMeta+z');
    expect((await objekte(page)).map((o) => o.id)).toEqual(['a', 'k', 'z']);
    expect(fehler).toEqual([]);
  });
}

test('Kopieren und Einfügen: andere Seite, andere Tafel, System-Zwischenablage mit Präfix', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [{ id: 'a', typ: 'kreis', mitte: [50, 50], r: 10, stil: { ...STIL, farbe: 'rot' } }]);
  await waehle(page, ['a']);
  await page.keyboard.press('ControlOrMeta+c');
  // neue Seite anlegen und dorthin wechseln
  await zustand(page, (m) => {
    m.fuehreAus({ art: 'seite_neu', seiteObj: { id: 'p2', papier: 'karo5', tafel: 'weiss', objekte: [] } });
    m.geheZuSeiteId('p2');
  });
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(async () => (await objekte(page)).length).toBe(1);
  let liste = await objekte(page);
  expect(liste[0].mitte).toEqual([50, 50]);            // auf einer anderen Seite an derselben Stelle
  expect(liste[0].id).not.toBe('a');
  expect(liste[0].stil.farbe).toBe('rot');
  // andere Tafel (neues Dokument in derselben Sitzung)
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const d = await import(new URL('js/modell/dokument.js', document.baseURI).href);
    k.setzeDokument(d.neuesDokument(), null);
  });
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(async () => (await objekte(page)).length).toBe(1);
  // aus einem anderen Fenster: Ereignis 'paste' mit dem Text der Geotafel
  const text = await page.evaluate(async () => {
    const a = await import(new URL('js/kern/auswahl.js', document.baseURI).href);
    return a.ablageText([{ id: 'fremd', typ: 'strecke', von: [0, 100], bis: [40, 100], stil: { farbe: 'blau', staerke: 0.5, art: 'voll' } }], 'anderes-fenster');
  });
  expect(text.startsWith('geotafel-objekte:')).toBe(true);
  await page.evaluate((t) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[1].typ).toBe('strecke');
  expect(liste[1].stil.farbe).toBe('blau');
  expect(await auswahl(page)).toEqual([liste[1].id]);
  // fremder Text wird nicht als Objekte eingefügt
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'irgendein Text');
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  expect(await objekte(page)).toHaveLength(2);
  expect(fehler).toEqual([]);
});

test('Ausblenden und „Ausgeblendete zeigen“; Farbe per Kontextleiste wirkt auf die Auswahl', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [
    { id: 'a', typ: 'strecke', von: [30, 40], bis: [90, 40], stil: STIL },
    { id: 'b', typ: 'strecke', von: [30, 60], bis: [90, 60], stil: { ...STIL, farbe: 'blau' } },
  ]);
  await waehle(page, ['a']);
  await knopf(page, 'Ausblenden').click();
  expect((await objekte(page)).find((o) => o.id === 'a').versteckt).toBe(true);
  expect(await auswahl(page)).toEqual([]);
  await tippe(page, 60, 40);
  expect(await auswahl(page)).toEqual([]);              // versteckt: nicht wählbar
  await knopf(page, 'Ausgeblendete zeigen').click();
  expect((await objekte(page)).find((o) => o.id === 'a').versteckt).toBeUndefined();
  expect(await auswahl(page)).toEqual(['a']);
  // Farbe: beide wählen, Rot drücken → beide rot, ein Rückgängig-Schritt
  await waehle(page, ['a', 'b']);
  const vorher = await dokJson(page);
  await knopf(page, 'Rot').click();
  let liste = await objekte(page);
  expect(liste.map((o) => o.stil.farbe)).toEqual(['rot', 'rot']);
  await expect(knopf(page, 'Rot')).toHaveAttribute('aria-pressed', 'true');
  // Strichart gestrichelt
  await knopf(page, 'Gestrichelt').click();
  liste = await objekte(page);
  expect(liste.map((o) => o.stil.art)).toEqual(['strich', 'strich']);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

for (const art of ['maus', 'finger', 'stift']) {
  test(`Eigenschaften: Doppeltipp öffnet, Länge exakt mit Komma, Pfeilspitzen, ein Schritt je Feld (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await verdrahte(page);
    await lege(page, [{ id: 's', typ: 'strecke', von: [40, 70], bis: [80, 70], stil: STIL }]);
    const vorher = await dokJson(page);
    await page.keyboard.press('v');
    const p = await ort(page, 60, 70);
    await ziehe(page, [p, p], art, { schritte: 1 });
    await ziehe(page, [p, p], art, { schritte: 1 });
    const fenster = page.locator('.fenster[data-fenster="eigenschaften"]');
    await expect(fenster).toBeVisible();
    await expect(fenster.locator('.eig-kopf')).toHaveText('Strecke');
    const feld = fenster.getByLabel('Länge', { exact: true });
    await expect(feld).toHaveValue('4');
    await feld.fill('7,3');
    let [s] = await objekte(page);
    expect(laenge(s)).toBeCloseTo(73, 6);
    expect(s.von).toEqual([40, 70]);
    // Richtung 90° (nach oben)
    const richtung = fenster.getByLabel('Richtung', { exact: true });
    await richtung.fill('90');
    [s] = await objekte(page);
    expect(s.bis[0]).toBeCloseTo(40, 6);
    expect(s.bis[1]).toBeCloseTo(70 - 73, 6);
    // Pfeilspitze am Ende
    await fenster.locator('.eig-abschnitt').filter({ hasText: 'Pfeilspitzen' }).locator('.eig-segment').nth(1).locator('[data-wert="pfeil"]').click();
    [s] = await objekte(page);
    expect(s.pfeile).toEqual({ anfang: 'keine', ende: 'pfeil' });
    // drei Schritte zurück: Pfeil, Richtung, Länge
    await feld.blur();
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    for (let i = 0; i < 3; i++) await zustand(page, (m) => m.rueckgaengig());
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });
}

test('Eigenschaften: mehrere Objekte zeigen gemischte Werte als „—“; Füllung, Schraffur, Deckkraft; Kreis, Winkel', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await verdrahte(page);
  await lege(page, [
    { id: 'r', typ: 'rechteck', x: 20, y: 20, b: 40, h: 30, stil: { ...STIL, staerke: 0.5 } },
    { id: 'k', typ: 'kreis', mitte: [100, 40], r: 15, stil: { ...STIL, staerke: 1 } },
    { id: 'w', typ: 'winkel', scheitel: [40, 120], a: [80, 120], b: [60, 90], stil: STIL },
  ]);
  await waehle(page, ['r', 'k']);
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('eigenschaften-oeffnen', { offen: true }); });
  const fenster = page.locator('.fenster[data-fenster="eigenschaften"]');
  await expect(fenster.locator('.eig-kopf')).toHaveText('2 Objekte');
  const staerke = fenster.getByLabel('Stärke', { exact: true }).and(page.locator('input[type=text]'));
  await expect(staerke).toHaveValue('');
  await expect(staerke).toHaveAttribute('placeholder', '—');
  await staerke.fill('0,8');
  expect((await objekte(page)).slice(0, 2).map((o) => o.stil.staerke)).toEqual([0.8, 0.8]);
  await expect(fenster.locator('.eig-gemischt').first()).toBeHidden();
  // Füllung gelb und Schraffur Kreuz für beide
  await fenster.locator('.eig-farben').nth(1).locator('[data-wert="gelb"]').click();
  await fenster.locator('[data-wert="kreuz"]').click();
  let liste = await objekte(page);
  expect(liste.slice(0, 2).map((o) => [o.stil.fuellung, o.stil.schraffur])).toEqual([['gelb', 'kreuz'], ['gelb', 'kreuz']]);
  // Deckkraft 50 %
  const deck = fenster.getByLabel('Deckkraft', { exact: true }).and(page.locator('input[type=text]'));
  await deck.fill('50');
  liste = await objekte(page);
  expect(liste.slice(0, 2).map((o) => o.stil.deckkraft)).toEqual([0.5, 0.5]);
  // ein Kreis: Radius in cm, Mittelpunkt mit y nach oben
  await waehle(page, ['k']);
  await expect(fenster.locator('.eig-kopf')).toHaveText('Kreis');
  await fenster.getByLabel('Radius', { exact: true }).fill('2,5');
  await fenster.getByLabel('Mittelpunkt x', { exact: true }).fill('3');
  await fenster.getByLabel('Mittelpunkt y', { exact: true }).fill('-4');
  const k = (await objekte(page)).find((o) => o.id === 'k');
  expect(k.r).toBeCloseTo(25, 6);
  expect(k.mitte[0]).toBeCloseTo(30, 6);
  expect(k.mitte[1]).toBeCloseTo(40, 6);
  // Winkel: Größe 60°, Name α
  await waehle(page, ['w']);
  await fenster.getByLabel('Winkelgröße', { exact: true }).fill('60');
  await fenster.getByLabel('Name', { exact: true }).fill('α');
  const wm = await page.evaluate(async () => {
    const g = await import(new URL('js/modell/typen-geo.js', document.baseURI).href);
    const z = await import(new URL('js/zustand.js', document.baseURI).href);
    const o = z.aktuelleSeite().objekte.find((x) => x.id === 'w');
    return { wert: g.winkelWert(o), name: o.name };
  });
  expect(wm.wert).toBeCloseTo(60, 6);
  expect(wm.name).toBe('α');
  expect(fehler).toEqual([]);
});

test('Bildschirmfotos: Griffe und Eigenschaften hell und dunkel', async ({ page }, info) => {
  await oeffne(page, '?lang=de');
  await verdrahte(page);
  await lege(page, [
    { id: 'r', typ: 'rechteck', x: 40, y: 50, b: 50, h: 30, stil: { ...STIL, fuellung: 'gelb', schraffur: 'linien' } },
    { id: 's', typ: 'strecke', von: [110, 60], bis: [170, 90], stil: { ...STIL, farbe: 'rot' }, pfeile: { anfang: 'keine', ende: 'pfeil' } },
  ]);
  for (const thema of ['hell', 'dunkel']) {
    await zustand(page, (m, t) => m.setzeEinstellung('thema', t), thema);
    await zustand(page, (m, t) => m.fuehreAus({ art: 'seite_aendern', id: m.aktuelleSeite().id, felder: { tafel: t === 'hell' ? 'weiss' : 'kreide' } }), thema);
    await waehle(page, ['r']);
    await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('eigenschaften-oeffnen', { offen: true }); });
    await page.waitForTimeout(200);
    await page.screenshot({ path: info.outputPath(`griffe-eigenschaften-${thema}.png`) });
    await waehle(page, ['r', 's']);
    await page.waitForTimeout(150);
    await page.screenshot({ path: info.outputPath(`mehrfach-${thema}.png`) });
  }
});
