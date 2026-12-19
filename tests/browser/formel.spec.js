// formel.spec.js – Formel-Werkzeug: Eingabe über Tippen und über die Knöpfe, Live-Vorschau, Übernehmen, Neuladen,
// Doppeltipp zum Bearbeiten, Rückgängig, Fehler, Dezimalkomma, Canvas nicht verunreinigt, hell und dunkel,
// Bildvergleich Canvas ↔ KaTeX-HTML und die Stick-Fassung (file://). Das Netz ist in allen Szenarien gesperrt
// (nur der eigene Testserver bzw. file:// antwortet).
// Stick: vorher node werkzeug/stick.mjs --schreiben (oder GEOTAFEL_STICK=/pfad/Geotafel.html); ohne das
// Formel-Werkzeug im Bündel wird der Stick-Teil übersprungen.
import { test, expect } from '@playwright/test';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { oeffne, ziehe, mitte, sammleFehler } from './hilfen.js';

const PORT = Number(process.env.GEOTAFEL_PORT) || 8741;
const EIGEN = `http://127.0.0.1:${PORT}/`;
const STICK = process.env.GEOTAFEL_STICK || fileURLToPath(new URL('../../stick/Geotafel.html', import.meta.url));
const AUSGABE = fileURLToPath(new URL('./ausgabe/', import.meta.url));
const ABNAHME = '\\underline{Z} = R + j(X_L - X_C)';

// diese Szenarien prüfen die LaTeX-Schreibweise; die einfache Schreibweise (Vorgabe seit 1.6.0) prüft zeichnen-cad.spec.js
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('geotafel.formel.modus', 'latex'); } catch (e) { /* gesperrt */ } });
});

/// sperrt das Netz: nur der eigene Testserver antwortet; fremde Anfragen werden gezählt
async function netzSperren(page) {
  const fremd = [];
  await page.route('**/*', (r) => {
    const url = r.request().url();
    if (url.startsWith(EIGEN)) return r.continue();
    fremd.push(url);
    return r.abort();
  });
  return fremd;
}

/// führt fn(Module, arg) im Browser aus; Module: Pfad → Namensraum (Bündel der Stick-Fassung oder import())
async function imApp(page, fn, arg) {
  return page.evaluate(async ({ quelle, arg: a }) => {
    const M = async (p) => (window.geotafelModule ? window.geotafelModule[p] : import(new URL(p, document.baseURI).href));
    return (new Function('M', 'arg', `return (${quelle})(M, arg)`))(M, a);
  }, { quelle: fn.toString(), arg });
}

const objekte = (page) => imApp(page, async (M) => JSON.parse(JSON.stringify((await M('js/zustand.js')).aktuelleSeite().objekte)));
const setzeWerkzeug = (page, id) => imApp(page, async (M, w) => (await M('js/zustand.js')).setzeWerkzeug(w), id);

/// wartet, bis alle Formeln gemessen und gezeichnet sind
async function formelnFertig(page) {
  await imApp(page, async (M) => {
    const { k } = await M('js/app.js');
    await (await M('js/ansicht/zeichner-formel.js')).formelnBereit(k.seite().objekte);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/// Pixel mit Tinte im Kasten einer Formel auf der Inhaltsebene; dazu: toDataURL wirft nicht
async function tinte(page, id) {
  return imApp(page, async (M, oid) => {
    const { k } = await M('js/app.js');
    const { grenzen } = await M('js/modell/objekte.js');
    const o = k.seite().objekte.find((x) => x.id === oid) || k.seite().objekte.find((x) => x.typ === 'formel');
    if (!o) return { pixel: 0, png: false };
    const g = grenzen(o);
    const c = k.zeichner.ebenen.inhalt.canvas, d = k.zeichner.dpr;
    const [x0, y0] = k.kamera.zuSchirm(g[0], g[1]);
    const [x1, y1] = k.kamera.zuSchirm(g[2], g[3]);
    const bx = Math.max(0, Math.floor(x0 * d)), by = Math.max(0, Math.floor(y0 * d));
    const b = Math.max(1, Math.min(c.width - bx, Math.ceil((x1 - x0) * d))), h = Math.max(1, Math.min(c.height - by, Math.ceil((y1 - y0) * d)));
    const daten = c.getContext('2d').getImageData(bx, by, b, h).data;
    let pixel = 0, hell = 0;
    for (let i = 0; i < daten.length; i += 4) {
      if (daten[i + 3] > 128) { pixel++; hell += (daten[i] + daten[i + 1] + daten[i + 2]) / 3; }
    }
    let png = false;
    try { png = c.toDataURL('image/png').startsWith('data:image/png'); } catch (e) { png = 'Fehler: ' + e.name; }
    return { pixel, hell: pixel ? hell / pixel : 0, png, flaeche: b * h };
  }, id);
}

/// Tipp mit Maus, Finger oder Stift auf einen Fensterpunkt
const tippe = (page, p, art) => ziehe(page, [p], art);

const fenster = (page) => page.locator('.gt-formel');
const feld = (page) => page.locator('.gt-formel-feld');
const vorschau = (page) => page.locator('.gt-formel-vorschau');
const baustein = (page, name) => page.locator('.gt-formel').getByRole('button', { name, exact: true });

// MARK: Eingabe, Speichern, Bearbeiten

for (const art of ['maus', 'finger', 'stift']) {
  test(`Formel tippen (${art}): Vorschau, übernehmen, neu laden, Doppeltipp, Rückgängig`, async ({ page }) => {
    const fehler = sammleFehler(page);
    const fremd = await netzSperren(page);
    await oeffne(page, '?lang=de');
    await setzeWerkzeug(page, 'formel');
    const [cx, cy] = await mitte(page);
    await tippe(page, [cx - 80, cy], art);
    await expect(fenster(page)).toBeVisible();
    await expect(feld(page)).toBeFocused();
    await feld(page).pressSequentially(ABNAHME);
    // Vorschau: richtig gesetzt (Unterstrich, aufrechtes j, Indizes), kein Fehler
    await expect(vorschau(page).locator('.katex')).toHaveCount(1);
    await expect(vorschau(page).locator('.katex-error')).toHaveCount(0);
    await expect(vorschau(page).locator('.underline-line')).toHaveCount(1);
    expect(await vorschau(page).locator('.mathrm').allInnerTexts()).toContain('j');
    await expect(page.locator('.gt-formel-meldung')).toHaveText('');
    await baustein(page, 'Übernehmen').click();
    await expect(fenster(page)).toBeHidden();

    let liste = await objekte(page);
    expect(liste.length).toBe(1);
    const o = liste[0];
    expect(o.typ).toBe('formel');
    expect(o.latex).toBe(ABNAHME);
    expect(o.masse[0]).toBeGreaterThan(5);
    expect(o.masse[1]).toBeGreaterThan(0.9);
    await formelnFertig(page);
    const t1 = await tinte(page, o.id);
    expect(t1.png).toBe(true);
    expect(t1.pixel).toBeGreaterThan(t1.flaeche * 0.04);

    // Rückgängig ist ein Schritt, Wiederholen bringt sie zurück
    await imApp(page, async (M) => (await M('js/zustand.js')).rueckgaengig());
    expect((await objekte(page)).length).toBe(0);
    await imApp(page, async (M) => (await M('js/zustand.js')).wiederholen());
    expect((await objekte(page)).length).toBe(1);

    // Neuladen: noch da und gezeichnet
    await imApp(page, async (M) => (await M('js/speicher/autospeichern.js')).sofort());
    await page.reload();
    await page.waitForFunction(() => window.geotafelBereit === true);
    liste = await objekte(page);
    expect(liste.length).toBe(1);
    expect(liste[0].latex).toBe(ABNAHME);
    await formelnFertig(page);
    const t2 = await tinte(page, o.id);
    expect(t2.pixel).toBeGreaterThan(t1.pixel * 0.9);

    // Doppeltipp (Werkzeug Auswahl) öffnet die Formel wieder; Änderung ist ein Rückgängig-Schritt
    await setzeWerkzeug(page, 'auswahl');
    const mittePunkt = await imApp(page, async (M) => {
      const { k } = await M('js/app.js');
      const { grenzen } = await M('js/modell/objekte.js');
      const g = grenzen(k.seite().objekte[0]);
      const r = k.flaeche.getBoundingClientRect();
      const [sx, sy] = k.kamera.zuSchirm((g[0] + g[2]) / 2, (g[1] + g[3]) / 2);
      return [r.left + sx, r.top + sy];
    });
    await tippe(page, mittePunkt, art);
    await tippe(page, mittePunkt, art);
    await expect(fenster(page)).toBeVisible();
    await expect(feld(page)).toHaveValue(ABNAHME);
    await feld(page).press('End');
    await feld(page).pressSequentially(' + 1');
    await feld(page).press('Enter');
    await expect(fenster(page)).toBeHidden();
    expect((await objekte(page))[0].latex).toBe(ABNAHME + ' + 1');
    await imApp(page, async (M) => (await M('js/zustand.js')).rueckgaengig());
    expect((await objekte(page))[0].latex).toBe(ABNAHME);

    expect(fremd).toEqual([]);
    expect(fehler).toEqual([]);
  });
}

test('Formel über die Knöpfe: Bruch, Tab, griechisch, Dach, Unterstrich, Vektor', async ({ page }, info) => {
  const fehler = sammleFehler(page);
  const fremd = await netzSperren(page);
  await oeffne(page, '?lang=de');
  await page.keyboard.press('f');      // Taste F wählt das Werkzeug
  expect(await imApp(page, async (M) => (await M('js/zustand.js')).zustand.werkzeug)).toBe('formel');
  const [cx, cy] = await mitte(page);
  const art = info.project.name === 'mac' ? 'maus' : (info.project.name === 'safari' ? 'stift' : 'finger');
  await tippe(page, [cx - 100, cy - 40], art);
  await expect(fenster(page)).toBeVisible();

  await baustein(page, 'Bruch').click();
  await expect(feld(page)).toHaveValue('\\frac{}{}');
  expect(await feld(page).evaluate((f) => f.selectionStart)).toBe(6);
  await expect(vorschau(page).locator('.mfrac')).toHaveCount(1);
  await feld(page).pressSequentially('U');
  await feld(page).press('Tab');
  expect(await feld(page).evaluate((f) => f.selectionStart)).toBe(9);
  await baustein(page, 'Scheitelwert').click();
  await feld(page).pressSequentially('i');
  await expect(feld(page)).toHaveValue('\\frac{U}{\\hat{i}}');
  // Tab führt aus den Klammern heraus
  await feld(page).press('Tab');
  await feld(page).press('Tab');
  expect(await feld(page).evaluate((f) => f.selectionStart)).toBe(17);
  await baustein(page, 'Mal').click();
  await baustein(page, 'Griechisch').click();
  await expect(page.locator('.gt-formel-griechisch')).toBeVisible();
  await page.locator('.gt-formel-griechisch').getByRole('button', { name: 'φ (\\varphi)', exact: true }).click();
  await baustein(page, 'Komplex').click();
  await feld(page).pressSequentially('Z');
  await feld(page).press('Tab');
  await baustein(page, 'Vektor').click();
  await feld(page).pressSequentially('F');
  await feld(page).press('Tab');
  await baustein(page, 'Entspricht').click();
  await baustein(page, 'Ohm').click();
  await expect(feld(page)).toHaveValue('\\frac{U}{\\hat{i}}\\cdot\\varphi\\underline{Z}\\vec{F}\\entspricht\\Omega');
  await expect(vorschau(page).locator('.katex-error')).toHaveCount(0);
  await expect(vorschau(page).locator('.underline-line')).toHaveCount(1);
  // der Vektorpfeil (SVG von KaTeX) ist in der Vorschau sichtbar gefüllt
  expect(await vorschau(page).locator('svg path').first().evaluate((p) => getComputedStyle(p).fill)).not.toBe('none');
  mkdirSync(AUSGABE, { recursive: true });
  await page.screenshot({ path: `${AUSGABE}formel-eingabe-${info.project.name}.png` });
  await baustein(page, 'Übernehmen').click();
  const liste = await objekte(page);
  expect(liste.length).toBe(1);
  expect(liste[0].latex).toBe('\\frac{U}{\\hat{i}}\\cdot\\varphi\\underline{Z}\\vec{F}\\entspricht\\Omega');
  await formelnFertig(page);
  const t = await tinte(page, liste[0].id);
  expect(t.png).toBe(true);
  expect(t.pixel).toBeGreaterThan(50);
  expect(fremd).toEqual([]);
  expect(fehler).toEqual([]);
});

test('Formel: unvollständige Eingabe – freundliche Meldung, Übernahme mit roter Markierung', async ({ page }) => {
  const fehler = sammleFehler(page);
  await netzSperren(page);
  await oeffne(page, '?lang=de');
  await setzeWerkzeug(page, 'formel');
  const [cx, cy] = await mitte(page);
  await tippe(page, [cx, cy], 'maus');
  await feld(page).pressSequentially('\\frac{a');
  await expect(page.locator('.gt-formel-meldung')).toContainText('Es fehlt eine schließende Klammer');
  await expect(page.locator('.gt-formel-meldung')).toContainText('rot markiert');
  await baustein(page, 'Übernehmen').click();
  expect((await objekte(page)).length).toBe(1);
  await formelnFertig(page);
  const rot = await imApp(page, async (M) => {
    const { k } = await M('js/app.js');
    const z = await M('js/ansicht/zeichner-formel.js');
    return !!z.formelListe(k.seite().objekte[0].latex).fehler;
  });
  expect(rot).toBe(true);
  // Französisch: die Meldung ist übersetzt
  await imApp(page, async (M) => (await M('js/i18n.js')).setzeSprache('fr'));
  await tippe(page, [cx - 200, cy + 100], 'maus');
  await feld(page).pressSequentially('x^');
  await expect(page.locator('.gt-formel-meldung')).toContainText('il manque l’exposant');
  await page.keyboard.press('Escape');
  await expect(fenster(page)).toBeHidden();
  expect((await objekte(page)).length).toBe(1);
  expect(fehler).toEqual([]);
});

test('Formel: Dezimalkomma ohne Abstand, Einheit aufrecht', async ({ page }) => {
  await netzSperren(page);
  await oeffne(page, '?lang=de');
  await setzeWerkzeug(page, 'formel');
  const [cx, cy] = await mitte(page);
  await tippe(page, [cx, cy], 'maus');
  await feld(page).pressSequentially('I = 2,5 mA');
  await expect(vorschau(page).locator('.katex')).toHaveCount(1);
  // ein Komma als Satzzeichen ist ein .mpunct mit Abstand danach; {,} steckt in einem .mord ohne Abstand
  const freiesKomma = () => vorschau(page).evaluate((v) => [...v.querySelectorAll('.mpunct')].filter((p) => !p.parentElement.classList.contains('mord')).length);
  expect(await freiesKomma()).toBe(0);
  expect(await vorschau(page).locator('.mpunct').count()).toBe(1);
  expect(await vorschau(page).locator('.mathrm').allInnerTexts()).toContain('mA');
  // zum Vergleich: mit Leerzeichen bleibt es ein Satzzeichen
  await feld(page).fill('');
  await feld(page).pressSequentially('a, b');
  await expect(vorschau(page).locator('.mpunct')).toHaveCount(1);
  expect(await freiesKomma()).toBe(1);
});

// MARK: hell und dunkel, Export ohne Verunreinigung

for (const [name, suche] of [['hell', '?lang=de&tafel=weiss&thema=hell'], ['dunkel', '?lang=de&tafel=schwarz&thema=dunkel'], ['kreide', '?lang=de&tafel=kreide&thema=dunkel']]) {
  test(`Formel ${name}: lesbar auf der Tafel und im PNG (toDataURL ohne SecurityError)`, async ({ page }, info) => {
    const fehler = sammleFehler(page);
    const fremd = await netzSperren(page);
    await oeffne(page, suche);
    await imApp(page, async (M, latex) => {
      const { k } = await M('js/app.js');
      const z = await M('js/ansicht/zeichner-formel.js');
      const liste = await z.formelBereit(latex);
      k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'abnahme', typ: 'formel', x: 20, y: 30, latex, groesse: 12, masse: [liste.b, liste.h], stil: { farbe: 'tinte' } } });
      k.ansicht.einpassen();
    }, ABNAHME);
    await formelnFertig(page);
    const t = await tinte(page, 'abnahme');
    expect(t.png).toBe(true);
    expect(t.pixel).toBeGreaterThan(t.flaeche * 0.04);
    // Tinte hebt sich vom Grund ab: dunkle Schrift auf hell, helle auf dunkel
    if (name === 'hell') expect(t.hell).toBeLessThan(90); else expect(t.hell).toBeGreaterThan(170);
    // Export: ganze Seite in eine eigene Canvas (wie PNG-Export), toDataURL darf nicht werfen
    const exp = await imApp(page, async (M) => {
      const { k } = await M('js/app.js');
      const { zeichneSeite } = await M('js/ansicht/zeichner.js');
      const c = document.createElement('canvas');
      c.width = 1600; c.height = 900;
      zeichneSeite(c.getContext('2d'), k.seite(), 1600, 900, { export: true, raster: false });
      try { return c.toDataURL('image/png').length; } catch (e) { return 'Fehler: ' + e.name; }
    });
    expect(typeof exp).toBe('number');
    expect(exp).toBeGreaterThan(3000);
    mkdirSync(AUSGABE, { recursive: true });
    await page.screenshot({ path: `${AUSGABE}formel-${name}-${info.project.name}.png` });
    expect(fremd).toEqual([]);
    expect(fehler).toEqual([]);
  });
}

// MARK: Bildvergleich Canvas ↔ KaTeX-HTML

test('Formel: Bildvergleich Canvas gegen KaTeX-HTML', async ({ page }, info) => {
  test.skip(!['mac', 'safari'].includes(info.project.name), 'nur mac und safari');
  await netzSperren(page);
  await oeffne(page, '?lang=de');
  const ergebnisse = {};
  for (const latex of [ABNAHME, '\\hat{u} = \\sqrt{2} \\cdot U = \\frac{325 V}{\\sqrt{x_1^2 + \\vec{F}}}']) {
    const G = 48;
    // 1) KaTeX-HTML auf weißem Grund
    const kasten = await imApp(page, async (M, { latex: l, G: g }) => {
      const fs = await M('js/kern/formelsatz.js');
      const z = await M('js/ansicht/zeichner-formel.js');
      const katex = await fs.ladeKatex();
      const liste = await z.formelBereit(l);
      const buehne = document.createElement('div');
      buehne.id = 'buehne';
      buehne.style.cssText = 'position:fixed;left:0;top:0;width:1400px;height:400px;background:#fff;z-index:99999;';
      const h = document.createElement('div');
      h.style.cssText = `position:absolute;left:40px;top:40px;font-size:${g / 1.21}px;color:#000;white-space:nowrap;line-height:normal;font-family:serif;`;
      katex.render(fs.vorbereiteLatex(l), h, fs.katexOptionen());
      buehne.appendChild(h);
      document.body.appendChild(buehne);
      // Ursprung der Zeichenliste: aus der Lage des ersten Glyphen in der HTML-Ausgabe
      const erster = liste.teile.find((t) => t.a === 't');
      const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      let knoten = null;
      for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.replace(/\u200b/g, '') === erster.t) { knoten = n; break; }
      const r = document.createRange();
      r.selectNodeContents(knoten);
      const rr = r.getBoundingClientRect();
      return { b: liste.b * g, h: liste.h * g, x0: rr.left - erster.r[0] * g, y0: rr.top - erster.r[1] * g };
    }, { latex, G });
    const clip = { x: Math.floor(kasten.x0) - 6, y: Math.floor(kasten.y0) - 6, width: Math.ceil(kasten.b) + 12, height: Math.ceil(kasten.h) + 12 };
    const html = (await page.screenshot({ clip })).toString('base64');
    // 2) dieselbe Formel als Zeichenliste auf einer Canvas an derselben Stelle
    await imApp(page, async (M, { latex: l, G: g, x0, y0 }) => {
      const z = await M('js/ansicht/zeichner-formel.js');
      const liste = await z.formelBereit(l);
      const buehne = document.getElementById('buehne');
      buehne.textContent = '';
      const c = document.createElement('canvas');
      const d = window.devicePixelRatio || 1;
      c.width = 1400 * d; c.height = 400 * d;
      c.style.cssText = 'position:absolute;left:0;top:0;width:1400px;height:400px;';
      const ctx = c.getContext('2d');
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.translate(x0, y0);
      ctx.scale(g / 100, g / 100);
      z.spieleAb(ctx, liste, '#000000', 100);
      buehne.appendChild(c);
    }, { latex, G, x0: kasten.x0, y0: kasten.y0 });
    const leinwand = (await page.screenshot({ clip })).toString('base64');
    // 3) vergleichen (im Browser: beide PNG laden und Pixel vergleichen)
    const v = await page.evaluate(async ([a, b]) => {
      const lade = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + s; });
      const [ia, ib] = await Promise.all([lade(a), lade(b)]);
      const w = ia.width, h = ia.height;
      const pix = (img) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h).data; };
      const pa = pix(ia), pb = pix(ib);
      const grau = (p, i) => (p[i] + p[i + 1] + p[i + 2]) / 3;
      let summe = 0, stark = 0, tintA = 0, tintB = 0, beide = 0, eine = 0;
      for (let i = 0; i < pa.length; i += 4) {
        const ga = grau(pa, i), gb = grau(pb, i);
        const d = Math.abs(ga - gb);
        summe += d;
        if (d > 128) stark++;
        const ta = ga < 128, tb = gb < 128;
        if (ta) tintA++;
        if (tb) tintB++;
        if (ta && tb) beide++; else if (ta || tb) eine++;
      }
      // beste Verschiebung (±2 Gerätepixel) für die Übereinstimmung der Tinte
      let besteIoU = 0, besteV = [0, 0];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        let s = 0, u = 0;
        for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
          const i = (y * w + x) * 4, j = ((y + dy) * w + x + dx) * 4;
          const ta = grau(pa, i) < 128, tb = grau(pb, j) < 128;
          if (ta && tb) s++; if (ta || tb) u++;
        }
        const iou = u ? s / u : 1;
        if (iou > besteIoU) { besteIoU = iou; besteV = [dx, dy]; }
      }
      const n = pa.length / 4;
      return {
        breite: w, hoehe: h, mittlereAbweichung: +(summe / n).toFixed(2), starkAnteil: +(100 * stark / n).toFixed(2),
        tinteHtml: tintA, tinteCanvas: tintB, iou: +(beide / Math.max(1, beide + eine)).toFixed(3),
        iouVerschoben: +besteIoU.toFixed(3), verschiebung: besteV,
      };
    }, [html, leinwand]);
    await page.evaluate(() => document.getElementById('buehne').remove());
    ergebnisse[latex] = v;
    mkdirSync(AUSGABE, { recursive: true });
    const n = Object.keys(ergebnisse).length;
    writeFileSync(`${AUSGABE}formel-vergleich-${info.project.name}-${n}-html.png`, Buffer.from(html, 'base64'));
    writeFileSync(`${AUSGABE}formel-vergleich-${info.project.name}-${n}-canvas.png`, Buffer.from(leinwand, 'base64'));
    console.log(`Bildvergleich ${info.project.name} ${n}: ${JSON.stringify(v)}`);
    expect(v.iou).toBeGreaterThan(0.8);
    expect(Math.abs(v.tinteCanvas - v.tinteHtml) / v.tinteHtml).toBeLessThan(0.15);
  }
  info.annotations.push({ type: 'bildvergleich', description: JSON.stringify(ergebnisse) });
});

// MARK: Stick-Fassung (file://)

test('Stick: Formel gesetzt, gezeichnet und exportierbar über file://', async ({ page }, info) => {
  test.skip(!['mac', 'safari'].includes(info.project.name), 'nur mac und safari');
  test.skip(!existsSync(STICK) || !readFileSync(STICK, 'utf8').includes('js/werkzeuge/formel.js'), 'Stick-Fassung ohne Formel-Werkzeug');
  const fehler = sammleFehler(page);
  const fremd = [];
  await page.route(/^https?:/, (r) => { fremd.push(r.request().url()); return r.abort(); });
  await page.goto(pathToFileURL(STICK).href + '?lang=de&tafel=schwarz');
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(page.url().startsWith('file:')).toBe(true);
  await setzeWerkzeug(page, 'formel');
  const [cx, cy] = await mitte(page);
  await tippe(page, [cx - 100, cy], info.project.name === 'safari' ? 'stift' : 'maus');
  await feld(page).pressSequentially(ABNAHME);
  await expect(vorschau(page).locator('.underline-line')).toHaveCount(1);
  await baustein(page, 'Übernehmen').click();
  await formelnFertig(page);
  const t = await tinte(page, null);
  expect(t.png).toBe(true);
  expect(t.pixel).toBeGreaterThan(t.flaeche * 0.04);
  expect(t.hell).toBeGreaterThan(170);
  // die KaTeX-Schriften sind wirklich geladen (eingebettet), nicht ersetzt
  const schriften = await page.evaluate(() => [...document.fonts].filter((f) => /KaTeX_(Math|Main)/.test(f.family) && f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
  expect(schriften).toContain('KaTeX_Math');
  expect(schriften).toContain('KaTeX_Main');
  mkdirSync(AUSGABE, { recursive: true });
  await page.screenshot({ path: `${AUSGABE}formel-stick-${info.project.name}.png` });
  expect(fremd).toEqual([]);
  expect(fehler).toEqual([]);
});

// MARK: Geisterklick nach echtem Touch

test('Formel: echter Tipp öffnet das Fenster, der nachgeschickte Klick fügt keinen Baustein ein', async ({ page }, info) => {
  test.skip(!['iphone', 'display4k'].includes(info.project.name), 'nur Touch-Projekte iphone und display4k');
  const fehler = sammleFehler(page);
  await netzSperren(page);
  await oeffne(page, '?lang=de');
  await setzeWerkzeug(page, 'formel');
  const r = await page.evaluate(() => { const b = document.getElementById('flaeche').getBoundingClientRect(); return { x: b.left, y: b.top, b: b.width, h: b.height }; });
  // 15 Stellen (5 × 3) im freien Teil der Tafel, auch dort, wo das Fenster aufgeht
  const stellen = [];
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 5; i++) stellen.push([r.x + r.b * (0.1 + 0.2 * i), r.y + 110 + (r.h - 360) * (j / 2)]);
  }
  const befunde = [];
  for (const [x, y] of stellen) {
    await page.touchscreen.tap(x, y);
    await expect(fenster(page)).toBeVisible();
    await page.waitForTimeout(450);        // der Geisterklick kommt kurz nach dem Tipp
    const wert = await feld(page).inputValue();
    if (wert !== '') befunde.push(`${Math.round(x)}|${Math.round(y)}: ${wert}`);
    await feld(page).press('Escape');
    await expect(fenster(page)).toBeHidden();
  }
  expect(befunde).toEqual([]);
  expect((await objekte(page)).length).toBe(0);
  // ein echter Tipp auf einen Knopf wirkt weiterhin (auch gleich nach dem Öffnen)
  await page.touchscreen.tap(stellen[0][0], stellen[0][1]);
  await expect(fenster(page)).toBeVisible();
  await page.waitForTimeout(450);
  const k = await baustein(page, 'Bruch').boundingBox();
  await page.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
  await expect(feld(page)).toHaveValue('\\frac{}{}');
  expect(fehler).toEqual([]);
});
