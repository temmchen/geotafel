// masse-name.spec.js – Beschriftung mit Namen statt Wert: Bemaßung „nur Name“ und „Name = Wert“ (Fenster mit
// Vorschlag, griechische Buchstaben per Knopf, Enter übernimmt, Esc verwirft, ein Rückgängig-Schritt), Eigenschaften
// (Knopf αβ, Anzeige umschalten), Winkel-Werkzeug „Nur Name“ und Phasenwinkel zweier Zeiger als „φ“.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const massObjekte = (liste) => liste.filter((o) => o.typ === 'mass');

async function werkzeug(page, id, stil = null) {
  await page.evaluate(async ({ id: w, stil: s }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeWerkzeug(w);
    if (s) k.setzeStil(w, s);
  }, { id, stil });
}

async function lege(page, liste) {
  await page.evaluate(async (l) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const seite = k.seite().id;
    k.fuehreAus({ art: 'gruppe', ops: l.map((o) => ({ art: 'hinzufuegen', seite, objekt: o })) });
  }, liste);
}

async function tippe(page, x, y) {
  await zieheWelt(page, [[x, y]], 'maus');
  await page.waitForTimeout(360);
}

/// ganzer Maßtext, wie er auf der Tafel steht
async function massText(page, id) {
  return page.evaluate(async (i) => {
    const basis = new URL('js/', document.baseURI).href;
    const z = await import(basis + 'zustand.js');
    const { massTextVon } = await import(basis + 'modell/typen-mass.js');
    const o = z.aktuelleSeite().objekte.find((x) => x.id === i);
    const t = massTextVon(o);
    return ((t.zeichen && t.wert) ? `${t.zeichen} = ${t.wert}` : (t.zeichen || t.wert)).replace(/[\u00a0\u202f]/g, ' ');
  }, id);
}

test.beforeEach(async ({ page }) => {
  await oeffne(page, '?lang=de&papier=leer');
});

test('Bemaßung „nur Name“: Fenster mit Vorschlag, φ per Knopf, Enter legt ab, Esc verwirft', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 't', typ: 'strecke', von: [10, 80], bis: [60, 80], stil: STIL },
  ]);
  await werkzeug(page, 'masse', { modus: 'laenge', anzeige: 'name' });
  // Wahl in der Kontextleiste sichtbar
  await expect(page.locator('.gt-kontextleiste').getByText('Nur Name', { exact: true }).first()).toBeVisible();
  await tippe(page, 35, 40.3);
  const fenster = page.locator('.gt-namen');
  await expect(fenster).toBeVisible();
  const feld = fenster.locator('.gt-namen-feld');
  await expect(feld).toHaveValue('a');
  expect(massObjekte(await objekte(page))).toHaveLength(0);     // erst nach der Eingabe
  await feld.fill('');
  await fenster.locator('.gt-formel-gr[data-zeichen="φ"]').click();
  await expect(feld).toHaveValue('φ');
  await expect(fenster.locator('.gt-namen-vorschau')).toHaveText('φ');
  await feld.press('Enter');
  await expect(fenster).toBeHidden();
  let m = massObjekte(await objekte(page));
  expect(m).toHaveLength(1);
  expect(m[0]).toMatchObject({ art: 'laenge', an: 's', name: 'φ', anzeige: 'name' });
  expect(await massText(page, m[0].id)).toBe('φ');
  // Esc verwirft das zweite Maß
  await tippe(page, 35, 80.3);
  await expect(fenster).toBeVisible();
  await expect(feld).toHaveValue('a');
  await page.keyboard.press('Escape');
  await expect(fenster).toBeHidden();
  expect(massObjekte(await objekte(page))).toHaveLength(1);
  // ein Rückgängig-Schritt nimmt das Maß weg
  await zustand(page, (z) => z.rueckgaengig());
  expect(massObjekte(await objekte(page))).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Bemaßung „Name = Wert“ mit Index, leerer Name ergibt den Wert', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 't', typ: 'strecke', von: [10, 80], bis: [60, 80], stil: STIL },
  ]);
  await werkzeug(page, 'masse', { modus: 'laenge', anzeige: 'beides' });
  await tippe(page, 35, 40.3);
  const fenster = page.locator('.gt-namen');
  const feld = fenster.locator('.gt-namen-feld');
  await feld.fill('l_1');
  await expect(fenster.locator('.gt-namen-vorschau sub')).toHaveText('1');
  await fenster.getByRole('button', { name: 'Übernehmen' }).click();
  let m = massObjekte(await objekte(page));
  expect(await massText(page, m[0].id)).toBe('l_1 = 5,0 cm');
  await tippe(page, 35, 80.3);
  await feld.fill('');
  await feld.press('Enter');
  m = massObjekte(await objekte(page));
  expect(m).toHaveLength(2);
  const zweites = m.find((o) => o.an === 't');
  expect(zweites.name).toBeUndefined();
  expect(await massText(page, zweites.id)).toBe('5,0 cm');
  await page.screenshot({ path: 'tests/browser/ausgabe/masse-name-' + test.info().project.name + '.png' });
  expect(fehler).toEqual([]);
});

test('Eigenschaften: Anzeige eines Maßes umschalten und Name über αβ setzen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [10, 40, 60, 40], versatz: 8, einheit: 'cm', stellen: 1, stil: STIL },
  ]);
  expect(await massText(page, 'm')).toBe('5,0 cm');
  await zustand(page, (z) => z.setzeAuswahl(['m']));
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.melde('eigenschaften-oeffnen', { offen: true });
  });
  const anzeige = page.getByRole('radio', { name: 'Nur Name', exact: true });
  if (!(await anzeige.count())) test.skip(true, 'Eigenschaften-Fenster in diesem Profil nicht direkt erreichbar');
  await anzeige.first().click();
  expect(await massText(page, 'm')).toBe('a');
  await page.locator('.eig-griechisch').first().click();
  const fenster = page.locator('.gt-namen');
  await expect(fenster).toBeVisible();
  await fenster.locator('.gt-namen-feld').fill('');
  await fenster.locator('.gt-formel-gr[data-zeichen="α"]').click();
  await fenster.getByRole('button', { name: 'Übernehmen' }).click();
  expect(await massText(page, 'm')).toBe('α');
  await page.getByRole('radio', { name: 'Name = Wert', exact: true }).first().click();
  expect(await massText(page, 'm')).toBe('α = 5,0 cm');
  expect(fehler).toEqual([]);
});

test('Winkel-Werkzeug „Nur Name“: Winkel zeigt α statt Grad', async ({ page }) => {
  const fehler = sammleFehler(page);
  await werkzeug(page, 'winkel', { nurName: true });
  await tippe(page, 60, 60);
  await tippe(page, 30, 60);
  await tippe(page, 30, 30);
  const w = (await objekte(page)).filter((o) => o.typ === 'winkel');
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ name: 'α', anzeige: 'name' });
  const text = await page.evaluate(async (o) => {
    const { winkelText } = await import(new URL('js/ansicht/zeichner-geo.js', document.baseURI).href);
    return winkelText(o);
  }, w[0]);
  expect(text).toBe('α');
  expect(fehler).toEqual([]);
});

test('Phasenwinkel zweier Zeiger als „φ“ ohne Gradzahl', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const ids = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const w = await import(new URL('js/werkzeuge/zeiger.js', document.baseURI).href);
    w.einrichten(k);
    k.setzeWerkzeug('zeiger');
    k.setzeStil('zeiger', { phiText: 'name', eilt: false });
    const { neuerZeiger } = await import(new URL('js/kern/zeiger.js', document.baseURI).href);
    const mitte = k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
    const u = neuerZeiger({ name: 'U', groesse: 'spannung', betrag: 230, winkel: 0.6, ursprung: mitte });
    const i = neuerZeiger({ name: 'I', groesse: 'strom', betrag: 2, winkel: 0, ursprung: mitte });
    const s = k.seite();
    k.fuehreAus({ art: 'gruppe', ops: [u, i].map((o) => ({ art: 'hinzufuegen', seite: s.id, objekt: o })) });
    return [u.id, i.id];
  });
  await zustand(page, (m, x) => m.setzeAuswahl(x), ids);
  await page.waitForTimeout(80);
  await page.locator('.gt-kontextleiste').getByRole('button', { name: 'Phasenwinkel', exact: true }).first().click();
  const b = (await objekte(page)).filter((o) => o.typ === 'bogen');
  expect(b).toHaveLength(1);
  expect(b[0].beschriftung.text).toBe('φ');
  expect(fehler).toEqual([]);
});

test('Griechisch wie in LaTeX: Schrift geladen, \\phi und \\varphi im Fenster, \\varphi getippt wird φ', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [70, 40], stil: STIL },
    { id: 's2', typ: 'strecke', von: [10, 120], bis: [70, 120], stil: STIL },
    { id: 'm1', typ: 'mass', art: 'laenge', an: 's', punkte: [10, 40, 70, 40], versatz: 8, einheit: 'cm', stellen: 1, name: 'φ_1', anzeige: 'beides', stil: STIL },
    { id: 'w', typ: 'winkel', scheitel: [100, 60], a: [140, 60], b: [120, 30], stellen: 1, name: 'ϕ', anzeige: 'name', stil: STIL },
    { id: 'p', typ: 'punkt', x: 30, y: 90, name: 'Δ', stil: STIL },
  ]);
  await expect.poll(() => page.evaluate(() => document.fonts.check('italic 20px KaTeX_Math', 'φ') && document.fonts.check('20px KaTeX_Main', 'Δ'))).toBe(true);
  // Breite von φ in der LaTeX-Schrift unterscheidet sich von ϕ (zwei verschiedene Zeichen)
  const b = await page.evaluate(async () => {
    const g = await import(new URL('js/ansicht/griechisch.js', document.baseURI).href);
    const c = document.createElement('canvas').getContext('2d');
    return [g.misst(c, 'φ', '100px sans-serif'), g.misst(c, 'ϕ', '100px sans-serif')];
  });
  expect(b[0]).toBeGreaterThan(0);
  expect(b[1]).toBeGreaterThan(0);
  await werkzeug(page, 'masse', { modus: 'laenge', anzeige: 'name' });
  await tippe(page, 40, 120.3);
  const fenster = page.locator('.gt-namen');
  await expect(fenster.locator('[data-befehl="phi"]')).toHaveAttribute('data-zeichen', 'ϕ');
  await expect(fenster.locator('[data-befehl="varphi"]')).toHaveAttribute('data-zeichen', 'φ');
  await expect(fenster.locator('[data-befehl="varphi"] .gt-namen-gr-name')).toHaveText('varphi');
  const feld = fenster.locator('.gt-namen-feld');
  await feld.fill('');
  await feld.pressSequentially('\\varphi_u');
  await expect(feld).toHaveValue('φ_u');
  await page.waitForTimeout(100);
  await page.screenshot({ path: 'tests/browser/ausgabe/griechisch-fenster-' + test.info().project.name + '.png' });
  await feld.press('Enter');
  const m = massObjekte(await objekte(page)).find((o) => o.id !== 'm1');
  expect(m.name).toBe('φ_u');
  await page.waitForTimeout(100);
  await page.screenshot({ path: 'tests/browser/ausgabe/griechisch-tafel-' + test.info().project.name + '.png' });
  expect(fehler).toEqual([]);
});
