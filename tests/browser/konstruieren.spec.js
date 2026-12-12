// konstruieren.spec.js – Konstruktionswerkzeuge (Punkt, Strecke, Gerade, Halbgerade, Vieleck, Kreis, Kreisbogen,
// Ellipse, Rechteck, Winkel) mit Maus, Finger und Stift: durch Ziehen und durch Tipps, Fang am Endpunkt und am
// Schnittpunkt, Kreis mit abgegriffenem Radius und durch drei Punkte, Vieleck schließen, Winkelwerte, Esc,
// genau ein Rückgängig-Schritt je Objekt, Wahl über die Werkzeugleiste.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, zieheWelt, objekte, sammleFehler, mitte, welt, knopf } from './hilfen.js';

const ARTEN = ['maus', 'finger', 'stift'];

/// Werkzeug über die Leiste wählen (direkt oder über die aufgeklappte Gruppe „Konstruieren“)
async function waehle(page, id) {
  const direkt = page.locator(`button[data-id="${id}"]`).filter({ visible: true });
  if (await direkt.count()) await direkt.first().click();
  else {
    await page.getByRole('button', { name: /Konstruieren/ }).filter({ visible: true }).first().click();
    await page.locator(`button[data-id="${id}"]`).filter({ visible: true }).first().click();
  }
  expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe(id);
}

/// frische Tafel ohne Raster- und Winkel-Fang (exakte Koordinaten); Bezugspunkt c = Mitte der Tafel auf ganze mm
async function bereit(page) {
  await oeffne(page, '?lang=de');
  await zustand(page, (m) => { m.setzeEinstellung('rasterFang', false); m.setzeEinstellung('winkelFang', false); });
  const w = await welt(page, ...(await mitte(page)));
  return [Math.round(w[0]), Math.round(w[1])];
}

const tippe = (page, x, y, art) => zieheWelt(page, [[x, y]], art);

/// Objekte per Operation anlegen (ein Schritt)
async function lege(page, liste) {
  await zustand(page, (m, l) => {
    const s = m.aktuelleSeite().id;
    m.fuehreAus({ art: 'gruppe', ops: l.map((o) => ({ art: 'hinzufuegen', seite: s, objekt: o })) });
  }, liste);
}

const stil = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const strecke = (id, von, bis) => ({ id, typ: 'strecke', von, bis, stil });

async function rueck(page) { return zustand(page, (m) => m.rueckgaengig()); }
async function winkelWert(page, o) {
  return page.evaluate(async (w) => {
    const t = await import(new URL('js/modell/typen-geo.js', document.baseURI).href);
    const z = await import(new URL('js/ansicht/zeichner-geo.js', document.baseURI).href);
    return { wert: t.winkelWert(w), text: z.winkelText(w) };
  }, o);
}
const nah = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
/// frei gesetzte Punkte (ohne Fang) gehen durch die Umrechnung Bildschirm → Welt: auf 1e-6 mm genau
const gleich = (ist, soll) => {
  expect(ist).toHaveLength(soll.length);
  soll.forEach((v, i) => expect(ist[i]).toBeCloseTo(v, 6));
};

for (const art of ARTEN) {
  test(`alle zehn Werkzeuge durch Ziehen und Tipps (${art}), je ein Rückgängig-Schritt`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const [cx, cy] = await bereit(page);
    /// führt die Eingabe aus, prüft das eine neue Objekt (bzw. die Gruppe) und nimmt es mit EINEM Schritt zurück
    async function pruefe(name, eingabe, erwartung, anzahl = 1) {
      await eingabe();
      const o = await objekte(page);
      expect(o, name).toHaveLength(anzahl);
      erwartung(o[0], o);
      expect(await rueck(page), name + ': Rückgängig').toBe(true);
      expect(await objekte(page), name + ': ein Schritt').toHaveLength(0);
    }
    const A = [cx - 15, cy - 8], B = [cx + 13, cy + 6], C = [cx + 9, cy - 12];

    await waehle(page, 'punkt');
    await pruefe('Punkt Tipp', () => tippe(page, ...A, art), (o) => {
      expect(o.typ).toBe('punkt'); expect(o.name).toBe('A'); gleich([o.x, o.y], A);
    });
    await pruefe('Punkt Ziehen', () => zieheWelt(page, [A, B], art), (o) => { expect(o.x).toBeCloseTo(B[0], 6); });

    for (const id of ['strecke', 'gerade', 'halbgerade']) {
      await waehle(page, id);
      const passt = (o) => { expect(o.typ).toBe(id); gleich(o.von, A); gleich(o.bis, B); };
      await pruefe(id + ' Ziehen', () => zieheWelt(page, [A, B], art), passt);
      await pruefe(id + ' zwei Tipps', async () => { await tippe(page, ...A, art); await tippe(page, ...B, art); }, passt);
    }

    await waehle(page, 'polygon');
    await pruefe('Vieleck über erste Ecke', async () => {
      for (const p of [A, B, C]) await tippe(page, ...p, art);
      await tippe(page, A[0] + 0.4, A[1] + 0.3, art);
    }, (o) => { expect(o.typ).toBe('polygon'); expect(o.geschlossen).toBe(true); gleich(o.punkte, [...A, ...B, ...C]); });
    await pruefe('Vieleck über „Fertig“', async () => {
      for (const p of [A, B, C]) await tippe(page, ...p, art);
      await knopf(page, 'Fertig').click();
    }, (o) => { expect(o.geschlossen).toBe(true); expect(o.punkte).toHaveLength(6); });

    await waehle(page, 'kreis');
    const r = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const kreisPasst = (o) => { expect(o.typ).toBe('kreis'); gleich(o.mitte, A); expect(o.r).toBeCloseTo(r, 3); };
    await pruefe('Kreis Ziehen', () => zieheWelt(page, [A, B], art), kreisPasst);
    await pruefe('Kreis zwei Tipps', async () => { await tippe(page, ...A, art); await tippe(page, ...B, art); }, kreisPasst);

    await waehle(page, 'bogen');
    const M = [cx, cy], R = 15;
    const bogenZug = [];
    for (let i = 0; i <= 9; i++) { const w = i * Math.PI / 18; bogenZug.push([M[0] + R * Math.cos(w), M[1] - R * Math.sin(w)]); }
    const bogenPasst = (o) => {
      expect(o.typ).toBe('bogen'); gleich(o.mitte, M); expect(o.r).toBeCloseTo(R, 3);
      expect(o.start).toBeCloseTo(0, 4); expect(o.ende).toBeCloseTo(Math.PI / 2, 4);
    };
    await pruefe('Bogen: Mitte tippen, Start → Ende ziehen', async () => {
      await tippe(page, ...M, art);
      await zieheWelt(page, bogenZug, art);
    }, bogenPasst);
    await pruefe('Bogen: Mitte zur Startstelle ziehen, Ende ziehen', async () => {
      await zieheWelt(page, [M, bogenZug[0]], art);
      await zieheWelt(page, bogenZug, art);
    }, bogenPasst);

    for (const id of ['ellipse', 'rechteck']) {
      await waehle(page, id);
      const passt = (o) => {
        expect(o.typ).toBe(id);
        if (id === 'rechteck') { gleich([o.x, o.y, o.b, o.h], [A[0], A[1], B[0] - A[0], B[1] - A[1]]); }
        else { gleich([...o.mitte, o.rx, o.ry], [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (B[0] - A[0]) / 2, (B[1] - A[1]) / 2]); }
      };
      await pruefe(id + ' Ziehen', () => zieheWelt(page, [A, B], art), passt);
      await pruefe(id + ' zwei Tipps', async () => { await tippe(page, ...A, art); await tippe(page, ...B, art); }, passt);
    }

    await waehle(page, 'winkel');
    await pruefe('Winkel aus drei Tipps', async () => {
      await tippe(page, cx + 20, cy, art); await tippe(page, cx, cy, art); await tippe(page, cx, cy - 20, art);
    }, (o) => {
      expect(o.typ).toBe('winkel'); gleich(o.scheitel, [cx, cy]); expect(o.name).toBe('α');
    });
    expect(fehler).toEqual([]);
  });
}

test('Fang am Endpunkt: die zweite Strecke beginnt exakt am Ende der ersten', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  await lege(page, [strecke('s1', [cx - 20, cy], [cx + 1.37, cy - 2.71])]);
  await waehle(page, 'strecke');
  await zieheWelt(page, [[cx + 1.9, cy - 2.2], [cx + 15, cy + 10]], art);
  const o = await objekte(page);
  expect(o).toHaveLength(2);
  expect(o[1].von).toEqual([cx + 1.37, cy - 2.71]);
  expect(fehler).toEqual([]);
});

test('Kreis mit Radius = abgegriffene Strecke; Mittelpunkt als Punkt M', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  await lege(page, [strecke('s1', [cx - 20, cy + 3], [cx + 11.7, cy + 3])]);
  await waehle(page, 'kreis');
  await zieheWelt(page, [[cx - 19.6, cy + 3.3], [cx + 11.3, cy + 2.6]], art);
  let o = await objekte(page);
  expect(o[1].typ).toBe('kreis');
  expect(o[1].mitte).toEqual([cx - 20, cy + 3]);
  expect(o[1].r).toBeCloseTo(31.7, 6);
  await knopf(page, 'Mittelpunkt als Punkt setzen (M)').click();
  await zieheWelt(page, [[cx + 11.4, cy + 3.2], [cx + 20, cy + 3]], art);
  o = await objekte(page);
  expect(o).toHaveLength(4);
  expect(o[3]).toMatchObject({ typ: 'punkt', name: 'M', x: cx + 11.7, y: cy + 3 });
  expect(await rueck(page)).toBe(true);
  expect(await objekte(page), 'Kreis und M in einem Schritt').toHaveLength(2);
  expect(fehler).toEqual([]);
});

test('Kreis durch drei Punkte; drei Punkte auf einer Geraden ergeben eine Meldung', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  await waehle(page, 'kreis');
  await knopf(page, 'Kreis: Durch drei Punkte').click();
  for (const p of [[cx - 10, cy], [cx + 10, cy], [cx - 10, cy - 20]]) await tippe(page, ...p, art);
  let o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0].typ).toBe('kreis');
  expect(o[0].mitte[0]).toBeCloseTo(cx, 6);
  expect(o[0].mitte[1]).toBeCloseTo(cy - 10, 6);
  expect(o[0].r).toBeCloseTo(Math.hypot(10, 10), 3);
  for (const p of [[cx - 20, cy + 15], [cx, cy + 15], [cx + 20, cy + 15]]) await tippe(page, ...p, art);
  await expect(page.getByText(/auf einer Geraden/)).toBeVisible();
  o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(fehler).toEqual([]);
});

test('Vieleck schließt per Doppeltipp', async ({ page, isMobile }) => {
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  await waehle(page, 'polygon');
  for (const p of [[cx - 10, cy], [cx + 10, cy], [cx, cy - 15], [cx, cy - 15]]) await tippe(page, ...p, art);
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  expect(o[0]).toMatchObject({ typ: 'polygon', geschlossen: true });
  expect(o[0].punkte).toHaveLength(6);
});

test('Winkel: 37,0° aus drei Punkten und aus zwei Linien', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  const w = 37 * Math.PI / 180;
  const S = [cx - 15, cy + 10], P = [cx + 15, cy + 10], Q = [S[0] + 30 * Math.cos(w), S[1] - 30 * Math.sin(w)];
  await lege(page, [strecke('a', S, P), strecke('b', S, Q)]);
  await waehle(page, 'winkel');
  await tippe(page, P[0] - 0.3, P[1] + 0.2, art);
  await tippe(page, S[0] + 0.2, S[1] - 0.3, art);
  await tippe(page, Q[0] + 0.3, Q[1], art);
  let o = await objekte(page);
  expect(o).toHaveLength(3);
  let v = await winkelWert(page, o[2]);
  expect(v.wert).toBeCloseTo(37, 9);   // Koordinaten werden nicht gerundet
  expect(v.text).toBe('α = 37,0°');
  // zwei Linien antippen (nicht an den Mitten): Scheitel = Schnittpunkt
  await tippe(page, S[0] + 22, S[1], art);
  await tippe(page, S[0] + 9 * Math.cos(w), S[1] - 9 * Math.sin(w), art);
  o = await objekte(page);
  expect(o).toHaveLength(4);
  expect(nah(o[3].scheitel[0], S[0], 1e-3) && nah(o[3].scheitel[1], S[1], 1e-3)).toBe(true);
  v = await winkelWert(page, o[3]);
  expect(v.wert).toBeCloseTo(37, 6);
  expect(v.text).toBe('β = 37,0°');
  expect(fehler).toEqual([]);
});

test('Esc verwirft die begonnene Strecke, das Werkzeug bleibt', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tastatur nur am Rechner');
  const [cx, cy] = await bereit(page);
  await waehle(page, 'strecke');
  await tippe(page, cx - 10, cy, 'maus');
  await page.keyboard.press('Escape');
  expect(await zustand(page, (m) => m.zustand.werkzeug)).toBe('strecke');
  await tippe(page, cx + 10, cy, 'maus');
  expect(await objekte(page), 'nach Esc ist der zweite Tipp ein neuer Anfang').toHaveLength(0);
  await tippe(page, cx + 10, cy + 10, 'maus');
  const o = await objekte(page);
  expect(o).toHaveLength(1);
  gleich(o[0].von, [cx + 10, cy]);
});

test('Punkt auf dem Schnittpunkt zweier Strecken liegt exakt dort', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const [cx, cy] = await bereit(page);
  const art = isMobile ? 'finger' : 'maus';
  await lege(page, [strecke('a', [cx - 20, cy - 7], [cx + 20, cy + 9.3]), strecke('b', [cx - 20, cy + 11], [cx + 20, cy - 13])]);
  // Schnittpunkt rechnerisch
  const x = await zustand(page, (m) => {
    const [a, b] = m.aktuelleSeite().objekte;
    const d1 = [a.bis[0] - a.von[0], a.bis[1] - a.von[1]], d2 = [b.bis[0] - b.von[0], b.bis[1] - b.von[1]];
    const kr = d1[0] * d2[1] - d1[1] * d2[0];
    const t = ((b.von[0] - a.von[0]) * d2[1] - (b.von[1] - a.von[1]) * d2[0]) / kr;
    return [a.von[0] + t * d1[0], a.von[1] + t * d1[1]];
  });
  await waehle(page, 'punkt');
  await tippe(page, x[0] + 0.5, x[1] - 0.4, art);
  const o = await objekte(page);
  expect(o).toHaveLength(3);
  expect(o[2].typ).toBe('punkt');
  expect(Math.abs(o[2].x - x[0])).toBeLessThanOrEqual(0.0005);
  expect(Math.abs(o[2].y - x[1])).toBeLessThanOrEqual(0.0005);
  expect(fehler).toEqual([]);
});
