// symbolbib.js (Panel) – Fenster „Symbolbibliothek“: alle Schaltzeichen der Elektrotechnik (DIN EN 60617) und die
// Zeichen der Technischen Mechanik als Kacheln, nach Gruppen geordnet, mit Suche. Ein Tipp auf eine Kachel wählt das
// Zeichen und das passende Werkzeug (Schaltzeichen bzw. Mechanik); gesetzt wird es dann auf der Tafel.
//   oeffneSymbolbib(k, bereich?), symbolbibOffen()         Ereignis 'symbolbib' { bereich?, offen? }
import { beiSprachwechsel, uebersetze, t } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { GRUPPEN, artenIn, symbolSvg } from '../kern/symbolbib.js';
import { MECH_ZUG, mechSvg } from '../werkzeuge/mechanik.js';

if (!hatSymbol('bibliothek')) {
  registriereSymbol('bibliothek', '<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/>' +
    '<rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/>' +
    '<path d="M5 7h4M15.2 8.6l3.6-3.2M17 15.5v3M15.5 17h3"/><circle cx="7" cy="17" r="1.6"/>');
}

let fen = null;
let kontext = null;
let bereich = 'et';
let suchEl = null;
let leerEl = null;
const reiter = {};       // bereich → Knopf
const seiten = {};       // bereich → Element

function el(tag, klasse, tt) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (tt) e.dataset.t = tt;
  return e;
}

const schluessel = (b, art) => (b === 'et' ? 'schalt.' : 'mech.') + art;

function gewaehlt(k) {
  if (k.zustand.werkzeug === 'schaltzeichen') return 'et:' + (k.stil('schaltzeichen', {}).schaltart || 'widerstand');
  if (k.zustand.werkzeug === 'mechanik') return 'mech:' + (k.stil('mechanik', {}).mechart || 'festlager');
  return '';
}

function markiere(k) {
  if (!fen) return;
  const g = gewaehlt(k);
  for (const b of fen.el.querySelectorAll('.bib-kachel')) {
    const an = b.dataset.art === g;
    b.classList.toggle('aktuell', an);
    b.setAttribute('aria-pressed', an ? 'true' : 'false');
  }
}

function waehle(k, b, art) {
  if (b === 'et') {
    k.setzeStil('schaltzeichen', { schaltart: art });
    if (k.zustand.werkzeug !== 'schaltzeichen') k.setzeWerkzeug('schaltzeichen');
  } else {
    k.setzeStil('mechanik', { mechart: art });
    if (k.zustand.werkzeug !== 'mechanik') k.setzeWerkzeug('mechanik');
  }
  k.melde('kontextleiste');
  markiere(k);
  // auf schmalen Bildschirmen verdeckt das Fenster die Tafel: nach der Wahl schließen
  if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) fen.schliessen();
}

function zeigeBereich(b) {
  bereich = b === 'mech' ? 'mech' : 'et';
  for (const [n, r] of Object.entries(reiter)) {
    r.setAttribute('aria-selected', n === bereich ? 'true' : 'false');
    r.tabIndex = n === bereich ? 0 : -1;
  }
  for (const [n, s] of Object.entries(seiten)) s.hidden = n !== bereich;
  filtere();
}

function filtere() {
  if (!fen) return;
  const q = (suchEl.value || '').trim().toLowerCase();
  let treffer = 0;
  const seite = seiten[bereich];
  for (const g of seite.querySelectorAll('.bib-gruppe')) {
    let n = 0;
    for (const b of g.querySelectorAll('.bib-kachel')) {
      const passt = !q || (b.dataset.name || '').includes(q) || b.dataset.art.toLowerCase().includes(q);
      b.hidden = !passt;
      if (passt) n++;
    }
    g.hidden = n === 0;
    treffer += n;
  }
  leerEl.hidden = treffer > 0;
}

/// Namen für die Suche in der aktuellen Sprache nachtragen
function namen() {
  if (!fen) return;
  for (const b of fen.el.querySelectorAll('.bib-kachel')) b.dataset.name = t(b.dataset.tTitel).toLowerCase();
}

function baue(k) {
  const inhalt = el('div', 'bib');
  const kopf = el('div', 'bib-kopf');
  const leiste = el('div', 'bib-reiter');
  leiste.setAttribute('role', 'tablist');
  for (const b of ['et', 'mech']) {
    const r = el('button', 'bib-reiterknopf', 'bib.bereich.' + b);
    r.type = 'button';
    r.setAttribute('role', 'tab');
    r.dataset.bereich = b;
    r.addEventListener('click', () => zeigeBereich(b));
    reiter[b] = r;
    leiste.append(r);
  }
  suchEl = el('input', 'bib-suche');
  suchEl.type = 'search';
  suchEl.autocomplete = 'off';
  suchEl.spellcheck = false;
  suchEl.dataset.tPlatz = 'bib.suche';
  suchEl.dataset.tAria = 'bib.suche';
  suchEl.addEventListener('input', filtere);
  suchEl.addEventListener('keydown', (e) => e.stopPropagation());
  kopf.append(leiste, suchEl, el('p', 'bib-hinweis', 'bib.hinweis'));
  inhalt.append(kopf);

  const kachel = (b, art, svg) => {
    const kn = el('button', 'bib-kachel');
    kn.type = 'button';
    kn.dataset.art = b + ':' + art;
    kn.dataset.tTitel = schluessel(b, art);
    const bild = el('span', 'bib-bild');
    bild.innerHTML = svg;
    kn.append(bild, el('span', 'bib-name', schluessel(b, art)));
    kn.addEventListener('click', () => waehle(kontext, b, art));
    return kn;
  };
  const gruppe = (ort, name, kacheln) => {
    const abschnitt = el('section', 'bib-gruppe');
    const h = el('h3', '', 'bib.gruppe.' + name);
    h.id = 'bib-g-' + name;
    abschnitt.setAttribute('aria-labelledby', h.id);
    const raster = el('div', 'bib-kacheln');
    raster.append(...kacheln);
    abschnitt.append(h, raster);
    ort.append(abschnitt);
  };

  for (const b of ['et', 'mech']) {
    const seite = el('div', 'bib-seite');
    seite.setAttribute('role', 'tabpanel');
    seiten[b] = seite;
    if (b === 'et') {
      // die Leitung gehört zum Werkzeug Schaltzeichen und steht bei den Leitungen vorn
      for (const g of GRUPPEN.et) {
        const k1 = artenIn('et', g).map((a) => kachel('et', a, symbolSvg(a)));
        if (g === 'leitung') k1.unshift(kachel('et', 'leitung', '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h12v11h4"/><circle cx="4" cy="7" r="1.2" fill="currentColor"/><circle cx="20" cy="18" r="1.2" fill="currentColor"/></svg>'));
        gruppe(seite, g, k1);
      }
    } else {
      gruppe(seite, 'strecken', MECH_ZUG.map((a) => kachel('mech', a, mechSvg(a))));
      for (const g of GRUPPEN.mech) gruppe(seite, g, artenIn('mech', g).map((a) => kachel('mech', a, symbolSvg(a))));
    }
    inhalt.append(seite);
  }
  leerEl = el('p', 'bib-leer', 'bib.nichts');
  leerEl.hidden = true;
  inhalt.append(leerEl);

  schuetzeKnoepfe(inhalt);
  fen = fenster({ id: 'symbolbib', titel: 'bib.titel', inhalt, breite: 560, hoehe: 640, klasse: 'fenster-symbolbib' });
  const neu = () => { uebersetze(fen.el); namen(); filtere(); };
  beiSprachwechsel(neu);
  uebersetze(fen.el);
  namen();
  for (const n of ['werkzeug', 'stil']) k.an(n, () => { if (fen.offen) markiere(k); });
}

export function symbolbibOffen() {
  return !!(fen && fen.offen);
}

/// öffnet das Fenster (bereich: 'et' | 'mech'); ohne Angabe schaltet es um
export function oeffneSymbolbib(k, b = null, nurOeffnen = false) {
  kontext = k;
  if (!fen) baue(k);
  if (fen.offen && !nurOeffnen && (!b || b === bereich)) { fen.schliessen(); return; }
  zeigeBereich(b || (k.zustand.werkzeug === 'mechanik' ? 'mech' : bereich));
  if (!fen.offen) fen.oeffnen();
  markiere(k);
}

export function einrichten(k) {
  kontext = k;
  k.an('symbolbib', (d) => oeffneSymbolbib(k, d && d.bereich, !!(d && d.offen)));
}
