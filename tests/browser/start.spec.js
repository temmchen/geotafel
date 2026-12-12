// start.spec.js – Start der App: ohne Konsolenfehler in allen Sprachen, Titel, Leisten, aria-label,
// Mindestgröße der Bedienelemente (48 px, Beamer 64 px) und nichts ragt aus dem Fenster.
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler, knopf } from './hilfen.js';

const TITEL = 'Geotafel · Tom Bleyer';

/// sichtbare Bedienelemente mit Größe, Beschriftung und Lage
async function bedienelemente(page, wurzel = '#app') {
  return page.evaluate((sel) => {
    const B = window.innerWidth, H = window.innerHeight;
    const liste = [];
    for (const el of document.querySelector(sel).querySelectorAll('button, input:not([type=hidden]), select, summary, [role="button"]')) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || el.closest('[hidden]')) continue;
      // unsichtbar über einem Knopf liegendes Farbfeld: die Größe zählt am umgebenden Knopf
      const ziel = (el.tagName === 'INPUT' && el.type === 'color' && el.closest('label')) ? el.closest('label') : el;
      const rz = ziel.getBoundingClientRect();
      // ragt aus dem Fenster? erlaubt nur in einem scrollbaren Behälter
      let draussen = r.right > B + 0.5 || r.bottom > H + 0.5 || r.left < -0.5 || r.top < -0.5;
      if (draussen) {
        for (let a = el.parentElement; a; a = a.parentElement) {
          const s = getComputedStyle(a);
          const scrollt = /(auto|scroll)/.test(s.overflowX + s.overflowY) && (a.scrollWidth > a.clientWidth || a.scrollHeight > a.clientHeight);
          if (scrollt) { draussen = false; break; }
        }
      }
      const name = (el.getAttribute('aria-label') || '').trim();
      const text = (el.textContent || '').trim();
      liste.push({
        was: `${el.tagName.toLowerCase()}${el.type && el.tagName === 'INPUT' ? '[' + el.type + ']' : ''} „${name || text || el.title || '?'}“`,
        ariaLabel: name,
        zugaenglich: name || text || (el.labels && el.labels.length && el.labels[0].textContent.trim()) || el.getAttribute('aria-labelledby') || '',
        b: Math.round(rz.width * 10) / 10,
        h: Math.round(rz.height * 10) / 10,
        draussen,
        lage: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
      });
    }
    return liste;
  }, wurzel);
}

for (const lang of ['de', 'fr', 'en']) {
  test(`Start ohne Konsolenfehler (${lang})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, `?lang=${lang}`);
    await page.waitForTimeout(300);
    await expect(page).toHaveTitle(TITEL);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
    // Werkzeug- und Dauerleiste sichtbar (Kontextleiste zum Stift ebenfalls)
    const leisten = page.getByRole('toolbar').filter({ visible: true });
    expect(await leisten.count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('#flaeche')).toBeVisible();
    expect(fehler).toEqual([]);
  });
}

test('alle sichtbaren Knöpfe haben aria-label und sind mindestens 48 px groß', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await page.waitForTimeout(300);
  const liste = await bedienelemente(page);
  expect(liste.length).toBeGreaterThan(10);
  const ohneLabel = liste.filter((e) => !e.ariaLabel).map((e) => e.was);
  const zuKlein = liste.filter((e) => e.b < 47.5 || e.h < 47.5).map((e) => `${e.was} ${e.b}×${e.h}`);
  expect.soft(ohneLabel, 'Knöpfe ohne aria-label').toEqual([]);
  expect(zuKlein, 'Bedienelemente unter 48 px').toEqual([]);
});

test('Beamer-Modus: Bedienelemente mindestens 64 px', async ({ page }) => {
  await oeffne(page, '?lang=de&beamer=1');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-beamer'))).toBe(true);
  const liste = await bedienelemente(page);
  const zuKlein = liste.filter((e) => e.b < 63.5 || e.h < 63.5).map((e) => `${e.was} ${e.b}×${e.h}`);
  expect(zuKlein, 'Bedienelemente unter 64 px im Beamer-Modus').toEqual([]);
});

for (const beamer of [false, true]) {
  test(`nichts ragt aus dem Fenster${beamer ? ' (Beamer)' : ''}`, async ({ page }) => {
    await oeffne(page, '?lang=de' + (beamer ? '&beamer=1' : ''));
    await page.waitForTimeout(300);
    const masse = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      B: window.innerWidth, H: window.innerHeight,
    }));
    expect(masse.sw, 'Seite scrollt waagrecht').toBeLessThanOrEqual(masse.B);
    expect(masse.sh, 'Seite scrollt senkrecht').toBeLessThanOrEqual(masse.H);
    const liste = await bedienelemente(page);
    expect(liste.filter((e) => e.draussen).map((e) => `${e.was} ${e.lage.join(',')}`)).toEqual([]);
    // Leisten überlappen einander nicht
    const leisten = await page.getByRole('toolbar').filter({ visible: true }).evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.getAttribute('aria-label'), l: r.left, t: r.top, r: r.right, b: r.bottom };
    }));
    const ueber = [];
    for (let i = 0; i < leisten.length; i++) {
      for (let j = i + 1; j < leisten.length; j++) {
        const a = leisten[i], b = leisten[j];
        const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (x > 1 && y > 1) ueber.push(`${a.name} ↔ ${b.name}`);
      }
    }
    expect(ueber, 'überlappende Leisten').toEqual([]);
  });
}

test('Seitenleiste, Einstellungen, Meine Tafeln und Hilfe: beschriftet, groß genug, im Fenster', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const befunde = [];
  const pruefe = async (wo, sel) => {
    await page.waitForTimeout(250);
    for (const e of await bedienelemente(page, sel)) {
      if (!e.zugaenglich) befunde.push(`${wo}: ohne Namen ${e.was}`);
      if (e.b < 47.5 || e.h < 47.5) befunde.push(`${wo}: ${e.was} ${e.b}×${e.h}`);
      if (e.draussen) befunde.push(`${wo}: außerhalb ${e.was} ${e.lage.join(',')}`);
    }
  };
  await knopf(page, /Seitenübersicht/, false).click();
  await expect(page.locator('#seitenleiste')).toBeVisible();
  await pruefe('Seitenleiste', '#seitenleiste');
  await page.keyboard.press('Escape');
  for (const [eintrag, titel] of [['Einstellungen', 'Einstellungen'], ['Meine Tafeln', 'Meine Tafeln'], ['Hilfe', 'Hilfe']]) {
    await knopf(page, 'Menü').click();
    await page.getByRole('button', { name: eintrag, exact: true }).filter({ visible: true }).last().click();
    const f = page.getByRole('dialog', { name: titel }).filter({ visible: true });
    const anzahl = await f.count();
    if (!anzahl) { befunde.push(`${titel}: kein sichtbarer Dialog mit diesem Namen`); continue; }
    const id = await f.first().evaluate((el) => { el.dataset.pruefung = 'ja'; return true; });
    expect(id).toBe(true);
    await pruefe(titel, '[data-pruefung="ja"]');
    await f.first().evaluate((el) => { delete el.dataset.pruefung; });
    await page.keyboard.press('Escape');
  }
  expect.soft(fehler).toEqual([]);
  expect(befunde).toEqual([]);
});

for (const thema of ['hell', 'dunkel']) {
  test(`Bildschirmfoto des Starts (${thema}) zum Ansehen`, async ({ page }, info) => {
    test.skip(info.project.name === 'safari', 'Fotos aus mac, display4k und iphone genügen');
    await oeffne(page, `?lang=de&thema=${thema}`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `tests/browser/ausgabe/start-${info.project.name}-${thema}.png` });
    if (info.project.name === 'iphone') {
      await oeffne(page, `?lang=de&thema=${thema}&beamer=1`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `tests/browser/ausgabe/start-${info.project.name}-${thema}-beamer.png` });
    }
  });
}
