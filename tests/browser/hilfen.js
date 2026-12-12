// hilfen.js – gemeinsame Helfer der Browser-Szenarien.

/// öffnet die App mit leerem Speicher (frische Tafel) und wartet, bis sie bereit ist
export async function oeffne(page, suche = '') {
  await page.goto('./' + suche);
  await page.evaluate(async () => {
    localStorage.clear();
    if (indexedDB.databases) for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name);
  });
  await page.goto('./' + suche);
  await page.waitForFunction(() => window.geotafelBereit === true);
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
  await page.evaluate(async ({ punkte: p, typ: t, schritte, druck, id }) => {
    const el = document.getElementById('flaeche');
    const sende = (name, x, y, tasten) => el.dispatchEvent(new PointerEvent(name, {
      pointerId: id, pointerType: t, isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true,
      button: name === 'pointermove' ? -1 : 0, buttons: tasten, pressure: tasten ? druck : 0, width: 1, height: 1,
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
  }, { punkte, typ, schritte: opt.schritte || 8, druck: opt.druck || 0.5, id: opt.id || 7 });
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
