// zeichnen-cad.spec.js – Zeichnen wie im CAD: Start auf der grünen Punkttafel, Punktfang in jeder Vergrößerung,
// Polar-Eingabe (Länge und Winkel), regelmäßiges Vieleck, Winkel zeichnen, Schraffur, Symbolbibliothek
// (Elektrotechnik und Mechanik), Werkzeug Mechanik, Strich und Winkel an Geodreieck und Winkelmesser, zweites
// Geodreieck mit Parallelverschiebung, einfache Formeleingabe – jeweils ohne Konsolenfehler.
import { test, expect } from '@playwright/test';
import { oeffne, zustand, ort, objekte, zieheWelt, ziehe, sammleFehler } from './hilfen.js';

const app = (page, fn, arg) => page.evaluate(async ({ quelle, arg: a }) => {
  const b = new URL('js/', document.baseURI).href;
  const { k } = await import(b + 'app.js');
  return (new Function('k', 'arg', 'lade', `return (${quelle})(k, arg, lade)`))(k, a, (p) => import(b + p));
}, { quelle: fn.toString(), arg });
const werkzeug = (page, id) => app(page, (k, w) => k.setzeWerkzeug(w), id);
const stil = (page, id, teil) => app(page, (k, a) => k.setzeStil(a.id, a.teil), { id, teil });
async function tippe(page, x, y) {
  const [sx, sy] = await ort(page, x, y);
  await page.mouse.click(sx, sy);
}
const nah = (a, b, tol = 0.01) => expect(Math.abs(a - b)).toBeLessThan(tol);
const ohneIphone = (info) => test.skip(info.project.name === 'iphone', 'Bedienung mit Maus und Tastatur auf großer Fläche');

test('Start: grüne Tafel mit Punkten; der Fang trifft die Punkte in jeder Vergrößerung', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const s = await zustand(page, (m) => ({ tafel: m.aktuelleSeite().tafel, papier: m.aktuelleSeite().papier, e: [m.zustand.einstellungen.tafel, m.zustand.einstellungen.papier, m.zustand.einstellungen.rasterImmer] }));
  expect(s).toEqual({ tafel: 'kreide', papier: 'punkte', e: ['kreide', 'punkte', true] });
  await werkzeug(page, 'strecke');
  // normal und stark vergrößert: Anfang und Ende liegen genau auf Punkten (5 mm), auch weit neben einem Punkt begonnen
  await zieheWelt(page, [[31.9, 42.3], [63.2, 58.1]]);
  await app(page, (k) => { const c = k.kamera.zuSchirm(100, 100); k.kamera.zoome(4, c[0], c[1]); });
  await zieheWelt(page, [[96.6, 96.4], [108.3, 101.9]]);
  let o = await objekte(page);
  expect(o.map((x) => [x.von, x.bis])).toEqual([[[30, 40], [65, 60]], [[95, 95], [110, 100]]]);
  // abgeschaltet rastet der Punkt nur noch in der Nähe ein
  await app(page, (k) => k.setzeEinstellung('rasterImmer', false));
  await zieheWelt(page, [[97.5, 107.4], [107.6, 112.5]]);
  o = await objekte(page);
  expect(o[2].von[0] % 5 === 0 && o[2].von[1] % 5 === 0).toBe(false);
  expect(fehler).toEqual([]);
});

test('Start: jeder Start beginnt mit einer frischen grünen Punkttafel; die letzte Tafel bleibt erhalten', async ({ page }) => {
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  // Vorgabe eines neuen Geräts (nichts gemerkt): frische Tafel bei jedem Start
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(await zustand(page, (m) => m.zustand.einstellungen.startLeer)).toBe(true);
  // etwas zeichnen (auf weißem Karopapier), sichern, neu laden: leere grüne Tafel, die alte bleibt in „Meine Tafeln“
  await zustand(page, (m) => {
    const s = m.aktuelleSeite();
    s.tafel = 'weiss'; s.papier = 'karo5';
    m.fuehreAus({ art: 'hinzufuegen', seite: s.id, objekt: { id: 'a', typ: 'strecke', von: [20, 20], bis: [60, 20], stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } });
  });
  await app(page, async (k, a, lade) => { await (await lade('speicher/autospeichern.js')).sofort(); });
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  const s = await zustand(page, (m) => ({ tafel: m.aktuelleSeite().tafel, papier: m.aktuelleSeite().papier, n: m.aktuelleSeite().objekte.length }));
  expect(s).toEqual({ tafel: 'kreide', papier: 'punkte', n: 0 });
  const tafeln = await app(page, async (k, a, lade) => (await (await lade('speicher/indexeddb.js')).liste()).filter((e) => !e.geloescht).length);
  expect(tafeln).toBeGreaterThanOrEqual(1);
  // wer die Geotafel schon benutzt hat (gemerkte Einstellungen von 1.6.0/1.6.1), wird einmal umgestellt
  await page.evaluate(() => localStorage.setItem('geotafel.einstellungen', JSON.stringify({ startLeer: false, tafel: 'kreide', papier: 'punkte', tafelVorgabe: 2 })));
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(await zustand(page, (m) => m.zustand.einstellungen.startLeer)).toBe(true);
  // danach gilt wieder die eigene Wahl: abgeschaltet bleibt abgeschaltet
  await app(page, (k) => k.setzeEinstellung('startLeer', false));
  await page.reload();
  await page.waitForFunction(() => window.geotafelBereit === true);
  expect(await zustand(page, (m) => m.zustand.einstellungen.startLeer)).toBe(false);
  expect(fehler).toEqual([]);
});

test('Polar-Eingabe: Länge und Winkel eintippen (Strecke, Kette, Winkel ab der Strecke, Kreis, Vektor)', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'strecke');
  const zeile = page.locator('.gt-polar');
  await expect(zeile).toBeVisible();
  const L = page.locator('input[data-polar="laenge"]'), W = page.locator('input[data-polar="winkel"]');
  // erster Punkt per Tipp, dann 5 cm unter 30°
  await tippe(page, 40, 120);
  await L.fill('5');
  await W.fill('30');
  await W.press('Enter');
  let o = await objekte(page);
  expect(o.length).toBe(1);
  expect(o[0].von).toEqual([40, 120]);
  nah(o[0].bis[0], 40 + 50 * Math.cos(Math.PI / 6)); nah(o[0].bis[1], 120 - 25);
  // „6<90“ in einem Feld (wie @6<90): senkrecht nach oben
  await tippe(page, 100, 120);
  await L.fill('6<90');
  await L.press('Enter');
  o = await objekte(page);
  expect(o[1].von).toEqual([100, 120]);
  nah(o[1].bis[0], 100); nah(o[1].bis[1], 60);
  // nur die Länge festlegen: die Richtung folgt dem Zeiger
  await tippe(page, 150, 120);
  await L.fill('4');
  const [zx, zy] = await ort(page, 191, 79);
  await page.mouse.move(zx, zy);
  await page.mouse.click(zx, zy);
  o = await objekte(page);
  nah(Math.hypot(o[2].bis[0] - 150, o[2].bis[1] - 120), 40);
  // Ziffern einfach tippen: landen im Feld Länge, „<“ springt zum Winkel, Eingabe setzt
  await tippe(page, 200, 120);
  await page.keyboard.type('3<180');
  await page.keyboard.press('Enter');
  o = await objekte(page);
  expect(o.length).toBe(4);
  nah(o[3].bis[0], 170); nah(o[3].bis[1], 120);
  // Kreis: Radius eintippen
  await werkzeug(page, 'kreis');
  await tippe(page, 60, 60);
  await L.fill('2,5');
  await L.press('Enter');
  o = await objekte(page);
  expect(o[4].typ).toBe('kreis');
  nah(o[4].r, 25);
  // Vektor: Länge und Winkel getippt, ein Tipp setzt ihn
  await werkzeug(page, 'vektor');
  await L.fill('5');
  await W.fill('45');
  await tippe(page, 230, 60);
  o = await objekte(page);
  expect(o[5].typ).toBe('vektor');
  nah(o[5].bis[0], 230 + 50 * Math.SQRT1_2); nah(o[5].bis[1], 60 - 50 * Math.SQRT1_2);
  // Rückgängig nimmt genau einen Schritt zurück
  await page.keyboard.press('Escape');
  await app(page, (k) => k.rueckgaengig());
  expect((await objekte(page)).length).toBe(5);
  // andere Werkzeuge zeigen die Zeile nicht
  await werkzeug(page, 'stift');
  await expect(zeile).toBeHidden();
  expect(fehler).toEqual([]);
});

test('Regelmäßiges Vieleck, Winkel zeichnen und Schraffur', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  // Sechseck über den Umkreis: Mitte (60|80), Ecke (90|80)
  await werkzeug(page, 'vieleckn');
  await stil(page, 'vieleckn', { ecken: 6, bezug: 'umkreis' });
  await zieheWelt(page, [[60, 80], [90, 80]]);
  let o = await objekte(page);
  expect(o[0].typ).toBe('polygon');
  expect(o[0].geschlossen).toBe(true);
  expect(o[0].punkte.length).toBe(12);
  for (let i = 0; i < 6; i++) nah(Math.hypot(o[0].punkte[2 * i] - 60, o[0].punkte[2 * i + 1] - 80), 30, 0.001);
  // Siebzehneck über die Seite
  await stil(page, 'vieleckn', { ecken: 17, bezug: 'seite' });
  await zieheWelt(page, [[150, 150], [160, 150]]);
  o = await objekte(page);
  expect(o[1].punkte.length).toBe(34);
  nah(Math.hypot(o[1].punkte[2] - o[1].punkte[0], o[1].punkte[3] - o[1].punkte[1]), 10, 0.001);
  // Winkel zeichnen: Scheitel, erster Schenkel, dann 5 cm unter 40° zum ersten Schenkel
  await werkzeug(page, 'winkelzeichnen');
  await tippe(page, 200, 100);
  await tippe(page, 250, 100);
  await page.locator('input[data-polar="laenge"]').fill('5');
  await page.locator('input[data-polar="winkel"]').fill('40');
  await page.locator('input[data-polar="winkel"]').press('Enter');
  o = await objekte(page);
  const strecken = o.filter((x) => x.typ === 'strecke'), winkel = o.filter((x) => x.typ === 'winkel');
  expect(strecken.length).toBe(2);
  expect(winkel.length).toBe(1);
  const b = strecken[1].bis;
  nah(b[0], 200 + 50 * Math.cos(40 * Math.PI / 180), 0.01); nah(b[1], 100 - 50 * Math.sin(40 * Math.PI / 180), 0.01);
  const wert = await app(page, async (k, id, lade) => (await lade('modell/typen-geo.js')).winkelWert(k.seite().objekte.find((x) => x.id === id)), winkel[0].id);
  nah(wert, 40, 0.01);
  // Schraffur: Tipp in das Sechseck schraffiert es (ein Schritt), Winkel und Abstand aus den Optionen
  await werkzeug(page, 'schraffur');
  await stil(page, 'schraffur', { muster: 'linien', winkel: 30, abstand: 3 });
  await tippe(page, 60, 80);
  o = await objekte(page);
  expect(o[0].stil.schraffur).toBe('linien');
  expect(o[0].stil.schraffurWinkel).toBe(30);
  expect(o[0].stil.schraffurAbstand).toBe(3);
  // alle Muster lassen sich zeichnen
  for (const m of ['gegen', 'waagrecht', 'senkrecht', 'kreuz', 'karo', 'doppel', 'strich', 'ziegel', 'punkte']) {
    await stil(page, 'schraffur', { muster: m });
    await tippe(page, 60, 80);
    expect((await objekte(page))[0].stil.schraffur).toBe(m);
    await page.waitForTimeout(30);
  }
  await app(page, (k) => k.rueckgaengig());
  expect((await objekte(page))[0].stil.schraffur).toBe('ziegel');
  expect(fehler).toEqual([]);
});

test('Symbolbibliothek: Elektrotechnik und Mechanik wählen und setzen', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'schaltzeichen');
  await page.getByRole('button', { name: 'Alle Zeichen', exact: false }).filter({ visible: true }).first().click();
  const fen = page.locator('.fenster-symbolbib');
  await expect(fen).toBeVisible();
  expect(await fen.locator('.bib-seite:not([hidden]) .bib-kachel').count()).toBeGreaterThanOrEqual(81);
  // Suche
  await fen.locator('.bib-suche').fill('watt');
  const sichtbar = fen.locator('.bib-seite:not([hidden]) .bib-kachel:not([hidden])');
  expect(await sichtbar.count()).toBeGreaterThanOrEqual(2);
  await fen.locator('.bib-kachel[data-art="et:wattmeter"]').click();
  expect(await app(page, (k) => [k.zustand.werkzeug, k.stil('schaltzeichen', {}).schaltart])).toEqual(['schaltzeichen', 'wattmeter']);
  await fen.locator('.bib-suche').fill('');
  await app(page, (k) => k.melde('symbolbib', { bereich: 'et' }));       // Fenster schließen
  await expect(fen).toBeHidden();
  await tippe(page, 61, 79);
  // Batterie, Generator, Wechselspannungsquelle, Transistor (Größe 30 → 40, damit die Anschlüsse im Raster liegen)
  const liste = [['batterie', 20], ['generator', 20], ['wechselspannungsquelle', 20], ['npn', 30], ['wattmeterVier', 20], ['und', 20]];
  for (let i = 0; i < liste.length; i++) {
    await stil(page, 'schaltzeichen', { schaltart: liste[i][0], groesse: liste[i][1], richtung: 0 });
    await tippe(page, 100 + i * 45, 80);
  }
  let o = await objekte(page);
  expect(o.map((x) => x.art)).toEqual(['wattmeter', 'batterie', 'generator', 'wechselspannungsquelle', 'npn', 'wattmeterVier', 'und']);
  expect(o[0].x).toBe(60); expect(o[0].y).toBe(80);
  expect(o[4].groesse).toBe(40);
  // Mechanik aus der Bibliothek
  await app(page, (k) => k.melde('symbolbib', { bereich: 'mech', offen: true }));
  await expect(fen).toBeVisible();
  await fen.locator('.bib-kachel[data-art="mech:festlager"]').click();
  expect(await app(page, (k) => [k.zustand.werkzeug, k.stil('mechanik', {}).mechart])).toEqual(['mechanik', 'festlager']);
  await app(page, (k) => k.melde('symbolbib', { bereich: 'mech' }));
  await expect(fen).toBeHidden();
  expect(fehler).toEqual([]);
});

test('Mechanik: Lager, Balken, Kraft, Streckenlast und Moment; alles wird gezeichnet', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'mechanik');
  // Balken von (40|100) nach (160|100)
  await stil(page, 'mechanik', { mechart: 'balken' });
  await zieheWelt(page, [[40, 100], [160, 100]]);
  // Lager rasten an den Balkenenden ein
  await stil(page, 'mechanik', { mechart: 'festlager', groesse: 20, richtung: 0 });
  await tippe(page, 40.8, 100.9);
  await stil(page, 'mechanik', { mechart: 'loslager' });
  await tippe(page, 159.4, 99.2);
  // Kraft: 4 cm unter 270° (nach unten) an der Balkenmitte – mit der Polar-Eingabe
  await stil(page, 'mechanik', { mechart: 'kraft' });
  await tippe(page, 100, 60);
  await page.locator('input[data-polar="laenge"]').fill('4<270');
  await page.locator('input[data-polar="laenge"]').press('Enter');
  // Streckenlast und Moment
  await stil(page, 'mechanik', { mechart: 'streckenlast', hoehe: 12 });
  await zieheWelt(page, [[40, 100], [90, 100]]);
  await stil(page, 'mechanik', { mechart: 'momentRechts' });
  await tippe(page, 130, 100);
  let o = await objekte(page);
  expect(o.map((x) => x.typ + ':' + (x.art || ''))).toEqual(['mechanik:balken', 'schaltzeichen:festlager', 'schaltzeichen:loslager', 'vektor:', 'mechanik:streckenlast', 'schaltzeichen:momentRechts']);
  expect([o[1].x, o[1].y, o[2].x, o[2].y]).toEqual([40, 100, 160, 100]);
  expect(o[3].von).toEqual([100, 60]);
  nah(o[3].bis[0], 100); nah(o[3].bis[1], 100);
  expect(o[3].name).toBeTruthy();
  expect(o[4].hoehe).toBe(12);
  // alle übrigen Elemente von Punkt zu Punkt und alle Zeichen fester Größe lassen sich setzen und zeichnen
  const arten = await app(page, async (k, a, lade) => {
    const m = await lade('werkzeuge/mechanik.js');
    return { zug: m.MECH_ZUG, punkte: m.MECH_PUNKTE };
  });
  let n = 0;
  for (const a of arten.zug) {
    await stil(page, 'mechanik', { mechart: a });
    await zieheWelt(page, [[20 + (n % 6) * 40, 150 + Math.floor(n / 6) * 15], [50 + (n % 6) * 40, 150 + Math.floor(n / 6) * 15]]);
    n++;
  }
  expect((await objekte(page)).length).toBe(6 + arten.zug.length);
  await app(page, (k, liste) => {
    liste.forEach((a, i) => k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'mz' + i, typ: 'schaltzeichen', art: a, x: 20 + (i % 10) * 25, y: 20 + Math.floor(i / 10) * 25, groesse: 20, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } } }));
  }, arten.punkte);
  await page.waitForTimeout(150);
  // PDF-Ausgabe der ganzen Seite gelingt (alle Formen sind dort zeichenbar)
  const pdf = await app(page, async (k, a, lade) => {
    const m = await lade('export/pdf-zeichner.js');
    const erg = await m.pdfErzeugen(k, { format: 'passend', rand: 0, seitenzahl: false });
    return erg && erg.bytes && erg.bytes.length > 1000 ? (erg.gerastert.length ? JSON.stringify(erg.gerastert) : 'ok') : 'leer';
  });
  expect(pdf).toBe('ok');
  expect(fehler).toEqual([]);
});

test('Geodreieck und Winkelmesser: Strich und Winkel; zweites Geodreieck verschiebt parallel', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  const zelle = async (id, name) => page.evaluate(async ({ i, n }) => {
    const b = new URL('js/', document.baseURI).href;
    const { k } = await import(b + 'app.js');
    const { instrumentZustand } = await import(b + 'instrumente/basis.js');
    const { plattenTeile } = await import(b + 'instrumente/platte.js');
    const r = k.flaeche.getBoundingClientRect();
    const c = plattenTeile(i, instrumentZustand(i), k).zellen.find((q) => q.id === n);
    return c ? [r.left + c.x + c.b / 2, r.top + c.y + c.h / 2, c.aus] : null;
  }, { i: id, n: name });
  const setze = (id, felder) => app(page, (k, a) => { k.instrumente.schalte(a.id, true); k.instrumente.setze(a.id, a.felder); }, { id, felder });
  const klick = async (id, name) => { const c = await zelle(id, name); expect(c).not.toBeNull(); await page.mouse.click(c[0], c[1]); };

  // Strich: 6,5 cm vom Nullpunkt an der Hypotenuse entlang (Geodreieck um 30° gedreht)
  await setze('geodreieck', { x: 120, y: 110, winkel: 30, gesperrt: false, marke: null });
  await klick('geodreieck', 'strich');
  const feld = page.locator('form[role="dialog"] input');
  await feld.fill('6,5');
  await feld.press('Enter');
  let o = await objekte(page);
  expect(o.length).toBe(1);
  expect(o[0].von).toEqual([120, 110]);
  nah(o[0].bis[0], 120 + 65 * Math.cos(Math.PI / 6)); nah(o[0].bis[1], 110 - 65 * Math.sin(Math.PI / 6));
  // Winkel als Segment: Marke bei 50° → zwei Schenkel und der Winkel 50°, ein Rückgängig-Schritt
  await setze('geodreieck', { x: 120, y: 110, winkel: 0, marke: 50 });
  await klick('geodreieck', 'winkelsegment');
  o = await objekte(page);
  expect(o.slice(1).map((x) => x.typ)).toEqual(['strecke', 'strecke', 'winkel']);
  const wert = (id) => app(page, async (k, i, lade) => (await lade('modell/typen-geo.js')).winkelWert(k.seite().objekte.find((x) => x.id === i)), id);
  nah(await wert(o[3].id), 50, 0.001);
  expect(o[1].bis[1]).toBe(110);
  await app(page, (k) => k.rueckgaengig());
  expect((await objekte(page)).length).toBe(1);
  // gespiegelt zählt die Skala von der anderen Seite
  await setze('geodreieck', { gespiegelt: true, marke: 130 });
  await klick('geodreieck', 'winkelsegment');
  o = await objekte(page);
  nah(await wert(o[3].id), 50, 0.001);
  expect(o[1].bis[0]).toBeLessThan(120);
  await app(page, (k) => { k.instrumente.setze('geodreieck', { gespiegelt: false }); });
  // ohne Marke fragt der Knopf nach der Gradzahl: 35° eintippen → Segment mit 35°
  await setze('geodreieck', { marke: null });
  await klick('geodreieck', 'winkelsegment');
  await feld.fill('35');
  await feld.press('Enter');
  o = await objekte(page);
  expect(o.slice(4).map((x) => x.typ)).toEqual(['strecke', 'strecke', 'winkel']);
  nah(await wert(o[6].id), 35, 0.001);
  await app(page, (k) => k.rueckgaengig());
  // Knopf „2. Geodreieck“ am ersten holt das zweite dazu und legt es wieder weg
  await klick('geodreieck', 'zweites');
  expect(await app(page, (k) => k.instrumente.sichtbare().sort())).toEqual(['geodreieck', 'geodreieck2']);
  await klick('geodreieck', 'zweites');
  expect(await app(page, (k) => k.instrumente.sichtbare())).toEqual(['geodreieck']);
  await app(page, (k) => k.instrumente.schalte('geodreieck', false));
  // Geodreieck über die Werkzeugleiste einschalten, während die Hand gewählt ist: es wird auf „Strecke“ gewechselt,
  // damit sich an der Kante sofort ein Strich ziehen lässt; mit dem Stift bleibt der Stift
  await werkzeug(page, 'hand');
  await app(page, async (k, a, lade) => (await lade('werkzeuge/register.js')).aktion('geodreieck').ausfuehren(k));
  expect(await app(page, (k) => k.zustand.werkzeug)).toBe('strecke');
  await app(page, (k) => k.instrumente.schalte('geodreieck', false));
  await werkzeug(page, 'stift');
  await app(page, async (k, a, lade) => (await lade('werkzeuge/register.js')).aktion('geodreieck').ausfuehren(k));
  expect(await app(page, (k) => k.zustand.werkzeug)).toBe('stift');
  await app(page, (k) => k.instrumente.schalte('geodreieck', false));

  // Winkelmesser: ohne Marke fragt „Winkel“ nach der Gradzahl
  await setze('winkelmesser', { x: 200, y: 150, winkel: 0, voll: false, marke: null });
  await klick('winkelmesser', 'winkelsegment');
  await feld.fill('35');
  await feld.press('Enter');
  o = await objekte(page);
  expect(o.length).toBe(7);
  nah(await wert(o[6].id), 35, 0.001);
  expect(o[4].von).toEqual([200, 150]);
  await app(page, (k) => k.instrumente.schalte('winkelmesser', false));

  // Parallelverschiebung: das zweite Geodreieck liegt mit seiner Hypotenuse an der rechten Kathete des ersten
  const h = await app(page, async (k, a, lade) => (await lade('kern/instrument-geometrie.js')).geoMasse('normal').h);
  await setze('geodreieck', { x: 150, y: 150, winkel: 20, gesperrt: false, marke: null });
  // rechte Kathete des ersten (lokal von (0|−h) nach (h|0)); das zweite um 180° dazu gedreht, Nullpunkt auf ihrer Mitte
  const lageZwei = await app(page, async (k, hh, lade) => {
    const { zuWelt } = await lade('instrumente/basis.js');
    const z = k.instrumente.zustand('geodreieck');
    const m = zuWelt(z, hh / 2, -hh / 2);
    return { x: m[0], y: m[1], winkel: z.winkel - 45 + 180 };
  }, h);
  await setze('geodreieck2', { ...lageZwei, gesperrt: true, marke: null });
  expect(await app(page, (k) => k.instrumente.sichtbare().sort())).toEqual(['geodreieck', 'geodreieck2']);
  // das erste an seiner Fläche schräg ziehen: es gleitet an der Kathete entlang, der Winkel bleibt
  const vor = await app(page, (k) => ({ ...k.instrumente.zustand('geodreieck') }));
  const griff = await app(page, async (k, hh, lade) => {
    const { zuWelt } = await lade('instrumente/basis.js');
    return zuWelt(k.instrumente.zustand('geodreieck'), -hh * 0.45, -hh * 0.2);
  }, h);
  await zieheWelt(page, [griff, [griff[0] + 22, griff[1] + 9]]);
  const nach = await app(page, (k) => ({ ...k.instrumente.zustand('geodreieck') }));
  expect(nach.winkel).toBe(vor.winkel);
  const dx = nach.x - vor.x, dy = nach.y - vor.y;
  expect(Math.hypot(dx, dy)).toBeGreaterThan(8);
  // Richtung der Kathete: Weltwinkel 20° − 45° (am Bildschirm nach rechts unten)
  const r = [Math.cos((20 - 45) * Math.PI / 180), -Math.sin((20 - 45) * Math.PI / 180)];
  nah(Math.abs(dx * r[1] - dy * r[0]), 0, 0.001);
  // an der verschobenen Hypotenuse entlang einen Vektor zeichnen: er liegt genau parallel (20°)
  await werkzeug(page, 'vektor');
  const kante = await app(page, async (k, hh, lade) => {
    const { zuWelt } = await lade('instrumente/basis.js');
    const z = k.instrumente.zustand('geodreieck');
    return [zuWelt(z, -30, 0.4), zuWelt(z, 25, 0.6)];
  }, h);
  await zieheWelt(page, kante);
  o = await objekte(page);
  const v = o[o.length - 1];
  expect(v.typ).toBe('vektor');
  nah(Math.atan2(-(v.bis[1] - v.von[1]), v.bis[0] - v.von[0]) * 180 / Math.PI, 20, 0.01);
  expect(fehler).toEqual([]);
});

test('Formel: einfache Eingabe wie im Formel-Editor, LaTeX bleibt möglich', async ({ page }, info) => {
  ohneIphone(info);
  const fehler = sammleFehler(page);
  await oeffne(page, '?lang=de');
  await werkzeug(page, 'formel');
  await tippe(page, 60, 60);
  const fen = page.locator('.gt-formel');
  await expect(fen).toBeVisible();
  // neu: einfache Schreibweise
  await expect(fen.locator('.gt-formel-modusknopf[data-modus="einfach"]')).toHaveAttribute('aria-pressed', 'true');
  const feld = fen.locator('.gt-formel-feld');
  await feld.fill('R_ges = (R_1*R_2)/(R_1+R_2)');
  await expect(fen.locator('.gt-formel-vorschau .katex')).toBeVisible();
  await expect(fen.locator('.gt-formel-vorschau .mfrac')).toHaveCount(1);
  await feld.press('Enter');
  await expect(fen).toBeHidden();
  await expect.poll(async () => (await objekte(page)).length).toBe(1);
  let o = await objekte(page);
  expect(o[0].latex).toBe('R_{ges} = \\dfrac{R_{1}\\cdot R_{2}}{R_{1}+R_{2}}');
  expect(o[0].einfach).toBe('R_ges = (R_1*R_2)/(R_1+R_2)');
  // wieder öffnen: der getippte Text steht da; Knopf „Wurzel“ fügt den einfachen Baustein ein
  await tippe(page, 62, 61);
  await expect(fen).toBeVisible();
  await expect(feld).toHaveValue('R_ges = (R_1*R_2)/(R_1+R_2)');
  await feld.fill('');
  await expect(feld).toHaveValue('');
  await fen.locator('[data-knopf="wurzel"]').click();
  await expect(feld).toHaveValue('sqrt()');
  await page.keyboard.type('a^2+b^2');
  await expect(feld).toHaveValue('sqrt(a^2+b^2)');
  // Umschalten auf LaTeX zeigt den umgesetzten Text
  await fen.locator('.gt-formel-modusknopf[data-modus="latex"]').click();
  await expect(feld).toHaveValue('\\sqrt{a^{2}+b^{2}}');
  await feld.press('Enter');
  await expect.poll(async () => (await objekte(page))[0].latex).toBe('\\sqrt{a^{2}+b^{2}}');
  o = await objekte(page);
  expect(o[0].einfach).toBeUndefined();
  // die gewählte Schreibweise gilt für die nächste neue Formel; LaTeX wird unverändert übernommen
  await tippe(page, 60, 120);
  await expect(fen.locator('.gt-formel-modusknopf[data-modus="latex"]')).toHaveAttribute('aria-pressed', 'true');
  await feld.fill('\\frac{U}{I}');
  await feld.press('Enter');
  await expect.poll(async () => (await objekte(page)).length).toBe(2);
  expect((await objekte(page))[1].latex).toBe('\\frac{U}{I}');
  expect(fehler).toEqual([]);
});
