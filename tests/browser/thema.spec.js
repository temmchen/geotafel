// thema.spec.js – Hell/Dunkel-Knopf (data-thema, bleibt nach Neuladen); alle fünf Tafelfarben × hell/dunkel:
// Bildschirmfotos (nur Projekt mac) und Kontrast der Tinte zum Tafelgrund (Pixel ausgelesen).
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, mitte, sammleFehler, knopf } from './hilfen.js';

const TAFELN = ['weiss', 'papier', 'kreide', 'grau', 'schwarz'];

/// klickt den Knopf Hell bzw. Dunkel (in der Dauerleiste oder, am schmalen Bildschirm, im Menü)
async function themaKnopf(page, name) {
  const b = page.getByRole('button', { name: new RegExp('^' + name) }).filter({ visible: true });
  if (await b.count()) { await b.first().click(); return; }
  await knopf(page, 'Menü').click();
  await page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
}

/// relative Leuchtdichte nach WCAG aus [r, g, b] (0…255)
function leuchtdichte([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function kontrast(a, b) {
  const x = leuchtdichte(a), y = leuchtdichte(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('Hell/Dunkel-Knopf setzt data-thema und bleibt nach Neuladen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await themaKnopf(page, 'Dunkel');
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'dunkel');
  expect(await zustand(page, (m) => m.zustand.einstellungen.thema)).toBe('dunkel');
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'dunkel');
  await themaKnopf(page, 'Hell');
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'hell');
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  await expect(page.locator('html')).toHaveAttribute('data-thema', 'hell');
  // nochmals „Hell“ → wieder wie das System
  await themaKnopf(page, 'Hell');
  expect(await zustand(page, (m) => m.zustand.einstellungen.thema)).toBe('system');
  expect(fehler).toEqual([]);
});

for (const thema of ['hell', 'dunkel']) {
  for (const tafel of TAFELN) {
    test(`Tafel ${tafel}, Oberfläche ${thema}: Tinte hebt sich ab (Bildschirmfoto)`, async ({ page }, info) => {
      await oeffne(page, `?lang=de&thema=${thema}&tafel=${tafel}`);
      expect(await zustand(page, (m) => m.aktuelleSeite().tafel)).toBe(tafel);
      await expect(page.locator('html')).toHaveAttribute('data-thema', thema);
      const [cx, cy] = await mitte(page);
      await knopf(page, /^Dick/, false).click();
      await ziehe(page, [[cx - 120, cy], [cx + 120, cy]], 'maus');
      await ziehe(page, [[cx - 120, cy + 40], [cx, cy + 70], [cx + 120, cy + 40]], 'stift', { druck: 0.7 });
      await page.waitForTimeout(150);
      // Pixel in der Strichmitte: Inhaltsebene über der Grundebene; Grund daneben (zwischen Rasterlinien)
      const px = await page.evaluate(([x, y]) => {
        const lies = (sel, sx, sy) => {
          const c = document.querySelector(sel);
          const r = c.getBoundingClientRect();
          const d = c.width / r.width;
          return Array.from(c.getContext('2d').getImageData(Math.round((sx - r.left) * d), Math.round((sy - r.top) * d), 1, 1).data);
        };
        return { strich: lies('#flaeche canvas.ebene-inhalt', x, y), grund: lies('#flaeche canvas.ebene-grund', x, y), grundNeben: lies('#flaeche canvas.ebene-grund', x + 7, y - 9) };
      }, [cx + 3, cy]);
      const a = px.strich[3] / 255;
      const sichtbar = px.strich.slice(0, 3).map((c, i) => Math.round(c * a + px.grund[i] * (1 - a)));
      const grund = px.grundNeben.slice(0, 3);
      const k = kontrast(sichtbar, grund);
      info.annotations.push({ type: 'Kontrast', description: `${tafel}/${thema}: ${k.toFixed(1)}:1` });
      if (info.project.name === 'mac') {
        await page.screenshot({ path: `tests/browser/ausgabe/thema-${tafel}-${thema}.png` });
      }
      expect(k, `Kontrast Tinte ${sichtbar} zu Grund ${grund}`).toBeGreaterThan(7);
    });
  }
}

test('Palette: alle acht Stiftfarben auf allen Tafeln mit Kontrast ≥ 3:1', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const werte = await page.evaluate(async () => {
    const s = await import(new URL('js/ansicht/stile.js', document.baseURI).href);
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const aus = [];
    for (const palette of ['standard', 'farbenblind']) {
      for (const t of s.TAFEL_NAMEN) {
        for (const f of s.STIFT_FARBEN) aus.push({ palette, tafel: t, farbe: f, a: hex(s.farbe(f, t, palette)), b: hex(s.tafel(t).grund) });
      }
    }
    return aus;
  });
  const schwach = werte.map((w) => ({ ...w, k: kontrast(w.a, w.b) })).filter((w) => w.k < 3)
    .map((w) => `${w.palette}: ${w.farbe} auf ${w.tafel} ${w.k.toFixed(2)}:1`);
  expect(schwach).toEqual([]);
});
