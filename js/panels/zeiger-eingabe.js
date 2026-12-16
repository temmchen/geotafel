// zeiger-eingabe.js – Eingabefenster des Zeiger-Werkzeugs und Fenster „Maßstab und Darstellung“.
// Zeiger: Name (U_R, I, U_1N …), Größe, Einheit, Betrag und Winkel (° oder rad) ODER Real- und Imaginärteil,
// komplex (unterstrichen), Effektiv-/Scheitelwert, Anzeigeform; Zahlen mit Komma oder Punkt; Live-Vorschau.
// Das Fenster erscheint nahe der angetippten Stelle und bleibt über der Bildschirmtastatur; unter 600 px Breite
// liegt es als Blatt am unteren Rand. Schutz vor dem Geisterklick: eingabe/geisterklick.js.
//   oeffneZeigerEingabe(k, { zeiger (vorhandener Zeiger oder Vorgabe), neu, sx, sy, uebernehmen(felder) })
//   oeffneZeigerEinstellungen(k, { werte, massstaebe, zeilen: [Maßstabsname], sx, sy, uebernehmen(werte) })
//   baueDialog({ klasse, titel }) → { el, inhalt, fuss, oeffnen(sx, sy), schliessen(), offen() } (auch für Vorlagen)
//   zeigerFensterOffen(), schliesseZeigerFenster()
import { t, beiSprachwechsel, sprache } from '../i18n.js';
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { liesZahl } from '../kern/zahlformat.js';
import { zerlegeFormel } from '../kern/beschriftung.js';
import { Komplex, GRAD } from '../kern/komplex.js';
import {
  GROESSEN, ANZEIGEN, SPITZEN, STANDARD_EINHEIT, STANDARD_MASSSTAB, liesName, formatText, ausKomplex,
} from '../kern/zeiger.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';

const offeneDialoge = new Set();

export function zeigerFensterOffen() {
  for (const d of offeneDialoge) if (d.offen()) return true;
  return false;
}

export function schliesseZeigerFenster() {
  for (const d of offeneDialoge) d.schliessen();
}

// ---------- gemeinsamer Dialog ----------

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function knopfEl(klasse, sym, schluessel, fn) {
  const b = el('button', klasse);
  b.type = 'button';
  b.innerHTML = (sym ? symbol(sym) : '') + `<span data-t="${schluessel}"></span>`;
  b.dataset.tLabel = schluessel;
  if (fn) b.addEventListener('click', fn);
  return b;
}

/// Feld mit Beschriftung; liefert { zeile, eingabe }
export function feldEl(schluessel, eingabe, nachsatz = null) {
  const zeile = el('label', 'gt-zd-feld');
  const name = el('span', 'gt-zd-name');
  name.dataset.t = schluessel;
  zeile.append(name, eingabe);
  if (nachsatz) zeile.appendChild(nachsatz);
  return { zeile, eingabe };
}

export function zahlFeld(name) {
  const i = el('input', 'gt-zd-zahl');
  i.type = 'text';
  i.name = name;
  i.inputMode = 'decimal';
  for (const [a, w] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false'], ['enterkeyhint', 'done']]) i.setAttribute(a, w);
  return i;
}

export function wahlFeld(name, werte) {
  const s = el('select', 'gt-zd-wahl');
  s.name = name;
  for (const [wert, schluessel] of werte) {
    const o = el('option');
    o.value = wert;
    o.dataset.t = schluessel;
    s.appendChild(o);
  }
  return s;
}

export function schalterFeld(name, schluessel) {
  const zeile = el('label', 'gt-zd-schalter');
  const c = el('input');
  c.type = 'checkbox';
  c.name = name;
  const s = el('span');
  s.dataset.t = schluessel;
  zeile.append(c, s);
  return { zeile, eingabe: c };
}

const TIEF = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' };
const HOCH = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', j: 'ʲ', 'φ': 'ᵠ', n: 'ⁿ', i: 'ⁱ' };

/// reiner Text für Stellen ohne Auszeichnung (Auswahllisten, Kurzinfo): _x und ^x als Unicode-Index, sonst ohne Zeichen
export function klartext(s) {
  return String(s).replace(/([_^])(\{[^}]*\}|[0-9A-Za-zα-ω]+)/g, (_, art, z) => {
    const inhalt = z.replace(/[{}]/g, '');
    const tab = art === '_' ? TIEF : HOCH;
    const um = Array.from(inhalt).map((c) => tab[c] || tab[c.toLowerCase()]);
    return um.every(Boolean) ? um.join('') : inhalt;
  });
}

/// setzt s in el: Wörter mit _ oder ^ (X_L, U_1N, e^jφ) im Formelsatz – Formelzeichen kursiv, Index tief, Exponent
/// hoch –, alles andere als reiner Text (sicher über DOM-Knoten, nie als HTML)
export function formelText(el, s) {
  el.textContent = '';
  for (const teil of String(s).split(/(\s+)/)) {
    if (!/[_^]/.test(teil)) { el.appendChild(document.createTextNode(teil)); continue; }
    for (const l of zerlegeFormel(teil, { komma: false })) {
      const n = document.createElement(l.lage === 'tief' ? 'sub' : l.lage === 'hoch' ? 'sup' : l.kursiv ? 'i' : 'span');
      n.textContent = l.text;
      if (l.kursiv && n.tagName !== 'I') n.style.fontStyle = 'italic';
      el.appendChild(n);
    }
  }
}

function texte(wurzel) {
  for (const n of wurzel.querySelectorAll('[data-t]')) {
    const s = t(n.dataset.t);
    if (n.tagName === 'OPTION') n.textContent = klartext(s); else formelText(n, s);
  }
  for (const n of wurzel.querySelectorAll('[data-t-label]')) { const s = klartext(t(n.dataset.tLabel)); n.setAttribute('aria-label', s); n.title = s; }
  for (const n of wurzel.querySelectorAll('[data-t-platz]')) n.placeholder = t(n.dataset.tPlatz);
}

export function baueDialog({ klasse = '', titel, beiAbbruch = null }) {
  const wurzel = el('form', 'gt-zd ' + klasse);
  wurzel.setAttribute('role', 'dialog');
  wurzel.noValidate = true;
  wurzel.hidden = true;
  const kopf = el('div', 'gt-zd-kopf');
  const h = el('h2');
  h.dataset.t = titel;
  const zu = knopfEl('gt-zd-zu', 'schliessen', 'zeiger.eingabe.abbrechen', () => abbrechen());
  zu.querySelector('span').className = 'gt-zd-unsichtbar';
  kopf.append(h, zu);
  const inhalt = el('div', 'gt-zd-inhalt');
  const fuss = el('div', 'gt-zd-fuss');
  wurzel.append(kopf, inhalt, fuss);
  const schutz = schuetzeKnoepfe(wurzel);
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove', 'dblclick']) {
    wurzel.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  }
  wurzel.addEventListener('contextmenu', (e) => e.stopPropagation());
  wurzel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abbrechen(); return; }
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  });
  (document.getElementById('app') || document.body).appendChild(wurzel);
  let anker = { x: 0, y: 0 };

  function lege() {
    const vv = window.visualViewport;
    const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
    const vb = vv ? vv.width : window.innerWidth, vh = vv ? vv.height : window.innerHeight;
    const rand = 8;
    wurzel.style.maxHeight = Math.max(200, vh - 2 * rand) + 'px';
    if (vb < 600) {
      wurzel.classList.add('blatt');
      wurzel.style.left = vx + 'px';
      wurzel.style.width = vb + 'px';
      wurzel.style.top = Math.max(vy, vy + vh - wurzel.offsetHeight) + 'px';
      return;
    }
    wurzel.classList.remove('blatt');
    wurzel.style.width = '';
    const b = wurzel.offsetWidth, hh = wurzel.offsetHeight;
    let x = anker.x + 24, y = anker.y - hh / 3;
    if (x + b > vx + vb - rand) x = anker.x - b - 24;
    x = Math.max(vx + rand, Math.min(x, vx + vb - rand - b));
    y = Math.max(vy + rand, Math.min(y, vy + vh - rand - hh));
    wurzel.style.left = Math.round(x) + 'px';
    wurzel.style.top = Math.round(y) + 'px';
  }
  const neu = () => { if (!wurzel.hidden) lege(); };
  window.addEventListener('resize', neu);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', neu);
    window.visualViewport.addEventListener('scroll', neu);
  }
  beiSprachwechsel(() => { texte(wurzel); neu(); });

  const d = {
    el: wurzel, inhalt, fuss, titel: h, lege,
    offen: () => !wurzel.hidden,
    texte: () => texte(wurzel),
    oeffnen(sx, sy) {
      for (const andere of offeneDialoge) if (andere !== d) andere.schliessen();
      anker = { x: sx || 0, y: sy || 0 };
      texte(wurzel);
      schutz.geoeffnet();
      wurzel.hidden = false;
      lege();
    },
    schliessen() {
      if (wurzel.hidden) return;
      const fokus = wurzel.contains(document.activeElement);
      wurzel.hidden = true;
      if (fokus && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    },
  };
  function abbrechen() {
    d.schliessen();
    if (beiAbbruch) beiAbbruch();
  }
  d.abbrechen = abbrechen;
  offeneDialoge.add(d);
  return d;
}

function fokussiere(eingabe) {
  requestAnimationFrame(() => {
    if (!eingabe || !eingabe.isConnected) return;
    try { eingabe.focus({ preventScroll: true }); } catch (e) { eingabe.focus(); }
    if (eingabe.select) eingabe.select();
  });
}

// ---------- Zeiger ----------

let zd = null;          // Dialog mit Feldern
let auftrag = null;

/// Zahl für ein Eingabefeld: bis zu acht gültige Ziffern, Komma außer im Englischen
export function zahlText(v) {
  if (!Number.isFinite(v)) return '';
  const s = String(Number(v.toPrecision(8)));
  return sprache() === 'en' ? s : s.replace('.', ',');
}

function baueZeigerDialog() {
  const d = baueDialog({ klasse: 'gt-zd-zeiger', titel: 'zeiger.eingabe.titel', beiAbbruch: () => { auftrag = null; } });
  const f = {};
  const name = el('input', 'gt-zd-text');
  name.type = 'text';
  name.name = 'name';
  name.dataset.tPlatz = 'zeiger.eingabe.namePlatz';
  for (const [a, w] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false']]) name.setAttribute(a, w);
  f.name = name;
  const komplex = schalterFeld('komplex', 'zeiger.komplex');
  f.komplex = komplex.eingabe;
  f.groesse = wahlFeld('groesse', GROESSEN.map((g) => [g, 'zeiger.groesse.' + g]));
  f.einheit = el('input', 'gt-zd-text gt-zd-kurz');
  f.einheit.type = 'text';
  f.einheit.name = 'einheit';
  f.einheit.setAttribute('autocapitalize', 'off');

  // Eingabeart als Umschalter
  const art = el('div', 'gt-zd-segment');
  art.setAttribute('role', 'radiogroup');
  f.art = {};
  for (const a of ['polar', 'kartesisch']) {
    const b = knopfEl('gt-zd-seg', '', 'zeiger.eingabe.' + a, () => setzeArt(a));
    b.setAttribute('role', 'radio');
    b.dataset.art = a;
    f.art[a] = b;
    art.appendChild(b);
  }
  f.betrag = zahlFeld('betrag');
  f.winkel = zahlFeld('winkel');
  f.winkelEinheit = wahlFeld('winkeleinheit', [['grad', 'zeiger.eingabe.grad'], ['rad', 'zeiger.eingabe.rad']]);
  f.winkelEinheit.classList.add('gt-zd-kurz');
  f.re = zahlFeld('re');
  f.im = zahlFeld('im');
  f.wert = wahlFeld('wert', [['effektiv', 'zeiger.eingabe.effektiv'], ['scheitel', 'zeiger.eingabe.scheitel']]);
  f.anzeige = wahlFeld('anzeige', ANZEIGEN.map((a) => [a, 'zeiger.anzeige.' + a]));
  const polar = el('div', 'gt-zd-gruppe');
  polar.append(feldEl('zeiger.eingabe.betrag', f.betrag).zeile, feldEl('zeiger.eingabe.winkel', f.winkel, f.winkelEinheit).zeile);
  const kart = el('div', 'gt-zd-gruppe');
  const jVor = el('span', 'gt-zd-j', 'j');
  kart.append(feldEl('zeiger.eingabe.re', f.re).zeile, feldEl('zeiger.eingabe.im', f.im).zeile);
  kart.lastChild.insertBefore(jVor, f.im);
  f.polar = polar;
  f.kart = kart;
  f.vorschau = el('p', 'gt-zd-vorschau');
  f.vorschau.setAttribute('aria-live', 'polite');
  f.meldung = el('p', 'gt-zd-meldung');
  f.meldung.setAttribute('role', 'status');
  d.inhalt.append(
    feldEl('zeiger.eingabe.name', name).zeile, komplex.zeile,
    feldEl('zeiger.groesse', f.groesse).zeile, feldEl('zeiger.eingabe.einheit', f.einheit).zeile,
    feldEl('zeiger.eingabe.art', art).zeile, polar, kart,
    feldEl('zeiger.eingabe.wert', f.wert).zeile, feldEl('zeiger.anzeige', f.anzeige).zeile,
    f.vorschau, f.meldung,
  );
  const nein = knopfEl('gt-zd-aktion', 'schliessen', 'zeiger.eingabe.abbrechen', () => d.abbrechen());
  const ja = knopfEl('gt-zd-aktion gt-zd-ja', 'haken', 'zeiger.eingabe.uebernehmen');
  ja.type = 'submit';
  d.fuss.append(nein, ja);
  d.el.addEventListener('submit', (e) => { e.preventDefault(); uebernimm(); });
  // Größe wechselt die Einheit mit, solange sie die Standardeinheit der alten Größe war
  let alteGroesse = 'spannung';
  f.groesse.addEventListener('change', () => {
    if (!f.einheit.value || f.einheit.value === STANDARD_EINHEIT[alteGroesse]) f.einheit.value = STANDARD_EINHEIT[f.groesse.value];
    alteGroesse = f.groesse.value;
    vorschau();
  });
  f.setzeAlteGroesse = (g) => { alteGroesse = g; };
  for (const i of [name, f.einheit, f.betrag, f.winkel, f.re, f.im]) i.addEventListener('input', vorschau);
  for (const i of [f.komplex, f.winkelEinheit, f.wert, f.anzeige]) i.addEventListener('change', vorschau);
  f.winkelEinheit.addEventListener('change', () => {
    // vorhandenen Winkel umrechnen
    const w = liesZahl(f.winkel.value);
    if (Number.isFinite(w)) f.winkel.value = zahlText(f.winkelEinheit.value === 'rad' ? w * GRAD : w / GRAD);
    vorschau();
  });
  zd = { d, f, art: 'polar' };
}

function setzeArt(a) {
  const { f } = zd;
  // die bisherigen Werte in die andere Form übernehmen
  const z = lies();
  zd.art = a;
  for (const [n, b] of Object.entries(f.art)) b.setAttribute('aria-checked', n === a ? 'true' : 'false');
  f.polar.hidden = a !== 'polar';
  f.kart.hidden = a !== 'kartesisch';
  if (z && !z.fehler) fuelleWerte(z.betrag, z.winkel);
  vorschau();
  zd.d.lege();
}

function fuelleWerte(betrag, winkel) {
  const { f } = zd;
  const rad = f.winkelEinheit.value === 'rad';
  f.betrag.value = zahlText(betrag);
  f.winkel.value = zahlText(rad ? winkel : winkel / GRAD);
  const z = Komplex.polar(betrag, winkel);
  f.re.value = zahlText(Math.abs(z.re) < 1e-12 * Math.max(1, betrag) ? 0 : z.re);
  f.im.value = zahlText(Math.abs(z.im) < 1e-12 * Math.max(1, betrag) ? 0 : z.im);
}

/// liest das Formular → Felder des Zeigers oder { fehler }
function lies() {
  const { f } = zd;
  const n = liesName(f.name.value);
  let betrag, winkel;
  if (zd.art === 'polar') {
    betrag = liesZahl(f.betrag.value);
    const w = f.winkel.value.trim() === '' ? 0 : liesZahl(f.winkel.value);
    if (!Number.isFinite(betrag) || !Number.isFinite(w)) return { fehler: true };
    winkel = f.winkelEinheit.value === 'rad' ? w : w * GRAD;
    if (betrag < 0) { betrag = -betrag; winkel += Math.PI; }
  } else {
    const re = f.re.value.trim() === '' ? 0 : liesZahl(f.re.value);
    const im = f.im.value.trim() === '' ? 0 : liesZahl(f.im.value);
    if (!Number.isFinite(re) || !Number.isFinite(im)) return { fehler: true };
    ({ betrag, winkel } = ausKomplex(new Komplex(re, im)));
  }
  const felder = {
    name: n.name || 'U',
    groesse: f.groesse.value,
    einheit: f.einheit.value.trim(),
    betrag,
    winkel,
    wert: n.scheitel ? 'scheitel' : f.wert.value,
    anzeige: f.anzeige.value,
    komplex: f.komplex.checked || n.komplex ? true : null,
  };
  return felder;
}

/// setzt text im Formelsatz in el: Formelzeichen kursiv, Index tiefgestellt (U_R), schmales Leerzeichen sichtbar
/// (Systemschrift: U+202F ist nur 0,1 em breit; gezeigt wird U+2006 zwischen Wortverbindern, also ohne Umbruch)
export function setzeFormel(el, text) {
  el.textContent = '';
  for (const l of zerlegeFormel(text, { komma: sprache() !== 'en' })) {
    const n = document.createElement(l.lage === 'tief' ? 'sub' : l.lage === 'hoch' ? 'sup' : l.kursiv ? 'i' : 'span');
    n.textContent = l.text.replace(/\u202F/g, '\u2060\u2006\u2060');
    if (l.kursiv && n.tagName !== 'I') n.style.fontStyle = 'italic';
    el.appendChild(n);
  }
}

function vorschau() {
  const { f } = zd;
  const z = lies();
  if (z.fehler) {
    f.meldung.textContent = t('zeiger.eingabe.fehler');
    f.meldung.classList.add('fehler');
    f.vorschau.textContent = '';
    return;
  }
  f.meldung.textContent = '';
  f.meldung.classList.remove('fehler');
  const o = { ...z };
  setzeFormel(f.vorschau, `${o.name} = ${formatText(o, 'polar')} = ${formatText(o, 'komponenten')}`);
}

function uebernimm() {
  const z = lies();
  if (z.fehler) { vorschau(); return; }
  const a = auftrag;
  if (a && a.zeiger && a.zeiger.groesse !== z.groesse) z.massstab = STANDARD_MASSSTAB[z.groesse];
  auftrag = null;
  zd.d.schliessen();
  if (a && a.uebernehmen) a.uebernehmen(z);
}

export function oeffneZeigerEingabe(k, opt) {
  if (!zd) baueZeigerDialog();
  const { d, f } = zd;
  auftrag = opt;
  const o = opt.zeiger || {};
  d.titel.dataset.t = opt.neu ? 'zeiger.eingabe.neu' : 'zeiger.eingabe.titel';
  f.name.value = (o.name || '');
  f.komplex.checked = !!o.komplex;
  f.groesse.value = o.groesse || 'spannung';
  f.setzeAlteGroesse(f.groesse.value);
  f.einheit.value = o.einheit !== undefined ? o.einheit : STANDARD_EINHEIT[f.groesse.value];
  f.wert.value = o.wert || 'effektiv';
  f.anzeige.value = o.anzeige || 'keine';
  f.winkelEinheit.value = 'grad';
  zd.art = 'polar';
  fuelleWerte(Number.isFinite(o.betrag) ? o.betrag : NaN, Number.isFinite(o.winkel) ? o.winkel : 0);
  if (!Number.isFinite(o.betrag)) { f.betrag.value = ''; f.re.value = ''; f.im.value = ''; f.winkel.value = '0'; }
  d.oeffnen(opt.sx, opt.sy);
  for (const [n, b] of Object.entries(f.art)) b.setAttribute('aria-checked', n === 'polar' ? 'true' : 'false');
  f.polar.hidden = false;
  f.kart.hidden = true;
  vorschau();
  d.lege();
  fokussiere(opt.neu && !o.name ? f.name : f.betrag);
}

export function zeigerEingabeOffen() {
  return !!(zd && zd.d.offen());
}

// ---------- Maßstab und Darstellung ----------

let ed = null;
let eAuftrag = null;
const FORM_GROESSEN = ['spannung', 'strom', 'impedanz', 'leistung', 'leitwert'];

function baueEinstellungen() {
  const d = baueDialog({ klasse: 'gt-zd-einst', titel: 'zeiger.einst.titel', beiAbbruch: () => { eAuftrag = null; } });
  const massstab = el('fieldset', 'gt-zd-satz');
  const l1 = el('legend');
  l1.dataset.t = 'zeiger.einst.massstab';
  const zeilen = el('div', 'gt-zd-zeilen');
  massstab.append(l1, zeilen);
  const legende = schalterFeld('legende', 'zeiger.einst.legende');
  massstab.appendChild(legende.zeile);

  const form = el('fieldset', 'gt-zd-satz');
  const l2 = el('legend');
  l2.dataset.t = 'zeiger.einst.form';
  form.appendChild(l2);
  const formFelder = {};
  for (const g of FORM_GROESSEN) {
    const zeile = el('div', 'gt-zd-feld gt-zd-formzeile');
    const n = el('span', 'gt-zd-name');
    n.dataset.t = 'zeiger.groesse.' + g;
    const farbe = wahlFeld('farbe-' + g, STIFT_FARBEN.map((c) => [c, 'farbe.' + c]));
    farbe.dataset.tLabel = 'zeiger.einst.farbe';
    const spitze = wahlFeld('spitze-' + g, SPITZEN.map((s) => [s, 'zeiger.einst.spitze.' + s]));
    spitze.dataset.tLabel = 'zeiger.einst.spitze';
    zeile.append(n, farbe, spitze);
    form.appendChild(zeile);
    formFelder[g] = { farbe, spitze };
  }
  const vorhandene = schalterFeld('vorhandene', 'zeiger.einst.vorhandene');
  form.appendChild(vorhandene.zeile);

  const rechnen = el('fieldset', 'gt-zd-satz');
  const l3 = el('legend');
  l3.dataset.t = 'zeiger.diagramm';
  const addition = wahlFeld('addition', [['kette', 'zeiger.einst.addition.kette'], ['parallelogramm', 'zeiger.einst.addition.parallelogramm']]);
  const regel = wahlFeld('regel', [['u-i', 'zeiger.einst.regel.u-i'], ['i-u', 'zeiger.einst.regel.i-u']]);
  const phiText = wahlFeld('phiText', [['wert', 'zeiger.einst.phi.wert'], ['name', 'zeiger.einst.phi.name']]);
  const eilt = schalterFeld('eilt', 'zeiger.einst.eilt');
  rechnen.append(l3, feldEl('zeiger.einst.addition', addition).zeile, feldEl('zeiger.einst.regel', regel).zeile,
    feldEl('zeiger.einst.phi', phiText).zeile, eilt.zeile);
  const meldung = el('p', 'gt-zd-meldung');
  meldung.setAttribute('role', 'status');
  d.inhalt.append(massstab, form, rechnen, meldung);
  const nein = knopfEl('gt-zd-aktion', 'schliessen', 'zeiger.eingabe.abbrechen', () => d.abbrechen());
  const ja = knopfEl('gt-zd-aktion gt-zd-ja', 'haken', 'zeiger.eingabe.uebernehmen');
  ja.type = 'submit';
  d.fuss.append(nein, ja);
  d.el.addEventListener('submit', (e) => { e.preventDefault(); uebernimmEinstellungen(); });
  ed = { d, zeilen, legende: legende.eingabe, formFelder, vorhandene: vorhandene.eingabe, addition, regel, phiText, eilt: eilt.eingabe, meldung, massstabFelder: [] };
}

function uebernimmEinstellungen() {
  const massstaebe = {};
  for (const m of ed.massstabFelder) {
    const v = liesZahl(m.wert.value);
    if (!(v > 0)) {
      ed.meldung.textContent = t('zeiger.eingabe.fehler');
      ed.meldung.classList.add('fehler');
      m.wert.focus();
      return;
    }
    massstaebe[m.name] = { mm: 10, wert: v, einheit: m.einheit.value.trim(), groesse: m.groesse };
  }
  const farben = {}, spitzen = {};
  for (const [g, x] of Object.entries(ed.formFelder)) { farben[g] = x.farbe.value; spitzen[g] = x.spitze.value; }
  const a = eAuftrag;
  eAuftrag = null;
  ed.d.schliessen();
  if (a && a.uebernehmen) {
    a.uebernehmen({
      massstaebe, legende: ed.legende.checked, farben, spitzen, vorhandene: ed.vorhandene.checked,
      addition: ed.addition.value, regel: ed.regel.value, eilt: ed.eilt.checked, phiText: ed.phiText.value,
    });
  }
}

/// opt: { zeilen: [{ name, groesse, mm, wert, einheit }], werte: { farben, spitzen, addition, regel, eilt, phiText }, legende, sx, sy, uebernehmen }
export function oeffneZeigerEinstellungen(k, opt) {
  if (!ed) baueEinstellungen();
  eAuftrag = opt;
  ed.zeilen.textContent = '';
  ed.massstabFelder = [];
  ed.meldung.textContent = '';
  ed.meldung.classList.remove('fehler');
  for (const z of opt.zeilen) {
    const zeile = el('div', 'gt-zd-feld gt-zd-massstab');
    const n = el('span', 'gt-zd-name');
    n.textContent = `${z.name} (${t('zeiger.groesse.' + (z.groesse || 'sonst'))}): 1 cm ≙`;
    const wert = zahlFeld('massstab-' + z.name);
    wert.value = zahlText(z.wert / (z.mm / 10));
    wert.setAttribute('aria-label', `${z.name}: 1 cm ≙`);
    const einheit = el('input', 'gt-zd-text gt-zd-kurz');
    einheit.type = 'text';
    einheit.value = z.einheit || '';
    einheit.setAttribute('aria-label', t('zeiger.eingabe.einheit'));
    zeile.append(n, wert, einheit);
    ed.zeilen.appendChild(zeile);
    ed.massstabFelder.push({ name: z.name, groesse: z.groesse, wert, einheit });
  }
  const w = opt.werte || {};
  for (const [g, x] of Object.entries(ed.formFelder)) {
    x.farbe.value = (w.farben && w.farben[g]) || 'tinte';
    x.spitze.value = (w.spitzen && w.spitzen[g]) || 'voll';
  }
  ed.legende.checked = !!opt.legende;
  ed.vorhandene.checked = true;
  ed.addition.value = w.addition || 'kette';
  ed.regel.value = w.regel || 'u-i';
  ed.eilt.checked = w.eilt !== false;
  ed.phiText.value = w.phiText === 'name' ? 'name' : 'wert';
  ed.d.oeffnen(opt.sx, opt.sy);
  if (ed.massstabFelder[0]) fokussiere(ed.massstabFelder[0].wert);
}

