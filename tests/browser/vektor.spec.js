// vektor.spec.js – Vektor-Werkzeug mit Maus, Finger und Stift (echte Pointer Events): Vektor ziehen mit Rasterfang
// (ganzzahlige Komponenten), Kopf an Fuß, Antippen wählt in Reihenfolge, Summe (sofort und animiert),
// Parallelverschieben verknüpft (Spitze ziehen ändert alle, EIN Rückgängig-Schritt) und unverknüpft, Schaft ziehen
// mit Kopf-an-Fuß-Fang, Rückgängig; Bildschirmfotos hell/dunkel.
// Das Werkzeug wird hier selbst geladen (dynamischer Import), solange app.js es noch nicht einbindet.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, mitte, welt, ort } from './hilfen.js';

const ARTEN = ['maus', 'finger', 'stift'];

/// Tafel mit Koordinatenpapier (Raster 10 mm = 1 Einheit), Winkel-Fang aus; Bezugspunkt im oberen Drittel der
/// Tafel auf dem Raster (dort verdeckt das Fenster auf dem iPhone nichts)
async function bereit(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await page.evaluate(async () => { await import(new URL('js/werkzeuge/vektor.js', document.baseURI).href); });
  await zustand(page, (m) => {
    m.setzeEinstellung('winkelFang', false);
    m.setzeEinstellung('rasterFang', true);
    const s = m.aktuelleSeite();
    m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { papier: 'koordinaten' } });
    m.setzeWerkzeug('vektor');
  });
  const r = await page.evaluate(() => {
    const b = document.getElementById('flaeche').getBoundingClientRect();
    return [b.left + b.width * 0.42, b.top + b.height * 0.3];
  });
  const w = await welt(page, ...r);
  return [Math.round(w[0] / 10) * 10, Math.round(w[1] / 10) * 10];
}

const tippe = (page, x, y, art) => zieheWelt(page, [[x, y]], art);
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const vektoren = async (page) => (await objekte(page)).filter((o) => o.typ === 'vektor');
const komp = (o) => [(o.bis[0] - o.von[0]) / 10 + 0, -(o.bis[1] - o.von[1]) / 10 + 0];   // + 0: ohne −0
const auswahl = (page) => zustand(page, (m) => Array.from(m.zustand.auswahl));
const knopf = (page, name) => page.locator('.fenster-vektor').getByRole('button', { name, exact: true });

for (const art of ARTEN) {
  test(`Vektor ziehen, Kopf an Fuß, Summe, Parallelverschieben (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);

    // 1. Vektor a mit Rasterfang: Anfang und Ende knapp neben Rasterpunkten
    await zieheWelt(page, [[cx + 0.8, cy - 0.6], [cx + 15, cy - 12], [cx + 30.7, cy - 19.4]], art);
    let v = await vektoren(page);
    expect(v).toHaveLength(1);
    const a = v[0];
    expect(a.von).toEqual([cx, cy]);
    expect(a.bis).toEqual([cx + 30, cy - 20]);
    expect(komp(a)).toEqual([3, 2]);
    expect(a.name).toBe('a');

    // 2. Kopf an Fuß: b beginnt (knapp daneben) an der Spitze von a
    await zieheWelt(page, [[cx + 30.9, cy - 19.2], [cx + 35, cy - 30], [cx + 40.4, cy - 49.3]], art);
    v = await vektoren(page);
    expect(v).toHaveLength(2);
    const b = v[1];
    expect(b.von).toEqual(a.bis);
    expect(komp(b)).toEqual([1, 3]);
    expect(b.name).toBe('b');

    // 3. a und b antippen (Reihenfolge a, b), Fenster öffnet sich; Summe ohne Animation
    await tippe(page, cx + 15, cy - 10, art);
    await tippe(page, cx + 35, cy - 35, art);
    expect(await auswahl(page)).toEqual([a.id, b.id]);
    await expect(page.locator('.fenster-vektor')).toBeVisible();
    // durch Antippen geöffnet: kein Fokus im Fenster (Entf bleibt bei der Tafel), Fenster nicht über den Vektoren
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => !!document.activeElement.closest('.fenster-vektor'))).toBe(false);
    if (!(await page.locator('.fenster-vektor.blatt').count())) {
      const box = await page.locator('.fenster-vektor').boundingBox();
      for (const p of [[cx, cy], [cx + 30, cy - 20], [cx + 40, cy - 50]]) {
        const [sx, sy] = await ort(page, ...p);
        expect(sx >= box.x && sx <= box.x + box.width && sy >= box.y && sy <= box.y + box.height).toBe(false);
      }
    }
    await knopf(page, 'Animiert').click();
    await expect(knopf(page, 'Animiert')).toHaveAttribute('aria-pressed', 'false');
    await knopf(page, 'Summe Kopf an Fuß').click();
    await expect.poll(async () => (await vektoren(page)).length).toBe(4);
    v = await vektoren(page);
    const s = v.find((o) => o.name === 'a+b');
    expect(s.von).toEqual(a.von);
    expect(komp(s)).toEqual([4, 5]);
    // EIN Rückgängig-Schritt nimmt Kopie und Summe zurück
    await rueck(page);
    expect(await vektoren(page)).toHaveLength(2);

    // 4. Parallelverschieben verknüpft: nur a wählen
    await tippe(page, cx + 35, cy - 35, art);       // b abwählen
    expect(await auswahl(page)).toEqual([a.id]);
    await expect(knopf(page, 'Verknüpft')).toHaveAttribute('aria-pressed', 'true');
    await knopf(page, 'Parallel verschieben').click();
    await expect.poll(async () => (await vektoren(page)).length).toBe(3);
    v = await vektoren(page);
    const a1 = v.find((o) => o.id === a.id), kopie = v[2];
    expect(a1.verknuepft).toBeTruthy();
    expect(kopie.verknuepft).toBe(a1.verknuepft);
    expect(komp(kopie)).toEqual(komp(a1));
    expect(kopie.von).not.toEqual(a1.von);
    expect(await auswahl(page)).toEqual([kopie.id]);
    // Spitze der (gewählten) Kopie auf einen anderen Rasterpunkt ziehen: a ändert sich mit
    const ziel = [kopie.von[0] + 20, kopie.von[1] - 40];
    await zieheWelt(page, [kopie.bis, [ziel[0] - 5, ziel[1]], [ziel[0] + 0.7, ziel[1] + 0.5]], art);
    v = await vektoren(page);
    expect(komp(v.find((o) => o.id === kopie.id))).toEqual([2, 4]);
    expect(komp(v.find((o) => o.id === a.id))).toEqual([2, 4]);
    expect(v.find((o) => o.id === a.id).von).toEqual(a.von);
    // EIN Rückgängig-Schritt stellt beide wieder her
    await rueck(page);
    v = await vektoren(page);
    expect(komp(v.find((o) => o.id === kopie.id))).toEqual([3, 2]);
    expect(komp(v.find((o) => o.id === a.id))).toEqual([3, 2]);

    // 5. unverknüpft: a wählen, Verknüpfung aus, verschieben; die Spitze der Kopie ändert a nicht
    await tippe(page, kopie.von[0] + 15, kopie.von[1] - 10, art);   // Kopie abwählen
    await tippe(page, cx + 15, cy - 10, art);
    expect(await auswahl(page)).toEqual([a.id]);
    await knopf(page, 'Verknüpft').click();
    await knopf(page, 'Parallel verschieben').click();
    await expect.poll(async () => (await vektoren(page)).length).toBe(4);
    v = await vektoren(page);
    const frei = v[3];
    expect(frei.verknuepft).toBeUndefined();
    expect(komp(frei)).toEqual([3, 2]);
    await zieheWelt(page, [frei.bis, [frei.von[0] - 9.4, frei.von[1] - 9.6]], art);
    v = await vektoren(page);
    expect(komp(v.find((o) => o.id === frei.id))).toEqual([-1, 1]);
    expect(komp(v.find((o) => o.id === a.id))).toEqual([3, 2]);
    expect(komp(v.find((o) => o.id === kopie.id))).toEqual([3, 2]);

    // 6. Schaft von b ziehen: sein Fuß fängt an der Spitze der verknüpften Kopie (Kopf an Fuß), Komponenten bleiben
    const bJetzt = v.find((o) => o.id === b.id);
    const kJetzt = v.find((o) => o.id === kopie.id);
    const greif = [(bJetzt.von[0] + bJetzt.bis[0]) / 2, (bJetzt.von[1] + bJetzt.bis[1]) / 2];
    const dx = kJetzt.bis[0] - bJetzt.von[0] + 1.1, dy = kJetzt.bis[1] - bJetzt.von[1] - 0.9;
    await zieheWelt(page, [greif, [greif[0] + dx / 2, greif[1] + dy / 2], [greif[0] + dx, greif[1] + dy]], art);
    v = await vektoren(page);
    const b2 = v.find((o) => o.id === b.id);
    expect(b2.von).toEqual(kJetzt.bis);
    expect(komp(b2)).toEqual([1, 3]);
    await rueck(page);
    expect((await vektoren(page)).find((o) => o.id === b.id).von).toEqual(bJetzt.von);

    expect(fehler).toEqual([]);
  });
}

test('Summe animiert und Parallelogramm, Fenster in hell und dunkel', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await zieheWelt(page, [[cx, cy], [cx + 40, cy]]);
  await zieheWelt(page, [[cx, cy], [cx + 10, cy - 30]]);
  await tippe(page, cx + 20, cy);
  await tippe(page, cx + 5, cy - 15);
  let v = await vektoren(page);
  expect(await auswahl(page)).toEqual([v[0].id, v[1].id]);
  await expect(knopf(page, 'Animiert')).toHaveAttribute('aria-pressed', 'true');
  await knopf(page, 'Summe Parallelogramm').click();
  // gemeinsamer Fuß: zwei Gegenseiten und die Diagonale
  await expect.poll(async () => (await vektoren(page)).length).toBe(5);
  v = await vektoren(page);
  const s = v.find((o) => o.name === 'a+b');
  expect(komp(s)).toEqual([5, 3]);
  expect(v.filter((o) => o.hilfe)).toHaveLength(2);
  await rueck(page);
  await knopf(page, 'Summe Kopf an Fuß').click();
  await expect.poll(async () => (await vektoren(page)).length).toBe(4);
  // Anzeigen für a einschalten (Spaltenvektor, Betrag, Komponenten, Winkel)
  await tippe(page, cx + 5, cy - 15);
  for (const n of ['Spaltenvektor', 'Betrag', 'Komponenten', 'Winkel']) await knopf(page, n).click();
  const a = (await vektoren(page))[0];
  expect(a.anzeige).toEqual({ spalte: true, betrag: true, komponenten: true, winkel: true });
  // Komponenten exakt eingeben: alle Werte im Raster
  const feldX = page.locator('.fenster-vektor input[aria-label="x"]');
  await feldX.fill('6');
  await feldX.press('Enter');
  expect(komp((await vektoren(page))[0])).toEqual([6, 0]);
  for (const thema of ['hell', 'dunkel']) {
    await zustand(page, (m, t) => m.setzeEinstellung('thema', t), thema);
    await zustand(page, (m, t) => {
      const s = m.aktuelleSeite();
      m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { tafel: t === 'dunkel' ? 'kreide' : 'weiss' } });
    }, thema);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `tests/browser/ausgabe/vektor-${info.project.name}-${thema}.png` });
  }
  expect(fehler).toEqual([]);
});

test('Kräfte: Maßstab 1 cm ≙ 10 N, Resultierende und schiefe Ebene', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await zustand(page, (m) => m.setzeStil('vektor', { kraft: true }));
  await zieheWelt(page, [[cx, cy], [cx, cy + 50]]);
  const g = (await vektoren(page))[0];
  expect(g.name).toBe('F_1');
  expect(g.massstab).toEqual({ mm: 10, wert: 10, einheit: 'N' });
  const neu = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const p = await import(new URL('js/panels/vektor.js', document.baseURI).href);
    const a = k.seite().objekte.find((o) => o.typ === 'vektor');
    return p.fuehreVektorOpAus(k, 'zerlegen', { a, alpha: Math.PI / 6 });
  });
  expect(neu).toHaveLength(5);
  const v = await vektoren(page);
  const fh = v.find((o) => o.name === 'F_H'), fn = v.find((o) => o.name === 'F_N');
  expect(Math.hypot(fh.bis[0] - fh.von[0], fh.bis[1] - fh.von[1])).toBeCloseTo(25, 9);
  expect(Math.hypot(fn.bis[0] - fn.von[0], fn.bis[1] - fn.von[1])).toBeCloseTo(50 * Math.cos(Math.PI / 6), 9);
  expect(fh.massstab).toEqual(g.massstab);
  await rueck(page);
  expect(await vektoren(page)).toHaveLength(1);
  expect(fehler).toEqual([]);
});
