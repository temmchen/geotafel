// kopplung.spec.js – Handy-Kopplung im Browser (Abschnitt 7): Tafel und Handy in je einem eigenen Kontext, verbunden
// über den Ersatz-Server (kopplung-ersatz.mjs, nur für Tests). Geprüft: Koppeln per QR-Link, gleiche Vergleichszahl,
// Strich am Handy erscheint an der Tafel (Latenz), Befehl Seite vor, Laser, Foto, Trennen, abgelaufener und benutzter
// Code, Wiederverbinden ohne Doppelungen und Verluste, kein Klartext am Server, QR-Code (mit unabhängigem Dekodierer
// aus macOS, falls vorhanden), „nicht eingerichtet“ ohne Server, Datenschutz in drei Sprachen.
// Passkey-Anmeldung (virtueller Authenticator) läuft nur gegen den echten Server: GEOTAFEL_SERVER=http://127.0.0.1:8787.
import { test, expect } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { starteErsatz } from './kopplung-ersatz.mjs';
import { oeffne, zieheWelt, sammleFehler, objekte } from './hilfen.js';

/// Konsolenfehler ohne den Fehler einer fremden, noch laufenden Änderung (zeichner.js: k.einstellungen.beamer)
const eigene = (fehler) => fehler.filter((f) => !/Service Worker|beamer/.test(f));

let ersatz;
test.beforeAll(async () => { ersatz = await starteErsatz(); });
test.afterAll(async () => { await ersatz.stop(); });

/// führt fn(k, m) in der Seite aus (k = Kontext der App, m = js/zustand.js)
async function app(page, fn, arg) {
  return page.evaluate(async ({ quelle, arg: a }) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const m = await import(new URL('js/zustand.js', document.baseURI).href);
    return (new Function('k', 'm', 'arg', `return (${quelle})(k, m, arg)`))(k, m, a);
  }, { quelle: fn.toString(), arg });
}

async function neueTafel(context, server = ersatz.url, suche = '?lang=de') {
  const page = await context.newPage();
  if (process.env.KOPPLUNG_LOG) page.on('console', (m) => console.log('[tafel]', m.type(), m.text()));
  await page.addInitScript((s) => { if (s) localStorage.setItem('geotafel-server', s); }, server);
  await oeffne(page, suche);
  return page;
}

async function neuesHandy(browser, baseURL) {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 780 }, hasTouch: true, serviceWorkers: 'block' });
  return { context, page: await context.newPage() };
}

/// Tafel: Fenster öffnen und warten, bis der QR-Link steht
async function koppelnOeffnen(tafel) {
  await app(tafel, (k) => k.melde('koppeln'));
  let link = null;
  await expect.poll(async () => { link = await app(tafel, (k) => { const s = k.kopplung.sitzung && k.kopplung.sitzung(); return s ? s.link : null; }); return !!link; }, { timeout: 15000 }).toBe(true);
  return link;
}

async function handyOeffnen(handy, link, suche) {
  const url = link.replace('?handy=1', '?handy=1' + (suche || '&lang=de'));
  await handy.addInitScript(() => { try { if (!sessionStorage.getItem('x')) localStorage.setItem('geotafel-server', window.__server || ''); } catch (e) { /* weg */ } });
  await handy.goto(url);
  await handy.waitForFunction(() => window.geotafelKopplungBereit === true);
}

async function handyBereit(handy) {
  await handy.waitForFunction(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const h = k.kopplung.handy;
    return !!(h && h.verbunden && h.standErhalten);
  }, null, { timeout: 15000 });
}

/// Tafel und verbundenes Handy
async function gekoppelt(browser, context, baseURL, opt = {}) {
  const tafel = await neueTafel(context, opt.server);
  const fehler = sammleFehler(tafel);
  const link = await koppelnOeffnen(tafel);
  const h = await neuesHandy(browser, baseURL);
  await h.context.addInitScript((s) => localStorage.setItem('geotafel-server', s), opt.server || ersatz.url);
  const hf = sammleFehler(h.page);
  if (process.env.KOPPLUNG_LOG) h.page.on('console', (m) => console.log('[handy]', m.type(), m.text()));
  await h.page.goto(link.replace('?handy=1', '?handy=1&lang=de'));
  await h.page.waitForFunction(() => window.geotafelKopplungBereit === true);
  await handyBereit(h.page);
  return { tafel, handy: h.page, handyContext: h.context, link, fehler, hf };
}

test.describe('Handy-Kopplung über den Ersatz-Server', () => {
  test('koppeln, Vergleichszahl, Strich live, Seite vor, Laser, Foto, Trennen', async ({ browser, context, baseURL }, info) => {
    test.setTimeout(90000);
    const { tafel, handy, handyContext, link, fehler, hf } = await gekoppelt(browser, context, baseURL);

    // Link laut Protokoll: Daten nur im Fragment; die Handy-Seite entfernt sie sofort aus der Adresszeile
    expect(link).toMatch(/\?handy=1#r=[\w-]{22}&t=[\w-]{22}&k=[\w-]{43}$/);
    expect(handy.url()).not.toContain('#');
    expect(handy.url()).not.toContain('&t=');

    // gleiche zweistellige Vergleichszahl an beiden Geräten
    await expect.poll(() => app(tafel, (k) => k.kopplung.sitzung().handys.length)).toBe(1);
    await expect.poll(() => app(tafel, (k) => k.kopplung.sitzung().handys[0].zahl)).toMatch(/^\d\d$/);
    const zahlTafel = await app(tafel, (k) => k.kopplung.sitzung().handys[0].zahl);
    const zahlHandy = await app(handy, (k) => k.kopplung.handy.zahl);
    expect(zahlTafel).toMatch(/^\d\d$/);
    expect(zahlHandy).toBe(zahlTafel);
    await expect(tafel.locator('.koppeln-geraet')).toContainText('iPhone verbunden'.replace('iPhone', 'Handy').replace('Handy', await app(handy, (k, m) => k.kopplung.handy.abgleich && (/iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Handy'))));
    await expect(tafel.locator('.koppeln-zahl b')).toHaveText(zahlTafel);
    await expect(handy.locator('.handy-zahl-wert')).toHaveText(zahlTafel);
    await expect(handy.locator('.handy-status')).toHaveText('Mit der Tafel verbunden');
    await info.attach('tafel-gekoppelt', { body: await tafel.screenshot(), contentType: 'image/png' });
    await info.attach('handy-gekoppelt', { body: await handy.screenshot(), contentType: 'image/png' });

    // die Tafel hat das Handy-Dokument bekommen: gleiche Seiten-Kennung
    expect(await app(handy, (k) => k.seite().id)).toBe(await app(tafel, (k) => k.seite().id));

    // Strich am Handy: live an der Tafel, danach als Objekt; Latenz messen
    await app(tafel, (k) => {
      window.__ankunft = [];
      k.kopplung.sitzung().abgleich.beiVorschau = (n, v) => window.__ankunft.push({ t: Date.now(), n: v.punkte.length / 2 });
    });
    const lat = await handy.evaluate(async () => {
      const el = document.getElementById('flaeche');
      const r = el.getBoundingClientRect();
      const sende = (name, x, y, tasten) => el.dispatchEvent(new PointerEvent(name, {
        pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true,
        button: name === 'pointermove' ? -1 : 0, buttons: tasten, pressure: tasten ? 0.5 : 0, width: 20, height: 20,
      }));
      const x0 = r.left + 60, y0 = r.top + 120;
      const zeiten = [];
      sende('pointerdown', x0, y0, 1);
      zeiten.push({ n: 1, t: Date.now() });
      for (let i = 1; i <= 24; i++) {
        await new Promise((ok) => setTimeout(ok, 55));
        sende('pointermove', x0 + i * 7, y0 + Math.sin(i / 3) * 30, 1);
        zeiten.push({ n: i + 1, t: Date.now() });
      }
      await new Promise((ok) => setTimeout(ok, 80));
      sende('pointerup', x0 + 25 * 7, y0, 0);
      return zeiten;
    });
    await expect.poll(async () => (await objekte(tafel)).filter((o) => o.typ === 'strich').length, { timeout: 5000 }).toBe(1);
    const an = await tafel.evaluate(() => window.__ankunft);
    const verzug = [];
    for (const z of lat) {
      const a = an.find((x) => x.n >= z.n);
      if (a) verzug.push(a.t - z.t);
    }
    verzug.sort((a, b) => a - b);
    const median = verzug[Math.floor(verzug.length / 2)];
    console.log(`Latenz Handy → Tafel (${info.project.name}): Median ${median} ms, größter ${verzug[verzug.length - 1]} ms, Proben ${verzug.length}`);
    expect(verzug.length).toBeGreaterThan(15);
    expect(median).toBeLessThan(150);
    // die Vorschau ist nach „fertig“ verschwunden
    await expect.poll(() => app(tafel, (k) => k.kopplung.sitzung().abgleich.vorschau.size)).toBe(0);
    expect(await objekte(handy)).toHaveLength(1);
    expect((await objekte(tafel))[0].id).toBe((await objekte(handy))[0].id);

    // Befehl Seite vor: zweite Seite anlegen, Handy steuert
    await app(tafel, (k) => k.fuehreAus({ art: 'seite_neu', seiteObj: { id: 'zweite', papier: 'karo5', tafel: 'weiss', objekte: [] } }));
    await expect.poll(() => app(handy, (k) => k.zustand.dok.seiten.length)).toBe(2);
    await app(handy, (k) => k.kopplung.handy.sendeBefehl('seite_vor'));
    await expect.poll(() => app(tafel, (k) => k.zustand.seitenIndex)).toBe(1);
    await expect.poll(() => app(handy, (k) => k.zustand.seitenIndex)).toBe(1);   // das Handy folgt der Tafel
    await app(handy, (k) => k.kopplung.handy.sendeBefehl('seite_zurueck'));
    await expect.poll(() => app(tafel, (k) => k.zustand.seitenIndex)).toBe(0);

    // Befehle anderer Pakete laufen über Ereignisse
    await app(tafel, (k) => { window.__fern = []; for (const n of ['aufdecken', 'stoppuhr', 'vollbild']) k.an('fern-' + n, (d) => { d.behandelt = true; window.__fern.push([n, d.sekunden || 0]); }); });
    await app(handy, (k) => { const h = k.kopplung.handy; h.sendeBefehl('aufdecken'); h.sendeBefehl('stoppuhr', { sekunden: 120 }); h.sendeBefehl('vollbild'); });
    await expect.poll(() => tafel.evaluate(() => window.__fern.length)).toBe(3);
    expect(await tafel.evaluate(() => window.__fern)).toEqual([['aufdecken', 0], ['stoppuhr', 120], ['vollbild', 0]]);
    // Zoom und Werkzeug
    await app(handy, (k) => k.kopplung.handy.sendeBefehl('werkzeug', { id: 'marker' }));
    await expect.poll(() => app(tafel, (k) => k.zustand.werkzeug)).toBe('marker');

    // Laserpunkt
    await app(handy, (k) => k.kopplung.handy.sendeLaser(120, 80));
    await expect.poll(() => tafel.evaluate(async () => (await import(new URL('js/werkzeuge/laser.js', document.baseURI).href)).laserZustand().punkte)).toBeGreaterThan(0);

    // Foto über die Oberfläche: aufnehmen, verkleinern, in Teilen senden, Bild auf der Tafel
    await handy.getByRole('button', { name: 'Kamera' }).click();
    const jpg = await handy.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 1600; c.height = 1200;
      const x = c.getContext('2d');
      const d = x.createImageData(1600, 1200);
      for (let i = 0; i < d.data.length; i += 4) { d.data[i] = (Math.random() * 255) | 0; d.data[i + 1] = (i / 4) % 255; d.data[i + 2] = 120; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0);
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    });
    await handy.locator('input.handy-datei').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
    await expect(handy.locator('.handy-vorschau')).toBeVisible();
    await handy.getByRole('button', { name: 'An die Tafel senden' }).click();
    await expect.poll(async () => (await objekte(tafel)).filter((o) => o.typ === 'bild').length, { timeout: 15000 }).toBe(1);
    await expect(handy.locator('.handy-ok')).toHaveText('Foto gesendet.');
    // das Bild erscheint auch im Dokument des Handys (Bilddaten reisen mit der Operation)
    await expect.poll(async () => (await objekte(handy)).filter((o) => o.typ === 'bild').length, { timeout: 15000 }).toBe(1);

    // der Server sah nie Klartext
    const alles = ersatz.mitschnitt.join('\n');
    expect(alles).not.toContain('strich');
    expect(alles).not.toContain('seite_vor');
    expect(alles).not.toContain('befehl');
    // nur die Hüllfelder der Nachrichten stehen im Klartext; Inhalte (Typnamen, Seiten-Kennung) nicht
    const seitenId = await app(tafel, (k) => k.seite().id);
    expect(alles).not.toContain(seitenId);
    expect(alles).not.toContain('"typ"');
    expect(alles).not.toContain('image/jpeg');

    // Trennen an der Tafel: das Handy meldet das Ende
    await app(tafel, (k) => k.kopplung.sitzung().trenne('h1'));
    await expect.poll(() => app(handy, (k) => k.kopplung.handy.status)).toBe('ende');
    await expect(handy.locator('.handy-status')).toHaveText('Verbindung beendet');
    await expect(tafel.locator('.koppeln-status')).toHaveText('Warte auf das Handy …');
    await info.attach('handy-getrennt', { body: await handy.screenshot(), contentType: 'image/png' });
    expect(eigene(fehler)).toEqual([]);
    expect(eigene(hf)).toEqual([]);
    await handyContext.close();
  });

  test('abgelaufener und benutzter Code werden abgelehnt', async ({ browser, context, baseURL }) => {
    test.setTimeout(60000);
    const kurz = await starteErsatz({ codeMs: 1500 });
    const handyMit = async (link, server) => {
      const h = await neuesHandy(browser, baseURL);
      await h.context.addInitScript((s) => localStorage.setItem('geotafel-server', s), server);
      await h.page.goto(link.replace('?handy=1', '?handy=1&lang=de'));
      return h;
    };
    try {
      // benutzt (Server mit normaler Frist): erstes Handy tritt bei, zweites mit demselben Code wird abgelehnt
      const tafel = await neueTafel(context, ersatz.url);
      const link = await koppelnOeffnen(tafel);
      const h1 = await handyMit(link, ersatz.url);
      await handyBereit(h1.page);
      const h2 = await handyMit(link, ersatz.url);
      await expect(h2.page.locator('.handy-meldung')).toContainText('Der Code wurde schon benutzt.', { timeout: 10000 });
      // abgelaufen (Server mit 1,5 s Frist): der Code liegt ungenutzt, bis er verfällt
      const tafel2 = await neueTafel(context, kurz.url);
      const link2 = await koppelnOeffnen(tafel2);
      await tafel2.waitForTimeout(2200);
      const h3 = await handyMit(link2, kurz.url);
      await expect(h3.page.locator('.handy-meldung')).toContainText('Der Code ist abgelaufen.', { timeout: 10000 });
      for (const h of [h1, h2, h3]) await h.context.close();
    } finally { await kurz.stop(); }
  });

  test('ohne Server: freundlicher Hinweis, keine Fehler, keine Wartezeit', async ({ context }) => {
    const page = await context.newPage();
    const fehler = sammleFehler(page);
    await page.addInitScript(() => localStorage.removeItem('geotafel-server'));
    // Seit die Adresse des Servers eingetragen ist: für diesen Fall die Einstellung mit leerer Adresse ausliefern
    await context.route('**/js/kopplung/konfig.js', async (route) => {
      const antwort = await route.fetch();
      const text = (await antwort.text()).replace(/export const SERVER = '[^']*';/, "export const SERVER = '';");
      await route.fulfill({ response: antwort, body: text });
    });
    await oeffne(page, '?lang=de');
    await app(page, (k) => k.melde('koppeln'));
    await expect(page.locator('.koppeln')).toContainText('Anleitung zum Einrichten');
    await expect(page.locator('.koppeln-qr-bild')).toHaveCount(0);
    expect(eigene(fehler)).toEqual([]);
  });

  test('Datenschutz in drei Sprachen', async ({ context }) => {
    for (const [sp, titel] of [['de', 'Deine Tafeln'], ['fr', 'Vos tableaux'], ['en', 'Your boards']]) {
      const page = await context.newPage();
      await oeffne(page, '?lang=' + sp);
      await app(page, (k) => k.melde('datenschutz'));
      await expect(page.locator('.datenschutz')).toContainText(titel);
      await page.close();
    }
  });

  test('Wiederverbinden: nichts doppelt, nichts verloren', async ({ browser, context, baseURL }) => {
    test.setTimeout(60000);
    const { tafel, handy, handyContext } = await gekoppelt(browser, context, baseURL);
    const zeichne = (n) => app(handy, (k, m, a) => k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'w' + a, typ: 'strich', punkte: [a * 10, 0, a * 10 + 30, 10], stil: { farbe: 'schwarz', staerke: 2 } } }), n);
    // die Tafel ersetzt kurz nach dem Start ihr Dokument (gespeicherte Tafel laden): erst warten, bis das Handy gleichzieht
    await expect.poll(async () => (await app(handy, (k) => k.seite().id)) === (await app(tafel, (k) => k.seite().id))).toBe(true);
    await zeichne(1);
    await expect.poll(async () => (await objekte(tafel)).length).toBe(1);
    // Verbindung des Handys hart trennen, in der Zwischenzeit an beiden Seiten ändern
    await app(handy, (k) => k.kopplung.handy.kanal.verb.ws.close());
    await zeichne(2);
    await app(tafel, (k) => k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'tafelA', typ: 'strich', punkte: [0, 50, 30, 60], stil: { farbe: 'rot', staerke: 2 } } }));
    await expect.poll(async () => (await objekte(handy)).length, { timeout: 20000 }).toBe(3);
    await expect.poll(async () => (await objekte(tafel)).length, { timeout: 20000 }).toBe(3);
    const ids = (o) => o.map((x) => x.id).sort();
    expect(ids(await objekte(tafel))).toEqual(ids(await objekte(handy)));
    await handyContext.close();
  });

  test('Bildschirmfotos zur Selbstkontrolle (hell, dunkel, Handy-Breite)', async ({ browser, context, baseURL }, info) => {
    test.setTimeout(90000);
    const ziel = process.env.KOPPLUNG_FOTOS;
    test.skip(!ziel, 'nur mit KOPPLUNG_FOTOS=<Ordner>');
    const { tafel, handy, handyContext } = await gekoppelt(browser, context, baseURL);
    const p = info.project.name;
    for (const thema of ['hell', 'dunkel']) {
      await tafel.evaluate((t) => { document.documentElement.dataset.thema = t; }, thema);
      await handy.evaluate((t) => { document.documentElement.dataset.thema = t; }, thema);
      await tafel.screenshot({ path: `${ziel}/${p}-tafel-${thema}.png` });
      await handy.screenshot({ path: `${ziel}/${p}-handy-zeichnen-${thema}.png` });
      for (const [name, label] of [['fern', 'Steuern'], ['kamera', 'Kamera'], ['notizen', 'Notizen'], ['konto', 'Konto'], ['zeichnen', 'Zeichnen']]) {
        await handy.getByRole('button', { name: label, exact: true }).click();
        await handy.waitForTimeout(150);
        await handy.screenshot({ path: `${ziel}/${p}-handy-${name}-${thema}.png` });
      }
    }
    await app(tafel, (k) => k.melde('datenschutz'));
    await tafel.waitForTimeout(150);
    await tafel.screenshot({ path: `${ziel}/${p}-datenschutz.png` });
    await handyContext.close();
  });

  test('QR-Code auf der Tafel: Inhalt gleich dem Kopplungslink (unabhängiger Dekodierer)', async ({ context }, info) => {
    const swift = spawnSync('swift', ['--version']).status === 0;
    test.skip(!swift, 'swift nicht vorhanden');
    test.setTimeout(120000);
    const tafel = await neueTafel(context);
    const link = await koppelnOeffnen(tafel);
    const bild = tafel.locator('.koppeln-qr-bild');
    await expect(bild).toBeVisible();
    // Mindestgröße: gut scanbar auch aus einigen Metern (Seitenlänge in Bildschirmpixeln)
    const box = await bild.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThan(150);
    const ordner = mkdtempSync(join(tmpdir(), 'qr-'));
    const pfad = join(ordner, 'bildschirm.png');
    writeFileSync(pfad, await bild.screenshot());
    if (process.env.KOPPLUNG_FOTOS) await tafel.screenshot({ path: `${process.env.KOPPLUNG_FOTOS}/${info.project.name}-tafel-qr.png` });
    const dekodierer = fileURLToPath(new URL('../qr-dekodieren.swift', import.meta.url));
    const aus = execFileSync('swift', [dekodierer, pfad], { encoding: 'utf8', timeout: 100000 });
    expect(aus.trim().split('\t')[1]).toBe(link);
    // der Code steht im Fragment, nicht in Pfad oder Query
    expect(link).toMatch(/^[^#]*\?handy=1#r=/);
  });
});

// MARK: gegen den echten Server (npx wrangler dev --local, Ordner server/)
// Start:   cd server && npx wrangler dev --local --port 8791 --var EINLADUNG:<Testwert> --var RP_ID:localhost
// Lauf:    GEOTAFEL_SERVER=http://127.0.0.1:8791 GEOTAFEL_EINLADUNG=<Testwert> GEOTAFEL_PORT=8769 npx playwright test tests/browser/kopplung.spec.js -g "echter Server"
// Der Einladungscode ist hier ein Testwert nur für den lokalen Server; es entstehen nur Wegwerf-Konten im lokalen Zustand.
const ECHT = process.env.GEOTAFEL_SERVER;

test.describe('echter Server (wrangler dev --local)', () => {
  test.skip(!ECHT, 'GEOTAFEL_SERVER nicht gesetzt');

  test('koppeln, Vergleichszahl, Strich, Seite vor, Trennen', async ({ browser, context, baseURL }, info) => {
    test.setTimeout(90000);
    const { tafel, handy, handyContext, fehler, hf } = await gekoppelt(browser, context, baseURL, { server: ECHT });
    await expect.poll(() => app(tafel, (k) => k.kopplung.sitzung().handys[0] && k.kopplung.sitzung().handys[0].zahl)).toMatch(/^\d\d$/);
    expect(await app(handy, (k) => k.kopplung.handy.zahl)).toBe(await app(tafel, (k) => k.kopplung.sitzung().handys[0].zahl));
    await expect.poll(() => app(handy, (k) => k.seite().id)).toBe(await app(tafel, (k) => k.seite().id));
    await app(handy, (k) => k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id: 'e1', typ: 'strich', punkte: [0, 0, 30, 10], stil: { farbe: 'schwarz', staerke: 2 } } }));
    await expect.poll(async () => (await objekte(tafel)).length).toBe(1);
    await app(tafel, (k) => k.fuehreAus({ art: 'seite_neu', seiteObj: { id: 'zweite', papier: 'karo5', tafel: 'weiss', objekte: [] } }));
    await expect.poll(() => app(handy, (k) => k.zustand.dok.seiten.length)).toBe(2);
    await app(handy, (k) => k.kopplung.handy.sendeBefehl('seite_vor'));
    await expect.poll(() => app(tafel, (k) => k.zustand.seitenIndex)).toBe(1);
    await app(tafel, (k) => k.kopplung.sitzung().trenne('h1'));
    await expect.poll(() => app(handy, (k) => k.kopplung.handy.status)).toBe('ende');
    expect(eigene(fehler)).toEqual([]);
    expect(eigene(hf)).toEqual([]);
    await handyContext.close();
  });

  test('Passkey: registrieren, abmelden, anmelden, Tafel freigeben (virtueller Authenticator)', async ({ browser, browserName }, info) => {
    test.skip(browserName !== 'chromium', 'virtueller Authenticator nur in Chromium (CDP)');
    test.skip(!process.env.GEOTAFEL_EINLADUNG, 'GEOTAFEL_EINLADUNG nicht gesetzt');
    test.setTimeout(90000);
    // WebAuthn braucht einen Domainnamen als Relying-Party-ID: die App wird unter „localhost“ geöffnet
    const port = process.env.GEOTAFEL_PORT || '8769';
    const basis = `http://localhost:${port}/`;
    const tafelCtx = await browser.newContext({ baseURL: basis, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    const tafel = await neueTafel(tafelCtx, ECHT);
    await app(tafel, (k) => k.melde('koppeln'));
    await tafel.getByRole('button', { name: 'Mit Handy anmelden' }).click();
    let link = null;
    await expect.poll(async () => { link = await app(tafel, (k) => { const s = k.kopplung.sitzung(); return s ? s.link : null; }); return !!link; }, { timeout: 15000 }).toBe(true);
    expect(link).toContain('&f=1');

    const h = await browser.newContext({ baseURL: basis, viewport: { width: 390, height: 780 }, hasTouch: true, serviceWorkers: 'block' });
    await h.addInitScript((s) => localStorage.setItem('geotafel-server', s), ECHT);
    const seite = await h.newPage();
    const fh = sammleFehler(seite);
    const cdp = await h.newCDPSession(seite);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await seite.goto(link.replace('?handy=1', '?handy=1&lang=de'));
    await seite.waitForFunction(() => window.geotafelKopplungBereit === true);
    await handyBereit(seite);
    await seite.getByRole('button', { name: 'Konto', exact: true }).click();
    // falscher Einladungscode wird abgelehnt
    await seite.locator('#handy-einladung').fill('falscher-code');
    await seite.getByRole('button', { name: 'Passkey einrichten' }).click();
    await expect(seite.locator('.handy-fehler')).toContainText('Einladungscode', { timeout: 10000 });
    // richtiger Code: Passkey entsteht (Testwert nur für den lokalen Server)
    await seite.locator('#handy-einladung').fill(process.env.GEOTAFEL_EINLADUNG);
    await seite.getByRole('button', { name: 'Passkey einrichten' }).click();
    await expect(seite.locator('.handy-hinweis[role=status]').first()).toContainText('Angemeldet', { timeout: 15000 });
    // Tafel freigeben: Vergleichszahl, Bestätigen
    await seite.locator('#handy-freigabe').click();
    await expect(seite.locator('.handy-ok')).toHaveText('Die Tafel ist für diese Sitzung freigeschaltet.', { timeout: 15000 });
    await expect.poll(() => app(tafel, async () => (await import(new URL('js/kopplung/konto.js', document.baseURI).href)).kontoStatus().angemeldet), { timeout: 15000 }).toBe(true);
    // abmelden und mit dem Passkey wieder anmelden
    await seite.getByRole('button', { name: 'Abmelden' }).click();
    await expect(seite.locator('.handy-hinweis[role=status]').first()).toContainText('Nicht angemeldet');
    await seite.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
    await expect(seite.locator('.handy-hinweis[role=status]').first()).toContainText('Angemeldet', { timeout: 15000 });
    // einzig erlaubt: die 403 vom absichtlich falschen Einladungscode
    expect(eigene(fh).filter((f) => !/status of 403/.test(f))).toEqual([]);
    await h.close();
    await tafelCtx.close();
  });
});
