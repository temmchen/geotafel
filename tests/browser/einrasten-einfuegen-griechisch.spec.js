// einrasten-einfuegen-griechisch.spec.js – Einrasten beim Verschieben und beim Verschieben einer Kopie (Vektor Kopf
// an Fuß, Raster, Einstellung aus = frei), „Bild / PDF einfügen“ als fester Knopf (Dateiauswahl nimmt Bilder und PDF,
// Bild aus der Zwischenablage) und die griechischen Buchstaben neben jedem Textfeld (Knopf αβγ, Tafel, \alpha getippt).
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, ort, sammleFehler } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
const A = { id: 'a', typ: 'vektor', von: [40, 80], bis: [90, 80], stil: STIL };
const B = { id: 'b', typ: 'vektor', von: [43, 60], bis: [63, 30], stil: STIL };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    for (const o of l) m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: o });
  }, liste);
}

async function werkzeug(page, id) {
  await page.evaluate(async (w) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeWerkzeug(w);
  }, id);
}

const einstellung = (page, name, wert) => page.evaluate(async ([n, w]) => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  k.setzeEinstellung(n, w);
}, [name, wert]);

const vek = async (page, id) => (await objekte(page)).find((o) => o.id === id);

test('Verschieben: der Fuß eines Vektors rastet an der Spitze des anderen ein', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [A, B]);
  await werkzeug(page, 'auswahl');
  // b am Schaft greifen und fast (1,4 mm daneben) Kopf an Fuß ablegen
  await zieheWelt(page, [[53, 45], [53 + 46, 45 + 21]], 'maus');
  const b = await vek(page, 'b');
  expect(b.von[0]).toBeCloseTo(90, 6);
  expect(b.von[1]).toBeCloseTo(80, 6);
  expect(b.bis[0]).toBeCloseTo(110, 6);
  expect(b.bis[1]).toBeCloseTo(50, 6);
  // Rückgängig: ein Schritt
  await zustand(page, (m) => m.rueckgaengig());
  expect((await vek(page, 'b')).von).toEqual([43, 60]);
  expect(fehler).toEqual([]);
});

test('Einstellung „Einrasten beim Verschieben“ aus: die Bewegung bleibt frei', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, [A, B]);
  await einstellung(page, 'objektFang', false);
  await werkzeug(page, 'auswahl');
  await zieheWelt(page, [[53, 45], [53 + 46, 45 + 21]], 'maus');
  const b = await vek(page, 'b');
  expect(Math.abs(b.von[0] - 89)).toBeLessThan(0.6);
  expect(Math.abs(b.von[1] - 81)).toBeLessThan(0.6);
  expect(Math.hypot(b.von[0] - 90, b.von[1] - 80)).toBeGreaterThan(0.5);
});

test('Verschieben am Raster: Endpunkte liegen danach wie gezeichnet auf dem Raster, ohne Raster-Fang frei', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, [{ id: 's', typ: 'strecke', von: [40, 40], bis: [70, 40], stil: STIL }]);
  await werkzeug(page, 'auswahl');
  await zieheWelt(page, [[55, 40], [55 + 20.8, 40 + 29.4]], 'maus');
  let s = await vek(page, 's');
  expect(s.von[0]).toBeCloseTo(60, 6);
  expect(s.von[1]).toBeCloseTo(70, 6);
  // auch mitten zwischen den Rasterpunkten abgelegt: rastet ein (Karo 5 mm)
  await zieheWelt(page, [[75, 70], [75 + 2.2, 70 + 2.2]], 'maus');
  s = await vek(page, 's');
  expect(s.von[0] % 5).toBeCloseTo(0, 6);
  expect(s.von[1] % 5).toBeCloseTo(0, 6);
  // Raster-Fang aus: bleibt, wo es abgelegt wurde
  await einstellung(page, 'rasterFang', false);
  await zieheWelt(page, [[75, 70], [75 + 2.2, 70 + 2.2]], 'maus');
  s = await vek(page, 's');
  expect(Math.abs(s.von[0] - 62.2)).toBeLessThan(0.6);
  expect(Math.abs((s.von[0] % 5) - 2.5)).toBeLessThan(1.5);
});

test('Verschieben: Kreis rastet mit dem Scheitel an einem Punkt ein, eine Strecke legt sich an einen Punkt', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, [
    { id: 'p', typ: 'punkt', x: 121.3, y: 62.7, stil: STIL },
    { id: 'k', typ: 'kreis', mitte: [60, 60], r: 15, stil: STIL },
    { id: 's', typ: 'strecke', von: [40, 120], bis: [80, 120], stil: STIL },
  ]);
  await werkzeug(page, 'auswahl');
  // Kreis am Rand greifen; sein rechter Scheitel (75|60) kommt fast auf den Punkt
  await zieheWelt(page, [[60, 45], [60 + 45.5, 45 + 3.4]], 'maus');
  const k = await vek(page, 'k');
  expect(k.mitte[0] + k.r).toBeCloseTo(121.3, 6);
  expect(k.mitte[1]).toBeCloseTo(62.7, 6);
  // Strecke so verschieben, dass sie fast durch den Punkt läuft → sie läuft genau hindurch
  await zieheWelt(page, [[50, 120], [50 + 62, 120 - 56.4]], 'maus');
  const s = await vek(page, 's');
  expect(s.von[1]).toBeCloseTo(62.7, 6);
  expect(s.bis[1]).toBeCloseTo(62.7, 6);
});

test('Verschieben: Texte stellen sich in eine Flucht', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'text');
  const texte = async () => (await objekte(page)).filter((o) => o.typ === 'text');
  for (const [x, y, t] of [[40, 40, 'Erste Zeile'], [83.7, 71.3, 'Zweite']]) {
    const p = await ort(page, x, y);
    await page.mouse.click(p[0], p[1]);
    await page.keyboard.type(t);
    await page.keyboard.press('Escape');
  }
  await expect.poll(async () => (await texte()).length).toBe(2);
  await werkzeug(page, 'auswahl');
  const grenzen = () => page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { grenzen: g } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    return k.seite().objekte.filter((o) => o.typ === 'text').map((o) => g(o));
  });
  let [g1, g2] = await grenzen();
  // zweiten Text greifen und fast linksbündig unter den ersten schieben
  const gx = (g2[0] + g2[2]) / 2, gy = (g2[1] + g2[3]) / 2;
  await zieheWelt(page, [[gx, gy], [gx - (g2[0] - g1[0]) + 1.2, gy + 9.3]], 'maus');
  [g1, g2] = await grenzen();
  expect(g2[0]).toBeCloseTo(g1[0], 5);
});

test.describe('mit Maus', () => {
  test.skip(({ isMobile }) => !!isMobile, 'nur mit Maus');

  test('Kopie verschieben aus dem Kontextmenü rastet Kopf an Fuß ein (2·a)', async ({ page }) => {
    await oeffne(page, '?lang=de');
    await lege(page, [A]);
    await werkzeug(page, 'auswahl');
    const p = (await ort(page, 60, 80)).map(Math.round);
    await page.mouse.move(p[0], p[1]);
    await page.mouse.click(p[0], p[1], { button: 'right' });
    await page.getByRole('menuitem', { name: 'Kopie verschieben', exact: true }).click();
    const z = (await ort(page, 60 + 49, 81.2)).map(Math.round);
    await page.mouse.move(z[0], z[1], { steps: 8 });
    await page.mouse.click(z[0], z[1]);
    const liste = (await objekte(page)).filter((o) => o.typ === 'vektor');
    expect(liste.length).toBe(2);
    const neu = liste.find((o) => o.id !== 'a');
    expect(neu.von[0]).toBeCloseTo(90, 6);
    expect(neu.von[1]).toBeCloseTo(80, 6);
    expect(neu.bis[0]).toBeCloseTo(140, 6);
  });

  test('Kontextmenü im Leeren bietet Bild/PDF und Zwischenablage an', async ({ page }) => {
    await oeffne(page, '?lang=de');
    const p = (await ort(page, 120, 60)).map(Math.round);
    await page.mouse.click(p[0], p[1], { button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Bild oder PDF hier einfügen …', exact: true })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Aus Zwischenablage einfügen (Bildschirmfoto)', exact: true })).toBeVisible();
  });
});

test('Bild / PDF einfügen: fester Knopf, Dateiauswahl nimmt Bild und PDF', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const knopf = page.locator('.gt-wz[data-id="bildEinfuegen"]');
  await expect(knopf).toHaveCount(1);
  const wahl = page.waitForEvent('filechooser');
  await knopf.evaluate((b) => b.click());
  const fc = await wahl;
  expect(await page.locator('input.bild-feld').getAttribute('accept')).toContain('application/pdf');
  await fc.setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await expect.poll(async () => (await objekte(page)).filter((o) => o.typ === 'bild').length).toBe(1);
  expect(fehler).toEqual([]);
});

test('PDF über „Bild / PDF einfügen“: jede Seite wird eine Tafelseite', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const wahl = page.waitForEvent('filechooser');
  await page.locator('.gt-wz[data-id="bildEinfuegen"]').evaluate((b) => b.click());
  await (await wahl).setFiles('tests/browser/daten/arbeitsblatt-2seiten.pdf');
  // die leere Startseite wird ersetzt
  await expect.poll(async () => zustand(page, (m) => m.zustand.dok.seiten.map((x) => x.name)), { timeout: 20000 })
    .toEqual(['arbeitsblatt-2seiten (1/2)', 'arbeitsblatt-2seiten (2/2)']);
});

test('Bild aus der Zwischenablage (Einfügen-Ereignis mit Bildschirmfoto)', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox gibt einem nachgestellten Einfügen-Ereignis keine Zwischenablage mit');
  await oeffne(page, '?lang=de');
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'Bildschirmfoto.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, PNG);
  await expect.poll(async () => (await objekte(page)).filter((o) => o.typ === 'bild').length).toBe(1);
});

test('Griechische Buchstaben im Text-Werkzeug: Knopf αβγ, Tafel, \\alpha getippt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'text');
  await zieheWelt(page, [[60, 40]], 'maus');
  const feld = page.locator('textarea.gt-texteingabe');
  await expect(feld).toBeFocused();
  const knopf = page.getByRole('button', { name: 'Griechische Buchstaben', exact: true });
  await expect(knopf).toBeVisible();
  await page.waitForTimeout(750);     // Nachklick-Sperre des Textfelds abwarten
  await feld.pressSequentially('U = \\omega ');
  await expect(feld).toHaveValue('U = ω ');
  await knopf.click();
  const tafel = page.getByRole('group', { name: 'Griechische Buchstaben einfügen' });
  await expect(tafel).toBeVisible();
  await tafel.getByRole('button', { name: 'φ (\\varphi)', exact: true }).click();
  await tafel.getByRole('button', { name: 'Ω (\\Omega)', exact: true }).click();
  await expect(feld).toHaveValue('U = ω φΩ');
  await expect(feld).toBeFocused();
  // Esc schließt erst die Tafel, das Feld bleibt offen
  await page.keyboard.press('Escape');
  await expect(tafel).toBeHidden();
  await expect(feld).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(feld).toHaveCount(0);
  await expect(knopf).toBeHidden();
  const text = (await objekte(page)).find((o) => o.typ === 'text');
  expect(text.text).toBe('U = ω φΩ');
  expect(fehler).toEqual([]);
});

test('Griechisch: Regeln für Felder und getippte Namen', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const r = await page.evaluate(async () => {
    const m = await import(new URL('js/oberflaeche/griechisch-tasten.js', document.baseURI).href);
    const feld = (art, f = () => {}) => { const e = document.createElement(art); f(e); return e; };
    const formel = document.createElement('div');
    formel.className = 'gt-formel';
    const innen = feld('input', (e) => { e.type = 'text'; });
    formel.appendChild(innen);
    return {
      text: m.istTextfeld(feld('input', (e) => { e.type = 'text'; })),
      flaeche: m.istTextfeld(feld('textarea')),
      zahl: m.istTextfeld(feld('input', (e) => { e.type = 'text'; e.inputMode = 'decimal'; })),
      regler: m.istTextfeld(feld('input', (e) => { e.type = 'range'; })),
      formel: m.istTextfeld(innen),
      aus: m.istTextfeld(feld('input', (e) => { e.type = 'text'; e.dataset.griechisch = 'aus'; })),
      mitte: m.ersetzeGetippt('\\alpha + \\beta', 8),
      ende: m.ersetzeGetippt('x\\phi').text,
      fremd: m.ersetzeGetippt('\\frac a').text,
      anzahl: m.GRIECHISCH_TASTEN.length,
    };
  });
  expect(r.text).toBe(true);
  expect(r.flaeche).toBe(true);
  expect(r.zahl).toBe(false);
  expect(r.regler).toBe(false);
  expect(r.formel).toBe(false);
  expect(r.aus).toBe(false);
  expect(r.mitte).toEqual({ text: 'α + \\beta', marke: 3 });
  expect(r.ende).toBe('x\\phi');
  expect(r.fremd).toBe('\\frac a');
  expect(r.anzahl).toBe(40);
});
