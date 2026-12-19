// barrierefrei.spec.js – Barrierefreiheit (WCAG 2.2 AA, soweit für eine Zeichentafel sinnvoll; Auftrag F17, Abschnitt 5/8):
// zugängliche Namen in de/fr/en (Accessibility-Snapshot), Rollen und gedrückte Zustände, Tastatur (Tab-Durchlauf,
// Fokusrahmen, Esc und Fokusrückgabe, Fokusfalle im Dialog), berechnete Kontraste in beiden Themen und auf allen
// Tafelfarben, Touch-Ziele ≥ 44 px, weniger Bewegung, Live-Bereiche, <html lang>.
import { test, expect } from '@playwright/test';
import { oeffne, sammleFehler, knopf, dauerKnopf, weisseTafel } from './hilfen.js';

// Fenster, die über ein Ereignis der App aufgehen
const FENSTER = ['einstellungen-oeffnen', 'tafeln-oeffnen', 'hilfe', 'exportieren', 'rechner-fenster', 'vektor-fenster', 'koerper-fenster', 'vorlagen-fenster', 'koppeln', 'datenschutz'];
const TAFELN = ['weiss', 'papier', 'kreide', 'grau', 'schwarz'];

/// Zugriff auf den Kontext der laufenden App
async function k(page, fn, arg) {
  return page.evaluate(async ({ quelle, arg: a }) => {
    const { k: kontext } = await import(new URL('js/app.js', document.baseURI).href);
    return (new Function('k', 'arg', `return (${quelle})(k, arg)`))(kontext, a);
  }, { quelle: fn.toString(), arg });
}

/// am iPhone die Größe des neuesten Geräts (402 × 874)
async function iphoneGroesse(page, testInfo) {
  if (testInfo.project.name === 'iphone') await page.setViewportSize({ width: 402, height: 874 });
}

async function thema(page, name) {
  await k(page, (kk, n) => kk.setzeEinstellung('thema', n), name);
  await expect(page.locator('html')).toHaveAttribute('data-thema', name);
}

/// öffnet ein Fenster über sein Ereignis und liefert es (sichtbarer Dialog), sonst null
async function oeffneFenster(page, ereignis) {
  await k(page, (kk, e) => kk.melde(e), ereignis);
  await page.waitForTimeout(100);
  // Einblendung abwarten (sonst sind die Farben noch halb durchsichtig)
  await page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]));
  const d = page.locator('section.fenster:not([hidden])').last();
  return (await d.count()) ? d : null;
}

async function schliesseAlle(page) {
  for (let i = 0; i < 6; i++) {
    if (!(await page.locator('section.fenster:not([hidden])').count())) break;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(50);
  }
}

// MARK: Messfunktionen im Browser

/// Kontrast von Text (und Rändern von Eingabefeldern) aller sichtbaren Elemente innerhalb von wurzel
function messeKontraste(wurzelSel) {
  const mische = (v, h, a) => v.map((c, i) => c * a + h[i] * (1 - a));
  const farbe = (s) => {
    const c = s.match(/^color\(srgb ([^)]+)\)/);   // WebKit liefert Farben als color(srgb r g b / a) mit 0…1
    if (c) { const p = c[1].split(/[ /]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0];
    const p = m[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const kontrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /// Hintergrund hinter el: Ebenen von innen nach außen übereinander gelegt
  const grund = (el) => {
    const ebenen = [];
    for (let a = el; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      const c = farbe(s.backgroundColor);
      if (c[3] > 0) ebenen.push(c);
      if (c[3] >= 1) break;
    }
    let g = [255, 255, 255];
    for (const c of ebenen.reverse()) g = mische(c.slice(0, 3), g, c[3]);
    return g;
  };
  const deckkraft = (el) => { let o = 1; for (let a = el; a; a = a.parentElement) o *= Number(getComputedStyle(a).opacity); return o; };
  const sichtbar = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !el.closest('[hidden], [aria-hidden="true"]');
  };
  const wurzel = document.querySelector(wurzelSel);
  const befunde = [], werte = [];
  const walker = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  const gesehen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || gesehen.has(el) || !n.textContent.trim() || !sichtbar(el)) continue;
    if (el.closest('#flaeche, .katex, svg, script, style') || el.closest(':disabled')) continue;
    gesehen.add(el);
    const s = getComputedStyle(el);
    const g = grund(el), c = farbe(s.color), o = deckkraft(el);
    const text = mische(c.slice(0, 3), g, c[3] * o);
    const gross = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    const soll = gross ? 3 : 4.5;
    const wert = kontrast(text, g);
    werte.push(wert);
    if (wert < soll) befunde.push(`Text „${n.textContent.trim().slice(0, 24)}“ <${el.tagName.toLowerCase()}.${String(el.className).slice(0, 24)}> ${wert.toFixed(2)} < ${soll}`);
  }
  // Rand der Eingabefelder (Bedienelement, 1.4.11): ≥ 3:1 zum Hintergrund
  for (const el of wurzel.querySelectorAll('input[type=text], input[type=number], input[type=search], input[type=email], input[type=url], select, textarea')) {
    if (!sichtbar(el) || el.disabled) continue;
    const s = getComputedStyle(el);
    if (parseFloat(s.borderTopWidth) < 1) continue;
    const g = grund(el.parentElement);
    const wert = kontrast(mische(farbe(s.borderTopColor).slice(0, 3), g, farbe(s.borderTopColor)[3]), g);
    werte.push(wert);
    if (wert < 3) befunde.push(`Rand <${el.tagName.toLowerCase()}.${String(el.className).slice(0, 24)}> ${wert.toFixed(2)} < 3`);
  }
  return { befunde, kleinster: werte.length ? Math.min(...werte) : 99, n: werte.length };
}

/// Größe der Bedienziele (Eingabefelder über ihr Label/ihren Knopf) – liefert Verstöße gegen min px
function messeZiele(min) {
  const zu = [];
  const liste = document.querySelectorAll('#app button, #app input:not([type=hidden]), #app select, #app textarea, #app [role="button"], #app [role="menuitem"], #app [role="slider"], #app summary');
  for (const el of liste) {
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || el.closest('[hidden]') || el.closest('[aria-hidden="true"]')) continue;
    // Farbfelder und Kontrollkästchen: das umgebende Label zählt
    let ziel = el;
    if (el.tagName === 'INPUT' && ['color', 'checkbox', 'radio', 'range'].includes(el.type) && el.closest('label')) ziel = el.closest('label');
    const r = ziel.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.width < min - 0.5 || r.height < min - 0.5) zu.push(`${el.tagName.toLowerCase()}${el.type && el.tagName === 'INPUT' ? '[' + el.type + ']' : ''} „${(el.getAttribute('aria-label') || el.textContent || el.title || '?').trim().slice(0, 28)}“ ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  return zu;
}

// MARK: Namen, Rollen, Zustände

for (const lang of ['de', 'fr', 'en']) {
  test(`Namen: Leisten und Fenster ohne namenlose Bedienelemente (${lang})`, async ({ page }, ti) => {
    await iphoneGroesse(page, ti);
    const fehler = sammleFehler(page);
    await oeffne(page, `?lang=${lang}`);
    await page.waitForTimeout(250);
    const namenlos = /^\s*- (button|checkbox|textbox|combobox|slider|switch|radio|spinbutton|menuitem|tab|link|searchbox)(?! ")(?=\s|:|$)/;
    const pruefe = async (wo) => {
      const snap = await page.locator('body').ariaSnapshot();
      const ohne = snap.split('\n').filter((z) => namenlos.test(z));
      expect.soft(ohne, `${wo}: Elemente ohne Namen`).toEqual([]);
      return snap;
    };
    const start = await pruefe('Start');
    // Leisten und Zeichenfläche tragen Rolle und Namen
    expect(start).toMatch(/- toolbar "[^"]+"/);
    expect(start).toMatch(/- application "[^"]+"/);
    for (const e of FENSTER) {
      const d = await oeffneFenster(page, e);
      if (!d) continue;
      await expect(d).toHaveAttribute('role', 'dialog');
      expect(((await d.getAttribute('aria-label')) || '').length, `${e}: Fenster ohne Namen`).toBeGreaterThan(1);
      await pruefe(e);
      await schliesseAlle(page);
    }
    expect(fehler).toEqual([]);
  });
}

test('Namen folgen der Sprache (fr, en) und <html lang> folgt der Wahl in den Einstellungen', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('de');
  const erwartet = { fr: /Annuler/, en: /Undo/, de: /Rückgängig/ };
  for (const lang of ['fr', 'en', 'de']) {
    await k(page, async (kk, l) => { kk.setzeEinstellung('sprache', l); (await import(new URL('js/i18n.js', document.baseURI).href)).setzeSprache(l); }, lang);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
    expect(await page.locator('body').ariaSnapshot()).toMatch(erwartet[lang]);
    // Beschriftung der Zeichenfläche wechselt mit
    const name = await page.locator('#flaeche').getAttribute('aria-label');
    expect(name).toBe({ de: 'Zeichenfläche', fr: 'Surface de dessin', en: 'Drawing surface' }[lang]);
  }
});

test('Zeichenfläche: Rolle application mit Name und Kurzbeschreibung', async ({ page }) => {
  await oeffne(page, '?lang=de');
  const f = page.locator('#flaeche');
  await expect(f).toHaveAttribute('role', 'application');
  const id = await f.getAttribute('aria-describedby');
  expect(id, 'aria-describedby fehlt').toBeTruthy();
  const text = await page.locator('#' + id).evaluate((e) => e.textContent.trim());
  expect(text.length).toBeGreaterThan(20);
  expect(text.length, 'Beschreibung kurz halten').toBeLessThan(260);
});

test('gedrückte Zustände: genau ein Werkzeug gedrückt, Menü meldet aria-expanded', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de');
  await page.waitForTimeout(250);
  const leiste = page.getByRole('toolbar', { name: 'Werkzeuge' }).filter({ visible: true });
  expect(await leiste.count()).toBe(1);
  const gedrueckt = async () => leiste.locator('[aria-pressed="true"]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  expect(await gedrueckt()).toEqual([expect.stringMatching(/^Stift/)]);
  // anderes Werkzeug per Tastenkürzel: der Zustand folgt
  await k(page, (kk) => kk.setzeWerkzeug('marker'));
  await page.waitForTimeout(100);
  const g = await gedrueckt();
  expect(g.length).toBe(1);
  expect(g[0]).not.toMatch(/^Stift/);
  // jeder Schalter mit aria-pressed hat genau true oder false
  const unklar = await page.locator('#app [aria-pressed]').evaluateAll((l) => l.filter((e) => !['true', 'false', 'mixed'].includes(e.getAttribute('aria-pressed'))).length);
  expect(unklar).toBe(0);
  // Menüknopf
  const m = knopf(page, 'Menü');
  await expect(m).toHaveAttribute('aria-expanded', 'false');
  await m.click();
  await expect(m).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(m).toHaveAttribute('aria-expanded', 'false');
  // Fenster-Einklappknopf
  await k(page, (kk) => kk.melde('einstellungen-oeffnen'));
  const ein = page.locator('section.fenster:not([hidden]) .fenster-knopf[data-symbol]').first();
  const vorher = await ein.getAttribute('aria-expanded');
  await ein.click();
  expect(await ein.getAttribute('aria-expanded')).not.toBe(vorher);
});

// MARK: Tastatur

test('Tab-Durchlauf: keine Tastaturfalle, kein positives tabindex, alles erreichbar', async ({ page, browserName }, ti) => {
  test.skip(browserName === 'webkit', 'WebKit springt per Tab nur zu Links und Feldern, nicht zu Knöpfen (Systemeinstellung)');
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de&tour=0');
  await page.waitForTimeout(250);
  expect(await page.locator('[tabindex]').evaluateAll((l) => l.filter((e) => Number(e.getAttribute('tabindex')) > 0).length)).toBe(0);
  const kennung = () => page.evaluate(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    return (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 30) + '|' + a.tagName + '|' + Math.round(a.getBoundingClientRect().left) + ',' + Math.round(a.getBoundingClientRect().top);
  });
  const besucht = [];
  let wiederholt = 0;
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const id = await kennung();
    if (id === null) break;                       // Fokus hat die Seite verlassen: Kreis geschlossen
    if (besucht.includes(id)) { if (++wiederholt >= 2) break; } else wiederholt = 0;
    besucht.push(id);
  }
  expect(besucht.length, 'Fokus bleibt nicht hängen').toBeGreaterThan(3);
  expect(new Set(besucht).size, 'dieselbe Stelle immer wieder = Falle').toBe(besucht.filter((x, i) => besucht.indexOf(x) === i).length);
  // jedes sichtbare Bedienelement ist per Tab oder (Leiste/Menü/Gruppe) per Pfeiltasten erreichbar
  const unerreichbar = await page.evaluate(() => {
    const aus = [];
    for (const el of document.querySelectorAll('#app button, #app input, #app select, #app textarea')) {
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === 'hidden' || el.closest('[hidden]') || el.disabled || el.type === 'hidden') continue;
      if (el.tabIndex >= 0) continue;
      if (!el.closest('[role="toolbar"], [role="menu"], [role="radiogroup"], [role="tablist"], [role="listbox"], [role="group"]')) aus.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30));
    }
    return aus;
  });
  expect(unerreichbar, 'sichtbar, aber nicht per Tastatur erreichbar').toEqual([]);
});

test('Pfeiltasten in der Werkzeugleiste bewegen den Fokus (Roving)', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de&tour=0');
  await page.waitForTimeout(250);
  const leiste = page.getByRole('toolbar', { name: 'Werkzeuge' }).filter({ visible: true });
  await leiste.locator('button[aria-pressed="true"]').first().focus();
  const a = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  expect(a).toMatch(/^Stift/);
  const waagrecht = await leiste.getAttribute('aria-orientation');
  await page.keyboard.press(waagrecht === 'vertical' ? 'ArrowDown' : 'ArrowRight');
  const b = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  expect(b).not.toBe(a);
  expect(await page.evaluate(() => !!document.activeElement.closest('[role="toolbar"]'))).toBe(true);
});

/// Fokusrahmen des fokussierten Elements: sichtbar (Outline oder Schatten) und ≥ 3:1 zur Umgebung
function messeFokus() {
  if (!document.activeElement || document.activeElement === document.body) return { name: 'Seite', art: 'ausserhalb', k: 99 };   // Fokus hat die Seite verlassen
  const farbe = (s) => {
    const c = s.match(/^color\(srgb ([^)]+)\)/);   // WebKit liefert Farben als color(srgb r g b / a) mit 0…1
    if (c) { const p = c[1].split(/[ /]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0];
    const p = m[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const kontrast = (x, y) => { const p = lum(x), q = lum(y); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
  const mische = (v, h, al) => v.map((c, i) => c * al + h[i] * (1 - al));
  const grund = (el) => {
    const e = [];
    for (let x = el; x; x = x.parentElement) { const c = farbe(getComputedStyle(x).backgroundColor); if (c[3] > 0) e.push(c); if (c[3] >= 1) break; }
    let g = [255, 255, 255];
    for (const c of e.reverse()) g = mische(c.slice(0, 3), g, c[3]);
    return g;
  };
  let a = document.activeElement;
  // unsichtbares Feld (Farbwahl) trägt keinen eigenen Rahmen: der Rahmen sitzt am Label darum
  for (let n = 0; n < 3 && a.parentElement && (getComputedStyle(a).outlineStyle === 'none' || getComputedStyle(a).opacity === '0') && a.parentElement.matches(':focus-within'); n++) a = a.parentElement;
  const s = getComputedStyle(a);
  const name = (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 28);
  const breite = parseFloat(s.outlineWidth);
  if (s.outlineStyle !== 'none' && breite >= 2) {
    const innen = parseFloat(s.outlineOffset) < 0;
    const umgebung = grund(innen ? a : (a.parentElement || a));
    const c = farbe(s.outlineColor);
    const k = kontrast(mische(c.slice(0, 3), umgebung, c[3]), umgebung);
    return { name, art: 'outline', k };
  }
  if (s.boxShadow && s.boxShadow !== 'none') return { name, art: 'schatten', k: 99 };
  return { name, art: 'keiner', k: 0 };
}

for (const th of ['hell', 'dunkel']) {
  test(`sichtbarer Fokusrahmen (${th}): Leisten, Fenster, alle Tafelfarben`, async ({ page, browserName }, ti) => {
    test.skip(browserName === 'webkit', 'WebKit springt per Tab nur zu Links und Feldern, nicht zu Knöpfen (Systemeinstellung)');
    await iphoneGroesse(page, ti);
    await oeffne(page, '?lang=de&tour=0');
    await thema(page, th);
    const befunde = [];
    for (const tafel of TAFELN) {
      await k(page, (kk, n) => kk.setzeEinstellung('tafel', n), tafel);
      await page.waitForTimeout(80);
      // per Tab über die Leisten (Tastatur-Modus, damit :focus-visible greift)
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const m = await page.evaluate(messeFokus);
        if (m.art === 'keiner' || m.k < 3) befunde.push(`${tafel}: ${m.name} ${m.art} ${m.k.toFixed(2)}`);
      }
    }
    // in Fenstern
    for (const e of ['einstellungen-oeffnen', 'hilfe', 'tafeln-oeffnen']) {
      const d = await oeffneFenster(page, e);
      if (!d) continue;
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const m = await page.evaluate(messeFokus);
        if (m.art === 'keiner' || m.k < 3) befunde.push(`${e}: ${m.name} ${m.art} ${m.k.toFixed(2)}`);
      }
      await schliesseAlle(page);
    }
    expect([...new Set(befunde)]).toEqual([]);
  });
}

test('Esc schließt das Fenster und gibt den Fokus an den auslösenden Knopf zurück', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de&tour=0');
  await page.waitForTimeout(250);
  // Hilfe über Tastatur (Dauerleiste, am schmalen Bildschirm im Menü)
  let ausloeser = page.getByRole('button', { name: 'Hilfe', exact: true }).filter({ visible: true });
  let ueberMenue = false;
  if (!(await ausloeser.count())) { ueberMenue = true; ausloeser = knopf(page, 'Menü'); }
  await ausloeser.first().focus();
  await page.keyboard.press('Enter');
  if (ueberMenue) {
    const punkt = page.getByRole('menuitem', { name: 'Hilfe' }).or(page.getByRole('button', { name: 'Hilfe', exact: true })).filter({ visible: true }).last();
    await punkt.focus();
    await page.keyboard.press('Enter');
  }
  const d = page.getByRole('dialog', { name: 'Hilfe' }).filter({ visible: true });
  await expect(d).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('section.fenster')), { message: 'Fokus im Fenster' }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  const zurueck = await page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || '').trim() : null; });
  expect(zurueck, 'Fokus nach Esc nicht verloren').not.toBeNull();
  // direkt aus der Leiste geöffnet: genau dorthin zurück; über das Menü: auf den Menüknopf
  expect(zurueck).toBe(ueberMenue ? 'Menü' : 'Hilfe');
});

test('Rückfrage-Dialog: modal, Fokusfalle, Esc = Nein, Fokus kehrt zurück', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await oeffne(page, '?lang=de&tour=0');
  await page.waitForTimeout(250);
  const ausloeser = page.getByRole('toolbar').filter({ visible: true }).first().locator('button:not([disabled])').filter({ visible: true }).first();
  await ausloeser.focus();
  const kennung = await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').trim());
  await page.evaluate(async () => {
    const { frage } = await import(new URL('js/oberflaeche/meldung.js', document.baseURI).href);
    window.__antwort = undefined;
    frage({ titel: 'Löschen?', text: 'Wirklich alles löschen?', ja: 'Ja', nein: 'Nein', gefaehrlich: true }).then((w) => { window.__antwort = w; });
  });
  const dlg = page.getByRole('alertdialog', { name: 'Löschen?' });
  await expect(dlg).toBeVisible();
  await expect(dlg).toHaveAttribute('aria-modal', 'true');
  await expect(dlg).toHaveAccessibleDescription('Wirklich alles löschen?');
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('.dialog')), { message: 'Fokus springt in den Dialog' }).toBe(true);
  for (let i = 0; i < 7; i++) {
    expect(await page.evaluate(() => !!document.activeElement.closest('.dialog')), `Fokus im Dialog nach ${i} Tab`).toBe(true);
    await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
  }
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  expect(await page.evaluate(() => window.__antwort)).toBe(false);
  expect(await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').trim())).toBe(kennung);
});

// MARK: Kontraste

for (const th of ['hell', 'dunkel']) {
  for (const beamer of [false, true]) {
    test(`Kontraste (${th}${beamer ? ', Beamer' : ''}): Text ≥ 4,5:1, Eingabefeld-Rand ≥ 3:1 in Leisten und Fenstern`, async ({ page }, ti) => {
      await iphoneGroesse(page, ti);
      await oeffne(page, '?lang=de&tour=0' + (beamer ? '&beamer=1' : ''));
      // der Urhebervermerk liegt auf der Tafel (Canvas); die Prüfung kennt nur den Grund der Oberfläche
      await weisseTafel(page);
      await thema(page, th);
      await page.waitForTimeout(200);
      const befunde = [];
      const messe = async (wo, sel) => {
        const r = await page.evaluate(messeKontraste, sel);
        for (const b of r.befunde) befunde.push(`${wo}: ${b}`);
        return r;
      };
      const start = await messe('Start', '#app');
      expect(start.n, 'Texte gefunden').toBeGreaterThan(3);
      for (const e of FENSTER) {
        const d = await oeffneFenster(page, e);
        if (!d) continue;
        await messe(e, '#app');
        await schliesseAlle(page);
      }
      expect([...new Set(befunde)]).toEqual([]);
    });
  }
}

test('Kontraste der Themen-Variablen (Rechnung aus css/themen.css): Schrift, leise Schrift, Akzent, Rand der Felder', async ({ page }) => {
  await oeffne(page, '?lang=de&tour=0');
  const rechne = async (th, beamer) => {
    await thema(page, th);
    await k(page, (kk, b) => kk.setzeEinstellung('beamer', b), beamer);
    return page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const hex = (n) => { const v = s.getPropertyValue(n).trim(); const c = document.createElement('canvas').getContext('2d'); c.fillStyle = v; const h = c.fillStyle; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
      const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const K = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const feld = s.getPropertyValue('--rand-feld').trim() ? '--rand-feld' : '--rand';
      return {
        schrift: K('--schrift', '--flaeche'), schriftFl2: K('--schrift', '--flaeche-2'),
        leise: K('--schrift-leise', '--flaeche'), leiseFl2: K('--schrift-leise', '--flaeche-2'),
        akzentSchrift: K('--akzent-schrift', '--akzent'), akzent: K('--akzent', '--flaeche'), akzentFl2: K('--akzent', '--flaeche-2'),
        gefahr: K('--gefahr', '--flaeche'), gefahrFl2: K('--gefahr', '--flaeche-2'),
        feld: K(feld, '--flaeche'), feldFl2: K(feld, '--flaeche-2'),
      };
    });
  };
  for (const th of ['hell', 'dunkel']) {
    for (const beamer of [false, true]) {
      const w = await rechne(th, beamer);
      const wo = `${th}${beamer ? ' Beamer' : ''}`;
      for (const n of ['schrift', 'schriftFl2', 'leise', 'leiseFl2', 'akzentSchrift', 'gefahr', 'gefahrFl2']) expect(w[n], `${wo} ${n}`).toBeGreaterThanOrEqual(4.5);
      for (const n of ['akzent', 'akzentFl2', 'feld', 'feldFl2']) expect(w[n], `${wo} ${n}`).toBeGreaterThanOrEqual(3);
    }
  }
});

test('Tinte und Raster: Standardtinte hat auf jeder Tafelfarbe ≥ 3:1 zum Grund', async ({ page }) => {
  await oeffne(page, '?lang=de&tour=0');
  const r = await page.evaluate(async () => {
    const st = await import(new URL('js/ansicht/stile.js', document.baseURI).href);
    const hex = (h) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = h; const x = c.fillStyle; return [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); };
    const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const K = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const aus = {};
    for (const n of st.TAFEL_NAMEN) aus[n] = K(st.farbe('tinte', n), st.TAFELN[n].grund);
    return aus;
  });
  for (const [n, w] of Object.entries(r)) expect(w, 'Tinte auf ' + n).toBeGreaterThanOrEqual(3);
});

// MARK: Touch-Ziele

for (const th of ['hell', 'dunkel']) {
  test(`Touch-Ziele ≥ 44 px in Leisten und Fenstern (${th})`, async ({ page }, ti) => {
    await iphoneGroesse(page, ti);
    await oeffne(page, '?lang=de&tour=0');
    await thema(page, th);
    await page.waitForTimeout(200);
    const befunde = [];
    for (const z of await page.evaluate(messeZiele, 44)) befunde.push('Start: ' + z);
    for (const e of FENSTER) {
      const d = await oeffneFenster(page, e);
      if (!d) continue;
      await page.waitForTimeout(100);
      for (const z of await page.evaluate(messeZiele, 44)) befunde.push(`${e}: ${z}`);
      await schliesseAlle(page);
    }
    // Seitenleiste und Menü
    await knopf(page, 'Menü').click();
    for (const z of await page.evaluate(messeZiele, 44)) befunde.push('Menü: ' + z);
    await page.keyboard.press('Escape');
    expect([...new Set(befunde)]).toEqual([]);
  });
}

// MARK: weniger Bewegung

test('prefers-reduced-motion: keine laufenden Animationen in Hilfe, Tour, Meldungen und Fenstern', async ({ page }, ti) => {
  await iphoneGroesse(page, ti);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await oeffne(page, '?lang=de&tour=1');
  await page.waitForTimeout(1500);
  const lauf = () => page.evaluate(() => document.getAnimations().filter((a) => {
    const e = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
    return a.playState === 'running' && e && (e.iterations === Infinity || (e.activeDuration || 0) > 50);
  }).map((a) => (a.animationName || a.transitionProperty || a.constructor.name) + ' ' + ((a.effect && a.effect.target && a.effect.target.className) || '')));
  expect(await page.locator('.tour').count(), 'Tour sichtbar').toBe(1);
  expect(await lauf(), 'Tour').toEqual([]);
  await page.keyboard.press('Escape');
  await k(page, (kk) => kk.melde('hilfe'));
  await page.waitForTimeout(600);
  expect(await lauf(), 'Hilfe').toEqual([]);
  await k(page, async (kk) => { const { meldung } = await import(new URL('js/oberflaeche/meldung.js', document.baseURI).href); meldung('Test', { dauer: 100 }); });
  await page.waitForTimeout(500);
  expect(await lauf(), 'Meldung').toEqual([]);
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  // CSS: Übergänge und Animationen aller Bedienelemente sind praktisch aus
  const lang = await page.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => {
    const s = getComputedStyle(e);
    const dauer = (v) => Math.max(0, ...v.split(',').map((x) => parseFloat(x) * (x.includes('ms') ? 1 : 1000)));
    return dauer(s.transitionDuration) > 50 || (s.animationName !== 'none' && dauer(s.animationDuration) > 50);
  }).map((e) => e.className).slice(0, 5));
  expect(lang, 'Elemente mit Übergang > 50 ms').toEqual([]);
});

test('Tour: kein Live-Bereich, per Tastatur bedienbar, hält an bei Fokus, Esc gibt den Fokus zurück', async ({ page }) => {
  await oeffne(page, '?lang=de&tour=0');
  await page.waitForTimeout(250);
  // ausdrücklich gewünscht (Ereignis wie „Tour ansehen“ in der Hilfe): Fokus springt in die Karte
  const ausloeser = page.getByRole('toolbar').filter({ visible: true }).first().locator('button:not([disabled])').filter({ visible: true }).first();
  await ausloeser.focus();
  const name = await ausloeser.getAttribute('aria-label');
  await k(page, (kk) => kk.melde('tour'));
  const tour = page.locator('.tour');
  await expect(tour).toBeVisible();
  await expect(tour).toHaveAttribute('role', 'dialog');
  expect(await tour.getAttribute('aria-label')).toBeTruthy();
  expect(await tour.getAttribute('aria-live'), 'Tour ist kein Live-Bereich').toBeNull();
  expect(await page.evaluate(() => !!document.activeElement.closest('.tour')), 'Fokus in der Tour').toBe(true);
  // läuft nicht von selbst weiter, solange der Fokus in der Karte ist (2.2.1)
  const schritt = await tour.getAttribute('data-schritt');
  await page.waitForTimeout(6500);
  expect(await tour.getAttribute('data-schritt'), 'Tour hält an').toBe(schritt);
  await page.keyboard.press('Enter');                        // „Weiter“
  await expect(tour).not.toHaveAttribute('data-schritt', schritt);
  await page.keyboard.press('Escape');
  await expect(tour).toBeHidden();
  expect(await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || '').trim())).toBe(name);
});

// MARK: Live-Bereiche

test('Meldungen: ein höflicher Live-Bereich (status), Fehler als alert, sonst keine geschwätzigen Regionen', async ({ page }) => {
  await oeffne(page, '?lang=de&tour=0');
  await k(page, async (kk) => { const { meldung } = await import(new URL('js/oberflaeche/meldung.js', document.baseURI).href); meldung('Gespeichert', { dauer: 5000 }); });
  const status = page.getByRole('status').filter({ hasText: 'Gespeichert' });
  await expect(status).toHaveCount(1);
  const regionen = await page.evaluate(() => [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]')].filter((e) => !e.closest('[hidden]')).map((e) => ({
    rolle: e.getAttribute('role'), live: e.getAttribute('aria-live'), klasse: String(e.className).slice(0, 30), text: e.textContent.trim().length,
  })));
  expect(regionen.filter((r) => r.live === 'assertive' && r.rolle !== 'alert'), 'assertive nur als alert').toEqual([]);
  expect(regionen.length, 'Live-Bereiche: wenige').toBeLessThanOrEqual(3);
  // Fehlermeldungen: dringlich
  await k(page, async (kk) => { const { meldung } = await import(new URL('js/oberflaeche/meldung.js', document.baseURI).href); meldung('Fehler beim Öffnen', { dauer: 5000, art: 'fehler' }); });
  await expect(page.getByRole('alert').filter({ hasText: 'Fehler beim Öffnen' })).toHaveCount(1);
  // Dauer-Anzeigen (Zoom, Seitenzahl, Stoppuhr) sind keine Live-Bereiche
  expect(await page.locator('.gt-dauerleiste [aria-live], .gt-kontextleiste [aria-live], .gt-werkzeugleiste [aria-live]').count()).toBe(0);
});

test('<html lang> folgt der Sprache aus der Adresse', async ({ page }) => {
  for (const lang of ['de', 'fr', 'en']) {
    await oeffne(page, `?lang=${lang}&tour=0`);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
  }
});
