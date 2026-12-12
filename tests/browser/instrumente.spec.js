// instrumente.spec.js – Geodreieck (F4), Lineal und Winkelmesser (F6): ganz sichtbar nach dem Einblenden, Linie an der
// Hypotenuse exakt 73,0 mm, 37° antragen, Drehgriff rastet, Plakette, Anschmiegen, Nullpunkt rastet, Senkrechte und
// Parallele, Sperren, zwei Finger, Tastatur, Lineal 25,0 cm und verlängern, Winkelmesser Halb- und Vollkreis,
// je Handlung ein Rückgängig-Schritt, Bildschirmfotos hell und dunkel. Zeichnen mit Maus, Finger und Stift.
import { test, expect } from '@playwright/test';
import { oeffne, ziehe, objekte, sammleFehler, dauerKnopf, zweiFinger, kamera } from './hilfen.js';

const ECKEN = {
  geodreieck: [[-79, -0.5], [79, -0.5], [0, -79]],
  lineal: [[-4.5, 0.5], [304.5, 0.5], [304.5, 29.5], [-4.5, 29.5]],
  winkelmesser: [[-62, -0.3], [62, -0.3], [0, -59.5]],
};

/// Zustand, Fensterorte der lokalen Punkte, der Zellen der Leiste und des Drehgriffs
async function lage(page, id, lokal = []) {
  return page.evaluate(async ({ id: i, lokal: l }) => {
    const b = new URL('js/', document.baseURI).href;
    const { k } = await import(b + 'app.js');
    const { instrumentZustand, zuWelt } = await import(b + 'instrumente/basis.js');
    const { plattenTeile } = await import(b + 'instrumente/platte.js');
    const z = instrumentZustand(i);
    const r = k.flaeche.getBoundingClientRect();
    const t = plattenTeile(i, z, k);
    const zellen = {};
    for (const c of t.zellen) zellen[c.id] = { x: r.left + c.x + c.b / 2, y: r.top + c.y + c.h / 2, b: c.b, h: c.h, aus: c.aus, text: c.text };
    const punkte = l.map(([lx, ly]) => { const [x, y] = k.kamera.zuSchirm(...zuWelt(z, lx, ly)); return [r.left + x, r.top + y]; });
    const d = t.drehgriff;
    return {
      z: JSON.parse(JSON.stringify(z)), zellen, punkte, px: k.kamera.massstab,
      drehgriff: d ? [r.left + d.x, r.top + d.y, d.r] : null,
      leiste: { x: r.left + t.leiste.x, y: r.top + t.leiste.y, b: t.leiste.b, h: t.leiste.h },
    };
  }, { id, lokal });
}

/// blendet ein Instrument über seinen Knopf der Werkzeugleiste ein (mit Einpassen)
async function einblenden(page, id) {
  await page.evaluate(async (i) => {
    const b = new URL('js/', document.baseURI).href;
    const { k } = await import(b + 'app.js');
    const { aktion } = await import(b + 'werkzeuge/register.js');
    aktion(i).ausfuehren(k);
  }, id);
}

async function setze(page, id, felder) {
  await page.evaluate(async ({ i, f }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.instrumente.setze(i, f);
  }, { i: id, f: felder });
}

async function fuehreAus(page, op) {
  await page.evaluate(async (o) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    k.fuehreAus({ ...o, seite: k.seite().id });
  }, op);
}

/// Weltpunkt → lokal zum Instrument
async function lokal(page, id, p) {
  return page.evaluate(async ({ i, p: q }) => {
    const b = new URL('js/', document.baseURI).href;
    const { instrumentZustand, zuLokal } = await import(b + 'instrumente/basis.js');
    return zuLokal(instrumentZustand(i), q[0], q[1]);
  }, { i: id, p });
}

async function welt(page, id, l) {
  return page.evaluate(async ({ i, l: q }) => {
    const b = new URL('js/', document.baseURI).href;
    const { instrumentZustand, zuWelt } = await import(b + 'instrumente/basis.js');
    return zuWelt(instrumentZustand(i), q[0], q[1]);
  }, { i: id, l });
}

async function tippe(page, p, art = 'maus') { await ziehe(page, [p], art); }

async function tippeZelle(page, id, zelle, art = 'maus') {
  const l = await lage(page, id);
  expect(l.zellen[zelle], `Zelle ${zelle}`).toBeTruthy();
  await tippe(page, [l.zellen[zelle].x, l.zellen[zelle].y], art);
}

/// Winkel am Scheitel von a nach b (gegen den Uhrzeigersinn) und Wert wie das Winkel-Werkzeug
async function miss(page, scheitel, a, b) {
  return page.evaluate(async ({ s, a: p, b: q }) => {
    const u = new URL('js/', document.baseURI).href;
    const { winkelBei } = await import(u + 'kern/geometrie.js');
    const { winkelWert } = await import(u + 'modell/typen-geo.js');
    return { bei: winkelBei(s, p, q), wert: winkelWert({ typ: 'winkel', scheitel: s, a: p, b: q }) };
  }, { s: scheitel, a, b });
}

async function frei(page, [x, y]) {
  return page.evaluate(([px, py]) => {
    const el = document.elementFromPoint(px, py);
    return !!(el && el.closest('#flaeche'));
  }, [x, y]);
}

const nah = (a, b, tol) => Math.abs(a - b) <= tol;

for (const id of ['geodreieck', 'lineal', 'winkelmesser']) {
  test(`${id}: einblenden – ganz im Fenster, nichts unter einer Leiste, Knöpfe ≥ 40 px`, async ({ page }) => {
    const fehler = sammleFehler(page);
    await oeffne(page, '?lang=de');
    await einblenden(page, id);
    const l = await lage(page, id, ECKEN[id]);
    expect(l.z.sichtbar).toBe(true);
    const punkte = [...l.punkte, ...Object.values(l.zellen).map((c) => [c.x, c.y])];
    if (l.drehgriff) punkte.push([l.drehgriff[0], l.drehgriff[1]]);
    punkte.push([l.leiste.x + 2, l.leiste.y + 2], [l.leiste.x + l.leiste.b - 2, l.leiste.y + l.leiste.h - 2]);
    for (const p of punkte) expect(await frei(page, p), `verdeckt oder außerhalb: ${p.map(Math.round)}`).toBe(true);
    for (const [n, c] of Object.entries(l.zellen)) {
      expect(c.b, `Breite ${n}`).toBeGreaterThanOrEqual(40);
      expect(c.h, `Höhe ${n}`).toBeGreaterThanOrEqual(40);
    }
    if (l.drehgriff) expect(2 * l.drehgriff[2]).toBeGreaterThanOrEqual(48);
    // Leiste und Instrument überdecken sich nicht
    const xs = l.punkte.map((p) => p[0]), ys = l.punkte.map((p) => p[1]);
    const innen = (x, y) => x > Math.min(...xs) + 2 && x < Math.max(...xs) - 2 && y > Math.min(...ys) + 2 && y < Math.max(...ys) - 2;
    if (id !== 'geodreieck') {
      for (const c of Object.values(l.zellen)) expect(innen(c.x, c.y), `Knopf über dem Instrument`).toBe(false);
    }
    // noch ein Tipp blendet aus
    await einblenden(page, id);
    expect((await lage(page, id)).z.sichtbar).toBe(false);
    expect(fehler).toEqual([]);
  });
}

test('Geodreieck: Stift (Maus) an der Hypotenuse – 7,3 cm = 73,0 mm genau auf der Kante, ein Rückgängig', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  let l = await lage(page, 'geodreieck');
  await setze(page, 'geodreieck', { x: Math.round(l.z.x), y: Math.round(l.z.y), winkel: 0 });
  l = await lage(page, 'geodreieck', [[-36.4, 1.2], [0, 1.5], [36.8, 1.4]]);
  await ziehe(page, l.punkte, 'maus');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].typ).toBe('strecke');
  const len = Math.hypot(o[0].bis[0] - o[0].von[0], o[0].bis[1] - o[0].von[1]);
  expect(len).toBeCloseTo(73, 9);
  expect(o[0].von[1]).toBeCloseTo(l.z.y, 9);
  expect(o[0].bis[1]).toBeCloseTo(l.z.y, 9);
  expect(o[0].von[0]).toBeCloseTo(l.z.x - 36, 9);
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Geodreieck: Stift (Stift) an der gedrehten Hypotenuse (37°) – 73,0 mm, auf der Kante', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  await setze(page, 'geodreieck', { winkel: 37 });
  const l = await lage(page, 'geodreieck', [[-36.4, 1.2], [36.8, 1.4]]);
  await ziehe(page, l.punkte, 'stift');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  const len = Math.hypot(o[0].bis[0] - o[0].von[0], o[0].bis[1] - o[0].von[1]);
  expect(len.toFixed(1)).toBe('73.0');
  expect(Math.abs(len - 73)).toBeLessThan(0.015);
  for (const p of [o[0].von, o[0].bis]) expect(Math.abs((await lokal(page, 'geodreieck', p))[1])).toBeLessThan(0.008);
  expect(fehler).toEqual([]);
});

test('Geodreieck: 37° antragen (Finger) – Marke, „Schenkel“, gemessen 37,0°, ein Rückgängig', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  await setze(page, 'geodreieck', { winkel: 12.5 });
  let l = await lage(page, 'geodreieck');
  expect(l.zellen.schenkel.aus).toBe(true);
  const phi = 37.3 * Math.PI / 180, r = 49;
  l = await lage(page, 'geodreieck', [[r * Math.cos(phi), -r * Math.sin(phi)]]);
  await tippe(page, l.punkte[0], 'finger');
  l = await lage(page, 'geodreieck');
  expect(l.z.marke).toBe(37);
  await tippeZelle(page, 'geodreieck', 'schenkel', 'finger');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  const rechts = await welt(page, 'geodreieck', [80, 0]);
  const m = await miss(page, o[0].von, rechts, o[0].bis);
  expect(m.wert.toFixed(1)).toBe('37.0');
  expect(m.bei.toFixed(1)).toBe('37.0');
  expect((await lage(page, 'geodreieck')).z.marke).toBeNull();
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Geodreieck: Drehgriff rastet bei 45°, Plakette nimmt 37,5° an', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  let l = await lage(page, 'geodreieck', [[0, 0]]);
  const [nx, ny] = l.punkte[0], [gx, gy] = l.drehgriff;
  const rho = Math.hypot(gx - nx, gy - ny);
  const p = [[gx, gy]];
  for (let i = 1; i <= 6; i++) { const w = (90 + 44.2 * i / 6) * Math.PI / 180; p.push([nx + rho * Math.cos(w), ny - rho * Math.sin(w)]); }
  await ziehe(page, p, 'maus', { schritte: 3 });
  l = await lage(page, 'geodreieck');
  expect(l.z.winkel).toBe(45);
  await tippeZelle(page, 'geodreieck', 'plakette');
  const feld = page.locator('form[role="dialog"] input');
  await expect(feld).toBeVisible();
  await feld.fill('37,5');
  await feld.press('Enter');
  await expect(feld).toHaveCount(0);
  l = await lage(page, 'geodreieck');
  expect(l.z.winkel).toBe(37.5);
  expect(l.zellen.plakette.text).toBe('37,5°');
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Geodreieck: schmiegt sich an eine schräge Strecke an, Nullpunkt rastet auf einem Punkt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  let l = await lage(page, 'geodreieck');
  const { x, y } = l.z;
  const t = Math.tan(20 * Math.PI / 180);
  const a = [x - 70, y + 70 * t], b = [x + 70, y - 70 * t];     // Richtung 20°
  await fuehreAus(page, { art: 'hinzufuegen', objekt: { id: 's1', typ: 'strecke', von: a, bis: b, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  // fast parallel (17°) und 1,5 mm neben der Strecke
  await setze(page, 'geodreieck', { winkel: 17, x: x + 1.5 * Math.sin(20 * Math.PI / 180), y: y + 1.5 * Math.cos(20 * Math.PI / 180) });
  l = await lage(page, 'geodreieck', [[0, -30]]);
  const [cx, cy] = l.punkte[0];
  await ziehe(page, [[cx, cy], [cx + 16, cy], [cx + 1, cy]], 'maus');
  l = await lage(page, 'geodreieck');
  expect(l.z.winkel).toBeCloseTo(20, 9);
  const ab = (p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const q of [[-80, 0], [0, 0], [80, 0]]) expect(ab(await welt(page, 'geodreieck', q))).toBeLessThan(1e-9);
  expect(await objekte(page)).toHaveLength(1);
  // Nullpunkt auf einen Punkt (leicht daneben loslassen)
  const P = [Math.round(x) + 30.3, Math.round(y) - 40.7];
  await fuehreAus(page, { art: 'hinzufuegen', objekt: { id: 'p1', typ: 'punkt', x: P[0], y: P[1], form: 'kreuz', stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  l = await lage(page, 'geodreieck', [[0, -30], [0, 0]]);
  const ziel = await page.evaluate(async ([wx, wy]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const r = k.flaeche.getBoundingClientRect();
    const [sx, sy] = k.kamera.zuSchirm(wx, wy);
    return [r.left + sx, r.top + sy];
  }, P);
  const d = [ziel[0] - l.punkte[1][0] + 4, ziel[1] - l.punkte[1][1] - 3];
  await ziehe(page, [l.punkte[0], [l.punkte[0][0] + d[0], l.punkte[0][1] + d[1]]], 'maus');
  l = await lage(page, 'geodreieck');
  expect(l.z.x).toBeCloseTo(P[0], 9);
  expect(l.z.y).toBeCloseTo(P[1], 9);
  expect(await objekte(page)).toHaveLength(2);
  expect(fehler).toEqual([]);
});

test('Geodreieck: Senkrechte und Parallele im Abstand 20 mm, je ein Rückgängig-Schritt', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  await setze(page, 'geodreieck', { winkel: 30 });
  await tippeZelle(page, 'geodreieck', 'weiter');
  await tippeZelle(page, 'geodreieck', 'weiter');
  let l = await lage(page, 'geodreieck');
  expect(l.z.abstand).toBe(20);
  expect(l.zellen.abstand.text.replace(/\s/g, ' ')).toBe('20 mm');
  await tippeZelle(page, 'geodreieck', 'parallele');
  await tippeZelle(page, 'geodreieck', 'senkrechte');
  const o = await objekte(page);
  expect(o).toHaveLength(2);
  const [par, senk] = o;
  for (const p of [par.von, par.bis]) expect((await lokal(page, 'geodreieck', p))[1]).toBeCloseTo(-20, 2);
  expect(Math.hypot(par.bis[0] - par.von[0], par.bis[1] - par.von[1])).toBeCloseTo(160, 2);
  const sv = await lokal(page, 'geodreieck', senk.von), sb = await lokal(page, 'geodreieck', senk.bis);
  expect(sv[0]).toBeCloseTo(0, 2); expect(sv[1]).toBeCloseTo(0, 2);
  expect(sb[0]).toBeCloseTo(0, 2); expect(sb[1]).toBeCloseTo(-80, 2);
  const m = await miss(page, senk.von, await welt(page, 'geodreieck', [80, 0]), senk.bis);
  expect(m.wert.toFixed(1)).toBe('90.0');
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(1);
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Geodreieck: gesperrt – Ziehen verschiebt nicht, Zeichnen an der Kante geht (Finger)', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  await tippeZelle(page, 'geodreieck', 'sperren');
  let l = await lage(page, 'geodreieck', [[0, -30]]);
  expect(l.z.gesperrt).toBe(true);
  expect(l.drehgriff).toBeNull();
  const vorher = l.z;
  await ziehe(page, [l.punkte[0], [l.punkte[0][0] + 80, l.punkte[0][1] + 40]], 'finger');
  l = await lage(page, 'geodreieck', [[-20, 1], [30, 1]]);
  expect(l.z.x).toBe(vorher.x);
  expect(l.z.y).toBe(vorher.y);
  await ziehe(page, l.punkte, 'finger');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].typ).toBe('strecke');
  expect(Math.hypot(o[0].bis[0] - o[0].von[0], o[0].bis[1] - o[0].von[1])).toBeCloseTo(50, 1);
  await tippeZelle(page, 'geodreieck', 'sperren');
  expect((await lage(page, 'geodreieck')).z.gesperrt).toBe(false);
  expect(fehler).toEqual([]);
});

test('Geodreieck: zwei Finger drehen und verschieben ohne Größenänderung', async ({ page }, info) => {
  test.skip(info.project.name !== 'display4k', 'Berührung mit zwei Fingern nur am Display');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  const k0 = await kamera(page);
  let l = await lage(page, 'geodreieck', [[0, -25]]);
  const x0 = l.z.x;
  const [mx, my] = l.punkte[0];
  const r = 110, w = 30 * Math.PI / 180;
  const a0 = [mx - r, my], b0 = [mx + r, my];
  const a1 = [mx + 40 - r * Math.cos(w), my + 20 + r * Math.sin(w)], b1 = [mx + 40 + r * Math.cos(w), my + 20 - r * Math.sin(w)];
  await zweiFinger(page, a0, b0, a1, b1, { vorlauf: 0 });
  l = await lage(page, 'geodreieck');
  const k1 = await kamera(page);
  expect(k1.z).toBe(k0.z);
  expect(l.z.winkel).toBe(30);
  expect(l.z.x).not.toBeCloseTo(x0, 0);
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Geodreieck: Pfeil verschiebt um 1 mm, Umschalt + Pfeil dreht um 1°', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'ohne Tastatur');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  const l0 = await lage(page, 'geodreieck');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowUp');
  const l1 = await lage(page, 'geodreieck');
  expect(l1.z.x).toBeCloseTo(l0.z.x + 1, 9);
  expect(l1.z.y).toBeCloseTo(l0.z.y + 1, 9);
  expect(l1.z.winkel).toBe(1);
  expect(fehler).toEqual([]);
});

test('Lineal: Linie 25,0 cm an der Kante (Stift), verlängern auf 40 cm', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'lineal');
  let l = await lage(page, 'lineal', [[0.3, -1.5], [125, -1.2], [250.2, -1.4]]);
  await ziehe(page, l.punkte, 'stift');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  const len = Math.hypot(o[0].bis[0] - o[0].von[0], o[0].bis[1] - o[0].von[1]);
  expect(len.toFixed(1)).toBe('250.0');
  for (const p of [o[0].von, o[0].bis]) expect(Math.abs((await lokal(page, 'lineal', p))[1])).toBeLessThan(0.008);
  l = await lage(page, 'lineal', [[302, 15]]);
  const g = l.punkte[0];
  await ziehe(page, [g, [g[0] + 100 * l.px, g[1]]], 'maus');
  l = await lage(page, 'lineal');
  expect(l.z.laenge).toBe(400);
  expect(l.zellen.laenge.text.replace(/\s/g, ' ')).toBe('40 cm');
  expect(await objekte(page)).toHaveLength(1);
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});

test('Winkelmesser: Halbkreis 125° und Vollkreis 250° antragen', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'winkelmesser');
  await setze(page, 'winkelmesser', { winkel: 10 });
  const punkt = (g, r) => [r * Math.cos(g * Math.PI / 180), -r * Math.sin(g * Math.PI / 180)];
  let l = await lage(page, 'winkelmesser', [punkt(124.8, 50)]);
  await tippe(page, l.punkte[0]);
  expect((await lage(page, 'winkelmesser')).z.marke).toBe(125);
  await tippeZelle(page, 'winkelmesser', 'schenkel');
  let o = await objekte(page);
  expect(o).toHaveLength(1);
  let m = await miss(page, o[0].von, await welt(page, 'winkelmesser', [60, 0]), o[0].bis);
  expect(m.wert.toFixed(1)).toBe('125.0');
  await tippeZelle(page, 'winkelmesser', 'kreisart');
  l = await lage(page, 'winkelmesser', [punkt(250.3, 50)]);
  expect(l.z.voll).toBe(true);
  await tippe(page, l.punkte[0], 'finger');
  expect((await lage(page, 'winkelmesser')).z.marke).toBe(250);
  await tippeZelle(page, 'winkelmesser', 'schenkel');
  o = await objekte(page);
  expect(o).toHaveLength(2);
  m = await miss(page, o[1].von, await welt(page, 'winkelmesser', [60, 0]), o[1].bis);
  expect(m.bei.toFixed(1)).toBe('250.0');
  await dauerKnopf(page, 'Rückgängig');
  expect(await objekte(page)).toHaveLength(1);
  expect(fehler).toEqual([]);
});

for (const [thema, suche] of [['hell', '?lang=de&thema=hell&tafel=weiss'], ['dunkel', '?lang=de&thema=dunkel&tafel=kreide']]) {
  test(`Bildschirmfotos ${thema}: alle drei Instrumente`, async ({ page }, info) => {
    const fehler = sammleFehler(page);
    await oeffne(page, suche);
    for (const id of ['geodreieck', 'lineal', 'winkelmesser']) {
      await einblenden(page, id);
      if (id === 'geodreieck') {
        const l = await lage(page, id, [[30 * Math.cos(0.9), -49 * Math.sin(0.9)]]);
        await setze(page, id, { marke: 52 });
        void l;
      }
      await page.waitForTimeout(250);
      await page.screenshot({ path: `tests/browser/ausgabe/instrumente-${info.project.name}-${id}-${thema}.png` });
      await einblenden(page, id);
    }
    expect(fehler).toEqual([]);
  });
}

// MARK: Geisterklick nach echtem Touch

test('Geodreieck: echter Tipp auf die Plakette – der nachgeschickte Klick übernimmt nichts, ein echter Tipp auf OK wirkt', async ({ page }, info) => {
  test.skip(!['iphone', 'display4k'].includes(info.project.name), 'nur Touch-Projekte iphone und display4k');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await einblenden(page, 'geodreieck');
  await setze(page, 'geodreieck', { winkel: 20 });
  const feld = page.locator('form[role="dialog"] input');
  const breite = await page.evaluate(() => window.innerWidth);
  // Plakette links, in der Mitte und rechts: das Feld liegt je nach Rand anders unter dem Finger
  for (const ziel of [0.15, 0.5, 0.88]) {
    let l = await lage(page, 'geodreieck');
    await setze(page, 'geodreieck', { x: l.z.x + (breite * ziel - l.zellen.plakette.x) / l.px });
    l = await lage(page, 'geodreieck');
    const p = l.zellen.plakette;
    await page.touchscreen.tap(p.x, p.y);
    await expect(feld).toBeVisible();
    await page.waitForTimeout(450);           // der Geisterklick kommt kurz nach dem Tipp
    await expect(feld, `Feld bei x = ${Math.round(p.x)} geschlossen`).toBeVisible();
    expect((await lage(page, 'geodreieck')).z.winkel).toBe(20);
    await feld.press('Escape');
    await expect(feld).toHaveCount(0);
  }
  // ein echter Tipp auf OK übernimmt den Wert
  const l = await lage(page, 'geodreieck');
  await page.touchscreen.tap(l.zellen.plakette.x, l.zellen.plakette.y);
  await expect(feld).toBeVisible();
  await page.waitForTimeout(450);
  await feld.fill('33');
  const ok = await page.locator('form[role="dialog"] button[type="submit"]').boundingBox();
  await page.touchscreen.tap(ok.x + ok.width / 2, ok.y + ok.height / 2);
  await expect(feld).toHaveCount(0);
  expect((await lage(page, 'geodreieck')).z.winkel).toBe(33);
  expect(await objekte(page)).toHaveLength(0);
  expect(fehler).toEqual([]);
});
