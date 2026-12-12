// seiten.spec.js – neue Seite, wechseln (< 100 ms), Papier und Tafelfarbe je Seite, duplizieren, umsortieren,
// löschen mit Rückgängig und Papierkorb; nach dem Neuladen bleiben Papier und Inhalt je Seite erhalten.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ziehe, objekte, mitte, sammleFehler, knopf, warteGespeichert } from './hilfen.js';

const leiste = (page) => page.locator('#seitenleiste');

async function oeffneLeiste(page) {
  if (await leiste(page).isVisible()) return;
  await knopf(page, /Seitenübersicht$/, false).click();
  await expect(leiste(page)).toBeVisible();
}

async function seiten(page) {
  return zustand(page, (m) => m.zustand.dok.seiten.map((s) => ({ id: s.id, papier: s.papier, tafel: s.tafel, n: s.objekte.length })));
}

/// am schmalen Bildschirm liegt die Seitenleiste als Blatt über allem – vor Knöpfen der Dauerleiste schließen
async function schliesseFallsBlatt(page) {
  const blatt = await page.evaluate(() => matchMedia('(max-width: 640px)').matches);
  if (blatt && await leiste(page).isVisible()) await leiste(page).getByRole('button', { name: 'Seitenleiste schließen' }).click();
}

const index = (page) => zustand(page, (m) => m.zustand.seitenIndex);

test('neue Seite über die Dauerleiste und Wechsel unter 100 ms', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await ziehe(page, [[cx - 40, cy], [cx + 40, cy]]);
  await knopf(page, 'Neue Seite').click();
  expect(await seiten(page)).toHaveLength(2);
  expect(await index(page)).toBe(1);
  await expect(knopf(page, 'Seite 2 von 2 – Seitenübersicht')).toBeVisible();
  // Inhalt auf Seite 2 mit 300 Strichen, damit der Wechsel etwas zu zeichnen hat
  await zustand(page, (m) => {
    const s = m.aktuelleSeite().id;
    const ops = [];
    for (let i = 0; i < 300; i++) ops.push({ art: 'hinzufuegen', seite: s, objekt: { id: 'w' + i, typ: 'strich', punkte: [i % 200, i % 120, i % 200 + 20, i % 120 + 8, i % 200 + 30, i % 120], stil: { farbe: 'blau', staerke: 0.7, art: 'voll' } } });
    m.fuehreAus({ art: 'gruppe', ops });
  });
  // Wechsel messen: Klick → zwei Bilder später ist die neue Seite gezeichnet
  const zeiten = [];
  for (let i = 0; i < 6; i++) {
    const name = i % 2 === 0 ? 'Vorige Seite' : 'Nächste Seite';
    const ms = await page.evaluate(async (n) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === n && x.offsetParent);
      const t0 = performance.now();
      b.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    }, name);
    zeiten.push(Math.round(ms * 10) / 10);
  }
  const mittel = zeiten.reduce((a, b) => a + b, 0) / zeiten.length;
  console.log(`[${info.project.name}] Seitenwechsel: ${zeiten.join(' / ')} ms (Mittel ${mittel.toFixed(1)} ms)`);
  info.annotations.push({ type: 'Seitenwechsel', description: `${mittel.toFixed(1)} ms` });
  expect(Math.max(...zeiten)).toBeLessThan(100);
  expect(fehler).toEqual([]);
});

test('Papier und Tafelfarbe je Seite, duplizieren, umsortieren', async ({ page }) => {
  await oeffne(page, '?lang=de');
  await oeffneLeiste(page);
  const L = leiste(page);
  await L.getByRole('button', { name: 'Millimeter', exact: true }).click();
  await L.getByRole('button', { name: 'Kreidegrün', exact: true }).click();
  await expect(L.getByRole('button', { name: 'Kreidegrün', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await L.getByRole('button', { name: 'Neue Seite hinter der aktuellen' }).click();
  let s = await seiten(page);
  expect(s).toHaveLength(2);
  // die neue Seite übernimmt Papier und Tafel der vorigen, lässt sich aber eigenständig ändern
  expect(s[1]).toMatchObject({ papier: 'mm', tafel: 'kreide' });
  await L.getByRole('button', { name: 'Punkte', exact: true }).click();
  await L.getByRole('button', { name: 'Schwarz', exact: true }).click();
  s = await seiten(page);
  expect(s[0]).toMatchObject({ papier: 'mm', tafel: 'kreide' });
  expect(s[1]).toMatchObject({ papier: 'punkte', tafel: 'schwarz' });
  // Rückgängig nimmt die Tafelfarbe zurück
  await page.keyboard.press('ControlOrMeta+z');
  expect((await seiten(page))[1].tafel).toBe('kreide');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  // Inhalt und duplizieren
  const [cx, cy] = await mitte(page);
  await page.keyboard.press('Escape');
  if (await L.isVisible()) await L.getByRole('button', { name: 'Seitenleiste schließen' }).click();
  await ziehe(page, [[cx - 40, cy], [cx + 40, cy + 10]]);
  await oeffneLeiste(page);
  await L.getByRole('button', { name: 'Seite duplizieren' }).click();
  s = await seiten(page);
  expect(s).toHaveLength(3);
  expect(s[2]).toMatchObject({ papier: 'punkte', tafel: 'schwarz', n: 1 });
  const ids = await zustand(page, (m) => m.zustand.dok.seiten.map((x) => x.objekte.map((o) => o.id)));
  expect(ids[2][0]).not.toBe(ids[1][0]);
  // umsortieren: Seite 3 nach oben → an Stelle 2, sie bleibt geöffnet
  const dritte = s[2].id;
  await L.getByRole('button', { name: 'Seite nach oben' }).click();
  s = await seiten(page);
  expect(s[1].id).toBe(dritte);
  expect(await index(page)).toBe(1);
  await L.getByRole('button', { name: 'Seite nach unten' }).click();
  expect((await seiten(page))[2].id).toBe(dritte);
});

test('Seite löschen mit Rückfrage, Rückgängig und Papierkorb', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await knopf(page, 'Neue Seite').click();
  await ziehe(page, [[cx - 40, cy], [cx + 40, cy]]);
  const vorher = await zustand(page, (m) => JSON.stringify(m.aktuelleSeite()));
  await oeffneLeiste(page);
  const L = leiste(page);
  await L.getByRole('button', { name: 'Seite löschen' }).click();
  const d = page.getByRole('alertdialog', { name: 'Seite löschen?' });
  await expect(d).toBeVisible();
  await d.getByRole('button', { name: 'Behalten' }).click();
  expect(await seiten(page)).toHaveLength(2);
  await L.getByRole('button', { name: 'Seite löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  expect(await seiten(page)).toHaveLength(1);
  await schliesseFallsBlatt(page);
  // Rückgängig über die Dauerleiste; am schmalen Bildschirm steht es nur in der Werkzeugleiste
  const dauer = page.getByRole('toolbar', { name: 'Tafel' }).getByRole('button', { name: 'Rückgängig', exact: true });
  await ((await dauer.isVisible()) ? dauer : knopf(page, 'Rückgängig')).click();
  expect(await seiten(page)).toHaveLength(2);
  expect(await zustand(page, (m) => JSON.stringify(m.zustand.dok.seiten[1]))).toBe(vorher);
  // nochmals löschen und aus dem Papierkorb zurückholen
  await zustand(page, (m) => m.geheZuSeite(1));
  await oeffneLeiste(page);
  await L.getByRole('button', { name: 'Seite löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  expect(await seiten(page)).toHaveLength(1);
  const korb = L.getByRole('button', { name: /^Papierkorb/ });
  await expect(korb).toHaveAccessibleName('Papierkorb (1)');
  await korb.click();
  await L.getByRole('button', { name: /wiederherstellen$/ }).first().click();
  expect(await seiten(page)).toHaveLength(2);
  expect(await zustand(page, (m) => JSON.stringify(m.zustand.dok.seiten[1].objekte))).toBe(JSON.stringify(JSON.parse(vorher).objekte));
  // die letzte Seite lässt sich nicht löschen
  await zustand(page, (m) => m.fuehreAus({ art: 'seite_entfernen', id: m.zustand.dok.seiten[1].id }));
  await expect(L.getByRole('button', { name: 'Seite löschen' })).toBeDisabled();
});

test('nach Neuladen sind Papierwahl, Tafelfarbe und Inhalt je Seite noch da', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const [cx, cy] = await mitte(page);
  await oeffneLeiste(page);
  const L = leiste(page);
  await L.getByRole('button', { name: 'Linien', exact: true }).click();
  await L.getByRole('button', { name: 'Neue Seite hinter der aktuellen' }).click();
  await L.getByRole('button', { name: 'Isometrisch', exact: true }).click();
  await L.getByRole('button', { name: 'Grau', exact: true }).click();
  if (await L.getByRole('button', { name: 'Seitenleiste schließen' }).isVisible()) await L.getByRole('button', { name: 'Seitenleiste schließen' }).click();
  await ziehe(page, [[cx - 40, cy], [cx + 40, cy]]);
  const vorher = await zustand(page, (m) => JSON.stringify(m.zustand.dok.seiten));
  expect(await warteGespeichert(page)).toBe(true);
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  const nachher = await zustand(page, (m) => JSON.stringify(m.zustand.dok.seiten.map(({ ansicht, ...s }) => s)));
  const erwartet = JSON.stringify(JSON.parse(vorher).map(({ ansicht, ...s }) => s));
  expect(nachher).toBe(erwartet);
  const s = await seiten(page);
  expect(s[0]).toMatchObject({ papier: 'linien' });
  expect(s[1]).toMatchObject({ papier: 'iso', tafel: 'grau', n: 1 });
});
