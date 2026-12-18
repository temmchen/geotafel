// achsenkreuz.js – Fenster „Achsenkreuz“: legt ein leeres Koordinatenkreuz zum Hineinzeichnen an oder ändert das
// gewählte. Art: linear, halblogarithmisch (x oder y logarithmisch), doppeltlogarithmisch. Je Achse: linear von/bis,
// Teilung und Maßstab (mm je Einheit, dazu Schnellwahl „1 cm ≙ 1 / 2 / 5 / 10“), logarithmisch erste und letzte
// Zehnerpotenz und die Länge einer Dekade. Die Vorschau zeigt das Ergebnis; „Einfügen“ setzt es in die Mitte der Sicht.
// Trigonometrie: x-Achse in Vielfachen von π (oder in Grad) mit vordefinierten Perioden, dazu sin, cos, tan als Knopf.
// Funktionen: bis zu sechs Terme (f, g, h, p, q, r) wie im Funktionsgraphen, Standardfunktionen als Knöpfe.
// Messpunkte: „x y“ je Zeile; daraus eine Ausgleichskurve (linear, quadratisch, kubisch, exponentiell, Potenz,
// logarithmisch) mit Gleichung und R².
// Ist ein Achsenkreuz gebunden (eben eingefügt oder per Doppeltipp geöffnet), gelten Änderungen sofort für dieses.
//   oeffneAchsenkreuz(k, id?), achsenkreuzOffen(), lies() (Werte der Felder), setze(werte)
import { beiSprachwechsel, uebersetze, t } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { neueId } from '../modell/objekte.js';
import { TAFELN, farbe as stilFarbe } from '../ansicht/stile.js';
import { zeichneAchsenkreuz } from '../ansicht/zeichner-achsenkreuz.js';
import {
  ARTEN, RAND, vorgabe, felder, neuesAchsenkreuz, artVon, exponent, uebersetzt, pruefeFunktionen, legendenHoehe,
  MAX_FUNKTIONEN, NAMEN, FARBEN, achsenFuerPunkte,
} from '../kern/achsenkreuz.js';
import { ARTEN as REG_ARTEN, liesPunkte, regression, besteRegression } from '../kern/regression.js';
import { zahl } from '../kern/zahlformat.js';

const MASSSTAEBE = [1, 2, 5, 10];            // „1 cm ≙ n Einheiten“
const DEKADEN = [];
for (let e = -6; e <= 6; e++) DEKADEN.push(e);

let fen = null;
let kontext = null;
// Standardfunktionen: [Beschriftung, Term]
const STANDARD = [['x', 'x'], ['x²', 'x^2'], ['x³', 'x^3'], ['√x', 'sqrt(x)'], ['1/x', '1/x'], ['|x|', 'abs(x)'], ['eˣ', 'e^x'],
  ['ln x', 'ln(x)'], ['lg x', 'lg(x)'], ['sin x', 'sin(x)'], ['cos x', 'cos(x)'], ['tan x', 'tan(x)']];
// Perioden der Trigonometrie: [Beschriftung, x-Achse, Winkel]
const PERIODEN = [
  ['0 … 2π', { art: 'lin', pi: true, min: 0, max: 2, schritt: 0.5, mm: 40 }, 'rad'],
  ['−2π … 2π', { art: 'lin', pi: true, min: -2, max: 2, schritt: 0.5, mm: 25 }, 'rad'],
  ['0 … 4π', { art: 'lin', pi: true, min: 0, max: 4, schritt: 0.5, mm: 25 }, 'rad'],
  ['−π … π', { art: 'lin', pi: true, min: -1, max: 1, schritt: 0.25, mm: 50 }, 'rad'],
  ['0° … 360°', { art: 'lin', min: 0, max: 360, schritt: 90, mm: 0.25 }, 'grad'],
  ['0° … 720°', { art: 'lin', min: 0, max: 720, schritt: 90, mm: 0.15 }, 'grad'],
];
let werte = { art: 'linear', ...vorgabe('linear'), gitter: true, funktionen: [], punkte: [], punkteText: '', winkel: 'rad', regArt: 'auto', punkteAchsen: true };
let gebunden = null;     // id des Achsenkreuzes, das die Felder sofort ändern
let teile = {};          // DOM-Stücke

function el(tag, klasse, t) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (t) e.dataset.t = t;
  return e;
}

const FARBWERT = { blau: '#1F5FBF', rot: '#C62828', gruen: '#2E7D32', orange: '#D9730D', violett: '#7B3FB5', tuerkis: '#0E8A8A' };

const liesZahl = (s) => Number(String(s).trim().replace(',', '.').replace('−', '-'));
const zeigeZahl = (v) => zahl(v, 6, { kuerzen: true });
const potenz = (e) => (e >= -3 && e <= 4 ? zahl(10 ** e, Math.max(0, -e), { kuerzen: true }) : '1e' + e);

function objekt(k) {
  return gebunden ? (k.seite().objekte.find((o) => o.id === gebunden && o.typ === 'achsenkreuz') || null) : null;
}

/// aktuelle Werte der Felder (für Tests und zum Einfügen)
export function lies() { return JSON.parse(JSON.stringify(werte)); }

/// setzt die Felder (Teilangaben erlaubt) und zeichnet neu
export function setze(neu) {
  werte = { ...werte, ...neu, xa: { ...werte.xa, ...(neu.xa || {}) }, ya: { ...werte.ya, ...(neu.ya || {}) } };
  if (neu.punkteText !== undefined) werte.punkte = liesPunkte(neu.punkteText);
  baueAchsen();
  baueFunktionen();
  if (teile.punkte && neu.punkteText !== undefined) teile.punkte.value = werte.punkteText;
  geaendert();
}

function sichtMitte(k) {
  return k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
}

function male() {
  const c = teile.bild;
  if (!c || !fen || !fen.offen) return;
  const f = felder(werte.xa, werte.ya);
  teile.fehler.hidden = !!f;
  teile.einfuegen.disabled = !f;
  const d = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const b = c.clientWidth || 300, h = c.clientHeight || 190;
  c.width = Math.round(b * d);
  c.height = Math.round(h * d);
  const ctx = c.getContext('2d');
  const k = kontext;
  const name = (k && k.seite().tafel) || 'weiss';
  const t = TAFELN[name] || TAFELN.weiss;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = t.grund;
  ctx.fillRect(0, 0, b, h);
  if (!f) return;
  const o = neuesAchsenkreuz(0, 0, { xa: f.xa, ya: f.ya, gitter: werte.gitter, funktionen: werte.funktionen, punkte: werte.punkte, winkel: werte.winkel });
  const lh = legendenHoehe(o);
  const gb = o.b + RAND.links + RAND.rechts + 4, gh = o.h + RAND.oben + RAND.unten + lh + 4;
  o.funktionen = pruefeFunktionen(o.funktionen);
  const m = Math.min(b / gb, h / gh);
  ctx.translate(b / 2, h / 2);
  ctx.scale(m, m);
  ctx.translate((RAND.links - RAND.rechts) / 2, (RAND.oben - RAND.unten - lh) / 2);
  const tinte = t.dunkel ? '#F5F4EF' : '#17181A';
  const farbe = (n) => { try { return stilFarbe(n, name, k && k.einstellungen ? k.einstellungen.palette : 'standard') || tinte; } catch (e) { return tinte; } };
  try { zeichneAchsenkreuz(ctx, o, { farbe, tafel: name, dunkel: !!t.dunkel }); } catch (e) { /* Vorschau ohne Schrift */ }
  zeigeFehlerDerTerme();
  teile.mass.textContent = `${zeigeZahl(Math.round(o.b))} × ${zeigeZahl(Math.round(o.h))} mm`;
}

/// Felder geändert: Vorschau neu, ein gebundenes Achsenkreuz sofort anpassen (seine linke untere Ecke bleibt)
function geaendert() {
  male();
  const k = kontext;
  const o = k && objekt(k);
  if (!o) { gebunden = null; zeigeBindung(); return; }
  const f = felder(werte.xa, werte.ya);
  if (!f) return;
  const fk = pruefeFunktionen(werte.funktionen);
  const neu = { ...f, gitter: werte.gitter, y: o.y + o.h - f.h, funktionen: fk, punkte: werte.punkte, winkel: werte.winkel };
  const stand = (q) => JSON.stringify({ xa: q.xa, ya: q.ya, gitter: q.gitter !== false, funktionen: q.funktionen || [], punkte: q.punkte || [], winkel: q.winkel || 'rad' });
  const gleich = stand(o) === stand({ ...neu });
  if (!gleich) k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder: neu });
}

function zeigeBindung() {
  if (teile.bindung) teile.bindung.hidden = !gebunden;
}

function feld(achse, name, t, breite = 5) {
  const l = el('label', 'ak-feld');
  l.append(el('span', '', t));
  const i = el('input');
  i.type = 'text';
  i.inputMode = name === 'name' ? 'text' : 'decimal';
  i.size = breite;
  i.autocomplete = 'off';
  i.dataset.achse = achse;
  i.dataset.feld = name;
  const a = werte[achse];
  i.value = name === 'name' ? (a.name || '') : zeigeZahl(a[name]);
  i.addEventListener('input', () => {
    if (name === 'name') werte[achse].name = i.value;
    else { const v = liesZahl(i.value); werte[achse][name] = Number.isFinite(v) && i.value.trim() !== '' ? v : NaN; }
    geaendert();
  });
  l.append(i);
  return l;
}

function wahl(achse, name, t) {
  const l = el('label', 'ak-feld');
  l.append(el('span', '', t));
  const s = el('select');
  s.dataset.achse = achse;
  s.dataset.feld = name;
  for (const e of DEKADEN) { const o = el('option'); o.value = String(e); o.textContent = potenz(e); s.append(o); }
  s.value = String(exponent(werte[achse][name]));
  s.addEventListener('change', () => { werte[achse][name] = 10 ** Number(s.value); geaendert(); });
  l.append(s);
  return l;
}

function baueAchse(achse) {
  const a = werte[achse];
  const box = el('fieldset', 'ak-achse');
  box.dataset.achse = achse;
  const leg = el('legend', '', a.art === 'log' ? `achsenkreuz.${achse}.log` : `achsenkreuz.${achse}.lin`);
  box.append(leg);
  const zeile = el('div', 'ak-zeile');
  if (a.art === 'log') {
    zeile.append(wahl(achse, 'min', 'achsenkreuz.von'), wahl(achse, 'max', 'achsenkreuz.bis'), feld(achse, 'mm', 'achsenkreuz.dekade'));
  } else {
    zeile.append(feld(achse, 'min', 'achsenkreuz.von'), feld(achse, 'max', 'achsenkreuz.bis'), feld(achse, 'schritt', 'achsenkreuz.schritt'),
      feld(achse, 'mm', 'achsenkreuz.einheit'));
  }
  zeile.append(feld(achse, 'name', 'achsenkreuz.name', 4));
  box.append(zeile);
  if (a.art !== 'log') {
    const schnell = el('div', 'ak-schnell');
    schnell.append(el('span', 'ak-schnell-titel', 'achsenkreuz.massstab'));
    for (const n of MASSSTAEBE) {
      const b = el('button', 'knopf ak-chip');
      b.type = 'button';
      b.dataset.massstab = String(n);
      b.dataset.achse = achse;
      b.textContent = `1 cm ≙ ${n}`;
      b.setAttribute('aria-pressed', String(Math.abs(a.mm * n - 10) < 1e-9 && a.schritt === n));
      b.addEventListener('click', () => { setze({ [achse]: { mm: 10 / n, schritt: n } }); });
      schnell.append(b);
    }
    box.append(schnell);
  }
  return box;
}

/// markiert Eingabefelder mit unlesbarem Term
function zeigeFehlerDerTerme() {
  if (!teile.fkt) return;
  const felderEl = Array.from(teile.fkt.querySelectorAll('input[data-funktion]'));
  const voll = werte.funktionen.map((z, i) => ({ i, term: String(z.term || '').trim() })).filter((z) => z.term);
  const u = uebersetzt({ funktionen: voll.map((z) => ({ term: z.term })), winkel: werte.winkel });
  felderEl.forEach((e) => e.removeAttribute('aria-invalid'));
  voll.forEach((z, n) => { if (u[n] && !u[n].f && felderEl[z.i]) felderEl[z.i].setAttribute('aria-invalid', 'true'); });
}

function fuegeFunktionHinzu(term) {
  const leer = werte.funktionen.findIndex((z) => !String(z.term || '').trim());
  if (leer >= 0) werte.funktionen[leer].term = term;
  else if (werte.funktionen.length < MAX_FUNKTIONEN) {
    const benutzt = werte.funktionen.map((z) => z.farbe);
    werte.funktionen.push({ term, farbe: FARBEN.find((c) => !benutzt.includes(c)) || FARBEN[werte.funktionen.length % FARBEN.length] });
  } else return false;
  baueFunktionen();
  geaendert();
  return true;
}

function baueFunktionen() {
  if (!teile.fkt) return;
  const liste = el('div', 'ak-fliste');
  werte.funktionen.forEach((z, i) => {
    const zeile = el('div', 'ak-fzeile');
    const marke = el('span', 'ak-fname');
    marke.textContent = `${NAMEN[i]}(x) =`;
    marke.style.color = FARBWERT[z.farbe] || '';
    const ein = el('input');
    ein.type = 'text';
    ein.autocomplete = 'off';
    ein.autocapitalize = 'off';
    ein.spellcheck = false;
    ein.dataset.funktion = String(i);
    ein.value = z.term || '';
    ein.setAttribute('aria-label', `${NAMEN[i]}(x)`);
    ein.addEventListener('input', () => { werte.funktionen[i].term = ein.value; geaendert(); });
    const weg = el('button', 'knopf ak-fweg');
    weg.type = 'button';
    weg.textContent = '×';
    weg.dataset.tAria = 'achsenkreuz.funktion.entfernen';
    weg.dataset.entfernen = String(i);
    weg.addEventListener('click', () => { werte.funktionen.splice(i, 1); baueFunktionen(); geaendert(); });
    zeile.append(marke, ein, weg);
    liste.append(zeile);
  });
  const chips = el('div', 'ak-schnell');
  for (const [text, term] of STANDARD) {
    const b = el('button', 'knopf ak-chip');
    b.type = 'button';
    b.textContent = text;
    b.dataset.term = term;
    b.disabled = werte.funktionen.length >= MAX_FUNKTIONEN && !werte.funktionen.some((z) => !String(z.term || '').trim());
    b.addEventListener('click', () => fuegeFunktionHinzu(term));
    chips.append(b);
  }
  const leer = el('button', 'knopf ak-chip', 'achsenkreuz.funktion.neu');
  leer.type = 'button';
  leer.dataset.name = 'funktionNeu';
  leer.disabled = werte.funktionen.length >= MAX_FUNKTIONEN;
  leer.addEventListener('click', () => {
    const benutzt = werte.funktionen.map((z) => z.farbe);
    werte.funktionen.push({ term: '', farbe: FARBEN.find((c) => !benutzt.includes(c)) || FARBEN[0] });
    baueFunktionen();
    const e = teile.fkt.querySelector(`input[data-funktion="${werte.funktionen.length - 1}"]`);
    if (e) e.focus();
  });
  chips.append(leer);
  teile.fktInhalt.replaceChildren(liste, chips);
  schuetzeKnoepfe(teile.fktInhalt);
  uebersetze(teile.fktInhalt);
}

/// Knöpfe der vordefinierten Perioden (nur Trigonometrie)
function bauePerioden() {
  const box = el('div', 'ak-schnell ak-perioden');
  box.append(el('span', 'ak-schnell-titel', 'achsenkreuz.perioden'));
  for (const [text, xa, winkel] of PERIODEN) {
    const b = el('button', 'knopf ak-chip');
    b.type = 'button';
    b.textContent = text;
    b.dataset.periode = text;
    const a = werte.xa;
    b.setAttribute('aria-pressed', String(!!a.pi === !!xa.pi && a.min === xa.min && a.max === xa.max && werte.winkel === winkel));
    b.addEventListener('click', () => {
      werte.xa = { ...xa, name: werte.xa.name };
      werte.winkel = winkel;
      baueAchsen();
      geaendert();
    });
    box.append(b);
  }
  return box;
}

/// Achsen so legen, dass alle Messpunkte zu sehen sind (nur lineares Achsenkreuz, nur wenn angehakt)
function passeAchsenAn() {
  if (!werte.punkteAchsen || werte.art !== 'linear' || werte.punkte.length < 2) return;
  const a = achsenFuerPunkte(werte.punkte, { x: werte.xa.name, y: werte.ya.name });
  if (!a) return;
  werte.xa = a.xa;
  werte.ya = a.ya;
  baueAchsen();
}

/// Ausgleichskurve rechnen und eintragen. leise = beim Tippen: ohne Fehlermeldung, zu wenige Punkte nehmen die Kurve weg
function rechneRegression(leise = false) {
  const punkte = liesPunkte(teile.punkte.value);
  werte.punkteText = teile.punkte.value;
  werte.punkte = punkte;
  passeAchsenAn();
  const r = werte.regArt === 'auto' ? besteRegression(punkte) : regression(punkte, werte.regArt);
  const aus = teile.regErgebnis;
  if (r.fehler && leise) {
    aus.hidden = true;
    const alt = werte.funktionen.findIndex((z) => z.reg);
    if (alt >= 0 && punkte.length < 2) { werte.funktionen.splice(alt, 1); baueFunktionen(); }
    geaendert();
    return null;
  }
  aus.hidden = false;
  if (r.fehler) {
    aus.dataset.t = 'achsenkreuz.reg.fehler.' + r.fehler;
    aus.classList.add('ak-fehler');
    uebersetze(aus.parentNode);
    geaendert();
    return null;
  }
  aus.classList.remove('ak-fehler');
  delete aus.dataset.t;
  const artName = werte.regArt === 'auto' ? `${t('achsenkreuz.reg.' + r.art)}: ` : '';
  aus.textContent = `${artName}y = ${r.term.replace(/\*/g, '·')}   R² = ${zahl(r.r2, 4)}`;
  // die Ausgleichskurve ersetzt die vorige (gemerkt am Kennzeichen reg)
  const alt = werte.funktionen.findIndex((z) => z.reg);
  if (alt >= 0) werte.funktionen[alt].term = r.term;
  else if (werte.funktionen.length < MAX_FUNKTIONEN) {
    const benutzt = werte.funktionen.map((z) => z.farbe);
    werte.funktionen.push({ term: r.term, farbe: FARBEN.find((c) => !benutzt.includes(c)) || 'rot', reg: true });
  }
  baueFunktionen();
  geaendert();
  return r;
}

function baueAchsen() {
  if (!teile.achsen) return;
  const stuecke = [baueAchse('xa'), baueAchse('ya')];
  if (werte.art === 'trig') stuecke.unshift(bauePerioden());
  teile.achsen.replaceChildren(...stuecke);
  for (const b of teile.arten.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.art === werte.art));
  teile.gitter.checked = werte.gitter !== false;
  schuetzeKnoepfe(teile.achsen);
  uebersetze(teile.achsen);
}

function fuegeEin(k) {
  const [mx, my] = sichtMitte(k);
  const o = neuesAchsenkreuz(mx, my, { xa: werte.xa, ya: werte.ya, gitter: werte.gitter, funktionen: werte.funktionen, punkte: werte.punkte, winkel: werte.winkel });
  if (!o) return null;
  const id = neueId();
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id, ...o } });
  gebunden = id;
  zeigeBindung();
  return id;
}

function baue(k) {
  const inhalt = el('div', 'ak');
  const arten = el('div', 'segment ak-arten');
  arten.setAttribute('role', 'group');
  for (const art of ARTEN) {
    const b = el('button', 'segment-knopf', 'achsenkreuz.art.' + art);
    b.type = 'button';
    b.dataset.art = art;
    b.addEventListener('click', () => {
      // Namen der Achsen behalten, Bereich und Maßstab aus der Vorgabe der Art
      const v = vorgabe(art);
      werte = { ...werte, art, xa: { ...v.xa, name: werte.xa.name }, ya: { ...v.ya, name: werte.ya.name }, winkel: 'rad' };
      // Trigonometrie beginnt mit dem Sinus, wenn noch keine Funktion eingetragen ist
      if (art === 'trig' && !werte.funktionen.some((z) => String(z.term || '').trim())) { werte.funktionen = [{ term: 'sin(x)', farbe: 'blau' }]; baueFunktionen(); }
      baueAchsen();
      geaendert();
    });
    arten.append(b);
  }
  const bildBox = el('div', 'ak-bildbox');
  const bild = el('canvas', 'ak-bild');
  bild.setAttribute('aria-hidden', 'true');
  const mass = el('span', 'ak-mass');
  bildBox.append(bild, mass);
  const achsen = el('div', 'ak-achsen');
  const gl = el('label', 'tw-schalter');
  const gitter = el('input');
  gitter.type = 'checkbox';
  gitter.dataset.name = 'gitter';
  gitter.addEventListener('change', () => { werte.gitter = gitter.checked; geaendert(); });
  gl.append(gitter, el('span', '', 'achsenkreuz.gitter'));
  // Funktionen
  const fkt = el('fieldset', 'ak-achse ak-fkt');
  fkt.append(el('legend', '', 'achsenkreuz.funktionen'));
  const fktInhalt = el('div', 'ak-fktinhalt');
  fkt.append(fktInhalt, el('p', 'ak-bindung', 'achsenkreuz.funktionen.hinweis'));
  // Messpunkte und Ausgleichskurve
  const mp = el('fieldset', 'ak-achse ak-mp');
  mp.append(el('legend', '', 'achsenkreuz.punkte'));
  const punkte = el('textarea', 'ak-punkte');
  punkte.rows = 4;
  punkte.spellcheck = false;
  punkte.dataset.name = 'punkte';
  punkte.dataset.tAria = 'achsenkreuz.punkte';
  punkte.placeholder = '1 2,1\n2 3,9\n3 6,2';
  // schon beim Tippen: Punkte zeichnen, Achsen anpassen und die passende Ausgleichskurve durchlegen
  punkte.addEventListener('input', () => rechneRegression(true));
  const regZeile = el('div', 'ak-schnell');
  const regWahl = el('select');
  regWahl.dataset.name = 'regArt';
  regWahl.dataset.tAria = 'achsenkreuz.reg.art';
  for (const a of ['auto', ...REG_ARTEN]) { const o = el('option', '', 'achsenkreuz.reg.' + a); o.value = a; regWahl.append(o); }
  regWahl.addEventListener('change', () => { werte.regArt = regWahl.value; rechneRegression(true); });
  const regKnopf = el('button', 'knopf', 'achsenkreuz.reg.rechnen');
  regKnopf.type = 'button';
  regKnopf.dataset.name = 'regression';
  regKnopf.addEventListener('click', () => rechneRegression(false));
  regZeile.append(regWahl, regKnopf);
  const regErgebnis = el('p', 'ak-reg');
  regErgebnis.setAttribute('role', 'status');
  regErgebnis.hidden = true;
  const paZeile = el('label', 'tw-schalter');
  const punkteAchsen = el('input');
  punkteAchsen.type = 'checkbox';
  punkteAchsen.checked = werte.punkteAchsen !== false;
  punkteAchsen.dataset.name = 'punkteAchsen';
  punkteAchsen.addEventListener('change', () => { werte.punkteAchsen = punkteAchsen.checked; if (punkteAchsen.checked) rechneRegression(true); });
  paZeile.append(punkteAchsen, el('span', '', 'achsenkreuz.punkte.achsen'));
  mp.append(punkte, regZeile, regErgebnis, paZeile, el('p', 'ak-bindung', 'achsenkreuz.punkte.hinweis'));
  const fehler = el('p', 'ak-fehler', 'achsenkreuz.fehler');
  fehler.setAttribute('role', 'alert');
  fehler.hidden = true;
  const bindung = el('p', 'ak-bindung', 'achsenkreuz.bindung');
  bindung.hidden = true;
  const fuss = el('div', 'ak-fuss');
  const einfuegen = el('button', 'knopf haupt', 'achsenkreuz.einfuegen');
  einfuegen.type = 'button';
  einfuegen.dataset.name = 'einfuegen';
  einfuegen.addEventListener('click', () => fuegeEin(kontext));
  fuss.append(einfuegen);
  inhalt.append(arten, bildBox, achsen, fkt, mp, gl, fehler, bindung, fuss);
  teile = { arten, bild, mass, achsen, gitter, fehler, bindung, einfuegen, fkt, fktInhalt, punkte, regWahl, regErgebnis };
  schuetzeKnoepfe(inhalt);
  fen = fenster({ id: 'achsenkreuz', titel: 'achsenkreuz.titel', inhalt, breite: 460, hoehe: 640, klasse: 'fenster-achsenkreuz' });
  beiSprachwechsel(() => { uebersetze(fen.el); baueAchsen(); baueFunktionen(); male(); });
  baueAchsen();
  baueFunktionen();
  uebersetze(fen.el);
  for (const n of ['seite', 'einstellungen', 'dokument', 'objekte']) {
    k.an(n, () => { if (!fen.offen) return; if (gebunden && !objekt(k)) { gebunden = null; zeigeBindung(); } male(); });
  }
}

export function achsenkreuzOffen() {
  return !!(fen && fen.offen);
}

/// öffnet das Fenster; mit id werden die Werte dieses Achsenkreuzes geladen und Änderungen gelten sofort für es
export function oeffneAchsenkreuz(k, id = null) {
  kontext = k;
  if (!fen) baue(k);
  if (id) {
    const o = k.seite().objekte.find((q) => q.id === id && q.typ === 'achsenkreuz');
    if (o) {
      gebunden = id;
      const pkt = Array.isArray(o.punkte) ? o.punkte : [];
      werte = {
        ...werte, art: artVon(o), xa: { ...o.xa }, ya: { ...o.ya }, gitter: o.gitter !== false,
        funktionen: (o.funktionen || []).map((z) => ({ ...z })), punkte: pkt.map((p) => p.slice()),
        punkteText: pkt.map((p) => `${zeigeZahl(p[0])} ${zeigeZahl(p[1])}`).join('\n'), winkel: o.winkel === 'grad' ? 'grad' : 'rad',
      };
      baueAchsen();
      baueFunktionen();
      teile.punkte.value = werte.punkteText;
      teile.regErgebnis.hidden = true;
    }
  } else if (fen.offen) { fen.schliessen(); return; }
  else gebunden = null;
  zeigeBindung();
  if (!fen.offen) fen.oeffnen();
  requestAnimationFrame(male);
}
