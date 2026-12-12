// zeiger.spec.js – Zeiger und Zeigerdiagramme mit echten Eingaben (Maus, Finger, Stift): Zeiger ziehen,
// Eingabefenster mit Dezimalkomma, Vorlagen RLC-Reihe und Drehstrom (Abnahmewerte F8), Bezugszeiger,
// Parallelverschieben verknüpft (Kopf an Fuß), Rückgängig; Bildschirmfotos hell und dunkel.
// Bis app.js das Werkzeug lädt, meldet sich das Szenario selbst an (dynamischer Import, einrichten(k)).
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, ziehe, zieheWelt, ort, mitte, sammleFehler, objekte, zustand, knopf } from './hilfen.js';

const FOTOS = process.env.GEOTAFEL_FOTOS || '';

/// lädt das Zeiger-Werkzeug (falls app.js es noch nicht tut) und wählt es
async function zeigerWerkzeug(page) {
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const w = await import(new URL('js/werkzeuge/zeiger.js', document.baseURI).href);
    w.einrichten(k);
    k.setzeWerkzeug('zeiger');
  });
  await page.waitForTimeout(50);
}

const zeiger = async (page) => (await objekte(page)).filter((o) => o.typ === 'zeiger');
const rueck = (page) => zustand(page, (m) => m.rueckgaengig());
const massstaebe = (page) => zustand(page, (m) => JSON.parse(JSON.stringify(m.aktuelleSeite().massstaebe || {})));
const dialog = (page, klasse) => page.locator('.gt-zd' + klasse);
const tippe = (page, p, art) => ziehe(page, [p], art);

/// Knopf der Kontextleiste (scrollt ihn notfalls in Sicht)
async function leistenKnopf(page, name) {
  const b = page.locator('.gt-kontextleiste').getByRole('button', { name, exact: true }).first();
  await page.waitForTimeout(50);       // die Leiste baut sich nach Auswahl und Operationen neu
  await b.click();
}

/// Weltpunkt nahe der Mitte der Tafel (mm)
async function weltMitte(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    return k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2).map((v) => Math.round(v / 10) * 10);
  });
}

async function foto(page, name) {
  if (!FOTOS) return;
  mkdirSync(FOTOS, { recursive: true });
  await page.screenshot({ path: `${FOTOS}/p4b-${name}.png` });
}

for (const art of ['maus', 'finger', 'stift']) {
  test(`Zeiger ziehen (${art}): Betrag aus dem Maßstab, Winkel rastet, ein Rückgängig`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await zeigerWerkzeug(page);
    const [x, y] = await weltMitte(page);
    await zieheWelt(page, [[x - 30, y], [x - 10, y - 9], [x + 16.1, y + 0.2]], art);
    const z = await zeiger(page);
    expect(z.length).toBe(1);
    expect(z[0].groesse).toBe('spannung');
    expect(z[0].name).toBe('U');
    // Standardmaßstab 1 cm ≙ 50 V: 46 mm → 230 V; Winkel rastet auf 0°
    expect(Math.abs(z[0].betrag - 230)).toBeLessThan(5.1);
    expect(Math.abs(z[0].winkel)).toBeLessThan(1e-9);
    expect((await massstaebe(page)).U.wert).toBe(50);
    // Spitze ziehen: Betrag und Winkel ändern sich, der Ursprung bleibt
    await zieheWelt(page, [[x + 16, y], [x - 6, y - 25], [x - 30, y - 46]], art);
    const z2 = (await zeiger(page))[0];
    expect(Math.abs(z2.winkel - Math.PI / 2)).toBeLessThan(1e-9);
    expect(z2.ursprung).toEqual(z[0].ursprung);
    await rueck(page);
    expect((await zeiger(page))[0].winkel).toBe(z[0].winkel);
    await rueck(page);
    expect((await zeiger(page)).length).toBe(0);
    expect(await massstaebe(page)).toEqual({});
    expect(fehler).toEqual([]);
  });
}

test('Eingabefenster mit Dezimalkomma, Doppeltipp zum Bearbeiten, Re/Im', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const art = info.project.name === 'iphone' || info.project.name === 'display4k' ? 'finger' : 'maus';
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  const [cx, cy] = await mitte(page);
  await tippe(page, [cx - 60, cy + 20], art);
  const d = dialog(page, '-zeiger');
  await expect(d).toBeVisible();
  await d.locator('input[name="name"]').fill('U_R');
  await d.locator('input[name="betrag"]').fill('12,5');
  await d.locator('input[name="winkel"]').fill('30');
  await expect(d.locator('.gt-zd-vorschau')).toContainText('12,5');
  await d.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(d).toBeHidden();
  let z = await zeiger(page);
  expect(z.length).toBe(1);
  expect(z[0].name).toBe('U_R');
  expect(z[0].betrag).toBe(12.5);
  expect(Math.abs(z[0].winkel - Math.PI / 6)).toBeLessThan(1e-12);
  // Doppeltipp auf den Schaft öffnet das Fenster für diesen Zeiger
  const s = await page.evaluate(async (id) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { spitzeVon } = await import(new URL('js/kern/zeiger.js', document.baseURI).href);
    const o = k.seite().objekte.find((x) => x.id === id);
    const p = spitzeVon(o, k.seite().massstaebe);
    return [(o.ursprung[0] + p[0]) / 2, (o.ursprung[1] + p[1]) / 2];
  }, z[0].id);
  const p = await ort(page, s[0], s[1]);
  await tippe(page, p, art);
  await page.waitForTimeout(60);
  await tippe(page, p, art);
  await expect(d).toBeVisible();
  await expect(d.locator('input[name="betrag"]')).toHaveValue('12,5');
  await d.getByRole('radio', { name: 'Real- und Imaginärteil' }).click();
  await expect(d.locator('input[name="re"]')).toHaveValue('10,825318');
  await d.locator('input[name="im"]').fill('-6,25');
  await d.locator('select[name="anzeige"]').selectOption('polar');
  await d.locator('input[name="im"]').press('Enter');
  await expect(d).toBeHidden();
  z = await zeiger(page);
  expect(Math.abs(z[0].winkel + Math.PI / 6)).toBeLessThan(1e-6);
  expect(z[0].anzeige).toBe('polar');
  await rueck(page);
  expect((await zeiger(page))[0].anzeige).toBe('keine');
  expect(fehler).toEqual([]);
});

test('Vorlagen: RLC-Reihe 141,4 Ω / 45,0° und Drehstrom 398,4 V / 30°, Bezugszeiger, ein Rückgängig', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  await leistenKnopf(page, 'Vorlagen …');
  const d = dialog(page, '-vorlagen');
  await expect(d).toBeVisible();
  await d.locator('select[name="vorlage"]').selectOption('rlc_reihe');
  await d.locator('input[name="R"]').fill('100');
  await d.locator('input[name="XL"]').fill('150');
  await d.locator('input[name="XC"]').fill('50');
  await expect(d.locator('.gt-zd-ergebnis')).toContainText('Z = 141,4');
  await expect(d.locator('.gt-zd-ergebnis')).toContainText('φ = 45,0°');
  await d.getByRole('button', { name: 'Einfügen' }).click();
  await expect(d).toBeHidden();
  let liste = await objekte(page);
  const z = liste.filter((o) => o.typ === 'zeiger');
  expect(z.map((o) => o.name).sort()).toEqual(['I', 'U', 'U_C', 'U_L', 'U_R']);
  expect(liste.some((o) => o.typ === 'zeigerlegende')).toBe(true);
  expect(liste.some((o) => o.typ === 'bogen')).toBe(true);
  const U = z.find((o) => o.name === 'U');
  expect(Math.abs(U.winkel - Math.PI / 4)).toBeLessThan(1e-9);
  await page.waitForTimeout(100);
  await foto(page, `rlc-hell-${info.project.name}`);
  // Bezugszeiger U: U waagerecht, I eilt um 45° nach
  await zustand(page, (m, id) => m.setzeAuswahl([id]), U.id);
  await leistenKnopf(page, 'Bezugszeiger');
  liste = await objekte(page);
  expect(liste.find((o) => o.id === U.id).winkel).toBe(0);
  expect(Math.abs(liste.find((o) => o.name === 'I').winkel + Math.PI / 4)).toBeLessThan(1e-9);
  await rueck(page);
  expect(Math.abs((await objekte(page)).find((o) => o.id === U.id).winkel - Math.PI / 4)).toBeLessThan(1e-9);
  await rueck(page);
  expect((await objekte(page)).length).toBe(0);
  expect(await massstaebe(page)).toEqual({});

  // Drehstrom
  await leistenKnopf(page, 'Vorlagen …');
  await d.locator('select[name="vorlage"]').selectOption('drehstrom');
  await d.locator('input[name="U"]').fill('230');
  await expect(d.locator('.gt-zd-ergebnis')).toContainText('U12 = 398,4');
  await expect(d.locator('.gt-zd-ergebnis')).toContainText('Δφ = 30,0°');
  await d.locator('input[name="unsym"]').check();
  await expect(d.locator('.gt-zd-ergebnis')).toContainText('IN =');
  await d.getByRole('button', { name: 'Einfügen' }).click();
  liste = await objekte(page);
  const u12 = liste.find((o) => o.name === 'U_12'), u1 = liste.find((o) => o.name === 'U_1N');
  expect(Math.round(u12.betrag * 10) / 10).toBe(398.4);
  expect(Math.abs((u12.winkel - u1.winkel) * 180 / Math.PI - 30)).toBeLessThan(1e-9);
  expect(liste.some((o) => o.name === 'I_N')).toBe(true);
  await page.waitForTimeout(100);
  await foto(page, `drehstrom-hell-${info.project.name}`);
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.setzeEinstellung('thema', 'dunkel');
    k.setzeEinstellung('tafel', 'schwarz');
  });
  await zustand(page, (m) => m.fuehreAus({ art: 'seite_aendern', id: m.aktuelleSeite().id, felder: { tafel: 'schwarz' } }));
  await page.waitForTimeout(150);
  await foto(page, `drehstrom-dunkel-${info.project.name}`);
  expect(fehler).toEqual([]);
});

test('Parallel verschieben verknüpft: Kopf an Fuß, gemeinsame Änderung, ein Rückgängig', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const art = info.project.name === 'iphone' ? 'finger' : (info.project.name === 'display4k' ? 'stift' : 'maus');
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  const [x, y] = await weltMitte(page);
  await zieheWelt(page, [[x - 40, y + 10], [x - 20, y + 10], [x - 10, y + 10]], art);   // 30 mm → 150 V, 0°
  let z = await zeiger(page);
  expect(z.length).toBe(1);
  const a = z[0];
  await leistenKnopf(page, 'Parallel verschieben');
  z = await zeiger(page);
  expect(z.length).toBe(2);
  const b = z.find((o) => o.id !== a.id);
  expect(b.betrag).toBe(a.betrag);
  expect(b.winkel).toBe(a.winkel);
  expect(b.verknuepft).toBeTruthy();
  expect(z.find((o) => o.id === a.id).verknuepft).toBe(b.verknuepft);
  // Repräsentant am Schaft greifen und mit dem Ursprung an die Spitze von a ziehen (rastet ein)
  const ms = await massstaebe(page);
  const laenge = a.betrag / ms.U.wert * ms.U.mm;
  const spitzeA = [a.ursprung[0] + laenge, a.ursprung[1]];
  const griff = [b.ursprung[0] + laenge * 0.4, b.ursprung[1]];
  const ziel = [spitzeA[0] + laenge * 0.4 + 0.8, spitzeA[1] - 0.6];
  await zieheWelt(page, [griff, [(griff[0] + ziel[0]) / 2, griff[1] - 5], ziel], art);
  z = await zeiger(page);
  const b2 = z.find((o) => o.id === b.id);
  expect(Math.abs(b2.ursprung[0] - spitzeA[0])).toBeLessThan(1e-9);
  expect(Math.abs(b2.ursprung[1] - spitzeA[1])).toBeLessThan(1e-9);
  expect(b2.betrag).toBe(a.betrag);
  expect(b2.winkel).toBe(a.winkel);
  // Spitze des Repräsentanten nach oben drehen: beide ändern sich in EINER Operation
  const sb = [b2.ursprung[0] + laenge, b2.ursprung[1]];
  await zieheWelt(page, [sb, [sb[0] - 10, sb[1] - 15], [b2.ursprung[0], b2.ursprung[1] - 40]], art);
  z = await zeiger(page);
  expect(z.every((o) => Math.abs(o.winkel - Math.PI / 2) < 1e-9)).toBe(true);
  expect(z[0].betrag).toBe(z[1].betrag);
  expect(z[0].ursprung).toEqual(a.ursprung);
  await page.waitForTimeout(80);
  await foto(page, `parallel-hell-${info.project.name}`);
  await rueck(page);
  z = await zeiger(page);
  expect(z.every((o) => o.winkel === a.winkel && o.betrag === a.betrag)).toBe(true);
  expect(fehler).toEqual([]);
});

test('Addieren, Phasenwinkel und Zahlenebene über die Knöpfe', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  const ids = await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const { neuerZeiger } = await import(new URL('js/kern/zeiger.js', document.baseURI).href);
    const [x, y] = k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
    const a = neuerZeiger({ name: 'U_R', betrag: 100, winkel: 0, ursprung: [x - 30, y + 20] });
    const b = neuerZeiger({ name: 'U_L', betrag: 100, winkel: Math.PI / 2, ursprung: [x - 30, y + 20] });
    const i = neuerZeiger({ groesse: 'strom', name: 'I', betrag: 1, winkel: 0, ursprung: [x - 30, y + 20] });
    k.fuehreAus({ art: 'gruppe', ops: [a, b, i].map((o) => ({ art: 'hinzufuegen', seite: k.seite().id, objekt: o })) });
    k.setzeAuswahl([a.id, b.id]);
    return { a: a.id, b: b.id, i: i.id };
  });
  await leistenKnopf(page, 'Addieren');
  let liste = await objekte(page);
  const e = liste.find((o) => o.typ === 'zeiger' && o.anzeige === 'polar');
  expect(Math.abs(e.betrag - 141.4213562)).toBeLessThan(1e-6);
  expect(Math.abs(e.winkel - Math.PI / 4)).toBeLessThan(1e-12);
  await zustand(page, (m, x) => m.setzeAuswahl([x.e, x.i]), { e: e.id, i: ids.i });
  await leistenKnopf(page, 'Phasenwinkel');
  liste = await objekte(page);
  const bogen = liste.find((o) => o.typ === 'bogen');
  expect(bogen.beschriftung.text).toContain('45,0');
  expect(liste.some((o) => o.typ === 'zeigertext' && o.zeilen[0].includes('eilt I um 45,0° vor'))).toBe(true);
  await leistenKnopf(page, 'Zahlenebene');
  liste = await objekte(page);
  expect(liste.some((o) => o.typ === 'text' && o.text === 'Im')).toBe(true);
  expect(fehler).toEqual([]);
});

test('Vorlage auf nicht leerer Seite: neue Seite dahinter, ein Rückgängig', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  const [x, y] = await weltMitte(page);
  await zieheWelt(page, [[x - 40, y + 30], [x - 20, y + 30], [x, y + 30]], 'maus');
  expect((await zeiger(page)).length).toBe(1);
  await leistenKnopf(page, 'Vorlagen …');
  const d = dialog(page, '-vorlagen');
  await expect(d.locator('.gt-zd-hinweis').last()).toContainText('neue Seite');
  await d.locator('select[name="vorlage"]').selectOption('rlc_reihe');
  await expect(d.locator('.gt-zd-ergebnis sub').first()).toBeVisible();
  await d.getByRole('button', { name: 'Einfügen' }).click();
  const st = await zustand(page, (m) => ({ n: m.zustand.dok.seiten.length, i: m.zustand.seitenIndex, erste: m.zustand.dok.seiten[0].objekte.length, ms: Object.keys(m.aktuelleSeite().massstaebe || {}).sort() }));
  expect(st).toEqual({ n: 2, i: 1, erste: 1, ms: ['I', 'U'] });
  expect((await zeiger(page)).length).toBe(5);
  await rueck(page);
  expect(await zustand(page, (m) => m.zustand.dok.seiten.length)).toBe(1);
  expect(fehler).toEqual([]);
});

test('Bildschirmfotos aller Vorlagen hell und dunkel', async ({ page }, info) => {
  test.skip(!FOTOS || !['mac', 'iphone'].includes(info.project.name), 'nur mit GEOTAFEL_FOTOS, mac und iphone');
  test.setTimeout(120000);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await zeigerWerkzeug(page);
  const ids = await page.evaluate(async () => (await import(new URL('js/kern/zeiger-vorlagen.js', document.baseURI).href)).VORLAGEN.map((v) => v.id));
  for (const thema of ['hell', 'dunkel']) {
    await page.evaluate(async (th) => {
      const { k } = await import(new URL('js/app.js', document.baseURI).href);
      k.setzeEinstellung('thema', th);
    }, thema);
    for (const id of ids.concat(['drehstrom_unsym'])) {
      await page.evaluate(async ([id, thema]) => {
        const { k } = await import(new URL('js/app.js', document.baseURI).href);
        const v = await import(new URL('js/kern/zeiger-vorlagen.js', document.baseURI).href);
        const echt = id.replace('_unsym', '');
        const w = { ...v.standardWerte(echt), ...(id.endsWith('_unsym') ? { unsym: true } : {}) };
        const s = k.seite();
        const mitte = k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
        const { objekte, massstaebe } = v.vorlageObjekte(v.berechne(echt, w), { mitte });
        k.fuehreAus({ art: 'gruppe', ops: [{ art: 'seite_aendern', id: s.id, felder: { massstaebe, tafel: thema === 'dunkel' ? 'schwarz' : 'weiss' } },
          ...objekte.map((o) => ({ art: 'hinzufuegen', seite: s.id, objekt: o }))] });
        k.ansicht.einpassen();
      }, [id, thema]);
      await page.waitForTimeout(80);
      await foto(page, `vorlage-${id}-${thema}-${info.project.name}`);
      await rueck(page);
    }
  }
  expect(fehler).toEqual([]);
});
