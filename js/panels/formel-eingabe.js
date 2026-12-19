// formel-eingabe.js – Eingabefenster des Formel-Werkzeugs: Eingabefeld, Live-Vorschau (KaTeX-HTML im Fenster)
// und Knopfleiste. Zwei Schreibweisen, oben umschaltbar:
//   „Einfach“  – wie im Formel-Editor einer Textverarbeitung: U/I, sqrt(x), x^2, R_1, alpha (js/kern/formel-einfach.js)
//   „LaTeX“    – LaTeX-Befehle wie bisher
// Die Tafel speichert immer LaTeX; zur einfachen Eingabe merkt sich die Formel zusätzlich den getippten Text. Das Fenster erscheint nahe der angetippten Stelle und bleibt
// über der Bildschirmtastatur (visualViewport); unter 600 px Breite liegt es als Blatt am unteren Rand.
//   oeffneFormelEingabe(k, { latex, einfach? (getippter Text der einfachen Eingabe), sx, sy (Fensterpunkt),
//                            loeschen?: true, uebernehmen(latex, einfach | null), abbrechen?() })
//   schliesseFormelEingabe(), formelEingabeOffen(), uebernimmFormelEingabe()
import { t, beiSprachwechsel } from '../i18n.js';
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import {
  ladeKatex, katexOptionen, vorbereiteLatex, mitPlatzhaltern, KNOEPFE, GRIECHISCH, fuegeGeruestEin,
  tabZiel, fehlerText,
} from '../kern/formelsatz.js';
import { einfachZuLatex, EINFACH_KNOEPFE, fuegeEinfachEin, einfachTabZiel } from '../kern/formel-einfach.js';

const MODUS_SCHLUESSEL = 'geotafel.formel.modus';
let modus = 'einfach';    // 'einfach' | 'latex'
function gemerkterModus() {
  try { return localStorage.getItem(MODUS_SCHLUESSEL) === 'latex' ? 'latex' : 'einfach'; } catch (e) { return 'einfach'; }
}
/// LaTeX zum Text im Feld (in der einfachen Schreibweise umgesetzt)
const latexVon = (text) => (modus === 'einfach' ? einfachZuLatex(text) : text);

let el = null;            // Wurzel des Fensters
let teile = null;         // { feld, vorschau, meldung, griechisch, loeschen }
let auftrag = null;       // aktueller Aufruf von oeffneFormelEingabe
let anker = { x: 0, y: 0 };
let katex = null;
let marke = { von: 0, bis: 0 };
let schutz = null;        // Schutz vor dem Geisterklick nach dem Tipp, der das Fenster öffnet


export function formelEingabeOffen() { return !!(el && !el.hidden); }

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
  el.setAttribute('aria-label', t('formel.titel'));
  teile.feld.placeholder = t(modus === 'einfach' ? 'formel.platz.einfach' : 'formel.platz');
  teile.feld.setAttribute('aria-label', t(modus === 'einfach' ? 'formel.feld.einfach' : 'formel.feld'));
  teile.hilfe.hidden = modus !== 'einfach';
  aktualisiere();
}

function baue() {
  el = document.createElement('section');
  el.className = 'gt-formel';
  el.setAttribute('role', 'dialog');
  el.hidden = true;

  const kopf = document.createElement('div');
  kopf.className = 'gt-formel-kopf';
  const titel = document.createElement('h2');
  titel.dataset.t = 'formel.titel';
  const zu = knopf('gt-formel-zu', symbol('schliessen'), t('formel.abbrechen'));
  zu.dataset.tLabel = 'formel.abbrechen';
  zu.addEventListener('click', () => abbrechen());
  // Schreibweise: einfach (wie im Formel-Editor) oder LaTeX
  const wahl = document.createElement('div');
  wahl.className = 'gt-formel-modus';
  wahl.setAttribute('role', 'group');
  wahl.dataset.tLabel = 'formel.modus';
  const modusKnoepfe = {};
  for (const m of ['einfach', 'latex']) {
    const b = knopf('gt-formel-modusknopf', `<span data-t="formel.modus.${m}"></span>`, t('formel.modus.' + m));
    b.dataset.tLabel = 'formel.modus.' + m + '.hilfe';
    b.dataset.modus = m;
    b.addEventListener('click', () => setzeModus(m, true));
    modusKnoepfe[m] = b;
    wahl.appendChild(b);
  }
  kopf.append(titel, wahl, zu);

  const leiste = document.createElement('div');
  leiste.className = 'gt-formel-knoepfe';
  leiste.setAttribute('role', 'toolbar');
  leiste.dataset.tLabel = 'formel.knoepfe';
  for (const k of KNOEPFE) {
    const b = knopf('gt-formel-knopf', `<span class="gt-formel-zeichen">${k.zeichen}</span><span class="gt-formel-name" data-t="formel.knopf.${k.id}"></span>`, t('formel.knopf.' + k.id));
    b.dataset.tLabel = 'formel.knopf.' + k.id;
    b.dataset.knopf = k.id;
    if (k.geruest) b.addEventListener('click', () => setzeEin(k.geruest, EINFACH_KNOEPFE[k.id]));
    else {
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', () => {
        const offen = teile.griechisch.hidden;
        teile.griechisch.hidden = !offen;
        b.setAttribute('aria-expanded', String(offen));
        lege();
      });
    }
    leiste.appendChild(b);
  }

  const griechisch = document.createElement('div');
  griechisch.className = 'gt-formel-griechisch';
  griechisch.setAttribute('role', 'group');
  griechisch.dataset.tLabel = 'formel.griechisch';
  griechisch.hidden = true;
  for (const [zeichen, befehl] of GRIECHISCH) {
    // Zeichen in der LaTeX-Schrift, darunter der Befehl (unterscheidet \\phi ϕ und \\varphi φ)
    const art = /[ΓΔΘΛΞΠΣΥΦΨΩ]/.test(zeichen) ? 'gt-gr-gross' : 'gt-gr-klein';
    const name = befehl.slice(1);
    const b = knopf('gt-formel-gr gt-namen-gr', `<span class="gt-namen-gr-zeichen ${art}">${zeichen}</span><span class="gt-namen-gr-name">${name}</span>`, `${zeichen} (${befehl})`);
    b.dataset.befehl = befehl;
    b.addEventListener('click', () => setzeEin(befehl, zeichen));
    griechisch.appendChild(b);
  }

  const feld = document.createElement('textarea');
  feld.className = 'gt-formel-feld';
  feld.rows = 2;
  feld.spellcheck = false;
  for (const [a, w] of [['autocapitalize', 'off'], ['autocomplete', 'off'], ['autocorrect', 'off'], ['enterkeyhint', 'done']]) feld.setAttribute(a, w);
  const merke = () => { marke = { von: feld.selectionStart, bis: feld.selectionEnd }; };
  for (const ev of ['select', 'keyup', 'pointerup', 'blur']) feld.addEventListener(ev, merke);
  feld.addEventListener('input', () => { merke(); aktualisiere(); });
  feld.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); uebernimmFormelEingabe(); }
    else if (e.key === 'Tab' && !e.shiftKey) {
      const p = modus === 'einfach' ? einfachTabZiel(feld.value, feld.selectionEnd) : tabZiel(feld.value, feld.selectionEnd);
      if (p >= 0) { e.preventDefault(); feld.setSelectionRange(p, p); merke(); }
    }
  });

  const hilfe = document.createElement('p');
  hilfe.className = 'gt-formel-hilfe';
  hilfe.dataset.t = 'formel.einfach.hilfe';

  const vorschau = document.createElement('div');
  vorschau.className = 'gt-formel-vorschau';
  vorschau.setAttribute('aria-live', 'polite');
  vorschau.dataset.tLabel = 'formel.vorschau';
  vorschau.setAttribute('role', 'img');

  const meldung = document.createElement('p');
  meldung.className = 'gt-formel-meldung';
  meldung.setAttribute('role', 'status');

  const fuss = document.createElement('div');
  fuss.className = 'gt-formel-fuss';
  const loeschen = knopf('gt-formel-aktion gt-formel-loeschen', symbol('papierkorb') + '<span data-t="formel.loeschen"></span>', t('formel.loeschen'));
  loeschen.dataset.tLabel = 'formel.loeschen';
  loeschen.addEventListener('click', () => uebernimmFormelEingabe(''));
  const nein = knopf('gt-formel-aktion', symbol('schliessen') + '<span data-t="formel.abbrechen"></span>', t('formel.abbrechen'));
  nein.dataset.tLabel = 'formel.abbrechen';
  nein.addEventListener('click', () => abbrechen());
  const ja = knopf('gt-formel-aktion gt-formel-ja', symbol('haken') + '<span data-t="formel.uebernehmen"></span>', t('formel.uebernehmen'));
  ja.dataset.tLabel = 'formel.uebernehmen';
  ja.addEventListener('click', () => uebernimmFormelEingabe());
  fuss.append(loeschen, nein, ja);

  el.append(kopf, leiste, griechisch, feld, hilfe, vorschau, meldung, fuss);
  teile = { feld, vorschau, meldung, griechisch, loeschen, hilfe, modusKnoepfe };

  // Geisterklick nach dem öffnenden Tipp verwerfen (js/eingabe/geisterklick.js)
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
  const neu = () => { if (formelEingabeOffen()) lege(); };
  window.addEventListener('resize', neu);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', neu);
    window.visualViewport.addEventListener('scroll', neu);
  }
  beiSprachwechsel(texte);
  texte();
}

/// schaltet die Schreibweise um; vomNutzer: merken und den Text im Feld mitnehmen
function setzeModus(m, vomNutzer = false) {
  const neu = m === 'latex' ? 'latex' : 'einfach';
  if (vomNutzer && neu !== modus && teile) {
    // einfach → LaTeX: den umgesetzten Text zeigen (zum Verfeinern); LaTeX → einfach: Befehle bleiben gültig
    if (neu === 'latex') teile.feld.value = einfachZuLatex(teile.feld.value);
    const n = teile.feld.value.length;
    marke = { von: n, bis: n };
    try { localStorage.setItem(MODUS_SCHLUESSEL, neu); } catch (e) { /* voll */ }
  }
  modus = neu;
  if (!teile) return;
  for (const [name, b] of Object.entries(teile.modusKnoepfe)) b.setAttribute('aria-pressed', String(name === modus));
  el.dataset.modus = modus;
  texte();
  if (vomNutzer) {
    try { teile.feld.focus({ preventScroll: true }); } catch (e) { teile.feld.focus(); }
    teile.feld.setSelectionRange(marke.von, marke.von);
  }
}

/// fügt ein Gerüst an der Schreibmarke ein und setzt die Marke in den ersten Platzhalter
/// (einfach: Baustein der einfachen Schreibweise, ‸ = Lücke)
function setzeEin(geruest, einfach) {
  const f = teile.feld;
  const aktiv = document.activeElement === f;
  const von = aktiv ? f.selectionStart : marke.von;
  const bis = aktiv ? f.selectionEnd : marke.bis;
  const r = modus === 'einfach' && einfach ? fuegeEinfachEin(f.value, von, bis, einfach) : fuegeGeruestEin(f.value, von, bis, geruest);
  f.value = r.text;
  marke = { von: r.marke, bis: r.marke };
  try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
  f.setSelectionRange(r.marke, r.marke);
  aktualisiere();
}

/// Live-Vorschau und freundliche Fehlermeldung
function aktualisiere() {
  if (!teile) return;
  const text = teile.feld.value;
  const v = teile.vorschau, m = teile.meldung;
  if (!text.trim()) {
    v.textContent = '';
    v.classList.add('leer');
    v.setAttribute('aria-label', t('formel.leer'));
    m.textContent = t('formel.leer');
    m.classList.remove('fehler');
    return;
  }
  v.classList.remove('leer');
  if (!katex) {
    v.textContent = text;
    ladeKatex().then((kx) => { katex = kx; aktualisiere(); }, (e) => console.error(e));
    return;
  }
  const vor = vorbereiteLatex(latexVon(text));
  let fehler = null;
  try { katex.renderToString(vor, katexOptionen({ throwOnError: true })); } catch (e) { fehler = e; }
  katex.render(fehler ? vor : mitPlatzhaltern(vor), v, katexOptionen());
  v.setAttribute('aria-label', text);
  if (fehler) {
    const f = fehlerText(fehler.rawMessage || fehler.message);
    m.textContent = t(f.schluessel, ...f.werte) + ' ' + t('formel.trotzdem');
    m.classList.add('fehler');
  } else {
    m.textContent = '';
    m.classList.remove('fehler');
  }
  if (formelEingabeOffen()) lege();
}

/// Lage: nahe dem Anker, ganz im sichtbaren Bereich (über der Bildschirmtastatur)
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
    const h = el.offsetHeight;
    el.style.top = Math.max(vy, vy + vh - h) + 'px';
    return;
  }
  el.classList.remove('blatt');
  el.style.width = '';
  const b = el.offsetWidth, h = el.offsetHeight;
  let x = anker.x + 24, y = anker.y + 24;
  if (x + b > vx + vb - rand) x = anker.x - b - 24;
  if (y + h > vy + vh - rand) y = vy + vh - rand - h;
  x = Math.max(vx + rand, Math.min(x, vx + vb - rand - b));
  y = Math.max(vy + rand, y);
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}

export function oeffneFormelEingabe(k, opt) {
  if (!el) baue();
  if (formelEingabeOffen()) schliesseFormelEingabe();
  auftrag = opt;
  anker = { x: opt.sx || 0, y: opt.sy || 0 };
  // Schreibweise: eine einfach getippte Formel öffnet einfach, eine LaTeX-Formel als LaTeX, eine neue wie zuletzt
  const einfachText = typeof opt.einfach === 'string' && opt.einfach ? opt.einfach : '';
  setzeModus(einfachText ? 'einfach' : (opt.latex ? 'latex' : gemerkterModus()));
  teile.feld.value = einfachText || opt.latex || '';
  teile.loeschen.hidden = !opt.loeschen;
  teile.griechisch.hidden = true;
  const gr = el.querySelector('[data-knopf="griechisch"]');
  if (gr) gr.setAttribute('aria-expanded', 'false');
  schutz.geoeffnet();
  el.hidden = false;
  aktualisiere();
  lege();
  const n = teile.feld.value.length;
  marke = { von: n, bis: n };
  requestAnimationFrame(() => {
    if (!formelEingabeOffen()) return;
    try { teile.feld.focus({ preventScroll: true }); } catch (e) { teile.feld.focus(); }
    teile.feld.setSelectionRange(n, n);
  });
}

export function schliesseFormelEingabe() {
  if (!el || el.hidden) return;
  const hatteFokus = el.contains(document.activeElement);
  el.hidden = true;
  auftrag = null;
  if (hatteFokus && document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/// übernimmt den Text (oder einen gegebenen, '' = löschen) und schließt das Fenster
export function uebernimmFormelEingabe(text) {
  if (!formelEingabeOffen()) return;
  const a = auftrag;
  const roh = (text === undefined ? teile.feld.value : text).trim();
  const einfach = modus === 'einfach' && roh ? roh : null;
  const latex = einfach ? einfachZuLatex(roh) : roh;
  schliesseFormelEingabe();
  if (a && a.uebernehmen) a.uebernehmen(latex, einfach);
}

function abbrechen() {
  const a = auftrag;
  schliesseFormelEingabe();
  if (a && a.abbrechen) a.abbrechen();
}
