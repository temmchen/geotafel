// griechisch-tasten.js – griechische Buchstaben in JEDEM Textfeld der Geotafel.
// Hat ein Textfeld den Fokus (Text und Beschriftung auf der Tafel, Namen, Einheiten, Titel, Terme …), erscheint
// daneben der Knopf „αβγ“. Er öffnet die Tafel mit allen Buchstaben (klein, Varianten wie in LaTeX, groß); ein Tipp
// setzt den Buchstaben an der Schreibmarke ein, das Feld behält den Fokus. Getippte LaTeX-Namen (\alpha, \varphi,
// \Omega …) werden beim Weiterschreiben zum Zeichen.
// Nicht bei reinen Zahlenfeldern (inputmode decimal/numeric/none), nicht im Formel-Fenster (dort bleibt LaTeX
// stehen, eigene Palette) und nicht im Namensfenster (eigene Knöpfe). Ein Feld meldet sich mit
// data-griechisch="aus" ab.
import { LATEX_GRIECHISCH, artVon } from '../ansicht/griechisch.js';
import { ergaenze, beiSprachwechsel } from '../i18n.js';

/// Reihenfolge der Tafel: Kleinbuchstaben mit ihren Varianten, dann Großbuchstaben
export const GRIECHISCH_TASTEN = [
  'alpha', 'beta', 'gamma', 'delta', 'varepsilon', 'epsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa',
  'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'varphi', 'phi',
  'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
].map((befehl) => ({ befehl, zeichen: LATEX_GRIECHISCH[befehl] }));

ergaenze({
  de: { 'griechisch.knopf': 'Griechische Buchstaben', 'griechisch.tafel': 'Griechische Buchstaben einfügen' },
  fr: { 'griechisch.knopf': 'Lettres grecques', 'griechisch.tafel': 'Insérer des lettres grecques' },
  en: { 'griechisch.knopf': 'Greek letters', 'griechisch.tafel': 'Insert Greek letters' },
});

const ABSTAND = 6;
let k = null;
let knopfEl = null;
let tafelEl = null;
let feld = null;          // Textfeld, zu dem Knopf und Tafel gerade gehören
let takt = 0;
let ersetzt = false;      // true, während das eigene Ereignis „input“ läuft

/// gilt die Tastenleiste für dieses Element?
export function istTextfeld(el) {
  if (!el || !el.tagName || el.disabled || el.readOnly) return false;
  if (el.tagName === 'INPUT') { if (!/^(text|search|)$/.test(el.getAttribute('type') || '')) return false; }
  else if (el.tagName !== 'TEXTAREA') return false;
  if (/^(decimal|numeric|none|tel|email|url)$/.test(el.inputMode || el.getAttribute('inputmode') || '')) return false;
  if (el.dataset && el.dataset.griechisch === 'aus') return false;
  if (el.closest && el.closest('.gt-formel')) return false;
  return true;
}

/// ersetzt fertig getippte LaTeX-Namen (\alpha gefolgt von einem anderen Zeichen); am Textende bleibt ein Name
/// stehen, solange er noch der Anfang eines längeren sein kann (\epsilon ↔ \eps…, \phi ↔ \phi am Ende).
export function ersetzeGetippt(text, marke = text.length) {
  let p = marke;
  const neu = text.replace(/\\([A-Za-z]+)(?=[^A-Za-z]|$)/g, (m, n, pos) => {
    const z = LATEX_GRIECHISCH[n];
    if (!z || pos + m.length === text.length) return m;
    if (pos + m.length <= marke) p -= m.length - z.length;
    return z;
  });
  return { text: neu, marke: Math.max(0, Math.min(p, neu.length)) };
}

/// setzt z an der Schreibmarke ein (ersetzt die Auswahl) und meldet die Änderung wie eine Eingabe
export function setzeEin(el, z) {
  const von = el.selectionStart ?? el.value.length, bis = el.selectionEnd ?? el.value.length;
  const max = el.maxLength > 0 ? el.maxLength : Infinity;
  if (el.value.length - (bis - von) + z.length > max) return false;
  if (document.activeElement !== el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  el.setRangeText(z, von, bis, 'end');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function baue() {
  if (knopfEl) return;
  knopfEl = document.createElement('button');
  knopfEl.type = 'button';
  knopfEl.className = 'gt-griechisch gt-griechisch-knopf';
  knopfEl.innerHTML = '<span class="gt-gr-klein">αβγ</span>';
  knopfEl.setAttribute('aria-haspopup', 'true');
  knopfEl.setAttribute('aria-expanded', 'false');
  knopfEl.hidden = true;
  knopfEl.addEventListener('click', () => { if (tafelEl.hidden) oeffne(); else schliesse(); });

  tafelEl = document.createElement('div');
  tafelEl.className = 'gt-griechisch gt-griechisch-tafel';
  tafelEl.setAttribute('role', 'group');
  tafelEl.hidden = true;
  for (const { befehl, zeichen } of GRIECHISCH_TASTEN) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gt-griechisch-taste';
    b.tabIndex = -1;
    const art = artVon(zeichen) === 'gross' ? 'gt-gr-gross' : 'gt-gr-klein';
    b.innerHTML = `<span class="${art}">${zeichen}</span>`;
    b.title = `${zeichen} (\\${befehl})`;
    b.setAttribute('aria-label', b.title);
    b.dataset.zeichen = zeichen;
    b.addEventListener('click', () => { if (feld) { setzeEin(feld, zeichen); lege(); } });
    tafelEl.appendChild(b);
  }
  for (const el of [knopfEl, tafelEl]) {
    // der Fokus bleibt im Textfeld; nichts dringt zur Tafel oder zu „daneben getippt“-Prüfungen der Fenster durch
    for (const art of ['pointerdown', 'mousedown', 'touchstart']) {
      el.addEventListener(art, (e) => { if (art !== 'touchstart') e.preventDefault(); e.stopPropagation(); }, { passive: art === 'touchstart' });
    }
    for (const art of ['pointermove', 'pointerup', 'wheel', 'dblclick', 'contextmenu']) {
      el.addEventListener(art, (e) => { e.stopPropagation(); if (art === 'contextmenu') e.preventDefault(); }, { passive: art !== 'contextmenu' });
    }
    document.body.appendChild(el);
  }
  texte();
  beiSprachwechsel(texte);
}

function texte() {
  if (!knopfEl || !k) return;
  knopfEl.title = k.t('griechisch.knopf');
  knopfEl.setAttribute('aria-label', k.t('griechisch.knopf'));
  tafelEl.setAttribute('aria-label', k.t('griechisch.tafel'));
}

function oeffne() {
  tafelEl.hidden = false;
  knopfEl.setAttribute('aria-expanded', 'true');
  lege();
}

function schliesse() {
  if (!tafelEl) return;
  tafelEl.hidden = true;
  knopfEl.setAttribute('aria-expanded', 'false');
}

/// Knopf rechts neben das Feld (sonst darüber, sonst darunter), die Tafel darunter oder darüber – alles im Sichtfenster
function lege() {
  if (!feld || !knopfEl || knopfEl.hidden) return;
  if (!feld.isConnected) { zeige(null); return; }
  const vv = window.visualViewport;
  const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
  const vb = vv ? vv.width : window.innerWidth, vh = vv ? vv.height : window.innerHeight;
  const r = feld.getBoundingClientRect();
  const b = knopfEl.offsetWidth, h = knopfEl.offsetHeight;
  let x = r.right + ABSTAND, y = r.top + (r.height - h) / 2;
  if (r.height > 2 * h) y = r.top;
  if (x + b > vx + vb - 4) {
    x = Math.min(r.right - b, vx + vb - b - 4);
    y = r.top - h - ABSTAND;
    if (y < vy + 4) y = r.bottom + ABSTAND;
  }
  x = Math.max(vx + 4, x);
  y = Math.max(vy + 4, Math.min(y, vy + vh - h - 4));
  knopfEl.style.left = x + 'px';
  knopfEl.style.top = y + 'px';
  if (tafelEl.hidden) return;
  const tb = tafelEl.offsetWidth, th = tafelEl.offsetHeight;
  let tx = Math.min(Math.max(vx + 4, r.left), vx + vb - tb - 4);
  const unten = Math.max(r.bottom, y + h) + ABSTAND;
  let ty = unten;
  if (ty + th > vy + vh - 4) ty = Math.min(r.top, y) - th - ABSTAND;
  if (ty < vy + 4) { ty = Math.max(vy + 4, vy + vh - th - 4); tx = Math.min(Math.max(vx + 4, x + b + ABSTAND), vx + vb - tb - 4); }
  tafelEl.style.left = Math.max(vx + 4, tx) + 'px';
  tafelEl.style.top = ty + 'px';
}

function zeige(el) {
  if (el === feld) return;
  feld = el;
  clearInterval(takt);
  takt = 0;
  if (!el) {
    if (knopfEl) { knopfEl.hidden = true; schliesse(); }
    return;
  }
  baue();
  knopfEl.hidden = false;
  lege();
  // Felder wandern (Text auf der Tafel beim Zoomen, Fenster beim Verschieben): Lage in kurzem Takt nachführen
  takt = setInterval(lege, 250);
}

export function einrichten(kk) {
  if (k) return;
  k = kk;
  document.addEventListener('focusin', (e) => { zeige(istTextfeld(e.target) ? e.target : null); });
  document.addEventListener('focusout', () => {
    // erst nach dem Wechsel prüfen: ein Tipp auf die Tafel der Buchstaben nimmt den Fokus nicht weg
    setTimeout(() => { if (feld && document.activeElement !== feld) zeige(istTextfeld(document.activeElement) ? document.activeElement : null); }, 0);
  });
  document.addEventListener('input', (e) => {
    if (ersetzt) return;
    const el = e.target;
    if (el === feld) lege();
    if (!istTextfeld(el) || e.isComposing || el.value.indexOf('\\') < 0) return;
    const r = ersetzeGetippt(el.value, el.selectionStart ?? el.value.length);
    if (r.text === el.value) return;
    el.value = r.text;
    try { el.setSelectionRange(r.marke, r.marke); } catch (err) { /* Feldart ohne Auswahl */ }
    ersetzt = true;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } finally { ersetzt = false; }
  });
  window.addEventListener('keydown', (e) => {
    // Esc schließt zuerst nur die Tafel der Buchstaben, das Textfeld bleibt offen
    if (e.key === 'Escape' && tafelEl && !tafelEl.hidden) { schliesse(); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('resize', lege);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', lege);
    window.visualViewport.addEventListener('scroll', lege);
  }
}
