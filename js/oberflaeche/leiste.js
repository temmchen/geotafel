// leiste.js – Werkzeugleiste (Gruppen aus dem Verzeichnis der Werkzeuge) und Dauerleiste (Rückgängig, Seiten, Zoom,
// Hell/Dunkel, Vollbild, Handy, Hilfe, Menü). Beide liegen über der Tafel; Werkzeug- und Kontextleiste stehen
// gemeinsam im „Stapel“ am gewählten Rand, die Dauerleiste in der Ecke gegenüber.
// Gruppen stehen offen nebeneinander, solange die Leiste in den Platz passt. Reicht er nicht, klappen Gruppen
// zusammen (die größte zuerst, die Gruppe des aktiven Werkzeugs zuletzt) und zeigen dann das zuletzt benutzte
// Werkzeug und daneben einen Aufklapper mit allen Einträgen der Gruppe; reicht es immer noch nicht, scrollt sie.
// Ereignis 'leiste' (ohne Daten): Zustände der Aktionsknöpfe neu lesen (z. B. Instrument ein- oder ausgeblendet).
import { seiteLeeren } from '../werkzeuge/radierer.js';
import { alleWerkzeuge, alleAktionen, aktion, GRUPPEN } from '../werkzeuge/register.js';
import { istStick } from '../kern/umgebung.js';
import { neueSeite } from '../modell/dokument.js';
import { symbol } from './symbole.js';
import { sichtbaresThema } from './thema.js';

const ZULETZT = 'geotafel.leiste.zuletzt';
const ZOOM_SCHRITT = 1.25;

// MARK: gemeinsame Helfer (auch für die Kontextleiste)

/// Behälter am gewählten Rand für Werkzeug- und Kontextleiste
export function stapel(k) {
  let s = document.getElementById('gt-stapel');
  if (!s) {
    s = document.createElement('div');
    s.id = 'gt-stapel';
    s.className = 'gt-stapel';
    k.app.appendChild(s);
  }
  return s;
}

/// Pfeiltasten (und Pos1/Ende) springen von Knopf zu Knopf der Leiste; Tab bleibt unverändert. Eingabefelder und
/// Regler behalten ihre Pfeile; die Tafel bekommt die Taste nicht (sonst würde die Auswahl verschoben).
function pfeilnavigation(el, e) {
  const schritt = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Home: 'anfang', End: 'ende' }[e.key];
  if (schritt === undefined || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (!b || !el.contains(b)) return;
  const liste = Array.from(el.querySelectorAll('button')).filter((x) => !x.disabled && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
  const i = liste.indexOf(b);
  if (i < 0) return;
  let n = i + (typeof schritt === 'number' ? schritt : 0);
  if (schritt === 'anfang') n = 0;
  else if (schritt === 'ende') n = liste.length - 1;
  n = Math.max(0, Math.min(liste.length - 1, n));
  e.preventDefault();
  e.stopPropagation();
  if (n !== i) liste[n].focus();
}

/// Leisten schirmen ihre Ereignisse von der Tafel ab (Leertaste schiebt sonst die Tafel, langes Drücken öffnet Menüs)
export function abschirmen(el) {
  el.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    pfeilnavigation(el, e);
  });
  el.addEventListener('keyup', (e) => { if (e.code === 'Space') e.stopPropagation(); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('dblclick', (e) => e.preventDefault());
}

/// Knopf mit Symbol und kurzer Beschriftung
export function knopf({ klasse = '', sym, text, label, fn }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = klasse;
  b.innerHTML = symbol(sym) + '<span class="gt-text"></span>';
  setzeText(b, text, label);
  if (fn) b.addEventListener('click', fn);
  return b;
}

export function setzeText(b, text, label = text) {
  const s = b.querySelector('.gt-text');
  if (s) s.textContent = text;
  b.setAttribute('aria-label', label);
  b.title = label;
}

/// Hülle um eine scrollende Leiste: weicher Verlauf mit Pfeil an jeder Seite, an der es weitergeht
/// (nur Anzeige, wischen oder Mausrad blättert). Liefert { huelle, pruefe }.
export function mitHinweisen(el) {
  const huelle = document.createElement('div');
  huelle.className = 'gt-huelle';
  const hinweis = (seite) => {
    const h = document.createElement('div');
    h.className = 'gt-hinweis gt-hinweis-' + seite;
    h.setAttribute('aria-hidden', 'true');
    h.innerHTML = symbol(seite === 'anfang' ? 'links' : 'rechts');
    return h;
  };
  const anfang = hinweis('anfang'), ende = hinweis('ende');
  huelle.append(el, anfang, ende);
  let geplant = false;
  function pruefe() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      const senkrecht = getComputedStyle(el).flexDirection.startsWith('column');
      huelle.classList.toggle('gt-senkrecht', senkrecht);
      const pos = senkrecht ? el.scrollTop : el.scrollLeft;
      const rest = senkrecht ? el.scrollHeight - el.clientHeight - pos : el.scrollWidth - el.clientWidth - pos;
      anfang.classList.toggle('gt-sichtbar', pos > 2);
      ende.classList.toggle('gt-sichtbar', rest > 2);
    });
  }
  el.addEventListener('scroll', pruefe, { passive: true });
  // Mausrad senkrecht blättert eine waagrechte Leiste
  el.addEventListener('wheel', (e) => {
    if (getComputedStyle(el).flexDirection.startsWith('column') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  if (typeof ResizeObserver === 'function') new ResizeObserver(pruefe).observe(el);
  if (typeof MutationObserver === 'function') new MutationObserver(pruefe).observe(el, { childList: true, subtree: true });
  return { huelle, pruefe };
}

function begrenze(v, a, b) { return Math.max(a, Math.min(b, v)); }

let offen = null;             // { pop, anker, schliessen }

/// kleines Aufklappfenster neben einem Knopf; inhalt(pop, schliessen) füllt es
export function aufklapper(k, anker, titel, inhalt) {
  if (offen && offen.anker === anker) { offen.schliessen(); return; }
  if (offen) offen.schliessen();
  const pop = document.createElement('div');
  pop.className = 'gt-aufklapper';
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', titel);
  const kopf = document.createElement('div');
  kopf.className = 'gt-aufklapper-titel';
  kopf.textContent = titel;
  pop.appendChild(kopf);
  abschirmen(pop);

  function draussen(e) { if (!pop.contains(e.target) && !anker.contains(e.target) && !(e.target.closest && e.target.closest('.gt-griechisch'))) schliessen(); }
  function taste(e) { if (e.key === 'Escape') { e.stopPropagation(); schliessen(); anker.focus(); } }
  function schliessen() {
    if (!offen || offen.pop !== pop) return;
    offen = null;
    // der Fokus kehrt zum Auslöser zurück (sonst fällt er mit dem Knopf im Aufklapper ins Leere)
    if (pop.contains(document.activeElement) && anker.isConnected) { try { anker.focus({ preventScroll: true }); } catch (e) { anker.focus(); } }
    pop.remove();
    anker.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', draussen, true);
    document.removeEventListener('keydown', taste, true);
    window.removeEventListener('resize', schliessen);
  }

  inhalt(pop, schliessen);
  k.app.appendChild(pop);
  offen = { pop, anker, schliessen };
  anker.setAttribute('aria-expanded', 'true');
  platziere(pop, anker);
  document.addEventListener('pointerdown', draussen, true);
  document.addEventListener('keydown', taste, true);
  window.addEventListener('resize', schliessen);
  const ziel = pop.querySelector('[aria-pressed="true"]') || pop.querySelector('button:not([disabled])');
  if (ziel) ziel.focus({ preventScroll: true });
  return schliessen;
}

/// neben den Anker legen, zur Bildschirmmitte hin, im Fenster gehalten
function platziere(pop, anker) {
  const r = anker.getBoundingClientRect();
  const lage = document.documentElement.dataset.leiste || 'unten';
  const senkrecht = (lage === 'links' || lage === 'rechts') && anker.closest('.gt-werkzeugleiste');
  const B = window.innerWidth, H = window.innerHeight, m = 8;
  const b = pop.offsetWidth, h = pop.offsetHeight;
  let x, y;
  if (senkrecht) {
    x = (r.left + r.width / 2 < B / 2) ? r.right + m : r.left - b - m;
    y = r.top + r.height / 2 - h / 2;
  } else {
    x = r.left + r.width / 2 - b / 2;
    y = (r.top + r.height / 2 > H / 2) ? r.top - h - m : r.bottom + m;
  }
  pop.style.left = begrenze(x, m, Math.max(m, B - b - m)) + 'px';
  pop.style.top = begrenze(y, m, Math.max(m, H - h - m)) + 'px';
}

// MARK: Werkzeugleiste

function werkzeugleiste(k) {
  const el = document.createElement('div');
  el.className = 'gt-werkzeugleiste';
  el.setAttribute('role', 'toolbar');
  abschirmen(el);
  const { huelle } = mitHinweisen(el);
  huelle.classList.add('gt-wz-huelle');
  stapel(k).prepend(huelle);

  let zuletzt = {};
  try { zuletzt = JSON.parse(localStorage.getItem(ZULETZT) || '{}') || {}; } catch (e) { zuletzt = {}; }
  let zu = new Set();         // zusammengeklappte Gruppen
  let knoepfe = [];           // { b, eintrag }

  function merke(gruppe, id) {
    if (zuletzt[gruppe] === id) return;
    zuletzt[gruppe] = id;
    try { localStorage.setItem(ZULETZT, JSON.stringify(zuletzt)); } catch (e) { /* voll */ }
  }

  function name(id) {
    const s = k.t('werkzeug.' + id);
    return s === 'werkzeug.' + id ? id : s;
  }

  function eintraege() {
    const einfach = !!k.einstellungen.einfach;
    const alle = [
      ...alleWerkzeuge().map((def) => ({ def, aktion: false })),
      ...alleAktionen().filter((def) => def.leiste !== false).map((def) => ({ def, aktion: true })),
    ].filter((x) => !einfach || x.def.einfach);
    const gruppen = new Map();
    for (const g of GRUPPEN) gruppen.set(g, []);
    for (const x of alle) {
      const g = x.def.gruppe || 'einfuegen';
      if (!gruppen.has(g)) gruppen.set(g, []);
      gruppen.get(g).push(x);
    }
    return gruppen;
  }

  function gedrueckt(x) {
    if (!x.aktion) return k.zustand.werkzeug === x.def.id;
    return typeof x.def.aktiv === 'function' ? !!x.def.aktiv(k) : null;
  }

  function waehle(x, gruppe) {
    merke(gruppe, x.def.id);
    if (x.aktion) { x.def.ausfuehren(k); bauen(); }
    else if (k.zustand.werkzeug === x.def.id) zustaende();
    else k.setzeWerkzeug(x.def.id);
  }

  function werkzeugKnopf(x, gruppe, klasse = 'gt-wz') {
    const id = x.def.id;
    const label = name(id) + (x.def.taste ? ` (${x.def.taste})` : '');
    const b = knopf({ klasse, sym: x.def.symbol || id, text: name(id), label, fn: () => waehle(x, gruppe) });
    b.dataset.id = id;
    knoepfe.push({ b, x });
    return b;
  }

  function zustaende() {
    for (const { b, x } of knoepfe) {
      const p = gedrueckt(x);
      if (p === null) b.removeAttribute('aria-pressed');
      else b.setAttribute('aria-pressed', p ? 'true' : 'false');
    }
  }

  /// Vertreter einer Gruppe: aktives Werkzeug, sonst zuletzt benutztes, sonst erstes
  function vertreter(liste, gruppe) {
    return liste.find((x) => !x.aktion && x.def.id === k.zustand.werkzeug)
      || liste.find((x) => x.def.id === zuletzt[gruppe])
      || liste[0];
  }

  function gruppenKnopf(gruppe, liste) {
    const titel = k.t('gruppe.' + gruppe);
    const b = knopf({ klasse: 'gt-gruppe', sym: gruppe, text: titel, label: k.t('ui.gruppeAlle', titel) });
    b.insertAdjacentHTML('beforeend', '<span class="gt-pfeil">' + symbol('runter') + '</span>');
    b.setAttribute('aria-haspopup', 'true');
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => {
      aufklapper(k, b, titel, (pop, schliessen) => {
        const raster = document.createElement('div');
        raster.className = 'gt-raster';
        for (const x of liste) {
          const kb = werkzeugKnopf(x, gruppe, 'gt-wz gt-wz-gross');
          kb.addEventListener('click', schliessen);
          raster.appendChild(kb);
        }
        pop.appendChild(raster);
        zustaende();
      });
    });
    return b;
  }

  // beim Wechsel zwischen schmal und breit neu aufbauen (Lage der festen Einträge)
  if (typeof matchMedia === 'function') {
    const mq = matchMedia('(max-width: 719px)');
    const neu = () => bauen();
    if (mq.addEventListener) mq.addEventListener('change', neu); else if (mq.addListener) mq.addListener(neu);
  }

  function bauen() {
    knoepfe = [];
    el.textContent = '';
    const lage = k.einstellungen.leiste;
    el.setAttribute('aria-orientation', (lage === 'links' || lage === 'rechts') ? 'vertical' : 'horizontal');
    el.setAttribute('aria-label', k.t('ui.werkzeugleiste'));
    const gruppen = eintraege();
    el.appendChild(verlauf());

    if (k.einstellungen.leisteEingeklappt) {
      for (const [g, liste] of gruppen) {
        const x = liste.find((y) => !y.aktion && y.def.id === k.zustand.werkzeug);
        if (x) { el.appendChild(werkzeugKnopf(x, g)); break; }
      }
      el.appendChild(knopf({
        klasse: 'gt-wz gt-klapp', sym: 'ausklappen', text: k.t('ui.ausklappen'),
        fn: () => k.setzeEinstellung('leisteEingeklappt', false),
      }));
      zustaende();
      return;
    }

    // schmaler Bildschirm (Handy): feste Einträge wie „Vorlagen“ gleich nach Rückgängig/Wiederholen, damit sie ohne
    // Wischen sichtbar sind
    const schmal = typeof matchMedia === 'function' && matchMedia('(max-width: 719px)').matches;
    if (schmal) {
      const vorne = document.createElement('div');
      vorne.className = 'gt-abschnitt gt-fest';
      vorne.setAttribute('role', 'group');
      for (const [g, liste] of gruppen) for (const x of liste) if (x.def.fest) vorne.appendChild(werkzeugKnopf(x, g));
      if (vorne.childNodes.length) el.appendChild(vorne);
    }

    for (const [g, alle] of gruppen) {
      const liste = schmal ? alle.filter((x) => !x.def.fest) : alle;
      if (!liste.length) continue;
      const abschnitt = document.createElement('div');
      abschnitt.className = 'gt-abschnitt';
      abschnitt.setAttribute('role', 'group');
      abschnitt.setAttribute('aria-label', k.t('gruppe.' + g));
      // Einträge mit `fest: true` (z. B. „Vorlagen“) stehen immer einzeln in der Leiste, nie im Aufklapper
      const feste = liste.filter((x) => x.def.fest);
      const rest = liste.filter((x) => !x.def.fest);
      const klappt = zu.has(g) && rest.length > 2;
      if (klappt) {
        for (const x of feste) abschnitt.appendChild(werkzeugKnopf(x, g));
        abschnitt.appendChild(werkzeugKnopf(vertreter(rest, g), g));
        abschnitt.appendChild(gruppenKnopf(g, rest));
      } else {
        for (const x of liste) abschnitt.appendChild(werkzeugKnopf(x, g));
      }
      el.appendChild(abschnitt);
    }
    el.appendChild(knopf({
      klasse: 'gt-wz gt-klapp', sym: 'einklappen', text: k.t('ui.einklappen'),
      fn: () => k.setzeEinstellung('leisteEingeklappt', true),
    }));
    zustaende();
    sichtbarMachen();
  }

  // Rückgängig und Wiederholen stehen immer am Anfang der Leiste (am Board unten in Reichweite)
  let rueckKnopf = null, vorKnopf = null;
  function verlauf() {
    const a = document.createElement('div');
    a.className = 'gt-abschnitt gt-verlauf';
    a.setAttribute('role', 'group');
    a.setAttribute('aria-label', k.t('ui.verlauf'));
    rueckKnopf = knopf({ klasse: 'gt-wz', sym: 'rueck', text: k.t('ui.rueck'), fn: () => { k.rueckgaengig(); verlaufZustand(); } });
    vorKnopf = knopf({ klasse: 'gt-wz', sym: 'vor', text: k.t('ui.vor'), fn: () => { k.wiederholen(); verlaufZustand(); } });
    a.append(rueckKnopf, vorKnopf);
    verlaufZustand();
    return a;
  }
  function verlaufZustand() {
    if (rueckKnopf) rueckKnopf.disabled = !k.kannRueck();
    if (vorKnopf) vorKnopf.disabled = !k.kannVor();
  }

  function sichtbarMachen() {
    const b = el.querySelector('[aria-pressed="true"]');
    if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function laeuftUeber() {
    return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
  }

  /// erst alles offen versuchen; reicht der Platz nicht, Gruppen zusammenklappen (dann notfalls scrollen)
  function anpassen() {
    zu = new Set();
    bauen();
    if (k.einstellungen.leisteEingeklappt || !laeuftUeber()) return;
    // Reihenfolge des Zusammenklappens: nicht aktive Gruppen vor der aktiven, größere vor kleineren
    const aktiv = k.zustand.werkzeug;
    const kandidaten = Array.from(eintraege())
      .map(([g, liste]) => [g, liste.filter((x) => !x.def.fest)])
      .filter(([, liste]) => liste.length > 2)
      .map(([g, liste]) => ({ g, n: liste.length, aktiv: liste.some((x) => !x.aktion && x.def.id === aktiv) }))
      .sort((a, b) => (a.aktiv - b.aktiv) || (b.n - a.n));
    for (const c of kandidaten) {
      zu.add(c.g);
      bauen();
      if (!laeuftUeber()) break;
    }
  }

  let geplant = false;
  function spaeterAnpassen() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; anpassen(); });
  }

  k.an('werkzeug', ({ neu }) => {
    const gruppen = eintraege();
    let neuBauen = false;
    for (const [g, liste] of gruppen) {
      if (liste.some((x) => !x.aktion && x.def.id === neu)) {
        merke(g, neu);
        if (!el.querySelector(`[data-id="${CSS.escape(neu)}"]`)) neuBauen = true;
      }
    }
    if (k.einstellungen.leisteEingeklappt) bauen();
    else if (neuBauen) anpassen();
    else { zustaende(); sichtbarMachen(); }
  });
  k.an('einstellungen', ({ name: n }) => {
    if (['leiste', 'leisteEingeklappt', 'einfach', 'beamer'].includes(n)) spaeterAnpassen();
  });
  k.an('sprache', spaeterAnpassen);
  for (const ev of ['operation', 'seite', 'auswahl', 'leiste']) k.an(ev, zustaende);
  for (const ev of ['operation', 'seite', 'dokument']) k.an(ev, verlaufZustand);
  if (typeof ResizeObserver === 'function') {
    let mass = '';
    new ResizeObserver(() => {
      const m = `${k.app.clientWidth}x${k.app.clientHeight}`;
      if (m !== mass) { mass = m; spaeterAnpassen(); }
    }).observe(k.app);
  } else {
    window.addEventListener('resize', spaeterAnpassen);
  }
  window.addEventListener('orientationchange', spaeterAnpassen);
  anpassen();
  // Werkzeuge, die sich nach dem Start anmelden, und späte Schriften berücksichtigen
  setTimeout(anpassen, 0);
  return { bauen: anpassen };
}

// MARK: Dauerleiste

function dauerleiste(k) {
  const el = document.createElement('div');
  el.className = 'gt-dauerleiste';
  el.setAttribute('role', 'toolbar');
  abschirmen(el);
  k.app.appendChild(el);

  const wurzel = document.documentElement;
  const kannVollbild = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const istVollbild = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

  function vollbild() {
    try {
      if (istVollbild()) {
        const f = document.exitFullscreen || document.webkitExitFullscreen;
        const r = f && f.call(document);
        if (r && r.catch) r.catch(() => {});
      } else {
        const f = wurzel.requestFullscreen || wurzel.webkitRequestFullscreen;
        const r = f && f.call(wurzel);
        if (r && r.catch) r.catch(() => {});
      }
    } catch (e) { /* vom Browser verweigert */ }
  }

  function letzteSeite() { return k.zustand.seitenIndex >= k.zustand.dok.seiten.length - 1; }

  function seiteVor() {
    if (!letzteSeite()) { k.geheZuSeite(k.zustand.seitenIndex + 1); return; }
    const s = k.seite();
    const neu = neueSeite({ papier: s.papier, tafel: s.tafel });
    k.fuehreAus({ art: 'seite_neu', seiteObj: neu, index: k.zustand.dok.seiten.length });
    k.geheZuSeite(k.zustand.dok.seiten.length - 1);
  }

  function waehleThema(w) {
    k.setzeEinstellung('thema', k.einstellungen.thema === w ? 'system' : w);
  }

  // Einträge: prio 1 immer in der Leiste, 2 ab mittlerer, 3 ab großer Breite (sonst im Menü)
  const teile = {};
  function teil(id, prio, sym, fn, gruppe = null) {
    const b = knopf({ klasse: 'gt-dk gt-prio-' + prio, sym, text: '', fn });
    b.dataset.id = id;
    teile[id] = b;
    (gruppe || el).appendChild(b);
    return b;
  }
  function gruppe(name, prio) {
    const g = document.createElement('div');
    g.className = 'gt-dgruppe gt-prio-' + prio;
    g.setAttribute('role', 'group');
    g.dataset.name = name;
    el.appendChild(g);
    return g;
  }

  // Rückgängig/Wiederholen stehen auch vorn in der Werkzeugleiste; hier entfallen sie bei Platzmangel
  const gVerlauf = gruppe('verlauf', 2);
  teil('rueck', 2, 'rueck', () => { k.rueckgaengig(); zustaende(); }, gVerlauf);
  teil('vor', 2, 'vor', () => { k.wiederholen(); zustaende(); }, gVerlauf);

  const gSeiten = gruppe('seiten', 1);
  teil('seiteZurueck', 1, 'links', () => k.geheZuSeite(k.zustand.seitenIndex - 1), gSeiten);
  const anzeige = teil('seitenAnzeige', 1, 'seiten', () => k.melde('seitenleiste'), gSeiten);
  anzeige.classList.add('gt-zahl');
  teil('seiteVor', 1, 'rechts', seiteVor, gSeiten);

  const gZoom = gruppe('zoom', 2);
  teil('zoomRaus', 2, 'minus', () => k.ansicht.zoome(1 / ZOOM_SCHRITT), gZoom);
  const prozent = teil('zoomHundert', 2, '', () => k.ansicht.hundert(), gZoom);
  prozent.classList.add('gt-zahl', 'gt-ohne-symbol');
  teil('zoomRein', 2, 'plus', () => k.ansicht.zoome(ZOOM_SCHRITT), gZoom);
  teil('einpassen', 2, 'einpassen', () => k.ansicht.einpassen(), gZoom);

  const gThema = gruppe('thema', 3);
  teil('hell', 3, 'sonne', () => waehleThema('hell'), gThema);
  teil('dunkel', 3, 'mond', () => waehleThema('dunkel'), gThema);

  if (kannVollbild) teil('vollbild', 3, 'vollbild', vollbild);
  if (!istStick()) teil('koppeln', 3, 'handy', () => k.melde('koppeln'));
  teil('hilfe', 2, 'hilfe', () => k.melde('hilfe'));
  const menueKnopf = teil('menue', 1, 'menue', menue);
  menueKnopf.setAttribute('aria-haspopup', 'true');
  menueKnopf.setAttribute('aria-expanded', 'false');

  function menue() {
    aufklapper(k, menueKnopf, k.t('ui.menue'), (pop, schliessen) => {
      const liste = document.createElement('div');
      liste.className = 'gt-menueliste';
      const punkt = (sym, text, fn, klasse = '', gedrueckt = null) => {
        const b = knopf({ klasse: 'gt-menuepunkt ' + klasse, sym, text, fn: () => { schliessen(); fn(); } });
        if (gedrueckt !== null) b.setAttribute('aria-pressed', gedrueckt ? 'true' : 'false');
        liste.appendChild(b);
      };
      punkt('tafeln', k.t('ui.tafeln'), () => k.melde('tafeln-oeffnen'));
      for (const id of ['dateiSichern', 'dateiOeffnen', 'exportieren', 'meineApps']) if (aktion(id)) punkt(id, k.t('werkzeug.' + id), () => aktion(id).ausfuehren(k));
      if (aktion('tafelWahl')) punkt('tafelWahl', k.t('werkzeug.tafelWahl'), () => aktion('tafelWahl').ausfuehren(k));
      if (!k.einstellungen.einfach && aktion('achsenkreuz')) punkt('achsenkreuz', k.t('werkzeug.achsenkreuz'), () => aktion('achsenkreuz').ausfuehren(k));
      if (!k.einstellungen.einfach && aktion('bildEinfuegen')) punkt('bildEinfuegen', k.t('werkzeug.bildEinfuegen'), () => aktion('bildEinfuegen').ausfuehren(k));
      if (!k.einstellungen.einfach && aktion('bildAblage')) punkt('bildAblage', k.t('werkzeug.bildAblage'), () => aktion('bildAblage').ausfuehren(k));
      punkt('radierer', k.t('zeichnen.leeren'), () => seiteLeeren(k), 'gt-menue-leeren');
      punkt('einstellungen', k.t('ui.einstellungen'), () => k.melde('einstellungen-oeffnen'));
      punkt('hilfe', k.t('ui.hilfe'), () => k.melde('hilfe'));
      // seltene Knöpfe, die auf schmalen Bildschirmen nicht in die Leiste passen
      punkt('plus', k.t('ui.zoomRein'), () => k.ansicht.zoome(ZOOM_SCHRITT), 'gt-nur-schmal-2');
      punkt('minus', k.t('ui.zoomRaus'), () => k.ansicht.zoome(1 / ZOOM_SCHRITT), 'gt-nur-schmal-2');
      punkt('einpassen', k.t('ui.einpassen'), () => k.ansicht.einpassen(), 'gt-nur-schmal-2');
      punkt('', k.t('ui.zoomHundert'), () => k.ansicht.hundert(), 'gt-nur-schmal-2');
      const th = k.einstellungen.thema;
      punkt('sonne', k.t('ui.hell'), () => waehleThema('hell'), 'gt-nur-schmal-3', th === 'hell');
      punkt('mond', k.t('ui.dunkel'), () => waehleThema('dunkel'), 'gt-nur-schmal-3', th === 'dunkel');
      if (kannVollbild) punkt(istVollbild() ? 'vollbildAus' : 'vollbild', k.t(istVollbild() ? 'ui.vollbildAus' : 'ui.vollbild'), vollbild, 'gt-nur-schmal-3');
      if (!istStick()) punkt('handy', k.t('ui.koppeln'), () => k.melde('koppeln'), 'gt-nur-schmal-3');
      pop.appendChild(liste);
    });
  }

  function texte() {
    const t = k.t;
    el.setAttribute('aria-label', t('ui.dauerleiste'));
    gVerlauf.setAttribute('aria-label', t('ui.verlauf'));
    gSeiten.setAttribute('aria-label', t('ui.seiten'));
    gZoom.setAttribute('aria-label', t('ui.zoom'));
    gThema.setAttribute('aria-label', t('ui.thema'));
    setzeText(teile.rueck, t('ui.rueck'));
    setzeText(teile.vor, t('ui.vor'));
    setzeText(teile.seiteZurueck, t('ui.seiteZurueck'));
    setzeText(teile.zoomRaus, t('ui.zoomRaus'));
    setzeText(teile.zoomRein, t('ui.zoomRein'));
    setzeText(teile.einpassen, t('ui.einpassen'));
    if (teile.vollbild) setzeText(teile.vollbild, istVollbild() ? t('ui.vollbildAus') : t('ui.vollbild'));
    if (teile.koppeln) setzeText(teile.koppeln, t('ui.koppeln'));
    setzeText(teile.hilfe, t('ui.hilfe'));
    setzeText(teile.menue, t('ui.menue'));
    zustaende();
    thema();
    zoom();
  }

  function zustaende() {
    const t = k.t;
    teile.rueck.disabled = !k.kannRueck();
    teile.vor.disabled = !k.kannVor();
    const n = k.zustand.seitenIndex + 1, m = k.zustand.dok.seiten.length;
    teile.seiteZurueck.disabled = n <= 1;
    const nm = `${n}/${m}`;
    setzeText(anzeige, nm, t('ui.seitenAnzeige', n, m));
    const vor = teile.seiteVor;
    const neu = letzteSeite();
    if (vor.dataset.neu !== String(neu)) {
      vor.dataset.neu = String(neu);
      vor.querySelector('.symbol').outerHTML = symbol(neu ? 'plus' : 'rechts');
    }
    setzeText(vor, neu ? t('ui.seiteNeu') : t('ui.seiteVor'));
  }

  function zoom() {
    const p = k.ansicht.prozent() + ' %';
    setzeText(prozent, p, k.t('ui.zoomAnzeige', p));
  }

  function thema() {
    const wahl = k.einstellungen.thema;
    const sichtbar = sichtbaresThema(wahl);
    for (const w of ['hell', 'dunkel']) {
      const b = teile[w];
      const gewaehlt = wahl === w;
      b.setAttribute('aria-pressed', gewaehlt ? 'true' : 'false');
      b.classList.toggle('gt-system', !gewaehlt && wahl !== 'hell' && wahl !== 'dunkel' && sichtbar === w);
      const name = k.t('ui.' + w);
      let label = name;
      if (gewaehlt) label = k.t('ui.themaZurueck', name);
      else if (sichtbar === w) label = k.t('ui.themaSystem', name);
      setzeText(b, name, label);
    }
  }

  function vollbildGeaendert() {
    if (!teile.vollbild) return;
    const an = istVollbild();
    teile.vollbild.querySelector('.symbol').outerHTML = symbol(an ? 'vollbildAus' : 'vollbild');
    setzeText(teile.vollbild, k.t(an ? 'ui.vollbildAus' : 'ui.vollbild'));
  }

  let zoomGeplant = false;
  k.an('kamera', () => {
    if (zoomGeplant) return;
    zoomGeplant = true;
    requestAnimationFrame(() => { zoomGeplant = false; zoom(); });
  });
  for (const ev of ['operation', 'seite', 'seiten', 'dokument']) k.an(ev, zustaende);
  k.an('einstellungen', ({ name }) => { if (name === 'thema') thema(); });
  k.an('sprache', texte);
  document.addEventListener('fullscreenchange', vollbildGeaendert);
  document.addEventListener('webkitfullscreenchange', vollbildGeaendert);
  // Systemwechsel hell/dunkel: thema.js setzt data-thema, die Knöpfe folgen
  new MutationObserver(thema).observe(wurzel, { attributes: true, attributeFilter: ['data-thema'] });
  texte();
}

export function einrichten(k) {
  werkzeugleiste(k);
  dauerleiste(k);
}
