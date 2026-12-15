// kontextmenue-maus.spec.js – das Kontextmenü mit der echten Maus des Browsers (page.mouse, keine nachgestellten
// Zeigerereignisse) in jedem Browser: Rechtsklick öffnet nur das eigene Menü, „Verschieben“, „Drehen“ und
// „Kopie verschieben“ folgen der Maus ohne gedrückte Taste, Klick legt ab, Esc bricht ab; ctrl + Klick am Mac.
// Dazu die Reihenfolge von Windows und Linux (ctrl + Klick wählt nur; „contextmenu“ kommt erst beim Loslassen)
// und die Sperren gegen Textauswahl und System-Menü beim langen Drücken mit dem Finger.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, objekte, dokJson, ort, sammleFehler } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
const STRECKE = { id: 's', typ: 'strecke', von: [40, 70], bis: [100, 70], stil: STIL };

async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    for (const o of l) m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: o });
  }, liste);
}

const auswahl = (page) => zustand(page, (m) => [...m.zustand.auswahl].sort());
const punkt = (page, name) => page.getByRole('menuitem', { name, exact: true });
/// Fensterort eines Weltpunkts in ganzen Pixeln (WebKit und Firefox runden die Koordinaten der echten Maus)
const pixel = async (page, x, y) => (await ort(page, x, y)).map(Math.round);

/// merkt jedes Ereignis „contextmenu“ der Seite; browserMenue() nennt die, die der Browser selbst beantwortet hätte
async function merkeMenues(page) {
  await page.evaluate(() => {
    window.__menues = [];
    window.addEventListener('contextmenu', (e) => window.__menues.push(e), true);
  });
}
const menues = (page) => page.evaluate(() => window.__menues.map((e) => ({
  ziel: (e.target.closest && e.target.closest('.menue')) ? 'menue' : (e.target.id || e.target.tagName),
  verhindert: e.defaultPrevented,
})));

async function rechts(page, p) {
  await page.mouse.move(p[0], p[1]);
  await page.mouse.click(p[0], p[1], { button: 'right' });
}

test.describe('echte Maus', () => {
  test.skip(({ isMobile }) => !!isMobile, 'nur mit Maus');

  test('Rechtsklick öffnet das eigene Menü, das Menü des Browsers bleibt aus', async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    await merkeMenues(page);
    const a = await pixel(page, 70, 70);
    await rechts(page, a);
    await expect(punkt(page, 'Verschieben')).toBeVisible();
    await expect(punkt(page, 'Drehen')).toBeVisible();
    await expect(punkt(page, 'Kopie verschieben')).toBeVisible();
    expect(await auswahl(page)).toEqual(['s']);
    let liste = await menues(page);
    expect(liste.length).toBeGreaterThan(0);
    expect(liste.filter((m) => !m.verhindert)).toEqual([]);
    // zweiter Rechtsklick auf das offene Menü (es liegt unter dem Zeiger): auch dort kein Menü des Browsers
    await page.mouse.click(a[0] + 12, a[1] + 12, { button: 'right' });
    liste = await menues(page);
    expect(liste.length).toBeGreaterThan(1);
    expect(liste.filter((m) => !m.verhindert)).toEqual([]);
    // Rechtsklick ins Leere: eigenes Menü der Tafel
    await page.keyboard.press('Escape');
    const leer = await pixel(page, 60, 130);
    await rechts(page, leer);
    await expect(punkt(page, 'Alles wählen')).toBeVisible();
    expect((await menues(page)).filter((m) => !m.verhindert)).toEqual([]);
    expect(fehler).toEqual([]);
  });

  test('Verschieben: folgt der Maus ohne Taste, Esc bricht ab, Klick legt ab', async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    const vorher = await dokJson(page);
    const a = await pixel(page, 70, 70), b = await pixel(page, 130, 110);
    await rechts(page, a);
    await punkt(page, 'Verschieben').click();
    await page.mouse.move(b[0], b[1], { steps: 8 });
    expect(await dokJson(page)).toBe(vorher);              // nur Vorschau
    await page.keyboard.press('Escape');
    await page.mouse.move(b[0] + 30, b[1] + 20, { steps: 3 });
    await page.mouse.click(b[0] + 30, b[1] + 20);          // Klick ins Leere nach dem Abbruch ändert nichts
    expect(await dokJson(page)).toBe(vorher);
    await rechts(page, a);
    await punkt(page, 'Verschieben').click();
    await page.mouse.move(b[0], b[1], { steps: 8 });
    await page.mouse.click(b[0], b[1]);
    const [s] = await objekte(page);
    expect(s.von[0]).toBeCloseTo(100, 0);
    expect(s.von[1]).toBeCloseTo(110, 0);
    expect(s.bis[0]).toBeCloseTo(160, 0);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });

  test('Drehen: dreht mit der Maus ohne Taste um die Mitte, Klick legt ab', async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    const vorher = await dokJson(page);
    const a = await pixel(page, 70, 70);
    await rechts(page, a);
    await punkt(page, 'Drehen').click();
    // Bezug rechts der Mitte, dann im Bogen nach oben (rastet bei 90°)
    const rechtsDavon = await pixel(page, 110, 70);
    await page.mouse.move(rechtsDavon[0], rechtsDavon[1]);
    for (const w of [0.3, 0.6, 0.9, 1.2, 1.5, 92 * Math.PI / 180]) {
      const p = await pixel(page, 70 + 40 * Math.cos(w), 70 - 40 * Math.sin(w));
      await page.mouse.move(p[0], p[1], { steps: 2 });
    }
    expect(await dokJson(page)).toBe(vorher);
    const ende = await pixel(page, 70 + 40 * Math.cos(92 * Math.PI / 180), 70 - 40 * Math.sin(92 * Math.PI / 180));
    await page.mouse.click(ende[0], ende[1]);
    const [s] = await objekte(page);
    expect(s.von[0]).toBeCloseTo(70, 3);
    expect(s.bis[0]).toBeCloseTo(70, 3);
    expect(s.von[1]).toBeCloseTo(100, 3);
    expect(s.bis[1]).toBeCloseTo(40, 3);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });

  test('Kopie verschieben: Kopie hängt an der Maus, Esc lässt nichts zurück, Klick legt sie ab', async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    const vorher = await dokJson(page);
    const a = await pixel(page, 70, 70), b = await pixel(page, 140, 120);
    await rechts(page, a);
    await punkt(page, 'Kopie verschieben').click();
    await page.mouse.move(b[0], b[1], { steps: 8 });
    await page.keyboard.press('Escape');
    expect(await dokJson(page)).toBe(vorher);
    await rechts(page, a);
    await punkt(page, 'Kopie verschieben').click();
    await page.mouse.move(b[0], b[1], { steps: 8 });
    expect(await dokJson(page)).toBe(vorher);
    await page.mouse.click(b[0], b[1]);
    const liste = await objekte(page);
    expect(liste).toHaveLength(2);
    expect(liste[0].von).toEqual([40, 70]);
    expect(liste[1].von[0]).toBeCloseTo(110, 0);
    expect(liste[1].von[1]).toBeCloseTo(120, 0);
    expect(await auswahl(page)).toEqual([liste[1].id]);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await dokJson(page)).toBe(vorher);
    expect(fehler).toEqual([]);
  });

  test('am Mac: ctrl + Klick öffnet dasselbe Menü, kein Menü des Browsers', async ({ page }) => {
    const apple = await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || ''));
    test.skip(!apple, 'nur am Mac');
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    await merkeMenues(page);
    const vorher = await dokJson(page);
    const a = await pixel(page, 70, 70), b = await pixel(page, 130, 110);
    await page.mouse.move(a[0], a[1]);
    await page.keyboard.down('Control');
    await page.mouse.click(a[0], a[1]);
    await page.keyboard.up('Control');
    await expect(punkt(page, 'Verschieben')).toBeVisible();
    expect(await auswahl(page)).toEqual(['s']);
    expect((await menues(page)).filter((m) => !m.verhindert)).toEqual([]);
    expect(await dokJson(page)).toBe(vorher);              // der ctrl + Klick selbst hat nichts verschoben
    await punkt(page, 'Verschieben').click();
    await page.mouse.move(b[0], b[1], { steps: 6 });
    await page.mouse.click(b[0], b[1]);
    const [s] = await objekte(page);
    expect(s.von[0]).toBeCloseTo(100, 0);
    expect(s.von[1]).toBeCloseTo(110, 0);
    expect(fehler).toEqual([]);
  });
});

test.describe('Windows und Linux', () => {
  test.skip(({ isMobile }) => !!isMobile, 'nur mit Maus');

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32', configurable: true });
      Object.defineProperty(Navigator.prototype, 'userAgent', {
        get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
        configurable: true,
      });
    });
  });

  /// Zeigerereignis der Maus auf der Tafel (Fensterort)
  async function maus(page, name, p, opt = {}) {
    await page.evaluate(async ({ name: n, p: q, opt: o }) => {
      document.getElementById('flaeche').dispatchEvent(new PointerEvent(n, {
        pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true,
        button: o.button ?? -1, buttons: o.buttons ?? 0, ctrlKey: !!o.ctrl, width: 1, height: 1,
      }));
      await new Promise((r) => requestAnimationFrame(r));
    }, { name, p, opt });
  }

  /// „contextmenu“ wie beim Loslassen der rechten Taste: an das Element unter dem Zeiger; true = vom Browser beantwortet
  const browserMenueBei = (page, p) => page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    const offen = el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
    return { offen, imMenue: !!el.closest('.menue') };
  }, p);

  test('ctrl + Klick öffnet kein Menü, er wählt nur', async ({ page }) => {
    await oeffne(page, '?lang=de');
    expect(await page.evaluate(() => navigator.platform)).toBe('Win32');
    await lege(page, [STRECKE]);
    await page.keyboard.press('v');
    const a = await pixel(page, 70, 70);
    await maus(page, 'pointerdown', a, { button: 0, buttons: 1, ctrl: true });
    await maus(page, 'pointerup', a, { button: 0, ctrl: true });
    await expect(page.locator('.menue')).toHaveCount(0);
    expect(await auswahl(page)).toEqual(['s']);
    // die rechte Taste öffnet das Menü weiterhin
    await maus(page, 'pointerdown', a, { button: 2, buttons: 2 });
    await expect(punkt(page, 'Verschieben')).toBeVisible();
  });

  test('„contextmenu“ erst beim Loslassen: auch über dem eigenen Menü kein Menü des Browsers', async ({ page }) => {
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    const a = await pixel(page, 70, 70);
    await maus(page, 'pointerdown', a, { button: 2, buttons: 2 });
    await expect(punkt(page, 'Verschieben')).toBeVisible();
    let r = await browserMenueBei(page, a);
    expect(r.offen).toBe(false);
    // und mitten im Menü, das am Zeiger aufgeklappt ist
    const innen = await page.evaluate(() => { const q = document.querySelector('.menue').getBoundingClientRect(); return [Math.round(q.left + 14), Math.round(q.top + 14)]; });
    expect(Math.hypot(innen[0] - a[0], innen[1] - a[1])).toBeLessThan(40);
    r = await browserMenueBei(page, innen);
    expect(r).toEqual({ offen: false, imMenue: true });
    await maus(page, 'pointerup', a, { button: 2 });
    await expect(punkt(page, 'Verschieben')).toBeVisible(); // Loslassen schließt es nicht und wählt nichts
    await page.keyboard.press('Escape');
    // nahe der unteren rechten Ecke klappt das Menü nach links oben auf
    const g = await page.evaluate(() => { const q = document.getElementById('flaeche').getBoundingClientRect(); return [Math.round(q.right - 6), Math.round(q.bottom - 6)]; });
    await maus(page, 'pointerdown', g, { button: 2, buttons: 2 });
    await expect(page.locator('.menue')).toHaveCount(1);
    r = await browserMenueBei(page, g);
    expect(r.offen).toBe(false);
    await maus(page, 'pointerup', g, { button: 2 });
    await expect(page.locator('.menue')).toHaveCount(1);
  });
});

test.describe('Finger', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'nur mit Touch');

  test('langes Drücken: eigenes Menü, keine Textauswahl, kein System-Menü', async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await lege(page, [STRECKE]);
    await page.keyboard.press('v');
    await merkeMenues(page);
    const p = await ort(page, 70, 70);
    // Sperren, auf die sich Safari am iPhone und iPad stützt: keine Auswahl, keine Lupe, kein Vorschau-Menü
    const stil = await page.evaluate(() => {
      const lies = (el) => { const c = getComputedStyle(el); return { wahl: c.userSelect || c.webkitUserSelect, tippen: c.touchAction, menue: c.webkitTouchCallout }; };
      return { kann: CSS.supports('-webkit-touch-callout', 'none'), flaeche: lies(document.getElementById('flaeche')), body: lies(document.body) };
    });
    // (WebKit nennt bei Kindern den Wert „auto“ = wie das Elternelement)
    expect(stil.body.wahl).toBe('none');
    expect(['none', 'auto']).toContain(stil.flaeche.wahl);
    expect(stil.flaeche.tippen).toBe('none');
    if (stil.kann) expect(stil.body.menue).toBe('none');
    await page.evaluate(async (q) => {
      const el = document.getElementById('flaeche');
      const sende = (n, tasten) => el.dispatchEvent(new PointerEvent(n, {
        pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true,
        button: 0, buttons: tasten, pressure: tasten ? 0.5 : 0, width: 50, height: 50,
      }));
      sende('pointerdown', 1);
      await new Promise((r) => setTimeout(r, 700));
      // Safari und Chrome melden das lange Drücken zusätzlich als „contextmenu“
      const ziel = document.elementFromPoint(q[0], q[1]);
      ziel.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: q[0], clientY: q[1] }));
      sende('pointerup', 0);
    }, p);
    await expect(punkt(page, 'Verschieben')).toBeVisible();
    expect(await auswahl(page)).toEqual(['s']);
    expect((await menues(page)).filter((m) => !m.verhindert)).toEqual([]);
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
    // das Menü selbst: Text nicht wählbar
    const wahl = await page.evaluate(() => {
      const werte = [];
      for (let el = document.querySelector('.menue .menue-text'); el && el !== document.body; el = el.parentElement) { const c = getComputedStyle(el); werte.push(c.userSelect || c.webkitUserSelect); }
      return werte;
    });
    expect(wahl.filter((w) => w !== 'none' && w !== 'auto')).toEqual([]);
    expect(fehler).toEqual([]);
  });
});
