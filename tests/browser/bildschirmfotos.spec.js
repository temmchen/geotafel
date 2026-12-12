// bildschirmfotos.spec.js – erzeugt die Bilder der README (docs/bilder/hell.png und dunkel.png).
// Läuft nur auf Wunsch: GEOTAFEL_README_FOTOS=1 npx playwright test tests/browser/bildschirmfotos.spec.js --project=mac
import { test, expect } from '@playwright/test';
import { oeffne } from './hilfen.js';

test.skip(!process.env.GEOTAFEL_README_FOTOS, 'nur auf Wunsch (GEOTAFEL_README_FOTOS=1)');

const kachel = (page, id) => page.locator(`.fenster-vorlagen [data-kachel="${id}"]`);

for (const [name, thema, tafel, vorlage] of [['hell', 'hell', 'weiss', 'rlc_reihe'], ['dunkel', 'dunkel', 'kreide', 'dreieckUI']]) {
  test(`README-Bild ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac', 'nur einmal (Mac-Fenster)');
    await page.setViewportSize({ width: 1600, height: 1000 });
    await oeffne(page, '?lang=de');
    await page.evaluate(async ([thema, tafel]) => {
      const { k } = await import(new URL('js/app.js', document.baseURI).href);
      k.setzeEinstellung('thema', thema);
      k.fuehreAus({ art: 'seite_aendern', id: k.seite().id, felder: { tafel, papier: 'karo5' } });
    }, [thema, tafel]);
    // Zeigerdiagramm aus der Vorlagen-Übersicht
    await page.getByRole('button', { name: 'Vorlagen', exact: true }).click();
    await expect(page.locator('.fenster-vorlagen')).toBeVisible();
    await kachel(page, vorlage).click();
    await page.waitForTimeout(600);
    const knopf = page.getByRole('button', { name: 'Einfügen', exact: true });
    if (await knopf.isVisible().catch(() => false)) await knopf.click();
    await page.keyboard.press('Escape');
    // Ansicht einpassen und etwas verkleinern (Instrumente bleiben weg: sie lägen auf dem Diagramm)
    await page.keyboard.press('0');
    await page.waitForTimeout(300);
    await page.keyboard.press('-');
    await page.waitForTimeout(300);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `docs/bilder/${name}.png` });
  });
}
