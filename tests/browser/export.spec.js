// export.spec.js – Bilder (Datei, Ziehen, Zwischenablage, Zuschneiden, Drehen, Sperren), Export als PNG und PDF,
// Druckansicht, .geotafel mit Bildern hin und zurück, Bildvergleich Export ↔ Bildschirm (Abnahme F16), dazu der
// örtliche Vergleich PDF ↔ PNG je Objekt (Größe und Lage der Tinte, auch kleiner Beschriftungen).
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { oeffne, ort, ziehe, sammleFehler, objekte } from './hilfen.js';
import { pruefePdf } from '../../js/export/pdf.js';

/// Kern der Tafel und einen Modul-Lader für die Szenarien bereitstellen
async function verdrahte(page) {
  await page.evaluate(async () => {
    const imp = (p) => import(new URL(p, document.baseURI).href);
    window.__k = (await imp('js/app.js')).k;
    window.__imp = imp;
  });
}

async function start(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await verdrahte(page);
}

/// Bilddatei im Browser malen: Farbflächen, Diagonale, wahlweise durchsichtige Ecke
async function bildDatei(page, { b = 400, h = 300, typ = 'image/png', durchsichtig = false, name = 'bild.png' } = {}) {
  const b64 = await page.evaluate(({ b, h, typ, durchsichtig }) => {
    const c = document.createElement('canvas');
    c.width = b;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#d12b2b'; x.fillRect(0, 0, b / 2, h / 2);
    x.fillStyle = '#1f5cc6'; x.fillRect(b / 2, 0, b / 2, h / 2);
    x.fillStyle = '#1e8a3c'; x.fillRect(0, h / 2, b / 2, h / 2);
    x.fillStyle = '#f2c200'; x.fillRect(b / 2, h / 2, b / 2, h / 2);
    x.strokeStyle = '#000'; x.lineWidth = Math.max(2, b / 100);
    x.beginPath(); x.moveTo(0, 0); x.lineTo(b, h); x.stroke();
    if (durchsichtig) x.clearRect(0, 0, b / 4, h / 4);
    return c.toDataURL(typ, 0.92).split(',')[1];
  }, { b, h, typ, durchsichtig });
  return { name, mimeType: typ, buffer: Buffer.from(b64, 'base64') };
}

async function bildAusDatei(page, datei) {
  const wahl = page.waitForEvent('filechooser');
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('bildEinfuegen').ausfuehren(window.__k);
  });
  await (await wahl).setFiles(datei);
  await page.waitForFunction(() => window.__k.seite().objekte.some((o) => o.typ === 'bild'));
}

/// wartet, bis das Bild zu einer Kennung dekodiert ist; liefert seine Pixelmaße
async function bildGeladen(page, quelle) {
  return page.evaluate(async (q) => {
    const m = await window.__imp('js/speicher/bilder.js');
    const img = await m.lade(q);
    return img ? [img.naturalWidth, img.naturalHeight] : null;
  }, quelle);
}

const bilder = async (page) => (await objekte(page)).filter((o) => o.typ === 'bild');

/// Einfügen-Ereignis mit einer Datei nachstellen (wie aus der Zwischenablage)
async function einfuegenMitDatei(page, datei) {
  await page.evaluate(({ b64, name, typ }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], name, { type: typ }));
    const e = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: dt });
    document.body.dispatchEvent(e);
  }, { b64: datei.buffer.toString('base64'), name: datei.name, typ: datei.mimeType });
}

/// PNG-Kopf lesen
function pngMasse(buf) {
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

async function oeffneExport(page) {
  await page.evaluate(() => window.__k.melde('exportieren'));
  await expect(page.locator('.fenster-export')).toBeVisible();
}

const wahlKnopf = (page, name) => page.locator('.fenster-export').getByRole('radio', { name, exact: true });

// MARK: Bilder einfügen

test('Bild aus Datei: eingefügt, gewählt, Daten nur als Kennung im Dokument', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  await bildAusDatei(page, await bildDatei(page, { b: 400, h: 300 }));
  const [o] = await bilder(page);
  expect(o.quelle).toMatch(/^b[0-9a-f]{32}$/);
  expect(JSON.stringify(o)).not.toContain('data:');
  expect(o.b / o.h).toBeCloseTo(4 / 3, 3);
  expect(await bildGeladen(page, o.quelle)).toEqual([400, 300]);
  expect(await page.evaluate(() => [...window.__k.zustand.auswahl])).toEqual([o.id]);
  await expect(page.locator('.bild-leiste')).toBeVisible();
  // Daten liegen in IndexedDB: nach dem Neuladen wieder da
  await page.evaluate(async () => (await window.__imp('js/speicher/autospeichern.js')).sofort());
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  await verdrahte(page);
  expect(await bildGeladen(page, o.quelle)).toEqual([400, 300]);
  expect(fehler).toEqual([]);
});

test('Großes Bild wird auf 2560 px verkleinert, JPEG bleibt JPEG, Transparenz bleibt PNG', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  await bildAusDatei(page, await bildDatei(page, { b: 3200, h: 1600, typ: 'image/jpeg', name: 'gross.jpg' }));
  let [o] = await bilder(page);
  expect(await bildGeladen(page, o.quelle)).toEqual([2560, 1280]);
  const art = await page.evaluate(async (q) => (await window.__imp('js/speicher/bilder.js')).datenFuer(q).slice(0, 15), o.quelle);
  expect(art).toBe('data:image/jpeg');
  await page.evaluate(() => window.__k.fuehreAus({ art: 'entfernen', seite: window.__k.seite().id, id: window.__k.seite().objekte[0].id }));
  await bildAusDatei(page, await bildDatei(page, { b: 3000, h: 3000, durchsichtig: true, name: 'durchsichtig.png' }));
  [o] = await bilder(page);
  expect(await bildGeladen(page, o.quelle)).toEqual([2560, 2560]);
  expect(await page.evaluate(async (q) => (await window.__imp('js/speicher/bilder.js')).datenFuer(q).slice(0, 14), o.quelle)).toBe('data:image/png');
  expect(fehler).toEqual([]);
});

test('Bild per Ziehen auf die Tafel landet an der Stelle', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  const datei = await bildDatei(page, { b: 200, h: 100 });
  const [sx, sy] = await ort(page, 60, 50);
  await page.evaluate(({ b64, x, y }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'gezogen.png', { type: 'image/png' }));
    const el = document.getElementById('flaeche');
    for (const art of ['dragenter', 'dragover', 'drop']) {
      const e = new Event(art, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'dataTransfer', { value: dt });
      Object.defineProperty(e, 'clientX', { value: x });
      Object.defineProperty(e, 'clientY', { value: y });
      el.dispatchEvent(e);
    }
  }, { b64: datei.buffer.toString('base64'), x: sx, y: sy });
  await page.waitForFunction(() => window.__k.seite().objekte.some((o) => o.typ === 'bild'));
  const [o] = await bilder(page);
  expect(o.x + o.b / 2).toBeCloseTo(60, 1);
  expect(o.y + o.h / 2).toBeCloseTo(50, 1);
  expect(fehler).toEqual([]);
});

test('Bild aus der Zwischenablage; Strg/⌘ + V ohne Bild fügt weiter die eigene Ablage ein', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  await einfuegenMitDatei(page, await bildDatei(page, { b: 120, h: 80, name: 'ablage.png' }));
  await page.waitForFunction(() => window.__k.seite().objekte.some((o) => o.typ === 'bild'));
  expect((await bilder(page)).length).toBe(1);
  // interne Ablage: gewähltes Bild kopieren und mit der Tastatur einfügen
  const mod = (await page.evaluate(() => navigator.platform)).startsWith('Mac') ? 'Meta' : 'Control';
  await page.locator('#flaeche').focus().catch(() => {});
  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  await expect.poll(async () => (await bilder(page)).length).toBe(2);
  expect(fehler).toEqual([]);
});

// MARK: Bearbeiten

test('Zuschneiden mit Griff, 90° drehen, in den Hintergrund sperren', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  // etwas davor, damit „nach hinten“ sichtbar wird
  await page.evaluate(() => window.__k.fuehreAus({ art: 'hinzufuegen', seite: window.__k.seite().id, objekt: { id: 'davor', typ: 'strecke', von: [0, 0], bis: [10, 10], stil: { farbe: 'rot', staerke: 0.5, art: 'voll' } } }));
  await bildAusDatei(page, await bildDatei(page, { b: 400, h: 200 }));
  let [o] = await bilder(page);
  const breite = o.b;
  await page.getByRole('button', { name: 'Zuschneiden', exact: true }).click();
  // rechter Kantengriff halb nach links
  const [gx, gy] = await ort(page, o.x + o.b, o.y + o.h / 2);
  const [zx] = await ort(page, o.x + o.b * 0.5, o.y + o.h / 2);
  await ziehe(page, [[gx, gy], [zx, gy]], 'maus');
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  [o] = await bilder(page);
  expect(o.zuschnitt[2]).toBeGreaterThan(0.45);
  expect(o.zuschnitt[2]).toBeLessThan(0.55);
  expect(o.b).toBeCloseTo(breite * o.zuschnitt[2], 3);
  // Rückgängig stellt das ganze Bild wieder her, Wiederholen schneidet erneut zu
  await page.evaluate(() => window.__k.rueckgaengig());
  expect((await bilder(page))[0].zuschnitt).toBeUndefined();
  await page.evaluate(() => window.__k.wiederholen());
  [o] = await bilder(page);
  await page.evaluate((id) => window.__k.setzeAuswahl([id]), o.id);
  await page.getByRole('button', { name: '90° links', exact: true }).click();
  [o] = await bilder(page);
  expect(o.drehung).toBeCloseTo(Math.PI / 2, 9);
  await page.getByRole('button', { name: '90° rechts', exact: true }).click();
  [o] = await bilder(page);
  expect(o.drehung).toBeUndefined();
  await page.getByRole('button', { name: 'In den Hintergrund', exact: true }).click();
  const liste = await objekte(page);
  expect(liste[0].typ).toBe('bild');
  expect(liste[0].gesperrt).toBe(true);
  await expect(page.locator('.bild-leiste')).toBeHidden();
  expect(fehler).toEqual([]);
});

// MARK: Export

/// eine Seite mit allen Objektarten, die die App kennt (dazu ein Bild); Papier wählbar
async function alleObjekte(page, papier = 'koordinaten') {
  const datei = await bildDatei(page, { b: 300, h: 200 });
  await page.evaluate(async ({ b64, papier: p }) => {
    const k = window.__k;
    const bm = await window.__imp('js/speicher/bilder.js');
    const quelle = await bm.legeAb('data:image/png;base64,' + b64);
    await bm.lade(quelle);
    const s = (farbe, staerke = 0.5, extra = {}) => ({ farbe, staerke, art: 'voll', ...extra });
    const seite = k.seite();
    k.fuehreAus({ art: 'seite_aendern', id: seite.id, felder: { papier: p } });
    const liste = [
      { typ: 'strich', punkte: [0, 0, 10, 5, 20, 2, 30, 12, 40, 8], stil: s('tinte', 0.7) },
      { typ: 'strich', punkte: [0, 20, 15, 25, 30, 18], druck: [0.2, 0.8, 0.5], stil: s('rot', 0.8) },
      { typ: 'strich', punkte: [0, 32, 40, 32], marker: true, stil: s('gelb', 5) },
      { typ: 'strecke', von: [50, 0], bis: [90, 20], stil: s('blau', 0.5, { art: 'strich' }) },
      { typ: 'text', x: 50, y: 25, text: 'Text Äöü 5 € (x)', groesse: 5, stil: s('tinte') },
      { typ: 'punkt', x: 100, y: 10, name: 'A', form: 'punkt', stil: s('rot') },
      { typ: 'punkt', x: 110, y: 10, name: 'B', form: 'kreuz', stil: s('blau') },
      { typ: 'gerade', von: [0, 60], bis: [20, 62], stil: s('grau', 0.35, { art: 'punkt' }) },
      { typ: 'halbgerade', von: [0, 70], bis: [20, 75], stil: s('violett') },
      { typ: 'polygon', punkte: [60, 40, 90, 40, 80, 60], geschlossen: true, stil: s('gruen', 0.5, { fuellung: 'gruen' }) },
      { typ: 'kreis', mitte: [120, 50], r: 12, stil: s('orange', 0.5, { fuellung: 'orange' }) },
      { typ: 'bogen', mitte: [150, 50], r: 10, start: 0, ende: 2, stil: s('tuerkis') },
      { typ: 'ellipse', mitte: [30, 90], rx: 15, ry: 7, drehung: 0.4, stil: s('rosa') },
      { typ: 'rechteck', x: 60, y: 80, b: 25, h: 12, drehung: 0.3, stil: s('tinte', 0.5, { art: 'strichpunkt' }) },
      { typ: 'winkel', scheitel: [110, 100], a: [140, 100], b: [125, 75], name: 'α', stil: s('rot') },
      { typ: 'mass', art: 'laenge', punkte: [100, 120, 150, 120], versatz: 6, einheit: 'cm', stellen: 1, stil: s('tinte', 0.25) },
      { typ: 'bild', x: 150, y: 70, b: 30, h: 20, drehung: 0.2, zuschnitt: [0.1, 0, 1, 0.9], quelle, stil: s('tinte', 0.01) },
    ];
    const ops = liste.map((o, i) => ({ art: 'hinzufuegen', seite: seite.id, objekt: { id: 'o' + i, ...o } }));
    k.fuehreAus({ art: 'gruppe', ops });
    k.ansicht.einpassen();
  }, { b64: datei.buffer.toString('base64'), papier });
  await page.waitForTimeout(200);
}

test('PNG-Export: Seite, Ansicht und Auswahl mit den richtigen Maßen (Download)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  await alleObjekte(page);
  await oeffneExport(page);
  await wahlKnopf(page, 'Bild (PNG)').click();
  await wahlKnopf(page, 'Ganze Seite').click();
  await wahlKnopf(page, '2×').click();
  const erwartet = await page.evaluate(async () => {
    const p = await window.__imp('js/export/png.js');
    const k = window.__k;
    const b = p.bereichSeite(k, k.seite());
    const f = p.begrenzterFaktor(b.bereich, b.massstab, 2);
    return [Math.round((b.bereich[2] - b.bereich[0]) * b.massstab * f), Math.round((b.bereich[3] - b.bereich[1]) * b.massstab * f)];
  });
  const los = page.getByRole('button', { name: 'Bild sichern', exact: true });
  let [dl] = await Promise.all([page.waitForEvent('download'), los.click()]);
  expect(dl.suggestedFilename()).toMatch(/\.png$/);
  expect(pngMasse(readFileSync(await dl.path()))).toEqual(erwartet);
  // Ansicht in 1×: so groß wie die Tafel in CSS-Pixeln
  await wahlKnopf(page, 'Ansicht').click();
  await wahlKnopf(page, '1×').click();
  const tafel = await page.evaluate(() => [Math.round(window.__k.zeichner.breite), Math.round(window.__k.zeichner.hoehe)]);
  [dl] = await Promise.all([page.waitForEvent('download'), los.click()]);
  expect(pngMasse(readFileSync(await dl.path()))).toEqual(tafel);
  // Auswahl: nur der Kreis
  await page.evaluate(() => window.__k.setzeAuswahl(['o10']));
  await wahlKnopf(page, 'Auswahl').click();
  [dl] = await Promise.all([page.waitForEvent('download'), los.click()]);
  const [b, h] = pngMasse(readFileSync(await dl.path()));
  const px = await page.evaluate(() => window.__k.kamera.pxProMm);
  expect(b).toBe(Math.round((24 + 0.5 + 10) * px));   // Durchmesser + Strich + 2 × 5 mm Rand
  expect(h).toBe(b);
  expect(fehler).toEqual([]);
});

test('PDF-Export aller Seiten: gültig, Seitenzahl, Vektorinhalt, Bild eingebettet', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  await alleObjekte(page);
  await page.evaluate(() => {
    const k = window.__k;
    k.fuehreAus({ art: 'seite_neu', index: 1, seiteObj: { id: 'zwei', papier: 'linien', tafel: 'kreide', objekte: [{ id: 'k', typ: 'kreis', mitte: [20, 20], r: 10, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } }] } });
  });
  expect(await page.evaluate(() => window.__k.zustand.dok.seiten.length)).toBe(2);
  await oeffneExport(page);
  await wahlKnopf(page, 'PDF').click();
  await wahlKnopf(page, 'A4 hoch').click();
  await wahlKnopf(page, 'Alle').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF sichern', exact: true }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
  const bytes = new Uint8Array(readFileSync(await dl.path()));
  const p = pruefePdf(bytes);
  expect(p.fehler).toEqual([]);
  expect(p.seiten).toBe(2);
  expect(p.info).toMatch(/^\(Geotafel \d/);
  const inhalte = p.stroeme.filter((s) => !/\/Subtype \/Image/.test(s.kopf)).map((s) => {
    const d = /FlateDecode/.test(s.kopf) ? inflateSync(Buffer.from(s.daten)) : Buffer.from(s.daten);
    return d.toString('latin1');
  });
  expect(inhalte.length).toBe(2);
  for (const t of inhalte) {
    expect(t.length).toBeGreaterThan(200);
    expect(t).toMatch(/ S Q/);      // Linien als Vektoren
    expect(t).toMatch(/ f Q/);      // Flächen
  }
  expect(inhalte[0]).toMatch(/Tj ET/);         // Text als PDF-Text
  expect(inhalte[0]).toMatch(/\/Im\d+ Do/);    // Bild
  expect(inhalte[0]).toContain('(1 / 2) Tj');  // Seitenzahl
  expect(p.text).toMatch(/\/Subtype \/Image \/Width 300 \/Height 200/);
  const datei = info.outputPath('alle.pdf');
  writeFileSync(datei, bytes);
  expect(fehler).toEqual([]);
});

test('Druckansicht: A4-Blätter je Seite, Oberfläche im Druck ausgeblendet', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  await alleObjekte(page, 'karo5');
  await page.evaluate(async () => {
    const k = window.__k;
    k.fuehreAus({ art: 'seite_neu', index: 1, seiteObj: { id: 'zwei', papier: 'mm', tafel: 'weiss', objekte: [] } });
    const d = await window.__imp('js/export/drucken.js');
    window.__aufraeumen = await d.druckVorbereiten(k, { format: 'a4quer', rand: 10 });
  });
  await expect(page.locator('#gt-druck .druck-blatt')).toHaveCount(2);
  await expect(page.locator('#gt-druck')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#gt-druck')).toBeVisible();
  await expect(page.locator('#app')).toBeHidden();
  const stil = await page.evaluate(() => document.getElementById('gt-druck-seite').textContent);
  expect(stil).toContain('size: A4 landscape');
  const masse = await page.evaluate(() => {
    const img = document.querySelector('#gt-druck img');
    return [img.naturalWidth, img.naturalHeight];
  });
  expect(masse[0]).toBeGreaterThan(3000);      // 277 mm bei 300 dpi ≈ 3270 px
  await page.screenshot({ path: info.outputPath('druck.png'), fullPage: true });
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.__aufraeumen());
  await expect(page.locator('#gt-druck')).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test('.geotafel mit Bild: sichern → öffnen ergibt identischen Inhalt samt Bilddaten', async ({ page }) => {
  const fehler = sammleFehler(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
    Object.defineProperty(window, 'showOpenFilePicker', { value: undefined, configurable: true });
  });
  await start(page);
  await alleObjekte(page);
  const [o] = await bilder(page);
  const vorher = await page.evaluate(() => JSON.stringify(window.__k.zustand.dok.seiten.map(({ ansicht, ...s }) => s)));
  const daten = await page.evaluate(async (q) => (await window.__imp('js/speicher/bilder.js')).datenFuer(q), o.quelle);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('dateiSichern').ausfuehren(window.__k);
  })]);
  const text = readFileSync(await dl.path(), 'utf8');
  const roh = JSON.parse(text);
  expect(Object.keys(roh.bilder)).toEqual([o.quelle]);
  expect(roh.bilder[o.quelle]).toBe(daten);
  // Bilddaten im Browser vergessen lassen, dann die Datei öffnen: die Bilder kommen aus der Datei
  await page.evaluate(() => new Promise((r) => { const a = indexedDB.deleteDatabase('geotafel-bilder'); a.onsuccess = a.onerror = a.onblocked = () => r(); }));
  const wahl = page.waitForEvent('filechooser');
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('dateiOeffnen').ausfuehren(window.__k);
  });
  await (await wahl).setFiles({ name: 'mitbild.geotafel', mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
  await page.waitForFunction((alt) => window.__k.zustand.dok.titel !== undefined && window.__k.zustand.tafelId && document.querySelector('.meldung'), null);
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__k.zustand.dok.seiten.map(({ ansicht, ...s }) => s)))).toBe(vorher);
  expect(await page.evaluate(() => 'bilder' in window.__k.zustand.dok)).toBe(false);
  expect(await bildGeladen(page, o.quelle)).toEqual([300, 200]);
  expect(fehler).toEqual([]);
});

// MARK: Abnahme: Bildvergleich

/// vergleicht zwei Bilder (data:-URLs) im Browser auf der Größe des ersten: mittlere Abweichung je Kanal (0 … 255)
/// und Anteil der Pixel mit mehr als 64 Stufen Abweichung in einem Kanal
async function vergleiche(page, a, b) {
  return page.evaluate(async ({ a, b }) => {
    const lade = (u) => new Promise((r, f) => { const i = new Image(); i.onload = () => r(i); i.onerror = f; i.src = u; });
    const [ia, ib] = await Promise.all([lade(a), lade(b)]);
    const B = ia.naturalWidth, H = ia.naturalHeight;
    const pixel = (img) => {
      const c = document.createElement('canvas');
      c.width = B; c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, B, H);
      x.drawImage(img, 0, 0, B, H);
      return x.getImageData(0, 0, B, H).data;
    };
    const pa = pixel(ia), pb = pixel(ib);
    let summe = 0, stark = 0;
    for (let i = 0; i < pa.length; i += 4) {
      const d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]));
      summe += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
      if (d > 64) stark++;
    }
    const n = pa.length / 4;
    return { mittel: Math.round(summe / (3 * n) * 100) / 100, stark: Math.round(stark / n * 10000) / 100, b: B, h: H, b2: ib.naturalWidth, h2: ib.naturalHeight };
  }, { a, b });
}

/// Abnahme-Seite: jede Objektart in einer eigenen Zelle (ZELLE_B × ZELLE_H mm), damit sich die Tinte je Objekt
/// vergleichen lässt. Liefert die Zellen [{ name, x, y }] in Weltkoordinaten (linke obere Ecke).
const ZELLE_B = 46, ZELLE_H = 34, SPALTEN = 6;
async function zellenSeite(page) {
  const datei = await bildDatei(page, { b: 300, h: 200 });
  return page.evaluate(async ({ b64, ZB, ZH, SP }) => {
    const k = window.__k;
    const bm = await window.__imp('js/speicher/bilder.js');
    const quelle = await bm.legeAb('data:image/png;base64,' + b64);
    await bm.lade(quelle);
    const s = (farbe, staerke = 0.5, extra = {}) => ({ farbe, staerke, art: 'voll', ...extra });
    const sp = (anfang, ende) => ({ anfang, ende });
    const seite = k.seite();
    k.fuehreAus({ art: 'seite_aendern', id: seite.id, felder: { papier: 'leer', tafel: 'weiss' } });
    const vorlagen = [
      ['strich', (x, y) => [{ typ: 'strich', punkte: [x, y + 12, x + 10, y + 4, x + 20, y + 18, x + 32, y + 8], druck: [0.3, 0.9, 0.5, 0.7], stil: s('tinte', 0.8) }]],
      ['marker', (x, y) => [{ typ: 'strich', punkte: [x, y + 12, x + 32, y + 12], marker: true, stil: s('gelb', 5) }]],
      ['text', (x, y) => [{ typ: 'text', x, y: y + 6, text: 'Text Äöü 5 € (x)', groesse: 5, stil: s('tinte') }]],
      ['text-klein', (x, y) => [{ typ: 'text', x, y: y + 6, text: 'klein 3 mm, fett', groesse: 3, fett: true, stil: s('blau') }]],
      ['text-griechisch', (x, y) => [{ typ: 'text', x, y: y + 6, text: 'Ω = 4,7 kΩ; α + β', groesse: 4, stil: s('tinte') }]],
      ['text-gedreht', (x, y) => [{ typ: 'text', x: x + 4, y: y + 22, text: 'gedreht', groesse: 5, drehung: 0.5, kursiv: true, stil: s('violett') }]],
      ['formel', (x, y) => [{ typ: 'formel', x, y: y + 4, latex: '\\frac{a}{b}=\\sqrt{x^2+1}', groesse: 6, stil: { farbe: 'tinte' } }]],
      ['punkte', (x, y) => [
        { typ: 'punkt', x: x + 6, y: y + 18, name: 'A', form: 'punkt', stil: s('rot') },
        { typ: 'punkt', x: x + 24, y: y + 18, name: 'B', form: 'kreuz', stil: s('blau') }]],
      ['strecke-beschriftet', (x, y) => [{ typ: 'strecke', von: [x, y + 18], bis: [x + 34, y + 18], stil: s('tinte'), beschriftung: { text: 'a = 5,0 cm', lage: [0, -4] } }]],
      ['winkel', (x, y) => [
        { typ: 'strecke', von: [x + 4, y + 28], bis: [x + 36, y + 28], stil: s('tinte') },
        { typ: 'winkel', scheitel: [x + 4, y + 28], a: [x + 36, y + 28], b: [x + 20, y + 4], name: 'α', stil: s('rot') }]],
      ['mass', (x, y) => [{ typ: 'mass', art: 'laenge', punkte: [x, y + 24, x + 30, y + 24], versatz: 6, einheit: 'cm', stellen: 1, stil: s('tinte', 0.25) }]],
      ['pfeil-einfach', (x, y) => [{ typ: 'pfeil', art: 'einfach', von: [x, y + 20], bis: [x + 32, y + 8], spitzen: sp('keine', 'pfeil'), stil: s('tinte') }]],
      ['pfeil-doppel', (x, y) => [{ typ: 'pfeil', art: 'doppel', von: [x, y + 16], bis: [x + 32, y + 16], spitzen: sp('pfeil', 'pfeil'), stil: s('blau') }]],
      ['pfeil-mass', (x, y) => [{ typ: 'pfeil', art: 'mass', von: [x, y + 20], bis: [x + 32, y + 20], spitzen: sp('pfeil', 'pfeil'), stil: s('tinte'), beschriftung: { text: 'X_L = 4,7 kΩ', lage: [0, -3.5] } }]],
      ['pfeil-gebogen', (x, y) => [{ typ: 'pfeil', art: 'gebogen', von: [x, y + 22], bis: [x + 32, y + 22], mitte: [x + 16, y + 8], spitzen: sp('keine', 'pfeil'), stil: s('gruen') }]],
      ['pfeil-spannung', (x, y) => [{ typ: 'pfeil', art: 'spannung', von: [x + 12, y + 4], bis: [x + 12, y + 28], spitzen: sp('keine', 'pfeil'), stil: s('blau'), beschriftung: { text: 'U_1', lage: [5, 0] } }]],
      ['pfeil-strom', (x, y) => [
        { typ: 'strecke', von: [x, y + 20], bis: [x + 34, y + 20], stil: s('tinte') },
        { typ: 'pfeil', art: 'strom', von: [x + 12, y + 20], bis: [x + 20, y + 20], spitzen: sp('keine', 'pfeil'), stil: s('rot'), beschriftung: { text: 'I_1', lage: [0, -5] } }]],
      ['pfeil-callout', (x, y) => [{ typ: 'pfeil', art: 'callout', von: [x + 14, y + 8], bis: [x + 34, y + 28], spitzen: sp('keine', 'pfeil'), text: 'Hinweis\nzweizeilig', groesse: 3.5, stil: s('orange') }]],
      ['stempel-1', (x, y) => ['haken', 'kreuz', 'frage'].map((a, i) => ({ typ: 'stempel', art: a, x: x + 6 + i * 11, y: y + 16, groesse: 8, stil: s('rot') }))],
      ['stempel-2', (x, y) => [
        { typ: 'stempel', art: 'ausruf', x: x + 6, y: y + 16, groesse: 8, stil: s('rot') },
        { typ: 'stempel', art: 'nummer', nummer: 7, x: x + 17, y: y + 16, groesse: 8, stil: s('blau') },
        { typ: 'stempel', art: 'rechterwinkel', x: x + 26, y: y + 24, groesse: 6, drehung: 0.3, stil: s('tinte') }]],
      ['gruppe', (x, y) => [{ typ: 'gruppe', stil: s('tinte', 0.5, { deckkraft: 0.8 }), objekte: [
        { id: 'g1', typ: 'kreis', mitte: [x + 10, y + 16], r: 8, stil: s('violett') },
        { id: 'g2', typ: 'strecke', von: [x + 18, y + 16], bis: [x + 34, y + 8], stil: s('tinte') },
        { id: 'g3', typ: 'text', x: x + 20, y: y + 18, text: 'Gruppe', groesse: 4, stil: s('tinte') }] }]],
      ['schraffur-linien', (x, y) => [{ typ: 'polygon', punkte: [x, y + 4, x + 30, y + 4, x + 22, y + 28], geschlossen: true, stil: s('gruen', 0.5, { schraffur: 'linien' }) }]],
      ['schraffur-kreuz', (x, y) => [{ typ: 'kreis', mitte: [x + 16, y + 16], r: 12, stil: s('orange', 0.5, { schraffur: 'kreuz' }) }]],
      ['schraffur-punkte', (x, y) => [{ typ: 'rechteck', x, y: y + 6, b: 30, h: 18, drehung: 0.2, stil: s('blau', 0.5, { schraffur: 'punkte', fuellung: 'blau' }) }]],
      ['flaechen', (x, y) => [
        { typ: 'polygon', punkte: [x, y + 4, x + 16, y + 4, x + 8, y + 26], geschlossen: true, stil: s('gruen', 0.5, { fuellung: 'gruen' }) },
        { typ: 'ellipse', mitte: [x + 26, y + 16], rx: 8, ry: 5, drehung: 0.4, stil: s('rosa') }]],
      ['linienarten', (x, y) => [
        { typ: 'strecke', von: [x, y + 6], bis: [x + 34, y + 6], stil: s('tinte', 0.5, { art: 'strich' }) },
        { typ: 'strecke', von: [x, y + 14], bis: [x + 34, y + 14], stil: s('tinte', 0.5, { art: 'punkt' }) },
        { typ: 'strecke', von: [x, y + 22], bis: [x + 34, y + 22], stil: s('tinte', 0.5, { art: 'strichpunkt' }) },
        { typ: 'bogen', mitte: [x + 17, y + 30], r: 6, start: 0, ende: 3, stil: s('tuerkis') }]],
      ['bild', (x, y) => [{ typ: 'bild', x: x + 2, y: y + 4, b: 30, h: 20, drehung: 0.2, zuschnitt: [0.1, 0, 1, 0.9], quelle, stil: s('tinte', 0.01) }]],
    ];
    const zellen = [];
    const ops = [];
    let n = 0;
    vorlagen.forEach(([name, fn], i) => {
      const x = (i % SP) * ZB + 4, y = Math.floor(i / SP) * ZH + 2;
      zellen.push({ name, x: x - 4, y: y - 2 });
      for (const o of fn(x, y)) ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: { id: 'z' + (n++), ...o } });
    });
    k.fuehreAus({ art: 'gruppe', ops });
    k.setzeAuswahl([]);
    k.ansicht.einpassen();
    return zellen;
  }, { b64: datei.buffer.toString('base64'), ZB: ZELLE_B, ZH: ZELLE_H, SP: SPALTEN });
}

/// Begrenzungsrahmen der Tinte je Zelle in zwei gleich großen Bildern (data:-URLs) vergleichen.
/// px: Bildpunkte je mm; ursprung: Weltpunkt der linken oberen Bildecke.
async function zellenVergleich(page, a, b, zellen, px, ursprung) {
  return page.evaluate(async ({ a, b, zellen, px, ursprung, ZB, ZH }) => {
    const lade = (u) => new Promise((r, f) => { const i = new Image(); i.onload = () => r(i); i.onerror = f; i.src = u; });
    const [ia, ib] = await Promise.all([lade(a), lade(b)]);
    const B = ia.naturalWidth, H = ia.naturalHeight;
    const pixel = (img) => {
      const c = document.createElement('canvas');
      c.width = B; c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, B, H);
      x.drawImage(img, 0, 0, B, H);
      return x.getImageData(0, 0, B, H).data;
    };
    const rahmen = (d, x0, y0, x1, y1) => {
      let r = null;
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
        for (let x = Math.max(0, x0); x < Math.min(B, x1); x++) {
          const i = (y * B + x) * 4;
          if (255 - Math.min(d[i], d[i + 1], d[i + 2]) < 90) continue;
          if (!r) r = [x, y, x, y];
          else { r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }
        }
      }
      return r;
    };
    const pa = pixel(ia), pb = pixel(ib);
    return zellen.map((z) => {
      const x0 = Math.round((z.x - ursprung[0]) * px), y0 = Math.round((z.y - ursprung[1]) * px);
      const x1 = Math.round(x0 + ZB * px), y1 = Math.round(y0 + ZH * px);
      const ra = rahmen(pa, x0, y0, x1, y1), rb = rahmen(pb, x0, y0, x1, y1);
      if (!ra || !rb) return { name: z.name, fehlt: !ra ? 'png' : 'pdf' };
      const ba = ra[2] - ra[0] + 1, ha = ra[3] - ra[1] + 1, bb = rb[2] - rb[0] + 1, hb = rb[3] - rb[1] + 1;
      return {
        name: z.name,
        groesse: Math.max(Math.abs(bb - ba) / ba, Math.abs(hb - ha) / ha) * 100,          // %
        groessePx: Math.max(Math.abs(bb - ba), Math.abs(hb - ha)),
        png: ra, pdf: rb,
        dx: (rb[0] + rb[2] - ra[0] - ra[2]) / 2 / px, dy: (rb[1] + rb[3] - ra[1] - ra[3]) / 2 / px,   // mm
        lage: Math.hypot((rb[0] + rb[2] - ra[0] - ra[2]) / 2, (rb[1] + rb[3] - ra[1] - ra[3]) / 2) / px,   // mm
      };
    });
  }, { a, b, zellen, px, ursprung, ZB: ZELLE_B, ZH: ZELLE_H });
}

test('Abnahme: Export sieht aus wie am Bildschirm (PNG ↔ Bildschirmfoto, PDF ↔ PNG je Objekt)', async ({ page }, info) => {
  test.skip(!['mac', 'display4k'].includes(info.project.name), 'Bildvergleich auf mac und display4k');
  const fehler = sammleFehler(page);
  await start(page);
  const zellen = await zellenSeite(page);
  await page.waitForTimeout(300);
  // 1. PNG der Ansicht (Faktor = Gerätepixel) gegen ein Bildschirmfoto der Tafel ohne Leisten und aktive Ebene
  const dpr = await page.evaluate(() => window.devicePixelRatio || 1);
  const png = await page.evaluate(async (f) => {
    const p = await window.__imp('js/export/png.js');
    const r = await p.pngErzeugen(window.__k, { art: 'ansicht', faktor: f });
    return new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(r.blob); });
  }, dpr);
  await page.addStyleTag({ content: '#app > :not(#flaeche), .ebene-aktiv { visibility: hidden !important; }' });
  await page.waitForTimeout(100);
  const box = await page.locator('#flaeche').boundingBox();
  const foto = 'data:image/png;base64,' + (await page.screenshot({ clip: box, scale: 'device' })).toString('base64');
  const v1 = await vergleiche(page, png, foto);
  writeFileSync(info.outputPath('ansicht-export.png'), Buffer.from(png.split(',')[1], 'base64'));
  writeFileSync(info.outputPath('ansicht-bildschirm.png'), Buffer.from(foto.split(',')[1], 'base64'));
  console.log(`[Abnahme ${info.project.name}] PNG-Export ↔ Bildschirmfoto: mittlere Abweichung ${v1.mittel}/255, Pixel > 64: ${v1.stark} % (${v1.b}×${v1.h} ↔ ${v1.b2}×${v1.h2})`);
  expect(v1.b).toBe(v1.b2);
  expect(v1.mittel).toBeLessThan(1.5);
  expect(v1.stark).toBeLessThan(0.5);

  // 2. PDF (passend, ohne Rand und Seitenzahl) gerendert gegen den PNG-Export derselben Seite (12 Bildpunkte je mm)
  const r = await page.evaluate(async () => {
    const z = await window.__imp('js/export/pdf-zeichner.js');
    const p = await window.__imp('js/export/png.js');
    const k = window.__k;
    const pdf = await z.pdfErzeugen(k, { format: 'passend', rand: 0, seitenzahl: false });
    let s = '';
    for (const x of pdf.bytes) s += String.fromCharCode(x);
    const bs = p.bereichSeite(k, k.seite());
    const faktor = 12 / bs.massstab;
    const bild = await p.pngErzeugen(k, { art: 'seite', faktor });
    const url = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(bild.blob); });
    return { pdf: btoa(s), png: url, b: bild.breite, h: bild.hoehe, gerastert: pdf.gerastert, ursprung: [bs.bereich[0], bs.bereich[1]], px: bild.breite / (bs.bereich[2] - bs.bereich[0]) };
  });
  expect(r.gerastert).toEqual([]);
  const pdfDatei = info.outputPath('seite.pdf');
  writeFileSync(pdfDatei, Buffer.from(r.pdf, 'base64'));
  writeFileSync(info.outputPath('seite-export.png'), Buffer.from(r.png.split(',')[1], 'base64'));
  const ordner = info.outputPath('ql');
  mkdirSync(ordner, { recursive: true });
  let gerendert = null;
  try {
    execFileSync('/usr/bin/qlmanage', ['-t', '-s', String(Math.max(r.b, r.h)), '-o', ordner, pdfDatei], { stdio: 'ignore', timeout: 30000 });
    const datei = `${ordner}/seite.pdf.png`;
    if (existsSync(datei)) gerendert = 'data:image/png;base64,' + readFileSync(datei).toString('base64');
  } catch (e) { gerendert = null; }
  test.skip(!gerendert, 'qlmanage nicht verfügbar');
  const v2 = await vergleiche(page, r.png, gerendert);
  console.log(`[Abnahme ${info.project.name}] PDF (qlmanage) ↔ PNG-Export: mittlere Abweichung ${v2.mittel}/255, Pixel > 64: ${v2.stark} % (${v2.b}×${v2.h} ↔ ${v2.b2}×${v2.h2})`);
  expect(Math.abs(v2.b2 - v2.b)).toBeLessThanOrEqual(1);     // Rundung beim Rastern
  expect(Math.abs(v2.h2 - v2.h)).toBeLessThanOrEqual(1);
  expect(v2.mittel).toBeLessThan(10);

  // 3. örtlich: Tinte je Zelle. Der Rasterer verschiebt das ganze Blatt um Bruchteile eines Millimeters (gleich für
  //    alle Zellen) – diese Verschiebung (Median) wird abgezogen und begrenzt. Danach je Objekt: Breite und Höhe des
  //    Tintenrahmens < 2 % (zuzüglich 0,15 mm Kantenglättung beider Rasterer), Lage der Mitte < 0,3 mm.
  const ergebnis = await zellenVergleich(page, r.png, gerendert, zellen, r.px, r.ursprung);
  const median = (l) => { const a = l.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  const da = ergebnis.filter((e) => !e.fehlt);
  const vx = median(da.map((e) => e.dx)), vy = median(da.map((e) => e.dy));
  const KANTE = 0.15 * r.px;
  for (const e of da) {
    e.lage = Math.hypot(e.dx - vx, e.dy - vy);
    const [ba, ha, bb, hb] = [e.png[2] - e.png[0] + 1, e.png[3] - e.png[1] + 1, e.pdf[2] - e.pdf[0] + 1, e.pdf[3] - e.pdf[1] + 1];
    e.zuGross = Math.abs(bb - ba) > 0.02 * ba + KANTE || Math.abs(hb - ha) > 0.02 * ha + KANTE;
  }
  const zeile = (e) => e.fehlt ? `${e.name}: fehlt im ${e.fehlt}` : `${e.name}: Größe ${e.groesse.toFixed(1)} % (${e.groessePx} px), Lage ${e.lage.toFixed(2)} mm (roh ${e.dx.toFixed(2)} | ${e.dy.toFixed(2)}) [${e.png}] ↔ [${e.pdf}]`;
  writeFileSync(info.outputPath('zellen.txt'), `Blattverschiebung ${vx.toFixed(2)} | ${vy.toFixed(2)} mm, ${r.px.toFixed(1)} px/mm\n` + ergebnis.map(zeile).join('\n') + '\n');
  const gross = Math.max(...da.map((e) => e.groesse)), lage = Math.max(...da.map((e) => e.lage));
  console.log(`[Abnahme ${info.project.name}] PDF ↔ PNG je Objekt (${ergebnis.length} Zellen): Größe max ${gross.toFixed(1)} %, Lage max ${lage.toFixed(2)} mm (Blattverschiebung ${vx.toFixed(2)} | ${vy.toFixed(2)} mm)`);
  expect(Math.hypot(vx, vy)).toBeLessThan(0.6);
  expect(ergebnis.filter((e) => e.fehlt || e.zuGross || e.lage >= 0.3).map(zeile)).toEqual([]);
  expect(fehler).toEqual([]);
});
