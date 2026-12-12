// tour.js – Tour beim ersten Start: fünf kurze Schritte (zusammen höchstens 30 Sekunden), jederzeit überspringbar,
// über „Tour ansehen“ in der Hilfe (Ereignis 'tour') wieder aufrufbar. „Gesehen“ steht im localStorage unter
// 'geotafel-tour-gesehen'. Die Tour erscheint von selbst nur, wenn sie noch nicht gezeigt wurde und der Browser nicht
// ferngesteuert wird (automatisierte Prüfungen bleiben ungestört); ?tour=1 erzwingt sie, ?tour=0 unterdrückt sie.
// Gilt gleich im Browser, in der eigenen App (WKWebView) und auf dem Stick (file:).
// Die Karte ist kein Fenster, sondern eine feste Einblendung am Rand ohne Merkliste (sie soll nie von selbst wiederkehren).
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { TOUR_SCHRITTE, TOUR_SCHLUESSEL, sollTourZeigen } from '../kern/hilfe-daten.js';

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function sichtbar(e) {
  if (!e || !e.getClientRects().length) return false;
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
}

function knopf(klasse, sym, text, fn) {
  const b = el('button', klasse);
  b.type = 'button';
  b.innerHTML = symbol(sym) + '<span class="gt-text"></span>';
  b.querySelector('.gt-text').textContent = text;
  b.setAttribute('aria-label', text);
  b.addEventListener('click', fn);
  return b;
}

export function einrichten(k) {
  const t = k.t;
  let karte = null, ring = null, balken = null, zaehler = null, titel = null, text = null, weiter = null, aus = null;
  let schritt = -1, zeitgeber = null, balkenAnim = null;
  let gemerkt = false;          // ohne localStorage: nur einmal je Sitzung
  let vorherFokus = null;       // Rückgabe des Fokus, wenn die Tour mit Fokus in der Karte gestartet wurde
  let haelt = false;            // Maus oder Fokus in der Karte: die Tour läuft nicht von selbst weiter (WCAG 2.2.1)

  function gesehen() {
    try { return localStorage.getItem(TOUR_SCHLUESSEL) === '1'; } catch (e) { return gemerkt; }
  }
  function merke() {
    gemerkt = true;
    try { localStorage.setItem(TOUR_SCHLUESSEL, '1'); } catch (e) { /* gesperrt */ }
  }

  function finde(ziele) {
    for (const s of ziele) {
      for (const e of document.querySelectorAll(s)) if (sichtbar(e) && !e.closest('.tour')) return e;
    }
    return null;
  }

  function bauen() {
    karte = el('div', 'tour');
    karte.setAttribute('role', 'dialog');
    karte.tabIndex = -1;
    ring = el('div', 'tour-ring');
    ring.setAttribute('aria-hidden', 'true');
    const kopf = el('div', 'tour-kopf');
    zaehler = el('span', 'tour-zaehler');
    titel = el('strong', 'tour-titel');
    kopf.append(zaehler, titel);
    text = el('p', 'tour-text');
    balken = el('div', 'tour-balken');
    balken.setAttribute('aria-hidden', 'true');
    balken.append(el('span'));
    const reihe = el('div', 'tour-knoepfe');
    weiter = knopf('tour-weiter', 'rechts', '', () => naechster());
    aus = knopf('tour-aus', 'schliessen', '', () => beende('uebersprungen'));
    reihe.append(weiter, aus);
    karte.append(kopf, text, balken, reihe);
    for (const art of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) karte.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
    karte.addEventListener('contextmenu', (e) => e.preventDefault());
    // solange Maus oder Fokus in der Karte sind, hält die Tour an; danach läuft der Schritt von vorn
    const halte = () => { haelt = true; clearTimeout(zeitgeber); if (balkenAnim) balkenAnim.pause(); };
    const loese = () => {
      if (!karte || karte.matches(':hover') || karte.contains(document.activeElement)) return;
      haelt = false;
      if (schritt >= 0) zeige(schritt);
    };
    karte.addEventListener('pointerenter', halte);
    karte.addEventListener('focusin', halte);
    karte.addEventListener('pointerleave', () => setTimeout(loese, 0));
    karte.addEventListener('focusout', () => setTimeout(loese, 0));
    schuetzeKnoepfe(karte);
    k.app.append(ring, karte);
  }

  function beschrifte() {
    if (!karte || schritt < 0) return;
    const s = TOUR_SCHRITTE[schritt];
    const letzter = schritt === TOUR_SCHRITTE.length - 1;
    karte.setAttribute('aria-label', t('einfuehrung.tour.titel'));
    zaehler.textContent = t('einfuehrung.tour.schritt', schritt + 1, TOUR_SCHRITTE.length);
    titel.textContent = t('einfuehrung.tour.' + s.id + '.titel');
    text.textContent = t('einfuehrung.tour.' + s.id + '.text');
    const wText = letzter ? t('einfuehrung.tour.fertig') : t('einfuehrung.tour.weiter');
    weiter.querySelector('.gt-text').textContent = wText;
    weiter.setAttribute('aria-label', wText);
    weiter.querySelector('svg').outerHTML = symbol(letzter ? 'haken' : 'rechts');
    const aText = t('einfuehrung.tour.ueberspringen');
    aus.querySelector('.gt-text').textContent = aText;
    aus.setAttribute('aria-label', aText);
    aus.hidden = letzter;
  }

  function platziere() {
    if (!karte) return;
    const ziel = finde(TOUR_SCHRITTE[schritt].ziel);
    if (ziel) {
      const r = ziel.getBoundingClientRect();
      ring.style.display = 'block';
      ring.style.left = (r.left - 5) + 'px';
      ring.style.top = (r.top - 5) + 'px';
      ring.style.width = (r.width + 10) + 'px';
      ring.style.height = (r.height + 10) + 'px';
    } else {
      ring.style.display = 'none';
    }
  }

  function zeige(i) {
    clearTimeout(zeitgeber);
    if (balkenAnim) { balkenAnim.cancel(); balkenAnim = null; }
    schritt = i;
    beschrifte();
    platziere();
    const ms = TOUR_SCHRITTE[i].ms;
    karte.dataset.schritt = String(i + 1);
    const wegen = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fuellung = balken.querySelector('span');
    if (!wegen && fuellung.animate) balkenAnim = fuellung.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
    else fuellung.style.transform = 'scaleX(' + ((i + 1) / TOUR_SCHRITTE.length) + ')';
    if (!haelt) zeitgeber = setTimeout(naechster, ms);
  }

  function naechster() {
    if (schritt + 1 >= TOUR_SCHRITTE.length) beende('fertig');
    else zeige(schritt + 1);
  }

  function taste(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); beende('uebersprungen'); }
  }

  function beende(art) {
    if (!karte) return;
    clearTimeout(zeitgeber);
    if (balkenAnim) { balkenAnim.cancel(); balkenAnim = null; }
    window.removeEventListener('keydown', taste, true);
    window.removeEventListener('resize', platziere);
    const hatteFokus = karte.contains(document.activeElement);
    karte.remove();
    ring.remove();
    karte = ring = null;
    schritt = -1;
    haelt = false;
    if (hatteFokus && vorherFokus && document.contains(vorherFokus) && vorherFokus.focus) { try { vorherFokus.focus({ preventScroll: true }); } catch (e) { vorherFokus.focus(); } }
    vorherFokus = null;
    k.melde('tour-ende', { art });
  }

  /// Tour jetzt zeigen (auch wiederholt); mit fokus = true (ausdrücklich gewünscht) springt der Fokus auf „Weiter“
  function starte(fokus = true) {
    if (karte) return;
    vorherFokus = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    merke();
    bauen();
    window.addEventListener('keydown', taste, true);
    window.addEventListener('resize', platziere);
    zeige(0);
    if (fokus === true) { try { weiter.focus({ preventScroll: true }); } catch (e) { weiter.focus(); } }
    k.melde('tour-start');
  }

  k.an('tour', () => starte(true));
  k.an('sprache', beschrifte);
  // die Leisten ordnen sich nach dem Start noch an (Gruppen klappen zusammen): Rahmen neu setzen
  k.an('einstellungen', () => { if (karte) setTimeout(platziere, 120); });

  const parameter = k.url ? k.url.get('tour') : null;
  const automatisiert = typeof navigator !== 'undefined' && navigator.webdriver === true;
  if (sollTourZeigen({ gesehen: gesehen(), parameter, automatisiert })) setTimeout(() => starte(false), 900);   // von selbst: den Fokus nicht wegnehmen
  return { starte, beende };
}
