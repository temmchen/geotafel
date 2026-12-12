// praesentieren.spec.js – Zeigewerkzeuge und Präsentation (F15): Laser (X), Zeigehand/-pfeil/-kreis, Spotlight (J),
// Lupe, Abdecken (U) und Stoppuhr/Countdown; Beamer-Modus.
// Abnahme: Laser und Spotlight werden nicht gespeichert und erscheinen nicht im Export (Dokument-JSON und exportiertes
// PNG gleich mit und ohne); die Abdeckung bleibt nach dem Neuladen, ist aber im Export nicht enthalten.
// Bildschirmfotos nach $GEOTAFEL_FOTOS (Standard: Temp-Ordner geotafel-praesentieren).
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, dokJson, ort, welt } from './hilfen.js';

// Ordner der Bildschirmfotos: GEOTAFEL_FOTOS oder ein Ordner im Temp-Verzeichnis
const FOTOS = process.env.GEOTAFEL_FOTOS || join(tmpdir(), 'geotafel-praesentieren');
mkdirSync(FOTOS, { recursive: true });

async function verdrahte(page) {
  await page.evaluate(async () => {
    const imp = (p) => import(new URL(p, document.baseURI).href);
    window.__k = (await imp('js/app.js')).k;
    window.__imp = imp;
    window.__m = { laser: await imp('js/werkzeuge/laser.js'), zeigen: await imp('js/werkzeuge/zeigen.js') };
  });
}

async function start(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await verdrahte(page);
  await zustand(page, (m) => { m.setzeEinstellung('winkelFang', false); m.setzeEinstellung('rasterFang', false); });
}

/// Mitte eines freien Bereichs der Tafel (Weltpunkt), oberes Drittel – Leisten und Fenster verdecken dort nichts
async function platz(page) {
  const r = await page.evaluate(() => {
    const b = document.getElementById('flaeche').getBoundingClientRect();
    return [b.left + b.width * 0.5, b.top + b.height * 0.32];
  });
  return welt(page, ...r);
}

const warte = (page, ms = 120) => page.waitForTimeout(ms);
const taste = async (page, t) => { await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press(t); };

/// Farbwert (r, g, b, a) der aktiven Ebene am Bildschirmpunkt (CSS-Pixel der Tafel)
const aktivPixel = (page, x, y) => page.evaluate(([px, py]) => {
  const e = window.__k.zeichner.ebenen.aktiv, d = window.__k.zeichner.dpr;
  return Array.from(e.ctx.getImageData(Math.round(px * d), Math.round(py * d), 1, 1).data);
}, [x, y]);

/// Zahl der nicht durchsichtigen Pixel der aktiven Ebene
const aktivBelegt = (page) => page.evaluate(() => {
  const e = window.__k.zeichner.ebenen.aktiv;
  const d = e.ctx.getImageData(0, 0, e.canvas.width, e.canvas.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n;
});

/// Prüfsumme des PNG-Exports (Ansicht): gleiche Bilder ergeben gleiche Werte
async function pngSumme(page, art = 'ansicht') {
  return page.evaluate(async (a) => {
    const p = await window.__imp('js/export/png.js');
    const r = await p.pngErzeugen(window.__k, { art: a, faktor: 1 });
    const b = new Uint8Array(await r.blob.arrayBuffer());
    let h = 2166136261;
    for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619) >>> 0; }
    return { laenge: b.length, summe: h, breite: r.breite, hoehe: r.hoehe };
  }, art);
}

/// ein paar Striche als Inhalt, damit der Export etwas zeigt
async function inhalt(page) {
  const [cx, cy] = await platz(page);
  await zustand(page, (m) => m.setzeWerkzeug('stift'));
  await zieheWelt(page, [[cx - 60, cy - 10], [cx - 20, cy + 15], [cx + 30, cy - 12], [cx + 70, cy + 10]], 'maus');
  await zieheWelt(page, [[cx - 60, cy + 40], [cx + 70, cy + 40]], 'maus');
  return [cx, cy];
}

const werkzeugId = (page) => zustand(page, (m) => m.zustand.werkzeug);

test('Laser: Taste X, Punkt mit Spur verblasst, nie im Dokument und nie im Export', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await inhalt(page);
  const vorher = await dokJson(page);
  const png0 = await pngSumme(page);

  await taste(page, 'x');
  expect(await werkzeugId(page)).toBe('laser');
  const mitte = await ort(page, cx, cy);
  await page.mouse.move(mitte[0] - 80, mitte[1]);
  await page.mouse.move(mitte[0], mitte[1] + 20, { steps: 8 });
  await page.mouse.move(mitte[0] + 60, mitte[1] - 10, { steps: 8 });
  await warte(page, 60);
  const z = await page.evaluate(async () => (await window.__imp('js/werkzeuge/laser.js')).laserZustand());
  expect(z.punkte).toBeGreaterThan(3);
  expect(await aktivBelegt(page)).toBeGreaterThan(200);
  await page.screenshot({ path: `${FOTOS}/laser-${info.project.name}.png` });

  // nicht im Dokument, nicht im Export
  expect(await dokJson(page)).toBe(vorher);
  expect(await pngSumme(page)).toEqual(png0);

  // verblasst
  await page.waitForFunction(() => window.__m.laser.laserZustand().punkte === 0, null, { timeout: 5000 });
  await warte(page, 150);
  expect(await aktivBelegt(page)).toBeLessThan(5);
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Laser: zeigeLaser(x, y) aus dem Einstieg setzt den Punkt in Weltkoordinaten (ohne Werkzeug)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await platz(page);
  const vorher = await dokJson(page);
  await zustand(page, (m) => m.setzeWerkzeug('hand'));
  await page.evaluate(async ([x, y]) => {
    const p = await window.__imp('js/pakete/praesentieren.js');
    p.zeigeLaser(x, y);
  }, [cx, cy]);
  await warte(page, 80);
  const z = await page.evaluate(async () => (await window.__imp('js/werkzeuge/laser.js')).laserZustand());
  expect(z.punkte).toBe(1);
  expect(z.letzter).toEqual({ x: cx, y: cy });
  // am Bildschirmpunkt der Weltkoordinate leuchtet der Punkt
  const [sx, sy] = await page.evaluate(([x, y]) => window.__k.kamera.zuSchirm(x, y), [cx, cy]);
  const p = await aktivPixel(page, sx, sy);
  expect(p[3]).toBeGreaterThan(200);
  expect(await page.evaluate(() => typeof window.__k.zeigeLaser)).toBe('function');
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Zeigen: Hand, Pfeil und Kreis verblassen und werden nicht gespeichert', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await inhalt(page);
  const vorher = await dokJson(page);
  const png0 = await pngSumme(page);
  await zustand(page, (m) => { m.setzeWerkzeug('zeigen'); m.setzeStil('zeigen', { dauer: 2 }); });
  const markenZahl = () => page.evaluate(async () => (await window.__imp('js/werkzeuge/zeigen.js')).markenAnzahl());
  for (const [art, p] of [['hand', [cx - 50, cy]], ['pfeil', [cx, cy]], ['kreis', [cx + 50, cy]]]) {
    await zustand(page, (m, a) => m.setzeStil('zeigen', { modus: a }), art);
    if (art === 'hand') await zieheWelt(page, [p], 'finger');
    else await zieheWelt(page, [p, [p[0] + 20, p[1] + 14]], 'maus');
  }
  await warte(page, 100);
  expect(await markenZahl()).toBe(3);
  expect(await aktivBelegt(page)).toBeGreaterThan(500);
  await page.screenshot({ path: `${FOTOS}/zeigen-${info.project.name}.png` });
  expect(await dokJson(page)).toBe(vorher);
  expect(await pngSumme(page)).toEqual(png0);
  await page.waitForFunction(() => window.__m.zeigen.markenAnzahl() === 0, null, { timeout: 6000 });
  await warte(page, 150);
  expect(await aktivBelegt(page)).toBeLessThan(5);
  expect(fehler).toEqual([]);
});

test('Spotlight: Taste J, verschieben, Größe, Rechteck; nicht gespeichert, nicht im Export', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await inhalt(page);
  const vorher = await dokJson(page);
  const png0 = await pngSumme(page);
  const spot = () => page.evaluate(async () => (await window.__imp('js/werkzeuge/spotlight.js')).spotZustand());

  await taste(page, 'j');
  expect(await werkzeugId(page)).toBe('spotlight');
  await warte(page, 100);
  const s0 = await spot();
  expect(s0.an).toBe(true);
  // Mitte hell, Ecke dunkel
  const [bx, by] = await page.evaluate(() => [window.__k.zeichner.breite, window.__k.zeichner.hoehe]);
  const [mx, my] = await page.evaluate(([x, y]) => window.__k.kamera.zuSchirm(x, y), [s0.mx, s0.my]);
  const mitteP = await aktivPixel(page, mx, my);
  const eckeP = await aktivPixel(page, 6, by - 6);
  expect(mitteP[3]).toBeLessThan(10);
  expect(eckeP[3]).toBeGreaterThan(150);
  await page.screenshot({ path: `${FOTOS}/spotlight-${info.project.name}.png` });

  // verschieben: von innen ziehen
  await zieheWelt(page, [[s0.mx, s0.my], [s0.mx + 25, s0.my + 10]], 'maus');
  const s1 = await spot();
  expect(s1.mx).toBeCloseTo(s0.mx + 25, 0);
  expect(s1.my).toBeCloseTo(s0.my + 10, 0);
  // Größe: Griff unten rechts ziehen
  const g = [s1.mx + s1.r * Math.SQRT1_2, s1.my + s1.r * Math.SQRT1_2];
  await zieheWelt(page, [g, [g[0] + 30, g[1] + 30]], 'maus');
  const s2 = await spot();
  expect(s2.r).toBeGreaterThan(s1.r + 20);
  // Rechteck
  await zustand(page, (m) => m.setzeStil('spotlight', { form: 'rechteck' }));
  await page.evaluate(() => window.__k.setzeWerkzeug('stift'));
  await taste(page, 'j');
  await warte(page, 100);
  const s3 = await spot();
  expect(s3.form).toBe('rechteck');
  await page.screenshot({ path: `${FOTOS}/spotlight-rechteck-${info.project.name}.png` });

  expect(await dokJson(page)).toBe(vorher);
  expect(await pngSumme(page)).toEqual(png0);

  // Werkzeugwechsel beendet das Spotlight
  await page.evaluate(() => window.__k.setzeWerkzeug('stift'));
  await warte(page, 100);
  expect((await spot()).an).toBe(false);
  expect(await aktivBelegt(page)).toBeLessThan(5);
  expect(fehler).toEqual([]);
});

test('Lupe: vergrößert den Ausschnitt scharf, nicht im Dokument, nicht im Export', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  await inhalt(page);
  const vorher = await dokJson(page);
  const png0 = await pngSumme(page);
  await zustand(page, (m) => { m.setzeStil('lupe', { faktor: 3 }); m.setzeWerkzeug('lupe'); });
  await warte(page, 150);
  const l = await page.evaluate(async () => (await window.__imp('js/werkzeuge/spotlight.js')).lupeZustand());
  expect(l.an).toBe(true);
  expect(await aktivBelegt(page)).toBeGreaterThan(1000);
  await page.screenshot({ path: `${FOTOS}/lupe-${info.project.name}.png` });
  expect(await dokJson(page)).toBe(vorher);
  expect(await pngSumme(page)).toEqual(png0);
  await page.evaluate(() => window.__k.setzeWerkzeug('stift'));
  await warte(page, 100);
  expect(await aktivBelegt(page)).toBeLessThan(5);
  expect(fehler).toEqual([]);
});

test('Abdecken: Taste U, aufziehen, Schritt für Schritt aufdecken, rückgängig, Neuladen, nicht im Export', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await inhalt(page);
  const png0 = await pngSumme(page);   // ohne Abdeckung

  await taste(page, 'u');
  expect(await werkzeugId(page)).toBe('abdecken');
  await zustand(page, (m) => m.setzeStil('abdecken', { form: 'rollo', ab: 'oben', schritte: 3 }));
  // Rechteck aufziehen
  await zieheWelt(page, [[cx - 70, cy - 30], [cx - 20, cy + 20], [cx + 80, cy + 60]], 'maus');
  let liste = (await objekte(page)).filter((o) => o.typ === 'abdeckung');
  expect(liste).toHaveLength(1);
  const a = liste[0];
  expect(a.x).toBeCloseTo(cx - 70, 0);
  expect(a.b).toBeCloseTo(150, 0);
  expect(a.h).toBeCloseTo(90, 0);
  expect(a.offen).toBe(0);
  expect(a.art).toBe('rollo');
  expect(a.ab).toBe('oben');

  // auf dem Bildschirm verdeckt sie (Pixel der aktiven Ebene in der Mitte undurchsichtig), im Export nicht
  const sicht = async (x, y) => {
    const [sx, sy] = await page.evaluate(([wx, wy]) => window.__k.kamera.zuSchirm(wx, wy), [x, y]);
    return aktivPixel(page, sx, sy);
  };
  await warte(page, 100);
  expect((await sicht(cx, cy + 40))[3]).toBe(255);
  await page.screenshot({ path: `${FOTOS}/abdecken-zu-${info.project.name}.png` });
  expect(await pngSumme(page)).toEqual(png0);

  // drei Tipps = drei Schritte (je ein Drittel)
  const offen = async () => (await objekte(page)).find((o) => o.typ === 'abdeckung').offen;
  const tipp = () => zieheWelt(page, [[cx, cy + 50]], 'finger');
  await tipp();
  expect(await offen()).toBeCloseTo(30, 3);
  await warte(page, 100);
  expect((await sicht(cx, a.y + 10))[3]).toBeLessThan(10);       // oben aufgedeckt
  expect((await sicht(cx, a.y + 80))[3]).toBe(255);              // unten noch zu
  await page.screenshot({ path: `${FOTOS}/abdecken-schritt-${info.project.name}.png` });
  await tipp();
  expect(await offen()).toBeCloseTo(60, 3);
  await tipp();
  expect(await offen()).toBeCloseTo(90, 3);
  // jeder Schritt rückgängig
  await zustand(page, (m) => m.rueckgaengig());
  expect(await offen()).toBeCloseTo(60, 3);
  await zustand(page, (m) => m.rueckgaengig());
  expect(await offen()).toBeCloseTo(30, 3);
  // Ziehen der Kante: von der Kante 30 mm nach unten = zwei Schritte weiter
  const kante = a.y + 30;
  await zieheWelt(page, [[cx, kante + 4], [cx, kante + 20], [cx, kante + 4 + 25]], 'maus');
  expect(await offen()).toBeCloseTo(55, 0);
  await zustand(page, (m) => m.rueckgaengig());
  expect(await offen()).toBeCloseTo(30, 3);

  // im Export nie enthalten (Ansicht, Seite)
  expect(await pngSumme(page)).toEqual(png0);

  // Datei und Neuladen
  const dok = await dokJson(page);
  const neu = await page.evaluate(async () => {
    const f = await window.__imp('js/modell/format.js');
    return JSON.stringify(f.ausDatei(f.alsDatei(window.__k.zustand.dok)).seiten[0].objekte.filter((o) => o.typ === 'abdeckung'));
  });
  expect(JSON.parse(neu)[0].offen).toBeCloseTo(30, 3);
  expect(dok).toContain('"abdeckung"');
  await page.waitForTimeout(1200);          // Autospeichern
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  await verdrahte(page);
  const nachNeuladen = (await objekte(page)).filter((o) => o.typ === 'abdeckung');
  expect(nachNeuladen).toHaveLength(1);
  expect(nachNeuladen[0].offen).toBeCloseTo(30, 3);
  expect(nachNeuladen[0].b).toBeCloseTo(150, 0);

  // alles aufdecken / zudecken: je ein Schritt
  await zustand(page, (m) => m.setzeWerkzeug('abdecken'));
  await page.evaluate(async () => (await window.__imp('js/werkzeuge/abdecken.js')).alleAufdecken(window.__k, 'auf'));
  expect((await objekte(page)).find((o) => o.typ === 'abdeckung').offen).toBeCloseTo(90, 3);
  await page.evaluate(async () => (await window.__imp('js/werkzeuge/abdecken.js')).alleAufdecken(window.__k, 'zu'));
  expect((await objekte(page)).find((o) => o.typ === 'abdeckung').offen).toBe(0);
  await zustand(page, (m) => m.rueckgaengig());
  expect((await objekte(page)).find((o) => o.typ === 'abdeckung').offen).toBeCloseTo(90, 3);

  // Miniatur zeigt die Abdeckung (Export-Schalter aus), der Export (Schalter an) nicht
  const mini = await page.evaluate(async () => {
    const z = await window.__imp('js/ansicht/zeichner.js');
    await window.__imp('js/modell/typen-abdeckung.js');
    const s = JSON.parse(JSON.stringify(window.__k.seite()));
    s.objekte.find((o) => o.typ === 'abdeckung').offen = 0;
    const zaehle = (export_) => {
      const c = document.createElement('canvas');
      c.width = 200; c.height = 140;
      const ctx = c.getContext('2d');
      z.zeichneSeite(ctx, s, 200, 140, { export: export_, raster: false, ausschnitt: [s.objekte.find((o) => o.typ === 'abdeckung').x - 5, s.objekte.find((o) => o.typ === 'abdeckung').y - 5, s.objekte.find((o) => o.typ === 'abdeckung').x + 155, s.objekte.find((o) => o.typ === 'abdeckung').y + 95] });
      return ctx.getImageData(100, 70, 1, 1).data.join(',');
    };
    return { miniatur: zaehle(false), export: zaehle(true) };
  });
  expect(mini.miniatur).not.toBe(mini.export);

  // Seite exportieren: gleich mit und ohne Abdeckung (Abdeckung ganz zu)
  await zustand(page, (m) => m.rueckgaengig());
  await zustand(page, (m) => m.rueckgaengig());
  const mit = await pngSumme(page);
  expect(fehler).toEqual([]);
  expect(mit.laenge).toBeGreaterThan(100);
});

test('Abdecken: Vorhang von der Mitte, Auswahl verschiebt, Löschen', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  const [cx, cy] = await platz(page);
  await zustand(page, (m) => { m.setzeWerkzeug('abdecken'); m.setzeStil('abdecken', { form: 'vorhang', ab: 'mitte', schritte: 2 }); });
  await zieheWelt(page, [[cx - 60, cy], [cx + 60, cy + 70]], 'maus');
  let a = (await objekte(page)).find((o) => o.typ === 'abdeckung');
  expect(a.art).toBe('vorhang');
  expect(a.ab).toBe('mitte');
  // Tipp auf den Vorhang: Hälfte der Breite
  await zieheWelt(page, [[cx - 40, cy + 30]], 'maus');
  a = (await objekte(page)).find((o) => o.typ === 'abdeckung');
  expect(a.offen).toBeCloseTo(60, 3);
  await page.screenshot({ path: `${FOTOS}/vorhang-${info.project.name}.png` });
  // mit der Auswahl verschieben (Treffer auf verdecktem Teil)
  await zustand(page, (m) => m.setzeWerkzeug('auswahl'));
  await zieheWelt(page, [[cx - 50, cy + 30], [cx - 30, cy + 40]], 'maus');
  const b = (await objekte(page)).find((o) => o.typ === 'abdeckung');
  expect(b.x).toBeCloseTo(a.x + 20, 0);
  expect(b.offen).toBeCloseTo(60, 3);
  // Eigenschaften (Name des Typs), Duplizieren, Löschen und Rückgängig mit der Auswahl
  await zustand(page, (m, id) => m.setzeAuswahl([id]), b.id);
  await warte(page, 200);
  await taste(page, 'Control+d');
  expect((await objekte(page)).filter((o) => o.typ === 'abdeckung')).toHaveLength(2);
  await zustand(page, (m) => m.rueckgaengig());
  await zustand(page, (m, id) => m.setzeAuswahl([id]), b.id);
  await taste(page, 'Delete');
  expect((await objekte(page)).filter((o) => o.typ === 'abdeckung')).toHaveLength(0);
  await zustand(page, (m) => m.rueckgaengig());
  expect((await objekte(page)).filter((o) => o.typ === 'abdeckung')).toHaveLength(1);
  expect(fehler).toEqual([]);
});

test('Stoppuhr: Countdown mit Signal und Blinken, Stoppuhr, groß', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('stoppuhr').ausfuehren(window.__k);
  });
  const fenster = page.locator('.fenster-stoppuhr');
  await expect(fenster).toBeVisible();
  const zeit = fenster.locator('.stoppuhr-zeit');
  await expect(zeit).toHaveText('05:00');
  await fenster.getByRole('button', { name: '2 min', exact: true }).click();
  await expect(zeit).toHaveText('02:00');
  await fenster.getByRole('button', { name: '10 s mehr', exact: true }).click();
  await expect(zeit).toHaveText('02:10');
  await fenster.getByRole('button', { name: '1 min weniger', exact: true }).click();
  await expect(zeit).toHaveText('01:10');
  await page.screenshot({ path: `${FOTOS}/stoppuhr-${info.project.name}.png` });

  // kurzer Countdown: 2 s
  await page.evaluate(async () => (await window.__imp('js/panels/stoppuhr.js')).uhrSetze({ modus: 'zeit', ziel: 2000 }));
  await expect(zeit).toHaveText('00:02');
  await fenster.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(fenster.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.waitForTimeout(600);
  const mitte = await page.evaluate(async () => (await window.__imp('js/panels/stoppuhr.js')).uhrZustand());
  expect(mitte.laeuft).toBe(true);
  expect(mitte.sekunden).toBeLessThanOrEqual(2);
  await expect(zeit).toHaveClass(/ende/, { timeout: 5000 });
  const ende = await page.evaluate(async () => (await window.__imp('js/panels/stoppuhr.js')).uhrZustand());
  expect(ende.signale).toBe(1);
  expect(ende.laeuft).toBe(false);
  expect(ende.sekunden).toBe(0);
  await expect(zeit).toHaveText('00:00');
  await expect(fenster.locator('.stoppuhr-status')).toHaveText('Zeit ist um');
  await expect(zeit).toHaveClass(/blinkt/);            // Standard: mit Blinken
  await page.screenshot({ path: `${FOTOS}/stoppuhr-ende-${info.project.name}.png` });

  // Stoppuhr
  await fenster.getByRole('button', { name: 'Stoppuhr', exact: true }).first().click();
  await expect(zeit).toHaveText('00:00');
  await fenster.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(1300);
  await fenster.getByRole('button', { name: 'Pause', exact: true }).click();
  const t = await zeit.textContent();
  expect(['00:01', '00:02']).toContain(t);
  await fenster.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
  await expect(zeit).toHaveText('00:00');

  // groß
  await fenster.getByRole('button', { name: 'Groß', exact: true }).click();
  const b = await fenster.boundingBox();
  const v = page.viewportSize();
  expect(b.width).toBeGreaterThan(v.width * 0.85);
  expect(b.height).toBeGreaterThan(v.height * 0.85);
  await page.screenshot({ path: `${FOTOS}/stoppuhr-gross-${info.project.name}.png` });
  expect(fehler).toEqual([]);
});

test('Stoppuhr: bei reduzierter Bewegung ohne Blinken', async ({ page }) => {
  const fehler = sammleFehler(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('stoppuhr').ausfuehren(window.__k);
    (await window.__imp('js/panels/stoppuhr.js')).uhrSetze({ modus: 'zeit', ziel: 1000 });
  });
  const fenster = page.locator('.fenster-stoppuhr');
  const zeit = fenster.locator('.stoppuhr-zeit');
  await fenster.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(zeit).toHaveClass(/ende/, { timeout: 5000 });
  await expect(zeit).not.toHaveClass(/blinkt/);
  await expect(fenster.locator('.stoppuhr-status')).toHaveText('Zeit ist um');
  expect(fehler).toEqual([]);
});

test('Beamer-Modus: größere Bedienelemente, Laser und Zeigehand größer', async ({ page }) => {
  const fehler = sammleFehler(page);
  await start(page, '?lang=de&beamer=1');
  const w = await page.evaluate(() => ({
    beamer: document.documentElement.hasAttribute('data-beamer'),
    ziel: getComputedStyle(document.documentElement).getPropertyValue('--ziel').trim(),
  }));
  expect(w.beamer).toBe(true);
  expect(w.ziel).toBe('64px');
  // die Stoppuhr-Knöpfe erreichen die Mindestgröße
  await page.evaluate(async () => {
    const { aktion } = await window.__imp('js/werkzeuge/register.js');
    aktion('stoppuhr').ausfuehren(window.__k);
  });
  const knopf = page.locator('.fenster-stoppuhr').getByRole('button', { name: 'Start', exact: true });
  const b = await knopf.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(62);
  // Laserpunkt größer im Beamer-Modus (Pixel in einem Ring um den Punkt)
  const [cx, cy] = await platz(page);
  await page.evaluate(() => document.querySelector('.fenster-stoppuhr button[aria-label="Schließen"], .fenster-stoppuhr .fenster-kopf button:last-child').click());
  await page.evaluate(async ([x, y]) => (await window.__imp('js/pakete/praesentieren.js')).zeigeLaser(x, y), [cx, cy]);
  await warte(page, 80);
  const [sx, sy] = await page.evaluate(([x, y]) => window.__k.kamera.zuSchirm(x, y), [cx, cy]);
  const p = await aktivPixel(page, sx + 15, sy);       // 15 px daneben: im Beamer noch im Punkt (Radius 16,5)
  expect(p[3]).toBeGreaterThan(200);
  expect(fehler).toEqual([]);
});

test('Aussehen: alle Tafelfarben, hell und dunkel (Abdeckung, Markierungen, Spotlight, Lupe)', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await start(page);
  for (const thema of ['hell', 'dunkel']) {
    for (const tafel of ['weiss', 'kreide', 'schwarz', 'grau']) {
      await zustand(page, (m, a) => {
        m.setzeEinstellung('thema', a.thema);
        const s = m.aktuelleSeite();
        m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { tafel: a.tafel } });
        for (const o of s.objekte.slice()) m.fuehreAus({ art: 'entfernen', seite: s.id, id: o.id });
        m.setzeWerkzeug('hand');
      }, { thema, tafel });
      const [cx, cy] = await inhalt(page);
      await zustand(page, (m) => { m.setzeWerkzeug('abdecken'); m.setzeStil('abdecken', { form: 'rollo', ab: 'oben', schritte: 3 }); });
      await zieheWelt(page, [[cx - 70, cy + 25], [cx + 70, cy + 70]], 'maus');
      await zieheWelt(page, [[cx, cy + 50]], 'maus');
      await page.evaluate(async ([x, y]) => {
        const z = await window.__imp('js/werkzeuge/zeigen.js');
        z.zeigeMarke('hand', { x: x - 60, y: y - 20, farbe: 'rot', dauer: 30 });
        z.zeigeMarke('pfeil', { x: x - 10, y: y - 40, x2: x + 10, y2: y - 10, farbe: 'blau', dauer: 30 });
        z.zeigeMarke('kreis', { x: x + 50, y: y, r: 20, farbe: 'orange', dauer: 30 });
      }, [cx, cy]);
      await page.evaluate(async ([x, y]) => (await window.__imp('js/pakete/praesentieren.js')).zeigeLaser(x + 20, y + 10), [cx, cy]);
      await warte(page, 120);
      await page.screenshot({ path: `${FOTOS}/aussehen-${thema}-${tafel}-${info.project.name}.png` });
      await page.evaluate(async () => (await window.__imp('js/werkzeuge/zeigen.js')).markenLoeschen());
      await zustand(page, (m) => m.setzeWerkzeug('spotlight'));
      await warte(page, 120);
      await page.screenshot({ path: `${FOTOS}/aussehen-spot-${thema}-${tafel}-${info.project.name}.png` });
    }
  }
  expect(fehler).toEqual([]);
});
