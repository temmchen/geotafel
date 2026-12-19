// einfuehrung.spec.js – Einfache Ansicht, Hilfe mit Animation je Werkzeug, Liste der Tastenkürzel, Tour beim ersten Start
// (Abschnitt 5, Anhang A). Die Tour dauert höchstens 30 Sekunden (hier in Echtzeit gemessen).
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler, knopf, dauerKnopf } from './hilfen.js';

// Bildschirmfotos zur Selbstkontrolle (Ordner über GEOTAFEL_BILDER wählbar)
const BILDER = (process.env.GEOTAFEL_BILDER || 'tests/browser/ausgabe/einfuehrung/').replace(/\/?$/, '/');

async function k(page, fn, arg) {
  return page.evaluate(async ({ quelle, arg: a }) => {
    const { k: kontext } = await import(new URL('js/app.js', document.baseURI).href);
    const r = await import(new URL('js/werkzeuge/register.js', document.baseURI).href);
    return (new Function('k', 'r', 'arg', `return (${quelle})(k, r, arg)`))(kontext, r, a);
  }, { quelle: fn.toString(), arg });
}

async function oeffneHilfe(page) {
  await k(page, (kk) => kk.melde('hilfe'));
  await expect(page.locator('.hilfe')).toBeVisible();
}

test('Hilfe: jedes Werkzeug und jede Aktion hat Kurzanleitung und Bild', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneHilfe(page);
  const ids = await k(page, (kk, r) => [...r.alleWerkzeuge(), ...r.alleAktionen()].map((d) => d.id));
  expect(ids.length).toBeGreaterThan(30);
  const eintraege = await page.locator('.hilfe-eintrag').evaluateAll((l) => l.map((li) => ({
    name: li.querySelector('strong').textContent,
    text: li.querySelector('.hilfe-text').textContent.trim(),
    motiv: li.querySelector('figure.ha') && li.querySelector('figure.ha').dataset.motiv,
    svg: !!li.querySelector('figure.ha svg'),
    label: li.querySelector('figure.ha') && li.querySelector('figure.ha').getAttribute('aria-label'),
  })));
  expect(eintraege.length).toBe(ids.length);
  for (const e of eintraege) {
    expect(e.text.length, e.name).toBeGreaterThan(10);
    expect(e.svg, e.name).toBe(true);
    expect(e.label, e.name).toMatch(/^(Animation|Bild): /);
  }
  // die Werkzeuge der Grundausstattung haben ein eigenes Bild, nicht das allgemeine
  const motive = eintraege.map((e) => e.motiv);
  for (const m of ['stift', 'marker', 'radierer', 'geodreieck', 'zirkel', 'text', 'vektor', 'zeiger', 'diagramm', 'laser', 'spotlight', 'abdecken', 'stoppuhr', 'pdf']) {
    expect(motive, 'Motiv ' + m).toContain(m);
  }
  expect(motive.filter((m) => m === 'allgemein').length, 'allgemeine Standbilder: ' + eintraege.filter((e) => e.motiv === 'allgemein').map((e) => e.name)).toBeLessThanOrEqual(2);
  expect(fehler).toEqual([]);
});

test('Hilfe: später angemeldete und unbekannte Werkzeuge werden automatisch aufgenommen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await k(page, (kk, r) => {
    r.registriereWerkzeug({ id: 'ratselhaft', gruppe: 'darstellen', taste: 'Ü', beginn() {}, zug() {}, ende() {} });
    r.registriereAktion({ id: 'laserzeiger', gruppe: 'praesentieren', ausfuehren() {} });
  });
  await oeffneHilfe(page);
  const li = page.locator('.hilfe-eintrag', { hasText: 'ratselhaft' });
  await expect(li).toHaveCount(1);
  await expect(li.locator('figure.ha')).toHaveAttribute('data-motiv', 'allgemein');
  await expect(li.locator('figure.ha')).toHaveAttribute('aria-label', /^Bild: /);
  await expect(li.locator('.hilfe-text')).toContainText('Werkzeugleiste');
  // der Name verrät das Motiv
  await expect(page.locator('.hilfe-eintrag', { hasText: 'laserzeiger' }).locator('figure.ha')).toHaveAttribute('data-motiv', 'laser');
  // auch die Taste kommt in die Liste
  await expect(page.locator('.hilfe-tasten kbd', { hasText: /^Ü$/ })).toHaveCount(1);
  expect(fehler).toEqual([]);
});

test('Hilfe: Bilder bewegen sich, bei „weniger Bewegung“ stehen sie still', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await oeffneHilfe(page);
  const fig = page.locator('.hilfe-eintrag').first().locator('figure.ha');
  await expect(fig).toHaveAttribute('data-laeuft', '1');
  const n = await fig.evaluate((f) => f.getAnimations({ subtree: true }).length);
  expect(n).toBeGreaterThan(0);
  // Standbild und Bewegung sind verschieden: nach einer Weile hat sich der Strich verändert
  const a = await fig.locator('[data-s="s1"]').first().evaluate((e) => getComputedStyle(e).strokeDashoffset);
  await page.waitForTimeout(900);
  const b = await fig.locator('[data-s="s1"]').first().evaluate((e) => getComputedStyle(e).strokeDashoffset);
  expect(a).not.toBe(b);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => fig.evaluate((f) => f.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(fig.locator('svg')).toBeVisible();
  // Neu bauen (Sprachwechsel) bei „weniger Bewegung“: es startet nichts
  await k(page, (kk) => kk.setzeEinstellung('sprache', 'en'));
  await page.waitForTimeout(300);
  expect(await page.locator('.hilfe figure.ha').evaluateAll((l) => l.reduce((s, f) => s + f.getAnimations({ subtree: true }).length, 0))).toBe(0);
});

test('Hilfe: Tastenkürzel vollständig (Anhang A)', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await oeffneHilfe(page);
  const tasten = await page.locator('.hilfe-tasten kbd').allTextContents();
  for (const b of 'PMEVLKWTFAZGCRXQ') expect(tasten, 'Taste ' + b).toContain(b);
  // Spotlight: die Taste, die das Werkzeug angemeldet hat (Anhang A nennt S), steht in der Liste
  const spot = await k(page, (kk, r) => (r.werkzeug('spotlight') || r.aktion('spotlight') || {}).taste);
  if (spot) expect(tasten, 'Taste des Spotlights').toContain(String(spot).toUpperCase());
  const text = await page.locator('.hilfe-tasten').innerText();
  for (const w of ['Rückgängig', 'Wiederholen', 'Auswahl löschen', 'Duplizieren', 'Seite zurück', 'Einpassen', 'Tafel verschieben', 'Instrument', 'Handy koppeln', 'beenden']) {
    expect(text, w).toContain(w);
  }
  expect(tasten.some((x) => /Entf/.test(x))).toBe(true);
  expect(tasten.some((x) => /Bild/.test(x))).toBe(true);
});

test('Taste Q öffnet „Handy koppeln“', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.locator('#flaeche').click({ position: { x: 300, y: 300 } });
  await page.keyboard.press('q');
  await expect(page.locator('.koppeln')).toBeVisible();
  expect(fehler).toEqual([]);
});

test('einfache Ansicht: Stift, Textmarker, Radierer, Geodreieck, Zirkel, Farben, Seiten; Umschalter in den Einstellungen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de&einfach=1');
  await expect(page.locator('html')).toHaveAttribute('data-einfach', '');
  const sichtbar = await page.evaluate(() => [...document.querySelectorAll('button[data-id]')].filter((b) => b.getClientRects().length).map((b) => b.dataset.id));
  const breit = (await page.viewportSize()).width >= 1200;
  // am schmalen Bildschirm stehen Gruppen zusammengeklappt; dann prüfen wir die Liste der Leiste selbst
  const werkzeuge = await k(page, (kk, r) => [...r.alleWerkzeuge(), ...r.alleAktionen().filter((d) => d.leiste !== false)].filter((d) => d.einfach).map((d) => d.id));
  for (const id of ['stift', 'marker', 'radierer', 'geodreieck', 'zirkel']) {
    expect(werkzeuge, id + ' in der einfachen Ansicht').toContain(id);
    if (breit) expect(sichtbar, id + ' sichtbar').toContain(id);
  }
  for (const id of ['lineal', 'winkelmesser', 'vektor', 'zeiger', 'strecke', 'kreis', 'masse', 'hand']) {
    expect(werkzeuge, id + ' nicht in der einfachen Ansicht').not.toContain(id);
  }
  expect(await page.locator('.gt-farbe').count()).toBeGreaterThan(5);        // Farben
  expect(sichtbar).toContain('seitenAnzeige');                                // Seiten
  // am schmalen Bildschirm wandern Rückgängig und Hilfe ins Menü
  expect(sichtbar.includes('rueck') || sichtbar.includes('menue')).toBe(true);
  expect(sichtbar.includes('hilfe') || sichtbar.includes('menue')).toBe(true);
  // Umschalter in den Einstellungen
  await k(page, (kk) => kk.melde('einstellungen-oeffnen'));
  const umschalter = (name) => page.getByRole('radio', { name, exact: true }).filter({ visible: true }).first();
  await umschalter('Vollständig').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-einfach', '');
  expect(await k(page, (kk) => kk.einstellungen.einfach)).toBe(false);
  await umschalter('Einfach').click();
  await expect(page.locator('html')).toHaveAttribute('data-einfach', '');
  expect(await k(page, (kk) => kk.einstellungen.einfach)).toBe(true);
  expect(fehler).toEqual([]);
});

// MARK: Tour

/// hinter der Tour: setzt navigator.webdriver auf false, damit die Tour wie bei einem Menschen von selbst erscheint
async function alsMensch(page) {
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
}

test('Tour: stört keine Prüfung – ohne Aufforderung erscheint sie in ferngesteuerten Browsern nicht', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await page.waitForTimeout(1500);
  await expect(page.locator('.tour')).toHaveCount(0);
});

test('Tour: Erststart – höchstens 30 Sekunden, fünf Schritte, merkt sich „gesehen“', async ({ page }, info) => {
  test.setTimeout(80000);
  const fehler = sammleFehler(page);
  await alsMensch(page);
  await oeffne(page, '?lang=de');
  const karte = page.locator('.tour');
  await expect(karte).toBeVisible({ timeout: 5000 });          // von selbst, ohne ?tour=1
  const t0 = Date.now();
  await page.screenshot({ path: BILDER + `tour-1-${info.project.name}.png` });
  const schritte = await page.evaluate(() => {
    window.__schritte = [document.querySelector('.tour').dataset.schritt];
    new MutationObserver(() => {
      const s = document.querySelector('.tour') && document.querySelector('.tour').dataset.schritt;
      if (s && window.__schritte[window.__schritte.length - 1] !== s) window.__schritte.push(s);
    }).observe(document.getElementById('app'), { subtree: true, attributes: true, childList: true });
    return window.__schritte;
  });
  expect(schritte).toEqual(['1']);
  // der Rahmen sitzt am Stift (am breiten Bildschirm sichtbar in der Leiste)
  if ((await page.viewportSize()).width >= 1200) {
    const ring = await page.locator('.tour-ring').boundingBox();
    const stift = await page.locator('button[data-id="stift"]').first().boundingBox();
    expect(Math.abs(ring.x + ring.width / 2 - (stift.x + stift.width / 2))).toBeLessThan(6);
  }
  await expect(karte).toHaveCount(0, { timeout: 31000 });
  const dauer = Date.now() - t0;
  console.log(`Tour ${info.project.name}: ${(dauer / 1000).toFixed(1)} s`);
  expect(dauer).toBeLessThanOrEqual(30000);
  expect(await page.evaluate(() => window.__schritte)).toEqual(['1', '2', '3', '4', '5']);
  expect(await page.evaluate(() => localStorage.getItem('geotafel-tour-gesehen'))).toBe('1');
  // nach dem Neuladen kommt sie nicht wieder
  await page.goto('./?lang=de');
  await page.waitForFunction(() => window.geotafelBereit === true);
  await page.waitForTimeout(1600);
  await expect(page.locator('.tour')).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test('Tour: überspringen (Knopf, Esc), weiter, wieder aufrufen aus der Hilfe', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de&tour=1');
  const karte = page.locator('.tour');
  await expect(karte).toBeVisible({ timeout: 5000 });
  await expect(karte).toHaveAttribute('data-schritt', '1');
  // Bedienelemente der Karte: Symbol und Beschriftung, groß genug
  for (const name of ['Weiter', 'Überspringen']) {
    const b = karte.getByRole('button', { name, exact: true });
    const r = await b.boundingBox();
    expect(r.height).toBeGreaterThanOrEqual(47.5);
    expect(await b.locator('svg').count()).toBe(1);
  }
  await karte.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(karte).toHaveAttribute('data-schritt', '2');
  await page.screenshot({ path: BILDER + `tour-2-${info.project.name}.png` });
  // Überspringen
  await karte.getByRole('button', { name: 'Überspringen', exact: true }).click();
  await expect(karte).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('geotafel-tour-gesehen'))).toBe('1');
  // aus der Hilfe wieder aufrufen
  await dauerKnopf(page, 'Hilfe');
  await expect(page.locator('.hilfe')).toBeVisible();
  await page.screenshot({ path: BILDER + `hilfe-oben-${info.project.name}.png` });
  await page.locator('.hilfe').getByRole('button', { name: 'Tour ansehen', exact: true }).click();
  await expect(page.locator('.hilfe')).toBeHidden();
  await expect(karte).toBeVisible();
  await expect(karte).toHaveAttribute('data-schritt', '1');
  // Esc überspringt, das Fenster der Hilfe bleibt zu
  await page.keyboard.press('Escape');
  await expect(karte).toHaveCount(0);
  // die Tafel bleibt benutzbar: Pointer-Ereignisse auf der Karte zeichnen nichts
  await k(page, (kk) => kk.melde('tour'));
  await karte.click({ position: { x: 20, y: 20 } });
  expect(await k(page, (kk) => kk.seite().objekte.length)).toBe(0);
  await page.keyboard.press('Escape');
  expect(fehler).toEqual([]);
});

test('Tour und Hilfe: Bildschirmfotos hell, dunkel, schmal – nichts überlappt oder ragt hinaus', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  for (const thema of ['hell', 'dunkel']) {
    await oeffne(page, `?lang=de&thema=${thema}&tour=1`);
    const karte = page.locator('.tour');
    await expect(karte).toBeVisible({ timeout: 5000 });
    const r = await karte.boundingBox();
    const vp = page.viewportSize();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(vp.width + 0.5);
    expect(r.y + r.height).toBeLessThanOrEqual(vp.height + 0.5);
    await page.screenshot({ path: BILDER + `tour-${thema}-${info.project.name}.png` });
    await karte.getByRole('button', { name: 'Überspringen', exact: true }).click();
    await oeffneHilfe(page);
    // zu den Instrumenten blättern, damit Bewegung zu sehen ist
    await page.locator('.hilfe-eintrag', { hasText: 'Geodreieck' }).first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: BILDER + `hilfe-${thema}-${info.project.name}.png` });
    const breiten = await page.locator('.hilfe figure.ha').evaluateAll((l) => l.map((f) => f.getBoundingClientRect().width));
    const hb = await page.locator('.hilfe').evaluate((h) => h.getBoundingClientRect().width);
    for (const b of breiten) expect(b).toBeLessThanOrEqual(hb + 0.5);
  }
  expect(fehler).toEqual([]);
});

test('Hilfe: alle Sprachen, keine Konsolenfehler', async ({ page }) => {
  const fehler = sammleFehler(page);
  for (const lang of ['fr', 'en']) {
    await oeffne(page, `?lang=${lang}`);
    await oeffneHilfe(page);
    const n = await page.locator('.hilfe figure.ha').count();
    expect(n).toBeGreaterThan(30);
    await expect(page.locator('.hilfe-knopf')).toHaveCount(2);
  }
  expect(fehler).toEqual([]);
});
