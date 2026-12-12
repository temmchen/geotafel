// diagramm.spec.js – Diagramme mit echten Eingaben (Maus, Finger, Stift): Rahmen aufziehen, Antippen,
// Einstellungsfenster (nach dem Anlegen und per Doppeltipp), Messwerte einfügen (Feld, Zwischenablage, Strg/⌘ + V
// auf der Tafel), Ausgleichsgerade, Ablesehilfe, Rückgängig; Bildschirmfotos hell und dunkel.
// Bis app.js das Werkzeug lädt, meldet sich das Szenario selbst an (dynamischer Import, einrichten(k)).
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, ziehe, zieheWelt, ort, sammleFehler, objekte, zustand, beginneZug } from './hilfen.js';
import { verdrahteDiagramm } from './diagramm-hilfen.js';

const FOTOS = process.env.GEOTAFEL_FOTOS || '';     // Ordner für Bildschirmfotos (leer: keine)

async function werkzeug(page, id) {
  await page.evaluate(async (w) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeWerkzeug(w);
  }, id);
  await page.waitForTimeout(30);
}

const diagramme = async (page) => (await objekte(page)).filter((o) => o.typ === 'diagramm');
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const fenster = (page) => page.locator('.gt-dg-fenster');
const tippe = (page, p, art) => ziehe(page, [p], art);

async function weltMitte(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    return k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2).map((v) => Math.round(v / 10) * 10);
  });
}

/// Fensterpunkt zu Achsenwerten (x | y) des Diagramms mit der Kennung id
async function punktIm(page, id, x, y) {
  const mm = await page.evaluate(async ([oid, wx, wy]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const d = await import(new URL('js/kern/diagramm.js', document.baseURI).href);
    const o = k.seite().objekte.find((e) => e.id === oid);
    return d.abbildung(o).zuMm(wx, wy);
  }, [id, x, y]);
  return ort(page, mm[0], mm[1]);
}

/// legt ein Diagramm als Objekt an (für Szenarien, die nicht das Anlegen prüfen)
async function legeDiagramm(page, vorlage, extra = {}) {
  const [x, y] = await weltMitte(page);
  return page.evaluate(async ([v, px, py, e]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const d = await import(new URL('js/kern/diagramm.js', document.baseURI).href);
    const { neueId } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    const o = { id: neueId(), ...d.neuesDiagramm(px - 75, py - 45, 150, 90, { vorlage: v }), ...e };
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
    return o.id;
  }, [vorlage, x, y, extra]);
}

async function foto(page, name) {
  if (!FOTOS) return;
  mkdirSync(FOTOS, { recursive: true });
  await page.screenshot({ path: `${FOTOS}/p4c-${name}.png` });
}

const MESSUNG = Array.from({ length: 200 }, (_, i) => [0.05 * i, 2.5 * 0.05 * i + 1.2 + 0.3 * Math.sin(7 * i)]);
const csv = (trenner = ';', komma = true) => 'U in V' + trenner + 'I in mA\n' + MESSUNG.map(([x, y]) => {
  const f = (v) => (komma ? String(v).replace('.', ',') : String(v));
  return f(x) + trenner + f(y);
}).join('\n');

for (const art of ['maus', 'finger', 'stift']) {
  test(`Diagramm aufziehen (${art}): Rahmen, Fenster öffnet sich, ein Rückgängig`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await verdrahteDiagramm(page);
    await werkzeug(page, 'diagramm');
    const [x, y] = await weltMitte(page);
    await zieheWelt(page, [[x - 60, y - 35], [x, y], [x + 60, y + 40]], art);
    const d = await diagramme(page);
    expect(d.length).toBe(1);
    expect(Math.abs(d[0].x - (x - 60))).toBeLessThan(1);
    expect(Math.abs(d[0].b - 120)).toBeLessThan(1);
    expect(Math.abs(d[0].h - 75)).toBeLessThan(1);
    await expect(fenster(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(fenster(page)).toBeHidden();
    // Antippen legt ein Diagramm in Standardgröße an
    await tippe(page, await ort(page, x + 150, y), art);
    expect((await diagramme(page)).length).toBe(2);
    await rueck(page);
    await rueck(page);
    expect((await diagramme(page)).length).toBe(0);
    expect(fehler).toEqual([]);
  });
}

test('Werkzeug über die Leiste und Taste D', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'Tastatur und volle Leiste nur am großen Bildschirm');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await verdrahteDiagramm(page);
  await page.locator('#flaeche').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('d');
  expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('diagramm');
  await page.keyboard.press('v');
  const b = page.getByRole('button', { name: 'Diagramm', exact: true }).filter({ visible: true });
  if (await b.count()) {
    await b.first().click();
    expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('diagramm');
  }
  expect(fehler).toEqual([]);
});

test('200 Messwerte einfügen: Feld, Zwischenablage, Strg/⌘ + V; Ausgleichsgerade', async ({ page, context, browserName }, info) => {
  const fehler = sammleFehler(page);
  const art = info.project.name === 'iphone' || info.project.name === 'display4k' ? 'finger' : 'maus';
  await oeffne(page, '?lang=de');
  await verdrahteDiagramm(page);
  await werkzeug(page, 'diagramm');
  const [x, y] = await weltMitte(page);
  await tippe(page, await ort(page, x, y), art);
  await expect(fenster(page)).toBeVisible();
  // 1) Wertetabelle hinzufügen und in das Feld einfügen (Semikolon, Dezimalkomma)
  await fenster(page).locator('[data-neu="werte"]').click();
  const feld = fenster(page).locator('textarea[data-name="q0-tabelle"]');
  await feld.fill(csv(';', true));
  await feld.blur();
  await page.waitForTimeout(500);
  let d = (await diagramme(page))[0];
  expect(d.quellen[0].punkte.length).toBe(200);
  expect(d.quellen[0].punkte[123]).toEqual(MESSUNG[123]);
  await expect(fenster(page).locator('.gt-dg-info')).toContainText('200');
  // Achsen anpassen: Formelzeichen und Einheiten aus der Kopfzeile
  await fenster(page).locator('[data-name="q0-anpassen"]').click();
  d = (await diagramme(page))[0];
  expect(d.achsen.x.formel).toBe('U');
  expect(d.achsen.y.einheit).toBe('mA');
  expect(d.achsen.y.bis).toBeGreaterThanOrEqual(26);
  // Ausgleichsgerade (linear ist Vorgabe der Wertetabelle): Gleichung mit Dezimalkomma
  await expect(fenster(page).locator('.gt-dg-gleichung')).toContainText('I = 2,499·U + 1,208');
  // 2) aus der Zwischenablage (Knopf), wo der Browser es erlaubt
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate((t) => navigator.clipboard.writeText(t), csv('\t', false).split('\n').slice(0, 51).join('\n'));
    await fenster(page).locator('[data-name="q0-ablage"]').click();
    await expect.poll(async () => (await diagramme(page))[0].quellen[0].punkte.length).toBe(50);
  }
  // 3) Einfügen auf der Tafel, während das Diagramm gewählt ist
  await page.keyboard.press('Escape');
  await zustand(page, (m, id) => m.setzeAuswahl([id]), d.id);
  const vorher = await zustand(page, (m) => m.zustand.verlauf.nr);
  const punkteVorher = (await diagramme(page))[0].quellen[0].punkte.length;
  const tabelle = csv(';', true).split('\n').slice(0, 151).join('\n');     // Kopfzeile und 150 Wertepaare
  if (browserName === 'chromium' && info.project.name === 'mac') {
    await page.evaluate((t) => navigator.clipboard.writeText(t), tabelle);
    await page.locator('#flaeche').focus().catch(() => {});
    await page.keyboard.press('ControlOrMeta+v');
  } else {
    await page.evaluate((t) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', t);
      document.getElementById('flaeche').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, tabelle);
  }
  await expect.poll(async () => (await diagramme(page))[0].quellen[0].punkte.length).toBe(150);
  await page.waitForTimeout(300);
  // genau ein Schritt, keine eingefügten Tafelobjekte daneben
  expect((await objekte(page)).length).toBe(1);
  expect(await zustand(page, (m) => m.zustand.verlauf.nr)).toBe(vorher + 1);
  await rueck(page);
  expect((await diagramme(page))[0].quellen[0].punkte.length).toBe(punkteVorher);
  expect(fehler).toEqual([]);
});

test('Doppeltipp öffnet das Einstellungsfenster; Achse ändern ist ein Schritt', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const art = info.project.name === 'iphone' || info.project.name === 'display4k' ? 'finger' : 'maus';
  await oeffne(page, '?lang=de');
  await verdrahteDiagramm(page);
  const id = await legeDiagramm(page, 'sinus');
  for (const w of ['auswahl', 'diagramm']) {
    await werkzeug(page, w);
    const p = await punktIm(page, id, 300, 200);
    await tippe(page, p, art);
    await page.waitForTimeout(60);
    await tippe(page, p, art);
    await expect(fenster(page)).toBeVisible();
    await expect(page.locator('.fenster[data-fenster="eigenschaften"]')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(fenster(page)).toBeHidden();
  }
  await zustand(page, (m, oid) => m.setzeAuswahl([oid]), id);
  const p = await punktIm(page, id, 300, 200);
  await tippe(page, p, art); await page.waitForTimeout(60); await tippe(page, p, art);
  const bis = fenster(page).locator('input[data-name="achse-y-bis"]');
  await bis.fill('500');
  await bis.press('Enter');
  expect((await diagramme(page))[0].achsen.y.bis).toBe(500);
  // Funktion mit Tippfehler: freundliche Meldung, keine Kurve, kein Absturz
  await fenster(page).locator('[data-neu="funktion"]').click();
  const term = fenster(page).locator('input[data-name="q1-term"]');
  await term.fill('2*(x');
  await term.press('Enter');
  await expect(fenster(page).locator('.gt-dg-karte[data-quelle="1"] .gt-dg-meldung')).toContainText(')');
  await term.fill('200*sin(x*pi/180)');
  await term.press('Enter');
  expect((await diagramme(page))[0].quellen[1].term).toBe('200*sin(x*pi/180)');
  // drei Schritte: Achse, neue Funktion, Term (beide Eingaben in dasselbe Feld sind ein Schritt)
  await rueck(page); await rueck(page);
  expect((await diagramme(page))[0].quellen.length).toBe(1);
  await rueck(page);
  expect((await diagramme(page))[0].achsen.y.bis).toBe(400);
  expect(fehler).toEqual([]);
});

for (const art of ['maus', 'finger', 'stift']) {
  test(`Ablesehilfe (${art}): Punkt auf der Kurve mit x und y`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await verdrahteDiagramm(page);
    const id = await legeDiagramm(page, 'sinus');
    await werkzeug(page, 'diagramm');
    // Druck 3 Bildschirmpixel neben dem Maximum bei 90°
    const p = await punktIm(page, id, 90, 325);
    await beginneZug(page, [[p[0] + 1, p[1] + 3], [p[0], p[1] + 3]], art);
    const a = await page.evaluate(async () => (await import(new URL('js/werkzeuge/diagramm.js', document.baseURI).href)).ablesungJetzt());
    expect(a).not.toBeNull();
    expect(a.id).toBe(id);
    expect(Math.abs(a.wert.x - 90)).toBeLessThan(2);
    expect(Math.abs(a.wert.y - 325)).toBeLessThan(1);
    // loslassen: die Ablesung bleibt kurz stehen, es entsteht kein Objekt
    await page.evaluate(([x, y, t]) => document.getElementById('flaeche').dispatchEvent(new PointerEvent('pointerup', {
      pointerId: 9, pointerType: t, isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 0,
    })), [p[0], p[1] + 3, art === 'finger' ? 'touch' : art === 'stift' ? 'pen' : 'mouse']);
    expect((await objekte(page)).length).toBe(1);
    expect(fehler).toEqual([]);
  });
}

test('Bildschirmfotos hell und dunkel', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await verdrahteDiagramm(page);
  const id = await legeDiagramm(page, 'sinus', {
    quellen: [
      { art: 'sinus', scheitel: 325, f: 50, phi: 0, gleich: 0, name: 'u', farbe: 'blau', einheit: 'V' },
      { art: 'sinus', scheitel: 200, f: 50, phi: -Math.PI / 6, gleich: 0, name: 'i', farbe: 'rot', einheit: 'V' },
    ],
    markierungen: { auto: { max: true }, masse: [{ art: 'T', quelle: 0 }, { art: 'phi', quelle: 0, quelle2: 1 }] },
  });
  const [x, y] = await weltMitte(page);
  await page.evaluate(async ([px, py]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const d = await import(new URL('js/kern/diagramm.js', document.baseURI).href);
    const { neueId } = await import(new URL('js/modell/objekte.js', document.baseURI).href);
    const o = { id: neueId(), ...d.neuesDiagramm(px - 75, py + 50, 150, 80, { vorlage: 'werte' }) };
    o.quellen[0].punkte = [[0, 0.1], [1, 9.6], [2, 20.4], [3, 29.5], [4, 40.8], [5, 49.7]];
    o.achsen.x = d.achse({ von: 0, bis: 5, teilung: 1, formel: 'U', einheit: 'V' });
    o.achsen.y = d.achse({ von: 0, bis: 50, teilung: 10, formel: 'I', einheit: 'mA' });
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
    k.kamera.einpassen([px - 90, py - 60, px + 90, py + 140], k.zeichner.breite, k.zeichner.hoehe, 40);
  }, [x, y]);
  await page.waitForTimeout(150);
  await foto(page, `diagramm-hell-${info.project.name}`);
  await zustand(page, (m, oid) => m.setzeAuswahl([oid]), id);
  await page.evaluate(async (oid) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const p = await import(new URL('js/panels/diagramm-eingabe.js', document.baseURI).href);
    p.oeffneDiagrammEingabe(k, oid);
  }, id);
  await page.waitForTimeout(150);
  await foto(page, `diagramm-fenster-hell-${info.project.name}`);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeEinstellung('thema', 'dunkel');
  });
  await zustand(page, (m) => m.fuehreAus({ art: 'seite_aendern', id: m.aktuelleSeite().id, felder: { tafel: 'schwarz' } }));
  await page.waitForTimeout(150);
  await foto(page, `diagramm-dunkel-${info.project.name}`);
  expect(fehler).toEqual([]);
});
