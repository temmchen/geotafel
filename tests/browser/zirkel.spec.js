// zirkel.spec.js – Zirkel (F5): ganz sichtbar nach dem Einblenden, Nadel rastet ein, Radius eintippen, Kreis ab
// 360°, Bogen, Rückgängig, Dreieck 3/4/5 cm mit rechtem Winkel; Zeichnen mit Maus, Finger und Stift.
import { test, expect } from '@playwright/test';
import { oeffne, ziehe, objekte, sammleFehler, dauerKnopf } from './hilfen.js';

/// Zustand des Zirkels und Fensterorte seiner Teile
async function zirkel(page) {
  return page.evaluate(async () => {
    const basis = new URL('js/', document.baseURI).href;
    const { k } = await import(basis + 'app.js');
    const { instrumentZustand } = await import(basis + 'instrumente/basis.js');
    const { zirkelTeile } = await import(basis + 'instrumente/zirkel.js');
    const z = instrumentZustand('zirkel');
    const r = k.flaeche.getBoundingClientRect();
    const t = zirkelTeile(z, k);
    const f = (p) => [r.left + p[0], r.top + p[1]];
    const teile = {};
    for (const [n, w] of Object.entries(t)) teile[n] = n === 'ecken' ? w.map(f) : f(w);
    return { z: { ...z }, teile, px: k.kamera.massstab };
  });
}

async function einblenden(page) {
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.instrumente.schalte('zirkel', true);
  });
}

async function fuehreAus(page, op) {
  await page.evaluate(async (o) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.fuehreAus({ ...o, seite: k.seite().id });
  }, op);
}

/// Fensterort eines Weltpunkts
async function schirm(page, x, y) {
  return page.evaluate(async ([wx, wy]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const r = k.flaeche.getBoundingClientRect();
    const [sx, sy] = k.kamera.zuSchirm(wx, wy);
    return [r.left + sx, r.top + sy];
  }, [x, y]);
}

/// am Griff um grad drehen (positiv = gegen den Uhrzeigersinn am Bildschirm)
async function dreheAmGriff(page, grad, art) {
  const { teile } = await zirkel(page);
  const [nx, ny] = teile.nadel, [gx, gy] = teile.griff;
  const phi0 = Math.atan2(-(gy - ny), gx - nx);
  const rho = 70;
  const p = [[gx, gy]];
  const n = Math.ceil(Math.abs(grad) / 10);
  for (let i = 0; i <= n; i++) {
    const f = phi0 + (grad * i / n) * Math.PI / 180;
    p.push([nx + rho * Math.cos(f), ny - rho * Math.sin(f)]);
  }
  await ziehe(page, p, art, { schritte: 3 });
}

async function radiusEintippen(page, cm) {
  const { teile } = await zirkel(page);
  await ziehe(page, [teile.anzeige], 'maus');
  const feld = page.locator('.zirkel-eingabe input');
  await expect(feld).toBeVisible();
  await feld.fill(cm);
  await feld.press('Enter');
  await expect(feld).toHaveCount(0);
}

async function nadelNach(page, x, y, art = 'maus') {
  const { teile } = await zirkel(page);
  const ziel = await schirm(page, x, y);
  // leicht daneben loslassen: die Nadel muss einrasten
  await ziehe(page, [teile.nadel, [ziel[0] + 4, ziel[1] - 3]], art);
}

test('Einblenden: der ganze Zirkel liegt sichtbar auf der Tafel', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  const { teile } = await zirkel(page);
  const punkte = [teile.nadel, teile.stift, teile.gelenk, teile.griff, teile.anzeige, teile.schliessen, teile.sperren,
    ...teile.ecken];
  expect(teile.ecken).toHaveLength(4);
  for (const [x, y] of punkte) {
    const frei = await page.evaluate(([px, py]) => {
      const el = document.elementFromPoint(px, py);
      return !!(el && el.closest('#flaeche'));
    }, [x, y]);
    expect(frei, `Teil bei ${Math.round(x)}|${Math.round(y)} verdeckt oder außerhalb`).toBe(true);
  }
  expect(fehler).toEqual([]);
});

test('Nadel rastet ein, Radius 5 cm eintippen, 360° am Griff (Maus) → ein Kreis r = 50,0 mm', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  const { z } = await zirkel(page);
  const P = [Math.round(z.x) + 12.3, Math.round(z.y) + 7.7];
  await fuehreAus(page, { art: 'hinzufuegen', objekt: { id: 'p1', typ: 'punkt', x: P[0], y: P[1], form: 'kreuz', stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  await nadelNach(page, P[0], P[1]);
  let s = await zirkel(page);
  expect(s.z.x).toBeCloseTo(P[0], 9);
  expect(s.z.y).toBeCloseTo(P[1], 9);
  await radiusEintippen(page, '5');
  s = await zirkel(page);
  expect(s.z.radius).toBeCloseTo(50, 9);
  await dreheAmGriff(page, 375, 'maus');
  const o = (await objekte(page)).filter((x) => x.id !== 'p1');
  expect(o).toHaveLength(1);
  expect(o[0].typ).toBe('kreis');
  expect(o[0].r.toFixed(1)).toBe('50.0');
  expect(o[0].mitte[0]).toBeCloseTo(P[0], 9);
  expect(o[0].mitte[1]).toBeCloseTo(P[1], 9);
  expect(fehler).toEqual([]);
});

test('Bogen 90° mit dem Finger, ein Rückgängig entfernt ihn', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  await dreheAmGriff(page, 90, 'finger');
  let o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].typ).toBe('bogen');
  expect(o[0].ende).toBeGreaterThan(o[0].start);
  expect((o[0].ende - o[0].start) * 180 / Math.PI).toBeCloseTo(90, 0);
  expect(o[0].r).toBeCloseTo(40, 9);
  await dauerKnopf(page, 'Rückgängig');
  o = await objekte(page);
  expect(o).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Dreieck 3/4/5 cm mit dem Stift: Schnittpunkt der Bögen gefangen, Winkel 90,0°', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  const { z } = await zirkel(page);
  const A = [Math.round(z.x) - 10, Math.round(z.y)], B = [A[0] + 30, A[1]];
  await fuehreAus(page, { art: 'hinzufuegen', objekt: { id: 's1', typ: 'strecke', von: A, bis: B, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  // Bogen um A mit r = 4 cm (Stift zeigt nach rechts, 0° → 120°)
  await nadelNach(page, A[0], A[1], 'stift');
  await radiusEintippen(page, '4');
  let s = await zirkel(page);
  expect(s.z.x).toBeCloseTo(A[0], 9);
  expect(s.z.y).toBeCloseTo(A[1], 9);
  await dreheAmGriff(page, 120, 'stift');
  // Bogen um B mit r = 5 cm (120° → 180°)
  await nadelNach(page, B[0], B[1], 'stift');
  await radiusEintippen(page, '5');
  s = await zirkel(page);
  expect(s.z.x).toBeCloseTo(B[0], 9);
  expect(s.z.radius).toBeCloseTo(50, 9);
  await dreheAmGriff(page, 60, 'stift');
  const boegen = (await objekte(page)).filter((o) => o.typ === 'bogen');
  expect(boegen).toHaveLength(2);
  const erg = await page.evaluate(async ([a, b]) => {
    const basis = new URL('js/', document.baseURI).href;
    const { k } = await import(basis + 'app.js');
    const { winkelBei } = await import(basis + 'kern/geometrie.js');
    const f = k.fangBei(a[0] + 0.4, a[1] - 40 + 0.3);
    k.fangAus();
    return { art: f.art, x: f.x, y: f.y, winkel: winkelBei(a, b, [f.x, f.y]) };
  }, [A, B]);
  expect(erg.art).toBe('schnitt');
  expect(Math.hypot(erg.x - A[0], erg.y - A[1])).toBeCloseTo(40, 6);
  expect(Math.hypot(erg.x - B[0], erg.y - B[1])).toBeCloseTo(50, 6);
  expect(erg.winkel.toFixed(1)).toBe('90.0');
  expect(fehler).toEqual([]);
});

test('Radius am Bleistiftschenkel greift eine Strecke ab; gesperrter Radius bleibt beim Versetzen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  let s = await zirkel(page);
  const A = [s.z.x, s.z.y], E = [A[0] + 27.4, A[1] + 9.1];
  await fuehreAus(page, { art: 'hinzufuegen', objekt: { id: 's2', typ: 'strecke', von: A, bis: E, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  const ziel = await schirm(page, E[0], E[1]);
  await ziehe(page, [s.teile.stift, [ziel[0] + 3, ziel[1] + 2]], 'maus');
  s = await zirkel(page);
  expect(s.z.radius).toBeCloseTo(Math.hypot(27.4, 9.1), 6);
  // Radius sperren (Schloss rechts neben der Anzeige) und Nadel versetzen
  await page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.instrumente.setze('zirkel', { radiusGesperrt: true });
  });
  const r0 = s.z.radius;
  await ziehe(page, [s.teile.nadel, [s.teile.nadel[0] + 60, s.teile.nadel[1] + 25]], 'finger');
  s = await zirkel(page);
  expect(s.z.radius).toBe(r0);
  // Ziehen am Bleistiftschenkel dreht nur
  await ziehe(page, [s.teile.stift, [s.teile.stift[0] + 40, s.teile.stift[1] + 40]], 'maus');
  const t = await zirkel(page);
  expect(t.z.radius).toBe(r0);
  expect(t.z.winkel).not.toBeCloseTo(s.z.winkel, 1);
  expect(await objekte(page)).toHaveLength(1);
  expect(fehler).toEqual([]);
});

// MARK: Geisterklick nach echtem Touch

test('Zirkel: echter Tipp auf die Radiusanzeige – der nachgeschickte Klick schließt und übernimmt nichts, ein echter Tipp auf OK wirkt', async ({ page }, info) => {
  test.skip(!['iphone', 'display4k'].includes(info.project.name), 'nur Touch-Projekte iphone und display4k');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page);
  const vorher = (await zirkel(page)).z.radius;
  const feld = page.locator('.zirkel-eingabe input');
  for (let i = 0; i < 3; i++) {
    const { teile } = await zirkel(page);
    await page.touchscreen.tap(teile.anzeige[0], teile.anzeige[1]);
    await expect(feld).toBeVisible();
    await page.waitForTimeout(450);          // der Geisterklick kommt kurz nach dem Tipp
    await expect(feld).toBeVisible();
    expect((await zirkel(page)).z.radius).toBe(vorher);
    await feld.press('Escape');
    await expect(feld).toHaveCount(0);
  }
  const { teile } = await zirkel(page);
  await page.touchscreen.tap(teile.anzeige[0], teile.anzeige[1]);
  await expect(feld).toBeVisible();
  await page.waitForTimeout(450);
  await feld.fill('4');
  const ok = await page.locator('.zirkel-eingabe button[type="submit"]').boundingBox();
  await page.touchscreen.tap(ok.x + ok.width / 2, ok.y + ok.height / 2);
  await expect(feld).toHaveCount(0);
  expect((await zirkel(page)).z.radius).toBeCloseTo(40, 6);
  expect(fehler).toEqual([]);
});
