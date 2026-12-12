// beschriften.spec.js – Text, Beschriftungen, Pfeile und Stempel mit Maus, Finger und Stift: Text schreiben,
// ändern, verwerfen; Eingabefeld über der Bildschirmtastatur; Beschriftung an Punkt und Strecke, die mitwandert;
// jede Pfeilart, Zählpfeile, Callout, Griffe; Stempel mit Nummern; einfache Ansicht; Bildschirmfotos hell/dunkel.
// Je Handlung genau ein Rückgängig-Schritt; geprüft werden die gespeicherten Objekte.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, mitte, welt, ort } from './hilfen.js';

const ARTEN = ['maus', 'finger', 'stift'];
const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };

/// frische Tafel ohne Raster- und Winkel-Fang; Bezugspunkt = Mitte der Tafel auf ganze mm
async function bereit(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await zustand(page, (m) => { m.setzeEinstellung('rasterFang', false); m.setzeEinstellung('winkelFang', false); });
  const w = await welt(page, ...(await mitte(page)));
  return [Math.round(w[0]), Math.round(w[1])];
}

const tippe = (page, x, y, art) => zieheWelt(page, [[x, y]], art);
const werkzeug = (page, id) => zustand(page, (m, i) => m.setzeWerkzeug(i), id);
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const feld = (page) => page.locator('textarea.gt-texteingabe');

async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    m.fuehreAus({ art: 'gruppe', ops: l.map((o) => ({ art: 'hinzufuegen', seite: s, objekt: o })) });
  }, liste);
}

/// Mitte der Beschriftung eines Objekts (Weltpunkt)
async function beschriftungsOrt(page, id) {
  return page.evaluate(async (i) => {
    const z = await import(new URL('js/zustand.js', document.baseURI).href);
    const b = await import(new URL('js/kern/beschriftung.js', document.baseURI).href);
    return b.beschriftungsOrt(z.aktuelleSeite().objekte.find((o) => o.id === i));
  }, id);
}

/// schreibt in das offene Feld (Zeilen mit Enter getrennt)
async function schreibe(page, text) {
  await expect(feld(page)).toBeFocused();
  const zeilen = text.split('\n');
  for (let i = 0; i < zeilen.length; i++) {
    if (i) await page.keyboard.press('Enter');
    await page.keyboard.type(zeilen[i]);
  }
}

for (const art of ARTEN) {
  test(`Text schreiben, ändern, verwerfen (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await werkzeug(page, 'text');
    // neuer Text, zwei Zeilen; Tipp daneben schließt
    await tippe(page, cx - 30, cy, art);
    await expect(feld(page)).toBeVisible();
    const box = await feld(page).boundingBox();
    const [sx] = await ort(page, cx - 30, cy);
    expect(Math.abs(box.x - sx)).toBeLessThan(3);
    await schreibe(page, 'Hallo\nWelt');
    await tippe(page, cx + 40, cy + 30, art);
    await expect(feld(page)).toHaveCount(0);
    let o = await objekte(page);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ typ: 'text', text: 'Hallo\nWelt', groesse: 5 });
    expect(o[0].x).toBeCloseTo(cx - 30, 4);
    // ein Schritt zurück und wieder vor
    expect(await rueck(page)).toBe(true);
    expect(await objekte(page)).toHaveLength(0);
    await zustand(page, (m) => m.wiederholen());
    // Tipp auf den Text bearbeitet ihn; Esc schließt und übernimmt
    await tippe(page, cx - 28, cy, art);
    await expect(feld(page)).toHaveValue('Hallo\nWelt');
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await page.keyboard.press('Escape');
    await expect(feld(page)).toHaveCount(0);
    o = await objekte(page);
    expect(o).toHaveLength(1);
    expect(o[0].text).toBe('Hallo\nWelt!');
    expect(await rueck(page)).toBe(true);
    expect((await objekte(page))[0].text).toBe('Hallo\nWelt');
    // Größe, fett und Farbe aus der Kontextleiste gelten für neuen Text
    await zustand(page, (m) => m.setzeStil('text', { groesse: 10, fett: true, farbe: 'rot' }));
    await tippe(page, cx - 30, cy - 25, art);
    await schreibe(page, 'Groß');
    await page.keyboard.press('Escape');
    o = await objekte(page);
    expect(o).toHaveLength(2);
    expect(o[1]).toMatchObject({ text: 'Groß', groesse: 10, fett: true });
    expect(o[1].stil.farbe).toBe('rot');
    // geleerter Text wird verworfen (ein Schritt, zurück bringt ihn wieder)
    await tippe(page, cx - 28, cy, art);
    await expect(feld(page)).toBeVisible();
    await feld(page).fill('');
    await tippe(page, cx + 40, cy + 30, art);
    expect((await objekte(page)).map((x) => x.text)).toEqual(['Groß']);
    expect(await rueck(page)).toBe(true);
    expect(await objekte(page)).toHaveLength(2);
    // leeres neues Feld ergibt nichts
    await tippe(page, cx + 20, cy - 30, art);
    await expect(feld(page)).toBeVisible();
    await tippe(page, cx + 40, cy + 30, art);
    await expect(feld(page)).toHaveCount(0);
    expect(await objekte(page)).toHaveLength(2);
    // Ziehen am Text verschiebt ihn (ein Schritt)
    const vorher = (await objekte(page))[0];
    await zieheWelt(page, [[cx - 28, cy + 1], [cx - 8, cy + 11]], art);
    const nach = (await objekte(page))[0];
    expect(nach.x - vorher.x).toBeCloseTo(20, 3);
    expect(nach.y - vorher.y).toBeCloseTo(10, 3);
    await expect(feld(page)).toHaveCount(0);
    expect(await rueck(page)).toBe(true);
    expect((await objekte(page))[0].x).toBeCloseTo(vorher.x, 6);
    expect(fehler).toEqual([]);
  });
}

test('Text: Feld bleibt über der Bildschirmtastatur sichtbar, Schrift mindestens 16 px', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx] = await bereit(page);
  // Bildschirmtastatur nachstellen: visualViewport, dessen Höhe beim Öffnen der Tastatur schrumpft
  await page.evaluate(() => {
    const vv = new EventTarget();
    vv.offsetTop = 0;
    vv.offsetLeft = 0;
    vv.height = window.innerHeight;
    vv.width = window.innerWidth;
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    window.__vv = vv;
  });
  await werkzeug(page, 'text');
  const unten = await page.evaluate(() => window.innerHeight - 70);
  const w = await welt(page, (await mitte(page))[0], unten);
  await tippe(page, cx, w[1], 'finger');
  await expect(feld(page)).toBeVisible();
  const schrift = await feld(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(schrift).toBeGreaterThanOrEqual(16);
  await page.evaluate(() => { window.__vv.height = window.innerHeight * 0.55; window.__vv.dispatchEvent(new Event('resize')); });
  const b = await feld(page).boundingBox();
  const hoehe = await page.evaluate(() => window.__vv.height);
  expect(b.y + b.height).toBeLessThanOrEqual(hoehe);
  await schreibe(page, 'U_1');
  await page.keyboard.press('Escape');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].text).toBe('U_1');
  expect(fehler).toEqual([]);
});

for (const art of ARTEN) {
  test(`Beschriftung an Punkt und Strecke wandert mit (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await lege(page, [
      { id: 'p', typ: 'punkt', x: cx - 30, y: cy, form: 'kreuz', stil },
      { id: 's', typ: 'strecke', von: [cx - 10, cy + 20], bis: [cx + 40, cy + 20], stil },
    ]);
    await werkzeug(page, 'text');
    await tippe(page, cx - 30, cy, art);
    await schreibe(page, 'A');
    await tippe(page, cx + 50, cy - 30, art);
    await tippe(page, cx + 15, cy + 20, art);
    await schreibe(page, 'a = 5 cm');
    await page.keyboard.press('Escape');
    let o = await objekte(page);
    expect(o).toHaveLength(2);
    expect(o[0].beschriftung.text).toBe('A');
    expect(o[1].beschriftung.text).toBe('a = 5 cm');
    expect(o[1].beschriftung.lage[1]).toBeLessThan(0);   // über der waagrechten Strecke
    // je Beschriftung ein Schritt
    expect(await rueck(page)).toBe(true);
    expect((await objekte(page))[1].beschriftung).toBeUndefined();
    await zustand(page, (m) => m.wiederholen());
    // Strecke verschieben → Beschriftung wandert mit
    const vorher = await beschriftungsOrt(page, 's');
    await zustand(page, (m) => {
      const s = m.aktuelleSeite().objekte.find((x) => x.id === 's');
      m.fuehreAus({ art: 'aendern', seite: m.aktuelleSeite().id, id: 's', felder: { von: [s.von[0] + 12, s.von[1] + 7], bis: [s.bis[0] + 12, s.bis[1] + 7] } });
    });
    const nach = await beschriftungsOrt(page, 's');
    expect(nach[0] - vorher[0]).toBeCloseTo(12, 6);
    expect(nach[1] - vorher[1]).toBeCloseTo(7, 6);
    // Beschriftung am Text ziehen: neue Lage um das Objekt, ein Schritt
    await zieheWelt(page, [nach, [nach[0] + 6, nach[1] + 12]], art);
    const ziel = await beschriftungsOrt(page, 's');
    expect(ziel[0] - nach[0]).toBeCloseTo(6, 3);
    expect(ziel[1] - nach[1]).toBeCloseTo(12, 3);
    await expect(feld(page)).toHaveCount(0);
    expect(await rueck(page)).toBe(true);
    expect((await beschriftungsOrt(page, 's'))[1]).toBeCloseTo(nach[1], 6);
    // Beschriftung leeren entfernt sie
    const pOrt = await beschriftungsOrt(page, 'p');
    await tippe(page, ...pOrt, art);
    await expect(feld(page)).toHaveValue('A');
    await feld(page).fill('');
    await page.keyboard.press('Escape');
    o = await objekte(page);
    expect(o[0].beschriftung).toBeUndefined();
    expect(fehler).toEqual([]);
  });
}

/// Pfeilart wählen: über die Kontextleiste, wenn sichtbar, sonst wie dort über den Stil
async function pfeilArt(page, a) {
  const b = page.locator(`[data-schluessel="eigen.modus.${a}"]`).filter({ visible: true });
  if (await b.count()) await b.first().click();
  else {
    await zustand(page, (m, x) => {
      const f = x === 'spannung' ? 'blau' : x === 'strom' ? 'rot' : null;
      m.setzeStil('pfeil', f ? { modus: x, farbe: f } : { modus: x });
    }, a);
  }
  expect(await zustand(page, (m) => m.stilVon('pfeil').modus)).toBe(a);
}

for (const art of ARTEN) {
  test(`jede Pfeilart, Zählpfeile, Callout und Griffe (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await werkzeug(page, 'pfeil');
    const A = [cx - 40, cy - 20], B = [cx - 5, cy - 20];
    let n = 0;
    for (const a of ['einfach', 'doppel', 'mass', 'gebogen']) {
      await pfeilArt(page, a);
      const dy = n * 10;
      await zieheWelt(page, [[A[0], A[1] + dy], [B[0], B[1] + dy]], art);
      const o = await objekte(page);
      expect(o).toHaveLength(++n);
      const p = o[n - 1];
      expect(p).toMatchObject({ typ: 'pfeil', art: a });
      expect(p.von[0]).toBeCloseTo(A[0], 4);
      expect(p.bis[0]).toBeCloseTo(B[0], 4);
      expect(p.spitzen.ende).toBe('pfeil');
      expect(p.spitzen.anfang).toBe(a === 'doppel' || a === 'mass' ? 'pfeil' : 'keine');
      if (a === 'gebogen') expect(p.mitte).toHaveLength(2);
    }
    // ein Schritt je Pfeil
    expect(await rueck(page)).toBe(true);
    expect(await objekte(page)).toHaveLength(3);
    await zustand(page, (m) => m.wiederholen());
    // Griff in der Mitte des gebogenen Pfeils ziehen
    const g = (await objekte(page))[3];
    await zieheWelt(page, [g.mitte, [g.mitte[0], g.mitte[1] + 12]], art);
    const g2 = (await objekte(page))[3];
    expect(g2.mitte[1]).toBeCloseTo(g.mitte[1] + 12, 3);
    expect(g2.von).toEqual(g.von);
    expect(await rueck(page)).toBe(true);
    expect((await objekte(page))[3].mitte[1]).toBeCloseTo(g.mitte[1], 6);

    // Zählpfeile: Spannung blau mit U_1, U_2; Strom rot mit I_1, angetippt auf einer Leitung in deren Richtung
    await pfeilArt(page, 'spannung');
    await zieheWelt(page, [[cx + 20, cy - 25], [cx + 20, cy - 5]], art);
    await zieheWelt(page, [[cx + 35, cy - 25], [cx + 35, cy - 5]], art);
    await pfeilArt(page, 'strom');
    await lege(page, [{ id: 'leitung', typ: 'strecke', von: [cx - 40, cy + 30], bis: [cx + 40, cy + 30], stil }]);
    await tippe(page, cx, cy + 30, art);
    let o = await objekte(page);
    const [u1, u2] = [o[4], o[5]];
    expect(u1).toMatchObject({ art: 'spannung', beschriftung: { text: 'U_1' } });
    expect(u1.stil.farbe).toBe('blau');
    expect(u2.beschriftung.text).toBe('U_2');
    const i1 = o[7];
    expect(i1).toMatchObject({ art: 'strom', beschriftung: { text: 'I_1' } });
    expect(i1.stil.farbe).toBe('rot');
    expect(i1.von[1]).toBeCloseTo(cy + 30, 3);
    expect(i1.bis[1]).toBeCloseTo(cy + 30, 3);
    expect(i1.bis[0] - i1.von[0]).toBeCloseTo(8, 3);

    // Callout: von der Stelle zum Kasten ziehen, Text schreiben
    await pfeilArt(page, 'callout');
    await zieheWelt(page, [[cx - 20, cy + 30], [cx - 30, cy + 50]], art);
    await expect(feld(page)).toBeVisible();
    await schreibe(page, 'Hier\nanschließen');
    await tippe(page, cx + 60, cy + 60, art);
    o = await objekte(page);
    const c = o[o.length - 1];
    expect(c).toMatchObject({ typ: 'pfeil', art: 'callout', text: 'Hier\nanschließen' });
    expect(c.bis[0]).toBeCloseTo(cx - 20, 3);
    expect(c.von[1]).toBeCloseTo(cy + 50, 3);
    // Kasten und Spitze getrennt verschieben
    await zieheWelt(page, [[c.von[0] + 4, c.von[1] + 2], [c.von[0] + 14, c.von[1] + 7]], art);
    let c2 = (await objekte(page)).find((x) => x.id === c.id);
    expect(c2.von[0] - c.von[0]).toBeCloseTo(10, 3);
    expect(c2.bis).toEqual(c.bis);
    await zieheWelt(page, [c2.bis, [c2.bis[0] - 6, c2.bis[1] - 6]], art);
    c2 = (await objekte(page)).find((x) => x.id === c.id);
    expect(c2.bis[0]).toBeCloseTo(c.bis[0] - 6, 3);
    // Callout ohne Text: kein Objekt
    const anzahl = (await objekte(page)).length;
    await zieheWelt(page, [[cx + 30, cy + 40], [cx + 45, cy + 55]], art);
    await expect(feld(page)).toBeVisible();
    await page.keyboard.press('Escape');
    expect(await objekte(page)).toHaveLength(anzahl);
    expect(fehler).toEqual([]);
  });
}

for (const art of ARTEN) {
  test(`Stempel mit Nummern 1–3 und rechtem Winkel (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await werkzeug(page, 'stempel');
    await zustand(page, (m) => m.setzeStil('stempel', { stempelart: 'nummer', groesse: 8 }));
    for (let i = 0; i < 3; i++) await tippe(page, cx - 30 + i * 15, cy, art);
    let o = await objekte(page);
    expect(o.map((x) => x.nummer)).toEqual([1, 2, 3]);
    expect(o[0]).toMatchObject({ typ: 'stempel', art: 'nummer', groesse: 8 });
    expect(o[0].x).toBeCloseTo(cx - 30, 4);
    expect(await rueck(page)).toBe(true);
    expect(await objekte(page)).toHaveLength(2);
    await tippe(page, cx + 15, cy, art);
    expect((await objekte(page)).map((x) => x.nummer)).toEqual([1, 2, 3]);
    for (const a of ['haken', 'kreuz', 'frage', 'ausruf']) {
      await zustand(page, (m, x) => m.setzeStil('stempel', { stempelart: x }), a);
      await tippe(page, cx - 30, cy + 20, art);
      o = await objekte(page);
      expect(o[o.length - 1].art).toBe(a);
      expect(o[o.length - 1].stil.farbe).toBe('rot');
    }
    // rechter Winkel an einer schrägen Strecke richtet sich nach ihr aus
    await lege(page, [{ id: 's', typ: 'strecke', von: [cx, cy + 40], bis: [cx + 30, cy + 40 - 30 * Math.tan(Math.PI / 9)], stil }]);
    await zustand(page, (m) => m.setzeStil('stempel', { stempelart: 'rechterwinkel' }));
    await tippe(page, cx + 15, cy + 40 - 15 * Math.tan(Math.PI / 9) + 0.3, art);
    o = await objekte(page);
    const r = o[o.length - 1];
    expect(r.art).toBe('rechterwinkel');
    expect(r.drehung).toBeCloseTo(Math.PI / 9, 4);
    expect(fehler).toEqual([]);
  });
}

test('einfache Ansicht: Text, Pfeil, Stempel stehen nicht in der Leiste; der Pfeil bleibt einfach', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page, '?lang=de&einfach=1');
  const einfach = await page.evaluate(async () => {
    const r = await import(new URL('js/werkzeuge/register.js', document.baseURI).href);
    return ['text', 'pfeil', 'stempel'].map((id) => !!(r.werkzeug(id) && r.werkzeug(id).einfach));
  });
  // Abschnitt 5: einfache Ansicht = Stift, Textmarker, Radierer, Geodreieck, Zirkel, Farben, Seiten
  expect(einfach).toEqual([false, false, false]);
  for (const id of ['text', 'pfeil', 'stempel']) {
    expect(await page.locator(`.gt-werkzeugleiste button[data-id="${id}"]`).count(), id).toBe(0);
  }
  await zustand(page, (m) => m.setzeStil('pfeil', { modus: 'gebogen' }));
  await werkzeug(page, 'pfeil');
  expect(await page.locator('[data-schluessel^="eigen.modus."]').count()).toBeLessThanOrEqual(1);
  await zieheWelt(page, [[cx - 20, cy], [cx + 20, cy]], 'maus');
  const o = await objekte(page);
  expect(o[0].art).toBe('einfach');
  expect(fehler).toEqual([]);
});

test('Bildschirmfotos hell und dunkel: alles lesbar, nichts überlappt', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  for (const [thema, tafel] of [['hell', 'weiss'], ['dunkel', 'schwarz']]) {
    const [cx, cy] = await bereit(page, `?lang=de&thema=${thema}&tafel=${tafel}`);
    const x = cx - 70, y = cy - 40;
    await lege(page, [
      { id: 't1', typ: 'text', x, y: y - 22, text: 'Aufgabe 3: Spannungsteiler', groesse: 7, fett: true, stil },
      { id: 't2', typ: 'text', x, y: y - 12, text: 'zweizeilig\nund kursiv', groesse: 4, kursiv: true, stil: { ...stil, farbe: 'violett' } },
      { id: 'A', typ: 'punkt', x, y: y + 10, form: 'kreuz', name: 'A', stil, beschriftung: { text: 'A', lage: [-3, -3] } },
      { id: 's', typ: 'strecke', von: [x, y + 10], bis: [x + 50, y + 10], stil, beschriftung: { text: 'a = 5.0 cm', lage: [0, -4] } },
      { id: 'w', typ: 'winkel', scheitel: [x + 50, y + 10], a: [x, y + 10], b: [x + 50, y - 20], stil, beschriftung: { text: 'β' } },
      { id: 'r', typ: 'polygon', punkte: [x + 80, y - 10, x + 92, y - 10, x + 92, y + 20, x + 80, y + 20], geschlossen: true, stil },
      { id: 'u', typ: 'pfeil', art: 'spannung', von: [x + 100, y - 10], bis: [x + 100, y + 20], spitzen: { anfang: 'keine', ende: 'pfeil' }, stil: { ...stil, farbe: 'blau' }, beschriftung: { text: 'U_1', lage: [5, 0] } },
      { id: 'i', typ: 'pfeil', art: 'strom', von: [x + 60, y + 35], bis: [x + 68, y + 35], spitzen: { anfang: 'keine', ende: 'pfeil' }, stil: { ...stil, farbe: 'rot' }, beschriftung: { text: 'I_1', lage: [0, -5] } },
      { id: 'l', typ: 'strecke', von: [x + 40, y + 35], bis: [x + 110, y + 35], stil },
      { id: 'd', typ: 'pfeil', art: 'doppel', von: [x, y + 45], bis: [x + 30, y + 45], spitzen: { anfang: 'pfeil', ende: 'pfeil' }, stil },
      { id: 'm', typ: 'pfeil', art: 'mass', von: [x, y + 55], bis: [x + 30, y + 55], spitzen: { anfang: 'pfeil', ende: 'pfeil' }, stil, beschriftung: { text: 'X_L = 4.7 kΩ', lage: [0, -3.5] } },
      { id: 'g', typ: 'pfeil', art: 'gebogen', von: [x + 40, y + 50], bis: [x + 70, y + 50], mitte: [x + 55, y + 42], spitzen: { anfang: 'keine', ende: 'pfeil' }, stil: { ...stil, farbe: 'gruen' } },
      { id: 'c', typ: 'pfeil', art: 'callout', von: [x + 140, y - 15], bis: [x + 101, y + 3], spitzen: { anfang: 'keine', ende: 'pfeil' }, text: 'Zählpfeil\nvon + nach −', groesse: 4.5, stil: { ...stil, farbe: 'orange' } },
      { id: 'e', typ: 'strecke', von: [x + 120, y + 30], bis: [x + 150, y + 30], stil, pfeile: { anfang: 'punkt', ende: 'pfeil' } },
      ...['haken', 'kreuz', 'frage', 'ausruf'].map((a, i) => ({ id: 'st' + i, typ: 'stempel', art: a, x: x + 125 + i * 11, y: y + 45, groesse: 8, stil: { ...stil, farbe: 'rot' } })),
      ...[1, 2, 3].map((n) => ({ id: 'n' + n, typ: 'stempel', art: 'nummer', nummer: n, x: x + 114 + n * 11, y: y + 58, groesse: 8, stil: { ...stil, farbe: 'blau' } })),
      { id: 'rw', typ: 'stempel', art: 'rechterwinkel', x: x + 80, y: y + 20, groesse: 5, stil },
    ]);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: `tests/browser/ausgabe/beschriften-${info.project.name}-${thema}.png` });
    expect((await objekte(page)).length).toBeGreaterThan(20);
  }
  expect(fehler).toEqual([]);
});

test('echter Touch: der Tipp, der das Feld öffnet, löst danach nichts Ungewolltes aus', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'nur mit echtem Touch (iPhone)');
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, [{ id: 's', typ: 'strecke', von: [cx - 20, cy + 25], bis: [cx + 20, cy + 25], stil }]);
  await werkzeug(page, 'text');
  // Klicks nach dem Öffnen mitschreiben (was liegt unter dem Finger, bekommt es den nachgeschickten Klick?)
  await page.evaluate(() => {
    window.__klicks = [];
    // am Fenster mitschreiben: sieht jeden Klick, bevor die Sperre des Feldes (am Dokument) ihn schluckt
    window.addEventListener('click', (e) => window.__klicks.push(e.target.className || e.target.tagName), true);
  });
  // neuer Text
  const [x, y] = await ort(page, cx - 20, cy);
  await page.touchscreen.tap(x, y);
  await expect(feld(page)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(feld(page)).toBeFocused();
  expect(await feld(page).inputValue()).toBe('');
  await page.keyboard.type('Hallo');
  // Beschriftung der Strecke: Tipp schließt erst das Feld (ein Objekt), der nächste öffnet die Beschriftung
  const [sx, sy] = await ort(page, cx, cy + 25);
  await page.touchscreen.tap(sx, sy);
  await expect(feld(page)).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.touchscreen.tap(sx, sy);
  await expect(feld(page)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(feld(page)).toBeFocused();
  expect(await feld(page).inputValue()).toBe('');
  await page.keyboard.type('a');
  await page.keyboard.press('Escape');
  const o = await objekte(page);
  expect(o.map((v) => v.typ)).toEqual(['strecke', 'text']);
  expect(o[1].text).toBe('Hallo');
  expect(o[0].beschriftung.text).toBe('a');
  // nachgeschickte Klicks treffen höchstens das Feld selbst, nie einen Knopf oder die Tafel
  expect((await page.evaluate(() => window.__klicks)).filter((k) => k !== 'gt-texteingabe')).toEqual([]);
  expect(fehler).toEqual([]);
});
