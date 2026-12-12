// rechner.spec.js – Rechner (F11) mit echten Eingaben: Taste N, Tastatur und Tastenfeld, Abnahme
// (230∠0°)/(100+j·100) = 1,626∠−45° (1,15 − j·1,15), Winkelmaß, Formen, Bruch, Ans, Verlauf, Auf die Tafel
// (Formel-Objekt, ein Rückgängig-Schritt, gezeichnet, nach Neuladen noch da), Kopieren, Übernahme in ein Eingabefeld
// des Zeigers, Trainer-Knopf (neuer Tab), Sprachen, Bildschirmfotos hell und dunkel. Das Netz ist gesperrt.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { oeffne, sammleFehler, objekte } from './hilfen.js';
import { fotoOrdner } from './fotos.js';

const PORT = Number(process.env.GEOTAFEL_PORT) || 8741;
const EIGEN = `http://127.0.0.1:${PORT}/`;
const FOTOS = fotoOrdner('rechner');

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

async function foto(page, name) {
  mkdirSync(FOTOS, { recursive: true });
  await page.screenshot({ path: `${FOTOS}/${name}.png` });
}

const rechner = (page) => page.locator('.fenster-rechner');
const eingabe = (page) => page.locator('.rechner-eingabe');
const haupt = (page) => page.locator('.rechner-haupt');
const neben = (page) => page.locator('.rechner-neben');
const taste = (page, id) => page.locator(`.rechner-taste[data-taste="${id}"]`);
const aktion = (page, name) => page.locator(`.rechner-aktion[data-name="${name}"]`);

const imApp = (page, fn, arg) => page.evaluate(async ({ quelle, arg: a }) => {
  const M = (p) => import(new URL(p, document.baseURI).href);
  return (new Function('M', 'arg', `return (${quelle})(M, arg)`))(M, a);
}, { quelle: fn.toString(), arg });

/// öffnet den Rechner über seine Taste N (wie am Gerät)
async function oeffneRechner(page, isMobile, ueberApi = false) {
  if (isMobile || ueberApi) await imApp(page, async (M) => (await M('js/panels/rechner.js')).rechnerFenster().oeffnen());
  else await page.keyboard.press('n');
  await expect(rechner(page)).toBeVisible();
}

/// tippt Tasten des Tastenfelds der Reihe nach
async function tasten(page, ids) {
  for (const id of ids) await taste(page, id).click();
}

async function stelle(page, name, wert) {
  await page.locator(`.rechner-segment .segment-knopf[data-name="${name}"][data-wert="${wert}"]`).click();
}

test('Rechner: Taste N, Abnahme (230∠0°)/(100+j·100) per Tastatur, Formen und Stellen', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const fremd = await netzSperren(page);
  await oeffne(page, '?lang=de');
  expect(await page.evaluate(() => !!document.querySelector('.fenster-rechner:not([hidden])'))).toBe(false);
  await oeffneRechner(page, isMobile);
  await expect(eingabe(page)).toBeFocused();
  // Taste N schaltet um (Fokus im Fenster: die Kürzel der Tafel ruhen in Eingabefeldern, das Fenster schließt mit Esc)
  await eingabe(page).pressSequentially('230∠0°/(100+j·100)');
  await page.keyboard.press('Enter');
  // Voreinstellung: Komponentenform, Polarform daneben, automatisch 10 gültige Stellen
  await expect(haupt(page)).toHaveText('1,15 − j·1,15');
  await expect(neben(page)).toHaveText('(1,626345597∠−45°)');
  // Stellen 3 und Polarform → genau die Abnahmeschreibweise
  await page.locator('.rechner-stellen-wahl').selectOption('3');
  await stelle(page, 'form', 'polar');
  await expect(haupt(page)).toHaveText('1,626∠−45°');
  await expect(neben(page)).toHaveText('(1,15 − j·1,15)');
  // Wert stimmt auch ohne Rundung
  const z = await imApp(page, async (M) => {
    const R = await M('js/kern/rechner.js');
    const w = R.rechne('(230∠0°)/(100+j·100)').wert;
    return { re: w.re, im: w.im, betrag: w.betrag, winkel: w.winkelGrad };
  });
  expect(z.re).toBeCloseTo(1.15, 12);
  expect(z.im).toBeCloseTo(-1.15, 12);
  expect(z.betrag).toBeCloseTo(1.6263455967, 9);
  expect(z.winkel).toBeCloseTo(-45, 10);
  // Rechnung als Fehler: Syntax und Math
  await eingabe(page).fill('2+×3');
  await page.keyboard.press('Enter');
  await expect(page.locator('.rechner-fehler')).toContainText('Syntaxfehler');
  await eingabe(page).fill('1/0');
  await page.keyboard.press('Enter');
  await expect(page.locator('.rechner-fehler')).toContainText('Math-Fehler');
  expect(fremd).toEqual([]);
  expect(fehler).toEqual([]);
});

test('Rechner: Taste N öffnet und schließt, Esc schließt', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tastatur nur am Rechner');
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await page.locator('#flaeche').hover();
  await page.keyboard.press('n');
  await expect(rechner(page)).toBeVisible();
  const def = await imApp(page, async (M) => { const a = (await M('js/werkzeuge/register.js')).aktion('rechner'); return a && { gruppe: a.gruppe, taste: a.taste }; });
  expect(def).toEqual({ gruppe: 'darstellen', taste: 'N' });
  await page.keyboard.press('Escape');
  await expect(rechner(page)).toBeHidden();
  await page.locator('#flaeche').hover();
  await page.keyboard.press('n');
  await expect(rechner(page)).toBeVisible();
  // in einem Eingabefeld ruht das Kürzel: ein „n“ im Rechnungsfeld schaltet nichts um
  await eingabe(page).press('n');
  await expect(rechner(page)).toBeVisible();
  expect(fehler).toEqual([]);
});

test('Rechner: Tastenfeld – Rangfolge, Funktionen, Ans, Löschen, Bruch', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  // 6÷2(1+2) = 1 wie am fx-991
  await tasten(page, ['z6', 'geteilt', 'z2', 'auf', 'z1', 'plus', 'z2', 'zu', 'gleich']);
  await expect(eingabe(page)).toHaveValue('6÷2(1+2)');
  await expect(haupt(page)).toHaveText('1');
  // nach dem Ergebnis: Operator hängt an Ans an, Zahl beginnt neu
  await tasten(page, ['plus', 'z5', 'gleich']);
  await expect(eingabe(page)).toHaveValue('Ans+5');
  await expect(haupt(page)).toHaveText('6');
  await tasten(page, ['z3', 'plus', 'z5', 'gleich']);
  await expect(eingabe(page)).toHaveValue('3+5');
  await expect(haupt(page)).toHaveText('8');
  await tasten(page, ['mal', 'z1', 'z0', 'gleich']);
  await expect(haupt(page)).toHaveText('80');
  // sin 30° = 0,5 (Grad), Löschen nimmt „sin(“ als Ganzes
  await tasten(page, ['alles', 'sin', 'z3', 'z0', 'zu', 'gleich']);
  await expect(haupt(page)).toHaveText('0,5');
  await tasten(page, ['alles', 'sin']);
  await expect(eingabe(page)).toHaveValue('sin(');
  await taste(page, 'loeschen').click();
  await expect(eingabe(page)).toHaveValue('');
  // Wurzel, Potenz, Quadrat, Kehrwert, Fakultät
  await tasten(page, ['wurzel', 'z8', 'zu', 'mal', 'wurzel', 'z2', 'zu', 'gleich']);
  await expect(haupt(page)).toHaveText('4');
  await tasten(page, ['alles', 'z2', 'potenz', 'z1', 'z0', 'gleich']);
  await expect(haupt(page)).toHaveText('1024');
  await tasten(page, ['alles', 'z5', 'fakultaet', 'gleich']);
  await expect(haupt(page)).toHaveText('120');
  await tasten(page, ['alles', 'z4', 'quadrat', 'gleich']);
  await expect(haupt(page)).toHaveText('16');
  await tasten(page, ['kehrwert', 'gleich']);
  await expect(eingabe(page)).toHaveValue('Ans⁻¹');
  await expect(haupt(page)).toHaveText('0,0625');
  // Bruchtaste setzt zwei Klammern, die Schreibmarke steht in der ersten
  await tasten(page, ['alles', 'bruch', 'z1', 'rechts', 'rechts', 'rechts', 'z4', 'gleich']);
  await expect(eingabe(page)).toHaveValue('(1)/(4)');
  await expect(haupt(page)).toHaveText('0,25');
  await stelle(page, 'bruch', 'bruch');
  await expect(haupt(page)).toHaveText('1/4');
  await expect(neben(page)).toHaveText('(0,25)');
  await stelle(page, 'bruch', 'dezimal');
  // Komma-Taste und Zehnerpotenz
  await tasten(page, ['alles', 'z2', 'komma', 'z5', 'exp', 'z3', 'gleich']);
  await expect(eingabe(page)).toHaveValue('2,5×10^3');
  await expect(haupt(page)).toHaveText('2500');
  // j und Polarwinkel
  await tasten(page, ['alles', 'z2', 'winkel', 'z9', 'z0', 'gleich']);
  await expect(haupt(page)).toHaveText('j·2');
  expect(fehler).toEqual([]);
});

test('Rechner: Winkelmaß Grad/Bogenmaß, Polarform, Ergebnis ziehbar', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  await eingabe(page).fill('cos(180)');
  await page.keyboard.press('Enter');
  await expect(haupt(page)).toHaveText('−1');
  await stelle(page, 'winkel', 'rad');
  // gleiche Rechnung im Bogenmaß: cos(180 rad) = −0,5984600690
  await expect(haupt(page)).toHaveText('−0,5984600691');
  await eingabe(page).fill('cos(π)');
  await page.keyboard.press('Enter');
  await expect(haupt(page)).toHaveText('−1');
  await eingabe(page).fill('2∠(π/2)');
  await page.keyboard.press('Enter');
  await expect(haupt(page)).toHaveText('j·2');
  await stelle(page, 'form', 'polar');
  await expect(haupt(page)).toHaveText('2∠1,570796327 rad');
  // Winkelmaß gewechselt: die Rechnung 2∠(π/2) gilt jetzt in Grad
  await stelle(page, 'winkel', 'grad');
  await expect(haupt(page)).toHaveText('2∠1,570796327°');
  await eingabe(page).fill('2∠(180/2)');
  await page.keyboard.press('Enter');
  await expect(haupt(page)).toHaveText('2∠90°');
  // das Ergebnis ist ziehbar
  expect(await haupt(page).getAttribute('draggable')).toBe('true');
  expect(fehler).toEqual([]);
});

test('Rechner: Verlauf holt Rechnung und Ergebnis zurück', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  for (const t of ['2+3', '10/4', '3^2']) { await eingabe(page).fill(t); await page.keyboard.press('Enter'); }
  await page.locator('.rechner-verlauf-kopf').click();
  const zeilen = page.locator('.rechner-verlauf-zeile');
  await expect(zeilen).toHaveCount(3);
  await expect(zeilen.nth(0)).toContainText('3^2');
  await expect(zeilen.nth(0)).toContainText('= 9');
  await expect(zeilen.nth(1)).toContainText('= 2,5');
  await zeilen.nth(2).locator('.rechner-verlauf-rechnung').click();
  await expect(eingabe(page)).toHaveValue('2+3');
  await eingabe(page).press('Enter');
  await expect(haupt(page)).toHaveText('5');
  // Ergebnis einer alten Zeile in die Rechnung einfügen
  await taste(page, 'alles').click();
  await zeilen.nth(3).locator('.rechner-verlauf-wert').click();
  await expect(eingabe(page)).toHaveValue('5');
  // Verlauf bleibt nach dem Neuladen
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem('geotafel.rechner')).verlauf.length);
  expect(n).toBe(4);
  // Verlauf löschen
  await oeffneRechner(page, isMobile);
  await page.locator('.rechner-verlauf-kopf').click();
  await page.locator('.rechner-verlauf-weg').click();
  await expect(page.locator('.rechner-verlauf-zeile')).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test('Rechner: Auf die Tafel – Formel-Objekt, ein Rückgängig-Schritt, gezeichnet, nach Neuladen noch da', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  const fremd = await netzSperren(page);
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  await aktion(page, 'tafel').click();
  await expect(page.locator('.meldung').last()).toContainText('Zuerst rechnen');
  await eingabe(page).fill('(230∠0°)/(100+j·100)');
  await page.keyboard.press('Enter');
  await page.locator('.rechner-stellen-wahl').selectOption('3');
  await stelle(page, 'form', 'polar');
  await aktion(page, 'tafel').click();
  await expect.poll(async () => (await objekte(page)).length).toBe(1);
  let liste = await objekte(page);
  const o = liste[0];
  expect(o.typ).toBe('formel');
  expect(o.latex).toContain('\\frac{230\\angle{0^{\\circ}}}{100 + \\mathrm{j} \\cdot 100}');
  expect(o.latex).toContain('1{,}626\\angle{-45^{\\circ}}');
  expect(o.latex).toContain('1{,}15 - \\mathrm{j}\\cdot 1{,}15');
  expect(o.masse[0]).toBeGreaterThan(5);
  expect(o.groesse).toBeGreaterThan(0);
  // gewählt, gezeichnet (Tinte im Kasten der Formel)
  const gewaehlt = await imApp(page, async (M) => Array.from((await M('js/zustand.js')).zustand.auswahl));
  expect(gewaehlt).toEqual([o.id]);
  const tinte = async () => imApp(page, async (M, oid) => {
    const { k } = await M('js/app.js');
    await (await M('js/ansicht/zeichner-formel.js')).formelnBereit(k.seite().objekte);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const { grenzen } = await M('js/modell/objekte.js');
    const ob = k.seite().objekte.find((x) => x.id === oid);
    const g = grenzen(ob);
    const c = k.zeichner.ebenen.inhalt.canvas, d = k.zeichner.dpr;
    const [x0, y0] = k.kamera.zuSchirm(g[0], g[1]);
    const [x1, y1] = k.kamera.zuSchirm(g[2], g[3]);
    const bx = Math.max(0, Math.floor(x0 * d)), by = Math.max(0, Math.floor(y0 * d));
    const b = Math.max(1, Math.min(c.width - bx, Math.ceil((x1 - x0) * d))), h = Math.max(1, Math.min(c.height - by, Math.ceil((y1 - y0) * d)));
    const daten = c.getContext('2d').getImageData(bx, by, b, h).data;
    let pixel = 0;
    for (let i = 3; i < daten.length; i += 4) if (daten[i] > 128) pixel++;
    return { pixel, flaeche: b * h, innen: x0 >= -2 && y0 >= -2 };
  }, o.id);
  const t1 = await tinte();
  expect(t1.pixel).toBeGreaterThan(t1.flaeche * 0.03);
  await foto(page, `tafel-${test.info().project.name}`);
  // eine zweite Rechnung landet darunter, nicht darüber
  await eingabe(page).fill('1/3+1/4');
  await page.keyboard.press('Enter');
  await stelle(page, 'bruch', 'bruch');
  await aktion(page, 'tafel').click();
  await expect.poll(async () => (await objekte(page)).length).toBe(2);
  liste = await objekte(page);
  expect(liste[1].y).toBeGreaterThan(liste[0].y + 3);
  expect(liste[1].latex).toContain('\\frac{1}{3} + \\frac{1}{4} = \\frac{7}{12} \\approx 0{,}583');
  // jede Übernahme ist ein Rückgängig-Schritt
  await imApp(page, async (M) => (await M('js/zustand.js')).rueckgaengig());
  expect((await objekte(page)).length).toBe(1);
  await imApp(page, async (M) => (await M('js/zustand.js')).wiederholen());
  expect((await objekte(page)).length).toBe(2);
  // Neuladen: noch da und gezeichnet
  await imApp(page, async (M) => (await M('js/speicher/autospeichern.js')).sofort());
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  liste = await objekte(page);
  expect(liste.length).toBe(2);
  expect(liste[0].latex).toBe(o.latex);
  const t2 = await tinte();
  expect(t2.pixel).toBeGreaterThan(t1.pixel * 0.9);
  expect(fremd).toEqual([]);
  expect(fehler).toEqual([]);
});

test('Rechner: Kopieren und Übernahme in ein Eingabefeld des Zeigers', async ({ page, context, isMobile, browserName }) => {
  const fehler = sammleFehler(page);
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: EIGEN.slice(0, -1) }).catch(() => {});
  await oeffne(page, '?lang=de');
  // Eingabefenster des Zeigers öffnen und ein Feld antippen
  await imApp(page, async (M) => {
    const { k } = await M('js/app.js');
    const z = await M('js/panels/zeiger-eingabe.js');
    z.oeffneZeigerEingabe(k, { zeiger: { name: 'U', groesse: 'spannung', betrag: NaN, winkel: 0, einheit: 'V' }, neu: true, sx: 200, sy: 300 });
  });
  const betrag = page.locator('.gt-zd-zahl[name="betrag"]');
  await expect(betrag).toBeVisible();
  await betrag.click();
  await oeffneRechner(page, isMobile, true);
  // reelles Ergebnis: Übernahme ohne Rückfrage, Dezimalkomma
  await eingabe(page).fill('1/4');
  await page.keyboard.press('Enter');
  await aktion(page, 'feld').click();
  await expect(betrag).toHaveValue('0,25');
  await expect(page.locator('.meldung').last()).toContainText('0,25');
  // komplexes Ergebnis: Auswahl des Werts (als Blatt am Handy klappt der Rechner nach der Übernahme zu)
  const wieder = async () => { if (!(await rechner(page).isVisible())) await oeffneRechner(page, isMobile, true); };
  await wieder();
  await eingabe(page).fill('(230∠0°)/(100+j·100)');
  await page.keyboard.press('Enter');
  await aktion(page, 'feld').click();
  const wahl = page.locator('.rechner-wahl');
  await expect(wahl).toBeVisible();
  await expect(wahl.locator('[data-wahl]')).toHaveCount(6);
  await wahl.locator('[data-wahl="betrag"]').click();
  await expect(wahl).toBeHidden();
  await expect(betrag).toHaveValue('1,626345597');
  const winkel = page.locator('.gt-zd-zahl[name="winkel"]');
  await winkel.click();
  await wieder();
  await aktion(page, 'feld').click();
  await page.locator('.rechner-wahl [data-wahl="winkel"]').click();
  await expect(winkel).toHaveValue('-45');
  // Kopieren: Meldung, in Chromium zusätzlich Inhalt der Zwischenablage
  await wieder();
  await aktion(page, 'kopieren').click();
  await page.locator('.rechner-wahl [data-wahl="re"]').click();
  await expect(page.locator('.meldung').last()).toContainText('Kopiert: 1,15');
  if (browserName === 'chromium') {
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1,15');
  }
  // ohne Eingabefeld: freundlicher Hinweis
  await imApp(page, async (M) => (await M('js/panels/zeiger-eingabe.js')).schliesseZeigerFenster());
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await aktion(page, 'feld').click();
  await expect(page.locator('.meldung').last()).toContainText('Zuerst ein Eingabefeld antippen');
  expect(fehler).toEqual([]);
});

test('Rechner: Trainer-Knopf öffnet fx-991 im Fenster „Meine Apps“', async ({ page, context, isMobile }) => {
  const fehler = sammleFehler(page);
  await context.route('https://temmchen.github.io/fx991/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>fx991</title>' }));
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  await aktion(page, 'trainer').click();
  await expect.poll(() => imApp(page, async (M) => (await M('js/panels/meine-apps.js')).appsZustand().app)).toBe('fx991');
  await expect(page.locator('.ma-rahmen')).toHaveAttribute('src', 'https://temmchen.github.io/fx991/');
  expect(fehler).toEqual([]);
});

test('Rechner: Sprachen und Bedienelemente (Beschriftungen, Zielgröße)', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=fr');
  await oeffneRechner(page, isMobile);
  await expect(page.locator('.fenster-rechner .fenster-titel')).toHaveText('Calculatrice');
  await expect(aktion(page, 'tafel')).toContainText('Sur le tableau');
  await eingabe(page).fill('1,5+1');
  await page.keyboard.press('Enter');
  await expect(haupt(page)).toHaveText('2,5');
  await imApp(page, async (M) => (await M('js/i18n.js')).setzeSprache('en'));
  await expect(page.locator('.fenster-rechner .fenster-titel')).toHaveText('Calculator');
  await expect(aktion(page, 'tafel')).toContainText('To the board');
  await expect(haupt(page)).toHaveText('2.5');
  await expect(taste(page, 'komma')).toHaveText('.');
  await imApp(page, async (M) => (await M('js/i18n.js')).setzeSprache('de'));
  await expect(haupt(page)).toHaveText('2,5');
  // alle Knöpfe haben einen Namen und mindestens die Zielgröße
  const knoepfe = await page.evaluate(() => {
    const ziel = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ziel')) || 48;
    const aus = [];
    for (const b of document.querySelectorAll('.fenster-rechner button, .fenster-rechner select')) {
      if (!b.getClientRects().length) continue;
      const r = b.getBoundingClientRect();
      const name = b.getAttribute('aria-label') || b.textContent.trim() || b.title;
      aus.push({ name, h: Math.round(r.height), b: Math.round(r.width), ziel });
    }
    return aus;
  });
  expect(knoepfe.length).toBeGreaterThan(40);
  for (const x of knoepfe) {
    expect(x.name, 'Name').toBeTruthy();
    expect(x.h, `Höhe ${x.name}`).toBeGreaterThanOrEqual(x.ziel - 1);
    expect(x.b, `Breite ${x.name}`).toBeGreaterThanOrEqual(36);
  }
  expect(fehler).toEqual([]);
});

test('Rechner: Bildschirmfotos hell und dunkel, nichts ragt über den Rand', async ({ page, isMobile }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await oeffneRechner(page, isMobile);
  await eingabe(page).fill('(230∠0°)/(100+j·100)');
  await page.keyboard.press('Enter');
  await page.locator('.rechner-stellen-wahl').selectOption('3');
  await stelle(page, 'form', 'polar');
  await foto(page, `rechner-oben-${test.info().project.name}`);
  await page.locator('.rechner-verlauf-kopf').click();
  for (const thema of ['hell', 'dunkel']) {
    await page.evaluate((th) => document.documentElement.setAttribute('data-thema', th), thema);
    await foto(page, `rechner-${thema}-${test.info().project.name}`);
    // innerhalb des Fensters nichts breiter als das Fenster
    const ueber = await page.evaluate(() => {
      const f = document.querySelector('.fenster-rechner .fenster-inhalt');
      const fb = f.getBoundingClientRect();
      const bad = [];
      for (const e of f.querySelectorAll('button, select, input, .rechner-haupt, .rechner-neben')) {
        if (!e.getClientRects().length) continue;
        const r = e.getBoundingClientRect();
        if (r.right > fb.right + 1 || r.left < fb.left - 1) bad.push((e.textContent || e.name || '').slice(0, 20));
      }
      return { bad, scrollB: f.scrollWidth - f.clientWidth };
    });
    expect(ueber.bad).toEqual([]);
    expect(ueber.scrollB).toBeLessThanOrEqual(1);
  }
  expect(fehler).toEqual([]);
});
