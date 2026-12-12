// fenster.js – schwebende Fenster über der Tafel: verschieben, einklappen, Größe ziehen, an den Rand andocken.
// fenster({ id, titel (Sprachschlüssel), inhalt (Element oder HTML), breite?, hoehe?, klasse? })
//   → { el, inhalt, oeffnen({ fokus? }), schliessen(), umschalten(), setzeLage(x, y), groesse, offen }
// Lage, Größe, eingeklappt, angedockt und offen werden je id in localStorage ('geotafel.fenster') gemerkt.
// Unter 600 px Breite erscheint das Fenster als Blatt von unten über die volle Breite.
import { t } from '../i18n.js';
import { an } from '../zustand.js';
import { symbol } from './symbole.js';

const SCHLUESSEL = 'geotafel.fenster';
const ANDOCK_RAND = 28;         // Bildschirmpixel: so nah am Rand losgelassen = andocken
const MIN_B = 260, MIN_H = 160;
const FOKUSSIERBAR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const schmalAbfrage = (typeof matchMedia !== 'undefined') ? matchMedia('(max-width: 599px)') : null;
const stapel = [];              // offene Fenster, das letzte liegt vorne
const alle = new Set();
let ebene = 100;
let eingerichtet = false;

function schmal() { return !!(schmalAbfrage && schmalAbfrage.matches); }

function liesAlle() {
  try { return JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}') || {}; } catch (e) { return {}; }
}

function merke(id, lage) {
  try {
    const a = liesAlle();
    a[id] = lage;
    localStorage.setItem(SCHLUESSEL, JSON.stringify(a));
  } catch (e) { /* voll oder gesperrt */ }
}

function wurzel() { return document.getElementById('app') || document.body; }

function begrenze(v, a, b) { return Math.max(a, Math.min(b, v)); }

/// einmalig: Esc schließt das vorderste Fenster, Größenänderung hält alle Fenster im Bild
function einrichtenGlobal() {
  if (eingerichtet) return;
  eingerichtet = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !stapel.length) return;
    e.preventDefault();
    stapel[stapel.length - 1].schliessen();
  });
  const neu = () => { for (const f of alle) f._anwenden(); };
  window.addEventListener('resize', neu);
  window.addEventListener('orientationchange', neu);
  if (schmalAbfrage) {
    if (schmalAbfrage.addEventListener) schmalAbfrage.addEventListener('change', neu);
    else if (schmalAbfrage.addListener) schmalAbfrage.addListener(neu);
  }
  an('sprache', () => { for (const f of alle) f._texte(); });
}

export function fenster({ id, titel, inhalt, breite = 380, hoehe = 460, klasse = '' }) {
  einrichtenGlobal();

  const el = document.createElement('section');
  el.className = 'fenster' + (klasse ? ' ' + klasse : '');
  el.setAttribute('role', 'dialog');
  el.tabIndex = -1;
  el.hidden = true;
  el.dataset.fenster = id;

  const kopf = document.createElement('div');
  kopf.className = 'fenster-kopf';
  kopf.tabIndex = 0;
  const titelEl = document.createElement('h2');
  titelEl.className = 'fenster-titel';
  titelEl.id = 'fenster-titel-' + id;
  titelEl.dataset.t = titel;
  const knopfEin = knopf('einklappen', 'fenster.einklappen');
  const knopfZu = knopf('schliessen', 'ui.schliessen');
  kopf.append(titelEl, knopfEin, knopfZu);

  const innen = document.createElement('div');
  innen.className = 'fenster-inhalt';
  if (inhalt instanceof Node) innen.append(inhalt);
  else if (typeof inhalt === 'string') innen.innerHTML = inhalt;

  const griff = document.createElement('div');
  griff.className = 'fenster-griff';
  griff.setAttribute('aria-hidden', 'true');

  el.append(kopf, innen, griff);
  el.setAttribute('aria-labelledby', titelEl.id);
  wurzel().append(el);

  // gemerkte Lage
  const gemerkt = liesAlle()[id] || {};
  const app = wurzel();
  const lage = {
    x: typeof gemerkt.x === 'number' ? gemerkt.x : Math.max(16, (app.clientWidth - breite) / 2 + alle.size * 24),
    y: typeof gemerkt.y === 'number' ? gemerkt.y : 72 + alle.size * 24,
    b: typeof gemerkt.b === 'number' ? gemerkt.b : breite,
    h: typeof gemerkt.h === 'number' ? gemerkt.h : hoehe,
    ein: !!gemerkt.ein,
    dock: gemerkt.dock === 'links' || gemerkt.dock === 'rechts' ? gemerkt.dock : null,
    offen: !!gemerkt.offen,
  };
  const sichern = () => merke(id, { ...lage });

  // Beim allerersten Öffnen (noch keine gemerkte Lage) in den freien Raum zwischen den Leisten legen, damit das
  // Fenster weder die Werkzeugleiste noch die Kontextleiste verdeckt; danach bestimmt der Nutzer die Lage.
  let frisch = typeof gemerkt.y !== 'number' && typeof gemerkt.h !== 'number';
  function passeInFreienRaum() {
    if (schmal()) return;
    const A = app.getBoundingClientRect();
    let oben = 0, unten = A.height;
    for (const l of document.querySelectorAll('.gt-huelle, .gt-kontextleiste, .gt-dauerleiste')) {
      const r = l.getBoundingClientRect();
      if (!r.width || !r.height || r.width < A.width * 0.3) continue;      // nur waagerechte Leisten
      if (r.top - A.top < A.height / 2) oben = Math.max(oben, r.bottom - A.top);
      else unten = Math.min(unten, r.top - A.top);
    }
    const frei = unten - oben - 16;
    if (frei < MIN_H) return;
    lage.h = Math.min(lage.h, frei);
    lage.y = Math.max(oben + 8, Math.min(lage.y, unten - 8 - lage.h));
  }

  let vorherFokus = null;

  const f = {
    el,
    inhalt: innen,
    get offen() { return !el.hidden; },
    /// opt.fokus = false: den Fokus nicht ins Fenster setzen (geöffnet durch einen Tipp auf der Tafel)
    oeffnen(opt = {}) {
      if (!el.hidden) { nachVorne(); return; }
      vorherFokus = document.activeElement;
      el.hidden = false;
      lage.offen = true;
      sichern();
      stapel.push(f);
      nachVorne();
      if (frisch) { frisch = false; passeInFreienRaum(); }
      anwenden();
      if (opt.fokus === false) return;
      requestAnimationFrame(() => {
        const ziel = innen.querySelector(FOKUSSIERBAR) || el;
        try { ziel.focus({ preventScroll: true }); } catch (e) { ziel.focus(); }
      });
    },
    schliessen() {
      if (el.hidden) return;
      const hatteFokus = el.contains(document.activeElement);
      el.hidden = true;
      lage.offen = false;
      sichern();
      if (typeof f.beimSchliessen === 'function') { try { f.beimSchliessen(); } catch (e) { console.error(e); } }
      const i = stapel.indexOf(f);
      if (i >= 0) stapel.splice(i, 1);
      if (hatteFokus) {
        const z = (vorherFokus && document.contains(vorherFokus) && vorherFokus !== document.body) ? vorherFokus
          : (stapel.length ? stapel[stapel.length - 1].el : null);
        if (z) { try { z.focus({ preventScroll: true }); } catch (e) { z.focus(); } }
        else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      }
    },
    umschalten() { if (el.hidden) f.oeffnen(); else f.schliessen(); },
    /// Lage (links oben, Pixel in #app) setzen, z. B. neben den bearbeiteten Objekten; angedockt/Blatt: ohne Wirkung
    setzeLage(x, y) { if (lage.dock || schmal()) return; lage.x = x; lage.y = y; anwenden(); sichern(); },
    get groesse() { const r = el.getBoundingClientRect(); return [r.width, r.height]; },
    _anwenden: () => { if (!el.hidden) anwenden(); },
    _texte: texte,
  };
  alle.add(f);

  function knopf(name, schluessel) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fenster-knopf';
    b.dataset.symbol = name;
    b.dataset.schluessel = schluessel;
    b.innerHTML = symbol(name) + '<span class="beschriftung"></span>';
    return b;
  }

  function texte() {
    titelEl.textContent = t(titel);
    el.setAttribute('aria-label', t(titel));
    kopf.setAttribute('aria-label', t('fenster.verschieben', t(titel)));
    for (const b of [knopfEin, knopfZu]) {
      const s = t(b.dataset.schluessel);
      b.setAttribute('aria-label', s);
      b.title = s;
      b.querySelector('.beschriftung').textContent = s;
    }
  }

  function setzeEingeklappt(ein) {
    lage.ein = ein;
    el.classList.toggle('eingeklappt', ein);
    innen.hidden = ein;
    knopfEin.setAttribute('aria-expanded', String(!ein));
    knopfEin.dataset.schluessel = ein ? 'fenster.ausklappen' : 'fenster.einklappen';
    knopfEin.innerHTML = symbol(ein ? 'ausklappen' : 'einklappen') + '<span class="beschriftung"></span>';
    texte();
    sichern();
    anwenden();
  }

  function nachVorne() {
    el.style.zIndex = String(++ebene);
    const i = stapel.indexOf(f);
    if (i >= 0 && i !== stapel.length - 1) { stapel.splice(i, 1); stapel.push(f); }
  }

  /// setzt Lage und Größe und hält das Fenster vollständig im sichtbaren Bereich
  function anwenden() {
    el.classList.remove('angedockt-links', 'angedockt-rechts');
    if (schmal()) {
      el.classList.add('blatt');
      el.style.left = el.style.top = el.style.width = el.style.height = '';
      return;
    }
    el.classList.remove('blatt');
    const W = app.clientWidth, H = app.clientHeight;
    const b = begrenze(lage.b, Math.min(MIN_B, W), W);
    const hKopf = kopf.offsetHeight || 48;
    if (lage.dock) {
      el.classList.add('angedockt-' + lage.dock);
      el.style.width = b + 'px';
      el.style.left = (lage.dock === 'links' ? 0 : W - b) + 'px';
      el.style.top = '0px';
      el.style.height = lage.ein ? '' : H + 'px';
      return;
    }
    const h = begrenze(lage.h, Math.min(MIN_H, H), H);
    const hSicht = lage.ein ? hKopf : h;
    lage.x = begrenze(lage.x, 0, Math.max(0, W - b));
    lage.y = begrenze(lage.y, 0, Math.max(0, H - hSicht));
    el.style.width = b + 'px';
    el.style.height = lage.ein ? '' : h + 'px';
    el.style.left = lage.x + 'px';
    el.style.top = lage.y + 'px';
  }

  // MARK: Verschieben über die Titelzeile

  let zug = null;
  kopf.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || schmal() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = el.getBoundingClientRect(), a = app.getBoundingClientRect();
    if (lage.dock) {
      // beim Lösen bleibt der Griffpunkt unter dem Zeiger
      lage.dock = null;
      lage.x = r.left - a.left;
      lage.y = r.top - a.top;
    }
    zug = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, a };
    kopf.setPointerCapture(e.pointerId);
    el.classList.add('zieht');
    e.preventDefault();
  });
  kopf.addEventListener('pointermove', (e) => {
    if (!zug || e.pointerId !== zug.id) return;
    lage.x = e.clientX - zug.a.left - zug.dx;
    lage.y = e.clientY - zug.a.top - zug.dy;
    const W = app.clientWidth, rx = e.clientX - zug.a.left;
    el.dataset.andocken = rx < ANDOCK_RAND ? 'links' : (rx > W - ANDOCK_RAND ? 'rechts' : '');
    anwenden();
  });
  const zugEnde = (e) => {
    if (!zug || e.pointerId !== zug.id) return;
    const rx = e.clientX - zug.a.left, W = app.clientWidth;
    if (e.type === 'pointerup') {
      if (rx < ANDOCK_RAND) lage.dock = 'links';
      else if (rx > W - ANDOCK_RAND) lage.dock = 'rechts';
    }
    zug = null;
    el.classList.remove('zieht');
    delete el.dataset.andocken;
    anwenden();
    sichern();
  };
  kopf.addEventListener('pointerup', zugEnde);
  kopf.addEventListener('pointercancel', zugEnde);

  // Tastatur in der Titelzeile: Pfeile verschieben, Umschalt + Pfeile ändern die Größe
  kopf.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || schmal() || e.target !== kopf) return;
    e.preventDefault();
    const s = 16;
    if (e.shiftKey) { lage.b += d[0] * s; lage.h += d[1] * s; lage.b = Math.max(MIN_B, lage.b); lage.h = Math.max(MIN_H, lage.h); }
    else { if (lage.dock) { const r = el.getBoundingClientRect(), a = app.getBoundingClientRect(); lage.dock = null; lage.x = r.left - a.left; lage.y = r.top - a.top; } lage.x += d[0] * s; lage.y += d[1] * s; }
    anwenden();
    sichern();
  });

  // MARK: Größe über den Griff in der Ecke

  let gross = null;
  griff.addEventListener('pointerdown', (e) => {
    if (schmal() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const r = el.getBoundingClientRect();
    gross = { id: e.pointerId, x: e.clientX, y: e.clientY, b: r.width, h: r.height };
    griff.setPointerCapture(e.pointerId);
    el.classList.add('zieht');
    e.preventDefault();
  });
  griff.addEventListener('pointermove', (e) => {
    if (!gross || e.pointerId !== gross.id) return;
    const richtung = lage.dock === 'rechts' ? -1 : 1;
    lage.b = Math.max(MIN_B, gross.b + richtung * (e.clientX - gross.x));
    if (!lage.dock) lage.h = Math.max(MIN_H, gross.h + (e.clientY - gross.y));
    anwenden();
  });
  const grossEnde = (e) => {
    if (!gross || e.pointerId !== gross.id) return;
    gross = null;
    el.classList.remove('zieht');
    anwenden();
    sichern();
  };
  griff.addEventListener('pointerup', grossEnde);
  griff.addEventListener('pointercancel', grossEnde);

  // MARK: Knöpfe, nach vorne holen, nichts zur Tafel durchlassen

  knopfEin.addEventListener('click', () => setzeEingeklappt(!lage.ein));
  knopfZu.addEventListener('click', () => f.schliessen());
  kopf.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) setzeEingeklappt(!lage.ein); });

  el.addEventListener('pointerdown', nachVorne, true);
  el.addEventListener('focusin', nachVorne);
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove']) {
    el.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  }
  el.addEventListener('contextmenu', (e) => {
    e.stopPropagation();
    if (!e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      f.schliessen();
      return;
    }
    // Buchstaben im Fenster lösen keine Tastenkürzel der Tafel aus (Strg/⌘-Kürzel bleiben)
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  });

  texte();
  setzeEingeklappt(lage.ein);
  if (lage.offen) { lage.offen = false; f.oeffnen(); }
  return f;
}

/// das vorderste offene Fenster (oder null)
export function vorderstesFenster() { return stapel.length ? stapel[stapel.length - 1] : null; }
