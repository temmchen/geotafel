// kontextmenue.spec.js – Kontextmenü auf einem Objekt (Rechtsklick, am Mac auch ctrl + Klick, langes Drücken):
// „Verschieben“, „Drehen“ und „Kopie verschieben“ hängen die Auswahl an den Zeiger (Maus) bzw. an den nächsten Zug
// (Finger); Klick oder Loslassen legt ab, Esc bricht ab; je ein Rückgängig-Schritt. Dazu Kopieren → „Hier einfügen“.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, zieheWelt, objekte, dokJson, ort, sammleFehler } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.7, art: 'voll' };
const STRECKE = { id: 's', typ: 'strecke', von: [40, 70], bis: [100, 70], stil: STIL };

async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    for (const o of l) m.fuehreAus({ art: 'hinzufuegen', seite: s, objekt: o });
  }, liste);
}

const auswahl = (page) => zustand(page, (m) => [...m.zustand.auswahl].sort());
const werkzeug = (page) => zustand(page, (m) => m.zustand.werkzeug);
const menue = (page) => page.locator('.menue .menue-punkt').allTextContents();
const punkt = (page, name) => page.getByRole('menuitem', { name, exact: true });

/// Zeigerereignis der Maus auf der Tafel am Weltpunkt (mm)
async function maus(page, name, x, y, opt = {}) {
  const p = await ort(page, x, y);
  await page.evaluate(async ({ name: n, p: q, opt: o }) => {
    document.getElementById('flaeche').dispatchEvent(new PointerEvent(n, {
      pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true,
      button: o.button ?? -1, buttons: o.buttons ?? 0, ctrlKey: !!o.ctrl, shiftKey: !!o.umschalt, width: 1, height: 1,
    }));
    await new Promise((r) => requestAnimationFrame(r));
  }, { name, p, opt });
}

async function rechtsklick(page, x, y) {
  await maus(page, 'pointerdown', x, y, { button: 2, buttons: 2 });
  await maus(page, 'pointerup', x, y, { button: 2 });
}

/// Maus ohne Taste über die Weltpunkte bewegen (Schweben)
async function schwebe(page, punkte) {
  for (const [x, y] of punkte) await maus(page, 'pointermove', x, y);
}

async function klick(page, x, y) {
  await maus(page, 'pointerdown', x, y, { button: 0, buttons: 1 });
  await maus(page, 'pointerup', x, y, { button: 0 });
}

/// langes Drücken mit dem Finger am Weltpunkt (öffnet das Kontextmenü)
async function langDruck(page, x, y) {
  const p = await ort(page, x, y);
  await page.evaluate(async (q) => {
    const el = document.getElementById('flaeche');
    const sende = (n, tasten) => el.dispatchEvent(new PointerEvent(n, {
      pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: q[0], clientY: q[1], bubbles: true, cancelable: true,
      button: 0, buttons: tasten, pressure: tasten ? 0.5 : 0, width: 50, height: 50,
    }));
    sende('pointerdown', 1);
    await new Promise((r) => setTimeout(r, 700));
    sende('pointerup', 0);
  }, p);
}

test('Rechtsklick auf ein Objekt (bei jedem Werkzeug): Menü mit Verschieben, Drehen, Kopie verschieben', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  expect(await werkzeug(page)).toBe('stift');
  await rechtsklick(page, 70, 70);
  expect(await menue(page)).toEqual(['Verschieben', 'Drehen', 'Kopie verschieben', 'Kopieren', 'Ausschneiden', 'Eigenschaften',
    'Sperren', 'Nach vorne', 'Nach hinten', 'Ausblenden', 'Löschen']);
  expect(await page.locator('.menue [role="separator"]').count()).toBe(3);
  expect(await auswahl(page)).toEqual(['s']);
  // Esc schließt das Menü, nichts ist geändert
  await page.keyboard.press('Escape');
  await expect(page.locator('.menue')).toHaveCount(0);
  expect((await objekte(page))[0].von).toEqual([40, 70]);
  expect(fehler).toEqual([]);
});

test('Verschieben aus dem Menü: Objekt folgt der Maus, Klick legt ab, ein Rückgängig-Schritt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  const vorher = await dokJson(page);
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Verschieben').click();
  expect(await werkzeug(page)).toBe('auswahl');
  expect(await auswahl(page)).toEqual(['s']);
  // Schweben allein ändert das Dokument nicht (nur Vorschau)
  await schwebe(page, [[90, 80], [120, 100], [130, 110]]);
  expect(await dokJson(page)).toBe(vorher);
  await klick(page, 130, 110);
  const [s] = await objekte(page);
  // der angeklickte Punkt (70|70) liegt jetzt unter dem Zeiger (130|110)
  expect(s.von[0]).toBeCloseTo(100, 3);
  expect(s.von[1]).toBeCloseTo(110, 3);
  expect(s.bis[0]).toBeCloseTo(160, 3);
  expect(await auswahl(page)).toEqual(['s']);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Drehen aus dem Menü: Objekt dreht mit der Maus um seine Mitte (rastet), Klick legt ab', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  const vorher = await dokJson(page);
  await page.keyboard.press('v');
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Drehen').click();
  // Bezug rechts der Mitte (70|70), dann im Bogen nach oben: +90° (2° daneben rastet ein)
  const w = 92 * Math.PI / 180;
  await schwebe(page, [[110, 70], [70 + 40 * Math.cos(0.8), 70 - 40 * Math.sin(0.8)], [70 + 40 * Math.cos(w), 70 - 40 * Math.sin(w)]]);
  expect(await dokJson(page)).toBe(vorher);
  await klick(page, 70 + 40 * Math.cos(w), 70 - 40 * Math.sin(w));
  const [s] = await objekte(page);
  expect(Math.hypot(s.bis[0] - s.von[0], s.bis[1] - s.von[1])).toBeCloseTo(60, 6);
  expect(s.von[0]).toBeCloseTo(70, 6);
  expect(s.bis[0]).toBeCloseTo(70, 6);
  expect(s.von[1]).toBeCloseTo(100, 6);     // Anfang (links) liegt nach +90° unten
  expect(s.bis[1]).toBeCloseTo(40, 6);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Kopie verschieben: Kopie hängt an der Maus, Klick legt sie ab (ein Rückgängig-Schritt)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  const vorher = await dokJson(page);
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Kopie verschieben').click();
  await schwebe(page, [[100, 100], [140, 120]]);
  expect(await dokJson(page)).toBe(vorher);              // die Kopie entsteht erst beim Ablegen
  await klick(page, 140, 120);
  const liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[0].von).toEqual([40, 70]);                // das Original bleibt
  expect(liste[1].von[0]).toBeCloseTo(110, 3);           // die Kopie: derselbe Punkt unter dem Zeiger
  expect(liste[1].von[1]).toBeCloseTo(120, 3);
  expect(await auswahl(page)).toEqual([liste[1].id]);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await dokJson(page)).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Esc bricht Verschieben und Kopie verschieben ab; ein neuer Rechtsklick ebenso', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  const vorher = await dokJson(page);
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Verschieben').click();
  await schwebe(page, [[120, 100]]);
  await page.keyboard.press('Escape');
  await klick(page, 150, 130);                            // gewöhnlicher Klick ins Leere: hebt nur die Auswahl auf
  expect(await dokJson(page)).toBe(vorher);
  expect(await auswahl(page)).toEqual([]);
  // neuer Rechtsklick während des Verschiebens bricht ab und öffnet das Menü wieder
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Verschieben').click();
  await schwebe(page, [[120, 100]]);
  await rechtsklick(page, 70, 70);
  expect(await dokJson(page)).toBe(vorher);
  await punkt(page, 'Kopie verschieben').click();
  await schwebe(page, [[120, 100]]);
  await page.keyboard.press('Escape');
  expect(await dokJson(page)).toBe(vorher);               // keine Kopie entstanden
  // Kopie ohne Bewegung (Klick an derselben Stelle): 5 mm versetzt wie beim Duplizieren
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Kopie verschieben').click();
  await klick(page, 70, 70);
  const liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[1].von).toEqual([45, 75]);
  expect(fehler).toEqual([]);
});

test('Finger: langes Drücken öffnet das Menü; nach „Verschieben“ zählt der nächste Zug (auch neben dem Objekt)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  await page.keyboard.press('v');
  await langDruck(page, 70, 70);
  await expect(punkt(page, 'Verschieben')).toBeVisible();
  await punkt(page, 'Verschieben').click();
  await zieheWelt(page, [[150, 120], [170, 135]], 'finger');
  let [s] = await objekte(page);
  expect(s.von[0]).toBeCloseTo(60, 3);
  expect(s.von[1]).toBeCloseTo(85, 3);
  // Drehen mit dem Finger: der Zug um die Mitte (90|85) dreht um den überstrichenen Winkel
  await langDruck(page, 90, 85);
  await punkt(page, 'Drehen').click();
  await zieheWelt(page, [[130, 85], [90 + 40 * Math.cos(0.8), 85 - 40 * Math.sin(0.8)], [90, 45]], 'finger');
  [s] = await objekte(page);
  expect(s.von[0]).toBeCloseTo(90, 6);
  expect(s.bis[0]).toBeCloseTo(90, 6);
  expect(fehler).toEqual([]);
});

test('Rechtsklick im Rahmen einer Mehrfachauswahl gilt der Auswahl; Verschieben nimmt alle mit', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE, { id: 't', typ: 'strecke', von: [40, 110], bis: [100, 110], stil: STIL }]);
  await zustand(page, (m) => { m.setzeWerkzeug('auswahl'); m.setzeAuswahl(['s', 't']); });
  await rechtsklick(page, 70, 90);                        // zwischen den beiden Strecken
  expect(await auswahl(page)).toEqual(['s', 't']);
  expect(await menue(page)).toContain('Gruppieren');
  await punkt(page, 'Verschieben').click();
  await schwebe(page, [[80, 95], [90, 100]]);
  await klick(page, 90, 100);
  const liste = await objekte(page);
  expect(liste[0].von[0]).toBeCloseTo(60, 3);
  expect(liste[0].von[1]).toBeCloseTo(80, 3);
  expect(liste[1].von[0]).toBeCloseTo(60, 3);
  expect(liste[1].von[1]).toBeCloseTo(120, 3);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await objekte(page))[1].von).toEqual([40, 110]);
  expect(fehler).toEqual([]);
});

test('gesperrtes Objekt: Verschieben und Drehen sind aus, Kopie verschieben geht', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, [{ ...STRECKE, gesperrt: true }]);
  await rechtsklick(page, 70, 70);
  await expect(punkt(page, 'Verschieben')).toBeDisabled();
  await expect(punkt(page, 'Drehen')).toBeDisabled();
  await expect(punkt(page, 'Entsperren')).toBeEnabled();
  // die Kopie eines gesperrten Objekts ist frei
  await punkt(page, 'Kopie verschieben').click();
  await schwebe(page, [[80, 100]]);
  await klick(page, 80, 100);
  const liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[0].von).toEqual([40, 70]);
  expect(liste[1].gesperrt).toBeFalsy();
  expect(liste[1].von[0]).toBeCloseTo(50, 3);
  expect(liste[1].von[1]).toBeCloseTo(100, 3);
});

test('Kopieren im Menü, Rechtsklick ins Leere: „Hier einfügen“ setzt die Kopie an die Stelle', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  await rechtsklick(page, 70, 70);
  await punkt(page, 'Kopieren').click();
  await rechtsklick(page, 60, 120);                       // (auch am schmalen Bildschirm im Sichtbaren)
  expect(await menue(page)).toEqual(['Hier einfügen', 'Bild oder PDF hier einfügen …', 'Aus Zwischenablage einfügen (Bildschirmfoto)', 'Tafel wählen', 'Alles wählen']);
  await punkt(page, 'Hier einfügen').click();
  const liste = await objekte(page);
  expect(liste).toHaveLength(2);
  expect(liste[1].von[0]).toBeCloseTo(30, 3);             // Mitte der Kopie am Ort des Rechtsklicks
  expect(liste[1].von[1]).toBeCloseTo(120, 3);
  expect(fehler).toEqual([]);
});

test('am Mac öffnet ctrl + Klick das Kontextmenü (sonst wählt er nur)', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  await page.keyboard.press('v');
  const apple = await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || ''));
  await maus(page, 'pointerdown', 70, 70, { button: 0, buttons: 1, ctrl: true });
  await maus(page, 'pointerup', 70, 70, { button: 0, ctrl: true });
  if (apple) await expect(punkt(page, 'Verschieben')).toBeVisible();
  else await expect(page.locator('.menue')).toHaveCount(0);
  expect(await auswahl(page)).toEqual(['s']);
});

test('echte Maus: Rechtsklick → Verschieben → Maus bewegen → Klick', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'nur mit Maus');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await lege(page, [STRECKE]);
  // ganze Pixel: WebKit und Firefox runden die Koordinaten der echten Maus
  const a = (await ort(page, 70, 70)).map(Math.round), b = (await ort(page, 130, 110)).map(Math.round);
  await page.mouse.click(a[0], a[1], { button: 'right' });
  await punkt(page, 'Verschieben').click();
  await page.mouse.move(b[0], b[1], { steps: 6 });
  await page.mouse.click(b[0], b[1]);
  const [s] = await objekte(page);
  expect(s.von[0]).toBeCloseTo(100, 0);
  expect(s.von[1]).toBeCloseTo(110, 0);
  // danach ist das Auswahl-Werkzeug aktiv: Ziehen verschiebt wie gewohnt
  await ziehe(page, [b, [b[0] + 40, b[1]]], 'maus');
  expect((await objekte(page))[0].von[0]).toBeGreaterThan(100);
  expect(fehler).toEqual([]);
});
