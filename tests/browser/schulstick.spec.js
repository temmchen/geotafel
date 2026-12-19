// schulstick.spec.js – Stick-Fassung auf dem verschlüsselten Schulstick: Das Startprogramm des Sticks liefert
// Geotafel.html über http://localhost aus und bietet unter _stick/ eine Ablage. Hier steht dafür ein nachgebauter
// Stick (Antworten über page.route, Dateien im Test). Geprüft: Tafeln gehen von selbst auf den Stick, ein neues
// Fenster (leerer Browserspeicher, wie am nächsten PC) findet sie unter „Meine Tafeln“ wieder, Löschen und Fehlerfall.
// Nur Projekte mac, safari und firefox. Erzeugen vorher: node werkzeug/stick.mjs --schreiben
import { test, expect } from '@playwright/test';
import { sammleFehler } from './hilfen.js';

test.beforeEach(({}, info) => {
  test.skip(!['mac', 'safari', 'firefox'].includes(info.project.name), 'nur Projekte mac, safari und firefox');
});

const ORDNER = 'Ablage/_Abgleich/geotafel/';

/// nachgebauter Stick: `dateien` (Pfad → Text) überlebt mehrere Seiten; `zustand.kaputt` lässt das Schreiben scheitern
async function mitStick(page, dateien, zustand = {}) {
  await page.route('**/_stick/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const was = url.pathname.split('/_stick/')[1];
    const pfad = url.searchParams.get('pfad') || '';
    const json = (v, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) });
    if (zustand.fehlt) return route.fulfill({ status: 404, body: 'nicht da' });
    if (was === 'info') return json({ app: 'geotafel', offen: true, heim: false, stand: 1, folge: 1 });
    if (was === 'liste') return json(Object.keys(dateien).filter((p) => p.startsWith(pfad + '/')).sort().map((p) => [p, dateien[p].length, 1]));
    if (was === 'datei' && req.method() === 'GET') {
      return pfad in dateien ? route.fulfill({ status: 200, contentType: 'application/json', body: dateien[pfad] }) : route.fulfill({ status: 404, body: '' });
    }
    if (was === 'datei' && (req.method() === 'POST' || req.method() === 'DELETE')) {
      if (req.headers()['x-schulstick'] !== '1') return json({ fehler: 'nein' }, 400);
      if (zustand.kaputt) return json({ fehler: 'gesperrt' }, 400);
      zustand.schreibvorgaenge = (zustand.schreibvorgaenge || 0) + 1;
      if (req.method() === 'DELETE') { delete dateien[ORDNER + pfad]; return json({ ok: true }); }
      dateien[ORDNER + pfad] = req.postData() || '';
      return json({ g: dateien[ORDNER + pfad].length });
    }
    return route.fulfill({ status: 404, body: '' });
  });
}

/// öffnet die Stick-Fassung und wartet, bis die Ablage angeschlossen ist (die Tafeln des Sticks sind dann geladen)
async function oeffneStick(page, mitAblage = true) {
  await page.goto('stick/Geotafel.html?lang=de');
  await page.waitForFunction(() => window.geotafelBereit === true);
  if (mitAblage) await page.waitForFunction(() => !!window.geotafelStick);
}

const modul = (page, id, fn, arg) => page.evaluate(async ({ id: m, quelle, arg: a }) => {
  return (new Function('m', 'arg', `return (${quelle})(m, arg)`))(window.geotafelModule[m], a);
}, { id, quelle: fn.toString(), arg });

const zeichne = (page, id) => modul(page, 'js/app.js', (m, id) => {
  const k = m.k;
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id, typ: 'strecke', von: [0, 0], bis: [50, 0], stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' } } });
  return k.zustand.tafelId;
}, id);
const tafelListe = (page) => modul(page, 'js/speicher/indexeddb.js', async (m) => (await m.liste()).map((e) => ({ id: e.id, geloescht: !!e.geloescht })));
const anzeige = (page) => page.locator('.datei-anzeige');

test('Schulstick: Tafel geht von selbst auf den Stick und ist im nächsten Fenster wieder da', async ({ page, browser }) => {
  const fehler = sammleFehler(page);
  const dateien = {};
  const zustand = {};
  await mitStick(page, dateien, zustand);
  await oeffneStick(page);
  await expect(anzeige(page)).toContainText('Tafeln werden auf dem Stick gesichert');
  expect(Object.keys(dateien)).toEqual([]);                     // die leere Starttafel wird nicht abgelegt
  expect(await page.evaluate(() => window.geotafelStick.offen())).toBe(false);

  const id = await zeichne(page, 's1');
  // sofort nach dem Strich: noch nicht auf dem Stick, die Anzeige sagt es und das Schließen würde nachfragen
  expect(await page.evaluate(() => window.geotafelStick.offen())).toBe(true);
  await expect(anzeige(page)).toContainText('sichert auf den Stick');
  await expect.poll(() => Object.keys(dateien), { timeout: 12000 }).toEqual([`${ORDNER}tafeln/${id}.json`]);
  const h = JSON.parse(dateien[`${ORDNER}tafeln/${id}.json`]);
  expect(h.id).toBe(id);
  expect(h.tafel.seiten[0].objekte.map((o) => o.id)).toEqual(['s1']);
  await expect(anzeige(page)).toContainText('auf dem Stick gesichert');
  await expect(anzeige(page)).toHaveAttribute('data-art', 'gesichert');
  expect(await page.evaluate(() => window.geotafelStick.offen())).toBe(false);
  // kein Hinweis „speichert im Browser dieses Rechners“ – der Stick sichert selbst
  await expect(page.getByText('Tafel als Datei sichern – am besten direkt auf den Stick')).toHaveCount(0);
  expect(fehler).toEqual([]);

  // zweiter Strich und im selben Augenblick weg: Der Strich ist noch nicht einmal im Speicher des Fensters, und
  // Zeitgeber feuern in der verborgenen Seite nicht mehr – er muss trotzdem auf dem Stick ankommen
  await zeichne(page, 's2');
  await page.evaluate(() => {
    const echt = window.setTimeout;
    window.setTimeout = (f, ms, ...r) => (ms >= 500 ? 0 : echt(f, ms, ...r));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => JSON.parse(dateien[`${ORDNER}tafeln/${id}.json`]).tafel.seiten[0].objekte.length, { timeout: 8000 }).toBe(2);

  // nächster PC: frischer Browser ohne jeden Speicher, derselbe Stick
  const kontext = await browser.newContext({ baseURL: new URL(page.url()).origin + '/' });
  const zweite = await kontext.newPage();
  const fehler2 = sammleFehler(zweite);
  await mitStick(zweite, dateien, {});
  await oeffneStick(zweite);
  await expect(zweite.getByText('Eine Tafel vom Stick liegt unter „Meine Tafeln“.')).toBeVisible();
  await expect.poll(async () => (await tafelListe(zweite)).some((e) => e.id === id)).toBe(true);
  // öffnen und weiterzeichnen: die Datei auf dem Stick bekommt den dritten Strich
  await modul(zweite, 'js/app.js', async (m, id) => { await window.geotafelModule['js/speicher/autospeichern.js'].oeffneTafel(m.k, id); }, id);
  expect(await modul(zweite, 'js/zustand.js', (m) => m.aktuelleSeite().objekte.map((o) => o.id))).toEqual(['s1', 's2']);
  await zeichne(zweite, 's3');
  await expect.poll(() => JSON.parse(dateien[`${ORDNER}tafeln/${id}.json`]).tafel.seiten[0].objekte.length, { timeout: 8000 }).toBe(3);
  expect(fehler2).toEqual([]);
  await kontext.close();
});

test('Schulstick: endgültig gelöschte Tafel verschwindet vom Stick', async ({ page }) => {
  const dateien = {};
  await mitStick(page, dateien, {});
  await oeffneStick(page);
  const id = await zeichne(page, 's1');
  await expect.poll(() => Object.keys(dateien).length, { timeout: 8000 }).toBe(1);
  // andere Tafel öffnen, die erste endgültig löschen
  await modul(page, 'js/app.js', async (m) => { await window.geotafelModule['js/speicher/autospeichern.js'].neueTafel(m.k); });
  await modul(page, 'js/speicher/indexeddb.js', async (m, id) => { await m.loescheEndgueltig(id); }, id);
  await expect.poll(() => Object.keys(dateien).length, { timeout: 40000 }).toBe(0);
});

test('Schulstick: Schreiben scheitert → Anzeige und Meldung, danach wieder gesichert', async ({ page }) => {
  const dateien = {};
  const zustand = { kaputt: true };
  await mitStick(page, dateien, zustand);
  await oeffneStick(page);
  await zeichne(page, 's1');
  await expect(anzeige(page)).toContainText('NICHT auf dem Stick gesichert', { timeout: 8000 });
  await expect(anzeige(page)).toHaveAttribute('data-art', 'fehler');
  await expect(page.getByText('Die Tafel konnte nicht auf dem Stick gesichert werden.')).toBeVisible();
  expect(Object.keys(dateien)).toEqual([]);
  zustand.kaputt = false;                                       // Stick wieder entsperrt: der nächste Lauf holt es nach
  await expect.poll(() => Object.keys(dateien).length, { timeout: 45000 }).toBe(1);
  await expect(anzeige(page)).toContainText('auf dem Stick gesichert');
  expect(await page.evaluate(() => window.geotafelStick.offen())).toBe(false);
});

test('Schulstick: zeichnen und zurücknehmen auf der leeren Starttafel lässt nichts offen', async ({ page }) => {
  const dateien = {};
  await mitStick(page, dateien, {});
  await oeffneStick(page);
  await zeichne(page, 's1');
  await modul(page, 'js/app.js', (m) => { m.k.rueckgaengig(); });
  await expect.poll(() => page.evaluate(() => window.geotafelStick.offen()), { timeout: 15000 }).toBe(false);
  await expect(anzeige(page)).not.toContainText('sichert auf den Stick');
});

test('Schulstick: Schließen mit ungesichertem Strich fragt nach, danach nicht mehr', async ({ page }, info) => {
  const dateien = {};
  await mitStick(page, dateien, {});
  await oeffneStick(page);
  // WebKit reicht ein nachgestelltes beforeunload nicht als abbrechbar durch: dort zählt der Zustand, an dem die Nachfrage hängt
  const echt = info.project.name !== 'safari';
  const fragt = () => page.evaluate((echt) => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return echt ? e.defaultPrevented : window.geotafelStick.offen();
  }, echt);
  expect(await fragt()).toBe(false);
  await zeichne(page, 's1');
  expect(await fragt()).toBe(true);
  await expect.poll(() => Object.keys(dateien).length, { timeout: 12000 }).toBe(1);   // die Nachfrage stößt das Sichern an
  await expect.poll(fragt, { timeout: 12000 }).toBe(false);
});

test('ohne Ablage (anderer Server auf localhost): Hinweis der Stick-Fassung, keine Stick-Anzeige', async ({ page }) => {
  await mitStick(page, {}, { fehlt: true });
  await oeffneStick(page, false);
  await expect(page.getByText('Zum Mitnehmen: Menü › Tafel als Datei sichern')).toBeVisible();
  await expect(anzeige(page)).toHaveCount(0);
});
