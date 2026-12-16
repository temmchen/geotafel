// namen-eingabe.js – kleines Eingabefenster für den Namen (die Variable) einer Bemaßung oder eines Winkels:
// Textfeld, Knöpfe mit griechischen Buchstaben und Vorschau im Formelsatz (Buchstaben kursiv, x_1 mit Index).
// Sieht aus wie das Formel-Fenster (Klassen gt-formel…), erscheint nahe der angetippten Stelle und liegt unter
// 600 px Breite als Blatt am unteren Rand, immer über der Bildschirmtastatur.
//   oeffneNamenEingabe({ name, sx, sy (Fensterpunkt), titel?: Schlüssel, uebernehmen(name), abbrechen?() })
//   schliesseNamenEingabe(), namenEingabeOffen()
import { t, beiSprachwechsel } from '../i18n.js';
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { zerlegeFormel } from '../kern/beschriftung.js';

/// Buchstaben der Knopfleiste (klein und die üblichen großen)
export const NAMEN_GRIECHISCH = [
  'α', 'β', 'γ', 'δ', 'ε', 'η', 'θ', 'λ', 'μ', 'π', 'ρ', 'σ', 'τ', 'φ', 'ψ', 'ω', 'Δ', 'Φ', 'Ψ', 'Ω',
];
const LAENGE = 24;

let el = null;
let teile = null;         // { feld, vorschau, titel }
let auftrag = null;
let anker = { x: 0, y: 0 };
let schutz = null;

export function namenEingabeOffen() { return !!(el && !el.hidden); }

function knopf(klasse, inhalt, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = klasse;
  b.innerHTML = inhalt;
  b.setAttribute('aria-label', label);
  b.title = label;
  // die Schreibmarke bleibt im Feld (Bildschirmtastatur bleibt offen)
  b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') e.preventDefault(); });
  b.addEventListener('mousedown', (e) => e.preventDefault());
  return b;
}

function texte() {
  if (!el) return;
  for (const n of el.querySelectorAll('[data-t]')) n.textContent = t(n.dataset.t);
  for (const n of el.querySelectorAll('[data-t-label]')) { const s = t(n.dataset.tLabel); n.setAttribute('aria-label', s); n.title = s; }
  const titel = t((auftrag && auftrag.titel) || 'namen.titel');
  teile.titel.textContent = titel;
  el.setAttribute('aria-label', titel);
  teile.feld.placeholder = t('namen.platz');
  teile.feld.setAttribute('aria-label', t('namen.feld'));
}

function baue() {
  el = document.createElement('section');
  el.className = 'gt-formel gt-namen';
  el.setAttribute('role', 'dialog');
  el.hidden = true;

  const kopf = document.createElement('div');
  kopf.className = 'gt-formel-kopf';
  const titel = document.createElement('h2');
  const zu = knopf('gt-formel-zu', symbol('schliessen'), t('namen.abbrechen'));
  zu.dataset.tLabel = 'namen.abbrechen';
  zu.addEventListener('click', () => abbrechen());
  kopf.append(titel, zu);

  const feld = document.createElement('input');
  feld.type = 'text';
  feld.className = 'gt-formel-feld gt-namen-feld';
  feld.maxLength = LAENGE;
  feld.spellcheck = false;
  for (const [a, w] of [['autocapitalize', 'off'], ['autocomplete', 'off'], ['autocorrect', 'off'], ['enterkeyhint', 'done']]) feld.setAttribute(a, w);
  feld.addEventListener('input', () => aktualisiere());
  feld.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); uebernimm(); }
  });

  const griechisch = document.createElement('div');
  griechisch.className = 'gt-formel-griechisch gt-namen-griechisch';
  griechisch.setAttribute('role', 'group');
  griechisch.dataset.tLabel = 'namen.griechisch';
  for (const z of NAMEN_GRIECHISCH) {
    const b = knopf('gt-formel-gr', z, z);
    b.dataset.zeichen = z;
    b.addEventListener('click', () => setzeEin(z));
    griechisch.appendChild(b);
  }

  const vorschau = document.createElement('div');
  vorschau.className = 'gt-formel-vorschau gt-namen-vorschau';
  vorschau.setAttribute('aria-live', 'polite');

  const hinweis = document.createElement('p');
  hinweis.className = 'gt-formel-meldung';
  hinweis.dataset.t = 'namen.hinweis';

  const fuss = document.createElement('div');
  fuss.className = 'gt-formel-fuss';
  const nein = knopf('gt-formel-aktion', symbol('schliessen') + '<span data-t="namen.abbrechen"></span>', t('namen.abbrechen'));
  nein.dataset.tLabel = 'namen.abbrechen';
  nein.addEventListener('click', () => abbrechen());
  const ja = knopf('gt-formel-aktion gt-formel-ja', symbol('haken') + '<span data-t="namen.uebernehmen"></span>', t('namen.uebernehmen'));
  ja.dataset.tLabel = 'namen.uebernehmen';
  ja.addEventListener('click', () => uebernimm());
  fuss.append(nein, ja);

  el.append(kopf, feld, griechisch, vorschau, hinweis, fuss);
  teile = { feld, vorschau, titel };
  schutz = schuetzeKnoepfe(el);

  // nichts zur Tafel durchlassen; Buchstaben lösen keine Tastenkürzel aus
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'touchstart', 'touchmove', 'dblclick']) {
    el.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  }
  el.addEventListener('contextmenu', (e) => e.stopPropagation());
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abbrechen(); return; }
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  });

  (document.getElementById('app') || document.body).appendChild(el);
  const neu = () => { if (namenEingabeOffen()) lege(); };
  window.addEventListener('resize', neu);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', neu);
    window.visualViewport.addEventListener('scroll', neu);
  }
  beiSprachwechsel(texte);
}

/// fügt einen Buchstaben an der Schreibmarke ein (ersetzt die Auswahl)
function setzeEin(z) {
  const f = teile.feld;
  const von = f.selectionStart ?? f.value.length, bis = f.selectionEnd ?? f.value.length;
  const text = (f.value.slice(0, von) + z + f.value.slice(bis)).slice(0, LAENGE);
  f.value = text;
  const p = Math.min(von + z.length, text.length);
  try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
  f.setSelectionRange(p, p);
  aktualisiere();
}

/// Vorschau im Formelsatz (wie auf der Tafel)
function aktualisiere() {
  const v = teile.vorschau;
  v.textContent = '';
  const s = teile.feld.value.trim();
  v.classList.toggle('leer', !s);
  for (const l of zerlegeFormel(s, { komma: false })) {
    const n = document.createElement(l.lage === 'tief' ? 'sub' : l.lage === 'hoch' ? 'sup' : 'span');
    n.textContent = l.text;
    if (l.kursiv) n.style.fontStyle = 'italic';
    v.appendChild(n);
  }
  v.setAttribute('aria-label', s);
}

function lege() {
  const vv = window.visualViewport;
  const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
  const vb = vv ? vv.width : window.innerWidth, vh = vv ? vv.height : window.innerHeight;
  const rand = 8;
  el.style.maxHeight = Math.max(160, vh - 2 * rand) + 'px';
  if (vb < 600) {
    el.classList.add('blatt');
    el.style.left = vx + 'px';
    el.style.width = vb + 'px';
    el.style.top = Math.max(vy, vy + vh - el.offsetHeight) + 'px';
    return;
  }
  el.classList.remove('blatt');
  el.style.width = 'min(420px, calc(100vw - 16px))';
  const b = el.offsetWidth, h = el.offsetHeight;
  let x = anker.x + 24, y = anker.y + 24;
  if (x + b > vx + vb - rand) x = anker.x - b - 24;
  if (y + h > vy + vh - rand) y = vy + vh - rand - h;
  x = Math.max(vx + rand, Math.min(x, vx + vb - rand - b));
  y = Math.max(vy + rand, y);
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}

function zu() {
  if (el) el.hidden = true;
  const a = auftrag;
  auftrag = null;
  return a;
}

function uebernimm() {
  const name = teile.feld.value.trim();
  const a = zu();
  if (a && a.uebernehmen) a.uebernehmen(name);
}

function abbrechen() {
  const a = zu();
  if (a && a.abbrechen) a.abbrechen();
}

/// schließt das Fenster wie „Abbrechen“
export function schliesseNamenEingabe() {
  if (namenEingabeOffen()) abbrechen();
}

export function oeffneNamenEingabe(opt) {
  if (!el) baue();
  if (namenEingabeOffen()) abbrechen();
  auftrag = opt;
  anker = { x: opt.sx || 0, y: opt.sy || 0 };
  teile.feld.value = (opt.name || '').slice(0, LAENGE);
  texte();
  aktualisiere();
  schutz.geoeffnet();
  el.hidden = false;
  lege();
  requestAnimationFrame(() => {
    if (!namenEingabeOffen()) return;
    try { teile.feld.focus({ preventScroll: true }); } catch (e) { teile.feld.focus(); }
    teile.feld.select();
  });
}
