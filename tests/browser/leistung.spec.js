// leistung.spec.js – 2 000 Freihandstriche: Zeichnen und Radieren bleiben flüssig (mittlere Bildzeit < 34 ms);
// 5 000 Objekte: Zoom per Mausrad bleibt bedienbar. Nur Projekte display4k und mac.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, mitte, erzeugeStriche, startBildzeit, stoppBildzeit, kamera } from './hilfen.js';

test.beforeEach(async ({}, info) => {
  test.skip(!['mac', 'display4k'].includes(info.project.name), 'Leistung nur am Mac und am 4K-Display');
});
test.setTimeout(90000);

/// Dauer des letzten vollständigen Zeichnens der Inhaltsebene (ms)
async function vollDauer(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.zeichner.plane('inhalt');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return Math.round(k.zeichner.dauer);
  });
}

async function fuelle(page, n) {
  const striche = erzeugeStriche(n, 330, 200);
  await zustand(page, (m, liste) => {
    const s = m.aktuelleSeite().id;
    m.fuehreAus({ art: 'gruppe', ops: liste.map((o) => ({ art: 'hinzufuegen', seite: s, objekt: o })) });
  }, striche);
  await page.waitForTimeout(300);
}

/// langer Zug mit vielen Bildern (je Punkt ein Bild)
function zickzack(cx, cy, n = 60) {
  const p = [];
  for (let i = 0; i <= n; i++) p.push([cx - 240 + i * 8, cy + (i % 2 ? -40 : 40)]);
  return p;
}

test('2 000 Striche: Zeichnen und Radieren mit mittlerer Bildzeit < 34 ms', async ({ page }, info) => {
  await oeffne(page, '?lang=de');
  await fuelle(page, 2000);
  expect(await zustand(page, (m) => m.aktuelleSeite().objekte.length)).toBe(2000);
  const [cx, cy] = await mitte(page);

  await startBildzeit(page);
  await ziehe(page, zickzack(cx, cy), 'stift', { schritte: 3 });
  const zeichnen = await stoppBildzeit(page);
  expect(await zustand(page, (m) => m.aktuelleSeite().objekte.length)).toBe(2001);

  await page.keyboard.press('e');
  await startBildzeit(page);
  await ziehe(page, zickzack(cx, cy - 20, 40), 'stift', { schritte: 3 });
  const radieren = await stoppBildzeit(page);
  const nach = await zustand(page, (m) => m.aktuelleSeite().objekte.length);

  // ein Rückgängig stellt nach dem Radierzug alle 2 001 Striche wieder her
  const t0 = Date.now();
  await page.keyboard.press('ControlOrMeta+z');
  const rueck = Date.now() - t0;
  expect(await zustand(page, (m) => m.aktuelleSeite().objekte.length)).toBe(2001);

  const voll = await vollDauer(page);
  const text = `[${info.project.name}] 2 000 Striche (volles Neuzeichnen ${voll} ms) – Zeichnen: Mittel ${zeichnen.mittel} ms, max ${zeichnen.max} ms (${zeichnen.n} Bilder); ` +
    `Radieren: Mittel ${radieren.mittel} ms, max ${radieren.max} ms (${radieren.n} Bilder, danach ${nach} Objekte); Rückgängig ${rueck} ms`;
  console.log(text);
  info.annotations.push({ type: 'Bildzeit 2000', description: text });
  expect(zeichnen.mittel).toBeLessThan(34);
  expect(radieren.mittel).toBeLessThan(34);
});

test('5 000 Objekte: Zoom per Mausrad bleibt bedienbar', async ({ page }, info) => {
  await oeffne(page, '?lang=de');
  await fuelle(page, 5000);
  const [cx, cy] = await mitte(page);
  await page.mouse.move(cx, cy);
  const z0 = (await kamera(page)).z;
  await startBildzeit(page);
  const t0 = Date.now();
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(16); }
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(16); }
  // auch das scharfe Nachzeichnen nach der Bewegung abwarten
  await page.waitForTimeout(300);
  const dauer = Date.now() - t0;
  const b = await stoppBildzeit(page);
  expect((await kamera(page)).z).toBeCloseTo(z0, 5);
  // Zeichnen danach geht weiter
  await ziehe(page, [[cx - 80, cy], [cx + 80, cy]], 'maus');
  expect(await zustand(page, (m) => m.aktuelleSeite().objekte.length)).toBe(5001);
  const voll = await vollDauer(page);
  const text = `[${info.project.name}] 5 000 Objekte (volles Neuzeichnen ${voll} ms) – Zoom: Mittel ${b.mittel} ms, max ${b.max} ms (${b.n} Bilder in ${dauer} ms)`;
  console.log(text);
  info.annotations.push({ type: 'Bildzeit 5000', description: text });
  // „bedienbar“: kein einzelnes Bild länger als 250 ms; die mittlere Bildzeit steht im Bericht
  expect(b.max).toBeLessThan(250);
});
