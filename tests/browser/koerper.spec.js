// koerper.spec.js – Paket Körper (F12) mit Maus, Finger und Stift (echte Pointer Events): Körper setzen (Taste B),
// Fenster „Körper“ (Art, Maße, Ansicht, Drehung, Beschriftung, Schnitt, Netz), Drehen durch Ziehen (ein Rückgängig-
// Schritt), Doppeltipp, Auf- und Zuklappen des Netzes (animiert und ohne Animation), Auswahl (verschieben, drehen,
// skalieren), PNG-/PDF-Export, Datei hin und zurück, Miniatur; Bildschirmfotos der 10 Drehstellungen (Würfel, Pyramide,
// Prismen) in hell und dunkel nach dem Ordner aus fotoOrdner() (GEOTAFEL_FOTOS oder Temp-Ordner).
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, welt, ort } from './hilfen.js';
import { fotoOrdner } from './fotos.js';

const ARTEN = ['maus', 'finger', 'stift'];
const FOTOS = fotoOrdner('koerper');
mkdirSync(FOTOS, { recursive: true });

/// die 10 Drehstellungen [ψ, ε] in Grad (wie in tests/koerper.test.mjs)
const STELLUNGEN = [[30, 22], [-30, 22], [150, 22], [-150, 22], [30, -22], [45, 35.264], [120, 50], [-75, 10], [200, -40], [60, 70]];

async function bereit(page, suche = '?lang=de') {
  await oeffne(page, suche);
  await zustand(page, (m) => {
    m.setzeEinstellung('rasterFang', false);
    m.setzeWerkzeug('koerper');
  });
  const r = await page.evaluate(() => {
    const b = document.getElementById('flaeche').getBoundingClientRect();
    return [b.left + b.width * 0.3, b.top + b.height * 0.45];
  });
  return welt(page, ...r);
}

const koerper = async (page) => (await objekte(page)).filter((o) => o.typ === 'koerper');
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const fenster = (page) => page.locator('.fenster-koerper');
const knopf = (page, name) => fenster(page).getByRole('button', { name, exact: true });
const tippe = (page, x, y, art) => zieheWelt(page, [[x, y]], art);

for (const art of ARTEN) {
  test(`Körper setzen, Fenster, Maße, Ansicht, Drehen durch Ziehen, Rückgängig (${art})`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);

    // 0. Taste B wählt das Werkzeug Körper
    await zustand(page, (m) => m.setzeWerkzeug('hand'));
    await page.keyboard.press('b');
    expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('koerper');

    // 1. Tippen setzt einen Würfel mit 4 cm Kante und öffnet das Fenster
    await tippe(page, cx, cy, art);
    let l = await koerper(page);
    expect(l).toHaveLength(1);
    expect(l[0].art).toBe('wuerfel');
    expect(l[0].masse).toEqual({ a: 4 });
    expect(l[0].x).toBeCloseTo(cx, 6);
    await expect(fenster(page)).toBeVisible();
    const id = l[0].id;

    // 2. andere Art im Fenster: Standardmaße der Art
    await knopf(page, 'Pyramide').click();
    l = await koerper(page);
    expect(l[0].art).toBe('pyramide');
    expect(l[0].masse).toEqual({ a: 5, h: 6 });
    await knopf(page, 'Quader').click();
    expect((await koerper(page))[0].masse).toEqual({ a: 5, b: 3, c: 4 });

    // 3. Maße exakt eingeben (Komma), alle Eingaben in dasselbe Feld sind ein Schritt
    const feldA = fenster(page).locator('input[aria-label="a"]');
    await feldA.fill('6,5');
    await feldA.press('Enter');
    expect((await koerper(page))[0].masse.a).toBe(6.5);
    await rueck(page);
    expect((await koerper(page))[0].masse.a).toBe(5);

    // 4. Schrägbild: Kavalierperspektive
    await knopf(page, 'Schrägbild').click();
    expect((await koerper(page))[0].ansicht).toBe('schraeg');
    await knopf(page, 'Frei drehbar').click();
    expect((await koerper(page))[0].ansicht).toBe('frei');

    // 5. Ziehen auf dem Körper dreht ihn frei; EIN Rückgängig-Schritt
    const vor = (await koerper(page))[0];
    expect(vor.dreh).toEqual([30, 22]);
    await zieheWelt(page, [[cx, cy], [cx + 10, cy + 4], [cx + 30, cy + 10]], art);
    const nach = (await koerper(page))[0];
    expect(nach.id).toBe(id);
    expect(nach.dreh[0]).not.toBe(30);
    expect(nach.x).toBe(vor.x);
    await rueck(page);
    expect((await koerper(page))[0].dreh).toEqual([30, 22]);

    // 5b. Ziehen in der Vorschau des Fensters: Schrägbild wechselt zur freien Drehung, EIN Rückgängig-Schritt
    await knopf(page, 'Schrägbild').click();
    const vorschau = fenster(page).locator('canvas.koerper-vorschau');
    await vorschau.scrollIntoViewIfNeeded();
    const bb = await vorschau.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bb.x + bb.width / 2 + 30, bb.y + bb.height / 2 + 10, { steps: 4 });
    await page.mouse.move(bb.x + bb.width / 2 + 60, bb.y + bb.height / 2 + 20, { steps: 4 });
    await page.mouse.up();
    const gezogen = (await koerper(page))[0];
    expect(gezogen.ansicht).toBe('frei');
    expect(gezogen.dreh).not.toEqual([30, 22]);
    await rueck(page);
    const zurueck = (await koerper(page))[0];
    expect(zurueck.ansicht).toBe('schraeg');
    expect(zurueck.dreh).toEqual([30, 22]);
    await knopf(page, 'Frei drehbar').click();

    // 6. Beschriftung: Eckpunkte, Kanten mit Name und Wert, Raumdiagonale, Schnittfläche
    await knopf(page, 'Eckpunkte').click();
    await knopf(page, 'Name = Wert').click();
    await knopf(page, 'Raumdiagonale').click();
    await knopf(page, 'Schnittfläche zeigen').click();
    const o6 = (await koerper(page))[0];
    expect(o6.ecken).toBe(true);
    expect(o6.kanten).toBe('beides');
    expect(o6.diagonale).toBe(true);
    expect(o6.schnitt).toEqual({ h: 0.5 });
    await knopf(page, 'Verdeckte Kanten').click();
    expect((await koerper(page))[0].verdeckt).toBe(false);
    await knopf(page, 'Verdeckte Kanten').click();
    expect((await koerper(page))[0].verdeckt).toBeUndefined();

    // 7. Tippen auf eine freie Stelle setzt einen weiteren Körper (Art aus der Kontextleiste)
    await zustand(page, (m) => m.setzeStil('koerper', { koerper: 'kegel', ansicht: 'schraeg' }));
    await tippe(page, cx + 150, cy, art);
    l = await koerper(page);
    expect(l).toHaveLength(2);
    expect(l[1].art).toBe('kegel');
    expect(l[1].ansicht).toBe('schraeg');
    await rueck(page);
    expect(await koerper(page)).toHaveLength(1);
    expect(fehler).toEqual([]);
  });
}

test('Doppeltipp mit dem Auswahlwerkzeug öffnet das Fenster Körper', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await tippe(page, cx, cy);
  await expect(fenster(page)).toBeVisible();
  await zustand(page, (m) => m.setzeWerkzeug('auswahl'));
  await page.evaluate(async () => { (await import(new URL('js/app.js', document.baseURI).href)).k.setzeAuswahl([]); });
  await page.evaluate(() => document.querySelector('.fenster-koerper .fenster-kopf button:last-child').click());
  await expect(fenster(page)).toBeHidden();
  await tippe(page, cx, cy);
  await tippe(page, cx, cy);
  await expect(fenster(page)).toBeVisible();
  expect(await page.evaluate(async () => (await import(new URL('js/app.js', document.baseURI).href)).k.zustand.auswahl.size)).toBe(1);
  expect(fehler).toEqual([]);
});

test('Netz: anzeigen, Regler 0–100 %, animiertes Auf- und Zuklappen und ohne Animation', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await tippe(page, cx, cy);
  await knopf(page, 'Zylinder').click();
  await knopf(page, 'Netz zeigen').click();
  expect((await koerper(page))[0].netz).toEqual({ auf: 1 });
  // Regler auf 40 %
  const regler = fenster(page).locator('input[aria-label="Aufgeklappt"]');
  await regler.fill('40');
  expect((await koerper(page))[0].netz.auf).toBeCloseTo(0.4, 9);
  // animiertes Zuklappen: Zwischenwerte treten auf, am Ende 0; EIN Rückgängig-Schritt
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await knopf(page, 'Aufklappen').click();
  await expect.poll(async () => (await koerper(page))[0].netz.auf).toBe(1);
  const werte = [];
  await knopf(page, 'Zuklappen').click();
  for (let i = 0; i < 60; i++) {
    werte.push((await koerper(page))[0].netz.auf);
    if (werte[werte.length - 1] === 0) break;
    await page.waitForTimeout(40);
  }
  expect(werte[werte.length - 1]).toBe(0);
  expect(werte.some((w) => w > 0.05 && w < 0.95)).toBe(true);
  await rueck(page);
  expect((await koerper(page))[0].netz.auf).toBe(1);
  // prefers-reduced-motion: sofort am Ziel, kein Zwischenwert
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await knopf(page, 'Zuklappen').click();
  expect((await koerper(page))[0].netz.auf).toBe(0);
  await knopf(page, 'Aufklappen').click();
  expect((await koerper(page))[0].netz.auf).toBe(1);
  // Kugel: kein Netz
  await knopf(page, 'Kugel').click();
  const k = (await koerper(page))[0];
  expect(k.netz).toBeUndefined();
  await expect(knopf(page, 'Netz zeigen')).toBeDisabled();
  expect(fehler).toEqual([]);
});

test('Auswahl: verschieben, drehen, skalieren; Export PNG und PDF; Datei hin und zurück; Miniatur', async ({ page }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await tippe(page, cx, cy);
  await knopf(page, 'Zylinder').click();
  await knopf(page, 'Eckpunkte').click();
  await knopf(page, 'Name = Wert').click();
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { transformOps } = await import(new URL('js/kern/transformation.js', document.baseURI).href);
    const s = k.seite();
    const o = s.objekte[0];
    // Drehung um 30° um die Mitte mit Faktor 1,5 und Verschiebung
    const w = -Math.PI / 6, f = 1.5;
    const m = [f * Math.cos(w), f * Math.sin(w), -f * Math.sin(w), f * Math.cos(w), o.x + 20 - f * (Math.cos(w) * o.x - Math.sin(w) * o.y), o.y + 10 - f * (Math.sin(w) * o.x + Math.cos(w) * o.y)];
    const r = transformOps(s.id, [o], m);
    window.__vorher = JSON.parse(JSON.stringify(o));
    k.fuehreAus(r.op);
  });
  const o = (await koerper(page))[0];
  const v = await page.evaluate(() => window.__vorher);
  expect(o.massstab).toBeCloseTo(15, 9);
  expect(Math.abs(o.roll)).toBeGreaterThan(0.4);
  expect(o.x).not.toBeCloseTo(v.x, 3);
  expect(o.stil.staerke).toBeCloseTo(v.stil.staerke * 1.5, 6);
  await rueck(page);
  expect((await koerper(page))[0].massstab).toBeUndefined();

  // PNG und PDF enthalten den Körper
  const png = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { pngErzeugen } = await import(new URL('js/export/png.js', document.baseURI).href);
    const r = await pngErzeugen(k, { art: 'seite', faktor: 2 });
    const bmp = await createImageBitmap(r.blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const x = c.getContext('2d');
    x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let dunkel = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90) dunkel++;
    return { b: bmp.width, h: bmp.height, dunkel };
  });
  expect(png.dunkel).toBeGreaterThan(300);
  const pdf = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { pdfErzeugen } = await import(new URL('js/export/pdf-zeichner.js', document.baseURI).href);
    const r = await pdfErzeugen(k, {});
    const b = r.bytes || r;
    return { laenge: b.length, kopf: String.fromCharCode(...Array.from(b.slice(0, 5))) };
  });
  expect(pdf.kopf).toBe('%PDF-');
  expect(pdf.laenge).toBeGreaterThan(800);

  // Datei hin und zurück
  const gleich = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const f = await import(new URL('js/modell/format.js', document.baseURI).href);
    const text = f.alsDatei(k.zustand.dok);
    const zurueck = f.ausDatei(typeof text === 'string' ? text : await text.text());
    const dok = zurueck.dok || zurueck;
    const a = k.seite().objekte[0], b = dok.seiten[0].objekte[0];
    return JSON.stringify(a) === JSON.stringify(b);
  });
  expect(gleich).toBe(true);

  // Miniatur: die Seite lässt sich in kleiner Größe zeichnen
  const mini = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { zeichneSeite } = await import(new URL('js/ansicht/zeichner.js', document.baseURI).href);
    const c = document.createElement('canvas');
    c.width = 200; c.height = 140;
    const x = c.getContext('2d');
    zeichneSeite(x, k.seite(), 200, 140, {});
    const d = x.getImageData(0, 0, 200, 140).data;
    let dunkel = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] < 200 && d[i + 1] < 200 && d[i + 2] < 200) dunkel++;
    return dunkel;
  });
  expect(mini).toBeGreaterThan(20);
  expect(fehler).toEqual([]);
});

test('Fenster Körper und Tafel in hell und dunkel, alle Körper', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  // alle zehn Körper in zwei Reihen, die ersten mit Beschriftung
  const arten = ['wuerfel', 'quader', 'prisma3', 'prisma6', 'pyramide', 'tetraeder', 'zylinder', 'kegel', 'kugel', 'stumpf'];
  await page.evaluate(async ({ arten, cx, cy }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { neuerKoerper } = await import(new URL('js/werkzeuge/koerper-hilfe.js', document.baseURI).href);
    const ops = arten.map((a, i) => ({
      art: 'hinzufuegen', seite: k.seite().id,
      objekt: neuerKoerper(k, cx - 20 + (i % 5) * 80, cy - 20 + Math.floor(i / 5) * 90, { art: a, ecken: i < 6, kanten: i % 2 ? 'name' : 'beides', diagonale: i < 2, schnitt: i === 6 ? { h: 0.4 } : undefined }),
    }));
    k.fuehreAus({ art: 'gruppe', ops });
    k.ansicht.einpassen();
  }, { arten, cx, cy });
  for (const thema of ['hell', 'dunkel']) {
    await zustand(page, (m, t) => {
      m.setzeEinstellung('thema', t);
      const s = m.aktuelleSeite();
      m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { tafel: t === 'dunkel' ? 'kreide' : 'weiss' } });
    }, thema);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${FOTOS}/alle-${info.project.name}-${thema}.png` });
  }
  // ein Körper gewählt: Fenster
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeAuswahl([k.seite().objekte[2].id]);
    k.melde('koerper-fenster', { offen: true });
  });
  await expect(fenster(page)).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${FOTOS}/fenster-${info.project.name}-dunkel.png` });
  await zustand(page, (m) => {
    m.setzeEinstellung('thema', 'hell');
    const s = m.aktuelleSeite();
    m.fuehreAus({ art: 'seite_aendern', id: s.id, felder: { tafel: 'weiss' } });
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${FOTOS}/fenster-${info.project.name}-hell.png` });
  expect(fehler).toEqual([]);
});

test('Netz in Bildern: 100 %, 60 %, 25 %, Prisma und Kegel', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  await page.evaluate(async ({ cx, cy }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { neuerKoerper } = await import(new URL('js/werkzeuge/koerper-hilfe.js', document.baseURI).href);
    const folge = [['quader', 1], ['quader', 0.6], ['quader', 0.25], ['prisma6', 0.7], ['kegel', 0.8], ['stumpf', 0.5], ['pyramide', 0.6], ['zylinder', 0.6]];
    const ops = folge.map(([a, auf], i) => ({
      art: 'hinzufuegen', seite: k.seite().id,
      objekt: neuerKoerper(k, cx + (i % 4) * 100, cy + Math.floor(i / 4) * 110, { art: a, netz: { auf } }),
    }));
    k.fuehreAus({ art: 'gruppe', ops });
    k.ansicht.einpassen();
  }, { cx, cy });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${FOTOS}/netz-${info.project.name}.png` });
  expect(fehler).toEqual([]);
});

// Abnahme ✔: verdeckte Kanten bei 10 Drehstellungen – Bildschirmfotos für die Sichtprüfung
for (const art of ['wuerfel', 'pyramide', 'prisma3', 'prisma6', 'quader', 'zylinder']) {
  test(`10 Drehstellungen: ${art} (Bildschirmfotos zur Sichtprüfung)`, async ({ page }, info) => {
    if (info.project.name !== 'mac' && info.project.name !== 'iphone') test.skip();
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    await page.evaluate(async ({ art, st, cx, cy }) => {
      const { k } = await import(new URL('js/app.js', document.baseURI).href);
      const { neuerKoerper } = await import(new URL('js/werkzeuge/koerper-hilfe.js', document.baseURI).href);
      const ops = st.map(([psi, eps], i) => ({
        art: 'hinzufuegen', seite: k.seite().id,
        objekt: neuerKoerper(k, cx + (i % 5) * 70, cy + Math.floor(i / 5) * 75, { art, ecken: true, dreh: [psi, eps] }),
      }));
      k.fuehreAus({ art: 'gruppe', ops });
      k.ansicht.einpassen();
    }, { art, st: STELLUNGEN, cx, cy });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${FOTOS}/stellungen-${art}-${info.project.name}.png` });
    expect(fehler).toEqual([]);
  });
}

test('Alle Körper: der Zeichenplan zeichnet in jeder Tafelfarbe ohne Fehler', async ({ page }) => {
  const fehler = sammleFehler(page);
  await bereit(page);
  for (const tafelFarbe of ['weiss', 'papier', 'kreide', 'grau', 'schwarz']) {
    await zustand(page, (m, t) => m.fuehreAus({ art: 'seite_aendern', id: m.aktuelleSeite().id, felder: { tafel: t } }), tafelFarbe);
    await page.evaluate(async () => {
      const { k } = await import(new URL('js/app.js', document.baseURI).href);
      const { neuerKoerper } = await import(new URL('js/werkzeuge/koerper-hilfe.js', document.baseURI).href);
      const { ARTEN } = await import(new URL('js/kern/koerper.js', document.baseURI).href);
      if (!k.seite().objekte.length) {
        k.fuehreAus({ art: 'gruppe', ops: ARTEN.map((a, i) => ({ art: 'hinzufuegen', seite: k.seite().id, objekt: neuerKoerper(k, 20 + i * 50, 40, { art: a, ecken: true, kanten: 'beides', diagonale: true, schnitt: { h: 0.5 }, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll', fuellung: 'gelb' } }) })) });
      }
      k.zeichner.plane('alles');
    });
    await page.waitForTimeout(80);
  }
  expect(fehler).toEqual([]);
  void ort;
});
