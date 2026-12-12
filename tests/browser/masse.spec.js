// masse.spec.js – Bemaßung und Konstruktionshilfen (F6): Länge an Strecke (Tipp, Versatz durch Ziehen), Maß wandert
// mit (Auswahl-Werkzeug und Operation), Bezug löschen → Maß bleibt (auch nach Neuladen), Rückgängig; Radius,
// Durchmesser, Winkel, freies Maß; die sechs Hilfen mit geometrischer Nachprüfung; „Hilfslinien aus“; je Handlung
// ein Rückgängig-Schritt; mit Maus, Finger und Stift; am iPhone über die Leiste erreichbar.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, warteGespeichert } from './hilfen.js';

const STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const T = 1e-6;

/// Werkzeug über die Leiste wählen (am schmalen Bildschirm über „Alle Werkzeuge: Konstruieren“)
async function waehle(page, id) {
  const direkt = page.locator(`button[data-id="${id}"]`).filter({ visible: true });
  if (await direkt.count()) { await direkt.first().click(); return; }
  await page.getByRole('button', { name: 'Alle Werkzeuge: Konstruieren' }).filter({ visible: true }).first().click();
  await page.locator(`button[data-id="${id}"]`).filter({ visible: true }).first().click();
  await expect.poll(() => zustand(page, (m) => m.zustand.werkzeug)).toBe(id);
}

async function werkzeug(page, id, stil = null) {
  await page.evaluate(async ({ id: w, stil: s }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeWerkzeug(w);
    if (s) k.setzeStil(w, s);
  }, { id, stil });
}

/// Objekte als eine Operation auf die Seite legen
async function lege(page, liste) {
  await page.evaluate(async (l) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const seite = k.seite().id;
    k.fuehreAus({ art: 'gruppe', ops: l.map((o) => ({ art: 'hinzufuegen', seite, objekt: o })) });
  }, liste);
}

async function op(page, o) {
  await page.evaluate(async (x) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.fuehreAus({ ...x, seite: k.seite().id });
  }, o);
}

async function rueck(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    return k.rueckgaengig();
  });
}

/// Maßtext („5,0 cm“, „r = 4,3 cm“) des Maßes mit der Kennung id, aus der aktuellen Seite berechnet
async function massText(page, id) {
  return page.evaluate(async (i) => {
    const basis = new URL('js/', document.baseURI).href;
    const z = await import(basis + 'zustand.js');
    const { massTextVon } = await import(basis + 'modell/typen-mass.js');
    const o = z.aktuelleSeite().objekte.find((x) => x.id === i);
    const t = massTextVon(o);
    return (t.zeichen ? `${t.zeichen} = ${t.wert}` : t.wert).replace(/ /g, ' ');
  }, id);
}

/// Tipp auf einen Weltpunkt; Pause, damit zwei Tipps kein Doppeltipp sind
async function tippe(page, x, y, art = 'maus') {
  await zieheWelt(page, [[x, y]], art);
  await page.waitForTimeout(360);
}

const massObjekte = (liste) => liste.filter((o) => o.typ === 'mass');
const neue = (vorher, nachher) => nachher.filter((o) => !vorher.some((v) => v.id === o.id));
const sub = (p, q) => [q[0] - p[0], q[1] - p[1]];
const skalar = (u, v) => u[0] * v[0] + u[1] * v[1];
const kreuz = (u, v) => u[0] * v[1] - u[1] * v[0];
const einheit = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };
function abstandGerade(p, a, b) {
  const d = sub(a, b), l = Math.hypot(d[0], d[1]);
  return Math.abs(kreuz(d, sub(a, p))) / l;
}

test.beforeEach(async ({ page }) => {
  await oeffne(page, '?lang=de&papier=leer');
});

test('Länge an Strecke per Tipp (Maus), Versatz durch Ziehen, Text folgt der Strecke', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [{ id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL }]);
  await waehle(page, 'masse');
  await tippe(page, 35, 40.3);
  let m = massObjekte(await objekte(page));
  expect(m).toHaveLength(1);
  expect(m[0]).toMatchObject({ art: 'laenge', an: 's', einheit: 'cm', stellen: 1, versatz: 8 });
  expect(await massText(page, m[0].id)).toBe('5,0 cm');
  // ein Rückgängig-Schritt nimmt das Maß wieder weg
  await rueck(page);
  expect(massObjekte(await objekte(page))).toHaveLength(0);
  // Versatz durch Ziehen quer zur Strecke (nach unten: negativ)
  await zieheWelt(page, [[30, 40.3], [30, 46], [30, 52]]);
  m = massObjekte(await objekte(page));
  expect(m).toHaveLength(1);
  expect(m[0].versatz).toBeCloseTo(-12, 0);
  // Strecke per Operation verlängern → Maßtext folgt
  await op(page, { art: 'aendern', id: 's', felder: { bis: [83, 40] } });
  expect(await massText(page, m[0].id)).toBe('7,3 cm');
  await page.screenshot({ path: 'tests/browser/ausgabe/masse-laenge-' + test.info().project.name + '.png' });
  expect(fehler).toEqual([]);
});

test('Strecke mit dem Auswahl-Werkzeug verschieben (Finger): Maß wandert mit', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [10, 40, 60, 40], versatz: 8, einheit: 'cm', stellen: 1, stil: { ...STIL, staerke: 0.25 } },
  ]);
  const vorher = await page.evaluate(async () => {
    const { grenzen } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    const z = await import(new URL('js/zustand.js', document.baseURI).href);
    return grenzen(z.aktuelleSeite().objekte[1]);
  });
  await werkzeug(page, 'auswahl');
  await zieheWelt(page, [[30, 40.2], [40, 55], [50, 70.2]], 'finger');
  const o = await objekte(page);
  expect(o[0].von[1]).toBeCloseTo(70, 0);
  const nachher = await page.evaluate(async () => {
    const { grenzen } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    const z = await import(new URL('js/zustand.js', document.baseURI).href);
    return grenzen(z.aktuelleSeite().objekte[1]);
  });
  expect(nachher[1] - vorher[1]).toBeCloseTo(o[0].von[1] - 40, 3);
  expect(await massText(page, 'm')).toBe('5,0 cm');
  expect(fehler).toEqual([]);
});

test('Bezug löschen: Maß bleibt (auch nach Neuladen), Rückgängig stellt den Bezug wieder her', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [60, 40], stil: STIL },
    { id: 'm', typ: 'mass', art: 'laenge', an: 's', punkte: [0, 0, 1, 0], versatz: 8, einheit: 'cm', stellen: 1, stil: STIL },
  ]);
  await op(page, { art: 'aendern', id: 's', felder: { bis: [83, 40] } });
  await op(page, { art: 'entfernen', id: 's' });
  let o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].an).toBeUndefined();
  expect(o[0].punkte).toEqual([10, 40, 83, 40]);
  expect(await massText(page, 'm')).toBe('7,3 cm');
  // ein Rückgängig-Schritt: Strecke wieder da, Maß wieder am Bezug
  await rueck(page);
  o = await objekte(page);
  expect(o.map((x) => x.id).sort()).toEqual(['m', 's']);
  expect(o.find((x) => x.id === 'm').an).toBe('s');
  // erneut löschen und neu laden
  await op(page, { art: 'entfernen', id: 's' });
  await warteGespeichert(page);
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(await massText(page, 'm')).toBe('7,3 cm');
  expect(fehler).toEqual([]);
});

test('Radius und Durchmesser am Kreis (Stift), Winkel an zwei Strecken, freies Maß aus zwei Punkten', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 'k', typ: 'kreis', mitte: [40, 50], r: 21.5, stil: STIL },
    { id: 'a', typ: 'strecke', von: [10, 110], bis: [70, 110], stil: STIL },
    { id: 'b', typ: 'strecke', von: [10, 110], bis: [50, 70], stil: STIL },
    { id: 'p', typ: 'punkt', x: 10, y: 130, form: 'kreuz', stil: STIL },
    { id: 'q', typ: 'punkt', x: 40, y: 130, form: 'kreuz', stil: STIL },
  ]);
  await waehle(page, 'masse');
  await werkzeug(page, 'masse', { modus: 'radius' });
  let vorher = await objekte(page);
  await tippe(page, 40 + 21.5, 50, 'stift');
  let n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0]).toMatchObject({ art: 'radius', an: 'k' });
  expect(await massText(page, n[0].id)).toBe('r = 2,2 cm');
  await werkzeug(page, 'masse', { modus: 'durchmesser', stellen: 2 });
  vorher = await objekte(page);
  await tippe(page, 40, 50 - 21.5, 'stift');
  n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(await massText(page, n[0].id)).toBe('d = 4,30 cm');
  await rueck(page);
  expect(neue(vorher, await objekte(page))).toHaveLength(0);
  // Winkel: zwei Strecken nacheinander antippen
  await werkzeug(page, 'masse', { modus: 'winkel', stellen: 1 });
  vorher = await objekte(page);
  await tippe(page, 50, 110.3);
  expect(neue(vorher, await objekte(page))).toHaveLength(0);
  await tippe(page, 35, 85);
  n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0]).toMatchObject({ art: 'winkel', an: 'a', an2: 'b' });
  expect(await massText(page, n[0].id)).toBe('45,0°');
  // freies Maß aus zwei Punkten
  await werkzeug(page, 'masse', { modus: 'laenge', stellen: 1, einheit: 'mm' });
  vorher = await objekte(page);
  await tippe(page, 10.3, 130.2);
  await tippe(page, 39.8, 130.1);
  n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0].an).toBeUndefined();
  expect(n[0].punkte).toEqual([10, 130, 40, 130]);
  expect(await massText(page, n[0].id)).toBe('30,0 mm');
  await page.screenshot({ path: 'tests/browser/ausgabe/masse-arten-' + test.info().project.name + '.png' });
  expect(fehler).toEqual([]);
});

test('Hilfen: Mittelpunkt, Lot, Parallele, Mittelsenkrechte – geometrisch geprüft, je ein Rückgängig-Schritt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 's', typ: 'strecke', von: [10, 40], bis: [70, 60], stil: STIL },
    { id: 'p', typ: 'punkt', x: 30, y: 90, form: 'kreuz', stil: STIL },
  ]);
  const a = [10, 40], b = [70, 60], p = [30, 90];
  // Mittelpunkt (Finger)
  await waehle(page, 'mittelpunkt');
  let vorher = await objekte(page);
  await tippe(page, 25, 45, 'finger');
  let n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0]).toMatchObject({ typ: 'punkt', x: 40, y: 50, name: 'M' });
  await rueck(page);
  expect(neue(vorher, await objekte(page))).toHaveLength(0);
  // Lot: erst Linie, dann Punkt
  await waehle(page, 'lot');
  await tippe(page, 55, 55);
  await tippe(page, 30.4, 90.3);
  n = neue(vorher, await objekte(page));
  const lot = n.find((o) => o.typ === 'strecke');
  expect(lot).toBeTruthy();
  expect(n.find((o) => o.typ === 'winkel' && o.ohneText)).toBeTruthy();
  expect(lot.von).toEqual(p);
  expect(Math.abs(skalar(einheit(sub(lot.von, lot.bis)), einheit(sub(a, b))))).toBeLessThan(T);
  expect(n.every((o) => o.hilfslinie && o.stil.farbe === 'grau')).toBe(true);
  await rueck(page);
  expect(neue(vorher, await objekte(page))).toHaveLength(0);
  // Parallele
  await waehle(page, 'parallele');
  await tippe(page, 55, 55);
  await tippe(page, 30.4, 90.3);
  n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0]).toMatchObject({ typ: 'gerade', von: p, hilfslinie: true });
  expect(n[0].stil.art).toBe('strich');
  expect(Math.abs(kreuz(einheit(sub(n[0].von, n[0].bis)), einheit(sub(a, b))))).toBeLessThan(T);
  await rueck(page);
  // Mittelsenkrechte (Stift)
  await waehle(page, 'mittelsenkrechte');
  await tippe(page, 55, 55, 'stift');
  n = neue(vorher, await objekte(page));
  const g = n.find((o) => o.typ === 'gerade');
  expect(g && n.find((o) => o.typ === 'punkt' && o.name === 'M') && n.find((o) => o.typ === 'winkel')).toBeTruthy();
  for (const t of [-2, 0.5, 3]) {
    const q = [g.von[0] + t * (g.bis[0] - g.von[0]), g.von[1] + t * (g.bis[1] - g.von[1])];
    expect(Math.abs(Math.hypot(q[0] - a[0], q[1] - a[1]) - Math.hypot(q[0] - b[0], q[1] - b[1]))).toBeLessThan(0.01);
  }
  await page.screenshot({ path: 'tests/browser/ausgabe/masse-hilfen-' + test.info().project.name + '.png' });
  expect(fehler).toEqual([]);
});

test('Hilfen: Winkelhalbierende, Tangenten (außen 2, auf dem Kreis 1, innen Meldung), Hilfslinien aus', async ({ page }) => {
  const fehler = sammleFehler(page);
  await lege(page, [
    { id: 'a', typ: 'strecke', von: [10, 60], bis: [70, 60], stil: STIL },
    { id: 'b', typ: 'strecke', von: [10, 60], bis: [40, 30], stil: STIL },
    { id: 'k', typ: 'kreis', mitte: [40, 100], r: 12, stil: STIL },
    { id: 'p', typ: 'punkt', x: 75, y: 100, form: 'kreuz', stil: STIL },
  ]);
  await waehle(page, 'winkelhalbierende');
  let vorher = await objekte(page);
  await tippe(page, 50, 60.3);
  await tippe(page, 30, 40);
  let n = neue(vorher, await objekte(page));
  expect(n).toHaveLength(1);
  expect(n[0].typ).toBe('halbgerade');
  const d = einheit(sub(n[0].von, n[0].bis));
  expect(Math.atan2(-d[1], d[0]) * 180 / Math.PI).toBeCloseTo(22.5, 2);
  // Tangenten von außen
  await waehle(page, 'tangente');
  vorher = await objekte(page);
  await tippe(page, 52, 100);
  await tippe(page, 75.3, 100.2);
  n = neue(vorher, await objekte(page));
  const geraden = n.filter((o) => o.typ === 'gerade');
  expect(geraden).toHaveLength(2);
  expect(n.filter((o) => o.typ === 'punkt')).toHaveLength(2);
  for (const t of geraden) expect(abstandGerade([40, 100], t.von, t.bis)).toBeCloseTo(12, 3);
  // innen: freundliche Meldung, nichts entsteht
  vorher = await objekte(page);
  await tippe(page, 52, 100);
  await tippe(page, 42, 102);
  expect(neue(vorher, await objekte(page))).toHaveLength(0);
  await expect(page.getByText('Der Punkt liegt im Kreis', { exact: false })).toBeVisible();
  // auf dem Kreis: eine Tangente
  await tippe(page, 40, 88.2);
  await tippe(page, 40, 88.1);
  n = neue(vorher, await objekte(page));
  expect(n.filter((o) => o.typ === 'gerade')).toHaveLength(1);
  // Hilfslinien aus und wieder ein (je ein Rückgängig-Schritt)
  const knopf = page.locator('button[data-id="hilfslinienAus"]').filter({ visible: true });
  if (await knopf.count()) await knopf.first().click();
  else {
    await page.getByRole('button', { name: 'Alle Werkzeuge: Konstruieren' }).filter({ visible: true }).first().click();
    await page.locator('button[data-id="hilfslinienAus"]').filter({ visible: true }).first().click();
  }
  let o = await objekte(page);
  expect(o.filter((x) => x.hilfslinie).every((x) => x.versteckt)).toBe(true);
  expect(o.filter((x) => !x.hilfslinie).some((x) => x.versteckt)).toBe(false);
  await rueck(page);
  o = await objekte(page);
  expect(o.filter((x) => x.hilfslinie).some((x) => x.versteckt)).toBe(false);
  expect(fehler).toEqual([]);
});
