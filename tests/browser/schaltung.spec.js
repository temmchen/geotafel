// schaltung.spec.js – Vorlagen-Übersicht und „Schaltung eingeben“ mit echten Eingaben: Kacheln, Farben (Spannungen blau,
// Ströme rot), Schaltung eintippen → Zeigerdiagramm und Rechenweg auf der Tafel, ein Rückgängig-Schritt, Doppeltipp auf
// den Rechenweg → Werte ändern → „Übernehmen“ ersetzt den Satz, Fehlermeldungen; hell, dunkel, iPhone-Breite.
// Bildschirmfotos (GEOTAFEL_FOTOS) in hell und dunkel.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, ziehe, ort, sammleFehler, objekte, zustand, knopf } from './hilfen.js';

const FOTOS = process.env.GEOTAFEL_FOTOS || '';

async function foto(page, name, info) {
  if (!FOTOS) return;
  mkdirSync(FOTOS, { recursive: true });
  await page.waitForTimeout(450);        // Einblendung der Fenster abwarten
  await page.screenshot({ path: `${FOTOS}/schaltung-${name}-${info.project.name}.png` });
}

const thema = (page, th) => page.evaluate(async (t) => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  k.setzeEinstellung('thema', t);
}, th);

const waehleAuswahl = (page) => page.evaluate(async () => {
  const { k } = await import(new URL('js/app.js', document.baseURI).href);
  k.setzeWerkzeug('auswahl');
});

const rueck = (page) => zustand(page, (m) => m.rueckgaengig());

/// öffnet das Fenster „Vorlagen“ über den Knopf der Leiste (am schmalen Bildschirm notfalls über die Aktion)
async function oeffneVorlagenFenster(page) {
  const b = knopf(page, 'Vorlagen');
  if (await b.count()) await b.click();
  else await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('vorlagen-fenster'); });
  await expect(page.locator('.fenster-vorlagen')).toBeVisible();
}

const kachel = (page, id) => page.locator(`.fenster-vorlagen [data-kachel="${id}"]`);

/// Schaltung im Fenster eintippen
async function tippeSchaltung(page, ausdruck, werte = {}) {
  const f = page.locator('.fenster-schaltung .sch-ausdruck');
  await f.fill(ausdruck);
  for (const [name, [wert, einheit]] of Object.entries(werte)) {
    await page.locator(`.fenster-schaltung input[name="wert-${name}"]`).fill(wert);
    if (einheit) await page.locator(`.fenster-schaltung select[name="einheit-${name}"]`).selectOption(einheit);
  }
}

const farbenGueltig = (liste) => {
  const z = liste.filter((o) => o.typ === 'zeiger');
  return z.length > 0
    && z.filter((o) => o.groesse === 'spannung').every((o) => o.stil.farbe === 'blau')
    && z.filter((o) => o.groesse === 'strom').every((o) => o.stil.farbe === 'rot');
};

test('Vorlagen: Knopf in der Leiste, 18 Kacheln, Namen, Fokus und Esc', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await expect(page.locator('.fenster-vorlagen [data-kachel]')).toHaveCount(18);
  for (const name of ['Drehstrom Stern: Spannungen', 'Stern: Spannungen und Ströme', 'Dreieck: Spannungen und Ströme', 'Stern unsymmetrisch',
    'Widerstand R', 'Spule L', 'Kondensator C', 'RL in Reihe', 'RC in Reihe', 'RLC in Reihe', 'RL parallel', 'RC parallel', 'RLC parallel',
    'Widerstandsdreieck', 'Leitwertdreieck', 'Leistungsdreieck', 'Kompensation', 'Schaltung eingeben']) {
    await expect(page.locator('.fenster-vorlagen').getByRole('button', { name, exact: true })).toHaveCount(1);
  }
  // Kacheln sind groß genug zum Tippen
  const gr = await kachel(page, 'rlc_reihe').boundingBox();
  expect(gr.width).toBeGreaterThanOrEqual(48);
  expect(gr.height).toBeGreaterThanOrEqual(48);
  // Vorschau: Spannungen blau, Ströme rot (Farbe aus den Themen)
  const farben = await page.evaluate(() => {
    const f = (s) => getComputedStyle(document.querySelector(`.fenster-vorlagen [data-kachel="sternUI"] ${s}`)).stroke;
    return { u: f('line.sch-u'), i: f('line.sch-i') };
  });
  expect(farben.u).not.toBe(farben.i);
  await foto(page, 'vorlagen-hell', info);
  await thema(page, 'dunkel');
  await foto(page, 'vorlagen-dunkel', info);
  await thema(page, 'hell');
  await page.keyboard.press('Escape');
  await expect(page.locator('.fenster-vorlagen')).toBeHidden();
  expect(fehler).toEqual([]);
});

test('Vorlagen: „Sofort einfügen“ legt Vorlagen mit blauen Spannungen und roten Strömen auf die Tafel', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await page.locator('.fenster-vorlagen .sch-schalter input').check();
  await kachel(page, 'dreieckUI').click();
  await expect(page.locator('.fenster-vorlagen')).toBeHidden();
  const o = await objekte(page);
  expect(farbenGueltig(o)).toBe(true);
  const zeiger = o.filter((x) => x.typ === 'zeiger');
  expect(zeiger.length).toBe(12);
  expect(zeiger.some((x) => x.groesse === 'strom') && zeiger.some((x) => x.groesse === 'spannung')).toBe(true);
  expect(o.every((x) => x.satz && x.satz === o[0].satz)).toBe(true);
  await foto(page, 'dreieck-sofort', info);
  // ein Rückgängig-Schritt
  await rueck(page);
  expect((await objekte(page)).length).toBe(0);
  // Doppeltipp auf die Legende ändert die Vorlage (kleines Fenster) und ersetzt sie in einem Schritt
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('vorlagen-fenster'); });
  await page.locator('.fenster-vorlagen [data-kachel="rlc_reihe"]').click();
  await expect(page.locator('.fenster-vorlagen')).toBeHidden();
  const vorher = await objekte(page);
  expect(vorher.filter((x) => x.typ === 'zeiger').length).toBe(5);
  expect(farbenGueltig(vorher)).toBe(true);
  const leg = vorher.find((x) => x.typ === 'zeigerlegende');
  const p = await ort(page, leg.x + 2, leg.y + 2);
  await waehleAuswahl(page);
  await ziehe(page, [p], 'maus');
  await ziehe(page, [p], 'maus');
  await expect(page.locator('.fenster-schaltung[data-fenster="vorlage-aendern"]')).toBeVisible();
  const feldU = page.locator('.fenster-schaltung[data-fenster="vorlage-aendern"] input[name="U"]');
  await feldU.fill('400');
  await page.locator('.fenster-schaltung[data-fenster="vorlage-aendern"]').getByRole('button', { name: 'Übernehmen' }).click();
  const nachher = await objekte(page);
  expect(nachher.filter((x) => x.typ === 'zeiger').length).toBe(5);
  const u = nachher.find((x) => x.typ === 'zeiger' && x.name === 'U');
  expect(Math.round(u.betrag)).toBe(400);
  expect(nachher.map((x) => x.id).some((id) => vorher.map((v) => v.id).includes(id))).toBe(false);
  await rueck(page);
  const zurueck = await objekte(page);
  expect(Math.round(zurueck.find((x) => x.typ === 'zeiger' && x.name === 'U').betrag)).toBe(230);
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: R1 + (L1 || C1) → Diagramme und Rechenweg, ein Rückgängig', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await kachel(page, 'schaltung').click();
  await expect(page.locator('.fenster-schaltung')).toBeVisible();
  await tippeSchaltung(page, 'R1 + (L1 || C1)', { R1: ['100', 'Ω'], L1: ['150', 'Ω'], C1: ['50', 'Ω'] });
  const erg = page.locator('.fenster-schaltung .sch-ergebnis');
  await expect(erg).toBeVisible();
  await expect(erg).toContainText('125');          // |Z| = 125 Ω
  await expect(erg).toContainText('1,84');         // I = 1,84 A
  await expect(erg).toContainText('36,87');        // φ
  await foto(page, 'eingabe-hell', info);
  await page.getByRole('button', { name: 'Einfügen', exact: true }).click();
  await page.waitForTimeout(150);   // die Ansicht rückt das Eingefügte nach zwei Bildern in den freien Bereich
  await expect(page.locator('.fenster-schaltung')).toBeHidden();
  const o = await objekte(page);
  const z = o.filter((x) => x.typ === 'zeiger');
  expect(z.length).toBeGreaterThanOrEqual(8);         // Gesamt: I, U_R1, U_P1, U; Zweig: U_P1, I_L1, I_C1, I_P1
  expect(farbenGueltig(o)).toBe(true);
  expect(o.filter((x) => x.typ === 'formel').length).toBeGreaterThanOrEqual(6);
  expect(o.every((x) => x.satz === o[0].satz)).toBe(true);
  const gesamt = z.find((x) => x.name === 'U');
  expect(gesamt.betrag).toBeCloseTo(230, 6);
  expect(z.find((x) => x.name === 'I').betrag).toBeCloseTo(1.84, 6);
  await expect(page.locator('#flaeche')).toBeVisible();
  await page.waitForTimeout(300);
  await foto(page, 'tafel-hell', info);
  // Nahaufnahme der Zeigerdiagramme
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { gesamtGrenzen } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    const teil = k.seite().objekte.filter((o) => ['zeiger', 'bogen', 'zeigerlegende'].includes(o.typ));
    const g = gesamtGrenzen(teil);
    k.kamera.einpassen(g, k.zeichner.breite, k.zeichner.hoehe, 60);
    k.plane('alles');
  });
  await foto(page, 'diagramme-hell', info);
  // Rückgängig: ein Schritt entfernt alles; Wiederholen bringt alles zurück
  await rueck(page);
  expect((await objekte(page)).length).toBe(0);
  await zustand(page, (m) => m.wiederholen());
  expect((await objekte(page)).length).toBe(o.length);
  // dunkle Tafel
  await thema(page, 'dunkel');
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.fuehreAus({ art: 'seite_aendern', id: k.seite().id, felder: { tafel: 'schwarz' } });
  });
  await foto(page, 'diagramme-dunkel', info);
  await thema(page, 'hell');
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: Doppeltipp auf den Rechenweg → Werte ändern → Übernehmen ersetzt in einem Schritt', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await kachel(page, 'schaltung').click();
  await tippeSchaltung(page, 'R1 + L1 + C1', { R1: ['100', 'Ω'], L1: ['150', 'Ω'], C1: ['50', 'Ω'] });
  await page.getByRole('button', { name: 'Einfügen', exact: true }).click();
  await page.waitForTimeout(150);   // die Ansicht rückt das Eingefügte nach zwei Bildern in den freien Bereich
  await expect(page.locator('.fenster-schaltung[data-fenster="schaltung"]')).toBeHidden();
  const vorher = await objekte(page);
  const kennung = vorher[0].satz;
  expect(vorher.find((x) => x.typ === 'zeiger' && x.name === 'I').betrag).toBeCloseTo(1.6263, 3);
  // Werkzeug Auswahl, Doppeltipp auf den ersten Rechenweg-Block
  await waehleAuswahl(page);
  const block = vorher.find((x) => x.typ === 'formel');
  const m = block.masse;
  const p = await ort(page, block.x + (m[0] * block.groesse) / 2, block.y + (m[1] * block.groesse) / 2);
  await ziehe(page, [p], 'maus');
  await ziehe(page, [p], 'maus');
  const dlg = page.locator('.fenster-schaltung[data-fenster="schaltung"]');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.sch-ausdruck')).toHaveValue('R1 + L1 + C1');
  await expect(dlg.locator('input[name="wert-L1"]')).toHaveValue('150');
  await expect(dlg.getByRole('button', { name: 'Übernehmen', exact: true })).toBeVisible();
  // andere Fenster (Eigenschaften, Formeleingabe) bleiben beim Doppeltipp zu
  await expect(page.locator('.fenster-eigenschaften')).toBeHidden();


  // „Übernehmen“ bleibt auch unter dem Mauszeiger lesbar (Hover darf Hintergrund und Schrift nicht verschmelzen)
  const ja = dlg.getByRole('button', { name: 'Übernehmen', exact: true });
  await ja.hover();
  const farben = await ja.evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e).color }));
  expect(farben.bg).not.toBe(farben.fg);
  await foto(page, 'aendern', info);
  await dlg.locator('input[name="wert-L1"]').fill('100');
  await expect(dlg.locator('.sch-ergebnis')).toContainText('100');
  await dlg.getByRole('button', { name: 'Übernehmen', exact: true }).click();
  const nachher = await objekte(page);
  // Z = 100 + j(100 − 50) → |Z| = 111,8 Ω, I = 2,057 A; alte Objekte sind weg, die neuen tragen dieselbe Kennung
  expect(nachher.find((x) => x.typ === 'zeiger' && x.name === 'I').betrag).toBeCloseTo(230 / Math.hypot(100, 50), 6);
  expect(nachher.every((x) => x.satz === kennung)).toBe(true);
  expect(nachher.some((x) => vorher.some((v) => v.id === x.id))).toBe(false);
  expect(nachher.filter((x) => x.typ === 'zeiger').length).toBe(vorher.filter((x) => x.typ === 'zeiger').length);
  // linke obere Ecke bleibt: der erste Text steht an derselben Stelle
  const t0 = vorher.find((x) => x.typ === 'text'), t1 = nachher.find((x) => x.typ === 'text');
  expect(Math.abs(t0.x - t1.x)).toBeLessThan(0.5);
  expect(Math.abs(t0.y - t1.y)).toBeLessThan(0.5);
  await foto(page, 'ersetzt', info);
  // genau ein Rückgängig-Schritt stellt den alten Satz her
  await rueck(page);
  const zurueck = await objekte(page);
  expect(zurueck.find((x) => x.typ === 'zeiger' && x.name === 'I').betrag).toBeCloseTo(1.6263, 3);
  expect(zurueck.length).toBe(vorher.length);
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: freundliche Fehlermeldungen, Bauteilknöpfe', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await kachel(page, 'schaltung').click();
  const dlg = page.locator('.fenster-schaltung[data-fenster="schaltung"]');
  const meldung = dlg.locator('.sch-meldung');
  const einfuegen = dlg.getByRole('button', { name: 'Einfügen', exact: true });
  await dlg.locator('.sch-ausdruck').fill('R1 + (L1');
  await expect(meldung).toContainText('Klammer');
  await expect(einfuegen).toBeDisabled();
  await dlg.locator('.sch-ausdruck').fill('R1 + X5');
  await expect(meldung).toContainText('kein Bauteil');
  await dlg.locator('.sch-ausdruck').fill('R1 + L1');
  await dlg.locator('input[name="wert-L1"]').fill('');
  await expect(meldung).toContainText('Wert');
  await expect(einfuegen).toBeDisabled();
  await dlg.locator('input[name="wert-L1"]').fill('0,5');
  await dlg.locator('input[name="f"]').fill('');
  await expect(meldung).toContainText('Frequenz');
  await dlg.locator('input[name="f"]').fill('50');
  await expect(meldung).toHaveText('');
  await dlg.locator('.sch-ausdruck').fill('L1 + C1');
  await dlg.locator('select[name="einheit-L1"]').selectOption('Ω');
  await dlg.locator('input[name="wert-L1"]').fill('100');
  await dlg.locator('select[name="einheit-C1"]').selectOption('Ω');
  await dlg.locator('input[name="wert-C1"]').fill('100');
  await expect(meldung).toContainText('Kurzschluss');
  await foto(page, 'fehler', info);
  await dlg.locator('.sch-ausdruck').fill('L1 || C1');
  await expect(meldung).toContainText('Parallelresonanz');
  // Knöpfe: R, dann L in Reihe, C parallel zum letzten
  await dlg.getByRole('button', { name: 'Alles löschen', exact: true }).click();
  await dlg.getByRole('button', { name: 'Widerstand R', exact: true }).click();
  await dlg.getByRole('button', { name: 'Spule L', exact: true }).click();
  await dlg.getByRole('radio', { name: 'Parallel zum letzten', exact: true }).click();
  await dlg.getByRole('button', { name: 'Kondensator C', exact: true }).click();
  await expect(dlg.locator('.sch-ausdruck')).toHaveValue('R1 + (L1 || C1)');
  await dlg.getByRole('button', { name: 'Letztes entfernen', exact: true }).click();
  await expect(dlg.locator('.sch-ausdruck')).toHaveValue('R1 + L1');
  // alle Knöpfe haben Namen und sind groß genug
  for (const b of await dlg.getByRole('button').all()) {
    const name = (await b.getAttribute('aria-label')) || (await b.textContent());
    expect((name || '').trim().length).toBeGreaterThan(0);
    const r = await b.boundingBox();
    if (r) { expect(r.width).toBeGreaterThanOrEqual(40); expect(r.height).toBeGreaterThanOrEqual(40); }
  }
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: Stromquelle, Rechenweg ansehen, ohne Rechenweg einfügen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await kachel(page, 'schaltung').click();
  const dlg = page.locator('.fenster-schaltung[data-fenster="schaltung"]');
  await tippeSchaltung(page, 'R1 || L1', { R1: ['100', 'Ω'], L1: ['150', 'Ω'] });
  await dlg.locator('select[name="quelle"]').selectOption('strom');
  await dlg.locator('input[name="betrag"]').fill('2');
  await dlg.locator('input[name="winkel"]').fill('30');
  await expect(dlg.locator('.sch-ergebnis')).toContainText('166,4');
  await dlg.locator('.sch-rw summary').click();
  await expect(dlg.locator('.sch-rw-block .katex').first()).toBeVisible();
  await expect(dlg.locator('.sch-rw-inhalt')).toContainText('Gegeben');
  await dlg.locator('input[name="rechenweg"]').uncheck();
  await dlg.getByRole('button', { name: 'Einfügen', exact: true }).click();
  const o = await objekte(page);
  expect(o.filter((x) => x.typ === 'formel').length).toBe(0);
  expect(farbenGueltig(o)).toBe(true);
  expect(o.find((x) => x.typ === 'zeiger' && x.name === 'U').betrag).toBeCloseTo(166.41, 2);
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: Sprachwechsel französisch und englisch', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.evaluate(async () => { const m = await import(new URL('js/i18n.js', document.baseURI).href); m.setzeSprache('en'); });
  // genau einmal öffnen (das Ereignis schaltet das Fenster um)
  const f = page.locator('.fenster-vorlagen');
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('vorlagen-fenster'); });
  await expect(f).toBeVisible();
  await expect(f).toContainText('Impedance triangle');
  await page.evaluate(async () => { const m = await import(new URL('js/i18n.js', document.baseURI).href); m.setzeSprache('fr'); });
  await expect(f).toContainText('Triangle des impédances');
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: schmaler Bildschirm (Blatt von unten), Tafel danach', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.setViewportSize({ width: 390, height: 780 });
  await page.waitForTimeout(200);
  await page.evaluate(async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.melde('vorlagen-fenster'); });
  await expect(page.locator('.fenster-vorlagen')).toBeVisible();
  await foto(page, 'vorlagen-schmal', info);
  await kachel(page, 'schaltung').click();
  await tippeSchaltung(page, 'R1 + L1 + C1', { R1: ['100', 'Ω'], L1: ['150', 'Ω'], C1: ['50', 'Ω'] });
  const box = await page.locator('.fenster-schaltung').boundingBox();
  expect(box.width).toBeLessThanOrEqual(391);
  await foto(page, 'eingabe-schmal', info);
  await page.getByRole('button', { name: 'Einfügen', exact: true }).click();
  await page.waitForTimeout(150);   // die Ansicht rückt das Eingefügte nach zwei Bildern in den freien Bereich
  await page.waitForTimeout(300);
  await foto(page, 'tafel-schmal', info);
  expect(farbenGueltig(await objekte(page))).toBe(true);
  expect(fehler).toEqual([]);
});

test('Schaltung eingeben: von Hand getippte neue Bauteile bekommen ein Wertefeld', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneVorlagenFenster(page);
  await kachel(page, 'schaltung').click();
  // R2 und L2 gibt es vorher nicht: die Felder müssen beim Tippen entstehen
  await tippeSchaltung(page, '(R1 + R2) || L2', { R1: ['10', 'Ω'], R2: ['20', 'Ω'], L2: ['30', 'Ω'] });
  await expect(page.locator('.fenster-schaltung input[name="wert-R2"]')).toHaveValue('20');
  await page.getByRole('button', { name: 'Einfügen', exact: true }).click();
  await page.waitForTimeout(150);   // die Ansicht rückt das Eingefügte nach zwei Bildern in den freien Bereich
  // Einfügen ist asynchron (Formelsatz des Rechenwegs): auf die Zeiger warten
  await expect.poll(async () => (await objekte(page)).filter((x) => x.typ === 'zeiger').length).toBeGreaterThan(0);
  const o = await objekte(page);
  // Z = (30 · j30) / (30 + j30) = 15 + j15 Ω → I = 230 V / 21,213 Ω = 10,842 A
  expect(o.find((x) => x.typ === 'zeiger' && x.name === 'I').betrag).toBeCloseTo(10.842, 2);
  expect(farbenGueltig(o)).toBe(true);
  expect(fehler).toEqual([]);
});
