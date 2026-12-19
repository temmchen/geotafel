// hilfen.js – gemeinsame Helfer der Browser-Szenarien.

/// öffnet die App mit leerem Speicher (frische Tafel) und wartet, bis sie bereit ist
export async function oeffne(page, suche = '') {
  await page.goto('./' + suche);
  // erst warten, bis die App ihre erste Tafel angelegt hat – sonst könnte sie nach dem Leeren noch schreiben
  await page.waitForFunction(() => window.geotafelBereit === true);
  await page.evaluate(async () => {
    localStorage.clear();
    if (indexedDB.databases) for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name);
    // die Szenarien laden neu und erwarten die letzte Tafel zurück; „Immer mit leerer Tafel starten“ (Vorgabe seit
    // 1.6.2) prüfen start-*.spec.js und zeichnen-cad.spec.js eigens
    localStorage.setItem('geotafel.einstellungen', JSON.stringify({ startLeer: false, tafelVorgabe: 3 }));
  });
  await page.goto('./' + suche);
  await page.waitForFunction(() => window.geotafelBereit === true);
}

/// stellt die aktuelle Seite ohne Rückgängig-Schritt auf weißes Karopapier (Vorgabe bis 1.5.1) – für Szenarien, die
/// Pixel oder Kontraste auf hellem Grund prüfen; die App startet seit 1.6.0 auf der grünen Punkttafel
export async function weisseTafel(page) {
  await page.evaluate(async () => {
    const m = await import(new URL('js/zustand.js', document.baseURI).href);
    const s = m.aktuelleSeite();
    s.tafel = 'weiss';
    s.papier = 'karo5';
    m.melde('seite');
    m.melde('seiten');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/// Zugriff auf den Zustand der laufenden App
export async function zustand(page, fn, arg) {
  return page.evaluate(async ({ quelle, arg: a }) => {
    const m = await import(new URL('js/zustand.js', document.baseURI).href);
    return (new Function('m', 'arg', `return (${quelle})(m, arg)`))(m, a);
  }, { quelle: fn.toString(), arg });
}

/// Ort eines Weltpunkts (mm) im Fenster
export async function ort(page, x, y) {
  return page.evaluate(async ([wx, wy]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const r = k.flaeche.getBoundingClientRect();
    const [sx, sy] = k.kamera.zuSchirm(wx, wy);
    return [r.left + sx, r.top + sy];
  }, [x, y]);
}

/// zieht mit Maus, Finger oder Stift durch die Fensterpunkte [[x, y], …] (echte Pointer Events auf der Tafel)
export async function ziehe(page, punkte, art = 'maus', opt = {}) {
  const typ = art === 'finger' ? 'touch' : (art === 'stift' ? 'pen' : 'mouse');
  // Kontaktfläche wie am echten Gerät: ein Finger meldet am iPhone/iPad 40–70 px, Stift und Maus 1 px
  const groesse = opt.groesse ?? (typ === 'touch' ? 50 : 1);
  await page.evaluate(async ({ punkte: p, typ: t, schritte, druck, id, groesse: g }) => {
    const el = document.getElementById('flaeche');
    const sende = (name, x, y, tasten) => el.dispatchEvent(new PointerEvent(name, {
      pointerId: id, pointerType: t, isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true,
      button: name === 'pointermove' ? -1 : 0, buttons: tasten, pressure: tasten ? druck : 0, width: g, height: g,
    }));
    const warte = () => new Promise((r) => requestAnimationFrame(r));
    sende('pointerdown', p[0][0], p[0][1], 1);
    for (let i = 1; i < p.length; i++) {
      for (let s = 1; s <= schritte; s++) {
        const f = s / schritte;
        sende('pointermove', p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f, 1);
      }
      await warte();
    }
    const l = p[p.length - 1];
    sende('pointerup', l[0], l[1], 0);
    await warte();
  }, { punkte, typ, schritte: opt.schritte || 8, druck: opt.druck || 0.5, id: opt.id || 7, groesse });
}

/// zieht durch Weltpunkte (mm)
export async function zieheWelt(page, weltpunkte, art = 'maus', opt = {}) {
  const p = [];
  for (const [x, y] of weltpunkte) p.push(await ort(page, x, y));
  await ziehe(page, p, art, opt);
}

/// sammelt Konsolenfehler; am Ende mit expect(fehler).toEqual([]) prüfen
export function sammleFehler(page) {
  const fehler = [];
  page.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); });
  page.on('pageerror', (e) => fehler.push(String(e)));
  return fehler;
}

// MARK: Erweiterungen für die Szenarien zur Bedienung

/// Objekte der aktuellen Seite (als JSON-Kopie)
export async function objekte(page) {
  return zustand(page, (m) => JSON.parse(JSON.stringify(m.aktuelleSeite().objekte)));
}

/// ganzes Dokument als JSON-Zeichenkette (für exakte Vergleiche)
export async function dokJson(page) {
  return zustand(page, (m) => JSON.stringify(m.zustand.dok));
}

/// Kamera { x, y, z } und Größe der Tafel
export async function kamera(page) {
  return page.evaluate(async () => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    return { ...k.kamera.zustand(), breite: k.zeichner.breite, hoehe: k.zeichner.hoehe, massstab: k.kamera.massstab };
  });
}

/// Weltpunkt (mm) unter einem Fensterpunkt
export async function welt(page, cx, cy) {
  return page.evaluate(async ([x, y]) => {
    const { k } = await import(new URL('js/app.js', document.baseURI).href);
    const r = k.flaeche.getBoundingClientRect();
    return k.kamera.zuWelt(x - r.left, y - r.top);
  }, [cx, cy]);
}

/// Mitte der Tafel im Fenster (Fensterpunkt), dazu ein freier Bereich, der nicht von Leisten verdeckt ist
export async function mitte(page) {
  return page.evaluate(() => {
    const r = document.getElementById('flaeche').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
}

/// zwei Finger gleichzeitig: Finger A beginnt (und bewegt sich kurz), dann setzt Finger B auf; beide ziehen
/// von (a0, b0) nach (a1, b1). opt.vorlauf: Bewegung von A vor dem Aufsetzen von B (Bildschirmpixel)
export async function zweiFinger(page, a0, b0, a1, b1, opt = {}) {
  await page.evaluate(async ({ a0, b0, a1, b1, schritte, vorlauf }) => {
    const el = document.getElementById('flaeche');
    const sende = (name, id, x, y, tasten, primaer) => el.dispatchEvent(new PointerEvent(name, {
      pointerId: id, pointerType: 'touch', isPrimary: primaer, clientX: x, clientY: y, bubbles: true, cancelable: true,
      button: name === 'pointermove' ? -1 : 0, buttons: tasten, pressure: tasten ? 0.5 : 0, width: 10, height: 10,
    }));
    const warte = () => new Promise((r) => requestAnimationFrame(r));
    sende('pointerdown', 21, a0[0], a0[1], 1, true);
    // A beginnt einen Strich
    for (let s = 1; s <= 4; s++) { sende('pointermove', 21, a0[0] + vorlauf * s / 4, a0[1], 1, true); await warte(); }
    const ax = a0[0] + vorlauf;
    sende('pointerdown', 22, b0[0], b0[1], 1, false);
    await warte();
    for (let s = 1; s <= schritte; s++) {
      const f = s / schritte;
      sende('pointermove', 21, ax + (a1[0] - ax) * f, a0[1] + (a1[1] - a0[1]) * f, 1, true);
      sende('pointermove', 22, b0[0] + (b1[0] - b0[0]) * f, b0[1] + (b1[1] - b0[1]) * f, 1, false);
      await warte();
    }
    sende('pointerup', 22, b1[0], b1[1], 0, false);
    sende('pointerup', 21, a1[0], a1[1], 0, true);
    await warte();
  }, { a0, b0, a1, b1, schritte: opt.schritte || 10, vorlauf: opt.vorlauf ?? 30 });
}

/// nur pointerdown und einige pointermove, ohne pointerup (für Neuladen mitten im Zeichnen)
export async function beginneZug(page, punkte, art = 'maus') {
  const typ = art === 'finger' ? 'touch' : (art === 'stift' ? 'pen' : 'mouse');
  await page.evaluate(async ({ punkte: p, typ: t }) => {
    const el = document.getElementById('flaeche');
    const sende = (name, x, y) => el.dispatchEvent(new PointerEvent(name, {
      pointerId: 9, pointerType: t, isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true,
      button: name === 'pointermove' ? -1 : 0, buttons: 1, pressure: 0.5, width: 1, height: 1,
    }));
    sende('pointerdown', p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) { sende('pointermove', p[i][0], p[i][1]); await new Promise((r) => requestAnimationFrame(r)); }
  }, { punkte, typ });
}

/// wartet, bis das Autospeichern geschrieben hat (Ereignis 'gespeichert'), höchstens ms
export async function warteGespeichert(page, ms = 3000) {
  return page.evaluate(async (grenze) => {
    const m = await import(new URL('js/zustand.js', document.baseURI).href);
    return new Promise((fertig) => {
      const t = setTimeout(() => { weg(); fertig(false); }, grenze);
      const weg = m.an('gespeichert', () => { clearTimeout(t); weg(); fertig(true); });
    });
  }, ms);
}

/// Knopf über seine Beschriftung (aria-label), sichtbar
export function knopf(page, name, exakt = true) {
  return page.getByRole('button', { name, exact: exakt }).filter({ visible: true }).first();
}

/// Knopf aus der Dauerleiste – ist er am schmalen Bildschirm ins Menü gewandert, dort
export async function dauerKnopf(page, name) {
  const b = page.getByRole('button', { name, exact: true }).filter({ visible: true });
  if (await b.count()) { await b.first().click(); return; }
  await knopf(page, 'Menü').click();
  await page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
}

/// zufällige Freihandstriche als Objekte (für Last-Szenarien), mit festem Startwert
export function erzeugeStriche(n, breite = 300, hoehe = 180, punkte = 16, start = 1) {
  let s = start;
  const zufall = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const liste = [];
  for (let i = 0; i < n; i++) {
    let x = zufall() * breite, y = zufall() * hoehe;
    const p = [];
    for (let j = 0; j < punkte; j++) {
      x += (zufall() - 0.5) * 6;
      y += (zufall() - 0.5) * 6;
      p.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
    }
    liste.push({ id: 'last' + i, typ: 'strich', punkte: p, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } });
  }
  return liste;
}

/// misst die Abstände von requestAnimationFrame während fn() im Browser läuft; liefert { mittel, max, n }
export async function startBildzeit(page) {
  await page.evaluate(() => {
    const z = { liste: [], an: true, letzte: performance.now() };
    window.__bildzeit = z;
    const schritt = (t) => { if (!z.an) return; z.liste.push(t - z.letzte); z.letzte = t; requestAnimationFrame(schritt); };
    requestAnimationFrame((t) => { z.letzte = t; requestAnimationFrame(schritt); });
  });
}

export async function stoppBildzeit(page) {
  return page.evaluate(() => {
    const z = window.__bildzeit;
    z.an = false;
    const l = z.liste;
    const mittel = l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
    return { mittel: Math.round(mittel * 10) / 10, max: Math.round(Math.max(0, ...l)), n: l.length };
  });
}
