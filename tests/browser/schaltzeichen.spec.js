// schaltzeichen.spec.js – Werkzeug Schaltzeichen: alle Zeichen setzen (im 5-mm-Raster), Leitung rechtwinklig ziehen,
// Richtung wählen, Rückgängig, Dateiformat (Speichern und Laden über das Dokument) und keine Konsolenfehler.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ort, objekte, dokJson, sammleFehler, knopf, warteGespeichert } from './hilfen.js';

const ARTEN = ['widerstand', 'spule', 'kondensator', 'spannungsquelle', 'stromquelle', 'lampe', 'schalter', 'diode', 'voltmeter', 'amperemeter', 'masse', 'knoten'];

async function stil(page, teil) {
  await page.evaluate(async (t) => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.setzeStil('schaltzeichen', t); }, teil);
}
async function tippe(page, x, y) {
  const [sx, sy] = await ort(page, x, y);
  await page.mouse.click(sx, sy);
}

test('Schaltzeichen: alle Zeichen im Raster, Richtung, Leitung mit rechtem Winkel, Rückgängig', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Mausbedienung auf großer Fläche; das Handy-Profil prüft der zweite Test');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.setzeWerkzeug('schaltzeichen'); });
  expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('schaltzeichen');
  for (let i = 0; i < ARTEN.length; i++) {
    await stil(page, { schaltart: ARTEN[i], richtung: 0 });
    await tippe(page, 31 + (i % 6) * 30, 41.6 + Math.floor(i / 6) * 30);     // absichtlich neben dem Raster
  }
  let o = await objekte(page);
  expect(o.map((x) => x.art)).toEqual(ARTEN);
  for (const x of o) { expect(x.typ).toBe('schaltzeichen'); expect(x.x % 5).toBe(0); expect(x.y % 5).toBe(0); expect(x.drehung).toBeUndefined(); }
  expect(o[0].x).toBe(30);
  expect(o[0].y).toBe(40);
  // senkrechter Widerstand
  await stil(page, { schaltart: 'widerstand', richtung: 90 });
  await tippe(page, 30, 110);
  o = await objekte(page);
  expect(o[12].drehung).toBeCloseTo(Math.PI / 2, 9);
  // Leitung vom oberen Anschluss (30|100) nach rechts unten: knickt rechtwinklig
  await stil(page, { schaltart: 'leitung' });
  const a = await ort(page, 30, 100), b = await ort(page, 81, 121);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  await page.mouse.move(b[0], b[1]);
  await page.mouse.up();
  o = await objekte(page);
  expect(o[13].typ).toBe('polygon');
  expect(o[13].geschlossen).toBe(false);
  expect(o[13].punkte).toEqual([30, 100, 80, 100, 80, 120]);
  // gerade Leitung wird eine Strecke; ein Tipp ohne Weg legt nichts an
  const c = await ort(page, 80, 120), d = await ort(page, 119, 121);
  await page.mouse.move(c[0], c[1]); await page.mouse.down(); await page.mouse.move(d[0], d[1]); await page.mouse.up();
  await tippe(page, 150, 120);
  o = await objekte(page);
  expect(o).toHaveLength(15);
  expect(o[14].typ).toBe('strecke');
  expect(o[14].bis).toEqual([120, 120]);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath('schaltzeichen.png') });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekte(page)).toHaveLength(14);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await objekte(page)).toHaveLength(15);
  expect(fehler).toEqual([]);
});

test('Schaltzeichen: Kontextleiste in drei Sprachen, dunkle Tafel, Dokument bleibt beim Neuladen', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  for (const [lang, name] of [['fr', 'Résistance'], ['en', 'Resistor'], ['de', 'Widerstand']]) {
    await oeffne(page, '?lang=' + lang + '&thema=dunkel&tafel=schwarz');
    const t = await page.evaluate(async () => { const { t } = await import(new URL('js/i18n.js', document.baseURI).href); return [t('schalt.widerstand'), t('werkzeug.schaltzeichen.hilfe')]; });
    expect(t[0]).toBe(name);
    expect(t[1].length).toBeGreaterThan(40);
  }
  await zustand(page, (m) => {
    const s = m.aktuelleSeite().id;
    const st = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
    const arten = ['widerstand', 'spule', 'kondensator', 'spannungsquelle', 'stromquelle', 'lampe', 'schalter', 'diode', 'voltmeter', 'amperemeter', 'masse', 'knoten'];
    arten.forEach((art, i) => m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: { id: 'z' + i, typ: 'schaltzeichen', art, x: 20 + (i % 3) * 25, y: 30 + Math.floor(i / 3) * 20, groesse: 20, drehung: i === 8 ? Math.PI / 2 : undefined, stil: st } }));
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: info.outputPath('dunkel.png') });
  const vorher = JSON.parse(await dokJson(page));
  await warteGespeichert(page);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('canvas'));
  await expect.poll(async () => (await objekte(page)).length, { timeout: 8000 }).toBe(12);
  const nachher = await objekte(page);
  expect(nachher.map((x) => x.art)).toEqual(vorher.seiten[0].objekte.map((x) => x.art));
  expect(nachher[8].drehung).toBeCloseTo(Math.PI / 2, 9);
  expect(fehler).toEqual([]);
});
