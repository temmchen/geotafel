// polar.js – Polar-Eingabe wie im CAD: Länge (cm) und Winkel (Grad) eintippen statt nur zu ziehen.
// Eine kleine Zeile im Leistenstapel erscheint bei allen Werkzeugen, die `polar: true` tragen (Strecke, Gerade,
// Halbgerade, Vieleck, regelmäßiges Vieleck, Kreis, Winkel, Winkel zeichnen, Mechanik, Schraffur, Vektor, Pfeil).
//   - Feld Länge und Feld Winkel; ein festgelegter Wert bindet die Vorschau, der andere folgt dem Zeiger.
//   - Eingabetaste (oder der Haken) setzt den Punkt; „5<30“ in einem Feld setzt beide Werte (wie @5<30).
//   - Ziffern, die man bei laufender Konstruktion einfach tippt, landen im Feld Länge; „<“ oder Tab springt zum Winkel.
//   - Winkel wahlweise ab der Waagerechten oder ab der letzten Strecke (Schenkel, vorige Seite, anliegende Strecke).
// Schnittstelle für Werkzeuge:
//   k.polar.wendeAn(von, p, opt) → [x, y]   bindet den Punkt p an die festgelegten Werte (opt.bezug: Richtung in
//                                           Bogenmaß, ab der der Winkel zählt; opt.uhr: im Uhrzeigersinn zählen)
//   k.polar.gebunden()                      true, wenn Länge oder Winkel festgelegt ist
//   k.polar.verfolge(api, von, p, opt)      meldet den Stand einer laufenden Konstruktion (Anzeige der Ist-Werte);
//                                           api = { setze(p), vorschau(p) } nimmt den getippten Punkt entgegen
//   k.polar.ende(api)                       die Konstruktion ist fertig oder verworfen
// Reine Rechnung (auch für die Tests): polarPunkt, polarWerte, liesPolar in js/kern/polar.js.
import { werkzeug } from '../werkzeuge/register.js';
import { stapel, abschirmen } from '../oberflaeche/leiste.js';
import { symbol, registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { istEingabefeld } from './zeiger-ereignisse.js';
import { liesZahl, zahl } from '../kern/zahlformat.js';
import { polarPunkt, polarWerte, liesPolar } from '../kern/polar.js';

export { polarPunkt, polarWerte, liesPolar };

function leseWinkel(text) {
  const s = String(text || '').replace(/[°<]/g, '').trim();
  if (!s) return null;
  const v = liesZahl(s);
  return Number.isFinite(v) ? v : null;
}

if (!hatSymbol('polar')) {
  registriereSymbol('polar', '<path d="M3 20h18M3 20L18 6"/><path d="M11 20a8 8 0 0 0-2.3-5.7"/>' +
    '<circle cx="3" cy="20" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r="1.4" fill="currentColor" stroke="none"/>');
}
if (!hatSymbol('polar-achse')) registriereSymbol('polar-achse', '<path d="M3 18h18" stroke-dasharray="2.5 2.5"/><path d="M3 18L18 7"/><path d="M12 18a9 9 0 0 0-1.8-5.3"/>');
if (!hatSymbol('polar-strecke')) registriereSymbol('polar-strecke', '<path d="M3 18l17 1.5"/><path d="M3 18L16 5"/><path d="M12 18.8a9 9 0 0 0-2.6-7.2"/>');

export function einrichten(k) {
  const fest = { l: null, w: null };       // festgelegte Werte (mm, Grad)
  let lauf = null;                         // { api, von, p, opt } der laufenden Konstruktion
  let bezugStrecke = false;                // Winkel ab der letzten Strecke zählen

  // ---------- Zeile im Leistenstapel ----------
  const el = document.createElement('div');
  el.className = 'gt-polar';
  el.setAttribute('role', 'group');
  el.hidden = true;
  abschirmen(el);

  const feld = (name, einheit) => {
    const l = document.createElement('label');
    l.className = 'gt-polar-feld';
    const n = document.createElement('span');
    n.className = 'gt-polar-name';
    const i = document.createElement('input');
    i.type = 'text';
    i.inputMode = 'decimal';
    i.autocomplete = 'off';
    i.spellcheck = false;
    i.dataset.polar = name;
    i.size = 5;
    const e = document.createElement('span');
    e.className = 'gt-polar-einheit';
    e.textContent = einheit;
    l.append(n, i, e);
    return { l, n, i };
  };
  const fL = feld('laenge', 'cm'), fW = feld('winkel', '°');
  const knopf = (name, sym) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gt-polar-knopf';
    b.dataset.polar = name;
    b.innerHTML = symbol(sym);
    return b;
  };
  const bBezug = knopf('bezug', 'polar-achse');
  const bSetzen = knopf('setzen', 'haken');
  const bLeeren = knopf('leeren', 'schliessen');
  const kopf = document.createElement('span');
  kopf.className = 'gt-polar-kopf';
  kopf.innerHTML = symbol('polar');
  el.append(kopf, fL.l, fW.l, bBezug, bSetzen, bLeeren);
  stapel(k).appendChild(el);

  function texte() {
    el.setAttribute('aria-label', k.t('polar.titel'));
    kopf.title = k.t('polar.hilfe');
    const radius = !!(lauf && lauf.opt && lauf.opt.radius);
    fL.n.textContent = k.t(radius ? 'polar.radius' : 'polar.laenge');
    fW.n.textContent = k.t('polar.winkel');
    fL.i.setAttribute('aria-label', fL.n.textContent + ' (cm)');
    fW.i.setAttribute('aria-label', fW.n.textContent + ' (°)');
    fL.i.title = k.t('polar.hilfe');
    fW.i.title = k.t('polar.hilfe');
    const bz = k.t('polar.bezug') + ': ' + k.t(bezugStrecke ? 'polar.bezug.strecke' : 'polar.bezug.achse');
    bBezug.title = bz;
    bBezug.setAttribute('aria-label', bz);
    bBezug.setAttribute('aria-pressed', bezugStrecke ? 'true' : 'false');
    bBezug.innerHTML = symbol(bezugStrecke ? 'polar-strecke' : 'polar-achse');
    bSetzen.title = k.t('polar.setzen');
    bSetzen.setAttribute('aria-label', k.t('polar.setzen'));
    bLeeren.title = k.t('polar.leeren');
    bLeeren.setAttribute('aria-label', k.t('polar.leeren'));
  }

  const sichtbar = () => {
    const w = werkzeug(k.zustand.werkzeug);
    return !!(w && w.polar) && !k.einstellungen.einfach;
  };

  function zeige() {
    const an = sichtbar();
    if (el.hidden === !an) return;
    el.hidden = !an;
    if (!an) leere(false);
    texte();
  }

  /// Richtung, ab der der Winkel zählt (Bogenmaß)
  const bezugVon = (opt) => (bezugStrecke && opt && typeof opt.bezug === 'number' ? opt.bezug : 0);
  /// zählt der Winkel im Uhrzeigersinn? (nur zusammen mit einem Bezug)
  const uhrVon = (opt) => !!(bezugStrecke && opt && opt.uhr && typeof opt.bezug === 'number');

  /// Ist-Werte der laufenden Konstruktion als blasse Vorgabe in den Feldern
  function zeigeIst() {
    if (!lauf || !lauf.von || !lauf.p) { fL.i.placeholder = ''; fW.i.placeholder = ''; return; }
    const v = polarWerte(lauf.von, lauf.p, bezugVon(lauf.opt), uhrVon(lauf.opt));
    fL.i.placeholder = zahl(v.l / 10, 2, { kuerzen: true });
    fW.i.placeholder = zahl(v.w, 1, { kuerzen: true });
  }

  function leere(mitFokus = true) {
    fest.l = null;
    fest.w = null;
    fL.i.value = '';
    fW.i.value = '';
    fL.l.classList.remove('gt-fest');
    fW.l.classList.remove('gt-fest');
    if (!mitFokus && el.contains(document.activeElement)) document.activeElement.blur();
  }

  /// Felder lesen; „5<30“ im Feld Länge verteilt sich auf beide
  function lies() {
    const a = fL.i.value;
    if (a.includes('<')) {
      const r = liesPolar(a);
      fL.i.value = r.l === null ? '' : a.split('<')[0].replace(/@/g, '').trim();
      if (r.w !== null || a.split('<')[1].trim() !== '') fW.i.value = a.split('<')[1].trim();
    }
    fest.l = liesPolar(fL.i.value).l;
    fest.w = leseWinkel(fW.i.value);
    fL.l.classList.toggle('gt-fest', fest.l !== null);
    fW.l.classList.toggle('gt-fest', fest.w !== null);
  }

  function wendeAn(von, p, opt = {}) {
    if (!von || (fest.l === null && fest.w === null)) return p;
    const ist = polarWerte(von, p, bezugVon(opt), uhrVon(opt));
    const l = fest.l !== null ? fest.l : ist.l;
    const w = fest.w !== null ? fest.w : ist.w;
    return polarPunkt(von, l, w, bezugVon(opt), uhrVon(opt));
  }

  /// Vorschau der laufenden Konstruktion an die Felder anpassen
  function fuehreNach() {
    if (!lauf || !lauf.api || !lauf.von) return;
    if (fest.l === null && fest.w === null) { if (lauf.api.frei) lauf.api.frei(); return; }
    // ohne Zeiger (Finger): fehlende Angabe aus dem letzten Stand, sonst waagerecht bzw. 5 cm
    const basis = lauf.roh || lauf.p || polarPunkt(lauf.von, 50, 0, bezugVon(lauf.opt), uhrVon(lauf.opt));
    const q = wendeAn(lauf.von, basis, lauf.opt);
    lauf.p = q;
    if (lauf.api.vorschau) lauf.api.vorschau(q);
  }

  /// Eingabetaste oder Haken: den Punkt setzen
  function setzen() {
    lies();
    if (!lauf || !lauf.api || !lauf.von || !lauf.api.setze) { el.classList.add('gt-polar-wartet'); setTimeout(() => el.classList.remove('gt-polar-wartet'), 900); return false; }
    if (fest.l === null && fest.w === null && !lauf.p) return false;
    const basis = lauf.roh || lauf.p || polarPunkt(lauf.von, 50, 0, bezugVon(lauf.opt), uhrVon(lauf.opt));
    const q = wendeAn(lauf.von, basis, lauf.opt);
    if (Math.hypot(q[0] - lauf.von[0], q[1] - lauf.von[1]) < 1e-6) return false;
    const api = lauf.api;
    leere(true);
    lauf.p = null;
    lauf.roh = null;
    api.setze(q);
    zeigeIst();
    return true;
  }

  for (const f of [fL, fW]) {
    f.i.addEventListener('input', () => { lies(); fuehreNach(); });
    f.i.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); setzen(); return; }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        const leer = fL.i.value === '' && fW.i.value === '';
        leere(true);
        fuehreNach();
        f.i.blur();
        if (leer && lauf && lauf.api && lauf.api.verwerfen) lauf.api.verwerfen();
        return;
      }
      if (f === fL && ev.key === '<') { ev.preventDefault(); fW.i.focus(); fW.i.select(); return; }
      ev.stopPropagation();     // Buchstaben und Ziffern sind hier keine Tastenkürzel
    });
    f.i.addEventListener('focus', () => f.i.select());
  }
  bSetzen.addEventListener('click', () => setzen());
  bLeeren.addEventListener('click', () => { leere(false); fuehreNach(); });
  bBezug.addEventListener('click', () => { bezugStrecke = !bezugStrecke; texte(); zeigeIst(); fuehreNach(); });

  // Ziffern bei laufender Konstruktion gehen ins Feld Länge (vor den Tastenkürzeln 0 und 1), „<“ zum Winkel
  window.addEventListener('keydown', (ev) => {
    if (el.hidden || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
    if (istEingabefeld(ev.target) || !lauf || !lauf.von) return;
    const t = ev.key;
    if (t === 'Enter' && (fest.l !== null || fest.w !== null)) { ev.preventDefault(); ev.stopPropagation(); setzen(); return; }
    if (t.length !== 1 || !/[0-9.,<@]/.test(t)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (t === '<') { fW.i.focus(); fW.i.select(); return; }
    fL.i.focus();
    fL.i.value = t === '@' ? '' : t;
    fL.i.setSelectionRange(fL.i.value.length, fL.i.value.length);
    lies();
    fuehreNach();
  }, true);

  k.polar = {
    wendeAn,
    gebunden: () => !el.hidden && (fest.l !== null || fest.w !== null),
    werte: () => ({ ...fest }),
    bezugStrecke: () => bezugStrecke,
    verfolge(api, von, p, opt = {}) {
      const neu = !lauf || lauf.api !== api;
      lauf = { api, von, p: p || null, roh: opt.roh || p || null, opt };
      if (neu) texte();
      zeigeIst();
    },
    ende(api) {
      if (lauf && (!api || lauf.api === api)) {
        lauf = null;
        leere(false);
        zeigeIst();
        texte();
      }
    },
    leere: () => leere(false),
    el,
  };

  for (const n of ['werkzeug', 'einstellungen']) k.an(n, zeige);
  k.an('werkzeug', () => { lauf = null; leere(false); zeigeIst(); });
  k.an('seite', () => { lauf = null; leere(false); zeigeIst(); });
  k.an('sprache', texte);
  zeige();
  texte();
}
