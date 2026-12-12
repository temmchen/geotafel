// rotation.spec.js – rotierender Zeiger mit gekoppeltem Liniendiagramm: Abspielen, Pause, Einzelschritt mit
// echten Klicks und Tipps; Gleichlauf an 5 Zeitpunkten im echten Bild (Spitze des Zeigers ↔ Punkt auf der Kurve);
// Standbild auf die Tafel als ein Schritt (Rückgängig); Bildzeit beim Abspielen; Bildschirmfotos hell und dunkel.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, sammleFehler, objekte, zustand, startBildzeit, stoppBildzeit } from './hilfen.js';
import { waehle } from './diagramm-hilfen.js';

const FOTOS = process.env.GEOTAFEL_FOTOS || '';     // Ordner für Bildschirmfotos (leer: keine)
const GRAD = Math.PI / 180;

const fenster = (page) => page.locator('.gt-rot-fenster');
const stand = (page) => page.evaluate(async () => (await import(new URL('js/panels/rotation.js', document.baseURI).href)).rotationStand());

/// klickt (Maus) oder tippt (Finger) auf ein Bedienelement im Fenster
async function druecke(page, info, name) {
  const b = fenster(page).locator(`[data-name="${name}"]`).first();
  await b.scrollIntoViewIfNeeded();
  if (info.project.use.hasTouch) await b.tap(); else await b.click();
}

async function oeffneRotation(page, info) {
  await waehle(page, info, 'Drehzeiger', 'o');
  await expect(fenster(page)).toBeVisible();
  await page.waitForTimeout(100);
}

async function setzeStart(page, info, grad) {
  const f = fenster(page).locator('input[data-name="start"]');
  await f.scrollIntoViewIfNeeded();
  await f.fill(String(grad).replace('.', ','));
  await f.press('Enter');
  await druecke(page, info, 'zurueck');
  await page.waitForTimeout(50);
}

/// misst im echten Bild (Canvas-Pixel): Spitze jedes Zeigers und den Punkt auf seiner Kurve
async function messeBild(page) {
  return page.evaluate(async () => {
    const r = await import(new URL('js/panels/rotation.js', document.baseURI).href);
    const { farbe } = await import(new URL('js/ansicht/stile.js', document.baseURI).href);
    const s = r.rotationStand();
    const cv = document.querySelector('.gt-rot-canvas');
    const dpr = cv.width / cv.clientWidth;
    const bild = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const probe = document.createElement('canvas').getContext('2d');
    const rgb = (name) => {
      probe.fillStyle = farbe(name, document.documentElement.dataset.thema === 'dunkel' ? 'schwarz' : 'weiss');
      probe.fillRect(0, 0, 1, 1);
      return Array.from(probe.getImageData(0, 0, 1, 1).data.slice(0, 3));
    };
    const passt = (x, y, c) => {
      const px = Math.round(x * dpr), py = Math.round(y * dpr);
      if (px < 0 || py < 0 || px >= cv.width || py >= cv.height) return false;
      const i = (py * cv.width + px) * 4;
      return Math.abs(bild[i] - c[0]) + Math.abs(bild[i + 1] - c[1]) + Math.abs(bild[i + 2] - c[2]) < 70;
    };
    // lockerer Vergleich für die Spitze: näher an der Zeigerfarbe als am Hintergrund (Kantenglättung der Spitze)
    const grundRgb = (() => { const i = (2 * cv.width + 2) * 4; return [bild[i], bild[i + 1], bild[i + 2]]; })();
    const eher = (x, y, c) => {
      const px = Math.round(x * dpr), py = Math.round(y * dpr);
      if (px < 0 || py < 0 || px >= cv.width || py >= cv.height) return false;
      const i = (py * cv.width + px) * 4;
      const d = (q) => Math.abs(bild[i] - q[0]) + Math.abs(bild[i + 1] - q[1]) + Math.abs(bild[i + 2] - q[2]);
      return d(c) < d(grundRgb);
    };
    const g = s.geo;
    const TAU = Math.PI * 2;
    const anteil = ((s.wt % TAU) + TAU) % TAU / TAU;
    const xc = g.xd0 + anteil * (g.xd1 - g.xd0);
    return s.liste.map((z) => {
      const c = rgb(z.farbe);
      const k = g.sk[z.einheit];
      const w = s.wt + z.phi;
      // Spitze: am weitesten außen liegender Pixel in Zeigerfarbe entlang der Zeigerrichtung (der Name folgt erst
      // gut 8 Pixel weiter außen)
      let spitze = null;
      for (let l = 0; l <= z.scheitel * k + 2; l += 0.25) {
        const x = g.mitte[0] + l * Math.cos(w), y = g.mitte[1] - l * Math.sin(w);
        if (eher(x, y, c)) spitze = [x, y];
      }
      // Punkt auf der Kurve: farbige Pixel in der Spalte der Zeitmarke, Mitte des Laufs
      const ys = [];
      for (let y = g.mitte[1] - g.r; y <= g.mitte[1] + g.r; y += 0.25) if (passt(xc, y, c)) ys.push(y);
      let lauf = [];
      if (ys.length && spitze) {
        // zusammenhängenden Lauf nahe der Spitze wählen (andere Kurven können die Spalte ebenfalls kreuzen)
        const gruppen = [];
        for (const y of ys) { const gr = gruppen[gruppen.length - 1]; if (gr && y - gr[gr.length - 1] <= 1) gr.push(y); else gruppen.push([y]); }
        gruppen.sort((a, b) => Math.abs((a[0] + a[a.length - 1]) / 2 - spitze[1]) - Math.abs((b[0] + b[b.length - 1]) / 2 - spitze[1]));
        lauf = gruppen[0];
      }
      const punktY = lauf.length ? (lauf[0] + lauf[lauf.length - 1]) / 2 : null;
      const kurveY = g.mitte[1] - k * z.scheitel * Math.sin(w);
      return { name: z.name, spitze, punktY, kurveY, laufHoehe: lauf.length ? lauf[lauf.length - 1] - lauf[0] : 0 };
    });
  });
}

test('Abspielen, Pause, Einzelschritt, Fenster zu hält die Schleife an', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRotation(page, info);
  let s = await stand(page);
  expect(s.liste.length).toBe(2);
  expect(s.laeuft).toBe(false);
  expect(s.schleifeAktiv).toBe(false);
  await druecke(page, info, 'abspielen');
  await page.waitForTimeout(600);
  s = await stand(page);
  expect(s.laeuft).toBe(true);
  expect(s.schleifeAktiv).toBe(true);
  // 60 °/s: nach 0,6 s etwa 36° (großzügig wegen langsamer Testrechner)
  expect(s.wt / GRAD).toBeGreaterThan(10);
  await druecke(page, info, 'abspielen');
  const w1 = (await stand(page)).wt;
  await page.waitForTimeout(300);
  s = await stand(page);
  expect(s.laeuft).toBe(false);
  expect(s.wt).toBe(w1);
  await druecke(page, info, 'schritt');
  s = await stand(page);
  expect(Math.abs((s.wt - w1) / GRAD - 15)).toBeLessThan(1e-6);
  // abspielen, dann Fenster schließen: kein requestAnimationFrame mehr
  await druecke(page, info, 'abspielen');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect(fenster(page)).toBeHidden();
  await page.waitForTimeout(100);
  expect((await stand(page)).schleifeAktiv).toBe(false);
  expect(fehler).toEqual([]);
});

test('Gleichlauf an 5 Zeitpunkten im echten Bild: Spitze = Kurvenpunkt', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRotation(page, info);
  for (const grad of [0, 37, 90, 211, 333]) {
    await setzeStart(page, info, grad);
    const s = await stand(page);
    expect(Math.abs(s.wt / GRAD - grad)).toBeLessThan(1e-6);
    const m = await messeBild(page);
    for (const z of m) {
      expect(z.spitze, `Spitze von ${z.name} bei ${grad}°`).not.toBeNull();
      expect(z.punktY, `Kurvenpunkt von ${z.name} bei ${grad}°`).not.toBeNull();
      // Punkt auf der Kurve gleich hoch wie die Spitze (≤ 2 CSS-Pixel) und auf dem berechneten Kurvenwert
      expect(Math.abs(z.punktY - z.spitze[1]), `${z.name} bei ${grad}°: Punkt ${z.punktY} / Spitze ${z.spitze[1]}`).toBeLessThan(2.5);
      expect(Math.abs(z.punktY - z.kurveY)).toBeLessThan(2);
      expect(z.laufHoehe).toBeGreaterThan(4);
    }
  }
  // Zeitachse in ms: die Kopplung bleibt
  await fenster(page).locator('[data-name="zeitachse"] [data-wert="ms"]').click();
  await setzeStart(page, info, 120);
  for (const z of await messeBild(page)) expect(Math.abs(z.punktY - z.spitze[1])).toBeLessThan(2.5);
  expect(fehler).toEqual([]);
});

test('Zeiger aus der Auswahl übernehmen, Standbild auf die Tafel, ein Rückgängig', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  // zwei Zeiger auf der Tafel (Vertrag des Typs 'zeiger'), gewählt
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const [cx, cy] = k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
    const z = (id, betrag, winkel, name, einheit, groesse, farbe) => ({ id, typ: 'zeiger', ursprung: [cx, cy], betrag, winkel, groesse, name, einheit, wert: 'effektiv', massstab: name, stil: { farbe, staerke: 0.7, art: 'voll' } });
    k.fuehreAus({ art: 'gruppe', ops: [
      { art: 'seite_aendern', id: k.seite().id, felder: { massstaebe: { U: { mm: 10, wert: 50, einheit: 'V', groesse: 'spannung' }, I: { mm: 10, wert: 2, einheit: 'A', groesse: 'strom' } } } },
      { art: 'hinzufuegen', seite: k.seite().id, objekt: z('za', 230, 0, 'U', 'V', 'spannung', 'blau') },
      { art: 'hinzufuegen', seite: k.seite().id, objekt: z('zb', 5, -Math.PI / 4, 'I', 'A', 'strom', 'rot') },
    ] });
    k.setzeAuswahl(['za', 'zb']);
  });
  await oeffneRotation(page, info);
  let s = await stand(page);
  expect(s.liste.map((z) => z.name)).toEqual(['U', 'I']);
  expect(Math.abs(s.liste[0].scheitel - 230 * Math.SQRT2)).toBeLessThan(1e-9);
  await setzeStart(page, info, 30);
  const vorher = (await objekte(page)).length;
  await druecke(page, info, 'standbild');
  const neu = (await objekte(page)).slice(vorher);
  expect(neu.filter((o) => o.typ === 'zeiger').length).toBe(2);
  expect(neu.filter((o) => o.typ === 'diagramm').length).toBe(1);
  const u = neu.find((o) => o.typ === 'zeiger' && o.name === 'U');
  expect(Math.abs(u.winkel - 30 * GRAD)).toBeLessThan(1e-9);
  expect(u.massstab).toBe('U');
  const d = neu.find((o) => o.typ === 'diagramm');
  expect(d.quellen.length).toBe(2);
  expect(d.achsen.y2.einheit).toBe('A');
  await page.waitForTimeout(100);
  if (info.project.name === 'mac' && FOTOS) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    mkdirSync(FOTOS, { recursive: true });
    await page.screenshot({ path: `${FOTOS}/p4c-standbild-${info.project.name}.png` });
  }
  await zustand(page, (m) => m.rueckgaengig());
  expect((await objekte(page)).length).toBe(vorher);
  expect(fehler).toEqual([]);
});

for (const [sp, name] of [['de', 'Drehzeiger'], ['fr', 'Vecteur tournant'], ['en', 'Rotating phasor']]) {
  test(`Standbild ohne Maßstäbe (${sp}): Maßstäbe U und I, Legende mit Formelzeichen`, async ({ page }, info) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=' + sp);
    await waehle(page, info, name, 'o');
    await expect(fenster(page)).toBeVisible();
    await druecke(page, info, 'standbild');
    const zeilen = await page.evaluate(async () => {
      const { k } = await import(new URL('js/app.js', document.baseURI).href);
      const z = await import(new URL('js/kern/zeiger.js', document.baseURI).href);
      return z.legendenZeilen(k.seite().massstaebe);
    });
    expect(zeilen.length).toBe(2);
    expect(zeilen[0]).toMatch(/^U: 1\scm ≙ /);
    expect(zeilen[1]).toMatch(/^I: 1\scm ≙ /);
    expect(zeilen.join(' ')).not.toMatch(/spannung|strom/);
    expect(fehler).toEqual([]);
  });
}

test('Bildzeit beim Abspielen', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRotation(page, info);
  await fenster(page).locator('[data-name="zeige-effektiv"]').click();
  await fenster(page).locator('[data-name="zeige-summe"]').click();
  await druecke(page, info, 'abspielen');
  await page.waitForTimeout(200);
  await startBildzeit(page);
  await page.waitForTimeout(2000);
  const abstand = await stoppBildzeit(page);
  const s = await stand(page);
  const zeiten = s.bildzeiten.slice(-100);
  const mittel = zeiten.reduce((a, b) => a + b, 0) / zeiten.length;
  const max = Math.max(...zeiten);
  console.log(`[${info.project.name}] Zeichnen je Bild: Mittel ${mittel.toFixed(2)} ms, Max ${max.toFixed(2)} ms; Bildabstand Mittel ${abstand.mittel} ms, Max ${abstand.max} ms`);
  if (info.project.name === 'mac') {
    expect(mittel).toBeLessThanOrEqual(17);
    expect(abstand.mittel).toBeLessThanOrEqual(17.5);
  }
  expect(fehler).toEqual([]);
});

test('Bildschirmfotos hell und dunkel', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRotation(page, info);
  for (const n of ['zeige-effektiv', 'zeige-nulldurchgang']) await fenster(page).locator(`[data-name="${n}"]`).click();
  await druecke(page, info, 'neu');      // dritte Größe: Beschriftungen bleiben kollisionsfrei
  await setzeStart(page, info, 50);
  await fenster(page).locator('.fenster-inhalt').evaluate((e) => { e.scrollTop = 0; });
  if (FOTOS) mkdirSync(FOTOS, { recursive: true });
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/p4c-rotation-hell-${info.project.name}.png` });
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeEinstellung('thema', 'dunkel');
  });
  await page.waitForTimeout(150);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/p4c-rotation-dunkel-${info.project.name}.png` });
  expect(fehler).toEqual([]);
});
