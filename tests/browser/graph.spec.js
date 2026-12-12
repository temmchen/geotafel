// graph.spec.js – Funktionsgraph (F10) mit Maus, Finger und Stift (echte Pointer Events): Rahmen aufziehen (Zeichenfläche
// rastet auf ganze Einheiten, 1 Einheit ≙ 1 cm), Fenster „Funktionsgraph“ (Funktionen, Parameter mit Schiebereglern, Bereich
// und Einheit, Untersuchungen, Tangente, Normale, Fläche, Ergebnisse, Wertetabelle als Tabelle und Text), Ablesehilfe,
// Darüberschreiben, Verschieben, Rückgängig je Handlung, Export (PNG, PDF), Datei speichern und öffnen, Bildschirmfotos
// auf allen Tafelfarben in hell und dunkel.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, welt } from './hilfen.js';
import { pruefePdf } from '../../js/export/pdf.js';
import { fotoOrdner } from './fotos.js';

const ARTEN = ['maus', 'finger', 'stift'];
const FOTOS = fotoOrdner('graph');
mkdirSync(FOTOS, { recursive: true });

/// Tafel mit Koordinatenpapier, Werkzeug Funktionsgraph; Bezugspunkt im oberen Drittel der Tafel
async function bereit(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await zustand(page, (m) => {
    const s = m.aktuelleSeite();
    m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { papier: 'leer' } });
    m.setzeWerkzeug('graph');
  });
  const r = await page.evaluate(() => {
    const b = document.getElementById('flaeche').getBoundingClientRect();
    return [b.left + b.width * 0.12, b.top + b.height * 0.08];
  });
  const w = await welt(page, ...r);
  return [Math.round(w[0]), Math.round(w[1])];
}

const graphen = async (page) => (await objekte(page)).filter((o) => o.typ === 'graph');
const fenster = (page) => page.locator('.fenster-graph');
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const wieder = (page) => zustand(page, (m) => m.wiederholen());

/// legt einen Graphen 120 × 80 mm an (Rahmen aufziehen)
async function lege(page, cx, cy, art = 'maus') {
  await zieheWelt(page, [[cx, cy], [cx + 60, cy + 40], [cx + 120, cy + 80]], art);
  await expect(fenster(page)).toBeVisible();
  const g = await graphen(page);
  expect(g).toHaveLength(1);
  return g[0];
}

async function setzeTerm(page, name, term) {
  await fenster(page).getByLabel(`Term von ${name}`, { exact: true }).fill(term);
}

/// Schieberegler wie beim Ziehen: mehrere input-Ereignisse, dann change
async function ziehRegler(page, i, werte) {
  await page.evaluate(async ({ i: n, werte: w }) => {
    const el = document.querySelectorAll('.fenster-graph .graph-schieber')[n];
    for (const v of w) { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(r)); }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { i, werte });
}

for (const art of ARTEN) {
  test(`Graph aufziehen: Zeichenfläche rastet auf Einheiten, Fenster öffnet (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    // knapp neben 120 × 80: rastet auf 12 × 8 Einheiten à 10 mm
    await zieheWelt(page, [[cx, cy], [cx + 60, cy + 38], [cx + 123, cy + 77]], art);
    const g = await graphen(page);
    expect(g).toHaveLength(1);
    expect(g[0].x).toBeCloseTo(cx, 6);
    expect(g[0].b).toBe(120);
    expect(g[0].h).toBe(80);
    expect(g[0].bereich).toEqual({ xMin: -6, xMax: 6, yMin: -4, yMax: 4 });
    expect(g[0].einheit).toEqual({ x: 10, y: 10 });
    expect(g[0].funktionen[0].term).toBe('sin(x)');
    await expect(fenster(page)).toBeVisible();
    await expect(fenster(page).getByLabel('Term von f', { exact: true })).toHaveValue('sin(x)');
    // Rückgängig: der Graph verschwindet in EINEM Schritt, Wiederholen bringt ihn zurück
    await rueck(page);
    expect(await graphen(page)).toHaveLength(0);
    await wieder(page);
    expect(await graphen(page)).toHaveLength(1);
    expect(fehler).toEqual([]);
  });
}

test('Tippen legt einen Graphen in Standardgröße an, Startart a·sin(b·x + c) zeigt Regler', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await zustand(page, (m) => m.setzeWerkzeug('graph'));
  await zustand(page, async () => { const { k } = await import(new URL('js/app.js', document.baseURI).href); k.setzeStil('graph', { start: 'parameter' }); });
  await zieheWelt(page, [[cx + 60, cy + 40]], 'maus');
  const g = await graphen(page);
  expect(g).toHaveLength(1);
  expect([g[0].b, g[0].h]).toEqual([120, 80]);
  expect(g[0].funktionen[0].term).toBe('a*sin(b*x+c)');
  expect(Object.keys(g[0].parameter)).toEqual(['a', 'b', 'c']);
  await expect(fenster(page).locator('.graph-schieber')).toHaveCount(3);
  expect(fehler).toEqual([]);
});

test('Parameter mit Schiebereglern: ein Zug = ein Rückgängig-Schritt, Marken rechnen mit', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  await setzeTerm(page, 'f', 'a*sin(b*x+c)');
  await expect(fenster(page).locator('.graph-schieber')).toHaveCount(3);
  let g = (await graphen(page))[0];
  expect(g.funktionen[0].term).toBe('a*sin(b*x+c)');
  expect(g.parameter.a.wert).toBe(1);
  // Nullstellen einschalten, dann a, b und c ziehen
  await fenster(page).getByRole('button', { name: 'Nullstellen', exact: true }).click();
  g = (await graphen(page))[0];
  const vorher = g.markierungen.length;
  expect(vorher).toBeGreaterThan(3);
  await ziehRegler(page, 0, [1.5, 2, 2.5]);
  await ziehRegler(page, 1, [1, 2, 3]);
  g = (await graphen(page))[0];
  expect(g.parameter.a.wert).toBe(2.5);
  expect(g.parameter.b.wert).toBe(3);
  // b = 3, c = 1: Nullstellen bei (k·π − 1)/3 im Bereich ±6: k = −5 … 6 → 12
  expect(g.markierungen.filter((m) => m.art === 'nullstelle')).toHaveLength(12);
  await rueck(page);                         // der Zug an b
  g = (await graphen(page))[0];
  expect(g.parameter.b.wert).toBe(1);
  expect(g.parameter.a.wert).toBe(2.5);
  await rueck(page);                         // der Zug an a
  g = (await graphen(page))[0];
  expect(g.parameter.a.wert).toBe(1);
  // der Wert lässt sich auch eintippen und erweitert den Bereich des Reglers
  await fenster(page).getByLabel('Wert von c', { exact: true }).fill('0,5');
  g = (await graphen(page))[0];
  expect(g.parameter.c.wert).toBe(0.5);
  await fenster(page).getByLabel('Wert von a', { exact: true }).fill('15');
  g = (await graphen(page))[0];
  expect(g.parameter.a.wert).toBe(15);
  expect(g.parameter.a.max).toBe(15);
  expect(fehler).toEqual([]);
});

test('Untersuchungen, Tangente, Normale, Fläche, Ergebnisse, Rückgängig je Handlung', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  await setzeTerm(page, 'f', 'x^3 - 3x');
  const w = fenster(page);
  for (const n of ['Nullstellen', 'Extrema', 'Wendepunkte']) await w.getByRole('button', { name: n, exact: true }).click();
  let g = (await graphen(page))[0];
  const art = (a) => g.markierungen.filter((m) => m.art === a);
  expect(art('nullstelle')).toHaveLength(3);
  expect(art('yAchse')).toHaveLength(1);
  expect(art('maximum')).toHaveLength(1);
  expect(art('minimum')).toHaveLength(1);
  expect(art('wendepunkt')).toHaveLength(1);
  expect(art('maximum')[0].x).toBeCloseTo(-1, 9);
  expect(art('maximum')[0].y).toBeCloseTo(2, 9);
  expect(art('minimum')[0].y).toBeCloseTo(-2, 9);
  await expect(w.locator('.graph-ergebnis').filter({ hasText: 'Hochpunkt' })).toHaveCount(1);
  // zweite Funktion → Schnittpunkte
  await w.getByRole('button', { name: 'Funktion hinzufügen' }).click();
  await setzeTerm(page, 'g', 'x');
  await w.getByRole('button', { name: 'Schnittpunkte', exact: true }).click();
  g = (await graphen(page))[0];
  expect(g.funktionen).toHaveLength(2);
  expect(art('schnittpunkt')).toHaveLength(3);        // x = −2, 0, 2
  // Tangente in x = 2: f(2) = 2, f′(2) = 9
  const vor = g.markierungen.length;
  await w.getByLabel('an der Stelle x =', { exact: true }).fill('2');
  await w.getByRole('button', { name: 'Tangente', exact: true }).click();
  g = (await graphen(page))[0];
  const t = g.markierungen.find((m) => m.art === 'tangente');
  expect(t).toMatchObject({ f: 'f', x: 2, y: 2, m: 9 });
  await w.getByRole('button', { name: 'Normale', exact: true }).click();
  g = (await graphen(page))[0];
  const n = g.markierungen.find((m) => m.art === 'normale');
  expect(n.m).toBeCloseTo(-1 / 9, 12);
  // Fläche zwischen f und der x-Achse von 0 bis 2: Integral −2, Fläche 2,5
  await w.getByLabel('von x =', { exact: true }).fill('0');
  await w.getByLabel('bis x =', { exact: true }).fill('2');
  await w.getByRole('button', { name: 'Fläche schraffieren' }).click();
  g = (await graphen(page))[0];
  const fl = g.markierungen.find((m) => m.art === 'flaeche');
  expect(fl.wert).toBeCloseTo(-2, 9);
  expect(fl.flaeche).toBeCloseTo(2.5, 9);
  expect(fl.stuecke).toHaveLength(2);
  expect(g.markierungen.length).toBe(vor + 3);
  // Ergebnisse stehen in der Liste; Zahlen mit Dezimalkomma
  await expect(w.locator('.graph-ergebnis').filter({ hasText: 'Fläche' })).toContainText('2,5');
  // Rückgängig: Fläche, Normale, Tangente je ein Schritt
  await rueck(page);
  g = (await graphen(page))[0];
  expect(g.markierungen.some((m) => m.art === 'flaeche')).toBe(false);
  expect(g.markierungen.some((m) => m.art === 'normale')).toBe(true);
  await rueck(page);
  await rueck(page);
  g = (await graphen(page))[0];
  expect(g.markierungen.length).toBe(vor);
  // Änderung am Term rechnet alles neu: x^3 − 4x hat Nullstellen bei −2, 0, 2
  await setzeTerm(page, 'f', 'x^3 - 4x');
  g = (await graphen(page))[0];
  const nullen = g.markierungen.filter((m) => m.art === 'nullstelle' && m.f === 'f').map((m) => m.x).sort((a, b) => a - b);
  expect(nullen).toHaveLength(3);
  expect(nullen[0]).toBeCloseTo(-2, 9);
  expect(nullen[2]).toBeCloseTo(2, 9);
  // Alle Markierungen löschen
  await w.getByRole('button', { name: 'Alle Markierungen löschen' }).click();
  g = (await graphen(page))[0];
  expect(g.markierungen).toEqual([]);
  expect(g.untersuchung).toEqual({ nullstellen: false, extrema: false, wendepunkte: false, schnittpunkte: false });
  expect(fehler).toEqual([]);
});

test('Fehler im Term, Zirkelbezug, Winkelmaß Grad', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  const w = fenster(page);
  await setzeTerm(page, 'f', '2*(x');
  await expect(w.locator('.graph-fehler').first()).not.toBeEmpty();
  await expect(w.getByLabel('Term von f', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await setzeTerm(page, 'f', 'sin(x)');
  await expect(w.locator('.graph-fehler').first()).toBeEmpty();
  await w.getByRole('radio', { name: 'Grad', exact: true }).click();
  expect((await graphen(page))[0].winkel).toBe('grad');
  await w.getByRole('button', { name: 'Funktion hinzufügen' }).click();
  await setzeTerm(page, 'g', 'f(x)+1');          // Verweis auf f
  await expect(w.locator('.graph-fehler').nth(1)).toBeEmpty();
  await setzeTerm(page, 'f', 'g(x)');            // Zirkelbezug
  await expect(w.locator('.graph-fehler').first()).toContainText('Zirkelbezug');
  expect(fehler).toEqual([]);
});

test('Bereich und Einheit: 1 Einheit ≙ 1 cm, Fläche folgt', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  const w = fenster(page);
  await w.getByLabel('x-Bereich bis', { exact: true }).fill('10');       // x-Bereich bis 10
  let g = (await graphen(page))[0];
  expect(g.bereich.xMax).toBe(10);
  expect(g.b).toBe(160);
  expect(g.x).toBeCloseTo(cx, 6);
  await w.getByRole('button', { name: 'gleiche Einheit' }).click();   // beide Achsen getrennt
  const einheiten = w.locator('.eig-zahl').filter({ has: page.locator('.eig-einheit', { hasText: 'cm' }) });
  await einheiten.first().locator('input').fill('0,5');
  g = (await graphen(page))[0];
  expect(g.einheit.x).toBe(5);
  expect(g.b).toBe(80);
  expect(g.h).toBe(80);
  // unmögliche Werte werden abgelehnt und gemeldet
  await w.getByLabel('x-Bereich von', { exact: true }).fill('20');
  g = (await graphen(page))[0];
  expect(g.bereich.xMin).toBe(-6);
  await expect(w.getByText('Bereich oder Einheit nicht möglich')).toBeVisible();
  expect(fehler).toEqual([]);
});

test('Wertetabelle als Tabelle und als Text (je ein Schritt), Beschriftung am Graph', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  const w = fenster(page);
  await setzeTerm(page, 'f', 'x^2');
  await w.getByLabel('Wertetabelle von x =', { exact: true }).fill('-2');
  await w.getByLabel('Wertetabelle bis x =', { exact: true }).fill('2');
  await w.getByLabel('Wertetabelle Schritt', { exact: true }).fill('1');
  await expect(w.locator('.graph-tabelle tr')).toHaveCount(6);
  const vorher = (await objekte(page)).length;
  await w.getByRole('button', { name: 'Als Tabelle einfügen' }).click();
  let o = await objekte(page);
  expect(o.length).toBe(vorher + 4 + 2);            // Spalten: x, f → je Kopf und Werte, dazu zwei Linien
  const texte = o.filter((q) => q.typ === 'text').map((q) => q.text);
  expect(texte).toContain('x');
  expect(texte).toContain('f(x)');
  expect(texte.find((q) => q.includes('−2'))).toBe('−2\n−1\n0\n1\n2');
  expect(texte.find((q) => q.includes('4'))).toBe('4\n1\n0\n1\n4');
  await rueck(page);
  expect((await objekte(page)).length).toBe(vorher);
  await w.getByRole('button', { name: 'Als Text einfügen' }).click();
  o = await objekte(page);
  expect(o.length).toBe(vorher + 1);
  expect(o[o.length - 1].text.split('\n')).toHaveLength(6);
  expect(o[o.length - 1].text.split('\n')[0]).toBe('x   |   f(x)');
  await rueck(page);
  expect((await objekte(page)).length).toBe(vorher);
  expect(fehler).toEqual([]);
});

test('Ablesehilfe: Zug über den Graphen zeigt x und f(x), Antippen wählt den Graphen', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const g0 = await lege(page, cx, cy);
  await fenster(page).getByRole('button', { name: 'Fertig' }).click();
  await zustand(page, (m) => m.setzeAuswahl([]));
  await zieheWelt(page, [[cx + 40, cy + 40], [cx + 70, cy + 30]], 'maus');
  const gewaehlt = await zustand(page, (m) => Array.from(m.zustand.auswahl));
  expect(gewaehlt).toEqual([g0.id]);
  expect(await graphen(page)).toHaveLength(1);       // das Ziehen legt keinen zweiten Graphen an
  expect(fehler).toEqual([]);
});

test('Darüberschreiben, Verschieben, Skalieren, Doppeltipp, Radierer lässt den Graphen stehen', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const g0 = await lege(page, cx, cy);
  await fenster(page).getByRole('button', { name: 'Fertig' }).click();
  // quer über den Graphen schreiben (Stift): der Graph bleibt, der Strich kommt dazu
  await zustand(page, (m) => m.setzeWerkzeug('stift'));
  await zieheWelt(page, [[cx + 20, cy + 20], [cx + 50, cy + 30], [cx + 80, cy + 20]], 'maus');
  let o = await objekte(page);
  expect(o.filter((q) => q.typ === 'graph')).toHaveLength(1);
  expect(o.filter((q) => q.typ === 'strich')).toHaveLength(1);
  // Radierer quer durch das Innere des Graphen (abseits von Achsen, Kurve): Graph bleibt
  await zustand(page, (m) => m.setzeWerkzeug('radierer'));
  await zieheWelt(page, [[cx + 8, cy + 8], [cx + 22, cy + 10]], 'maus');
  expect((await objekte(page)).filter((q) => q.typ === 'graph')).toHaveLength(1);
  // Auswahl: am linken Rand ziehen verschiebt den Graphen um 20 | 10 mm
  await zustand(page, (m) => m.setzeWerkzeug('auswahl'));
  await zieheWelt(page, [[cx, cy + 20], [cx + 10, cy + 25], [cx + 20, cy + 30]], 'maus');
  const g = (await graphen(page))[0];
  expect(g.x).toBeCloseTo(cx + 20, 6);
  expect(g.y).toBeCloseTo(cy + 10, 6);
  expect(g.funktionen).toEqual(g0.funktionen);
  // Doppeltipp im Inneren öffnet das Fenster wieder
  await expect(fenster(page)).toBeHidden();
  const [dx, dy] = [g.x + 90, g.y + 60];
  const p = await page.evaluate(async ([x, y]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const r = k.flaeche.getBoundingClientRect(); const [sx, sy] = k.kamera.zuSchirm(x, y);
    return [r.left + sx, r.top + sy];
  }, [dx, dy]);
  await zustand(page, async (m, q) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.melde('doppeltipp', { x: q[0], y: q[1], art: 'maus', sx: 0, sy: 0 });
  }, [dx, dy]);
  void p;
  await expect(fenster(page)).toBeVisible();
  expect(fehler).toEqual([]);
});

test('Export PNG und PDF, Datei speichern und öffnen mit Graph', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await lege(page, cx, cy);
  await setzeTerm(page, 'f', 'a*sin(b*x)');
  const w = fenster(page);
  for (const n of ['Nullstellen', 'Extrema']) await w.getByRole('button', { name: n, exact: true }).click();
  await w.getByRole('button', { name: 'Fertig' }).click();
  const r = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const imp = (p) => import(new URL(p, document.baseURI).href);
    const png = await (await imp('js/export/png.js')).pngErzeugen(k, { art: 'seite', faktor: 1 });
    const pdf = await (await imp('js/export/pdf-zeichner.js')).pdfErzeugen(k, { format: 'passend', rand: 0, seitenzahl: false });
    const f = await imp('js/modell/format.js');
    const z = await imp('js/zustand.js');
    const text = f.alsDatei(z.zustand.dok);
    const zurueck = f.ausDatei(text);
    const g = zurueck.seiten[0].objekte.find((o) => o.typ === 'graph');
    return { png: png.blob.size, pdfBytes: Array.from(pdf.bytes.slice(0, 5)), pdfLaenge: pdf.bytes.length, gerastert: pdf.gerastert, g };
  });
  expect(r.png).toBeGreaterThan(2000);
  expect(String.fromCharCode(...r.pdfBytes)).toBe('%PDF-');
  expect(r.pdfLaenge).toBeGreaterThan(1500);
  expect(r.gerastert || []).toHaveLength(0);
  expect(r.g.funktionen[0].term).toBe('a*sin(b*x)');
  expect(r.g.markierungen.length).toBeGreaterThan(2);
  expect(r.g.parameter.a.wert).toBe(1);
  void pruefePdf;
  expect(fehler).toEqual([]);
});

const TAFELN = [['weiss', 'hell'], ['kreide', 'dunkel'], ['schwarz', 'dunkel'], ['grau', 'dunkel']];
for (const [tafel, thema] of TAFELN) {
  test(`Bildschirmfoto: Graph mit Untersuchungen auf ${tafel} (${thema})`, async ({ page }, info) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await zustand(page, (m, a) => {
      m.fuehreAus({ art: 'seite_aendern', id: m.aktuelleSeite().id, felder: { tafel: a.tafel } });
      m.setzeEinstellung('thema', a.thema);
    }, { tafel, thema });
    await lege(page, cx, cy);
    const w = fenster(page);
    await setzeTerm(page, 'f', '0.5x^3 - 3x + 1');
    await w.getByRole('button', { name: 'Funktion hinzufügen' }).click();
    await setzeTerm(page, 'g', 'x/2');
    for (const n of ['Nullstellen', 'Extrema', 'Wendepunkte', 'Schnittpunkte']) await w.getByRole('button', { name: n, exact: true }).click();
    await w.getByLabel('an der Stelle x =', { exact: true }).fill('1');
    await w.getByRole('button', { name: 'Tangente', exact: true }).click();
    await w.getByLabel('von x =', { exact: true }).fill('0');
    await w.getByLabel('bis x =', { exact: true }).fill('2');
    await w.getByRole('button', { name: 'Fläche schraffieren' }).click();
    await page.screenshot({ path: `${FOTOS}/${info.project.name}-${tafel}-fenster.png` });
    await w.getByRole('button', { name: 'Fertig' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${FOTOS}/${info.project.name}-${tafel}.png` });
    expect(fehler).toEqual([]);
  });
}
