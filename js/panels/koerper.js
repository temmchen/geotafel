// koerper.js (Fenster) – Fenster „Körper“ (F12) zum gewählten Körper: Vorschau, die sich durch Ziehen (oder mit den
// Pfeiltasten) drehen lässt, Körperart, Maße in cm, Ansicht (frei drehbar oder Schrägbild in Kavalierperspektive),
// Drehung und Neigung als Regler, verdeckte Kanten, Eckpunkte und ihre Namen, Kantenbeschriftung (Name, Wert),
// Raumdiagonale, Schnittfläche, Körpernetz mit Regler 0–100 % und animiertem Auf- und Zuklappen
// (prefers-reduced-motion: ohne Animation), Maßstab. Ohne gewählten Körper zeigt es die Körper zum Einfügen.
// Jede Änderung ist eine Operation „aendern“ (Rückgängig); Eingaben in dasselbe Feld sind ein Schritt.
//   einrichten(k)  Fenster anlegen (einmalig); öffnet sich beim Ereignis 'koerper-fenster'
//     ({ offen: true, tipp: true } = durch Antippen geöffnet: kein Fokus ins Fenster, neben den Körper legen)
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { freieFlaeche } from '../instrumente/platte.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { neueId, grenzen } from '../modell/objekte.js';
import { zahl, liesZahl } from '../kern/zahlformat.js';
import { tafel } from '../ansicht/stile.js';
import { umgebung } from '../ansicht/zeichner.js';
import { zeichneKoerper } from '../ansicht/zeichner-koerper.js';
import {
  ARTEN, MASS_FELDER, STANDARD_MASSE, HAT, KANTEN_ARTEN, normalisiere, zeichenplan, volumenUndOberflaeche, raumdiagonaleLaenge,
  modell,
} from '../kern/koerper.js';
import { gewaehlteKoerper, neuerKoerper, gedreht } from '../werkzeuge/koerper-hilfe.js';

const VORSCHAU_H = 190;
const NETZ_MS = 1400;

let eingerichtet = null;

const bewegungArm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const stellen = (v) => zahl(v, 2, { kuerzen: true });

export function einrichten(k) {
  if (eingerichtet) return eingerichtet;
  if (typeof document === 'undefined') return null;
  const t = k.t;
  const inhalt = document.createElement('div');
  inhalt.className = 'eig koerper-fenster';
  const f = fenster({ id: 'koerper', titel: 'koerper.titel', inhalt, breite: 400, hoehe: 700, klasse: 'fenster-koerper' });
  eingerichtet = f;
  const schutz = schuetzeKnoepfe(f.el);

  let aktualisierer = [];
  let signatur = '';
  let canvas = null;
  let animation = 0;

  const koerper = () => gewaehlteKoerper(k);
  const aktuell = (id) => k.seite().objekte.find((o) => o.id === id && o.typ === 'koerper') || null;

  // MARK: Bausteine

  function abschnitt(text) {
    const s = document.createElement('section');
    s.className = 'eig-abschnitt';
    const h = document.createElement('h3');
    h.className = 'eig-ueberschrift';
    h.textContent = text;
    s.append(h);
    inhalt.append(s);
    return s;
  }

  function zeile(ort, text, ...steuer) {
    const z = document.createElement('div');
    z.className = 'eig-zeile';
    const n = document.createElement('span');
    n.className = 'eig-name';
    n.textContent = text;
    n.id = 'kf-' + neueId();
    const r = document.createElement('div');
    r.className = 'eig-werte';
    r.append(...steuer);
    z.append(n, r);
    for (const s of steuer) if (!s.getAttribute('aria-label') && !s.getAttribute('aria-labelledby')) s.setAttribute('aria-labelledby', n.id);
    ort.append(z);
    return z;
  }

  function knopf(text, sym, fn, klasse = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knopf klein ' + klasse;
    b.innerHTML = (sym ? symbol(sym) : '') + '<span></span>';
    b.querySelector('span').textContent = text;
    b.setAttribute('aria-label', text);
    b.addEventListener('click', fn);
    return b;
  }

  /// Schalter mit aria-pressed; aus() → true = nicht bedienbar
  function schalter(text, lies, setze, sym = null, aus = null) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knopf klein koerper-schalter';
    b.innerHTML = (sym ? symbol(sym) : '') + '<span></span>';
    b.querySelector('span').textContent = text;
    b.setAttribute('aria-label', text);
    b.addEventListener('click', () => setze(b.getAttribute('aria-pressed') !== 'true'));
    aktualisierer.push(() => {
      b.setAttribute('aria-pressed', String(!!lies()));
      b.disabled = !!(aus && aus());
    });
    return b;
  }

  /// Zahlenfeld: lies() → Zahl, setze(zahl, kette) → false bei ungültig
  function zahlfeld(praefix, einheit, lies, setze, ziffern = 2) {
    const box = document.createElement('span');
    box.className = 'eig-zahl';
    if (praefix) { const p = document.createElement('span'); p.className = 'eig-praefix'; p.textContent = praefix; box.append(p); }
    const ein = document.createElement('input');
    ein.type = 'text';
    ein.inputMode = 'decimal';
    ein.autocomplete = 'off';
    ein.spellcheck = false;
    ein.className = 'eig-feld';
    if (praefix) ein.setAttribute('aria-label', praefix);
    let kette = null;
    ein.addEventListener('focus', () => { kette = neueId(); ein.select(); });
    ein.addEventListener('input', () => {
      const v = liesZahl(ein.value);
      const gut = Number.isFinite(v) && setze(v, kette) !== false;
      ein.setAttribute('aria-invalid', String(!gut && ein.value.trim() !== ''));
    });
    ein.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ein.blur(); } });
    ein.addEventListener('blur', () => { ein.removeAttribute('aria-invalid'); aktualisiere(); });
    box.append(ein);
    if (einheit) { const u = document.createElement('span'); u.className = 'eig-einheit'; u.textContent = einheit; box.append(u); }
    aktualisierer.push(() => {
      if (document.activeElement === ein) return;
      const v = lies();
      ein.value = Number.isFinite(v) ? zahl(v, ziffern, { kuerzen: true }) : '';
    });
    return box;
  }

  /// Regler mit Anzeige des Werts; setze(wert, kette)
  function regler(label, min, max, schritt, lies, setze, format, aus = null) {
    const box = document.createElement('span');
    box.className = 'koerper-regler-box';
    const r = document.createElement('input');
    r.type = 'range';
    r.min = String(min); r.max = String(max); r.step = String(schritt);
    r.className = 'koerper-regler';
    r.setAttribute('aria-label', label);
    const ausgabe = document.createElement('output');
    ausgabe.className = 'koerper-wert';
    let kette = null;
    const neu = () => { kette = neueId(); };
    r.addEventListener('pointerdown', neu);
    r.addEventListener('focus', neu);
    r.addEventListener('input', () => { if (!kette) neu(); setze(parseFloat(r.value), kette); });
    box.append(r, ausgabe);
    aktualisierer.push(() => {
      const v = lies();
      r.value = String(v);
      ausgabe.textContent = format(v);
      r.disabled = !!(aus && aus());
    });
    return box;
  }

  function aendere(id, felder, kette = null) {
    const o = aktuell(id);
    if (!o) return;
    k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder }, kette);
  }

  // MARK: Vorschau

  function zeichneVorschau(o) {
    if (!canvas) return;
    const b = canvas.clientWidth || 340;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(b * dpr) || canvas.height !== Math.round(VORSCHAU_H * dpr)) {
      canvas.width = Math.round(b * dpr);
      canvas.height = Math.round(VORSCHAU_H * dpr);
    }
    const ctx = canvas.getContext('2d');
    const seite = k.seite();
    const tf = tafel(seite.tafel);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = tf.grund;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const kopie = { ...o, id: 'vorschau', x: 0, y: 0 };
    const p = zeichenplan(kopie);
    const g = p.grenzen;
    const bw = Math.max(1, g[2] - g[0]) + 18, bh = Math.max(1, g[3] - g[1]) + 18;
    const s = Math.min(b / bw, VORSCHAU_H / bh);
    const cx = (g[0] + g[2]) / 2, cy = (g[1] + g[3]) / 2;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (b / 2 - cx * s), dpr * (VORSCHAU_H / 2 - cy * s));
    const u = umgebung(seite.tafel, k.einstellungen.palette, s);
    zeichneKoerper(ctx, kopie, u);
  }

  function vorschauBauen(o) {
    const id = o.id;
    const c = document.createElement('canvas');
    c.className = 'koerper-vorschau';
    c.tabIndex = 0;
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', t('koerper.vorschau'));
    c.style.height = VORSCHAU_H + 'px';
    canvas = c;
    let zug = null;
    c.addEventListener('pointerdown', (ev) => {
      const q = aktuell(id);
      if (!q) return;
      c.setPointerCapture(ev.pointerId);
      zug = { x: ev.clientX, y: ev.clientY, dreh: normalisiere(q).dreh, kette: neueId(), schraeg: q.ansicht === 'schraeg' };
      ev.preventDefault();
    });
    c.addEventListener('pointermove', (ev) => {
      if (!zug) return;
      const dreh = gedreht(zug.dreh, ev.clientX - zug.x, ev.clientY - zug.y);
      const felder = { dreh };
      // Ziehen in der Vorschau dreht frei: das Schrägbild ist fest (45°)
      if (zug.schraeg) { felder.ansicht = 'frei'; zug.schraeg = false; }
      aendere(id, felder, zug.kette);
    });
    const ende = () => { zug = null; };
    c.addEventListener('pointerup', ende);
    c.addEventListener('pointercancel', ende);
    c.addEventListener('keydown', (ev) => {
      const q = aktuell(id);
      const schritt = ev.shiftKey ? 1 : 5;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (!q || !d) return;
      ev.preventDefault();
      const dreh = gedreht(normalisiere(q).dreh, d[0] * schritt * 2, d[1] * schritt * 2);
      aendere(id, q.ansicht === 'schraeg' ? { dreh, ansicht: 'frei' } : { dreh }, 'tasten-' + id);
    });
    aktualisierer.push(() => { const q = aktuell(id); if (q) zeichneVorschau(q); });
    const ort = document.createElement('div');
    ort.className = 'koerper-vorschau-box';
    ort.append(c);
    const hinweis = document.createElement('p');
    hinweis.className = 'koerper-hinweis';
    hinweis.textContent = t('koerper.vorschau.hinweis');
    ort.append(hinweis);
    inhalt.append(ort);
  }

  // MARK: Netz

  function animiereNetz(id, ziel) {
    cancelAnimationFrame(animation);
    const o = aktuell(id);
    if (!o || !HAT[o.art].netz) return;
    const von = o.netz ? normalisiere(o).netz.auf : (ziel < 0.5 ? 1 : 0);
    if (bewegungArm() || Math.abs(ziel - von) < 1e-9) { aendere(id, { netz: { auf: ziel } }); return; }
    const kette = neueId();
    const t0 = performance.now();
    const dauer = NETZ_MS * Math.abs(ziel - von);
    const schritt = (jetzt) => {
      const x = Math.min(1, (jetzt - t0) / dauer);
      const e = x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
      aendere(id, { netz: { auf: Math.round((von + (ziel - von) * e) * 1000) / 1000 } }, kette);
      if (x < 1) animation = requestAnimationFrame(schritt);
    };
    animation = requestAnimationFrame(schritt);
  }

  // MARK: Abschnitte

  function einfuegen() {
    const s = abschnitt(t('koerper.einfuegen'));
    const p = document.createElement('p');
    p.className = 'koerper-hinweis';
    p.textContent = t('koerper.leer');
    s.append(p);
    s.append(artKnoepfe(null));
  }

  /// Knöpfe der zehn Körper: ohne gewählten Körper fügen sie einen ein, sonst wechseln sie die Art
  function artKnoepfe(o) {
    const box = document.createElement('div');
    box.className = 'koerper-arten';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', t('koerper.art'));
    for (const a of ARTEN) {
      const b = knopf(t('koerper.art.' + a), 'koerper-' + a, () => {
        if (!o) {
          const fl = k.flaeche.getBoundingClientRect();
          const [x0, y0, x1, y1] = freieFlaeche(k);
          const [wx, wy] = k.kamera.zuWelt((x0 + x1) / 2 || fl.width / 2, (y0 + y1) / 2 || fl.height / 2);
          const neu = neuerKoerper(k, wx, wy, { art: a });
          k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: neu });
          k.setzeAuswahl([neu.id]);
          return;
        }
        const q = aktuell(o.id);
        if (!q || q.art === a) return;
        const felder = { art: a, masse: { ...STANDARD_MASSE[a] } };
        if (!HAT[a].netz && q.netz) felder.netz = null;
        if (!HAT[a].diagonale && q.diagonale) felder.diagonale = null;
        aendere(o.id, felder);
      }, 'koerper-art');
      if (o) aktualisierer.push(() => { const q = aktuell(o.id); b.setAttribute('aria-pressed', String(!!q && q.art === a)); });
      box.append(b);
    }
    return box;
  }

  function einKoerper(o) {
    const id = o.id;
    const q = () => aktuell(id) || o;
    const n = () => normalisiere(q());

    vorschauBauen(o);

    const sk = abschnitt(t('koerper.abschnitt.koerper'));
    sk.append(artKnoepfe(o));

    const sm = abschnitt(t('koerper.abschnitt.masse'));
    for (const feld of MASS_FELDER[o.art]) {
      const labelKey = o.art === 'stumpf' && feld === 'r' ? 'koerper.mass.rOben' : 'koerper.mass.' + feld;
      zeile(sm, t(labelKey), zahlfeld(feld, 'cm', () => n().masse[feld], (v, kette) => {
        if (!(v > 0) || v > 1000) return false;
        aendere(id, { masse: { ...n().masse, [feld]: v } }, kette);
        return true;
      }));
    }
    const info = document.createElement('p');
    info.className = 'koerper-hinweis koerper-info';
    sm.append(info);
    aktualisierer.push(() => {
      const w = volumenUndOberflaeche(n().art, n().masse);
      const d = raumdiagonaleLaenge(n().art, n().masse);
      info.textContent = `${t('koerper.volumen')}: ${stellen(w.v)} cm³ · ${t('koerper.oberflaeche')}: ${stellen(w.o)} cm²`
        + (d !== null ? ` · ${t('koerper.raumdiagonale')}: ${stellen(d)} cm` : '');
    });

    const sa = abschnitt(t('koerper.abschnitt.ansicht'));
    const ansicht = document.createElement('div');
    ansicht.className = 'koerper-reihe';
    ansicht.setAttribute('role', 'group');
    ansicht.setAttribute('aria-label', t('koerper.ansicht'));
    for (const w of ['frei', 'schraeg']) {
      const b = knopf(t('koerper.ansicht.' + w), 'koerper-' + (w === 'frei' ? 'frei' : 'schraeg'), () => aendere(id, { ansicht: w }), 'koerper-schalter');
      aktualisierer.push(() => b.setAttribute('aria-pressed', String(n().ansicht === w)));
      ansicht.append(b);
    }
    sa.append(ansicht);
    const frei = () => n().ansicht !== 'frei';
    zeile(sa, t('koerper.dreh.psi'), regler(t('koerper.dreh.psi'), -180, 180, 1, () => Math.round(n().dreh[0]),
      (v, kette) => aendere(id, { dreh: [v, n().dreh[1]] }, kette), (v) => `${zahl(v, 0)}°`, frei));
    zeile(sa, t('koerper.dreh.eps'), regler(t('koerper.dreh.eps'), -90, 90, 1, () => Math.round(n().dreh[1]),
      (v, kette) => aendere(id, { dreh: [n().dreh[0], v] }, kette), (v) => `${zahl(v, 0)}°`, frei));
    const sh = document.createElement('p');
    sh.className = 'koerper-hinweis';
    sh.textContent = t('koerper.schraeg.hinweis');
    sa.append(sh);
    aktualisierer.push(() => { sh.hidden = n().ansicht !== 'schraeg'; });
    zeile(sa, t('koerper.massstab'), zahlfeld('', 'mm', () => n().massstab, (v, kette) => {
      if (!(v > 0.5 && v < 200)) return false;
      aendere(id, { massstab: v === 10 ? null : v }, kette);
      return true;
    }));

    const sz = abschnitt(t('koerper.abschnitt.anzeige'));
    const reihe1 = document.createElement('div');
    reihe1.className = 'koerper-reihe';
    reihe1.append(
      schalter(t('koerper.verdeckt'), () => n().verdeckt, (w) => aendere(id, { verdeckt: w ? null : false })),
      schalter(t('koerper.ecken'), () => n().ecken, (w) => aendere(id, { ecken: w ? true : null })),
      schalter(t('koerper.diagonale'), () => n().diagonale && HAT[n().art].diagonale, (w) => aendere(id, { diagonale: w ? true : null }), null, () => !HAT[n().art].diagonale),
      schalter(t('koerper.fuellung'), () => !!(q().stil && q().stil.fuellung), (w) => aendere(id, { stil: fuellStil(q().stil, w) })),
    );
    sz.append(reihe1);
    const namen = document.createElement('input');
    namen.type = 'text';
    namen.className = 'eig-feld eig-text';
    namen.autocomplete = 'off';
    namen.spellcheck = false;
    namen.maxLength = 60;
    namen.setAttribute('aria-label', t('koerper.eckennamen'));
    let nk = null;
    namen.addEventListener('focus', () => { nk = neueId(); });
    namen.addEventListener('input', () => {
      const teile = namen.value.split(/[\s,;]+/).filter((x) => x !== '');
      aendere(id, { eckenNamen: teile.length ? teile : null }, nk);
    });
    namen.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); namen.blur(); } });
    const zn = zeile(sz, t('koerper.eckennamen'), namen);
    aktualisierer.push(() => {
      zn.hidden = !n().ecken;
      namen.placeholder = standardNamen(n());
      if (document.activeElement !== namen) namen.value = (n().eckenNamen || []).join(' ');
    });
    const kz = document.createElement('div');
    kz.className = 'koerper-reihe';
    kz.setAttribute('role', 'group');
    kz.setAttribute('aria-label', t('koerper.kanten'));
    for (const w of KANTEN_ARTEN) {
      const b = knopf(t('koerper.kanten.' + w), null, () => aendere(id, { kanten: w === 'aus' ? null : w }), 'koerper-schalter');
      aktualisierer.push(() => b.setAttribute('aria-pressed', String(n().kanten === w)));
      kz.append(b);
    }
    zeile(sz, t('koerper.kanten'), kz);

    // Schnittfläche
    const ss = abschnitt(t('koerper.abschnitt.schnitt'));
    ss.append(schalter(t('koerper.schnitt'), () => !!n().schnitt, (w) => aendere(id, { schnitt: w ? { h: 0.5 } : null })));
    zeile(ss, t('koerper.schnitt.hoehe'), regler(t('koerper.schnitt.hoehe'), 5, 95, 1, () => Math.round((n().schnitt ? n().schnitt.h : 0.5) * 100),
      (v, kette) => aendere(id, { schnitt: { h: v / 100 } }, kette), (v) => `${zahl(v, 0)} %`, () => !n().schnitt));

    // Netz
    const sn = abschnitt(t('koerper.abschnitt.netz'));
    const nr = document.createElement('div');
    nr.className = 'koerper-reihe';
    nr.append(
      schalter(t('koerper.netz'), () => !!n().netz && HAT[n().art].netz, (w) => aendere(id, { netz: w ? { auf: 1 } : null }), 'koerper-netz', () => !HAT[n().art].netz),
      knopf(t('koerper.netz.zuklappen'), null, () => animiereNetz(id, 0), 'koerper-netz-zu'),
      knopf(t('koerper.netz.aufklappen'), null, () => animiereNetz(id, 1), 'koerper-netz-auf'),
    );
    sn.append(nr);
    zeile(sn, t('koerper.netz.auf'), regler(t('koerper.netz.auf'), 0, 100, 1, () => Math.round((n().netz ? n().netz.auf : 1) * 100),
      (v, kette) => { cancelAnimationFrame(animation); aendere(id, { netz: { auf: v / 100 } }, kette); }, (v) => `${zahl(v, 0)} %`, () => !n().netz));
    const nh = document.createElement('p');
    nh.className = 'koerper-hinweis';
    nh.textContent = t('koerper.netz.kein');
    nh.hidden = HAT[o.art].netz;
    sn.append(nh);
    for (const b of nr.querySelectorAll('.koerper-netz-zu, .koerper-netz-auf')) aktualisierer.push(() => { b.disabled = !HAT[n().art].netz; });
  }

  /// Stil mit oder ohne Flächenfarbe
  function fuellStil(stil, an) {
    const neu = { ...(stil || {}) };
    if (an) neu.fuellung = 'gelb'; else delete neu.fuellung;
    return neu;
  }

  function standardNamen(o) {
    const m = modell(o.art, o.masse);
    if (!m.rund) return m.namen.join(' ');
    return o.art === 'kugel' ? 'M' : (o.art === 'kegel' ? 'M S' : 'M1 M2');
  }

  // MARK: Aufbau

  function sig() {
    const l = koerper();
    const o = l[0];
    return o ? [o.id, o.art, k.seite().id].join('|') : 'leer|' + k.seite().id;
  }

  function bauen() {
    aktualisierer = [];
    canvas = null;
    inhalt.textContent = '';
    const l = koerper();
    signatur = sig();
    if (!l.length) { einfuegen(); return; }
    if (l.length > 1) {
      const p = document.createElement('p');
      p.className = 'eig-kopf';
      p.textContent = t('koerper.anzahl', l.length);
      inhalt.append(p);
    }
    einKoerper(l[0]);
    aktualisiere();
  }

  function aktualisiere() {
    for (const fn of aktualisierer) { try { fn(); } catch (err) { console.error(err); } }
  }

  let geplant = false;
  function spaeter() {
    if (!f.offen || geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      if (!f.offen) return;
      const fokus = inhalt.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
      if (sig() !== signatur && !fokus) bauen(); else aktualisiere();
    });
  }

  /// legt das Fenster in die freie Fläche, nicht über den gewählten Körper
  function platziere() {
    const l = koerper();
    if (!l.length || !f.offen) return;
    const fl = k.flaeche.getBoundingClientRect(), ap = k.app.getBoundingClientRect();
    const [x0, y0, x1, y1] = freieFlaeche(k);
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const o of l) {
      const g = grenzen(o);
      for (const [wx, wy] of [[g[0], g[1]], [g[2], g[3]]]) {
        const [sx, sy] = k.kamera.zuSchirm(wx, wy);
        bx0 = Math.min(bx0, sx); bx1 = Math.max(bx1, sx); by0 = Math.min(by0, sy); by1 = Math.max(by1, sy);
      }
    }
    const [w, h] = f.groesse;
    const rand = 12;
    const passt = (x, y) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
    const frei = (x, y) => x + w <= bx0 - rand || x >= bx1 + rand || y + h <= by0 - rand || y >= by1 + rand;
    const jetzt = f.el.getBoundingClientRect();
    const jx = jetzt.left - fl.left, jy = jetzt.top - fl.top;
    if (passt(jx, jy) && frei(jx, jy)) return;
    const y = Math.max(y0 + rand, Math.min(y1 - h - rand, (by0 + by1) / 2 - h / 2));
    const kandidaten = [[bx1 + rand * 2, y], [bx0 - w - rand * 2, y], [x1 - w - rand, y0 + rand], [x0 + rand, y0 + rand],
      [x1 - w - rand, y1 - h - rand], [x0 + rand, y1 - h - rand]];
    const ziel = kandidaten.find(([x, yy]) => passt(x, yy) && frei(x, yy)) || kandidaten.find(([x, yy]) => passt(x, yy)) || null;
    if (ziel) f.setzeLage(ziel[0] + fl.left - ap.left, ziel[1] + fl.top - ap.top);
  }

  k.an('koerper-fenster', (d) => {
    const tipp = !!(d && d.tipp);
    if (d && d.offen) f.oeffnen({ fokus: !tipp }); else if (d && d.offen === false) f.schliessen(); else f.umschalten();
    if (f.offen) { schutz.geoeffnet(); bauen(); }
    if (f.offen && tipp) platziere();
  });
  k.an('auswahl', spaeter);
  k.an('objekte', spaeter);
  k.an('seite', spaeter);
  k.an('sprache', () => { if (f.offen) bauen(); });
  if (f.offen) bauen();
  return f;
}
